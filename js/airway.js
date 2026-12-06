// airway.js — builds the 3D airway from the anatomy data and answers
// "where is the scope tip?" questions.
//
// The airway is made of BRANCHES. Each branch is a tube that follows a centre line:
//   - the main branch: outside the face → lips/nostril → ... → carina
//   - one branch for each main bronchus, starting at the carina
// Along each branch the lumen outline changes smoothly from station to station
// (see anatomy.js). The epiglottis is a separate curved leaf, and the face is a
// flat skin-coloured surface with the mouth or nostril opening cut out of it.
//
// What other files use (kept small so a CT-based airway could provide the same):
//   startPoint, startDirection, startUp, openingS
//   constrain(point, tipRadius) → keeps a point inside the lumen, true if it hit the wall
//   locate(point)               → { region, s, onMain }

window.FOB = window.FOB || {};

FOB.Airway = {
  RING_SPACING: 0.5, // mm between rings of vertices along the airway

  // ==========================================================================
  // c = one case from FOB.Anatomy.build() (route, age, scenario already applied).
  create(scene, c) {
    const group = new THREE.Group(); // everything for this airway, so it can be removed in one go
    scene.add(group);
    const texture = this.makeMucosaTexture();

    // ---- Main branch ----
    const stations = c.stations;
    const main = this.buildBranch({
      name: c.label,
      points: stations.map((st) => new THREE.Vector3(...st.at)),
      // "Up" at the start = toward the chin (it becomes anterior below the mouth).
      up: new THREE.Vector3(0, -1, 0),
      keyframes: stations.map((st, i) => ({
        index: i, poly: this.sectionToPoly(st.section, st), region: st.region,
        tissue: st.tissue || 'mucosa', opening: !!st.opening,
        bulges: st.bulges || [], rough: st.rough || 0, tint: st.tint || null,
        lesionColor: st.lesionColor === undefined ? null : st.lesionColor,
      })),
      isMain: true,
      nasal: c.nasal,
      k: c.k,
      side: c.side,
      minLumen: c.minLumen,
    });
    main.hasChildren = c.bronchi.length > 0;

    // ---- Main bronchi ----
    const branches = [main];
    for (const b of c.bronchi) branches.push(this.buildBranch(this.bronchusSpec(main, b, c)));

    branches.forEach((br, idx) => {
      const others = branches.filter((o) => o !== br && !o.isMain && !br.isMain);
      // Where the two bronchi walls overlap exactly (just below the trachea), show only
      // the first bronchus's wall so the two don't flicker against each other.
      const hideAbove = idx === 1 ? 0.05 : 0.0;
      group.add(this.makeTubeMesh(br, texture, others, hideAbove));
    });
    group.add(this.makeFace(main, c));
    group.add(this.makeEpiglottis(c.epiglottis, texture));

    // ---- The airway object other files use ----
    const airway = {
      name: c.label,
      kase: c,
      group,
      branches,
      startPoint: main.P[0].clone(),
      startDirection: main.T[0].clone(),
      startUp: main.U[0].clone(),
      openingS: main.openingS,

      // Find the branch that best contains point p.
      query(p, tipRadius = 0) {
        let best = null;
        for (const br of branches) {
          const q = FOB.Airway.queryBranch(br, p, tipRadius);
          if (!best || q.excess < best.excess) best = q;
        }
        return best;
      },

      locate(p) {
        const q = this.query(p);
        return { region: q.branch.region[q.i], s: q.s, onMain: q.branch.isMain };
      },

      // Keep point p inside the lumen (moves p if needed). Returns true if the wall was hit.
      constrain(p, tipRadius) {
        const q = this.query(p, tipRadius);
        if (q.excess <= 0) return false;
        const br = q.branch;
        const sMax = br.hasChildren ? br.length : br.length - tipRadius;
        const sMin = br.isMain ? 0 : -3;
        const sC = Math.max(sMin, Math.min(sMax, q.sAlong));
        if (q.d > q.rmax) q.perp.multiplyScalar(q.d > 1e-6 ? q.rmax / q.d : 0);
        p.copy(q.center).addScaledVector(q.T, sC - q.s).add(q.perp);
        return true;
      },

      dispose() {
        scene.remove(group);
        group.traverse((o) => {
          if (o.geometry) o.geometry.dispose();
          if (o.material) o.material.dispose();
        });
        texture.dispose();
      },
    };
    return airway;
  },

  // Turn an anatomy "section" description into an outline (list of [a, b]).
  // st (optional) = the station, for its size stretch and left/right mirroring.
  sectionToPoly(section, st = {}) {
    const S = FOB.Shapes;
    let poly;
    if (section.ellipse) poly = S.ellipse(...section.ellipse);
    else if (section.dShape) poly = S.dShape(...section.dShape);
    else if (section.outline) poly = S.outline(section.outline());
    else throw new Error('Unknown section type');
    const [sx, sy] = st.size || [1, 1];
    const mx = st.mirror ? -1 : 1; // left nostril = mirror image of the right one
    return poly.map(([a, b]) => [a * sx * mx, b * sy]);
  },

  // Apply a station's bulges and lumpiness to its radial profile, and work out where
  // the lesion colour goes. Bulge strength falls off smoothly with angle ("bell curve").
  applyLesions(prof, kf, minLumen, seed) {
    const N = prof.length;
    const lesion = new Float32Array(N);
    const rnd = (n) => { const x = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453; return x - Math.floor(x); };
    const ph = [rnd(1), rnd(2), rnd(3)].map((v) => v * Math.PI * 2);
    for (let j = 0; j < N; j++) {
      const th = (j / N) * 360;
      let push = 0, mark = 0;
      for (const b of kf.bulges) {
        let d = Math.abs(((th - b.angle) % 360 + 540) % 360 - 180); // angle difference 0…180
        const g = Math.exp(-4 * (d / b.width) ** 2);
        push += b.depth * g;
        mark = Math.max(mark, g);
      }
      const t = (j / N) * Math.PI * 2;
      const lump = kf.rough * (0.5 * Math.sin(5 * t + ph[0]) + 0.3 * Math.sin(9 * t + ph[1]) + 0.2 * Math.sin(14 * t + ph[2]));
      const r0 = prof[j];
      prof[j] = Math.max(r0 - push + lump * Math.max(mark, kf.bulges.length ? 0 : 1), Math.min(r0, minLumen));
      lesion[j] = mark;
    }
    return lesion;
  },

  // Description of a main bronchus branch, starting at the end of the main branch.
  // Each bronchus starts as an exact copy of the end of the trachea, then curves off and
  // narrows to its own size. Where the two bronchi overlap, the wall parts lying inside
  // the other bronchus are hidden (see makeTubeMesh) — what is left is one Y-shaped
  // surface, and the carina ridge forms where the two inner walls meet.
  bronchusSpec(main, b, c) {
    const k = c.k;
    const S = FOB.Shapes;
    const n = main.P.length - 1;
    const C = main.P[n], T = main.T[n], U = main.U[n], R = main.R[n];
    // Screen-right (R) is the patient's LEFT below the mouth.
    const sideVec = R.clone().multiplyScalar(b.side === 'left' ? 1 : -1);
    const ang = (b.angleDeg * Math.PI) / 180;
    const dir = T.clone().multiplyScalar(Math.cos(ang)).addScaledVector(sideVec, Math.sin(ang));
    const tracheaEnd = main.keyframes[main.keyframes.length - 1].poly;
    const bend = C.clone().addScaledVector(T, 2 * k);
    return {
      name: b.name,
      points: [
        C.clone(),
        bend,
        bend.clone().addScaledVector(dir, b.length * 0.35),
        bend.clone().addScaledVector(dir, b.length),
      ],
      up: U.clone(),
      keyframes: [
        { s: 0, poly: tracheaEnd, region: 'Carina', tissue: 'bronchus' },
        { s: 14 * k, poly: S.ellipse(b.diameter, b.diameter), region: b.name, tissue: 'bronchus' },
        { s: 1e9, poly: S.ellipse(b.diameter * 0.9, b.diameter * 0.9), region: b.name, tissue: 'bronchus' },
      ],
      isMain: false,
      k,
      minLumen: c.minLumen,
    };
  },

  // ==========================================================================
  // Build one branch: sample its centre line every RING_SPACING mm and work out,
  // at each sample, the direction arrows and the lumen profile.
  buildBranch(spec) {
    const curve = new THREE.CatmullRomCurve3(spec.points, false, 'centripetal');
    const length = curve.getLength();
    const n = Math.max(2, Math.ceil(length / this.RING_SPACING));
    const br = {
      name: spec.name, isMain: !!spec.isMain, nasal: !!spec.nasal, hasChildren: false, length,
      k: spec.k || 1, side: spec.side || 'right',
      P: [], T: [], U: [], R: [], s: [], prof: [], region: [], tissue: [], openingS: 0,
      tintC: [], tintA: [], lesC: [], lesA: [], // scenario colours at each sample
    };

    for (let i = 0; i <= n; i++) {
      br.P.push(curve.getPointAt(i / n));
      br.T.push(curve.getTangentAt(i / n).normalize());
      br.s.push((length * i) / n);
    }

    // Direction arrows that don't twist: U = "screen up", R = "screen right".
    let up = spec.up.clone();
    for (let i = 0; i <= n; i++) {
      const T = br.T[i];
      up.addScaledVector(T, -up.dot(T)).normalize(); // keep "up" perpendicular to the centre line
      br.U.push(up.clone());
      br.R.push(new THREE.Vector3().crossVectors(T, up)); // camera right = forward × up
    }

    // Where along the branch is each keyframe?
    const minLumen = spec.minLumen || 3;
    const kfs = spec.keyframes.map((k, ki) => {
      let s = k.s;
      if (k.index !== undefined) {
        let bi = 0, bd = Infinity;
        const target = spec.points[k.index];
        br.P.forEach((p, i) => { const d = p.distanceToSquared(target); if (d < bd) { bd = d; bi = i; } });
        s = br.s[bi];
      }
      const kf = { bulges: [], rough: 0, tint: null, lesionColor: null, ...k, s: Math.min(s, length) };
      kf.prof = FOB.Shapes.profile(k.poly);
      kf.lesion = this.applyLesions(kf.prof, kf, minLumen, ki + 1);
      kf.tintColor = new THREE.Color(kf.tint ? kf.tint.color : 0xffffff);
      kf.tintAmt = kf.tint ? kf.tint.amount : 0;
      kf.lesColor = new THREE.Color(kf.lesionColor === null ? 0xffffff : kf.lesionColor);
      if (kf.lesionColor === null) kf.lesion.fill(0); // bulge without its own colour: shape only
      return kf;
    });
    br.keyframes = kfs;
    const opening = kfs.find((k) => k.opening);
    br.openingS = opening ? opening.s : 0;

    // Profile at every sample = smooth blend between the neighbouring keyframes.
    const N = FOB.Shapes.N;
    for (let i = 0; i <= n; i++) {
      const s = br.s[i];
      let k = 0;
      while (k < kfs.length - 2 && kfs[k + 1].s <= s) k++;
      const k0 = kfs[k], k1 = kfs[Math.min(k + 1, kfs.length - 1)];
      let t = k1.s > k0.s ? (s - k0.s) / (k1.s - k0.s) : 1;
      t = Math.max(0, Math.min(1, t));
      t = t * t * (3 - 2 * t); // "smoothstep": eases in and out
      const prof = new Float32Array(N), les = new Float32Array(N);
      for (let j = 0; j < N; j++) {
        prof[j] = k0.prof[j] + (k1.prof[j] - k0.prof[j]) * t;
        les[j] = k0.lesion[j] + (k1.lesion[j] - k0.lesion[j]) * t;
      }
      br.prof.push(prof);
      br.lesA.push(les);
      // Colours: if only one neighbour has a colour, use it (its amount still fades out).
      const pick = (c0, has0, c1, has1) => (has0 && has1 ? c0.clone().lerp(c1, t) : (has1 ? c1 : c0).clone());
      br.lesC.push(pick(k0.lesColor, k0.lesionColor !== null, k1.lesColor, k1.lesionColor !== null));
      br.tintC.push(pick(k0.tintColor, !!k0.tint, k1.tintColor, !!k1.tint));
      br.tintA.push(k0.tintAmt + (k1.tintAmt - k0.tintAmt) * t);
      const cur = s >= k1.s ? k1 : k0;
      br.region.push(cur.region);
      br.tissue.push(cur.tissue);
    }
    return br;
  },

  // Lumen radius of branch br at sample i (+ fraction t to the next) in direction theta.
  profileAt(br, i, t, theta) {
    const N = FOB.Shapes.N;
    let x = (theta / (Math.PI * 2)) * N;
    x = ((x % N) + N) % N;
    const j0 = Math.floor(x), j1 = (j0 + 1) % N, f = x - j0;
    const p0 = br.prof[i], p1 = br.prof[Math.min(i + 1, br.prof.length - 1)];
    const r0 = p0[j0] + (p0[j1] - p0[j0]) * f;
    const r1 = p1[j0] + (p1[j1] - p1[j0]) * f;
    return r0 + (r1 - r0) * t;
  },

  // How far is point p outside branch br? (excess <= 0 means inside.)
  queryBranch(br, p, tipRadius) {
    const P = br.P;
    let bestD2 = Infinity, bi = 0, bt = 0;
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1];
      const abx = b.x - a.x, aby = b.y - a.y, abz = b.z - a.z;
      const len2 = abx * abx + aby * aby + abz * abz;
      let t = ((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / len2;
      t = Math.max(0, Math.min(1, t));
      const qx = a.x + abx * t - p.x, qy = a.y + aby * t - p.y, qz = a.z + abz * t - p.z;
      const d2 = qx * qx + qy * qy + qz * qz;
      if (d2 < bestD2) { bestD2 = d2; bi = i; bt = t; }
    }
    const i = bi, t = bt, j = Math.min(i + 1, P.length - 1);
    const center = P[i].clone().lerp(P[j], t);
    const T = br.T[i].clone().lerp(br.T[j], t).normalize();
    const U = br.U[i].clone().lerp(br.U[j], t).normalize();
    const R = br.R[i].clone().lerp(br.R[j], t).normalize();
    const s = br.s[i] + (br.s[j] - br.s[i]) * t;

    const off = p.clone().sub(center);
    const along = off.dot(T);
    const perp = off.addScaledVector(T, -along);
    const a = perp.dot(R), b = perp.dot(U);
    const d = Math.hypot(a, b);
    const r = this.profileAt(br, i, t, Math.atan2(b, a));
    const rmax = Math.max(0, r - tipRadius);
    const sAlong = s + along;
    const sMax = br.hasChildren ? br.length : br.length - tipRadius;
    const sMin = br.isMain ? 0 : -3;
    const excess = Math.max(0, d - rmax) + Math.max(0, sAlong - sMax, sMin - sAlong);
    return { branch: br, i, t, s, sAlong, center, T, perp, d, rmax, excess };
  },

  // ==========================================================================
  // 3D surfaces

  // others = branches whose INSIDE should hide this branch's wall (bronchus vs bronchus).
  makeTubeMesh(br, texture, others = [], hideAbove = 0.15) {
    const N = FOB.Shapes.N;
    const TEX_MM = 20; // the wall texture repeats every 20 mm, along and around the airway
    const positions = [], uvs = [], colors = [], inside = [], indices = [];
    const col = new THREE.Color();
    const v = new THREE.Vector3();
    // Only draw from the opening (lips / nostril) inward — the outside is open air.
    let i0 = 0;
    while (i0 < br.s.length - 1 && br.s[i0] < br.openingS) i0++;

    for (let i = i0; i < br.P.length; i++) {
      const P = br.P[i], U = br.U[i], R = br.R[i], prof = br.prof[i];
      // Texture across the wall: repeat a whole number of times around the ring (no seam),
      // about once every TEX_MM of wall.
      let perimeter = 0;
      for (let k = 0; k < N; k++) {
        const t0 = (k / N) * Math.PI * 2, t1 = ((k + 1) / N) * Math.PI * 2;
        perimeter += Math.hypot(prof[(k + 1) % N] * Math.cos(t1) - prof[k] * Math.cos(t0),
                                prof[(k + 1) % N] * Math.sin(t1) - prof[k] * Math.sin(t0));
      }
      const repeats = Math.max(1, Math.round(perimeter / TEX_MM));
      let around = 0, prevA = null, prevB = null; // distance around the ring so far
      for (let k = 0; k <= N; k++) {
        const th = (k / N) * Math.PI * 2;
        const r = prof[k % N];
        const a = r * Math.cos(th), b = r * Math.sin(th);
        if (prevA !== null) around += Math.hypot(a - prevA, b - prevB);
        prevA = a; prevB = b;
        v.set(P.x + R.x * a + U.x * b, P.y + R.y * a + U.y * b, P.z + R.z * a + U.z * b);
        positions.push(v.x, v.y, v.z);
        uvs.push((around / perimeter) * repeats, br.s[i] / TEX_MM);
        this.tissueColor(col, br, i, a, b);
        colors.push(col.r, col.g, col.b);
        // How deep (mm) is this wall point inside another bronchus? (negative = not inside)
        let depth = -10; // (bronchi only; the main branch has no 'others')
        for (const o of others) {
          const q = this.queryBranch(o, v, 0);
          if (q.sAlong > 0.5) depth = Math.max(depth, q.excess > 0 ? -q.excess : q.rmax - q.d);
        }
        inside.push(depth);
      }
    }
    const row = N + 1, rings = br.P.length - i0;
    for (let i = 0; i < rings - 1; i++) {
      for (let k = 0; k < N; k++) {
        const a = i * row + k, b = (i + 1) * row + k, c = (i + 1) * row + k + 1, d = i * row + k + 1;
        indices.push(a, b, d, b, c, d);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    const material = new THREE.MeshStandardMaterial({
      map: texture, vertexColors: true, roughness: 0.45, metalness: 0, side: THREE.DoubleSide,
    });
    if (others.length) {
      // Hide the parts of this wall that lie inside the other bronchus. The "inside"
      // value is blended smoothly across each triangle, so the cut line is smooth.
      g.setAttribute('insideOther', new THREE.Float32BufferAttribute(inside, 1));
      material.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nattribute float insideOther;\nvarying float vInsideOther;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\nvInsideOther = insideOther;');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nvarying float vInsideOther;')
          .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vInsideOther > ' + hideAbove.toFixed(2) + ') discard;');
      };
    }
    return new THREE.Mesh(g, material);
  },

  // Wall colours. a, b = position of the vertex in the cross-section (b = screen up).
  PALETTE: {
    mucosa: 0xd98077, tongue: 0xc25d58, lip: 0xb5474a, skin: 0xdba98d, nasal: 0xcf6a65,
    turbinate: 0xc4555c, septum: 0xdc8a80,
    cord: 0xf3ead9, tracheaMucosa: 0xde8c83, ring: 0xf3cbbf, epiglottis: 0xe9a898,
  },
  tissueColor(out, br, i, a, b) {
    const C = (name) => new THREE.Color(this.PALETTE[name]);
    const smooth = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
    const s = br.s[i];
    const k = br.k; // child: landmarks are smaller, so the colour boundaries move in too
    switch (br.tissue[i]) {
      case 'oral':  out.copy(C('mucosa')).lerp(C('tongue'), smooth(-2 * k, 4 * k, b)); break; // tongue at top
      case 'nasal': {
        // Septum (medial) paler; turbinates on the lateral wall darker red.
        const lateral = br.side === 'left' ? a : -a;   // + toward the lateral wall
        out.copy(C('nasal')).lerp(C('turbinate'), smooth(1 * k, 3 * k, lateral)).lerp(C('septum'), smooth(2 * k, 4 * k, -lateral));
        break;
      }
      case 'cord':  out.copy(C('mucosa')).lerp(C('cord'), smooth(-6.5 * k, -5 * k, b)); break; // pale true cords, not the arytenoids
      case 'trachea':
      case 'bronchus': {
        const spacing = (br.tissue[i] === 'trachea' ? 6 : 4.5) * Math.sqrt(k); // mm between cartilage rings
        const ring = smooth(0.3, 0.9, 0.5 + 0.5 * Math.cos((2 * Math.PI * s) / spacing));
        const kt = k < 1 ? 0.45 : 1;                              // child trachea ~0.45 × adult width
        const anterior = smooth(-7.5 * kt, -5.5 * kt, b);         // no rings on the posterior membranous wall
        out.copy(C('tracheaMucosa')).lerp(C('ring'), ring * anterior * 0.75);
        break;
      }
      default: out.copy(C('mucosa'));
    }
    // Lips / nostril skin just inside the opening.
    if (br.isMain) {
      const fromOpening = s - br.openingS;
      if (fromOpening < 6 * k) out.lerp(C(br.nasal ? 'skin' : 'lip'), 1 - smooth(2 * k, 6 * k, fromOpening));
    }
    // Scenario colours: whole-wall tint, then the lesion colour where the bulges are.
    if (br.tintA.length) {
      if (br.tintA[i] > 0) out.lerp(br.tintC[i], br.tintA[i]);
      const N = FOB.Shapes.N;
      let x = (Math.atan2(b, a) / (Math.PI * 2)) * N;
      x = ((x % N) + N) % N;
      const j0 = Math.floor(x) % N, j1 = (j0 + 1) % N, f = x - Math.floor(x);
      const les = br.lesA[i][j0] * (1 - f) + br.lesA[i][j1] * f;
      if (les > 0.02) out.lerp(br.lesC[i], Math.min(1, les * 0.9));
    }
  },

  // Flat face with the opening (lips or nostril) cut out.
  makeFace(main, c) {
    const kf = main.keyframes.find((k) => k.opening);
    let i = 0;
    while (i < main.s.length - 1 && main.s[i] < kf.s) i++;
    const shape = new THREE.Shape();
    const W = 110;
    shape.moveTo(-W, -W); shape.lineTo(W, -W); shape.lineTo(W, W); shape.lineTo(-W, W); shape.lineTo(-W, -W);
    const hole = new THREE.Path();
    kf.poly.forEach(([a, b], k) => (k === 0 ? hole.moveTo(a, b) : hole.lineTo(a, b)));
    shape.holes.push(hole);

    const group = new THREE.Group();
    const skin = new THREE.MeshStandardMaterial({ color: this.PALETTE.skin, roughness: 0.7, side: THREE.DoubleSide });
    const face = new THREE.Mesh(new THREE.ShapeGeometry(shape, 24), skin);
    group.add(face);
    if (main.nasal) {
      // The other nostril: a dark oval beside the one we enter, septum between them.
      // Entering the right nostril, the left one is on the screen's right (and vice versa).
      const k = c.k < 1 ? 0.6 : 1;
      const other = new THREE.Mesh(
        new THREE.CircleGeometry(1, 32),
        new THREE.MeshBasicMaterial({ color: 0x1a0606, side: THREE.DoubleSide })
      );
      other.scale.set(5.5 * k, 7.5 * k, 1);
      other.position.set((c.side === 'left' ? -16 : 16) * k, 0, 0.3);
      group.add(other);
    }
    // Place the face across the airway at the opening: x → screen right, y → screen up.
    // (third axis is R × U, which points back toward the scope, so the axes aren't mirrored)
    const back = new THREE.Vector3().crossVectors(main.R[i], main.U[i]);
    const m = new THREE.Matrix4().makeBasis(main.R[i], main.U[i], back);
    group.quaternion.setFromRotationMatrix(m);
    group.position.copy(main.P[i]);
    return group;
  },

  // Epiglottis: a curved leaf with some thickness (thicker when swollen).
  // Going round the leaf's edge: u runs across it (-1 … +1), and the front / back
  // surfaces are e.thickness apart in the middle, meeting at the side edges.
  // v runs from the base (0) to the tip (1).
  makeEpiglottis(e, texture) {
    const spine = new THREE.CatmullRomCurve3(e.spine.map((p) => new THREE.Vector3(...p)));
    const NU = 32, NV = 30;
    const X = new THREE.Vector3(1, 0, 0);
    const positions = [], uvs = [], indices = [];
    const thickness = e.thickness || 2;
    const halfWidth = (v) => {
      const s = Math.min(1, v / 0.75);
      let w = e.baseHalfWidth + (e.maxHalfWidth - e.baseHalfWidth) * s * s * (3 - 2 * s);
      if (v > 0.75) w *= Math.sqrt(Math.max(0, 1 - ((v - 0.75) / 0.25) ** 2)); // rounded tip
      return Math.max(w, 0.3);
    };
    for (let j = 0; j <= NV; j++) {
      const v = j / NV;
      const c = spine.getPointAt(v);
      const anterior = new THREE.Vector3().crossVectors(X, spine.getTangentAt(v)).normalize();
      const hw = halfWidth(v);
      const half = (thickness / 2) * Math.min(1, hw / 2 + 0.3) * (v > 0.9 ? 1 - (v - 0.9) * 5 : 1);
      for (let k = 0; k <= NU; k++) {
        const phi = (k / NU) * Math.PI * 2;
        const u = Math.cos(phi);
        const p = c.clone()
          .addScaledVector(X, u * hw)
          .addScaledVector(anterior, -e.cup * u * u * (hw / e.maxHalfWidth) + Math.sin(phi) * half);
        positions.push(p.x, p.y, p.z);
        uvs.push(k / NU * 2, v * 2);
      }
    }
    for (let j = 0; j < NV; j++) {
      for (let k = 0; k < NU; k++) {
        const a = j * (NU + 1) + k, b = a + NU + 1;
        indices.push(a, b, a + 1, b, b + 1, a + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(indices);
    g.computeVertexNormals();
    return new THREE.Mesh(g, new THREE.MeshStandardMaterial({
      map: texture, color: e.color || this.PALETTE.epiglottis, roughness: 0.45, side: THREE.DoubleSide,
    }));
  },

  // ==========================================================================
  // Wall texture: light grey with soft blotches and small vessels. The pink/white
  // colours come from the vertex colours above; this only adds surface detail.
  // Drawn in code because a page opened by double-click can't load image files as textures.
  makeMucosaTexture() {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const g = canvas.getContext('2d');
    let seed = 12345;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

    g.fillStyle = '#f2f2f2';
    g.fillRect(0, 0, size, size);
    for (let n = 0; n < 260; n++) {
      const x = rand() * size, y = rand() * size, r = 3 + rand() * 12;
      g.fillStyle = rand() < 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(150,120,120,0.05)';
      for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
        g.beginPath(); g.arc(x + dx, y + dy, r, 0, Math.PI * 2); g.fill();
      }
    }
    g.strokeStyle = 'rgba(140,30,40,0.30)';
    g.lineWidth = 1.2;
    for (let v = 0; v < 7; v++) {
      let x = rand() * size, y = rand() * size;
      g.beginPath(); g.moveTo(x, y);
      for (let s = 0; s < 12; s++) { x += (rand() - 0.5) * 30; y += (rand() - 0.3) * 14; g.lineTo(x, y); }
      g.stroke();
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  },
};
