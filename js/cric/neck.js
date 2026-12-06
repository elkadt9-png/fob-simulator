// neck.js — the neck for the cricothyrotomy simulator: anatomy numbers, 3D shapes, and
// "what does the finger feel here?".
//
// Units: millimetres. Axes (looking at the front of the neck, head at the top of the screen):
//   x = screen right (= the patient's LEFT), y = up (towards the head), z = towards you (anterior).
//   The centre of the cricothyroid membrane (CTM) on its front surface is the origin (0, 0, 0).
//
// All numbers are ASSUMPTIONS from typical adult measurements — see CLAUDE.md (cric table).
// Shapes are simplified on purpose: what matters for the skill is where things are and how they feel.

window.CRIC = window.CRIC || {};

CRIC.NECKS = {
  male: {
    label: 'Average adult (male)',
    note: 'Prominent "Adam\'s apple" — the classic, easiest neck to feel.',
    ctm: { top: 5, bottom: -5, half: 9 },           // membrane: 10 mm high, ~18 mm usable width
    thyroid: { apexZ: 3, wingX: 21, wingZ: -16, top: 33, notchDepth: 7, notchHalf: 7 },
    tissue: 8,                                       // skin + fat over the CTM (mm)
    bump: 5,                                         // how much the laryngeal prominence lifts the skin
    neckHalfWidth: 52,
  },
  female: {
    label: 'Average adult (female)',
    note: 'Flatter thyroid cartilage (wider angle, small notch): landmarks are subtler. Start from the sternal notch and walk up to the cricoid.',
    ctm: { top: 4, bottom: -4, half: 8 },
    thyroid: { apexZ: 0, wingX: 23, wingZ: -13, top: 29, notchDepth: 3, notchHalf: 6 },
    tissue: 8,
    bump: 1.5,
    neckHalfWidth: 47,
  },
  obese: {
    label: 'Obese neck',
    note: 'Thick soft tissue (about 2.5 cm). You may not feel the membrane at all — DAS then advises an 8–10 cm vertical midline incision and finger dissection (coming in a later step).',
    ctm: { top: 5, bottom: -5, half: 9 },
    thyroid: { apexZ: 3, wingX: 21, wingZ: -16, top: 33, notchDepth: 7, notchHalf: 7 },
    tissue: 24,
    bump: 1,
    neckHalfWidth: 64,
  },
};

// Fixed parts (same for every neck).
CRIC.A = {
  airwayZ: -12,        // centre of the larynx / trachea (front of CTM at z = 0)
  cricoidR: 12,        // outer radius of the cricoid ring
  cricoidBottom: -11,  // anterior arch: 6 mm tall (y -11 … -5)
  cricoidBackTop: 14,  // posterior lamina rises behind the CTM
  trachR: 11,
  ringFirstTop: -13, ringH: 4, ringGap: 2, rings: 12,
  hyoidY: 44,
  isthmus: { y: -26, h: 7 },   // thyroid gland isthmus over rings 2–4
  neckTop: 70, neckBottom: -95,
};

// ---------------------------------------------------------------------------------------
// Shapes as functions (used for both drawing and feeling)
// ---------------------------------------------------------------------------------------

// Upper border of the thyroid cartilage at sideways position x (the V-notch in the middle).
CRIC.thyroidTop = (T, x) => {
  const a = Math.abs(x);
  return a < T.notchHalf ? T.top - T.notchDepth * (1 - a / T.notchHalf) ** 1.5 : T.top;
};

// Cricoid top edge at angle th (0 = straight anterior): low in front, high at the back.
CRIC.cricoidTop = (N, th) => {
  const t = Math.min(1, Math.max(0, (Math.abs(th) - 0.9) / 1.6));
  const s = t * t * (3 - 2 * t);
  return N.ctm.bottom + (CRIC.A.cricoidBackTop - N.ctm.bottom) * s;
};

// Front skin height (z) at (x, y) — an elliptic neck with the Adam's apple bump and the sternal notch.
CRIC.skinZ = (N, x, y) => {
  const W = N.neckHalfWidth;
  const ax = Math.min(1, Math.abs(x) / W);
  let z = N.tissue - 46 * (1 - Math.sqrt(1 - ax * ax)) * (1 + 0.004 * W);
  z += N.bump * Math.exp(-(x * x) / 140 - ((y - 24) ** 2) / 160);              // laryngeal prominence
  z -= 6 * Math.exp(-(x * x) / 200 - ((y - CRIC.A.neckBottom - 4) ** 2) / 60);  // sternal notch
  if (y > 50) z += 0.02 * (y - 50) ** 2;                                         // towards the chin
  return z;
};

