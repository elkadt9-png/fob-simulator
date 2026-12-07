// tube.js (cric) — step C3: bougie → 6.0 cuffed tube → cuff → capnography (DAS scalpel–bougie–tube).
//
//   Stage      Arrows (keyboard or on-screen pad; or drag on the neck)          Space / pad action
//   insert     ↓ slide the bougie along the blade into the trachea, ↑ back
//              (after it is in the airway) → tilt it toward the FEET, ← = toward the head (wrong)
//   advance    ↓ advance 10–15 cm (tracheal rings "click"; hold-up at the carina), ↑ back   "Done" → scalpel out
//   tube       ↓ railroad the tube over the bougie, ↑ back                                  "Done"
//   unbougie   ↑ pull the bougie out (the tube stays)
//   cuff       ↑ inflate, ↓ deflate (target 20–30 cmH₂O)                                     "Ventilate"
//   capno      capnography trace → result
//
// Tap = small step, hold = keeps going. The scalpel from step C2 stays in (traction) until the
// bougie is in place. All numbers are teaching ASSUMPTIONS (see CLAUDE.md, C3 table).
// Coordinates as in neck.js (mm): x = patient's left, y = toward the head, z = toward you.

window.CRIC = window.CRIC || {};

CRIC.Tube = {
  SPEED: { insert: 10, tilt: 70, advance: 40, tube: 30, unbougie: 90, cuff: 12 },   // per second of holding
  BOUGIE_MIN: 100, BOUGIE_MAX: 150,     // DAS: advance the bougie 10–15 cm
  TUBE_MIN: 50, TUBE_MAX: 85,           // tube tip this far in = cuff fully inside the trachea, not endobronchial
  CUFF_MIN: 20, CUFF_MAX: 30,           // cmH₂O
  STEPS: [
    'Slide the bougie along the blade into the trachea (↓)',
    'Tilt it toward the FEET to line up with the trachea (→)',
    'Advance 10–15 cm — feel the rings click (↓), then Done',
    'Railroad the 6.0 cuffed tube over the bougie (↓), then Done',
    'Pull the bougie out, keep the tube still (↑)',
    'Inflate the cuff to 20–30 cmH₂O (↑ / ↓), then Ventilate',
    'Capnography confirms the tube is in the trachea',
  ],

  init(main) {
    this.main = main;
    const sc = main.scene;
    const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.45, ...o });
    this.mats = {
      bougie: mat(0x4f9be8),
      tip: mat(0xf2b134),
      tube: mat(0xe8f4ff, { transparent: true, opacity: 0.55, roughness: 0.2 }),
      cuff: mat(0x9fd0ff, { transparent: true, opacity: 0.45, roughness: 0.2, depthWrite: false }),
      connector: mat(0xffffff, { roughness: 0.3 }),
    };
    this.meshes = {};
    for (const k of ['bougie', 'tube', 'cuff', 'connector']) {
      const m = new THREE.Mesh(new THREE.BufferGeometry(), this.mats[k]);
      m.visible = false; m.renderOrder = k === 'cuff' ? 12 : 0; sc.add(m); this.meshes[k] = m;
    }
    this.tipBall = new THREE.Mesh(new THREE.SphereGeometry(2.8, 14, 10), this.mats.tip);
    this.tipBall.visible = false; sc.add(this.tipBall);
    // Gloved hands (hand.js), each gripping a rod that runs along its local +Y.
    //   push: right hand railroading the tube over the bougie
    //   hold: left hand steadying the tube at the neck (forearm from the feet side)
    //   pull: right hand drawing the bougie out of the tube
    // Forearm directions are given in the hand's local frame for the part of the track outside the neck
    // (local +Y = into the patient = world (0, −0.78, −0.62)); they come mostly from ABOVE the patient
    // so the gripping fingers stay visible from the side.
    const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
    this.hands = {
      push: CRIC.buildGrip(4.1, V3(0.45, -0.56, -0.7)),    // world: up, a little toward you
      hold: CRIC.buildGrip(4.1, V3(0.3, -0.42, -0.85)),    // world: straight up, a little toward you
      pull: CRIC.buildGrip(2.5, V3(0.45, -0.76, -0.48)),   // world: up and toward the head (pulling out)
    };
    for (const h of Object.values(this.hands)) { h.visible = false; sc.add(h); }

    // Keyboard (only while this step is open).
    this.keys = new Set();
    window.addEventListener('keydown', (e) => {
      if (!this.active) return;
      if (e.key.startsWith('Arrow')) { e.preventDefault(); if (!e.repeat) this.press(e.key); }
      else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) this.action(); }
    });
    window.addEventListener('keyup', (e) => this.release(e.key));
    window.addEventListener('blur', () => this.keys.clear());
    document.getElementById('c3-again').onclick = () => this.reset();
    document.getElementById('c3-restart').onclick = () => this.reset();
    this.reset();
  },

  reset() {
    this.s = { stage: 'insert', L: 0, tilt: 0, u: -40, cuff: 0, rings: 0, errors: new Map(), holdup: false, capT: 0, done: false };
    this.trackKey = '';
    if (!this.meshes) return;
    if (this.active) {
      CRIC.Scalpel.knife.visible = true;
      document.getElementById('c3-result').hidden = true;
      this.say('Scalpel in, under traction', 'Slide the bougie along the side of the blade into the trachea: hold ↓.');
    }
    this.render();
  },

  enter() {
    this.active = true;
    const S = CRIC.Scalpel;
    if (S.s.stage !== 'done') { S.idealOpening(); this.note = true; } else this.note = false;
    S.knife.visible = this.s.stage === 'insert' || this.s.stage === 'advance';
    S.placeKnife();
    this.main.state.cut = true; this.main.state.xray = false; this.main.applyLook();
    this.main.setView('tube');          // side view, pulled back so the hands on the tube fit
    document.getElementById('c3-note').hidden = !this.note;
    this.say('Scalpel in, under traction', 'Slide the bougie along the side of the blade into the trachea: hold ↓.');
    this.render();
  },
  leave() {
    this.active = false; this.keys.clear();
    for (const m of Object.values(this.meshes)) m.visible = false;
    for (const h of Object.values(this.hands)) h.visible = false;
    this.tipBall.visible = false;
    CRIC.Scalpel.knife.visible = false; CRIC.Scalpel.slit.visible = false;
    ['c3-gauge', 'c3-capno', 'c-pad', 'c-warn'].forEach((id) => { document.getElementById(id).hidden = true; });
    document.getElementById('c-hud').hidden = true;
  },

  press(k) { if (!this.active) return; this.tap(k); this.keys.add(k); },
  release(k) { if (this.keys) this.keys.delete(k); },

  // ---------------------------------------------------------------------------------------------
  // Geometry: the path the bougie (and later the tube) follows. p = mm along it from the skin
  // entry point (negative = outside the neck).
  // ---------------------------------------------------------------------------------------------
  entry() {
    const S = CRIC.Scalpel, s = S.s;
    return new THREE.Vector3(s.x + 1, s.y - 1.5, S.skinAt());
  },
  trachea() { return this.s.stage !== 'insert'; },

  // Polyline track: nodes + index of the entry node.
  track() {
    const E = this.entry(), A = CRIC.A, V = (x, y, z) => new THREE.Vector3(x, y, z);
    let nodes, i0;
    if (!this.trachea()) {
      // Straight through the entry point, tilted by s.tilt (0 = straight in, + = tip toward the feet).
      const t = this.s.tilt * Math.PI / 180, d = V(0, -Math.sin(t), -Math.cos(t));
      nodes = [E.clone().addScaledVector(d, -400), E.clone(), E.clone().addScaledVector(d, 120)]; i0 = 1;
    } else {
      // In the trachea: down from the opening, then along the tracheal axis toward the carina.
      const out = V(0, Math.sin(0.9), Math.cos(0.9));      // outside part held up toward the head
      const z0 = A.airwayZ - 1;
      nodes = [E.clone().addScaledVector(out, 400), E.clone(), V(E.x * 0.5, E.y - 6, (E.z + z0) / 2 - 1), V(0, E.y - 15, z0)];
      for (let k = 1; k <= 30; k++) nodes.push(V(0, E.y - 15 - k * 8, z0 - k * 0.25));
      i0 = 1;
    }
    // Cumulative distance, 0 at the entry node.
    const dist = [0];
    for (let k = 1; k < nodes.length; k++) dist.push(dist[k - 1] + nodes[k].distanceTo(nodes[k - 1]));
    const off = dist[i0];
    return {
      nodes, dist: dist.map((v) => v - off),
      at(p) {
        const n = this.nodes, d = this.dist;
        let k = 1;
        while (k < n.length - 1 && d[k] < p) k++;
        const a = d[k - 1], b = d[k], f = (p - a) / (b - a || 1);
        return n[k - 1].clone().lerp(n[k], f);
      },
    };
  },
  // Distance along the track where the trachea starts (the tip is in the airway beyond it).
  tracheaStart() { const t = this.track(); return t.dist[3] !== undefined && this.trachea() ? t.dist[3] : 0; },

  // A rod (tube shape) along the track from p0 to p1.
  rod(mesh, tr, p0, p1, r) {
    if (p1 - p0 < 1) { mesh.visible = false; return; }
    const pts = [], step = Math.max(2, (p1 - p0) / 80);
    for (let p = p0; p < p1; p += step) pts.push(tr.at(p));
    pts.push(tr.at(p1));
    if (pts.length < 2) { mesh.visible = false; return; }
    mesh.geometry.dispose();
    mesh.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), Math.min(240, pts.length * 3), r, 10);
    mesh.visible = true;
  },

  draw() {
    const s = this.s;
    const key = [s.stage, s.L.toFixed(1), s.tilt.toFixed(1), s.u.toFixed(1), s.cuff.toFixed(0), CRIC.Scalpel.s.x, CRIC.Scalpel.s.y].join('|');
    if (key === this.trackKey) return;
    this.trackKey = key;
    const tr = this.track(), M = this.meshes;
    // Bougie: 60 cm long; draw from its tip back to at most 26 cm outside the skin.
    const bougieOut = s.L < -300;
    if (bougieOut) { M.bougie.visible = false; this.tipBall.visible = false; }
    else {
      // (while it is being pulled out, keep drawing the part outside so the pulling hand stays on it)
      this.rod(M.bougie, tr, Math.max(s.L - 600, Math.min(-260, s.L - 340)), s.L, 2.5);
      this.tipBall.position.copy(tr.at(s.L)); this.tipBall.visible = true;
    }
    // Tube (railroaded over the bougie): from its tip u back 15 cm, connector at the end; cuff near the tip.
    const showTube = ['tube', 'unbougie', 'cuff', 'capno'].includes(s.stage);
    if (showTube) {
      this.rod(M.tube, tr, s.u - 150, s.u, 4.1);
      this.rod(M.connector, tr, s.u - 168, s.u - 150, 5.6);
      const r = 4.5 + 3.6 * Math.min(1.3, s.cuff / 25);
      this.rod(M.cuff, tr, s.u - 34, s.u - 10, r);
    } else { M.tube.visible = M.connector.visible = M.cuff.visible = false; }

    // Hands: where each one grips (mm along the track), or hidden.
    const H = this.hands;
    this.placeHand(H.push, tr, s.stage === 'tube' ? s.u - 132 : null);                 // just below the connector, moves with the tube
    this.placeHand(H.hold, tr, ['unbougie', 'cuff', 'capno'].includes(s.stage) ? -24 : null);  // tube just outside the skin
    this.placeHand(H.pull, tr, s.stage === 'unbougie' ? s.L - s.pullK : null);         // bougie just beyond the connector, comes out with it
  },

  // Put a gripping hand on the track at p (null = hide). Its local +Y follows the track (into the
  // patient) and its palm side (+X) faces the operator (patient's left, +x).
  placeHand(h, tr, p) {
    if (p === null) { h.visible = false; return; }
    const P = tr.at(p), Y = tr.at(p + 2).sub(tr.at(p - 2)).normalize();
    const X = new THREE.Vector3(1, 0, 0).addScaledVector(Y, -Y.x).normalize();
    const Z = new THREE.Vector3().crossVectors(X, Y);
    h.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
    h.position.copy(P);
    h.visible = true;
  },

  // Tip of the bougie in the airway?
  tipZ() { return this.track().at(this.s.L).z; },
  inAirway() {
    if (this.trachea()) return true;
    const S = CRIC.Scalpel;
    return this.tipZ() < S.membraneZ() - 1;
  },

  // ---------------------------------------------------------------------------------------------
  // Actions. amt = "seconds of holding" (a tap = 0.12 s, a held key = dt, a drag = pixels / 250).
  // ---------------------------------------------------------------------------------------------
  down(amt) {
    const s = this.s, V = this.SPEED;
    if (s.stage === 'insert') this.setL(s.L + V.insert * amt);
    else if (s.stage === 'advance') this.setL(s.L + V.advance * amt);
    else if (s.stage === 'tube') this.setU(s.u + V.tube * amt);
    else if (s.stage === 'unbougie') this.warn('Pull the bougie OUT (↑) — keep the tube still.');
    else if (s.stage === 'cuff') this.setCuff(s.cuff - V.cuff * amt);
  },
  up(amt) {
    const s = this.s, V = this.SPEED;
    if (s.stage === 'insert') this.setL(s.L - V.insert * amt);
    else if (s.stage === 'advance') this.setL(s.L - V.advance * amt);
    else if (s.stage === 'tube') this.setU(s.u - V.tube * amt);
    else if (s.stage === 'unbougie') this.pullBougie(V.unbougie * amt);
    else if (s.stage === 'cuff') this.setCuff(s.cuff + V.cuff * amt);
  },
  right(amt) { if (this.s.stage === 'insert') this.tiltBy(this.SPEED.tilt * amt); else this.sideHint(); },
  left(amt) { if (this.s.stage === 'insert') this.tiltBy(-this.SPEED.tilt * amt); else this.sideHint(); },
  sideHint() {
    const h = { advance: 'Advance with ↓ (back with ↑).', tube: 'Railroad the tube with ↓ (back with ↑).', unbougie: 'Pull the bougie out with ↑.', cuff: 'Inflate with ↑, deflate with ↓.' }[this.s.stage];
    if (h) this.warn(h);
  },

  // Bougie inserted length (insert / advance stages).
  setL(L) {
    const s = this.s, S = CRIC.Scalpel;
    if (s.stage === 'insert') {
      const was = this.inAirway();
      s.L = Math.max(0, L);
      if (s.tilt === 0) {
        const back = S.skinAt() - (S.backWallZ() + 1);     // straight in: the back wall is this far from the skin
        if (s.L >= back) {
          s.L = back;
          if (FX.throttle('bougie', 700)) FX.bump(0.8);
          if (!s.errors.has('back')) s.errors.set('back', { text: 'Pushed the bougie straight into the back wall', minus: 10 });
          this.say('Hold-up — back wall!', 'Don\'t force it. The bougie must be turned to run DOWN the trachea: hold → (tilt toward the feet).');
          this.warn('Back wall — stop pushing. Tilt toward the feet (→)');
        } else if (this.inAirway()) {
          if (!was) { this.flash(); FX.tick(); }
          this.say('In the airway ✔', 'The bougie tip is through the opening. Now tilt it toward the FEET: hold →.', true);
        } else this.say('Sliding along the blade…', `${s.L.toFixed(0)} mm in. Keep going (↓).`);
      } else {
        s.L = Math.max(this.inAirway() ? s.L : 0, Math.min(s.L, 40));
        this.say('Partly tilted', 'Finish tilting toward the feet (→) before advancing.');
      }
    } else if (s.stage === 'advance') {
      const t0 = this.tracheaStart();
      s.L = Math.max(t0 + 2, Math.min(this.BOUGIE_MAX, L));
      const rings = Math.max(0, Math.min(CRIC.A.rings, Math.floor((s.L - t0) / (CRIC.A.ringH + CRIC.A.ringGap))));
      if (s.L >= this.BOUGIE_MAX) {
        if (!s.holdup) { FX.bump(1); FX.buzz(160); }       // distal hold-up: a firm stop
        s.holdup = true;
        this.say('Hold-up ✔ (carina / main bronchus)', 'A distal hold-up confirms the bougie is in the airway. Don\'t push further. Press Done (Space).', true);
      } else if (rings > s.rings) {
        FX.click();                                      // a tracheal ring under the bougie tip
        this.say(`Click… click… — tracheal rings (${rings}) ✔`, `Feeling the rings confirms the trachea. ${(s.L / 10).toFixed(1)} cm in` + (s.L >= this.BOUGIE_MIN ? ' — enough: press Done (Space).' : ' — keep advancing to 10–15 cm.'), true);
      } else if (s.L >= this.BOUGIE_MIN) {
        this.say(`${(s.L / 10).toFixed(1)} cm in ✔`, 'Deep enough (10–15 cm). Press Done (Space): the scalpel comes out.', true);
      }
      s.rings = Math.max(s.rings, rings);
    }
    this.render();
  },

  tiltBy(deg) {
    const s = this.s;
    if (!this.inAirway()) { this.warn('Get the bougie tip into the airway first: ↓'); return; }
    s.tilt = Math.max(-25, Math.min(65, s.tilt + deg));
    if (s.tilt <= -20) {
      if (!s.errors.has('up')) s.errors.set('up', { text: 'Pointed the bougie toward the head (vocal cords)', minus: 15 });
      this.say('Wrong way — toward the vocal cords!', 'The bougie must go DOWN the trachea toward the lungs. Tilt toward the feet: hold →.');
      this.warn('Wrong way — tilt toward the FEET (→)');
    } else if (s.tilt >= 60) {
      s.stage = 'advance';
      s.L = this.tracheaStart() + 4;
      this.clearWarn();
      this.say('Lined up with the trachea ✔', 'Now advance the bougie: hold ↓. Feel the tracheal rings click.', true);
    } else this.say(`Tilting… ${Math.max(0, Math.round(s.tilt))}°`, s.tilt >= 0 ? 'Keep tilting toward the feet (→).' : 'That is toward the head — tilt toward the feet (→).', s.tilt > 0);
    this.render();
  },

  setU(u) {
    const s = this.s;
    s.u = Math.max(-120, Math.min(s.L - 5, u));
    if (s.u < 0) this.say('Sliding the tube down the bougie…', 'Keep the bougie still. ↓ to advance.');
    else if (s.u < 12) this.say('Tube at the skin', 'A gentle twist helps it through the opening. Keep going (↓).');
    else if (s.u < this.TUBE_MIN) this.say('Through the membrane…', `${(s.u / 10).toFixed(1)} cm in — the cuff is not fully inside yet. Keep going (↓).`);
    else if (s.u <= this.TUBE_MAX) this.say('Cuff inside the trachea ✔', `${(s.u / 10).toFixed(1)} cm in. Stop here and press Done (Space).`, true);
    else this.say('Too deep!', 'Risk of going into one bronchus (one-lung ventilation). Pull back (↑) to 5–8.5 cm.');
    this.render();
  },

  pullBougie(mm) {
    const s = this.s;
    s.L -= mm;
    if (s.L <= -300) {
      s.stage = 'cuff';
      this.say('Bougie out ✔', 'Hold the tube. Now inflate the cuff: hold ↑ (target 20–30 cmH₂O).', true);
    } else this.say('Pulling the bougie out…', 'Hold the tube still with your other hand. Keep pulling (↑).');
    this.render();
  },

  setCuff(v) {
    const s = this.s;
    if (v > s.cuff && FX.throttle('cuff', 230)) FX.hiss();     // air going into the cuff
    s.cuff = Math.max(0, Math.min(60, v));
    const c = s.cuff;
    if (c < this.CUFF_MIN) this.say(`Cuff ${c.toFixed(0)} cmH₂O`, 'Too low — air will leak around the tube. Inflate more (↑).');
    else if (c <= this.CUFF_MAX) this.say(`Cuff ${c.toFixed(0)} cmH₂O ✔`, 'Good seal. Press Ventilate (Space).', true);
    else this.say(`Cuff ${c.toFixed(0)} cmH₂O — too high`, 'Above 30 cmH₂O can injure the tracheal lining. Let some out (↓).');
    this.render();
  },

  // Space / pad action button.
  action() {
    const s = this.s;
    if (!this.active) return;
    if (s.stage === 'advance') {
      if (s.L < this.BOUGIE_MIN) { this.warn('Advance the bougie to 10–15 cm first (↓).'); return; }
      s.stage = 'tube';
      CRIC.Scalpel.knife.visible = false;     // DAS: remove the scalpel once the bougie is in
      CRIC.Cico && CRIC.Cico.ev('Bougie in the trachea, scalpel out');
      this.say('Scalpel out ✔ — bougie in place', 'Railroad the lubricated 6.0 cuffed tube over the bougie: hold ↓.', true);
    } else if (s.stage === 'tube') {
      if (s.u < this.TUBE_MIN) { this.warn('Not deep enough — the cuff is not fully in the trachea. ↓'); return; }
      if (s.u > this.TUBE_MAX) { this.warn('Too deep (bronchus). Pull the tube back (↑) to 5–8.5 cm.'); return; }
      s.stage = 'unbougie';
      CRIC.Cico && CRIC.Cico.ev('Tube railroaded into the trachea');
      s.pullK = s.L - (s.u - 185);            // the pulling hand grips the bougie just outside the tube connector
      this.say('Tube in place ✔', 'Hold the tube and pull the bougie out: hold ↑.', true);
    } else if (s.stage === 'cuff') {
      s.stage = 'capno'; s.capT = 0;
      CRIC.Cico && CRIC.Cico.ventilated();
      if (s.cuff < this.CUFF_MIN) s.errors.set('cuffLow', { text: `Cuff pressure too low (${s.cuff.toFixed(0)} cmH₂O): air leak`, minus: 10 });
      if (s.cuff > this.CUFF_MAX) s.errors.set('cuffHigh', { text: `Cuff pressure too high (${s.cuff.toFixed(0)} cmH₂O)`, minus: 10 });
      this.say('Ventilating…', 'Watch the capnography: a square wave means the tube is in the trachea.', true);
      setTimeout(() => { if (this.s === s && s.stage === 'capno') this.finish(); }, 3200);
    } else if (s.stage === 'insert') this.warn(this.inAirway() ? 'Tilt the bougie toward the feet first (→).' : 'Slide the bougie in first (↓).');
    else if (s.stage === 'unbougie') this.warn('Pull the bougie out first (↑).');
    this.render();
  },

  tap(k) {
    const a = 0.12;
    if (k === 'ArrowDown') this.down(a);
    if (k === 'ArrowUp') this.up(a);
    if (k === 'ArrowRight') this.right(a);
    if (k === 'ArrowLeft') this.left(a);
  },

  // Dragging on the 3D view (mouse / finger / stylus) — called by main.js.
  pointer(type, e) {
    if (type === 'down') { this.drag = { x: e.clientX, y: e.clientY, axis: null, acc: 0 }; return; }
    if (type === 'up') { this.drag = null; return; }
    const d = this.drag;
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    d.x = e.clientX; d.y = e.clientY;
    if (!d.axis) { d.acc += Math.abs(dx) - Math.abs(dy); if (Math.abs(d.acc) > 6) d.axis = d.acc > 0 ? 'x' : 'y'; else return; }
    // The first few mm (bougie along the blade) move slowly with the keys, so a finger swipe counts 3× there.
    const py = this.s.stage === 'insert' ? 80 : 250;
    if (d.axis === 'y') { if (dy > 0) this.down(dy / py); else this.up(-dy / py); }
    else { if (dx > 0) this.right(dx / 250); else this.left(-dx / 250); }
  },

  // ---------------------------------------------------------------------------------------------
  // Every frame
  // ---------------------------------------------------------------------------------------------
  update(dt) {
    if (!this.active) return;
    const k = this.keys;
    if (k.has('ArrowDown')) this.down(dt);
    if (k.has('ArrowUp')) this.up(dt);
    if (k.has('ArrowRight')) this.right(dt);
    if (k.has('ArrowLeft')) this.left(dt);
    this.draw();
    this.gauge();
    if (this.s.stage === 'capno' || this.s.done) this.capno(dt);
    if (this.warnUntil && performance.now() > this.warnUntil) this.clearWarn();
  },

  // ---------------------------------------------------------------------------------------------
  // Instruments
  // ---------------------------------------------------------------------------------------------
  gauge() {
    const s = this.s, $ = (id) => document.getElementById(id);
    let g;
    if (s.stage === 'insert' || s.stage === 'advance') {
      const v = s.L;
      g = { title: 'Bougie', v, max: 170, unit: 'cm', band: [this.BOUGIE_MIN, this.BOUGIE_MAX], bandLabel: '10–15 cm',
        state: s.holdup ? 'Hold-up ✔' : v >= this.BOUGIE_MIN ? 'In place ✔' : s.stage === 'insert' ? (this.inAirway() ? 'In the airway' : 'Not in yet') : 'Advance' };
    } else if (s.stage === 'tube' || s.stage === 'unbougie') {
      g = { title: 'Tube depth', v: Math.max(0, s.u), max: 130, unit: 'cm', band: [this.TUBE_MIN, this.TUBE_MAX], bandLabel: 'cuff in',
        state: s.u > this.TUBE_MAX ? 'Too deep!' : s.u >= this.TUBE_MIN ? 'Good ✔' : 'Not deep enough' };
    } else {
      g = { title: 'Cuff', v: s.cuff, max: 60, unit: 'cmH₂O', band: [this.CUFF_MIN, this.CUFF_MAX], bandLabel: '20–30',
        state: s.cuff > this.CUFF_MAX ? 'Too high!' : s.cuff >= this.CUFF_MIN ? 'Good seal ✔' : 'Leak' };
    }
    const pct = (v) => `${Math.max(0, Math.min(100, (v / g.max) * 100)).toFixed(1)}%`;
    $('c3-g-title').textContent = g.title;
    $('c3-g-fill').style.height = pct(g.v);
    $('c3-g-band').style.top = pct(g.band[0]);
    $('c3-g-band').style.height = `calc(${pct(g.band[1])} - ${pct(g.band[0])})`;
    $('c3-g-band').dataset.label = g.bandLabel;
    const ok = g.v >= g.band[0] && g.v <= g.band[1], hi = g.v > g.band[1];
    $('c3-g-fill').className = ok ? 'ok' : hi ? 'danger' : '';
    $('c3-g-val').textContent = g.unit === 'cm' ? `${(g.v / 10).toFixed(1)} cm` : `${g.v.toFixed(0)} ${g.unit}`;
    $('c3-g-state').textContent = g.state;
    $('c3-g-state').className = 'g-state ' + (ok ? 'ok' : hi ? 'danger' : '');
  },

  // Capnography: CO₂ trace scrolling across a small monitor.
  capno(dt) {
    const s = this.s, cv = document.getElementById('c3-cv');
    if (!cv) return;
    const ctx = cv.getContext('2d'), W = cv.width, H = cv.height;
    s.capT += dt;
    const leak = s.cuff < this.CUFF_MIN;
    const et = leak ? 24 : 38;                    // mmHg at the end of expiration
    const period = 5;                              // 12 breaths/min
    const co2 = (t) => {                           // simple capnogram: rise, plateau, fall
      const ph = (t % period) / period;
      if (ph < 0.08) return 0;                     // inspiration (baseline)
      if (ph < 0.16) return et * (ph - 0.08) / 0.08;
      if (ph < 0.62) return et * (0.92 + 0.08 * (ph - 0.16) / 0.46);
      if (ph < 0.68) return et * (1 - (ph - 0.62) / 0.06);
      return 0;
    };
    ctx.fillStyle = '#060a0d'; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#1d3a2a'; ctx.lineWidth = 1;
    for (const v of [0, 20, 40]) { const y = H - 10 - v / 50 * (H - 20); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    ctx.strokeStyle = '#f7e35a'; ctx.lineWidth = 2; ctx.beginPath();
    const span = 10;                               // seconds across the screen
    for (let i = 0; i <= W; i++) {
      const t = s.capT - span + (i / W) * span;
      const y = H - 10 - (t < 0 ? 0 : co2(t)) / 50 * (H - 20);
      if (i === 0) ctx.moveTo(i, y); else ctx.lineTo(i, y);
    }
    ctx.stroke();
    document.getElementById('c3-et').textContent = `EtCO₂ ${s.capT > 1.2 ? et : '--'} mmHg`;
  },

  finish() {
    const s = this.s;
    s.done = true;
    const checks = [];
    let score = 100;
    const add = (ok, text, minus = 0) => { checks.push({ ok, text }); if (!ok) score -= minus; };
    add(true, 'Bougie slid along the blade and turned down the trachea');
    add(true, `Bougie advanced 10–15 cm${s.rings ? ` (${s.rings} tracheal ring clicks felt)` : ''}${s.holdup ? ', distal hold-up felt' : ''}`);
    add(true, 'Scalpel removed only after the bougie was in place');
    add(true, '6.0 cuffed tube railroaded, cuff fully inside the trachea');
    add(true, 'Bougie removed with the tube held still');
    for (const e of s.errors.values()) add(false, e.text, e.minus);
    if (!s.errors.size) add(true, 'Cuff 20–30 cmH₂O, no complications');
    add(true, 'Capnography confirms tracheal placement');
    checks.push({ ok: null, text: 'Next in real life: secure the tube, ventilate, check chest rise and SpO₂, plan for review by ENT/surgery.' });
    score = Math.max(0, score);
    if (!(CRIC.Cico && CRIC.Cico.running)) { if (score >= 70) FX.success(); else FX.fail(); }   // (the emergency has its own end sound)
    const $ = (id) => document.getElementById(id);
    $('c3-result').hidden = false;
    $('c3-result').className = 'c-card ' + (score >= 70 ? 'good' : 'bad');
    $('c3-res-title').textContent = (score >= 70 ? '✔ ' : '✘ ') + `Tube in — ${score}/100`;
    $('c3-res-text').innerHTML = (s.cuff < this.CUFF_MIN ? 'The capnography plateau is low because air leaks around the cuff. ' : 'Square-wave capnography: the tube is in the trachea. ') +
      '<ul class="c-checks">' + checks.map((c) => `<li class="${c.ok === null ? 'note' : c.ok ? 'ok' : 'bad'}">${c.text}</li>`).join('') + '</ul>';
    document.body.classList.remove('panel-min');
    $('c3-result').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    this.say('Tube confirmed ✔', 'EtCO₂ trace present. Cricothyroidotomy complete.', true);
    this.render();
    CRIC.Cico && CRIC.Cico.stepDone('tube', score, checks);
  },

  // ---------------------------------------------------------------------------------------------
  // Text on screen
  // ---------------------------------------------------------------------------------------------
  say(name, text, ok = false) {
    if (!this.active) return;
    const $ = (id) => document.getElementById(id);
    $('c-feel-name').textContent = name; $('c-feel-text').textContent = text;
    $('c-feel').className = 'c-feel' + (ok ? ' ok' : '');
  },
  flash() { const f = document.getElementById('c-feel'); f.classList.remove('flash'); void f.offsetWidth; f.classList.add('flash'); },
  warn(text) { const w = document.getElementById('c-warn'); w.textContent = text; w.hidden = false; this.warnUntil = performance.now() + 2600; },
  clearWarn() { this.warnUntil = 0; document.getElementById('c-warn').hidden = true; },

  render() {
    const s = this.s, $ = (id) => document.getElementById(id);
    if (!$('c3-steps') || !this.main.N) return;      // (the neck is loaded after start-up)
    const order = ['insert', 'advance', 'tube', 'unbougie', 'cuff', 'capno'];
    const at = order.indexOf(s.stage);
    // Steps 0 and 1 both belong to 'insert' (in the airway, then tilted).
    const done = [at > 0 || this.inAirway(), at > 0, at > 1, at > 2, at > 3, at > 4, s.done];
    const now = done.indexOf(false);
    $('c3-steps').innerHTML = this.STEPS.map((t, i) => `<li class="${done[i] ? 'done' : ''}${i === now ? ' now' : ''}">${t}</li>`).join('');
    $('c3-restart').hidden = !(s.stage !== 'insert' || s.L > 0) || s.done;
    if (!this.active) return;
    $('c3-gauge').hidden = s.done;
    $('c3-capno').hidden = !(s.stage === 'capno' || s.done);
    $('c-pad').hidden = s.done;
    const act = { advance: 'Done', tube: 'Done', cuff: 'Ventilate' }[s.stage];
    const pb = $('c-pad-stab');
    pb.textContent = act || 'Stab';
    pb.style.visibility = act && !s.done ? 'visible' : 'hidden';
    const K = (k) => `<kbd>${k}</kbd>`;
    const air = this.inAirway();
    const hud = s.done ? '' : {
      insert: air ? `Hold ${K('→')} tilt the bougie toward the FEET &nbsp;·&nbsp; ${K('↑')} back` : `Hold ${K('↓')} slide the bougie along the blade &nbsp;·&nbsp; ${K('↑')} back`,
      advance: `Hold ${K('↓')} advance the bougie (10–15 cm) &nbsp;·&nbsp; ${K('Space')} Done`,
      tube: `Hold ${K('↓')} railroad the tube &nbsp;·&nbsp; ${K('↑')} back &nbsp;·&nbsp; ${K('Space')} Done`,
      unbougie: `Hold ${K('↑')} pull the bougie out (the tube stays)`,
      cuff: `${K('↑')} inflate &nbsp;·&nbsp; ${K('↓')} deflate &nbsp;·&nbsp; ${K('Space')} Ventilate`,
      capno: '',
    }[s.stage];
    const h = $('c-hud');
    h.innerHTML = hud ? hud + '<span>Or the arrow pad · or drag on the neck</span>' : '';
    h.hidden = !hud;
  },
};
