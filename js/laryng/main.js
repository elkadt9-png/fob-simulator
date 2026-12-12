// main.js — 8f-1: the LARYNGOSCOPY + INTUBATION page (laryngoscopy.html), direct laryngoscopy with a curved blade.
//
// Flow (phase):
//   setup → choose the patient and the difficulty, press Start
//   prep  → head position, blade size, pre-oxygenation, nasal oxygen, (collar / in-line hold, suction, cricoid) → drugs
//   lary  → laryngoscope in (on the right, tongue swept left), blade tip to the vallecula, LIFT along the handle;
//           BURP, suction; then the tube (with a stylet) or a bougie (feel the clicks / hold-up, railroad, rotate);
//           between attempts: bag-mask ventilation; Plan B = a supraglottic airway, then stop and think
//   check → laryngoscope out, cuff up, ventilate: capnogram, listen, adjust the depth; a wrong tube comes out
//   done  → score
// Numbers: model.js. Pictures: view.js (what you see), side.js (the side drawing). Sounds and alarms: js/fx.js.
// 8f-2 (2026-12-11): the laryngoscope is chosen in prep — Macintosh (direct), video Macintosh, hyperangulated video
// (with the stylet's shape). The video steps (fog, soiled lens, steering the tube on the screen) are in video.js.

window.LARYNG = window.LARYNG || {};

