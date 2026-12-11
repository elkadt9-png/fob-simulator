// main.js — 8c-1: the DOUBLE-LUMEN TUBE page (dlt.html). Place a LEFT DLT and prove where it is with the scope.
//
// Reuses the FOB simulator's 3D airway, scope and scope picture (airway.js, scope.js, scopeview.js, labels.js),
// with the bronchial tree grown down to the lobes and segments (tree.js) and the tube itself (tube.js).
//
// Steps:
//   1. Patient + tube size + technique.
//   2a. BLIND: laryngoscope, bronchial tip through the cords, stylet out, turn 90° to the LEFT, advance to the
//       formula depth / gentle resistance. (Not turned: it often goes RIGHT.)
//   2b. FIBREOPTIC-GUIDED: tip just past the cords, scope down the BRONCHIAL lumen into the left main
//       bronchus, then railroad the tube over it.
//   3. Check with the scope: through the TRACHEAL lumen (carina, blue cuff edge just inside the left main
//      bronchus, no herniation) and through the BRONCHIAL lumen (the upper/lower lobe split ahead, open).
//      Inflate the bronchial cuff under vision (1–2 mL). Fix: deflate, move 0.5 cm, look again.
//   4. Finish → score: final position, cuff, safety, checks after the last change.
// Scope keys as in the FOB simulator: ↑/↓ advance/withdraw, ←/→ rotate, Shift/Ctrl tip up/down, L labels.

window.DLT = window.DLT || {};

