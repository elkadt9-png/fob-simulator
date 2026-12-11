// fx.js — sounds and vibration for EVERY module (fiberoptic, cricothyrotomy, ultrasound, quizzes).
//
// All sounds are made here with the Web Audio API: no sound files, so they work offline too.
// Vibration ("buzz") uses navigator.vibrate: Android phones only — iPhones don't let web pages vibrate.
//
// One setting for the whole app: the 🔔 / 🔕 button on each page (any button with class "fx-btn",
// or #sound-btn on the fiberoptic page) or the V key. Off = no sounds AND no vibration.
// It is remembered on this device (localStorage "fobSound").
//
// Phones only allow sound after the first touch on the page, so the audio is switched on then.
// On an iPhone the ring / silent switch also silences web sounds.
//
// Use:  FX.bump(0.7)  FX.squish()  FX.cough()  FX.gag()  FX.spray()  FX.suction(true/false)
//       FX.chime()  FX.success()  FX.fail()  FX.good()  FX.wrong()  FX.tick()  FX.pop()  FX.click()
//       FX.hiss()  FX.buzz(ms or [pattern])

window.FX = {
  muted: false,
  ac: null,
  last: {},          // when each throttled sound last played (ms)

  init() {
    if (this.ready) return;
    this.ready = true;
    try { this.muted = localStorage.getItem('fobSound') === 'off'; } catch (e) { /* ignore */ }
    this.btns = [...document.querySelectorAll('#sound-btn, .fx-btn')];
    this.btns.forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); this.toggle(); b.blur(); }));
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (e.target && e.target.closest && e.target.closest('input, textarea')) return;
      if (e.key === 'v' || e.key === 'V') this.toggle();
    });
    // Another page (or the quiz inside the reading panel) changed the setting: follow it.
    window.addEventListener('storage', (e) => { if (e.key === 'fobSound') { this.muted = e.newValue === 'off'; this.paint(); } });
    const unlock = () => this.unlock();
    ['pointerdown', 'touchend', 'keydown'].forEach((ev) => window.addEventListener(ev, unlock, { passive: true, capture: true }));
    this.paint();
  },

  unlock() {
    try {
      if (!this.ac) this.ac = new (window.AudioContext || window.webkitAudioContext)();
      if (this.ac.state === 'suspended') this.ac.resume();
      if (!this.primed) {     // iPhone: one silent sample inside the tap really opens the audio
        const s = this.ac.createBufferSource();
        s.buffer = this.ac.createBuffer(1, 1, 22050); s.connect(this.ac.destination); s.start(0);
        this.primed = true;
      }
    } catch (e) { this.ac = null; }
  },

  toggle() {
    this.muted = !this.muted;
    try { localStorage.setItem('fobSound', this.muted ? 'off' : 'on'); } catch (e) { /* ignore */ }
    this.paint();
    if (!this.muted) { this.unlock(); this.chime(); this.buzz(30); }   // a sample, so you know it's on
    else this.suction(false);
  },

  paint() {
    for (const b of this.btns || []) {
      b.innerHTML = this.muted ? '&#128277;' : '&#128276;';      // 🔕 / 🔔
      b.title = this.muted ? 'Sound and vibration OFF — tap to turn on (V)' : 'Sound and vibration ON — tap to turn off (V)';
      b.setAttribute('aria-label', b.title);
      b.classList.toggle('off', this.muted);
    }
  },

  // ---- Building blocks ----------------------------------------------------------------------
  on() { return !this.muted && this.ac && this.ac.state === 'running' && !document.hidden; },
  // Play at most once per `ms` for this key (for things that happen every frame).
  throttle(key, ms) {
    const now = performance.now();
    if (now - (this.last[key] || 0) < ms) return false;
    this.last[key] = now; return true;
  },
  out(vol) { const g = this.ac.createGain(); g.gain.value = vol; g.connect(this.ac.destination); return g; },
  // A tone: frequency f (→ f2), length dur s, peak volume vol, wave type, start delay.
  tone(f, dur, vol, { f2 = f, type = 'sine', at = 0, attack = 0.006 } = {}) {
    const ac = this.ac, t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (f2 !== f) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.out(1));
    o.start(t); o.stop(t + dur + 0.02);
  },
  // Filtered noise: length dur, filter type + frequency (→ f2), Q, peak volume, start delay, attack.
  noise(dur, vol, { filter = 'lowpass', f = 1000, f2 = f, q = 0.7, at = 0, attack = 0.005, shape = 2 } = {}) {
    const ac = this.ac, t = ac.currentTime + at, n = Math.max(1, Math.floor(ac.sampleRate * dur));
    const buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
    const a = Math.max(1, Math.floor(ac.sampleRate * attack));
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.min(1, i / a) * (1 - i / n) ** shape;
    const src = ac.createBufferSource(), fl = ac.createBiquadFilter();
    src.buffer = buf; fl.type = filter; fl.Q.value = q;
    fl.frequency.setValueAtTime(f, t);
    if (f2 !== f) fl.frequency.exponentialRampToValueAtTime(f2, t + dur);
    src.connect(fl); fl.connect(this.out(vol));
    src.start(t);
  },
  // (Phones refuse to vibrate before the first tap on the page, so wait for it.)
  buzz(p) { if (!this.muted && this.primed && navigator.vibrate) try { navigator.vibrate(p); } catch (e) { /* ignore */ } },

  // ---- The sounds ---------------------------------------------------------------------------
  // Scope tip / blade against tissue: a soft low thud (louder with a harder push, 0 … 1).
  bump(strength = 0.5) {
    this.buzz(25);
    if (!this.on()) return;
    const k = 0.5 + 0.5 * Math.max(0, Math.min(1, strength));
    this.tone(150, 0.18, 0.55 * k, { f2: 70 });
    this.noise(0.04, 0.28 * k, { f: 900 });             // phone speakers can't play deep notes: a muffled tap too
  },
  // Mucosal injury / bleeding: a short wet squish.
  squish() {
    this.buzz([60, 40, 90]);
    if (!this.on()) return;
    this.noise(0.28, 0.5, { filter: 'bandpass', f: 1400, f2: 300, q: 4, attack: 0.02, shape: 1.5 });
    this.tone(220, 0.2, 0.15, { f2: 110, type: 'triangle' });
  },
  // Awake patient coughs: two harsh bursts.
  // Stridor (R3): a harsh, high noise on breathing in through a narrow larynx. strength 0 … 1.
  stridor(strength = 0.5) {
    if (!this.on() || !this.throttle('stridor', 1500)) return;
    this.noise(1.1, 0.05 + 0.1 * strength, { filter: 'bandpass', f: 650, f2: 950, q: 6, attack: 0.25, shape: 1 });
    this.tone(330, 1.0, 0.012 + 0.02 * strength, { f2: 380, type: 'sawtooth', attack: 0.25 });
  },
  cough() {
    this.buzz([90, 70, 110]);
    if (!this.on()) return;
    for (const at of [0, 0.24]) {
      this.noise(0.2, 0.55, { filter: 'bandpass', f: 900, f2: 500, q: 1.2, at, attack: 0.008, shape: 2.5 });
      this.tone(160, 0.16, 0.18, { f2: 110, type: 'sawtooth', at });
    }
  },
  // Gag: a lower, longer retching sound.
  gag() {
    this.buzz([140, 60, 140]);
    if (!this.on()) return;
    this.noise(0.45, 0.45, { filter: 'bandpass', f: 380, f2: 600, q: 3, attack: 0.05, shape: 1.2 });
    this.tone(120, 0.42, 0.2, { f2: 150, type: 'sawtooth', attack: 0.05 });
  },
  // Lidocaine spray: a quick hiss.
  spray() {
    if (!this.on()) return;
    this.noise(0.35, 0.17, { filter: 'highpass', f: 3500, attack: 0.02, shape: 1.2 });
  },
  // Suction: a hiss with a gurgle, as long as it is held. suction(true) every frame while held, false to stop.
  suction(onNow) {
    if (onNow && this.on()) {
      if (this.suck) return;
      const ac = this.ac, n = ac.sampleRate, buf = ac.createBuffer(1, n, n), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      const src = ac.createBufferSource(), fl = ac.createBiquadFilter(), g = ac.createGain();
      const lfo = ac.createOscillator(), lg = ac.createGain();
      src.buffer = buf; src.loop = true;
      fl.type = 'bandpass'; fl.frequency.value = 2200; fl.Q.value = 1.4;
      lfo.frequency.value = 7; lg.gain.value = 900;                 // gurgle: the pitch wobbles
      lfo.connect(lg); lg.connect(fl.frequency);
      g.gain.setValueAtTime(0.0001, ac.currentTime); g.gain.exponentialRampToValueAtTime(0.16, ac.currentTime + 0.08);
      src.connect(fl); fl.connect(g); g.connect(ac.destination);
      src.start(); lfo.start();
      this.suck = { src, lfo, g };
    } else if (this.suck) {
      const { src, lfo, g } = this.suck, t = this.ac.currentTime;
      g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
      src.stop(t + 0.12); lfo.stop(t + 0.12);
      this.suck = null;
    }
  },
  // Soft chime: a landmark passed (vocal cords), sound switched on.
  chime() {
    if (!this.on()) return;
    this.tone(880, 0.6, 0.18); this.tone(1320, 0.5, 0.1, { at: 0.07 });
  },
  // Task complete: three rising notes.
  success() {
    this.buzz([40, 60, 40, 60, 80]);
    if (!this.on()) return;
    [523, 659, 784].forEach((f, i) => this.tone(f, 0.45, 0.2, { at: i * 0.12 }));
    this.tone(1046, 0.7, 0.12, { at: 0.36 });
  },
  // Task failed: two falling notes.
  fail() {
    this.buzz([250, 100, 250]);
    if (!this.on()) return;
    this.tone(392, 0.35, 0.22, { type: 'triangle' }); this.tone(262, 0.6, 0.22, { type: 'triangle', at: 0.3 });
  },
  // Right answer / good mark: a short bright "ding-ding".
  good() {
    this.buzz(30);
    if (!this.on()) return;
    this.tone(784, 0.25, 0.18); this.tone(1175, 0.35, 0.16, { at: 0.09 });
  },
  // Wrong answer / wrong place: a low double "bup".
  wrong() {
    this.buzz([80, 60, 80]);
    if (!this.on()) return;
    this.tone(220, 0.14, 0.22, { type: 'triangle' }); this.tone(180, 0.2, 0.22, { type: 'triangle', at: 0.16 });
  },
  // Tiny tick: a landmark under the finger, a checklist step done.
  tick() {
    this.buzz(12);
    if (!this.on()) return;
    this.tone(1900, 0.04, 0.12, { attack: 0.002 });
  },
  // Pop: the blade through the membrane (loss of resistance).
  pop() {
    this.buzz(70);
    if (!this.on()) return;
    this.tone(520, 0.09, 0.45, { f2: 140, attack: 0.002 });
    this.noise(0.03, 0.3, { f: 2500, attack: 0.001 });
  },
  // Click: a tracheal ring under the bougie tip.
  click() {
    this.buzz(18);
    if (!this.on()) return;
    this.noise(0.025, 0.4, { filter: 'bandpass', f: 1800, q: 2, attack: 0.001, shape: 3 });
    this.tone(600, 0.03, 0.12, { attack: 0.001 });
  },
  // Air hiss: cuff inflation (short puffs while held).
  hiss() {
    if (!this.on()) return;
    this.noise(0.18, 0.18, { filter: 'bandpass', f: 2600, q: 0.8, attack: 0.02, shape: 1 });
  },
};

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => FX.init());
else FX.init();

