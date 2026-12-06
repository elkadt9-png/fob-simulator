// labels.js — anatomical labels on the scope picture (press L, or the Labels button).
//
// Each landmark (list in anatomy.js, 3D points from airway.landmarkPoints) gets a small tag.
// Every frame the 3D point is projected onto the screen; the tag is shown only if:
//   - it is in front of the scope and inside the round picture,
//   - it is near enough (about 7 cm in the adult, less in the child),
//   - the camera can actually SEE it: the line to it must not pass through a wall or the
//     epiglottis (checked a few times per second — it costs a little).
// The scope picture is bent by the lens (barrel distortion, scopeview.js), so the tag
// positions are bent the same way to stay on their structure.

window.FOB = window.FOB || {};

FOB.Labels = {
  on: false,
  MAX_DIST_MM: 70,          // adult; scaled by the case size (child smaller)
  SIGHT_CHECK_EVERY: 0.15,  // seconds between "can I see it?" checks

  init() {
    this.el = document.getElementById('labels');
    try { this.on = localStorage.getItem('fobLabels') === '1'; } catch (e) { /* ignore */ }
    this.items = [];
    this.v = new THREE.Vector3();
    this.cam = new THREE.Vector3();
    this.sightTimer = 0;
  },

  setCase(airway, c) {
    this.airway = airway;
    this.k = c.k;
    this.el.innerHTML = '';
    this.items = airway.landmarks.map((l) => {
      const mk = (cls, html = '') => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; this.el.appendChild(d); return d; };
      const line = mk('lm-line'), dot = mk('lm-dot'), tag = mk('lm-tag', l.name);
      return { ...l, line, dot, tag, seen: false, w: 0, h: 0 };
    });
    this.render(null);
  },

  toggle() {
    this.on = !this.on;
    try { localStorage.setItem('fobLabels', this.on ? '1' : '0'); } catch (e) { /* ignore */ }
    FOB.Awake.say(this.on ? 'Labels on (L to hide)' : 'Labels off', 'info');
  },

  // Called every frame after the camera is placed.
  update(dt, camera) {
    this.render(camera, dt);
  },

  render(camera, dt = 0) {
    if (!this.el) return;
    this.el.style.display = this.on && camera ? 'block' : 'none';
    if (!this.on || !camera || !this.items.length) return;

    const view = FOB.config.view;
    const rCss = FOB.ScopeView.rCss;
    const w = window.innerWidth, h = window.innerHeight;
    const k = view.distortion;
    const maxD = this.MAX_DIST_MM * this.k;
    camera.updateMatrixWorld();
    const camPos = camera.getWorldPosition(this.cam);

    this.sightTimer -= dt;
    const checkSight = this.sightTimer <= 0;
    if (checkSight) this.sightTimer = this.SIGHT_CHECK_EVERY;

    // 1. Which labels could be shown, and where is their point on the screen?
    const shown = [];
    for (const it of this.items) {
      const dist = camPos.distanceTo(it.p);
      let show = dist < maxD;
      let x = 0, y = 0;
      if (show) {
        // In front of the scope?
        this.v.copy(it.p).applyMatrix4(camera.matrixWorldInverse);
        show = this.v.z < -0.5;
      }
      if (show) {
        this.v.copy(it.p).project(camera);                    // → -1 … 1 across the screen
        const px = this.v.x * 0.5 * w, py = -this.v.y * 0.5 * h; // pixels from the centre
        const rs = Math.hypot(px, py) / rCss;                // where it is in the unbent image
        // Undo the lens bending: find r with r(1 + k r²)/(1 + k) = rs (Newton's method).
        let r = rs;
        for (let n = 0; n < 6; n++) r -= (r + k * r * r * r - rs * (1 + k)) / (1 + 3 * k * r * r);
        show = r < 0.93;
        const f = rs > 1e-6 ? r / rs : 1;
        x = w / 2 + px * f; y = h / 2 + py * f;
      }
      if (show && checkSight) it.seen = this.airway.canSee(camPos, it.p);
      if (show && it.seen) shown.push({ it, x, y, dist });
      else this.hideItem(it);
    }

    // 2. Place the tags so they don't overlap: nearest landmark first; each tag tries
    //    above, below, left, right of its point (further out if needed), or is left out.
    shown.sort((a, b) => a.dist - b.dist);
    const placed = [];
    for (const s of shown) {
      const it = s.it;
      if (!it.w) { it.tag.style.display = 'block'; it.w = it.tag.offsetWidth || it.name.length * 7 + 16; it.h = it.tag.offsetHeight || 20; }
      const W = it.w + 4, H = it.h + 4;
      const tries = [[0, -(H / 2 + 12)], [0, H / 2 + 12], [-(W / 2 + 14), 0], [W / 2 + 14, 0],
                     [0, -(H * 1.5 + 14)], [0, H * 1.5 + 14], [-(W / 2 + 14), -(H + 6)], [W / 2 + 14, -(H + 6)]];
      let spot = null;
      for (const [dx, dy] of tries) {
        const r = { x0: s.x + dx - W / 2, x1: s.x + dx + W / 2, y0: s.y + dy - H / 2, y1: s.y + dy + H / 2 };
        const clash = placed.some((q) => r.x0 < q.x1 && r.x1 > q.x0 && r.y0 < q.y1 && r.y1 > q.y0)
          || shown.some((o) => o !== s && o.x > r.x0 && o.x < r.x1 && o.y > r.y0 && o.y < r.y1); // don't cover another dot
        if (!clash) { spot = { dx, dy, r }; break; }
      }
      if (!spot) { this.hideItem(it); continue; }
      placed.push(spot.r);
      const fade = Math.min(1, (maxD - s.dist) / (0.3 * maxD)).toFixed(2);
      const cx = s.x + spot.dx, cy = s.y + spot.dy;
      it.dot.style.display = it.tag.style.display = it.line.style.display = 'block';
      it.dot.style.opacity = it.tag.style.opacity = it.line.style.opacity = fade;
      it.dot.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px)`;
      it.tag.style.transform = `translate(${(cx - it.w / 2).toFixed(1)}px, ${(cy - it.h / 2).toFixed(1)}px)`;
      // Leader line from the dot to the edge of the tag.
      const ddx = cx - s.x, ddy = cy - s.y;
      const sx = Math.abs(ddx) > 1e-3 ? (it.w / 2) / Math.abs(ddx) : Infinity;
      const sy = Math.abs(ddy) > 1e-3 ? (it.h / 2) / Math.abs(ddy) : Infinity;
      const len = Math.max(0, Math.hypot(ddx, ddy) * (1 - Math.min(1, sx, sy)));
      it.line.style.width = `${len.toFixed(1)}px`;
      it.line.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) rotate(${Math.atan2(ddy, ddx).toFixed(3)}rad)`;
    }
  },

  hideItem(it) { it.dot.style.display = it.tag.style.display = it.line.style.display = 'none'; },
};
