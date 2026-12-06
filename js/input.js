// input.js — turns keyboard presses into a simple "command" for the scope.
//
// A command is three numbers, each from -1 to +1:
//   flex:    +1 = tip up,        -1 = tip down
//   rotate:  +1 = rotate clockwise (right),  -1 = anticlockwise (left)
//   advance: +1 = advance,       -1 = withdraw
//
// Keeping this separate means a game controller can be added later: it just has
// to produce the same three numbers.
//
// The keys (chosen by the user):
//   Shift          = tip flex UP      (either Shift key)
//   Ctrl           = tip flex DOWN    (either Ctrl key)
//   Up / Down      = advance / withdraw
//   Right / Left   = rotate clockwise / anticlockwise
//   R              = reset to the start
//   S (hold)       = suction (blood / secretions scenarios)
//   M              = open the menu
//   F              = fibreoptic honeycomb on / off
//   A              = spray lidocaine (awake patient)

window.FOB = window.FOB || {};

FOB.Input = {
  held: new Set(),        // keys currently held down (e.g. "ShiftLeft", "ArrowUp")
  pressHandlers: {},      // one-shot actions, e.g. { KeyR: resetFunction }

  // Keys the simulator uses. We stop the browser's own reaction to them
  // (for example, the arrows would otherwise scroll the page, and Ctrl+R would reload it).
  GAME_KEYS: ['ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight',
              'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyR', 'KeyL', 'KeyS', 'KeyM', 'KeyF', 'KeyA'],

  MIN_HOLD_MS: 150,       // a quick tap counts as a 0.15 s hold, so taps make small steps
  downAt: {},             // when each key was pressed (milliseconds)
  pressNo: {},            // counts presses of each key, so a delayed release can tell if the key was pressed again

  // Which physical key was pressed? Browsers normally say so in e.code (e.g. "ShiftLeft").
  // Some setups (remote desktop, some laptops / on-screen keyboards) leave it empty, so
  // fall back to the key's name in e.key (e.g. "Shift").
  KEY_NAMES: { Shift: 'ShiftLeft', Control: 'ControlLeft', ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown',
               ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight', r: 'KeyR', R: 'KeyR', l: 'KeyL', L: 'KeyL',
               s: 'KeyS', S: 'KeyS', m: 'KeyM', M: 'KeyM', f: 'KeyF', F: 'KeyF', a: 'KeyA', A: 'KeyA' },
  codeOf(e) {
    return e.code || this.KEY_NAMES[e.key] || e.key || '';
  },

  init() {
    window.addEventListener('keydown', (e) => {
      if (FOB.Docs && FOB.Docs.visible) return;   // reading the manual / anatomy: keys are for the page
      const code = this.codeOf(e);
      if (this.GAME_KEYS.includes(code)) e.preventDefault();
      // Run one-shot actions only on the first press, not on auto-repeat.
      if (!e.repeat && this.pressHandlers[code]) this.pressHandlers[code]();
      if (!e.repeat) {                       // a new press (not the key's auto-repeat)
        this.pressNo[code] = (this.pressNo[code] || 0) + 1;
        this.downAt[code] = performance.now();
      }
      this.held.add(code);
    });
    window.addEventListener('keyup', (e) => {
      const code = this.codeOf(e);
      const press = this.pressNo[code];
      const release = () => { if (this.pressNo[code] === press) this.held.delete(code); };
      // A very quick tap is kept "held" for 0.15 s, so the scope still sees it.
      // The key is ALWAYS released afterwards, unless it was pressed again meanwhile.
      // (Bug fixed: this used to compare clock readings, and if the timer fired a hair
      // early the key was never released, so the scope kept advancing by itself.)
      const heldFor = performance.now() - (this.downAt[code] || 0);
      if (heldFor >= this.MIN_HOLD_MS) release();
      else setTimeout(release, this.MIN_HOLD_MS - heldFor);
    });
    // If the window loses focus (e.g. you Alt-Tab away), forget held keys
    // so the scope doesn't keep moving on its own.
    window.addEventListener('blur', () => this.clear());
    document.addEventListener('visibilitychange', () => this.clear());
  },

  // Forget all held keys (also used when the menu opens or a case starts).
  clear() {
    this.held.clear();
  },

  // Register something to happen once when a key is pressed.
  onPress(code, fn) {
    this.pressHandlers[code] = fn;
  },

  // Read the keys right now and return the command.
  getCommand() {
    const k = this.held;
    const on = (...codes) => (codes.some((c) => k.has(c)) ? 1 : 0);
    return {
      flex:    on('ShiftLeft', 'ShiftRight') - on('ControlLeft', 'ControlRight'),
      rotate:  on('ArrowRight') - on('ArrowLeft'),
      advance: on('ArrowUp') - on('ArrowDown'),
      suction: on('KeyS') === 1,
    };
  },
};
