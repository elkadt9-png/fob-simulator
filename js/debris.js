// debris.js — R3b batch 2: things that LIE IN the airway (not part of its wall), set by a scenario:
//
//   c.clot      = { at: station id, life: s of suction }  a dark clot sitting in the lumen (blood). It looks like tissue,
//                 blocks the scope, and comes away only with suction held close to it.
//   c.wallClots = n                                        small dark clots stuck on the pharyngeal walls (decoys).
//   c.strands   = [station ids]                            thick mucus strands across the lumen; they snap (and coat
//                                                          the lens) when the scope pushes through.
//   dropPolyp()  (R3b batch 4, called by lesion.js): a nasal polyp torn off by the scope falls back onto the
//                 posterior pharyngeal wall — a loose piece that could be aspirated; suction removes it.
//   c.plug      = { at: station id, life: s }              a mucus plug filling the lower trachea / carina. Suction
//                                                          clears it slowly; after a saline flush (effects.js) much faster.
//
// Blocking: scope.js asks FOB.Debris.blocks(point, tipRadius) before the tip moves.
// Every number is an ASSUMPTION (game feel) — see CLAUDE.md (R3b batch 2).

window.FOB = window.FOB || {};

FOB.Debris = {
  REACH: 9,            // mm (adult; × c.k) — how close the suction tip must be to work on a clot / plug
  FLUSH_HELP: 15,      // s after a saline flush during which a plug comes away 3× faster

  init(scene) { this.scene = scene; this.group = null; this.items = []; this.strands = []; },

  setCase(c, airway) {
    if (this.group) { this.scene.remove(this.group); this.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); }); }
    this.group = new THREE.Group(); this.scene.add(this.group);
    this.c = c; this.airway = airway; this.items = []; this.strands = [];
    const main = airway.branches[0];
    const ids = c.stations.map((st) => st.id);
    // Ring index of a station, and the lumen radius there (smallest / at an angle).
    const ringOf = (id) => {
      const k = ids.indexOf(id);
      if (k < 0) return -1;
      const s = main.keyframes[k].s;
      let i = 0; while (i < main.s.length - 1 && main.s[i] < s) i++;
      return i;
    };
    const wallPoint = (i, deg, f = 1) => {
      const th = (deg * Math.PI) / 180, r = FOB.Airway.profileAt(main, i, 0, th) * f;
      return main.P[i].clone().addScaledVector(main.R[i], r * Math.cos(th)).addScaledVector(main.U[i], r * Math.sin(th));
    };
    const minR = (i) => Math.min(...main.prof[i]);
    this.h = { ringOf, wallPoint, minR, blob: null };        // for dropPolyp() later in the case

    // A lumpy blob (clot / plug): an icosphere pushed in and out a little.
    // (A sphere, not an icosahedron: its corners are shared, so the surface shades smoothly.)
    const blob = (r, color, rough, shine) => {
      const g = new THREE.SphereGeometry(r, 28, 20), p = g.attributes.position, v = new THREE.Vector3();
      const seed = Math.random() * 10;
      for (let j = 0; j < p.count; j++) {
        v.fromBufferAttribute(p, j);
        const n = 1 + rough * (Math.sin(v.x * 1.7 / r * 3 + seed) * Math.sin(v.y * 2.1 / r * 3) + 0.5 * Math.sin(v.z * 3.3 / r * 3 + seed * 2));
        v.multiplyScalar(n); p.setXYZ(j, v.x, v.y, v.z);
      }
      g.computeVertexNormals();
      return new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: shine ? 0.25 : 0.6, metalness: 0.05 }));
    };

    this.h.blob = blob;
    const blocker = (spec, kind, color) => {
      const i = ringOf(spec.at);
      if (i < 0) return;
      const r = minR(i) * (kind === 'clot' ? 0.85 : 1.0);
      const mesh = blob(r, color, kind === 'clot' ? 0.18 : 0.12, true);
      mesh.position.copy(main.P[i]);
      this.group.add(mesh);
      this.items.push({ kind, mesh, center: main.P[i].clone(), r, life: spec.life, work: 0, gone: false, seen: false });
    };
    if (c.clot) blocker(c.clot, 'clot', 0x330504);
    if (c.plug) blocker(c.plug, 'plug', 0xe8dfb8);

    // Decoy clots on the pharyngeal walls.
    if (c.wallClots) {
      const from = ringOf(c.nasal ? 'naso2' : 'oro1'), to = ringOf('epi');
      for (let n = 0; n < c.wallClots && from >= 0 && to > from; n++) {
        const i = from + Math.floor(Math.random() * (to - from));
        const m = blob(minR(i) * (0.18 + Math.random() * 0.15), 0x420705, 0.25, true);
        m.position.copy(wallPoint(i, 200 + Math.random() * 140, 0.97));   // mostly on the posterior / side walls
        this.group.add(m);
      }
    }

    // Mucus strands: a thin, glistening rope across the lumen.
    for (const id of c.strands || []) {
      const i = ringOf(id);
      if (i < 0) continue;
      const a = Math.random() * 180;
      const p1 = wallPoint(i, a), p2 = wallPoint(i, a + 180);
      const len = p1.distanceTo(p2), w = (0.18 + Math.random() * 0.2) * c.k;
      const g = new THREE.CylinderGeometry(w, w * 2.2, len, 10, 8);
      const pos = g.attributes.position;                        // sag in the middle
      for (let j = 0; j < pos.count; j++) { const y = pos.getY(j) / len; pos.setX(j, pos.getX(j) - (1 - 4 * y * y) * len * 0.08); }
      g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xb5ab8f, roughness: 0.15, transparent: true, opacity: 0.55, depthWrite: false }));
      mesh.position.copy(p1).add(p2).multiplyScalar(0.5);
      mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p2.clone().sub(p1).normalize());
      this.group.add(mesh);
      this.strands.push({ mesh, center: mesh.position.clone(), normal: main.T[i].clone(), gone: false });
    }
  },

  // A torn-off polyp lands on the posterior pharyngeal wall below the nose.
  dropPolyp() {
    const h = this.h;
    if (!h || !this.c) return;
    const i = h.ringOf(this.c.nasal ? 'oroN' : 'oro1');
    if (i < 0) return;
    const r = h.minR(i) * (0.25 + Math.random() * 0.1);
    const center = h.wallPoint(i, 270 + (Math.random() * 60 - 30), 0.6);
    const mesh = h.blob(r, 0xd9d2c8, 0.2, true);
    mesh.position.copy(center);
    this.group.add(mesh);
    this.items.push({ kind: 'polyp', mesh, center, r, life: 1.2, work: 0, gone: false, seen: false, spawned: true });
  },

  // Loose pieces still in the airway (end screen).
  loose() { return this.items.filter((it) => it.kind === 'polyp' && !it.gone).length; },

  reset() {
    for (const it of this.items.filter((x) => x.spawned)) { this.group.remove(it.mesh); it.mesh.geometry.dispose(); it.mesh.material.dispose(); }
    this.items = this.items.filter((x) => !x.spawned);
    for (const it of this.items) { it.gone = false; it.work = 0; it.seen = false; it.mesh.visible = true; it.mesh.scale.setScalar(1); }
    for (const s of this.strands) { s.gone = false; s.mesh.visible = true; }
    this.cleared = [];
  },

  // Would the tip at point p run into a clot / plug? (scope.js)
  blocks(p, tipRadius) {
    return this.items.some((it) => !it.gone && p.distanceTo(it.center) < it.r * 0.95 + tipRadius * 0.6);
  },

  update(dt, scope, suction) {
    const c = this.c;
    if (!c) return;
    const tip = scope.tip, k = c.k;
    for (const it of this.items) {
      if (it.gone) continue;
      const d = tip.distanceTo(it.center) - it.r;
      if (!it.seen && d < 28 * k && scope.insertionDepth !== null) {
        it.seen = true;
        FOB.Awake.say(it.kind === 'clot' ? 'A dark, glistening mass where the inlet should be — tissue, or clot?'
          : it.kind === 'polyp' ? 'A pale, grape-like lump lies LOOSE on the posterior pharyngeal wall — the torn-off polyp. Suction it out.'
          : 'Something pale and sticky fills the lumen ahead…', 'info');
      }
      // Suction close to it, with the channel working, pulls it away bit by bit.
      if (suction && d < this.REACH * k && !FOB.Effects.clogged) {
        let rate = c.suctionMul || 1;
        if (it.kind === 'plug' && FOB.Effects.time - FOB.Effects.lastFlush < this.FLUSH_HELP) rate *= 3;
        it.work += dt * rate;
        const f = 1 - 0.55 * Math.min(1, it.work / it.life);
        it.mesh.scale.setScalar(f);
        if (it.work >= it.life) {
          it.gone = true; it.mesh.visible = false;
          (this.cleared = this.cleared || []).push(it.kind);
          FOB.Effects.splash(0.35, it.kind === 'clot' ? 'blood' : 'mucus');
          FOB.Awake.say(it.kind === 'clot' ? 'It comes away into the suction — it was a CLOT. The inlet is behind it.'
            : it.kind === 'polyp' ? 'The loose piece of polyp is sucked out — it can no longer be aspirated.'
            : 'The mucus plug breaks up and is sucked away — the way is open.', 'ok');
        }
      }
    }
    // Strands snap when the tip pushes through them.
    for (const s of this.strands) {
      if (s.gone) continue;
      const v = tip.clone().sub(s.center);
      if (Math.abs(v.dot(s.normal)) < 1.2 * k && v.length() < 12 * k) {
        s.gone = true; s.mesh.visible = false;
        FOB.Effects.splash(0.3, 'mucus');
      }
    }
  },
};
