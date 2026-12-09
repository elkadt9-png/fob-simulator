// main.js (us) — the airway ultrasound page: free scanning (U1) and "find the membrane" (U2, js/us/find.js).
//
// LEFT: the 3D neck (the same necks as the cricothyrotomy simulator) with a linear probe on the skin and,
// inside the neck, the "beam plane" showing the live picture where it is being taken.
// RIGHT: the ultrasound screen (js/us/engine.js makes the picture from js/us/airway-tissue.js).
//
// Controls (keyboard = on-screen buttons; hold = keeps going):
//   ← → ↑ ↓  slide the probe (patient's right / left, head / feet)     Q / E  rotate      T  transverse ↔ longitudinal
//   W / S    tilt the beam toward the head / feet                       − / +  depth       [ / ]  gain
//   L labels on the picture     X see-through skin     drag on the neck = put the probe there.

window.US = window.US || {};

US.Main = {
  VIEWS: {
    front:   { pos: [0, 30, 470],   look: [0, -8, 0] },
    oblique: { pos: [260, 120, 360], look: [0, -8, -8] },
    side:    { pos: [470, 50, 20],  look: [0, -8, -12] },
  },
  NECKS: { male: 'Male', female: 'Female', obese: 'Obese' },
  // Teaching views: one tap puts the probe there.
  PRESETS: [
    { name: 'Membrane (transverse)', x: 0, y: 0, rot: 0, depth: 30 },
    { name: 'Midline (longitudinal)', x: 0, y: -12, rot: 90, depth: 30 },
    { name: 'Vocal cords', x: 0, y: 14, rot: 0, depth: 30 },
    { name: 'Above the larynx', x: 0, y: 38, rot: 0, depth: 35 },
    { name: 'Trachea + thyroid', x: 0, y: -27, rot: 0, depth: 35 },
    { name: 'Oesophagus (left)', x: 10, y: -48, rot: 0, depth: 40 },
    { name: 'Carotid + jugular', x: 26, y: -12, rot: 0, depth: 40 },
  ],
  SPEED: { slide: 14, rot: 60, tilt: 18 },   // mm/s, deg/s, deg/s

  start() {
    document.getElementById('loading').style.display = 'none';
    const box = document.getElementById('u-3d');
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    box.appendChild(renderer.domElement);
    this.renderer = renderer;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x101418);
    this.scene = scene;
    this.camera = new THREE.PerspectiveCamera(32, 1, 5, 2000);
    scene.add(new THREE.HemisphereLight(0xfff4ea, 0x2a2f36, 1.1));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(-80, 160, 220); scene.add(sun);
    const rim = new THREE.DirectionalLight(0x9fc4ff, 0.5); rim.position.set(200, -50, -100); scene.add(rim);
    this.ray = new THREE.Raycaster();

    this.state = { neck: 'male', view: 'oblique', xray: false, labels: true, plane3d: true };
    try { Object.assign(this.state, JSON.parse(localStorage.getItem('usPrefs') || '{}')); } catch (e) { /* ignore */ }
    if (!this.NECKS[this.state.neck]) this.state.neck = 'male';
    if (!this.VIEWS[this.state.view]) this.state.view = 'oblique';

    this.buildProbe();
    this.ui();
    US.Find.init(this);
    US.TubeCheck.init(this);
    // U4: manual, sonoanatomy and quiz in a slide-in panel (js/docs.js). Opening it lets go of any held key.
    FOB.Docs.init(() => this.keys.clear(), {
      'us-manual':  { file: 'us-manual.html',  title: '&#128214; User manual' },
      'us-anatomy': { file: 'us-anatomy.html', title: '&#129460; Sonoanatomy' },
      'us-quiz':    { file: 'us-quiz.html',    title: '&#10067; Quiz' },
    });
    this.loadNeck(this.state.neck);
    this.setMode('free');
    this.setView(this.state.view);
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this.lastT = performance.now();
    renderer.setAnimationLoop(() => this.frame());
  },

  savePrefs() {
    const { neck, view, xray, labels, plane3d } = this.state;
    try { localStorage.setItem('usPrefs', JSON.stringify({ neck, view, xray, labels, plane3d })); } catch (e) { /* ignore */ }
  },

  loadNeck(id) {
    if (this.neck) this.neck.dispose();
    this.state.neck = id;
    this.N = { ...CRIC.NECKS[id], id };
    this.neck = CRIC.buildNeck(this.scene, this.N);
    const old = this.eng && this.eng.probe;
    this.eng = new US.Engine({
      tissueAt: US.airwayTissue(this.N),
      surface: US.airwaySurface(this.N),
      tissues: US.AIRWAY_TISSUES,
      width: 38, depth: old ? this.eng.depth : 30, gelId: US.AT.GEL,
    });
    if (old) { Object.assign(this.eng.probe, old); this.eng.gain = this.gainKeep || 1; }
    if (id === 'obese' && this.eng.depth < 40) this.eng.depth = 40;   // deeper picture for the thick neck
    if (US.Find.active) US.Find.reset();   // a new neck = a new attempt
    if (US.TubeCheck.active) US.TubeCheck.reset();
    this.applyLook();
    document.querySelectorAll('#u-necks button').forEach((b) => b.classList.toggle('on', b.dataset.neck === id));
    this.dirty = true;
    this.savePrefs();
  },

  // While the "find the membrane" task runs, labels and X-ray are off (they would give the answer away).
  locked() { return US.Find.locked() || US.TubeCheck.locked(); },
  xrayOn() { return this.state.xray && !this.locked(); },
  labelsOn() { return this.state.labels && !this.locked(); },

  applyLook() {
    const skin = this.neck.parts.skin.material, xray = this.xrayOn();
    skin.opacity = xray ? 0.16 : 1;
    skin.depthWrite = !xray;
    skin.needsUpdate = true;
    document.body.classList.toggle('u-locked', this.locked());
    document.getElementById('u-xray').classList.toggle('on', xray);
    document.getElementById('u-labels').classList.toggle('on', this.labelsOn());
    document.getElementById('u-plane3d').classList.toggle('on', this.state.plane3d);
    if (this.planeMesh) this.planeMesh.visible = this.state.plane3d;
    if (US.TubeCheck.mesh) US.TubeCheck.mesh.visible = US.TubeCheck.showMesh && xray;   // U3: the tube, with X-ray
  },

  // Free scan  ↔  Find the membrane (U2)  ↔  Tube check (U3).
  setMode(mode) {
    this.mode = mode;
    const find = mode === 'find', tube = mode === 'tube';
    document.body.classList.toggle('u-find', find || tube);    // (hides the teaching presets)
    document.querySelectorAll('#u-modes button').forEach((b) => b.classList.toggle('on', b.dataset.mode === mode));
    document.getElementById('u-freesec').hidden = find || tube;
    document.getElementById('u-findsec').hidden = !find;
    document.getElementById('u-tubesec').hidden = !tube;
    document.querySelector('.u-title small').textContent = find ? 'find the membrane' : tube ? 'tube check' : 'free scanning';
    if (find) US.Find.reset(); else US.Find.stop();
    if (tube) US.TubeCheck.reset(); else US.TubeCheck.stop();
    this.applyLook();
    this.dirty = true;
  },

  setView(name) {
    this.state.view = name;
    const v = this.VIEWS[name];
    this.camera.position.set(...v.pos);
    this.camera.lookAt(new THREE.Vector3(...v.look));
    document.querySelectorAll('[data-view]').forEach((b) => b.classList.toggle('on', b.dataset.view === name));
    this.savePrefs();
  },

  resize() {
    const box = document.getElementById('u-3d'), w = box.clientWidth, h = box.clientHeight;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.zoom = h / w > 1.2 ? 0.8 : 1;
    // The task panel covers the left of the 3D view: shift the picture right by half its width.
    const pn = document.getElementById('u-panel');
    const shift = document.body.classList.contains('panel-min') ? 0 : Math.min(pn.offsetWidth / 2, w / 4);
    this.camera.setViewOffset(w, h, -shift, 0, w, h);
    this.camera.updateProjectionMatrix();
    this.dirty = true;
  },

  // ---- The probe in 3D: a handle, a marker on one end, and the beam plane carrying the live picture ----
  buildProbe() {
    const g = new THREE.Group();
    const body = new THREE.MeshStandardMaterial({ color: 0x46505a, roughness: 0.5 });
    const face = new THREE.Mesh(new THREE.BoxGeometry(40, 6, 11), new THREE.MeshStandardMaterial({ color: 0x1d2227, roughness: 0.8 }));
    face.position.y = 3; g.add(face);
    const handle = new THREE.Mesh(new THREE.BoxGeometry(34, 46, 13), body); handle.position.y = 29; g.add(handle);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(5, 7, 20, 16), body); neck.position.y = 61; g.add(neck);
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(2.5, 2.5, 60, 10), new THREE.MeshStandardMaterial({ color: 0x2a2f35 })); cable.position.y = 100; g.add(cable);
    // Orientation marker: a glowing bump on the end that matches the LEFT of the picture.
    const mk = new THREE.Mesh(new THREE.SphereGeometry(3, 16, 12), new THREE.MeshBasicMaterial({ color: 0x5fd0ff }));
    mk.position.set(-18.5, 14, 7); g.add(mk);
    this.scene.add(g);
    this.probeMesh = g;
    // Beam plane: the picture itself, drawn inside the neck where the sound goes.
    this.planeTex = new THREE.CanvasTexture(document.createElement('canvas'));
    this.planeTex.colorSpace = THREE.SRGBColorSpace;
    this.planeMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: this.planeTex, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthTest: false }));
    this.planeMesh.renderOrder = 30;
    this.scene.add(this.planeMesh);
  },

  placeProbe() {
    const ps = this.eng.pose();
    const L = new THREE.Vector3(ps.L.x, ps.L.y, ps.L.z), U = new THREE.Vector3(-ps.D.x, -ps.D.y, -ps.D.z);
    const W = new THREE.Vector3().crossVectors(L, U).normalize();
    const m = new THREE.Matrix4().makeBasis(L, U, W);
    this.probeMesh.quaternion.setFromRotationMatrix(m);
    this.probeMesh.position.set(ps.P0.x, ps.P0.y, ps.P0.z);
    const d = this.eng.depth, w = this.eng.width;
    this.planeMesh.quaternion.copy(this.probeMesh.quaternion);
    this.planeMesh.scale.set(w, d, 1);
    this.planeMesh.position.set(ps.P0.x + ps.D.x * d / 2, ps.P0.y + ps.D.y * d / 2, ps.P0.z + ps.D.z * d / 2);
  },

  // ---- Controls ----
  ui() {
    const $ = (id) => document.getElementById(id);
    $('u-necks').innerHTML = Object.entries(this.NECKS).map(([k, n]) => `<button data-neck="${k}" title="${CRIC.NECKS[k].label}">${n}</button>`).join('');
    document.querySelectorAll('#u-necks button').forEach((b) => b.onclick = () => this.loadNeck(b.dataset.neck));
    document.querySelectorAll('[data-view]').forEach((b) => b.onclick = () => this.setView(b.dataset.view));
    const tog = (k) => () => {
      if (this.locked() && (k === 'xray' || k === 'labels')) return;   // not during a task
      this.state[k] = !this.state[k]; this.applyLook(); this.savePrefs(); this.dirty = true; };
    $('u-xray').onclick = tog('xray');
    $('u-labels').onclick = tog('labels');
    $('u-plane3d').onclick = tog('plane3d');
    $('u-snap').onclick = () => this.snap();
    $('u-untilt').onclick = () => { this.eng.probe.tilt = 0; this.dirty = true; };
    $('u-presets').innerHTML = this.PRESETS.map((p, i) => `<button data-p="${i}">${p.name}</button>`).join('');
    document.querySelectorAll('#u-presets button').forEach((b) => b.onclick = () => {
      if (this.mode !== 'free') return;
      const p = this.PRESETS[+b.dataset.p];
      Object.assign(this.eng.probe, { x: p.x, y: p.y, rot: p.rot, tilt: 0 });
      // Transverse teaching views: lean the beam so it goes straight back (not along the sloping skin).
      if (p.rot === 0) {
        const ps = this.eng.pose();
        this.eng.probe.tilt = Math.atan2(ps.n.y, ps.E.y) * 180 / Math.PI;
      }
      this.eng.depth = Math.max(p.depth, this.N.tissue > 15 ? p.depth + 15 : 0);
      this.dirty = true;
    });

    // Task panel: modes, and a button to fold it away (small screens).
    document.querySelectorAll('#u-modes button').forEach((b) => b.onclick = () => this.setMode(b.dataset.mode));
    $('u-panel-toggle').onclick = () => { document.body.classList.toggle('panel-min'); this.resize(); };
    // Find mode: a tap on the ultrasound picture marks the skin above that spot.
    $('u-img').addEventListener('pointerdown', (e) => {
      if (this.mode !== 'find') return;
      const r = e.currentTarget.getBoundingClientRect();
      US.Find.tap((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
    });

    // Held keys (keyboard and on-screen buttons both end up here).
    this.keys = new Set();
    const HOLD = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'q', 'e', 'w', 's'];
    const tap = (k) => {
      if (k === '+' || k === '=') this.setDepth(5);
      else if (k === '-' || k === '_') this.setDepth(-5);
      else if (k === ']') this.setGain(0.1);
      else if (k === '[') this.setGain(-0.1);
    };
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (FOB.Docs.visible) return;            // reading a page: the keys belong to it
      const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
      if (e.target.closest && e.target.closest('input, textarea')) return;
      if (HOLD.includes(k)) { this.keys.add(k); e.preventDefault(); }
      else if (k === 't') this.snap();
      else if (k === 'l') tog('labels')();
      else if (k === 'x') tog('xray')();
      else tap(e.key);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key));
    window.addEventListener('blur', () => this.keys.clear());
    document.querySelectorAll('#u-ctrl [data-key]').forEach((b) => {
      const k = b.dataset.key;
      const down = (e) => { e.preventDefault(); b.classList.add('held'); if (HOLD.includes(k)) { this.keys.add(k); this.tapStep(k); } else tap(k); };
      const up = () => { b.classList.remove('held'); this.keys.delete(k); };
      b.addEventListener('pointerdown', down);
      ['pointerup', 'pointercancel', 'pointerleave'].forEach((ev) => b.addEventListener(ev, up));
    });

    // Drag on the 3D neck: the probe follows the finger / mouse.
    const el = this.renderer.domElement;
    const at = (e) => {
      const r = el.getBoundingClientRect();
      this.ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.camera);
      const h = this.ray.intersectObject(this.neck.parts.skin, false)[0];
      if (h) { this.eng.probe.x = h.point.x; this.eng.probe.y = h.point.y; this.clampProbe(); this.dirty = true; }
    };
    el.addEventListener('pointerdown', (e) => { this.dragging = true; try { el.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } at(e); });
    el.addEventListener('pointermove', (e) => { if (this.dragging) at(e); });
    ['pointerup', 'pointercancel'].forEach((ev) => el.addEventListener(ev, () => { this.dragging = false; }));
  },

  // A short tap on a button moves a little (holding keeps going, in frame()).
  tapStep(k) { this.move(k, 0.08); },

  move(k, dt) {
    const p = this.eng.probe, S = this.SPEED;
    if (k === 'ArrowLeft') p.x -= S.slide * dt;
    if (k === 'ArrowRight') p.x += S.slide * dt;
    if (k === 'ArrowUp') p.y += S.slide * dt;
    if (k === 'ArrowDown') p.y -= S.slide * dt;
    if (k === 'q') p.rot -= S.rot * dt;
    if (k === 'e') p.rot += S.rot * dt;
    if (k === 'w') p.tilt = Math.min(35, p.tilt + S.tilt * dt);
    if (k === 's') p.tilt = Math.max(-35, p.tilt - S.tilt * dt);
    p.rot = ((p.rot + 180) % 360 + 360) % 360 - 180;
    this.clampProbe();
    this.dirty = true;
  },

  clampProbe() {
    const p = this.eng.probe, W = this.N.neckHalfWidth;
    p.x = Math.max(-W * 0.8, Math.min(W * 0.8, p.x));
    p.y = Math.max(CRIC.A.neckBottom + 15, Math.min(CRIC.A.neckTop - 10, p.y));
  },

  // T: transverse ↔ longitudinal (to the nearest of the two).
  snap() {
    const p = this.eng.probe;
    p.rot = Math.abs(Math.abs(p.rot) - 90) < 45 ? 0 : 90;
    this.dirty = true;
  },
  setDepth(dv) { this.eng.depth = Math.max(20, Math.min(60, this.eng.depth + dv)); this.dirty = true; },
  setGain(dv) { this.eng.gain = Math.max(0.3, Math.min(2.2, this.eng.gain + dv)); this.gainKeep = this.eng.gain; this.dirty = true; },

  // ---- Every frame ----
  frame() {
    const now = performance.now(), dt = Math.min(0.05, (now - this.lastT) / 1000);
    this.lastT = now;
    for (const k of this.keys) this.move(k, dt);
    US.TubeCheck.tick(dt);
    // Redraw the ultrasound picture when something changed, and a few times a second anyway (live noise).
    if (this.dirty || now - (this.lastUs || 0) > 130) {
      this.drawUs();
      this.lastUs = now; this.dirty = false;
    }
    this.renderer.render(this.scene, this.camera);
  },

  drawUs() {
    const eng = this.eng, raw = eng.render();
    this.placeProbe();
    // Fit the picture into the screen box, keeping millimetres square.
    const box = document.getElementById('u-imgbox'), cv = document.getElementById('u-img');
    const bw = box.clientWidth - 34, bh = box.clientHeight;
    const scale = Math.max(1, Math.min(bw / eng.width, bh / eng.depth));    // CSS pixels per mm
    const w = Math.round(eng.width * scale), h = Math.round(eng.depth * scale);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      cv.style.width = w + 'px'; cv.style.height = h + 'px';
    }
    const ctx = cv.getContext('2d');
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(raw, 0, 0, cv.width, cv.height);
    // Same picture on the beam plane in 3D.
    const tc = this.planeTex.image;
    if (tc.width !== raw.width || tc.height !== raw.height) { tc.width = raw.width; tc.height = raw.height; this.planeTex.dispose(); }
    tc.getContext('2d').drawImage(raw, 0, 0);
    this.planeTex.needsUpdate = true;

    // Marker, depth scale (every 5 mm, numbers every cm), labels.
    const left = cv.offsetLeft, top = cv.offsetTop;
    const mk = document.getElementById('u-marker');
    mk.style.left = (left + 4) + 'px'; mk.style.top = (top + 4) + 'px';
    const sc = document.getElementById('u-scale');
    sc.style.left = (left + w + 4) + 'px';
    let html = '';
    for (let mm = 5; mm <= eng.depth; mm += 5) html += `<span style="top:${(mm * scale + top).toFixed(1)}px">${mm % 10 === 0 ? mm / 10 + ' cm' : ''}</span>`;
    sc.innerHTML = html;
    const lb = document.getElementById('u-lbls');
    // Find mode: the needle line where the user marked.
    const nd = document.getElementById('u-needle');
    if (US.Find.mark && !nd.hidden) {
      nd.style.left = (left + US.Find.mark.fx * w).toFixed(0) + 'px';
      nd.style.top = top + 'px'; nd.style.height = h + 'px';
    }
    if (this.labelsOn()) {
      lb.innerHTML = eng.labels().map((l) => `<div class="u-lbl-tag${l.id === US.AT.CTM ? ' key' : ''}" style="left:${(left + l.x * w).toFixed(0)}px;top:${(top + l.y * h).toFixed(0)}px">${l.name}</div>`).join('');
    } else lb.innerHTML = '';

    // Read-outs.
    const p = eng.probe, a = Math.abs(p.rot);
    const plane = a < 12 || a > 168 ? 'Transverse' : Math.abs(a - 90) < 12 ? 'Longitudinal' : `Oblique (${Math.round(p.rot)}°)`;
    document.getElementById('u-plane').textContent = plane;
    document.getElementById('u-tilt').textContent = Math.abs(p.tilt) >= 2 ? `· tilted ${Math.round(Math.abs(p.tilt))}° to the ${p.tilt > 0 ? 'head' : 'feet'}` : '';
    const leftIs = plane === 'Transverse' ? (a > 90 ? "patient's left" : "patient's right") : plane === 'Longitudinal' ? (p.rot > 0 ? 'head' : 'feet') : 'marker end';
    document.getElementById('u-orient').textContent = `Left of the picture = ${leftIs} (blue dot)`;
    document.getElementById('u-depth').textContent = (eng.depth / 10).toFixed(1);
    document.getElementById('u-gain').textContent = Math.round(eng.gain * 50);
    US.Find.update();
    US.TubeCheck.update();
  },
};
