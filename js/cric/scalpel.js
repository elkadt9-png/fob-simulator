// scalpel.js (cric) — step C2: the scalpel part of the DAS "scalpel–bougie–tube" technique,
// with a gloved hand holding the scalpel, driven by the ARROW KEYS, the on-screen ARROW PAD
// (same buttons, for mouse / finger / stylus), or by dragging on the neck.
//
//   Stage      Arrows (keyboard or pad)                      Dragging on the neck
//   aim        ← → ↑ ↓ move the scalpel; Space / Stab = stab  drag (finger drags it along; stylus/mouse points)
//   push       ↓ deeper, ↑ pull back                          drag down / up
//              after the "pop": → turn CLOCKWISE (sharp edge  drag right / left
//              to the FEET), ← anticlockwise
//   pull       → pull toward you: widens the opening          drag right
//
// Tap an arrow = one small step; hold it = keeps going.
// The blade starts TRANSVERSE with the sharp edge facing the operator (assumption: right-handed
// operator on the patient's LEFT, as DAS advises — the patient's left is +x / screen right in the
// front view). Turning clockwise (seen from the front) brings the sharp edge to the feet.
// Hitting the wrong structure does not end the attempt: the blade stops, you get told why,
// and you can pull back (↑) and aim again. Mistakes cost points on the final score.
// Instruments on the right of the 3D view: DEPTH gauge and a dial showing where the sharp edge points.
//
// Same coordinates as neck.js: mm, x = patient's left, y = towards the head, z = towards you.

window.CRIC = window.CRIC || {};

