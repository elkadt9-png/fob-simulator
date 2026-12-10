// rtube.js — 8e-2: the RIGHT double-lumen tube inside the 3D airway.
//
// Built on the left tube (js/dlt/tube.js: same path, body, limb, tracheal-lumen opening, cuff maths) with what
// makes a right tube different:
//   * the bronchial limb goes into the RIGHT main bronchus and on into the bronchus intermedius;
//   * the right upper lobe (RUL) opening is only ~2 cm below the carina, so the limb has a SIDE SLOT (a window in
//     its wall, through the cuff) that must sit right in front of the RUL opening, facing it;
//   * the bronchial cuff is longer and shaped around the slot (here: a cuff from 3 to 25 mm above the tip with
//     the window cut through it between 7.5 and 16.5 mm).
// ASSUMPTIONS (close to common right DLTs; makers differ): slot centre 12 mm above the tip, 9 mm long, ±50° wide;
// the RUL opening counts as fully ventilated when the slot centre is within 2.5 mm of it and turned less than 25°
// away from it; it is fully blocked 5 mm / 40° beyond that.
//
// "err" = how far the slot is turned away from the RUL opening (degrees, + = toward anterior). The tube is
// turned 90° right to enter the right main bronchus; fine twisting (±15°) lines the slot up.

window.ISO = window.ISO || {};

