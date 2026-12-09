// body.js — R2 "realism": the patient around the neck: head (tilted back, as for a cricothyrotomy or a scan),
// face, jaw and chin, the back and sides of the neck, shoulders, collarbones and upper chest.
//
// Used by the cricothyrotomy simulator and the airway ultrasound (both build their neck with CRIC.buildNeck).
//
// How it is made (no 3D model files — everything is built in code):
//   - The body is described as a "distance function": for any point, how far it is from the skin (negative =
//     inside). Simple shapes (ellipsoids, capsules, a rounded torso) are BLENDED smoothly into each other
//     ("smooth union"), which gives natural, rounded transitions — chin into neck, neck into shoulders.
//   - A mesh is pulled out of that function on a 4 mm grid ("surface nets"), then every corner is nudged
//     exactly onto the surface, and its normal comes from the function (smooth shading, no facets).
//   - The FRONT of the neck (where the finger, the scalpel and the probe work) is NOT replaced: it stays the
//     exact surface from CRIC.skinZ (the separate "skin" mesh, which can be cut). The body has a hole there and
//     overlaps its edge a little, so the two read as one skin.
// Coordinates: as in neck.js (mm; x = patient's LEFT, y = toward the head, z = anterior; origin = front of the CTM).

window.CRIC = window.CRIC || {};

// Per-neck look of the rest of the body (head size, softness). Assumptions — see CLAUDE.md (R2).
CRIC.BODY = {
  male:   { head: 1.0,  jaw: 1.0,  soft: 0,   shoulders: 1.0 },
  female: { head: 0.93, jaw: 0.9,  soft: 0,   shoulders: 0.88 },
  obese:  { head: 1.04, jaw: 1.05, soft: 1,   shoulders: 1.15 },
};

