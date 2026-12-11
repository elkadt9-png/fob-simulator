// main.js — 8e-1: OTHER LUNG-ISOLATION TECHNIQUES page (iso.html). First device: the BRONCHIAL BLOCKER.
//
// A single-lumen tube is already in. Through a multiport adapter the scope and the blocker go down it side by
// side. You:
//   1. look out of the tube at the carina,
//   2. steer the blocker into the main bronchus of the lung to be collapsed
//        steerable tip: rotate the angled tip toward that bronchus and advance;
//        wire loop:     put the scope into that bronchus, railroad the blocker off it, scope back to the carina,
//   3. set the depth: the top of the balloon just below the carina (on the right ABOVE the upper lobe opening),
//   4. let the lung empty (disconnect for ~30 s), then inflate the balloon under vision until it seals,
//   5. listen, turn the patient to lateral, look again (blockers slip out easily — into the trachea is a disaster),
//   6. finish → score.
// Reuses the FOB scope picture, the DLT page's bronchial tree (js/dlt/tree.js) and patients.
// Scope keys as in the FOB simulator: ↑/↓ advance/withdraw, ←/→ rotate, Shift/Ctrl tip up/down, L labels.
// 8e-2: two more devices — the RIGHT double-lumen tube (js/iso/rdlt.js + rtube.js) and a single-lumen tube pushed
// into one main bronchus (js/iso/slt.js). They are "device controllers": when one is chosen, this file hands
// it the device-specific parts (cases, buttons, steps, status, checks, score) and keeps the shared parts
// (3D scene, scope, panel, messages, score card, front-view drawing). The blocker code below stays as it was.

window.ISO = window.ISO || {};