LARYNG.Main = {
  choice: { kase: 'normal', level: 'learn' },

  start() {
    const $ = (id) => document.getElementById(id);
    try { Object.assign(this.choice, JSON.parse(localStorage.getItem('fobLary') || '{}')); } catch (e) { /* ignore */ }
    if (!LARYNG.Model.CASES.find((k) => k.id === this.choice.kase)) this.choice.kase = 'normal';
    this.el = {
      cases: $('d-cases'), levels: $('d-levels'), brief: $('d-brief'), steps: $('d-steps'), status: $('d-status'),
      actions: $('c-actions'), result: $('d-result'), msg: $('d-msg'), hud: $('d-hud'), pad: $('d-pad'), setup: $('d-setup'),
      mon: $('i-mon'), cap: $('i-cap'),
    };
    LARYNG.View.init($('l-view'));
    LARYNG.Side.init($('l-side'));
    this.el.cases.innerHTML = LARYNG.Model.CASES.map((k) => `<button data-v="${k.id}">${k.name}</button>`).join('');
    this.el.levels.innerHTML = '<button data-v="learn">Learning</button><button data-v="real">Real-life</button>';
    const chips = (el, key) => el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || this.phase !== 'setup') return;
      this.choice[key] = b.dataset.v;
      try { localStorage.setItem('fobLary', JSON.stringify(this.choice)); } catch (er) { /* ignore */ }
      this.reset();
    });
    chips(this.el.cases, 'kase'); chips(this.el.levels, 'level');
    this.el.actions.addEventListener('click', (e) => { const b = e.target.closest('button[data-a]'); if (b && !b.disabled) this.act(b.dataset.a); });
    $('d-panel-toggle').addEventListener('click', () => { document.body.classList.toggle('panel-min'); });
    FX.init();
    // hold buttons (mouse / touch) + keyboard: ↑ deeper, ↓ back, Space lift
    this.held = {};
    this.el.pad.querySelectorAll('[data-p]').forEach((b) => {
      const k = b.dataset.p;
      const on = (e) => { e.preventDefault(); this.held[k] = true; b.classList.add('down'); };
      const off = () => { this.held[k] = false; b.classList.remove('down'); };
      b.addEventListener('pointerdown', on);
      ['pointerup', 'pointerleave', 'pointercancel'].forEach((t) => b.addEventListener(t, off));
    });
    const KEYS = { ArrowUp: 'deep', ArrowDown: 'back', Space: 'lift' };
    window.addEventListener('keydown', (e) => { const k = KEYS[e.code]; if (k && this.m && this.m.in) { e.preventDefault(); this.held[k] = true; } });
    window.addEventListener('keyup', (e) => { const k = KEYS[e.code]; if (k) this.held[k] = false; });
    window.addEventListener('blur', () => { this.held = {}; });
    // 8f-3: reading pages in the slide-in panel (js/docs.js); the simulator pauses while it is open (frame: dt = 0)
    if (window.FOB && FOB.Docs && document.getElementById('docs')) FOB.Docs.init(() => { this.held = {}; this.el.pad.querySelectorAll('.down').forEach((b) => b.classList.remove('down')); }, {
      'lary-manual':  { file: 'laryngoscopy-manual.html',  title: '&#128214; User manual' },
      'lary-anatomy': { file: 'laryngoscopy-anatomy.html', title: '&#129729; Anatomy' },
      'lary-guide':   { file: 'laryngoscopy-guide.html',   title: '&#128216; Clinical guide' },
      'lary-quiz':    { file: 'laryngoscopy-quiz.html',    title: '&#10067; Quiz' },
    });
    this.reset();
    let last = performance.now();
    const loop = (now) => { const dt = Math.min(0.1, (now - last) / 1000); last = now; this.frame(dt); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  },

  kase() { return LARYNG.Model.CASES.find((k) => k.id === this.choice.kase) || LARYNG.Model.CASES[0]; },
  real() { return this.choice.level === 'real'; },

  reset() {
    this.m = null; this.phase = 'setup';
    this.st = { t: 0 }; this.capData = [];
    this.el.result.hidden = true;
    this.say('');
    this.refresh();
  },

  begin() {
    const k = this.kase();
    this.m = LARYNG.Model.create(k, this.choice.level);
    this.m.pos = k.inlineOnly ? null : 'flat';
    this.m.bladeSize = 3;
    this.m.dev = 'mac'; this.m.stylet = 'hockey';
    this.st = { t: 0, tInd: 0, breathT: 0, beatT: 0, lastCO2: 0, co2Seen: 0, checkedCO2: false, bmv: false, earlyBMV: false,
      oesoBreaths: 0, oesoTubes: 0, oesoRecognised: 0, pulledGood: 0, fluidT: 0, leverT: 0, levered: false, passes: [],
      bougieUsed: false, bougieForced: 0, pushedTube: 0, caught: false, rot: false, listened: false, suction: false,
      cricEver: false, burpEver: false, planB: false, crisis: false, sawCords: false };
    this.phase = 'prep';
    this.say(k.collar ? 'Collar on, unstable neck. Get the patient ready before the drugs.' : 'Get the patient ready: position, pre-oxygenation, equipment. Then give the drugs.', 'info');
    this.refresh();
  },

  // ==== Actions ==========================================================================================
  act(a) {
    const m = this.m, st = this.st, k = this.kase(), M = LARYNG.Model;
    switch (a) {
      case 'start': this.begin(); return;
      default: if (m && LARYNG.Video.act(this, a)) { this.refresh(); return; } break;
      case 'again': this.reset(); return;
      // ---- preparation ----
      case 'pFlat': case 'pSniff': case 'pRamp': case 'pInline':
        m.pos = { pFlat: 'flat', pSniff: 'sniff', pRamp: 'ramp', pInline: 'inline' }[a];
        if (k.collar && m.pos !== 'inline') this.say('The neck is unstable: moving the head can injure the cord.', 'warn');
        FX.tick(); break;
      case 'b3': m.bladeSize = 3; FX.click(); break;
      case 'b4': m.bladeSize = 4; FX.click(); break;
      case 'preox': m.preox = true; FX.hiss(); this.say('3 minutes of oxygen through a tight-fitting mask: end-tidal O₂ above 85 %.', 'ok'); break;
      case 'nasal': m.nasal = !m.nasal; FX.click(); if (m.nasal) this.say('Nasal cannula at 15 L/min: oxygen keeps flowing in while the patient is not breathing.', 'info'); break;
      case 'collar': m.collarOpen = true; FX.click(); if (!m.inlineHeld) this.say('Collar front open — the neck is now unprotected. Someone must hold the head in line.', 'warn'); break;
      case 'mils': m.inlineHeld = true; m.pos = 'inline'; FX.click(); this.say('A colleague kneels at the side and holds the head and neck in line.', 'ok'); break;
      case 'suction': st.suction = true; FX.click(); this.say('Large-bore rigid suction switched on, under the pillow.', 'ok'); break;
      case 'cric': m.cric = !m.cric; if (m.cric) st.cricEver = true; FX.click(); break;
      case 'induce': this.induce(); break;
      // ---- laryngoscopy ----
      case 'inR': this.insert(true); break;
      case 'inM': this.insert(false); break;
      case 'out': this.bladeOut(); break;
      case 'burp': m.burp = !m.burp; if (m.burp) st.burpEver = true; FX.click(); break;
      case 'lever': m.lever = !m.lever; FX.click(); if (m.lever) this.say('Rocking the handle back on the upper teeth…', 'warn'); break;
      case 'suck': this.suck(); break;
      case 'tube': this.passTube(); break;
      case 'bougie': this.bougieIn(); break;
      case 'bFeel': this.bougieFeel(); break;
      case 'bPush': st.bougieForced++; FX.bump(0.7); this.say('Pushing against the hold-up: the bougie tip can tear a small bronchus. Stop at the hold-up.', 'warn'); break;
      case 'bOut': m.bougie = null; st.caught = false; FX.tick(); this.say('Bougie out.', 'info'); break;
      case 'rail': this.railroad(false); break;
      case 'railRot': this.railroad(true); break;
      case 'railPush': this.railroad(false, true); break;
      case 'bmv': st.bmv = !st.bmv; if (st.bmv) FX.hiss(); break;
      case 'sad': m.sad = true; st.bmv = false; st.planB = true; FX.tick(); this.say('Supraglottic airway in, cuff up: ventilating through it. Now STOP and think: wake up, or another plan?', 'info'); break;
      // ---- after the tube ----
      case 'toCheck': this.toCheck(); break;
      case 'cuff': m.tube.cuff = true; FX.hiss(); st.co2Seen = 0; st.oesoBreaths = 0; this.say('Cuff up, circuit on, ventilating. Watch the capnogram.', 'info'); break;
      case 'dIn': m.tube.depth += 1; FX.tick(); break;
      case 'dOut': m.tube.depth -= 1; FX.tick(); break;
      case 'listen': this.listen(); break;
      case 'tubeOut': this.tubeOut(); break;
      case 'finish': this.finish(); return;
    }
    this.refresh();
  },

  induce() {
    const m = this.m, st = this.st, k = this.kase(), M = LARYNG.Model;
    if (k.collar && !m.collarOpen) this.say('The collar front is still closed — the mouth will hardly open.', 'warn');
    m.induced = true;
    m.reserve = m.preox ? k.reserve : k.reserve * 0.25;
    if (k.regurg) {
      // rapid sequence: no bag-mask ventilation while the drugs work (≈ 45 s of apnoea already used)
      for (let i = 0; i < 45; i++) M.oxygen(m, 0, 1);
      st.t += 45;
      this.say('Drugs given, cricoid pressure ' + (m.cric ? 'on' : 'not used') + '. 45 seconds later the patient is relaxed — not breathing. Laryngoscopy now.', 'info');
    } else {
      st.t += 60;
      this.say('Drugs given; bag-mask ventilation while they work. 60 seconds later: relaxed. Laryngoscope in.', 'info');
    }
    this.phase = 'lary';
    FX.tick();
  },

  insert(right) {
    const m = this.m, st = this.st, k = this.kase();
    st.bmv = false;
    m.in = true; m.swept = right; m.depth = m.V - 45; m.F = 0;
    m.attempts++; st.bestNow = -2;
    m.direct = false; m.vt = null;
    LARYNG.Video.onInsert(this);
    FX.tick();
    let msg = right ? 'Blade in on the right, the tongue swept to the left. Slide the tip down the tongue toward the vallecula (↑), then LIFT (Space).'
      : 'Blade in the middle of the mouth — the tongue rolls over the right side of the blade.';
    if (m.attempts > 3) msg = `Attempt ${m.attempts}. Guidelines: no more than 3 attempts — each one swells the airway. Consider Plan B.`;
    this.say(msg, m.attempts > 3 || !right ? 'warn' : 'info');
    // full stomach: fluid wells up at the first look (Learning always, Real-life often)
    if (k.regurg && !m.regurgDone && Math.random() < m.regurgP) {
      m.regurgDone = true;
      setTimeout(() => { if (this.m === m && m.in) { m.fluid = 0.9; FX.gag && FX.gag(); this.say('Fluid wells up from the oesophagus and floods the view!', 'warn'); this.refresh(); } }, 2500);
    }
  },

  bladeOut() {
    const m = this.m;
    m.in = false; m.F = 0; m.lever = false;
    if (m.bougie && !m.tube) this.say('Laryngoscope out with the bougie left in: the tube now has to go over it without a view (it catches more often).', 'info');
    FX.tick();
  },

  suck() {
    const m = this.m, st = this.st;
    if (!st.suction) { st.t += 15; this.say('No suction set up — 15 seconds to find and connect it.', 'warn'); st.suction = true; }
    FX.suction ? FX.suction(true) : FX.hiss();
    setTimeout(() => FX.suction && FX.suction(false), 900);
    m.fluid = Math.max(0, m.fluid - 0.5);
    if (!m.fluid) this.say('Fluid cleared.', 'ok');
  },

  // Grade the patient shows RIGHT NOW (blade position + lift + manoeuvres).
  nowGrade() { const v = LARYNG.Model.view(this.m); return LARYNG.Model.grade(v.x); },

  passTube() {
    const m = this.m, st = this.st, M = LARYNG.Model, k = this.kase(), real = this.real();
    const g = this.nowGrade(), gi = M.gi(g);
    st.passes.push(g);
    if (m.fluid > 0.35) { m.aspirated = true; }
    let P = M.P_TUBE[g]; if (m.fluid > 0.35) P *= 0.6;
    const ok = !real && gi <= 1 ? true : Math.random() < P;
    FX.tick();
    if (ok) {
      const d = k.sex === 'M' ? 23 : 21;
      m.tube = { where: 'trachea', depth: gi <= 2 ? d + (real ? Math.round(Math.random() * 2 - 1) : 0) : 19 + Math.round(Math.random() * 9), cuff: false, via: 'stylet' };
      this.say(gi <= 2 ? 'You watched the tube and its cuff pass between the cords.' : 'The tube went in — you could not see where.', gi <= 2 ? 'ok' : 'info');
    } else if (gi <= 1) {
      this.say('The tube catches on the front of the larynx. Pull the stylet back a little and aim at the middle of the glottis — try again.', 'warn');
    } else {
      m.tube = { where: 'oeso', depth: 22 + Math.round(Math.random() * 3), cuff: false, via: 'stylet' };
      st.oesoTubes++;
      this.say(gi >= 3 ? 'The tube went in blind, behind the epiglottis — you could not see where.' : 'The tube slid in past the arytenoids.', 'info');
    }
    m.gradeAtPass = g;
  },

  bougieIn() {
    const m = this.m, st = this.st, M = LARYNG.Model, real = this.real();
    const g = this.nowGrade();
    st.bougieUsed = true; st.passes.push(g);
    // 8f-2: a straight bougie cannot follow a hyperangulated blade's curve well (ASSUMPTION: chance × 0.6)
    const ok = Math.random() < M.P_BOUGIE[g] * (m.dev === 'hyper' ? 0.6 : 1) || (!real && M.gi(g) <= 2 && m.dev !== 'hyper');
    m.bougie = { where: ok ? 'trachea' : 'oeso', d: 22, clicks: ok && (!real || Math.random() < 0.85), heldUp: false };
    st.caught = false;
    FX.tick();
    this.say('Bougie in, its angled tip up behind the epiglottis. Now feel it as you advance it.', 'info');
  },

  bougieFeel() {
    const b = this.m.bougie; if (!b) return;
    b.d += 4;
    FX.tick();
    if (b.where === 'trachea') {
      if (b.d >= 30) { b.heldUp = true; b.d = 30; FX.bump(0.4); this.say(`Held up at about 30 cm${b.clicks ? ' after the clicks' : ''}: the tip has reached a small bronchus. It is in the TRACHEA. Hold it there.`, 'ok'); }
      else this.say(b.clicks ? 'Click… click… click — the tip runs over the tracheal rings.' : 'It goes in smoothly… (no clicks felt).', 'info');
    } else if (b.d >= 38) { b.d = 40; this.say('In to 40 cm — no clicks, no hold-up at all. That is the OESOPHAGUS.', 'warn'); }
    else this.say('It slides in easily… no clicks.', 'info');
  },

  railroad(rot, push) {
    const m = this.m, st = this.st, k = this.kase(), real = this.real();
    const b = m.bougie; if (!b) return;
    FX.tick();
    if (b.where === 'oeso') { m.tube = { where: 'oeso', depth: 24, cuff: false, via: 'bougie' }; st.oesoTubes++; m.bougie = null; this.say('The tube slid down over the bougie. Bougie out.', 'info'); return; }
    let ok;
    if (push) { st.pushedTube++; FX.bump(0.8); ok = Math.random() < 0.5; if (!ok) { this.say('It will not go — pushing harder only bruises the larynx.', 'warn'); return; } }
    else if (rot) { st.rot = true; ok = Math.random() < 0.95; }
    else {
      const pCatch = !real ? (st.caught ? 1 : 1) : m.in ? 0.4 : 0.7;
      ok = Math.random() >= pCatch;
    }
    if (!ok) { st.caught = true; this.say('The tube is held up at the glottis — its bevel catches on the right arytenoid.', 'warn'); return; }
    m.tube = { where: 'trachea', depth: k.sex === 'M' ? 23 : 21, cuff: false, via: 'bougie' };
    m.bougie = null; st.caught = false;
    this.say(rot ? 'Pulled back 2 cm, turned 90° anticlockwise — it slides through. Bougie out, holding the tube.' : 'The tube slid over the bougie into the trachea. Bougie out, holding the tube.', 'ok');
  },

  toCheck() {
    const m = this.m;
    m.in = false; m.F = 0; m.lever = false; m.bougie = null;
    this.phase = 'check';
    this.st.co2Seen = 0; this.st.oesoBreaths = 0;
    m.tube.cuff = true;
    FX.hiss();
    this.say('Laryngoscope out, cuff up, circuit on, ventilating. Watch the capnogram — several breaths.', 'info');
  },

  tubeOut() {
    const m = this.m, st = this.st;
    if (m.tube.where === 'oeso') { if (st.oesoBreaths >= 2 || st.listened) st.oesoRecognised++; this.say('Tube out. Bag-mask ventilation, oxygen, then try again — or Plan B.', 'info'); }
    else { st.pulledGood++; this.say('You took out a tube that was in the trachea.', 'warn'); }
    m.tube = null; st.lastCO2 = 0; st.listened = false;
    this.phase = 'lary'; st.bmv = true;
    FX.tick();
  },

  listen() {
    const m = this.m, st = this.st, M = LARYNG.Model;
    st.listened = true;
    let t;
    if (m.tube && m.tube.cuff) {
      const c = M.depthClass(m);
      t = m.tube.where === 'oeso' ? 'Gurgling over the stomach with each breath; nothing over the chest. The abdomen is swelling.'
        : c === 'bronch' ? 'Breath sounds on the RIGHT only; the left is silent. Airway pressure high.'
          : c === 'shallow' ? 'Breath sounds both sides — and a leak at the mouth with each breath.'
            : 'Equal breath sounds both sides, nothing over the stomach.';
    } else if (m.sad) t = 'Breath sounds both sides through the supraglottic airway, a small leak.';
    else if (st.bmv) t = this.kase().mv > 0.7 ? 'Bag-mask: breath sounds both sides, the chest rises.' : 'Bag-mask: hardly any air entry — a big leak and soft tissue in the way.';
    else t = 'Nothing: the patient is not breathing and not being ventilated.';
    this.say('&#127897; ' + t, 'info');
  },

  // ==== Ventilation now ====================================================================================
  vent() {
    const m = this.m, st = this.st, k = this.kase(), M = LARYNG.Model;
    if (!m) return { v: 0 };
    if (!m.induced) return { v: 1, paw: null, co2: 36, via: 'spont' };
    if (m.tube && m.tube.cuff && this.phase === 'check') {
      if (m.tube.where === 'oeso') return { v: 0, paw: 22, co2: [14, 9, 4][st.oesoBreaths] || 0, via: 'oeso' };
      const c = M.depthClass(m);
      return { v: c === 'bronch' ? 0.45 : c === 'shallow' ? 0.8 : 1, paw: c === 'bronch' ? 37 : 16, co2: 38, via: 'tube' };
    }
    if (m.sad) return { v: k.id === 'as' ? 0.75 : 0.85, paw: 18, co2: 34, via: 'sad' };
    if (st.bmv && !m.in && !m.tube) { const q = k.mv * (m.cric ? 0.8 : 1); return { v: q, paw: q < 0.7 ? 28 : 18, co2: 34 * q, via: 'bmv' }; }
    return { v: 0, paw: null, co2: 0, via: null };
  },

  // ==== Frame ============================================================================================
  frame(dt) {
    if (FOB.Docs && FOB.Docs.visible) dt = 0;
    const m = this.m, st = this.st, M = LARYNG.Model, k = this.kase();
    let view = null;
    if (m && this.phase !== 'setup' && this.phase !== 'done') {
      st.t += dt; if (m.induced) st.tInd += dt;
      // blade and lift (held buttons / keys)
      if (m.in) {
        const h = this.held;
        m.depth = Math.max(0, Math.min(150, m.depth + ((h.deep ? 1 : 0) - (h.back ? 1 : 0)) * 22 * dt));
        m.F = Math.max(0, Math.min(1, m.F + (h.lift ? 0.9 : -1.8) * dt));
        if (m.lever && m.F > 0.3) {
          st.levered = true; st.leverT += dt;
          if (!m.chipped && st.leverT > (this.real() ? 1.5 + Math.random() * 3 : 3)) { m.chipped = true; FX.bump(1); this.say('CRACK — an upper incisor has chipped. Never lever on the teeth: lift along the handle.', 'warn'); }
        }
      }
      LARYNG.Video.tick(this, dt);
      view = M.view(m);
      this.view = view;
      if (m.in) {
        const gi = M.gi(M.grade(view.x));
        if (st.bestNow < 0 || gi < st.bestNow) st.bestNow = gi;
        if (M.gi(m.bestGrade) > gi) m.bestGrade = M.grade(view.x);
        if (gi <= 2) st.sawCords = true;
      }
      // fluid left in the pharynx gets aspirated
      if (m.fluid > 0.3) { st.fluidT += dt; if (st.fluidT > 10 && !m.aspirated) { m.aspirated = true; m.reserve = Math.min(m.reserve, -30); this.say('The fluid has gone into the lungs — aspiration.', 'warn'); } }
      // oxygen and ventilation
      const v = this.vent();
      if (st.bmv && v.via === 'bmv' && k.regurg && !m.tube && m.spo2 >= 92 && m.induced) st.earlyBMV = true;
      M.oxygen(m, v.v, dt);
      if (m.aspirated && v.v > 0) m.spo2 = Math.min(m.spo2, 93);
      // breaths every 5 s → capnogram
      st.breathT += dt;
      if (st.breathT > 5) {
        st.breathT = 0;
        st.lastCO2 = v.via ? v.co2 : 0;
        if (v.via === 'oeso') st.oesoBreaths++;
        if (v.via === 'tube' && v.co2 >= 25) { st.co2Seen++; if (st.co2Seen >= 2) st.checkedCO2 = true; }
      }
      const ph = st.breathT;
      const co2now = v.via && v.via !== 'spont' || (v.via === 'spont') ? (ph > 1.2 && ph < 3.6 ? (st.lastCO2 || (v.via === 'spont' ? 36 : 0)) * Math.min(1, (ph - 1.2) * 3) : 0) : 0;
      this.capData.push(v.via ? co2now : 0); if (this.capData.length > 600) this.capData.shift();
      this.vNow = v;
      // pulse beep (pitch falls with the saturation)
      st.beatT += dt;
      if (st.beatT > 60 / Math.max(30, m.hr)) { st.beatT = 0; if (FX.on && FX.on()) FX.tone(380 + (m.spo2 - 50) * 8, 0.07, 0.04); }
      FX.Alarm.vitals({ spo2: m.spo2, hr: m.hr, bpSys: m.bp, paw: v.paw, apnoea: m.induced ? m.apnoea : null });
      if (m.spo2 < 40 && !st.crisis) { st.crisis = true; this.say('SpO₂ below 40 % and falling: the heart is slowing. Oxygenate NOW.', 'warn'); }
      if (m.spo2 <= 32 && this.phase !== 'done') { this.finish(); return; }
    } else FX.Alarm.vitals(null);
    // pictures
    const showView = m && this.phase !== 'setup';
    LARYNG.View.draw(showView ? {
      x: view ? view.x : -1, zone: m.in ? view.zone : 'out', swept: m.swept, fluid: m.in ? m.fluid : 0, F: m.F, lever: m.lever,
      tube: m.in && m.tube ? m.tube : null, bougie: m.in && m.bougie ? m.bougie : null, chipped: m.chipped, mouth: k.mouth * (k.collar && !m.collarOpen ? 0.6 : 1),
      vl: m.in && LARYNG.Video.is(m) && !m.direct ? m.dev : null, zoom: LARYNG.Video.is(m) ? LARYNG.Video.zoom(m) : 1,
      fog: m.fog || 0, dirty: m.lensDirty, vt: m.in ? m.vt : null,
    } : { zone: 'out', mouth: k.mouth, x: -1 }, dt);
    this.tick = (this.tick || 0) + dt;
    if (this.tick > 0.1) {
      this.tick = 0;
      LARYNG.Side.draw({ pos: m ? m.pos || 'flat' : 'flat', k, x: view ? view.x : -1, inBlade: m && m.in, F: m ? m.F : 0, burp: m && m.burp, cric: m && m.cric,
        collarOpen: m ? m.collarOpen : !k.collar, inlineHeld: m && m.inlineHeld, dev: m && m.dev });
      this.drawMonitor(); this.hud(view);
      this.slow = (this.slow || 0) + 1;
      if (this.slow % 3 === 0) { this.status(); this.steps(); }
    }
  },

  hud(view) {
    const m = this.m, M = LARYNG.Model;
    if (!m || !m.in) { this.el.hud.innerHTML = ''; document.body.classList.remove('blade-in'); return; }
    document.body.classList.add('blade-in');
    const bar = (f, need) => `<span class="l-bar"><i style="width:${Math.round(f * 100)}%"></i>${need != null ? `<u style="left:${Math.round(need * 100)}%"></u>` : ''}</span>`;
    const need = m.need * M.dev(m).need / (m.lever ? 0.55 : 1);
    let h = `<b>Lift</b> ${bar(m.F, this.real() || need > 1 ? null : need)}`;
    if (!this.real()) {
      let z = { tongue: 'on the tongue — go deeper', short: 'short of the vallecula — a little deeper', vall: 'in the vallecula ✔', deep: 'past the vallecula — pull back a little', oeso: 'far too deep — the larynx is lifted away; pull back' }[view.zone];
      if (m.dev === 'hyper' && !m.direct) z = LARYNG.Video.close(m) ? 'TOO CLOSE — the glottis fills the screen; pull back a little' : view.zone === 'short' || view.zone === 'vall' ? 'good — glottis in the upper half of the screen ✔' : z;
      if (m.vt && m.vt.stage !== 'through') { const ty = LARYNG.Video.aim(this); z += `<br>Tube tip: ${Math.abs(m.vt.tx) > 0.09 ? (m.vt.tx > 0 ? 'to the RIGHT — turn left' : 'to the LEFT — turn right') : 'in the middle ✔'}${ty > 0.15 ? ', aiming BELOW the glottis' : ''}`; }
      h += `<br>Blade tip: ${z}<br>View: <b>Cormack–Lehane ${M.grade(view.x)}</b>`;
    }
    if (m.burp) h += '<br><span class="c-muted">BURP on</span>';
    if (m.cric) h += '<br><span class="c-muted">Cricoid pressure on</span>';
    this.el.hud.innerHTML = h;
  },

  // ==== Monitor ==========================================================================================
  drawMonitor() {
    const m = this.m, on = m && this.phase !== 'setup', v = this.vNow || {};
    const sp = on ? Math.round(m.spo2) : '--';
    this.el.mon.querySelector('.m-num').innerHTML =
      `<div class="m-sp${on && m.spo2 < 90 ? ' low' : ''}"><small>SpO₂</small><b>${sp}</b></div>`
      + `<div><small>HR</small><b>${on ? Math.round(m.hr) : '--'}</b></div>`
      + `<div><small>BP</small><b>${on ? Math.round(m.bp) : '--'}</b></div>`
      + `<div><small>EtCO₂</small><b>${on && v.via ? Math.round(this.st.lastCO2 || 0) : 0}</b></div>`
      + `<div class="m-wide"><small>Airway</small>${on ? { tube: 'tube', oeso: 'tube', bmv: 'bag-mask', sad: 'supraglottic airway', spont: 'breathing on their own' }[v.via] || (m.induced ? '<b class="i-alarm">not ventilated</b>' : '—') : '—'}${on && v.paw ? ` · Paw ${v.paw}` : ''}</div>`;
    const cv = this.el.cap, g = cv.getContext('2d'), W = cv.width, H = cv.height;
    g.fillStyle = '#05080a'; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = 1; g.beginPath(); g.moveTo(0, H - 4); g.lineTo(W, H - 4); g.stroke();
    g.strokeStyle = '#f2d27a'; g.lineWidth = 2; g.beginPath();
    const d = this.capData, n = d.length;
    for (let i = 0; i < n; i++) { const x = W - (n - i) * (W / 600), y = H - 4 - d[i] / 50 * (H - 10); i ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke();
    g.fillStyle = '#9aa3ab'; g.font = '10px sans-serif'; g.fillText('CO₂', 4, 11);
  },

  say(text, kind) {
    const e = this.el && this.el.msg; if (!e) return;
    clearTimeout(this.msgTimer);
    if (!text) { e.style.opacity = 0; return; }
    e.innerHTML = text; e.className = kind || ''; e.style.opacity = 1;
    this.msgTimer = setTimeout(() => { e.style.opacity = 0; }, 7000);
  },

  // ==== Panel ============================================================================================
  refresh() {
    const ch = this.choice, e = this.el, k = this.kase();
    const mark = (el, v) => el.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === String(v)));
    mark(e.cases, ch.kase); mark(e.levels, ch.level);
    e.setup.classList.toggle('locked', this.phase !== 'setup');
    e.brief.innerHTML = `<b>${k.op}</b> · ${k.sex === 'F' ? 'Woman' : 'Man'}, ${k.age}, ${k.h} cm, <b>${k.kg} kg</b><p>${k.desc}</p>`;
    this.steps(); this.status(); this.actions();
  },

  steps() {
    const m = this.m, st = this.st, k = this.kase(), ph = this.phase;
    const done = (x) => (x ? ' class="done"' : '');
    if (!m || ph === 'setup') { this.el.steps.innerHTML = '<li>Choose the patient and the difficulty</li><li>Press Start</li>'; return; }
    const s = [];
    s.push(`<li${done(m.induced)}>${k.collar ? 'Collar front open + head held in line' : k.id === 'obese' ? 'Ramp: ear level with the sternum' : 'Sniffing position: pillow, head extended'}</li>`);
    s.push(`<li${done(m.preox)}>Pre-oxygenate${k.nasal ? ' + nasal oxygen' : ''}</li>`);
    if (k.regurg) s.push(`<li${done(st.suction)}>Suction ready</li>`);
    s.push(`<li${done(m.induced)}>Drugs</li>`);
    s.push(`<li${done(m.attempts > 0)}>Blade in on the right, sweep the tongue left</li>`);
    s.push(`<li${done(st.sawCords || m.tube)}>Tip in the vallecula, lift along the handle (BURP if needed)</li>`);
    s.push(`<li${done(m.tube)}>Tube through the cords (or a bougie first)</li>`);
    s.push(`<li${done(ph === 'check')}>Laryngoscope out, cuff up, ventilate</li>`);
    s.push(`<li${done(st.checkedCO2)}>Capnography: CO₂ breath after breath</li>`);
    s.push(`<li${done(st.listened && ph === 'check')}>Listen both sides; tube depth ${k.sex === 'M' ? '22–24' : '20–22'} cm</li>`);
    s.push('<li>Finish</li>');
    this.el.steps.innerHTML = s.join('');
  },

  status() {
    const m = this.m, st = this.st, el = this.el.status;
    if (!m || this.phase === 'setup') { el.innerHTML = ''; return; }
    const t = Math.round(st.tInd), real = this.real();
    let h = `${LARYNG.Video.NAME[m.dev]}${m.dev !== 'hyper' ? ` ${m.bladeSize}` : ''}${m.in ? ' — in' : ''} · attempt ${m.attempts}`;
    if (m.tube) h += `<br>Tube: <b>${m.tube.depth} cm</b> at the teeth${m.tube.cuff && this.phase === 'check' ? ', cuff up' : ''}${!real ? ` <span class="c-muted">(${m.tube.where === 'oeso' ? 'in the OESOPHAGUS' : 'in the trachea'})</span>` : ''}`;
    if (m.bougie) h += `<br>Bougie at ${m.bougie.d} cm${!real ? ` <span class="c-muted">(${m.bougie.where === 'oeso' ? 'oesophagus' : 'trachea'})</span>` : ''}`;
    if (m.sad) h += '<br>Supraglottic airway in';
    if (m.induced) {
      const ap = Math.round(m.apnoea);
      h += `<br>${ap > 2 ? `<b class="i-alarm">Not ventilated ${ap} s</b> · ` : ''}since the drugs ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    }
    el.innerHTML = h;
  },

  actions() {
    const ph = this.phase, m = this.m, st = this.st, k = this.kase();
    const B = (a, label, o = {}) => `<button data-a="${a}"${o.dis ? ' disabled' : ''}${o.cls ? ` class="${o.cls}"` : ''}${o.title ? ` title="${o.title}"` : ''}>${label}</button>`;
    const row = (...b) => `<div class="b-row">${b.join('')}</div>`;
    const lab = (t) => `<div class="c-label">${t}</div>`;
    const on = (x) => (x ? 'on' : '');
    let h = '';
    if (ph === 'setup') h = row(B('start', 'Start &#9654;', { cls: 'c-primary' }));
    else if (ph === 'done') h = row(B('again', '&#8634; Again'));
    else if (ph === 'prep') {
      h += lab('Head position') + row(B('pFlat', 'Flat', { cls: on(m.pos === 'flat') }), B('pSniff', 'Sniffing', { cls: on(m.pos === 'sniff') }))
        + row(B('pRamp', 'Ramped', { cls: on(m.pos === 'ramp') }), B('pInline', 'Neutral', { cls: on(m.pos === 'inline') }));
      if (k.collar) h += lab('Neck') + row(B('collar', m.collarOpen ? 'Collar front open ✔' : 'Open the collar front', { dis: m.collarOpen }), B('mils', m.inlineHeld ? 'Held in line ✔' : 'Hold the head in line', { dis: m.inlineHeld }));
      h += lab('Laryngoscope') + row(B('dMac', 'Macintosh', { cls: on(m.dev === 'mac') }), B('dVmac', 'Video Mac', { cls: on(m.dev === 'vmac') }), B('dHyper', 'Hyperangulated', { cls: on(m.dev === 'hyper') }));
      if (m.dev !== 'hyper') h += row(B('b3', 'Blade 3', { cls: on(m.bladeSize === 3) }), B('b4', 'Blade 4', { cls: on(m.bladeSize === 4) }));
      h += lab('Stylet in the tube') + row(B('sNone', 'None', { cls: on(m.stylet === 'none') }), B('sHock', 'Hockey stick', { cls: on(m.stylet === 'hockey') }), B('sCurve', 'Bent to the blade', { cls: on(m.stylet === 'curved') }));
      if (m.dev !== 'mac') h += row(B('antifog', m.antifog ? 'Lens warmed / anti-fog ✔' : 'Warm the blade / anti-fog', { dis: m.antifog }));
      h += lab('Oxygen') + row(B('preox', m.preox ? 'Pre-oxygenated ✔' : 'Pre-oxygenate 3 min', { dis: m.preox }), B('nasal', m.nasal ? 'Nasal O₂ 15 L/min ✔' : 'Nasal O₂ 15 L/min', { cls: on(m.nasal) }));
      if (k.regurg) h += lab('Full stomach') + row(B('suction', st.suction ? 'Suction ready ✔' : 'Suction on, under the pillow', { dis: st.suction }), B('cric', m.cric ? 'Cricoid pressure ✔' : 'Cricoid pressure', { cls: on(m.cric) }));
      h += row(B('induce', 'Give the drugs &#9654;', { cls: 'c-primary' }));
    } else if (ph === 'lary') {
      if (!m.in) {
        if (!m.sad) {
          h += lab('Laryngoscope') + row(B('inR', 'Blade in — right side, sweep the tongue &#9654;', { cls: 'c-primary' }));
          h += row(B('inM', 'Blade in — midline'));
          h += lab('Oxygen') + row(B('bmv', st.bmv ? 'Bag-mask ventilating ✔' : 'Bag-mask ventilate', { cls: on(st.bmv) }), B('listen', '&#127897; Listen'));
          if (k.regurg || m.cric) h += row(B('cric', m.cric ? 'Cricoid pressure ✔' : 'Cricoid pressure', { cls: on(m.cric) }));
          if (m.bougie) h += lab('Bougie in place') + row(B('rail', 'Railroad the tube'), B('railRot', 'Railroad, turned 90° ↺')) + row(B('bOut', 'Bougie out'));
          h += lab('Plan B') + row(B('sad', 'Supraglottic airway'));
        } else h += lab('Plan B') + row(B('listen', '&#127897; Listen')) + row(B('finish', 'Stop: oxygenating — wake up / next plan &#9654;', { cls: 'c-primary' }));
      } else {
        h += lab('Hold: ▲ deeper · ▼ back · Lift (or ↑ ↓ Space)');
        h += row(B('burp', m.burp ? 'BURP on ✔' : 'BURP (press the larynx)', { cls: on(m.burp), title: 'Backward, Upward, Rightward Pressure on the thyroid cartilage' }), B('lever', m.lever ? 'Levering on the teeth!' : 'Rock back on the teeth', { cls: m.lever ? 'c-warn on' : '' }));
        h += row(B('suck', '&#128167; Suction'), k.regurg || m.cric ? B('cric', m.cric ? 'Cricoid ✔ (release?)' : 'Cricoid pressure', { cls: on(m.cric) }) : '');
        if (m.tube) h += lab('Tube through') + row(B('toCheck', 'Laryngoscope out, cuff up, ventilate &#9654;', { cls: 'c-primary' }));
        else if (m.bougie) {
          h += lab('Bougie') + row(B('bFeel', 'Advance the bougie — feel'), m.bougie.heldUp ? B('bPush', 'Push on', { cls: 'c-warn' }) : '');
          h += row(B('rail', 'Railroad the tube'), st.caught ? B('railRot', 'Pull back 2 cm, turn 90° ↺, advance', { cls: 'c-primary' }) : B('railRot', 'Railroad, turned 90° ↺'));
          if (st.caught) h += row(B('railPush', 'Push harder', { cls: 'c-warn' }));
          h += row(B('bOut', 'Bougie out'));
        } else if (LARYNG.Video.is(m) && !m.direct) h += LARYNG.Video.actions(this, B, row, lab);
        else h += (m.dev === 'vmac' ? row(B('vlDirect', '&#128250; Back to the screen')) : '') + lab('Through the cords') + row(B('tube', 'Pass the tube (stylet) &#9654;', { cls: 'c-primary' }), B('bougie', 'Bougie first'));
        h += row(B('out', 'Laryngoscope out'));
      }
    } else if (ph === 'check') {
      h += lab('Check the tube') + row(B('listen', '&#127897; Listen'), B('tubeOut', 'Tube out', { cls: 'c-warn' }));
      h += lab(`Depth: ${m.tube.depth} cm at the teeth`) + row(B('dOut', '&#9650; Out 1 cm'), B('dIn', '&#9660; In 1 cm'));
      h += row(B('finish', 'Tube confirmed — secure it &#10004;', { cls: st.checkedCO2 ? 'c-primary' : '' }));
    }
    if (ph === 'lary' && !m.sad) h += row(B('finish', '&#10004; Finish'));
    this.el.actions.innerHTML = h;
  },

  // ==== Score ============================================================================================
  finish() {
    const m = this.m, st = this.st, M = LARYNG.Model, k = this.kase();
    if (!m || this.phase === 'done') return;
    const rows = [], tips = [];
    const pen = (label, p) => rows.push({ label, points: -p });
    const ok = (label) => rows.push({ label, points: 0 });
    let cap = 100, head;
    const inT = m.tube && this.phase === 'check';
    const c = inT ? (m.tube.where === 'oeso' ? 'oeso' : M.depthClass(m)) : null;
    const lowS = Math.round(m.low);
    // ---- outcome ----
    if (m.spo2 <= 32) { pen('Severe hypoxia — the heart slowed toward arrest', 90); cap = 5; head = 'Cannot intubate, did not oxygenate ✖';
      tips.push('When intubation is failing, oxygenation comes first: bag-mask between attempts, a supraglottic airway after 3 failed attempts, front-of-neck access if you still cannot oxygenate.'); }
    else if (st.planB && !inT) {
      const easy = M.gi(m.bestGrade) <= 1 && m.attempts < 3;
      if (easy) { pen('Plan B in an airway with a good view — intubation should have worked', 35); cap = 60; head = 'Plan B too early'; }
      else { ok(`Stopped after ${m.attempts} attempt${m.attempts === 1 ? '' : 's'} and oxygenated with a supraglottic airway`); head = 'Safe decision: oxygenating, plan B ✔';
        tips.push('Stopping is a skill. With the patient oxygenated through the supraglottic airway you can wake them up, intubate through it with a scope, or proceed — decided calmly.'); }
    } else if (!inT) { pen('Not intubated, and no other airway', 60); cap = 20; head = 'Not intubated ✖'; }
    else if (c === 'oeso') { pen(st.oesoBreaths >= 2 ? 'Tube in the OESOPHAGUS — the flat capnogram was ignored' : 'Tube in the OESOPHAGUS', 80); cap = 5; head = 'Unrecognised oesophageal intubation ✖';
      tips.push('"No trace = wrong place." A capnogram that fades to flat after a few breaths is the oesophagus. Take the tube out, oxygenate, and try again.'); }
    else if (c === 'bronch') { pen(`Tube ${m.tube.depth} cm — in the right main bronchus`, 25); cap = 65; head = 'Too deep ✖';
      tips.push(`At the teeth, ${k.sex === 'M' ? '22–24 cm for a man' : '20–22 cm for a woman'}. Watch the cuff pass the cords and stop 1–2 cm beyond. One-sided breath sounds and a high pressure mean pull back.`); }
    else if (c === 'shallow') { pen(`Tube ${m.tube.depth} cm — the cuff sits at the cords`, 15); cap = 75; head = 'Too shallow ✖'; }
    else { ok(`Tube in the trachea at ${m.tube.depth} cm`); head = 'Intubated ✔'; }
    if (inT && c !== 'oeso') { if (!st.checkedCO2) { pen('Not confirmed with capnography', 25); cap = Math.min(cap, 60); } else ok('Confirmed: CO₂ breath after breath'); }
    if (st.oesoTubes && st.oesoRecognised) { pen(`Oesophageal intubation, recognised and corrected (${st.oesoTubes}×)`, 10 * st.oesoTubes); }
    if (st.pulledGood) pen('Took out a tube that was in the trachea', 15);
    // ---- the view ----
    rows.push({ label: `Best view: Cormack–Lehane grade ${m.bestGrade}${LARYNG.Video.is(m) ? ' (on the screen)' : ''}`, points: 0, info: true });
    LARYNG.Video.score(this, pen, ok, tips);
    // ---- attempts ----
    if (m.attempts > 3) { pen(`${m.attempts} laryngoscopy attempts (more than 3)`, 25); cap = Math.min(cap, 50);
      tips.push('Each attempt swells and bleeds a little; the fourth look is rarely better than the third. After 3 (a 4th only by someone more experienced): Plan B — oxygenate with a supraglottic airway.'); }
    else if (m.attempts === 3) pen('3 attempts', 10);
    else if (m.attempts === 2) pen('2 attempts', 5);
    // ---- preparation ----
    if (k.collar) {
      if (!m.inlineHeld && m.collarOpen) { pen('Collar opened without anyone holding the neck in line', 30); cap = Math.min(cap, 50); }
      if (m.pos && m.pos !== 'inline') { pen('Head moved out of neutral with an unstable neck', 40); cap = Math.min(cap, 40); tips.push('Unstable cervical spine: the head stays neutral, held in line by a colleague; open the collar front so the mouth can open. Expect a worse view — use BURP and a bougie, not extension.'); }
      if (!m.collarOpen) { pen('Collar front left closed (mouth opening limited)', 10); }
    } else if (k.id !== 'as') {
      const best = k.id === 'obese' ? 'ramp' : 'sniff';
      if (m.pos !== best) {
        pen(`Head position: ${({ flat: 'flat', sniff: 'sniffing', ramp: 'ramped', inline: 'neutral' })[m.pos] || 'not set'}`, k.id === 'obese' ? 12 : 6);
        tips.push(k.id === 'obese' ? 'Obese patients: RAMP them — blankets under the shoulders and head until the ear canal is level with the sternum. It improves the view and the time to desaturation.' : 'Sniffing position: a pillow under the head (neck flexed) and the head extended at the top of the neck. It brings the line of sight closer to the larynx.');
      } else ok(`Head position: ${best === 'ramp' ? 'ramped' : 'sniffing'}`);
    }
    if (!m.preox) { pen('Not pre-oxygenated', k.regurg || k.id === 'obese' ? 20 : 12); tips.push('Three minutes of oxygen through a tight mask (end-tidal O₂ > 85 %) fills the lungs with oxygen: minutes of safe apnoea instead of seconds.'); }
    if (k.nasal && !m.nasal) { pen('No nasal oxygen for a patient who desaturates fast', 5); tips.push('High-flow oxygen through nasal prongs during laryngoscopy keeps the saturation up for longer (apnoeic oxygenation).'); }
    if (k.regurg && !st.suction) pen('Suction not ready before a rapid sequence induction', 5);
    if (st.earlyBMV) { pen('Bag-mask ventilation during a rapid sequence while the saturation was fine', 8); tips.push('Full stomach: avoid inflating the stomach with bag-mask breaths before the tube unless the saturation falls; then gentle, low-pressure breaths.'); }
    if (m.aspirated) { pen('Aspiration of stomach contents', 25); cap = Math.min(cap, 60); tips.push('When fluid floods the view: suction first (big rigid sucker), then pass the tube. A tube passed through a pool of fluid carries it into the lungs.'); }
    // ---- technique ----
    if (m.chipped) { pen('Chipped incisor (levering on the teeth)', 15); }
    else if (st.levered) pen('Levered on the upper teeth', 8);
    if (st.levered) tips.push('Lift ALONG the handle — up and away, toward where the ceiling meets the far wall. Rocking the handle back uses the teeth as a fulcrum: it breaks teeth and gives a worse view.');
    if (st.bougieForced) pen('Pushed the bougie past the hold-up', 10);
    if (st.pushedTube) pen('Forced the tube against the glottis', 10);
    const blindPass = st.passes.filter((g, i) => M.gi(g) >= 3).length && !st.bougieUsed;
    if (blindPass) tips.push('A tube passed when you cannot see the cords is a guess. With grade 2b–3a views use a bougie: the clicks and the hold-up tell you it is in the trachea.');
    if (st.caught && !st.rot) tips.push('A tube held up at the glottis over a bougie: pull back 2 cm, turn it 90° anticlockwise (bevel facing back), advance again.');
    if (!st.burpEver && M.gi(m.bestGrade) >= 2 && !st.planB) tips.push('Poor view? BURP: press the thyroid cartilage Backward, Upward and to the Right — the glottis often comes into view.');
    if (m.cric && M.gi(m.bestGrade) >= 2) tips.push('Cricoid pressure can worsen the view. If the view is poor, ask your assistant to release it while you look (suction ready).');
    // ---- oxygen ----
    if (m.spo2 > 32) {
      if (lowS < 70) { pen(`Lowest SpO₂ ${lowS} %`, 30); cap = Math.min(cap, 50); tips.push('Between attempts: laryngoscope out, bag-mask (or supraglottic airway) until the saturation recovers. Short attempts — 30 seconds, then oxygenate.'); }
      else if (lowS < 80) pen(`Lowest SpO₂ ${lowS} %`, 18);
      else if (lowS < 90) pen(`Lowest SpO₂ ${lowS} %`, 8);
      else ok(`Lowest SpO₂ ${lowS} %`);
    }
    const t = Math.round(st.tInd);
    if (t > 360) pen(`Time from the drugs ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} (over 6 min)`, Math.min(10, Math.floor((t - 360) / 30) + 1));
    if (!tips.length) tips.push('Clean laryngoscopy. Now try Real-life — the view varies from patient to patient, and only your eyes, the bougie and the capnogram tell you where the tube is.');
    this.phase = 'done';
    this.held = {};
    this.showScore(head, rows, tips, cap);
  },

  showScore(head, rows, tips, cap) {
    const lost = rows.reduce((a, r) => a - (r.points || 0), 0);
    const total = Math.max(0, Math.min(cap, 100 - lost));
    const grade = total >= 90 ? 'Excellent' : total >= 75 ? 'Good' : total >= 60 ? 'Satisfactory' : 'Keep practising';
    let best = {};
    try { best = JSON.parse(localStorage.getItem('fobLaryBest') || '{}'); } catch (e) { /* ignore */ }
    const key = `${this.choice.kase}-${this.choice.level}`, prev = best[key];
    if (prev === undefined || total > prev) { best[key] = total; try { localStorage.setItem('fobLaryBest', JSON.stringify(best)); } catch (e) { /* ignore */ } }
    const r = this.el.result;
    r.hidden = false;
    r.innerHTML = `<div class="d-head${cap < 100 || total < 75 ? ' bad' : ''}">${head}</div>`
      + `<div class="d-score"><span>${total}</span><small>${grade}<br>${prev === undefined ? 'First score for this patient' : total > prev ? `New best! (was ${prev})` : `Your best: ${prev}`}</small></div>`
      + `<table>${rows.map((x) => `<tr><td>${x.label}</td><td class="${x.points < 0 ? 'neg' : ''}">${x.points < 0 ? x.points : x.info ? '' : '✔'}</td></tr>`).join('')}</table>`
      + `<ul>${tips.map((x) => `<li>${x}</li>`).join('')}</ul>`;
    if (total >= 90) FX.success(); else if (cap <= 20) FX.fail();
    this.lastScore = { total, rows };
    this.refresh();
    r.scrollIntoView({ behavior: 'smooth', block: 'start' });
  },
};
