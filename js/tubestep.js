// tubestep.js — R3: RAILROADING THE TUBE over the scope, after the carina is reached, for scenarios that
// set c.tube = { tight: narrowest tracheal width in mm, at: station id }.
//
//   1. Choose a tube. (Outer diameters are ASSUMPTIONS: a standard tube ≈ internal diameter + 2.6 mm;
//      a reinforced tube is thicker walled and does not kink or get squashed.)
//   2. Advance it. At the glottis the bevel often catches on the right arytenoid → rotate the tube 90°
//      anticlockwise and advance again.
//   3. At the narrowing the tube passes only if its outer diameter ≤ the narrowest width + 2.8 mm (the soft,
//      compressed trachea gives a little). Too big → it stops there; forcing it tears the mucosa.
// The result goes into the score (session.js).

window.FOB = window.FOB || {};

FOB.TubeStep = {
  TUBES: [
    { id: 'r60', name: '6.0 reinforced', od: 8.4, reinforced: true },
    { id: 's65', name: '6.5 standard', od: 8.9 },
    { id: 's70', name: '7.0 standard', od: 9.6 },
    { id: 's75', name: '7.5 standard', od: 10.2 },
  ],
  GIVE: 2.8,           // mm the compressed trachea stretches around a tube (the 6.0 always fits the tightest case)
  CATCH_CHANCE: 0.7,   // the bevel catches at the glottis if the tube is not rotated

  init() {
    const $ = (id) => document.getElementById(id);
    this.el = $('tube'); this.msgEl = $('tb-msg'); this.listEl = $('tb-tubes');
    this.listEl.innerHTML = this.TUBES.map((t) => `<button data-id="${t.id}">${t.name}<small>outer ${t.od} mm</small></button>`).join('');
    this.listEl.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) this.choose(b.dataset.id); });
    $('tb-advance').addEventListener('click', () => this.advance());
    $('tb-rotate').addEventListener('click', () => this.rotate());
    this.visible = false;
  },

  // Open the step; done() is called when the tube is in.
  open(c, done) {
    this.c = c; this.done = done;
    this.tube = null; this.stage = 0; this.rotated = false; this.catches = 0; this.stops = 0; this.forced = 0;
    this.tries = []; this.blockedHere = false;
    this.say('The scope is at the carina. Choose a tube, then railroad it over the scope.');
    this.paint();
    FOB.Main.releaseAll && FOB.Main.releaseAll();
    this.visible = true; this.el.style.display = 'flex';
  },

  choose(id) {
    this.tube = this.TUBES.find((t) => t.id === id);
    this.stage = 0; this.rotated = false; this.blockedHere = false;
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
    if (this.stage === 0) {
      if (!this.rotated && Math.random() < this.CATCH_CHANCE) {
        this.catches++;
        this.say('Resistance at the glottis — the bevel is caught on the right arytenoid. Don\'t push: pull back 1 cm and rotate 90° anticlockwise.');
        FX.bump && FX.bump(0.4);
        return;
      }
      this.stage = 1;
      this.say(`Through the cords ✔ … advancing down the trachea${this.c.tube.tight < 8 ? ' toward the narrowing' : ''}.`);
      return;
    }
    const passes = t.od <= this.c.tube.tight + this.GIVE;
    if (!passes) {
      if (this.blockedHere) {
        this.forced++;
        FOB.Contact.injuries++;
        this.say('You forced it: the mucosa tears and bleeds. Withdraw and choose a SMALLER tube.');
        FX.squish && FX.squish();
      } else {
        this.stops++; this.blockedHere = true;
        this.say(`The tube stops about ${Math.round(5 + Math.random() * 3)} cm below the cords — at the narrowing. Don't force it.`);
        FX.bump && FX.bump(0.6);
      }
      return;
    }
    FX.success && FX.success();
    this.result = { tube: t, kinkRisk: !t.reinforced && this.c.tube.tight < 8 };
    this.say(`${t.name} past the narrowing, tip 3 cm above the carina ✔`);
    setTimeout(() => this.close(), 1300);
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
    rows.push({ label: `Tube: ${this.result.tube.name}${this.tries.length > 1 ? ` (tried ${this.tries.join(', ')})` : ''}`, points: -pWrong });
    if (this.stops) tips.push('The tube stopped at the narrowing: measure the tightest part (CT) before you start and choose the tube for it — a small reinforced tube.');
    if (this.forced) tips.push('Never force a tube past a tracheal narrowing — it tears the mucosa and can lose the airway completely.');
    const pCatch = Math.min(6, this.catches * 3);
    rows.push({ label: `Tube caught at the glottis: ${this.catches}×`, points: -pCatch });
    if (this.catches) tips.push('Rotate the tube 90° anticlockwise BEFORE advancing it through the cords: the bevel then slides past the right arytenoid.');
    let pKink = 0;
    if (this.result.kinkRisk) { pKink = 5; tips.push('A standard tube got through, but a goitre can squash or kink it later — a reinforced tube is safer.'); }
    rows.push({ label: 'Tube type for a compressed trachea', points: -pKink });
    return { rows, tips, points: pWrong + pCatch + pKink };
  },

  say(t) { this.msgEl.textContent = t; },
  paint() {
    this.listEl.querySelectorAll('button').forEach((b) => b.classList.toggle('on', this.tube && b.dataset.id === this.tube.id));
  },
};
