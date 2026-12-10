// tissue.js (blocks) — what is at the NEEDLE TIP, for the two neck blocks (R4b).
//
// The needle goes in at a point (x, y) on the front skin and straight back (−z), depth d mm below the skin.
// Uses the cric neck (js/cric/neck.js): same axes — x = patient's LEFT, y = up, z = forward;
// origin = front of the cricothyroid membrane (CTM). Hyoid at y = 44, thyroid cartilage up to y ≈ 29–33.
//
// BLK.tip(N, x, y, d) → { id, name, text, hard, stop, asp, zone }
//   hard / stop: the tip is against bone or cartilage; stop = the deepest the needle can go here (mm).
//   asp: what you draw back on aspiration — 'air' | 'blood' | 'bigblood' | 'none'.
//   zone: where an injection here would act — 'slnTarget', 'slnSuperficial', 'airway', 'vessel', 'carotid',
//         'cartilage', 'tissue'.
//
// ASSUMPTIONS (teaching geometry, simplified — see CLAUDE.md R4b): the internal branch of the superior laryngeal
// nerve pierces the thyrohyoid membrane 2–3 cm off the midline, just below the greater horn of the hyoid, with the
// superior laryngeal artery; the target = 0–4 mm deep to the membrane (paraglottic / pre-epiglottic fat); deeper =
// the piriform recess (air). Carotid sheath: more than 24 mm off the midline and more than 14 mm behind the CTM.
// The airway behind the CTM is ~20 mm deep before the back wall (cricoid lamina).

window.BLK = window.BLK || {};

// Front surface of the hyoid (z) at sideways position |x| (the U-shaped bar of neck.js, radius 2.6 mm).
BLK.hyoidZ = (ax) => {
  const pts = [[0, 3], [14, -2], [21, -14], [23, -18]];
  for (let i = 1; i < pts.length; i++) {
    if (ax <= pts[i][0]) { const [x0, z0] = pts[i - 1], [x1, z1] = pts[i]; return z0 + (z1 - z0) * (ax - x0) / (x1 - x0) + 2.6; }
  }
  return -18 + 2.6;
};
// Thyroid lamina surface (z) at |x| (neck.js thyroidAt).
BLK.laminaZ = (N, ax) => {
  const T = N.thyroid, s = Math.min(1, ax / T.wingX);
  return T.apexZ + (T.wingZ - T.apexZ) * s - 2.5 * s * (1 - s);
};

// Where the internal laryngeal nerve and the superior laryngeal artery pierce the membrane (each side).
BLK.SLN = { x: 19, y: 39 };

