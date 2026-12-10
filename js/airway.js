// airway.js — builds the 3D airway from the anatomy data and answers
// "where is the scope tip?" questions.
//
// The airway is made of BRANCHES. Each branch is a tube that follows a centre line:
//   - the main branch: outside the face → lips/nostril → ... → carina
//   - one branch for each main bronchus, starting at the carina
//   - R3b: the OESOPHAGUS — a collapsed tube that leaves the posterior pharynx behind the larynx (a trap)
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

    // ---- Main bronchi (and, 8c DLT, their lobar + segmental branches) ----
    // Each entry of c.bronchi may have children: [...] — they split off the END of their parent the same way
    // the two main bronchi split off the trachea (a Y, or three ways for the right upper lobe).
    const branches = [main];
    const nE = main.P.length - 1;
    const body = { L: main.R[nE].clone(), A: main.U[nE].clone(), C: main.T[nE].clone() }; // patient's left, anterior, caudal
    const grow = (parent, list) => {
      const kids = list.map((b) => {
        const br = this.buildBranch(this.bronchusSpec(parent, b, c, body));
        br.parent = parent; br.spec = b;
        return br;
      });
      kids.forEach((br, i) => {
        br.siblings = kids.filter((o) => o !== br);
        br.firstSibling = i === 0;
        branches.push(br);
        if (br.spec.children && br.spec.children.length) { br.hasChildren = true; grow(br, br.spec.children); }
      });
    };
    grow(main, c.bronchi);
    // ---- R3b: oesophagus behind the larynx (a scope without enough tip-up flex slides into it) ----
    let oeso = null;
    if (c.oesophagus !== false && c.stations.some((st) => st.id === 'sub2')) {
      oeso = this.buildBranch(this.oesophagusSpec(main, c));
      oeso.isOeso = true;
      branches.push(oeso);
    }

    let mainMesh = null;
    branches.forEach((br, idx) => {
      // Each wall is hidden where it lies inside another lumen: bronchus vs bronchus, and main vs oesophagus
      // (that cut is the opening of the oesophagus in the posterior pharyngeal wall).
      const others = br.isMain ? (oeso ? [oeso] : []) : br.isOeso ? [main] : br.siblings;
      // Where two sibling bronchi walls overlap exactly (just below their split), show only
      // the first one's wall so the two don't flicker against each other.
      const hideAbove = br.firstSibling ? 0.05 : 0.0;
      const mesh = this.makeTubeMesh(br, texture, others, hideAbove);
      if (br.isMain) mainMesh = mesh;
      group.add(mesh);
    });
    const cords = this.setupCords(main, mainMesh, c);
    const pharynx = this.setupPharynx(main, mainMesh, c);   // R3b: collapsible pharynx (jaw.js)
    group.add(this.makeFace(main, c));
    let epiMesh = this.makeEpiglottis(c.epiglottis, texture);
    group.add(epiMesh);
    let epiCollider = this.makeEpiglottisCollider(c.epiglottis);
    let epiLifted = false;
    const landmarks = this.landmarkPoints(c, main, branches);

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
      // Awake patient: setCords(0 = open … 1 = shut) moves the vocal cords (awake.js).
      setCords: cords,
      // R3b (jaw.js): setPharynx(0 = open … 1 = collapsed); null if this case has no collapsible pharynx.
      setPharynx: pharynx,
      // R3b (jaw.js): jaw thrust lifts a floppy epiglottis off the posterior wall (c.epiSpineLifted).
      liftEpiglottis(on) {
        if (!c.epiSpineLifted || on === epiLifted) return;
        epiLifted = on;
        const e = { ...c.epiglottis, spine: on ? c.epiSpineLifted : c.epiglottis.spine };
        group.remove(epiMesh); epiMesh.geometry.dispose(); epiMesh.material.dispose();
        epiMesh = FOB.Airway.makeEpiglottis(e, texture);
        group.add(epiMesh);
        epiCollider = FOB.Airway.makeEpiglottisCollider(e);
      },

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

      // What the tip touched in the last constrain(): 'wall', 'epiglottis' or null.
      lastHit: null,

      // Keep point p inside the airway (moves p if needed): inside the lumen AND not
      // inside the epiglottis. Returns true if it touched something (see lastHit).
      // prev (optional) = where the tip was before this move: if the tip is wedged between the
      // epiglottis and the wall (no room for it), it simply stays there.
      constrain(p, tipRadius, prev) {
        const wall = this.constrainLumen(p, tipRadius);
        const epi = epiCollider.push(p, tipRadius);
        if (epi) {
          // Pushed off the epiglottis toward a wall? Keep it inside the lumen too — and if
          // that pushes it back into the epiglottis, there is no room: don't move.
          this.constrainLumen(p, tipRadius);
          if (prev && epiCollider.clearance(p, tipRadius) < -0.05) p.copy(prev);
        }
        this.lastHit = epi ? 'epiglottis' : wall ? 'wall' : null;
        return !!this.lastHit;
      },

      constrainLumen(p, tipRadius) {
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

      // Narrowest width (mm) of the lumen across its centre at the ring nearest point p, and how
      // far along the airway p is. Used to stop the scope at a slit narrower than itself (scope.js).
      narrowest(p) {
        const q = this.query(p), br = q.branch, N = FOB.Shapes.N, h = N >> 1;
        const a = br.prof[q.i], b = br.prof[Math.min(q.i + 1, br.prof.length - 1)];
        let w = Infinity;
        for (let j = 0; j < h; j++) {
          const wa = a[j] + a[j + h], wb = b[j] + b[j + h];
          w = Math.min(w, wa + (wb - wa) * q.t);
        }
        return { width: w, s: q.sAlong, branch: br };
      },

      // Start of a case / reset: forget which side of the epiglottis the tip was on.
      resetCollision() { epiCollider.reset(); },

      // Landmark labels (labels.js): [{ name, p }] — 3D points on the walls.
      landmarks,

      // Can the camera at 'from' see point 'to'? True if the straight line between them stays
      // inside the airway and doesn't pass through the epiglottis.
      canSee(from, to) {
        const dist = from.distanceTo(to);
        const n = Math.max(2, Math.ceil(dist / 2.5));
        const p = new THREE.Vector3();
        let prevSide = null;
        for (let k = 1; k < n; k++) {
          const f = k / n;
          if (dist * (1 - f) < 2.5) break;              // the label itself sits on the wall
          p.lerpVectors(from, to, f);
          if (this.query(p, 0).excess > 0.3) return false;   // through the wall
          const side = epiCollider.side(p);
          if (side !== null) {
            if (side.inside) return false;                  // through the epiglottis
            if (prevSide !== null && Math.sign(side.d) !== Math.sign(prevSide)) return false;
            prevSide = side.d;
          }
        }
        return true;
      },
      epiglottisClearance: (p, r) => epiCollider.clearance(p, r), // for tests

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

  // 3D positions of the landmark labels listed in anatomy.js (c.landmarks).
  landmarkPoints(c, main, branches) {
    const out = [];
    const ids = c.stations.map((st) => st.id);
    const ringAt = (br, s) => { let i = 0; while (i < br.s.length - 1 && br.s[i] < s) i++; return i; };
    const shape = this.epiglottisShape(c.epiglottis);
    const X = new THREE.Vector3(1, 0, 0);
    for (const l of c.landmarks || []) {
      let p = null;
      if (l.at) {
        const ki = ids.indexOf(l.at);
        if (ki < 0) continue;
        const i = ringAt(main, main.keyframes[ki].s);
        const th = (l.angle * Math.PI) / 180;
        const r = this.profileAt(main, i, 0, th) * (l.r ?? 1) * 0.95;   // just inside the wall
        p = main.P[i].clone().addScaledVector(main.R[i], r * Math.cos(th)).addScaledVector(main.U[i], r * Math.sin(th));
      } else if (l.epi !== undefined) {
        p = shape.spine.getPointAt(l.epi);
        const anterior = new THREE.Vector3().crossVectors(X, shape.spine.getTangentAt(l.epi)).normalize();
        // On the back (laryngeal) surface for the epiglottis itself; in front for the vallecula.
        const half = (c.epiglottis.thickness || 2) / 2;
        p.addScaledVector(anterior, l.front ? (half + l.front * c.k) : -(half + 0.6));
      } else if (l.carina) {
        p = main.P[main.P.length - 1].clone().addScaledVector(main.T[main.T.length - 1], -1);
      } else if (l.bronchus) {
        const br = branches.find((b) => !b.isMain && b.name.toLowerCase().startsWith(l.bronchus));
        if (!br) continue;
        p = br.P[ringAt(br, (l.s ?? 10) * c.k)].clone();
      }
      if (p) out.push({ name: l.name, p });
    }
    return out;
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
    // st.rot (degrees, scenarios.js): the outline turned on the screen (a slit lying obliquely).
    const ca = Math.cos((st.rot || 0) * Math.PI / 180), sa = Math.sin((st.rot || 0) * Math.PI / 180);
    return poly.map(([a, b]) => { const x = a * sx * mx, y = b * sy; return [x * ca - y * sa, x * sa + y * ca]; });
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
  // 8c: main = the PARENT branch (the trachea, or a bronchus for a lobar / segmental branch). The direction is
  // either side + angleDeg (main bronchi), or b.dir = [toward the patient's left, anterior, caudal] in the
  // body axes at the carina (body = { L, A, C }).
  bronchusSpec(main, b, c, body) {
    const k = c.k;
    const S = FOB.Shapes;
    const n = main.P.length - 1;
    const C = main.P[n], T = main.T[n], U = main.U[n], R = main.R[n];
    let dir;
    if (b.dir && body) {
      dir = body.L.clone().multiplyScalar(b.dir[0]).addScaledVector(body.A, b.dir[1]).addScaledVector(body.C, b.dir[2]).normalize();
    } else {
      // Screen-right (R) is the patient's LEFT below the mouth.
      const sideVec = R.clone().multiplyScalar(b.side === 'left' ? 1 : -1);
      const ang = (b.angleDeg * Math.PI) / 180;
      dir = T.clone().multiplyScalar(Math.cos(ang)).addScaledVector(sideVec, Math.sin(ang));
    }
    const tracheaEnd = main.keyframes[main.keyframes.length - 1].poly;
    const bend = C.clone().addScaledVector(T, 2 * k);
    const taper = b.taper !== undefined ? b.taper : Math.min(14 * k, 0.6 * b.length);   // parent's end → own size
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
        { s: 0, poly: tracheaEnd, region: main.isMain ? 'Carina' : (b.start || b.name), tissue: 'bronchus' },
        { s: taper, poly: S.ellipse(b.diameter, b.diameter), region: b.name, tissue: 'bronchus' },
        { s: 1e9, poly: S.ellipse(b.diameter * 0.9, b.diameter * 0.9), region: b.name, tissue: 'bronchus' },
      ],
      isMain: false,
      k,
      minLumen: c.minLumen,
    };
  },

  // R3b: the oesophagus. It starts inside the posterior pharynx just above the arytenoids, passes through the
  // posterior wall (that is the opening) and runs down behind the larynx and trachea, collapsed (wide and flat).
  oesophagusSpec(main, c) {
    const k = c.k, S = FOB.Shapes, ids = c.stations.map((st) => st.id);
    const ring = (id) => {
      const ki = ids.indexOf(id), s = main.keyframes[ki].s;
      let i = 0; while (i < main.s.length - 1 && main.s[i] < s) i++;
      return i;
    };
    const POST = -Math.PI / 2;                                  // screen down = posterior
    const behind = (i, extra) => main.P[i].clone().addScaledVector(main.U[i], -(this.profileAt(main, i, 0, POST) + extra));
    const iA = ring('inlet'), iB = ring('vest'), iC = ring('glottis'), iD = ring('sub2');
    const iM = Math.round((iA + iB) / 2);
    const p0 = main.P[iM].clone().addScaledVector(main.U[iM], -0.35 * this.profileAt(main, iM, 0, POST));
    const p3 = behind(iD, 7 * k);
    return {
      name: 'Oesophagus',
      points: [p0, behind(iB, 3.5 * k), behind(iC, 6 * k), p3, p3.clone().addScaledVector(main.T[iD], 45 * k)],
      up: main.U[iB].clone(),
      keyframes: [
        { s: 0, poly: S.ellipse(11 * k, 7 * k), region: 'Oesophagus', tissue: 'oesophagus' },
        { s: 9 * k, poly: S.ellipse(15 * k, 6.2 * k), region: 'Oesophagus', tissue: 'oesophagus' },
        { s: 1e9, poly: S.ellipse(13 * k, 6 * k), region: 'Oesophagus', tissue: 'oesophagus' },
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
    const firstRing = i0;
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
    const material = this.wetMaterial(texture, { vertexColors: true });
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
    const mesh = new THREE.Mesh(g, material);
    mesh.userData.i0 = firstRing; // first ring drawn (the rings before the lips/nostril are not)
    return mesh;
  },

  // Moving vocal cords for the awake patient. Works out, for every ring between the false
  // cords and the subglottis, the wall shape with the cords OPEN (as built) and SHUT, and
  // returns a function that blends between them and moves the wall there. The blended shape
  // is also what keeps the scope inside, so closing cords squeeze the scope too.
  setupCords(br, mesh, c) {
    const ids = c.stations.map((st) => st.id);
    const kc = ids.indexOf('cords'), kg = ids.indexOf('glottis');
    if (kc < 1 || kg < 0 || kg + 1 >= ids.length || !mesh) return null;
    const kfs = br.keyframes;
    const alt = kfs.map((kf, i) => (i === kc ? this.squeezed(kf, c, 0.3, 1) : i === kg ? this.squeezed(kf, c, 0.12, 1) : kf.prof));
    return this.setupMorph(br, mesh, alt, kfs[kc - 1].s, kfs[kg + 1].s);
  },

  // The wall outline of keyframe kf squeezed (sx across, sy front-to-back), bulges re-applied.
  squeezed(kf, c, sx, sy) {
    const p = FOB.Shapes.profile(kf.poly.map(([a, b]) => [a * sx, b * sy]));
    this.applyLesions(p, kf, c.minLumen * 0.4, 99);
    return p;
  },

  // R3b: a pharynx that collapses (obese / big tonsils asleep; obese awake on each breath in) and opens with a jaw
  // thrust. c.collapse = { ids: [station ids], sx, sy } — those stations' outlines squeezed when collapsed.
  setupPharynx(br, mesh, c) {
    if (!c.collapse || !mesh) return null;
    const ids = c.stations.map((st) => st.id);
    const ks = c.collapse.ids.map((id) => ids.indexOf(id)).filter((k) => k > 0 && k < ids.length - 1);
    if (!ks.length) return null;
    const ka = Math.min(...ks) - 1, kb = Math.max(...ks) + 1, kfs = br.keyframes;
    const alt = kfs.map((kf, i) => (ks.includes(i) ? this.squeezed(kf, c, c.collapse.sx, c.collapse.sy) : kf.prof));
    return this.setupMorph(br, mesh, alt, kfs[ka].s, kfs[kb].s);
  },

  // A part of the wall (from s0 to s1 along the branch) that moves between its built shape (0) and the keyframe
  // outlines in alt (1). Returns a function x → moves the wall (and what keeps the scope inside) to blend x.
  setupMorph(br, mesh, alt, s0, s1) {
    const N = FOB.Shapes.N, kfs = br.keyframes;
    const rings = [];
    for (let i = 0; i < br.s.length; i++) {
      const s = br.s[i];
      if (s < s0 || s > s1) continue;
      let k = 0;
      while (k < kfs.length - 2 && kfs[k + 1].s <= s) k++;
      const k1 = Math.min(k + 1, kfs.length - 1);
      let t = kfs[k1].s > kfs[k].s ? (s - kfs[k].s) / (kfs[k1].s - kfs[k].s) : 1;
      t = Math.max(0, Math.min(1, t)); t = t * t * (3 - 2 * t);
      const B = new Float32Array(N);
      for (let j = 0; j < N; j++) B[j] = alt[k][j] + (alt[k1][j] - alt[k][j]) * t;
      rings.push({ i, A: Float32Array.from(br.prof[i]), B });
    }
    const geo = mesh.geometry, pos = geo.attributes.position, nrm = geo.attributes.normal, i0 = mesh.userData.i0;
    // Move the wall vertices to the blend x (0 = open … 1 = shut).
    const place = (x) => {
      for (const rg of rings) {
        const prof = br.prof[rg.i], P = br.P[rg.i], U = br.U[rg.i], R = br.R[rg.i];
        const row = (rg.i - i0) * (N + 1);
        for (let j = 0; j < N; j++) prof[j] = rg.A[j] + (rg.B[j] - rg.A[j]) * x;
        for (let k = 0; k <= N; k++) {
          const r = prof[k % N], th = (k / N) * Math.PI * 2;
          const a = r * Math.cos(th), b = r * Math.sin(th);
          pos.setXYZ(row + k, P.x + R.x * a + U.x * b, P.y + R.y * a + U.y * b, P.z + R.z * a + U.z * b);
        }
      }
    };
    // The lighting needs each vertex's "normal" (which way the wall faces). When the wall
    // moves, the normals must move too, or the tilted walls go dark/black. Work them out once
    // for open and for shut (rows just outside the moving part included), then blend.
    const rowA = Math.max(0, rings[0].i - i0 - 1), rowB = rings[rings.length - 1].i - i0 + 2;
    const n0 = rowA * (N + 1) * 3, n1 = Math.min(nrm.count, rowB * (N + 1)) * 3;
    place(1); geo.computeVertexNormals();
    const nShut = Float32Array.from(nrm.array.subarray(n0, n1));
    place(0); geo.computeVertexNormals();
    const nOpen = Float32Array.from(nrm.array.subarray(n0, n1));
    let last = 0;
    return (x) => {
      if (Math.abs(x - last) < 0.002) return;
      last = x;
      place(x);
      const arr = nrm.array;
      for (let q = 0; q < nOpen.length; q += 3) {
        const nx = nOpen[q] + (nShut[q] - nOpen[q]) * x;
        const ny = nOpen[q + 1] + (nShut[q + 1] - nOpen[q + 1]) * x;
        const nz = nOpen[q + 2] + (nShut[q + 2] - nOpen[q + 2]) * x;
        const l = Math.hypot(nx, ny, nz) || 1;
        arr[n0 + q] = nx / l; arr[n0 + q + 1] = ny / l; arr[n0 + q + 2] = nz / l;
      }
      pos.needsUpdate = true;
      nrm.needsUpdate = true;
    };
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
      case 'oesophagus': {   // paler, with longitudinal folds (a collapsed tube)
        const fold = 0.5 + 0.5 * Math.cos(Math.atan2(b, a) * 9);
        out.copy(C('mucosa')).lerp(new THREE.Color(0xf0c0b4), 0.45).lerp(new THREE.Color(0xb86a62), fold * 0.35);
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
  // The epiglottis shape, shared by the drawing and the collision: a leaf along a curved
  // midline ("spine"), widest ~3/4 up, side edges curled back (cup), lens-shaped in section.
  epiglottisShape(e) {
    const spine = new THREE.CatmullRomCurve3(e.spine.map((p) => new THREE.Vector3(...p)));
    const thickness = e.thickness || 2;
    const halfWidth = (v) => {
      const s = Math.min(1, v / 0.75);
      let w = e.baseHalfWidth + (e.maxHalfWidth - e.baseHalfWidth) * s * s * (3 - 2 * s);
      if (v > 0.75) w *= Math.sqrt(Math.max(0, 1 - ((v - 0.75) / 0.25) ** 2)); // rounded tip
      return Math.max(w, 0.05);
    };
    // Half the thickness along the middle of the leaf at height v.
    // (Tapers to 0 at the very tip so the leaf is closed there — a swollen, thick epiglottis
    //  otherwise shows the open end of the shape as a dark hole.)
    const halfThick = (v, hw) => (thickness / 2) * Math.min(1, hw / 2 + 0.3) * (v > 0.9 ? Math.sqrt(Math.max(0, (1 - v) / 0.1)) : 1);
    return { spine, halfWidth, halfThick };
  },

  makeEpiglottis(e, texture) {
    const { spine, halfWidth, halfThick } = this.epiglottisShape(e);
    const NU = 32, NV = 30;
    const X = new THREE.Vector3(1, 0, 0);
    const positions = [], uvs = [], indices = [];
    for (let j = 0; j <= NV; j++) {
      const v = j / NV;
      const c = spine.getPointAt(v);
      const anterior = new THREE.Vector3().crossVectors(X, spine.getTangentAt(v)).normalize();
      const hw = halfWidth(v);
      const half = halfThick(v, hw);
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
    return new THREE.Mesh(g, this.wetMaterial(texture, { color: e.color || this.PALETTE.epiglottis }));
  },

  // Step 4: the epiglottis is SOLID. The scope can pass behind it (into the larynx) or in
  // front of it (into the vallecula — a dead end), but not through it.
  // How: the middle surface of the leaf is sampled as a grid of points, each with the
  // direction the surface faces ("normal") and the leaf's half-thickness there. A tip that
  // comes closer than (tip radius + half-thickness) is pushed back out on the side it came
  // from. The side is remembered while the tip is clear of the leaf, so it can't pop through.
  makeEpiglottisCollider(e) {
    const { spine, halfWidth, halfThick } = this.epiglottisShape(e);
    const X = new THREE.Vector3(1, 0, 0);
    const NV = 40, NU = 24;
    const surf = (v, u, out) => {
      const c = spine.getPointAt(v);
      const anterior = new THREE.Vector3().crossVectors(X, spine.getTangentAt(v)).normalize();
      const hw = halfWidth(v);
      return out.copy(c).addScaledVector(X, u * hw).addScaledVector(anterior, -e.cup * u * u * (hw / e.maxHalfWidth));
    };
    const pts = [];
    const a = new THREE.Vector3(), b = new THREE.Vector3(), cc = new THREE.Vector3(), dd = new THREE.Vector3();
    for (let j = 0; j <= NV; j++) {
      const v = j / NV;
      const hw = halfWidth(v), ht = halfThick(v, hw);
      for (let k = 0; k <= NU; k++) {
        const u = -1 + (2 * k) / NU;
        const P = surf(v, u, new THREE.Vector3());
        const du = 0.02, dv = 0.01;
        surf(v, Math.min(1, u + du), a); surf(v, Math.max(-1, u - du), b);
        surf(Math.min(1, v + dv), u, cc); surf(Math.max(0, v - dv), u, dd);
        const n = new THREE.Vector3().crossVectors(a.sub(b), cc.sub(dd)).normalize(); // ≈ anterior
        const rim = k === 0 || k === NU || j === 0 || j === NV;
        pts.push({ P, n, half: Math.max(0.15, ht * Math.sqrt(Math.max(0, 1 - u * u))), rim });
      }
    }
    // Bounding sphere for a quick "nowhere near" check.
    const centre = new THREE.Vector3();
    pts.forEach((q) => centre.add(q.P));
    centre.divideScalar(pts.length);
    const bound = Math.max(...pts.map((q) => q.P.distanceTo(centre))) + 6;

    let side = 0;                    // +1 = in front (vallecula side), -1 = behind (larynx side), 0 = unknown
    const w = new THREE.Vector3();
    const nearest = (p) => {
      let best = null, bd = Infinity;
      for (const q of pts) { const d = q.P.distanceToSquared(p); if (d < bd) { bd = d; best = q; } }
      return best;
    };
    return {
      reset() { side = 0; },
      // Which side of the leaf is p on? null if not over the leaf; else { d: + front / − behind,
      // inside: true if p is within the leaf's thickness }.
      side(p) {
        if (p.distanceTo(centre) > bound) return null;
        const q = nearest(p);
        if (q.rim) return null;
        w.subVectors(p, q.P);
        const d = w.dot(q.n);
        if (w.addScaledVector(q.n, -d).length() > 2) return null;   // beside the leaf, not over it
        return { d, inside: Math.abs(d) < q.half };
      },
      // Push p out of the epiglottis; true if it touched.
      push(p, tipR) {
        if (p.distanceTo(centre) > bound + tipR) return false;
        const q = nearest(p);
        const R = tipR + q.half;
        w.subVectors(p, q.P);
        if (q.rim) {                                  // round edge: push straight away from it
          const d = w.length();
          if (d >= R) return false;
          if (d < 1e-6) w.copy(q.n).multiplyScalar(side || -1); else w.divideScalar(d);
          p.copy(q.P).addScaledVector(w, R);
          return true;
        }
        const d = w.dot(q.n);                         // distance in front (+) / behind (−) the leaf
        if (Math.abs(d) >= R) { side = Math.sign(d); return false; }
        if (!side) side = Math.sign(d) || -1;
        p.addScaledVector(q.n, side * R - d);
        return true;
      },
      // How far the tip is from touching (negative = would overlap). For tests.
      clearance(p, tipR) {
        const q = nearest(p);
        w.subVectors(p, q.P);
        return (q.rim ? w.length() : Math.abs(w.dot(q.n))) - (tipR + q.half);
      },
    };
  },

  // Moist mucosa: a soft surface under a thin glossy layer of mucus ("clearcoat"), so the tip
  // light makes small bright reflections, with gentle bumps from the bump map.
  wetMaterial(texture, extra = {}) {
    return new THREE.MeshPhysicalMaterial({
      map: texture.map,
      bumpMap: texture.bump,
      bumpScale: 1.2,
      roughness: 0.55,
      metalness: 0,
      clearcoat: 0.8,
      clearcoatRoughness: 0.18,
      side: THREE.DoubleSide,
      ...extra,
    });
  },

  // ==========================================================================
  // Wall textures, drawn in code (a page opened by double-click can't load image files):
  //   map  — colour detail: pale base with soft blotches, a fine capillary net and a few
  //          larger branching vessels (the pink/white tissue colours come from airway colours)
  //   bump — surface relief: gentle mucosal undulation, so the light shows the surface shape
  // Everything is drawn 9 times (shifted by the tile size) so the tile repeats without seams.
  makeMucosaTexture() {
    const size = 512;
    let seed = 12345;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const tiled = (g, draw) => { for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) { g.save(); g.translate(dx, dy); draw(); g.restore(); } };
    const mk = () => { const c = document.createElement('canvas'); c.width = c.height = size; return [c, c.getContext('2d')]; };

    // ---- Colour ----
    const [cm, g] = mk();
    g.fillStyle = '#f3f0f0';
    g.fillRect(0, 0, size, size);
    for (let n = 0; n < 420; n++) {                          // soft blotches
      const x = rand() * size, y = rand() * size, r = 6 + rand() * 26;
      const light = rand() < 0.5;
      tiled(g, () => {
        const gr = g.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, light ? 'rgba(255,255,255,0.10)' : 'rgba(170,110,110,0.07)');
        gr.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      });
    }
    // One wavy, branching vessel from (x, y) heading at angle a.
    const vessel = (x, y, a, width, length, alpha, depth) => {
      let px = x, py = y;
      const pts = [[px, py]];
      const steps = Math.max(3, Math.round(length / 12));
      for (let i = 0; i < steps; i++) {
        a += (rand() - 0.5) * 0.7;
        px += Math.cos(a) * length / steps; py += Math.sin(a) * length / steps;
        pts.push([px, py]);
      }
      tiled(g, () => {
        g.strokeStyle = `rgba(150,25,40,${alpha})`;
        g.lineCap = 'round';
        for (let i = 1; i < pts.length; i++) {               // taper toward the end
          g.lineWidth = width * (1 - (0.6 * i) / pts.length);
          g.beginPath(); g.moveTo(...pts[i - 1]);
          const [mx, my] = [(pts[i - 1][0] + pts[i][0]) / 2, (pts[i - 1][1] + pts[i][1]) / 2];
          g.quadraticCurveTo(mx + (rand() - 0.5) * 3, my + (rand() - 0.5) * 3, ...pts[i]);
          g.stroke();
        }
      });
      if (depth > 0) {                                       // side branches
        for (let b = 0; b < 2; b++) {
          const k = 1 + Math.floor(rand() * (pts.length - 2));
          vessel(pts[k][0], pts[k][1], a + (rand() < 0.5 ? 1 : -1) * (0.6 + rand() * 0.6),
                 width * 0.6, length * 0.5, alpha * 0.85, depth - 1);
        }
      }
    };
    for (let n = 0; n < 160; n++) vessel(rand() * size, rand() * size, rand() * 6.28, 0.7, 20 + rand() * 25, 0.13, 0); // capillaries
    for (let n = 0; n < 7; n++) vessel(rand() * size, rand() * size, rand() * 6.28, 2.4, 120 + rand() * 120, 0.4, 2);   // vessels

    // ---- Relief ----
    const [cb, b] = mk();
    b.fillStyle = 'rgb(128,128,128)';
    b.fillRect(0, 0, size, size);
    for (let n = 0; n < 600; n++) {
      const x = rand() * size, y = rand() * size, r = 4 + rand() * 30;
      const up = rand() < 0.5;
      tiled(b, () => {
        const gr = b.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, up ? 'rgba(255,255,255,0.10)' : 'rgba(0,0,0,0.10)');
        gr.addColorStop(1, 'rgba(128,128,128,0)');
        b.fillStyle = gr; b.beginPath(); b.arc(x, y, r, 0, Math.PI * 2); b.fill();
      });
    }

    const finish = (canvas, srgb) => {
      const t = new THREE.CanvasTexture(canvas);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      if (srgb) t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      return t;
    };
    const map = finish(cm, true), bump = finish(cb, false);
    return { map, bump, dispose() { map.dispose(); bump.dispose(); } };
  },
};
