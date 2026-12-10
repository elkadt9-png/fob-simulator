// tree.js — 8c: the bronchial tree beyond the carina, and the patients of the double-lumen tube (DLT) page.
//
// The FOB airway (airway.js) normally stops a few cm into each main bronchus. Here each main bronchus has
// CHILDREN that split off its end (a Y, like the trachea's split at the carina):
//   right main bronchus (short, ~2 cm) → right upper lobe bronchus (3 segment openings: apical, posterior,
//     anterior) + bronchus intermedius → middle lobe + lower lobe bronchi
//   left main bronchus (long, ~4.5–5 cm) → left upper lobe (upper division + lingula) + left lower lobe
// Directions: dir = [toward the patient's LEFT, ANTERIOR, CAUDAL] (any length; made unit length later).
// All sizes in mm. ASSUMPTIONS from textbook averages (adult man; a woman's airway ≈ 0.9×); they vary
// between people, which is what the Real-life cases use.

window.DLT = window.DLT || {};

DLT.Tree = {
  // g = { s: size factor (man 1, woman 0.9), lmbLen, lmbD, rmbLen } → the c.bronchi list for airway.js.
  build(g) {
    const s = g.s;
    return [
      { name: 'Right main bronchus', side: 'right', angleDeg: 25, length: g.rmbLen, diameter: 15 * s, children: [
        { name: 'Right upper lobe bronchus', dir: [-1, 0.05, -0.12], length: 11 * s, diameter: 9 * s, taper: 5 * s, start: 'Right upper lobe opening', children: [
          { name: 'RUL apical segment (B1)', dir: [-0.35, 0.05, -1], length: 10 * s, diameter: 5.5 * s, taper: 4 * s },
          { name: 'RUL posterior segment (B2)', dir: [-0.65, -0.75, -0.1], length: 10 * s, diameter: 5.5 * s, taper: 4 * s },
          { name: 'RUL anterior segment (B3)', dir: [-0.6, 0.8, 0.15], length: 10 * s, diameter: 5.5 * s, taper: 4 * s },
        ] },
        { name: 'Bronchus intermedius', dir: [-0.15, 0, 1], length: 25 * s, diameter: 11.5 * s, taper: 8 * s, children: [
          { name: 'Right middle lobe bronchus', dir: [-0.3, 0.85, 0.45], length: 14 * s, diameter: 7 * s, taper: 5 * s },
          { name: 'Right lower lobe bronchus', dir: [-0.15, -0.3, 0.95], length: 24 * s, diameter: 9.5 * s, taper: 7 * s },
        ] },
      ] },
      { name: 'Left main bronchus', side: 'left', angleDeg: 45, length: g.lmbLen, diameter: g.lmbD, children: [
        { name: 'Left upper lobe bronchus', dir: [0.8, 0.55, 0], length: 12 * s, diameter: 9.5 * s, taper: 4 * s, children: [
          { name: 'LUL upper division', dir: [0.4, 0.35, -0.9], length: 10 * s, diameter: 7 * s, taper: 4 * s },
          { name: 'Lingula', dir: [0.5, 0.75, 0.45], length: 10 * s, diameter: 6 * s, taper: 4 * s },
        ] },
        { name: 'Left lower lobe bronchus', dir: [0.3, -0.35, 0.89], length: 24 * s, diameter: 9.5 * s, taper: 5 * s },
      ] },
    ];
  },

  // Labels (L key): name + the branch whose name starts with 'bronchus' (lower case), s mm into it.
  LANDMARKS: [
    { name: 'Carina', carina: true },
    { name: 'Right main bronchus', bronchus: 'right main', s: 6 },
    { name: 'Left main bronchus', bronchus: 'left main', s: 8 },
    { name: 'RUL', bronchus: 'right upper', s: 5 },
    { name: 'B1 apical', bronchus: 'rul apical', s: 6 },
    { name: 'B2 posterior', bronchus: 'rul posterior', s: 6 },
    { name: 'B3 anterior', bronchus: 'rul anterior', s: 6 },
    { name: 'Bronchus intermedius', bronchus: 'bronchus intermedius', s: 8 },
    { name: 'RML', bronchus: 'right middle', s: 6 },
    { name: 'RLL', bronchus: 'right lower', s: 8 },
    { name: 'LUL', bronchus: 'left upper', s: 5 },
    { name: 'LUL upper division', bronchus: 'lul upper', s: 6 },
    { name: 'Lingula', bronchus: 'lingula', s: 6 },
    { name: 'LLL', bronchus: 'left lower', s: 8 },
  ],

  // ---- What to practise (8c-2) ----
  TASKS: [
    { id: 'place', name: 'Placement', desc: 'Place the tube and prove its position.' },
    { id: 'case', name: 'Whole case', desc: 'Place it, then clamp-and-listen, turn to lateral, one-lung ventilation, a falling saturation, and the end of the operation.' },
    { id: 'olv', name: 'One-lung ventilation', desc: 'The tube is already in (supine, checked). Clamp-and-listen, turn, one-lung ventilation and its problems.' },
    { id: 'bleed', name: 'Massive haemoptysis', desc: 'Blood pouring up the airway: place the DLT fast and separate the lungs before the saturation is gone.' },
    { id: 'fix', name: '&#127942; Challenge', desc: 'Five rounds, five random patients. A colleague has already put the tube in — something may be wrong (or nothing). Look through both lumens, name the problem, fix it, fast.' },
  ],

  // ---- The patients ----------------------------------------------------------------------------
  // Each Real-life run varies within the type; Learning uses the middle values.
  CASES: [
    { id: 'std', name: 'Standard adult', op: 'Left lower lobectomy (VATS)', opSide: 'left',
      desc: 'An average adult. Choose the size from sex and height, place a LEFT double-lumen tube and prove its position with the scope.' },
    { id: 'small', name: 'Small woman', op: 'Right upper lobectomy', opSide: 'right',
      desc: 'Short, slim woman. Her left main bronchus is NARROW — read the CT measurement. A tube that is too big stops early with the cuff over the carina, and forcing it tears the bronchus.' },
    { id: 'short', name: 'Short left main bronchus', op: 'Oesophagectomy (right thoracotomy) — stays ventilated in ICU', opSide: 'right',
      desc: 'The left upper lobe comes off early: the left main bronchus is only about 3.5 cm long. The safety margin is under 1 cm — a few mm too deep and the left upper lobe is blocked.' },
    { id: 'tall', name: 'Tall man', op: 'Left upper lobectomy', opSide: 'left',
      desc: 'A very tall man. The depth formula gives over 31 cm, his bronchi are wide and long. A small tube needs a lot of cuff air.' },
  ],

  // Make one patient. level 'learn' = middle values, 'real' = varies.
  patient(id, level) {
    const real = level === 'real';
    const r = (a, b) => (real ? a + Math.random() * (b - a) : (a + b) / 2);
    let sex = id === 'small' ? 'F' : id === 'tall' ? 'M' : (real ? (Math.random() < 0.5 ? 'F' : 'M') : 'M');
    if (id === 'short' && real) sex = Math.random() < 0.5 ? 'F' : 'M';
    const F = sex === 'F';
    const p = { id, sex, s: F ? 0.9 : 1 };
    if (id === 'small') { p.h = Math.round(r(148, 156)); p.lmbD = r(10.2, 10.8); p.lmbLen = r(40, 43); }
    else if (id === 'tall') { p.h = Math.round(r(189, 198)); p.lmbD = r(13.6, 14.4); p.lmbLen = r(52, 55); }
    else {
      p.h = Math.round(F ? r(155, 172) : r(166, 188));
      p.lmbD = F ? r(10.7, 11.9) : r(11.8, 13.2);
      p.lmbLen = id === 'short' ? r(34, 37) : F ? r(42, 46) : r(46, 50);
    }
    p.rmbLen = (F ? 18 : 20) + r(-1.5, 1.5);
    p.kg = Math.round(F ? 50 + (p.h - 150) * 0.8 + r(-6, 10) : 62 + (p.h - 165) * 0.9 + r(-6, 14));
    // Teeth → carina (mm): Brodsky-type formula 12 cm + height/10 puts the tip ~2.4 cm past the carina;
    // real people differ by up to about ±1 cm.
    p.carinaAtTeeth = (12 + p.h / 10) * 10 - 24 + r(-9, 9);
    p.formulaCm = Math.round((12 + p.h / 10) * 2) / 2;            // the formula, rounded to 0.5 cm
    // Usual size by sex and height (one common chart; ASSUMPTION — charts differ).
    p.chartFr = F ? (p.h < 160 ? 35 : 37) : (p.h < 170 ? 39 : 41);
    return p;
  },
};
