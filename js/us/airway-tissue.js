// airway-tissue.js — what the ultrasound "sees" in the front of the neck.
//
// Uses the SAME necks as the cricothyrotomy simulator (js/cric/neck.js: CRIC.NECKS, CRIC.A, CRIC.skinZ …),
// so the cartilages are exactly where the 3D model draws them. Adds the soft tissues ultrasound shows but
// the 3D model leaves out: skin and fat layers, strap muscles, the larynx inside (air, vocal folds),
// carotid artery, internal jugular vein, oesophagus, vertebra.
//
// Coordinates (mm): x = patient's LEFT, y = toward the head, z = toward the front. Origin = front of the CTM.
// All sizes are typical adult values, simplified — see CLAUDE.md (U1 assumptions) for the user to check.

window.US = window.US || {};

// Tissue ids and how each looks.
//   echo: brightness (0 black … 1 white)   speckle: how grainy   att: weakening per mm
//   Z: "acoustic impedance" (only the DIFFERENCE between neighbours matters: it sets the brightness of the
//      line where they meet)   kind: 'air' (bright line + reverberation) or 'bone' (bright line + shadow)
//   label: name shown on the picture (none = never labelled)
US.AT = {
  GEL: 0, SKIN: 1, FAT: 2, STRAP: 3, SOFT: 4, THYROIDC: 5, CRICOID: 6, RING: 7, CTM: 8, AIR: 9, GLAND: 10,
  SCM: 11, CAROTID: 12, IJV: 13, OESO: 14, OESOM: 15, HYOID: 16, THM: 17, PREEPI: 18, CORD: 19, VERT: 20,
  ANNULAR: 21, WALL: 22, PARAG: 23, LONGUS: 24, EPI: 25,
  OAIR: 26,       // U3: air in the oesophagus around a misplaced tube (the second air line of the "double tract")
};
US.AIRWAY_TISSUES = (() => {
  const T = [];
  const add = (id, o) => { T[id] = { speckle: 0.6, att: 0.012, Z: 1.62, ...o }; };
  const A = US.AT;
  add(A.GEL,      { echo: 0,    speckle: 0, att: 0.001, Z: 1.50 });
  add(A.SKIN,     { echo: 0.78, speckle: 0.5, Z: 1.70, label: 'Skin' });
  add(A.FAT,      { echo: 0.30, speckle: 0.9, att: 0.010, Z: 1.38, label: 'Subcutaneous fat',
    // Fat lobules: thin brighter septa running roughly parallel to the skin.
    texture: (p) => 1 + 1.6 * Math.max(0, US.vnoise(p.x * 0.35, p.y * 0.35, p.z * 1.6) - 0.62) * 4 });
  // Muscle: dark fibres with thin bright fibrous septa running head-to-feet. Across the neck (transverse)
  // they show as bright dots ("starry sky"); lengthways as fine bright lines (striations).
  const muscle = (p) => 0.75 + 2.2 * Math.max(0, US.vnoise(p.x * 1.4, p.y * 0.12, p.z * 1.4) - 0.68);
  add(A.STRAP,    { echo: 0.40, speckle: 0.7, Z: 1.70, label: 'Strap muscles', texture: muscle });
  add(A.SOFT,     { echo: 0.36, speckle: 0.8, Z: 1.63 });
  add(A.THYROIDC, { echo: 0.10, speckle: 0.5, Z: 1.85, label: 'Thyroid cartilage' });
  add(A.CRICOID,  { echo: 0.10, speckle: 0.5, Z: 1.85, label: 'Cricoid cartilage' });
  add(A.RING,     { echo: 0.09, speckle: 0.5, Z: 1.85, label: 'Tracheal rings', minPixels: 12 });
  add(A.CTM,      { echo: 0.95, speckle: 0.3, Z: 1.80, label: 'Cricothyroid membrane', minPixels: 8 });
  add(A.AIR,      { echo: 0,    kind: 'air', Z: 0.0004, label: 'Air–mucosa line' });
  add(A.GLAND,    { echo: 0.78, speckle: 0.45, Z: 1.65, label: 'Thyroid gland' });
  add(A.SCM,      { echo: 0.40, speckle: 0.75, Z: 1.70, label: 'Sternocleidomastoid', texture: muscle });
  add(A.CAROTID,  { echo: 0.02, speckle: 0.3, att: 0.001, Z: 1.61, label: 'Carotid artery' });
  add(A.IJV,      { echo: 0.03, speckle: 0.3, att: 0.001, Z: 1.61, label: 'Internal jugular vein' });
  add(A.WALL,     { echo: 0.95, speckle: 0.3, Z: 1.75 });
  add(A.OESO,     { echo: 0.16, speckle: 0.6, Z: 1.68, label: 'Oesophagus' });
  add(A.OESOM,    { echo: 0.95, speckle: 0.4, Z: 1.60 });
  add(A.HYOID,    { echo: 0,    kind: 'bone', Z: 3.5, label: 'Hyoid bone' });
  add(A.THM,      { echo: 0.85, speckle: 0.4, Z: 1.75, label: 'Thyrohyoid membrane', minPixels: 10 });
  add(A.PREEPI,   { echo: 0.68, speckle: 0.8, Z: 1.50, label: 'Pre-epiglottic fat' });
  add(A.EPI,      { echo: 0.12, speckle: 0.5, Z: 1.80, label: 'Epiglottis', minPixels: 12 });
  add(A.CORD,     { echo: 0.22, speckle: 0.6, Z: 1.66, label: 'Vocal folds', minPixels: 15, edgeFloor: 0.45 });   // bright vocal ligament at the free edge
  add(A.VERT,     { echo: 0,    kind: 'bone', Z: 3.5, label: 'Vertebra' });
  add(A.ANNULAR,  { echo: 0.60, speckle: 0.5, Z: 1.70 });
  add(A.PARAG,    { echo: 0.58, speckle: 0.8, Z: 1.55 });
  add(A.LONGUS,   { echo: 0.38, speckle: 0.7, Z: 1.70, texture: muscle });
  add(A.OAIR,     { echo: 0,    kind: 'air', Z: 0.0004, label: 'Air in the oesophagus' });
  return T;
})();

