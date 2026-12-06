// touch.js — on-screen controls for iPhone / iPad (any touch screen).
//
// Layout (phone held sideways):
//   LEFT thumb:  a vertical LEVER for tip flex, like the scope's thumb lever.
//                Slide up = tip up, slide down = tip down. It stays where you leave it.
//                Double-tap the lever to return the tip to neutral.
//   RIGHT thumb: hold-down buttons — ▲ advance, ▼ withdraw, ⟲ / ⟳ rotate.
//                Suction (hold) sits above them (clears blood / secretions from the lens).
//   Top right:   Reset (and the Menu button, from index.html).
//
// It produces the same kind of "command" as the keyboard (see input.js), plus
// flexTarget: the tip angle the lever is set to while you are moving it.
//
// "Pointer events" are the browser's way of reporting fingers (and mouse clicks).
// Each finger has its own id, so several fingers can work at once.

window.FOB = window.FOB || {};

FOB.Touch = {
  enabled: false,
  fingerSets: {},       // which fingers are on each button
  buttons: {},          // 'advance' / 'withdraw' / 'rotL' / 'rotR' → number of fingers holding it
  leverActive: false,   // is a finger on the lever right now?
  leverValue: 0,        // -1 (full down) … +1 (full up)
  onReset: null,

  // Show the touch controls when a finger is the main way of pointing (iPhone, iPad),
  // or when the address ends in ?touch. Touch-screen laptops keep the keyboard layout.
  shouldEnable() {
    return window.matchMedia('(pointer: coarse)').matches || /[?&]touch/.test(location.search);
  },

  init(cfg) {
    this.cfg = cfg;
    if (!this.shouldEnable()) return;
    this.enabled = true;
    document.body.classList.add('touch');

    // Stop iPhone/iPad from zooming, scrolling or selecting text while you use the controls.
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    // (The menu and the end screen are allowed to scroll.)
    document.addEventListener('touchmove', (e) => { if (!e.target.closest('#menu, #end, #docs')) e.preventDefault(); }, { passive: false });
    document.addEventListener('contextmenu', (e) => e.preventDefault());

    // Keep receiving this finger's events even if it slides off the control.
    const capture = (el, e) => { try { el.setPointerCapture(e.pointerId); } catch (err) { /* not critical */ } };

    // Hold-down buttons.
    document.querySelectorAll('#touch [data-btn]').forEach((el) => {
      const name = el.dataset.btn;
      this.buttons[name] = 0;
      const fingers = new Set();
      this.fingerSets[name] = { fingers, el };
      const press = (e) => {
        e.preventDefault();
        capture(el, e);
        fingers.add(e.pointerId);
        this.buttons[name] = fingers.size;
        el.classList.add('down');
      };
      const release = (e) => {
        fingers.delete(e.pointerId);
        this.buttons[name] = fingers.size;
        if (!fingers.size) el.classList.remove('down');
      };
      el.addEventListener('pointerdown', press);
      el.addEventListener('pointerup', release);
      el.addEventListener('pointercancel', release);
      el.addEventListener('lostpointercapture', release);
    });

    // Reset button.
    document.getElementById('t-reset').addEventListener('click', () => {
      this.cancelLever();
      if (this.onReset) this.onReset();
    });

    // Lever.
    const track = document.getElementById('t-lever');
    this.knob = document.getElementById('t-knob');
    this.track = track;
    let lastTap = 0;
    this.leverFinger = null;
    const setFromFinger = (e) => {
      const r = track.getBoundingClientRect();
      const pad = this.knob.offsetHeight / 2;
      const t = (e.clientY - r.top - pad) / (r.height - 2 * pad); // 0 at top, 1 at bottom
      this.leverValue = Math.max(-1, Math.min(1, 1 - 2 * t));
      this.drawKnob();
    };
    track.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const now = performance.now();
      if (now - lastTap < 300) {                      // double-tap → neutral
        this.leverValue = 0; this.leverActive = true; this.drawKnob();
        lastTap = 0;
        return;
      }
      lastTap = now;
      this.leverFinger = e.pointerId;
      capture(track, e);
      this.leverActive = true;
      track.classList.add('down');
      setFromFinger(e);
    });
    track.addEventListener('pointermove', (e) => { if (e.pointerId === this.leverFinger) setFromFinger(e); });
    const leverUp = (e) => {
      if (e.pointerId !== this.leverFinger) return;
      this.leverFinger = null;
      track.classList.remove('down');
      // leverActive stays on until the tip has reached the lever's angle (see update()).
    };
    track.addEventListener('pointerup', leverUp);
    track.addEventListener('pointercancel', leverUp);
  },

  // Let go of every button and the lever (when the menu opens or a case starts).
  releaseAll() {
    for (const name in this.fingerSets) {
      const { fingers, el } = this.fingerSets[name];
      fingers.clear();
      this.buttons[name] = 0;
      el.classList.remove('down');
    }
    this.cancelLever();
  },

  // Stop steering the tip from the lever (e.g. on Reset).
  cancelLever() {
    this.leverActive = false;
    this.leverFinger = null;
    if (this.track) this.track.classList.remove('down');
  },

  // Lever value → tip angle (degrees).
  leverToDeg(v) {
    return v >= 0 ? v * this.cfg.maxFlexUp : v * this.cfg.maxFlexDown;
  },

  drawKnob() {
    const r = this.track.getBoundingClientRect();
    const travel = r.height - this.knob.offsetHeight;
    this.knob.style.transform = `translate(-50%, ${((1 - this.leverValue) / 2) * travel}px)`;
    this.knobDrawn = true;
  },

  getCommand() {
    if (!this.enabled) return null;
    const b = this.buttons;
    return {
      flex: 0,
      rotate: (b.rotR > 0 ? 1 : 0) - (b.rotL > 0 ? 1 : 0),
      advance: (b.advance > 0 ? 1 : 0) - (b.withdraw > 0 ? 1 : 0),
      suction: b.suction > 0,
      flexTarget: this.leverActive ? this.leverToDeg(this.leverValue) : undefined,
    };
  },

  // Every frame: when nobody is touching the lever, the knob shows the actual tip angle
  // (so it follows the keyboard and Reset).
  update(scope) {
    if (!this.enabled) return;
    if (this.leverActive) {
      // Finger lifted and the tip has arrived where the lever is set → hand back to the keyboard.
      const arrived = Math.abs(scope.flexDeg - this.leverToDeg(this.leverValue)) < 0.5;
      if (this.leverFinger === null && arrived) this.leverActive = false;
      return;
    }
    const f = scope.flexDeg;
    const v = f >= 0 ? f / this.cfg.maxFlexUp : f / this.cfg.maxFlexDown;
    if (!this.knobDrawn || Math.abs(v - this.leverValue) > 0.002) { this.leverValue = v; this.drawKnob(); }
  },
};
