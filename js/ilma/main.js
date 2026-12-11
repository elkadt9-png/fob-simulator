// main.js — 8b-1: the INTUBATING LARYNGEAL MASK page (ilma.html), first device: the RIGID-HANDLE intubating mask.
//
// Flow (phase):
//   setup  → choose the patient, the difficulty, the technique and the mask size, press Start
//   mask   → cuff flat, insert, cuff up (≤ 60 cmH₂O), Chandy step 1 (rock the handle / in-out for the best ventilation)
//   tube   → tube to the 15 cm line, then
//              blind: Chandy step 2 (lift), advance and read the resistance; up-down manoeuvre for a folded epiglottis
//              scope: scope through the tube out of the mask into the trachea, railroad the tube
//            tube cuff up → the capnogram says trachea or oesophagus → "Tube is in the trachea" moves on
//   remove → deflate the mask cuff, connector off, swing the mask out, stabilising rod, slide the mask off, rod out,
//            reconnect and check the capnogram again → Finish → score
// The numbers are in model.js, the side drawing in side.js, the scope view in view3d.js.
// 8b-2 (2026-12-11): a second DEVICE, the gel-cuff mask + fibrescope + Aintree catheter (gel.js). When
// choice.dev === 'gel' the panel, the actions, the ventilation and the score come from ILMA.Gel; the frame loop,
// the monitor, the scope and the side drawing are shared.
// 8b-3 (2026-12-11): a third DEVICE, the video laryngeal mask (video.js): a camera in the mask bowl shows the larynx
// live; the tube goes through the channel under vision. It reuses the rigid mask's numbers and most of its actions;
// ILMA.Video.act() takes the ones that differ, and ILMA.Video.render() draws the camera picture instead of the scope.

window.ILMA = window.ILMA || {};

