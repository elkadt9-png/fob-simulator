// modmenu.js — user 2026-12-12: every module gets a "☰ <module> menu" button next to Home in its top bar. Home goes to
// the big home page (all modules); this button goes back to the START of the module you are in (its own choices).
//
// Use: <script src="js/modmenu.js" data-name="Laryngoscopy" data-ns="LARYNG"></script>
//   data-ns = the module's global object. If its Main has reset() (DLT, ISO, ILMA, LARYNG) that is called — it returns
//   to the setup step with the same choices. Modules without a setup step (cric, ultrasound, blocks) reload the page,
//   which shows the module's first screen (their choices are kept on this device).
// Leaving a run in progress asks first.

(function () {
  const me = document.currentScript;
  const name = me.dataset.name || 'Module';
  const ns = me.dataset.ns;
  function go() {
    const mod = ns && window[ns], M = mod && mod.Main;
    if (M && typeof M.reset === 'function' && M.phase !== undefined) {
      const busy = M.phase !== 'setup' && M.phase !== 'done';
      if (busy && !window.confirm(`Leave this run and go back to the ${name.toLowerCase()} menu? This run will not be scored.`)) return;
      if (mod.Challenge && mod.Challenge.stop) mod.Challenge.stop();
      document.body.classList.remove('panel-min');
      M.reset();
      if (M.onResize) M.onResize();
      if (M.say) M.say(`${name} menu: make your choices, then Start.`, 'info');
      return;
    }
    if (!window.confirm(`Go back to the start of the ${name.toLowerCase()} module? What you have done on this screen is reset.`)) return;
    location.reload();
  }
  function add() {
    const home = document.querySelector('a[href="index.html"]');
    if (!home || document.getElementById('mod-menu')) return;
    const b = document.createElement('button');
    b.type = 'button'; b.id = 'mod-menu'; b.className = home.className;
    b.title = `Back to the start of this module (${name}): choose again`;
    b.innerHTML = `&#9776; ${name} menu`;
    b.addEventListener('click', go);
    home.insertAdjacentElement('afterend', b);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', add); else add();
})();
