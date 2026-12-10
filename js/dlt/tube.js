// tube.js — 8c: the LEFT double-lumen tube (DLT) inside the 3D airway.
//
// The tube follows a PATH down the airway: the trachea's centre line, then the centre lines of the bronchi it
// has gone into (left: left main → left lower lobe; wrong side: right main → bronchus intermedius → right lower
// lobe). Positions along the path are measured in mm from the carina: u < 0 = above the carina (trachea),
// u > 0 = into the bronchus. "u" of the tube = where its bronchial TIP is.
//
// The parts (ASSUMPTIONS, close to common left DLTs — makers differ):
//   bronchial tip ........ u
//   blue bronchial cuff ... from 5 mm to 20 mm above the tip (15 mm long)
//   tracheal lumen opening  40 mm above the tip (the scope looks out of it at the carina)
//   main body ............. above that, with the tracheal cuff further up (not drawn: never in view)
// Sizes (outer diameters, mm):    35 Fr        37 Fr        39 Fr        41 Fr
//   main body (Fr ÷ 3)            11.7         12.3         13.0         13.7
//   bronchial limb                 9.5         10.0         10.1         10.6
//
// In the trachea the bronchial limb runs along the wall on its own side (it hugs the left wall of the trachea and
// curves into the left main bronchus), so the carina and the right main bronchus stay in view.

window.DLT = window.DLT || {};

