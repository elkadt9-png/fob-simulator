// shapes.js — helpers for airway CROSS-SECTIONS (the outline of the lumen if you
// sliced the airway straight across at one point).
//
// Outlines are lists of 2D points [a, b] in millimetres, centred on the airway's
// centre line, as seen through the scope:
//   a = across the screen (+ = screen right)
//   b = up the screen    (+ = screen up)
//
// The airway builder turns each outline into a "radial profile": how far the wall
// is from the centre in each of 64 directions around the clock. Between two
// landmarks the profiles are blended smoothly.

window.FOB = window.FOB || {};

FOB.Shapes = {
  N: 64, // number of directions around the clock

  // Oval: total width w, total height h, shifted up the screen by dy.
  ellipse(w, h, dy = 0, n = 96) {
    const pts = [];
    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2;
      pts.push([(w / 2) * Math.cos(t), dy + (h / 2) * Math.sin(t)]);
    }
    return pts;
  },

  // "D" shape: an oval with its lower (posterior) side flattened at b = flatB.
  // Used for the trachea (flat posterior membranous wall).
  dShape(w, h, flatB) {
    return this.ellipse(w, h).map(([a, b]) => [a, Math.max(b, flatB)]);
  },

  // Smooth closed outline through a handful of key points.
  outline(points, n = 128) {
    const curve = new THREE.CatmullRomCurve3(
      points.map(([a, b]) => new THREE.Vector3(a, b, 0)), true, 'centripetal'
    );
    return curve.getSpacedPoints(n).slice(0, n).map((v) => [v.x, v.y]);
  },

  // Build a left-right symmetric outline from its RIGHT half: list points from the
  // top of the midline, down the right side, to the bottom of the midline.
  mirror(rightHalf) {
    const left = rightHalf.slice(1, -1).reverse().map(([a, b]) => [-a, b]);
    return rightHalf.concat(left);
  },

  // Keep only the part of an outline on one side of the midline
  // (sign = +1 keeps screen-right half, -1 keeps screen-left half).
  // Used to split the trachea into the two main bronchi at the carina.
  clipHalf(poly, sign) {
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const cur = poly[i], nxt = poly[(i + 1) % poly.length];
      const inCur = cur[0] * sign >= 0, inNxt = nxt[0] * sign >= 0;
      if (inCur) out.push(cur);
      if (inCur !== inNxt) {
        const t = cur[0] / (cur[0] - nxt[0]);
        out.push([0, cur[1] + t * (nxt[1] - cur[1])]);
      }
    }
    return out;
  },

  // Move an outline by (da, db).
  shift(poly, da, db) {
    return poly.map(([a, b]) => [a + da, b + db]);
  },

  // Radial profile: distance from the centre (0,0) to the outline in each of N
  // directions (direction 0 = screen right, then anticlockwise).
  profile(poly) {
    const N = this.N;
    const r = new Float32Array(N);
    for (let k = 0; k < N; k++) {
      const th = (k / N) * Math.PI * 2;
      const dx = Math.cos(th), dy = Math.sin(th);
      let best = Infinity;
      for (let i = 0; i < poly.length; i++) {
        const p = poly[i], q = poly[(i + 1) % poly.length];
        const ex = q[0] - p[0], ey = q[1] - p[1];
        const denom = dx * ey - dy * ex;
        if (Math.abs(denom) < 1e-12) continue;
        const t = (p[0] * ey - p[1] * ex) / denom; // distance along the ray
        const u = (p[0] * dy - p[1] * dx) / denom; // position along the edge
        if (t > 0 && u >= -1e-6 && u <= 1 + 1e-6 && t < best) best = t; // tiny tolerance: rays through corners
      }
      r[k] = best === Infinity ? 0.5 : best;
    }
    return r;
  },
};
