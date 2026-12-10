// jaw.js — R3b batch 3a: things the PATIENT'S SOFT TISSUE does, and the assistant's JAW THRUST.
//
//   1. COLLAPSIBLE PHARYNX (c.collapse): obese / big-tonsil patients. Asleep, the pharynx falls
//      in to a slit (the scope can't get through). Awake (obese), the walls suck in on every breath in.
//   2. JAW THRUST (J key / 🫲 button): the assistant lifts the mandible. It opens the collapsed pharynx
//      (by c.jawEffect, default 0.65 = most of the way) and lifts a floppy epiglottis off the posterior
//      wall (c.epiSpineLifted). Toggle: on until pressed again. It also helps the mask (c.jawMask).
//      It does nothing where the tissue is stiff (post-radiation: c.jawEffect = 0).
//   3. THE OESOPHAGUS (airway.js builds it in every case): behind the larynx. A scope pointing
//      down (not enough tip-up flex) slides into it. Message the first time each entry; counted
//      for the score (session.js) — "no rings, no carina".
//
// ASSUMPTIONS (for the clinician to check): jaw thrust takes ~0.6 s to apply; awake obese walls
// collapse ~45 % of the way at the peak of each breath in; jaw thrust in an awake patient is
// uncomfortable (a wince the first time).

window.FOB = window.FOB || {};

FOB.Jaw = {
  RAMP: 0.6,           // s for the jaw thrust to take full effect / let go

  init() {
    this.btn = document.getElementById('jaw-btn');
    this.tBtn = document.getElementById('t-jaw');
    this.on = false;
    this.amount = 0;
  },

  setCase(c, airway) {
    this.c = c;
    this.airway = airway;
    // The jaw thrust button only where it matters (a collapsible pharynx or a floppy epiglottis),
    // but also post-radiation (where learning that it does NOT help is the point).
    this.useful = !!(c.collapse || c.epiSpineLifted || c.jawEffect === 0);
    document.body.classList.toggle('jaw', this.useful);
    this.reset();
  },

  reset() {
    this.on = false;
    this.amount = 0;
    this.collapse = 0;
    this.lifted = false;
    this.inOeso = false;
    this.oesoEntries = 0;
    this.winced = false;
    this.hinted = 0;          // seconds pushing against a collapsed pharynx (→ a hint once)
    this.hintGiven = false;
    if (this.airway) {
      if (this.airway.setPharynx) this.airway.setPharynx(this.baseCollapse(0));
      if (this.airway.liftEpiglottis) this.airway.liftEpiglottis(false);
    }
    this.paint();
  },

  // Assistant: jaw thrust on / off.
  toggle() {
    if (!this.c || !this.useful) return;
    this.on = !this.on;
    this.paint();
    const eff = this.c.jawEffect ?? 0.65;
    if (!this.on) { FOB.Awake.say('Jaw thrust released', 'info'); return; }
    if (eff === 0) FOB.Awake.say('Jaw thrust — the neck is stiff and woody: nothing moves', 'info');
    else if (this.c.awake && !this.winced) {
      this.winced = true;
      FOB.Awake.say('Assistant lifts the jaw — the patient winces but the pharynx opens', 'info');
    } else FOB.Awake.say('Assistant: jaw thrust — the tongue and epiglottis lift forward', 'ok');
  },

  // How collapsed the pharynx wants to be right now, before the jaw thrust (0 open … 1 shut).
  baseCollapse(time) {
    const cl = this.c && this.c.collapse;
    if (!cl) return 0;
    if (!this.c.awake) return cl.asleep ?? 1;
    // Awake: collapses on each breath IN (cords open = inspiration in awake.js: exp near 0).
    const A = FOB.Awake, phase = ((time || 0) * A.BREATHS_PER_MIN / 60) % 1;
    const insp = 0.5 + 0.5 * Math.cos(phase * 2 * Math.PI);          // 1 at the peak of the breath in
    return (cl.awake ?? 0) * insp;
  },

  update(dt, scope) {
    if (!this.c) return;
    const c = this.c;
    // Jaw thrust comes on / off over RAMP seconds.
    this.amount += Math.sign((this.on ? 1 : 0) - this.amount) * Math.min(Math.abs((this.on ? 1 : 0) - this.amount), dt / this.RAMP);
    const eff = c.jawEffect ?? 0.65;
    this.collapse = this.baseCollapse(FOB.Awake.time) * (1 - eff * this.amount);
    if (this.airway.setPharynx) this.airway.setPharynx(this.collapse);
    // Floppy epiglottis: lifted while the jaw thrust is (mostly) on.
    const lift = eff > 0 && this.amount > 0.5;
    if (lift !== this.lifted && this.airway.liftEpiglottis) { this.lifted = lift; this.airway.liftEpiglottis(lift); }

    // Pushing against a pharynx that has fallen in: say why, once (the jaw thrust is the learning point).
    const loc = scope.location || '';
    if (c.collapse && this.collapse > 0.6 && FOB.Contact.touching && /^(Oral|Soft palate|Oropharynx|Nasopharynx)/.test(loc)) {
      this.hinted += dt;
      if (this.hinted > 1.5 && !this.hintGiven) {
        this.hintGiven = true;
        FOB.Awake.say(c.awake ? 'The walls suck in on the breath in — wait for the breath OUT, or ask for a jaw thrust (J)'
          : 'The soft tissue has fallen in — the pharynx is shut. No way through without opening it: jaw thrust (J)', 'warn');
      }
    }

    // The oesophagus trap.
    const inO = loc === 'Oesophagus';
    if (inO && !this.inOeso) {
      this.oesoEntries++;
      FX.squish && FX.squish();
      if (c.awake) {
        FOB.Awake.gags++; FOB.Awake.shake = 0.8; FX.gag && FX.gag();
        FOB.Awake.say('Patient RETCHES — pale, folded, collapsed tube, no rings: OESOPHAGUS. Withdraw, flex UP', 'warn');
      } else {
        FOB.Awake.say('Pale folds, no cartilage rings, it closes around the tip: this is the OESOPHAGUS — withdraw and flex UP', 'warn');
      }
    }
    this.inOeso = inO;
  },

  // Extra obstruction for the monitor (awake obese: the pharynx falls in on breaths in).
  obstruction() {
    return this.c && this.c.awake && this.c.collapse ? 0.25 * this.collapse : 0;
  },

  // Mask ventilation is better with a jaw thrust in a floppy airway (monitor.js).
  maskBonus() {
    return this.on && this.c ? (this.c.jawMask || 0) : 0;
  },

  paint() {
    [this.btn, this.tBtn].forEach((b) => b && b.classList.toggle('on', this.on));
    if (this.btn) this.btn.innerHTML = this.on ? '🫲 Jaw thrust ON<small>J to release</small>' : '🫲 Jaw thrust<small>assistant · J</small>';
  },
};
