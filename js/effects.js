// effects.js — blood and secretions on the scope lens, and suction.
//
// Active in the "Blood in the airway" and "Thick secretions" scenarios, and where a scenario sets c.fluid
// (R3b: saliva in epiglottitis; pus only below the ring in bacterial tracheitis — c.fluidWhere, c.dripEvery).
//   - The lens gets smeared when the tip touches the wall, and now and then by a drip.
//   - A smeared lens = blurred, coloured view (drawn as a see-through layer on top of the 3D view).
//   - Holding SUCTION (S key, or the Suction button on touch screens) clears it.
//   - Blood also tints the distance dark red ("fog"), as blood absorbs the light; suction
//     clears that for a while too.
//   - Suction always shows that it is working (in every case), like the real button.
//   R3b batch 2: bleeding / secretion rate per case (c.dripEvery, c.fogReturn, c.smearMul, c.suctionMul);
//   thick mucus can BLOCK the suction channel (c.clogs) → saline FLUSH (W key / button) unblocks it and thins
//   the mucus for 20 s; awake: a drip onto unnumbed cords makes the patient cough (c.dripCough).

window.FOB = window.FOB || {};

FOB.Effects = {
  fluid: null,
  level: 0,          // 0 = clean lens … 1 = fully smeared
  nextDrip: 0,       // seconds until the next drip lands on the lens
  fogClear: 0,       // 0 … 1: how much blood suction has cleared from the view ahead

  // Tunable numbers (ASSUMPTIONS — game feel, not physiology).
  SMEAR_PER_SEC_ON_WALL: 0.8,
  DRIP_AMOUNT: 0.25,
  DRIP_EVERY: [5, 12],      // seconds, random between
  SUCTION_PER_SEC: 0.9,
  FOG_CLEAR_PER_SEC: 0.6,   // suction clears the blood haze ahead…
  FOG_RETURN_PER_SEC: 0.08, // …which slowly comes back
  THIN_FOR: 20,             // s a saline flush keeps the mucus thin

  init() {
    this.lens = document.getElementById('lens');
    this.blur = document.getElementById('lens-blur');
    this.suctionEl = document.getElementById('suction-ind');
    this.canvas = this.lens;
    window.addEventListener('resize', () => this.drawSmear());
  },

  setCase(c, scene) {
    this.c = c;
    this.scene = scene;
    this.base();
    this.smearMul = c.smearMul || 1;
    this.suctionMul = c.suctionMul || 1;
    this.restart();
    this.level = 0;
    this.fogClear = 0;
    this.scheduleDrip();
    this.drawSmear();
    this.render(false);
  },

  // The case's own fluid (c.fluid), drip rate and haze — also what restart() goes back to after start().
  base() {
    const c = this.c;
    this.fluid = c.fluid;
    this.kind = c.fluid;   // what is on the lens: 'blood' / 'secretions' / 'pus' / 'mucus'
    this.dripEvery = c.dripEvery || this.DRIP_EVERY;
    this.fogReturn = c.fogReturn || this.FOG_RETURN_PER_SEC;
    this.setFog(c.fluid);
    this.started = false;
  },

  setFog(kind) {
    const c = this.c, scene = this.scene;
    if (!scene) return;
    if (kind === 'blood') scene.fog = new THREE.Fog(0x2a0302, 25 * c.k, 140 * c.k);
    else if (kind === 'secretions' && c.fluidMild) scene.fog = null;   // R4a: a little saliva (no drying agent) — lens only
    else if (kind === 'secretions' || kind === 'pus') scene.fog = new THREE.Fog(kind === 'pus' ? 0x2a2410 : 0x1a1712, 35 * c.k, 180 * c.k);
    else scene.fog = null;
    this.fog = scene.fog;
    this.fogBase = scene.fog ? [scene.fog.near, scene.fog.far] : null;
  },

  // R3b batch 3b: a fluid that STARTS during the case — a friable tumour that was touched starts to bleed, an
  // abscess that ruptured keeps draining pus. opts: { where: region starts, dripEvery: [a, b], fogReturn }.
  start(kind, opts = {}) {
    this.fluid = kind;
    this.where = opts.where || null;
    this.dripEvery = opts.dripEvery || this.DRIP_EVERY;
    this.fogReturn = opts.fogReturn || this.FOG_RETURN_PER_SEC;
    this.setFog(kind);
    this.fogClear = 0;
    this.started = true;
    this.scheduleDrip();
    document.body.classList.add('fluid');
  },

  // Start / reset of a case: clean lens, channel open, fluid back where it started.
  restart() {
    const c = this.c || {};
    if (this.started) { this.base(); document.body.classList.toggle('fluid', !!c.fluid); }   // undo start()
    this.level = 0; this.fogClear = 0;
    this.where = c.fluidWhere || null;      // region starts where the fluid is (null = everywhere)
    this.suctioning = false;
    this.time = 0; this.lastFlush = -99; this.flushes = 0;
    this.clogged = false; this.clogWork = 0; this.clogs = 0;
    this.clogAt = c.clogs ? 2.5 + Math.random() * 2.5 : Infinity;   // s of suction in thick mucus until it blocks
    this.scheduleDrip();
  },

  // Saline flush down the working channel (secretions cases): unblocks the channel, thins the mucus.
  flush(scope) {
    const c = this.c;
    if (!c || !c.flush) return;
    this.flushes++;
    this.lastFlush = this.time;
    const was = this.clogged;
    this.clogged = false; this.clogWork = 0;
    this.clogAt = c.clogs ? 3 + Math.random() * 3 : Infinity;
    this.level = Math.max(0, this.level - 0.3);
    if (FOB.Session.started && !FOB.Session.done) FOB.Session.time += 3;
    FX.spray && FX.spray();
    FOB.Awake.say(was ? 'Saline flushed — the channel is open again. Suction now.' : 'Saline 5 mL flushed — the mucus is thinner for a while. Suction now.', 'ok');
    if (scope) this.dripCough(scope);
  },

  // Awake: fluid running onto the unnumbed larynx / cords → cough (child with a cold: maybe laryngospasm).
  dripCough(scope) {
    const A = FOB.Awake;
    if (!this.c || !this.c.dripCough || !A.active || A.cooldown > 0) return;
    const z = A.zoneOf(scope.location);
    if (z && (z.zone === 'larynx' || z.zone === 'glottis') && !A.isNumb(z.zone)) A.reflex('cough', z.zone);
  },

  scheduleDrip() {
    const [a, b] = this.dripEvery || this.DRIP_EVERY;
    this.nextDrip = a + Math.random() * (b - a);
  },

  // Called every frame.
  update(dt, scope, suction) {
    if (!this.fluid && this.level <= 0) { this.render(suction); return; }
    const before = this.level;
    this.suctioning = !!suction;
    this.time += dt;
    const thin = this.time - this.lastFlush < this.THIN_FOR;
    const loc = scope.location || '';
    const inside = scope.insertionDepth !== null && (!this.where || this.where.some((r) => loc.startsWith(r)));
    if (inside && scope.wallContact && this.fluid) this.level += this.SMEAR_PER_SEC_ON_WALL * this.smearMul * dt;
    if (inside && this.fluid) {
      this.nextDrip -= dt * (thin ? 0.5 : 1);
      if (this.nextDrip <= 0) { this.level += this.DRIP_AMOUNT; this.scheduleDrip(); this.dripCough(scope); }
    }
    // Thick mucus blocks the channel after a few seconds of suction (cases with c.clogs).
    if (suction && !this.clogged && inside && !thin && this.fluid === 'secretions') {
      this.clogWork += dt;
      if (this.clogWork >= this.clogAt) {
        this.clogged = true; this.clogs++;
        FOB.Awake.say('Suction has stopped working — the channel is BLOCKED with thick mucus. Flush saline (W)', 'warn');
      }
    }
    const sucks = suction && !this.clogged;
    if (sucks) this.level -= this.SUCTION_PER_SEC * this.suctionMul * (thin ? 1.5 : 1) * dt;
    this.level = Math.max(0, Math.min(1, this.level));
    this.fogClear += (sucks ? this.FOG_CLEAR_PER_SEC * this.suctionMul : -this.fogReturn) * dt;
    this.fogClear = Math.max(0, Math.min(1, this.fogClear));
    if (this.fog) { // cleared haze = the fog starts further away
      const f = 1 + 3 * this.fogClear;
      this.fog.near = this.fogBase[0] * f;
      this.fog.far = this.fogBase[1] * f;
    }
    if (before < 0.03 && this.level >= 0.03) this.drawSmear(); // a fresh smear looks different
    this.render(suction);
  },

  render(suction) {
    const l = this.level;
    this.lens.style.opacity = Math.min(1, l * 1.3).toFixed(3);
    const px = (l * 7).toFixed(1);
    this.blur.style.backdropFilter = this.blur.style.webkitBackdropFilter = l > 0.01 ? `blur(${px}px)` : 'none';
    this.suctionEl.style.display = suction ? 'block' : 'none';
    if (suction) this.suctionEl.textContent = this.clogged ? 'Suction — channel BLOCKED (flush saline: W)' : this.fluid
      ? (l > 0.01 ? 'Suction — clearing the lens…' : 'Suction…')
      : (l > 0.01 ? 'Suction — clearing the lens…' : 'Suction… (nothing to clear)');
  },

  // Something lands on the lens: mucus when the awake patient coughs, or blood ('blood')
  // from a mucosal injury (contact.js).
  splash(amount, kind) {
    const k = kind || this.fluid || 'mucus';
    if (this.level < 0.03 || k !== this.kind) { this.kind = k; this.level += 0.001; this.drawSmear(); }
    this.level = Math.min(1, this.level + amount);
  },

  // Draw a random pattern of smears on the lens layer.
  drawSmear() {
    const cv = this.canvas;
    if (!cv) return;
    const w = (cv.width = Math.round(window.innerWidth / 2));
    const h = (cv.height = Math.round(window.innerHeight / 2));
    const g = cv.getContext('2d');
    g.clearRect(0, 0, w, h);
    const blood = (this.kind || this.fluid) === 'blood'; // otherwise mucus (secretions, or a cough)
    const base = blood ? [110, 8, 6] : (this.kind || this.fluid) === 'pus' ? [222, 200, 120] : [235, 230, 205];
    // A soft overall film, then blobs.
    g.fillStyle = `rgba(${base.join(',')},${blood ? 0.35 : 0.25})`;
    g.fillRect(0, 0, w, h);
    for (let n = 0; n < 22; n++) {
      const x = Math.random() * w, y = Math.random() * h, r = (0.08 + Math.random() * 0.25) * Math.min(w, h);
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, `rgba(${base.join(',')},${blood ? 0.85 : 0.6})`);
      grad.addColorStop(0.7, `rgba(${base.join(',')},${blood ? 0.45 : 0.3})`);
      grad.addColorStop(1, `rgba(${base.join(',')},0)`);
      g.fillStyle = grad;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    if (!blood) {
      // Bubbles in the mucus.
      g.strokeStyle = 'rgba(255,255,255,0.5)';
      for (let n = 0; n < 40; n++) {
        g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 2 + Math.random() * 6, 0, Math.PI * 2); g.stroke();
      }
    }
  },
};
