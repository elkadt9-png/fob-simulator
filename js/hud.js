// hud.js — the on-screen readout ("HUD" = heads-up display).

window.FOB = window.FOB || {};

FOB.Hud = {
  init() {
    this.routeEl = document.getElementById('ro-route');
    this.locEl = document.getElementById('ro-loc');
    this.flexEl = document.getElementById('ro-flex');
    this.rotEl = document.getElementById('ro-rot');
    this.depthEl = document.getElementById('ro-depth');
    this.lensEl = document.getElementById('ro-lens');
  },

  setRoute(name) {
    if (this.routeEl) this.routeEl.textContent = name;
  },

  update(scope) {
    if (!this.locEl) return;
    const f = Math.round(scope.flexDeg);
    const r = Math.round(scope.rotDeg);
    this.locEl.textContent = scope.location;
    this.flexEl.textContent = f === 0 ? '0° (neutral)' : `${Math.abs(f)}° ${f > 0 ? 'up' : 'down'}`;
    this.rotEl.textContent = r === 0 ? '0°' : `${Math.abs(r)}° ${r > 0 ? 'clockwise' : 'anticlockwise'}`;
    this.depthEl.textContent = scope.insertionDepth === null
      ? 'outside'
      : `${(scope.insertionDepth / 10).toFixed(1)} cm`; // mm → cm
    // Blood / secretions cases: how smeared the lens is.
    const l = Math.round(FOB.Effects.level * 100);
    this.lensEl.textContent = l < 2 ? 'clear' : `${l}% smeared`;
  },
};