ILMA.Main = {
  choice: { kase: 'cico', level: 'learn', tech: 'blind', size: 5, dev: 'rigid' },
  gel() { return this.choice.dev === 'gel'; },
  vid() { return this.choice.dev === 'video'; },

  start() {
    const $ = (id) => document.getElementById(id);
    $('loading').style.display = 'none';
    try { Object.assign(this.choice, JSON.parse(localStorage.getItem('fobIlma') || '{}')); } catch (e) { /* ignore */ }
    if (!ILMA.Model.CASES.find((k) => k.id === this.choice.kase)) this.choice.kase = 'cico';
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
      cases: $('d-cases'), levels: $('d-levels'), techs: $('d-techs'), sizes: $('i-sizes'), brief: $('d-brief'), steps: $('d-steps'),
      status: $('d-status'), actions: $('c-actions'), result: $('d-result'), msg: $('d-msg'), hud: $('d-hud'), pad: $('d-pad'),
      setup: $('d-setup'), side: $('i-side'), mon: $('i-mon'), cap: $('i-cap'), devs: $('i-devs'), techwrap: $('i-techwrap'), sub: $('i-sub'),
    };
    this.el.devs.innerHTML = '<button data-v="rigid">Rigid handle<small>blind (Chandy) or over the scope</small></button>'
      + '<button data-v="gel">Gel mask + Aintree<small>scope, catheter, tube over it</small></button>'
      + '<button data-v="video">Video mask<small>camera in the mask, tube under vision</small></button>';
    ILMA.Side.init(this.el.side);
    this.el.cases.innerHTML = ILMA.Model.CASES.map((k) => `<button data-v="${k.id}">${k.name}</button>`).join('');
    this.el.levels.innerHTML = '<button data-v="learn">Learning</button><button data-v="real">Real-life</button>';
    this.el.techs.innerHTML = '<button data-v="blind">Blind<small>Chandy manoeuvre, feel and capnography</small></button>'
      + '<button data-v="scope">Fibreoptic-guided<small>scope through the tube, out of the mask</small></button>';
    this.el.sizes.innerHTML = ILMA.Model.SIZES.map((s) => `<button data-v="${s}">Size ${s}</button>`).join('');
    const chips = (el, key) => el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || this.phase !== 'setup') return;
      this.choice[key] = key === 'size' ? Number(b.dataset.v) : b.dataset.v;
      try { localStorage.setItem('fobIlma', JSON.stringify(this.choice)); } catch (er) { /* ignore */ }
      this.reset();
    });
    chips(this.el.cases, 'kase'); chips(this.el.levels, 'level'); chips(this.el.techs, 'tech'); chips(this.el.sizes, 'size'); chips(this.el.devs, 'dev');
    this.el.actions.addEventListener('click', (e) => { const b = e.target.closest('button[data-a]'); if (b && !b.disabled) this.act(b.dataset.a); });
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
    // 8b-4: reading pages in the slide-in panel (the simulator pauses while it is open)
    if (FOB.Docs && document.getElementById('docs')) FOB.Docs.init(() => { for (const k in this.padHeld) this.padHeld[k] = false; this.el.pad.querySelectorAll('.down').forEach((b) => b.classList.remove('down')); }, {
      'ilma-manual':  { file: 'ilma-manual.html',  title: '&#128214; User manual' },
      'ilma-anatomy': { file: 'ilma-anatomy.html', title: '&#129729; Anatomy' },
      'ilma-guide':   { file: 'ilma-guide.html',   title: '&#128216; Clinical guide' },
      'ilma-quiz':    { file: 'ilma-quiz.html',    title: '&#10067; Quiz' },
    });
    this.reset();
    const clock = new THREE.Clock();
    renderer.setAnimationLoop(() => this.frame(Math.min(clock.getDelta(), 0.1)));
  },

  kase() { return ILMA.Model.CASES.find((k) => k.id === this.choice.kase) || ILMA.Model.CASES[0]; },
  real() { return this.choice.level === 'real'; },

  // The 3D airway (only needed for the scope-guided technique, built at start for simplicity).
  reset() {
    this.dropScope();
    if (this.el) ILMA.Video.drop(this);
    if (this.airway) this.airway.dispose();
    const c = FOB.Anatomy.build({ route: 'oral', side: 'right', age: 'adult', state: 'asleep', scenario: 'normal', level: 'learn' });
    c.label = 'Intubating laryngeal mask';
    this.c = c;
    this.airway = FOB.Airway.create(this.scene, c);
    FOB.Labels.setCase(this.airway, c);
    this.scopeCfg = { ...FOB.config.scope, tipRadius: 2.0, bendingSectionLength: 25, advanceSpeed: 14 };
    this.m = null;
    this.phase = 'setup';
    this.st = { t: 0 };
    this.el.result.hidden = true;
    this.capData = [];
    this.out = false; this.outDone = false;
    this.say('');
    this.refresh();
  },

  begin() {
    const k = this.kase();
    this.m = ILMA.Model.create(k, this.choice.level, this.gel() ? 'scope' : this.vid() ? 'video' : this.choice.tech);
    this.m.size = this.choice.size;
    if (this.gel()) ILMA.Gel.extend(this.m);
    if (this.vid()) ILMA.Video.extend(this.m);
    this.st = { t: 0, breathT: 0, beatT: 0, checkedCO2: false, co2Seen: 0, flatAtInsert: null, optimised: null, listened: false,
      wrongSeen: 0, confirmedWrong: false, overP: false, hits: 0, wasHit: false, co2After: false, co2AfterSeen: 0 };
    this.phase = 'mask';
    if (this.gel()) ILMA.Gel.begin(this);
    else if (this.vid()) ILMA.Video.begin(this);
    else this.say('Pre-oxygenated, head neutral on a pillow. Deflate the cuff flat, then insert the mask.', 'info');
    this.refresh();
  },

  // ==== Actions ==========================================================================================
  act(a) {
    const m = this.m, st = this.st, M = ILMA.Model, k = this.kase();
    const say = (r) => { if (r && r.msg) this.say(r.msg, r.kind || 'info'); };
    if (this.gel() && m && !['start', 'again', 'newpt', 'finish'].includes(a)) { ILMA.Gel.act(this, a); return; }
    if (this.vid() && m && this.phase !== 'done' && ILMA.Video.act(this, a)) { this.refresh(); return; }
    switch (a) {
      case 'start': this.begin(); return;
      case 'again': case 'newpt': this.reset(); return;
      case 'flat': m.flat = true; FX.hiss(); this.say('Cuff deflated flat (no wrinkles at the tip), back of the mask lubricated.', 'info'); break;
      case 'insert':
        st.flatAtInsert = st.flatAtInsert == null ? m.flat : st.flatAtInsert;
        say({ msg: M.insert(m), kind: m.flat ? 'info' : 'warn' }); FX.tick(); m.ml = 0; break;
      case 'cup': m.ml = Math.min(M.MAX_ML[m.size], m.ml + 5); FX.click(); if (M.cuffP(m) > 60) { st.overP = true; this.say(`Cuff pressure ${M.cuffP(m)} cmH₂O — above 60. Let some air out.`, 'warn'); } break;
      case 'cdn': m.ml = Math.max(0, m.ml - 2); FX.click(); break;
      case 'rockA': m.adj.ang -= 5; FX.tick(); break;          // opening aims more anterior
      case 'rockP': m.adj.ang += 5; FX.tick(); break;          // more posterior
      case 'mIn': m.adj.dz += 5; FX.tick(); break;
      case 'mOut': m.adj.dz -= 5; FX.tick(); break;
      case 'updown': M.upDown(m); m.adj.dz = 0; FX.tick(); this.say('Up-down manoeuvre: mask withdrawn ~6 cm with the cuff up, then pushed back in.', 'info'); break;
      case 'reinsert': m.ml = 0; m.d = 0; m.path = null; say({ msg: M.insert(m), kind: 'info' }); FX.tick(); break;
      case 'tube15':
        if (st.optimised == null) { st.optimised = M.vq(m); st.bestQ = M.bestVq(m); }
        m.d = 15; m.path = null; this.phase = 'tube'; FX.tick();
        this.say(this.choice.tech === 'scope' ? 'Tube to the 15 cm line: its tip is at the elevating bar. Now the scope down the tube.'
          : 'Tube to the 15 cm line: its tip is at the elevating bar. Now advance it gently — feel for resistance.', 'info');
        break;
      case 'lift': m.lift = !m.lift; break;
      case 'tin5': say(M.moveTube(m, 0.5)); this.afterMove(); break;
      case 'tin10': say(M.moveTube(m, 1)); this.afterMove(); break;
      case 'tout10': say(M.moveTube(m, -1)); this.afterMove(); break;
      case 'tback': m.d = Math.min(m.d, 15); m.path = null; m.tml = 0; m.connected = false; this.afterMove(); this.say('Tube back to the 15 cm line: ventilate through it (in the mask) while you think.', 'info'); break;
      case 'force': say(M.moveTube(m, 0.5, true)); FX.bump(0.8); this.afterMove(); break;
      case 'tcuff': m.tml = 6; m.connected = true; FX.hiss(); st.co2Seen = 0; this.say('Tube cuff up, circuit on the tube. Watch the capnogram.', 'info'); break;
      case 'tcuff0': m.tml = 0; m.connected = false; FX.hiss(); break;
      case 'listen': this.listen(); break;
      case 'scopeIn': this.makeScope(); break;
      case 'scopeOut': this.dropScope(); break;
      case 'rail': this.railroad(); break;
      case 'confirm':
        if (M.tubeClass(m) !== 'ok' && M.tubeClass(m) !== 'deep') st.confirmedWrong = M.tubeClass(m);
        this.phase = 'remove'; m.stage = 0; this.dropScope();
        this.say('Now take the mask out over the tube without pulling the tube out.', 'info'); break;
      // ---- removal ----
      case 'rDefl': m.maskCuffDown = true; m.ml = 0; FX.hiss(); break;
      case 'rConn': m.connectorOff = true; m.removing = true; this.say('Connector off: no ventilation until you reconnect — be quick.', 'warn'); break;
      case 'rSwing': if (!m.maskCuffDown) m.trauma++; m.stage = 1; FX.tick(); this.say('Mask swung out along the palate; holding the tube, the mask is at the mouth.', 'info'); break;
      case 'rRod': m.rodUsed = true; FX.click(); this.say('Stabilising rod pushed into the tube: it holds the tube in while the mask slides off.', 'info'); break;
      case 'rOff': this.slideOff(); break;
      case 'rRodOut': m.stage = 3; this.say('Rod out, tube held at the mouth, pilot balloon eased through the mask.', 'info'); break;
      case 'rReconn': m.removing = false; m.connected = true; m.removed = true; st.co2AfterSeen = 0; this.say('Connector back on, ventilating. Check the capnogram again.', 'info'); break;
      case 'finish': this.finish(); return;
    }
    this.refresh();
  },

  afterMove() {
    const m = this.m;
    if (m.tml && m.d !== this.lastD) { this.st.movedCuffed = (this.st.movedCuffed || 0) + 1; }
    this.lastD = m.d;
    this.st.co2Seen = 0;
    FX.tick();
  },

  slideOff() {
    const m = this.m, real = this.real();
    m.stage = 2; m.ins = false;
    if (m.rodUsed) { m.d = Math.max(15, m.d - 0.3); this.say('Mask off over the rod. The tube stayed in.', 'info'); return; }
    if (real && Math.random() < 0.6) {
      m.dislodged = 2; m.path = null; m.d = 0;
      this.say('Without the rod the tube came out WITH the mask. The patient is not intubated any more.', 'bad'); FX.fail();
      this.out = true;
    } else {
      m.dislodged = 1; m.d -= 3;
      this.say('Without the rod the tube came back ~3 cm with the mask. Check where its tip is now.', 'warn');
    }
  },

  listen() {
    const m = this.m, v = this.gel() ? ILMA.Gel.vent(this) : ILMA.Model.vent(m);
    this.st.listened = true;
    let t;
    if (!v.via) t = 'Nothing: the patient is not being ventilated.';
    else if (v.via === 'aic') t = 'Small breath sounds both sides with each gentle breath down the catheter.';
    else if (v.via === 'oeso') t = 'Gurgling over the stomach, nothing over the chest.';
    else if (v.one) t = 'Breath sounds on the RIGHT only; left silent. High airway pressure.';
    else if (v.leak) t = 'Breath sounds both sides, and a leak at the mouth with each breath.';
    else if (v.via === 'mask') t = v.q > 0.75 ? 'Good breath sounds both sides, chest rises, little leak.' : v.q > 0.4 ? 'Quiet breath sounds, some leak, the chest rises a little.' : 'Hardly any air entry; big leak or obstruction.';
    else t = 'Equal breath sounds both sides.';
    this.say('&#127897; ' + t, 'info');
  },

  // ==== Scope-guided ======================================================================================
  makeScope() {
    const m = this.m;
    this.dropScope();
    this.v3 = ILMA.View3D.create(this.scene, this.airway, this.c.stations, m);
    const a = this.airway, v = this.v3.start;
    a.startPoint = v.p; a.startDirection = v.T; a.startUp = v.U;
    if (!a.ilmaWrapped) {
      const base = a.constrain;
      a.constrain = function (p, r, prev) {
        let hit = base.call(a, p, r, prev);
        const V = ILMA.Main.v3;
        if (V && V.push(p, r)) { hit = true; a.lastHit = 'tissue'; }
        return hit;
      };
      a.ilmaWrapped = true;
    }
    this.scope = FOB.Scope.create(a, this.scopeCfg);
    this.st.wasHit = false; this.st.scopeUsed = true;
    this.say(m.down ? 'Scope out of the mask… something pink blocks most of the view.' : 'Scope out of the mask opening. Find the cords and go through them.', 'info');
    this.refresh();
  },
  dropScope() {
    this.scope = null;
    if (this.v3) { this.v3.dispose(); this.v3 = null; }
    if (this.renderer) this.renderer.domElement.style.visibility = 'hidden';
  },
  railroad() {
    const m = this.m, sc = this.scope;
    if (!sc) return;
    const loc = sc.location || '';
    if (/Trachea|Carina|Subglottis/i.test(loc)) { m.path = 'trachea'; m.d = 15 + m.k.gc + 6; this.say('Tube railroaded over the scope into the trachea. Scope out, tube cuff up.', 'info'); }
    else if (/Oesophag/i.test(loc)) { m.path = 'oeso'; m.d = 15 + 8; this.say('Tube railroaded over the scope.', 'info'); }
    else { this.say('The scope is not through the cords yet — the tube would just follow it there.', 'warn'); return; }
    FX.tick();
    this.dropScope();
    this.refresh();
  },

  // ==== Frame ============================================================================================
  frame(dt) {
    if (FOB.Docs && FOB.Docs.visible) dt = 0;
    const m = this.m, st = this.st, sc = this.scope, M = ILMA.Model;
    if (m && this.phase !== 'setup' && this.phase !== 'done') {
      st.t += dt;
      const G = this.gel() ? ILMA.Gel : null;
      const v = G ? G.vent(this) : M.vent(m);
      M.oxygen(m, G ? G.oxyV(v) : v, dt);
      if (G) G.frame(this, dt);
      if (this.vid()) ILMA.Video.tick(this, dt);
      // breaths (rate 12) → capnogram
      st.breathT += dt;
      if (st.breathT > 5) {
        st.breathT = 0;
        if (G) G.breath(this, v);
        else {
        if (v.via === 'oeso') m.oesoBreaths++;
        if (v.via) st.lastCO2 = v.co2; else st.lastCO2 = 0;
        if (v.co2 >= 25 && v.via === 'tube') { st.co2Seen++; if (st.co2Seen >= 2) { st.checkedCO2 = true; if (m.removed) st.co2After = true; } }
        if (v.via === 'oeso' && m.connected && m.tml) { st.wrongSeen++; }
        }
      }
      const phase = st.breathT;
      const co2now = v.via && phase > 1.2 && phase < 3.6 ? (st.lastCO2 != null ? st.lastCO2 : v.co2) * Math.min(1, (phase - 1.2) * 3) : 0;
      this.capData.push(co2now); if (this.capData.length > 600) this.capData.shift();
      this.vNow = v;
      // pulse beep, pitch falls with the saturation
      const hr = m.spo2 < 85 ? 118 : 88;
      st.beatT += dt;
      if (st.beatT > 60 / hr) { st.beatT = 0; if (FX.on && FX.on()) FX.tone(380 + (m.spo2 - 50) * 8, 0.07, 0.04); }
      if (this.out && !this.outDone) { this.outDone = true; setTimeout(() => this.finish(), 2500); }
      // 2026-12-11: monitor alarms (js/fx.js FX.Alarm): saturation, heart rate, airway pressure, apnoea (no CO₂).
      FX.Alarm.vitals({ spo2: m.spo2, hr, paw: v.via || v.paw >= 40 ? v.paw : null, apnoea: m.apnoea });
    } else FX.Alarm.vitals(null);
    if (sc) {
      const k = FOB.Input.getCommand(), p = this.padHeld;
      sc.update(dt, {
        flex: Math.max(-1, Math.min(1, k.flex + (p.up ? 1 : 0) - (p.dn ? 1 : 0))),
        rotate: Math.max(-1, Math.min(1, k.rotate + (p.rr ? 1 : 0) - (p.rl ? 1 : 0))),
        advance: Math.max(-1, Math.min(1, k.advance + (p.adv ? 1 : 0) - (p.wd ? 1 : 0))),
      });
      const hit = sc.wallContact && sc.pressure > 0.3;
      if (hit && !st.wasHit) st.hits = (st.hits || 0) + 1;
      st.wasHit = hit;
      sc.applyToCamera(this.camera);
      FOB.Labels.update(dt, this.camera);
      this.el.hud.innerHTML = `<b>Scope (${this.gel() ? (this.m.aic ? 'catheter over it' : 'catheter loaded') : 'through the tube'})</b><br>${sc.location}<br>${(Math.max(0, sc.depth) / 10).toFixed(1)} cm out of the mask`;
      FOB.ScopeView.render(this.scene, this.camera);
    } else { FOB.Labels.render(null); if (!this.vid()) this.el.hud.innerHTML = ''; }
    const vidOn = !sc && ILMA.Video.render(this);           // 8b-3: the video mask's camera picture
    this.renderer.domElement.style.visibility = sc || vidOn ? 'visible' : 'hidden';
    document.body.classList.toggle('no-scope', !sc);
    document.body.classList.toggle('scope-on', !!sc || vidOn);
    this.tick = (this.tick || 0) + dt;
    if (this.tick > 0.1) {
      this.tick = 0;
      this.drawMonitor();
      ILMA.Side.draw(m, !this.real() || this.phase === 'done', m ? m.k.gc : 2.5);
      this.slow = (this.slow || 0) + 1;
      if (this.slow % 3 === 0) { this.status(); this.steps(); }
    }
  },

  // ==== Monitor =============================================================================================
  drawMonitor() {
    const m = this.m, v = this.vNow || { vt: 0, paw: 0 }, M = ILMA.Model;
    const on = m && this.phase !== 'setup';
    const sp = on ? Math.round(m.spo2) : '--';
    const cuff = on && m.dev === 'gel' ? (m.ins ? 'gel — no inflation' : '—') : on && m.ins ? `${M.cuffP(m)} cmH₂O` : '—';
    this.el.mon.querySelector('.m-num').innerHTML =
      `<div class="m-sp${on && m.spo2 < 90 ? ' low' : ''}"><small>SpO₂</small><b>${sp}</b></div>`
      + `<div><small>EtCO₂</small><b>${on && this.st.lastCO2 ? Math.round(this.st.lastCO2) : 0}</b></div>`
      + `<div><small>Vt mL</small><b>${on ? v.vt : '--'}</b></div>`
      + `<div><small>Paw</small><b>${on ? v.paw : '--'}</b></div>`
      + `<div class="m-wide"><small>Mask cuff</small>${cuff}${on && m.ins && m.dev !== 'gel' && M.cuffP(m) > 60 ? ' &#9888;' : ''}</div>`;
    const cv = this.el.cap, g = cv.getContext('2d'), W = cv.width, H = cv.height;
    g.fillStyle = '#05080a'; g.fillRect(0, 0, W, H);
    g.strokeStyle = 'rgba(255,255,255,0.12)'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(0, H - 4); g.lineTo(W, H - 4); g.stroke();
    g.strokeStyle = '#f2d27a'; g.lineWidth = 2; g.beginPath();
    const d = this.capData, n = d.length;
    for (let i = 0; i < n; i++) { const x = W - (n - i) * (W / 600), y = H - 4 - d[i] / 50 * (H - 10); i ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke();
    g.fillStyle = '#9aa3ab'; g.font = '10px sans-serif'; g.fillText('CO₂', 4, 11);
  },

  say(text, kind) {
    const mEl = this.el && this.el.msg;
    if (!mEl) return;
    clearTimeout(this.msgTimer);
    if (!text) { mEl.style.opacity = 0; return; }
    mEl.innerHTML = text; mEl.className = kind || '';
    mEl.style.opacity = 1;
    this.msgTimer = setTimeout(() => { mEl.style.opacity = 0; }, 7000);
  },

  // ==== Panel ===============================================================================================
  refresh() {
    const ch = this.choice, e = this.el, k = this.kase();
    const mark = (el, v) => el.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === String(v)));
    mark(e.cases, ch.kase); mark(e.levels, ch.level); mark(e.techs, ch.tech); mark(e.sizes, ch.size); mark(e.devs, ch.dev);
    e.techwrap.hidden = this.gel() || this.vid();
    e.sub.textContent = this.gel() ? 'gel mask · scope · Aintree catheter · tube over it' : this.vid() ? 'video mask · camera in the bowl · tube under vision' : 'rigid handle · blind or over the scope';
    e.setup.classList.toggle('locked', this.phase !== 'setup');
    const real = this.real();
    e.brief.innerHTML = `<b>${k.op}</b> · ${k.sex === 'F' ? 'Woman' : 'Man'}, ${k.h} cm, <b>${k.kg} kg</b><p>${k.desc}</p>`
      + (real ? '' : this.gel() ? `<p class="d-ct">Gel mask size by weight: 3 = 30–60 kg, 4 = 50–90 kg, 5 = 90 kg and above.</p>`
        : `<p class="d-ct">Mask size by weight: 3 = 30–50 kg, 4 = 50–70 kg, 5 = 70–100 kg.</p>`);
    this.steps(); this.status(); this.actions();
  },

  steps() {
    const m = this.m, st = this.st, ph = this.phase, M = ILMA.Model;
    const done = (x) => (x ? ' class="done"' : '');
    if (ph === 'setup' || !m) { this.el.steps.innerHTML = '<li>Choose the patient, the technique and the mask size</li><li>Press Start</li>'; return; }
    if (this.gel()) { this.el.steps.innerHTML = ILMA.Gel.steps(this); return; }
    if (this.vid()) { this.el.steps.innerHTML = ILMA.Video.steps(this); return; }
    const q = M.vq(m), blind = this.choice.tech === 'blind', past = ph !== 'mask';
    const s = [
      `<li${done(m.flat)}>Deflate the cuff flat, lubricate the back</li>`,
      `<li${done(m.ins || past)}>Insert: along the palate, swing the handle toward the chest</li>`,
      `<li${done(m.ml && M.seal(m) > 0.8 && M.cuffP(m) <= 60 || past)}>Cuff up — no more than 60 cmH₂O</li>`,
      `<li${done(past || q > 0.8)}>Chandy 1: rock the handle for the best ventilation (Vt, CO₂)</li>`,
      `<li${done(past)}>Tube to the 15 cm line</li>`,
      blind ? `<li${done(m.path === 'trachea' && m.d > 15 + m.k.gc)}>Chandy 2: lift the handle a little; advance gently, feel</li>`
        : `<li${done(m.path === 'trachea')}>Scope through the tube, out of the mask, through the cords → railroad</li>`,
      `<li${done(m.tml && m.connected)}>Tube cuff up, ventilate through it</li>`,
      `<li${done(st.checkedCO2 && !m.removed)}>Capnography: CO₂ breath after breath</li>`,
      `<li${done(m.maskCuffDown)}>Mask cuff down, connector off</li>`,
      `<li${done(m.removed)}>Mask out over the tube with the stabilising rod</li>`,
      `<li${done(st.co2After)}>Reconnect, capnography again</li>`,
      `<li${done(ph === 'done')}>Finish</li>`,
    ];
    this.el.steps.innerHTML = s.join('');
  },

  status() {
    const m = this.m, el = this.el.status, M = ILMA.Model;
    if (!m || this.phase === 'setup') { el.innerHTML = ''; return; }
    const t = Math.round(this.st.t), real = this.real();
    if (this.gel()) {
      const ap = Math.round(m.apnoea);
      el.innerHTML = ILMA.Gel.status(this) + `<br>${ap > 2 ? `<b class="i-alarm">Not ventilated ${ap} s</b> · ` : ''}${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
      return;
    }
    let h = `Mask size ${m.size}${m.ins ? `, cuff ${m.ml} mL (${M.cuffP(m)} cmH₂O)` : m.removed || m.stage ? ' — out' : ' — not in'}`;
    if (m.d) h += `<br>Tube: <b>${m.d.toFixed(1)} cm</b> at the handle${m.tml ? ', cuff up' : ''}${m.lift ? ' · handle lifted' : ''}`;
    if (!real && m.ins) {
      const a = M.align(m);
      h += `<br><span class="c-muted">Opening aims ${Math.abs(Math.round(a.ang))}° ${a.ang >= 0 ? 'posterior' : 'anterior'}, ${Math.abs(Math.round(a.dz))} mm ${a.dz >= 0 ? 'deep' : 'shallow'}${a.down ? ', epiglottis FOLDED' : ''}</span>`;
      if (m.d > 15) h += `<br><span class="c-muted">Tube tip: ${M.where(m)}</span>`;
    }
    if (this.vid()) h += ILMA.Video.statusExtra(this);
    const ap = Math.round(m.apnoea);
    h += `<br>${ap > 2 ? `<b class="i-alarm">Not ventilated ${ap} s</b> · ` : ''}${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
    el.innerHTML = h;
  },

  actions() {
    const ph = this.phase, m = this.m, M = ILMA.Model, scopeTech = this.choice.tech === 'scope';
    const B = (a, label, opt = {}) => `<button data-a="${a}"${opt.dis ? ' disabled' : ''}${opt.cls ? ` class="${opt.cls}"` : ''}${opt.title ? ` title="${opt.title}"` : ''}>${label}</button>`;
    const row = (...b) => `<div class="b-row">${b.join('')}</div>`;
    const lab = (t) => `<div class="c-label">${t}</div>`;
    let h = '';
    if (ph === 'setup') h = row(B('start', 'Start &#9654;', { cls: 'c-primary' }));
    else if (ph === 'done') h = row(B('again', '&#8634; Again'));
    else if (this.gel()) h = ILMA.Gel.actions(this, B, row, lab);
    else if (this.vid()) h = ILMA.Video.actions(this, B, row, lab);
    else if (ph === 'mask' || (ph === 'tube' && m.d <= 15 && !this.scope)) {
      if (!m.ins) {
        h += row(B('flat', m.flat ? 'Cuff flat ✔' : 'Deflate cuff flat + lubricate', { dis: m.flat }));
        h += row(B('insert', 'Insert the mask &#9654;', { cls: 'c-primary' }));
      } else {
        h += lab('Mask cuff') + row(B('cdn', '&minus; 2 mL'), B('cup', '+ 5 mL'));
        h += lab('Handle (Chandy 1)') + row(B('rockA', '&#8630; Rock: aim anterior', { title: 'Rotate the mask 5° in the sagittal plane: the opening aims more toward the front of the larynx' }), B('rockP', 'Aim posterior &#8631;', { title: 'Rotate 5° the other way: the opening aims more toward the back (oesophagus)' }));
        h += row(B('mOut', '&#9650; Out 5 mm'), B('mIn', '&#9660; In 5 mm'));
        h += row(B('updown', 'Up-down manoeuvre', { title: 'Withdraw ~6 cm with the cuff up and push back in — unfolds a folded epiglottis' }), B('reinsert', 'Take out + re-insert'));
        h += row(B('listen', '&#127897; Listen'));
        h += ph === 'mask' ? row(B('tube15', 'Tube in, to the 15 cm line &#9654;', { cls: 'c-primary', dis: !m.ml }))
          : row(scopeTech ? B('scopeIn', 'Scope down the tube &#9654;', { cls: 'c-primary' }) : B('tin5', 'Advance the tube 0.5 cm &#9660;', { cls: 'c-primary' }));
        if (ph === 'tube' && !scopeTech) h += row(B('lift', m.lift ? 'Handle lifted ✔ (Chandy 2)' : 'Lift the handle (Chandy 2)', { cls: m.lift ? 'on' : '' }));
      }
    } else if (ph === 'tube') {
      if (this.scope) {
        h += lab('Scope') + row(B('rail', '&#10140; Railroad the tube over the scope', { cls: 'c-primary' }));
        h += row(B('scopeOut', 'Scope out'));
      } else {
        h += lab('Tube');
        h += row(B('tout10', '&#9650; Out 1'), B('tin5', 'In 0.5'), B('tin10', '&#9660; In 1'));
        if (this.lastStop()) h += row(B('force', 'Push harder', { cls: 'c-warn', title: 'Push on against the resistance' }));
        if (!scopeTech) h += row(B('lift', m.lift ? 'Handle lifted ✔ (Chandy 2)' : 'Lift the handle (Chandy 2)', { cls: m.lift ? 'on' : '' }));
        h += row(B('tback', 'Back to 15 cm, ventilate'));
        h += lab('Check') + row(m.tml ? B('tcuff0', 'Tube cuff down') : B('tcuff', 'Tube cuff up + ventilate'), B('listen', '&#127897; Listen'));
        h += row(B('confirm', 'Tube is in the trachea &#9654;', { cls: 'c-primary', dis: !m.tml }));
      }
    } else if (ph === 'remove') {
      const s = m.stage;
      h += lab('Take the mask out');
      h += row(B('rDefl', m.maskCuffDown ? 'Mask cuff down ✔' : 'Deflate the mask cuff', { dis: m.maskCuffDown || s > 0 }), B('rConn', m.connectorOff ? 'Connector off ✔' : 'Tube connector off', { dis: m.connectorOff }));
      h += row(B('rSwing', 'Swing the mask out to the mouth', { dis: !m.connectorOff || s > 0 }));
      h += row(B('rRod', m.rodUsed ? 'Rod in ✔' : 'Stabilising rod into the tube', { dis: s !== 1 || m.rodUsed }), B('rOff', 'Slide the mask off', { dis: s !== 1 }));
      h += row(B('rRodOut', 'Rod out, pilot balloon through', { dis: s !== 2 }));
      h += row(B('rReconn', 'Reconnect + ventilate', { dis: s < 2 || m.removed || this.out }), B('listen', '&#127897; Listen'));
    }
    const ready = m && (this.gel() ? m.ettCuff : ph === 'remove' && m.removed);   // (video: removed = left in or taken out)
    if (ph !== 'setup' && ph !== 'done') h += row(B('finish', '&#10004; Finish', { cls: ready ? 'c-primary' : '' }));
    this.el.actions.innerHTML = h;
  },
  lastStop() { const m = this.m; const s = ILMA.Model.STOP[m.path]; return s != null && Math.abs(m.d - 15 - s) < 0.01; },

  // ==== Score ================================================================================================
  finish() {
    const m = this.m, st = this.st, M = ILMA.Model, k = this.kase();
    if (!m) return;
    this.dropScope();
    if (this.gel() || this.vid()) { ILMA.Video.drop(this); const r = (this.gel() ? ILMA.Gel : ILMA.Video).finish(this); this.phase = 'done'; this.showScore(r.head, r.rows, r.tips, r.cap); return; }
    const rows = [], tips = [];
    const pen = (label, p) => rows.push({ label, points: -p });
    const ok = (label) => rows.push({ label, points: 0 });
    let cap = 100, head;
    const c = M.tubeClass(m);
    if (this.out) { pen('The tube came out with the mask — patient not intubated', 70); cap = 10; head = 'Tube pulled out ✖';
      tips.push('Hold the tube in with the stabilising rod while the mask slides off over it. Without it, friction drags the tube out with the mask.'); }
    else if (c === 'oeso') { pen(st.wrongSeen ? 'Tube in the OESOPHAGUS — and the flat capnogram was ignored' : 'Tube in the OESOPHAGUS', 70); cap = 10; head = 'Oesophageal intubation ✖';
      tips.push('No CO₂ breath after breath = not in the trachea. "No trace, wrong place." With an intubating mask a tube that goes in with NO resistance and no give is suspicious: it can slide into the oesophagus behind the larynx.'); }
    else if (c === 'none' || c === 'stuck') { pen('The tube is not in the trachea', 60); cap = 20; head = 'Not intubated ✖'; }
    else if (c === 'bronch') { pen('Tube in the right main bronchus — the left lung is not ventilated', 25); cap = 60; head = 'Too deep ✖';
      tips.push('After passing the cords the tube needs only a few more centimetres. Listen to both sides; one-sided sounds and a high airway pressure mean pull back.'); }
    else if (c === 'shallow') { pen('Tube too shallow — its cuff at the cords (leak, falls out easily)', 20); cap = 70; head = 'Too shallow ✖'; }
    else { ok(`Tube in the trachea, tip ${M.below(m).toFixed(1)} cm below the cords`); head = 'Intubated through the mask ✔'; if (c === 'deep') pen('A little deep', 3); }
    // size
    const right = M.sizeFor(k.kg);
    if (m.size !== right) { pen(`Mask size ${m.size} — size ${right} for ${k.kg} kg`, 10); tips.push(`Size by weight: 3 = 30–50 kg, 4 = 50–70 kg, 5 = 70–100 kg. A small mask sits too deep and aims the tube at the oesophagus; a big one sits high.`); }
    else ok(`Mask size ${m.size}`);
    if (st.flatAtInsert === false) { pen('Inserted with the cuff not deflated flat', 5); tips.push('A partly inflated cuff tip catches the epiglottis and folds it down. Deflate flat, lubricate only the back.'); }
    if (st.overP) pen('Mask cuff above 60 cmH₂O', 5);
    if (st.optimised != null && st.optimised < Math.min(0.75, st.bestQ - 0.12)) { pen('Tube passed before ventilation through the mask was good (Chandy 1)', 10);
      tips.push('Before the tube goes in, rock the handle in the sagittal plane (and in / out) until ventilation is easiest: high tidal volume, square CO₂ trace, low pressure. That position lines the opening up with the glottis.'); }
    if (m.forced) { pen(`Pushed against resistance ${m.forced}×`, Math.min(25, 12 * m.forced)); tips.push('Resistance about 1.5 cm past the 15 cm line = the epiglottis is folded down: pull the tube back to 15 and do the up-down manoeuvre. Resistance further on (2.5–3 cm) = aimed at the front of the larynx: lift the handle (Chandy 2) or rock it. Never push harder.'); }
    if (m.trauma && !m.forced) pen('Airway trauma (mask moved out with its cuff up)', 5);
    if (c !== 'oeso' && !this.out) {
      if (!st.checkedCO2) { pen('Tube position not confirmed with capnography', 25); cap = Math.min(cap, 60); }
      else ok('Confirmed with capnography');
    }
    if (st.confirmedWrong === 'oeso' && c !== 'oeso') tips.push('You moved on with the tube in the oesophagus — the capnogram was flat. Always wait for several CO₂ breaths before trusting the tube.');
    // removal
    if (!this.out && c !== 'oeso') {
      if (!m.removed) pen('The mask was not taken out', 10);
      else {
        if (!m.rodUsed) { pen('Mask removed without the stabilising rod', m.dislodged ? 15 : 10); tips.push('Use the stabilising rod to hold the tube in while the mask comes off over it.'); }
        if (!st.co2After) { pen('No capnography check after taking the mask out', 15); cap = Math.min(cap, 75); tips.push('Taking the mask out can drag the tube with it. Check the CO₂ trace again afterwards.'); }
        else ok('Capnography checked again after removal');
      }
    }
    // oxygen
    const low = Math.round(m.low);
    if (low < 70) { pen(`Lowest SpO₂ ${low} %`, 30); cap = Math.min(cap, 50); tips.push('Between attempts pull the tube back to the 15 cm line and ventilate through the mask until the saturation recovers. Short attempts.'); }
    else if (low < 80) pen(`Lowest SpO₂ ${low} %`, 18);
    else if (low < 90) pen(`Lowest SpO₂ ${low} %`, 8);
    else ok(`Lowest SpO₂ ${low} %`);
    if (st.hits > 5) pen(`Scope hit the walls ${st.hits}×`, Math.min(8, st.hits - 5));
    const t = Math.round(st.t);
    if (t > 420) pen(`Time ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} (over 7 min)`, Math.min(10, Math.floor((t - 420) / 30) + 1));
    else ok(`Time ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`);
    if (k.hard && this.choice.tech === 'blind' && c === 'ok') tips.push('Well done blind — but after radiotherapy blind passes often fail. The scope through the mask turns a gamble into a sure thing.');
    if (k.hard && this.choice.tech === 'blind' && c !== 'ok') tips.push('After radiotherapy the larynx does not move and the mask rarely lines up. Use the scope through the mask here.');
    if (!tips.length) tips.push('Clean intubation through the mask. Try Real-life: the mask lands differently every time, and only the feel and the capnogram tell you where the tube went.');
    this.phase = 'done';
    this.showScore(head, rows, tips, cap);
  },

  showScore(head, rows, tips, cap) {
    const lost = rows.reduce((a, r) => a - (r.points || 0), 0);
    const total = Math.max(0, Math.min(cap, 100 - lost));
    const grade = total >= 90 ? 'Excellent' : total >= 75 ? 'Good' : total >= 60 ? 'Satisfactory' : 'Keep practising';
    let best = {};
    try { best = JSON.parse(localStorage.getItem('fobIlmaBest') || '{}'); } catch (e) { /* ignore */ }
    const key = `${this.choice.dev}-${this.choice.kase}-${this.choice.level}`, prev = best[key];
    if (prev === undefined || total > prev) { best[key] = total; try { localStorage.setItem('fobIlmaBest', JSON.stringify(best)); } catch (e) { /* ignore */ } }
    const r = this.el.result;
    r.hidden = false;
    r.innerHTML = `<div class="d-head${cap < 100 || total < 75 ? ' bad' : ''}">${head}</div>`
      + `<div class="d-score"><span>${total}</span><small>${grade}<br>${prev === undefined ? 'First score for this patient' : total > prev ? `New best! (was ${prev})` : `Your best: ${prev}`}</small></div>`
      + `<table>${rows.map((x) => `<tr><td>${x.label}</td><td class="${x.points < 0 ? 'neg' : ''}">${x.points < 0 ? x.points : '✔'}</td></tr>`).join('')}</table>`
      + `<ul>${tips.map((x) => `<li>${x}</li>`).join('')}</ul>`;
    if (total >= 90) FX.success(); else if (cap <= 20) FX.fail();
    this.lastScore = { total, rows };
    this.refresh();
    r.scrollIntoView({ behavior: 'smooth', block: 'start' });
  },

  onResize() {
    const w = this.app.clientWidth || 1, h = this.app.clientHeight || 1;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    FOB.ScopeView.resize(this.camera);
  },
};
