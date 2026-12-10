// blocker.js — 8e-1: a BRONCHIAL BLOCKER and the single-lumen tube it goes through, inside the 3D airway.
//
// Generic device (no brand look): a thin catheter (9 Fr, 3 mm) with a balloon near its tip and a small central
// channel. It goes down a normal single-lumen tube (SLT) beside the scope, through a multiport adapter.
// Two ways to steer it (both exist in real devices):
//   'steer' — the tip is angled; rotating the catheter turns the tip toward the bronchus you want.
//   'loop'  — a wire loop at the tip holds the scope; the scope goes into the bronchus first and the blocker
//             slides off it into that bronchus (railroad), then the scope comes back to watch the balloon.
//
// Positions along the airway path: u = mm from the carina (u < 0 trachea, u > 0 into a bronchus), as in the
// DLT page (js/dlt/tube.js). The parts (ASSUMPTIONS, close to common adult blockers — makers differ):
//   tip ............ u
//   balloon ........ from 3 mm to 19 mm above the tip (16 mm long)
// Balloon radius = 1.5 + 1.25 × mL until it meets the wall; it SEALS a bronchus at
//   need = (width/2 − 1.5) / 1.25 + 0.6 mL   (≈ 4 mL for a 12 mm left main bronchus, ≈ 5 mL for a 15 mm right one)
// Over-filled (more than need + 2.5 mL) it squeezes out of the bronchus toward the carina (herniation).
// A balloon lying in the TRACHEA that fills it blocks ventilation of BOTH lungs — the classic blocker disaster.

window.ISO = window.ISO || {};

