// view.js — 8f-1: what the operator SEES, drawn on a 2D canvas (#l-view): the open mouth before the blade goes in,
// then the view down a curved blade. No 3D engine on this page.
//
// The picture is built from one number, the exposure x (model.js): an "occluder" (tongue base + epiglottis rim)
// covers the larynx from the top (anterior) down to a line that depends on x. Grade 1: the whole glottis; 2a: the
// back of the cords; 2b: only the arytenoids; 3a: the epiglottis, lifted; 3b: the epiglottis lying on the back wall;
// 4: tongue only. Top of the picture = anterior (the patient's front), as at laryngoscopy.
// Extras: tongue not swept (it flops over the right side), fluid welling up, the tube or bougie, blade tip too deep.

window.LARYNG = window.LARYNG || {};

LARYNG.View = {
  init(canvas) { this.cv = canvas; this.g = canvas.getContext('2d'); this.t = 0; this.size(); },
  size() {
    const r = this.cv.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(1, Math.round(r.width * d)), h = Math.max(1, Math.round(r.height * d));
    if (this.cv.width !== w || this.cv.height !== h) { this.cv.width = w; this.cv.height = h; }
  },

  // Where the occluder's lower edge sits (normalised v, −1 top … +1 bottom) for exposure x.
  occ(x) {
    const T = [[-1, 0.95], [0, 0.62], [0.12, 0.47], [0.38, 0.3], [0.6, 0.02], [0.85, -0.3], [1.1, -0.5]];
    if (x <= T[0][0]) return T[0][1];
    for (let i = 1; i < T.length; i++) if (x <= T[i][0]) { const [a, A] = T[i - 1], [b, B] = T[i]; return A + (B - A) * (x - a) / (b - a); }
    return T[T.length - 1][1];
  },

  // s = { x, zone, epi, swept, fluid, F, tube: {where, stage}, bougie: {where}, chipped, real, lever }
  draw(s, dt) {
    this.size();
    this.t += dt || 0;
    const g = this.g, W = this.cv.width, H = this.cv.height;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#07090b'; g.fillRect(0, 0, W, H);
    if (!s) return;
    const R = Math.min(W * 0.46, H * 0.47), cx = W / 2, cy = H * 0.53;
    // small tremor when lifting hard (a real hand shakes)
    const tr = s.zone !== 'out' ? (s.F > 0.8 ? 1.6 : 0.6) * (W / 900) : 0;
    const jx = Math.sin(this.t * 23) * tr, jy = Math.cos(this.t * 19) * tr;
    const P = (u, v) => [cx + u * R + jx, cy + v * R + jy];
    if (s.zone === 'out') { this.mouth(g, P, R, s); return; }
    if (s.vl) { this.screen(g, W, H, s); return; }          // 8f-2: video laryngoscope — the picture is on its screen

    // ---- the aperture: lips and teeth framing a tunnel ----
    g.save();
    g.beginPath(); g.ellipse(cx, cy, R * 0.98, R * 0.92, 0, 0, Math.PI * 2); g.clip();
    // back wall of the pharynx, lit by the blade's light from above
    let gr = g.createRadialGradient(cx, cy - R * 0.2, R * 0.05, cx, cy, R * 1.05);
    gr.addColorStop(0, '#c46a62'); gr.addColorStop(0.45, '#8e3c38'); gr.addColorStop(0.8, '#3c1715'); gr.addColorStop(1, '#120606');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);

    if (s.zone === 'oeso') { this.oesoView(g, P, R, s); }
    else {
      const vO = this.occ(s.x);
      if (s.x >= 0.12) this.larynx(g, P, R, s, vO);      // grade 3–4: nothing of the larynx is seen, only the back wall
      this.fluid(g, P, R, s);
      this.tools(g, P, R, s, vO);
      this.vtube(g, P, R, s);
      this.occluder(g, P, R, s, vO);
    }
    // the blade itself, its flange on the left
    this.blade(g, P, R, s);
    if (!s.swept) this.tongueFlop(g, P, R);
    // vignette (looking down a tunnel)
    gr = g.createRadialGradient(cx, cy, R * 0.55, cx, cy, R);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.75)');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.restore();
    // lips + upper teeth round the edge
    this.rim(g, cx, cy, R, s);
  },

  // ---- 8f-2: the video laryngoscope's SCREEN: the camera at the blade tip, magnified when close (s.zoom), lens fog
  // (s.fog 0…1) and a lens soiled by fluid (s.dirty). No lips or teeth: the camera is already past them. ----
  screen(g, W, H, s) {
    const sw = Math.min(W * 0.92, H * 1.18), sh = sw * 0.75, x0 = (W - sw) / 2, y0 = (H - sh) / 2 + H * 0.02;
    // the monitor's housing
    g.fillStyle = '#1b1f23'; this.rr(g, x0 - 14, y0 - 14, sw + 28, sh + 40, 18); g.fill();
    g.fillStyle = '#7fe0ff'; g.font = `${Math.round(sh * 0.032)}px ui-monospace, Consolas, monospace`;
    g.fillText(s.vl === 'hyper' ? 'HYPERANGULATED' : 'VIDEO MAC', x0 + 6, y0 + sh + 19);
    g.fillStyle = '#e04040'; g.beginPath(); g.arc(x0 + sw - 12, y0 + sh + 13, 4, 0, Math.PI * 2); g.fill();
    g.save();
    this.rr(g, x0, y0, sw, sh, 8); g.clip();
    const z = s.zoom || 1, R = sh * 0.5 * z, cx = x0 + sw / 2, cy = y0 + sh * (0.5 + 0.1 * (z - 1));
    const tr = (s.F > 0.8 ? 1.2 : 0.4) * (W / 900);
    const jx = Math.sin(this.t * 23) * tr, jy = Math.cos(this.t * 19) * tr;
    const P = (u, v) => [cx + u * R + jx, cy + v * R + jy];
    let gr = g.createRadialGradient(cx, cy - R * 0.1, R * 0.05, cx, cy, R * 1.4);
    gr.addColorStop(0, '#d0766c'); gr.addColorStop(0.5, '#93423d'); gr.addColorStop(1, '#2a0e0c');
    g.fillStyle = gr; g.fillRect(x0, y0, sw, sh);
    if (s.zone === 'oeso') this.oesoView(g, P, R, s);
    else {
      const vO = this.occ(s.x);
      if (s.x >= 0.12) this.larynx(g, P, R, s, vO);
      this.fluid(g, P, R, s);
      this.tools(g, P, R, s, vO);
      this.vtube(g, P, R, s);
      this.occluder(g, P, R, s, vO);
    }
    // the blade's tip at the top edge of the picture
    g.fillStyle = 'rgba(30,34,38,0.9)';
    g.beginPath(); g.moveTo(...P(-0.35, -1.6)); g.lineTo(...P(0.35, -1.6)); g.quadraticCurveTo(...P(0.3, this.occ(s.x) - 0.45), ...P(0, this.occ(s.x) - 0.42));
    g.quadraticCurveTo(...P(-0.3, this.occ(s.x) - 0.45), ...P(-0.35, -1.6)); g.fill();
    // wide-angle vignette
    gr = g.createRadialGradient(cx, y0 + sh / 2, sh * 0.35, cx, y0 + sh / 2, sw * 0.62);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,0.8)');
    g.fillStyle = gr; g.fillRect(x0, y0, sw, sh);
    // lens fog: milky haze; soiled lens: brown blur with smears
    if (s.fog) { g.fillStyle = `rgba(235,238,240,${0.75 * s.fog})`; g.fillRect(x0, y0, sw, sh); }
    if (s.dirty) {
      g.fillStyle = 'rgba(92,62,30,0.93)'; g.fillRect(x0, y0, sw, sh);
      g.fillStyle = 'rgba(170,140,60,0.35)';
      for (let i = 0; i < 7; i++) { g.beginPath(); g.ellipse(x0 + sw * (0.15 + 0.11 * i), y0 + sh * (0.3 + 0.07 * (i % 4)), sw * 0.09, sh * 0.06, i, 0, Math.PI * 2); g.fill(); }
    }
    g.restore();
  },
  rr(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); },

  // the tube being steered on a video blade (before it is through): tip at tx (left/right of the glottis) and
  // below the glottis if it aims too low
  vtube(g, P, R, s) {
    const vt = s.vt; if (!vt || vt.stage === 'through') return;
    let u, v;
    if (vt.hung) { u = 0; v = -0.05; }
    else if (vt.below) { u = vt.tx * 0.6; v = 0.42; }
    else if (vt.stage === 'glottis') { u = vt.tx * 0.5; v = 0.12; }
    else { u = 0.32 + vt.tx; v = 0.62; }
    g.lineCap = 'round';
    g.strokeStyle = 'rgba(232,240,245,0.95)'; g.lineWidth = R * 0.13;
    g.beginPath(); g.moveTo(...P(1.2, 1.25)); g.quadraticCurveTo(...P(u + 0.45, v + 0.5), ...P(u, v)); g.stroke();
    g.strokeStyle = 'rgba(40,80,170,0.9)'; g.lineWidth = R * 0.014;
    g.beginPath(); g.moveTo(...P(1.2, 1.2)); g.quadraticCurveTo(...P(u + 0.42, v + 0.46), ...P(u - 0.02, v - 0.02)); g.stroke();
    // bevel: a dark open end
    g.fillStyle = 'rgba(30,20,20,0.8)'; g.beginPath(); g.ellipse(...P(u, v), R * 0.05, R * 0.03, -0.7, 0, Math.PI * 2); g.fill();
  },

  // ---- before the blade: the open mouth, looking from above the head ----
  mouth(g, P, R, s) {
    const [cx, cy] = P(0, 0);
    g.save();
    // face skin
    let gr = g.createRadialGradient(cx, cy, R * 0.3, cx, cy, R * 1.6);
    gr.addColorStop(0, '#d9a587'); gr.addColorStop(1, '#5a3a2c');
    g.fillStyle = gr; g.beginPath(); g.ellipse(cx, cy, R * 1.5, R * 1.2, 0, 0, Math.PI * 2); g.fill();
    // open mouth: dark oval, tongue, uvula (seen upside down: upper teeth at the BOTTOM from the head end)
    const mw = R * 0.55 * (s.mouth || 1), mh = R * 0.42 * (s.mouth || 1);
    g.fillStyle = '#b55a58'; g.beginPath(); g.ellipse(cx, cy, mw * 1.12, mh * 1.18, 0, 0, Math.PI * 2); g.fill();   // lips
    g.fillStyle = '#2a0b0b'; g.beginPath(); g.ellipse(cx, cy, mw, mh, 0, 0, Math.PI * 2); g.fill();
    g.save(); g.beginPath(); g.ellipse(cx, cy, mw, mh, 0, 0, Math.PI * 2); g.clip();
    // soft palate + uvula toward the bottom (the patient's upper jaw is nearer the operator)
    g.fillStyle = '#a8504c'; g.beginPath(); g.ellipse(cx, cy + mh * 0.75, mw * 0.95, mh * 0.55, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#c4635c'; g.beginPath(); g.ellipse(cx, cy + mh * 0.18, mw * 0.09, mh * 0.2, 0, 0, Math.PI * 2); g.fill();
    // tongue from the top (lower jaw)
    gr = g.createLinearGradient(cx, cy - mh, cx, cy + mh * 0.1);
    gr.addColorStop(0, '#d97b74'); gr.addColorStop(1, '#a5443f');
    g.fillStyle = gr; g.beginPath(); g.ellipse(cx, cy - mh * 0.55, mw * 0.85, mh * 0.62, 0, 0, Math.PI * 2); g.fill();
    g.restore();
    // teeth: upper row at the bottom, lower row at the top
    this.teethRow(g, cx, cy + mh * 0.98, mw * 0.8, R * 0.07, 1, s.chipped);
    this.teethRow(g, cx, cy - mh * 0.98, mw * 0.7, R * 0.055, -1, false);
    g.restore();
  },
  teethRow(g, cx, y, half, h, dir, chipped) {
    const n = 8, w = (half * 2) / n;
    for (let i = 0; i < n; i++) {
      const x = cx - half + i * w + w * 0.08, mid = Math.abs(i - (n - 1) / 2) < 1;
      if (chipped && i === 3) { g.fillStyle = '#efe7d2'; g.fillRect(x, y - (dir > 0 ? 0 : h * 0.45), w * 0.84, h * 0.45); continue; }
      const hh = h * (mid ? 1.15 : 0.85);
      g.fillStyle = '#f3ecda'; g.fillRect(x, dir > 0 ? y - hh * 0.1 : y - hh * 0.9, w * 0.84, hh);
      g.fillStyle = 'rgba(120,100,70,0.35)'; g.fillRect(x + w * 0.78, dir > 0 ? y - hh * 0.1 : y - hh * 0.9, w * 0.06, hh);
    }
  },

  // ---- larynx: glottis, cords, arytenoids, folds, oesophageal inlet ----
  larynx(g, P, R, s, vO) {
    const vA = -0.32, vP = 0.3;                // anterior commissure, posterior commissure
    // piriform fossae (darker pockets each side)
    g.fillStyle = 'rgba(40,8,8,0.75)';
    for (const sd of [-1, 1]) { const [x, y] = P(sd * 0.48, 0.12); g.beginPath(); g.ellipse(x, y, R * 0.12, R * 0.3, sd * 0.25, 0, Math.PI * 2); g.fill(); }
    // aryepiglottic folds: a ring from the epiglottis down to the arytenoids
    g.fillStyle = '#c97a70';
    g.beginPath();
    let p = P(0, vA - 0.18); g.moveTo(...p);
    p = P(-0.36, vA + 0.05); let q = P(-0.38, vP - 0.05); g.bezierCurveTo(...p, ...q, ...P(-0.17, vP + 0.12));
    g.quadraticCurveTo(...P(0, vP + 0.2), ...P(0.17, vP + 0.12));
    p = P(0.38, vP - 0.05); q = P(0.36, vA + 0.05); g.bezierCurveTo(...p, ...q, ...P(0, vA - 0.18));
    g.fill();
    // glottis: dark triangle, apex anterior (top)
    const open = 0.17;
    g.fillStyle = '#1a0405';
    g.beginPath(); g.moveTo(...P(0, vA)); g.lineTo(...P(-open, vP)); g.quadraticCurveTo(...P(0, vP + 0.04), ...P(open, vP)); g.closePath(); g.fill();
    // tracheal rings deep in the glottis
    g.save(); g.beginPath(); g.moveTo(...P(0, vA)); g.lineTo(...P(-open, vP)); g.quadraticCurveTo(...P(0, vP + 0.04), ...P(open, vP)); g.closePath(); g.clip();
    g.strokeStyle = 'rgba(210,150,140,0.28)'; g.lineWidth = R * 0.012;
    for (let i = 0; i < 4; i++) { const [x, y] = P(0, vA + 0.25 + i * 0.07); g.beginPath(); g.ellipse(x, y, R * (0.05 + i * 0.03), R * 0.03, 0, 0, Math.PI); g.stroke(); }
    g.restore();
    // vocal cords: pearly white bands forming the V
    g.strokeStyle = '#f2ece4'; g.lineCap = 'round'; g.lineWidth = R * 0.03;
    for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(...P(sd * 0.01, vA + 0.02)); g.lineTo(...P(sd * (open - 0.03), vP - 0.02)); g.stroke(); }
    // false cords (pink, lateral)
    g.strokeStyle = '#d88c82'; g.lineWidth = R * 0.05;
    for (const sd of [-1, 1]) { g.beginPath(); g.moveTo(...P(sd * 0.07, vA + 0.02)); g.lineTo(...P(sd * (open + 0.06), vP - 0.04)); g.stroke(); }
    // arytenoids (two rounded bumps) and the interarytenoid notch
    for (const sd of [-1, 1]) {
      const [x, y] = P(sd * 0.12, vP + 0.07);
      const gg = g.createRadialGradient(x - R * 0.02, y - R * 0.02, 1, x, y, R * 0.09);
      gg.addColorStop(0, '#f0b0a4'); gg.addColorStop(1, '#b76259');
      g.fillStyle = gg; g.beginPath(); g.ellipse(x, y, R * 0.085, R * 0.065, 0, 0, Math.PI * 2); g.fill();
    }
    // oesophageal inlet: a dark slit behind (below) the arytenoids
    g.fillStyle = '#250707'; g.beginPath(); const [ox, oy] = P(0, vP + 0.3); g.ellipse(ox, oy, R * 0.16, R * 0.035, 0, 0, Math.PI * 2); g.fill();
  },

  // ---- tongue base + epiglottis covering the larynx from the top ----
  occluder(g, P, R, s, vO) {
    const x = s.x;
    // epiglottis: lifted (rim at the occluder edge) for x ≥ 0.12, hanging down over the glottis below that
    if (x >= -0.05) {
      const hang = x < 0.12 ? Math.min(1, (0.12 - x) / 0.17) : 0;   // 0 lifted … 1 lying on the back wall
      const tipV = vO + 0.04 + hang * 0.18;
      const top = vO - 0.35;
      const gr = g.createLinearGradient(...P(0, top), ...P(0, tipV));
      gr.addColorStop(0, '#b45e56'); gr.addColorStop(1, '#e7a397');
      g.fillStyle = gr;
      g.beginPath();
      const wE = 0.34;    // epiglottis: a curled leaf, narrower than the tongue base
      g.moveTo(...P(-wE, top));
      g.bezierCurveTo(...P(-wE, tipV - 0.12), ...P(-0.12, tipV + 0.01), ...P(0, tipV));
      g.bezierCurveTo(...P(0.12, tipV + 0.01), ...P(wE, tipV - 0.12), ...P(wE, top));
      g.closePath(); g.fill();
      g.strokeStyle = 'rgba(255,215,205,0.6)'; g.lineWidth = R * 0.012;
      g.beginPath(); g.moveTo(...P(-wE + 0.03, tipV - 0.12)); g.bezierCurveTo(...P(-0.12, tipV - 0.005), ...P(0.12, tipV - 0.005), ...P(wE - 0.03, tipV - 0.12)); g.stroke();
      vO = top + 0.05;
    }
    // tongue base: a fleshy mass above, pushed up by the blade
    const gr = g.createLinearGradient(...P(0, -1), ...P(0, vO));
    gr.addColorStop(0, '#7d2f2b'); gr.addColorStop(0.7, '#c86a60'); gr.addColorStop(1, '#de8b80');
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(...P(-1.1, -1.1)); g.lineTo(...P(-1.1, vO - 0.08));
    g.bezierCurveTo(...P(-0.55, vO + 0.06), ...P(0.55, vO + 0.06), ...P(1.1, vO - 0.08)); g.lineTo(...P(1.1, -1.1)); g.closePath(); g.fill();
    // glistening highlight
    g.strokeStyle = 'rgba(255,230,220,0.25)'; g.lineWidth = R * 0.02;
    g.beginPath(); g.moveTo(...P(-0.5, vO - 0.12)); g.bezierCurveTo(...P(-0.2, vO - 0.04), ...P(0.2, vO - 0.04), ...P(0.45, vO - 0.12)); g.stroke();
  },

  // tongue not swept: it bulges over the right side of the view (patient's right = picture left? No — the blade
  // went in the midline and the tongue spills to the RIGHT of the blade, the picture's right)
  tongueFlop(g, P, R) {
    const gr = g.createRadialGradient(...P(0.55, 0.1), R * 0.1, ...P(0.55, 0.1), R * 0.8);
    gr.addColorStop(0, '#d98278'); gr.addColorStop(1, '#8a3631');
    g.fillStyle = gr;
    g.beginPath(); g.ellipse(...P(0.62, 0.05), R * 0.62, R * 0.85, -0.15, 0, Math.PI * 2); g.fill();
  },

  // ---- the blade: a lit metal band from the top, flange down its left side ----
  blade(g, P, R, s) {
    const vO = s.zone === 'oeso' ? 0.2 : this.occ(s.x);
    const tipV = Math.max(-0.62, vO - 0.3);
    const gr = g.createLinearGradient(...P(-0.5, 0), ...P(0.15, 0));
    gr.addColorStop(0, '#5b6168'); gr.addColorStop(0.5, '#cfd6dc'); gr.addColorStop(1, '#8c949b');
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(...P(-0.5, -1.05)); g.lineTo(...P(0.14, -1.05));
    g.quadraticCurveTo(...P(0.08, (tipV - 1) / 2), ...P(-0.02, tipV));
    g.quadraticCurveTo(...P(-0.14, tipV + 0.05), ...P(-0.26, tipV));
    g.quadraticCurveTo(...P(-0.36, (tipV - 1) / 2), ...P(-0.5, -1.05));
    g.fill();
    // flange: a darker wall on the left
    g.fillStyle = '#3d4247';
    g.beginPath(); g.moveTo(...P(-0.66, -1.05)); g.lineTo(...P(-0.5, -1.05)); g.quadraticCurveTo(...P(-0.38, (tipV - 1) / 2), ...P(-0.28, tipV + 0.05));
    g.lineTo(...P(-0.4, tipV + 0.12)); g.closePath(); g.fill();
    // light near the tip
    const [lx, ly] = P(-0.17, tipV - 0.18);
    const lg = g.createRadialGradient(lx, ly, 0, lx, ly, R * 0.22);
    lg.addColorStop(0, 'rgba(255,255,235,0.95)'); lg.addColorStop(0.2, 'rgba(255,250,220,0.4)'); lg.addColorStop(1, 'rgba(255,250,220,0)');
    g.fillStyle = lg; g.beginPath(); g.arc(lx, ly, R * 0.22, 0, Math.PI * 2); g.fill();
  },

  // ---- fluid (regurgitation) pooling at the back (bottom of the picture) ----
  fluid(g, P, R, s) {
    if (!s.fluid) return;
    const top = 0.85 - 0.75 * Math.min(1, s.fluid);
    const gr = g.createLinearGradient(...P(0, top), ...P(0, 1));
    gr.addColorStop(0, 'rgba(196,180,70,0.85)'); gr.addColorStop(1, 'rgba(120,110,40,0.95)');
    g.fillStyle = gr;
    g.beginPath(); g.moveTo(...P(-1.1, 1.1));
    for (let i = 0; i <= 20; i++) { const u = -1.1 + i * 0.11; g.lineTo(...P(u, top + Math.sin(i * 1.7 + this.t * 3) * 0.015)); }
    g.lineTo(...P(1.1, 1.1)); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,220,0.6)';
    for (let i = 0; i < 6; i++) { const u = -0.4 + ((i * 0.37 + this.t * 0.05) % 0.8), v = top + 0.05 + (i % 3) * 0.05; g.beginPath(); g.arc(...P(u, v), R * 0.012, 0, Math.PI * 2); g.fill(); }
  },

  // ---- the tube / bougie, coming in from the right corner of the mouth ----
  tools(g, P, R, s, vO) {
    const to = (w) => (w === 'trachea' ? [0, 0.05] : w === 'oeso' ? [0.02, 0.6] : [0.08, -0.2]);
    if (s.bougie) {
      const [u, v] = to(s.bougie.where);
      g.strokeStyle = '#e8d36a'; g.lineCap = 'round'; g.lineWidth = R * 0.035;
      g.beginPath(); g.moveTo(...P(0.95, 0.95)); g.quadraticCurveTo(...P(0.4, 0.5), ...P(u + 0.03, v - 0.05)); g.stroke();
      g.lineWidth = R * 0.03; g.beginPath(); g.moveTo(...P(u + 0.03, v - 0.05)); g.lineTo(...P(u - 0.02, v - 0.1)); g.stroke();
    }
    if (s.tube) {
      const [u, v] = to(s.tube.where);
      const e = P(u, v);
      g.lineCap = 'round';
      g.strokeStyle = 'rgba(230,240,245,0.92)'; g.lineWidth = R * 0.12;
      g.beginPath(); g.moveTo(...P(1.05, 1.0)); g.quadraticCurveTo(...P(0.45, 0.6), ...e); g.stroke();
      g.strokeStyle = 'rgba(40,80,170,0.9)'; g.lineWidth = R * 0.012;
      g.beginPath(); g.moveTo(...P(1.05, 0.95)); g.quadraticCurveTo(...P(0.45, 0.55), ...P(u, v - 0.04)); g.stroke();
      g.fillStyle = 'rgba(200,225,240,0.55)'; g.beginPath(); g.ellipse(...P(u + 0.1, v + 0.1), R * 0.1, R * 0.07, -0.6, 0, Math.PI * 2); g.fill();
    }
  },

  // ---- blade too deep: the larynx is lifted out of view, a puckered oesophagus ahead ----
  oesoView(g, P, R) {
    g.fillStyle = '#a2463f';
    g.beginPath(); g.ellipse(...P(0, 0.2), R * 0.7, R * 0.6, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#3a0c0b'; g.lineWidth = R * 0.03; g.lineCap = 'round';
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + 0.3; g.beginPath(); g.moveTo(...P(0, 0.25)); g.lineTo(...P(Math.cos(a) * 0.16, 0.25 + Math.sin(a) * 0.12)); g.stroke(); }
    g.strokeStyle = 'rgba(255,210,200,0.25)'; g.lineWidth = R * 0.015;
    for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(...P(0, 0.25), R * (0.25 + i * 0.1), R * (0.18 + i * 0.08), 0, 0.2, Math.PI - 0.2); g.stroke(); }
  },

  // lips and upper teeth around the view (the blade lies against the upper incisors at the top)
  rim(g, cx, cy, R, s) {
    g.save();
    g.lineWidth = R * 0.1; g.strokeStyle = '#9b4a46';
    g.beginPath(); g.ellipse(cx, cy, R * 1.03, R * 0.97, 0, 0, Math.PI * 2); g.stroke();
    g.lineWidth = R * 0.06; g.strokeStyle = '#1a0f0d';
    g.beginPath(); g.ellipse(cx, cy, R * 1.11, R * 1.05, 0, 0, Math.PI * 2); g.stroke();
    // upper incisors at the top of the opening, the blade resting just right of them
    const y = cy - R * 0.93, w = R * 0.11;
    for (let i = -2; i <= 1; i++) {
      if (s.chipped && i === 0) { g.fillStyle = '#efe7d2'; g.fillRect(cx + i * w * 1.05 - w * 0.3, y - R * 0.02, w * 0.95, R * 0.045); continue; }
      g.fillStyle = '#f3ecda'; g.fillRect(cx + i * w * 1.05 - w * 0.3, y - R * 0.02, w * 0.95, R * 0.09);
    }
    if (s.lever) { g.fillStyle = 'rgba(255,80,60,0.35)'; g.beginPath(); g.arc(cx - R * 0.15, y + R * 0.03, R * 0.12, 0, Math.PI * 2); g.fill(); }
    g.restore();
  },
};
