// tree.js — 8g-1 (2026-12-12): the WHOLE bronchial tree down to every segmental bronchus, for the bronchoscopy
// navigation page (bronch.html). Same format as js/dlt/tree.js (airway.js grows children off the end of their parent),
// one level deeper: every lobe ends in its segmental bronchi (Boyden numbering, 10 right + 8 left).
//
// Directions: dir = [toward the patient's LEFT, ANTERIOR, CAUDAL] in the body axes at the carina (made unit length later).
// Sizes in mm, adult man (woman ≈ 0.9×). ASSUMPTIONS from textbook averages — the user checks them. Real-life patients
// get each direction and length varied a little (no two bronchial trees are the same).
//
// Each node: id (short code), name (shown; the branch's region name, so it must be unique), map [x, y] = end point on
// the front-view map (patient's RIGHT on the LEFT of the drawing, as on the scope screen), seg = a segment (leaf).

window.BR = window.BR || {};

BR.Tree = {
  // The tree. d = diameter, len = length (mm, man), tp = taper (mm over which it narrows from the parent's end).
  NODES: [
    { id: 'RMB', name: 'Right main bronchus', side: 'right', angleDeg: 25, len: 20, d: 15, map: [110, 92], kids: [
      { id: 'RUL', name: 'Right upper lobe bronchus', dir: [-1, 0.05, -0.12], len: 10, d: 9, tp: 5, map: [72, 84], start: 'Right upper lobe opening', kids: [
        { id: 'RB1', name: 'RB1 apical segment', dir: [-0.35, 0.05, -1], len: 15, d: 5.5, tp: 4, map: [62, 50], seg: true },
        { id: 'RB2', name: 'RB2 posterior segment', dir: [-0.6, -0.8, -0.1], len: 15, d: 5.5, tp: 4, map: [36, 70], seg: true },
        { id: 'RB3', name: 'RB3 anterior segment', dir: [-0.6, 0.8, 0.15], len: 15, d: 5.5, tp: 4, map: [40, 100], seg: true },
      ] },
      { id: 'BI', name: 'Bronchus intermedius', dir: [-0.15, 0, 1], len: 24, d: 11.5, tp: 8, map: [104, 132], kids: [
        { id: 'RML', name: 'Right middle lobe bronchus', dir: [-0.25, 0.9, 0.4], len: 12, d: 7, tp: 5, map: [80, 150], kids: [
          { id: 'RB4', name: 'RB4 lateral segment (middle lobe)', dir: [-0.8, 0.45, 0.4], len: 14, d: 5, tp: 4, map: [50, 158], seg: true },
          { id: 'RB5', name: 'RB5 medial segment (middle lobe)', dir: [0.2, 0.8, 0.55], len: 14, d: 5, tp: 4, map: [70, 180], seg: true },
        ] },
        { id: 'RLL', name: 'Right lower lobe bronchus', dir: [-0.1, -0.25, 0.96], len: 8, d: 9.5, tp: 5, map: [108, 160], kids: [
          { id: 'RB6', name: 'RB6 superior segment (lower lobe)', dir: [-0.2, -1, 0.15], len: 14, d: 6, tp: 4, map: [128, 172], seg: true },
          { id: 'RBT', name: 'Right basal trunk', dir: [-0.1, -0.15, 1], len: 12, d: 8.5, tp: 5, map: [102, 196], kids: [
            { id: 'RB7', name: 'RB7 medial basal segment', dir: [0.45, 0.2, 0.85], len: 14, d: 5, tp: 4, map: [126, 230], seg: true },
            { id: 'RB8', name: 'RB8 anterior basal segment', dir: [-0.3, 0.75, 0.6], len: 14, d: 5, tp: 4, map: [78, 224], seg: true },
            { id: 'RB9', name: 'RB9 lateral basal segment', dir: [-0.8, -0.05, 0.6], len: 14, d: 5, tp: 4, map: [62, 244], seg: true },
            { id: 'RB10', name: 'RB10 posterior basal segment', dir: [-0.25, -0.75, 0.6], len: 14, d: 5.5, tp: 4, map: [100, 254], seg: true },
          ] },
        ] },
      ] },
    ] },
    { id: 'LMB', name: 'Left main bronchus', side: 'left', angleDeg: 45, len: 47, d: 12.5, map: [182, 106], kids: [
      { id: 'LUL', name: 'Left upper lobe bronchus', dir: [0.8, 0.55, 0], len: 10, d: 9.5, tp: 4, map: [206, 100], kids: [
        { id: 'LUD', name: 'Left upper division bronchus', dir: [0.35, 0.3, -0.9], len: 9, d: 7.5, tp: 4, map: [214, 72], kids: [
          { id: 'LB12', name: 'LB1+2 apicoposterior segment', dir: [0.3, -0.5, -0.8], len: 15, d: 5.5, tp: 4, map: [222, 42], seg: true },
          { id: 'LB3', name: 'LB3 anterior segment (upper lobe)', dir: [0.35, 0.9, -0.25], len: 14, d: 5.5, tp: 4, map: [248, 70], seg: true },
        ] },
        { id: 'LING', name: 'Lingular bronchus', dir: [0.5, 0.7, 0.5], len: 12, d: 6.5, tp: 4, map: [230, 120], kids: [
          { id: 'LB4', name: 'LB4 superior lingular segment', dir: [0.8, 0.45, 0.3], len: 14, d: 5, tp: 4, map: [256, 130], seg: true },
          { id: 'LB5', name: 'LB5 inferior lingular segment', dir: [0.25, 0.6, 0.75], len: 14, d: 5, tp: 4, map: [244, 154], seg: true },
        ] },
      ] },
      { id: 'LLL', name: 'Left lower lobe bronchus', dir: [0.3, -0.35, 0.89], len: 9, d: 9.5, tp: 5, map: [188, 142], kids: [
        { id: 'LB6', name: 'LB6 superior segment (lower lobe)', dir: [0.25, -1, 0.1], len: 14, d: 6, tp: 4, map: [164, 154], seg: true },
        { id: 'LBT', name: 'Left basal trunk', dir: [0.15, -0.1, 1], len: 11, d: 8, tp: 5, map: [192, 178], kids: [
          { id: 'LB78', name: 'LB7+8 anteromedial basal segment', dir: [0.15, 0.75, 0.65], len: 14, d: 5, tp: 4, map: [214, 210], seg: true },
          { id: 'LB9', name: 'LB9 lateral basal segment', dir: [0.8, -0.05, 0.6], len: 14, d: 5, tp: 4, map: [238, 228], seg: true },
          { id: 'LB10', name: 'LB10 posterior basal segment', dir: [0.25, -0.75, 0.6], len: 14, d: 5.5, tp: 4, map: [194, 246], seg: true },
        ] },
      ] },
    ] },
  ],

  // Teaching notes: what you see at each stop and how to get there (screen up = anterior, screen left = patient's
  // right, with the scope held neutral). Used by the guided tour and the hints. Clinical wording: user checks.
  NOTES: {
    RMB: 'Shorter, wider and more vertical than the left — inhaled material and a tube pushed too deep usually go right.',
    RUL: 'Its opening is on the LATERAL wall of the right main bronchus, about 1.5–2.5 cm below the carina: look to the left of the screen (patient\'s right) and flex up. It splits into THREE: apical (straight up toward the apex), posterior and anterior.',
    BI: 'The bronchus intermedius continues down below the upper lobe opening, about 2–3 cm, to the middle lobe (front wall) and lower lobe.',
    RML: 'Opens on the ANTERIOR wall at the end of the bronchus intermedius: tip UP. Two segments: lateral (RB4) and medial (RB5). A long, narrow bronchus — a classic site of collapse from compression or a plug.',
    RLL: 'Straight on from the bronchus intermedius. Its first branch, the superior segment, opens on the POSTERIOR wall at about the level of the middle lobe opening.',
    RB6: 'The superior (apical) segment of the lower lobe, posterior: tip DOWN. The most dependent segment in a patient lying on their back — a common site of aspiration in a supine patient.',
    RBT: 'The basal trunk divides into four: medial basal (RB7, toward the heart), anterior (RB8), lateral (RB9) and posterior (RB10). Aspiration while upright tends to reach the basal segments.',
    LMB: 'Longer (about 4.5–5 cm) and more horizontal than the right, passing under the aortic arch. It ends at the secondary carina between the upper and lower lobes.',
    LUL: 'Opens anterolaterally: tip UP and toward the right of the screen (patient\'s left). It divides into the upper division and the lingula.',
    LUD: 'Upper division: apicoposterior (LB1+2, together on the left) and anterior (LB3).',
    LING: 'The lingula is the left lung\'s counterpart of the middle lobe: superior (LB4) and inferior (LB5) segments.',
    LLL: 'Straight on and posterior. The superior segment (LB6) opens on the posterior wall just below the upper lobe opening.',
    LB6: 'Superior segment of the left lower lobe: posterior, tip DOWN.',
    LBT: 'On the left, the medial and anterior basal segments share one opening: anteromedial (LB7+8), then lateral (LB9) and posterior (LB10).',
  },

  // Guided tour: lobar and segmental stops in a sensible order (each stop = reach that bronchus).
  TOUR: ['RMB', 'RUL', 'BI', 'RML', 'RB6', 'RBT', 'LMB', 'LUL', 'LUD', 'LING', 'LLL', 'LB6', 'LBT'],

  // ---- Helpers ----------------------------------------------------------------------------------
  // Every node in one flat list with its parent's id (root nodes: parent 'TR' = trachea).
  all() {
    if (this._all) return this._all;
    const out = [];
    const walk = (list, parent) => list.forEach((n) => { out.push(Object.assign(n, { parent })); if (n.kids) walk(n.kids, n.id); });
    walk(this.NODES, 'TR');
    this._all = out;
    return out;
  },
  get(id) { return this.all().find((n) => n.id === id); },
  segments() { return this.all().filter((n) => n.seg); },
  // Ids from the trachea down to this node: ['TR', 'RMB', 'BI', …, id].
  path(id) { const p = []; let n = this.get(id); while (n) { p.unshift(n.id); n = this.get(n.parent); } return ['TR'].concat(p); },
  // Short label for the map and lists: the code, or the lobe name.
  short(id) {
    return { TR: 'Trachea', RMB: 'Right main', RUL: 'RUL', BI: 'BI', RML: 'RML', RLL: 'RLL', RBT: 'R basal', LMB: 'Left main', LUL: 'LUL', LUD: 'Upper div.', LING: 'Lingula', LLL: 'LLL', LBT: 'L basal' }[id]
      || this.get(id).name.split(' ')[0];
  },

  // The c.bronchi list for airway.js. s = size factor (man 1, woman 0.9); vary = 0 (textbook) … 1 (Real-life spread);
  // rnd = random number function (so one patient keeps the same tree).
  build(s, vary, rnd) {
    const j = (x, a) => x + (rnd() * 2 - 1) * a * vary;
    const make = (n) => {
      // A segment is never narrower than 5.2 mm here, so the 3.8 mm scope always fits (scope.js stops at a slit).
      const b = { name: n.name, length: j(n.len, n.len * 0.15) * s, diameter: Math.max(n.seg ? 5.2 : 0, j(n.d, n.d * 0.06) * s) };
      if (n.side) { b.side = n.side; b.angleDeg = j(n.angleDeg, 6); } else b.dir = n.dir.map((v) => j(v, 0.18));
      if (n.tp) b.taper = n.tp * s;
      if (n.start) b.start = n.start;
      if (n.kids) b.children = n.kids.map(make);
      b.id = n.id;
      return b;
    };
    return this.NODES.map(make);
  },

  // Labels (L key): the carina, every lobar bronchus and every segment, a few mm into the branch.
  landmarks() {
    const L = [{ name: 'Carina', carina: true }];
    this.all().forEach((n) => L.push({ name: n.seg ? n.id.replace('LB12', 'LB1+2').replace('LB78', 'LB7+8') : this.short(n.id), bronchus: n.name.toLowerCase(), s: n.seg ? 5 : 6 }));
    return L;
  },
};