DLT.Main = {
  choice: { kase: 'std', level: 'real', fr: 37, tech: 'blind', task: 'place' },

  start() {
    const $ = (id) => document.getElementById(id);
    document.getElementById('loading').style.display = 'none';
    try { Object.assign(this.choice, JSON.parse(localStorage.getItem('fobDlt') || '{}')); } catch (e) { /* ignore */ }
    const cfg = FOB.config;
    this.app = $('app');
    const box = () => ({ w: this.app.clientWidth || 1, h: this.app.clientHeight || 1 });
    FOB.ScopeView.box = box;

    // ---- 3D: renderer, scene, camera at the scope tip with its light (as in the FOB simulator) ----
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
    FOB.Awake = FOB.Awake || { say: (m) => this.say(m, 'info') };   // labels.js reports on/off through this

    // ---- Panel ----
    this.el = {
      tasks: $('d-tasks'), cases: $('d-cases'), levels: $('d-levels'), sizes: $('d-sizes'), techs: $('d-techs'), brief: $('d-brief'),
      steps: $('d-steps'), status: $('d-status'), actions: $('c-actions'), result: $('d-result'), schema: $('d-schema'),
      schemaBox: $('d-schema-box'), msg: $('d-msg'), noview: $('d-noview'), hud: $('d-hud'), pad: $('d-pad'), setup: $('d-setup'),
    };
    this.el.tasks.innerHTML = DLT.Tree.TASKS.map((k) => `<button data-v="${k.id}">${k.name}</button>`).join('');
    this.el.cases.innerHTML = DLT.Tree.CASES.map((k) => `<button data-v="${k.id}">${k.name}</button>`).join('');
    this.el.levels.innerHTML = '<button data-v="learn">Learning</button><button data-v="real">Real-life</button>';
    this.el.sizes.innerHTML = [35, 37, 39, 41].map((f) => `<button data-v="${f}">${f} Fr</button>`).join('');
    this.el.techs.innerHTML = '<button data-v="blind">Blind<small>laryngoscope, turn left, advance</small></button>'
      + '<button data-v="fob">Fibreoptic-guided<small>scope into the left main bronchus, railroad</small></button>';
    const chips = (el, key, num) => el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || this.phase !== 'setup') return;
      this.choice[key] = num ? Number(b.dataset.v) : b.dataset.v;
      if (key === 'kase' || key === 'level') this.newPatient();
      this.save(); this.refresh();
    });
    chips(this.el.tasks, 'task'); chips(this.el.cases, 'kase'); chips(this.el.levels, 'level'); chips(this.el.sizes, 'fr', true); chips(this.el.techs, 'tech');
    this.el.actions.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-a]'); if (!b || b.disabled) return;
      this.act(b.dataset.a);
    });
    // The big scope buttons drawn in the view area when the scope is out.
    this.el.noview.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-a]'); if (b) this.act(b.dataset.a);
    });
    $('d-panel-toggle').addEventListener('click', () => { document.body.classList.toggle('panel-min'); this.onResize(); });
    FX.init();   // sound + vibration button (fx.js)
    // 8c-3: manual, clinical guide and quiz in the slide-in panel (js/docs.js). Opening it lets go of held buttons;
    // the simulator pauses while it is open (frame()).
    FOB.Docs.init(() => { for (const k in this.padHeld) this.padHeld[k] = false; this.el.pad.querySelectorAll('.down').forEach((b) => b.classList.remove('down')); }, {
      'dlt-manual': { file: 'dlt-manual.html', title: '&#128214; User manual' },
      'dlt-anatomy': { file: 'dlt-anatomy.html', title: '&#129729; Bronchial tree anatomy' },   // added 2026-12-10
      'dlt-guide':  { file: 'dlt-guide.html',  title: '&#128216; Clinical guide' },
      'dlt-quiz':   { file: 'dlt-quiz.html',   title: '&#10067; Quiz' },
    });

    // ---- Scope pad (mouse / touch: hold the buttons) ----
    this.padHeld = {};
    this.el.pad.querySelectorAll('[data-p]').forEach((b) => {
      const k = b.dataset.p;
      const on = (e) => { e.preventDefault(); this.padHeld[k] = true; b.classList.add('down'); };
      const off = () => { this.padHeld[k] = false; b.classList.remove('down'); };
      b.addEventListener('pointerdown', on);
      ['pointerup', 'pointerleave', 'pointercancel'].forEach((t) => b.addEventListener(t, off));
    });
    FOB.Input.onPress('KeyL', () => { if (this.mode !== 'off') FOB.Labels.toggle(); });
    $('d-labels').addEventListener('click', () => { if (this.mode !== 'off') FOB.Labels.toggle(); });

    window.addEventListener('resize', () => this.onResize());
    this.newPatient();
    this.reset();

    const clock = new THREE.Clock();
    renderer.setAnimationLoop(() => this.frame(Math.min(clock.getDelta(), 0.1)));
  },

  save() { try { localStorage.setItem('fobDlt', JSON.stringify(this.choice)); } catch (e) { /* ignore */ } },

  onResize() {
    const { w, h } = FOB.ScopeView.size();
    this.renderer.setSize(w, h);
    FOB.ScopeView.resize(this.camera);
  },

  // ==== Patient and airway ===========================================================================
  newPatient() {
    this.pt = DLT.Tree.patient(this.choice.kase, this.choice.level);
  },

  // Build the airway for this patient (and a fresh tube of the chosen size); back to the setup step.
  reset() {
    if (DLT.OLV) DLT.OLV.reset();
    if (this.tube) { this.tube.dispose(); this.tube = null; }
    if (this.airway) this.airway.dispose();
    const pt = this.pt;
    const c = FOB.Anatomy.build({ route: 'oral', side: 'right', age: 'adult', state: 'asleep', scenario: 'normal', level: 'learn' });
    c.bronchi = DLT.Tree.build({ s: pt.s, lmbLen: pt.lmbLen, lmbD: pt.lmbD, rmbLen: pt.rmbLen });
    c.oesophagus = false;
    c.landmarks = DLT.Tree.LANDMARKS.map((l) => ({ ...l }));
    c.label = 'Double-lumen tube';
    this.c = c;
    this.airway = FOB.Airway.create(this.scene, c);
    FOB.Labels.setCase(this.airway, c);
    if (this.lar) this.lar.dispose();
    this.lar = DLT.Laryngo.create(this.scene, this.airway, c.stations);      // laryngoscope view (blind part)
    // The length of trachea from the cords to the carina (mm along the centre line).
    const main = this.airway.branches[0], ids = c.stations.map((st) => st.id);
    this.cordsU = main.keyframes[ids.indexOf('glottis')].s - main.length;
    this.scopeCfg = { ...FOB.config.scope, tipRadius: 1.9, bendingSectionLength: 20, advanceSpeed: 14 };   // 3.8 mm scope
    this.mode = 'off'; this.scope = null;
    this.phase = 'setup';
    this.st = {};
    this.el.result.hidden = true; this.placeScore = null;
    this.say('');
    this.refresh();
  },

  // ==== The flow =========================================================================================
  begin() {
    const ch = this.choice;
    if (ch.task === 'fix') { DLT.Challenge.start(); return; }   // 8c-3: five rounds, tubes already in (challenge.js)
    this.tube = DLT.Tube.create(this.scene, this.airway, ch.fr, this.pt.lmbD);
    this.tube.u = this.cordsU - 30;                 // at the teeth, above the cords
    this.tube.rebuild();
    this.st = { t: 0, cords: false, stylet: true, rotated: false, styletDeep: false, forced: 0, movedInflated: 0,
      blindInflate: false, checkedT: false, checkedB: false, seenT: 0, timeB: 0, hits: 0, wasHit: false, atRes: false,
      sideTries: 0, everRight: false };
    this.phase = ch.tech === 'blind' ? 'blind' : 'fob';
    this.el.setup.classList.add('locked');
    if (ch.task === 'olv') {                          // 8c-2: tube already in, checked, cuff sealed
      const T = this.tube;
      T.side = 'left'; T.setChain(T.chainFor('left'));
      T.u = DLT.Tube.CUFF_DIST + DLT.Tube.CUFF_LEN + 3; T.cuffB = Math.ceil(T.need * 2) / 2; T.rebuild();
      Object.assign(this.st, { cords: true, stylet: false, rotated: true, checkedT: true, checkedB: true });
      this.phase = 'olv';
      DLT.OLV.start('olv');
      this.refresh();
      return;
    }
    if (ch.task === 'bleed') DLT.OLV.start('bleed');
    this.say(ch.tech === 'blind'
      ? 'Laryngoscope in. The DLT is held with its bronchial tip curving ANTERIORLY. Pass the tip through the cords.'
      : 'Laryngoscope in. Pass the bronchial tip just through the cords; then the scope goes down the BRONCHIAL lumen.', 'info');
    this.refresh();
  },

  act(a) {
    const T = this.tube, st = this.st;
    switch (a) {
      case 'start': this.begin(); return;
      case 'newpt': DLT.Challenge.stop(); this.newPatient(); this.reset(); return;
      case 'again': DLT.Challenge.stop(); this.reset(); return;
      case 'cords':
        st.cords = true; T.u = this.cordsU + 20; T.rebuild();
        this.say('Bronchial tip through the cords ✔ ' + (this.choice.tech === 'blind'
          ? 'Now take the stylet out before going further.' : 'Take the stylet out, then put the scope down the bronchial lumen.'), 'ok');
        break;
      case 'stylet':
        st.stylet = false;
        this.say('Stylet out ✔ (a stylet left in the bronchial limb can tear the trachea or bronchus).', 'ok');
        if (this.choice.tech === 'fob') { this.setMode('bronch'); this.say('Scope in the bronchial lumen, at the tube tip in the trachea. Steer into the LEFT main bronchus, then Railroad.', 'info'); }
        break;
      case 'rotate':
        st.rotated = true;
        this.say('Tube turned 90° to the LEFT (anticlockwise, seen from above) — the bronchial tip now points to the left main bronchus.', 'ok');
        break;
      case 'in10': this.move(10); break;
      case 'in5': this.move(5); break;
      case 'out5': this.move(-5); break;
      case 'out10': this.move(-10); break;
      case 'tcuff':
        this.phase = 'check';
        this.say('Tracheal cuff inflated (about 6 mL, until the leak stops). Now prove where the tube is with the scope.', 'info');
        break;
      case 'rail': this.railroad(); break;
      case 'trach': this.setMode('trach'); break;
      case 'bronch': this.setMode('bronch'); break;
      case 'scopeout': this.setMode('off'); break;
      case 'cuffup': this.cuff(0.5); break;
      case 'cuffdown': this.cuff(-0.5); break;
      case 'cuff0': this.cuff(-T.cuffB); break;
      case 'finish': this.finish(); return;
      default: if (DLT.Challenge.act(a) || DLT.OLV.act(a)) return;   // 8c-3 challenge (challenge.js), 8c-2 (olv.js)       // 8c-2: ventilation, clamps, turning, the end (olv.js)
    }
    this.refresh();
  },

  // Move the tube by d mm (+ = in). Handles the stylet, the side it enters, resistance and forcing.
  move(d) {
    const T = this.tube, st = this.st;
    if (T.cuffB >= 0.5) {
      st.movedInflated++;
      this.say(`Moved with ${T.cuffB} mL in the bronchial cuff — deflate it before moving the tube (the cuff drags on the bronchial mucosa).`, 'warn');
    }
    let u = T.u + d;
    if (d > 0) {
      if (st.stylet && u > this.cordsU + 40) st.styletDeep = true;
      // Into a bronchus: which side?
      if (T.u < 0 && u >= 0 && !T.side) {
        const real = this.choice.level === 'real';
        const pWrong = st.rotated ? (real ? 0.12 : 0) : (st.everRight ? 0.65 : 0.5);
        T.side = Math.random() < pWrong ? 'right' : 'left';
        if (T.side === 'right') st.everRight = true;
        st.sideTries++;
        T.setChain(T.chainFor(T.side));
      }
      if (T.side && u > T.uRes) {
        if (T.u >= T.uRes - 0.5) {                    // already wedged: this is forcing it
          st.forced++; u = Math.min(T.u + 4, T.uMax - 2);
          FX.bump(0.8);
          this.say('Forced against resistance — the bronchial tip is wedged; pushing harder can tear the bronchus. Stop, look with the scope.', 'warn');
        } else {
          u = T.uRes;
          this.say(`Gentle resistance at ${this.teeth(u)} cm at the teeth — stop here and check with the scope.`, 'info');
        }
      }
    }
    u = Math.max(this.cordsU + 5, Math.min(T.uMax - 2, u));
    T.u = u;
    // Back above the carina: the next advance decides the side again.
    if (T.side && T.u < -3) { T.side = null; T.setChain([this.airway.branches[0]]); }
    T.rebuild();
    this.changed();
    if (this.mode !== 'off') this.setMode(this.mode, true);
  },

  // Railroad the tube over the scope (scope in the bronchial lumen, ahead of the tip).
  railroad() {
    const T = this.tube, st = this.st;
    if (this.mode !== 'bronch' || !this.scope) { this.say('Put the scope down the bronchial lumen first, ahead of the tube.', 'info'); return; }
    const loc = T.locate(this.scope.tip);
    if (loc.u < T.u + 8) { this.say('Advance the scope further ahead of the tube first (into the left main bronchus).', 'info'); return; }
    if (T.cuffB >= 0.5) { st.movedInflated++; this.say('Railroaded with the bronchial cuff inflated — deflate it before moving the tube.', 'warn'); }
    if (loc.u > 0) {
      T.side = /^left/i.test(loc.chain[1].name) ? 'left' : 'right';
      if (T.side === 'right') st.everRight = true;
      T.setChain(loc.chain);
    }
    let u = loc.u - 4, msg = '';
    if (T.side && u > T.uRes) { u = T.uRes; msg = ' It stopped at resistance with the scope far ahead.'; }
    T.u = Math.max(T.u, u);
    T.rebuild();
    this.changed();
    if (T.u > 0) {
      const first = this.phase === 'fob';
      if (first) this.phase = 'check';
      this.say(`Tube railroaded over the scope (${this.teeth(T.u)} cm at the teeth).${msg}${first ? ' Tracheal cuff inflated.' : ''} Now check the position — through BOTH lumens.`, msg ? 'warn' : 'ok');
    } else this.say(`Tube advanced over the scope, still in the trachea (${this.teeth(T.u)} cm). The scope must be in a bronchus.`, 'info');
    this.setMode('bronch', true);
  },

  cuff(d) {
    const T = this.tube, st = this.st;
    const v = Math.max(0, Math.min(DLT.Tube.MAX_ML, Math.round((T.cuffB + d) * 10) / 10));
    if (v === T.cuffB) return;
    const up = v > T.cuffB;
    T.cuffB = v; T.rebuild();
    if (up && this.mode !== 'trach') st.blindInflate = true;
    if (this.mode !== 'trach') st.checkedT = false, st.seenT = 0;
    if (this.mode === 'trach') this.setMode('trach', true);   // the scope keeps its place; cuff collision updated
    const pos = T.classify();
    let m = `Bronchial cuff ${v} mL`;
    if (v === 0) m += ' (deflated)';
    else if (pos.pos === 'trachea') m += ' — the cuff is in the trachea: no isolation';
    else if (!T.sealed()) m += ' — still a leak (no seal yet)';
    else m += ' — sealed: the leak stops ✔';
    if (pos.hern) m += ' · the cuff is bulging out over the carina!';
    else if (v > 3) m += ' · more than 3 mL: high pressure on the bronchus';
    this.say(m, pos.hern || v > 3 ? 'warn' : T.sealed() ? 'ok' : 'info');
  },

  changed() { const st = this.st; st.checkedT = st.checkedB = false; st.seenT = st.timeB = 0; },

  teeth(u) { return (Math.round(((this.pt.carinaAtTeeth + u) / 10) * 2) / 2).toFixed(1); },

  // ==== Scope =================================================================================================
  // mode: 'off' | 'trach' (out of the tracheal lumen) | 'bronch' (out of the bronchial lumen).
  setMode(mode, keepQuiet) {
    const a = this.airway, T = this.tube;
    this.mode = mode;
    if (this.base) { a.constrain = this.base; this.base = null; }
    if (mode === 'off' || !T) { this.scope = null; if (!keepQuiet) this.say('Scope out.', 'info'); this.refresh(); return; }
    const v = mode === 'trach' ? T.portView(this.scopeCfg.tipRadius) : T.tipView();
    a.startPoint = v.p; a.startDirection = v.T; a.startUp = v.U;
    if (mode === 'trach') {
      // The scope can't go through the bronchial limb or its cuff.
      const base = a.constrain;
      this.base = base;
      a.constrain = function (p, r, prev) {
        let hit = base.call(a, p, r, prev);
        if (T.push(p, r)) {
          a.constrainLumen(p, r);
          if (prev && T.push(p.clone(), r)) p.copy(prev);     // no room between the tube and the wall: stay
          hit = true; a.lastHit = 'tube';
        }
        return hit;
      };
    }
    this.scope = FOB.Scope.create(a, this.scopeCfg);
    this.st.wasHit = false;
    if (!keepQuiet) this.say(mode === 'trach' ? 'Scope down the TRACHEAL lumen: it comes out above the carina, beside the bronchial limb.'
      : 'Scope down the BRONCHIAL lumen: it comes out at the tip of the tube.', 'info');
    this.refresh();
  },

  frame(dt) {
    const sc = this.scope;
    if (FOB.Docs.visible) dt = 0;          // 8c-3: reading a page — time, saturation and the scope wait
    if (this.phase !== 'setup' && this.phase !== 'done') this.st.t += dt;
    if (DLT.OLV.on) DLT.OLV.update(dt);
    if (sc) {
      const k = FOB.Input.getCommand(), p = this.padHeld;
      const cmd = {
        flex: Math.max(-1, Math.min(1, k.flex + (p.up ? 1 : 0) - (p.dn ? 1 : 0))),
        rotate: Math.max(-1, Math.min(1, k.rotate + (p.rr ? 1 : 0) - (p.rl ? 1 : 0))),
        advance: Math.max(-1, Math.min(1, k.advance + (p.adv ? 1 : 0) - (p.wd ? 1 : 0))),
      };
      sc.update(dt, cmd);
      const hitWall = sc.wallContact && sc.contactWith === 'wall' && sc.pressure > 0.3;
      if (hitWall && !this.st.wasHit) this.st.hits++;
      this.st.wasHit = hitWall;
      this.watch(dt);
      sc.applyToCamera(this.camera);
      FOB.Labels.update(dt, this.camera);
      this.hud();
    } else { FOB.Labels.render(null); this.el.hud.innerHTML = ''; }
    // Fix 2026-12-10: before the scope is in (blind placement, fibreoptic route before the stylet is out) show the
    // laryngoscope view instead of a dark screen; its text sits at the bottom of the picture.
    const lary = !sc && !!this.tube && (this.phase === 'blind' || this.phase === 'fob');
    this.laryMode(lary);
    this.el.noview.hidden = !!sc;
    document.body.classList.toggle('no-scope', !sc);
    this.renderer.domElement.style.visibility = sc || lary ? 'visible' : 'hidden';
    if (sc) FOB.ScopeView.render(this.scene, this.camera);
    else if (lary) { this.lar.view(this.camera, 62); this.renderer.render(this.scene, this.camera); }
    this.tick = (this.tick || 0) + dt;
    if (this.tick > 0.25) { this.tick = 0; this.status(); if (this.choice.level === 'learn' || this.phase === 'done') this.drawSchema(); }
  },

  // Switch the laryngoscope view on / off: solid tube copy instead of the see-through one, normal camera field.
  laryMode(on) {
    if (on) {                                             // redraw only when the tube moved or turned
      const key = `${this.tube.u}|${this.st.rotated}`;
      if (key !== this.laryKey || on !== this.laryOn) { this.laryKey = key; this.lar.draw(this.tube, this.st.rotated ? 1 : 0); }
    }
    if (on === this.laryOn) return;
    this.laryOn = on;
    document.body.classList.toggle('lary', on);
    this.lar.group.visible = on;
    if (this.tube) this.tube.group.visible = !on;
    if (!on) FOB.ScopeView.resize(this.camera);           // back to the scope's field of view
  },

  // Has the operator actually looked? Tracheal lumen: the carina in view, close, for 1 s. Bronchial: 1.5 s.
  watch(dt) {
    const st = this.st, sc = this.scope;
    if (this.mode === 'trach') {
      const car = this.airway.landmarks.find((l) => l.name === 'Carina');
      const to = car.p.clone().sub(sc.tip), d = to.length();
      const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(sc.viewQuat);
      this.sightT = (this.sightT || 0) - dt;
      if (this.sightT <= 0) { this.sightT = 0.2; this.carinaVisible = d < 45 && to.normalize().dot(fwd) > Math.cos(0.75) && this.airway.canSee(sc.tip, car.p); }
      if (this.carinaVisible) { st.seenT += dt; if (st.seenT > 1 && !st.checkedT) { st.checkedT = true; this.refresh(); } }
    } else if (this.mode === 'bronch') {
      st.timeB += dt;
      if (st.timeB > 1.5 && !st.checkedB && (this.phase === 'check' || this.phase === 'olv')) { st.checkedB = true; this.refresh(); }
    }
  },

  hud() {
    const sc = this.scope, f = Math.round(sc.flexDeg), r = Math.round(sc.rotDeg);
    const from = this.mode === 'trach' ? 'tracheal lumen' : 'bronchial lumen';
    const out = Math.max(0, sc.depth) / 10;
    this.el.hud.innerHTML = `<b>Scope · ${from}</b><br>${sc.location}<br>`
      + `Tip ${f === 0 ? 'neutral' : Math.abs(f) + '° ' + (f > 0 ? 'up' : 'down')} · rotation ${r === 0 ? '0°' : Math.abs(r) + '° ' + (r > 0 ? 'cw' : 'acw')}<br>`
      + `${out.toFixed(1)} cm out of the lumen`;
  },

  say(text, kind) {
    const m = this.el && this.el.msg;
    if (!m) return;
    clearTimeout(this.msgTimer);
    if (!text) { m.style.opacity = 0; return; }
    m.innerHTML = text; m.className = kind || '';
    m.style.opacity = 1;
    this.msgTimer = setTimeout(() => { m.style.opacity = 0; }, 6500);
  },

  // ==== Panel ===================================================================================================
  refresh() {
    const ch = this.choice, pt = this.pt, e = this.el;
    const mark = (el, v) => el.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === String(v)));
    mark(e.tasks, ch.task); mark(e.cases, ch.kase); mark(e.levels, ch.level); mark(e.sizes, ch.fr); mark(e.techs, ch.tech);
    e.setup.classList.toggle('locked', this.phase !== 'setup');
    const kase = DLT.Tree.CASES.find((k) => k.id === ch.kase);
    const real = ch.level === 'real';
    const who = `${pt.sex === 'F' ? 'Woman' : 'Man'}, ${pt.h} cm, ${pt.kg} kg`;
    const task = DLT.Tree.TASKS.find((k) => k.id === ch.task);
    e.brief.innerHTML = `<b>${ch.task === 'bleed' ? 'Massive haemoptysis' : kase.op}</b> · ${who}<p>${ch.task === 'bleed' ? 'Massive haemoptysis (bronchiectasis); intubated in the emergency room, now in theatre for lung separation.' : kase.desc}</p>`
      + `<p class="d-task">${task.name}: ${task.desc}</p>`
      + `<p class="d-ct">CT: left main bronchus ${pt.lmbD.toFixed(1)} mm wide${real ? '' : `, ${Math.round(pt.lmbLen)} mm long`}.`
      + (real ? '' : ` Usual chart size: <b>${pt.chartFr} Fr</b>; depth formula 12 + height/10 = <b>${pt.formulaCm} cm</b>.`) + '</p>'
      + (this.phase !== 'setup' ? `<p><b>${ch.fr} Fr</b> left DLT${ch.task === 'olv' ? ' (already placed)' : ` · ${ch.tech === 'blind' ? 'blind' : 'fibreoptic-guided'}`} · ${real ? 'Real-life' : 'Learning'}</p>` : '');
    if (ch.task === 'fix' && this.phase !== 'setup') e.brief.innerHTML = DLT.Challenge.brief();
    // The front-view drawing gives the answer away: in the challenge it appears only after you have answered.
    const chHide = ch.task === 'fix' && !(DLT.Challenge.cur && DLT.Challenge.cur.dx);
    e.schemaBox.hidden = (!(ch.level === 'learn' && this.phase !== 'setup') || chHide) && this.phase !== 'done';
    e.noview.innerHTML = this.noviewHTML();
    this.steps(); this.status(); this.actions();
    this.drawSchema();
  },

  // Fix 2026-12-10: the view area used to be a dark screen with small grey text whenever the scope was out
  // (users took it for a broken page). Now it shows a picture and the next thing to press.
  noviewHTML() {
    const ph = this.phase, T = this.tube, st = this.st;
    const big = (a, label, sub) => `<button class="d-nv-btn" data-a="${a}">${label}<small>${sub}</small></button>`;
    if (ph === 'setup') return '<div class="d-nv-ico">&#129729;</div>Choose the patient, the tube and the technique, then press <b>Start &#9654;</b> in the panel.';
    if (ph === 'done') return '<div class="d-nv-ico">&#127937;</div>Finished — see the score in the panel.';
    if (ph === 'blind' && T) {
      // Shown over the laryngoscope view (bottom of the picture): depth at the teeth + the next step.
      const cm = parseFloat(this.teeth(T.u));
      const next = !st.cords ? 'Press <b>Through the cords</b>' : st.stylet ? 'Press <b>Stylet out</b>'
        : !st.rotated ? 'Press <b>Turn 90° left</b>' : 'Advance with <b>In 1 cm / In 0.5</b>, then <b>Tracheal cuff up</b>';
      return `<div class="d-nv-title">Laryngoscopy${st.cords ? ' — tube through the cords' : ''}</div>`
        + `<div class="d-depth">${st.cords ? cm.toFixed(1) + ' cm' : '—'}</div><small>${st.cords ? 'at the teeth' + (st.rotated ? ' · turned 90° left' : '') : 'tube not yet through the cords'}</small>`
        + `<div class="d-nv-next">Next: ${next}</div>`;
    }
    if (ph === 'fob' && (!st.cords || st.stylet)) {   // fibreoptic route: tube through the cords first
      return `<div class="d-nv-title">Laryngoscopy — scope not in yet</div>${this.lumenPic()}`
        + `<div class="d-nv-next">Next: Press <b>${!st.cords ? 'Through the cords' : 'Stylet out'}</b> in the panel, then the scope goes down the bronchial lumen.</div>`;
    }
    // Scope out of the tube (fibreoptic route, checks, one-lung ventilation, challenge).
    return `<div class="d-nv-title">Scope out of the tube</div>${this.lumenPic()}`
      + '<div class="d-nv-next">Put the scope down one lumen to see inside:</div>'
      + `<div class="d-nv-row">${big('trach', '&#128301; Tracheal lumen', 'look at the carina and the blue cuff')}${big('bronch', '&#128301; Bronchial lumen', 'look past the tube tip')}</div>`;
  },

  // Side drawing of the tube at the teeth, with its centimetre marks (outside the mouth = readable).
  blindPic(cm, through, rotated) {
    const Y = 92, k = 7;                       // teeth line, pixels per cm
    let marks = '';
    for (let c = 10; c <= 36; c++) {
      const y = Y + (c - (through ? cm : 12)) * k * -1;   // marks above the teeth are outside the patient
      if (y < 8 || y > 176) continue;
      const out = y < Y;
      marks += `<line x1="150" x2="${c % 5 ? 158 : 164}" y1="${y}" y2="${y}" stroke="${out ? '#1d2a33' : '#5d6b75'}" stroke-width="${c % 5 ? 1 : 2}"/>`;
      if (c % 5 === 0) marks += `<text x="168" y="${y + 4}" font-size="11" fill="${out ? '#e6e8ea' : '#5d6b75'}">${c}</text>`;
    }
    const tip = through ? `<text x="210" y="150" font-size="11" fill="#c9a6a0">tip → ${rotated ? 'LEFT' : 'anterior'}</text>` : '';
    return `<svg class="d-nv-pic" viewBox="0 0 300 196" width="300" height="196" aria-hidden="true">
      <rect x="0" y="${Y}" width="300" height="104" fill="#3a2a2a" opacity=".55"/>
      <text x="8" y="${Y + 16}" font-size="11" fill="#c9a6a0">patient (mouth)</text>
      <rect x="140" y="4" width="22" height="188" rx="6" fill="#dfe8ee" opacity=".92"/>
      <rect x="140" y="${Y}" width="22" height="100" fill="#3a2a2a" opacity=".55"/>
      ${marks}
      <line x1="96" x2="206" y1="${Y}" y2="${Y}" stroke="#f0c36a" stroke-width="3"/>
      <text x="210" y="${Y + 4}" font-size="12" fill="#f0c36a">teeth</text>${tip}</svg>`;
  },

  // End-on drawing of the two lumens (where the scope can go).
  lumenPic() {
    return `<svg class="d-nv-pic" viewBox="0 0 200 110" width="200" height="110" aria-hidden="true">
      <ellipse cx="100" cy="55" rx="70" ry="44" fill="#dfe8ee" opacity=".9"/>
      <path d="M100 17 A36 38 0 0 0 100 93 Z" fill="#20303b"/><path d="M104 17 A36 38 0 0 1 104 93 Z" fill="#1f3a5f"/>
      <text x="78" y="59" font-size="9" fill="#e6e8ea" text-anchor="middle">tracheal</text>
      <text x="124" y="59" font-size="9" fill="#cfe2ff" text-anchor="middle">bronchial</text></svg>`;
  },

  steps() {
    const st = this.st, T = this.tube, ph = this.phase, ch = this.choice;
    const done = (x) => (x ? ' class="done"' : '');
    let s = [];
    if (ph === 'setup') s = ch.task === 'fix' ? ['Choose the difficulty (the patients are random)', 'Press Start'] : ['Choose the patient, the tube size and the technique', 'Press Start'];
    else if (ch.task === 'fix') { DLT.Main.el.steps.innerHTML = DLT.Challenge.steps().join(''); return; }
    else {
      const inB = T && T.side;
      s.push(`<li${done(st.cords)}>Bronchial tip through the cords (concave side anterior)</li>`);
      s.push(`<li${done(!st.stylet)}>Stylet out</li>`);
      if (ch.tech === 'blind') {
        s.push(`<li${done(st.rotated)}>Turn the tube 90° to the LEFT</li>`);
        s.push(`<li${done(inB)}>Advance to ≈ ${this.pt.formulaCm} cm at the teeth, or gentle resistance</li>`);
      } else {
        s.push(`<li${done(this.mode === 'bronch' || inB)}>Scope down the bronchial lumen</li>`);
        s.push(`<li${done(inB)}>Scope into the LEFT main bronchus → railroad the tube</li>`);
      }
      s.push(`<li${done(ph === 'check' || ph === 'done')}>Tracheal cuff up</li>`);
      s.push(`<li${done(st.checkedT)}>Tracheal lumen: carina, blue cuff edge just inside the left main bronchus</li>`);
      s.push(`<li${done(T && T.sealed() && !T.classify().hern)}>Bronchial cuff 1–2 mL under vision, no bulge</li>`);
      s.push(`<li${done(st.checkedB)}>Bronchial lumen: the upper / lower lobe split ahead, open</li>`);
      s.push(`<li${done(ph === 'done' || ph === 'olv')}>Position confirmed → ${ch.task === 'case' ? 'on to the operation' : 'finish'}</li>`);
      // During / after the operation show only its steps (the placement list is done by then).
      if (ch.task === 'olv' || (ch.task === 'case' && this.placeScore && (DLT.OLV.on || ph === 'done'))) s = [];
      if (DLT.OLV.on || (ph === 'done' && ch.task !== 'place')) s.push(...DLT.OLV.steps());
      e(s); return;
    }
    e(s.map((x) => `<li>${x}</li>`));
    function e(list) { DLT.Main.el.steps.innerHTML = list.join(''); }
  },

  status() {
    const T = this.tube, el = this.el.status;
    if (!T || this.phase === 'setup') { el.innerHTML = ''; return; }
    const t = Math.round(this.st.t);
    if (this.phase === 'blind') this.el.noview.innerHTML = this.noviewHTML();
    const O = DLT.OLV;
    el.innerHTML = (O.on ? `Clamped: <b>${O.clampT ? 'tracheal' : ''}${O.clampT && O.clampB ? ' + ' : ''}${O.clampB ? 'bronchial' : ''}${!O.clampT && !O.clampB ? 'none' : ''}</b><br>` : '')
      + `Depth at the teeth: <b>${this.teeth(T.u)} cm</b> · ${T.fr} Fr<br>`
      + `Bronchial cuff: <b>${T.cuffB} mL</b>${T.cuffB && !(this.choice.task === 'fix' && !(DLT.Challenge.cur && DLT.Challenge.cur.dx)) ? (T.sealed() ? ' (sealed)' : ' (leak)') : ''}<br>`
      + `Scope: ${this.mode === 'off' ? 'out' : this.mode === 'trach' ? 'tracheal lumen' : 'bronchial lumen'} · `
      + `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  },

  actions() {
    const ph = this.phase, st = this.st, T = this.tube, m = this.mode;
    const B = (a, label, opt = {}) => `<button data-a="${a}"${opt.dis ? ' disabled' : ''}${opt.cls ? ` class="${opt.cls}"` : ''}${opt.title ? ` title="${opt.title}"` : ''}>${label}</button>`;
    const row = (...b) => `<div class="b-row">${b.join('')}</div>`;
    let h = '';
    if (ph === 'setup') h = row(B('start', 'Start &#9654;', { cls: 'c-primary' })) + row(B('newpt', '&#8635; New patient'));
    else if (ph === 'done' && this.choice.task === 'fix') {
      h = DLT.Challenge.on ? row(B('chnext', 'Next round &#9654;', { cls: 'c-primary' }))
        : row(B('chagain', '&#8634; New challenge', { cls: 'c-primary' }), B('again', 'Back to the start'));
    } else if (ph === 'done') h = row(B('again', '&#8634; Same patient again'), B('newpt', 'New patient'));
    else if (ph === 'olv' || (this.choice.task === 'bleed' && ph === 'check')) {
      h = DLT.OLV.actions(B, row);
      if (this.choice.task === 'bleed') h += row(B('finish', 'Finish now'));
    } else {
      if (!st.cords || st.stylet) h += row(B('cords', 'Through the cords', { dis: st.cords }), B('stylet', 'Stylet out', { dis: !st.cords || !st.stylet }));
      const scopeRow = row(B('trach', 'Scope: tracheal', { cls: m === 'trach' ? 'on' : '' }), B('bronch', 'Scope: bronchial', { cls: m === 'bronch' ? 'on' : '' }), B('scopeout', 'Scope out', { dis: m === 'off' }));
      if (ph === 'blind') {
        h += row(B('rotate', '&#8634; Turn 90° left', { dis: !st.cords || st.rotated }));
        h += row(B('out5', '&#9650; Out 0.5'), B('in5', '&#9660; In 0.5'), B('in10', '&#9660; In 1 cm'));
        h += row(B('tcuff', 'Tracheal cuff up · check &#9654;', { dis: !st.cords || T.u < -40, cls: 'c-primary' }));
      } else if (ph === 'fob') {
        if (!st.stylet) h += scopeRow + row(B('rail', '&#10140; Railroad the tube over the scope', { cls: 'c-primary', dis: m !== 'bronch' }));
      } else {
        h += scopeRow;
        h += row(B('cuffdown', '&minus; 0.5 mL'), B('cuffup', '+ 0.5 mL'), B('cuff0', 'Deflate', { dis: !T.cuffB }));
        h += row(B('out10', '&#9650; Out 1'), B('out5', 'Out 0.5'), B('in5', 'In 0.5'), B('in10', '&#9660; In 1'));
        h += row(B('rotate', '&#8634; Turn left', { dis: st.rotated, title: 'Turn the tube 90° to the left (for re-advancing from the trachea)' }),
          B('rail', '&#10140; Railroad', { dis: m !== 'bronch', title: 'Slide the tube over the scope (scope in the bronchial lumen, ahead of the tube)' }));
        if (this.choice.task === 'fix') {
          h += DLT.Challenge.actions(B, row);
          h += row(B('finish', 'Round done &#9654;', { cls: 'c-primary', dis: !(DLT.Challenge.cur && DLT.Challenge.cur.dx) }));
        } else if (this.choice.task !== 'bleed') h += row(B('finish', this.choice.task === 'case' ? '&#10004; Position confirmed — on to the operation &#9654;' : '&#10004; Position confirmed — finish', { cls: 'c-primary' }));
      }
    }
    this.el.actions.innerHTML = h;
  },

  // ==== Score =================================================================================================
  // 8c-2: the whole case / haemoptysis = placement rows + one-lung ventilation rows (olv.js).
  finish() {
    const task = this.choice.task, T = this.tube, O = DLT.OLV;
    if (task === 'fix') { DLT.Challenge.endRound(); return; }     // 8c-3: score this challenge round
    if (task === 'case' && this.phase === 'check') {        // placement done → on to the operation
      this.placeScore = this.scorePlacement();
      this.setMode('off', true);
      this.phase = 'olv';
      O.start('case');
      this.refresh();
      return;
    }
    let rows = [], tips = [], cap = 100, head = '';
    const pos = T.classify();
    if (task !== 'olv') {
      const p = task === 'case' ? this.placeScore : this.scorePlacement();
      if (task !== 'place') rows.push({ label: 'Placement', points: null });
      rows.push(...p.rows); tips.push(...p.tips); cap = p.cap; head = p.head;
    }
    if (task !== 'place') {
      const o = O.score();
      rows.push({ label: task === 'bleed' ? 'Haemoptysis' : 'One-lung ventilation', points: null }, ...o.rows);
      tips.push(...o.tips); cap = Math.min(cap, o.cap);
      if (task !== 'bleed' && pos.pos !== 'ideal' && pos.pos !== 'ok') rows.push({ label: `Tube position at the end: ${pos.pos === 'right' ? 'right main bronchus' : pos.pos}`, points: -10 });
      const total = Math.min(cap, 100 - rows.reduce((a, r) => a - (r.points || 0), 0));
      const trouble = cap < 100 || total < 75;
      head = task === 'bleed' ? (O.s.isolatedAt === null ? 'Lungs NOT separated ✖' : trouble ? 'Lungs separated — with problems' : 'Lungs separated ✔')
        : trouble ? 'Operation over — with problems' : 'Operation over ✔';
    }
    this.setMode('off', true);
    this.phase = 'done';
    O.on = false;
    this.showScore(head, rows, tips, cap, pos);
  },

  // Placement rows (8c-1).
  scorePlacement() {
    const T = this.tube, st = this.st, pt = this.pt, pos = T.classify();
    const rows = [], tips = [];
    const pen = (label, p) => rows.push({ label, points: -p });
    const ok = (label) => rows.push({ label, points: 0 });
    // Final position.
    const cpTxt = pos.cp >= 0 ? `${Math.round(pos.cp)} mm inside the left main bronchus` : `${Math.round(-pos.cp)} mm ABOVE the carina`;
    let cap = 100, head;
    switch (pos.pos) {
      case 'ideal': ok(`Position: ideal — cuff edge ${cpTxt}`); head = 'Left DLT in the right place ✔'; break;   // (the cuff can still spoil it — below)
      case 'ok': pen(`Position: acceptable but deep — cuff edge ${cpTxt}`, 5); head = 'Left DLT in place (a little deep)';
        tips.push('The blue cuff edge should sit just inside the left main bronchus (0–5 mm). Deeper, the tip creeps toward the upper lobe opening — and it moves when the patient is turned.'); break;
      case 'deep': pen(`Position: TOO DEEP — tip ${pos.tipToSplit > 0 ? Math.round(pos.tipToSplit) + ' mm from' : 'past'} the upper / lower lobe split`, 35); cap = 60; head = 'Too deep ✖';
        tips.push('Too deep: through the tracheal lumen you could not see the blue cuff; through the bronchial lumen only one lobe opening was in view. The left upper lobe is blocked. Deflate, withdraw 0.5–1 cm at a time until the cuff edge appears just below the carina.'); break;
      case 'shallow': pen(`Position: TOO SHALLOW — cuff edge ${cpTxt}`, 35); cap = 60; head = 'Too shallow ✖';
        tips.push('Too shallow: the blue cuff sat over the carina. It can block the right main bronchus, and the tube falls out of the bronchus when the patient is turned. Deflate, advance 0.5 cm at a time under vision from the tracheal lumen.'); break;
      case 'trachea': pen('Position: the tip is still in the TRACHEA — no lung isolation', 50); cap = 40; head = 'Not in a bronchus ✖';
        tips.push('Both lumens open into the trachea: no isolation at all. Advance into the left main bronchus — best over the scope (railroad).'); break;
      case 'right': pen('Position: WRONG SIDE — right main bronchus', 50); cap = 40; head = 'Wrong side: right main bronchus ✖';
        tips.push('Through the tracheal lumen the tube was going to the RIGHT of the carina; through the bronchial lumen, the right upper lobe opening (3 segments) was blocked or bronchus intermedius ahead. Fix: deflate, withdraw until the tip is above the carina, then put the scope down the bronchial lumen into the LEFT main bronchus and railroad. Blind: always turn 90° left after the cords.'); break;
    }
    // Size.
    const gap = pt.lmbD - T.limbOD;
    if (gap < 0.9) { pen(`Tube big for this bronchus (${pt.lmbD.toFixed(1)} mm vs limb ${T.limbOD} mm)`, 10); tips.push(`The CT showed a ${pt.lmbD.toFixed(1)} mm left main bronchus: a bronchial limb of ${T.limbOD} mm hardly fits — it stops early and can tear the bronchus. A smaller tube (35 Fr, limb 9.5 mm) fits; the chart (sex / height) is only a starting point.`); }
    else if (gap > 4.2) { pen(`Tube small for this bronchus (${pt.lmbD.toFixed(1)} mm vs limb ${T.limbOD} mm)`, 5); tips.push(`A small tube in a wide bronchus needs a lot of cuff air to seal (here ≈ ${T.need.toFixed(1)} mL) — high cuff pressure, more herniation and more movement. ${pt.chartFr} Fr would fit better.`); }
    else ok(`Size ${T.fr} Fr fits (limb ${T.limbOD} mm in a ${pt.lmbD.toFixed(1)} mm bronchus)`);
    // Cuff.
    if (pos.pos !== 'trachea') {
      if (pos.hern) { pen(`Bronchial cuff HERNIATED over the carina (${T.cuffB} mL)`, 15); tips.push('An over-filled bronchial cuff bulges out over the carina and can block the other main bronchus. Usually 1–2 mL is enough; inflate in 0.5 mL steps while watching from the tracheal lumen, and stop when the leak stops.'); }
      else if (!T.sealed()) { pen(`Bronchial cuff not sealing (${T.cuffB} of ≈ ${T.need.toFixed(1)} mL)`, 15); tips.push('Without a seal the lungs are not separated: blood or pus can spill over, and the lung will not collapse well. Add air in 0.5 mL steps until the leak stops.'); }
      else if (T.cuffB > 3) pen(`High bronchial cuff volume (${T.cuffB} mL)`, 5);
      else ok(`Bronchial cuff sealed with ${T.cuffB} mL`);
    }
    if (st.blindInflate) { pen('Bronchial cuff inflated without watching it', 3); tips.push('Inflate the bronchial cuff with the scope in the TRACHEAL lumen: you see the blue cuff fill, and you see at once if it starts to bulge over the carina.'); }
    // Safety.
    if (st.styletDeep) { pen('Advanced with the stylet still in', 10); tips.push('Remove the stylet as soon as the bronchial tip is past the cords: a stiff tube is pushed into the bronchus like a spear.'); }
    if (st.forced) { pen(`Forced against resistance (${st.forced}×)`, Math.min(30, 15 * st.forced)); tips.push('Resistance means the tip is wedged in a bronchus narrower than itself. Stop, look — never force a DLT (bronchial rupture is rare but often fatal).'); }
    if (st.movedInflated) { pen(`Tube moved with the bronchial cuff up (${st.movedInflated}×)`, Math.min(15, 5 * st.movedInflated)); tips.push('Always deflate the bronchial cuff before moving the tube, then re-inflate under vision.'); }
    // Checks after the last change.
    if (!st.checkedT) { pen('Not checked through the TRACHEAL lumen after the last change', 20); tips.push('After every move, look through the tracheal lumen: carina, and the blue cuff edge just inside the left main bronchus. This is the one view that tells you depth.'); }
    else ok('Checked through the tracheal lumen');
    if (!st.checkedB) { pen('Not checked through the BRONCHIAL lumen after the last change', 10); tips.push('Then look through the bronchial lumen: the left upper and lower lobe openings should both be ahead and open — if you see only one, the tube is too deep.'); }
    else ok('Checked through the bronchial lumen');
    if (st.hits > 4) pen(`Scope hit the walls ${st.hits}×`, Math.min(8, st.hits - 4));
    const t = Math.round(st.t);
    if (t > 240) pen(`Time ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} (over 4 min)`, Math.min(10, Math.floor((t - 240) / 30) + 1));
    else ok(`Time ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`);
    if (this.choice.tech === 'blind' && st.sideTries && st.everRight) tips.push('Blind placement went right at least once. Turning the tube 90° left after the cords helps, but the scope is what proves the side.');
    if ((pos.pos === 'ideal' || pos.pos === 'ok') && (pos.hern || !T.sealed())) {
      head = pos.hern ? 'Right depth — but the cuff herniated ✖' : 'Right depth — but the cuff does not seal ✖';
      cap = 80;
    }
    if (!tips.length) tips.push('Clean placement: ideal depth, sealed cuff, both lumens checked. Try a harder patient (short left main bronchus, or the small woman) next.');
    return { rows, tips, cap, head, pos };
  },

  showScore(head, rows, tips, cap, pos) {
    const lost = rows.reduce((a, r) => a - (r.points || 0), 0);
    const total = Math.max(0, Math.min(cap, 100 - lost));
    const grade = total >= 90 ? 'Excellent' : total >= 75 ? 'Good' : total >= 60 ? 'Satisfactory' : 'Keep practising';
    let best = {};
    try { best = JSON.parse(localStorage.getItem('fobDltBest') || '{}'); } catch (e) { /* ignore */ }
    const key = `${this.choice.kase}-${this.choice.level}${this.choice.task === 'place' ? '' : '-' + this.choice.task}`, prev = best[key];
    if (prev === undefined || total > prev) { best[key] = total; try { localStorage.setItem('fobDltBest', JSON.stringify(best)); } catch (e) { /* ignore */ } }
    const r = this.el.result;
    r.hidden = false;
    r.innerHTML = `<div class="d-head${cap < 100 ? ' bad' : ''}">${head}</div>`
      + `<div class="d-score"><span>${total}</span><small>${grade}<br>${prev === undefined ? 'First score for this patient type' : total > prev ? `New best! (was ${prev})` : `Your best: ${prev}`}</small></div>`
      + `<table>${rows.map((x) => (x.points === null ? `<tr class="d-sec"><td colspan="2">${x.label}</td></tr>`
        : `<tr><td>${x.label}</td><td class="${x.points < 0 ? 'neg' : ''}">${x.points < 0 ? x.points : '✔'}</td></tr>`)).join('')}</table>`
      + `<ul>${tips.map((x) => `<li>${x}</li>`).join('')}</ul>`;
    this.lastScore = { total, rows, tips, pos };
    this.refresh();
    r.scrollIntoView({ behavior: 'smooth', block: 'start' });
  },

  // ==== Schematic (front view, like a chest X-ray: the patient's right on the left) ============================
  drawSchema() {
    const cv = this.el.schema; if (!cv || this.el.schemaBox.hidden) return;
    const g = cv.getContext('2d'), W = cv.width, H = cv.height;
    g.clearRect(0, 0, W, H);
    const a = this.airway, T = this.tube, main = a.branches[0];
    const n = main.P.length - 1, Lv = main.R[n], Cv = main.T[n], O = main.P[n];
    const x = (p) => p.clone().sub(O).dot(Lv), y = (p) => p.clone().sub(O).dot(Cv);
    const S = Math.min(W / 120, H / 115), X0 = W / 2, Y0 = H * 0.45;
    const sx = (p) => X0 + x(p) * S, sy = (p) => Y0 + y(p) * S;
    const line = (pts, w, col) => {
      g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(sx(p), sy(p)) : g.moveTo(sx(p), sy(p)))); g.stroke();
    };
    // Airway: wall, then lumen.
    for (const pass of [0, 1]) {
      for (const br of a.branches) {
        let pts = br.P;
        if (br.isMain) pts = br.P.filter((p, i) => br.s[i] > br.length - 55);
        if (br.isOeso) continue;
        const d = br.isMain ? 2 * T_r(br) : (br.spec ? br.spec.diameter : 10);
        line(pts, (d + (pass ? 0 : 2.4)) * S, pass ? '#1b2228' : '#7f8f9b');
      }
    }
    function T_r(br) { const pr = br.prof[br.prof.length - 1]; return pr.reduce((s, v) => s + v, 0) / pr.length; }
    if (T && this.phase !== 'setup') {
      const limb = [], bodyPts = [];
      for (let u = T.u; u >= T.u - DLT.Tube.PORT; u -= 2) limb.push(T.center(u));
      for (let u = T.u - DLT.Tube.PORT; u >= T.u - DLT.Tube.PORT - 50; u -= 3) bodyPts.push(T.center(u).addScaledVector(T.body.L, -(T.sg() || 1) * (T.limbR + 2) / 2));
      line(bodyPts, T.od * S, 'rgba(226,234,238,0.55)');
      line(limb, T.limbOD * S, 'rgba(226,234,238,0.75)');
      for (let u = T.u - DLT.Tube.CUFF_DIST; u > T.u - DLT.Tube.CUFF_DIST - DLT.Tube.CUFF_LEN - T.herniation(); u -= 1) {
        line([T.center(u), T.center(u - 1)], 2 * Math.max(T.cuffR(u), T.cuffR(u - 1), T.limbR) * S, '#2a6be0');   // cuff, ring by ring
      }
      const tip = T.center(T.u); g.fillStyle = '#fff'; g.beginPath(); g.arc(sx(tip), sy(tip), 2.5, 0, 7); g.fill();
      const port = T.center(T.u - DLT.Tube.PORT); g.fillStyle = '#9fe39f'; g.beginPath(); g.arc(sx(port), sy(port), 2.5, 0, 7); g.fill();
    }
    if (this.scope) { const p = this.scope.tip; g.fillStyle = '#f2d27a'; g.beginPath(); g.arc(sx(p), sy(p), 3, 0, 7); g.fill(); }
    g.fillStyle = '#c9d2da'; g.font = '11px sans-serif'; g.textAlign = 'center';
    g.fillText('R', 10, 14); g.fillText('L', W - 10, 14);
    g.textAlign = 'left'; g.font = '10px sans-serif';
    g.fillText('white = tube tip · green = tracheal opening · yellow = scope', 5, H - 6);
  },
};
