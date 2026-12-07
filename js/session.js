// session.js — timer, goal and score for one attempt (step 5).
//
//   Timer   — starts when the tip passes the lips / nostril, stops at the goal.
//   Goal    — reach the CARINA (the scope is then in the right place to railroad the tube).
//   End     — a moment after the goal, the end screen shows the time, a score out of 100,
//             what lost points, tips, and your best score for this exact case.
//             "Keep exploring" closes it; the timer stays stopped.
//
// Score (all ASSUMPTIONS — see CLAUDE.md, easy to change in SCORING below):
//   start at 100, then subtract for time over par, wall hits, mucosal injuries,
//   and in the awake patient: coughs, gags and a lidocaine dose above the maximum.

window.FOB = window.FOB || {};

FOB.Session = {
  SCORING: {
    parSeconds: { oral: 90, nasal: 120 },  // a good, unhurried time to the carina
    awakeExtraSeconds: 60,                 // awake: time for spraying and waiting
    perSecondsOver: 5, maxTime: 20,        // −1 point per 5 s over par, at most −20
    perHit: 2, maxHits: 30,                // −2 per wall hit, at most −30
    perInjury: 8, maxInjury: 24,           // −8 per mucosal injury, at most −24
    perCough: 4, perGag: 3, maxReflex: 20, // awake
    overdose: 25,                          // lidocaine above the maximum
  },
  END_DELAY: 1.2, // seconds at the carina before the end screen appears

  init(onRetry, onMenu) {
    this.el = document.getElementById('end');
    this.visible = false;
    this.el.querySelector('#e-explore').addEventListener('click', () => this.hide());
    this.el.querySelector('#e-retry').addEventListener('click', () => { this.hide(); onRetry(); });
    this.el.querySelector('#e-menu').addEventListener('click', () => { this.hide(); onMenu(); });
  },

  setCase(c) {
    this.kase = c;
    this.key = `${c.route}/${c.nasal ? c.side : '-'}/${c.age}/${c.awake ? 'awake' : 'asleep'}/${c.scenario.id}`;
    this.reset();
  },

  reset() {
    this.time = 0;
    this.started = false;
    this.done = false;
    this.endTimer = null;
    this.passedCords = false;
    this.hide();
  },

  update(dt, scope) {
    if (!this.started && scope.insertionDepth !== null) this.started = true;
    if (this.started && !this.done) this.time += dt;
    // Through the vocal cords for the first time: a soft chime.
    if (!this.passedCords && /^(Subglottis|Trachea)/.test(scope.location || '')) { this.passedCords = true; FX.chime(); }
    // Goal: the tip reaches the carina (or slips past it into a main bronchus).
    if (!this.done && /^(Carina|Right main|Left main)/.test(scope.location || '')) {
      this.done = true;
      this.endTimer = this.END_DELAY;
      FOB.Awake.say('Carina reached ✔', 'ok');
      FX.success();
    }
    if (this.endTimer !== null) {
      this.endTimer -= dt;
      if (this.endTimer <= 0) { this.endTimer = null; this.show(); }
    }
  },

  clock(t = this.time) {
    const s = Math.floor(t);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  },

  // Readout line.
  status() {
    if (!this.started) return 'starts at the lips';
    return this.clock() + (this.done ? ' ✔' : '');
  },

  // Work out the score. Returns { total, grade, rows, tips }.
  score() {
    const S = this.SCORING, c = this.kase;
    const rows = [], tips = [];
    const par = S.parSeconds[c.route] + (c.awake ? S.awakeExtraSeconds : 0);
    const over = Math.max(0, this.time - par);
    const pTime = Math.min(S.maxTime, Math.floor(over / S.perSecondsOver));
    rows.push({ label: `Time ${this.clock()} (par ${this.clock(par)})`, points: -pTime });
    if (pTime > 5) tips.push('Take a moment to recognise each landmark, then move with purpose: centre the dark lumen, then advance.');

    const hits = FOB.Contact.contacts, inj = FOB.Contact.injuries;
    const pHits = Math.min(S.maxHits, hits * S.perHit);
    rows.push({ label: `Wall hits: ${hits}`, points: -pHits });
    if (hits > 3) tips.push('Many wall hits: keep the lumen in the centre of the picture before advancing; if you can’t see the way, withdraw a little.');
    const pInj = Math.min(S.maxInjury, inj * S.perInjury);
    rows.push({ label: `Mucosal injuries: ${inj}`, points: -pInj });
    if (inj > 0) tips.push('Bleeding ruins the view. When you see red-out, stop pushing — withdraw and re-centre.');

    let pReflex = 0, pDose = 0;
    if (c.awake) {
      const A = FOB.Awake;
      pReflex = Math.min(S.maxReflex, A.coughs * S.perCough + A.gags * S.perGag);
      rows.push({ label: `Coughs: ${A.coughs}, gags: ${A.gags}`, points: -pReflex });
      if (A.coughs + A.gags > 0) tips.push('Spray lidocaine before each new area and wait for the “numb” message before going on.');
      const st = A.status();
      pDose = st.over ? S.overdose : 0;
      rows.push({ label: `Lidocaine ${st.lido}`, points: -pDose });
      if (st.over) tips.push('The lidocaine dose went above the maximum — risk of local anaesthetic toxicity. Spray only where needed.');
    }
    const total = Math.max(0, 100 - pTime - pHits - pInj - pReflex - pDose);
    const grade = total >= 90 ? 'Excellent' : total >= 75 ? 'Good' : total >= 60 ? 'Satisfactory' : 'Keep practising';
    if (!tips.length) tips.push('Clean, controlled scopy. Try a harder airway from the menu next.');
    return { total, grade, rows, tips };
  },

  show() {
    const r = this.score();
    let best = {};
    try { best = JSON.parse(localStorage.getItem('fobBest') || '{}'); } catch (e) { /* ignore */ }
    const prev = best[this.key];
    const isBest = prev === undefined || r.total > prev;
    if (isBest) { best[this.key] = r.total; try { localStorage.setItem('fobBest', JSON.stringify(best)); } catch (e) { /* ignore */ } }

    const q = (id) => this.el.querySelector(id);
    q('#e-case').textContent = this.kase.label;
    q('#e-score').textContent = r.total;
    q('#e-grade').textContent = r.grade;
    q('#e-grade').className = 'g' + (r.total >= 90 ? 4 : r.total >= 75 ? 3 : r.total >= 60 ? 2 : 1);
    q('#e-best').textContent = isBest
      ? (prev === undefined ? 'First score for this case' : `New personal best! (was ${prev})`)
      : `Your best for this case: ${prev}`;
    q('#e-rows').innerHTML = r.rows.map((x) =>
      `<tr><td>${x.label}</td><td class="${x.points < 0 ? 'neg' : ''}">${x.points < 0 ? x.points : '—'}</td></tr>`).join('');
    q('#e-tips').innerHTML = r.tips.map((t) => `<li>${t}</li>`).join('');

    FOB.Main.releaseAll && FOB.Main.releaseAll();
    this.visible = true;
    this.el.style.display = 'flex';
    document.body.classList.add('end-open');
  },

  hide() {
    if (!this.el) return;
    this.visible = false;
    this.el.style.display = 'none';
    document.body.classList.remove('end-open');
  },
};
