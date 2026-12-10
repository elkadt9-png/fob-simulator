// contact.js — what happens when the scope tip runs into the wall or the epiglottis (step 4).
//
//   RED-OUT    — pushing the lens against the mucosa turns the picture into a blurry red/orange
//                glow, as on a real scope. It clears as soon as you stop pushing or withdraw.
//   AMBER RIM  — the edge of the round picture glows amber while you push against something.
//   MESSAGE    — "Tip against the wall — withdraw a little" (or "…the epiglottis…").
//   TRAUMA     — keep pushing in one place and the mucosa is injured: it bleeds onto the lens
//                (sooner in the nose — turbinates bleed easily). Counted for the end screen.
//   COUNT      — the readout shows how many times the wall was hit and how many injuries.
//   Phones     — a short buzz on contact (Android only; iPhones don't allow web pages to vibrate).
//   SOUND      — a soft thud on contact; a wet squish when the mucosa bleeds (fx.js; 🔔 button or V to mute).
//
// It only reads the scope's "pressure" (0 = free / gliding along, 1 = pushing straight into it).
// Every number is in FOB.config.contact (config.js) and is an ASSUMPTION — see CLAUDE.md.

window.FOB = window.FOB || {};

FOB.Contact = {
  init(cfg) {
    this.cfg = cfg;
    this.rimEl = document.getElementById('contact-rim');
    this.reset(null);
  },

  // New case or Reset.
  reset(c) {
    this.kase = c || this.kase;
    this.redout = 0;        // 0 … 1, how red-out the picture is
    this.rim = 0;           // 0 … 1, amber rim glow
    this.push = 0;          // pushing built up at the current spot (→ trauma)
    this.touching = false;  // inside a contact "event" right now
    this.freeTime = 1;      // seconds since the last real push (to separate contact events)
    this.cooldown = 0;      // seconds before another injury can happen
    this.msgCooldown = 0;
    this.contacts = 0;      // number of contact events
    this.injuries = 0;      // number of mucosal injuries (bleeds)
    this.render();
  },

  update(dt, scope) {
    const C = this.cfg;
    const p = scope.insertionDepth === null ? 0 : scope.pressure;   // outside the patient: ignore
    const pushing = p > C.pushThreshold;
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.msgCooldown = Math.max(0, this.msgCooldown - dt);

    // A new contact event: a real push after a moment of moving freely.
    if (pushing) {
      if (!this.touching && this.freeTime > 0.3) {
        this.contacts++;
        FX.bump(p);                                                 // thud + short buzz (fx.js)
        if (this.msgCooldown <= 0 && !FOB.Awake.active) {          // awake: the patient's reaction says it
          FOB.Awake.say(scope.contactWith === 'epiglottis'
            ? 'Tip against the epiglottis — withdraw a little and go underneath it'
            : 'Tip against the wall — withdraw a little and re-centre', 'info');
          this.msgCooldown = 4;
        }
      }
      this.touching = true;
      this.freeTime = 0;
    } else {
      this.freeTime += dt;
      if (this.freeTime > 0.3) this.touching = false;
    }

    // Red-out builds while pushing, clears when you stop.
    const target = pushing ? Math.min(1, 0.35 + p) : 0;
    const rate = target > this.redout ? C.redoutBuild : C.redoutClear;
    this.redout += Math.sign(target - this.redout) * Math.min(Math.abs(target - this.redout), rate * dt);
    this.rim += ((pushing ? 0.5 + 0.5 * p : 0) - this.rim) * Math.min(1, dt * 10);

    // Trauma: keep pushing hard in one place → it bleeds. The nose bleeds sooner.
    if (pushing) this.push += p * dt; else this.push = Math.max(0, this.push - dt * 0.7);
    const nose = /^(Nostril|Nasal|Choana)/.test(scope.location || '');
    // R3b batch 3: friable tissue (c.friable, e.g. a big adenoid) bleeds after a much shorter push.
    const fr = this.kase && this.kase.friable, friable = !!(fr && fr.re.test(scope.location || ''));
    const limit = friable ? fr.seconds : nose ? C.traumaSecondsNose : C.traumaSeconds;
    if (this.push > limit && this.cooldown <= 0) {
      this.injuries++;
      this.push = 0;
      this.cooldown = 3;
      FOB.Effects.splash(C.bleedAmount, 'blood');
      FX.squish();
      FOB.Awake.say(friable ? fr.msg : nose
        ? 'Nosebleed — the turbinate was injured. Steer away from the walls.'
        : 'Mucosal injury — bleeding. Don’t push against the wall.', 'warn');
      this.msgCooldown = 4;
    }
    this.render();
  },

  render() {
    if (FOB.ScopeView.material) FOB.ScopeView.material.uniforms.redout.value = this.redout;
    if (this.rimEl) this.rimEl.style.opacity = this.rim.toFixed(3);
  },

  // Readout line.
  status() {
    return `${this.contacts} hit${this.contacts === 1 ? '' : 's'}` +
      (this.injuries ? `, ${this.injuries} injur${this.injuries === 1 ? 'y' : 'ies'}` : '');
  },
};
