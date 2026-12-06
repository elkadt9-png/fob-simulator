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

window.FOB = window.FOB || {};

FOB.Input = {
  held: new Set(),        // keys currently held down (e.g. "ShiftLeft", "ArrowUp")
  pressHandlers: {},      // one-shot actions, e.g. { KeyR: resetFunction }

  // Keys the simulator uses. We stop the browser's own reaction to them
  // (for example, the arrows would otherwise scroll the page, and Ctrl+R would reload it).
  GAME_KEYS: ['ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight',
              'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyR', 'KeyL'],

  MIN_HOLD_MS: 150,       // a quick tap counts as a 0.15 s hold, so taps make small steps
  downAt: {},             // when each key was pressed (milliseconds)

  // Which physical key was pressed? Browsers normally say so in e.code (e.g. "ShiftLeft").
  // Some setups (remote desktop, some laptops / on-screen keyboards) leave it empty, so
  // fall back to the key's name in e.key (e.g. "Shift").
  KEY_NAMES: { Shift: 'ShiftLeft', Control: 'ControlLeft', ArrowUp: 'ArrowUp', ArrowDown: 'ArrowDown',
               ArrowLeft: 'ArrowLeft', ArrowRight: 'ArrowRight', r: 'KeyR', R: 'KeyR', l: 'KeyL', L: 'KeyL' },
  codeOf(e) {
    return e.code || this.KEY_NAMES[e.key] || e.key || '';
  },

  init() {
    window.addEventListener('keydown', (e) => {
      const code = this.codeOf(e);
      if (this.GAME_KEYS.includes(code)) e.preventDefault();
      // Run one-shot actions only on the first press, not on auto-repeat.
      if (!e.repeat && this.pressHandlers[code]) this.pressHandlers[code]();
      if (!this.held.has(code)) this.downAt[code] = performance.now();
      this.held.add(code);
    });
    window.addEventListener('keyup', (e) => {
      // A very quick tap would otherwise be released before the scope even sees it.
      const code = this.codeOf(e);
      const heldFor = performance.now() - (this.downAt[code] || 0);
      if (heldFor >= this.MIN_HOLD_MS) this.held.delete(code);
      else setTimeout(() => { if (this.downAt[code] <= performance.now() - this.MIN_HOLD_MS) this.held.delete(code); },
                      this.MIN_HOLD_MS - heldFor);
    });
    // If the window loses focus (e.g. you Alt-Tab away), forget held keys
    // so the scope doesn't keep moving on its own.
    window.addEventListener('blur', () => this.held.clear());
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
    };
  },
};