// ---------------------------------------------------------------------------------------
// What does a finger on the skin at (x, y) feel?  → { id, name, text, ok }
// ---------------------------------------------------------------------------------------
CRIC.feel = (N, x, y) => {
  const T = N.thyroid, C = N.ctm, A = CRIC.A, ax = Math.abs(x);
  const deep = N.tissue > 15;                 // obese: landmarks blurred
  const r = (id, name, text, ok = false) => ({ id, name, text, ok });
  if (ax > 30) return r('lateral', 'Side of the neck', ax > 36 ? 'Sternocleidomastoid muscle. Too far to the side — come back to the midline.' : 'Soft tissue beside the larynx. Come back to the midline.');
  if (y > A.hyoidY + 4) return r('above', 'Above the hyoid', 'Floor of the mouth. Far too high.');
  if (y >= A.hyoidY - 3) return deep ? r('soft', 'Soft tissue', 'Nothing clear under the fat. (The hyoid is up here, deep.)')
    : r('hyoid', 'Hyoid bone', 'A hard bar high in the neck, under the jaw. Slide down to the larynx.');
  const top = CRIC.thyroidTop(T, x);
  if (y > top && ax < 22) return deep ? r('soft', 'Soft tissue', 'Soft — nothing to feel through the fat.')
    : r('thyrohyoid', 'Thyrohyoid membrane', 'A soft gap ABOVE the thyroid cartilage — too high for a cric.');
  if (y >= C.top && y <= top && ax < T.wingX) {
    if (ax < T.notchHalf + 2 && y > top - 7) return deep ? r('thyroidVague', 'Something firm, deep', 'Probably the top of the thyroid cartilage.')
      : r('notch', 'Thyroid notch', 'The V-shaped notch at the top of the "Adam\'s apple".');
    return deep ? r('thyroidVague', 'Something firm, deep', 'Probably the thyroid cartilage.')
      : r('thyroid', 'Thyroid cartilage', 'Firm, flat "shield" (the laminae). Hold it between thumb and finger — this stabilises the larynx.');
  }
  if (y < C.top && y > C.bottom) {
    if (ax < C.half) return deep ? r('ctmDeep', 'No dip felt', 'You can\'t feel the membrane through this much tissue — it\'s impalpable.', true)
      : r('ctm', 'Cricothyroid membrane ✔', 'A soft dip between the thyroid cartilage above and the cricoid ring below. This is your target.', true);
    return r('ctmSide', 'Side of the membrane', 'Cricothyroid muscle — off the midline. Move to the centre.');
  }
  if (y <= C.bottom && y >= A.cricoidBottom) return deep ? r('soft', 'Soft, maybe firm deeper', 'Hard to tell through the fat.')
    : r('cricoid', 'Cricoid ring', 'A narrow, firm ring — the only complete ring of cartilage. The membrane is just ABOVE it.');
  if (ax < 12 && Math.abs(y - A.isthmus.y) < A.isthmus.h + 2) return r('isthmus', 'Thyroid gland (isthmus)', 'Soft, over the tracheal rings. Too low — and it bleeds.');
  return r('trachea', 'Tracheal rings', 'Below the cricoid — too low for a cric. Walk back up.');
};

// Is a point on the skin a good incision site? → { inCtm, dx, dy, verdict }
CRIC.judgeSite = (N, x, y) => {
  const C = N.ctm;
  const inCtm = Math.abs(x) < C.half && y < C.top && y > C.bottom;
  const f = CRIC.feel({ ...N, tissue: 0 }, x, y);   // judge by the real anatomy, not what you can feel
  let verdict;
  if (inCtm && Math.abs(x) < 4 && Math.abs(y - (C.top + C.bottom) / 2) < 3) verdict = 'Excellent — centre of the cricothyroid membrane, in the midline.';
  else if (inCtm) verdict = 'Good — on the cricothyroid membrane. Aim for the centre and the exact midline.';
  else verdict = `Not on the membrane: you marked the ${f.name.replace(' ✔', '').toLowerCase()}. ` +
    (y >= C.top ? 'Too high.' : y <= C.bottom ? 'Too low.' : 'Off the midline.');
  return { inCtm, dx: x, dy: y - (C.top + C.bottom) / 2, verdict, onWhat: f.name };
};

