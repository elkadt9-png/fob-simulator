// prep.js — R4a: AIRWAY PREPARATION before an awake case.
//
// After Start (Patient state = Awake) the menu shows a checklist instead of going straight to the scope:
//   1. Drying agent   — glycopyrrolate: not given / 5 min before (not working yet) / 20 min before.
//   2. Sedation       — none (alert, anxious) / light (calm, talking) / deep (snoring: the pharynx falls in).
//   3. Topical lidocaine (tick any) — nebulised, viscous gargle, atomised to the tongue base / pharynx,
//                       nasal spray. A dose bar shows the running total against the maximum.
//   4. Nose (nasal route) — vasoconstrictor, and serial dilation with lubricated nasal airways 6 → 7 → 8 mm.
// "Prepare the patient" builds the case with these choices and shows what happened (a short log);
// "Start scoping" closes the menu. Every choice carries into the case:
//   • each zone (nose, pharynx, larynx, cords, trachea) gets a NUMBNESS 0…1. ≥ 0.8 = numb from the start;
//     below that a touch sets off the reflex with chance (1 − numbness) (awake.js reflexChance);
//   • a wet airway (no / late glycopyrrolate) dilutes the local anaesthetic (numbness × 0.7 / × 0.85) and
//     saliva collects on the lens;
//   • the prepared lidocaine dose counts toward the maximum (awake.js mg);
//   • sedation changes how much the patient moves and reacts — and deep sedation adds obstruction
//     (a collapsible pharynx: jaw thrust helps), which is dangerous in an already narrow airway;
//   • the largest nasal airway that passed predicts the largest tube that will pass the nose; forcing one
//     (or dilating a congested nose without a vasoconstrictor) can start a NOSEBLEED.
//
// Every number below is an ASSUMPTION for the clinician to check (also listed in CLAUDE.md).

window.FOB = window.FOB || {};

