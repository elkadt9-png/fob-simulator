// awake.js — the AWAKE patient (chosen in the menu: Patient state → Awake).
//
//   Breathing  — the vocal cords open on inspiration and partly close on expiration.
//   Reflexes   — touching sensitive areas that are not yet numb causes:
//                  nose:                    the patient winces (view jolts a little)
//                  soft palate / pharynx:   GAG
//                  epiglottis / larynx:     COUGH
//                  cords, subglottis, trachea, carina: COUGH (also just from passing the cords)
//                A cough shakes the view, snaps the cords shut for a moment and sprays the lens.
//   R3 (scenarios set c.physio): STRESS — a frightened patient moves the head now and then;
//                STRIDOR — a harsh noise on each breath in when the airway is narrow;
//                LARYNGOSPASM — touching unnumbed larynx / cords clamps the cords shut for seconds
//                (6–12 s real-life, 4 s learning; lidocaine on the cords shortens it). SpO2: monitor.js.
//   Spray-as-you-go — A key (or the Spray button) squirts lidocaine through the working channel.
//                It numbs the area the tip is in AND the next area ahead, after a short wait.
//                The readout keeps the total dose against a maximum.
//
// Every number below is an ASSUMPTION (game feel / first guess) — see CLAUDE.md.

window.FOB = window.FOB || {};

