// main.js (tracheostomy, 8i-1, 2026-12-12) — PERCUTANEOUS DILATATIONAL TRACHEOSTOMY under bronchoscopic guidance,
// in a ventilated ICU patient. The 3D neck is the cricothyrotomy module's (js/cric/neck.js + body.js — SHARED, not
// copied); the bronchoscope picture is drawn by js/trach/scope.js.
//
// Stages:  prep → withdraw (cuff down, pull the tracheal tube back under the scope) → site (press on the neck, watch the
// dent, mark) → incise → needle (tilt, push, aspirate) → wire → dilate (punch, guide catheter, big dilator to the mark)
// → tube (in, loader out, cuff, connect, confirm with CO₂ + scope, oral tube out) → done.
// Keys: ↓ push in / advance · ↑ pull back / withdraw · ← → tilt the needle tip toward the head / the feet · L labels ·
// X X-ray · on-screen pad does the same. All numbers are teaching ASSUMPTIONS (CLAUDE.md, 8i-1).

window.TRACH = window.TRACH || {};

TRACH.Main = {
  VIEWS: {
    front:   { pos: [0, -12, 330],   look: [0, -18, 0] },
    oblique: { pos: [200, 30, 250],  look: [0, -18, -8] },
    side:    { pos: [330, -12, -12], look: [0, -18, -12] },
  },
  CORDS: 10,              // vocal cords (y, mm) — about 1 cm above the cricothyroid membrane
  CUFF: [7, 32],          // tracheal tube cuff: from 7 to 32 mm above the tip
  W_SPEED: 9,             // tube withdrawal, mm/s
  N_SPEED: 6,             // needle, mm/s
  WIRE_SPEED: 30,
  DIL_SPEED: 8,
  STAGES: ['prep', 'withdraw', 'site', 'incise', 'needle', 'wire', 'dilate', 'tube', 'done'],
  STEPS: [
    'Prepare: FiO₂ 1.0, shoulder roll, scope down the tracheal tube',
    'Cuff down, withdraw the tube until its tip is just below the cords',
    'Press on the neck, watch the dent on the scope, mark the site',
    'Local anaesthetic + 1.5 cm skin incision',
    'Needle, aimed toward the feet: air in the syringe, needle seen in the scope',
    'Guidewire down toward the carina',
    'Dilate: 14 Fr punch, guiding catheter, big dilator to its mark',
    'Tracheostomy tube in, cuff up, connect, confirm (CO₂ + scope), oral tube out',
  ],

  start() {
    const $ = (id) => document.getElementById(id);
    $('loading').style.display = 'none';
    const app = $('app');
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.localClippingEnabled = true;
    app.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x101418);
    const camera = new THREE.PerspectiveCamera(30, 1, 5, 2000);
    scene.add(new THREE.HemisphereLight(0xfff4ea, 0x2a2f36, 1.1));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(-80, 160, 220); scene.add(sun);
    const rim = new THREE.DirectionalLight(0x9fc4ff, 0.5); rim.position.set(200, -50, -100); scene.add(rim);
    Object.assign(this, { renderer, scene, camera });
    this.cutPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0);
    this.ray = new THREE.Raycaster();
    this.tmpV = new THREE.Vector3();
    this.buildTools();

    this.el = {
      necks: $('t-necks'), levels: $('t-levels'), brief: $('t-brief'), steps: $('t-steps'), status: $('t-status'), actions: $('c-actions'),
      result: $('d-result'), setup: $('d-setup'), msg: $('d-msg'), hud: $('d-hud'), pad: $('d-pad'), scope: $('t-scope'), mon: $('t-mon'),
      labels: $('labels'), views: $('t-views'),
    };
    this.choice = { neck: 'male', level: 'learn' };
    try { Object.assign(this.choice, JSON.parse(localStorage.getItem('trachPrefs') || '{}')); } catch (e) { /* ignore */ }
    this.look = { view: 'front', xray: false, cut: false, labels: false };
    this.el.necks.innerHTML = Object.entries(CRIC.NECKS).map(([k, n]) => `<button data-v="${k}">${n.label}</button>`).join('');
    this.el.levels.innerHTML = '<button data-v="learn">Learning</button><button data-v="real">Real-life</button>';
    const chips = (el, key) => el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || this.phase !== 'setup') return;
      this.choice[key] = b.dataset.v; this.savePrefs(); this.reset();
    });
    chips(this.el.necks, 'neck'); chips(this.el.levels, 'level');
    this.el.actions.addEventListener('click', (e) => { const b = e.target.closest('button[data-a]'); if (b && !b.disabled) this.act(b.dataset.a); });
    this.el.views.addEventListener('click', (e) => { const b = e.target.closest('button[data-view]'); if (b) this.setView(b.dataset.view); });
    $('t-xray').onclick = () => this.toggleLook('xray');
    $('t-cut').onclick = () => this.toggleLook('cut');
    $('t-lab').onclick = () => this.toggleLook('labels');
    $('d-panel-toggle').addEventListener('click', () => { document.body.classList.toggle('panel-min'); this.onResize(); });
    FX.init();

    // Keyboard + on-screen pad (hold).
    this.keys = new Set(); this.padHeld = {};
    const typing = (e) => e.target && /INPUT|TEXTAREA/.test(e.target.tagName);
    window.addEventListener('keydown', (e) => {
      if (typing(e)) return;
      if (e.key.startsWith('Arrow')) { e.preventDefault(); this.keys.add(e.key); }
      else if (e.code === 'KeyL' && !e.repeat) this.toggleLook('labels');
      else if (e.code === 'KeyX' && !e.repeat) this.toggleLook('xray');
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key));
    window.addEventListener('blur', () => { this.keys.clear(); for (const k in this.padHeld) this.padHeld[k] = false; });
    this.el.pad.querySelectorAll('[data-p]').forEach((b) => {
      const k = b.dataset.p;
      const on = (e) => { e.preventDefault(); this.padHeld[k] = true; b.classList.add('down'); };
      const off = () => { this.padHeld[k] = false; b.classList.remove('down'); };
      b.addEventListener('pointerdown', on);
      ['pointerup', 'pointerleave', 'pointercancel'].forEach((t) => b.addEventListener(t, off));
    });
    // Press on the neck (site stage): mouse / touch on the skin.
    renderer.domElement.addEventListener('pointerdown', (e) => this.touch(e));

    window.addEventListener('resize', () => this.onResize());
    this.reset();
    this.setView('front', true);
    this.onResize();
    const clock = new THREE.Clock();
    renderer.setAnimationLoop(() => this.frame(Math.min(clock.getDelta(), 0.1)));
  },

  savePrefs() { try { localStorage.setItem('trachPrefs', JSON.stringify(this.choice)); } catch (e) { /* ignore */ } },

  onResize() {
    const a = document.getElementById('app'), w = Math.max(10, a.clientWidth), h = Math.max(10, a.clientHeight);
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = '100%'; this.renderer.domElement.style.height = '100%';
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  },

  // ==== Patient ======================================================================================================
  reset() {
    const real = this.choice.level === 'real';
    const rnd = Math.random;
    // Real-life: the thyroid isthmus sits higher or lower (it may cover rings 1–2), the tube starts at a random depth,
    // and the lungs are worse (lower SpO₂, falls faster).
    const isY = real ? -26 + Math.round((rnd() * 9 - 2) * 2) / 2 : -26;
    CRIC.A.isthmus = { y: isY, h: 7 };      // this page only: the shared neck reads it when it is built
    if (this.neck) this.neck.dispose();
    this.N = { ...CRIC.NECKS[this.choice.neck], id: this.choice.neck };
    this.neck = CRIC.buildNeck(this.scene, this.N);
    this.pt = { isY, base: real ? 97 : 99, baseAir: real ? 92 : 96, fall: real ? 1.4 : 1 };
    const yTip0 = real ? -52 - Math.round(rnd() * 18) : -60;
    this.s = {
      stage: 'prep', t: 0, fio2: false, roll: false, scopeIn: false, rollBeforeNeedle: false, fio2BeforeMove: false,
      yTip: yTip0, yTip0, cuff: 'up', extub: false, moved: false,
      press: null, site: null, incised: false,
      tilt: 0, depth: 0, passes: 0, lumen: false, yIn: null, dWall: null, impaled: false, cuffHole: false, post: false, lateral: false,
      bleed: false, aspirated: false, tipAtNeedle: null,
      wire: 0, wireDir: null, wireUpErr: false, wireTube: false,
      punch: false, guide: false, dil: 0, dilReached: false, dilOver: false, dilDone: false,
      tube: 0, loader: false, trCuff: false, connected: false, via: false, ettOut: false, early: false,
      spo2: this.pt.baseAir, minSpo2: 100, co2: 0, errs: [],
    };
    this.phase = 'setup';
    this.applyLook();
    this.buildLabels();
    this.el.result.hidden = true;
    this.say('');
    this.refresh();
  },

  begin() {
    this.phase = 'run';
    this.s.t = 0; this.s.minSpo2 = 100;
    if (this.choice.level === 'real') { this.look.labels = false; this.look.xray = false; this.look.cut = false; if (this.look.view === 'side') this.setView('front'); }
    this.applyLook();
    this.say(this.choice.level === 'real'
      ? 'Real-life: no labels, no X-ray, no cut-away. The scope, the light through the neck and your fingers are all you have.'
      : 'Start with the preparation: oxygen, the shoulder roll, then the bronchoscope down the tracheal tube.', 'info', 8000);
    this.refresh();
  },

  err(k, text) { if (!this.s.errs.find((e) => e.k === k)) { this.s.errs.push({ k, text }); FX.wrong(); } },

  // ==== Actions (panel buttons) ======================================================================================
  act(a) {
    const s = this.s, learn = this.choice.level !== 'real';
    // Each procedure button belongs to one stage (the panel only shows those, but keys / old buttons must not skip ahead).
    const NEED = { scopein: 'prep', cuffdown: 'withdraw', posdone: 'withdraw', mark: 'site', incise: 'incise', aspirate: 'needle', wire: 'needle',
      needleout: 'wire', punch: 'dilate', guide: 'dilate', dildone: 'dilate', loader: 'tube', trcuff: 'tube', connect: 'tube', via: 'tube', removeett: 'tube' };
    if (NEED[a] && (this.phase !== 'run' || s.stage !== NEED[a])) return;
    switch (a) {
      case 'start': this.begin(); return;
      case 'menu': this.reset(); this.say('Tracheostomy menu: choose the neck and the difficulty, then Start.', 'info'); return;
      case 'again': this.reset(); this.begin(); return;
      case 'finish': this.finish(); return;
      case 'fio2': s.fio2 = true; FX.click(); this.say('FiO₂ 1.0 — oxygen reserve for the apnoeic and leaky moments ahead.', 'ok'); break;
      case 'roll': s.roll = true; FX.click(); this.say('Shoulder roll: the neck extends and more trachea comes up above the sternal notch.', 'ok'); break;
      case 'scopein':
        s.scopeIn = true; s.stage = 'withdraw'; FX.click();
        this.say(learn ? 'Scope at the tip of the tracheal tube, looking down the trachea. Now <b>deflate the cuff</b>, then withdraw the tube (hold ↑) until the tip is just below the cords — watch the rings go by and the light glow through the neck.'
          : 'Scope at the tube tip. Position the tube for the puncture.', 'info', 11000);
        break;
      case 'cuffdown': s.cuff = 'down'; FX.hiss(); this.say('Cuff down. Expect a leak while it is deflated.', 'info'); break;
      case 'cuffup': s.cuff = 'up'; FX.click(); this.say('Cuff up again — in the larynx it seals well enough to ventilate.', 'ok'); break;
      case 'posdone':
        if (s.yTip > this.CORDS - 1) { this.say('The tube is out of the trachea — advance it back below the cords first (hold ↓).', 'warn'); return; }
        s.stage = 'site'; FX.click();
        this.say(learn ? 'Now find the site: <b>tap the neck</b> in the midline and watch the scope — your finger dents the front wall. Aim for the space between rings 1–2 or 2–3. Then <b>Mark this site</b>.'
          : 'Find the site: tap the neck, watch the dent in the scope, then mark it.', 'info', 11000);
        break;
      case 'rewithdraw': s.stage = 'withdraw'; s.depth = 0; s.lumen = false; this.say('Back to the tube: move it (↑ / ↓), then press Tube positioned.', 'info'); break;
      case 'mark':
        if (!s.press) { this.say('Tap on the neck first.', 'warn'); return; }
        s.site = { x: s.press.x, y: s.press.y, z: CRIC.skinZ(this.N, s.press.x, s.press.y) }; s.stage = 'incise'; FX.click();
        this.say('Site marked. Infiltrate local anaesthetic with adrenaline, then a 1.5 cm skin incision.', 'info');
        break;
      case 'incise': s.incised = true; s.stage = 'needle'; FX.squish();
        this.say(learn ? 'Needle with a saline syringe in the midline. Tilt the tip toward the FEET (→), push in (hold ↓), and aspirate as you go. Watch for it in the scope. Tip: the <b>Side cut</b> view shows the depth.'
          : 'Needle: aim, push, aspirate.', 'info', 11000);
        break;
      case 'aspirate': this.aspirate(); return;
      case 'restart':
        if (s.depth > 0 || s.wire > 0) { s.depth = 0; s.wire = 0; s.lumen = false; s.wireDir = null; s.stage = 'needle'; this.say('Needle out. Try again — every extra pass costs points (and in real life, bleeding).', 'warn'); }
        break;
      case 'retube': s.depth = 0; s.wire = 0; s.lumen = false; s.wireDir = null; s.stage = 'withdraw'; this.say('Needle out. Withdraw the tracheal tube a little more (↑), then Tube positioned, and puncture again.', 'warn', 9000); break;
      case 'wire':
        if (!s.lumen) { this.say('The needle is not in the trachea yet — no air, no needle in the scope.', 'warn'); return; }
        s.stage = 'wire'; this.say('Cannula in. Feed the guidewire (hold ↓).', 'info'); break;
      case 'needleout':
        if (s.wire < 100 || s.wireDir !== 'down') { this.say('Feed at least 10 cm of wire, heading down toward the carina.', 'warn'); return; }
        s.stage = 'dilate'; FX.click();
        this.say(learn ? 'Cannula out, wire stays. Next: the short 14 Fr punch dilator, then the guiding catheter, then the big tapered dilator to its mark.' : 'Dilate.', 'info', 9000);
        break;
      case 'punch': s.punch = true; FX.pop(); this.say('14 Fr punch dilator in and out over the wire — the first step of the stoma.', 'ok'); break;
      case 'guide': s.guide = true; FX.click(); this.say(learn ? 'Guiding catheter over the wire, to its safety ridge. Now push the big dilator (hold ↓) until the black mark reaches the skin; keep an eye on the back wall in the scope.' : 'Guiding catheter on. Big dilator.', 'info', 10000); break;
      case 'dildone':
        if (!s.dilReached) { this.say('Not dilated enough: push the dilator to its mark first.', 'warn'); return; }
        if (s.dil > 3) { this.say('Pull the dilator back out first (hold ↑).', 'warn'); return; }
        s.dilDone = true; s.stage = 'tube'; FX.click();
        this.say('Stoma ready. Tracheostomy tube on its loading dilator, over the guiding catheter: push it in (hold ↓).', 'info', 9000);
        break;
      case 'loader': s.loader = true; FX.click(); this.say('Loading dilator, guiding catheter and wire out.', 'ok'); break;
      case 'trcuff': s.trCuff = true; FX.hiss(); this.say('Tracheostomy cuff up.', 'ok'); break;
      case 'connect': s.connected = true; FX.click(); this.say('Ventilator connected to the tracheostomy. Look at the capnograph.', 'info'); break;
      case 'via': s.via = true; FX.chime(); this.say('Scope down the tracheostomy tube: the carina, 3–4 cm below the tube tip ✔. The tube is in the trachea, not in front of it.', 'ok', 9000); break;
      case 'removeett':
        if (!(s.connected && s.via)) { s.early = true; this.err('early', 'The oral tube was removed before the tracheostomy was confirmed (capnography AND the scope). If the new tube is in the wrong place, the airway is gone.'); }
        s.ettOut = true; this.finish(); return;
      default: break;
    }
    this.refresh();
  },

  aspirate() {
    const s = this.s, learn = this.choice.level !== 'real';
    FX.click();
    if (s.depth < 1) { this.say('Nothing — the needle is not in yet.', 'info'); return; }
    if (s.lumen && s.impaled) {
      this.say(learn ? 'Air bubbles… <b>but the scope does not show the needle</b>. That air is from the tracheal TUBE: the needle went through it. Pull the needle out, withdraw the tube a little more, try again.'
        : 'Air bubbles.', 'warn', 11000);
      return;
    }
    if (s.lumen) { s.aspirated = true; FX.good(); this.say('Air bubbles ✔ — and the needle is in the scope picture. You are in the trachea.', 'ok'); return; }
    if (s.bleed) { this.say('Blood in the syringe — you are in the thyroid isthmus. Keep going in the midline; expect some bleeding into the trachea.', 'warn', 9000); return; }
    this.say('Nothing — still in the tissues.', 'info');
  },

  // Tap on the neck → a finger presses there (site stage).
  touch(e) {
    if (this.phase !== 'run' || this.s.stage !== 'site') return;
    const r = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(ndc, this.camera);
    const hit = this.ray.intersectObject(this.neck.parts.skin, false)[0];
    if (!hit) return;
    const p = hit.point;
    this.s.press = { x: p.x, y: p.y, t: 0 };
    FX.click();
    const real = this.choice.level === 'real';
    if (!real) {
      const j = this.judge(p.x, p.y);
      this.say(`Finger at: <b>${j.level}</b>${Math.abs(p.x) > 3 ? ' — off the midline' : ''}. Watch the dent in the scope.`, j.ok ? 'ok' : 'info', 5000);
    }
    this.refresh();
  },

  // Which level is a skin point over? (Rings and spaces of the shared neck: ring k top = −13 − 6(k−1), 4 mm high, 2 mm gap.)
  judge(x, y) {
    if (y > CRIC.NECKS[this.choice.neck].ctm.top) return { level: 'the thyroid cartilage / membrane — far too high', z: -9, ok: false };
    if (y > -11) return { level: 'the cricoid — too high (subglottic stenosis)', z: -2, ok: false };
    if (y > -15) return { level: 'the 1st ring — too high', z: -1, ok: false };
    const k = Math.round((-18 - y) / 6);
    if (k === 0) return { level: 'between rings 1 and 2', z: 0, ok: true };
    if (k === 1) return { level: 'between rings 2 and 3', z: 1, ok: true };
    if (k === 2) return { level: 'between rings 3 and 4 — a little low', z: 2, ok: false };
    return { level: `ring ${k + 2} or lower — too low (vessels, tube displacement)`, z: 3, ok: false };
  },

  // ==== Simulation step =============================================================================================
  frame(dt) {
    if (window.FOB && FOB.Docs && FOB.Docs.visible) dt = 0;
    const s = this.s, k = this.keys, p = this.padHeld;
    const IN = k.has('ArrowDown') || p.in, OUT = k.has('ArrowUp') || p.out, HEAD = k.has('ArrowLeft') || p.head, FEET = k.has('ArrowRight') || p.feet;
    if (this.phase === 'run' && dt > 0) {
      s.t += dt;
      this.step(dt, IN, OUT, HEAD, FEET);
      this.vitals(dt);
    }
    if (s.press) s.press.t += dt;
    this.updateTools();
    // camera
    const a = this.camAt, b = this.camTo, f = Math.min(1, dt * 5 || 1);
    a.pos.lerp(b.pos, f); a.look.lerp(b.look, f);
    // Narrow (portrait) picture: step back so the whole width of the neck stays in view.
    const back = Math.max(1, 1.05 / this.camera.aspect);
    this.camera.position.copy(a.look).addScaledVector(this.tmpV.subVectors(a.pos, a.look), back); this.camera.lookAt(a.look);
    this.renderer.render(this.scene, this.camera);
    this.drawLabels();
    TRACH.Scope.draw(this.el.scope, this.scopeState());
    this.drawMonitor();
    this.hud();
    if ((this.uiT = (this.uiT || 0) + dt) > 0.25) { this.uiT = 0; if (this.phase === 'run') this.status(); }
  },

  step(dt, IN, OUT, HEAD, FEET) {
    const s = this.s, learn = this.choice.level !== 'real';
    if (s.stage === 'withdraw') {
      const mv = (OUT ? 1 : 0) - (IN ? 1 : 0);
      if (mv) {
        if (s.cuff === 'up' && s.yTip < this.CORDS) this.err('cuffmove', 'The tube was moved with its cuff inflated — that drags the cuff through the cords (injury) — deflate it first.');
        if (mv > 0) s.fio2BeforeMove = s.fio2BeforeMove || s.fio2;
        s.moved = true;
        s.yTip = Math.max(-75, Math.min(30, s.yTip + mv * this.W_SPEED * dt));
        if (s.yTip > this.CORDS - 1 && !s.extub) { s.extub = true; this.err('extub', 'The tube came out of the larynx (accidental extubation) — the whole procedure depends on not losing it.'); this.say('The tube tip is ABOVE the cords — it is out of the trachea! Advance it back (hold ↓) over the scope.', 'warn', 8000); FX.fail(); }
      }
    }
    if (s.stage === 'needle' || (s.stage === 'wire' && s.wire === 0)) {
      const tl = (FEET ? 1 : 0) - (HEAD ? 1 : 0);
      if (tl) {
        if (s.depth <= 2 || (s.stage === 'wire' && s.lumen)) s.tilt = Math.max(-30, Math.min(60, s.tilt + tl * 25 * dt));
        else if (this.throttle('tilt', 2500)) this.say('Pull the needle back to the skin to change its angle.', 'info');
      }
    }
    if (s.stage === 'needle') {
      s.depth = Math.max(0, s.depth + ((IN ? 1 : 0) - (OUT ? 1 : 0)) * this.N_SPEED * dt);
      if (s.depth <= 1) s.armed = true;
      if (s.armed && s.depth > 3) { s.armed = false; s.passes++; if (s.passes === 1) s.rollBeforeNeedle = s.roll; }
      this.needleCheck(learn);
    }
    if (s.stage === 'wire') {
      if (s.wire === 0 && s.depth > 0) this.needleCheck(learn);
      const mv = (IN ? 1 : 0) - (OUT ? 1 : 0);
      if (mv) {
        if (mv > 0 && s.wire === 0) {
          s.wireDir = s.impaled ? 'tube' : s.tilt >= 8 ? 'down' : 'up';
          if (s.wireDir === 'tube') { s.wireTube = true; this.err('wiretube', 'The wire went into the tracheal TUBE — the needle had gone through it.'); this.say('The wire is INSIDE the tracheal tube (the needle went through it). Needle out, withdraw the tube, start again.', 'warn', 9000); }
          if (s.wireDir === 'up') { s.wireUpErr = true; this.err('wireup', 'The wire went up toward the larynx: the needle was not angled toward the feet.'); this.say('The wire is not seen going down — it is heading UP toward the cords. Pull it back (hold ↑), angle the cannula toward the feet (→), feed it again.', 'warn', 10000); }
        }
        const max = s.wireDir === 'down' ? 150 : 40;
        s.wire = Math.max(0, Math.min(max, s.wire + mv * this.WIRE_SPEED * dt));
        if (s.wire === 0) s.wireDir = null;
      }
    }
    if (s.stage === 'dilate' && s.guide) {
      const mark = s.dWall + 22;
      s.dil = Math.max(0, Math.min(mark + 9, s.dil + ((IN ? 1 : 0) - (OUT ? 1 : 0)) * this.DIL_SPEED * dt));
      if (s.dil >= mark - 2 && !s.dilReached) { s.dilReached = true; FX.pop(); this.say(`Black mark at the skin ✔. Pull the dilator back (hold ↑), then Done dilating.`, 'ok'); }
      if (s.dil > mark + 5 && !s.dilOver) { s.dilOver = true; this.err('dilover', 'The dilator went past its mark and pressed on the posterior tracheal wall (risk of tearing it — oesophagus behind).'); this.say('STOP — the dilator is pushing on the BACK wall (see the scope). Pull back.', 'warn', 7000); }
    }
    if (s.stage === 'tube' && !s.loader) {
      const mv = (IN ? 1 : 0) - (OUT ? 1 : 0);
      if (mv) { s.tube = Math.max(0, Math.min(1, s.tube + mv * 0.45 * dt)); if (s.tube >= 1 && !s.tubeIn) { s.tubeIn = true; FX.good(); this.say('Flange at the skin. Remove the loading dilator, catheter and wire.', 'ok'); } }
    }
  },

  // Where is the needle tip? (straight back from the site, tilted toward the feet by s.tilt)
  needleTip(d) {
    const s = this.s, t = s.tilt * Math.PI / 180, depth = d === undefined ? s.depth : d;
    return [s.site.x, s.site.y - depth * Math.sin(t), s.site.z - depth * Math.cos(t)];
  },

  needleCheck(learn) {
    const s = this.s, A = CRIC.A, x = s.site.x, R = TRACH.Scope.R_IN;
    const tip = this.needleTip(), z = tip[2];
    // isthmus: does the path cross the gland (z ≈ 1.5) inside its band?
    const t = s.tilt * Math.PI / 180, dI = (s.site.z - 1.5) / Math.cos(t), yI = s.site.y - dI * Math.sin(t);
    if (s.depth > dI && Math.abs(x) < 11 && Math.abs(yI - this.pt.isY) < 7 && !s.bleed) s.bleed = true;
    if (Math.abs(x) >= R) {
      if (z < A.airwayZ - 6 && !s.lateral) { s.lateral = true; this.err('lateral', 'The needle passed BESIDE the trachea (too far off the midline): paratracheal, near the vessels.'); this.say('No air, no needle in the scope — you are beside the trachea. Pull out and come back to the midline.', 'warn', 8000); }
      s.depth = Math.min(s.depth, s.site.z - (A.airwayZ - 8));
      return;
    }
    const zz = Math.sqrt(R * R - x * x), zIn = A.airwayZ + zz, zBack = A.airwayZ - zz;
    if (!s.lumen && z <= zIn) {
      s.lumen = true; s.yIn = tip[1]; s.dWall = s.depth; s.tipAtNeedle = s.yTip;
      if (tip[1] >= s.yTip - 0.5) {
        s.impaled = true; this.err('impaled', 'The needle went through the tracheal tube' + (tip[1] >= s.yTip + this.CUFF[0] && s.cuff === 'up' ? ' (and burst its cuff)' : '') + ': its tip was not withdrawn above the puncture site.');
        if (tip[1] >= s.yTip + this.CUFF[0] && tip[1] <= s.yTip + this.CUFF[1] && s.cuff === 'up') { s.cuffHole = true; this.say('Sudden big LEAK — the needle burst the cuff of the tracheal tube.', 'warn', 8000); FX.hiss(); }
      } else s.impaled = false;
      FX.pop();
      if (learn && !s.impaled) { const jj = this.judge(x, tip[1]); this.say(`Pop — into the trachea <b>${jj.level}</b>${Math.abs(tip[1] - s.site.y) > 4 ? ` (${Math.round(s.site.y - tip[1])} mm below your skin mark: the angle)` : ''}.`, jj.ok ? 'ok' : 'warn', 7000); }
    }
    if (s.lumen && z > zIn + 0.3) { s.lumen = false; }          // pulled back out of the trachea
    if (s.lumen && s.impaled) s.depth = Math.min(s.depth, s.dWall + 6);   // stuck in the tube
    if (s.lumen && !s.impaled && z <= zBack + 0.8) {
      if (!s.post) { s.post = true; this.err('post', 'The needle hit the posterior (membranous) wall — behind it is the oesophagus.'); this.say('The needle tip is ON THE BACK WALL (see the scope). Pull back a little.', 'warn', 7000); }
      s.depth = Math.min(s.depth, (s.site.z - (zBack + 0.8)) / Math.cos(t));
    }
  },

  vitals(dt) {
    const s = this.s, pt = this.pt;
    let target = s.fio2 ? pt.base : pt.baseAir;
    const tubeIn = s.yTip < this.CORDS - 1;
    if (!tubeIn && !s.connected) target = 74;
    if (s.cuffHole && !s.connected) target -= 7;
    if (s.cuff === 'down' && tubeIn && !s.connected) target -= 2;
    if (s.scopeIn && !s.connected) target -= 1;
    if (s.stage === 'tube' && !s.connected) target -= 2;
    const rate = (target < s.spo2 ? 0.7 * pt.fall : 0.9) * dt;
    s.spo2 += Math.max(-rate, Math.min(rate, target - s.spo2));
    s.minSpo2 = Math.min(s.minSpo2, s.spo2);
    s.co2 = s.connected && s.trCuff ? 38 : s.connected ? 30 : 0;
    FX.Alarm && FX.Alarm.vitals({ spo2: s.spo2 });
  },

  throttle(key, ms) { const n = performance.now(); this.th = this.th || {}; if (n - (this.th[key] || 0) < ms) return false; this.th[key] = n; return true; },

  // ==== What the scope sees ==========================================================================================
  scopeState() {
    const s = this.s, learn = this.choice.level !== 'real', A = CRIC.A;
    const v = { on: s.scopeIn, labels: learn && this.look.labels, yS: s.yTip - 2 };
    if (!s.scopeIn) return v;
    if (s.via) { v.yS = -60; v.caption = 'Through the tracheostomy: carina ahead ✔'; return v; }
    if (v.yS > this.CORDS + 1) { v.mode = 'above'; return v; }
    if (s.press && s.stage === 'site') v.press = { x: s.press.x, y: s.press.y, amt: Math.max(0, Math.sin(Math.min(1, s.press.t / 1.6) * Math.PI)) };
    if (s.site && !s.impaled) {
      const x = s.site.x, entry = { x, y: s.yIn !== null ? s.yIn : s.site.y };
      v.entry = entry; v.bleed = s.bleed && s.lumen !== undefined && s.yIn !== null;
      const tipNow = s.stage === 'needle' || (s.stage === 'wire') ? this.needleTip() : null;
      if (tipNow && Math.abs(x) < TRACH.Scope.R_IN) {
        const zIn = A.airwayZ + Math.sqrt(TRACH.Scope.R_IN ** 2 - x * x);
        const gap = tipNow[2] - zIn;
        if (!s.lumen && gap < 4 && gap > 0) v.tent = { x, y: tipNow[1], amt: 1 - gap / 4, size: 3 };
        if (s.lumen) v.needle = { x, yIn: s.yIn, tip: tipNow };
      }
      if ((s.stage === 'wire' || s.stage === 'dilate' || (s.stage === 'tube' && !s.loader)) && s.wire > 0 && s.yIn !== null) {
        const t0 = s.stage === 'wire' ? this.needleTip() : [x, s.yIn - 2, A.airwayZ + 6];
        const pts = [t0];
        const L = s.wire;
        if (s.wireDir === 'down') {
          const n = 14;
          for (let i = 1; i <= n; i++) { const f = (i / n) * Math.min(1, L / 150); pts.push([x * (1 - f), t0[1] - 150 * f, A.airwayZ + 6 - 12 * Math.min(1, f * 2.2)]); }
        } else if (s.wireDir === 'up') pts.push([x, t0[1] + Math.min(L, 40), A.airwayZ + 7]);
        v.wire = { pts };
      }
      if (s.stage === 'dilate' && s.guide && s.dWall) {
        const over = s.dil - s.dWall;
        if (over < 0 && over > -6) v.tent = { x, y: s.yIn, amt: 1 + over / 6, size: 8 };
        if (over >= 0) {
          const t = s.tilt * Math.PI / 180;
          v.dil = { x, y: s.yIn, r: Math.min(7, 1 + over * 0.35), tip: [x, s.yIn - (over + 4) * Math.sin(t) - 4, A.airwayZ + 9.5 - (over + 4) * Math.cos(t)] };
        }
        if (s.dil > s.dWall + 22 + 5) v.post = { x, y: s.yIn - 10 };
      }
      if (s.post) v.post = { x, y: s.yIn - 6 };
      if (s.stage === 'tube' && s.tube > 0.35) v.ttube = { x, y: s.yIn, f: Math.min(1, (s.tube - 0.35) / 0.65), cuff: s.trCuff };
    }
    if (learn && s.stage === 'withdraw') {
      const tip = s.yTip;
      v.caption = tip > this.CORDS - 1 ? 'Tube OUT of the larynx' : tip > -11 ? 'Tube tip in the subglottis (below the cords) ✔'
        : tip > -15 ? 'Tube tip at ring 1' : `Tube tip ${((-11 - tip) / 10).toFixed(1)} cm below the cricoid`;
    }
    if (s.impaled && s.lumen && learn) v.caption = 'No needle to be seen…';
    return v;
  },

  // ==== 3D tools ====================================================================================================
  buildTools() {
    const sc = this.scene, T = {};
    const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.4, metalness: 0, ...o });
    // tracheal tube + cuff (inside the neck: seen with X-ray / cut-away)
    T.ett = new THREE.Group();
    // Only the part inside the larynx and trachea is drawn (the real tube curves back to the mouth above that).
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(5, 5, 45, 24, 1, true), mat(0xdfe9ef, { transparent: true, opacity: 0.75, side: THREE.DoubleSide }));
    tube.position.y = 22.5; T.ett.add(tube);
    T.cuff = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), mat(0xbfe0ff, { transparent: true, opacity: 0.45 }));
    T.ett.add(T.cuff);
    T.ett.position.set(0, 0, CRIC.A.airwayZ); sc.add(T.ett);
    // transillumination: the scope light glowing through the skin
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const g = cv.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,240,220,1)'); gr.addColorStop(0.3, 'rgba(255,120,90,0.7)'); gr.addColorStop(1, 'rgba(255,60,40,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    T.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), blending: THREE.AdditiveBlending, depthTest: false, transparent: true }));
    T.glow.renderOrder = 30; sc.add(T.glow);
    // finger ring + site X + incision
    T.finger = new THREE.Mesh(new THREE.RingGeometry(4.5, 7, 32), new THREE.MeshBasicMaterial({ color: 0x9fe39f, transparent: true, opacity: 0.85, depthTest: false }));
    T.finger.renderOrder = 20; sc.add(T.finger);
    T.x = new THREE.Group();
    for (const r of [Math.PI / 4, -Math.PI / 4]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(12, 2), new THREE.MeshBasicMaterial({ color: 0xff3b3b, depthTest: false, transparent: true })); b.rotation.z = r; b.renderOrder = 21; T.x.add(b); }
    sc.add(T.x);
    T.cut = new THREE.Mesh(new THREE.PlaneGeometry(15, 1.6), new THREE.MeshBasicMaterial({ color: 0x8a0f16, depthTest: false, transparent: true }));
    T.cut.renderOrder = 22; sc.add(T.cut);
    // needle + syringe (origin = tip, pointing −Y before rotation)
    T.needle = new THREE.Group();
    const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 70, 10), mat(0xc8d0d6, { metalness: 0.7, roughness: 0.25 })); sh.position.y = 35; T.needle.add(sh);
    const syr = new THREE.Mesh(new THREE.CylinderGeometry(6, 6, 50, 20), mat(0xf2f6f8, { transparent: true, opacity: 0.6 })); syr.position.y = 95; T.needle.add(syr);
    sc.add(T.needle);
    // dilator (blue taper) and tracheostomy tube
    T.dil = new THREE.Group();
    const cone = new THREE.Mesh(new THREE.CylinderGeometry(7, 0.8, 45, 20), mat(0x3b82c4)); cone.position.y = 22.5; T.dil.add(cone);
    const body = new THREE.Mesh(new THREE.CylinderGeometry(7, 7, 80, 20), mat(0x3b82c4)); body.position.y = 85; T.dil.add(body);
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(7.3, 7.3, 3, 20), mat(0x111111)); T.dil.add(ring); T.dilMark = ring;
    sc.add(T.dil);
    T.wire = new THREE.Mesh(new THREE.BufferGeometry(), mat(0x2f8cff, { emissive: 0x0a3a80 })); T.wire.renderOrder = 15; sc.add(T.wire);
    T.tt = new THREE.Group(); sc.add(T.tt);
    this.T = T;
    this.updateTools();
  },

  buildTrachTube() {
    const T = this.T, s = this.s, A = CRIC.A, V = (x, y, z) => new THREE.Vector3(x, y, z);
    while (T.tt.children.length) { const c = T.tt.children.pop(); c.geometry.dispose(); }
    const x = s.site.x, y = s.yIn;
    const curve = new THREE.CatmullRomCurve3([V(x, s.site.y + 2, s.site.z + 8), V(x, s.site.y, s.site.z - 2), V(x * 0.7, y - 4, A.airwayZ + 3), V(x * 0.4, y - 22, A.airwayZ - 1), V(x * 0.3, y - 42, A.airwayZ - 2)]);
    const m = new THREE.MeshStandardMaterial({ color: 0xeef3f6, roughness: 0.35, transparent: true, opacity: 0.92 });
    T.tt.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 5, 14), m));
    const fl = new THREE.Mesh(new THREE.BoxGeometry(56, 13, 2), new THREE.MeshStandardMaterial({ color: 0x9fc6e6, roughness: 0.4 }));
    fl.position.set(x, s.site.y + 1, s.site.z + 7); T.tt.add(fl);
    T.ttCuff = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), new THREE.MeshStandardMaterial({ color: 0xbfe0ff, transparent: true, opacity: 0.45 }));
    T.ttCuff.position.set(x * 0.4, y - 26, A.airwayZ - 1); T.ttCuff.scale.set(9, 11, 9); T.tt.add(T.ttCuff);
    T.ttFor = `${x},${y}`;
  },

  updateTools() {
    const T = this.T, s = this.s; if (!T || !s) return;
    const A = CRIC.A, N = this.N;
    // tracheal tube: hidden once taken out at the end
    T.ett.visible = !s.ettOut;
    T.ett.position.y = s.yTip;
    const inflated = s.cuff === 'up';
    T.cuff.position.y = (this.CUFF[0] + this.CUFF[1]) / 2; T.cuff.scale.set(inflated ? 10.5 : 6, (this.CUFF[1] - this.CUFF[0]) / 2, inflated ? 10.5 : 6);
    // glow over the scope tip (dimmer through a thick neck)
    const yS = s.yTip - 2;
    T.glow.visible = s.scopeIn && !s.via && !s.ettOut && yS < 40 && yS > -90;
    if (T.glow.visible) {
      T.glow.position.set(0, yS, CRIC.skinZ(N, 0, yS) + 0.6);
      const k = Math.max(0.25, 1.15 - N.tissue / 30); T.glow.material.opacity = k * 0.9; const sz = 16 + N.tissue * 0.9; T.glow.scale.set(sz, sz, 1);
    }
    // finger / mark / incision
    const pr = s.press && s.stage === 'site' && s.press.t < 2.5;
    T.finger.visible = !!pr; if (pr) T.finger.position.set(s.press.x, s.press.y, CRIC.skinZ(N, s.press.x, s.press.y) + 0.8);
    T.x.visible = !!s.site && !s.incised; if (s.site) T.x.position.set(s.site.x, s.site.y, s.site.z + 0.8);
    T.cut.visible = s.incised && s.stage !== 'done'; if (s.site) T.cut.position.set(s.site.x, s.site.y, s.site.z + 0.7);
    // needle
    const dir = new THREE.Vector3(), q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
    const back = () => { const t = s.tilt * Math.PI / 180; dir.set(0, Math.sin(t), Math.cos(t)); q.setFromUnitVectors(UP, dir); return q; };
    T.needle.visible = !!s.site && (s.stage === 'needle' || (s.stage === 'wire'));
    if (T.needle.visible) { const tip = this.needleTip(Math.max(0, s.depth)); T.needle.position.set(...tip); T.needle.quaternion.copy(back()); }
    // dilator
    T.dil.visible = s.stage === 'dilate' && s.guide;
    if (T.dil.visible) {
      const t = s.tilt * Math.PI / 180;
      T.dil.position.set(s.site.x, s.site.y - s.dil * Math.sin(t), s.site.z - s.dil * Math.cos(t));
      T.dil.quaternion.copy(back());
      T.dilMark.position.y = s.dWall + 22;      // the black ring: at the skin when the dilator is in to its mark
    }
    // wire in 3D
    const showWire = s.site && s.wire > 0 && (s.stage === 'wire' || s.stage === 'dilate' || (s.stage === 'tube' && !s.loader));
    T.wire.visible = !!showWire;
    if (showWire) {
      const key = `${s.wire.toFixed(1)}|${s.tilt}|${s.wireDir}`;
      if (key !== T.wireKey) {
        T.wireKey = key;
        const tip = this.needleTip(s.dWall || s.depth), t = s.tilt * Math.PI / 180;
        const outer = new THREE.Vector3(s.site.x, s.site.y + 60 * Math.sin(t), s.site.z + 60 * Math.cos(t));
        const pts = [outer, new THREE.Vector3(...tip)];
        if (s.wireDir === 'down') { const L = s.wire; for (let i = 1; i <= 8; i++) { const f = i / 8; pts.push(new THREE.Vector3(s.site.x * (1 - f), tip[1] - L * f, A.airwayZ + 4 - 6 * f)); } }
        else pts.push(new THREE.Vector3(s.site.x, tip[1] + Math.min(40, s.wire), A.airwayZ + 5));
        T.wire.geometry.dispose();
        T.wire.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.6, 6);
      }
    }
    // tracheostomy tube (slides in along the needle axis)
    T.tt.visible = s.stage === 'tube' || (s.stage === 'done' && s.tube >= 1);
    if (T.tt.visible) {
      if (T.ttFor !== `${s.site.x},${s.yIn}`) this.buildTrachTube();
      const t = s.tilt * Math.PI / 180, back = (1 - s.tube) * 45;
      T.tt.position.set(0, back * Math.sin(t), back * Math.cos(t));
      T.ttCuff.visible = s.trCuff;
    }
  },

  // ==== Look: views, X-ray, cut-away, labels =========================================================================
  setView(name, instant) {
    if (name === 'side' && this.choice.level === 'real' && this.phase === 'run') { this.say('Real-life: no cut-away — read the depth from the scope.', 'warn'); return; }
    this.look.view = name;
    const v = this.VIEWS[name];
    this.camTo = { pos: new THREE.Vector3(...v.pos), look: new THREE.Vector3(...v.look) };
    if (instant || !this.camAt) this.camAt = { pos: this.camTo.pos.clone(), look: this.camTo.look.clone() };
    this.look.cut = name === 'side';
    this.applyLook();
  },
  toggleLook(k) {
    if (this.choice.level === 'real' && this.phase === 'run' && (k === 'xray' || k === 'labels')) { this.say(`Real-life: no ${k === 'xray' ? 'X-ray' : 'labels'}.`, 'warn'); return; }
    if (k === 'cut') { this.setView(this.look.view === 'side' ? 'front' : 'side'); return; }
    this.look[k] = !this.look[k];
    this.applyLook();
  },
  applyLook() {
    if (!this.neck) return;
    const { xray, cut, labels } = this.look, planes = cut ? [this.cutPlane] : [];
    this.neck.group.traverse((o) => { if (o.material) { o.material.clippingPlanes = planes; o.material.needsUpdate = true; } });
    const skin = this.neck.parts.skin.material;
    skin.opacity = xray ? 0.16 : 1; skin.depthWrite = !xray; skin.side = cut ? THREE.DoubleSide : THREE.FrontSide;
    const on = (id, v) => { const b = document.getElementById(id); if (b) b.classList.toggle('on', v); };
    on('t-xray', xray); on('t-cut', cut); on('t-lab', labels);
    this.el.views.querySelectorAll('button[data-view]').forEach((b) => b.classList.toggle('on', b.dataset.view === this.look.view));
    this.el.labels.style.display = labels ? 'block' : 'none';
  },
  buildLabels() {
    const A = CRIC.A, isY = this.pt.isY;
    this.lab = [
      ['Cricoid', [10, -8, -1]], ['Ring 1', [-11, -15, -4]], ['Ring 2', [-11, -21, -4]], ['Ring 3', [-11, -27, -4]],
      ['Thyroid isthmus', [12, isY, 3]], ['Thyroid cartilage', [-14, 16, -4]], ['Sternal notch', [0, A.neckBottom + 6, 4]],
    ].map(([t, p]) => {
      const d = document.createElement('div');
      d.innerHTML = `<div class="lm-dot"></div><div class="lm-tag" style="position:absolute;left:8px;top:-11px">${t}</div>`;
      d.style.display = 'block'; return { d, p: new THREE.Vector3(...p) };
    });
    this.el.labels.innerHTML = ''; this.lab.forEach((l) => this.el.labels.appendChild(l.d));
  },
  drawLabels() {
    if (!this.look.labels || !this.lab) return;
    const a = document.getElementById('app'), w = a.clientWidth, h = a.clientHeight, v = new THREE.Vector3();
    for (const l of this.lab) {
      v.copy(l.p).project(this.camera);
      l.d.style.transform = `translate(${((v.x + 1) / 2) * w}px, ${((1 - v.y) / 2) * h}px)`;
    }
  },

  // ==== Readouts =====================================================================================================
  hud() {
    const s = this.s, learn = this.choice.level !== 'real';
    let t = '';
    if (this.phase !== 'run') { this.el.hud.innerHTML = ''; return; }
    if (s.stage === 'withdraw') t = `<b>Tracheal tube</b><br>withdrawn ${((s.yTip - s.yTip0) / 10).toFixed(1)} cm · cuff ${s.cuff === 'up' ? 'UP' : 'down'}`;
    else if (s.stage === 'needle' || s.stage === 'wire') {
      t = `<b>Needle</b><br>depth ${Math.round(s.depth)} mm · ${Math.abs(Math.round(s.tilt)) < 1 ? 'straight back' : `${Math.abs(Math.round(s.tilt))}° toward the ${s.tilt > 0 ? 'feet' : 'head'}`}`;
      if (learn && s.site) t += `<br><span style="color:#9aa3ab">front wall at ~${Math.round(s.site.z - (CRIC.A.airwayZ + Math.sqrt(Math.max(0, TRACH.Scope.R_IN ** 2 - s.site.x ** 2))))} mm</span>`;
      if (s.stage === 'wire') t += `<br><b>Wire</b> ${Math.round(s.wire / 10)} cm in`;
    } else if (s.stage === 'dilate' && s.guide) t = `<b>Dilator</b><br>${Math.round(s.dil)} mm · mark at ${Math.round(s.dWall + 22)} mm`;
    else if (s.stage === 'tube') t = `<b>Tracheostomy tube</b><br>${Math.round(s.tube * 100)} % in`;
    this.el.hud.innerHTML = t;
  },

  drawMonitor() {
    const s = this.s, m = this.el.mon;
    if (this.phase === 'setup') { m.innerHTML = ''; return; }
    const low = s.spo2 < 90;
    const co2 = s.connected ? `<span class="t-co2">EtCO₂ <b>${s.co2}</b></span>` : '<span class="t-co2 off">EtCO₂ —</span>';
    const html = `<span class="t-sp${low ? ' low' : ''}">SpO₂ <b>${Math.round(s.spo2)}</b>%</span> <span>FiO₂ ${s.fio2 ? '1.0' : '0.5'}</span> ${co2}`
      + (s.cuffHole && !s.connected ? ' <span class="low">LEAK</span>' : '');
    if (m._h !== html) { m.innerHTML = html; m._h = html; }
  },

  status() {
    const s = this.s, learn = this.choice.level !== 'real', st = s.stage;
    const tips = {
      prep: 'Prepare the patient (panel buttons), then put the scope in.',
      withdraw: learn ? 'Deflate the cuff. Hold ↑ to withdraw the tube until its tip is just below the cords (subglottis) — the glow on the neck moves up to the cricoid. Then cuff up and <b>Tube positioned</b>.' : 'Position the tracheal tube, then Tube positioned.',
      site: learn ? 'Tap the neck in the midline (front view is easiest). Watch the dent in the scope. Target: between rings 1–2 or 2–3, BELOW the tube tip.' : 'Tap the neck; mark the site.',
      incise: 'Local anaesthetic + skin incision.',
      needle: learn ? '→ tilts the tip toward the feet (about 20–30°), ↓ pushes. The needle enters the trachea LOWER than the skin mark — more so in a thick neck. Aspirate: air + the needle in the scope = in the trachea. Then <b>Pass the wire</b>.' : 'Needle: aim, push, aspirate, pass the wire.',
      wire: learn ? 'Hold ↓ to feed the wire — it should run down toward the carina in the scope. 10 cm, then <b>Cannula out</b>.' : 'Feed the wire.',
      dilate: learn ? (s.guide ? 'Hold ↓: push the dilator until the mark reaches the skin, then ↑ out. Watch the back wall.' : 'Punch dilator, then the guiding catheter.') : 'Dilate.',
      tube: learn ? (s.tube < 1 ? 'Hold ↓ to push the tracheostomy tube in.' : 'Loader out → cuff up → connect → confirm (CO₂ and scope) → only then take the oral tube out.') : 'Tube in, then secure the airway.',
    };
    this.el.status.innerHTML = `<div class="c-card"><b>${this.STEPS[Math.max(0, this.STAGES.indexOf(st) - (st === 'prep' ? 0 : 0))] || ''}</b><br><span class="c-muted">${tips[st] || ''}</span></div>`;
  },

  refresh() {
    const ch = this.choice, e = this.el, s = this.s, learn = ch.level !== 'real';
    const mark = (el, v) => el.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === String(v)));
    mark(e.necks, ch.neck); mark(e.levels, ch.level);
    e.setup.classList.toggle('locked', this.phase !== 'setup');
    const N = CRIC.NECKS[ch.neck];
    e.brief.innerHTML = `<b>ICU patient, day 9 of ventilation</b> · ${N.label.toLowerCase()}<p>Planned percutaneous tracheostomy at the bedside, under bronchoscopic guidance. Oral tube 7.5, tip about 6 cm below the cords.</p>`
      + `<p class="c-muted">${learn ? 'Learning: labels (L), X-ray (X), side cut-away, hints and the tube position on the scope.' : 'Real-life: no labels, no X-ray, no cut-away, no hints; the thyroid isthmus may sit higher, and the lungs are worse.'}</p>`;
    const idx = this.STAGES.indexOf(s.stage);
    e.steps.innerHTML = this.STEPS.map((t, i) => `<li class="${this.phase === 'run' && i < idx ? 'done' : this.phase === 'run' && i === idx ? 'now' : ''}">${t}</li>`).join('');
    const B = (a, label, opt = {}) => `<button data-a="${a}"${opt.dis ? ' disabled' : ''}${opt.cls ? ` class="${opt.cls}"` : ''}>${label}</button>`;
    const row = (...b) => `<div class="b-row">${b.join('')}</div>`;
    let h = '';
    if (this.phase === 'setup') h = row(B('start', 'Start &#9654;', { cls: 'c-primary' }));
    else if (this.phase === 'done') h = row(B('again', '&#8634; Again', { cls: 'c-primary' })) + row(B('menu', '&#9776; Back to the menu'));
    else {
      switch (s.stage) {
        case 'prep': h = row(B('fio2', s.fio2 ? 'FiO₂ 1.0 ✔' : 'FiO₂ 1.0', { dis: s.fio2 }), B('roll', s.roll ? 'Shoulder roll ✔' : 'Shoulder roll', { dis: s.roll })) + row(B('scopein', 'Scope down the tube &#9654;', { cls: 'c-primary' })); break;
        case 'withdraw': h = row(B('cuffdown', 'Cuff down', { dis: s.cuff === 'down' }), B('cuffup', 'Cuff up', { dis: s.cuff === 'up' })) + row(B('fio2', s.fio2 ? 'FiO₂ 1.0 ✔' : 'FiO₂ 1.0', { dis: s.fio2 }), B('roll', s.roll ? 'Shoulder roll ✔' : 'Shoulder roll', { dis: s.roll })) + row(B('posdone', 'Tube positioned &#9654;', { cls: 'c-primary' })); break;
        case 'site': h = row(B('mark', 'Mark this site &#9654;', { cls: 'c-primary', dis: !s.press })) + row(B('rewithdraw', '&#8617; Move the tube again'), B('roll', s.roll ? 'Shoulder roll ✔' : 'Shoulder roll', { dis: s.roll })); break;
        case 'incise': h = row(B('incise', 'Local + 1.5 cm incision &#9654;', { cls: 'c-primary' })); break;
        case 'needle': h = row(B('aspirate', '&#128167; Aspirate'), B('wire', 'Pass the wire &#9654;', { cls: 'c-primary' })) + row(B('restart', 'Needle out, try again', { dis: s.depth < 1 }), B('retube', 'Needle out + move the tube')); break;
        case 'wire': h = row(B('needleout', 'Cannula out, wire stays &#9654;', { cls: 'c-primary' })) + row(B('restart', 'Wire + needle out'), B('retube', 'Out + move the tube')); break;
        case 'dilate': h = row(B('punch', s.punch ? '14 Fr punch ✔' : '14 Fr punch dilator', { dis: s.punch }), B('guide', s.guide ? 'Guiding catheter ✔' : 'Guiding catheter', { dis: !s.punch || s.guide })) + row(B('dildone', 'Done dilating &#9654;', { cls: 'c-primary', dis: !s.guide })); break;
        case 'tube': h = row(B('loader', s.loader ? 'Loader + wire out ✔' : 'Loader + wire out', { dis: s.tube < 1 || s.loader }), B('trcuff', s.trCuff ? 'Cuff up ✔' : 'Cuff up', { dis: !s.loader || s.trCuff }))
          + row(B('connect', s.connected ? 'Connected ✔' : 'Connect ventilator', { dis: !s.trCuff || s.connected }), B('via', s.via ? 'Scope ✔' : 'Scope through the trach', { dis: !s.connected || s.via }))
          + row(B('removeett', 'Remove the oral tube &#9654;', { cls: 'c-primary', dis: !s.loader })); break;
        default: break;
      }
      h += row(B('finish', 'Finish now'), B('menu', '&#9776; Menu'));
    }
    e.actions.innerHTML = h;
    document.body.classList.toggle('t-real', !learn && this.phase === 'run');
    this.status();
    if (this.phase !== 'run') e.status.innerHTML = '';
  },

  // ==== Score ========================================================================================================
  finish() {
    if (this.phase !== 'run') return;
    const s = this.s, ch = this.choice;
    this.phase = 'done'; s.stage = 'done';
    const rows = [];
    const add = (label, got, max, why) => rows.push({ label, got: Math.max(0, Math.min(max, got)), max, why });
    const complete = s.ettOut && s.tube >= 1;
    add('FiO₂ 1.0 before moving the tube', s.fio2BeforeMove || (s.fio2 && !s.moved) ? 5 : 0, 5);
    add('Shoulder roll before the needle', s.rollBeforeNeedle ? 5 : 0, 5);
    add('Cuff down before moving the tube', s.errs.find((e) => e.k === 'cuffmove') ? 0 : s.moved ? 5 : 0, 5);
    const tipOk = s.tipAtNeedle !== null && !s.impaled && s.tipAtNeedle < this.CORDS - 1;
    add('Tube tip above the puncture, below the cords', tipOk ? 10 : 0, 10, s.tipAtNeedle === null ? 'no puncture' : '');
    add('No accidental extubation', s.extub ? 0 : s.moved ? 5 : 0, 5);
    // The level that counts is where the needle ENTERED the trachea (an angled needle enters lower than the skin mark).
    const j = s.site ? this.judge(s.site.x, s.yIn !== null ? s.yIn : s.site.y) : null;
    add(`Entry into the trachea: ${j ? j.level : 'not marked'}`, !j ? 0 : j.ok ? 15 : j.z === 2 ? 8 : 0, 15);
    const ax = s.site ? Math.abs(s.site.x) : 99;
    add(`Midline (${s.site ? ax.toFixed(1) + ' mm off' : '—'})`, ax <= 3 ? 10 : ax <= 6 ? 5 : 0, 10);
    add(`Needle passes: ${s.passes}`, s.lumen || s.wire > 0 || s.dilDone ? 10 - 5 * Math.max(0, s.passes - 1) : 0, 10);
    add('Posterior wall intact', s.post || s.dilOver ? 0 : s.yIn !== null ? 10 : 0, 10);
    add('Tracheal tube / cuff not punctured', s.impaled || s.cuffHole ? 0 : s.yIn !== null ? 5 : 0, 5);
    add('Wire toward the carina first time', s.wireUpErr || s.wireTube ? 0 : s.wireDir === 'down' || s.dilDone ? 5 : 0, 5);
    add('Dilation to the mark, not beyond', s.dilReached && !s.dilOver ? 5 : 0, 5);
    add('Confirmed (CO₂ + scope) before the oral tube came out', complete && !s.early ? 5 : 0, 5);
    add(`Lowest SpO₂ ${Math.round(s.minSpo2)} %`, s.minSpo2 >= 90 ? 5 : 0, 5);
    let total = rows.reduce((a, r) => a + r.got, 0);
    if (!complete) total = Math.min(total, 40);
    const head = complete ? `Tracheostomy: ${total} / 100` : `Not completed: ${total} / 100`;
    const tr = rows.map((r) => `<tr><td>${r.label}${r.why ? ` <span class="c-muted">(${r.why})</span>` : ''}</td><td${r.got < r.max ? ' class="neg"' : ''}>${r.got}/${r.max}</td></tr>`).join('');
    const errs = s.errs.length ? `<ul>${s.errs.map((e) => `<li>${e.text}</li>`).join('')}</ul>` : '<p>No errors — a clean, safe tracheostomy.</p>';
    const notes = [];
    if (s.bleed) notes.push('The needle went through the thyroid isthmus: oozing into the trachea. Ultrasound before the procedure shows the isthmus and any vessels in the way.');
    if (j && !j.ok && j.z < 0) notes.push('Too high (cricoid / 1st ring): risk of subglottic stenosis.');
    if (j && j.z >= 3) notes.push('Too low: the brachiocephalic (innominate) artery lies lower down — risk of erosion and catastrophic bleeding; the tube is also more easily displaced.');
    this.el.result.innerHTML = `<div class="d-head${total < 60 ? ' bad' : ''}">${head}</div>`
      + `<p class="c-muted">${ch.level === 'real' ? 'Real-life' : 'Learning'} · ${CRIC.NECKS[ch.neck].label} · ${Math.round(s.t)} s${complete ? '' : ' · not completed: capped at 40'}</p>`
      + `<table>${tr}</table>${errs}${notes.length ? `<ul>${notes.map((n) => `<li>${n}</li>`).join('')}</ul>` : ''}`;
    this.el.result.hidden = false;
    let best = {};
    try { best = JSON.parse(localStorage.getItem('trachBest') || '{}'); } catch (err) { /* ignore */ }
    const key = `pdt-${ch.level}`;
    if (best[key] === undefined || total > best[key]) { best[key] = total; try { localStorage.setItem('trachBest', JSON.stringify(best)); } catch (err) { /* ignore */ } }
    FX[total >= 60 ? 'success' : 'fail']();
    this.refresh();
  },

  say(text, kind, ms) {
    const m = this.el && this.el.msg; if (!m) return;
    clearTimeout(this.msgTimer);
    if (!text) { m.style.opacity = 0; return; }
    m.innerHTML = text; m.className = kind || ''; m.style.opacity = 1;
    this.msgTimer = setTimeout(() => { m.style.opacity = 0; }, ms || 6500);
  },
};
