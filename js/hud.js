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
    this.lidoEl = document.getElementById('ro-lido');
    this.numbEl = document.getElementById('ro-numb');
    this.reflexEl = document.getElementById('ro-reflex');
    this.contactEl = document.getElementById('ro-contact');
    this.timeEl = document.getElementById('ro-time');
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
    if (this.timeEl) this.timeEl.textContent = FOB.Session.status();
    // Wall hits and injuries (contact.js).
    if (this.contactEl) this.contactEl.textContent = FOB.Contact.status();
    // Awake patient.
    if (FOB.Awake.active) {
      const st = FOB.Awake.status();
      this.lidoEl.textContent = st.lido;
      this.lidoEl.style.color = st.over ? '#ff8080' : '';
      this.numbEl.textContent = st.numb;
      this.reflexEl.textContent = st.reflexes;
    }
  },
};
