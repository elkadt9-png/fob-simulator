// scope.js (tracheostomy, 8i-1) — the BRONCHOSCOPE picture during a percutaneous tracheostomy, drawn on a 2D canvas.
// The scope sits at the tip of the (withdrawn) tracheal tube and looks DOWN the trachea toward the carina.
// Orientation as on every scope screen in this app: operator at the head of the bed, scope neutral —
//   top of the screen = ANTERIOR (where the needle comes in), screen left = patient's RIGHT.
// Coordinates are the cric neck's (js/cric/neck.js): mm, x = patient's left, y = toward the head, z = anterior,
// origin = front of the cricothyroid membrane; trachea centre at z = CRIC.A.airwayZ.
// Perspective: a point at distance d below the scope tip and (x, z) from the axis lands at  centre + K·(x, −z)/(d + D0).

window.TRACH = window.TRACH || {};

TRACH.Scope = {
  R_IN: 9.5,          // inner radius of the trachea (mm) — the cric model's rings are 11 mm outer
  D0: 10,             // perspective (wide-angle lens): a wall point level with the lens sits at the edge; 2 cm away ≈ a third of the radius
  CARINA_Y: -120,     // about 11–12 cm of trachea below the cricoid in this model (only its look matters)
  CORDS_Y: 10,

  // c = canvas, v = what to draw (built by TRACH.Main.scopeState()).
  draw(c, v) {
    const g = c.getContext('2d'), W = c.width, H = c.height, cx = W / 2, cy = H / 2, RC = Math.min(W, H) / 2 - 2;
    const K = RC * 0.98 * this.D0 / this.R_IN, A = CRIC.A, zc = A.airwayZ;
    g.clearRect(0, 0, W, H);
    g.save();
    g.beginPath(); g.arc(cx, cy, RC, 0, Math.PI * 2); g.clip();
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    if (!v.on) { g.restore(); this.rim(g, cx, cy, RC); this.text(g, cx, cy, 'Scope not in yet', '#8b959e'); return; }

    const yS = v.yS;
    const P = (x, y, z) => { const d = yS - y; if (d < 0.2) return null; const s = K / (d + this.D0); return { x: cx + s * x, y: cy - s * (z - zc), s, d }; };
    const rAt = (y) => { const d = Math.max(0, yS - y); return K * this.R_IN / (d + this.D0); };

    if (v.mode === 'above') { this.glottis(g, cx, cy, RC, v); g.restore(); this.rim(g, cx, cy, RC); return; }

    // ---- The tunnel: mucosa, rings, membranous back wall, carina far away ----
    const grd = g.createRadialGradient(cx, cy, 2, cx, cy, RC);
    grd.addColorStop(0, '#0a0202'); grd.addColorStop(0.12, '#2a0b08'); grd.addColorStop(0.45, '#8c3f35'); grd.addColorStop(0.8, '#cf7f6f'); grd.addColorStop(1, '#e8a998');
    g.fillStyle = grd; g.fillRect(0, 0, W, H);
    // carina: two dark main-bronchus openings with a pale ridge between
    const car = P(0, this.CARINA_Y, zc);
    if (car) {
      const s = car.s;
      g.fillStyle = '#050101';
      for (const sx of [-1, 1]) { g.beginPath(); g.ellipse(car.x + sx * s * 4.2, car.y + s * 0.6, s * 3.6 * (sx < 0 ? 1.1 : 0.95), s * 4.4, 0, 0, Math.PI * 2); g.fill(); }
      g.strokeStyle = 'rgba(240,200,185,0.85)'; g.lineWidth = Math.max(1.5, s * 0.9);
      g.beginPath(); g.moveTo(car.x, car.y - s * 4); g.lineTo(car.x, car.y + s * 5); g.stroke();
    }
    // rings (open at the back) and the complete cricoid
    const PB = Math.PI / 2, GAP = 0.62;                       // back wall = screen bottom, ±0.62 rad without cartilage
    const band = (yTop, yBot, full, col) => {
      if (yBot >= yS) return;
      const r0 = rAt(yTop), r1 = rAt(yBot);
      g.fillStyle = col; g.beginPath();
      if (full) { g.arc(cx, cy, r0, 0, Math.PI * 2); g.arc(cx, cy, r1, Math.PI * 2, 0, true); }
      else { g.arc(cx, cy, r0, PB + GAP, PB - GAP + Math.PI * 2); g.arc(cx, cy, r1, PB - GAP + Math.PI * 2, PB + GAP, true); }
      g.fill();
    };
    for (let k = A.rings + 8; k >= 0; k--) {                  // model has 12 rings; draw more so the tunnel goes on to the carina
      const yTop = A.ringFirstTop - k * (A.ringH + A.ringGap);
      if (yTop < this.CARINA_Y + 6) continue;
      band(yTop - 0.6, yTop - A.ringH + 0.6, false, 'rgba(250,222,205,0.34)');
    }
    band(-5.5, A.cricoidBottom + 0.5, true, 'rgba(250,226,210,0.42)');
    // membranous wall: longitudinal folds in the bottom sector
    g.strokeStyle = 'rgba(120,40,35,0.45)'; g.lineWidth = 1.2;
    for (let i = -3; i <= 3; i++) {
      const a = PB + i * 0.15;
      g.beginPath(); g.moveTo(cx + Math.cos(a) * RC, cy + Math.sin(a) * RC); g.lineTo(cx + Math.cos(a) * RC * 0.14, cy + Math.sin(a) * RC * 0.14); g.stroke();
    }
    const wall = (x, y, front) => { const zz = Math.sqrt(Math.max(0, this.R_IN ** 2 - x * x)); return P(x, y, front ? zc + zz : zc - zz); };
    const blob = (p, r, inner, outer) => {
      if (!p) return; const gg = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
      gg.addColorStop(0, inner); gg.addColorStop(1, outer); g.fillStyle = gg; g.beginPath(); g.arc(p.x, p.y, r, 0, Math.PI * 2); g.fill();
    };

    // ---- A finger pressing on the neck: the anterior wall dents inward ----
    if (v.press && v.press.amt > 0.02) {
      const p = wall(v.press.x, v.press.y, true);
      if (p) blob({ x: p.x, y: p.y + p.s * 2 * v.press.amt }, p.s * 6 * v.press.amt + 4, 'rgba(255,215,200,0.75)', 'rgba(150,60,50,0)');
    }
    // ---- Anterior wall tenting (needle or dilator about to come through) ----
    if (v.tent && v.tent.amt > 0.02) {
      const p = wall(v.tent.x, v.tent.y, true);
      if (p) blob({ x: p.x, y: p.y + p.s * 2.5 * v.tent.amt }, p.s * v.tent.size * v.tent.amt + 3, 'rgba(255,225,215,0.85)', 'rgba(160,70,60,0)');
    }
    // ---- Blood from the thyroid isthmus: runs down the anterior wall toward the carina ----
    if (v.bleed && v.entry) {
      const p0 = wall(v.entry.x, v.entry.y, true);
      if (p0) {
        g.strokeStyle = 'rgba(120,0,6,0.75)'; g.lineCap = 'round';
        for (let i = -1; i <= 1; i++) {
          const p1 = wall(v.entry.x + i * 1.5, v.entry.y - 14 - 6 * (i + 1), true);
          if (!p1) continue; g.lineWidth = Math.max(2, p0.s * 0.9); g.beginPath(); g.moveTo(p0.x + i * 3, p0.y); g.lineTo(p1.x, p1.y); g.stroke();
        }
      }
    }
    // ---- Posterior wall injury ----
    if (v.post) {
      const p = wall(v.post.x, v.post.y, false);
      if (p) { blob(p, p.s * 5 + 4, 'rgba(160,0,10,0.9)', 'rgba(160,0,10,0)'); }
    }
    // ---- Guidewire (blue) ----
    if (v.wire && v.wire.pts.length > 1) {
      const pts = v.wire.pts.map((q) => P(q[0], q[1], q[2]));
      g.strokeStyle = '#4aa8ff'; g.lineCap = 'round';
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i]; if (!a || !b) continue;
        g.lineWidth = Math.max(1.6, Math.min(a.s, b.s) * 0.9); g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
      }
    }
    // ---- Needle / cannula in the lumen (silver) ----
    if (v.needle) {
      const a = wall(v.needle.x, v.needle.yIn, true), b = P(v.needle.tip[0], v.needle.tip[1], v.needle.tip[2]);
      if (a && b) {
        g.lineCap = 'round'; g.strokeStyle = '#8f979e'; g.lineWidth = Math.max(2.5, a.s * 1.6); g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
        g.strokeStyle = '#eef2f5'; g.lineWidth = Math.max(1, a.s * 0.6); g.beginPath(); g.moveTo(a.x - 1, a.y); g.lineTo(b.x - 1, b.y); g.stroke();
        blob(a, a.s * 2.5 + 2, 'rgba(120,20,20,0.6)', 'rgba(120,20,20,0)');
      }
    }
    // ---- The tapered dilator coming through the anterior wall ----
    if (v.dil && v.dil.r > 0) {
      const a = wall(v.dil.x, v.dil.y, true), b = P(v.dil.tip[0], v.dil.tip[1], v.dil.tip[2]);
      if (a && b) {
        const r = a.s * v.dil.r;
        const gg = g.createLinearGradient(a.x - r, a.y, a.x + r, a.y);
        gg.addColorStop(0, '#2f6fa8'); gg.addColorStop(0.45, '#9ccaf0'); gg.addColorStop(1, '#2a5f92');
        g.fillStyle = gg; g.beginPath();
        g.moveTo(a.x - r, a.y); g.lineTo(b.x - 2, b.y); g.lineTo(b.x + 2, b.y); g.lineTo(a.x + r, a.y); g.closePath(); g.fill();
        g.beginPath(); g.ellipse(a.x, a.y, r, r * 0.55, 0, 0, Math.PI * 2); g.fill();
      }
    }
    // ---- The tracheostomy tube in the trachea ----
    if (v.ttube) {
      const a = wall(v.ttube.x, v.ttube.y, true), b = P(v.ttube.x * 0.5, v.ttube.y - 28 * v.ttube.f, zc + 1);
      if (a && b) {
        g.lineCap = 'round'; g.strokeStyle = 'rgba(232,238,242,0.95)'; g.lineWidth = Math.max(8, a.s * 10);
        g.beginPath(); g.moveTo(a.x, a.y - a.s * 2); g.lineTo(b.x, b.y); g.stroke();
        g.fillStyle = '#101418'; g.beginPath(); g.ellipse(b.x, b.y, b.s * 3.6, b.s * 2.4, 0, 0, Math.PI * 2); g.fill();
        if (v.ttube.cuff) { g.strokeStyle = 'rgba(200,225,245,0.5)'; g.lineWidth = Math.max(4, b.s * 4); g.beginPath(); g.ellipse(b.x, b.y - b.s * 3, b.s * 7.5, b.s * 5, 0, 0, Math.PI * 2); g.stroke(); }
      }
    }
    // ---- Labels (Learning) ----
    if (v.labels) {
      g.font = '600 12px system-ui, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle';
      const tag = (t, x, y) => { const w = g.measureText(t).width + 8; g.fillStyle = 'rgba(10,14,18,0.78)'; g.fillRect(x - 2, y - 9, w, 18); g.fillStyle = '#fff'; g.fillText(t, x + 2, y); };
      for (let k = 0; k < 4; k++) {
        const yMid = A.ringFirstTop - k * (A.ringH + A.ringGap) - A.ringH / 2, r = rAt(yMid);
        const ang = -0.9 + k * 0.42;          // each ring's tag at a different clock position, so they don't pile up
        if (yS - yMid > 1.5 && r > 34 && r < RC * 0.97) tag(`ring ${k + 1}`, cx + r * Math.cos(ang) + 3, cy + r * Math.sin(ang));
      }
      const rc = rAt(-8); if (yS > -5 && rc < RC * 0.97 && rc > 26) tag('cricoid', cx - rc * 0.72 - 58, cy - rc * 0.72);
      tag('membranous (back) wall', cx - 72, cy + RC * 0.84);
      if (car && car.s > 0.5) tag('carina', car.x + 10, car.y - car.s * 5 - 8);
    }
    g.restore();
    this.rim(g, cx, cy, RC);
    if (v.caption) this.text(g, cx, H - 16, v.caption, '#f2d27a', 12);
  },

  // Seen from ABOVE the vocal cords (the tracheal tube was pulled out of the larynx).
  glottis(g, cx, cy, RC, v) {
    const grd = g.createRadialGradient(cx, cy, 10, cx, cy, RC);
    grd.addColorStop(0, '#5a1f1a'); grd.addColorStop(0.7, '#c56f60'); grd.addColorStop(1, '#e2a08f');
    g.fillStyle = grd; g.fillRect(cx - RC, cy - RC, RC * 2, RC * 2);
    const h = RC * 0.62, w = RC * 0.34 * (0.6 + 0.4 * Math.min(1, (v.yS - this.CORDS_Y) / 15));
    g.fillStyle = '#0b0303';                                   // the glottic opening (apex = anterior commissure, at the top)
    g.beginPath(); g.moveTo(cx, cy - h * 0.55); g.lineTo(cx + w, cy + h * 0.5); g.lineTo(cx - w, cy + h * 0.5); g.closePath(); g.fill();
    g.strokeStyle = '#f4ece4'; g.lineWidth = 7; g.lineCap = 'round';   // white vocal folds
    g.beginPath(); g.moveTo(cx - 3, cy - h * 0.55); g.lineTo(cx - w - 3, cy + h * 0.5); g.moveTo(cx + 3, cy - h * 0.55); g.lineTo(cx + w + 3, cy + h * 0.5); g.stroke();
    this.text(g, cx, cy + RC * 0.78, 'Vocal cords from ABOVE — the tube is out!', '#ff8a8a', 13);
  },

  rim(g, cx, cy, RC) {
    g.strokeStyle = '#1a1f24'; g.lineWidth = 6; g.beginPath(); g.arc(cx, cy, RC, 0, Math.PI * 2); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.moveTo(cx, cy - RC + 3); g.lineTo(cx - 6, cy - RC + 13); g.lineTo(cx + 6, cy - RC + 13); g.fill();   // orientation mark = anterior
  },
  text(g, x, y, t, col, size = 14) {
    g.font = `600 ${size}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const w = g.measureText(t).width + 12; g.fillStyle = 'rgba(10,14,18,0.8)'; g.fillRect(x - w / 2, y - size * 0.8, w, size * 1.6);
    g.fillStyle = col; g.fillText(t, x, y);
  },
};