// ---------------------------------------------------------------------------------------
// 3D model
// ---------------------------------------------------------------------------------------
CRIC.buildNeck = (scene, N) => {
  const A = CRIC.A, T = N.thyroid, C = N.ctm;
  const group = new THREE.Group();
  const parts = {};   // name → mesh (for X-ray / labels)
  const V = (x, y, z) => new THREE.Vector3(x, y, z);

  // A surface from a function f(u, v) → Vector3, u and v from 0 to 1.
  const surface = (f, nu, nv, mat, flip = false) => {
    const pos = [], idx = [];
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = f(i / nu, j / nv); pos.push(p.x, p.y, p.z); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1;
      if (flip) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat); group.add(m); return m;
  };
  const mat = (color, opts = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0, side: THREE.DoubleSide, ...opts });
  const cartilage = mat(0xdde7ee, { roughness: 0.35 });
  const ringPoint = (r, th, y) => V(r * Math.sin(th), y, A.airwayZ + r * Math.cos(th));

  // Thyroid cartilage: two laminae meeting in front (V seen from above), notch at the top.
  const thyroidAt = (s, side) => V(side * T.wingX * s, 0, T.apexZ + (T.wingZ - T.apexZ) * s - 2.5 * s * (1 - s));
  parts.thyroid = surface((u, v) => {
    const side = u < 0.5 ? -1 : 1, s = Math.abs(u - 0.5) * 2;
    const p = thyroidAt(s, side);
    const bottom = C.top - 3 * s * s;                       // lower border dips a little at the back
    p.y = bottom + (CRIC.thyroidTop(T, p.x) - bottom) * v;
    return p;
  }, 48, 14, cartilage);

  // Cricoid ring: low anterior arch, tall posterior lamina.
  parts.cricoid = surface((u, v) => {
    const th = (u - 0.5) * 2 * Math.PI;
    return ringPoint(A.cricoidR, th, A.cricoidBottom + (CRIC.cricoidTop(N, th) - A.cricoidBottom) * v);
  }, 72, 6, cartilage);

  // Cricothyroid membrane: the gap in front between thyroid and cricoid.
  const thMax = Math.asin(Math.min(0.95, (C.half + 4) / A.cricoidR));
  parts.ctm = surface((u, v) => {
    const th = (u - 0.5) * 2 * thMax;
    const p = ringPoint(A.cricoidR, th, 0);
    p.y = CRIC.cricoidTop(N, th) + (C.top - CRIC.cricoidTop(N, th)) * v;
    return p;
  }, 20, 4, mat(0xf2d27a, { transparent: true, opacity: 0.85, roughness: 0.4 }));

  // Tracheal rings (horseshoes open at the back) + the soft back wall.
  const rings = new THREE.Group();
  for (let k = 0; k < A.rings; k++) {
    const yTop = A.ringFirstTop - k * (A.ringH + A.ringGap);
    const m = surface((u, v) => ringPoint(A.trachR, (u - 0.5) * 2 * 0.8 * Math.PI, yTop - A.ringH * v), 40, 2, cartilage);
    group.remove(m); rings.add(m);
  }
  group.add(rings); parts.trachea = rings;
  const yLow = A.ringFirstTop - A.rings * (A.ringH + A.ringGap);
  surface((u, v) => ringPoint(A.trachR, Math.PI + (u - 0.5) * 0.45 * Math.PI, A.cricoidBottom - (A.cricoidBottom - yLow) * v), 8, 10,
    mat(0xc9837a, { transparent: true, opacity: 0.6 }));

  // Hyoid bone: a U-shaped bar.
  const hyoidCurve = new THREE.CatmullRomCurve3([V(-21, A.hyoidY + 2, -14), V(-14, A.hyoidY, -2), V(0, A.hyoidY, 3), V(14, A.hyoidY, -2), V(21, A.hyoidY + 2, -14)]);
  parts.hyoid = new THREE.Mesh(new THREE.TubeGeometry(hyoidCurve, 40, 2.6, 10), mat(0xeee4cf, { roughness: 0.45 }));
  group.add(parts.hyoid);

  // Thyrohyoid membrane (between hyoid and thyroid) — faint.
  surface((u, v) => {
    const side = u < 0.5 ? -1 : 1, s = Math.abs(u - 0.5) * 2;
    const p = thyroidAt(s, side);
    const y0 = CRIC.thyroidTop(T, p.x);
    p.y = y0 + (A.hyoidY - 1 - y0) * v;
    p.z += 1.5 * v;
    return p;
  }, 30, 4, mat(0xe8cdb8, { transparent: true, opacity: 0.3, depthWrite: false }));

  // Thyroid gland: isthmus across rings 2–4 and two lobes beside the trachea.
  const gland = mat(0xa8473f, { roughness: 0.6 });
  const blob = (x, y, z, rx, ry, rz) => { const m = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), gland); m.position.set(x, y, z); m.scale.set(rx, ry, rz); return m; };
  parts.gland = new THREE.Group();
  parts.gland.add(blob(0, A.isthmus.y, 1.5, 11, A.isthmus.h, 3.2), blob(-16, -24, -5, 8, 21, 9), blob(16, -24, -5, 8, 21, 9));
  group.add(parts.gland);

  // Sternocleidomastoid muscles: from behind the ear (high, lateral, back) to the sternum / clavicle.
  const muscle = mat(0x9c3b34, { roughness: 0.7 });
  parts.scm = new THREE.Group();
  const k = N.neckHalfWidth / 52;   // narrower / wider necks
  for (const s of [-1, 1]) {
    const c = new THREE.CatmullRomCurve3([V(s * 44 * k, 66, -40), V(s * 34 * k, 10, -16), V(s * 14 * k, -88, -5)]);
    parts.scm.add(new THREE.Mesh(new THREE.TubeGeometry(c, 30, 7, 12), muscle));
  }
  group.add(parts.scm);

  // Skin: the front half of the neck, slightly translucent so X-ray mode can fade it.
  const W = N.neckHalfWidth;
  parts.skin = surface((u, v) => {
    const x = (u - 0.5) * 2 * W * 0.999;
    const y = A.neckBottom + (A.neckTop - A.neckBottom) * v;
    return V(x, y, CRIC.skinZ(N, x, y));
  }, 64, 70, new THREE.MeshStandardMaterial({ color: 0xe0ac8f, roughness: 0.6, transparent: true, opacity: 1, side: THREE.FrontSide }), true);
  parts.skin.renderOrder = 10;

  // Chin / jaw above, collarbones below — so it reads as a neck at a glance.
  const skinMat = parts.skin.material;
  const jaw = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), skinMat);
  jaw.scale.set(W * 1.05, 26, 60); jaw.position.set(0, A.neckTop + 14, CRIC.skinZ(N, 0, A.neckTop) - 52);
  group.add(jaw); parts.jaw = jaw;
  for (const s of [-1, 1]) {
    const c = new THREE.CatmullRomCurve3([V(s * 10, A.neckBottom + 2, N.tissue - 6), V(s * 45, A.neckBottom + 6, N.tissue - 14), V(s * 85, A.neckBottom + 2, N.tissue - 30)]);
    const m = new THREE.Mesh(new THREE.TubeGeometry(c, 24, 7, 12), skinMat);
    group.add(m);
  }

  scene.add(group);
  return {
    group, parts,
    dispose() { scene.remove(group); group.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); },
  };
};

// Landmark positions for labels (3D points).
CRIC.landmarks = (N) => {
  const A = CRIC.A, T = N.thyroid, C = N.ctm;
  return [
    { name: 'Hyoid bone', p: [0, A.hyoidY, 5] },
    { name: 'Thyroid notch', p: [0, CRIC.thyroidTop(T, 0), T.apexZ + 1] },
    { name: 'Thyroid cartilage', left: true, p: [-T.wingX * 0.55, (C.top + T.top) / 2, T.apexZ + (T.wingZ - T.apexZ) * 0.55] },
    { name: 'Cricothyroid membrane', p: [-2, 0, 1], key: true, left: true },
    { name: 'Cricoid ring', p: [3, (C.bottom + A.cricoidBottom) / 2, 1] },
    { name: 'Thyroid gland (isthmus)', p: [4, A.isthmus.y, 5] },
    { name: 'Tracheal rings', p: [7, -50, -3] },
    { name: 'Sternocleidomastoid', p: [34 * N.neckHalfWidth / 52, 0, -8] },
  ];
};