// 2026-12-11: the simulators' top bar (#c-top) wraps to 2-3 rows on a phone held upright. Keep its real height in the
// CSS variable --c-top-h so the side panel (css/cric.css) always starts just below it instead of under it.
(function () {
  const watch = () => {
    const top = document.getElementById('c-top');
    if (!top || !window.ResizeObserver) return;
    const set = () => document.documentElement.style.setProperty('--c-top-h', top.offsetHeight + 'px');
    new ResizeObserver(set).observe(top);
    set();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch); else watch();
})();

// =====================================================================================================================
// 2026-12-11: MONITOR ALARMS for every module with a patient who can deteriorate (user: "as the patient's condition is
// deteriorating we need to hear the alarms and the sounds of the monitors, as in real life").
// Sounds follow the usual theatre-monitor pattern (after IEC 60601-1-8, simplified):
//   level 1 MEDIUM priority (yellow): three rising tones, repeated every 8 s
//   level 2 HIGH priority (red):      ten harsh pulses (3 + 2, pause, 3 + 2), repeated every 4.5 s
//   level 3 CRISIS (arrest):          the high-priority burst every 2.6 s
// Each module calls FX.Alarm.vitals({...}) every frame while a patient is being managed (or FX.Alarm.set(level,
// reason)); if the calls stop (case over, menu open) the alarm stops by itself within 1.5 s.
// The monitor box (any element with class "alarm-box") flashes and shows the reason; tapping it silences the sound
// for one minute, like the alarm-silence key on a real monitor. The 🔔 setting (FX.muted) silences everything.
// THRESHOLDS (ASSUMPTIONS, typical adult defaults): SpO₂ < 90 medium, < 85 high · HR < 50 or > 140 medium,
// < 40 or > 160 high (2-year-old: < 80 or > 180 medium, < 60 or > 200 high) · airway pressure > 35 medium, ≥ 40 high · no CO₂ for 25 s (apnoea) high · systolic < 80
// medium, < 70 high · arrest crisis.
// =====================================================================================================================
FX.Alarm = {
  level: 0, reason: '', next: 0, silentUntil: 0, stale: null, styled: false,

  // Judge a set of vitals (any of them may be missing). null = no patient being monitored.
  vitals(v) {
    if (window.FOB && FOB.Docs && FOB.Docs.visible) v = null;     // reading a page in the side panel: the simulator is paused
    if (!v) { this.set(0, ''); return; }
    let lv = 0, why = '';
    const up = (l, r) => { if (l > lv) { lv = l; why = r; } };
    if (v.arrest) up(3, 'ASYSTOLE — CARDIAC ARREST');
    if (v.spo2 != null) { if (v.spo2 < 85) up(2, `SpO₂ ${Math.round(v.spo2)} % LOW`); else if (v.spo2 < 90) up(1, `SpO₂ ${Math.round(v.spo2)} % low`); }
    if (v.hr != null && !v.arrest) {
      // Small child (v.child): normal heart rate is faster — medium < 80 or > 180, high < 60 or > 200 (ASSUMPTION, toddler).
      const [lo2, lo1, hi1, hi2] = v.child ? [60, 80, 180, 200] : [40, 50, 140, 160];
      if (v.hr < lo2) up(2, `HR ${Math.round(v.hr)} — BRADYCARDIA`); else if (v.hr > hi2) up(2, `HR ${Math.round(v.hr)} — TACHYCARDIA`);
      else if (v.hr < lo1) up(1, `HR ${Math.round(v.hr)} low`); else if (v.hr > hi1) up(1, `HR ${Math.round(v.hr)} high`);
    }
    if (v.paw != null) { if (v.paw >= 40) up(2, `AIRWAY PRESSURE ${Math.round(v.paw)} HIGH`); else if (v.paw > 35) up(1, `Airway pressure ${Math.round(v.paw)} high`); }
    if (v.apnoea != null && v.apnoea >= 25) up(2, `APNOEA ${Math.round(v.apnoea)} s — no CO₂`);
    if (v.bpSys != null) { if (v.bpSys < 70) up(2, `BP ${Math.round(v.bpSys)} systolic — HYPOTENSION`); else if (v.bpSys < 80) up(1, `BP ${Math.round(v.bpSys)} systolic low`); }
    this.set(lv, why);
  },

  set(level, reason) {
    this.style();
    const now = performance.now();
    if (level > this.level) { this.next = 0; if (this.level) this.silentUntil = 0; }   // getting worse: sound at once, even if silenced
    this.level = level; this.reason = reason || '';
    const b = document.body;
    if (b) {
      b.classList.toggle('alarm-1', level === 1); b.classList.toggle('alarm-2', level >= 2);
      b.classList.toggle('alarm-silenced', level > 0 && now < this.silentUntil);
      const txt = level ? `⚠ ${this.reason}${now < this.silentUntil ? ' · 🔕 silenced 1 min' : ''}` : '';
      let seen = false;      // is any monitor box on screen?
      document.querySelectorAll('.alarm-box:not(#fx-alarm-float)').forEach((el) => {
        let tag = el.querySelector(':scope > .fx-alarm-tag');
        if (!tag) { tag = document.createElement('div'); tag.className = 'fx-alarm-tag'; el.appendChild(tag); }
        if (tag.textContent !== txt) tag.textContent = txt;
        // On screen = the middle of the box is really visible (not scrolled off inside the panel, not covered).
        if (!level || seen || !el.offsetParent) return;
        const r = el.getBoundingClientRect(), hit = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
        if (hit && el.contains(hit)) seen = true;
      });
      // No monitor on screen (hidden panel, scrolled away, or none on this page): a floating banner at the top instead.
      let fl = document.getElementById('fx-alarm-float');
      if (level && !seen) {
        if (!fl) { fl = document.createElement('div'); fl.id = 'fx-alarm-float'; fl.className = 'alarm-box'; fl.title = 'Tap to silence for 1 minute'; b.appendChild(fl); }
        fl.hidden = false;
        const t = fl.querySelector('.fx-alarm-tag') || fl.appendChild(Object.assign(document.createElement('div'), { className: 'fx-alarm-tag' }));
        if (t.textContent !== txt) t.textContent = txt;
      } else if (fl) fl.hidden = true;
    }
    clearTimeout(this.stale);
    if (level) this.stale = setTimeout(() => this.set(0, ''), 1500);    // the module stopped reporting
    if (!level || now < this.silentUntil || now < this.next) return;
    this.next = now + (level >= 3 ? 2600 : level === 2 ? 4500 : 8000);
    this.play(level);
  },

  silence(sec = 60) { this.silentUntil = performance.now() + sec * 1000; this.set(this.level, this.reason); },

  play(level) {
    if (!FX.on || !FX.on()) return;
    const C5 = 523.25, E5 = 659.25, G5 = 783.99, C6 = 1046.5;
    if (level === 1) {
      // 2026-12-11: louder (user could not hear them): well above the pulse beep (0.05), like a real monitor.
      [C5, E5, G5].forEach((f, i) => { FX.tone(f, 0.22, 0.24, { type: 'triangle', at: i * 0.26 }); FX.tone(f * 2, 0.22, 0.05, { at: i * 0.26 }); });
      return;
    }
    // high priority: C E G – G C, pause, C E G – G C (square wave = the harsh monitor timbre)
    const burst = [[0, C5], [0.15, E5], [0.3, G5], [0.55, G5], [0.7, C6]];
    [0, 1.15].forEach((o) => burst.forEach(([t, f]) => FX.tone(f, 0.13, 0.13, { type: 'square', at: o + t, attack: 0.004 })));
  },

  // CSS for the flashing monitor and the reason tag (once per page) + tap-to-silence.
  style() {
    if (this.styled || !document.head) return;
    this.styled = true;
    const s = document.createElement('style');
    s.textContent = `
      #fx-alarm-float { position: fixed; right: 12px; top: calc(var(--c-top-h, 52px) + 8px); z-index: 60;
        border-radius: 7px; max-width: 90vw; }
      #fx-alarm-float .fx-alarm-tag { margin: 0; padding: 6px 12px; font-size: 13px; }
      .fx-alarm-tag { display: none; margin-top: 4px; padding: 2px 6px; border-radius: 5px; font: 700 11px/1.3 system-ui, sans-serif;
        letter-spacing: 0.02em; cursor: pointer; }
      body.alarm-1 .fx-alarm-tag, body.alarm-2 .fx-alarm-tag { display: block; }
      body.alarm-1 .fx-alarm-tag { background: #5a4a12; color: #ffe08a; }
      body.alarm-2 .fx-alarm-tag { background: #6b1410; color: #fff; animation: fxAlarmTag 0.7s steps(1) infinite; }
      body.alarm-1 .alarm-box { box-shadow: 0 0 0 2px #e8c45a; }
      body.alarm-2 .alarm-box { animation: fxAlarmBox 0.7s steps(1) infinite; }
      body.alarm-silenced .alarm-box { animation: none; box-shadow: 0 0 0 2px #8a3a34; }
      body.alarm-silenced .fx-alarm-tag { animation: none; }
      @keyframes fxAlarmBox { 0% { box-shadow: 0 0 0 3px #ff4a3a, 0 0 22px rgba(255,74,58,0.7); } 50% { box-shadow: 0 0 0 2px #6b1410; } }
      @keyframes fxAlarmTag { 0% { background: #c0201a; } 50% { background: #6b1410; } }`;
    document.head.appendChild(s);
    document.addEventListener('click', (e) => {
      if (this.level && e.target.closest && e.target.closest('.alarm-box') && !e.target.closest('button')) this.silence(60);
    });
  },
};
