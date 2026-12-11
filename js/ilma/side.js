// side.js — 8b-1: the SIDE CUT-AWAY drawing of the head and neck on the intubating-mask page (ilma.html).
// A 2D canvas drawing (not 3D): the patient lies on the back, seen from the right side, head on the LEFT of the
// picture, face up. Learning: the inside is drawn live (mask, epiglottis, tube). Real-life: only what you would see
// from outside (face, handle, the tube's depth marks) until the end — then everything is shown.
//
// Drawing units are mm: x = toward the feet (screen right), y = anterior (screen up). The middle of the vocal cords
// is at (0, 0). Shapes are simplified teaching outlines, not measurements.

window.ILMA = window.ILMA || {};

ILMA.Side = {
  // ---- Fixed anatomy (polylines, mm). Head neutral on a pillow. ----
  SKIN: [[-215, 58], [-190, 70], [-174, 69], [-160, 82], [-148, 97], [-140, 92], [-133, 79], [-122, 77], [-114, 75], [-108, 72],
    [-100, 73], [-92, 74], [-86, 67], [-78, 66], [-70, 71], [-60, 66], [-48, 52], [-30, 34], [-12, 27], [0, 26], [30, 22],
    [80, 18], [112, 15], [150, 21], [150, -80], [60, -79], [-40, -82], [-100, -95], [-130, -110], [-175, -103], [-215, -75],
    [-236, -30], [-232, 20]],
  PALATE: [[-108, 60], [-106, 40], [-104, 15]],                              // hard palate (bone)
  SOFT: [[-104, 15], [-101, 3], [-96, -6], [-92, -10]],                       // soft palate + uvula
  POST: [[-150, 18], [-140, 2], [-128, -10], [-112, -20], [-90, -25], [-60, -27], [-30, -27], [0, -27], [20, -28], [60, -33], [150, -43]],   // back wall: nasopharynx → pharynx → oesophagus
  NOSE: [[-150, 18], [-152, 40], [-146, 58], [-130, 62], [-112, 60], [-108, 60], [-106, 40], [-104, 15], [-110, 8], [-128, -10]],   // nasal cavity outline
  TONGUE: [[-93, 64], [-95, 50], [-95, 34], [-92, 18], [-86, 5], [-77, -4], [-64, -10], [-48, -11], [-36, -7], [-30, -2],   // dorsum → vallecula
    [-30, 12], [-36, 24], [-48, 40], [-62, 52], [-78, 60], [-90, 64]],
  ORAL: [[-108, 64], [-106, 40], [-104, 15], [-101, 3], [-96, -6], [-92, -10], [-86, 5], [-92, 18], [-95, 34], [-95, 50], [-93, 64]],   // thin gap between palate and tongue
  LUMEN_P: [[-112, 6], [-104, 12], [-100, 2], [-95, -7], [-90, -9], [-80, -5], [-64, -10], [-48, -11], [-36, -7], [-30, -2], [-24, -6],
    [-12, -6], [-4, -12], [6, -20], [20, -23], [20, -28], [0, -27], [-30, -27], [-60, -27], [-90, -25], [-112, -20], [-128, -10]],   // naso-, oro-, hypopharynx
  LARYNX: [[-6, 10], [-4, 22], [10, 22], [22, 17], [34, 12], [80, 4], [150, -6], [150, -30], [80, -24], [34, -18], [14, -18], [6, -14], [2, -6]],   // laryngeal + tracheal lumen
  THYROID: [[-6, 24], [8, 24], [22, 20]],
  CRICOID_A: [[24, 18], [36, 14]],
  CRICOID_P: [[8, -19], [34, -21]],
  OESO: [[16, -21], [60, -27], [150, -37]],                                 // front wall of the oesophagus (back wall = POST)
  SPINE: [[-110, -34], [-84, -36], [-58, -37], [-32, -38], [-6, -39], [20, -41], [46, -44], [72, -47], [98, -50], [124, -53]],   // fronts of C1…T1 bodies
  EPI_UP: [[-5, 6], [-13, 4], [-20, 0], [-26, -5]],
  EPI_LIFT: [[-5, 6], [-12, 10], [-18, 14], [-23, 17]],
  EPI_DOWN: [[-5, 6], [-11, 1], [-12, -5], [-8, -11]],
  // The device, nominal pose. Centre line from the top of the metal tube to the back of the mask.
  DEV: [[-106, 122], [-106, 96], [-105, 70], [-103, 45], [-101, 20], [-96, 0], [-84, -13], [-66, -19], [-46, -19], [-28, -16]],
  BOWL: [[-46, -23], [-24, -26.5], [-2, -26.5], [14, -25], [19, -22], [8, -16], [-8, -10], [-26, -9], [-44, -14]],   // mask + cuff
  A: [-14, -11],                 // the opening / elevating bar (the tube tip is here at the 15 cm line)
  HANDLE: [[-106, 112], [-82, 118], [-56, 121]],

  init(canvas) { this.cv = canvas; this.g = canvas.getContext('2d'); },

  // Fit the drawing into the canvas.
  frame() {
    const cv = this.cv, r = cv.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(r.width * dpr) || cv.height !== Math.round(r.height * dpr)) { cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr); }
    const W = cv.width, H = cv.height, x0 = -240, x1 = 152, y0 = -114, y1 = 140;
    const S = Math.min(W / (x1 - x0), H / (y1 - y0)) * 0.96;
    this.S = S; this.ox = W / 2 - S * (x0 + x1) / 2; this.oy = H / 2 + S * (y0 + y1) / 2;
    return { W, H };
  },
  X(p) { return this.ox + p[0] * this.S; },
  Y(p) { return this.oy - p[1] * this.S; },

  // Device transform: rotate by −ang (deg; + = opening aims posterior) about the opening, then shift.
  tf(m, al) {
    const a = -al.ang * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), A = this.A;
    const dz = al.dz, lift = m.lift ? 3 : 0;
    return (p) => {
      const x = p[0] - A[0], y = p[1] - A[1];
      return [A[0] + x * c - y * s + dz * 0.95, A[1] + x * s + y * c - dz * 0.3 + lift];
    };
  },

  // Point at distance L (mm) along a polyline (extended straight past its end).
  along(P, L) {
    for (let i = 1; i < P.length; i++) {
      const dx = P[i][0] - P[i - 1][0], dy = P[i][1] - P[i - 1][1], l = Math.hypot(dx, dy);
      if (L <= l || i === P.length - 1) { const t = L / l; return [P[i - 1][0] + dx * t, P[i - 1][1] + dy * t]; }
      L -= l;
    }
    return P[P.length - 1];
  },
  len(P) { let L = 0; for (let i = 1; i < P.length; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); return L; },

  // The tube's centre line for depth d (cm). Inside the metal tube the tip moves from its top (d = 0) to the opening
  // (d = 15); past it the tip follows the path the model chose (trachea / oesophagus / stopped). The first 2.5 cm
  // past the bar (gc) are stretched or squeezed so the tip reaches the cords exactly at gc.
  tubePath(m, F, gc) {
    const dev = this.DEV.map(F), A = dev[dev.length - 1], Ld = this.len(dev);
    const tipIn = Math.min(m.d, 15) / 15 * Ld;
    const inner = []; for (let L = 0; L < tipIn; L += 4) inner.push(this.along(dev, L));
    inner.push(this.along(dev, tipIn));
    // outside the top of the metal tube: straight on, outward
    const o = [dev[0][0] - dev[1][0], dev[0][1] - dev[1][1]], ol = Math.hypot(o[0], o[1]);
    const outPt = (L) => [dev[0][0] + o[0] / ol * L, dev[0][1] + o[1] / ol * L];
    const outer = [outPt(110), outPt(0)];
    let beyond = [];
    const x = m.d * 10 - 150;
    if (x > 0) {
      const stop = ILMA.Model.STOP[m.path];
      const xm = stop != null ? Math.min(x, stop * 10) : x;
      const P = m.path === 'oeso' ? [A, [14, -24], [60, -30], [150, -40]] : [A, [0, 0], [36, -3], [150, -18]];
      const gcm = gc * 10, dA = Math.hypot(A[0], A[1]) || 1;
      const L = m.path === 'oeso' ? xm : xm <= gcm ? xm * dA / gcm : dA + (xm - gcm);
      let rem = L; beyond = [A];
      for (let i = 1; i < P.length && rem > 0; i++) {
        const l = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]) || 1e-6;
        const t = Math.min(1, rem / l);
        beyond.push([P[i - 1][0] + (P[i][0] - P[i - 1][0]) * t, P[i - 1][1] + (P[i][1] - P[i - 1][1]) * t]);
        rem -= l;
      }
      if (rem > 0) { const a2 = P[P.length - 2], b2 = P[P.length - 1], l = Math.hypot(b2[0] - a2[0], b2[1] - a2[1]); beyond.push([b2[0] + (b2[0] - a2[0]) / l * rem, b2[1] + (b2[1] - a2[1]) / l * rem]); }
    }
    const pts = [...outer, ...inner, ...beyond.slice(1)];
    // the transverse line on the tube, 15 cm from its tip: at the top of the metal tube when d = 15
    const mark = m.d <= 15 ? outPt((15 - m.d) * 10) : null;
    return { pts, tip: pts[pts.length - 1], mark, outPt };
  },

  draw(m, show, gc) {
    if (!this.cv) return;
    const { W, H } = this.frame(), g = this.g, S = this.S;
    g.clearRect(0, 0, W, H);
    const poly = (P, close) => { g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(this.X(p), this.Y(p)) : g.moveTo(this.X(p), this.Y(p)))); if (close) g.closePath(); };
    const stroke = (P, w, col, close) => { g.strokeStyle = col; g.lineWidth = w * S; g.lineJoin = 'round'; g.lineCap = 'round'; poly(P, close); g.stroke(); };
    const label = (t, p, col = '#d6dde3', al = 'left') => { g.fillStyle = col; g.font = `${Math.max(10, 4.6 * S)}px sans-serif`; g.textAlign = al; g.fillText(t, this.X(p), this.Y(p)); };
    // Body: Learning (show) = cut-away; Real-life = the outside only.
    g.fillStyle = show ? '#9c5a50' : '#c99479';
    poly(this.SKIN, true); g.fill();
    stroke(this.SKIN, 1.4, '#e8c2aa', true);
    const al = m ? ILMA.Model.align(m) : { ang: 0, dz: 0, lat: 0, down: false };
    const F = m ? this.tf(m, al) : (p) => p;
    if (show) {
      const fill = (P, col) => { g.fillStyle = col; poly(P, true); g.fill(); };
      // spine (vertebral bodies behind the pharynx)
      for (let i = 0; i < this.SPINE.length - 1; i++) {
        const p = this.SPINE[i], q = this.SPINE[i + 1], mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
        g.save(); g.translate(this.X([mx, my]), this.Y([mx, my])); g.rotate(-Math.atan2(q[1] - p[1], q[0] - p[0]));
        g.fillStyle = '#e6d8bd'; g.beginPath(); g.roundRect(-11 * S, 0, 22 * S, 17 * S, 3 * S); g.fill(); g.restore();
      }
      fill(this.NOSE, '#2a1515');
      fill(this.LUMEN_P, '#140b0b'); fill(this.ORAL, '#1d1010');
      fill(this.LARYNX, '#140b0b');
      fill([...this.OESO, [150, -43], [60, -33], [20, -28]], '#6e2f33');
      fill(this.TONGUE, '#b5524d');
      stroke(this.PALATE, 4, '#e6d8bd'); stroke(this.SOFT, 4, '#c98a80');
      stroke(this.POST, 1.6, '#d29a92');
      stroke(this.THYROID, 2.6, '#cfe0e6'); stroke(this.CRICOID_A, 3.4, '#cfe0e6'); stroke(this.CRICOID_P, 4, '#cfe0e6');
      for (let x = 44; x < 148; x += 8) { const ya = 11 - (x - 34) * 0.15, yp = -19 - (x - 34) * 0.1; stroke([[x, ya], [x + 3, ya - 3]], 2.2, '#cfe0e6'); void yp; }   // tracheal rings (front)
      g.fillStyle = '#e6d8bd'; g.beginPath(); g.arc(this.X([-30, 18]), this.Y([-30, 18]), 3 * S, 0, 7); g.fill();   // hyoid
      stroke([[-2, 8], [3, -8]], 2.2, '#f6f1e6');                                                                // vocal cord
      g.fillStyle = '#b86b62'; g.beginPath(); g.ellipse(this.X([6, -15]), this.Y([6, -15]), 4.5 * S, 3.5 * S, 0, 0, 7); g.fill();   // arytenoid
      label('Tongue', [-68, 28], '#ffd9d0', 'center');
      label('Palate', [-110, 32], '#e6d8bd', 'right'); label('Nose', [-128, 44], '#8c6a62', 'center');
      label('Cords', [6, 6], '#f6f1e6'); label('Trachea', [100, -8]); label('Oesophagus', [100, -34], '#e2a0a0');
      label('Spine', [60, -60], '#e6d8bd', 'center');
      const inMask = m && m.ins;
      const epi = al.down ? this.EPI_DOWN : inMask ? (m.d > 15.3 && m.path !== 'epi' ? this.EPI_LIFT : this.EPI_UP) : this.EPI_UP;
      stroke(epi, 2.8, '#f4b2ac');
      label(al.down ? 'Epiglottis FOLDED DOWN' : 'Epiglottis', [epi[3][0] - 3, epi[3][1] + (al.down ? -6 : 6)], al.down ? '#ff8a7a' : '#ffd9d0', 'right');
    } else {
      label('Real-life: you only see the outside — judge by feel and the monitor', [-45, -100], '#5b3a2c', 'center');
    }
    if (m && m.dev === 'gel') { this.drawGel(m, show, gc, F, { g, S, poly, stroke, label }); return; }
    if (!m || !m.ins) { if (m && m.size) label(`Size ${m.size} mask ready`, [-150, 125], '#d6dde3'); return; }
    // Device: metal tube (outside always; inside only when shown), handle, mask
    const dev = this.DEV.map(F), bowl = this.BOWL.map(F), A = F(this.A);
    const vid = m.dev === 'video';           // 8b-3: video mask — no metal handle, a camera in the bowl
    if (show) {
      g.fillStyle = vid ? 'rgba(120,160,215,0.55)' : 'rgba(150,170,190,0.55)'; poly(bowl, true); g.fill(); stroke(bowl, 1, '#b8c6d4', true);
      stroke(dev, 9, 'rgba(178,190,200,0.55)');
      stroke(dev, 7.4, 'rgba(40,48,56,0.85)');
      // elevating bar: lifted when the tube has pushed it
      const lifted = m.d > 15.2;
      const bar = lifted ? [A, [A[0] - 3, A[1] + 9]] : [A, [A[0] + 8, A[1] + 3]];
      stroke(bar, 1.6, '#e8eef3');
      label(vid ? 'Video mask' : 'Mask', [bowl[3][0], bowl[3][1] - 7], '#b8c6d4', 'center');
      if (vid) { const cp = F([-24, -12]); g.fillStyle = '#7fd3ff'; g.beginPath(); g.arc(this.X(cp), this.Y(cp), 2.2 * S, 0, 7); g.fill(); label('camera', F([-40, -4]), '#7fd3ff', 'center'); }
    } else {
      const outside = dev.filter((p) => p[1] > 68);
      stroke(outside, 9, '#aab6c0');
    }
    if (!vid) { stroke(this.HANDLE.map(F), 6, '#8d99a3'); label('handle', F([-56, 129]), '#c9d2da', 'center'); }
    else label('cable to the screen', F([-90, 132]), '#9fc6ea', 'center');
    // Tube
    let tp = null;
    if (m.d > 0) {
      tp = this.tubePath(m, F, gc);
      if (tp) {
        const pts = show ? tp.pts : tp.pts.filter((p) => p[1] > 68);
        if (pts.length > 1) { stroke(pts, 6.6, '#e9eef2'); stroke(pts, 4.6, '#cfd9e0'); }
        if (show && m.tml > 0 && (m.path === 'trachea' || m.path === 'oeso')) {
          const back = tp.pts.slice().reverse(), seg = [];          // the cuff: 12–36 mm behind the tip
          for (let L = 12; L <= 36; L += 3) seg.push(this.along(back, L));
          stroke(seg, 9, 'rgba(120,180,255,0.6)');
        }
        if (show) { g.fillStyle = '#fff'; g.beginPath(); g.arc(this.X(tp.tip), this.Y(tp.tip), 2 * S, 0, 7); g.fill(); }
      }
      if (tp && tp.mark && (15 - m.d) * 10 < 110) { g.fillStyle = '#111'; const q = tp.mark; g.fillRect(this.X(q) - 4 * S, this.Y(q) - 0.8 * S, 8 * S, 1.6 * S); }
      label(`tube ${m.d.toFixed(1)} cm`, F([-112, 128]), '#fff', 'right');
    }
    if (show && m.lift) label('lifted (Chandy 2)', F([-56, 136]), '#9fe39f', 'center');
  },

  // 8b-2: the GEL-CUFF mask (no handle, no cuff to inflate, bite block at the teeth), the intubation catheter (thin,
  // yellow) and the tube railroaded over it. After the mask comes off the catheter and the tube lie along the same
  // curve (the mask's nominal pose), straightening into the trachea.
  drawGel(m, show, gc, F, d) {
    const { g, S, poly, stroke, label } = d;
    const I = (p) => p, onMask = m.ins && !m.maskOff, TF = onMask ? F : I;
    if (onMask) {
      const dev = this.DEV.slice(1).map(F), bowl = this.BOWL.map(F);
      if (show) {
        g.fillStyle = 'rgba(120,200,150,0.55)'; poly(bowl, true); g.fill(); stroke(bowl, 1, '#a8e0bd', true);
        stroke(dev, 10, 'rgba(120,200,150,0.5)'); stroke(dev, 7, 'rgba(25,55,40,0.85)');
        label('Gel mask', [bowl[3][0], bowl[3][1] - 7], '#a8e0bd', 'center');
      } else stroke(dev.filter((p) => p[1] > 68), 10, '#7fc79a');
      label(`gel mask, size ${m.size}`, F([-100, 104]), '#c9f0d6', 'right');
    } else if (m.size && !m.maskOff) label(`Size ${m.size} gel mask ready`, [-150, 125], '#d6dde3');
    // tube over the catheter (drawn first: the catheter shows through it)
    const e = m.ett;
    if (e && e.state) {
      const past = e.state === 'held' ? gc - 0.4 : e.state === 'oeso' ? 6 : gc + e.b;
      const tp = this.tubePath({ d: 15 + past, path: e.state === 'oeso' ? 'oeso' : 'trachea' }, I, gc);
      const pts = show ? tp.pts : tp.pts.filter((p) => p[1] > 68);
      if (pts.length > 1) { stroke(pts, 6.6, '#e9eef2'); stroke(pts, 4.6, 'rgba(207,217,224,0.75)'); }
      if (show && m.ettCuff && e.state !== 'held') {
        const back = tp.pts.slice().reverse(), seg = [];
        for (let L = 12; L <= 36; L += 3) seg.push(this.along(back, L));
        stroke(seg, 9, 'rgba(120,180,255,0.6)');
      }
      label(`tube ${e.size}.0${e.state === 'held' ? ' — held up' : ' · 22 cm'}`, [-112, 132], '#fff', 'right');
    }
    if (m.aic) {
      const tp = this.tubePath({ d: 15 + gc + m.aic.b, path: m.aic.path === 'oeso' ? 'oeso' : 'trachea' }, TF, gc);
      const pts = show ? tp.pts : tp.pts.filter((p) => p[1] > 68);
      if (pts.length > 1) stroke(pts, 2.4, '#f2c14e');
      if (show) { g.fillStyle = '#f2c14e'; g.beginPath(); g.arc(this.X(tp.tip), this.Y(tp.tip), 1.8 * S, 0, 7); g.fill(); }
      if (!e) label('catheter', [-118, 120], '#f2c14e', 'right');
    }
  },
};
