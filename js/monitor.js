// monitor.js — R3: the patient MONITOR (SpO2, heart rate, pulse tone) and the rescue decisions.
//
//   Asleep  = anaesthetised and apnoeic after pre-oxygenation: the oxygen reserve runs down from the
//             moment the scope goes in (c.physio.safeApnoea = seconds until SpO2 reaches ~90 %).
//             "Mask ventilate" (button or O) re-oxygenates — fully, partly or hardly at all, depending on
//             the airway (c.physio.maskable) — but costs time and counts as an attempt.
//   Awake   = breathing on nasal oxygen: SpO2 follows how blocked the airway is (c.physio.obstruction),
//             made worse by the scope filling a tight lumen (cork), swelling from wall hits, and
//             laryngospasm (awake.js).
//   SpO2 below 85 % → the "Declare CICO" button appears (can't intubate, can't oxygenate → front of neck).
//   Too low for too long → hypoxic cardiac arrest: the case ends.
//
// The model (simple on purpose): an arterial oxygen pressure PaO2 (mmHg) → saturation by the oxygen–
// haemoglobin dissociation curve (Hill equation, P50 26.8 mmHg, n 2.7). The pulse oximeter shows it
// ~10 s late, as a finger probe does. Every number is an ASSUMPTION — see CLAUDE.md (R3).

window.FOB = window.FOB || {};

