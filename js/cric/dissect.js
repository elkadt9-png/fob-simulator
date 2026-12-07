// dissect.js (cric) — IMPALPABLE membrane (DAS): an 8–10 cm vertical midline skin incision, caudal to
// cranial, then blunt dissection with the fingers of both hands until the larynx can be felt; then
// identify the membrane in the wound and carry on with the usual stab (scalpel step).
//
//   Stage    Arrows (keyboard / on-screen pad / drag on the neck)            Space / pad button
//   aim      ← → ↑ ↓ put the scalpel where the incision starts (LOW)          "Cut" = start cutting
//   cut      hold ↑ cut toward the head; ← → keep to the midline              "Done" = stop cutting
//   spread   hold → spread the tissues apart (both index fingers)
//            hold ↓ go deeper (only as far as you have spread)
//   feel     ↑ ↓ ← → slide the finger along the larynx in the wound            "Here" = this is the membrane
//
// The wound is stored on the neck (main.N.wound) so the skin, the "what you feel" and the scalpel
// step all see it. All numbers are teaching ASSUMPTIONS (see CLAUDE.md, C4).

window.CRIC = window.CRIC || {};

CRIC.Dissect = {
  CUT_SPEED: 12,          // mm of incision per second of holding ↑
  STEER: 6,               // mm per second sideways while cutting
  SPREAD_SPEED: 0.35,     // fraction per second
  DEEP_SPEED: 0.28,       // fraction per second
  LEN_MIN: 80, LEN_MAX: 100,   // DAS: 8–10 cm
  STEPS: [
    'Scalpel in the midline, LOW on the neck (arrows), then Cut (Space)',
    'Cut upward, caudal → cranial, 8–10 cm (hold ↑), then Done',
    'Spread the tissues with both index fingers (hold →)',
    'Go deeper between the fingers (hold ↓) until you feel the larynx',
    'Find the membrane in the wound (↑ ↓), then Here (Space)',
  ],

  init(main) {
    this.main = main;
    const sc = main.scene;
    // Incision line (before the wound is spread open): a thin dark-red tube along the cut.
    this.line = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0x7a1016 }));
    this.line.visible = false; this.line.renderOrder = 14; sc.add(this.line);
    // Two pointing hands for the finger dissection.
    this.fingers = [CRIC.buildFinger(), CRIC.buildFinger()];
    this.fingers[1].scale.x = -1;                 // mirror: a left and a right hand
    for (const f of this.fingers) { f.visible = false; sc.add(f); }

    this.keys = new Set();
    window.addEventListener('keydown', (e) => {
      if (!this.active) return;
      if (e.key.startsWith('Arrow')) { e.preventDefault(); if (!e.repeat) this.press(e.key); }
      else if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); if (!e.repeat) this.action(); }
    });
    window.addEventListener('keyup', (e) => this.release(e.key));
    window.addEventListener('blur', () => this.keys.clear());
    const $ = (id) => document.getElementById(id);
    $('c4-restart').onclick = () => this.reset();
    $('c4-again').onclick = () => this.reset();
    $('c4-next').onclick = () => main.setPhase('cut');
    this.reset();
  },

  reset() {
    this.s = { stage: 'aim', x: 0, y: -55, y0: 0, path: [], fy: 0, fx: 0, errors: new Map(), forced: 0, extended: false, done: false };
    this.drag = null;
    if (!this.main.N) return;
    if (this.main.N.wound) { this.main.N.wound = null; CRIC.updateSkin(this.main.neck, this.main.N); }
    if (this.line) { this.line.visible = false; this.fingers.forEach((f) => { f.visible = false; }); }
    const r = document.getElementById('c4-result'); if (r) r.hidden = true;
    if (this.active) { this.aimFeel(); this.render(); }
  },

  enter() {
    this.active = true;
    const S = CRIC.Scalpel;
    S.knife.visible = this.s.stage === 'aim' || this.s.stage === 'cut';
    this.main.state.cut = false; this.main.state.xray = false; this.main.applyLook();
    this.main.setView('front');
    if (this.s.stage === 'aim') this.aimFeel();
    this.render();
  },
  leave() {
    this.active = false; this.keys.clear();
    CRIC.Scalpel.knife.visible = false;
    CRIC.Scalpel.knife.rotation.set(0, 0, 0);     // back to upright for the stab
    this.line.visible = false; this.fingers.forEach((f) => { f.visible = false; });
    ['c3-gauge', 'c-pad', 'c-warn', 'c-hud'].forEach((id) => { document.getElementById(id).hidden = true; });
  },

  press(k) { if (!this.active) return; this.tap(k); this.keys.add(k); },
  release(k) { if (this.keys) this.keys.delete(k); },
  tap(k) { const a = 0.12; this.act(k, a); },

  // One arrow acting for amt "seconds of holding".
  act(k, amt) {
    const s = this.s, N = this.main.N;
    if (s.stage === 'aim') {
      // a tap = 1 mm, holding = 14 mm/s (same feel as the scalpel step)
      const sr = CRIC.Scalpel.screenRightSign(), d = amt === 0.12 ? 1 : 14 * amt;
      const m = { ArrowLeft: [-sr * d, 0], ArrowRight: [sr * d, 0], ArrowUp: [0, d], ArrowDown: [0, -d] }[k];
      if (m) { s.x = Math.max(-30, Math.min(30, s.x + m[0])); s.y = Math.max(CRIC.A.neckBottom + 12, Math.min(40, s.y + m[1])); this.aimFeel(); }
    } else if (s.stage === 'cut') {
      if (k === 'ArrowUp') this.cut(this.CUT_SPEED * amt);
      else if (k === 'ArrowDown') this.warn('Cut from the feet toward the head (↑): caudal → cranial.');
      else this.steer((k === 'ArrowRight' ? 1 : -1) * CRIC.Scalpel.screenRightSign() * this.STEER * amt);
    } else if (s.stage === 'spread') {
      if (k === 'ArrowRight') this.spread(this.SPREAD_SPEED * amt);
      else if (k === 'ArrowDown') this.deeper(this.DEEP_SPEED * amt);
      else if (k === 'ArrowLeft') this.warn('Keep spreading apart (→), then deeper (↓).');
      else this.warn('Go deeper (↓) — or spread more (→).');
    } else if (s.stage === 'feel') {
      const d = amt === 0.12 ? 1.5 : 16 * amt;
      if (k === 'ArrowUp') this.slide(0, d);
      if (k === 'ArrowDown') this.slide(0, -d);
      if (k === 'ArrowRight') this.slide(CRIC.Scalpel.screenRightSign() * d, 0);
      if (k === 'ArrowLeft') this.slide(-CRIC.Scalpel.screenRightSign() * d, 0);
    }
  },

  // ---------------------------------------------------------------------------------------------
  // Stages
  // ---------------------------------------------------------------------------------------------
  aimFeel() {
    if (!this.active) return;
    const s = this.s, A = CRIC.A;
    let t;
    if (Math.abs(s.x) > 6) t = 'Off the midline — come to the centre of the neck (veins at the sides).';
    else if (s.y > -10) t = 'Too high to START: the incision runs upward from here, so it would miss the membrane. Start lower.';
    else if (s.y < A.neckBottom + 20) t = 'Very low (near the sternal notch). Start a little higher.';
    else t = 'Midline, below where the larynx should be. Press Space (Cut) to start the incision and cut upward.';
    this.say('Scalpel: start of the vertical incision', t, Math.abs(s.x) <= 6 && s.y <= -10 && s.y >= A.neckBottom + 20);
  },

  action() {
    const s = this.s;
    if (!this.active || s.done) return;
    if (s.stage === 'aim') {
      s.stage = 'cut'; s.y0 = s.y; s.path = [{ x: s.x, y: s.y }];
      this.say('Skin incision…', 'Hold ↑ to cut toward the head. Keep it in the midline (← →). Aim for 8–10 cm.');
      CRIC.Cico && CRIC.Cico.ev('Vertical skin incision started');
    } else if (s.stage === 'cut') {
      const len = s.y - s.y0;
      if (len < 40) { this.warn('Too short — DAS: 8–10 cm. Keep cutting (↑).'); return; }
      this.openWound();
    } else if (s.stage === 'feel') {
      this.identify();
    } else if (s.stage === 'spread') this.warn(this.main.N.wound.depth < 1 ? 'Keep going: spread (→) and deeper (↓) until you feel the larynx.' : '');
    this.render();
  },

  cut(mm) {
    const s = this.s;
    s.y = Math.min(CRIC.A.hyoidY + 6, s.y + mm);
    s.path.push({ x: s.x, y: s.y });
    const W = this.main.N.wound;
    if (s.extended && W) { W.y1 = s.y; CRIC.updateSkin(this.main.neck, this.main.N); }   // extending an open wound
    const len = s.y - s.y0;
    if (s.y >= CRIC.A.hyoidY + 6) this.warn('Up at the hyoid — stop: press Done (Space).');
    if (len > this.LEN_MAX + 10) this.say(`${(len / 10).toFixed(1)} cm — longer than needed`, 'More than 10 cm. Press Done (Space).');
    else if (len >= this.LEN_MIN) this.say(`${(len / 10).toFixed(1)} cm ✔`, '8–10 cm: long enough. Press Done (Space).', true);
    else this.say(`${(len / 10).toFixed(1)} cm…`, 'Keep cutting upward (↑) to 8–10 cm.');
    this.drawLine();
    this.render();
  },
  steer(dx) {
    const s = this.s;
    s.x = Math.max(-25, Math.min(25, s.x + dx));
    if (Math.abs(s.x) > 6) this.warn('Drifting off the midline (anterior jugular veins!)');
  },

  // The incision is done: it becomes a wound that the fingers can open.
  openWound() {
    const s = this.s, N = this.main.N;
    const xs = s.path.map((p) => p.x);
    const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
    const keep = N.wound && s.extended ? N.wound : null;
    N.wound = { x: mean, y0: s.y0, y1: s.y, spread: keep ? keep.spread : 0, depth: keep ? Math.min(keep.depth, 0.6) : 0 };
    CRIC.Scalpel.knife.visible = false;
    s.stage = 'spread';
    s.fy = (s.y0 + s.y) / 2; s.fx = mean;
    CRIC.updateSkin(this.main.neck, N);
    this.drawLine();
    this.say('Skin cut ✔ — now blunt dissection', 'Put both index fingers in the incision and spread the tissues apart: hold →. Then go deeper: hold ↓.', true);
    CRIC.Cico && CRIC.Cico.ev(`Incision ${((s.y - s.y0) / 10).toFixed(1)} cm`);
  },

  spread(d) {
    const W = this.main.N.wound;
    W.spread = Math.min(1, W.spread + d);
    CRIC.updateSkin(this.main.neck, this.main.N);
    this.drawLine();                         // the thin cut line disappears once the wound is opened
    this.say(`Spreading… ${Math.round(W.spread * 100)}%`, W.spread >= 1 ? 'Wide open. Now go deeper (↓).' : 'Keep spreading (→), then deeper (↓).', W.spread >= 0.5);
    this.render();
  },
  deeper(d) {
    const s = this.s, W = this.main.N.wound;
    if (W.depth >= W.spread + 0.2) {
      s.forced++;
      if (s.forced > 25 && !s.errors.has('forced')) s.errors.set('forced', { text: 'Pushed deep without spreading the tissues first', minus: 5 });
      this.warn('Spread first (→): blunt dissection opens the tissues side to side as you go deeper.');
      return;
    }
    W.depth = Math.min(1, W.depth + d);
    CRIC.updateSkin(this.main.neck, this.main.N);
    if (W.depth >= 1) {
      this.s.stage = 'feel';
      this.s.fy = Math.max(W.y0 + 6, Math.min(W.y1 - 6, this.s.fy));
      FX.tick(); FX.buzz(60);
      this.say('Larynx under your finger ✔', 'Now identify it: slide your finger along the wound (↑ ↓) — thyroid cartilage above, cricoid ring below, the membrane between. Hold the larynx steady with the other hand.', true);
      this.feelHere();
      CRIC.Cico && CRIC.Cico.ev('Larynx exposed');
    } else this.say(`Dissecting… ${Math.round(W.depth * 100)}%`, 'Fat and strap muscles parting between your fingers. Keep going (↓).');
    this.render();
  },

  // Finger on the floor of the wound.
  slide(dx, dy) {
    const s = this.s, W = this.main.N.wound;
    const top = W.y1 - 4, bottom = W.y0 + 4;
    if (dy > 0 && s.fy >= top) {
      // At the top end of the wound: the membrane must be higher → extend the incision upward.
      if (!this.feelAt().id.match(/thyro|hyoid|above|notch/)) { this.extend(); return; }
    }
    s.fy = Math.max(bottom, Math.min(top, s.fy + dy));
    const v = (2 * s.fy - W.y0 - W.y1) / (W.y1 - W.y0), hw = CRIC.woundHalf(this.main.N) * Math.sqrt(Math.max(0, 1 - v * v)) * 0.7;
    s.fx = Math.max(W.x - hw, Math.min(W.x + hw, s.fx + dx));
    this.feelHere();
    this.render();
  },
  feelAt() { return CRIC.feel(this.main.N, this.s.fx, this.s.fy); },
  feelHere() {
    const f = this.feelAt(), W = this.main.N.wound;
    if (f.id !== this.lastFeel && /^(thyroid|notch|cricoid|ctm|ctmDeep)$/.test(f.id)) FX.tick();   // landmark under the finger
    this.lastFeel = f.id;
    let text = f.text;
    if (f.ok) text = 'The soft gap between the thyroid cartilage and the cricoid. This is it: press Here (Space).';
    else if (this.s.fy >= W.y1 - 4.5 && !/thyro|hyoid|above|notch/.test(f.id)) text += ' You are at the TOP of the wound: hold ↑ to extend the incision upward.';
    this.say('In the wound: ' + f.name.replace(' ✔', ''), text, f.ok);
  },
  extend() {
    const s = this.s;
    if (s.stage !== 'feel') return;
    s.stage = 'cut'; s.extended = true;
    s.y = this.main.N.wound.y1; s.x = this.main.N.wound.x;
    CRIC.Scalpel.knife.visible = true;
    this.fingers.forEach((f) => { f.visible = false; });
    if (!s.errors.has('extend')) s.errors.set('extend', { text: 'Incision started too low: had to extend it upward', minus: 10 });
    this.say('Extending the incision', 'The membrane is above the wound. Hold ↑ to cut further up, then Done (Space).');
    this.render();
  },

  identify() {
    const s = this.s, N = this.main.N;
    const f = this.feelAt();
    this.main.markPoint = new THREE.Vector3(s.fx, s.fy, CRIC.skinZ(N, s.fx, s.fy));
    const j = CRIC.judgeSite(N, s.fx, s.fy);
    s.found = j;
    CRIC.Cico && CRIC.Cico.ev(j.inCtm ? 'Membrane identified in the wound' : 'Site chosen in the wound (not the membrane)');
    this.finish(f, j);
  },

  finish(f, j) {
    const s = this.s, N = this.main.N, W = N.wound;
    s.stage = 'done'; s.done = true; this.keys.clear();
    const len = W.y1 - W.y0;
    const dev = Math.max(...s.path.map((p) => Math.abs(p.x)));
    const checks = [];
    let score = 100;
    const add = (ok, text, minus = 0) => { checks.push({ ok, text }); if (!ok) score -= minus; };
    add(len >= this.LEN_MIN - 5 && len <= this.LEN_MAX + 10, `Incision ${(len / 10).toFixed(1)} cm` + (len < this.LEN_MIN - 5 ? ' — short (DAS: 8–10 cm)' : len > this.LEN_MAX + 10 ? ' — longer than needed' : ' (DAS: 8–10 cm)'), 10);
    add(dev <= 6, dev <= 6 ? 'Vertical, in the midline' : `Wandered ${dev.toFixed(0)} mm off the midline (anterior jugular veins)`, 15);
    add(true, 'Cut caudal → cranial');
    add(W.y0 < N.ctm.bottom - 8 && W.y1 > N.ctm.top + 8, W.y0 < N.ctm.bottom - 8 && W.y1 > N.ctm.top + 8 ? 'Incision over the larynx, membrane exposed' : 'Incision only just reached the membrane level', 5);
    add(true, 'Blunt finger dissection down to the larynx');
    for (const e of s.errors.values()) add(false, e.text, e.minus);
    add(j.inCtm, j.inCtm ? 'Cricothyroid membrane identified in the wound' : `Chose the ${j.onWhat.replace(' ✔', '').toLowerCase()}, not the membrane — the scalpel step will tell you`, 20);
    score = Math.max(0, score);
    this.score = score;
    const $ = (id) => document.getElementById(id);
    $('c4-result').hidden = false;
    $('c4-result').className = 'c-card ' + (score >= 70 ? 'good' : 'bad');
    $('c4-res-title').textContent = (score >= 70 ? '✔ ' : '✘ ') + `Larynx exposed — ${score}/100`;
    $('c4-res-text').innerHTML = 'Now the usual technique: hold the larynx, stab transversely through the membrane in the wound.' +
      '<ul class="c-checks">' + checks.map((c) => `<li class="${c.ok ? 'ok' : 'bad'}">${c.text}</li>`).join('') + '</ul>';
    $('c4-next').hidden = !!(CRIC.Cico && CRIC.Cico.running);
    document.body.classList.remove('panel-min');
    $('c4-result').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    if (j.inCtm) FX.good(); else FX.wrong();
    this.say(j.inCtm ? 'Membrane found ✔' : 'Site chosen', j.inCtm ? 'Keep your finger on it. Next: the scalpel stab, through the membrane in the wound.' : 'Next: the scalpel.', j.inCtm);
    this.render();
    if (CRIC.Cico && CRIC.Cico.running) CRIC.Cico.stepDone('dissect', score, checks);
  },

  // ---------------------------------------------------------------------------------------------
  // Drawing
  // ---------------------------------------------------------------------------------------------
  drawLine() {
    const s = this.s, N = this.main.N;
    const pts = s.path.length > 1 ? s.path : null;
    const open = N.wound && N.wound.spread > 0.12;
    if (!pts || open) { this.line.visible = false; return; }
    const v = pts.map((p) => new THREE.Vector3(p.x, p.y, CRIC.skinZ(N, p.x, p.y) + 0.3));
    this.line.geometry.dispose();
    this.line.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(v), Math.min(200, v.length * 2), 0.8, 6);
    this.line.visible = !this.main.state.cut;
  },

  placeTools() {
    const s = this.s, N = this.main.N, S = CRIC.Scalpel;
    if (s.stage === 'aim' || s.stage === 'cut') {
      // The scalpel: sharp edge toward the head (rotation.z = +90°), tilted ~50° with the handle toward
      // the feet like a pen for a long skin incision (rotation.x), so the hand trails behind the cut.
      const z = CRIC.skinZ(N, s.x, s.y);
      S.knife.position.set(s.x, s.y, s.stage === 'aim' ? z + 8 : z - 2);
      S.knife.rotation.set(0.9, 0, Math.PI / 2);
      S.knife.visible = true;
      this.fingers.forEach((f) => { f.visible = false; });
      return;
    }
    S.knife.visible = false;
    const W = N.wound;
    if (!W || s.stage === 'done') { this.fingers.forEach((f) => { f.visible = false; }); return; }
    // Fingertips on the floor of the wound; the hands come from the feet side (below the wound on the
    // screen), a little to each side, so they don't hide the wound.
    const gap = 2 + 9 * W.spread;
    const at = (x, y) => new THREE.Vector3(x, y, CRIC.skinZ(N, x, y) + 2.5);
    let tips;
    if (s.stage === 'spread') tips = [at(W.x - gap, s.fy), at(W.x + gap, s.fy)];
    else tips = [at(s.fx, s.fy), at(W.x + gap, Math.min(W.y1 - 6, s.fy + 16))];   // feeling finger + one steadying the larynx
    const up = new THREE.Vector3(0, 1, 0);
    tips.forEach((p, i) => {
      const f = this.fingers[i], side = i === 0 ? -1 : 1;
      f.position.copy(p);
      f.quaternion.setFromUnitVectors(up, new THREE.Vector3(side * 0.4, -0.8, 0.45).normalize());
      f.visible = !this.main.state.cut || p.x <= 0.5;
    });
  },

  gauge() {
    const s = this.s, $ = (id) => document.getElementById(id), N = this.main.N;
    let g = null;
    if (s.stage === 'cut') {
      g = { title: 'Incision', v: Math.max(0, s.y - s.y0), max: 130, band: [this.LEN_MIN, this.LEN_MAX], label: '8–10 cm', unit: 'cm' };
      g.state = g.v > this.LEN_MAX + 10 ? 'Too long' : g.v >= this.LEN_MIN ? 'Long enough ✔' : 'Keep cutting';
    } else if (s.stage === 'spread' || s.stage === 'feel') {
      const total = N.tissue - 3, W = N.wound;
      g = { title: 'Dissection', v: W.depth * total, max: total, band: [total * 0.95, total], label: 'larynx', unit: 'mm' };
      g.state = W.depth >= 1 ? 'Larynx ✔' : W.depth >= W.spread + 0.2 ? 'Spread more (→)' : 'Deeper (↓)';
    }
    $('c3-gauge').hidden = !g || s.done;
    if (!g) return;
    const pct = (v) => `${Math.max(0, Math.min(100, (v / g.max) * 100)).toFixed(1)}%`;
    $('c3-g-title').textContent = g.title;
    $('c3-g-fill').style.height = pct(g.v);
    $('c3-g-band').style.top = pct(g.band[0]);
    $('c3-g-band').style.height = `calc(${pct(g.band[1])} - ${pct(g.band[0])})`;
    $('c3-g-band').dataset.label = g.label;
    const ok = g.v >= g.band[0] - 0.01 && g.v <= g.band[1] + 0.01, hi = g.v > g.band[1] + 0.01;
    $('c3-g-fill').className = ok ? 'ok' : hi ? 'danger' : '';
    $('c3-g-val').textContent = g.unit === 'cm' ? `${(g.v / 10).toFixed(1)} cm` : `${g.v.toFixed(0)} / ${g.max.toFixed(0)} mm`;
    $('c3-g-state').textContent = g.state;
    $('c3-g-state').className = 'g-state ' + (ok ? 'ok' : hi ? 'danger' : '');
  },

  // ---------------------------------------------------------------------------------------------
  // Every frame, pointer, text
  // ---------------------------------------------------------------------------------------------
  update(dt) {
    if (!this.active) return;
    for (const k of this.keys) this.act(k, dt);
    this.placeTools();
    this.gauge();
    if (this.warnUntil && performance.now() > this.warnUntil) { this.warnUntil = 0; document.getElementById('c-warn').hidden = true; }
  },

  pointer(type, e) {
    if (type === 'down') { this.drag = { x: e.clientX, y: e.clientY, axis: null, acc: 0 }; return; }
    if (type === 'up') { this.drag = null; return; }
    const d = this.drag;
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    d.x = e.clientX; d.y = e.clientY;
    const s = this.s;
    if (s.stage === 'aim' || s.stage === 'feel') {
      // Free movement (a little slower than the finger, for precision).
      const k = CRIC.Scalpel.mmPerPx() * 0.6, sr = CRIC.Scalpel.screenRightSign();
      if (s.stage === 'aim') { s.x = Math.max(-30, Math.min(30, s.x + dx * k * sr)); s.y = Math.max(CRIC.A.neckBottom + 12, Math.min(40, s.y - dy * k)); this.aimFeel(); }
      else this.slide(dx * k * sr, -dy * k);
      return;
    }
    if (!d.axis) { d.acc += Math.abs(dx) - Math.abs(dy); if (Math.abs(d.acc) > 6) d.axis = d.acc > 0 ? 'x' : 'y'; else return; }
    if (s.stage === 'cut') {
      if (d.axis === 'y') { if (dy < 0) this.cut(-dy * CRIC.Scalpel.mmPerPx()); else this.warn('Cut upward: caudal → cranial.'); }
      else this.steer(dx * CRIC.Scalpel.mmPerPx() * CRIC.Scalpel.screenRightSign() * 0.5);
    } else if (s.stage === 'spread') {
      if (d.axis === 'x' && dx > 0) this.spread(dx / 300);
      if (d.axis === 'y' && dy > 0) this.deeper(dy / 300);
    }
  },

  say(name, text, ok = false) {
    if (!this.active) return;
    const $ = (id) => document.getElementById(id);
    $('c-feel-name').textContent = name; $('c-feel-text').textContent = text;
    $('c-feel').className = 'c-feel' + (ok ? ' ok' : '');
  },
  warn(text) { if (!text) return; const w = document.getElementById('c-warn'); w.textContent = text; w.hidden = false; this.warnUntil = performance.now() + 2600; },

  render() {
    const s = this.s, $ = (id) => document.getElementById(id);
    if (!$('c4-steps') || !this.main.N) return;
    const W = this.main.N.wound;
    const order = ['aim', 'cut', 'spread', 'feel', 'done'];
    const at = order.indexOf(s.stage);
    const done = [at > 0, at > 1, at > 1 && W && W.spread >= 0.5, at > 2, s.done];
    const now = done.indexOf(false);
    $('c4-steps').innerHTML = this.STEPS.map((t, i) => `<li class="${done[i] ? 'done' : ''}${i === now ? ' now' : ''}">${t}</li>`).join('');
    $('c4-restart').hidden = s.stage === 'aim' || s.done;
    if (!this.active) return;
    $('c-pad').hidden = s.done;
    const act = { aim: 'Cut', cut: 'Done', feel: 'Here' }[s.stage];
    const pb = $('c-pad-stab');
    pb.textContent = act || 'Stab';
    pb.style.visibility = act && !s.done ? 'visible' : 'hidden';
    const K = (k) => `<kbd>${k}</kbd>`;
    const hud = s.done ? '' : {
      aim: `${K('←')}${K('→')}${K('↑')}${K('↓')} place the scalpel (midline, low) &nbsp;·&nbsp; ${K('Space')} start cutting`,
      cut: `Hold ${K('↑')} cut toward the head &nbsp;·&nbsp; ${K('←')}${K('→')} stay in the midline &nbsp;·&nbsp; ${K('Space')} Done`,
      spread: `Hold ${K('→')} spread the tissues apart &nbsp;·&nbsp; hold ${K('↓')} go deeper`,
      feel: `${K('↑')}${K('↓')} slide your finger along the larynx &nbsp;·&nbsp; ${K('Space')} Here = the membrane`,
    }[s.stage];
    const h = $('c-hud');
    h.innerHTML = hud ? hud + '<span>Or the arrow pad · or drag on the neck</span>' : '';
    h.hidden = !hud;
  },
};
