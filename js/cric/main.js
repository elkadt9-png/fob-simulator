// main.js (cric) — the cricothyrotomy simulator page, step C1:
//   3D neck you can look at from the front, at an angle, or cut in half from the side;
//   X-ray (see-through skin) and labels; palpation with your finger (mouse / touch):
//   the "laryngeal handshake"; then mark where you would cut, and get feedback.
// Step C2 (tab "2 - Scalpel"): the stab / rotate / pull, in scalpel.js.
// Step C3 (tab "3 - Tube"): bougie, tube, cuff, capnography, in tube.js.
// Step C4 (tab "4 - CICO"): the timed emergency (cico.js); impalpable membrane → dissect.js.

window.CRIC = window.CRIC || {};

CRIC.Main = {
  VIEWS: {
    front:   { pos: [0, 10, 330],   look: [0, -4, 0] },
    oblique: { pos: [190, 50, 250], look: [0, -4, -10] },
    side:    { pos: [330, 10, -14], look: [0, -4, -14] },
    tube:    { pos: [520, 85, 120], look: [0, 40, 45] },   // step 3: side view pulled back (no button)
    // Scalpel step: from the patient's right and a little above, so the operator's hand (on the
    // patient's left) is seen holding the scalpel without hiding the neck.
    hand:    { pos: [-210, 120, 330], look: [12, -8, 30] },
  },
  HANDSHAKE: [   // laryngeal handshake: things to find, in order (top → bottom → back up)
    { ids: ['hyoid'], label: 'Hyoid bone (high, under the jaw)' },
    { ids: ['thyroid', 'notch'], label: 'Thyroid cartilage + notch' },
    { ids: ['cricoid'], label: 'Cricoid ring' },
    { ids: ['ctm'], label: 'The soft dip: cricothyroid membrane' },
  ],

  start() {
    document.getElementById('loading').style.display = 'none';
    const app = document.getElementById('app');
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.localClippingEnabled = true;
    app.appendChild(renderer.domElement);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x101418);
    this.scene = scene;
    const camera = new THREE.PerspectiveCamera(32, window.innerWidth / window.innerHeight, 5, 2000);
    this.camera = camera;
    scene.add(new THREE.HemisphereLight(0xfff4ea, 0x2a2f36, 1.1));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(-80, 160, 220);
    scene.add(sun);
    const rim = new THREE.DirectionalLight(0x9fc4ff, 0.5);
    rim.position.set(200, -50, -100);
    scene.add(rim);

    // Cut-away: hide the patient's left half (x > 0) to see the midline from the side.
    this.cutPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0);

    // Finger (a soft ring on the skin) and the incision mark.
    this.finger = new THREE.Mesh(new THREE.RingGeometry(4.5, 7, 32), new THREE.MeshBasicMaterial({ color: 0x9fe39f, transparent: true, opacity: 0.85, depthTest: false }));
    this.finger.renderOrder = 20; this.finger.visible = false; scene.add(this.finger);
    // The X is 'transparent' so it is drawn after the skin (which is in the see-through pass), not under it.
    const xg = new THREE.Group();
    for (const r of [Math.PI / 4, -Math.PI / 4]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(14, 2.4), new THREE.MeshBasicMaterial({ color: 0xff3b3b, depthTest: false, transparent: true })); b.rotation.z = r; b.renderOrder = 21; xg.add(b); }
    this.mark = xg; xg.visible = false; scene.add(xg);

    this.ray = new THREE.Raycaster();
    this.state = { neck: 'male', xray: false, cut: false, labels: false, view: 'front', mode: 'feel', felt: new Set() };
    try { Object.assign(this.state, JSON.parse(localStorage.getItem('cricPrefs') || '{}'), { felt: new Set(), mode: 'feel' }); } catch (e) { /* ignore */ }
    if (!this.VIEWS[this.state.view] || this.state.view === 'tube') this.state.view = 'front';   // step-3 camera is not a saved choice

    this.ui();
    CRIC.Scalpel.init(this);
    CRIC.Tube.init(this);
    CRIC.Dissect.init(this);
    CRIC.Cico.init(this);
    this.loadNeck(this.state.neck);
    this.setPhase('find');
    this.setView(this.state.view, true);
    this.fromUs();

    window.addEventListener('resize', () => {
      renderer.setSize(window.innerWidth, window.innerHeight);
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
    });
    renderer.setAnimationLoop(() => this.frame());
  },

  savePrefs() {
    const { neck, xray, cut, labels, view } = this.state;
    try { localStorage.setItem('cricPrefs', JSON.stringify({ neck, xray, cut, labels, view })); } catch (e) { /* ignore */ }
  },

  // ---- Neck ----
  // over (optional): numbers that replace the neck's own for this run (R3: the CICO drill's real-life
  // obese neck varies in depth and width).
  loadNeck(id, over) {
    if (this.neck) this.neck.dispose();
    this.state.neck = id;
    this.N = { ...CRIC.NECKS[id], ...(over || {}), id };     // a copy: the vertical incision (N.wound) is stored on it
    this.neck = CRIC.buildNeck(this.scene, this.N);
    this.state.felt = new Set();
    this.mark.visible = false;
    this.markPoint = null;
    CRIC.Scalpel.reset();
    if (CRIC.Tube.meshes) CRIC.Tube.reset();
    if (CRIC.Dissect.line) CRIC.Dissect.reset();
    this.showVertical();
    this.applyLook();
    this.buildLabels();
    this.updatePanel(null);
    document.getElementById('c-result').hidden = true;
    document.querySelectorAll('#c-necks button').forEach((b) => b.classList.toggle('on', b.dataset.neck === id));
    document.getElementById('c-neck-note').textContent = this.N.note;
    this.savePrefs();
  },

  // X-ray and cut-away look.
  applyLook() {
    const { xray, cut } = this.state;
    const planes = cut ? [this.cutPlane] : [];
    this.neck.group.traverse((o) => {
      if (!o.material) return;
      o.material.clippingPlanes = planes;
      o.material.needsUpdate = true;
    });
    const skin = this.neck.parts.skin.material;
    skin.opacity = xray ? 0.16 : 1;
    skin.depthWrite = !xray;
    skin.side = cut ? THREE.DoubleSide : THREE.FrontSide;
    document.getElementById('c-xray').classList.toggle('on', xray);
    document.getElementById('c-cut').classList.toggle('on', cut);
    document.getElementById('c-labels').classList.toggle('on', this.state.labels);
  },

  setView(name, instant) {
    this.state.view = name;
    const v = this.VIEWS[name];
    this.camTo = { pos: new THREE.Vector3(...v.pos), look: new THREE.Vector3(...v.look) };
    if (instant || !this.camAt) this.camAt = { pos: this.camTo.pos.clone(), look: this.camTo.look.clone() };
    document.querySelectorAll('#c-views button').forEach((b) => b.classList.toggle('on', b.dataset.view === name));
    this.savePrefs();
  },

  // ---- Page controls ----
  ui() {
    const $ = (id) => document.getElementById(id);
    $('c-necks').innerHTML = Object.entries(CRIC.NECKS).map(([k, n]) => `<button data-neck="${k}">${n.label}</button>`).join('');
    $('c-necks').querySelectorAll('button').forEach((b) => b.onclick = () => this.loadNeck(b.dataset.neck));
    document.querySelectorAll('#c-views button').forEach((b) => b.onclick = () => this.setView(b.dataset.view));
    const tog = (k) => () => { this.state[k] = !this.state[k]; this.applyLook(); this.savePrefs(); };
    $('c-xray').onclick = tog('xray');
    $('c-cut').onclick = () => { tog('cut')(); if (this.state.cut && this.state.view === 'front') this.setView('side'); };
    $('c-labels').onclick = tog('labels');
    $('c-markbtn').onclick = () => this.setMode(this.state.mode === 'mark' ? 'feel' : 'mark');
    $('c-again').onclick = () => { this.mark.visible = false; this.markPoint = null; $('c-result').hidden = true; this.state.xray = false; this.applyLook(); this.setMode('feel'); };
    $('c-reveal').onclick = () => { this.state.xray = true; this.applyLook(); };
    document.querySelectorAll('#c-phase button').forEach((b) => b.onclick = () => this.setPhase(b.dataset.phase));
    $('c-tocut').onclick = () => this.setPhase('cut');
    $('c-totube').onclick = () => this.setPhase('tube');
    $('c-tovert').onclick = () => { CRIC.Cico.toDissect(); this.setPhase('dissect'); };
    $('c-panel-toggle').onclick = () => document.body.classList.toggle('panel-min');
    window.addEventListener('keydown', (e) => {
      if (CRIC.Cico.running) return;            // no X-ray / labels in the emergency
      if (e.key === 'x' || e.key === 'X') tog('xray')();
      if (e.key === 'l' || e.key === 'L') tog('labels')();
    });

    // Finger on the neck: mouse (hover or drag) and touch.
    const el = this.renderer.domElement;
    const at = (e) => this.touchSkin(e.clientX, e.clientY);
    // In the scalpel and tube steps, the pointer drives the instrument instead (scalpel.js / tube.js).
    const tool = () => this.activeTool();
    el.addEventListener('pointermove', (e) => { if (tool()) return tool().pointer('move', e); if (e.pointerType === 'mouse' || e.buttons) at(e); });
    el.addEventListener('pointerdown', (e) => { try { el.setPointerCapture(e.pointerId); } catch (err) { /* not a real pointer */ }
      if (tool()) return tool().pointer('down', e);
      at(e);
      if (this.state.mode === 'mark') this.placeMark();
    });
    ['pointerup', 'pointercancel'].forEach((ev) => el.addEventListener(ev, (e) => { if (tool()) tool().pointer('up', e); }));
    el.addEventListener('pointerleave', () => { if (this.state.mode === 'feel' && this.state.phase === 'find') { this.finger.visible = false; this.updatePanel(null); } });
    el.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') { this.finger.visible = false; } });
  },

  // The tool that the arrows / pad / dragging drive in the current part (none while palpating).
  activeTool() { return ({ cut: CRIC.Scalpel, tube: CRIC.Tube, dissect: CRIC.Dissect })[this.state.phase] || null; },

  // "Can't feel the membrane? Vertical incision" — for the obese neck, and always in the emergency
  // (deciding whether you can feel it is part of the test).
  showVertical() {
    const b = document.getElementById('c-tovert');
    if (b && this.N) b.hidden = !(this.N.tissue > 15 || CRIC.Cico.running);
  },

  // Part of the procedure: 'find' (palpate + mark), 'dissect' (vertical incision, impalpable membrane),
  // 'cut' (scalpel), 'tube' (bougie, tube, cuff) or 'cico' (the emergency scenario's start page).
  setPhase(p) {
    const was = this.state.phase;
    if (CRIC.Cico.after) CRIC.Cico.afterOff();
    if (was === 'cut' && p !== 'cut') CRIC.Scalpel.leave();
    if (was === 'tube' && p !== 'tube') CRIC.Tube.leave();
    if (was === 'dissect' && p !== 'dissect') CRIC.Dissect.leave();
    this.state.phase = p;
    const $ = (id) => document.getElementById(id);
    [...document.body.classList].filter((c) => c.startsWith('ph-')).forEach((c) => document.body.classList.remove(c));
    document.body.classList.add('ph-' + p);
    document.querySelectorAll('#c-phase button').forEach((b) => b.classList.toggle('on', b.dataset.phase === p || (p === 'dissect' && b.dataset.phase === 'find')));
    $('c-find').hidden = p !== 'find';
    $('c-markbtn').hidden = p !== 'find';
    $('c-dissec').hidden = p !== 'dissect';
    $('c-cutsec').hidden = p !== 'cut';
    $('c-cutbtns').hidden = p !== 'cut';
    $('c-tubesec').hidden = p !== 'tube';
    $('c-cicosec').hidden = p !== 'cico';
    $('c-cico-start').hidden = p !== 'cico';
    $('c-sub').textContent = { find: 'step 1: find the membrane', dissect: 'impalpable membrane: vertical incision', cut: 'step 2: scalpel',
      tube: 'step 3: bougie & tube', cico: 'CICO emergency' }[p];
    this.setMode('feel');
    this.showVertical();
    const sc = document.querySelector('#c-panel .c-scroll');
    if (p === 'cut') {
      CRIC.Scalpel.enter(); this.finger.visible = false;
      this.state.cut = false; this.applyLook(); this.setView('hand');
    } else if (p === 'tube') {
      this.finger.visible = false; this.mark.visible = false;
      CRIC.Tube.enter();
    } else if (p === 'dissect') {
      this.finger.visible = false; this.mark.visible = false;
      CRIC.Dissect.enter();
    } else if (p === 'cico') {
      this.finger.visible = false; this.mark.visible = false;
      this.state.cut = false; this.applyLook(); this.setView('front');
      sc.scrollTop = 0;
    } else { this.updatePanel(null); if (this.state.view === 'hand' || this.state.view === 'tube') this.setView('front'); }
    // Scroll the panel so "You feel" and the checklist are in view.
    if (p !== 'find' && p !== 'cico') sc.scrollTop = document.getElementById('c-feel').offsetTop - sc.offsetTop - 28;
  },

  setMode(m) {
    this.state.mode = m;
    document.body.classList.toggle('marking', m === 'mark');
    document.getElementById('c-markbtn').innerHTML = m === 'mark' ? '&#10005; Cancel' : '&#10010; Mark incision site';
    document.getElementById('c-hint').textContent = m === 'mark'
      ? 'Tap the exact spot where you would make the stab incision.'
      : 'Move your finger over the neck (mouse, or drag with a finger). Do the laryngeal handshake: top → bottom → back up.';
  },

  // The point on the skin under a screen point (or null).
  raySkin(cx, cy) {
    const r = this.renderer.domElement.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), this.camera);
    const h = this.ray.intersectObject(this.neck.parts.skin, false).filter((q) => !this.state.cut || q.point.x <= 0.5)[0];
    return h ? h.point.clone() : null;
  },

  // Raycast from the screen point to the skin.
  touchSkin(cx, cy) {
    const r = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(ndc, this.camera);
    const hits = this.ray.intersectObject(this.neck.parts.skin, false)
      .filter((h) => !this.state.cut || h.point.x <= 0.5);
    if (!hits.length) { this.finger.visible = false; if (this.state.phase === 'find') this.updatePanel(null); this.hit = null; return; }
    const h = hits[0];
    this.hit = h.point.clone();
    const n = h.face.normal.clone().transformDirection(h.object.matrixWorld);
    this.finger.position.copy(h.point).addScaledVector(n, 0.4);
    this.finger.lookAt(h.point.clone().add(n));
    this.finger.visible = true;
    if (this.state.phase === 'cut') return;   // in the scalpel step the "You feel" box describes the blade
    const f = CRIC.feel(this.N, h.point.x, h.point.y);
    // A landmark comes under the finger: tiny tick + buzz (fx.js).
    if (f.id !== this.lastFeel && /^(hyoid|thyroid|notch|cricoid|ctm|ctmDeep)$/.test(f.id)) FX.tick();
    this.lastFeel = f.id;
    this.HANDSHAKE.forEach((s, i) => { if (s.ids.includes(f.id)) this.state.felt.add(i); });
    if (f.id === 'ctmDeep') this.state.felt.add(3);
    this.updatePanel(f);
  },

  placeMark() {
    if (!this.hit) return;
    const p = this.hit;
    this.mark.position.copy(this.finger.position);
    this.mark.quaternion.copy(this.finger.quaternion);
    this.mark.visible = true;
    this.markPoint = p.clone();   // the scalpel step starts here
    const j = CRIC.judgeSite(this.N, p.x, p.y);
    if (j.inCtm) FX.good(); else FX.wrong();
    const $ = (id) => document.getElementById(id);
    $('c-result').hidden = false;
    $('c-result').className = 'c-card ' + (j.inCtm ? 'good' : 'bad');
    $('c-res-title').textContent = j.inCtm ? '✔ On the membrane' : '✘ Not on the membrane';
    const mm = (v) => `${Math.abs(v).toFixed(0)} mm`;
    $('c-res-text').innerHTML = `${j.verdict}<br><small>${mm(j.dy)} ${j.dy >= 0 ? 'above' : 'below'} and ${mm(j.dx)} to the ${j.dx >= 0 ? "patient's left" : "patient's right"} of the membrane centre.</small>`;
    this.setMode('feel');
    CRIC.Cico.marked(j);
  },

  // Coming from the ultrasound page ("Cut here"): put its skin mark on the same neck, then judge it as usual.
  fromUs() {
    let m = null;
    try { m = JSON.parse(localStorage.getItem('cricFromUs') || 'null'); localStorage.removeItem('cricFromUs'); } catch (e) { /* ignore */ }
    if (!m || !CRIC.NECKS[m.neck] || Date.now() - m.t > 10 * 60 * 1000) return;   // only a fresh mark (10 min)
    if (m.neck !== this.state.neck) this.loadNeck(m.neck);
    // Find the skin straight in front of the mark (a ray from the front), to sit the X flat on the skin.
    this.ray.set(new THREE.Vector3(m.x, m.y, 200), new THREE.Vector3(0, 0, -1));
    const h = this.ray.intersectObject(this.neck.parts.skin, false)[0];
    if (!h) return;
    const n = h.face.normal.clone().transformDirection(h.object.matrixWorld);
    this.hit = h.point.clone();
    this.finger.position.copy(h.point).addScaledVector(n, 0.4);
    this.finger.lookAt(h.point.clone().add(n));
    this.placeMark();
    this.finger.visible = false;
    const t = document.getElementById('c-res-text');
    t.innerHTML = '&#128266; <b>Marked with ultrasound.</b> ' + t.innerHTML;
  },

  updatePanel(f) {
    const $ = (id) => document.getElementById(id);
    $('c-feel-name').textContent = f ? f.name : '—';
    $('c-feel-text').textContent = f ? f.text : 'Put your finger on the neck.';
    $('c-feel').className = 'c-feel' + (f && f.ok ? ' ok' : '');
    $('c-steps').innerHTML = this.HANDSHAKE.map((s, i) => `<li class="${this.state.felt.has(i) ? 'done' : ''}">${s.label}</li>`).join('');
  },

  // ---- Labels (X-ray helper) ----
  buildLabels() {
    const box = document.getElementById('c-lbls');
    box.innerHTML = '';
    this.lbls = CRIC.landmarks(this.N).map((l) => {
      const d = document.createElement('div');
      d.className = 'c-lbl' + (l.key ? ' key' : '') + (l.left ? ' left' : '');
      d.textContent = l.name;
      box.appendChild(d);
      return { ...l, v: new THREE.Vector3(...l.p), el: d };
    });
  },

  drawLabels() {
    const box = document.getElementById('c-lbls');
    box.style.display = this.state.labels ? 'block' : 'none';
    if (!this.state.labels) return;
    const w = window.innerWidth, h = window.innerHeight, q = new THREE.Vector3();
    for (const l of this.lbls) {
      const hidden = this.state.cut && l.v.x > 0.5;
      q.copy(l.v).project(this.camera);
      l.el.style.display = hidden || q.z > 1 ? 'none' : 'block';
      const sx = (q.x + 1) / 2 * w, sy = (1 - q.y) / 2 * h;
      // Some tags sit to the LEFT of their dot, so close neighbours don't overlap.
      const dx = l.left ? -(l.el.offsetWidth + 20) : 0;
      l.el.style.transform = `translate(${(sx + dx).toFixed(0)}px, ${sy.toFixed(0)}px)`;
    }
  },

  frame() {
    const now = performance.now(), dt = Math.min(0.05, (now - (this.lastT || now)) / 1000);
    this.lastT = now;
    CRIC.Scalpel.update(dt);
    CRIC.Tube.update(dt);
    CRIC.Dissect.update(dt);
    CRIC.Cico.update();
    // Glide the camera towards the chosen view.
    const k = 0.12;
    this.camAt.pos.lerp(this.camTo.pos, k);
    this.camAt.look.lerp(this.camTo.look, k);
    // Keep the neck framed on narrow / short screens (and leave room for the side panel).
    const panelW = document.body.classList.contains('panel-min') ? 0 : Math.min(300, window.innerWidth * 0.34);
    const shift = (panelW / window.innerWidth) * 0.5;
    this.camera.position.copy(this.camAt.pos);
    this.camera.lookAt(this.camAt.look);
    this.camera.setViewOffset(window.innerWidth, window.innerHeight, -shift * window.innerWidth, 0, window.innerWidth, window.innerHeight);
    // Fit the whole neck (chin to collarbones) in the picture, also on wide-short phone screens.
    const zoom = window.innerHeight / window.innerWidth > 0.75 ? 0.62 : 0.8;
    if (this.camera.zoom !== zoom) { this.camera.zoom = zoom; this.camera.updateProjectionMatrix(); }
    this.drawLabels();
    this.renderer.render(this.scene, this.camera);
  },
};
