// find.js (us) — step U2: FIND THE CRICOTHYROID MEMBRANE WITH ULTRASOUND, then mark it on the skin.
//
// Two techniques (both taught for airway ultrasound; the user picks one):
//   TACA (transverse): Thyroid cartilage → Airline (the membrane: bright line + echoes below)
//                      → Cricoid (dark arch) → back up to the Airline. The membrane is under the probe centre.
//   String of pearls (longitudinal): trachea low in the neck (transverse) → turn lengthways in the midline:
//                      tracheal rings = dark "pearls" on the bright air line → slide up to the cricoid
//                      (a bigger, longer pearl) → the membrane is just above it (toward the head).
// The checklist ticks itself when the right view is on the screen (read from the engine's tissue map).
// To MARK: tap the membrane on the ultrasound picture. The skin straight above that spot gets marked —
// like sliding a needle between probe and skin until its shadow falls on the membrane.
// Labels, X-ray and the teaching presets are off until the mark is placed. Then: score + check with X-ray.

window.US = window.US || {};

US.Find = {
  TECH: {
    taca: {
      name: 'Transverse (TACA)',
      start: { x: 0, y: -45, rot: 0 },
      steps: [
        { id: 'thyroid', label: '<b>T</b>hyroid cartilage: a dark inverted "V"', hint: 'Slide up toward the head until you see the thyroid cartilage: an upside-down V.' },
        { id: 'air1', label: '<b>A</b>irline: the membrane (bright line, echoes below)', hint: 'Now slide down toward the feet: just below the cartilage, a bright line with echoes under it = the membrane.' },
        { id: 'cricoid', label: '<b>C</b>ricoid: a dark arch', hint: 'Keep going down: a dark arch with a bright line inside = the cricoid.' },
        { id: 'air2', label: 'Back up to the <b>A</b>irline: the membrane', hint: 'Slide back up onto the airline (the membrane), then tap it on the picture.' },
      ],
    },
    pearls: {
      name: 'Longitudinal (string of pearls)',
      start: { x: 0, y: -55, rot: 0 },
      steps: [
        { id: 'trachea', label: 'Trachea, low in the neck (transverse)', hint: 'Find the trachea in the middle of the neck: a dark ring arch on a bright air line.' },
        { id: 'pearls', label: 'Turn lengthways in the midline: the "pearls"', hint: 'Rotate the probe 90° (T or ⟳) so its marker points to the head. Keep it in the midline: the rings line up like dark pearls.' },
        { id: 'cricoid', label: 'Slide up to the cricoid (bigger pearl)', hint: 'Slide up toward the head: the cricoid is a bigger, longer pearl than the rings.' },
        { id: 'ctm', label: 'Membrane: just above the cricoid', hint: 'The bright line just above (to the left of) the cricoid is the membrane. Tap it on the picture.' },
      ],
    },
  },

  active: false,       // the task is running (until the mark is placed)
  done: false,         // marked: result shown, labels / X-ray allowed again
  tech: 'taca',

  init(main) {
    this.main = main;
    const $ = (id) => document.getElementById(id);
    try { const t = localStorage.getItem('usFindTech'); if (this.TECH[t]) this.tech = t; } catch (e) { /* ignore */ }
    document.querySelectorAll('#u-techs button').forEach((b) => b.onclick = () => { this.tech = b.dataset.tech; this.saveTech(); this.reset(); });
    $('u-f-again').onclick = () => this.reset();
    $('u-f-show').onclick = () => { const m = this.main; m.state.xray = true; m.state.labels = true; m.applyLook(); m.dirty = true; };
    $('u-f-cric').onclick = () => {
      // Take this mark into the cricothyrotomy simulator (step 2 starts from it).
      try { localStorage.setItem('cricFromUs', JSON.stringify({ neck: this.main.state.neck, x: this.mark.x, y: this.mark.y, t: Date.now() })); } catch (e) { /* ignore */ }
      location.href = 'cric.html';
    };
    // 3D mark: a red X on the skin.
    const g = new THREE.Group();
    for (const r of [Math.PI / 4, -Math.PI / 4]) {
      const b = new THREE.Mesh(new THREE.PlaneGeometry(12, 2.2), new THREE.MeshBasicMaterial({ color: 0xff3b3b, depthTest: false, transparent: true }));
      b.rotation.z = r; b.renderOrder = 31; g.add(b);
    }
    g.visible = false; main.scene.add(g);
    this.markMesh = g;
  },
  saveTech() { try { localStorage.setItem('usFindTech', this.tech); } catch (e) { /* ignore */ } },

  // While the task runs (not yet marked): no labels, no X-ray, no presets.
  locked() { return this.active && !this.done; },

  // Start (or restart) the task: probe low in the neck, clock at zero.
  reset() {
    const m = this.main, T = this.TECH[this.tech];
    this.active = true; this.done = false;
    this.got = new Set(); this.stepI = 0;
    this.t0 = performance.now(); this.mark = null;
    this.markMesh.visible = false;
    Object.assign(m.eng.probe, T.start, { tilt: 0 });
    if (m.N.tissue > 15) m.eng.depth = Math.max(m.eng.depth, 45); else m.eng.depth = 30;
    m.applyLook(); m.dirty = true;
    document.querySelectorAll('#u-techs button').forEach((b) => b.classList.toggle('on', b.dataset.tech === this.tech));
    document.getElementById('u-f-result').hidden = true;
    document.getElementById('u-needle').hidden = true;
    this.paint();
  },

  stop() {
    this.active = false; this.done = false;
    this.markMesh.visible = false;
    document.getElementById('u-needle').hidden = true;
  },

  // Called after every new picture: which checklist steps does this view show?
  update() {
    if (!this.active || this.done) return;
    const m = this.main, e = m.eng, p = e.probe, A = US.AT;
    const a = Math.abs(p.rot), trans = a < 20 || a > 160, longi = Math.abs(a - 90) < 20;
    const mid = Math.abs(p.x) < 6;
    const c = e.centreIds(3);                       // tissues under the middle of the probe
    const n = e.countIds();                         // how many pixels of each tissue in the picture
    const T = this.TECH[this.tech];
    const L4 = longi && Math.abs(p.x) < 4;          // lengthways, in the midline
    const seen = (id) => {
      if (this.tech === 'taca') {
        if (id === 'thyroid') return trans && mid && c.has(A.THYROIDC);
        if (id === 'air1' || id === 'air2') return trans && mid && c.has(A.CTM);
        if (id === 'cricoid') return trans && mid && c.has(A.CRICOID) && !c.has(A.CTM);
      } else {
        if (id === 'trachea') return trans && mid && (c.has(A.RING) || c.has(A.ANNULAR));   // ring or the ligament between two
        if (id === 'pearls') return L4 && (n[A.RING] || 0) > 60;
        if (id === 'cricoid') return L4 && (n[A.CRICOID] || 0) > 40;
        if (id === 'ctm') return L4 && (n[A.CTM] || 0) > 120 && (n[A.CRICOID] || 0) > 20;   // a good stretch of membrane, not a sliver at the edge
      }
      return false;
    };
    // The next step ticks when its view is on the screen. Pearls: a skipped step stays unticked (it costs
    // points) and the list moves on. TACA: strictly in order (on the way up you pass the cricoid and the
    // membrane before the thyroid cartilage — they only count after it).
    const last = this.tech === 'taca' ? this.stepI : T.steps.length - 1;
    for (let i = this.stepI; i <= last && i < T.steps.length; i++) {
      if (seen(T.steps[i].id)) { this.got.add(T.steps[i].id); this.stepI = i + 1; this.paint(); FX.tick(); break; }   // tick + buzz (fx.js)
    }
    // Clock.
    document.getElementById('u-f-time').textContent = this.clock((performance.now() - this.t0) / 1000);
  },

  paint() {
    const T = this.TECH[this.tech];
    document.getElementById('u-f-steps').innerHTML = T.steps.map((s, i) =>
      `<li class="${this.got.has(s.id) ? 'done' : i === this.stepI ? 'now' : i < this.stepI ? 'skip' : ''}">${s.label}</li>`).join('');
    const next = T.steps[this.stepI];
    document.getElementById('u-f-hint').innerHTML = this.done ? '' : next ? next.hint
      : 'Checklist complete. <b>Tap the membrane on the ultrasound picture</b> to mark the skin above it.';
  },

  clock(s) { return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; },

  // Tap on the picture (fraction fx across, fy down) → mark the skin straight above that point.
  tap(fx, fy) {
    if (!this.active || this.done) return;
    const m = this.main, e = m.eng, ps = e.pose();
    const s = (fx - 0.5) * e.width;
    // Skin point above the tapped spot: along the probe face, then down onto the skin.
    const x = ps.P0.x + s * ps.L.x, y = ps.P0.y + s * ps.L.y;
    this.mark = { x, y, fx, fy, s };
    // Needle shadow in the picture (a dark vertical stripe from the top) and the red X on the 3D skin.
    const nd = document.getElementById('u-needle');
    nd.hidden = false;      // placed on the picture by main.js drawUs()
    const z = CRIC.skinZ(m.N, x, y);
    this.markMesh.position.set(x, y, z + 0.6);
    this.markMesh.visible = true;
    this.finish();
  },

  finish() {
    this.done = true;
    const m = this.main, N = m.N, C = N.ctm, mk = this.mark;
    const secs = (performance.now() - this.t0) / 1000;
    const cy = (C.top + C.bottom) / 2;
    const inCtm = Math.abs(mk.x) < C.half && mk.y < C.top && mk.y > C.bottom;
    const dx = mk.x, dy = mk.y - cy;
    // Score (100): on the membrane 50, close to its centre 20, checklist 20 (5 each), speed 10.
    let score = 0;
    const lines = [];
    if (inCtm) { score += 50; lines.push('✔ On the cricothyroid membrane'); }
    else lines.push(`✘ Not on the membrane: ${Math.abs(dy) >= 3 ? `${Math.abs(dy).toFixed(0)} mm too ${dy > 0 ? 'high' : 'low'}` : ''}${Math.abs(dx) >= C.half ? ` ${Math.abs(dx).toFixed(0)} mm off the midline` : ''} <b>(−50)</b>`);
    const close = Math.max(0, 20 - 4 * Math.max(0, Math.hypot(dx, dy) - 2));
    score += Math.round(close);
    lines.push(`${close >= 15 ? '✔' : '•'} ${Math.hypot(dx, dy).toFixed(0)} mm from the centre of the membrane (${Math.round(close)}/20)`);
    const T = this.TECH[this.tech], nGot = T.steps.filter((s) => this.got.has(s.id)).length;
    score += nGot * 5;
    lines.push(`${nGot === T.steps.length ? '✔' : '✘'} Checklist ${nGot} of ${T.steps.length} (${nGot * 5}/20)`);
    const sp = secs <= 45 ? 10 : secs <= 90 ? 5 : 0;
    score += sp;
    lines.push(`${sp === 10 ? '✔' : '•'} Time ${this.clock(secs)} (${sp}/10: under 0:45 = 10, under 1:30 = 5)`);
    if (N.tissue > 15 && inCtm) lines.push('This membrane cannot be felt through the fat: ultrasound found it.');
    if (inCtm) FX.success(); else FX.fail();
    const best = this.saveBest(score);
    document.getElementById('u-f-time').textContent = this.clock(secs);   // the clock stops at the mark

    const $ = (id) => document.getElementById(id);
    $('u-f-result').hidden = false;
    $('u-f-result').className = 'u-card ' + (inCtm ? 'good' : 'bad');
    $('u-f-res-title').textContent = `${inCtm ? '✔ Membrane found' : '✘ Missed the membrane'} — ${score}/100`;
    $('u-f-res-text').innerHTML = lines.join('<br>') + (best ? `<br><span class="u-muted">${best}</span>` : '');
    $('u-f-cric').hidden = !inCtm;
    this.paint();
    m.applyLook(); m.dirty = true;
  },

  saveBest(score) {
    const key = this.tech + '-' + this.main.state.neck;
    try {
      const all = JSON.parse(localStorage.getItem('usBest') || '{}');
      const before = all[key];
      if (before == null || score > before) { all[key] = score; localStorage.setItem('usBest', JSON.stringify(all)); return before == null ? '' : '⭐ New personal best!'; }
      return `Your best: ${before}/100`;
    } catch (e) { return ''; }
  },
};
