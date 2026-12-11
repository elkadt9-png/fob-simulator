// cico.js (cric) — step C4: the "Can't Intubate, Can't Oxygenate" emergency.
//
// The same steps as tabs 1–3 (find → scalpel → bougie & tube), run one after the other against the
// clock while the patient desaturates. With an obese neck the membrane is impalpable: then the DAS
// route is a vertical midline incision + finger dissection (dissect.js) before the stab.
// A monitor in the top bar shows the time, SpO₂ and heart rate (with a pulse-oximeter tone whose pitch
// falls with the saturation). At the end: outcome, timeline and score.
//
// The desaturation curve, the timings and the scoring are teaching ASSUMPTIONS (see CLAUDE.md, C4).

window.CRIC = window.CRIC || {};

CRIC.Cico = {
  START_SPO2: 82,          // SpO₂ when CICO is declared
  LAG: 10,                 // seconds from the first breath through the tube until SpO₂ starts to rise
  ARREST_SPO2: 22,         // below this the heart stops (bradycardia → arrest)
  TIME_GOOD: 90, TIME_OK: 150, TIME_SLOW: 240,   // seconds from "declare CICO" to the first breath

  init(main) {
    this.main = main;
    this.running = false;
    this.choice = 'random';
    const $ = (id) => document.getElementById(id);
    document.querySelectorAll('#c-cico-necks button').forEach((b) => b.onclick = () => {
      this.choice = b.dataset.n;
      document.querySelectorAll('#c-cico-necks button').forEach((x) => x.classList.toggle('on', x === b));
    });
    $('c-cico-start').onclick = () => this.start();
    $('c-cico-stop').onclick = () => this.stop();
    $('c-cico-again').onclick = () => { $('c-cico-end').hidden = true; this.start(); };
    $('c-cico-close').onclick = () => { $('c-cico-end').hidden = true; };
    this.muted = localStorage.getItem('cricMute') === '1';
    $('c-mon-snd').onclick = () => { this.muted = !this.muted; localStorage.setItem('cricMute', this.muted ? '1' : '0'); this.monitor(); };
    // Switching to another app / tab pauses the clock (the patient waits for you).
    document.addEventListener('visibilitychange', () => {
      if (!this.running) return;
      if (document.hidden) this.pausedAt = performance.now();
      else if (this.pausedAt) { this.t0 += performance.now() - this.pausedAt; this.lastNow = performance.now(); this.pausedAt = 0; }
    });
    this.best();
  },

  // ---------------------------------------------------------------------------------------------
  // Start / stop
  // ---------------------------------------------------------------------------------------------
  start() {
    const M = this.main;
    let id = this.choice;
    if (id === 'random') id = ['male', 'female', 'obese'][Math.floor(Math.random() * 3)];
    else if (id === 'normal') id = Math.random() < 0.5 ? 'male' : 'female';
    this.running = true;
    this.afterOff();
    // R3 real-life obese neck: 24–32 mm of soft tissue over the membrane (varies each run; the practice
    // tabs keep 24 mm), a wider neck, and a small oxygen reserve — lower SpO2 at the start, faster fall.
    let over = null, fast = 1, start = this.START_SPO2;
    if (id === 'obese') {
      const t = 24 + Math.round(Math.random() * 8);
      over = { tissue: t, neckHalfWidth: Math.round(64 + (t - 24) * 0.8) };
      fast = 1.5; start = 76;
    }
    this.r = { neck: id, t: 0, spo2: start, hr: 118, min: start, ventAt: null, arrestAt: null, fast, tissue: over && over.tissue,
      above90At: null, log: [], scores: {}, checks: {}, usedDissect: false, beatT: 0, ended: false };
    document.getElementById('c-cico-end').hidden = true;
    M.state.xray = false; M.state.labels = false; M.state.cut = false;
    M.loadNeck(id, over);                              // fresh neck: resets the scalpel, tube and wound
    CRIC.Dissect.reset();
    document.body.classList.add('cico-run');
    this.t0 = performance.now(); this.lastNow = this.t0; this.pausedAt = 0;
    this.ev('CICO declared — front-of-neck access');
    M.setPhase('find');
    M.setView('front');
    this.audio();
    this.monitor();
  },

  // The monitor after the end: switched off as soon as you go somewhere else.
  afterOff() { this.after = false; document.body.classList.remove('cico-after'); },

  stop() {
    if (!this.running) return;
    this.running = false;
    document.body.classList.remove('cico-run');
    this.main.setPhase('cico');
  },

  // Something happened (written into the timeline).
  ev(text) {
    if (!this.running || !this.r) return;
    const last = this.r.log[this.r.log.length - 1];
    if (last && last.text === text) return;
    this.r.log.push({ t: this.r.t, text });
  },
  clock(t) { const s = Math.max(0, Math.floor(t)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; },

  // ---------------------------------------------------------------------------------------------
  // Hand-overs between the steps (called by main / dissect / scalpel / tube)
  // ---------------------------------------------------------------------------------------------
  marked(j) {
    if (!this.running) return;
    this.ev(j.inCtm ? 'Incision site marked on the membrane' : 'Incision site marked (not on the membrane)');
    this.later(() => this.main.setPhase('cut'), 900);
  },
  toDissect() {
    if (!this.running) return;
    this.r.usedDissect = true;
    this.ev('Membrane impalpable → vertical incision');
  },
  stepDone(step, score, checks) {
    if (!this.running) return;
    this.r.scores[step] = score; this.r.checks[step] = checks;
    if (step === 'dissect') this.later(() => this.main.setPhase('cut'), 1200);
    if (step === 'scalpel') { this.ev('Opening made and widened'); this.later(() => this.main.setPhase('tube'), 1500); }
    if (step === 'tube') this.later(() => this.end(), 2500);
  },
  ventilated() {
    if (!this.running || this.r.ventAt !== null) return;
    this.r.ventAt = this.r.t;
    this.ev('First breath through the tube — capnography');
  },
  later(fn, ms) { const r = this.r; setTimeout(() => { if (this.running && this.r === r) fn(); }, ms); },

  // ---------------------------------------------------------------------------------------------
  // Physiology (every frame)
  // ---------------------------------------------------------------------------------------------
  update() {
    if (!this.running && !this.after) return;     // (after the end the monitor keeps going: SpO₂ recovering)
    const now = performance.now();
    if (this.pausedAt) return;
    let dt = (now - this.lastNow) / 1000;
    this.lastNow = now;
    const r = this.r;
    // Integrate in small steps so a slow frame does not jump.
    while (dt > 0) {
      const h = Math.min(0.25, dt); dt -= h;
      r.t += h;
      const oxygenating = r.ventAt !== null && r.t - r.ventAt > this.LAG;
      if (!oxygenating) {
        // Falling faster and faster (steep part of the oxyhaemoglobin curve).
        r.spo2 = Math.max(5, r.spo2 - (0.08 + 0.0012 * r.t) * h * r.fast);
      } else {
        const leak = CRIC.Tube.s && CRIC.Tube.s.cuff < CRIC.Tube.CUFF_MIN;
        const target = leak ? 91 : 98;
        r.spo2 += (target - r.spo2) * Math.min(1, 0.09 * h);
        if (r.spo2 >= 90 && r.above90At === null) { r.above90At = r.t; this.ev('SpO₂ back above 90%'); }
      }
      r.min = Math.min(r.min, r.spo2);
      // Heart rate: tachycardia, then bradycardia when profoundly hypoxic, then arrest.
      if (r.arrestAt === null && r.spo2 <= this.ARREST_SPO2) { r.arrestAt = r.t; this.ev('Cardiac arrest (hypoxic) — start CPR'); }
      if (r.arrestAt !== null && !oxygenating) r.hr = 0;
      else if (r.arrestAt !== null) { r.hr = Math.min(96, r.hr + 6 * h); if (r.hr > 60 && !r.rosc) { r.rosc = true; this.ev('Oxygenated with CPR → circulation returning'); } }
      else if (r.spo2 >= 60) r.hr = 112 + (this.START_SPO2 - Math.min(this.START_SPO2, r.spo2)) * 0.45;
      else r.hr = Math.max(30, 122 - (60 - r.spo2) * 2.2);
      if (oxygenating && r.arrestAt === null) r.hr += (95 - r.hr) * Math.min(1, 0.05 * h);
    }
    this.monitor();
    this.beep(now);
    // 2026-12-11: monitor alarms (js/fx.js FX.Alarm) while the CICO clock runs.
    FX.Alarm.vitals(this.running ? { spo2: r.spo2, hr: r.hr, arrest: r.arrestAt !== null && r.hr < 1 } : null);
  },

  monitor() {
    const $ = (id) => document.getElementById(id);
    if (!this.r) return;
    const r = this.r, sp = Math.round(r.spo2);
    $('c-mon-t').textContent = this.clock(r.t);
    const arrest = r.arrestAt !== null && r.hr < 1;
    $('c-mon-s').textContent = arrest ? '--' : sp;
    $('c-mon-h').textContent = arrest ? '0' : Math.round(r.hr);
    $('c-mon').className = (arrest ? 'arrest' : sp >= 90 ? 'ok' : sp >= 80 ? 'warn' : sp >= 65 ? 'bad' : 'bad crit') + ' alarm-box';
    $('c-mon-snd').innerHTML = this.muted ? '&#128263;' : '&#128266;';
    $('c-mon-msg').textContent = arrest ? 'CARDIAC ARREST — CPR' : '';
  },

  // ---------------------------------------------------------------------------------------------
  // Pulse-oximeter tone: one beep per heartbeat, pitch falls with SpO₂
  // ---------------------------------------------------------------------------------------------
  audio() {
    try { this.ac = this.ac || new (window.AudioContext || window.webkitAudioContext)(); if (this.ac.state === 'suspended') this.ac.resume(); } catch (e) { this.ac = null; }
    this.nextBeat = performance.now() + 400;
  },
  beep(now) {
    const r = this.r;
    if (!r || r.hr < 1 || now < this.nextBeat) return;
    this.nextBeat = now + 60000 / Math.max(30, r.hr);
    if (this.muted || FX.muted || !this.ac || document.hidden) return;   // also silent when all sound is off (fx.js)
    const ac = this.ac, o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
    o.type = 'sine';
    o.frequency.value = 260 + 6.2 * Math.max(20, Math.min(100, r.spo2));    // ≈ 880 Hz at 100 %, lower as it falls
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.07, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    o.connect(g); g.connect(ac.destination);
    o.start(t); o.stop(t + 0.14);
  },

  // ---------------------------------------------------------------------------------------------
  // End of the scenario: outcome, timeline, score
  // ---------------------------------------------------------------------------------------------
  end() {
    const r = this.r;
    if (r.ended) return;
    r.ended = true;
    const N = this.main.N, obese = N.tissue > 15;
    const T = r.ventAt;
    let score = 0;
    const pts = [];
    const add = (n, text, ok) => { score += n; pts.push({ ok, text }); };
    // Speed (30)
    if (T <= this.TIME_GOOD) add(30, `First breath at ${this.clock(T)} — fast (≤ ${this.clock(this.TIME_GOOD)})`, true);
    else if (T <= this.TIME_OK) add(20, `First breath at ${this.clock(T)} — good (≤ ${this.clock(this.TIME_OK)})`, true);
    else if (T <= this.TIME_SLOW) add(10, `First breath at ${this.clock(T)} — slow`, false);
    else add(0, `First breath at ${this.clock(T)} — too slow`, false);
    // Outcome (10)
    if (r.arrestAt === null) add(10, `No cardiac arrest (lowest SpO₂ ${Math.round(r.min)}%)`, true);
    else add(0, `Hypoxic cardiac arrest at ${this.clock(r.arrestAt)}`, false);
    // Technique (60): average of the step scores
    const steps = Object.entries(r.scores);
    const avg = steps.length ? steps.reduce((a, [, v]) => a + v, 0) / steps.length : 0;
    const names = { dissect: 'Vertical incision + dissection', scalpel: 'Scalpel', tube: 'Bougie & tube' };
    add(Math.round(avg * 0.6), 'Technique: ' + steps.map(([k, v]) => `${names[k]} ${v}/100`).join(', '), avg >= 70);
    // The right technique for the neck
    if (obese && !r.usedDissect) { score -= 10; pts.push({ ok: false, text: 'Impalpable membrane but no vertical incision (DAS: 8–10 cm vertical incision + finger dissection)' }); }
    if (!obese && r.usedDissect) { score -= 5; pts.push({ ok: false, text: 'Membrane was palpable: the transverse stab alone is quicker' }); }
    score = Math.max(0, Math.min(100, Math.round(score)));
    const grade = score >= 85 ? 'Excellent' : score >= 70 ? 'Good' : score >= 50 ? 'Needs practice' : 'Unsafe — practise the steps';
    this.saveBest(score, T);

    const $ = (id) => document.getElementById(id);
    const neckName = { male: 'average neck (male)', female: 'average neck (female)', obese: `obese neck (${r.tissue || 24} mm of tissue over the membrane), impalpable membrane` }[r.neck];
    $('c-cico-res-title').textContent = `${r.arrestAt === null ? '✔' : '✘'} ${grade} — ${score}/100`;
    $('c-cico-end-card').className = 'c-card ' + (score >= 70 ? 'good' : 'bad');
    $('c-cico-res-text').innerHTML =
      `<p>Patient: ${neckName}. Airway secured, ventilating through a 6.0 cuffed tube.</p>` +
      '<ul class="c-checks">' + pts.map((c) => `<li class="${c.ok ? 'ok' : 'bad'}">${c.text}</li>`).join('') + '</ul>' +
      '<div class="c-label">Timeline</div><ol class="c-time">' + r.log.map((e) => `<li><b>${this.clock(e.t)}</b> ${e.text}</li>`).join('') + '</ol>' +
      '<p class="c-muted">Next in real life: secure the tube, check bilateral chest rise and SpO₂, call for surgical (ENT) help, ' +
      'and document. Debrief the team.</p>';
    $('c-cico-end').hidden = false;
    if (score >= 70 && r.arrestAt === null) FX.success(); else FX.fail();
    this.running = false;
    this.after = true;
    document.body.classList.remove('cico-run');
    document.body.classList.add('cico-after');
    this.monitor();
    this.best();
  },

  saveBest(score, T) {
    try {
      const b = JSON.parse(localStorage.getItem('cricBest') || '{}');
      if (!b.score || score > b.score) { b.score = score; }
      if (!b.time || T < b.time) b.time = T;
      b.runs = (b.runs || 0) + 1;
      localStorage.setItem('cricBest', JSON.stringify(b));
    } catch (e) { /* ignore */ }
  },
  best() {
    let b = {};
    try { b = JSON.parse(localStorage.getItem('cricBest') || '{}'); } catch (e) { /* ignore */ }
    const el = document.getElementById('c-cico-best');
    if (el) el.innerHTML = b.runs ? `Your best: <b>${b.score}/100</b>, fastest first breath <b>${this.clock(b.time)}</b> (${b.runs} run${b.runs > 1 ? 's' : ''}).` : '';
  },
};
