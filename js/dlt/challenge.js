// challenge.js — 8c-3: the DLT CHALLENGE ("What's wrong with this tube?").
//
// Five rounds in a row. Each round a different random patient already has a left DLT in place — put there by
// "a colleague". Something may be wrong with it (or nothing at all). As in real life you get a short clinical
// clue that fits more than one problem, and the scope. You:
//   1. look through the tracheal and the bronchial lumens,
//   2. NAME the problem (one of seven buttons — once, no second guess),
//   3. FIX it with the usual buttons (cuff, in / out, railroad) and look again,
//   4. press "Round done".
// Each round is worth 100: diagnosis 40, final position 35, checks after the last change 15, speed 10,
// minus forcing / moving with the cuff up. Total out of 500; best kept per difficulty (localStorage fobDltBest).
// Uses the page's own tube, scope and checks (main.js); main.js calls in here when the task is 'fix'.

window.DLT = window.DLT || {};

DLT.Challenge = {
  ROUNDS: 5,
  // The seven possible answers (also the hidden states a round can start in).
  DX: [
    { id: 'ideal',   name: 'Nothing wrong' },
    { id: 'deep',    name: 'Too deep' },
    { id: 'shallow', name: 'Too shallow' },
    { id: 'right',   name: 'Right main bronchus' },
    { id: 'hern',    name: 'Cuff herniated' },
    { id: 'leak',    name: 'Cuff not sealing' },
    { id: 'trachea', name: 'Still in the trachea' },
  ],
  // What the views show and how to fix it — shown once you have given your answer.
  WHY: {
    ideal: 'Nothing wrong. Tracheal lumen: the carina, with the blue cuff edge just inside the left main bronchus. Bronchial lumen: the upper and lower lobe openings both ahead and open. The right call is to leave a good tube alone.',
    deep: 'Too deep. Tracheal lumen: the carina, but NO blue cuff in sight — it is deep in the left main bronchus. Bronchial lumen: only one opening ahead (the lower lobe); the upper lobe is blocked. Fix: deflate, withdraw 0.5 cm at a time until the cuff edge shows just below the carina.',
    shallow: 'Too shallow. Tracheal lumen: the blue cuff sits at or above the carina and can block the right main bronchus; on turning the tube falls out. Fix: deflate, advance 0.5 cm at a time while watching from the tracheal lumen.',
    right: 'Wrong side. Tracheal lumen: the bronchial limb disappears into the RIGHT main bronchus, the left one is open beside it. Bronchial lumen: bronchus intermedius ahead, the right upper lobe opening covered by the tube. Fix: deflate, withdraw above the carina, steer the scope (bronchial lumen) into the LEFT main bronchus and railroad.',
    hern: 'Cuff herniated. Too much air: the blue cuff balloons up out of the left main bronchus over the carina. Fix: let air out 0.5 mL at a time, watching from the tracheal lumen, until the bulge goes but the seal stays (usually 1–2 mL).',
    leak: 'Cuff not sealing. Too little air in the bronchial cuff: the lungs are not separated (the lung will not collapse, blood or pus can spill over; a leak on clamp-and-listen). Fix: add 0.5 mL at a time under vision until the leak stops.',
    trachea: 'Not in a bronchus. The tip is above the carina: through the bronchial lumen you see the CARINA ahead, not lobe openings — both lumens open into the trachea, no isolation. Fix: deflate, scope down the bronchial lumen into the left main bronchus, railroad.',
  },
  // Clinical clues. Each fits several problems (that is the point); a round picks one that fits its state.
  CLUES: [
    { t: 'Routine check after turning the patient to the lateral position.', fits: 'all' },
    { t: 'Placed blind by a colleague, who is sure it is fine. Please check it before the surgeon starts.', fits: 'all' },
    { t: 'The surgeon says the lung is not going down.', fits: ['shallow', 'right', 'leak', 'trachea'] },
    { t: 'Peak airway pressure 36 cmH₂O on one-lung ventilation, and the saturation is drifting down.', fits: ['deep', 'hern', 'right', 'shallow'] },
    { t: 'SpO₂ 89 % on one-lung ventilation; the ventilated lung sounds quiet at the top.', fits: ['deep', 'right'] },
    { t: 'Clamp-and-listen: breath sounds on both sides with only one lumen open.', fits: ['leak', 'trachea', 'shallow', 'hern'] },
    { t: 'The tracheal lumen needs much more pressure than expected when the bronchial lumen is clamped.', fits: ['shallow', 'hern'] },
  ],

  on: false,

  // ==== Start / rounds ============================================================================================
  start() {
    const order = this.shuffle(this.DX.map((d) => d.id)).slice(0, this.ROUNDS);
    this.on = true;
    this.order = order;
    this.n = 0;
    this.results = [];
    this.round();
  },

  stop() { this.on = false; this.cur = null; },

  shuffle(a) {
    a = a.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  },

  // Set up round n: a random patient, the tube already in, placed in the hidden state.
  round() {
    const M = DLT.Main;
    const ids = DLT.Tree.CASES.map((k) => k.id);
    let want = this.order[this.n];
    for (let tries = 0; tries < 8; tries++) {
      M.pt = DLT.Tree.patient(ids[Math.floor(Math.random() * ids.length)], M.choice.level);
      M.reset();                                     // new airway, phase 'setup' (keeps this.on)
      const T = DLT.Tube.create(M.scene, M.airway, M.pt.chartFr, M.pt.lmbD);
      M.tube = T;
      if (this.place(T, want)) break;
      // This patient can't show that problem (e.g. a narrow bronchus stops the tube before it is "deep"): retry,
      // and after a few tries take a different problem.
      if (tries === 4) want = this.shuffle(this.DX.map((d) => d.id).filter((d) => !this.order.includes(d)))[0] || 'ideal';
    }
    this.order[this.n] = want;
    M.st = { t: 0, cords: true, stylet: false, rotated: true, styletDeep: false, forced: 0, movedInflated: 0,
      blindInflate: false, checkedT: false, checkedB: false, seenT: 0, timeB: 0, hits: 0, wasHit: false, atRes: false,
      sideTries: 0, everRight: false };
    M.phase = 'check';
    M.mode = 'off';
    const fit = this.CLUES.filter((c) => c.fits === 'all' || c.fits.includes(want));
    this.cur = { state: want, dx: null, dxT: null, clue: fit[Math.floor(Math.random() * fit.length)].t };
    M.el.result.hidden = true;
    M.refresh();
    M.say(`Round ${this.n + 1} of ${this.ROUNDS}. ${this.cur.clue} Look, name the problem, fix it.`, 'info');
  },

  // Put the tube T in state s. Returns false if this patient's airway can't show it.
  place(T, s) {
    const D = DLT.Tube, r = Math.random;
    const u0 = D.CUFF_DIST + D.CUFF_LEN + 2 + r() * 3;          // ideal: cuff edge 2–5 mm inside the left main bronchus
    const seal = Math.ceil(T.need * 2) / 2;
    const left = () => { T.side = 'left'; T.setChain(T.chainFor('left')); };
    T.cuffB = seal;
    switch (s) {
      case 'ideal': left(); T.u = Math.min(u0, T.uRes); break;
      case 'deep': left(); T.u = Math.min(T.uRes, u0 + 10 + r() * 5); break;
      case 'shallow': left(); T.u = 10 + r() * 5; break;
      case 'right': T.side = 'right'; T.setChain(T.chainFor('right')); T.u = Math.min(T.uRes, 14 + r() * 8); break;
      case 'hern': left(); T.u = Math.min(u0, T.uRes); T.cuffB = Math.min(D.MAX_ML, Math.ceil((T.hernAt() + 0.6) * 2) / 2); break;
      case 'leak': left(); T.u = Math.min(u0, T.uRes); T.cuffB = Math.max(0, Math.floor((T.need - 0.3) * 2) / 2); break;
      case 'trachea': T.side = null; T.setChain([DLT.Main.airway.branches[0]]); T.u = -6 - r() * 6; break;
    }
    T.rebuild();
    const c = T.classify();
    const okDepth = c.pos === 'ideal' || c.pos === 'ok';
    switch (s) {
      case 'ideal': return c.pos === 'ideal' && T.sealed() && !c.hern;
      case 'hern': return okDepth && c.hern;
      case 'leak': return okDepth && !T.sealed() && !c.hern;
      default: return c.pos === s;
    }
  },

  // ==== Buttons (main.js passes unknown actions here first) =========================================================
  act(a) {
    if (!this.on) return false;
    const M = DLT.Main;
    if (a.startsWith('dx-')) { this.diagnose(a.slice(3)); return true; }
    if (a === 'chnext') { this.n++; this.round(); return true; }
    if (a === 'chagain') { this.start(); return true; }
    return false;
  },

  diagnose(id) {
    const c = this.cur, M = DLT.Main;
    if (!c || c.dx) return;
    c.dx = id; c.dxT = M.st.t;
    const right = id === c.state;
    const name = (x) => this.DX.find((d) => d.id === x).name;
    if (right) { FX.good(); M.say(`✔ Right: <b>${name(id)}</b>. ${c.state === 'ideal' ? 'Leave it, then press Round done.' : 'Now fix it and look again.'}`, 'ok'); }
    else { FX.wrong(); M.say(`✖ You said <b>${name(id)}</b> — it was <b>${name(c.state)}</b>. ${c.state === 'ideal' ? 'Leave it alone and press Round done.' : 'Fix it anyway (points for the fix).'}`, 'warn'); }
    M.refresh();
  },

  // Extra rows for the panel during a round (main.js actions(), phase 'check').
  actions(B, row) {
    const c = this.cur;
    if (!c) return '';
    if (!c.dx) {
      const btn = (d) => B('dx-' + d.id, d.name);
      return '<div class="c-label">What is wrong? (one answer)</div>'
        + row(btn(this.DX[0]), btn(this.DX[1]), btn(this.DX[2]))
        + row(btn(this.DX[3]), btn(this.DX[4]), btn(this.DX[5]))
        + row(btn(this.DX[6]));
    }
    return `<div class="d-chwhy">${this.WHY[c.state]}</div>`;
  },

  // Panel brief during the challenge.
  brief() {
    const M = DLT.Main, pt = M.pt, T = M.tube, c = this.cur;
    const kase = DLT.Tree.CASES.find((k) => k.id === pt.id);
    const tot = this.results.reduce((a, r) => a + r.total, 0);
    return `<b>Challenge · round ${Math.min(this.n + 1, this.ROUNDS)} of ${this.ROUNDS}</b> · ${tot} points so far`
      + `<p>${kase.op} · ${pt.sex === 'F' ? 'woman' : 'man'}, ${pt.h} cm. ${T ? `${T.fr} Fr left DLT, ${M.teeth(T.u)} cm at the teeth, bronchial cuff ${T.cuffB} mL.` : ''}</p>`
      + (c ? `<p class="d-task">Clue: ${c.clue}</p>` : '')
      + `<p class="d-ct">CT: left main bronchus ${pt.lmbD.toFixed(1)} mm wide.</p>`;
  },

  steps() {
    const st = DLT.Main.st, c = this.cur, done = (x) => (x ? ' class="done"' : '');
    if (!c) return [];
    return [
      `<li${done(st.checkedT || c.dx)}>Look through the TRACHEAL lumen</li>`,
      `<li${done(st.checkedB || c.dx)}>Look through the BRONCHIAL lumen</li>`,
      `<li${done(c.dx)}>Name the problem</li>`,
      `<li${done(c.dx && st.checkedT && st.checkedB)}>Fix it, then check both lumens again</li>`,
      `<li${done(DLT.Main.phase === 'done')}>Round done</li>`,
    ];
  },

  // ==== Score =======================================================================================================
  endRound() {
    const M = DLT.Main, T = M.tube, st = M.st, c = this.cur;
    if (!c || !c.dx) { M.say('Name the problem first (the buttons under "What is wrong?").', 'info'); return; }
    const pos = T.classify(), name = (x) => this.DX.find((d) => d.id === x).name;
    const rows = [];
    const add = (label, pts, max) => rows.push({ label, pts, max });
    add(c.dx === c.state ? `Diagnosis: ${name(c.dx)} ✔` : `Diagnosis: you said ${name(c.dx)} — it was ${name(c.state)}`, c.dx === c.state ? 40 : 0, 40);
    const cuffOk = T.sealed() && !pos.hern;
    const posTxt = { ideal: 'ideal', ok: 'acceptable (a little deep)', deep: 'too deep', shallow: 'too shallow', trachea: 'in the trachea', right: 'right main bronchus' }[pos.pos];
    let p = 0;
    if (pos.pos === 'ideal' && cuffOk) p = 35;
    else if (pos.pos === 'ok' && cuffOk) p = 28;
    else if (pos.pos === 'ideal' || pos.pos === 'ok') p = 10;
    add(`Tube at the end: ${posTxt}${pos.pos === 'ideal' || pos.pos === 'ok' ? (pos.hern ? ', cuff herniated' : !T.sealed() ? ', cuff not sealing' : ', cuff sealed') : ''}`, p, 35);
    add(st.checkedT ? 'Checked through the tracheal lumen after the last change' : 'NOT checked through the tracheal lumen after the last change', st.checkedT ? 10 : 0, 10);
    add(st.checkedB ? 'Checked through the bronchial lumen after the last change' : 'NOT checked through the bronchial lumen after the last change', st.checkedB ? 5 : 0, 5);
    const t = Math.round(st.t);
    const sp = t <= 75 ? 10 : Math.max(0, Math.round(10 - (t - 75) / 15));
    add(`Time ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} (full points ≤ 1:15)`, sp, 10);
    if (st.forced) add(`Forced against resistance (${st.forced}×)`, -10 * st.forced, 0);
    if (st.movedInflated) add(`Moved with the bronchial cuff up (${st.movedInflated}×)`, -Math.min(9, 3 * st.movedInflated), 0);
    const total = Math.max(0, rows.reduce((a, r) => a + r.pts, 0));
    this.results.push({ state: c.state, dx: c.dx, total, pt: M.pt });
    M.setMode('off', true);
    M.phase = 'done';
    const last = this.n + 1 >= this.ROUNDS;
    const sum = this.results.reduce((a, r) => a + r.total, 0);
    let html = `<div class="d-head${total < 60 ? ' bad' : ''}">Round ${this.n + 1}: ${name(c.state)}</div>`
      + `<div class="d-score"><span>${total}</span><small>of 100<br>${sum} of ${this.results.length * 100} so far</small></div>`
      + `<table>${rows.map((x) => `<tr><td>${x.label}</td><td class="${x.pts < x.max || x.pts < 0 ? 'neg' : ''}">${x.pts > 0 ? '+' : ''}${x.pts}</td></tr>`).join('')}</table>`
      + `<ul><li>${this.WHY[c.state]}</li></ul>`;
    if (last) html += this.summary(sum);
    const r = M.el.result;
    r.hidden = false; r.innerHTML = html;
    M.refresh();
    r.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (last) { if (sum >= 400) FX.success(); this.on = false; this.finished = true; }
  },

  // After the 5th round: the total, the best, and which problems were missed.
  summary(sum) {
    const pct = Math.round((sum / (this.ROUNDS * 100)) * 100);
    const grade = pct >= 90 ? 'Excellent' : pct >= 75 ? 'Good' : pct >= 60 ? 'Satisfactory' : 'Keep practising';
    const key = `challenge-${DLT.Main.choice.level}`;
    let best = {};
    try { best = JSON.parse(localStorage.getItem('fobDltBest') || '{}'); } catch (e) { /* ignore */ }
    const prev = best[key];
    if (prev === undefined || sum > prev) { best[key] = sum; try { localStorage.setItem('fobDltBest', JSON.stringify(best)); } catch (e) { /* ignore */ } }
    const name = (x) => this.DX.find((d) => d.id === x).name;
    const missed = this.results.filter((r) => r.dx !== r.state);
    return `<div class="d-chsum"><div class="d-head${pct < 75 ? ' bad' : ''}">Challenge over</div>`
      + `<div class="d-score"><span>${sum}</span><small>of ${this.ROUNDS * 100} · ${grade}<br>${prev === undefined ? 'First challenge score' : sum > prev ? `New best! (was ${prev})` : `Your best: ${prev}`}</small></div>`
      + `<table>${this.results.map((r, i) => `<tr><td>${i + 1}. ${name(r.state)}${r.dx !== r.state ? ` <small>(you said ${name(r.dx)})</small>` : ''}</td><td>${r.total}</td></tr>`).join('')}</table>`
      + (missed.length ? `<p class="c-muted">Read “Reading the scope pictures” in the 📘 Guide for the views you missed.</p>` : '<p class="c-muted">Every problem named correctly. Try Real-life difficulty, or beat your time.</p>')
      + '</div>';
  },
};
