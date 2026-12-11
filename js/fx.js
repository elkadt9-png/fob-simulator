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