CRIC.Scalpel = {
  PUSH_SPEED: 8,      // mm per second while ↓ is held
  MOVE_SPEED: 14,     // mm per second while an arrow is held during aiming
  ROT_SPEED: 110,     // degrees per second while ← / → is held after the pop
  HOVER: 10,          // while aiming, the tip floats this far above the skin
  STEPS: [
    'Aim: put the scalpel on the membrane (arrows, or drag)',
    'Stab, then push until you feel the "pop" (↓)',
    'Turn the blade clockwise: sharp edge to the FEET (→)',
    'Pull toward you to widen the opening (→)',
  ],

  init(main) {
    this.main = main;
    const scene = main.scene;

    // --- The scalpel: a size-10-like blade on a handle, held by a gloved hand. ---
    // Built with the tip at the origin, the blade going up local +Y, the sharp (curved) edge on local +X.
    const shape = new THREE.Shape();
    shape.moveTo(0, 0);
    shape.quadraticCurveTo(8.5, 6, 8, 16);    // curved cutting edge (the "belly")
    shape.lineTo(6.5, 30);
    shape.lineTo(-1.5, 30);                   // straight back of the blade
    shape.lineTo(-1.5, 8);
    shape.lineTo(0, 0);
    const bladeGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.5, bevelEnabled: false });
    bladeGeo.translate(0, 0, -0.25);
    const steel = new THREE.MeshStandardMaterial({ color: 0xd9e2ea, metalness: 0.85, roughness: 0.22 });
    const handle = new THREE.Mesh(new THREE.BoxGeometry(8, 85, 3), new THREE.MeshStandardMaterial({ color: 0x8c96a0, metalness: 0.6, roughness: 0.35 }));
    handle.position.set(2.5, 30 + 42.5, 0);
    const edgeLine = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(V3(0, 0, 0), V3(8.5, 6, 0), V3(8, 16, 0)), 16, 0.35, 6),
      new THREE.MeshBasicMaterial({ color: 0xff5a5a }));      // red line = the sharp edge, so you can see which way it faces
    const inner = new THREE.Group();
    inner.add(new THREE.Mesh(bladeGeo, steel), handle, edgeLine, CRIC.buildHand());
    inner.rotation.x = Math.PI / 2;          // local +Y (up the blade) → world +Z (out of the neck, towards you)
    this.knife = new THREE.Group();          // its rotation.z turns the sharp edge: 0 = towards you (+x), −90° = feet
    this.knife.add(inner);
    this.knife.visible = false;
    scene.add(this.knife);

    // --- Skin marks: red dot = planned puncture point; dark slit = the incision. ---
    this.dot = new THREE.Mesh(new THREE.CircleGeometry(1.8, 20), new THREE.MeshBasicMaterial({ color: 0xff2a2a, depthTest: false }));
    this.dot.renderOrder = 16; this.dot.visible = false; scene.add(this.dot);
    this.slit = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: 0x4a0f12, depthTest: false, transparent: true, opacity: 0.95 }));
    this.slit.renderOrder = 15; this.slit.visible = false; scene.add(this.slit);

    // --- Panel buttons ---
    const $ = (id) => document.getElementById(id);
    $('c-stab').onclick = () => this.stab();
    $('c-cut-again').onclick = () => this.reset(true);
    $('c-cut-restart').onclick = () => this.reset(true);

    // --- Keyboard: arrows (tap = small step, hold = keeps going), Space / Enter to stab. ---
    this.keys = new Set();
    window.addEventListener('keydown', (e) => {
      if (!this.active) return;
      const k = e.key;
      if (k.startsWith('Arrow')) { e.preventDefault(); if (!e.repeat) this.press(k); }
      else if (k === ' ' || k === 'Enter') { e.preventDefault(); if (!e.repeat) this.stab(); }
    });
    window.addEventListener('keyup', (e) => this.release(e.key));
    window.addEventListener('blur', () => this.keys.clear());
    document.addEventListener('visibilitychange', () => this.keys.clear());

    // --- On-screen arrow pad: exactly the same as the keyboard arrows (press = tap, hold = keeps going). ---
    document.querySelectorAll('#c-pad [data-key]').forEach((b) => {
      const k = b.dataset.key;
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();                                  // no focus, no text selection
        try { b.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        b.classList.add('held');
        const tool = this.main.activeTool() || this;      // the pad drives whichever step is open
        if (k === 'Stab') tool.action(); else tool.press(k);
      });
      const up = () => { b.classList.remove('held'); [this, CRIC.Tube, CRIC.Dissect].forEach((t) => t && t.release && t.release(k)); };
      ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => b.addEventListener(ev, up));
      b.addEventListener('contextmenu', (e) => e.preventDefault());   // long-press on phones must not open a menu
    });

    this.reset();
  },

  // A key / pad arrow goes down: one step now, and it keeps acting while held (update()).
  press(k) { this.keyTap(k); this.keys.add(k); },
  release(k) { this.keys.delete(k); },

  // Fresh attempt (also when the neck changes). keepAim = start again at the same spot.
  reset(keepAim) {
    const old = this.s;
    this.s = { stage: 'aim', x: 0, y: -14, depth: 0, angle: 0, pulled: 0,
      rotErrors: 0, wrongWay: false, errors: new Map(), site: null };
    if (keepAim && old) { this.s.x = old.x; this.s.y = old.y; }
    this.drag = null;
    if (!this.knife) return;
    document.getElementById('c-cut-result').hidden = true;
    this.aimFeel();
    this.render();
  },

  enter() {
    this.active = true;
    // If a site was marked in step 1, start aiming there.
    if (this.main.markPoint && this.s.stage === 'aim') { this.s.x = this.main.markPoint.x; this.s.y = this.main.markPoint.y; }
    this.knife.visible = true;
    document.body.classList.add('scalpel');
    this.aimFeel();
    this.render();
  },
  leave() {
    this.active = false; this.keys.clear();
    this.knife.visible = this.dot.visible = this.slit.visible = false;
    document.body.classList.remove('scalpel');
    document.getElementById('c-pad').hidden = document.getElementById('c-gauge').hidden = document.getElementById('c-warn').hidden = true;
    this.hud('');
  },

  busy() { return this.active; },

  // ---------------------------------------------------------------------------------------------
  // Anatomy along the blade
  // ---------------------------------------------------------------------------------------------
  skinAt() { return CRIC.skinZ(this.main.N, this.s.x, this.s.y); },
  tipZ() { return this.skinAt() - this.s.depth; },
  membraneZ() { const A = CRIC.A; return A.airwayZ + Math.sqrt(Math.max(0, A.cricoidR ** 2 - this.s.x ** 2)); },
  backWallZ() { const A = CRIC.A; return A.airwayZ - (A.cricoidR - 2); },     // inner surface of the cricoid lamina
  onMembrane() { return this.s.site === 'ctm' || this.s.site === 'ctmSide'; },
  inAirway() { return this.onMembrane() && this.tipZ() < this.membraneZ() - 1; },

  // Depth (z) at which the blade meets something it can't simply pass (null = membrane path).
  barrier() {
    const N = this.main.N, T = N.thyroid, ax = Math.abs(this.s.x);
    switch (this.s.site) {
      case 'ctm': case 'ctmSide': return null;
      case 'thyroid': case 'notch':
        return { id: 'thyroid', z: T.apexZ + (T.wingZ - T.apexZ) * Math.min(1, ax / T.wingX), title: 'Hard — thyroid cartilage',
          text: 'TOO HIGH: the blade is on the thyroid cartilage (the vocal cords are behind it). Pull back (↑) and aim lower.' };
      case 'thyrohyoid':
        return { id: 'thyrohyoid', z: 0, title: 'Too high — above the thyroid cartilage', text: 'This is the thyrohyoid membrane, ABOVE the vocal cords. Pull back (↑) and aim below the thyroid cartilage.' };
      case 'hyoid': case 'above':
        return { id: 'hyoid', z: 1, title: 'Far too high', text: 'Hyoid / floor of the mouth. Pull back (↑) and move well down.' };
      case 'cricoid':
        return { id: 'cricoid', z: 0, title: 'Hard ring — cricoid', text: 'TOO LOW: the blade is on the cricoid. The membrane is just above it. Pull back (↑) and aim a little higher.' };
      case 'isthmus':
        return { id: 'isthmus', z: 2, title: 'Bleeding — thyroid gland', text: 'TOO LOW: you cut into the thyroid isthmus. Pull back (↑) and move up above the cricoid.' };
      case 'trachea':
        return { id: 'trachea', z: -1, title: 'Tracheal ring — too low', text: 'Below the cricoid (this would be a tracheotomy). Pull back (↑) and move up.' };
      default:
        return { id: 'lateral', z: this.skinAt() - 10, title: 'Off the midline', text: 'You are in the side of the neck (big vessels!). Pull back (↑) and come to the exact midline.' };
    }
  },

  // ---------------------------------------------------------------------------------------------
  // Actions
  // ---------------------------------------------------------------------------------------------
  move(dx, dy) {
    const s = this.s, W = this.main.N.neckHalfWidth;
    s.x = Math.max(-W * 0.8, Math.min(W * 0.8, s.x + dx));
    s.y = Math.max(CRIC.A.neckBottom + 10, Math.min(CRIC.A.neckTop - 5, s.y + dy));
    this.aimFeel();
  },

  // What you are aiming at (what the finger would feel there).
  aimFeel() {
    if (!this.active || this.s.stage !== 'aim') return;
    const f = CRIC.feel(this.main.N, this.s.x, this.s.y);
    this.say('Aiming at: ' + f.name.replace(' ✔', ''), f.ok ? 'Good spot. Press Space (or "Stab") to stab.' : f.text, f.ok);
  },

  action() { this.stab(); },    // the pad's action button

  stab() {
    const s = this.s;
    if (!this.active || s.stage !== 'aim') return;
    CRIC.Cico && CRIC.Cico.ev('Stab incision');
    s.site = CRIC.feel({ ...this.main.N, tissue: 0 }, s.x, s.y).id;   // the real structure here
    s.stabAt = { x: s.x, y: s.y };
    s.stage = 'push';
    s.depth = 0.5;
    this.say('Blade in the skin', 'Now push: ↓ (hold). Watch the depth gauge and stop at the "pop".');
    this.render();
  },

  // Change the depth by d mm (positive = deeper).
  push(d) {
    const s = this.s;
    if (s.stage !== 'push') return;
    if (s.angle !== 0 && d > 0) { this.warn('Finish turning the blade before pushing deeper.'); return; }
    const before = this.inAirway();
    s.depth = Math.max(0, s.depth + d);
    if (s.depth === 0) {                     // pulled all the way out → aim again
      s.stage = 'aim'; s.site = null; s.angle = 0; this.aimFeel(); this.render(); return;
    }
    const tipZ = this.tipZ(), b = this.barrier();
    if (b) {
      if (tipZ <= b.z) { if (d > 0 && FX.throttle('blade', 700)) FX.bump(0.9); s.depth = this.skinAt() - b.z; this.error(b.id, b.title, 10); this.say(b.title, b.text); if (d > 0) this.warn(b.title + ' — pull back (↑)'); }
      else this.say('Skin and soft tissue…', `${s.depth.toFixed(0)} mm in.`);
    } else {
      const zm = this.membraneZ(), zStop = this.backWallZ() + 1;
      if (tipZ <= zStop) {
        s.depth = this.skinAt() - zStop;
        this.error('backwall', 'Hit the back wall of the airway (too deep)', 25);
        if (d > 0 && FX.throttle('blade', 700)) FX.bump(0.9);
        this.say('Scraping the back wall!', 'TOO DEEP: the tip is on the posterior wall (the oesophagus is behind it). Pull back a little (↑).');
        if (d > 0) this.warn('Too deep — back wall! Pull back (↑)');
      } else if (this.inAirway()) {
        if (!before) { FX.pop(); this.flash(); this.clearWarn(); CRIC.Cico && CRIC.Cico.ev('Through the membrane (pop)'); }
        this.say(tipZ < zm - 12 ? 'Deep — careful!' : 'Pop! — through the membrane ✔',
          tipZ < zm - 12 ? 'Well into the airway; any deeper hits the back wall. Now turn the blade clockwise: hold →.'
            : 'You feel the give: the tip is in the airway. Stop pushing. Now turn the blade clockwise: hold →.', true);
      } else {
        if (s.angle !== 0) s.angle = 0;     // pulled back out of the airway: the blade straightens again
        this.say(tipZ < zm + 2 ? 'Firm resistance…' : 'Skin and fat…', tipZ < zm + 2 ? 'The membrane — push a little more.' : `${s.depth.toFixed(0)} mm in. Keep pushing.`);
      }
    }
    this.render();
  },

  // Turn the blade by deg degrees: negative = CLOCKWISE (seen from the front) = sharp edge toward the feet.
  rotate(deg) {
    const s = this.s;
    if (s.stage !== 'push') return;
    if (!this.inAirway()) {
      this.warn(this.onMembrane() ? 'Push deeper first (↓) — no "pop" yet, the tip is not in the airway.' : 'You are not in the airway — pull back (↑) and aim again.');
      return;
    }
    const lim = Math.PI / 2;
    s.angle = Math.max(-lim, Math.min(lim, s.angle + deg * Math.PI / 180));
    const d = Math.round(-s.angle * 180 / Math.PI);
    if (s.angle >= lim - 0.001) {
      if (!s.wrongWay) { s.wrongWay = true; s.rotErrors++; }
      this.say('Wrong way!', 'The sharp edge points to the HEAD: pulling now would cut up into the thyroid cartilage and the vocal cords. Turn it back clockwise: hold →.');
      this.warn('Wrong way — turn clockwise (→): sharp edge to the FEET');
    } else if (s.angle <= -lim + 0.001) {
      s.angle = -lim;
      s.stage = 'pull';
      this.clearWarn();
      this.say('Blade turned ✔ (90° clockwise)', 'Sharp edge to the feet. Now pull gently toward you to widen the opening: hold →.', true);
    } else {
      if (s.angle <= 0) s.wrongWay = false;
      this.say(d >= 0 ? `Turning clockwise… ${d}°` : `Turning anticlockwise… ${-d}°`,
        d >= 0 ? 'Keep going to 90°: sharp edge to the feet.' : 'That is the wrong way (toward the head). Turn clockwise: →.', d >= 0);
    }
    this.render();
  },

  // Traction toward the operator, d from 0 to 1 (1 = opening fully widened).
  pull(d) {
    const s = this.s;
    if (s.stage !== 'pull') return;
    s.pulled = Math.min(1, s.pulled + d);
    this.say(`Widening the opening… ${Math.round(s.pulled * 100)}%`, 'Gentle traction toward you, blade upright. Keep going (→).', true);
    if (s.pulled >= 1) this.finish();
  },

  error(id, text, minus) { if (!this.s.errors.has(id)) this.s.errors.set(id, { text, minus }); },

  // One tap of an arrow (keyboard or pad).
  keyTap(k) {
    const s = this.s, sr = this.screenRightSign();
    if (s.stage === 'aim') {
      const step = { ArrowLeft: [-sr, 0], ArrowRight: [sr, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[k];
      if (step) this.move(step[0], step[1]);            // 1 mm per tap
    } else if (s.stage === 'push') {
      if (k === 'ArrowDown') this.push(0.8);
      if (k === 'ArrowUp') this.push(-0.8);
      if (k === 'ArrowRight') this.rotate(-15);          // clockwise
      if (k === 'ArrowLeft') this.rotate(15);            // anticlockwise
    } else if (s.stage === 'pull') {
      if (k === 'ArrowRight') this.pull(0.1);
      else this.warn('Now pull toward you: →');
    }
  },

  // Screen direction → neck direction: which way is "right" on screen for the current camera.
  screenRightSign() {
    const r = new THREE.Vector3().setFromMatrixColumn(this.main.camera.matrixWorld, 0);
    return r.x >= 0 ? 1 : -1;
  },
  // How many mm of neck one screen pixel is (near the membrane).
  mmPerPx() {
    const c = this.main.camera, a = new THREE.Vector3(0, 0, 0).project(c), b = new THREE.Vector3(10, 0, 0).project(c);
    const px = Math.hypot((b.x - a.x) * innerWidth / 2, (b.y - a.y) * innerHeight / 2);
    return 10 / Math.max(1, px);
  },

  // ---------------------------------------------------------------------------------------------
  // Dragging on the 3D view (mouse / finger / stylus) — called by main.js
  // ---------------------------------------------------------------------------------------------
  pointer(type, e) {
    const s = this.s;
    if (type === 'down') {
      const now = performance.now();
      if (s.stage === 'aim' && this.lastTap && now - this.lastTap < 320) { this.stab(); this.lastTap = 0; return; }   // double-tap = stab
      this.lastTap = now;
      this.drag = { x: e.clientX, y: e.clientY, axis: null, acc0: 0, touch: e.pointerType === 'touch' };
      // Mouse and stylus: the scalpel jumps to where you point. A finger would hide it, so a finger drags it along instead.
      if (s.stage === 'aim' && !this.drag.touch) this.aimAt(e.clientX, e.clientY);
      return;
    }
    if (type === 'up') { this.drag = null; return; }
    if (type !== 'move' || !this.drag) return;
    const d = this.drag, dx = e.clientX - d.x, dy = e.clientY - d.y;
    d.x = e.clientX; d.y = e.clientY;
    if (s.stage === 'aim') {
      if (d.touch) { const k = this.mmPerPx() * 0.6; this.move(dx * k * this.screenRightSign(), -dy * k); }   // a bit slower than the finger, for precision
      else this.aimAt(e.clientX, e.clientY);
      return;
    }
    // After the stab: the first clear movement picks the direction (up/down = depth, sideways = turn / pull).
    if (!d.axis) { d.acc0 += Math.abs(dx) - Math.abs(dy); if (Math.abs(d.acc0) > 6) d.axis = d.acc0 > 0 ? 'x' : 'y'; else return; }
    if (d.axis === 'y' && s.stage === 'push') this.push(dy * 0.1);           // 10 px ≈ 1 mm
    if (d.axis === 'x') {
      if (s.stage === 'push') this.rotate(-dx * 0.7);                        // drag right = clockwise
      else if (s.stage === 'pull' && dx > 0) this.pull(dx / 140);
    }
  },

  aimAt(cx, cy) {
    const p = this.main.raySkin(cx, cy);
    if (p) { this.s.x = p.x; this.s.y = p.y; this.aimFeel(); }
  },

  // ---------------------------------------------------------------------------------------------
  // Every frame (called by main.js)
  // ---------------------------------------------------------------------------------------------
  update(dt) {
    if (!this.active || !this.knife) return;
    const s = this.s, k = this.keys;
    // Held arrows (keyboard or pad).
    if (s.stage === 'aim') {
      const v = this.MOVE_SPEED * dt, sr = this.screenRightSign();
      const mx = (k.has('ArrowRight') ? 1 : 0) - (k.has('ArrowLeft') ? 1 : 0);
      const my = (k.has('ArrowUp') ? 1 : 0) - (k.has('ArrowDown') ? 1 : 0);
      if (mx || my) this.move(mx * v * sr, my * v);
    } else if (s.stage === 'push') {
      if (k.has('ArrowDown')) this.push(this.PUSH_SPEED * dt);
      if (k.has('ArrowUp')) this.push(-this.PUSH_SPEED * dt);
      if (k.has('ArrowRight')) this.rotate(-this.ROT_SPEED * dt);
      if (k.has('ArrowLeft')) this.rotate(this.ROT_SPEED * dt);
    } else if (s.stage === 'pull') {
      if (k.has('ArrowRight')) this.pull(dt * 0.9);
    }

    this.placeKnife();
    this.instruments();
    if (this.warnUntil && performance.now() > this.warnUntil) { this.warnUntil = 0; document.getElementById('c-warn').hidden = true; }
  },

  // Place the scalpel, the dot and the slit (also used by the tube step, where the scalpel stays in).
  placeKnife() {
    const s = this.s;
    const skin = this.skinAt(), pullX = 5 * s.pulled;
    const z = s.stage === 'aim' ? skin + this.HOVER : skin - s.depth;
    this.knife.position.set(s.x + pullX, s.y, z);
    this.knife.rotation.set(0, 0, s.angle);
    const cut = this.main.state.cut;
    this.dot.visible = !cut && s.stage === 'aim';
    if (this.dot.visible) {
      const n = this.normal(s.x, s.y);
      this.dot.position.set(s.x, s.y, skin + 0.5);
      this.dot.lookAt(this.dot.position.clone().add(n));
    }
    this.slit.visible = !cut && s.stage !== 'aim';
    if (this.slit.visible) {
      // Transverse slit; it opens up VERTICALLY as the blade turns and as you pull.
      const open = 1 + 1.5 * Math.min(1, Math.abs(s.angle) / (Math.PI / 2)) + 4 * s.pulled;
      this.slit.position.set(s.x + 3.5 + pullX * 0.5, s.y, skin + 0.6);
      this.slit.scale.set(10 + pullX, open, 1);
    }
  },

  // Set up a correct, finished scalpel step (used when the tube step is opened directly).
  idealOpening() {
    this.reset();
    const s = this.s;
    Object.assign(s, { x: 0, y: 0, site: 'ctm', stabAt: { x: 0, y: 0 }, angle: -Math.PI / 2, pulled: 1, stage: 'done' });
    s.depth = this.skinAt() - this.membraneZ() + 4;
  },

  // Skin normal at (x, y), from the skin height function.
  normal(x, y) {
    const N = this.main.N, e = 0.5;
    const zx = (CRIC.skinZ(N, x + e, y) - CRIC.skinZ(N, x - e, y)) / (2 * e);
    const zy = (CRIC.skinZ(N, x, y + e) - CRIC.skinZ(N, x, y - e)) / (2 * e);
    return new THREE.Vector3(-zx, -zy, 1).normalize();
  },

  // ---------------------------------------------------------------------------------------------
  // Instruments: depth gauge + blade-direction dial (right side of the 3D view)
  // ---------------------------------------------------------------------------------------------
  instruments() {
    const s = this.s, $ = (id) => document.getElementById(id);
    const g = $('c-gauge');
    const show = s.stage !== 'aim';
    g.hidden = !show;
    if (!show) return;
    const skin = this.skinAt();
    const memb = skin - this.membraneZ();              // depth of the membrane under the skin here
    const back = skin - this.backWallZ();              // depth of the back wall
    const max = Math.max(back + 6, s.depth + 2);
    const pct = (v) => `${Math.min(100, (v / max) * 100).toFixed(1)}%`;
    const air = this.inAirway(), nearBack = this.onMembrane() && s.depth > back - 4;
    $('c-g-fill').style.height = pct(s.depth);
    $('c-g-fill').className = nearBack ? 'danger' : air ? 'ok' : this.barrier() && this.tipZ() <= this.barrier().z + 0.01 ? 'danger' : '';
    $('c-g-val').textContent = `${s.depth.toFixed(1)} mm`;
    // Membrane and back-wall marks only make sense when you are on the membrane.
    $('c-g-memb').style.top = pct(memb); $('c-g-memb').hidden = !this.onMembrane();
    $('c-g-back').style.top = pct(back); $('c-g-back').hidden = !this.onMembrane();
    $('c-g-state').textContent = nearBack ? 'Too deep!' : air ? 'In the airway' : this.onMembrane() ? 'Not through yet' : 'Wrong place';
    $('c-g-state').className = nearBack ? 'danger' : air ? 'ok' : '';
    // Dial: the red dot is the sharp edge. Seen from the front: right = toward you, down = feet.
    const a = s.angle, ex = 30 + 21 * Math.cos(a), ey = 30 - 21 * Math.sin(a), bx = 30 - 13 * Math.cos(a), by = 30 + 13 * Math.sin(a);
    $('c-d-blade').setAttribute('x1', bx.toFixed(1)); $('c-d-blade').setAttribute('y1', by.toFixed(1));
    $('c-d-blade').setAttribute('x2', ex.toFixed(1)); $('c-d-blade').setAttribute('y2', ey.toFixed(1));
    $('c-d-edge').setAttribute('cx', ex.toFixed(1)); $('c-d-edge').setAttribute('cy', ey.toFixed(1));
    const deg = Math.round(-a * 180 / Math.PI);
    $('c-d-val').textContent = deg === 0 ? 'edge → you' : deg > 0 ? `${deg}° clockwise` : `${-deg}° anticlockwise`;
  },

  clearWarn() { this.warnUntil = 0; document.getElementById('c-warn').hidden = true; },

  // Big red warning on the 3D view for a few seconds.
  warn(text) {
    const w = document.getElementById('c-warn');
    w.textContent = text; w.hidden = false;
    this.warnUntil = performance.now() + 2600;
  },

  // ---------------------------------------------------------------------------------------------
  // End of the step
  // ---------------------------------------------------------------------------------------------
  finish() {
    const s = this.s, N = this.main.N;
    s.stage = 'done';
    this.keys.clear();
    const j = CRIC.judgeSite(N, s.stabAt.x, s.stabAt.y);
    const checks = [];
    let score = 100;
    const add = (ok, text, minus = 0) => { checks.push({ ok, text }); if (!ok) score -= minus; };
    add(j.inCtm, j.inCtm ? 'Final incision on the cricothyroid membrane' : 'Final incision not on the membrane', 30);
    const central = Math.abs(s.stabAt.x) < 4;
    add(central, central ? 'In the midline' : `Off the midline by ${Math.abs(s.stabAt.x).toFixed(0)} mm (cricothyroid muscle, bleeding)`, 15);
    for (const e of s.errors.values()) add(false, e.text, e.minus);
    if (!s.errors.size) add(true, 'No wrong structures hit, back wall safe');
    add(s.rotErrors === 0, s.rotErrors === 0 ? 'Turned the blade the right way (clockwise, edge to the feet)' : `Turned the blade the wrong way ${s.rotErrors}×`, 15);
    add(true, 'Widened the opening with traction toward you');
    if (N.tissue > 15 && !N.wound) checks.push({ ok: null, text: 'Impalpable membrane: DAS advises a vertical midline incision + finger dissection first (button in step 1).' });
    score = Math.max(0, score);
    this.say('Opening ready ✔', 'Ready for the bougie (step 3).', true);
    this.showResult(score >= 70, `Scalpel step done — ${score}/100`, 'Keep the scalpel here, under traction: the bougie slides down the side of the blade into the trachea (step C3).', checks);
    if (!this.main.state.cut) { this.main.state.cut = true; this.main.applyLook(); }
    this.main.setView('side');
    this.render();
    CRIC.Cico && CRIC.Cico.stepDone('scalpel', score, checks);
  },

  showResult(good, title, text, checks) {
    const $ = (id) => document.getElementById(id);
    $('c-cut-result').hidden = false;
    $('c-cut-result').className = 'c-card ' + (good ? 'good' : 'bad');
    $('c-cut-res-title').textContent = (good ? '✔ ' : '✘ ') + title;
    $('c-cut-res-text').innerHTML = text + '<ul class="c-checks">' + checks.map((c) =>
      `<li class="${c.ok === null ? 'note' : c.ok ? 'ok' : 'bad'}">${c.text}</li>`).join('') + '</ul>';
    document.body.classList.remove('panel-min');
    $('c-cut-result').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  },

  // A short green flash of the "You feel" box at the pop.
  flash() { const f = document.getElementById('c-feel'); f.classList.remove('flash'); void f.offsetWidth; f.classList.add('flash'); },

  say(name, text, ok = false) {
    if (!this.active) return;
    const $ = (id) => document.getElementById(id);
    $('c-feel-name').textContent = name;
    $('c-feel-text').textContent = text;
    $('c-feel').className = 'c-feel' + (ok ? ' ok' : '') + ($('c-feel').classList.contains('flash') ? ' flash' : '');
  },

  // Big hint bar on the 3D view: which keys / gestures work right now.
  hud(html) { const h = document.getElementById('c-hud'); h.innerHTML = html; h.hidden = !html; },

  render() {
    const s = this.s, $ = (id) => document.getElementById(id);
    if (!$('c-cut-steps')) return;
    const air = this.inAirway();
    const done = [s.stage !== 'aim', air || s.stage === 'pull' || s.stage === 'done', s.stage === 'pull' || s.stage === 'done', s.stage === 'done'];
    const now = done.indexOf(false);
    $('c-cut-steps').innerHTML = this.STEPS.map((t, i) => `<li class="${done[i] ? 'done' : ''}${i === now ? ' now' : ''}">${t}</li>`).join('');
    $('c-depth').innerHTML = s.stage === 'aim' ? '' : `Blade depth: <b>${s.depth.toFixed(0)} mm</b> under the skin`;
    $('c-stab').hidden = s.stage !== 'aim';
    $('c-cut-restart').hidden = s.stage === 'aim' || s.stage === 'done';
    $('c-pad').hidden = !this.active || s.stage === 'done';
    $('c-pad-stab').style.visibility = s.stage === 'aim' ? 'visible' : 'hidden';
    const K = (k) => `<kbd>${k}</kbd>`;
    if (!this.active) return this.hud('');
    this.hud({
      aim: `${K('←')}${K('→')}${K('↑')}${K('↓')} move the scalpel &nbsp;·&nbsp; ${K('Space')} stab here<span>Or the arrow pad · or drag on the neck (double-tap = stab)</span>`,
      push: air ? `Hold ${K('→')} turn the blade CLOCKWISE (sharp edge to the feet) &nbsp;·&nbsp; ${K('↑')} pull back<span>Or the arrow pad · or drag right on the neck</span>`
        : `Hold ${K('↓')} push deeper &nbsp;·&nbsp; ${K('↑')} pull back<span>Watch the depth gauge · or the arrow pad · or drag down on the neck</span>`,
      pull: `Hold ${K('→')} pull toward you to widen the opening<span>Or the arrow pad · or drag right on the neck</span>`,
      done: '',
    }[s.stage]);
  },
};

function V3(x, y, z) { return new THREE.Vector3(x, y, z); }