CRIC.buildBody = (N) => {
  const B = CRIC.BODY[N.id] || CRIC.BODY.male;
  const A = CRIC.A, W = N.neckHalfWidth;
  const bF = 46 * (1 + 0.004 * W);          // front depth of the neck ellipse (same numbers as CRIC.skinZ)
  const zc = N.tissue - bF;                 // centre of the neck ellipse (front skin at the sides is here)
  const bB = 62 + 14 * B.soft;              // back of the neck

  // ---- Distance-function toolbox ----
  const len3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
  const ell = (x, y, z, rx, ry, rz) => {                 // ellipsoid (approximate distance, good near the surface)
    const k0 = len3(x / rx, y / ry, z / rz), k1 = len3(x / (rx * rx), y / (ry * ry), z / (rz * rz));
    return k1 === 0 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1;
  };
  const cap = (x, y, z, ax, ay, az, bx, by, bz, r) => {  // capsule (a rounded rod from a to b)
    const px = x - ax, py = y - ay, pz = z - az, dx = bx - ax, dy = by - ay, dz = bz - az;
    const h = Math.max(0, Math.min(1, (px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz)));
    return len3(px - dx * h, py - dy * h, pz - dz * h) - r;
  };
  const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
  const smax = (a, b, k) => -smin(-a, -b, k);

  // ---- The head, tilted back (extension) ----
  // Built upright in its own frame (y up, z = where the face looks), then rotated back by EXT degrees about
  // a point P behind the throat (roughly the top of the spine). That puts the chin up and forward.
  const EXT = 35 * Math.PI / 180, ce = Math.cos(EXT), se = Math.sin(EXT);
  const P = { x: 0, y: 90, z: -56 };
  const hs = B.head, js = B.jaw;
  const toHead = (x, y, z) => {                          // body → head frame (inverse rotation), and un-scale
    const dy = y - P.y, dz = z - P.z;
    return [x / hs, (dy * ce - dz * se) / hs, (dy * se + dz * ce) / hs];
  };
  const head = (x, y, z) => {
    const [hx, hy, hz] = toHead(x, y, z), ax = Math.abs(hx);
    // Far from the head? A bounding shape is enough (it is never further than the head itself) — saves time.
    const bound = ell(hx, hy - 50, hz - 20, 106, 140, 130);
    if (bound > 24) return bound * hs;
    let d = ell(hx, hy - 80, hz - 5, 73, 90, 98);                                   // cranium
    d = smin(d, ell(hx, hy - 15, hz - 55, 58, 45, 50), 14);                         // mid-face, cheeks
    d = smin(d, ell(hx, hy + 22, hz - 52, 52 * js, 24, 48), 12);                    // lower jaw
    d = smin(d, ell(hx, hy + 40, hz - 90, 21 * js, 13, 12), 10);                    // chin
    d = smin(d, cap(ax, hy, hz, 47 * js, -25, 22, 45, 15, 8, 10), 10);              // jaw angles (rami)
    d = smin(d, cap(hx, hy, hz, 0, 42, 101, 0, 6, 124, 6.5), 6);                    // nose bridge → tip
    d = smin(d, ell(hx, hy - 3, hz - 114, 15, 8, 10), 5);                           // nostrils (alae)
    d = smin(d, ell(hx, hy + 10, hz - 101, 22, 5, 6.5), 5);                         // upper lip
    d = smin(d, ell(hx, hy + 20, hz - 98, 20, 5, 6.5), 5);                          // lower lip
    d = smax(d, -ell(ax - 31, hy - 44, hz - 104, 15, 10, 12), 7);                   // eye sockets
    d = smin(d, ell(ax - 74, hy - 30, hz + 4, 8, 29, 17), 6);                       // ears
    d = smax(d, -ell(ax - 83, hy - 28, hz + 2, 5, 13, 8), 3);                        // the hollow of the ear (concha)
    if (B.soft) {                                                                    // fuller cheeks and a double chin
      d = smin(d, ell(ax - 30, hy - 5, hz - 75, 26, 26, 22), 12);
      d = smin(d, ell(hx, hy + 52, hz - 62, 42, 20, 34), 14);
    }
    return d * hs;
  };

  // ---- The neck (its front = the same ellipse and bumps as CRIC.skinZ) ----
  const neck = (x, y, z) => {
    const front = z > zc;
    let d = ell(x, 0, z - zc, W, 1e6, front ? bF : bB);
    // Front-only details (Adam's apple, sternal notch, the rise toward the chin), as in CRIC.skinZ.
    const f = Math.max(0, Math.min(1, (z - zc) / 20));
    if (f > 0) {
      let e = N.bump * Math.exp(-(x * x) / 140 - ((y - 24) ** 2) / 160);
      e -= 6 * Math.exp(-(x * x) / 200 - ((y - A.neckBottom - 4) ** 2) / 60);
      if (y > 50) e += y <= 70 ? 0.02 * (y - 50) ** 2 : 8 + 16 * (1 - Math.exp(-(y - 70) / 20));   // rise toward the chin (no kink at 70)
      d -= f * e;
    }
    d += 0.5 * f;                       // the front sits 0.5 mm behind the skin mesh, which is drawn over it
    return smax(smax(d, y - 105, 16), -175 - y, 8);                                 // its top is hidden inside the head
  };

  // ---- Shoulders and upper chest ----
  // The chest is an elliptic cylinder; its top is level with the collarbones in front and slopes up toward the
  // neck at the back (the trapezius), down to the shoulder tips at the sides.
  const SW = 185 * B.shoulders;
  const clamp01 = (t) => Math.max(0, Math.min(1, t));
  const topY = (ax, z) => -102 + clamp01((5 - z) / 90) * Math.max(0, 55 - 0.33 * Math.max(0, ax - 50));
  const torso = (x, y, z) => smax(ell(x, 0, z + 100, SW, 1e6, 110 + 12 * B.soft), (y - topY(Math.abs(x), z)) / 1.35, 28);
  const body = (x, y, z) => {
    const ax = Math.abs(x);
    // Neck into head: a wide, smooth curve under the chin (the panel of front skin ends at y = 70, so the
    // blend only widens above it, so the two never cross at a shallow angle).
    let d = smin(neck(x, y, z), head(x, y, z), 6 + 30 * clamp01((y - 70) / 25));
    // Neck into shoulders: a wide, soft join behind and at the sides, a tighter one in front (the front of the neck
    // must stay exactly where CRIC.skinZ says).
    d = smin(d, torso(x, y, z), 20 + 24 * clamp01(-z / 60));
    // Collarbones: thin ridges from beside the sternal notch out to the shoulder, following the chest's curve.
    const cl = Math.min(cap(ax, y, z, 17, -99, 3, 80, -102, -2, 4.5), cap(ax, y, z, 80, -102, -2, 150 * B.shoulders, -106, -36, 4.5));
    d = smin(d, cl, 12);
    // Upper arms hanging at the sides, rounded over the shoulder (deltoid).
    d = smin(d, cap(ax, y, z, 168 * B.shoulders, -128, -95, 192 * B.shoulders, -340, -100, 46 + 6 * B.soft), 30);
    return Math.max(d, -250 - y);                                                   // cut off below the picture
  };

  CRIC._bodySDF = body;                 // (kept for testing in the browser console)

  // ---- Surface nets on a 4 mm grid (only cells near the surface are evaluated exactly) ----
  const S = 4, X0 = -264, Y0 = -252, Z0 = -230, NX = 133, NY = 132, NZ = 106;
  const val = new Float32Array(NX * NY * NZ);
  const I = (i, j, k) => (k * NY + j) * NX + i;
  // Coarse pass every 3 cells: far from the surface, the coarse value is good enough (only its sign matters).
  const CS = 3;
  for (let k = 0; k < NZ; k += CS) for (let j = 0; j < NY; j += CS) for (let i = 0; i < NX; i += CS) {
    const d = body(X0 + i * S, Y0 + j * S, Z0 + k * S);
    for (let c = 0; c < CS && k + c < NZ; c++) for (let b = 0; b < CS && j + b < NY; b++) for (let a = 0; a < CS && i + a < NX; a++) {
      if (Math.abs(d) > S * CS * 1.8) val[I(i + a, j + b, k + c)] = d;
      else val[I(i + a, j + b, k + c)] = body(X0 + (i + a) * S, Y0 + (j + b) * S, Z0 + (k + c) * S);
    }
  }
  // Value and gradient from 4 samples on a small tetrahedron (cheaper than 7 samples).
  const TE = 0.5, tv = [[1, -1, -1], [-1, -1, 1], [-1, 1, -1], [1, 1, 1]];
  const probe = (x, y, z) => {
    let f = 0, gx = 0, gy = 0, gz = 0;
    for (const [a, b, c] of tv) { const v = body(x + a * TE, y + b * TE, z + c * TE); f += v; gx += a * v; gy += b * v; gz += c * v; }
    return [f / 4, gx / (4 * TE), gy / (4 * TE), gz / (4 * TE)];
  };
  // One vertex per cell that the surface passes through.
  const vid = new Int32Array(NX * NY * NZ).fill(-1);
  const pos = [], nor = [];
  const corners = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const cv = new Float32Array(8);
  for (let k = 0; k < NZ - 1; k++) for (let j = 0; j < NY - 1; j++) for (let i = 0; i < NX - 1; i++) {
    let inside = 0;
    for (let c = 0; c < 8; c++) { const o = corners[c]; cv[c] = val[I(i + o[0], j + o[1], k + o[2])]; if (cv[c] < 0) inside++; }
    if (inside === 0 || inside === 8) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of edges) {
      if ((cv[a] < 0) === (cv[b] < 0)) continue;
      const t = cv[a] / (cv[a] - cv[b]), oa = corners[a], ob = corners[b];
      sx += oa[0] + (ob[0] - oa[0]) * t; sy += oa[1] + (ob[1] - oa[1]) * t; sz += oa[2] + (ob[2] - oa[2]) * t; n++;
    }
    let x = X0 + (i + sx / n) * S, y = Y0 + (j + sy / n) * S, z = Z0 + (k + sz / n) * S;
    // Nudge onto the surface (two Newton steps), then the normal from the function.
    let g;
    for (let it = 0; it < 2; it++) {
      g = probe(x, y, z);
      // Newton step toward the surface, at most 1.5 mm (where blends make the gradient weak, a full step
      // would throw the point off and leave a jagged crease).
      const gl2 = Math.hypot(g[1], g[2], g[3]) || 1, step = Math.max(-1.5, Math.min(1.5, g[0] / Math.max(gl2, 0.5)));
      x -= step * g[1] / gl2; y -= step * g[2] / gl2; z -= step * g[3] / gl2;
    }
    const gl = Math.hypot(g[1], g[2], g[3]) || 1;          // normal: the last gradient (the point moved < 1 mm)
    vid[I(i, j, k)] = pos.length / 3;
    pos.push(x, y, z); nor.push(g[1] / gl, g[2] / gl, g[3] / gl);
  }
  // Quads across every grid edge where the surface crosses. Skip those under the front skin (it is drawn there).
  const idx = [];
  const P3 = (v) => [pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]];
  const underFront = (v) => {
    const [x, y, z] = P3(v);
    // Hidden under the skin mesh (and not pushed in front of it by the chin or chest blends).
    return Math.abs(x) < W * 0.88 && y > A.neckBottom + 12 && y < A.neckTop - 16 && z > zc && z < CRIC.skinZ(N, x, y) + 0.15;
  };
  const quad = (a, b, c, d, flip) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (underFront(a) && underFront(b) && underFront(c) && underFront(d)) return;
    if (flip) idx.push(a, b, c, a, c, d); else idx.push(a, c, b, a, d, c);   // outward-facing triangles
  };
  for (let k = 1; k < NZ - 1; k++) for (let j = 1; j < NY - 1; j++) for (let i = 1; i < NX - 1; i++) {
    const v0 = val[I(i, j, k)] < 0;
    if (v0 !== (val[I(i + 1, j, k)] < 0)) quad(vid[I(i, j - 1, k - 1)], vid[I(i, j, k - 1)], vid[I(i, j, k)], vid[I(i, j - 1, k)], v0);
    if (v0 !== (val[I(i, j + 1, k)] < 0)) quad(vid[I(i - 1, j, k - 1)], vid[I(i - 1, j, k)], vid[I(i, j, k)], vid[I(i, j, k - 1)], v0);
    if (v0 !== (val[I(i, j, k + 1)] < 0)) quad(vid[I(i - 1, j - 1, k)], vid[I(i, j - 1, k)], vid[I(i, j, k)], vid[I(i - 1, j, k)], v0);
  }

  // ---- Colours: skin, with pinker lips, cheeks and nose tip, darker brows and short hair ----
  const col = new Float32Array(pos.length);
  const skin = new THREE.Color(CRIC.SKIN), lip = new THREE.Color(0xb96a68), blush = new THREE.Color(0xe39a86);
  const brow = new THREE.Color(0x5a4334), hair = new THREE.Color(0x3a2c24), q = new THREE.Color();
  const gown = new THREE.Color(0x9fb9cc), gownDot = new THREE.Color(0x4e6f8c);
  const near = (hx, hy, hz, cx, cy, cz, rx, ry, rz) => Math.max(0, 1 - Math.hypot((hx - cx) / rx, (hy - cy) / ry, (hz - cz) / rz));
  for (let v = 0; v < pos.length / 3; v++) {
    const [x, y, z] = P3(v);
    const [hx, hy, hz] = toHead(x, y, z), ax = Math.abs(hx);
    q.copy(skin);
    q.lerp(blush, 0.5 * near(ax, hy, hz, 38, 10, 88, 22, 18, 20) + 0.4 * near(hx, hy, hz, 0, 6, 124, 12, 10, 10));
    q.lerp(lip, Math.min(1, 1.6 * (near(hx, hy, hz, 0, -10, 104, 22, 6, 10) + near(hx, hy, hz, 0, -21, 101, 20, 6, 10))));
    q.lerp(brow, 0.85 * Math.min(1, 2.2 * near(ax, hy, hz, 31, 58, 100, 18, 4, 10)));
    // Hair: on the top and back of the head, above a line from the forehead to behind the ears.
    // Hair: the hairline is high on the forehead, comes down over the ears and lower at the nape (all smooth).
    const ss = (a, b, t) => { const u = Math.max(0, Math.min(1, (t - a) / (b - a))); return u * u * (3 - 2 * u); };
    const hairY = 62 + 56 * ss(15, 85, hz) - 42 * ss(-10, -85, hz) + 18 * ss(55, 20, ax) * ss(-30, 20, hz);
    q.lerp(hair, Math.max(0, Math.min(1, (hy - hairY) / 8 + 0.5)));
    // Hospital gown over the chest and shoulders (round neckline below the collarbones), faint woven pattern.
    const neckline = -118 - 18 * Math.exp(-x * x / 2500) + 0.45 * Math.max(0, Math.abs(x) - 60);
    const gw = Math.max(0, Math.min(1, (neckline - y) / 3));
    if (gw > 0) {
      const pat = 0.5 + 0.5 * Math.sin(x * 0.35) * Math.sin(y * 0.35 + z * 0.35);
      q.lerp(gown, gw).lerp(gownDot, gw * 0.35 * (pat > 0.85 ? 1 : 0));
    }
    col[v * 3] = q.r; col[v * 3 + 1] = q.g; col[v * 3 + 2] = q.b;
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
};

// The body mesh for a neck. Geometry is cached per neck (building takes about a second), and the material is
// a copy of the skin's that follows it (X-ray fade, cut-away). Where the two overlap, the body's neck lies
// 0.5 mm under the skin mesh (which carries the cut, the finger and the probe), so the skin mesh shows.
CRIC._bodyCache = {};
CRIC.bodyMesh = (N, skinMat) => {
  const key = N.id + ':' + N.neckHalfWidth + ':' + N.tissue + ':' + N.bump;
  const geo = CRIC._bodyCache[key] || (CRIC._bodyCache[key] = CRIC.buildBody(N));
  const mat = skinMat.clone();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 10;
  mesh.userData.keepGeometry = true;            // shared through the cache: do not dispose
  mesh.onBeforeRender = () => {                  // follow the skin's look (set by the X-ray / cut-away buttons)
    if (mat.opacity !== skinMat.opacity || mat.depthWrite !== skinMat.depthWrite || mat.side !== skinMat.side) {
      mat.opacity = skinMat.opacity; mat.depthWrite = skinMat.depthWrite; mat.side = skinMat.side;
    }
  };
  return mesh;
};