FOB.Awake = {
  BREATHS_PER_MIN: 15,
  EXPIRATION_CLOSURE: 0.4,   // how far the cords close on expiration (0 = not at all, 1 = shut)
  COUGH_COOLDOWN: 2.5,       // s between reflexes, so pressing on the wall isn't a cough every frame
  NUMB_DELAY: 4,             // s after spraying before the area is numb
  SPRAY_MG: 20,              // mg lidocaine per spray (1 mL of 2 %)
  MAX_MG_PER_KG: 9,          // maximum topical lidocaine (mg/kg lean body weight)
  WEIGHT_KG: { adult: 70, child: 12 },

  // Which sensitive zone each region belongs to (region names from anatomy.js; matched by start).
  ZONES: [
    { zone: 'nose',    starts: ['Nostril', 'Nasal', 'Choana'],                         reflex: 'wince' },
    { zone: 'pharynx', starts: ['Soft palate', 'Nasopharynx', 'Oropharynx'],           reflex: 'gag' },
    { zone: 'larynx',  starts: ['Epiglottis', 'Laryngeal', 'False vocal'],             reflex: 'cough' },
    { zone: 'glottis', starts: ['Vocal cords', 'Subglottis'],                          reflex: 'cough' },
    { zone: 'trachea', starts: ['Trachea', 'Carina', 'Right main', 'Left main'],       reflex: 'cough' },
  ],
  ORDER: ['nose', 'pharynx', 'larynx', 'glottis', 'trachea'],

  active: false,

  init() {
    this.msgEl = document.getElementById('event-msg');
    this.mistEl = document.getElementById('spray-mist');
  },

  setCase(c, airway) {
    this.active = !!c.awake;
    this.airway = airway;
    this.time = 0;
    this.cooldown = 0;
    this.shake = 0;            // 0 … 1, how hard the view is shaking right now
    this.closure = 0;          // extra cord closure from a cough (0 … 1)
    this.numb = {};            // zone → seconds until numb (0 = numb now)
    this.mg = 0;
    this.coughs = 0;
    this.gags = 0;
    this.maxMg = this.MAX_MG_PER_KG * (this.WEIGHT_KG[c.age] || 70);
    this.lastZone = null;
    this.msgTime = 0;
    this.c = c;
    this.spasm = 0;            // s of laryngospasm left
    this.spasms = 0;
    this.nextMove = 6;         // s until the anxious patient moves again
    this.lastPhase = 0;
    // R4a: the preparation (prep.js) — zones already numb, partly numb zones, lidocaine already used, sedation.
    const pr = c.prep;
    this.partial = {};         // zone → numbness 0 … 0.8 (a touch sets off the reflex with chance 1 − numbness)
    this.reflexMul = pr ? pr.reflex : 1;
    this.tolerated = 0;
    if (pr) {
      this.mg = pr.mg;
      for (const z in pr.numb) {
        if (pr.numb[z] >= FOB.Prep.NUMB_AT) this.numb[z] = 0;
        else this.partial[z] = pr.numb[z];
      }
    }
    if (this.msgEl) this.msgEl.style.opacity = 0;
    document.body.classList.toggle('awake', this.active);
  },

  zoneOf(region) {
    if (!region) return null;
    const z = this.ZONES.find((z) => z.starts.some((s) => region.startsWith(s)));
    return z || null;
  },

  isNumb(zone) { return this.numb[zone] !== undefined && this.numb[zone] <= 0; },

  // R4a: chance that a touch in an unnumbed zone sets off the reflex (1 without any preparation).
  reflexChance(zone) { return (1 - (this.partial[zone] || 0)) * (this.reflexMul ?? 1); },

  // Lidocaine spray: numbs this zone and the next one ahead.
  spray(scope) {
    if (!this.active) return;
    this.mg += this.SPRAY_MG;
    FX.spray();
    const z = this.zoneOf(scope.location);
    if (this.mistEl) { this.mistEl.classList.remove('puff'); void this.mistEl.offsetWidth; this.mistEl.classList.add('puff'); }
    if (!z || scope.insertionDepth === null) { this.say('Spray — but the tip is outside the patient', 'info'); return; }
    const i = this.ORDER.indexOf(z.zone);
    for (const zone of [this.ORDER[i], this.ORDER[i + 1]]) {
      // (an area already partly numb from the preparation goes numb twice as fast)
      if (zone && !this.isNumb(zone)) this.numb[zone] = Math.min(this.numb[zone] ?? Infinity, this.NUMB_DELAY * (this.partial[zone] >= 0.25 ? 0.5 : 1));
    }
    if (this.spasm > 0 && (z.zone === 'larynx' || z.zone === 'glottis')) { this.spasm = Math.min(this.spasm, 2); this.say('Lidocaine on the cords — the spasm is easing', 'ok'); return; }
    if (this.mg > this.maxMg) this.say(`Lidocaine ${this.mg} mg — above the maximum (${this.maxMg} mg)!`, 'warn');
    else this.say(`Lidocaine sprayed (${this.mg} mg) — wait a few seconds`, 'info');
  },

  // Called every frame.
  update(dt, scope) {
    if (!this.active) return;
    this.time += dt;
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.shake = Math.max(0, this.shake - dt * 1.4);
    this.closure = Math.max(0, this.closure - dt * 1.6);
    for (const zone in this.numb) {
      if (this.numb[zone] > 0) {
        this.numb[zone] -= dt;
        if (this.numb[zone] <= 0) this.say(`${this.zoneName(zone)} numb`, 'ok');
      }
    }

    // Reflexes.
    // Touching the epiglottis itself counts as the larynx (cough), wherever the tip is.
    const z = scope.wallContact && scope.contactWith === 'epiglottis'
      ? this.ZONES.find((q) => q.zone === 'larynx') : this.zoneOf(scope.location);
    const inside = scope.insertionDepth !== null;
    if (inside && z && !this.isNumb(z.zone) && this.cooldown <= 0) {
      const passedCords = (z.zone === 'glottis' || z.zone === 'trachea') && this.lastZone !== z.zone;
      if (scope.wallContact || passedCords) {
        // R4a: partly numb (preparation) or sedated — the touch may be tolerated.
        if (Math.random() < this.reflexChance(z.zone)) this.reflex(z.reflex, z.zone);
        else {
          this.cooldown = 1.5; this.tolerated++;
          this.shake = Math.max(this.shake, 0.12);
          if (this.tolerated === 1) this.say('The patient flinches but tolerates it — partly numb. Spraying here (A) would finish the job', 'info');
        }
      }
    }
    this.lastZone = z ? z.zone : null;
    // R3b: suction in an irritable, unnumbed larynx (epiglottitis) sets off the reflex too.
    const ph0 = this.c.physio || {};
    if (ph0.suctionIrritates && FOB.Effects.suctioning && inside && z && z.zone !== 'nose' && !this.isNumb(z.zone) && this.cooldown <= 0) {
      this.reflex(z.reflex, z.zone);
    }

    // R3: laryngospasm holds the cords shut; an anxious patient moves now and then.
    const ph = this.c.physio || {};
    if (this.spasm > 0) {
      this.spasm -= dt; this.closure = 1;
      if (this.spasm <= 0) this.say('Laryngospasm breaking — the cords open again', 'ok');
    }
    if (ph.stress > 0 && inside) {
      this.nextMove -= dt;
      if (this.nextMove <= 0) {
        this.nextMove = (3 + Math.random() * 5) / ph.stress;
        this.shake = Math.max(this.shake, 0.25 + 0.25 * ph.stress);
        if (Math.random() < 0.35 && this.cooldown <= 0) this.say(['Patient: "I can’t breathe!" — moves the head', 'Patient anxious, turning the head — reassure, keep going', 'Patient tries to sit up — hold the scope steady'][Math.floor(Math.random() * 3)], 'info');
      }
    }

    // Breathing: inspiration (cords open) then expiration (cords partly close).
    const phase = (this.time * this.BREATHS_PER_MIN / 60) % 1;      // 0 … 1 per breath
    const exp = 0.5 - 0.5 * Math.cos(phase * 2 * Math.PI);           // 0 open … 1 most closed
    const cords = Math.min(1, exp * this.EXPIRATION_CLOSURE + this.closure);
    if (this.airway.setCords) this.airway.setCords(cords);
    // Stridor at the start of each breath in, when the airway is narrow (or in spasm: a crowing noise).
    if (phase < this.lastPhase && (ph.obstruction >= 0.2 || this.spasm > 0) && FX.stridor) FX.stridor(this.spasm > 0 ? 1 : Math.min(1, ph.obstruction * 2));
    this.lastPhase = phase;
  },

  reflex(kind, zone) {
    this.cooldown = this.COUGH_COOLDOWN;
    const ph = (this.c && this.c.physio) || {};
    if (kind === 'cough' && ph.spasm && (zone === 'larynx' || zone === 'glottis') && this.spasm <= 0) {
      this.spasms++;
      this.spasm = this.c.level === 'learn' ? 4 : 6 + Math.random() * 6;   // s
      this.closure = 1; this.shake = 1;
      FX.cough();
      this.say('LARYNGOSPASM — cords clamped shut, SpO₂ will fall. Spray lidocaine on the cords (A) and wait', 'warn');
      return;
    }
    if (kind === 'cough') {
      this.coughs++;
      this.shake = 1;
      this.closure = 1;                    // cords snap shut
      FOB.Effects.splash(0.3);             // secretions on the lens
      FX.cough();
      this.say('Patient COUGHS — spray lidocaine (A) before going further', 'warn');
    } else if (kind === 'gag') {
      this.gags++;
      this.shake = 0.8;
      FOB.Effects.splash(0.15);
      FX.gag();
      this.say('Patient GAGS — numb the pharynx (A)', 'warn');
    } else {
      this.shake = 0.35;
      this.say('Patient winces — the nose is not numb yet (A)', 'warn');
    }
  },

  zoneName(zone) {
    return { nose: 'Nose', pharynx: 'Pharynx', larynx: 'Larynx', glottis: 'Vocal cords', trachea: 'Trachea' }[zone];
  },

  say(text, kind) {
    if (!this.msgEl) return;
    this.msgEl.textContent = text;
    this.msgEl.className = kind;
    this.msgEl.style.opacity = 1;
    clearTimeout(this.msgTimer);
    this.msgTimer = setTimeout(() => { this.msgEl.style.opacity = 0; }, 2600);
  },

  // Shake the camera a little after the scope has placed it (cough / gag).
  applyShake(camera) {
    if (!this.active || this.shake <= 0) return;
    const s = this.shake * this.shake;
    const t = this.time * 40;
    camera.rotateX(Math.sin(t * 1.3) * 0.05 * s);
    camera.rotateY(Math.sin(t * 1.7 + 1) * 0.05 * s);
    camera.translateX(Math.sin(t * 2.1) * 1.2 * s);
    camera.translateY(Math.sin(t * 1.9 + 2) * 1.2 * s);
  },

  // Readout line.
  status() {
    const numb = this.ORDER.filter((z) => this.isNumb(z)).map((z) => this.zoneName(z));
    return {
      lido: `${this.mg} mg (max ${this.maxMg})`,
      numb: numb.length ? numb.join(', ') : 'nothing yet',
      reflexes: `${this.coughs} cough${this.coughs === 1 ? '' : 's'}, ${this.gags} gag${this.gags === 1 ? '' : 's'}`,
      over: this.mg > this.maxMg,
    };
  },
};