DLT.Tube = {
  SIZES: { 35: { od: 11.7, limb: 9.5 }, 37: { od: 12.3, limb: 10.0 }, 39: { od: 13.0, limb: 10.1 }, 41: { od: 13.7, limb: 10.6 } },
  CUFF_DIST: 5,      // tip → distal edge of the bronchial cuff (mm)
  CUFF_LEN: 15,      // bronchial cuff length (mm)
  PORT: 40,          // tip → tracheal lumen opening (mm)
  BODY_LEN: 150,     // main body drawn above the opening (mm)
  MAX_ML: 4,         // the bronchial cuff syringe stops here

  // airway = FOB.Airway object; fr = 35 / 37 / 39 / 41; lmbD = the patient's left main bronchus width (seal).
  create(scene, airway, fr, lmbD) {
    const T = this, sz = this.SIZES[fr];
    const branches = airway.branches, main = branches[0];
    const nE = main.P.length - 1;
    const body = { L: main.R[nE].clone(), A: main.U[nE].clone(), C: main.T[nE].clone() };
    const rTr = main.prof[nE].reduce((a, b) => a + b, 0) / main.prof[nE].length;   // trachea radius at the carina
    const group = new THREE.Group(); scene.add(group);
    const pvc = new THREE.MeshStandardMaterial({ color: 0x8e9ba2, transparent: true, opacity: 0.2, roughness: 0.08,
      metalness: 0, side: THREE.DoubleSide, depthWrite: false });
    const blue = new THREE.MeshStandardMaterial({ color: 0x2a6be0, transparent: true, opacity: 0.88, roughness: 0.28,
      metalness: 0, side: THREE.DoubleSide, emissive: 0x081a40, emissiveIntensity: 0.25 });
    const stripe = new THREE.MeshStandardMaterial({ color: 0x1a2a44, roughness: 0.4 });

    const kids = (br) => branches.filter((b) => b.parent === br);
    const byName = (start) => branches.find((b) => !b.isMain && b.name.toLowerCase().startsWith(start));
    // Keep going down a branch: the lower lobe / intermedius if there is a choice (where a tube would go).
    const descend = (br) => {
      const out = [br];
      while (br.hasChildren) {
        const k = kids(br);
        br = k.find((b) => /lower|intermedius/i.test(b.name)) || k[0];
        out.push(br);
      }
      return out;
    };
    const ancestors = (br) => { const out = []; while (br) { out.unshift(br); br = br.parent; } return out; };

    const tube = {
      fr, od: sz.od, limbOD: sz.limb, limbR: sz.limb / 2, bodyR: sz.od / 2, rTr, body, group,
      side: null,         // 'left' / 'right' once the tip is in a bronchus; null = still in the trachea
      chain: [main],      // branches the path follows, trachea first
      u: -100,            // where the tip is (mm from the carina)
      cuffB: 0,           // bronchial cuff air (mL)
      need: Math.max(0.5, 0.4 + 0.45 * (lmbD - sz.limb)),   // mL that just seals this bronchus (ASSUMPTION)
      lmbLen: byName('left main').length,

      // ---- Path ----
      setChain(chain) {
        this.chain = chain;
        const pts = [];
        let base = 0;
        for (const b of chain) {
          if (b.isMain) {
            for (let i = 0; i < b.P.length; i++) if (b.s[i] >= b.length - 230) pts.push({ p: b.P[i], U: b.U[i], u: b.s[i] - b.length });
          } else {
            for (let i = 1; i < b.P.length; i++) pts.push({ p: b.P[i], U: b.U[i], u: base + b.s[i] });
            base += b.length;
          }
        }
        this.pts = pts;
        this.uMin = pts[0].u; this.uMax = pts[pts.length - 1].u;
        this.uRes = this.findResistance();
      },
      chainFor(side) { return [main, ...descend(byName(side === 'left' ? 'left main' : 'right main'))]; },
      // Where is point p along the airway? → { u, chain } (the chain continues down to a lower lobe).
      locate(p) {
        const q = airway.query(p), br = q.branch;
        if (br.isMain || br.isOeso) return { u: q.sAlong - main.length, chain: [main], branch: main };
        const anc = ancestors(br);
        let u = q.sAlong;
        for (const b of anc) if (!b.isMain && b !== br) u += b.length;
        return { u, chain: [...anc.slice(0, -1), ...descend(br)], branch: br };
      },
      at(u) {                                  // centre line point, frame
        const P = this.pts;
        u = Math.max(this.uMin, Math.min(this.uMax, u));
        let lo = 0, hi = P.length - 1;
        while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P[m].u < u) lo = m; else hi = m; }
        const a = P[lo], b = P[hi], f = b.u > a.u ? (u - a.u) / (b.u - a.u) : 0;
        return { p: a.p.clone().lerp(b.p, f), U: a.U.clone().lerp(b.U, f).normalize() };
      },
      tangent(u) { return this.at(u + 1).p.sub(this.at(u - 1).p).normalize(); },
      sg() { return this.side === 'left' ? 1 : this.side === 'right' ? -1 : 0; },
      // Centre of the bronchial limb at u: along the wall of its own side high in the trachea (u < -25), centred
      // in the bronchus deeper than u = +12, and in between a straight line (the limb is angled toward its
      // bronchus, so at the carina it already lies beside the ridge, not on it).
      center(u) {
        const sg = this.sg();
        if (!sg) return this.at(u).p;
        const m0 = Math.max(0, rTr - this.limbR - 0.6), UA = -25, UB = 12;
        const wall = (x) => this.at(x).p.addScaledVector(body.L, sg * m0);
        if (u <= UA) return wall(u);
        if (u >= UB) return this.at(u).p;
        const f = (u - UA) / (UB - UA);
        return wall(UA).lerp(this.at(UB).p, f);
      },
      // First point (u > 0) where the bronchus is too narrow for the limb: the tip wedges there ("resistance").
      findResistance() {
        if (this.chain.length < 2) return Infinity;
        for (let u = 0; u < this.uMax - 2; u += 1) {
          if (airway.narrowest(this.at(u).p).width < this.limbOD + 0.4) return u;
        }
        return this.uMax - 3;
      },

      // ---- Cuff ----
      hernAt() { return Math.max(3, this.need + 1.3); },
      herniation() { return this.cuffB > this.hernAt() ? Math.min(9, (this.cuffB - this.hernAt()) * 6 + 3) : 0; },
      sealed() { return this.cuffB >= this.need - 1e-6; },
      // Cuff radius at u (0 outside the cuff). Inflated it fills the bronchus; where it lies in the wider trachea
      // (tube too shallow, or air squeezed out of an over-filled cuff) it balloons out.
      cuffR(u) {
        const a = this.u - T.CUFF_DIST, b = this.u - T.CUFF_DIST - T.CUFF_LEN - this.herniation();
        if (u > a || u < b) return 0;
        const v = this.cuffB, rl = this.limbR;
        let r = v < 0.2 ? rl + 0.3 : Math.min(rl + 0.25 + 1.9 * v, airway.narrowest(this.at(u).p).width / 2 - 0.15);
        r = Math.max(rl + 0.3, r);
        const edge = Math.min(a - u, u - b, 2.5) / 2.5;               // rounded ends
        return rl + (r - rl) * Math.sin((Math.PI / 2) * edge);
      },

      // ---- Where the scope starts ----
      // Tracheal lumen: the opening beside the limb, on the other side; looking down the tracheal axis.
      portView(tipR) {
        const u = this.u - T.PORT, sg = this.sg() || 1;
        const p = this.center(u).addScaledVector(body.L, -sg * (this.limbR + tipR + 0.4));
        return { p, T: this.tangent(u), U: this.at(u).U };
      },
      // Bronchial lumen: inside the limb, 6 mm back from its tip (so the rim of the tube shows round the picture).
      tipView() {
        const u = this.u - 6;
        return { p: this.center(u), T: this.tangent(u), U: this.at(u).U };
      },

      // ---- Keep the scope (out of the tracheal lumen) outside the limb and its cuff ----
      push(p, tipR) {
        let hit = false;
        const S = this.samples || [];
        const ab = new THREE.Vector3(), ap = new THREE.Vector3();
        for (let k = 0; k < S.length - 1; k++) {
          const a = S[k], b = S[k + 1];
          ab.subVectors(b.c, a.c); ap.subVectors(p, a.c);
          const t = Math.max(0, Math.min(1, ap.dot(ab) / ab.lengthSq()));
          const q = a.c.clone().addScaledVector(ab, t);
          const rr = Math.max(a.r, b.r) + tipR;
          const d = p.distanceTo(q);
          if (d < rr) {
            const dir = d > 1e-4 ? p.clone().sub(q).divideScalar(d) : body.L.clone().multiplyScalar(-(this.sg() || 1));
            p.copy(q).addScaledVector(dir, rr);
            hit = true;
          }
        }
        return hit;
      },

      // ---- Redraw after any change ----
      rebuild() {
        while (group.children.length) { const o = group.children.pop(); o.geometry.dispose(); }
        // Limb (tip → opening), sampled every 1.5 mm; radius = limb or cuff, for the collisions.
        const S = [];
        for (let u = this.u; u >= this.u - T.PORT - 0.01; u -= 1.5) S.push({ u, c: this.center(u), r: Math.max(this.limbR, this.cuffR(u)) });
        this.samples = S;
        const curve = new THREE.CatmullRomCurve3(S.map((s) => s.c));
        group.add(new THREE.Mesh(new THREE.TubeGeometry(curve, S.length * 2, this.limbR, 28, false), pvc));
        // A thin dark stripe along the limb (the radio-opaque line), on its anterior side.
        const stripePts = S.map((s) => s.c.clone().addScaledVector(this.at(s.u).U, this.limbR + 0.05));
        group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(stripePts), S.length * 2, 0.35, 6, false), stripe));
        // Main body above the opening (centred between the limb and the opening).
        const sg = this.sg() || 1, B = [];
        for (let u = this.u - T.PORT; u >= Math.max(this.uMin, this.u - T.PORT - T.BODY_LEN); u -= 3) {
          B.push(this.center(u).addScaledVector(body.L, -sg * (this.limbR + 2) / 2));
        }
        if (B.length > 1) group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(B), B.length * 2, this.bodyR, 28, false), pvc));
        // Blue bronchial cuff: rings of the cuff radius around the limb centre line.
        const a = this.u - T.CUFF_DIST, b = a - T.CUFF_LEN - this.herniation();
        const rings = [];
        for (let u = a; u >= b - 0.01; u -= 0.5) rings.push({ c: this.center(u), r: Math.max(this.limbR + 0.05, this.cuffR(u)), T: this.tangent(u), U: this.at(u).U });
        group.add(new THREE.Mesh(this.ringGeometry(rings), blue));
      },
      ringGeometry(rings) {
        const N = 32, pos = [], idx = [];
        for (const g of rings) {
          const R = new THREE.Vector3().crossVectors(g.T, g.U).normalize();
          const U = new THREE.Vector3().crossVectors(R, g.T).normalize();
          for (let k = 0; k <= N; k++) {
            const th = (k / N) * Math.PI * 2;
            pos.push(g.c.x + (R.x * Math.cos(th) + U.x * Math.sin(th)) * g.r, g.c.y + (R.y * Math.cos(th) + U.y * Math.sin(th)) * g.r,
                     g.c.z + (R.z * Math.cos(th) + U.z * Math.sin(th)) * g.r);
          }
        }
        for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < N; k++) {
          const p = i * (N + 1) + k, q = p + N + 1;
          idx.push(p, q, p + 1, q, q + 1, p + 1);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setIndex(idx); g.computeVertexNormals();
        return g;
      },

      // ---- Where is it? ----
      // pos: 'ideal' | 'ok' | 'deep' | 'shallow' | 'trachea' | 'right'.  cp = proximal cuff edge, mm below the carina.
      classify() {
        const cp = this.u - T.CUFF_DIST - T.CUFF_LEN;
        let pos;
        if (this.u < 0 || !this.side) pos = 'trachea';
        else if (this.side === 'right') pos = 'right';
        else if (this.u > this.lmbLen - 3 || cp > 10) pos = 'deep';
        else if (cp < -2) pos = 'shallow';
        else pos = cp <= 6 ? 'ideal' : 'ok';
        return { pos, cp, tipToSplit: this.lmbLen - this.u, hern: this.herniation() > 0 };
      },

      dispose() {
        scene.remove(group);
        while (group.children.length) group.children.pop().geometry.dispose();
        pvc.dispose(); blue.dispose(); stripe.dispose();
      },
    };
    tube.setChain([main]);
    return tube;
  },
};
