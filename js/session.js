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
    this.key = `${c.route}/${c.nasal ? c.side : '-'}/${c.age}/${c.awake ? 'awake' : 'asleep'}/${c.scenario.id}${c.scenario.levels ? '/' + c.level : ''}`
      + (c.scenario.dryChoice && c.level === 'real' ? (c.glyco ? '/glyco' : '/no-glyco') : '')
      + (c.scenario.vasoChoice && c.level === 'real' ? (c.vaso ? '/vaso' : '/no-vaso') : '');
    this.reset();
  },

  reset() {
    this.time = 0;
    this.started = false;
    this.done = false;
    this.endTimer = null;
    this.passedCords = false;
    this.outcome = null;        // null (carina reached) | 'cico' | 'arrest' | 'vl'  (monitor.js)
    if (FOB.TubeStep) FOB.TubeStep.result = null;   // forget the last attempt's tube
    this.hide();
  },

  // The case ended without reaching the goal (monitor.js): CICO declared, or hypoxic arrest.
  finish(kind) {
    if (this.visible) return;
    this.outcome = kind;
    this.done = true;
    this.endTimer = null;
    if (kind === 'arrest') { FX.fail && FX.fail(); FOB.Awake.say('Hypoxic CARDIAC ARREST', 'warn'); }
    setTimeout(() => this.show(), kind === 'arrest' ? 1400 : 300);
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
      if (this.endTimer <= 0) {
        this.endTimer = null;
        // Scenarios with a tube to railroad (tubestep.js): that step first, then the score.
        if (this.kase.tube && !this.outcome) FOB.TubeStep.open(this.kase, () => this.show());
        else this.show();
      }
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
      if (c.physio.spasm) {
        const pSpasm = Math.min(16, (A.spasms || 0) * 8);
        pReflex += pSpasm;
        rows.push({ label: `Laryngospasm: ${A.spasms || 0}×`, points: -pSpasm });
        if (A.spasms) tips.push('Laryngospasm: the larynx was touched before it was numb. Spray the cords from above (spray-as-you-go) and WAIT before passing them.');
      }
      const st = A.status();
      pDose = st.over ? S.overdose : 0;
      rows.push({ label: `Lidocaine ${st.lido}`, points: -pDose });
      if (st.over) tips.push('The lidocaine dose went above the maximum — risk of local anaesthetic toxicity. Spray only where needed.');
    }
    // R4a: the airway preparation (prep.js) — its own rows and tips.
    let pPrep = 0;
    if (c.awake && c.prep) {
      for (const r of c.prep.rows) { rows.push(r); pPrep -= r.points; }
      tips.push(...c.prep.tips);
    }
    // Oxygenation (monitor.js).
    const Mo = FOB.Monitor, low = Math.round(Mo.minSpo2);
    const pSat = Math.min(20, Math.max(0, 92 - low));
    rows.push({ label: `Lowest SpO₂: ${low} %`, points: -pSat });
    if (pSat > 0) tips.push(c.awake
      ? 'SpO₂ fell: the scope fills a tight airway and every wall hit swells it. Plan the route, move only when the lumen is centred, and do not park in the narrowest part.'
      : 'SpO₂ fell: the apnoea clock runs from the moment you start. Watch the monitor and re-oxygenate (mask) before 90 %, not after.');
    let pMask = 0;
    if (!c.awake) {
      pMask = Math.min(15, Mo.attempts * 5);
      rows.push({ label: `Mask re-oxygenations: ${Mo.attempts}`, points: -pMask });
    }
    // R3b batch 3: the oesophagus trap (jaw.js).
    const oe = FOB.Jaw.oesoEntries || 0;
    if (oe) {
      rows.push({ label: `Into the oesophagus: ${oe}×`, points: -Math.min(12, oe * 4) });
      tips.push('The scope went into the oesophagus: it lies straight behind the larynx, so a tip pointing DOWN or straight '
        + 'slides into it. Pale folds, no rings, a lumen that closes around the tip = oesophagus. Flex UP under the epiglottis to reach the glottis.');
    }
    // R3b batch 3b: an abscess burst by the scope (lesion.js).
    const pRup = FOB.Lesion.ruptured ? 10 : 0;
    if (c.rupture) {
      rows.push({ label: FOB.Lesion.ruptured ? 'Abscess RUPTURED' : `Abscess intact${FOB.Lesion.presses ? ' (pressed ' + FOB.Lesion.presses + '×)' : ''}`, points: -pRup });
      if (FOB.Lesion.ruptured) tips.push('The abscess burst under the scope: pus floods the pharynx and can be aspirated. Keep the tip well away from the bulge, '
        + 'never push against it, and have suction and a head-down position ready.');
    }
    // Railroading the tube (tubestep.js).
    const tb = FOB.TubeStep.rows();
    rows.push(...tb.rows); tips.push(...tb.tips);
    // Case teaching notes (scenarios.js, R3b), e.g. which side was worse, or what the diagnosis really was.
    if (c.scenario.tips) tips.push(...c.scenario.tips(c));

    let total = Math.max(0, 100 - pTime - pHits - pInj - pReflex - pDose - pPrep - pSat - pMask - tb.points - Math.min(12, oe * 4) - pRup);
    let grade = total >= 90 ? 'Excellent' : total >= 75 ? 'Good' : total >= 60 ? 'Satisfactory' : 'Keep practising';
    let head = 'Carina reached ✔';
    if (this.outcome === 'arrest') {
      total = 0; grade = 'Patient arrested'; head = 'Hypoxic cardiac arrest ✖';
      tips.unshift('The saturation fell too far for too long. When you cannot intubate and cannot oxygenate, declare CICO early — '
        + 'front-of-neck access before the heart slows. <a href="cric.html">Practise it in the cricothyrotomy simulator</a>.');
    } else if (this.outcome === 'vl') {
      if (c.heavyBleed) {
        total = Math.min(total, 85); grade = 'Right call'; head = 'Switched to videolaryngoscope + big suction ✔';
        tips.unshift(`Right call${this.time > 90 ? ' — but it took ' + this.clock() + '; in a bleed this fast, decide in the first minute' : ''}: `
          + 'bleeding this brisk blinds the fiberoptic. A videolaryngoscope with a large-bore rigid suction, two suctions, and front-of-neck kit open.');
      } else {
        total = Math.min(total, 40); grade = 'Too early?'; head = 'Switched to videolaryngoscope';
        tips.unshift('This bleed was slow enough for the fiberoptic: suction close, clear the clot, stay off the walls. Switching plan is right when the view can\'t be kept — not at the first red-out.');
      }
    } else if (this.outcome === 'cico') {
      const s = Math.round(Mo.shown);
      if (s < Mo.CICO_AT) {
        total = Math.min(total, 60); grade = 'Safe rescue'; head = 'CICO declared — front of neck';
        tips.unshift(`Right call at SpO₂ ${s} %: can't intubate, can't oxygenate → front-of-neck access now. `
          + '<a href="cric.html">Do the cricothyrotomy</a>. Next time, try to reach the carina before the reserve runs out.');
      } else {
        total = Math.min(total, 35); grade = 'Premature'; head = 'CICO declared (too early?)';
        tips.unshift(`CICO was declared with SpO₂ still ${s} %. While oxygenation is maintained there is time: `
          + (c.awake ? 'withdraw to a wider part, re-spray, and try again.' : 're-oxygenate by mask and try again (up to 3 attempts).'));
      }
    }
    if (!tips.length) tips.push('Clean, controlled scopy. Try a harder airway from the menu next.');
    return { total, grade, rows, tips, head };
  },

  show() {
    const r = this.score();
    let best = {};
    try { best = JSON.parse(localStorage.getItem('fobBest') || '{}'); } catch (e) { /* ignore */ }
    const prev = best[this.key];
    const isBest = prev === undefined || r.total > prev;
    if (isBest) { best[this.key] = r.total; try { localStorage.setItem('fobBest', JSON.stringify(best)); } catch (e) { /* ignore */ } }

    const q = (id) => this.el.querySelector(id);
    q('.e-head').textContent = r.head;
    q('.e-head').classList.toggle('bad', !!this.outcome && !(this.outcome === 'vl' && this.kase.heavyBleed));
    q('#e-case').textContent = this.kase.label + (this.kase.scenario.levels ? (this.kase.level === 'learn' ? ' · Learning' : ' · Real-life') : '');
    q('#e-score').textContent = r.total;
    q('#e-grade').textContent = r.grade;
    q('#e-grade').className = 'g' + (this.outcome === 'arrest' ? 1 : r.total >= 90 ? 4 : r.total >= 75 ? 3 : r.total >= 60 ? 2 : 1);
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
