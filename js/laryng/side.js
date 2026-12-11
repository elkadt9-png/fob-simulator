// side.js — 8f-1: a small SIDE DRAWING of the patient (#l-side, an inset): head position (flat, sniffing, ramped,
// neutral in line), the laryngoscope, and the operator's line of sight to the larynx — green when it reaches the
// glottis, red when the tongue is in the way. It teaches why position matters: the same patient, a different view.
// Schematic only: proportions are not anatomical measurements.

window.LARYNG = window.LARYNG || {};

LARYNG.Side = {
  init(cv) { this.cv = cv; this.g = cv.getContext('2d'); },

  // s = { pos, k (case), x, inBlade, F, burp, cric, collarOpen, inlineHeld, tube }
  draw(s) {
    const cv = this.cv, g = this.g, r = cv.getBoundingClientRect(), d = Math.min(2, window.devicePixelRatio || 1);
    const W = Math.max(1, Math.round(r.width * d)), H = Math.max(1, Math.round(r.height * d));
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#0d1114'; g.fillRect(0, 0, W, H);
    if (!s) return;
    const k = s.k, sc = Math.min(W / 260, H / 190);
    g.setTransform(sc, 0, 0, sc, (W - 260 * sc) / 2, (H - 190 * sc) / 2);
    const obese = k.id === 'obese', fixed = k.id === 'as';
    // posture by head position (degrees): torso tilt, pillow height, neck flexion, head extension
    let tilt = 0, pillow = 0, flex = 0, ext = 0;
    if (s.pos === 'sniff') { pillow = 12; flex = 30; ext = 18; }
    if (s.pos === 'ramp') { tilt = 20; pillow = 8; flex = 22; ext = 15; }
    if (s.pos === 'flat') { ext = 4; }
    if (fixed) { tilt = 0; pillow = 18; flex = 45; ext = -22; }
    const base = 168, rad = Math.PI / 180;
    // table
    g.fillStyle = '#2a3036'; g.fillRect(0, base, 260, 8);
    // torso (body to the right), raised at the shoulders by the ramp
    const th = obese ? 50 : 32, lift = Math.sin(tilt * rad) * 46;
    const Sx = 150, Sy = base - th - lift;
    // wedge / pillow under the head (and the shoulders when ramped)
    const hr = 24, hb = base - pillow - lift * 0.85;          // bottom of the head
    if (pillow || tilt) { g.fillStyle = '#c9c2b0'; g.beginPath(); g.moveTo(30, base); g.lineTo(30, hb); g.lineTo(Sx + 10, Sy + th * 0.5); g.lineTo(Sx + 60, base); g.closePath(); g.fill(); }
    g.fillStyle = '#6f8592';
    g.beginPath(); g.moveTo(262, base); g.lineTo(262, base - th); g.lineTo(Sx + 12, Sy); g.quadraticCurveTo(Sx - 4, Sy + 4, Sx - 4, Sy + th * 0.6); g.lineTo(Sx + 4, base); g.closePath(); g.fill();
    if (obese) { g.fillStyle = '#7a909c'; g.beginPath(); g.ellipse(Sx + 44, Sy - 2, 34, 15, -0.1, 0, Math.PI * 2); g.fill(); }
    // head: resting on the pillow, rotated by extension (chin up = counter-clockwise on screen)
    const Hx = 72, Hy = hb - hr, ha = (-ext + (fixed ? 0 : flex * 0.1)) * rad;
    const R2 = (x, y) => [Hx + Math.cos(ha) * x - Math.sin(ha) * y, Hy + Math.sin(ha) * x + Math.cos(ha) * y];
    // neck: from under the jaw to the shoulders
    const N0 = R2(hr * 0.55, hr * 0.15), N1 = [Sx - 2, Sy + th * 0.45];
    g.strokeStyle = '#d2a183'; g.lineWidth = obese ? 30 : 24; g.lineCap = 'round';
    g.beginPath(); g.moveTo(...N0); g.lineTo(...N1); g.stroke();
    g.save(); g.translate(Hx, Hy); g.rotate(ha);
    g.fillStyle = '#d9a98a'; g.beginPath(); g.ellipse(0, 0, hr * 1.15, hr, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(-6, -hr + 1, 5, 6, 0, 0, Math.PI * 2); g.fill();                         // nose
    g.beginPath(); g.ellipse(hr * 0.8, -hr * 0.62, 8, 6, 0.5, 0, Math.PI * 2); g.fill();              // chin
    g.fillStyle = '#5a2020'; g.beginPath(); g.ellipse(hr * 0.35, -hr + 3, 5, 3, 0.2, 0, Math.PI * 2); g.fill();  // mouth
    g.restore();
    const M = R2(hr * 0.35, -hr + 3);
    // larynx: on the front of the neck, a third of the way down
    const nt = obese ? 15 : 12, ux = N1[0] - N0[0], uy = N1[1] - N0[1], ul = Math.hypot(ux, uy);
    const Lx = N0[0] + ux * 0.35 + (uy / ul) * nt, Ly = N0[1] + uy * 0.35 - (ux / ul) * nt;
    // collar
    if (k.collar) { g.strokeStyle = s.collarOpen ? 'rgba(240,160,60,0.45)' : '#f0a03c'; g.lineWidth = obese ? 32 : 26; g.globalAlpha = 0.85; g.beginPath(); g.moveTo(N0[0], N0[1]); g.lineTo(N1[0], N1[1]); g.stroke(); g.globalAlpha = 1; }
    // operator's eye, above and beyond the head
    const E = [22, 34];
    g.fillStyle = '#eef'; g.beginPath(); g.arc(E[0], E[1], 4, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#9aa3ab'; g.font = '10px sans-serif'; g.fillText('your eye', E[0] - 10, E[1] - 9);
    // laryngoscope: handle up-left from the mouth, blade curving down toward the larynx
    if (s.inBlade) {
      const lift = s.F || 0;
      g.strokeStyle = '#c9d0d6'; g.lineWidth = 6; g.lineCap = 'round';
      g.beginPath(); g.moveTo(M[0] - 2, M[1] - 2); g.lineTo(M[0] - 14 - lift * 4, M[1] - 30 - lift * 2); g.stroke();
      g.lineWidth = 3; g.beginPath(); g.moveTo(M[0], M[1]); g.quadraticCurveTo(M[0] + 14, M[1] + 6, Lx - 8, Ly - 3); g.stroke();
      if (lift > 0.2) {   // lift arrow, along the handle (up and away)
        g.strokeStyle = '#7fd07f'; g.lineWidth = 2;
        g.beginPath(); g.moveTo(M[0] - 22, M[1] - 40); g.lineTo(M[0] - 32, M[1] - 56); g.stroke();
        g.beginPath(); g.moveTo(M[0] - 32, M[1] - 56); g.lineTo(M[0] - 33, M[1] - 47); g.moveTo(M[0] - 32, M[1] - 56); g.lineTo(M[0] - 25, M[1] - 51); g.stroke();
      }
    }
    // line of sight: eye → mouth → larynx; green if the glottis is seen
    const seen = s.inBlade && s.x >= 0.38, part = s.inBlade && s.x >= 0.12;
    g.setLineDash([4, 3]); g.lineWidth = 1.6;
    g.strokeStyle = seen ? '#7fe08f' : part ? '#f2d27a' : '#ff8a7a';
    g.beginPath(); g.moveTo(E[0], E[1]); g.lineTo(M[0], M[1]); g.lineTo(Lx, Ly); g.stroke();
    g.setLineDash([]);
    g.fillStyle = '#fff'; g.beginPath(); g.arc(Lx, Ly, 3.2, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#9aa3ab'; g.fillText('larynx', Lx + 5, Ly + 14);
    // hands on the neck
    if (s.burp) { g.fillStyle = '#7fb0ff'; g.font = 'bold 10px sans-serif'; g.fillText('BURP ↓', Lx - 10, Ly - 10); }
    if (s.cric) { g.fillStyle = '#ffb07f'; g.font = 'bold 10px sans-serif'; g.fillText('cricoid ↓', Lx + 4, Ly - 22); }
    if (s.pos === 'inline' && s.inlineHeld) { g.fillStyle = '#f0a03c'; g.font = 'bold 10px sans-serif'; g.fillText('held in line', Hx - 30, Hy - hr - 8); }
    g.fillStyle = '#c9d2da'; g.font = '11px sans-serif';
    const name = { flat: 'Flat, no pillow', sniff: 'Sniffing position', ramp: 'Ramped (ear to sternum)', inline: 'Neutral, in line' }[s.pos] || '';
    g.fillText(fixed ? 'Fixed flexed neck' : name, 8, 14);
    if (s.dev && s.dev !== 'mac') { g.fillStyle = '#7fe0ff'; g.font = '10px sans-serif'; g.fillText(s.dev === 'hyper' ? 'hyperangulated video blade' : 'video Mac blade', 8, 27); }
  },
};
