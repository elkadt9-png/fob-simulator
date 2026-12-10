// tubestep.js — R3: RAILROADING THE TUBE over the scope, after the carina is reached, for scenarios that
// set c.tube = { where: 'trachea' | 'inlet' | 'cricoid', tight: narrowest tracheal width in mm (goitre) OR
// limit: the largest outer diameter that passes (mm), kink: true if a standard tube can be squashed later }.
// Children get small cuffed tubes (R3b); the age-based size for the 2-year-old in this simulator is 4.0 cuffed.
//
//   1. Choose a tube. (Outer diameters are ASSUMPTIONS: a standard tube ≈ internal diameter + 2.6 mm;
//      a reinforced tube is thicker walled and does not kink or get squashed.)
//   2. Advance it. At the glottis the bevel often catches on the right arytenoid → rotate the tube 90°
//      anticlockwise and advance again.
//   3. At the narrowing the tube passes only if its outer diameter ≤ the limit (goitre: the narrowest width
//    + 2.8 mm — the soft, compressed trachea gives a little). Too big → it stops there; forcing it tears the
//    mucosa. The narrowing is the swollen laryngeal INLET (epiglottitis), the CRICOID ring (croup) or the TRACHEA.
// R3b batch 4: c.tube.nose = the largest outer diameter that passes the NOSE (nasal cases). That comes first:
// too big → it sticks in the nose; forcing it tears the turbinate and it bleeds.
// The result goes into the score (session.js).

window.FOB = window.FOB || {};

