// mouth.js (blocks) — the GLOSSOPHARYNGEAL nerve block, in a drawn view into the open mouth (R4b).
//
// Looking into the patient's mouth (patient's RIGHT on the LEFT of the screen). A tongue blade holds the tongue
// down and to the other side; the anterior tonsillar pillar (palatoglossal arch) curves down to meet the side of
// the tongue. The lingual branch of the glossopharyngeal nerve lies just under the mucosa at the BASE of that
// pillar (anterior approach).
//   Injection: click where the needle goes in, ↑ / ↓ to advance / withdraw, A aspirate, I inject.
//     Target: within ~5 mm of the base of the pillar, 2–5 mm deep (submucosal). Deeper than 7 mm = the internal
//     carotid artery (lateral / behind) → bright red blood. Higher up the pillar = the tonsillar fossa (partial,
//     more vascular). The tongue / palate = no block. The back wall of the pharynx = a GAG.
//   Pledgets: lidocaine-soaked swabs held at the base of each pillar with Krause forceps for 5 minutes —
//     no needle, no carotid risk, but a less complete block.
// ASSUMPTIONS (see CLAUDE.md R4b): 2 mL lidocaine 2 % (40 mg) per side; pledgets 40 mg per side, numbness 0.7.

window.BLK = window.BLK || {};