FOB.Monitor = {
  P_PREOX: 430,        // mmHg after good pre-oxygenation
  P_SAFE: 60,          // mmHg ≈ SpO2 90 %
  PROBE_DELAY: 10,     // s (time constant of the displayed SpO2)
  AWAKE_TAU: 22,       // s for PaO2 to follow a change in obstruction (awake)
  MASK_TIME: 15,       // s added to the clock for each mask ventilation
  CICO_AT: 85,         // % — the CICO button appears below this
  ARREST_AT: 45,       // % — below this for ARREST_SECONDS → hypoxic cardiac arrest
  ARREST_SECONDS: 6,

  init(onEnd) {
    this.onEnd = onEnd;                 // onEnd('cico' | 'arrest')
    const $ = (id) => document.getElementById(id);
    this.el = $('monitor'); this.spo2El = $('mon-spo2'); this.hrEl = $('mon-hr'); this.heartEl = $('mon-heart');
    this.stateEl = $('mon-state'); this.pleth = $('mon-pleth'); this.ctx = this.pleth.getContext('2d');
    this.maskBtn = $('mon-mask'); this.cicoBtn = $('mon-cico'); this.vlBtn = $('mon-vl'); this.noseBtn = $('mon-nose');
    this.noseBtn.addEventListener('click', () => { if (!FOB.Menu.visible && !FOB.Session.visible) FOB.Main.switchNostril(); });
    this.maskBtn.addEventListener('click', () => this.mask());
    this.vlBtn.addEventListener('click', () => this.vl());
    this.cicoBtn.addEventListener('click', () => this.cico());
  },

  sat(P) { return 100 / (1 + Math.pow(26.8 / Math.max(P, 1), 2.7)); },

  // Awake: PaO2 the patient settles at for a given obstruction (0 … 1). 0 → ~200 mmHg on nasal O2; 1 (nothing gets through) → falls toward arrest.
  awakeTarget(o) { return 18 + 182 * Math.pow(1 - Math.min(1, o), 3); },

  setCase(c) { this.c = c; this.restart(); },

  restart() {
    const c = this.c, ph = c.physio;
    // (R4a deep sedation: starts from before the sedation took hold, then drifts down — prep.js)
    this.P = c.awake ? this.awakeTarget(c.prep && c.prep.deep ? c.prep.obstrBefore : ph.obstruction) : this.P_PREOX;
    this.shown = this.sat(this.P);
    this.hr = ph.hrBase + 18 * ph.stress * (c.awake ? 1 : 0);
    this.swell = 0; this.attempts = 0; this.lowFor = 0; this.ended = false; this.warned = 0;
    this.minSpo2 = 100; this.beat = 0; this.blip = 0; this.wave = new Float32Array(150); this.wx = 0;
    this.lastContacts = 0;
    this.maskBtn.style.display = c.awake ? 'none' : '';
    this.cicoBtn.style.display = 'none';
    this.vlBtn.style.display = 'none';
    // R3b batch 4: deviated septum — the option to withdraw and use the other nostril.
    this.noseBtn.style.display = c.nasal && c.scenario.otherNostril && c.level === 'real' ? '' : 'none';
    this.paint();
  },

  // How blocked the airway is right now (awake).
  obstruction(scope) {
    const ph = this.c.physio;
    let o = ph.obstruction + this.swell;
    const loc = scope.location || '';
    if (ph.cork && ph.cork.regions.some((r) => loc.startsWith(r))) o += ph.cork.add;
    o += FOB.Jaw.obstruction();                          // R3b: awake obese pharynx falls in on breaths in
    if (this.c.prep && this.c.prep.deep) o -= 0.6 * this.c.prep.sedObstr * FOB.Jaw.amount;   // R4a: jaw thrust lifts the sedated tongue
    if (FOB.Awake.spasm > 0) o = 1;                       // laryngospasm: nothing gets through
    return Math.min(1, o);
  },

  update(dt, scope) {
    if (this.ended) return;
    const c = this.c, ph = c.physio, started = FOB.Session.started && !FOB.Session.done;
    // Swelling: every new wall hit in the swollen area (pharynx / larynx) makes it worse.
    const hits = FOB.Contact.contacts;
    if (hits > this.lastContacts && ph.swellOnContact && /^(Oropharynx|Soft palate|Epiglottis|Laryngeal|False vocal|Vocal|Subglottis \(swollen)/.test(scope.location || '')) {
      this.swell = Math.min(0.3, this.swell + ph.swellOnContact * (hits - this.lastContacts));
    }
    this.lastContacts = hits;

    if (c.awake) {
      const target = this.awakeTarget(this.obstruction(scope));
      this.P += (target - this.P) * Math.min(1, dt / this.AWAKE_TAU);
    } else if (started) {
      this.P = Math.max(18, this.P - (this.P_PREOX - this.P_SAFE) / ph.safeApnoea * dt);   // apnoea
    }
    this.shown += (this.sat(this.P) - this.shown) * Math.min(1, dt / this.PROBE_DELAY);
    if (FOB.Session.started) this.minSpo2 = Math.min(this.minSpo2, this.shown);

    // Heart rate: faster with fear and falling SpO2; slows down when it gets very low (pre-arrest).
    const s = this.shown;
    let hrT = ph.hrBase + (c.awake ? 18 * ph.stress : 0) + 40 * Math.max(0, Math.min(1, (94 - s) / 20));
    if (s < 72) hrT = Math.max(25, ph.hrBase + 58 - 4.5 * (72 - s));
    this.hr += (hrT - this.hr) * Math.min(1, dt / 4);

    // Pulse tone: one beep per beat; the pitch falls as the saturation falls (~1 semitone per %).
    this.beat += dt * this.hr / 60;
    if (this.beat >= 1) {
      this.beat -= 1; this.blip = 1;
      if (FOB.Session.started && FX.on && FX.on()) FX.tone(880 * Math.pow(2, (Math.round(s) - 100) / 12), 0.09, 0.05);
    }
    this.blip = Math.max(0, this.blip - dt * 5);

    // R3b: bleeding airway — the option to abandon the fiberoptic for a videolaryngoscope + big suction.
    if (c.vlOption && FOB.Session.started && this.vlBtn.style.display === 'none') this.vlBtn.style.display = '';
    // Alarms and decisions.
    if (s < this.CICO_AT && FOB.Session.started) {
      this.cicoBtn.style.display = '';
      if (this.warned < 2) {
        this.warned = 2;
        FOB.Awake.say(`SpO₂ ${Math.round(s)} % and falling — ${c.awake ? 'withdraw to a wider part, or' : 're-oxygenate (mask), or'} declare CICO`, 'warn');
      }
    } else if (s < 90 && this.warned < 1 && FOB.Session.started) {
      this.warned = 1;
      FOB.Awake.say(`SpO₂ ${Math.round(s)} % — desaturating`, 'warn');
    }
    if (s < this.ARREST_AT) this.lowFor += dt; else this.lowFor = 0;
    if (this.lowFor > this.ARREST_SECONDS || s < 35) { this.ended = true; this.onEnd('arrest'); }
    // 2026-12-11: monitor alarms (js/fx.js FX.Alarm) while a case is running.
    FX.Alarm.vitals(FOB.Session.started && !this.ended ? { spo2: s, hr: this.hr, child: c.age === 'child' } : null);
    this.paint(dt);
  },

  // Mask ventilation (asleep): an attempt — back to oxygen, as far as this airway allows.
  mask() {
    if (this.c.awake || this.ended || FOB.Menu.visible || FOB.Session.visible) return;
    this.attempts++;
    const ph = this.c.physio;
    // R3b: swelling from wall hits makes the mask worse too (up to half as good at the most swelling).
    // R3b: in a bleeding airway each attempt works less (c.physio.maskDecay, ~20 % per attempt).
    const decay = ph.maskDecay ? Math.max(0.2, 1 - ph.maskDecay * (this.attempts - 1)) : 1;
    // R3b batch 3: a jaw thrust held by the assistant opens a floppy airway for the mask (c.jawMask).
    const maskable = Math.min(1, ph.maskable + FOB.Jaw.maskBonus());
    const reach = 60 + (this.P_PREOX - 60) * maskable * decay * (1 - this.swell / 0.6);
    this.P = Math.max(this.P, reach);
    FOB.Session.time += this.MASK_TIME;
    FX.click && FX.click();
    if (this.c.jawMask && !FOB.Jaw.on && maskable < 0.85) FOB.Awake.say('Mask ventilation: the soft tissue falls in — an assistant’s jaw thrust (J) would help', 'warn');
    else if (maskable < 0.4) FOB.Awake.say('Mask ventilation: the chest barely moves — this airway can\'t be ventilated by mask', 'warn');
    else if (maskable < 0.85) FOB.Awake.say('Mask ventilation: difficult, two hands — SpO₂ should recover partly', 'info');
    else FOB.Awake.say('Mask ventilated — re-oxygenating', 'ok');
    if (this.c.fluid === 'blood' && this.c.level === 'real') {
      FOB.Effects.where = null;                       // blood now below the cords too
      setTimeout(() => FOB.Awake.say('The mask drove blood and clots down past the cords', 'warn'), 1500);
    }
    if (this.attempts >= 3) setTimeout(() => FOB.Awake.say('Third attempt — declare failed intubation: wake the patient, or front of neck if you can\'t oxygenate', 'warn'), 2800);
  },

  // Abandon the fiberoptic: videolaryngoscope with large-bore suction (bleeding cases).
  vl() {
    if (this.ended || FOB.Menu.visible || FOB.Session.visible) return;
    this.ended = true;
    this.onEnd('vl');
  },

  cico() {
    if (this.ended) return;
    this.ended = true;
    this.onEnd('cico');
  },

  // Draw the numbers and the little pleth wave.
  paint(dt = 0) {
    const s = Math.round(this.shown);
    this.spo2El.textContent = s;
    this.hrEl.textContent = Math.round(this.hr);
    this.el.className = (s < this.CICO_AT ? 'crit' : s < 90 ? 'warn' : '') + ' alarm-box';   // alarm-box: FX.Alarm flashes it
    this.heartEl.style.opacity = 0.35 + 0.65 * this.blip;
    this.stateEl.textContent = this.c.awake ? 'awake · nasal O₂' : FOB.Session.started ? 'apnoeic' : 'pre-oxygenated';
    if (!dt) return;
    // Pleth: a pulse wave whose height shrinks as perfusion / saturation falls.
    const W = this.pleth.width, H = this.pleth.height, ctx = this.ctx;
    const ph = this.beat, amp = 0.35 + 0.65 * Math.max(0, Math.min(1, (s - 40) / 55));
    const y = Math.exp(-((ph - 0.18) ** 2) / 0.012) + 0.45 * Math.exp(-((ph - 0.45) ** 2) / 0.01);
    const steps = Math.max(1, Math.round(dt * 60));
    for (let k = 0; k < steps; k++) { this.wave[this.wx] = y * amp; this.wx = (this.wx + 1) % W; }
    ctx.clearRect(0, 0, W, H);
    ctx.strokeStyle = s < 90 ? '#ffb0a0' : '#7fd0ff'; ctx.lineWidth = 2; ctx.beginPath();
    for (let i = 0; i < W; i++) {
      const v = this.wave[(this.wx + i) % W];
      const yy = H - 3 - v * (H - 6);
      if (i) ctx.lineTo(i, yy); else ctx.moveTo(i, yy);
    }
    ctx.stroke();
  },
};
