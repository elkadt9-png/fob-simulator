// lesion.js — R3b batch 3b: lesions that REACT when the scope touches them.
//
//   c.rupture = { re: regions (RegExp), chance: per firm press (0…1), where: [region starts the pus runs to],
//                 msg }  — an ABSCESS. Each new firm wall contact (contact.js) on it may burst it: a flood of pus
//                 on the lens, pus keeps draining into the pharynx (effects.js start), the patient may aspirate.
//   c.breaks = { re, chance, max } — NASAL POLYPS (batch 4): a firm contact may tear one off (a little blood); it falls
//                 back into the pharynx as a loose piece (debris.js dropPolyp) that should be suctioned out.
//   c.bleedStarts = { where: [region starts], dripEvery: [a, b] } — FRIABLE tissue (tumour, irradiated mucosa).
//                 Together with c.friable (contact.js: bleeds after a short push), the FIRST injury turns into
//                 ongoing bleeding: blood keeps welling up (effects.js start), like the bleeding cases.
//
// ASSUMPTIONS (for the clinician to check): ~1 in 3 firm presses bursts a tense abscess (1 in 2 for a
// retropharyngeal abscess by the nose — the scope runs along it); a burst asleep = aspiration: SpO₂ drop
// and the mask works ~30 % less; awake = a cough and the patient spits pus.

window.FOB = window.FOB || {};

FOB.Lesion = {
  setCase(c) {
    this.c = c;
    this.reset();
  },

  reset() {
    this.contacts = FOB.Contact.contacts || 0;
    this.injuries = FOB.Contact.injuries || 0;
    this.ruptured = false;
    this.bleeding = false;
    this.presses = 0;           // firm presses on the abscess (for the end screen)
    this.broken = 0;            // polyps torn off
    this.maskableWas = null;
    if (this.c && this.c.physio && this.c.physio.maskableBase != null) this.c.physio.maskable = this.c.physio.maskableBase;
  },

  update(dt, scope) {
    const c = this.c;
    if (!c) return;
    const loc = scope.location || '';
    // A new firm contact on the abscess.
    const C = FOB.Contact;
    if (C.contacts > this.contacts && c.rupture && !this.ruptured && c.rupture.re.test(loc)) {
      this.presses++;
      if (Math.random() < c.rupture.chance) this.burst(scope);
      else if (this.presses === 1) FOB.Awake.say('You pressed on the tense, bulging abscess — it gives a little. Keep OFF it.', 'warn');
    }
    if (C.contacts > this.contacts && c.breaks && this.broken < c.breaks.max && c.breaks.re.test(loc) && Math.random() < c.breaks.chance) {
      this.broken++;
      FOB.Effects.splash(0.3, 'blood');
      FOB.Debris.dropPolyp();
      FX.squish && FX.squish();
      FOB.Awake.say('A polyp TEARS OFF with a little blood — it drops back toward the pharynx.', 'warn');
    }
    this.contacts = C.contacts;
    // The first injury of friable tissue keeps bleeding.
    if (C.injuries > this.injuries && c.bleedStarts && !this.bleeding) {
      this.bleeding = true;
      const b = c.bleedStarts;
      FOB.Effects.start('blood', { where: b.where, dripEvery: b.dripEvery || [3, 6], fogReturn: b.fogReturn || 0.15 });
      setTimeout(() => this.bleeding && FOB.Awake.say(b.msg || 'It keeps oozing — friable tissue does not stop bleeding. Suction, and keep off it.', 'warn'), 2700);
    }
    this.injuries = C.injuries;
  },

  burst(scope) {
    const c = this.c, r = c.rupture;
    this.ruptured = true;
    FOB.Effects.splash(0.95, 'pus');
    FOB.Effects.start('pus', { where: r.where, dripEvery: [1.8, 4], fogReturn: 0.25 });
    FX.squish && FX.squish();
    if (c.awake) {
      FOB.Awake.coughs++; FOB.Awake.shake = 1; FX.cough && FX.cough();
      FOB.Awake.say(r.msg + ' The patient coughs and spits foul pus — suction, sit them forward.', 'warn');
    } else {
      // Asleep and apnoeic: the pus runs down past the cords.
      FOB.Monitor.P = Math.max(40, FOB.Monitor.P - 25);
      c.physio.maskableBase = c.physio.maskable;
      c.physio.maskable *= 0.7;
      FOB.Awake.say(r.msg + ' Pus pours down toward the larynx — ASPIRATION. Head down, suction, secure the airway now.', 'warn');
    }
  },
};
