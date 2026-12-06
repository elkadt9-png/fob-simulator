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
  create(scene, routeName) {
    const A = FOB.Anatomy;
    const route = A.routes[routeName];
    const group = new THREE.Group(); // everything for this airway, so it can be removed in one go
    scene.add(group);
    const texture = this.makeMucosaTexture();

    // ---- Main branch ----
    const stations = route.stations;
    const main = this.buildBranch({
      name: route.label,
      points: stations.map((st) => new THREE.Vector3(...st.at)),
      // "Up" at the start = toward the chin (it becomes anterior below the mouth).
      up: new THREE.Vector3(0, -1, 0),
      keyframes: stations.map((st, i) => ({
        index: i, poly: this.sectionToPoly(st.section), region: st.region,
        tissue: st.tissue || 'mucosa', opening: !!st.opening,
      })),
      isMain: true,
      nasal: routeName === 'nasal',
    });
    main.hasChildren = A.bronchi.length > 0;

    // ---- Main bronchi ----
    const branches = [main];
    for (const b of A.bronchi) branches.push(this.buildBranch(this.bronchusSpec(main, b)));

    branches.forEach((br, idx) => {
      const others = branches.filter((o) => o !== br && !o.isMain && !br.isMain);
      // Where the two bronchi walls overlap exactly (just below the trachea), show only
      // the first bronchus's wall so the two don't flicker against each other.
      const hideAbove = idx === 1 ? 0.05 : 0.0;
      group.add(this.makeTubeMesh(br, texture, others, hideAbove));
    });
    group.add(this.makeFace(main));
    group.add(this.makeEpiglottis(A.epiglottis, texture));

    // ---- The airway object other files use ----
    const airway = {
      name: route.label,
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
  sectionToPoly(section) {
    const S = FOB.Shapes;
    if (section.ellipse) return S.ellipse(...section.ellipse);
    if (section.dShape) return S.dShape(...section.dShape);
    if (section.outline) return S.outline(section.outline());
    throw new Error('Unknown section type');
  },

  // Description of a main bronchus branch, starting at the end of the main branch.
  // Each bronchus starts as an exact copy of the end of the trachea, then curves off and
  // narrows to its own size. Where the two bronchi overlap, the wall parts lying inside
  // the other bronchus are hidden (see makeTubeMesh) — what is left is one Y-shaped
  // surface, and the carina ridge forms where the two inner walls meet.
  bronchusSpec(main, b) {
    const S = FOB.Shapes;
    const n = main.P.length - 1;
    const C = main.P[n], T = main.T[n], U = main.U[n], R = main.R[n];
    // Screen-right (R) is the patient's LEFT below the mouth.
    const sideVec = R.clone().multiplyScalar(b.side === 'left' ? 1 : -1);
    const ang = (b.angleDeg * Math.PI) / 180;
    const dir = T.clone().multiplyScalar(Math.cos(ang)).addScaledVector(sideVec, Math.sin(ang));
    const tracheaEnd = main.keyframes[main.keyframes.length - 1].poly;
    const bend = C.clone().addScaledVector(T, 2);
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
        { s: 14, poly: S.ellipse(b.diameter, b.diameter), region: b.name, tissue: 'bronchus' },
        { s: 1e9, poly: S.ellipse(b.diameter * 0.9, b.diameter * 0.9), region: b.name, tissue: 'bronchus' },
      ],
      isMain: false,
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
      P: [], T: [], U: [], R: [], s: [], prof: [], region: [], tissue: [], openingS: 0,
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
    const kfs = spec.keyframes.map((k) => {
      let s = k.s;
      if (k.index !== undefined) {
        let bi = 0, bd = Infinity;
        const target = spec.points[k.index];
        br.P.forEach((p, i) => { const d = p.distanceToSquared(target); if (d < bd) { bd = d; bi = i; } });
        s = br.s[bi];
      }
      return { ...k, s: Math.min(s, length), prof: FOB.Shapes.profile(k.poly) };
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
      const prof = new Float32Array(N);
      for (let j = 0; j < N; j++) prof[j] = k0.prof[j] + (k1.prof[j] - k0.prof[j]) * t;
      br.prof.push(prof);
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
    cord: 0xf3ead9, tracheaMucosa: 0xde8c83, ring: 0xf3cbbf, epiglottis: 0xe9a898,
  },
  tissueColor(out, br, i, a, b) {
    const C = (name) => new THREE.Color(this.PALETTE[name]);
    const smooth = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
    const s = br.s[i];
    switch (br.tissue[i]) {
      case 'oral':  out.copy(C('mucosa')).lerp(C('tongue'), smooth(-2, 4, b)); break; // tongue at top
      case 'nasal': out.copy(C('nasal')); break;
      case 'cord':  out.copy(C('mucosa')).lerp(C('cord'), smooth(-6.5, -5, b)); break; // pale true cords, not the arytenoids
      case 'trachea':
      case 'bronchus': {
        const spacing = br.tissue[i] === 'trachea' ? 6 : 4.5;   // mm between cartilage rings
        const ring = smooth(0.3, 0.9, 0.5 + 0.5 * Math.cos((2 * Math.PI * s) / spacing));
        const anterior = smooth(-7.5, -5.5, b);                   // no rings on the posterior membranous wall
        out.copy(C('tracheaMucosa')).lerp(C('ring'), ring * anterior * 0.75);
        break;
      }
      default: out.copy(C('mucosa'));
    }
    // Lips / nostril skin just inside the opening.
    if (br.isMain) {
      const fromOpening = s - br.openingS;
      if (fromOpening < 6) out.lerp(C(br.nasal ? 'skin' : 'lip'), 1 - smooth(2, 6, fromOpening));
    }
  },

  // Flat face with the opening (lips or nostril) cut out.
  makeFace(main) {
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
      // The other (left) nostril: a dark oval beside the one we enter. Septum between them.
      const other = new THREE.Mesh(
        new THREE.CircleGeometry(1, 32),
        new THREE.MeshBasicMaterial({ color: 0x1a0606, side: THREE.DoubleSide })
      );
      other.scale.set(5.5, 7.5, 1);
      other.position.set(16, 0, 0.3);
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

  // Epiglottis: a curved leaf. u runs across it (-1 … +1), v from base (0) to tip (1).
  makeEpiglottis(e, texture) {
    const spine = new THREE.CatmullRomCurve3(e.spine.map((p) => new THREE.Vector3(...p)));
    const NU = 16, NV = 30;
    const X = new THREE.Vector3(1, 0, 0);
    const positions = [], uvs = [], indices = [];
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
      for (let k = 0; k <= NU; k++) {
        const u = (k / NU) * 2 - 1;
        const p = c.clone().addScaledVector(X, u * hw).addScaledVector(anterior, -e.cup * u * u * (hw / e.maxHalfWidth));
        positions.push(p.x, p.y, p.z);
        uvs.push(u, v * 2);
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
      map: texture, color: this.PALETTE.epiglottis, roughness: 0.45, side: THREE.DoubleSide,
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