ISO.RTube = {
  SLOT_C: 12, SLOT_HALF: 4.5, SLOT_ANG: 50,
  CUFF_D: 3, CUFF_TOP: 25,
  PORT: 54,          // tip → tracheal lumen opening: longer than the left tube's 40 mm, because the limb sits ~3.5 cm
                     // deep (slot on the upper lobe) and the opening must still be above the carina (ASSUMPTION)
  MAX_ML: 6,

  create(scene, airway, fr, rmbD) {
    const R = this;
    const T = DLT.Tube.create(scene, airway, fr, rmbD);     // the left tube's code, then made right-sided below
    const branches = airway.branches, main = branches[0];
    const byName = (start) => branches.find((b) => !b.isMain && b.name.toLowerCase().startsWith(start));
    const body = T.body;
    const group = T.group;
    const pvc = new THREE.MeshStandardMaterial({ color: 0x9aa7ae, transparent: true, opacity: 0.5, roughness: 0.1,
      metalness: 0, side: THREE.DoubleSide, depthWrite: false });
    const blue = new THREE.MeshStandardMaterial({ color: 0x2a6be0, transparent: true, opacity: 0.88, roughness: 0.28,
      metalness: 0, side: THREE.DoubleSide, emissive: 0x081a40, emissiveIntensity: 0.25 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x14202c, roughness: 0.4 });
    const ghost = new THREE.MeshStandardMaterial({ color: 0x8e9ba2, transparent: true, opacity: 0.2, roughness: 0.08,
      metalness: 0, side: THREE.DoubleSide, depthWrite: false });
    const oldDispose = T.dispose.bind(T);

    Object.assign(T, {
      right: true,
      need: Math.max(0.8, 0.6 + 0.45 * (rmbD - T.limbOD)),   // mL to seal the right main bronchus (ASSUMPTION)
      err: 0,
      rmbLen: byName('right main').length,
      orU() { return this.rmbLen + 2; },                       // centre of the RUL opening, mm below the carina

      hernAt() { return this.need + 1.5; },
      // Stops where the bronchus is narrower than the limb (no extra margin: the soft limb tip passes a snug fit).
      findResistance() {
        if (this.chain.length < 2) return Infinity;
        for (let u = 0; u < this.uMax - 2; u += 1) if (airway.narrowest(this.at(u).p).width < this.limbOD) return u;
        return this.uMax - 3;
      },
      cuffR(u) {
        const a = this.u - R.CUFF_D, b = this.u - R.CUFF_TOP - this.herniation();
        if (u > a || u < b) return 0;
        const v = this.cuffB, rl = this.limbR;
        let r = v < 0.2 ? rl + 0.3 : Math.min(rl + 0.25 + 1.5 * v, airway.narrowest(this.at(u).p).width / 2 - 0.15);
        r = Math.max(rl + 0.3, r);
        const edge = Math.min(a - u, u - b, 2.5) / 2.5;
        return rl + (r - rl) * Math.sin((Math.PI / 2) * edge);
      },
      // Direction the slot faces at u: the patient's right (where the RUL opening is), turned by err.
      slotDir(u) {
        const tg = this.tangent(u);
        const d = body.L.clone().negate();
        d.addScaledVector(tg, -d.dot(tg)).normalize();
        return d.applyAxisAngle(tg, THREE.MathUtils.degToRad(this.err));
      },
      // How much of the RUL opening the slot uncovers: 1 = fully, 0 = blocked.
      rulF() {
        if (this.side !== 'right') return 1;
        const cuffTop = this.u - R.CUFF_TOP, tipU = this.u;
        const o = this.orU();
        if (tipU < o - 6) return 1;                              // the limb doesn't reach the opening
        const dd = Math.abs((this.u - R.SLOT_C) - o);
        const fd = Math.max(0, Math.min(1, 1 - (dd - 2.5) / 5));
        const fa = Math.max(0, Math.min(1, 1 - (Math.abs(this.err) - 25) / 40));
        return cuffTop > o + 4 ? 0 : fd * fa;                    // whole cuff below the opening: covered
      },
      // Tracheal lumen: the opening beside the limb, on the left side; looking down the trachea.
      portView(tipR) {
        const u = this.u - R.PORT, sg = this.sg() || -1;
        const p = this.center(u).addScaledVector(body.L, -sg * (this.limbR + tipR + 0.4));
        return { p, T: this.tangent(u), U: this.at(u).U };
      },
      // Bronchial lumen: the scope starts 26 mm back in the limb (above the slot) so it passes the window.
      tipView() {
        const u = this.u - 26;
        return { p: this.center(u), T: this.tangent(u), U: this.at(u).U };
      },

      rebuild() {
        while (group.children.length) { const o = group.children.pop(); o.geometry.dispose(); }
        const S = [];
        for (let u = this.u; u >= this.u - R.PORT - 0.01; u -= 1.5) S.push({ u, c: this.center(u), r: Math.max(this.limbR, this.cuffR(u)) });
        this.samples = S;
        const sa = this.u - R.SLOT_C + R.SLOT_HALF, sb = this.u - R.SLOT_C - R.SLOT_HALF;
        const cosA = Math.cos(THREE.MathUtils.degToRad(R.SLOT_ANG));
        const inSlot = (u, d) => this.side === 'right' && u <= sa && u >= sb && d.dot(this.slotDir(u)) > cosA;
        // Limb: a sleeve with the window cut out (more opaque than the left tube so the window shows).
        const rings = [];
        for (let u = this.u; u >= this.u - R.PORT; u -= 0.75) rings.push({ u, c: this.center(u), r: this.limbR, T: this.tangent(u), U: this.at(u).U });
        group.add(new THREE.Mesh(ISO.sleeve(rings, inSlot), pvc));
        // Window rim (dark line) so the slot reads from inside and outside.
        if (this.side === 'right') {
          const rim = [], half = THREE.MathUtils.degToRad(R.SLOT_ANG);
          const pt = (u, a) => { const tg = this.tangent(u), d = this.slotDir(u).applyAxisAngle(tg, a); return this.center(u).addScaledVector(d, this.limbR + 0.1); };
          for (let u = sb; u <= sa; u += 1) rim.push(pt(u, -half));
          for (let k = 0; k <= 8; k++) rim.push(pt(sa, -half + (2 * half * k) / 8));
          for (let u = sa; u >= sb; u -= 1) rim.push(pt(u, half));
          for (let k = 0; k <= 8; k++) rim.push(pt(sb, half - (2 * half * k) / 8));
          group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim, true), rim.length * 2, 0.3, 5, true), dark));
        }
        // Stripe along the limb (anterior).
        const sp = S.map((s) => s.c.clone().addScaledVector(this.at(s.u).U, this.limbR + 0.05));
        group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(sp), sp.length * 2, 0.35, 6, false), dark));
        // Main body above the tracheal opening.
        const sg = this.sg() || -1, B = [];
        for (let u = this.u - R.PORT; u >= Math.max(this.uMin, this.u - R.PORT - DLT.Tube.BODY_LEN); u -= 3) {
          B.push(this.center(u).addScaledVector(body.L, -sg * (this.limbR + 2) / 2));
        }
        if (B.length > 1) group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(B), B.length * 2, this.bodyR, 28, false), ghost));
        // Blue cuff, with the same window.
        const a = this.u - R.CUFF_D, b = this.u - R.CUFF_TOP - this.herniation(), cr = [];
        for (let u = a; u >= b - 0.01; u -= 0.5) cr.push({ u, c: this.center(u), r: Math.max(this.limbR + 0.05, this.cuffR(u)), T: this.tangent(u), U: this.at(u).U });
        group.add(new THREE.Mesh(ISO.sleeve(cr, inSlot), blue));
      },

      // pos: 'ideal' | 'rulpartial' | 'rulblocked' | 'shallow' | 'wrong' | 'trachea'.
      // cp = top of the bronchial cuff, mm below the carina. short = a short right main bronchus case (looser cp).
      classify(short) {
        const cp = this.u - R.CUFF_TOP, f = this.rulF();
        const slotU = this.u - R.SLOT_C, o = this.orU();
        let pos;
        if (this.u < 0 || !this.side) pos = 'trachea';
        else if (this.side !== 'right') pos = 'wrong';
        else if (cp < (short ? -5 : -2)) pos = 'shallow';
        else if (f < 0.3) pos = 'rulblocked';
        else if (f < 0.8) pos = 'rulpartial';
        else pos = 'ideal';
        return { pos, cp, f, hern: this.herniation() > 0, slotOff: slotU - o, err: this.err };
      },

      dispose() { oldDispose(); pvc.dispose(); blue.dispose(); dark.dispose(); ghost.dispose(); },
    });
    T.rebuild();
    return T;
  },
};

// A tube surface from rings {u, c, r, T, U}, leaving out the faces where gap(u, direction) is true (a window).
ISO.sleeve = function (rings, gap) {
  const N = 40, pos = [], idx = [], hole = [];
  for (const g of rings) {
    const Rv = new THREE.Vector3().crossVectors(g.T, g.U).normalize();
    const Uv = new THREE.Vector3().crossVectors(Rv, g.T).normalize();
    for (let k = 0; k <= N; k++) {
      const th = (k / N) * Math.PI * 2;
      const d = Rv.clone().multiplyScalar(Math.cos(th)).addScaledVector(Uv, Math.sin(th));
      pos.push(g.c.x + d.x * g.r, g.c.y + d.y * g.r, g.c.z + d.z * g.r);
      hole.push(gap ? gap(g.u, d) : false);
    }
  }
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < N; k++) {
    const p = i * (N + 1) + k, q = p + N + 1;
    if (hole[p] || hole[q] || hole[p + 1] || hole[q + 1]) continue;
    idx.push(p, q, p + 1, q, q + 1, p + 1);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx); geo.computeVertexNormals();
  return geo;
};