ISO.Blocker = {
  OD: 3.0,            // catheter (9 Fr)
  BAL_D: 3,           // tip → distal edge of the balloon (mm)
  BAL_LEN: 16,        // balloon length (mm)
  MAX_ML: 10,
  ETT: { 7.0: 9.6, 7.5: 10.2, 8.0: 10.9 },   // SLT inner diameter → outer diameter (mm)

  // opts: { ettU (tube tip, mm from the carina, negative), ettID, tech: 'steer' | 'loop' }
  create(scene, airway, opts) {
    const B = this;
    const branches = airway.branches, main = branches[0];
    const nE = main.P.length - 1;
    const body = { L: main.R[nE].clone(), A: main.U[nE].clone(), C: main.T[nE].clone() };
    const rTr = main.prof[nE].reduce((a, b) => a + b, 0) / main.prof[nE].length;   // trachea radius at the carina
    const group = new THREE.Group(); scene.add(group);
    const pvc = new THREE.MeshStandardMaterial({ color: 0x8e9ba2, transparent: true, opacity: 0.22, roughness: 0.08,
      metalness: 0, side: THREE.DoubleSide, depthWrite: false });
    const cath = new THREE.MeshStandardMaterial({ color: 0xe6dfc4, roughness: 0.45, metalness: 0 });
    const bal = new THREE.MeshStandardMaterial({ color: 0x6fa8ff, transparent: true, opacity: 0.78, roughness: 0.25,
      metalness: 0, side: THREE.DoubleSide, emissive: 0x0a2050, emissiveIntensity: 0.2 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1a2a44, roughness: 0.4 });

    const kids = (br) => branches.filter((b) => b.parent === br);
    const byName = (start) => branches.find((b) => !b.isMain && b.name.toLowerCase().startsWith(start));
    const descend = (br) => {
      const out = [br];
      while (br.hasChildren) { const k = kids(br); br = k.find((b) => /lower|intermedius/i.test(b.name)) || k[0]; out.push(br); }
      return out;
    };
    const ancestors = (br) => { const out = []; while (br) { out.unshift(br); br = br.parent; } return out; };

    const blk = {
      r: B.OD / 2, rTr, body, group, tech: opts.tech,
      ettU: opts.ettU, ettOD: B.ETT[opts.ettID] || 10.9, ettID: opts.ettID,
      side: null, chain: [main],
      u: opts.ettU - 5,        // tip just inside the tube at the start
      theta: 90,               // tip direction: 0° = toward the patient's LEFT, 90° = anterior, 180° = right
      ml: 0,
      lmbLen: byName('left main').length,
      rmbLen: byName('right main').length,

      // ---- Path (as tube.js) ----
      setChain(chain) {
        this.chain = chain;
        const pts = [];
        let base = 0;
        for (const b of chain) {
          if (b.isMain) { for (let i = 0; i < b.P.length; i++) if (b.s[i] >= b.length - 230) pts.push({ p: b.P[i], U: b.U[i], u: b.s[i] - b.length }); }
          else { for (let i = 1; i < b.P.length; i++) pts.push({ p: b.P[i], U: b.U[i], u: base + b.s[i] }); base += b.length; }
        }
        this.pts = pts; this.uMin = pts[0].u; this.uMax = pts[pts.length - 1].u;
      },
      chainFor(side) { return [main, ...descend(byName(side === 'left' ? 'left main' : 'right main'))]; },
      locate(p) {
        const q = airway.query(p), br = q.branch;
        if (br.isMain || br.isOeso) return { u: q.sAlong - main.length, chain: [main], branch: main };
        const anc = ancestors(br);
        let u = q.sAlong;
        for (const b of anc) if (!b.isMain && b !== br) u += b.length;
        return { u, chain: [...anc.slice(0, -1), ...descend(br)], branch: br };
      },
      at(u) {
        const P = this.pts;
        u = Math.max(this.uMin, Math.min(this.uMax, u));
        let lo = 0, hi = P.length - 1;
        while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P[m].u < u) lo = m; else hi = m; }
        const a = P[lo], b = P[hi], f = b.u > a.u ? (u - a.u) / (b.u - a.u) : 0;
        return { p: a.p.clone().lerp(b.p, f), U: a.U.clone().lerp(b.U, f).normalize() };
      },
      tangent(u) { return this.at(u + 1).p.sub(this.at(u - 1).p).normalize(); },
      // Catheter centre at u: down the middle of the tube; past its tip a straight line to the middle of the
      // bronchus 8 mm in (a thin catheter cuts the corner).
      // Inside the tube the blocker lies against its POSTERIOR side (the scope passes in front of it).
      center(u) {
        const back = (x) => this.at(x).p.addScaledVector(body.A, -Math.max(0, this.ettID / 2 - this.r - 0.3));
        if (!this.side) return back(u);
        if (u <= this.ettU) return back(u);
        if (u >= 8) return this.at(u).p;
        const f = (u - this.ettU) / (8 - this.ettU);
        return back(this.ettU).lerp(this.at(8).p, f);
      },
      // Unit vector of the tip direction (theta) across the airway.
      tipDir() {
        const t = THREE.MathUtils.degToRad(this.theta);
        return body.L.clone().multiplyScalar(Math.cos(t)).addScaledVector(body.A, Math.sin(t)).normalize();
      },

      // ---- Balloon ----
      width(u) { return airway.narrowest(this.center(u)).width; },
      balA() { return this.u - B.BAL_D; },                         // distal edge
      balB() { return this.u - B.BAL_D - B.BAL_LEN - this.herniation(); },   // proximal edge
      needAt() { return Math.max(1, (this.width(this.u - B.BAL_D - B.BAL_LEN / 2) / 2 - 1.5) / 1.25 + 0.6); },
      herniation() { const ex = this.ml - (this.needAt0 || 4) - 2.5; return ex > 0 ? Math.min(10, ex * 4 + 3) : 0; },
      sealed() { return this.ml >= this.needAt0 - 1e-6; },
      balR(u) {
        const a = this.balA(), b = this.balB();
        if (u > a || u < b) return 0;
        const rl = this.r;
        let rr = this.ml < 0.2 ? rl + 0.5 : Math.min(rl + 0.4 + 1.25 * this.ml, this.width(u) / 2 - 0.1);
        rr = Math.max(rl + 0.5, rr);
        const edge = Math.min(a - u, u - b, 3) / 3;
        return rl + (rr - rl) * Math.sin((Math.PI / 2) * edge);
      },
      // Does an inflated balloon fill the TRACHEA (above the carina)? Then neither lung gets air.
      // ASSUMPTION: at least 6 mm of balloon must fill the trachea wall to wall (a balloon just bulging over the
      // carina narrows the airway but does not close it).
      tracheaBlocked() {
        if (this.ml < 1) return false;
        let n = 0;
        for (let u = Math.min(-2, this.balA()); u >= this.balB(); u -= 1) if (this.balR(u) >= this.width(u) / 2 - 0.3) n++;
        return n >= 6;
      },

      // ---- Where the scope starts: in the tube, 6 mm back from its tip ----
      tubeView() {
        const u = this.ettU - 6;   // the scope lies in FRONT of the blocker inside the tube
        return { p: this.at(u).p.addScaledVector(body.A, Math.max(0, this.ettID / 2 - 1.9 - 0.3)), T: this.tangent(u), U: this.at(u).U };
      },

      // ---- Redraw ----
      rebuild() {
        while (group.children.length) { const o = group.children.pop(); o.geometry.dispose(); }
        this.needAt0 = this.side ? this.needAt() : 99;
        // The single-lumen tube: from its tip up the trachea.
        const T = [];
        for (let u = this.ettU; u >= Math.max(this.uMin, this.ettU - 160); u -= 3) T.push(this.at(u).p);
        group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(T), T.length * 2, this.ettOD / 2, 32, false), pvc));
        const sp = T.map((p, i) => p.clone().addScaledVector(this.at(this.ettU - 3 * i).U, this.ettOD / 2 + 0.05));
        group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(sp), sp.length * 2, 0.4, 6, false), dark));
        // The catheter: from inside the tube to the tip; the last 8 mm bend toward the tip direction (steerable type).
        const S = [], d = this.tipDir();
        for (let u = Math.max(this.ettU - 60, this.uMin + 1); u <= this.u + 0.01; u += 1.5) {
          const p = this.center(u);
          const bend = this.tech === 'steer' ? Math.max(0, (u - (this.u - 8)) / 8) : 0;
          if (bend > 0) p.addScaledVector(d, 2.2 * bend * bend);
          S.push(p);
        }
        if (S.length > 1) group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(S), S.length * 2, this.r, 14, false), cath));
        // Collision samples (catheter + balloon) beyond the tube tip: the scope slides around them (push()).
        this.samples = [];
        for (let u = this.u; u >= this.ettU; u -= 1.5) this.samples.push({ c: this.center(u), r: Math.max(this.r, this.balR(u)) });
        // Wire loop at the tip (loop type): a small ring.
        if (this.tech === 'loop') {
          const tip = S[S.length - 1], tg = this.tangent(this.u);
          const ring = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.25, 6, 20), dark);
          ring.position.copy(tip).addScaledVector(tg, 2.4);
          ring.lookAt(ring.position.clone().add(tg));      // ring faces down the airway: the scope passes through it
          group.add(ring);
        }
        // The balloon: rings of balR around the catheter centre line.
        const rings = [];
        for (let u = this.balA(); u >= this.balB() - 0.01; u -= 0.5) {
          rings.push({ c: this.center(u), r: Math.max(this.r + 0.05, this.balR(u)), T: this.tangent(u), U: this.at(u).U });
        }
        if (rings.length > 1) group.add(new THREE.Mesh(this.ringGeometry(rings), bal));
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
        for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < N; k++) { const p = i * (N + 1) + k, q = p + N + 1; idx.push(p, q, p + 1, q, q + 1, p + 1); }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        g.setIndex(idx); g.computeVertexNormals();
        return g;
      },

      // Keep the scope outside the catheter and the balloon (as tube.js push()).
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
          if (d < rr) { const dir = d > 1e-4 ? p.clone().sub(q).divideScalar(d) : body.L.clone().negate(); p.copy(q).addScaledVector(dir, rr); hit = true; }
        }
        return hit;
      },

      // ---- Where is it? ----  target = 'left' | 'right' (the lung to collapse).
      // pos: 'ideal' | 'ok' | 'deep' | 'shallow' | 'trachea' | 'wrong'.  cp = proximal balloon edge, mm below the carina.
      classify(target) {
        const cp = this.u - B.BAL_D - B.BAL_LEN;
        let pos;
        if (!this.side || this.u < 4) pos = 'trachea';
        else if (this.side !== target) pos = 'wrong';
        else if (cp < -2) pos = 'shallow';
        else if (this.side === 'left') pos = this.balA() > this.lmbLen + 1 ? 'deep' : cp <= 8 ? 'ideal' : 'ok';
        else pos = cp > this.rmbLen - 4 ? 'deep' : cp <= 6 ? 'ideal' : 'ok';    // right: past the RUL opening = RUL left out
        return { pos, cp, hern: this.herniation() > 0, trachea: this.tracheaBlocked() };
      },

      // What each lung gets with this blocker (for Listen and the score):
      // { left, right: 'open' | 'blocked' | 'partial' (a lobe still ventilated) | 'leak' }, plus none = both blocked.
      lungs(target) {
        const c = this.classify(target);
        const out = { left: 'open', right: 'open', none: c.trachea };
        if (c.trachea) { out.left = out.right = 'blocked'; return out; }
        if (!this.side || this.ml < 0.5) return out;
        const s = this.side;
        if (!this.sealed()) out[s] = 'leak';
        else if (c.pos === 'deep') out[s] = 'partial';
        else out[s] = 'blocked';
        if (c.hern) out[s === 'left' ? 'right' : 'left'] = 'partial';   // herniated balloon narrows the other main bronchus
        return out;
      },

      dispose() {
        scene.remove(group);
        while (group.children.length) group.children.pop().geometry.dispose();
        pvc.dispose(); cath.dispose(); bal.dispose(); dark.dispose();
      },
    };
    blk.setChain([main]);
    blk.rebuild();
    return blk;
  },
};