FOB.TubeStep = {
  TUBES: [
    { id: 'r60', name: '6.0 reinforced', od: 8.4, reinforced: true },
    { id: 's65', name: '6.5 standard', od: 8.9 },
    { id: 's70', name: '7.0 standard', od: 9.6 },
    { id: 's75', name: '7.5 standard', od: 10.2 },
  ],
  // Child: cuffed tubes (outer diameters are ASSUMPTIONS, close to common paediatric cuffed tubes).
  TUBES_CHILD: [
    { id: 'c30', name: '3.0 cuffed', od: 4.3 },
    { id: 'c35', name: '3.5 cuffed', od: 5.0 },
    { id: 'c40', name: '4.0 cuffed (size for age)', od: 5.6 },
    { id: 'c45', name: '4.5 cuffed', od: 6.3 },
  ],
  GIVE: 2.8,           // mm the compressed trachea stretches around a tube (the 6.0 always fits the tightest case)
  CATCH_CHANCE: 0.7,   // the bevel catches at the glottis if the tube is not rotated

  init() {
    const $ = (id) => document.getElementById(id);
    this.el = $('tube'); this.msgEl = $('tb-msg'); this.listEl = $('tb-tubes');
    this.listEl.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) this.choose(b.dataset.id); });
    $('tb-advance').addEventListener('click', () => this.advance());
    $('tb-rotate').addEventListener('click', () => this.rotate());
    this.visible = false;
  },

  // Open the step; done() is called when the tube is in.
  open(c, done) {
    this.c = c; this.done = done;
    this.list = c.age === 'child' ? this.TUBES_CHILD : this.TUBES;
    this.listEl.innerHTML = this.list.map((t) => `<button data-id="${t.id}">${t.name}<small>outer ${t.od} mm</small></button>`).join('');
    this.tube = null; this.stage = this.startStage(); this.rotated = false; this.catches = 0; this.stops = 0; this.forced = 0;
    this.tries = []; this.blockedHere = false; this.noseStops = 0; this.noseForced = 0;
    this.say('The scope is at the carina. Choose a tube, then railroad it over the scope.');
    this.paint();
    FOB.Main.releaseAll && FOB.Main.releaseAll();
    this.visible = true; this.el.style.display = 'flex';
  },

  choose(id) {
    this.tube = this.list.find((t) => t.id === id);
    this.stage = this.startStage(); this.rotated = false; this.blockedHere = false;
    this.tries.push(this.tube.name);
    this.say(`${this.tube.name} loaded on the scope. Advance it.`);
    this.paint();
  },

  rotate() {
    if (!this.tube) return;
    this.rotated = true;
    this.say('Tube rotated 90° anticlockwise (bevel facing backwards). Advance again.');
  },

  advance() {
    const t = this.tube;
    if (!t) { this.say('Choose a tube first.'); return; }
    if (this.stage === -1) {                       // R3b batch 4: through the nose first
      if (t.od > this.c.tube.nose) { this.blocked('nose'); return; }
      this.stage = 0; this.blockedHere = false;
      this.say('Through the nose ✔ (warmed, lubricated, bevel facing the septum) … now down to the glottis.');
      return;
    }
    if (this.stage === 0) {
      if (!this.rotated && Math.random() < this.CATCH_CHANCE) {
        this.catches++;
        this.say('Resistance at the glottis — the bevel is caught on the right arytenoid. Don\'t push: pull back 1 cm and rotate 90° anticlockwise.');
        FX.bump && FX.bump(0.4);
        return;
      }
      // Swollen inlet (epiglottitis): the narrowing is right here, at the glottis.
      if (this.where() === 'inlet' && !this.fits()) { this.blocked(); return; }
      this.stage = 1;
      this.blockedHere = false;
      this.say(this.where() === 'trachea' ? `Through the cords ✔ … advancing down the trachea${this.limit() < 10.8 ? ' toward the narrowing' : ''}.`
        : this.where() === 'cricoid' ? 'Through the cords ✔ … now the swollen cricoid ring, just below them.'
        : 'Through the swollen inlet and the cords ✔ … advancing down the trachea.');
      return;
    }
    if (this.where() !== 'inlet' && !this.fits()) { this.blocked(); return; }
    FX.success && FX.success();
    this.result = { tube: t, kinkRisk: !!this.c.tube.kink && !t.reinforced };
    this.say(`${t.name} ${this.where() === 'inlet' || this.limit() > 50 ? 'in' : 'past the narrowing'}, tip 3 cm above the carina ✔`);
    setTimeout(() => this.close(), 1300);
  },

  where() { return this.c.tube.where || 'trachea'; },
  startStage() { return this.c && this.c.tube && this.c.tube.nose ? -1 : 0; },
  limit() { return this.c.tube.limit != null ? this.c.tube.limit : this.c.tube.tight + this.GIVE; },
  fits() { return this.tube.od <= this.limit(); },

  // The tube is too big for the narrowing: it stops; pushing again = forcing it.
  blocked(at) {
    if (this.blockedHere) {
      this.forced++;
      FOB.Contact.injuries++;
      if (at === 'nose') { this.noseForced = (this.noseForced || 0) + 1; FOB.Effects.splash(0.5, 'blood'); }
      this.say(at === 'nose' ? 'You forced it: the turbinate tears — brisk NOSEBLEED, blood runs down the back of the throat. Withdraw and choose a smaller tube (or the other nostril).'
        : 'You forced it: the mucosa tears and bleeds. Withdraw and choose a SMALLER tube.');
      FX.squish && FX.squish();
      return;
    }
    this.stops++; this.blockedHere = true;
    if (at === 'nose') {
      this.noseStops = (this.noseStops || 0) + 1;
      this.say('The tube sticks in the nose — it won\'t pass between the septum and the turbinate. Don\'t force it.');
      FX.bump && FX.bump(0.6);
      return;
    }
    const w = this.where();
    this.say(w === 'inlet' ? 'The tube hangs up on the swollen arytenoids and aryepiglottic folds — it won\'t enter the larynx. Don\'t force it.'
      : w === 'cricoid' ? 'Tight just below the cords — the tube won\'t pass the swollen cricoid ring. Don\'t force it.'
      : `The tube stops about ${Math.round(5 + Math.random() * 3)} cm below the cords — at the narrowing. Don't force it.`);
    FX.bump && FX.bump(0.6);
  },

  close() {
    this.visible = false; this.el.style.display = 'none';
    if (this.done) this.done();
  },

  // Points for the score (session.js).
  rows() {
    if (!this.c || !this.c.tube || !this.result) return { rows: [], tips: [], points: 0 };
    const rows = [], tips = [];
    const pWrong = Math.min(15, this.stops * 5 + this.forced * 10);
    if (this.noseStops) tips.push('The tube stuck in the nose: the scope (5 mm) passes where a tube (8–10 mm) will not. Look at the narrowest part of the nose '
      + 'on the way in and choose the tube for it — a smaller, softened (warmed) tube, the wider nostril, or a vasoconstrictor beforehand.');
    if (this.noseForced) tips.push('Forcing a tube through the nose tears the turbinate: a brisk bleed into the pharynx, and pieces of turbinate can be pushed down.');
    rows.push({ label: `Tube: ${this.result.tube.name}${this.tries.length > 1 ? ` (tried ${this.tries.join(', ')})` : ''}`, points: -pWrong });
    const w = this.where();
    if (this.stops) tips.push(w === 'inlet' ? 'The tube hung up on the swollen supraglottis: in epiglottitis load a tube ½–1 size smaller than usual (adult 6.0–6.5) from the start.'
      : w === 'cricoid' ? 'The tube would not pass the swollen cricoid ring: in croup choose ½–1 size smaller than the size for age, and check there is a leak.'
      : 'The tube stopped at the narrowing: measure the tightest part (CT) before you start and choose the tube for it — a small reinforced tube.');
    if (this.forced) tips.push(w === 'trachea' ? 'Never force a tube past a tracheal narrowing — it tears the mucosa and can lose the airway completely.'
      : 'Never force a tube through swollen tissue — it tears it, it bleeds, and the swelling gets worse (and later causes stenosis).');
    const pCatch = Math.min(6, this.catches * 3);
    rows.push({ label: `Tube caught at the glottis: ${this.catches}×`, points: -pCatch });
    if (this.catches) tips.push('Rotate the tube 90° anticlockwise BEFORE advancing it through the cords: the bevel then slides past the right arytenoid.');
    let pKink = 0;
    if (this.c.tube.kink) {
      if (this.result.kinkRisk) { pKink = 5; tips.push('A standard tube got through, but a goitre can squash or kink it later — a reinforced tube is safer.'); }
      rows.push({ label: 'Tube type for a compressed trachea', points: -pKink });
    }
    return { rows, tips, points: pWrong + pCatch + pKink };
  },

  say(t) { this.msgEl.textContent = t; },
  paint() {
    this.listEl.querySelectorAll('button').forEach((b) => b.classList.toggle('on', this.tube && b.dataset.id === this.tube.id));
  },
};