BLK.tip = (N, x, y, d) => {
  const A = CRIC.A, C = N.ctm, T = N.thyroid, ax = Math.abs(x);
  const z0 = CRIC.skinZ(N, x, y), z = z0 - d;
  const R = (id, name, text, o = {}) => ({ id, name, text, hard: false, stop: Infinity, asp: 'none', zone: 'tissue', ...o });
  const stopAt = (surfaceZ) => Math.max(0.5, z0 - surfaceZ);
  if (d < 1.2) return R('skin', 'Skin', 'Through the skin.');

  // Carotid sheath (lateral and deep) — anywhere along the neck.
  if (ax > 24 && z < -14) return R('carotid', 'CAROTID SHEATH', 'Too far lateral and deep — the carotid artery and jugular vein are here.', { asp: 'bigblood', zone: 'carotid' });
  if (ax > 30) return R('lateral', 'Side of the neck', 'Sternocleidomastoid muscle — too far lateral.');

  // ---- Upper larynx: hyoid, thyrohyoid membrane, thyroid lamina ----
  const thTop = CRIC.thyroidTop(T, x);
  if (y > thTop - 1 && y < A.hyoidY + 3.5) {
    // The hyoid bar (bone).
    if (Math.abs(y - A.hyoidY) <= 2.8 && ax <= 23) {
      const hz = BLK.hyoidZ(ax);
      if (z <= hz) return R('hyoid', 'Bone — the hyoid', ax > 13 ? 'Hard bony contact: the GREATER HORN of the hyoid. Walk the needle off its LOWER border (Shift+↓).' : 'Hard bony contact: the body of the hyoid (midline). The nerve is further lateral.', { hard: true, stop: stopAt(hz) });
      return R('overHyoid', 'Soft tissue over the hyoid', 'Fat and strap muscle over the hyoid.');
    }
    if (y > A.hyoidY) return R('aboveHyoid', 'Above the hyoid', 'Floor of the mouth — too high.');
    // Between the thyroid cartilage and the hyoid: the thyrohyoid membrane.
    const mz = BLK.laminaZ(N, Math.min(ax, T.wingX)) + 1.5 + 1.5 * Math.min(1, (y - thTop) / 8);
    if (z > mz) return R('overMemb', 'Superficial to the membrane', ax > 12
      ? 'Strap muscle over the thyrohyoid membrane. Advance until you feel the GIVE of the membrane (2–3 mm more).'
      : 'Over the midline of the thyrohyoid membrane — the nerves are 2–3 cm to each side.', { zone: ax > 12 ? 'slnSuperficial' : 'tissue' });
    // The artery runs with the nerve.
    const dv = Math.hypot(ax - BLK.SLN.x, y - BLK.SLN.y, z - (mz - 1));
    if (dv < 2.2) return R('sla', 'Superior laryngeal artery', 'Right on the neurovascular bundle — the artery runs with the nerve.', { asp: 'blood', zone: 'vessel' });
    if (z > mz - 4) {
      return ax > 12 && ax < 26
        ? R('slnTarget', 'Through the membrane ✔', 'A GIVE as the needle passed the thyrohyoid membrane: the paraglottic space, where the internal laryngeal nerve runs. Aspirate, then inject.', { zone: 'slnTarget' })
        : R('preEpi', 'Pre-epiglottic space', 'Through the membrane, but in the midline — the nerves run 2–3 cm to each side.', { zone: 'tissue' });
    }
    return R('piriform', 'Too deep — airway', 'Through the mucosa into the piriform recess / laryngeal vestibule: AIR on aspiration. Withdraw a few mm.', { asp: 'air', zone: 'airway' });
  }

  // ---- Thyroid cartilage (between the CTM and its upper border) ----
  if (y >= C.top && y <= thTop && ax < T.wingX) {
    const lz = BLK.laminaZ(N, ax) + 0.8;
    if (z <= lz) return R('thyroidCart', 'Cartilage — thyroid lamina', 'Gritty, very firm: the thyroid cartilage. You are too low for the nerve (and too high for the CTM).', { hard: true, stop: stopAt(lz), zone: 'cartilage' });
    return R('overThyroid', 'Over the thyroid cartilage', 'Soft tissue over the thyroid cartilage.');
  }

  // ---- Cricothyroid membrane and the airway behind it ----
  if (y < C.top && y > C.bottom) {
    if (ax > C.half) return z < -2 ? R('ctMuscle', 'Cricothyroid muscle', 'Off the midline — muscle beside the membrane. Come back to the midline.') : R('soft', 'Soft tissue', 'Beside the membrane.');
    if (z > 0.6) return R('overCtm', 'Over the membrane', 'Fat over the cricothyroid membrane. A little deeper: firm resistance, then a POP.');
    if (y > C.top - 1.3 && z > -1.5 && ax < 4) return R('cta', 'Small vessel', 'The cricothyroid artery runs across the TOP of the membrane — aim for the lower half.', { asp: 'blood', zone: 'vessel' });
    if (z > -1.5) return R('ctm', 'The membrane', 'Firm resistance — the cricothyroid membrane itself.');
    const back = A.airwayZ - A.cricoidR + 3;          // the back wall (cricoid lamina) ~20 mm behind the front
    if (z <= back) return R('backWall', 'BACK WALL of the airway', 'Hard — the cricoid lamina at the back of the airway. Withdraw! (the oesophagus is just behind)', { hard: true, stop: stopAt(back), asp: 'air', zone: 'airway' });
    return R('lumen', 'In the airway ✔', 'A POP and loss of resistance: the tip is in the airway lumen. Air bubbles freely on aspiration.', { asp: 'air', zone: 'airway' });
  }

  // ---- Cricoid ring ----
  if (y <= C.bottom && y >= A.cricoidBottom && ax < A.cricoidR) {
    if (z <= 0.8) return R('cricoid', 'Cartilage — cricoid ring', 'Hard ring: the cricoid. The membrane is just ABOVE it.', { hard: true, stop: stopAt(0.8), zone: 'cartilage' });
    return R('overCricoid', 'Over the cricoid', 'Soft tissue over the cricoid ring.');
  }

  // ---- Below: thyroid isthmus, tracheal rings ----
  if (ax < 12 && Math.abs(y - A.isthmus.y) < A.isthmus.h + 2 && z < 4) return R('isthmus', 'Thyroid gland', 'The thyroid isthmus — vascular. Too low.', { asp: 'blood', zone: 'vessel' });
  if (y < A.cricoidBottom && ax < A.trachR) {
    if (z <= 0) return R('ring', 'Tracheal ring', 'Below the cricoid: tracheal cartilage. The usual site is the cricothyroid membrane.', { hard: true, stop: stopAt(0), zone: 'cartilage' });
    return R('overTrachea', 'Over the trachea', 'Below the cricoid — too low.');
  }
  return R('soft', 'Soft tissue', 'Fat and muscle.');
};

// What a fingertip feels — the cric version, plus the lateral parts that matter for the superior laryngeal block.
BLK.feel = (N, x, y) => {
  const A = CRIC.A, ax = Math.abs(x), deep = N.tissue > 15;
  const side = x < 0 ? 'RIGHT' : 'LEFT';
  if (ax >= 13 && ax <= 26 && Math.abs(y - A.hyoidY) <= 3.5)
    return { id: 'horn', name: `Greater horn of the hyoid (${side})`, text: deep ? 'Something firm, deep — probably the hyoid.' : 'The firm lateral end of the hyoid. Displace it toward this side with the other hand: the nerve passes just BELOW it.', ok: true };
  if (ax >= 13 && ax <= 26 && y < A.hyoidY - 3.5 && y > CRIC.thyroidTop(N.thyroid, x))
    return { id: 'thLat', name: `Thyrohyoid membrane (${side}, lateral)`, text: 'Soft gap between the hyoid above and the thyroid cartilage below — the superior laryngeal nerve block target.', ok: true };
  return CRIC.feel(N, x, y);
};