// Skin under the probe: height and outward direction (from CRIC.skinZ, by finite differences).
US.airwaySurface = (N) => (x, y) => {
  const z = CRIC.skinZ(N, x, y), e = 0.6;
  const dx = (CRIC.skinZ(N, x + e, y) - CRIC.skinZ(N, x - e, y)) / (2 * e);
  const dy = (CRIC.skinZ(N, x, y + e) - CRIC.skinZ(N, x, y - e)) / (2 * e);
  const l = Math.hypot(dx, dy, 1);
  return { z, nx: -dx / l, ny: -dy / l, nz: 1 / l };
};

// Which tissue is at point p, for neck N? → id from US.AT.
US.airwayTissue = (N) => {
  const A = CRIC.A, T = N.thyroid, C = N.ctm, I = US.AT;
  const k = N.neckHalfWidth / 52;                         // wider / narrower necks
  const cordY = C.top + 9;                                // vocal folds ~1 cm above the CTM
  const thMax = Math.asin(Math.min(0.95, (C.half + 4) / A.cricoidR));
  const ringPitch = A.ringH + A.ringGap;
  // Sternocleidomastoid: same control points as the 3D model (straight segments between them).
  const scmPts = [[44, 66, -40], [34, 10, -16], [14, -88, -5]].map(([x, y, z]) => [x * k, y, z]);
  const scmAt = (y) => {
    const [a, b] = y > scmPts[1][1] ? [scmPts[0], scmPts[1]] : [scmPts[1], scmPts[2]];
    const t = Math.min(1, Math.max(0, (y - a[1]) / (b[1] - a[1])));
    return [a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t];
  };
  const glands = [[0, A.isthmus.y, 1.5, 11, A.isthmus.h, 3.2], [-16, -24, -5, 8, 21, 9], [16, -24, -5, 8, 21, 9]];
  const inEll = (x, y, z, g) => ((x - g[0]) / g[3]) ** 2 + ((y - g[1]) / g[4]) ** 2 + ((z - g[2]) / g[5]) ** 2 < 1;

  return (p) => {
    const { x, y, z } = p, ax = Math.abs(x);
    // --- Outside the body: gel between the probe and the skin ---
    const sz = CRIC.skinZ(N, x, y);
    const depth = sz - z;                                 // how far under the skin
    if (depth < 0) return I.GEL;
    if (depth < 1.3) return I.SKIN;
    const fatEnd = Math.max(3.2, N.tissue - 3.6);          // fat, then strap muscles over the larynx
    if (depth < fatEnd && !(ax > 26 * k && depth > 6)) return I.FAT;

    // --- Bone: hyoid (a bar under the jaw) and the vertebra behind everything ---
    if (y > A.hyoidY - 6 && y < A.hyoidY + 6) {
      const hz = 3 - (ax / 21) ** 2 * 17, hy = A.hyoidY + (ax / 21) ** 2 * 2;
      if (ax < 23 && Math.hypot(y - hy, z - hz) < 2.8) return I.HYOID;
    }
    if (z < -50) return I.VERT;
    if (z < -43) return I.LONGUS;

    // --- Big vessels and the SCM at the side ---
    const sx = Math.sign(x) || 1;
    const [mx, mz] = scmAt(y);
    if (((ax - mx) / 11) ** 2 + ((z - mz) / 4.5) ** 2 < 1 && y < 66) return I.SCM;   // a flat band
    const car = Math.hypot(ax - 21 * k, z + 25);
    if (car < 3.4 && y < 40) return I.CAROTID;
    if (car < 4.2 && y < 40) return I.WALL;
    const ij = Math.hypot((ax - 30 * k) / 1.25, z + 25);
    if (ij < 4.6 && y < 50) return I.IJV;
    if (ij < 5.1 && y < 50) return I.WALL;

    // --- Thyroid gland (isthmus + lobes) ---
    for (const g of glands) if (inEll(x, y, z, g)) return I.GLAND;

    // --- Strap muscles: a thin layer just under the fat, over the larynx and trachea ---
    if (depth < fatEnd + 3 && ax < 24 * k && y < A.hyoidY + 2) return ax < 1.2 ? I.SOFT : I.STRAP;

    // --- The airway (axis: x = 0, z = A.airwayZ) ---
    const dz = z - A.airwayZ, r = Math.hypot(x, dz), th = Math.atan2(x, dz);   // th = 0 straight in front

    // Oesophagus: behind the trachea, a little to the patient's LEFT, below the cricoid.
    if (y < A.cricoidBottom + 2) {
      // U3: a tube in the oesophagus (N.tube set by js/us/tubecheck.js) opens it up into a round tube with AIR
      // inside, wherever the tube tip has already passed → a second bright air line beside the trachea.
      const tb = N.tube;
      if (tb && tb.where === 'oeso' && y > tb.tipY) {
        const ox = (x - 11) / 8.5, oz = (z + 26) / 7, oe = ox * ox + oz * oz;
        if (oe < 1) return oe < 0.42 ? I.OAIR : I.OESO;
      } else {
        const ox = (x - 9) / 9, oz = (z + 27) / 4.5, oe = ox * ox + oz * oz;
        if (oe < 1) return oe < 0.08 ? I.OESOM : I.OESO;   // dark muscular wall, bright collapsed lumen in the middle
      }
    }

    if (y < A.cricoidBottom) {
      // Trachea: C-shaped rings (open at the back) with soft tissue between them, air inside.
      if (r < A.trachR - 2) return I.AIR;
      if (r <= A.trachR) {
        if (Math.abs(th) > 0.8 * Math.PI) return I.SOFT;          // trachealis (back wall)
        // Each ring is oval in cross-section (seen lengthwise: the "string of pearls").
        const ph = ((A.ringFirstTop - y) % ringPitch + ringPitch) % ringPitch;
        const u = (ph - A.ringH / 2) / (A.ringH / 2), w = (r - (A.trachR - 1)) / 1;
        return u * u + w * w < 1 ? I.RING : I.ANNULAR;
      }
      return I.SOFT;
    }
    const cTop = CRIC.cricoidTop(N, th);
    if (y <= cTop) {
      // Cricoid: thin arch in front, thick lamina at the back.
      const thick = 2.6 + 3.5 * Math.min(1, Math.abs(th) / Math.PI);
      if (r < A.cricoidR - thick) return I.AIR;
      if (r <= A.cricoidR) {
        // Rounded edges (a rounded bead when seen lengthwise).
        const hc = (cTop - A.cricoidBottom) / 2, u = (y - A.cricoidBottom - hc) / hc, w = (r - A.cricoidR + thick / 2) / (thick / 2);
        return u ** 4 + w ** 4 < 1 ? I.CRICOID : I.SOFT;
      }
      return I.SOFT;
    }
    if (y < C.top && Math.abs(th) < thMax) {
      // Cricothyroid membrane: a thin bright sheet, air right behind it.
      if (r < A.cricoidR - 1.2) return I.AIR;
      if (r <= A.cricoidR) return ax < C.half ? I.CTM : I.STRAP;   // beside it: cricothyroid muscle
      return I.SOFT;
    }
    const tTop = CRIC.thyroidTop(T, x);
    if (y < tTop + 0.5 || (y < T.top && ax > T.notchHalf)) {
      // Thyroid cartilage: two plates meeting in front (a V seen from above).
      const s = ax / T.wingX;
      if (s <= 1.05) {
        const zl = T.apexZ + (T.wingZ - T.apexZ) * s - 2.5 * s * (1 - s);
        if (y < C.top - 3 * s * s) return I.SOFT;                  // below the lower border of the cartilage
        if (z <= zl + 0.3 && z > zl - 2.6 && y < tTop + 0.5) return I.THYROIDC;
        if (z < zl - 2.6) {
          // Inside the larynx: air column, narrowed to a slit at the vocal folds.
          // At the vocal folds: a triangular gap (the glottis), narrow in front, wider at the back.
          const atCords = Math.abs(y - cordY) < 3;
          const halfW = atCords ? 0.6 + 0.3 * Math.max(0, zl - 4 - z) : 7.5;
          if ((x / halfW) ** 2 + ((z - A.airwayZ) / 9.5) ** 2 < 1) return I.AIR;
          if (atCords && ax < 9) return I.CORD;
          return I.PARAG;
        }
      }
      return I.SOFT;
    }
    if (y < A.hyoidY + 2 && ax < 22) {
      // Between the thyroid cartilage and the hyoid: thyrohyoid membrane, pre-epiglottic fat, epiglottis, air.
      const s = ax / T.wingX, zl = T.apexZ + (T.wingZ - T.apexZ) * Math.min(1, s) + 1.5 * (y - T.top) / 10;
      if (Math.abs(z - zl) < 0.9) return I.THM;
      if (z < zl - 0.9) {
        // The epiglottis: a thin curved leaf (concave toward the back), air behind it.
        const ez = -9 - 0.15 * (y - T.top) - 0.035 * x * x;
        if (z > ez) return I.PREEPI;
        if (z > ez - 2) return ax < 13 ? I.EPI : I.PREEPI;
        if (ax < 13 && z > ez - 14) return I.AIR;
      }
      return I.SOFT;
    }
    return I.SOFT;
  };
};