FOB.Prep = {
  // Topical options. mg = adult dose; perKg = child dose (mg/kg). zones = numbness each one gives.
  TOPICAL: {
    neb:    { name: 'Nebulised lidocaine 4 %', how: '5 mL by mask, 10–15 min', mg: 200, perKg: 4,
              zones: { nose: 0.3, pharynx: 0.45, larynx: 0.55, glottis: 0.6, trachea: 0.6 } },
    gargle: { name: 'Viscous lidocaine 2 % gargle', how: '10 mL, gargle and spit', mg: 200, perKg: 0, adultOnly: true,
              zones: { pharynx: 0.7, larynx: 0.15 } },
    atom:   { name: 'Atomised lidocaine 4 %', how: '4 mL to the tongue base and pharynx (MAD)', mg: 160, perKg: 3,
              zones: { pharynx: 0.75, larynx: 0.65, glottis: 0.35 } },
    nose:   { name: 'Nasal lidocaine 4 % spray', how: '3 mL into the chosen nostril', mg: 120, perKg: 2, nasalOnly: true,
              zones: { nose: 0.85, pharynx: 0.25 } },
  },
  GEL_MG: 40,                // lidocaine 2 % gel on the nasal airways (adult)
  DRY: { no: 0.7, late: 0.85, yes: 1 },        // how well the local anaesthetic works in a wet / dry airway
  REFLEX: { none: 1, light: 0.8, deep: 0.55 }, // sedation: how much of the reflex is left
  NUMB_AT: 0.8,              // numbness at or above this = numb from the start
  NPA_OD: (id) => id + 2.3,  // nasal airway: outer diameter (mm) from the size (inner diameter)
  TUBES: [['6.0', 8.4], ['6.5', 8.9], ['7.0', 9.6], ['7.5', 10.2]],   // adult tube size, outer diameter (mm)

  choice: { glyco: 'yes', sed: 'light', topical: ['atom'], vaso: 'yes', dil: 'none', blocks: 'yes' },
  BLOCKS_LAST: 60,           // R4b: nerve blocks done on the blocks page count for 60 min

  // R4b: the nerve blocks saved by blocks.html (if recent enough), or null.
  savedBlocks() {
    try {
      const b = JSON.parse(localStorage.getItem('fobBlocks') || 'null');
      if (!b || !b.mg) return null;
      const min = (Date.now() - b.t) / 60000;
      return min <= this.BLOCKS_LAST ? { ...b, min: Math.max(0, Math.round(min)) } : null;
    } catch (e) { return null; }
  },

  init(onPrepare) {
    this.box = document.getElementById('prep-box');
    this.mainBox = document.querySelector('#menu .m-box');
    this.onPrepare = onPrepare;
    try { Object.assign(this.choice, JSON.parse(localStorage.getItem('fobPrep') || '{}')); } catch (e) { /* ignore */ }
    this.box.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b || b.disabled) return;
      if (b.dataset.pkey) {                          // single choice rows
        this.choice[b.dataset.pkey] = b.dataset.value;
        this.done = false; this.refresh();
      } else if (b.dataset.topical) {                // tick boxes
        const t = this.choice.topical, k = b.dataset.topical;
        this.choice.topical = t.includes(k) ? t.filter((x) => x !== k) : t.concat(k);
        this.done = false; this.refresh();
      }
    });
    document.getElementById('p-back').addEventListener('click', () => this.close());
    document.getElementById('p-go').addEventListener('click', () => this.go());
  },

  // Called by the menu's Start button for an awake case.
  open(menuChoice, onBegin) {
    this.menu = menuChoice;
    this.onBegin = onBegin;
    this.done = false;
    this.mainBox.style.display = 'none';
    this.box.style.display = 'flex';
    this.refresh();
  },

  close() {
    this.box.style.display = 'none';
    this.mainBox.style.display = '';
  },

  weight() { return this.menu.age === 'child' ? 12 : 70; },
  maxMg() { return 9 * this.weight(); },
  allowed(k) {
    const t = this.TOPICAL[k], m = this.menu;
    if (t.nasalOnly && m.route !== 'nasal') return false;
    return true;
  },
  topicalMg(k) {
    const t = this.TOPICAL[k];
    return this.menu.age === 'child' ? Math.round(t.perKg * this.weight()) : t.mg;
  },
  dilationAllowed() { return this.menu.route === 'nasal' && this.menu.age !== 'child'; },
  // The lidocaine this preparation adds up to.
  totalMg(ch = this.choice) {
    let mg = 0;
    for (const k of ch.topical) if (this.allowed(k) && !(this.menu.age === 'child' && this.TOPICAL[k].adultOnly)) mg += this.topicalMg(k);
    if (this.dilationAllowed() && ch.dil !== 'none') mg += this.GEL_MG;
    const nb = this.menu.age !== 'child' && ch.blocks === 'yes' ? this.savedBlocks() : null;
    if (nb) mg += nb.mg;
    return mg;
  },

  // The choices actually used for this route / patient (e.g. no nose options for the oral route).
  effective() {
    const ch = this.choice, nasal = this.menu.route === 'nasal', child = this.menu.age === 'child';
    return {
      glyco: ch.glyco, sed: ch.sed,
      topical: ch.topical.filter((k) => this.allowed(k) && !(child && this.TOPICAL[k].adultOnly)),
      vaso: nasal ? ch.vaso : 'no',
      dil: this.dilationAllowed() ? ch.dil : 'none',
      // R4b: nerve blocks from the blocks page (adults).
      blockData: !child && ch.blocks === 'yes' ? this.savedBlocks() : null,
    };
  },

  // ---- The screen ----
  refresh() {
    const ch = this.choice, m = this.menu, nasal = m.route === 'nasal', child = m.age === 'child';
    const row = (key, label, opts) => `<div class="m-label">${label}</div><div class="p-choices">`
      + opts.map(([v, t, sub]) => `<button data-pkey="${key}" data-value="${v}" class="${ch[key] === v ? 'on' : ''}">${t}${sub ? `<small>${sub}</small>` : ''}</button>`).join('') + '</div>';
    let left = row('glyco', 'Drying agent — glycopyrrolate ' + (child ? '5 µg/kg' : '0.2 mg') + ' IV', [
      ['no', 'Not given'], ['late', '5 min before'], ['yes', '20 min before']]);
    left += row('sed', 'Sedation', [
      ['none', 'None', 'alert'], ['light', 'Light', child ? 'calm, still' : 'calm, talking'], ['deep', 'Deep', 'snoring']]);
    left += '<div class="m-label">Topical lidocaine (tick any)</div><div class="p-multi">';
    for (const k of Object.keys(this.TOPICAL)) {
      const t = this.TOPICAL[k];
      if (!this.allowed(k)) continue;
      const off = child && t.adultOnly;
      left += `<button data-topical="${k}" ${off ? 'disabled' : ''} class="${ch.topical.includes(k) && !off ? 'on' : ''}">`
        + `<span class="p-tick">${ch.topical.includes(k) && !off ? '☑' : '☐'}</span> ${t.name} <b>${off ? '' : this.topicalMg(k) + ' mg'}</b>`
        + `<small>${off ? 'a 2-year-old can’t gargle' : t.how}</small></button>`;
    }
    left += '</div>';
    if (nasal) {
      left += row('vaso', 'Nose — vasoconstrictor (oxymetazoline / phenylephrine)', [['no', 'Not given'], ['yes', 'Given 10 min before']]);
      if (this.dilationAllowed()) left += row('dil', 'Nose — dilate with lubricated nasal airways (lidocaine gel)', [
        ['none', 'No'], ['67', '6 → 7 mm'], ['678', '6 → 7 → 8 mm']]);
    }
    // R4b: nerve blocks (practised / done on the blocks page).
    if (!child) {
      const nb = this.savedBlocks();
      if (nb) left += row('blocks', 'Nerve blocks (from the blocks page)', [['no', 'Don’t use'], ['yes', 'Use them']])
        + `<div class="p-nb">Done ${nb.min} min ago: ${nb.text} — ${nb.mg} mg</div>`;
      left += `<a class="p-blocks-link" href="blocks.html">&#128137; ${nb ? 'Redo the' : 'Do the'} airway nerve blocks (glossopharyngeal, superior laryngeal, transtracheal) &rarr;</a>`;
    }
    document.getElementById('p-left').innerHTML = left;

    // Right side: the patient, the dose bar, and either a reminder of each choice or the log.
    const mg = this.totalMg(), max = this.maxMg(), pct = Math.min(100, (mg / max) * 100);
    let right = `<div class="p-patient">${child ? 'Child, 2 years, 12 kg' : 'Adult, 70 kg lean body weight'} · ${nasal ? 'nasal (' + m.side + ')' : 'oral'} route`
      + `<br>${FOB.Scenarios.get(m.scenario).name}${FOB.Scenarios.get(m.scenario).levels ? ' · ' + (m.level === 'learn' ? 'Learning' : 'Real-life') : ''}</div>`;
    right += `<div class="m-label">Lidocaine prepared</div><div class="p-dose"><div class="p-bar ${mg > max ? 'over' : mg > 0.8 * max ? 'near' : ''}" style="width:${pct}%"></div></div>`
      + `<div class="p-dose-txt">${mg} mg of a ${max} mg maximum (9 mg/kg)${mg > max ? ' — <b>ABOVE THE MAXIMUM</b>' : ''}<br><small>Spray-as-you-go through the scope adds 20 mg per spray.</small></div>`;
    right += `<div id="p-log">${this.done ? this.logHtml : '<div class="p-hint">Choose the preparation, then press <b>Prepare the patient</b>. Everything you choose carries into the case: how wet the airway is, which areas are already numb, how much the patient moves — and how much lidocaine is left for spraying.</div>'}</div>`;
    document.getElementById('p-right').innerHTML = right;
    const go = document.getElementById('p-go');
    go.innerHTML = this.done ? 'Start scoping &#9654;' : 'Prepare the patient';
  },

  go() {
    if (this.done) { FOB.Menu.hide(); return; }
    const eff = this.effective();
    try { localStorage.setItem('fobPrep', JSON.stringify(this.choice)); } catch (e) { /* ignore */ }
    // Build the case with the preparation (anatomy.js calls FOB.Prep.apply).
    this.onBegin({ ...this.menu, prep: eff, glyco: eff.glyco === 'yes' ? 'yes' : 'no', vaso: eff.vaso });
    const c = FOB.debug.kase;
    this.logHtml = '<div class="m-label">What happened</div>' + (c.prep ? c.prep.log : [])
      .map(([k, t]) => `<div class="p-line ${k}">${k === 'ok' ? '✔' : k === 'warn' ? '⚠' : '•'} ${t}</div>`).join('');
    this.done = true;
    this.refresh();
  },

  // ---- Applied to the case while it is built (anatomy.js, after the scenario) ----
  apply(c, p) {
    const log = [], tips = [], rows = [];
    const child = c.age === 'child', real = c.level !== 'learn';
    const pr = { choice: p, log, tips, rows, numb: {}, mg: 0, bleed: false, noseOD: null };
    c.prep = pr;

    // 1. Drying agent.
    if (p.glyco === 'yes') log.push(['ok', 'Glycopyrrolate 20 min ago — mouth dry: the local anaesthetic reaches the mucosa, the lens stays clear.']);
    else {
      log.push(['warn', p.glyco === 'late'
        ? 'Glycopyrrolate only 5 min ago — not working yet (it needs 15–30 min). Still wet.'
        : 'No drying agent — saliva pools in the pharynx; the local anaesthetic is diluted and the lens fogs.']);
      rows.push({ label: p.glyco === 'late' ? 'Drying agent given too late' : 'No drying agent', points: p.glyco === 'late' ? -2 : -3 });
      tips.push('Give glycopyrrolate (adult 0.2 mg IV, child ~5 µg/kg) 15–30 minutes BEFORE topicalisation: a dry mucosa takes up the local anaesthetic and the view stays clear.');
      if (!c.fluid) {           // saliva on the lens (a thick-secretions case already has its own)
        c.fluid = 'secretions';
        c.fluidMild = true;     // no haze in the airway, just drips on the lens (effects.js)
        c.dripEvery = p.glyco === 'late' ? [12, 20] : [7, 12];
        c.smearMul = p.glyco === 'late' ? 0.4 : 0.6;
      }
    }

    // 2. Topical lidocaine → numbness of each zone (combined: 1 − Π(1 − q)), diluted in a wet airway.
    const left = {};
    for (const k of p.topical) {
      const t = this.TOPICAL[k];
      pr.mg += child ? Math.round(t.perKg * 12) : t.mg;
      for (const z in t.zones) {
        let q = t.zones[z];
        if (k === 'gargle' && c.nasal && z === 'pharynx') q = 0.5;   // the gargle reaches the oropharynx, less the nasopharynx
        left[z] = (left[z] ?? 1) * (1 - q);
      }
    }
    // 4a. Nasal dilation (lidocaine gel on the airways numbs the nose too).
    if (p.dil !== 'none') {
      pr.mg += this.GEL_MG;
      left.nose = (left.nose ?? 1) * (1 - 0.6);
    }
    const dry = this.DRY[p.glyco] || 1;
    for (const z of FOB.Awake.ORDER) {
      if (left[z] === undefined || (z === 'nose' && !c.nasal)) continue;   // the oral route never touches the nose
      let q = (1 - left[z]) * dry;
      if (real) q *= 0.88 + Math.random() * 0.2;      // patchy: not every spray lands where it should
      pr.numb[z] = Math.min(1, q);
    }
    // R4b: nerve blocks — injected, so not diluted by a wet airway; they add to the topical numbness.
    if (p.blockData) {
      const z = p.blockData.zones;
      for (const k of Object.keys(z)) if (z[k] > 0) pr.numb[k] = 1 - (1 - (pr.numb[k] || 0)) * (1 - Math.min(1, z[k]));
      pr.mg += p.blockData.mg;
      log.push(['ok', `Nerve blocks (${p.blockData.text}) — ${p.blockData.mg} mg.`]);
    }
    const names = { nose: 'nose', pharynx: 'pharynx', larynx: 'larynx', glottis: 'cords', trachea: 'trachea' };
    const numbNow = Object.keys(pr.numb).filter((z) => pr.numb[z] >= this.NUMB_AT).map((z) => names[z]);
    const partly = Object.keys(pr.numb).filter((z) => pr.numb[z] < this.NUMB_AT && pr.numb[z] >= 0.25).map((z) => names[z]);
    const maxMg = 9 * (child ? 12 : 70);
    if (!p.topical.length && p.dil === 'none' && !p.blockData) {
      log.push(['warn', 'No topical anaesthesia — every area must be sprayed through the scope as you go.']);
      tips.push('Topicalise before you start (nebulised, atomised or gargled lidocaine): spray-as-you-go alone means a coughing, gagging patient.');
    } else {
      if (numbNow.length) log.push(['ok', `Numb already: ${numbNow.join(', ')}.`]);
      if (partly.length) log.push(['info', `Partly numb (may still cough or gag at a touch): ${partly.join(', ')}.`]);
      const none = FOB.Awake.ORDER.filter((z) => (pr.numb[z] ?? 0) < 0.25).filter((z) => z !== 'nose' || c.nasal).map((z) => names[z]);
      if (none.length) log.push(['info', `Not numb: ${none.join(', ')} — spray these as you go (A).`]);
    }
    log.push([pr.mg > maxMg ? 'warn' : 'info', `Lidocaine used: ${pr.mg} mg of ${maxMg} mg maximum`
      + (pr.mg > maxMg ? ' — ABOVE THE MAXIMUM before you have even started.' : ` — ${maxMg - pr.mg} mg (${Math.floor((maxMg - pr.mg) / 20)} sprays) left.`)]);
    if (pr.mg > maxMg) tips.push(`The preparation alone was above the lidocaine maximum (9 mg/kg = ${maxMg} mg). Choose one or two methods that cover the route, not all of them.`);
    else if (pr.mg > 0.8 * maxMg) tips.push('Most of the lidocaine allowance went on the preparation, leaving few sprays for the scope.');

    // 3. Sedation.
    const ph = c.physio;
    const obstructed = ph.obstruction >= 0.15 || !!c.collapse;
    pr.reflex = this.REFLEX[p.sed] ?? 1;
    if (p.sed === 'none') {
      ph.stress = Math.max(ph.stress, 0.4);
      log.push(['info', 'No sedation — alert and anxious: the patient will move now and then. Safest in a threatened airway.']);
    } else if (p.sed === 'light') {
      ph.stress *= 0.4;
      log.push(['ok', `Light sedation — calm${child ? '' : ', talking'}, breathing well, still protecting the airway.`]);
    } else {
      ph.stress = 0;
      pr.obstrBefore = ph.obstruction;                        // the monitor starts here and drifts down (monitor.js)
      pr.sedObstr = obstructed ? 0.27 : 0.12;                 // the part a jaw thrust can partly relieve
      ph.obstruction = Math.min(0.9, ph.obstruction + pr.sedObstr);
      c.collapse = c.collapse
        ? { ...c.collapse, awake: Math.max(c.collapse.awake ?? 0, 0.75) }
        : { ids: ['uvula', 'oro1', 'oro2', 'naso2', 'oroN'], sx: 0.45, sy: 0.6, asleep: 1, awake: 0.6 };
      pr.deep = true;
      if (obstructed) {
        log.push(['warn', 'Deep sedation in an airway that is already narrow — snoring, obstructing, SpO₂ falling. Jaw thrust (J) may help. This is how an awake intubation becomes an emergency.']);
        rows.push({ label: 'Deep sedation in a narrow airway', points: -8 });
        tips.push('In a narrowed airway, sedate minimally (or not at all): the awake patient keeps the airway open. Deep sedation removes that tone — obstruction, apnoea, loss of the airway.');
      } else {
        log.push(['warn', 'Deep sedation — snoring: the pharynx falls in on each breath (jaw thrust J helps). The patient no longer cooperates.']);
        rows.push({ label: 'Deep sedation', points: -3 });
        tips.push('Aim for light sedation (e.g. small doses of midazolam + fentanyl, remifentanil or dexmedetomidine): calm and cooperative, but breathing and keeping the airway open.');
      }
    }

    // 4b. Nose: vasoconstrictor and serial dilation.
    if (c.nasal) {
      if (p.vaso === 'yes') log.push(['ok', 'Vasoconstrictor 10 min ago — the mucosa is shrunken and pale: more room, less bleeding.']);
      else {
        log.push(['info', 'No nasal vasoconstrictor — the mucosa is congested and bleeds easily.']);
        tips.push('Before a nasal intubation, a vasoconstrictor (oxymetazoline or phenylephrine) 10 minutes ahead shrinks the mucosa and reduces bleeding.');
      }
      if (p.dil !== 'none') this.dilate(c, p, pr, real);
    }
    return pr;
  },

  // Serial dilation: each nasal airway a size bigger. It stops at the one that won't pass (don't force);
  // the largest that passed predicts the largest tube that will pass the nose.
  dilate(c, p, pr, real) {
    const log = pr.log, sizes = p.dil === '678' ? [6, 7, 8] : [6, 7];
    const limit = c.tube && c.tube.nose ? c.tube.nose : 10.6;     // no narrowing: the 8 mm airway (OD ~10.3) passes
    const v = p.vaso === 'yes', polyps = c.scenario && c.scenario.id === 'polyps';
    const bleedChance = (forced) => (forced ? (v ? 0.15 : 0.35) : (v ? 0.04 : 0.15)) + (polyps ? 0.2 : 0) - (real ? 0 : 0.05);
    let passed = null;
    for (const id of sizes) {
      const od = this.NPA_OD(id);
      if (od > limit) {
        log.push(['warn', `${id} mm nasal airway (OD ~${od.toFixed(1)} mm) will NOT pass — stopped there, not forced.`]);
        if (Math.random() < bleedChance(true)) pr.bleed = true;
        break;
      }
      passed = id;
      if (id !== sizes[0] && Math.random() < bleedChance(false)) pr.bleed = true;
    }
    if (passed) {
      const od = this.NPA_OD(passed);
      pr.noseOD = od;
      const fits = this.TUBES.filter(([, o]) => o <= od + 0.3).map(([s]) => s);
      log.push(['ok', `Largest nasal airway that passed: ${passed} mm (OD ~${od.toFixed(1)} mm) → a tube up to about that size should pass the nose`
        + (fits.length ? ` (largest: ${fits[fits.length - 1]})` : ' — even a 6.0 may stick') + '.']);
      if (c.tube && c.tube.nose) c.tube.nose += 0.3;          // the stretched mucosa gives a little more room
    } else log.push(['warn', 'Even the 6 mm nasal airway would not pass this side — think about the other nostril or the oral route.']);
    if (pr.bleed) {
      log.push(['warn', 'NOSEBLEED from the dilation — blood will run down the back of the nose.']);
      pr.rows.push({ label: 'Nosebleed from the nasal dilation', points: -5 });
      pr.tips.push(v ? 'The dilation still caused a nosebleed: advance each nasal airway gently, rotating, along the floor of the nose — and stop at the size that will not pass.'
        : 'Dilating a congested nose without a vasoconstrictor caused a nosebleed. Vasoconstrictor first, then gentle serial dilation along the floor; stop at the size that will not pass.');
      if (!c.fluid || c.fluidMild) {
        c.fluid = 'blood'; c.fluidMild = false;
        c.fluidWhere = ['Nostril', 'Nasal', 'Choana', 'Nasopharynx', 'Soft palate', 'Oropharynx'];
        c.dripEvery = [4, 8];
      }
    } else if (passed) pr.tips.push(`Serial nasal dilation stopped at ${passed} mm: it told you the largest tube the nose takes before you even started.`);
  },
};