BLK.Mouth = {
  // Drawing space: 1000 × 700 units, mapped into the area right of the panel.
  TARGET: { right: [348, 506], left: [652, 506] },   // base of the anterior pillar (patient's right / left)
  SCALE_MM: 8,                                         // drawing units per mm (for "how close")

  init(host) {
    this.host = host;
    this.cv = document.getElementById('b-mouth');
    this.g = this.cv.getContext('2d');
    this.marks = [];          // blebs / pledgets drawn on the mucosa
    this.needle = null;       // { u, v, d, side }
    this.hover = null;
    const pt = (e) => {
      const r = this.cv.getBoundingClientRect(), s = this.map;
      return [(e.clientX - r.left - s.ox) / s.k, (e.clientY - r.top - s.oy) / s.k];
    };
    this.cv.addEventListener('pointermove', (e) => { this.hover = pt(e); this.host.showFeel(this.region(...this.hover, 0)); this.draw(); });
    this.cv.addEventListener('pointerdown', (e) => this.click(...pt(e)));
    window.addEventListener('resize', () => this.visible && this.draw());
  },

  show(on) {
    this.visible = on;
    this.cv.hidden = !on;
    if (on) this.draw();
  },

  reset() { this.marks = []; this.needle = null; if (this.visible) this.draw(); },

  // ---- What is at (u, v) (drawing units), d mm deep? ----
  region(u, v, d) {
    const R = (id, name, text, o = {}) => ({ id, name, text, asp: 'none', zone: 'tissue', ok: false, ...o });
    const side = u < 500 ? 'right' : 'left';
    const T = this.TARGET[side];
    const dist = Math.hypot(u - T[0], v - T[1]) / this.SCALE_MM;        // mm from the base of the pillar
    const inMouth = ((u - 500) / 330) ** 2 + ((v - 370) / 250) ** 2 < 1;
    if (!inMouth) return R('outside', 'Outside the mouth', 'Lips and face.');
    const back = ((u - 500) / 125) ** 2 + ((v - 345) / 95) ** 2 < 1;
    if (dist < 5.5) {
      if (d < 1.5) return R('mucosa', `Base of the ${side.toUpperCase()} anterior pillar`, 'Where the palatoglossal fold meets the side of the tongue — the target. Go 2–5 mm under the mucosa.', { side, ok: true });
      if (d <= 5) return R('gpTarget', `Submucosa, base of the ${side} pillar ✔`, 'The lingual branch of the glossopharyngeal nerve runs here. Aspirate, then inject.', { side, zone: 'gpTarget', ok: true });
      if (d <= 7) return R('gpDeep', 'A little deep', 'Into the muscle of the pillar — the nerve is more superficial. The carotid is not far.', { side, zone: 'gpPartial' });
      return R('carotid', 'TOO DEEP — internal carotid', 'The internal carotid artery lies about 1 cm lateral and behind the tonsillar bed.', { side, asp: 'bigblood', zone: 'carotid' });
    }
    // Along the pillar, higher up: the tonsillar fossa.
    const pillar = this.pillarDist(u, v, side) / this.SCALE_MM;
    if (pillar < 4 && v < T[1] - 20) {
      if (d < 1.5) return R('pillar', `${side.toUpperCase()} anterior pillar, higher up`, 'On the pillar beside the tonsil — the BASE of the pillar (lower) is the target.', { side });
      if (d <= 5) return R('tonsil', 'Tonsillar fossa', 'Too high: a less reliable block, and the tonsillar vessels are here.', { side, zone: 'gpPartial', asp: d > 3.5 ? 'blood' : 'none' });
      return R('carotid', 'TOO DEEP — internal carotid', 'Deep to the tonsillar bed: the internal carotid artery.', { side, asp: 'bigblood', zone: 'carotid' });
    }
    if (back) return R('backwall', 'Back wall of the pharynx', 'Touching here sets off the GAG reflex — and it is not where the nerve is.', { gag: true });
    if (v < 300) return R('palate', 'Soft palate / uvula', 'No block here.');
    if (v > 400 && Math.abs(u - 500) < 150) return R('tongue', 'Tongue (held down by the blade)', 'Injecting into the tongue blocks nothing useful.');
    return R('mucosa2', 'Side of the mouth', 'Mucosa — follow the pillar down to where it meets the tongue.');
  },

  // Distance (drawing units) from the anterior pillar curve on one side.
  pillarDist(u, v, side) {
    let best = 1e9;
    for (let i = 0; i <= 20; i++) {
      const p = this.pillarPt(i / 20, side);
      best = Math.min(best, Math.hypot(u - p[0], v - p[1]));
    }
    return best;
  },
  pillarPt(t, side) {   // t = 0 at the palate, 1 at the base
    const s = side === 'right' ? -1 : 1;
    const x = 500 + s * (70 + 85 * Math.sin(t * Math.PI / 2) + 4 * t);
    const y = 225 + 281 * t;
    return [x, y];
  },

  // ---- Actions (called by main.js through the action buttons / keys) ----
  click(u, v) {
    const H = this.host, B = H.blocks.gp;
    if (B.finished) { H.say('This block is finished — "Do this block again" to repeat it.', 'info'); return; }
    const r = this.region(u, v, 0);
    if (r.id === 'outside') return;
    if (r.gag) { B.ev.gags++; FX.gag && FX.gag(); H.say('Patient GAGS — that was the back wall of the pharynx.', 'warn'); H.shake = 1; return; }
    if (B.tech === 'pledget') { this.pledget(u, v, r); return; }
    if (this.needle) { H.say('Take the needle out first (O), then choose a new spot.', 'info'); return; }
    this.needle = { u, v, d: 0, side: r.side || (u < 500 ? 'right' : 'left') };
    H.aspAt = null;
    H.say(r.ok ? 'Needle tip on the base of the pillar. Advance 2–5 mm (↑).' : `Needle on: ${r.name.toLowerCase()}.`, r.ok ? 'ok' : 'info');
    this.update();
  },

  pledget(u, v, r) {
    const H = this.host, B = H.blocks.gp, side = u < 500 ? 'right' : 'left', S = B.sides[side];
    if (S.pledget) { H.say(`A pledget is already on the ${side} side.`, 'info'); return; }
    S.pledget = { q: r.ok ? 0.7 : r.id === 'pillar' ? 0.35 : 0.1 };
    S.mg += 40; B.mg += 40;
    this.marks.push({ u, v, kind: 'pledget' });
    H.say(r.ok ? `Pledget held at the base of the ${side} pillar ✔` : `Pledget placed — but not at the base of the pillar (${r.name.toLowerCase()}).`, r.ok ? 'ok' : 'warn');
    H.refresh();
    this.draw();
  },

  // The "wait 5 minutes" button (pledget technique).
  extra() {
    const H = this.host, B = H.blocks.gp;
    if (B.tech !== 'pledget') return;
    if (!B.sides.right.pledget || !B.sides.left.pledget) { H.say('Place a pledget on BOTH sides first.', 'info'); return; }
    for (const s of ['right', 'left']) B.sides[s].q = Math.max(B.sides[s].q, B.sides[s].pledget.q);
    B.waited = true;
    this.marks = this.marks.filter((m) => m.kind !== 'pledget');
    H.say('5 minutes later: pledgets out. The gag reflex is much weaker.', 'ok');
    H.finishCheck('gp');
    this.draw();
  },

  move(dd) {
    const N = this.needle, H = this.host;
    if (!N) return;
    const before = this.region(N.u, N.v, N.d);
    N.d = Math.max(0, Math.min(15, N.d + dd));
    if (N.d <= 0) { this.out(); return; }
    H.aspAt = null;
    const r = this.region(N.u, N.v, N.d);
    if (r.id !== before.id && r.zone === 'gpTarget') FX.tick && FX.tick();
    if (r.id !== before.id && r.zone === 'carotid') H.say('Very deep for this block…', 'warn');
    this.update();
  },

  aspirate() {
    const N = this.needle, H = this.host, B = H.blocks.gp;
    if (!N || N.d < 1) { H.say('Put the needle in first.', 'info'); return; }
    const r = this.region(N.u, N.v, N.d);
    H.aspAt = { key: `${N.u},${N.v},${N.d}`, res: r.asp };
    if (r.asp === 'bigblood') { B.ev.bloodAsp++; H.say('BRIGHT RED, pulsatile blood — the CAROTID. Do NOT inject. Withdraw!', 'warn'); }
    else if (r.asp === 'blood') { B.ev.bloodAsp++; H.say('Blood in the syringe — do not inject here. Withdraw a little and re-aspirate.', 'warn'); }
    else H.say('Negative aspiration — no blood.', 'ok');
    B.aspOkOnce = B.aspOkOnce || (r.asp === 'none' && r.zone === 'gpTarget');
    FX.click && FX.click();
    this.update();
  },

  inject() {
    const N = this.needle, H = this.host, B = H.blocks.gp;
    if (!N || N.d < 1) { H.say('Put the needle in first.', 'info'); return; }
    const r = this.region(N.u, N.v, N.d), side = N.side, S = B.sides[side];
    const asped = H.aspAt && H.aspAt.key === `${N.u},${N.v},${N.d}`;
    if (!asped) { B.ev.noAsp++; H.say('You injected WITHOUT aspirating first — the carotid is close to this block.', 'warn'); }
    S.mg += 40; B.mg += 40;
    if (r.zone === 'carotid') {
      B.ev.ivInj++; B.ev.carotid = true; FX.fail && FX.fail();
      H.say('Into the CAROTID: the lidocaine goes straight to the brain — immediate SEIZURE. Stop, airway, oxygen, benzodiazepine, lipid emulsion.', 'warn');
    } else if (r.asp === 'blood') {
      B.ev.ivInj++;
      H.say('Into a vessel: ringing in the ears, metallic taste, perioral tingling — early local anaesthetic toxicity. Stop injecting.', 'warn');
    } else if (r.zone === 'gpTarget') {
      S.q = Math.max(S.q, 0.92);
      H.say(`2 mL injected at the base of the ${side} pillar — a small pale bleb ✔`, 'ok');
    } else if (r.zone === 'gpPartial') {
      S.q = Math.max(S.q, 0.45);
      H.say(r.id === 'tonsil' ? 'Injected in the tonsillar fossa — partial block at best.' : 'Injected a bit deep — partial block.', 'info');
    } else H.say(`Injected into the ${r.name.toLowerCase()} — no useful block.`, 'warn');
    this.marks.push({ u: N.u, v: N.v, kind: 'bleb' });
    this.out(true);
    H.finishCheck('gp');
  },

  out(quiet) {
    this.needle = null;
    this.host.aspAt = null;
    if (!quiet) this.host.say('Needle out.', 'info');
    this.update();
  },

  update() {
    const N = this.needle, H = this.host;
    if (N) H.setGauge(N.d, 15, this.region(N.u, N.v, N.d));
    else H.setGauge(null);
    H.refresh();
    this.draw();
  },

  // ---- Drawing ----
  draw() {
    const cv = this.cv, g = this.g, dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = window.innerWidth, Hh = window.innerHeight;
    if (cv.width !== W * dpr) { cv.width = W * dpr; cv.height = Hh * dpr; }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    const panel = document.body.classList.contains('panel-min') ? 0 : Math.min(300, W * 0.34) + 24;
    const right = 150, top = 56;
    const k = Math.min((W - panel - right) / 1000, (Hh - top - 10) / 700);
    this.map = { k, ox: panel + (W - panel - right - 1000 * k) / 2, oy: top + (Hh - top - 700 * k) / 2 };
    g.fillStyle = '#101418'; g.fillRect(0, 0, W, Hh);
    const sh = this.host.shake > 0 ? this.host.shake * 6 : 0;
    g.save();
    g.translate(this.map.ox + (sh ? Math.sin(performance.now() / 30) * sh : 0), this.map.oy);
    g.scale(k, k);
    this.paint(g);
    g.restore();
  },

  paint(g) {
    const ell = (x, y, rx, ry) => { g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); };
    const grad = (x0, y0, r0, x1, y1, r1, stops) => { const gr = g.createRadialGradient(x0, y0, r0, x1, y1, r1); stops.forEach(([o, c]) => gr.addColorStop(o, c)); return gr; };
    // Face around the mouth.
    g.fillStyle = grad(500, 380, 330, 500, 380, 720, [[0, '#d9a083'], [0.55, '#8a5a47'], [1, '#101418']]);
    g.fillRect(-600, -400, 2200, 1500);
    // Lips.
    ell(500, 372, 352, 268); g.fillStyle = '#b76a62'; g.fill();
    // Oral cavity (dark at the back).
    ell(500, 370, 330, 250); g.fillStyle = grad(500, 330, 30, 500, 370, 340, [[0, '#3a0d0d'], [0.45, '#7a2a28'], [1, '#b8524b']]); g.fill();
    g.save(); ell(500, 370, 330, 250); g.clip();
    // Back wall of the pharynx (with a few vessels).
    ell(500, 345, 125, 95); g.fillStyle = grad(500, 330, 10, 500, 345, 130, [[0, '#a5413a'], [1, '#6e2420']]); g.fill();
    g.strokeStyle = 'rgba(120,20,20,0.5)'; g.lineWidth = 2;
    for (const [a, b, c, d] of [[440, 300, 470, 380], [560, 290, 530, 400], [480, 280, 520, 330]]) { g.beginPath(); g.moveTo(a, b); g.quadraticCurveTo((a + c) / 2 + 15, (b + d) / 2, c, d); g.stroke(); }
    // Tonsils between the pillars.
    for (const s of [-1, 1]) { ell(500 + s * 128, 400, 34, 52); g.fillStyle = grad(500 + s * 120, 390, 5, 500 + s * 128, 400, 55, [[0, '#d98a7c'], [1, '#a4504a']]); g.fill(); }
    // Posterior pillars (behind) then anterior pillars (palatoglossal arches).
    for (const side of ['right', 'left']) {
      const s = side === 'right' ? -1 : 1;
      g.beginPath(); g.moveTo(500 + s * 40, 235); g.quadraticCurveTo(500 + s * 105, 300, 500 + s * 110, 470);
      g.lineWidth = 18; g.strokeStyle = '#a3463f'; g.lineCap = 'round'; g.stroke();
      g.beginPath();
      for (let i = 0; i <= 20; i++) { const p = this.pillarPt(i / 20, side); if (i) g.lineTo(p[0], p[1]); else g.moveTo(p[0], p[1]); }
      g.lineWidth = 26; g.strokeStyle = '#c6625a'; g.stroke();
      g.lineWidth = 8; g.strokeStyle = 'rgba(255,190,170,0.35)'; g.stroke();
    }
    // Soft palate arch and uvula.
    g.beginPath(); g.moveTo(130, 150); g.quadraticCurveTo(500, 330, 870, 150); g.lineTo(870, 100); g.lineTo(130, 100); g.closePath();
    g.fillStyle = '#c56a62'; g.fill();
    g.beginPath(); g.moveTo(470, 232); g.quadraticCurveTo(470, 318, 500, 322); g.quadraticCurveTo(530, 318, 530, 232); g.closePath();
    g.fillStyle = grad(500, 280, 4, 500, 280, 50, [[0, '#e08a80'], [1, '#b85a52']]); g.fill();
    // Tongue, held down by the blade.
    // (its sides reach the base of each anterior pillar)
    g.beginPath(); g.moveTo(215, 660); g.bezierCurveTo(240, 570, 310, 520, 352, 500); g.quadraticCurveTo(500, 438, 648, 500);
    g.bezierCurveTo(690, 520, 760, 570, 785, 660); g.closePath();
    g.fillStyle = grad(500, 540, 20, 500, 560, 300, [[0, '#e3897d'], [0.8, '#c4655d'], [1, '#a9504a']]); g.fill();
    g.strokeStyle = 'rgba(120,35,35,0.35)'; g.lineWidth = 4; g.stroke();
    g.strokeStyle = 'rgba(130,40,40,0.35)'; g.lineWidth = 3; g.beginPath(); g.moveTo(500, 470); g.lineTo(500, 640); g.stroke();
    // Tongue blade (metal).
    g.beginPath(); g.moveTo(455, 760); g.lineTo(460, 480); g.quadraticCurveTo(500, 462, 540, 480); g.lineTo(545, 760); g.closePath();
    const bl = g.createLinearGradient(455, 0, 545, 0); bl.addColorStop(0, '#8d98a2'); bl.addColorStop(0.5, '#e4eaee'); bl.addColorStop(1, '#8d98a2');
    g.fillStyle = bl; g.fill();
    // Marks: blebs and pledgets.
    for (const m of this.marks) {
      if (m.kind === 'bleb') { ell(m.u, m.v, 13, 9); g.fillStyle = 'rgba(255,230,220,0.75)'; g.fill(); }
      else { ell(m.u, m.v, 16, 12); g.fillStyle = '#f4f1e8'; g.fill(); g.strokeStyle = '#cfc8b5'; g.lineWidth = 2; g.stroke(); }
    }
    // The target (labels / learning aid: shown faintly when the X-ray button is on).
    if (this.host.state.xray) for (const s of ['right', 'left']) { const T = this.TARGET[s]; ell(T[0], T[1], 5.5 * this.SCALE_MM, 5.5 * this.SCALE_MM); g.strokeStyle = 'rgba(159,227,159,0.8)'; g.lineWidth = 3; g.setLineDash([8, 6]); g.stroke(); g.setLineDash([]); }
    g.restore();
    // Upper teeth.
    for (let i = -5; i <= 5; i++) { const x = 500 + i * 46, y = 132 + Math.abs(i) * Math.abs(i) * 2.2; g.fillStyle = '#f2ede2'; g.beginPath(); g.roundRect(x - 20, y - 22, 40, 38, 8); g.fill(); }
    // Pledgets in place: the forceps handles.
    for (const m of this.marks) if (m.kind === 'pledget') { g.strokeStyle = '#b9c3cb'; g.lineWidth = 7; g.beginPath(); g.moveTo(m.u, m.v + 8); g.lineTo(m.u < 500 ? 120 : 880, 780); g.stroke(); }
    // The needle (from the opposite corner of the mouth).
    const N = this.needle;
    if (N) {
      const from = [N.u < 500 ? 820 : 180, 790];
      const ang = Math.atan2(N.v - from[1], N.u - from[0]);
      const sink = N.d * 3;                                // the part under the mucosa is hidden
      const tip = [N.u - Math.cos(ang) * 0, N.v - Math.sin(ang) * 0];
      const vis = [tip[0] - Math.cos(ang) * sink, tip[1] - Math.sin(ang) * sink];
      g.strokeStyle = '#dfe6ec'; g.lineWidth = 3.5; g.beginPath(); g.moveTo(from[0], from[1]); g.lineTo(vis[0], vis[1]); g.stroke();
      g.strokeStyle = 'rgba(223,230,236,0.25)'; g.beginPath(); g.moveTo(vis[0], vis[1]); g.lineTo(tip[0], tip[1]); g.stroke();
      // Syringe.
      const sx = from[0] - Math.cos(ang) * 0, sy = from[1];
      g.save(); g.translate(sx, sy); g.rotate(ang); g.fillStyle = 'rgba(220,235,245,0.6)'; g.fillRect(-160, -14, 150, 28); g.fillStyle = '#5b8bd8'; g.fillRect(-20, -16, 14, 32); g.restore();
    }
    // Hover hint ring.
    if (this.hover && !N && this.host.blocks.gp.tech) { ell(this.hover[0], this.hover[1], 10, 10); g.strokeStyle = 'rgba(159,227,159,0.85)'; g.lineWidth = 2.5; g.stroke(); }
    // Side labels.
    g.fillStyle = 'rgba(230,235,240,0.75)'; g.font = '22px sans-serif'; g.textAlign = 'center';
    g.fillText("patient's RIGHT", 150, 690); g.fillText("patient's LEFT", 850, 690);
  },
};