ISO.Main = {
  choice: { kase: 'left', level: 'real', tech: 'steer', dev: 'blocker', fr: 39 },
  // The device controller in use (null = the bronchial blocker, handled in this file).
  dev() {
    const D = { rdlt: ISO.RDLT, slt: ISO.SLT }[this.choice.dev] || null;
    if (D) D.M = this;
    return D;
  },

  CASES: [
    { id: 'left', name: 'Left lung', op: 'Left upper lobectomy (VATS)', target: 'left', pt: 'std', ett: 8.0,
      desc: 'Standard adult, intubated with an 8.0 single-lumen tube. Your colleague prefers a blocker to a double-lumen tube. Collapse the LEFT lung.' },
    { id: 'right', name: 'Right lung', op: 'Right lower lobectomy (VATS)', target: 'right', pt: 'std', ett: 8.0,
      desc: 'Collapse the RIGHT lung. The right upper lobe opening is only about 2 cm below the carina: the balloon must sit in the right main bronchus ABOVE it, or the upper lobe stays inflated in the surgeon\'s way.' },
    { id: 'diff', name: 'Difficult airway', op: 'Left VATS wedge resection', target: 'left', pt: 'small', ett: 7.0,
      desc: 'Small woman with a known difficult airway: an awake fibreoptic intubation put in a 7.0 tube. A double-lumen tube now would mean losing the airway. Narrow left main bronchus — little room beside the scope.' },
    { id: 'trach', name: 'Tracheostomy', op: 'Right lung biopsy (VATS)', target: 'right', pt: 'std', ett: 8.0, trach: true,
      desc: 'Long-term tracheostomy. A double-lumen tube is far too long from the stoma to the carina; the blocker goes through the tracheostomy tube. Its tip lies closer to the carina — less room to steer.' },
  ],

  start() {
    const $ = (id) => document.getElementById(id);
    $('loading').style.display = 'none';
    try { Object.assign(this.choice, JSON.parse(localStorage.getItem('fobIso') || '{}')); } catch (e) { /* ignore */ }
    if (!this.dev() && this.choice.dev !== 'blocker') this.choice.dev = 'blocker';
    if (!this.cases().find((k) => k.id === this.choice.kase)) this.choice.kase = this.cases()[0].id;
    const cfg = FOB.config;
    this.app = $('app');
    const box = () => ({ w: this.app.clientWidth || 1, h: this.app.clientHeight || 1 });
    FOB.ScopeView.box = box;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(box().w, box().h);
    this.app.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000000);
    const camera = new THREE.PerspectiveCamera(cfg.camera.fov, box().w / box().h, cfg.camera.near, cfg.camera.far);
    scene.add(camera);
    const L = cfg.light;
    const spot = new THREE.SpotLight(0xfff1e0, L.intensity * L.spread * 0.8, 0, THREE.MathUtils.degToRad(70), 1, L.decay);
    spot.target.position.set(0, 0, -1);
    camera.add(spot, spot.target);
    camera.add(new THREE.PointLight(0xfff1e0, L.intensity * (1 - L.spread) * 0.8, 0, L.decay));
    scene.add(new THREE.AmbientLight(0xffffff, 0.02));
    FOB.ScopeView.init(renderer, cfg.view);
    FOB.ScopeView.resize(camera);
    Object.assign(this, { renderer, scene, camera });
    FOB.Input.init();
    FOB.Labels.init();
    FOB.Awake = FOB.Awake || { say: (m) => this.say(m, 'info') };

    this.el = {
      cases: $('d-cases'), levels: $('d-levels'), techs: $('d-techs'), brief: $('d-brief'), steps: $('d-steps'), status: $('d-status'),
      actions: $('c-actions'), result: $('d-result'), schema: $('d-schema'), schemaBox: $('d-schema-box'), msg: $('d-msg'),
      hud: $('d-hud'), pad: $('d-pad'), setup: $('d-setup'), noview: $('d-noview'), devs: $('d-devs'),
      techLabel: $('d-tech-label'), title: $('i-sub'), schemaLabel: $('d-schema-label'),
    };
    this.el.levels.innerHTML = '<button data-v="learn">Learning</button><button data-v="real">Real-life</button>';
    this.buildChips();
    const chips = (el, key) => el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || b.disabled || this.phase !== 'setup') return;
      const k = b.dataset.k || key;
      this.choice[k] = k === 'fr' ? Number(b.dataset.v) : b.dataset.v;
      if (k === 'dev') {                       // new device: its first patient and technique
        this.choice.kase = this.cases()[0].id;
        const D = this.dev();
        this.choice.tech = D ? D.TECHS[0].v : 'steer';
        this.buildChips();
      }
      if (k !== 'tech' && k !== 'fr') this.newPatient();
      this.save(); this.reset();
    });
    chips(this.el.devs, 'dev'); chips(this.el.cases, 'kase'); chips(this.el.levels, 'level'); chips(this.el.techs, 'tech');
    this.el.actions.addEventListener('click', (e) => { const b = e.target.closest('button[data-a]'); if (b && !b.disabled) this.act(b.dataset.a); });
    this.el.noview.addEventListener('click', (e) => { const b = e.target.closest('button[data-a]'); if (b) this.act(b.dataset.a); });
    $('d-panel-toggle').addEventListener('click', () => { document.body.classList.toggle('panel-min'); this.onResize(); });
    FX.init();
    this.padHeld = {};
    this.el.pad.querySelectorAll('[data-p]').forEach((b) => {
      const k = b.dataset.p;
      const on = (e) => { e.preventDefault(); this.padHeld[k] = true; b.classList.add('down'); };
      const off = () => { this.padHeld[k] = false; b.classList.remove('down'); };
      b.addEventListener('pointerdown', on);
      ['pointerup', 'pointerleave', 'pointercancel'].forEach((t) => b.addEventListener(t, off));
    });
    FOB.Input.onPress('KeyL', () => { if (this.scope) FOB.Labels.toggle(); });
    $('d-labels').addEventListener('click', () => { if (this.scope) FOB.Labels.toggle(); });
    window.addEventListener('resize', () => this.onResize());
    // 8e-3: manual, anatomy, clinical guide and quiz in the slide-in panel (js/docs.js). Opening it lets go of
    // held buttons; the simulator pauses while it is open (frame()).
    FOB.Docs.init(() => { for (const k in this.padHeld) this.padHeld[k] = false; this.el.pad.querySelectorAll('.down').forEach((b) => b.classList.remove('down')); }, {
      'iso-manual':  { file: 'iso-manual.html',  title: '&#128214; User manual' },
      'dlt-anatomy': { file: 'dlt-anatomy.html', title: '&#129729; Bronchial tree anatomy' },
      'iso-guide':   { file: 'iso-guide.html',   title: '&#128216; Clinical guide' },
      'iso-quiz':    { file: 'iso-quiz.html',    title: '&#10067; Quiz' },
    });
    this.newPatient();
    this.reset();
    const clock = new THREE.Clock();
    renderer.setAnimationLoop(() => this.frame(Math.min(clock.getDelta(), 0.1)));
  },

  save() { try { localStorage.setItem('fobIso', JSON.stringify(this.choice)); } catch (e) { /* ignore */ } },
  onResize() { const { w, h } = FOB.ScopeView.size(); this.renderer.setSize(w, h); FOB.ScopeView.resize(this.camera); },
  cases() { const D = this.dev(); return D ? D.CASES : this.CASES; },
  kase() { return this.cases().find((k) => k.id === this.choice.kase) || this.cases()[0]; },

  // Device / patient / technique chips for the chosen device.
  buildChips() {
    const D = this.dev(), e = this.el;
    e.devs.innerHTML = [['blocker', 'Bronchial blocker'], ['rdlt', 'Right DLT'], ['slt', 'Tube into one bronchus']]
      .map(([v, n]) => `<button data-v="${v}">${n}</button>`).join('');
    e.cases.innerHTML = this.cases().map((k) => `<button data-v="${k.id}">${k.name}</button>`).join('');
    let t;
    if (!D) t = '<button data-v="steer">Steerable tip<small>rotate the angled tip toward the bronchus</small></button>'
      + '<button data-v="loop">Wire loop<small>scope into the bronchus, slide the blocker off it</small></button>';
    else {
      t = D.TECHS.map((x) => `<button data-k="${x.k}" data-v="${x.v}">${x.html}</button>`).join('');
      if (D.SIZES) t += '<div class="c-label" style="width:100%">Right DLT size</div>' + D.SIZES.map((f) => `<button data-k="fr" data-v="${f}">${f} Fr</button>`).join('');
    }
    e.techs.innerHTML = t;
    e.techLabel.textContent = !D ? 'Blocker type' : 'Technique';
    e.title.textContent = !D ? 'bronchial blocker · through a single-lumen tube' : D.sub;
    e.schemaLabel.textContent = `Where the ${!D ? 'blocker' : 'tube'} is (front view)`;
  },

  newPatient() {
    const D = this.dev();
    if (D) { D.newPatient(); return; }
    const k = this.kase(), real = this.choice.level === 'real';
    this.pt = DLT.Tree.patient(k.pt, this.choice.level);
    // Tube tip above the carina (mm): an oral tube ~4 cm, a tracheostomy tube a little closer.
    this.pt.ettU = (k.trach ? -32 : -40) + (real ? (Math.random() * 12 - 6) : 0);
  },

  reset() {
    if (this.blk) { this.blk.dispose(); this.blk = null; }
    ISO.RDLT.dispose(); ISO.SLT.dispose();
    if (this.airway) this.airway.dispose();
    const pt = this.pt;
    const c = FOB.Anatomy.build({ route: 'oral', side: 'right', age: 'adult', state: 'asleep', scenario: 'normal', level: 'learn' });
    c.bronchi = DLT.Tree.build({ s: pt.s, lmbLen: pt.lmbLen, lmbD: pt.lmbD, rmbLen: pt.rmbLen });
    if (this.choice.dev === 'rdlt') {
      // 8e-2: a right DLT's limb sits ~1.5 cm into the bronchus intermedius. The tree's default narrows it fast
      // (11.5 → 8 mm); here it keeps 12 → 10 mm (man), closer to adult CT values (ASSUMPTION), so size still matters
      // without making the chart size impossible.
      const bi = c.bronchi[0].children.find((b) => /intermedius/i.test(b.name));
      bi.diameter = 12 * pt.s; bi.taper = 10 * pt.s;
    }
    c.oesophagus = false;
    c.landmarks = DLT.Tree.LANDMARKS.map((l) => ({ ...l }));
    c.label = 'Bronchial blocker';
    this.c = c;
    this.airway = FOB.Airway.create(this.scene, c);
    FOB.Labels.setCase(this.airway, c);
    if (this.lar) this.lar.dispose();
    this.lar = DLT.Laryngo.create(this.scene, this.airway, c.stations);   // laryngoscope view (right DLT, blind)
    this.scopeCfg = { ...FOB.config.scope, tipRadius: 1.9, bendingSectionLength: 20, advanceSpeed: 14 };
    this.scope = null;
    this.phase = 'setup';
    this.st = {};
    this.el.result.hidden = true;
    this.say('');
    this.refresh();
  },

  // ==== Flow =============================================================================================
  begin() {
    const D = this.dev();
    if (D) { D.begin(); this.refresh(); return; }
    const k = this.kase();
    this.blk = ISO.Blocker.create(this.scene, this.airway, { ettU: this.pt.ettU, ettID: k.ett, tech: this.choice.tech });
    this.st = { t: 0, checked: false, seen: 0, blindInflate: false, emptied: false, emptiedLate: false, listened: false,
      movedInflated: 0, turned: false, move: 0, occl: 0, occlNow: false, hits: 0, wasHit: false, everWrong: false };
    this.phase = 'place';
    this.scopeHome(true);
    this.say(k.trach ? 'Scope and blocker through the adapter on the tracheostomy tube. Find the carina.'
      : 'Scope and blocker through the multiport adapter. You look out of the end of the tube: find the carina.', 'info');
    this.refresh();
  },

  act(a) {
    const B = this.blk, st = this.st, D = this.dev();
    if (a === 'start') { this.begin(); return; }
    if (a === 'newpt') { this.newPatient(); this.reset(); return; }
    if (a === 'again') { this.reset(); return; }
    if (a === 'finish') { if (this.phase === 'place' || this.phase === 'check') this.finish(); return; }
    if (D) { if (this.phase !== 'setup' && this.phase !== 'done' && D.act(a)) this.refresh(); return; }
    if (!B) return;
    switch (a) {
      case 'home': this.scopeHome(); break;
      case 'in10': this.move(10); break;
      case 'in5': this.move(5); break;
      case 'out5': this.move(-5); break;
      case 'out10': this.move(-10); break;
      case 'rotl': B.theta = (B.theta + 30) % 360; B.rebuild(); this.say(`Blocker turned: tip now points ${this.dirName()}.`, 'info'); break;
      case 'rotr': B.theta = (B.theta + 330) % 360; B.rebuild(); this.say(`Blocker turned: tip now points ${this.dirName()}.`, 'info'); break;
      case 'rail': this.railroad(); break;
      case 'bp1': this.balloon(1); break;
      case 'bm': this.balloon(-0.5); break;
      case 'b0': this.balloon(-B.ml); break;
      case 'empty': this.empty(); break;
      case 'listen': this.listen(); break;
      case 'turn': this.turn(); break;
      case 'finish': this.finish(); return;
    }
    this.refresh();
  },

  // Where the angled tip points, in words (patient directions; in the picture the patient's left is on the right).
  dirName() {
    const t = ((this.blk.theta % 360) + 360) % 360;
    const names = ['to the patient\'s LEFT', 'left-anterior', 'ANTERIOR', 'right-anterior', 'to the patient\'s RIGHT', 'right-posterior', 'POSTERIOR', 'left-posterior'];
    return names[Math.round(t / 45) % 8];
  },

  move(d) {
    const B = this.blk, st = this.st, real = this.choice.level === 'real';
    if (B.ml >= 0.5) { st.movedInflated++; this.say(`Moved with ${B.ml} mL in the balloon — deflate before moving the blocker.`, 'warn'); }
    let u = B.u + d;
    if (d > 0 && !B.side && B.u < 0 && u >= 0) {
      let side;
      if (B.tech === 'steer') {
        const c = Math.cos(THREE.MathUtils.degToRad(B.theta));
        side = c > 0.5 ? (real && Math.random() < 0.1 ? 'right' : 'left') : c < -0.5 ? 'right' : (Math.random() < 0.6 ? 'right' : 'left');
      } else {
        const loc = this.scope ? B.locate(this.scope.tip) : null;
        side = loc && loc.u > 5 && loc.u > u ? (/^left/i.test(loc.chain[1].name) ? 'left' : 'right') : (Math.random() < 0.6 ? 'right' : 'left');
      }
      B.side = side; B.setChain(B.chainFor(side));
      if (side !== this.kase().target) st.everWrong = true;
    }
    u = Math.max(B.ettU - 8, Math.min(B.uMax - 3, u));
    B.u = u;
    if (B.side && B.u < -3) { B.side = null; B.setChain([this.airway.branches[0]]); }
    B.rebuild();
    this.changed();
    this.occlusionCheck();
  },

  railroad() {
    const B = this.blk;
    const loc = this.scope ? B.locate(this.scope.tip) : null;
    if (!loc || loc.u < 10) { this.say('Put the scope (through the loop) at least 1 cm into the main bronchus you want first.', 'info'); return; }
    if (B.ml >= 0.5) { this.st.movedInflated++; this.say('Balloon still inflated — deflate before moving the blocker.', 'warn'); }
    B.side = /^left/i.test(loc.chain[1].name) ? 'left' : 'right';
    B.setChain(loc.chain);
    B.u = Math.min(B.uMax - 3, loc.u - 4);
    if (B.side !== this.kase().target) this.st.everWrong = true;
    B.rebuild();
    this.changed();
    this.say(`Blocker slid off the scope into the ${B.side} main bronchus. Now pull the scope back to the tube tip (⟲ Scope to the tube tip) and set the depth while watching.`, 'ok');
  },

  balloon(d) {
    const B = this.blk, st = this.st;
    const v = Math.max(0, Math.min(ISO.Blocker.MAX_ML, B.ml + d));
    if (v === B.ml) return;
    if (v > B.ml && !this.carinaVisible) st.blindInflate = true;
    if (v > B.ml && B.ml === 0 && !st.emptied) st.inflatedFull = true;     // inflated without letting the lung empty first
    B.ml = v; B.rebuild();
    st.listened = false;
    if (!this.carinaVisible) st.checked = false, st.seen = 0;
    const c = B.classify(this.kase().target);
    let m = `Balloon ${v} mL`;
    if (v === 0) m += ' (deflated)';
    else if (!B.side) m += ' — the balloon is in the trachea';
    else if (!B.sealed()) m += ' — not sealing yet';
    else m += ' — the bronchus is sealed ✔';
    if (c.hern) m += ' · it is bulging up out of the bronchus!';
    this.say(m, c.hern ? 'warn' : B.sealed() ? 'ok' : 'info');
    this.occlusionCheck();
  },

  // Disconnect the circuit for ~30 s with FiO₂ 1.0 before inflating: the lung empties and collapses quickly.
  empty() {
    const B = this.blk, st = this.st;
    if (B.ml >= 0.5) { st.emptiedLate = true; this.say('The balloon is already up: the lung now empties only by absorption and through the thin channel — slow. Deflate, disconnect, then inflate.', 'warn'); return; }
    st.emptied = true;
    this.say('Circuit disconnected for 30 s (FiO₂ was 1.0): the lungs empty. Reconnect — now inflate the balloon under vision.', 'ok');
  },

  listen() {
    const B = this.blk, st = this.st, L = B.lungs(this.kase().target);
    const word = { open: 'good breath sounds', blocked: 'SILENT', partial: 'quiet, but the upper lobe still sounds', leak: 'sounds, with a leak past the balloon' };
    if (L.none) { this.say('NO breath sounds on either side, very high pressure, no CO₂ — the balloon is blocking the TRACHEA. Deflate it now!', 'warn'); return; }
    let lw = word[L.left], rw = word[L.right];
    if (L.left === 'partial' && B.side !== 'left') lw = 'quieter than before (the balloon bulges toward it)';
    if (L.right === 'partial' && B.side !== 'right') rw = 'quieter than before (the balloon bulges toward it)';
    if (L.left === 'partial' && B.side === 'left') lw = 'quiet, but the upper lobe still sounds';
    this.say(`Listening — left chest: ${lw}. Right chest: ${rw}.`, 'info');
    st.listened = true;
  },

  // Turn to the lateral position: blockers move — usually OUT.
  turn() {
    const B = this.blk, st = this.st, real = this.choice.level === 'real';
    if (st.turned) return;
    st.turned = true;
    let d = 0;
    if (!real) d = -8;
    else { const r = Math.random(); d = r < 0.5 ? -(6 + Math.random() * 8) : r < 0.7 ? 3 + Math.random() * 3 : 0; }
    if (B.side) {
      B.u = Math.max(0.5, B.u + d);    // it stays in its bronchus but slides
      B.rebuild();
    }
    st.move = d;
    this.changed();
    const trach = B.tracheaBlocked();
    this.say(trach ? 'Turned to lateral — and the blocker slipped OUT: the balloon now fills the trachea. Pressure alarm, no CO₂! Deflate at once.'
      : 'Patient turned to the lateral position. Blockers slip easily — look again before the surgeon starts.', trach ? 'warn' : 'info');
    this.occlusionCheck(true);
  },

  occlusionCheck(quiet) {
    const now = this.blk.tracheaBlocked(), st = this.st;
    if (now && !st.occlNow && !quiet) this.say('ALARM: airway pressure 60 cmH₂O, no chest movement, EtCO₂ gone — the balloon is blocking the TRACHEA. Deflate it now!', 'warn');
    if (now) FX.wrong();
    st.occlNow = now;
  },

  changed() { this.st.checked = false; this.st.seen = 0; this.st.listened = false; },

  scopeHome(quiet) {
    if (this.dev()) { this.dev().act('home'); return; }
    this.makeScope(this.blk.tubeView());
    if (!quiet) this.say('Scope back at the tip of the tube.', 'info');
  },

  // What the scope can't pass through: the blocker, or the right DLT's limb when looking out of the tracheal lumen.
  collider() { const D = this.dev(); return D ? D.collider() : this.blk; },

  // Start the scope at view v = { p, T, U }.
  makeScope(v) {
    const a = this.airway;
    a.startPoint = v.p; a.startDirection = v.T; a.startUp = v.U;
    // The scope can't pass through the device (once, wrap the airway's own limits).
    if (!a.isoWrapped) {
      const base = a.constrain;
      a.constrain = function (p, r, prev) {
        let hit = base.call(a, p, r, prev);
        const blk = ISO.Main.collider();
        if (blk && blk.push(p, r)) {
          a.constrainLumen(p, r);
          if (prev && blk.push(p.clone(), r)) p.copy(prev);
          hit = true; a.lastHit = 'tube';
        }
        return hit;
      };
      a.isoWrapped = true;
    }
    this.scope = FOB.Scope.create(a, this.scopeCfg);
    this.st.wasHit = false;
  },

  frame(dt) {
    if (FOB.Docs && FOB.Docs.visible) dt = 0;
    const sc = this.scope, st = this.st, D = this.dev();
    if (this.phase === 'place' || this.phase === 'check') { st.t += dt; if (st.occlNow) st.occl += dt; }
    if (D && D.frame) D.frame(dt);
    // 2026-12-11: monitor alarms (js/fx.js FX.Alarm): the bleeding lung's saturation (tube into one bronchus) and the
    // blocker balloon blocking the trachea (pressure alarm, no CO₂).
    if (this.phase === 'place' || this.phase === 'check') {
      const v = {};
      if (D === ISO.SLT && D.kase().bleed && st.spo2 != null) v.spo2 = st.spo2;
      if (st.occlNow) { v.paw = 60; v.apnoea = 30; }
      FX.Alarm.vitals(v);
    } else FX.Alarm.vitals(null);
    if (sc) {
      const k = FOB.Input.getCommand(), p = this.padHeld;
      sc.update(dt, {
        flex: Math.max(-1, Math.min(1, k.flex + (p.up ? 1 : 0) - (p.dn ? 1 : 0))),
        rotate: Math.max(-1, Math.min(1, k.rotate + (p.rr ? 1 : 0) - (p.rl ? 1 : 0))),
        advance: Math.max(-1, Math.min(1, k.advance + (p.adv ? 1 : 0) - (p.wd ? 1 : 0))),
      });
      const hit = sc.wallContact && sc.contactWith === 'wall' && sc.pressure > 0.3;
      if (hit && !st.wasHit) st.hits = (st.hits || 0) + 1;
      st.wasHit = hit;
      if (this.phase === 'place' || this.phase === 'check') { this.sight(dt); if (D) D.watch(dt); else this.watch(dt); }
      sc.applyToCamera(this.camera);
      FOB.Labels.update(dt, this.camera);
      this.el.hud.innerHTML = D ? D.hud() : this.hudHTML();
      FOB.ScopeView.render(this.scene, this.camera);
    } else { FOB.Labels.render(null); this.el.hud.innerHTML = ''; }
    // Right DLT before the scope is in: the laryngoscope view (js/dlt/laryngo.js), text at the bottom.
    const lary = !sc && D === ISO.RDLT && !!D.T && this.phase === 'place';
    if (lary) {
      const key = `${D.T.u}|${this.st.rotated}`;
      if (key !== this.laryKey || !this.laryOn) { this.laryKey = key; this.lar.draw(D.T, this.st.rotated ? -1 : 0); }
    }
    if (lary !== !!this.laryOn) {
      this.laryOn = lary;
      document.body.classList.toggle('lary', lary);
      this.lar.group.visible = lary;
      if (D && D.T) D.T.group.visible = !lary;
      if (!lary) FOB.ScopeView.resize(this.camera);
    }
    if (lary) { this.lar.view(this.camera, 62); this.renderer.render(this.scene, this.camera); }
    this.el.noview.hidden = !!sc;
    document.body.classList.toggle('no-scope', !sc);          // scope buttons only with a scope in
    this.renderer.domElement.style.visibility = sc || lary ? 'visible' : 'hidden';
    this.tick = (this.tick || 0) + dt;
    if (this.tick > 0.25) {
      this.tick = 0; this.status();
      if (this.choice.level === 'learn' || this.phase === 'done') this.drawSchema();
      if (D && !sc && this.phase !== 'setup' && this.phase !== 'done') this.el.noview.innerHTML = D.noview();
    }
  },

  // Is the carina in view, close (< 45 mm), in front of the scope? (checked 5× a second)
  sight(dt) {
    const sc = this.scope;
    const car = this.airway.landmarks.find((l) => l.name === 'Carina');
    const to = car.p.clone().sub(sc.tip), d = to.length();
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(sc.viewQuat);
    this.sightT = (this.sightT || 0) - dt;
    if (this.sightT <= 0) { this.sightT = 0.2; this.carinaVisible = d < 45 && to.normalize().dot(fwd) > Math.cos(0.75) && this.airway.canSee(sc.tip, car.p); }
  },

  // Looking at the balloon: the carina in view, close, with the blocker in a bronchus, for 1 s.
  watch(dt) {
    const st = this.st, B = this.blk;
    if (this.carinaVisible && B.side && B.ml > 0) { st.seen += dt; if (st.seen > 1 && !st.checked) { st.checked = true; this.refresh(); } }
  },

  hudHTML() {
    const sc = this.scope, f = Math.round(sc.flexDeg), r = Math.round(sc.rotDeg);
    return `<b>Scope (through the tube)</b><br>${sc.location}<br>`
      + `Tip ${f === 0 ? 'neutral' : Math.abs(f) + '° ' + (f > 0 ? 'up' : 'down')} · rotation ${r === 0 ? '0°' : Math.abs(r) + '° ' + (r > 0 ? 'cw' : 'acw')}<br>`
      + `${(Math.max(0, sc.depth) / 10).toFixed(1)} cm out of the tube`;
  },

  say(text, kind) {
    const m = this.el && this.el.msg;
    if (!m) return;
    clearTimeout(this.msgTimer);
    if (!text) { m.style.opacity = 0; return; }
    m.innerHTML = text; m.className = kind || '';
    m.style.opacity = 1;
    this.msgTimer = setTimeout(() => { m.style.opacity = 0; }, 7000);
  },

  // ==== Panel ===========================================================================================
  refresh() {
    const ch = this.choice, pt = this.pt, e = this.el, k = this.kase(), real = ch.level === 'real', D = this.dev();
    const mark = (el, v) => el.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === String(v)));
    mark(e.devs, ch.dev); mark(e.cases, ch.kase); mark(e.levels, ch.level);
    e.techs.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === String(ch[b.dataset.k || 'tech'])));
    e.setup.classList.toggle('locked', this.phase !== 'setup');
    if (D) {
      e.brief.innerHTML = `<b>${k.op}</b> · ${pt.sex === 'F' ? 'Woman' : 'Man'}, ${pt.h} cm, ${pt.kg} kg<p>${k.desc}</p><p class="d-ct">${D.brief()}</p>`
        + (this.phase !== 'setup' ? `<p>${D.line()} · ${real ? 'Real-life' : 'Learning'}</p>` : '');
      e.schemaBox.hidden = !(ch.level === 'learn' && this.phase !== 'setup') && this.phase !== 'done';
      e.noview.innerHTML = this.phase === 'setup' ? '<div class="d-nv-ico">&#127880;</div>Choose the device, the patient and the technique, then press <b>Start &#9654;</b> in the panel.'
        : this.phase === 'done' ? 'Finished — see the score in the panel.' : D.noview();
      this.steps(); this.status(); this.actions(); this.drawSchema();
      return;
    }
    e.brief.innerHTML = `<b>${k.op}</b> · ${pt.sex === 'F' ? 'Woman' : 'Man'}, ${pt.h} cm, ${pt.kg} kg`
      + `<p>${k.desc}</p>`
      + `<p class="d-ct">${k.trach ? 'Tracheostomy tube' : `${k.ett.toFixed(1)} single-lumen tube`}, tip ${Math.round(-pt.ettU / 5) * 0.5} cm above the carina${real ? ' (about)' : ''}.`
      + ` CT: left main bronchus ${pt.lmbD.toFixed(1)} mm${real ? '' : `, ${Math.round(pt.lmbLen)} mm long; right main bronchus ${Math.round(pt.rmbLen)} mm to the upper lobe opening`}.</p>`
      + (this.phase !== 'setup' ? `<p><b>${ch.tech === 'steer' ? 'Steerable-tip' : 'Wire-loop'} blocker</b> · ${real ? 'Real-life' : 'Learning'}</p>` : '');
    e.schemaBox.hidden = !(ch.level === 'learn' && this.phase !== 'setup') && this.phase !== 'done';
    e.noview.innerHTML = this.phase === 'setup' ? 'Choose the patient and the blocker, then <b>Start</b>.' : this.phase === 'done' ? 'Finished — see the score in the panel.' : '';
    this.steps(); this.status(); this.actions(); this.drawSchema();
  },

  steps() {
    const st = this.st, B = this.blk, k = this.kase(), ph = this.phase;
    const done = (x) => (x ? ' class="done"' : '');
    if (this.dev()) { this.el.steps.innerHTML = this.dev().steps().join(''); return; }
    if (ph === 'setup') { this.el.steps.innerHTML = '<li>Choose the patient and the blocker type</li><li>Press Start</li>'; return; }
    const c = B.classify(k.target), inSide = B.side === k.target;
    const s = [
      `<li${done(this.carinaVisible || st.checked || B.side)}>Look out of the tube: find the carina</li>`,
      this.choice.tech === 'steer'
        ? `<li${done(inSide)}>Turn the tip toward the ${k.target.toUpperCase()} main bronchus and advance the blocker into it</li>`
        : `<li${done(inSide)}>Scope (through the loop) into the ${k.target.toUpperCase()} main bronchus → railroad the blocker → scope back</li>`,
      `<li${done(c.pos === 'ideal' || c.pos === 'ok')}>Depth: top of the balloon just below the carina${k.target === 'right' ? ' (above the right upper lobe opening)' : ''}</li>`,
      `<li${done(st.emptied)}>Let the lung empty: disconnect for 30 s (FiO₂ 1.0)</li>`,
      `<li${done(B.sealed() && !c.hern)}>Inflate under vision until it seals (no bulge)</li>`,
      `<li${done(st.listened)}>Listen: the ${k.target} side silent, the other side ventilated</li>`,
      `<li${done(st.turned)}>Turn to lateral</li>`,
      `<li${done(st.turned && st.checked)}>Look again after turning</li>`,
      `<li${done(ph === 'done')}>Finish</li>`,
    ];
    this.el.steps.innerHTML = s.join('');
  },

  status() {
    const B = this.blk, el = this.el.status, D = this.dev();
    if (D) {
      if (!D.T || this.phase === 'setup') { el.innerHTML = ''; return; }
      const t = Math.round(this.st.t);
      el.innerHTML = D.status() + `<br>${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
      return;
    }
    if (!B || this.phase === 'setup') { el.innerHTML = ''; return; }
    const t = Math.round(this.st.t), k = this.kase();
    const where = !B.side ? (B.u < B.ettU ? 'inside the tube' : 'in the trachea') : `${B.side} ${B.u > (B.side === 'left' ? B.lmbLen : B.rmbLen) ? 'lobar bronchus' : 'main bronchus'}`;
    el.innerHTML = `Blocker tip: <b>${where}</b>${B.side ? `, ${Math.round(B.u)} mm past the carina` : ''}<br>`
      + `Balloon: <b>${B.ml} mL</b>${B.ml && B.side ? (B.sealed() ? ' (sealed)' : ' (leak)') : ''}`
      + (this.choice.tech === 'steer' ? ` · tip points ${this.dirName()}` : '') + '<br>'
      + (this.st.occlNow ? '<b class="i-alarm">⚠ TRACHEA BLOCKED — deflate!</b><br>' : '')
      + `${k.target === 'left' ? 'Left' : 'Right'} lung to collapse · ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  },

  actions() {
    const ph = this.phase, st = this.st, B = this.blk;
    const Bt = (a, label, opt = {}) => `<button data-a="${a}"${opt.dis ? ' disabled' : ''}${opt.cls ? ` class="${opt.cls}"` : ''}${opt.title ? ` title="${opt.title}"` : ''}>${label}</button>`;
    const row = (...b) => `<div class="b-row">${b.join('')}</div>`;
    let h = '';
    if (ph === 'setup') h = row(Bt('start', 'Start &#9654;', { cls: 'c-primary' })) + row(Bt('newpt', '&#8635; New patient'));
    else if (ph === 'done') h = row(Bt('again', '&#8634; Same patient again'), Bt('newpt', 'New patient'));
    else if (this.dev()) h = this.dev().actions(Bt, row);
    else {
      h += '<div class="c-label">Blocker</div>';
      h += row(Bt('out10', '&#9650; Out 1'), Bt('out5', 'Out 0.5'), Bt('in5', 'In 0.5'), Bt('in10', '&#9660; In 1'));
      if (this.choice.tech === 'steer') h += row(Bt('rotl', '&#8634; Turn tip', { title: 'Rotate the blocker 30° anticlockwise (seen from above)' }), Bt('rotr', 'Turn tip &#8635;', { title: 'Rotate the blocker 30° clockwise' }));
      else h += row(Bt('rail', '&#10140; Railroad the blocker off the scope', { title: 'The scope is through the wire loop: slide the blocker down it' }));
      h += '<div class="c-label">Balloon</div>';
      h += row(Bt('bm', '&minus; 0.5 mL'), Bt('bp1', '+ 1 mL'), Bt('b0', 'Deflate', { dis: !B.ml, cls: st.occlNow ? 'c-primary' : '' }));
      h += row(Bt('empty', 'Disconnect 30 s (let the lung empty)', { dis: st.emptied }));
      h += '<div class="c-label">Check</div>';
      h += row(Bt('home', '&#10226; Scope to the tube tip'), Bt('listen', '&#127897; Listen'));
      h += row(Bt('turn', 'Turn to lateral', { dis: st.turned }), Bt('finish', '&#10004; Finish', { cls: 'c-primary' }));
    }
    this.el.actions.innerHTML = h;
  },

  // ==== Score ===========================================================================================
  finish() {
    const D = this.dev();
    if (D) { if (!D.T) return; const r = D.finish(); this.phase = 'done'; this.scope = null; this.showScore(r.head, r.rows, r.tips, r.cap); return; }
    const B = this.blk, st = this.st, k = this.kase(), pt = this.pt;
    const c = B.classify(k.target);
    const rows = [], tips = [];
    const pen = (label, p) => rows.push({ label, points: -p });
    const ok = (label) => rows.push({ label, points: 0 });
    let cap = 100, head;
    const cpTxt = c.cp >= 0 ? `${Math.round(c.cp)} mm below the carina` : `${Math.round(-c.cp)} mm ABOVE the carina`;
    switch (c.pos) {
      case 'ideal': ok(`Position: ideal — top of the balloon ${cpTxt}`); head = `${k.target === 'left' ? 'Left' : 'Right'} lung isolated ✔`; break;
      case 'ok': pen(`Position: acceptable, a little deep — top of the balloon ${cpTxt}`, 5); head = 'Isolated (a little deep)';
        tips.push('Keep the top of the balloon just below the carina, where you can see it from the tube. Deeper, it is close to the lobe openings and moves less predictably.'); break;
      case 'deep':
        pen(k.target === 'right' ? 'Position: TOO DEEP — balloon below the right upper lobe opening: the upper lobe stays inflated' : 'Position: TOO DEEP — balloon in a lobar bronchus: only one lobe collapses', 30); cap = 60; head = 'Too deep ✖';
        tips.push(k.target === 'right'
          ? 'On the right the upper lobe opening is only ~2 cm below the carina. A balloon past it blocks the bronchus intermedius only — the upper lobe stays up in the surgeon\'s way. Pull back until the top of the balloon is just below the carina.'
          : 'The balloon went into a lobar bronchus: one lobe stays inflated. Pull back so the whole balloon is in the left main bronchus, its top just below the carina.'); break;
      case 'shallow': pen(`Position: TOO SHALLOW — top of the balloon ${cpTxt}`, 30); cap = 60; head = 'Too shallow ✖';
        tips.push('A balloon sticking out over the carina can fall back into the trachea — especially on turning — and block BOTH lungs. Advance until the whole balloon is inside the bronchus.'); break;
      case 'wrong': pen(`WRONG lung blocked: the ${B.side} main bronchus`, 50); cap = 30; head = 'Wrong lung ✖';
        tips.push(`The ${B.side} lung is collapsed — the surgeon needs the ${k.target} lung down. In the picture the patient\'s LEFT is on the right. ${this.choice.tech === 'steer' ? 'Point the tip toward the bronchus you want before it reaches the carina, and watch it go in.' : 'Put the scope into the right bronchus before railroading.'}`); break;
      case 'trachea': pen('The blocker is not in a bronchus — no isolation', 50); cap = 30; head = 'Not in a bronchus ✖';
        tips.push('The blocker must go into the main bronchus of the lung to be collapsed.'); break;
    }
    if (B.side) {
      if (!B.ml) { pen('Balloon not inflated — no isolation', 30); cap = Math.min(cap, 50); }
      else if (c.hern) { pen(`Balloon over-filled (${B.ml} mL) — bulging out of the bronchus`, 10); tips.push(`About ${B.needAt0.toFixed(1)} mL sealed this bronchus. More squeezes the balloon up over the carina; it narrows the other bronchus and pushes the blocker out.`); }
      else if (!B.sealed()) { pen(`Balloon not sealing (${B.ml} of ≈ ${B.needAt0.toFixed(1)} mL)`, 15); tips.push('Add air until the leak stops and the lung stays down — watch the balloon from the tube as you inflate.'); }
      else ok(`Balloon sealed with ${B.ml} mL`);
    }
    if (st.occl > 0) {
      pen(`Balloon blocked the TRACHEA for ${Math.round(st.occl)} s`, st.occl > 20 ? 30 : 15); if (st.occl > 20) cap = Math.min(cap, 50);
      tips.push('A balloon in the trachea stops ventilation of both lungs. Deflate it at once (that is the first move when ventilation suddenly fails with a blocker in), then re-place it under vision.');
    }
    if (st.blindInflate) { pen('Balloon inflated without watching it', 5); tips.push('Inflate with the carina and the balloon in view: you see it seal, and you see at once if it bulges or slips.'); }
    if (!st.emptied) { pen('Lung not emptied before inflating (slow collapse)', 5); tips.push('A blocker\'s channel is tiny: once the balloon is up, the lung empties only slowly by absorption (often 10–20 min). Disconnect the circuit for about 30 s with FiO₂ 1.0 just before inflating, or suction through the channel.'); }
    else ok('Lung emptied before inflating');
    if (st.movedInflated) { pen(`Blocker moved with the balloon up (${st.movedInflated}×)`, Math.min(12, 3 * st.movedInflated)); tips.push('Deflate the balloon before every move, then re-inflate while watching.'); }
    if (!st.listened) pen('Did not listen after the last change', 5); else ok('Listened to both sides');
    if (!st.turned) { pen('Not turned to lateral / not re-checked after turning', 10); tips.push('Blockers move more easily than double-lumen tubes. Always look again after turning the patient.'); }
    else if (!st.checked) { pen('Not checked with the scope after the last change (or after turning)', 15); tips.push(st.move < -3 ? `On turning the blocker slipped out ${Math.round(-st.move)} mm. Only the scope shows it.` : 'Look at the balloon after every move and after turning.'); }
    else ok('Checked with the scope after the last change');
    if (st.hits > 4) pen(`Scope hit the walls ${st.hits}×`, Math.min(8, st.hits - 4));
    const t = Math.round(st.t);
    if (t > 300) pen(`Time ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} (over 5 min)`, Math.min(10, Math.floor((t - 300) / 30) + 1));
    else ok(`Time ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`);
    if (!tips.length) tips.push('Clean placement. Try the other side (the right upper lobe makes it tight), the other blocker type, or the difficult airway.');
    this.phase = 'done';
    this.showScore(head, rows, tips, cap);
  },

  showScore(head, rows, tips, cap) {
    const lost = rows.reduce((a, r) => a - (r.points || 0), 0);
    const total = Math.max(0, Math.min(cap, 100 - lost));
    const grade = total >= 90 ? 'Excellent' : total >= 75 ? 'Good' : total >= 60 ? 'Satisfactory' : 'Keep practising';
    let best = {};
    try { best = JSON.parse(localStorage.getItem('fobIsoBest') || '{}'); } catch (e) { /* ignore */ }
    const key = `${this.dev() ? this.dev().id : 'blocker'}-${this.choice.kase}-${this.choice.level}`, prev = best[key];
    if (prev === undefined || total > prev) { best[key] = total; try { localStorage.setItem('fobIsoBest', JSON.stringify(best)); } catch (e) { /* ignore */ } }
    const r = this.el.result;
    r.hidden = false;
    r.innerHTML = `<div class="d-head${cap < 100 || total < 75 ? ' bad' : ''}">${head}</div>`
      + `<div class="d-score"><span>${total}</span><small>${grade}<br>${prev === undefined ? 'First score for this patient' : total > prev ? `New best! (was ${prev})` : `Your best: ${prev}`}</small></div>`
      + `<table>${rows.map((x) => `<tr><td>${x.label}</td><td class="${x.points < 0 ? 'neg' : ''}">${x.points < 0 ? x.points : '✔'}</td></tr>`).join('')}</table>`
      + `<ul>${tips.map((x) => `<li>${x}</li>`).join('')}</ul>`;
    if (total >= 90) FX.success();
    this.lastScore = { total, rows };
    this.refresh();
    r.scrollIntoView({ behavior: 'smooth', block: 'start' });
  },

  // ==== Front view (like a chest X-ray: the patient's right on the left) ===================================
  drawSchema() {
    const cv = this.el.schema; if (!cv || this.el.schemaBox.hidden) return;
    const g = cv.getContext('2d'), W = cv.width, H = cv.height;
    g.clearRect(0, 0, W, H);
    const a = this.airway, B = this.blk, main = a.branches[0];
    const n = main.P.length - 1, Lv = main.R[n], Cv = main.T[n], O = main.P[n];
    const x = (p) => p.clone().sub(O).dot(Lv), y = (p) => p.clone().sub(O).dot(Cv);
    const S = Math.min(W / 120, H / 115), X0 = W / 2, Y0 = H * 0.45;
    const sx = (p) => X0 + x(p) * S, sy = (p) => Y0 + y(p) * S;
    const line = (pts, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(sx(p), sy(p)) : g.moveTo(sx(p), sy(p)))); g.stroke(); };
    const rad = (br) => { const pr = br.prof[br.prof.length - 1]; return pr.reduce((s, v) => s + v, 0) / pr.length; };
    for (const pass of [0, 1]) for (const br of a.branches) {
      if (br.isOeso) continue;
      const pts = br.isMain ? br.P.filter((p, i) => br.s[i] > br.length - 55) : br.P;
      const d = br.isMain ? 2 * rad(br) : (br.spec ? br.spec.diameter : 10);
      line(pts, (d + (pass ? 0 : 2.4)) * S, pass ? '#1b2228' : '#7f8f9b');
    }
    const D = this.dev();
    if (D && this.phase !== 'setup') D.schema(line, (p, col) => { g.fillStyle = col; g.beginPath(); g.arc(sx(p), sy(p), 3.2, 0, 7); g.fill(); });
    if (B && !D && this.phase !== 'setup') {
      const T = []; for (let u = B.ettU; u >= B.ettU - 60; u -= 3) T.push(B.at(u).p);
      line(T, B.ettOD * S, 'rgba(226,234,238,0.45)');
      const C = []; for (let u = B.ettU - 20; u <= B.u; u += 1.5) C.push(B.center(u));
      if (C.length > 1) line(C, 1.6, '#e6dfc4');
      for (let u = B.balA(); u > B.balB(); u -= 1) line([B.center(u), B.center(u - 1)], 2 * Math.max(B.balR(u), B.balR(u - 1), B.r) * S, '#6fa8ff');
    }
    if (this.scope) { const p = this.scope.tip; g.fillStyle = '#f2d27a'; g.beginPath(); g.arc(sx(p), sy(p), 3, 0, 7); g.fill(); }
    g.fillStyle = '#c9d2da'; g.font = '11px sans-serif'; g.textAlign = 'center';
    g.fillText('R', 10, 14); g.fillText('L', W - 10, 14);
    g.textAlign = 'left'; g.font = '10px sans-serif';
    g.fillText(D ? D.legend : 'grey = tube · cream = blocker · blue = balloon · yellow = scope', 5, H - 6);
  },
};
