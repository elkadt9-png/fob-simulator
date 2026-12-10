// menu.js — the start menu: choose route (oral / nasal), nostril, patient (adult / child)
// and airway scenario, then Start. Opened again with the Menu button or the M key.
//
// The menu remembers the last choices (saved in the browser's "localStorage").

window.FOB = window.FOB || {};

FOB.Menu = {
  visible: false,
  choice: { route: 'oral', side: 'right', age: 'adult', state: 'asleep', scenario: 'normal', level: 'real', glyco: 'no', vaso: 'no' },

  // onStart(choice) is called when Start is pressed; onResume() when Resume is pressed.
  init(onStart, onResume) {
    this.el = document.getElementById('menu');
    this.listEl = document.getElementById('m-scenarios');
    this.descEl = document.getElementById('m-desc');
    this.resumeBtn = document.getElementById('m-resume');
    try { Object.assign(this.choice, JSON.parse(localStorage.getItem('fobChoice') || '{}')); } catch (e) { /* ignore */ }

    // The small choice buttons (route, nostril, patient).
    this.el.querySelectorAll('.m-choices').forEach((group) => {
      group.addEventListener('click', (e) => {
        const btn = e.target.closest('button');
        if (!btn) return;
        this.choice[group.dataset.key] = btn.dataset.value;
        this.refresh();
      });
    });
    this.listEl.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      this.choice.scenario = btn.dataset.value;
      this.refresh();
    });
    document.getElementById('m-start').addEventListener('click', () => {
      try { localStorage.setItem('fobChoice', JSON.stringify(this.choice)); } catch (e) { /* ignore */ }
      // R4a: an awake case goes through the preparation screen first (prep.js); the menu stays open until
      // "Start scoping" there.
      if (this.choice.state === 'awake' && FOB.Prep) { FOB.Prep.open({ ...this.choice }, onStart); return; }
      this.hide();
      onStart({ ...this.choice });
    });
    this.resumeBtn.addEventListener('click', () => { this.hide(); onResume(); });
  },

  show(canResume = false) {
    this.visible = true;
    if (FOB.Prep && FOB.Prep.box) FOB.Prep.close();   // always open on the main page
    this.resumeBtn.style.display = canResume ? '' : 'none';
    this.el.style.display = 'flex';
    document.body.classList.add('menu-open');
    this.refresh();
  },

  hide() {
    this.visible = false;
    this.el.style.display = 'none';
    document.body.classList.remove('menu-open');
  },

  // Redraw the buttons to match the current choices.
  refresh() {
    const ch = this.choice;
    const S = FOB.Scenarios;
    // The chosen scenario may not exist for this route / age (e.g. polyps when oral).
    if (!S.offered(S.get(ch.scenario), ch.route, ch.age)) ch.scenario = 'normal';

    this.el.querySelectorAll('.m-choices').forEach((group) => {
      group.querySelectorAll('button').forEach((b) => {
        b.classList.toggle('on', ch[group.dataset.key] === b.dataset.value);
      });
    });
    document.getElementById('m-side-row').style.display = ch.route === 'nasal' ? '' : 'none';   // no empty gap for the oral route

    // Scenario list, grouped.
    let html = '', group = '';
    for (const s of S.list) {
      if (!S.offered(s, ch.route, ch.age)) continue;
      if (s.group !== group) { group = s.group; html += `<div class="m-group">${group}</div>`; }
      html += `<button data-value="${s.id}" class="${s.id === ch.scenario ? 'on' : ''}">${s.name}</button>`;
    }
    this.listEl.innerHTML = html;
    // Difficulty (R3): only for scenarios that have a real-life and a learning version.
    const sc = S.get(ch.scenario);
    document.getElementById('m-level-row').style.display = sc.levels ? '' : 'none';
    // R3b: preparation choice (thick secretions, real-life): was a drying agent given?
    // (Awake: the preparation screen asks these instead — R4a, prep.js.)
    const asleep = ch.state !== 'awake';
    document.getElementById('m-glyco-row').style.display = asleep && sc.dryChoice && ch.level === 'real' ? '' : 'none';
    document.getElementById('m-vaso-row').style.display = asleep && sc.vasoChoice && ch.level === 'real' && ch.route === 'nasal' ? '' : 'none';
    document.getElementById('m-start').innerHTML = asleep ? 'Start &#9654;' : 'Next: preparation &#9654;';
    this.descEl.textContent = sc.levels && ch.level === 'learn' && sc.descLearn ? sc.descLearn : sc.desc;
  },
};
