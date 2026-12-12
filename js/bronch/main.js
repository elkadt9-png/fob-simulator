// main.js — 8g-1 (2026-12-12): BRONCHOSCOPY NAVIGATION page (bronch.html).
//
// An intubated adult; the scope goes down the tracheal tube and comes out about 4 cm above the carina. The bronchial
// tree goes down to every segment (tree.js). Reuses the FOB simulator's airway, scope and scope picture.
//
// Tasks:
//   tour — guided tour: lobe by lobe, with what to look for at each stop (tree.js NOTES).
//   find — five random segments, one after the other, against the clock. Wrong segments entered and wall hits cost points.
// Levels: Learning = labels (L), your position on the map, and a hint for the next opening ("at 9 o'clock").
//         Real-life = the bronchial tree varies, no labels, the map shows only the target.
// Scope keys as in the FOB simulator: ↑/↓ advance/withdraw, ←/→ rotate, Shift/Ctrl tip up/down, L labels.

window.BR = window.BR || {};

BR.Main = {
  choice: { task: 'tour', level: 'learn' },
  PAR: 25,            // seconds per segment before time starts to cost points (ASSUMPTION, game balance)
  REACH: 4,           // mm into the target bronchus = reached
  HOLD: 0.6,          // and stay there this long (s)

  TASKS: [
    { id: 'tour', name: 'Guided tour', desc: 'Lobe by lobe through both lungs. At each stop: what you should see and how to get to the next one.' },
    { id: 'find', name: 'Find the segment', desc: 'Five random segments, one after another, against the clock. Each wrong segment you enter and each bump into the wall costs points.' },
  ].concat(BR.Clin ? BR.Clin.TASKS : []),   // 8g-2: BAL, mucus plug, Where am I? (clinical.js)

  start() {
    const $ = (id) => document.getElementById(id);
    $('loading').style.display = 'none';
    try { Object.assign(this.choice, JSON.parse(localStorage.getItem('fobBronch') || '{}')); } catch (e) { /* ignore */ }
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
      tasks: $('d-tasks'), levels: $('d-levels'), brief: $('d-brief'), steps: $('d-steps'), status: $('d-status'),
      actions: $('c-actions'), result: $('d-result'), map: $('d-schema'), mapBox: $('d-schema-box'), msg: $('d-msg'),
      noview: $('d-noview'), hud: $('d-hud'), pad: $('d-pad'), setup: $('d-setup'),
    };
    this.el.tasks.innerHTML = this.TASKS.map((k) => `<button data-v="${k.id}">${k.name}</button>`).join('');
    this.el.levels.innerHTML = '<button data-v="learn">Learning</button><button data-v="real">Real-life</button>';
    const chips = (el, key) => el.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || this.phase !== 'setup') return;
      this.choice[key] = b.dataset.v;
      if (key === 'level') { this.newPatient(); this.reset(); }
      this.save(); this.refresh();
    });
    chips(this.el.tasks, 'task'); chips(this.el.levels, 'level');
    this.el.actions.addEventListener('click', (e) => {
      const b = e.target.closest('button[data-a]'); if (!b || b.disabled) return;
      this.act(b.dataset.a);
    });
    $('d-panel-toggle').addEventListener('click', () => { document.body.classList.toggle('panel-min'); this.onResize(); });
    FX.init();
    // 8g-3: reading pages in the slide-in panel (js/docs.js); frame() pauses while it is open. Opening it lets go of held buttons.
    FOB.Docs.init(() => { for (const k in this.padHeld) this.padHeld[k] = false; this.el.pad.querySelectorAll('.down').forEach((b) => b.classList.remove('down')); }, {
      'br-manual':  { file: 'bronch-manual.html',  title: '&#128214; User manual' },
      'br-anatomy': { file: 'bronch-anatomy.html', title: '&#129729; Anatomy' },
      'br-guide':   { file: 'bronch-guide.html',   title: '&#128216; Clinical guide' },
      'br-quiz':    { file: 'bronch-quiz.html',    title: '&#10067; Quiz' },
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
    const labels = () => {
      if (!this.scope) return;
      if (this.choice.level === 'real') { this.say('Real-life: no labels — read the anatomy yourself.', 'warn'); return; }
      FOB.Labels.toggle();
    };
    FOB.Input.onPress('KeyL', labels);
    $('d-labels').addEventListener('click', labels);
    window.addEventListener('blur', () => { for (const k in this.padHeld) this.padHeld[k] = false; });

    window.addEventListener('resize', () => this.onResize());
    this.newPatient();
    this.reset();

    const clock = new THREE.Clock();
    renderer.setAnimationLoop(() => this.frame(Math.min(clock.getDelta(), 0.1)));
  },

  save() { try { localStorage.setItem('fobBronch', JSON.stringify(this.choice)); } catch (e) { /* ignore */ } },

  onResize() {
    const { w, h } = FOB.ScopeView.size();
    this.renderer.setSize(w, h);
    FOB.ScopeView.resize(this.camera);
  },

  // ==== Patient and airway ===========================================================================
  newPatient() {
    const real = this.choice.level === 'real';
    let seed = Math.floor(Math.random() * 1e9);
    this.rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };
    const sex = real && Math.random() < 0.5 ? 'F' : 'M';
    this.pt = { sex, s: sex === 'F' ? 0.9 : 1, vary: real ? 1 : 0, seed };
  },

  reset() {
    if (BR.Clin) BR.Clin.clear();
    if (this.airway) this.airway.dispose();
    FOB.Labels.on && FOB.Labels.toggle();
    const pt = this.pt;
    let seed = pt.seed;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) % 4294967296; return seed / 4294967296; };   // same tree each reset
    const c = FOB.Anatomy.build({ route: 'oral', side: 'right', age: 'adult', state: 'asleep', scenario: 'normal', level: 'learn' });
    c.bronchi = BR.Tree.build(pt.s, pt.vary, rnd);
    c.oesophagus = false;
    c.landmarks = BR.Tree.landmarks();
    c.label = 'Bronchoscopy';
    this.c = c;
    this.airway = FOB.Airway.create(this.scene, c);
    FOB.Labels.setCase(this.airway, c);
    // Start: out of the tracheal tube's tip, ~4 cm above the carina, looking down the trachea.
    const main = this.airway.branches[0];
    let i = main.s.length - 1;
    while (i > 0 && main.s[i] > main.length - 40) i--;
    this.airway.startPoint = main.P[i].clone(); this.airway.startDirection = main.T[i].clone(); this.airway.startUp = main.U[i].clone();
    this.scopeCfg = { ...FOB.config.scope, tipRadius: 1.9, bendingSectionLength: 20, advanceSpeed: 14 };   // 3.8 mm scope
    this.scope = FOB.Scope.create(this.airway, this.scopeCfg);
    this.phase = 'setup';
    this.st = { t: 0, hits: 0 };
    this.el.result.hidden = true;
    this.say('');
    this.refresh();
  },

  // ==== The flow =========================================================================================
  begin() {
    const ch = this.choice;
    this.scope = FOB.Scope.create(this.airway, this.scopeCfg);
    if (this.clin()) { this.st = { t: 0 }; this.phase = 'run'; BR.Clin.begin(ch.task); this.refresh(); return; }
    let targets;
    if (ch.task === 'tour') targets = BR.Tree.TOUR.slice();
    else {
      const segs = BR.Tree.segments().map((n) => n.id);
      targets = [];
      while (targets.length < 5) { const id = segs[Math.floor(Math.random() * segs.length)]; if (!targets.includes(id)) targets.push(id); }
    }
    this.st = { t: 0, hits: 0, wasHit: false, targets, i: 0, tT: 0, hold: 0, wrongNow: null, rec: [], cur: { hits: 0, wrong: 0, wrongIds: [] } };
    this.phase = 'run';
    this.say(ch.task === 'tour'
      ? 'The scope is out of the tracheal tube, about 4 cm above the carina. Screen up = ANTERIOR, screen left = the patient\'s RIGHT. First stop: the right main bronchus.'
      : `Find <b>${this.tname(targets[0])}</b>. Screen up = anterior, screen left = the patient's right.`, 'info');
    this.refresh();
  },

  act(a) {
    switch (a) {
      case 'start': this.begin(); return;
      case 'newpt': this.newPatient(); this.reset(); return;
      case 'again': this.reset(); return;
      case 'menu':
        if (this.phase === 'run' && this.st.t > 5 && !window.confirm('Leave this run and go back to the bronchoscopy menu? This run will not be scored.')) return;
        document.body.classList.remove('panel-min'); this.onResize();
        this.reset(); this.say('Bronchoscopy menu: choose what to practise and the difficulty, then Start.', 'info'); return;
      case 'carina': this.scope = FOB.Scope.create(this.airway, this.scopeCfg); this.say('Scope pulled back into the trachea, above the carina.', 'info'); FX.click(); return;
      case 'skip': this.next(true); return;
      case 'finish': this.finish(); return;
      default: if (this.clin()) BR.Clin.act(a);
    }
  },

  tname(id) { return BR.Tree.get(id).name; },
  clin() { return !!BR.Clin && BR.Clin.has(this.choice.task); },
  // The bronchus to head for now (null = none / not to be shown).
  curTarget() {
    if (this.phase !== 'run' && this.phase !== 'done') return null;
    if (this.clin()) return BR.Clin.st ? BR.Clin.target() : null;
    const st = this.st; return st.targets ? st.targets[Math.min(st.i, st.targets.length - 1)] : null;
  },

  // ==== Frame ============================================================================================
  frame(dt) {
    if (FOB.Docs && FOB.Docs.visible) dt = 0;
    const sc = this.scope, st = this.st;
    if (sc) {
      const k = FOB.Input.getCommand(), p = this.padHeld;
      const cmd = {
        flex: Math.max(-1, Math.min(1, k.flex + (p.up ? 1 : 0) - (p.dn ? 1 : 0))),
        rotate: Math.max(-1, Math.min(1, k.rotate + (p.rr ? 1 : 0) - (p.rl ? 1 : 0))),
        advance: Math.max(-1, Math.min(1, k.advance + (p.adv ? 1 : 0) - (p.wd ? 1 : 0))),
      };
      sc.update(dt, cmd);
      sc.applyToCamera(this.camera);
      FOB.Labels.update(dt, this.camera);
      if (this.phase === 'run') { if (this.clin()) BR.Clin.update(dt, k.suction || !!p.suc); else this.track(dt); }
      this.hud();
      FOB.ScopeView.render(this.scene, this.camera);
    }
    this.el.noview.hidden = this.phase !== 'setup' && this.phase !== 'done';
    this.tick = (this.tick || 0) + dt;
    if (this.tick > 0.25) { this.tick = 0; this.status(); this.drawMap(); }
  },

  // Where is the tip? → { id of the bronchus ('TR' = trachea), mm along it }.
  where() {
    const q = this.airway.query(this.scope.tip);
    const br = q.branch;
    return { id: br.isMain ? 'TR' : br.spec.id, s: q.sAlong, br };
  },

  track(dt) {
    const st = this.st, sc = this.scope, cur = st.cur;
    st.t += dt; st.tT += dt;
    const hitWall = sc.wallContact && sc.contactWith === 'wall' && sc.pressure > 0.3;
    if (hitWall && !st.wasHit) { st.hits++; cur.hits++; }
    st.wasHit = hitWall;
    const w = this.where(), target = st.targets[st.i];
    this.here = w;
    // Reached: in the target bronchus (a few mm in) or anywhere below it.
    const path = BR.Tree.path(w.id);
    const inside = path.includes(target) && (w.id !== target || w.s > this.REACH);
    st.hold = inside ? st.hold + dt : 0;
    if (st.hold > this.HOLD) { this.next(false); return; }
    // A wrong segment entered (counted once per entry).
    const n = w.id !== 'TR' ? BR.Tree.get(w.id) : null;
    if (n && n.seg && !path.includes(target) && w.s > this.REACH) {
      if (st.wrongNow !== w.id) {
        st.wrongNow = w.id;
        if (this.choice.task === 'find') { cur.wrong++; cur.wrongIds.push(w.id); FX.wrong(); }
        this.say(`This is <b>${n.name}</b> — not ${this.choice.task === 'find' ? 'the target' : 'this stop'}. Withdraw and try again.`, 'warn');
      }
    } else if (!n || !n.seg) st.wrongNow = null;
  },

  // Target reached (or skipped): record it, go to the next one or finish.
  next(skipped) {
    const st = this.st, id = st.targets[st.i], cur = st.cur;
    st.rec.push({ id, t: st.tT, hits: cur.hits, wrong: cur.wrong, skipped });
    FX[skipped ? 'click' : 'success']();
    const tour = this.choice.task === 'tour';
    st.i++; st.tT = 0; st.hold = 0; st.cur = { hits: 0, wrong: 0, wrongIds: [] };
    if (st.i >= st.targets.length) { this.finish(); return; }
    const nxt = st.targets[st.i];
    if (tour) this.say(`${skipped ? '' : `✔ <b>${BR.Tree.short(id)}</b>. `}${BR.Tree.NOTES[id] || ''}<br><b>Next stop:</b> ${this.tname(nxt)}.`, 'ok', 14000);
    else this.say(skipped ? `Skipped. Next: <b>${this.tname(nxt)}</b>.` : `✔ ${this.tname(id)} in ${Math.round(st.rec[st.rec.length - 1].t)} s. Next: <b>${this.tname(nxt)}</b>.`, skipped ? 'warn' : 'ok', 9000);
    this.refresh();
  },

  // Score of one segment (0–100).
  segScore(r) {
    if (r.skipped) return 0;
    return Math.max(0, Math.round(100 - Math.max(0, r.t - this.PAR) * 1.5 - r.hits * 4 - r.wrong * 12));
  },

  finish() {
    const st = this.st, ch = this.choice, e = this.el;
    if (this.phase !== 'run') return;
    this.phase = 'done';
    if (this.clin()) {
      const r = BR.Clin.finish(), name = this.TASKS.find((k) => k.id === ch.task).name;
      e.result.innerHTML = `<div class="d-head${r.total < 60 ? ' bad' : ''}">${name}: ${r.total} / 100</div>${r.html}`;
      let best = {};
      try { best = JSON.parse(localStorage.getItem('fobBronchBest') || '{}'); } catch (err) { /* ignore */ }
      const key = `${ch.task}-${ch.level}`;
      if (best[key] === undefined || r.total > best[key]) { best[key] = r.total; try { localStorage.setItem('fobBronchBest', JSON.stringify(best)); } catch (err) { /* ignore */ } }
      FX[r.total >= 60 ? 'success' : 'wrong']();
      e.result.hidden = false; this.refresh(); return;
    }
    // Targets not reached when Finish was pressed count as skipped.
    while (st.rec.length < st.targets.length) st.rec.push({ id: st.targets[st.rec.length], t: 0, hits: 0, wrong: 0, skipped: true });
    if (ch.task === 'tour') {
      const done = st.rec.filter((r) => !r.skipped).length;
      e.result.innerHTML = `<div class="d-head">${done === st.rec.length ? 'Tour complete ✔' : `Tour: ${done} of ${st.rec.length} stops`}</div>`
        + `<p>${Math.round(st.t)} s · ${st.hits} bump${st.hits === 1 ? '' : 's'} into the wall.</p>`
        + '<p class="c-muted">Next: try <b>Find the segment</b>, then the same in <b>Real-life</b> (no labels, no position on the map, every tree a little different).</p>';
    } else {
      const rows = st.rec.map((r) => {
        const sc = this.segScore(r);
        const why = r.skipped ? 'skipped' : `${Math.round(r.t)} s${r.wrong ? ` · ${r.wrong} wrong segment${r.wrong > 1 ? 's' : ''}` : ''}${r.hits ? ` · ${r.hits} bump${r.hits > 1 ? 's' : ''}` : ''}`;
        const nm = BR.Tree.get(r.id).name.split(' ');
        return `<tr><td><b>${nm[0]}</b> ${nm.slice(1).join(' ')}<br><span class="c-muted">${why}</span></td><td${sc < 50 ? ' class="neg"' : ''}>${sc}</td></tr>`;
      }).join('');
      const total = Math.round(st.rec.reduce((a, r) => a + this.segScore(r), 0) / st.rec.length);
      e.result.innerHTML = `<div class="d-head${total < 60 ? ' bad' : ''}">Score ${total} / 100</div>`
        + `<p class="c-muted">${ch.level === 'real' ? 'Real-life' : 'Learning'} · ${Math.round(st.t)} s in all. Each segment: 100, minus time over ${this.PAR} s, wrong segments (−12 each) and bumps (−4 each).</p>`
        + `<table>${rows}</table>`
        + (total >= 85 ? '<p>Fast and clean — your mental map of the tree is good.</p>'
          : '<ul><li>Before each move, say where the opening should be: anterior = screen up, patient\'s right = screen left.</li><li>Keep the rotation near 0° until you are in the right lobe; rotate to line up the last opening.</li><li>Lost? Withdraw to the last carina you recognise and start again from there.</li></ul>');
      let best = {};
      try { best = JSON.parse(localStorage.getItem('fobBronchBest') || '{}'); } catch (err) { /* ignore */ }
      const key = `find-${ch.level}`;
      if (best[key] === undefined || total > best[key]) { best[key] = total; try { localStorage.setItem('fobBronchBest', JSON.stringify(best)); } catch (err) { /* ignore */ } }
      FX[total >= 60 ? 'success' : 'wrong']();
    }
    e.result.hidden = false;
    this.refresh();
  },

  // ==== Readouts =========================================================================================
  hud() {
    const sc = this.scope, f = Math.round(sc.flexDeg), r = Math.round(sc.rotDeg);
    const w = this.here || this.where();
    const hide = this.phase === 'run' && (this.choice.level === 'real' || (this.choice.task === 'lost' && !BR.Clin.answered()));
    const where = hide ? '' : `${w.id === 'TR' ? 'Trachea' : this.tname(w.id)}<br>`;
    this.el.hud.innerHTML = `<b>Scope</b><br>${where}`
      + `Tip ${f === 0 ? 'neutral' : Math.abs(f) + '° ' + (f > 0 ? 'up' : 'down')} · rotation ${r === 0 ? '0°' : Math.abs(r) + '° ' + (r > 0 ? 'cw' : 'acw')}`
      + (this.phase === 'run' && this.st.hold > 0 && !this.clin() ? '<br><b style="color:#9fe39f">In the target — hold…</b>' : '');
  },

  // Learning: which way next — "enter X, opening at N o'clock", or "withdraw to X".
  hint() {
    if (this.phase !== 'run' || this.choice.level !== 'learn' || !this.scope) return '';
    if (this.choice.task === 'lost') return '';
    const w = this.here || this.where(), target = this.curTarget();
    if (!target) return '';
    const tp = BR.Tree.path(target), cp = BR.Tree.path(w.id);
    if (cp.includes(target)) {
      if (this.choice.task === 'bal') return BR.Clin.wedged() ? 'Wedged — instil, then aspirate.' : 'You are in it — advance gently until the tip closes the segment off (wedged).';
      if (this.choice.task === 'plug') return 'The plug is here — bring the tip close and suction in short bursts.';
      return 'You are there — go a few mm in and hold.';
    }
    if (tp.includes(w.id)) {
      const nextId = tp[tp.indexOf(w.id) + 1];
      const br = this.airway.branches.find((b) => b.spec && b.spec.id === nextId);
      return `Next: <b>${BR.Tree.short(nextId)}</b> — ${this.clock(br)}`;
    }
    // Wrong branch: back to the last bronchus both paths share.
    let k = 0; while (k < tp.length && tp[k] === cp[k]) k++;
    const back = tp[k - 1];
    return `Wrong branch — withdraw to the <b>${back === 'TR' ? 'trachea' : BR.Tree.short(back)}</b>.`;
  },

  // Where the opening of branch br is on the screen, as a clock hour (12 = top of the screen).
  clock(br) {
    if (!br) return '';
    const sc = this.scope;
    let j = 0; while (j < br.s.length - 1 && br.s[j] < 6) j++;
    const to = br.P[j].clone().sub(sc.tip);
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(sc.viewQuat);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(sc.viewQuat);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(sc.viewQuat);
    const ahead = to.dot(fwd), x = to.dot(right), y = to.dot(up);
    if (ahead < 0) return 'it is BEHIND the tip — withdraw a little.';
    if (Math.hypot(x, y) < ahead * 0.08) return 'straight ahead.';
    let h = Math.round(Math.atan2(x, y) / (Math.PI / 6)); if (h <= 0) h += 12;
    return `opening at <b>${h} o'clock</b> on the screen.`;
  },

  status() {
    const e = this.el, st = this.st;
    if (this.phase !== 'run') { e.status.innerHTML = ''; return; }
    if (this.clin()) { e.status.innerHTML = BR.Clin.status(); return; }
    const target = st.targets[st.i];
    e.status.innerHTML = `<div class="c-card"><b>${this.choice.task === 'tour' ? `Stop ${st.i + 1} of ${st.targets.length}` : `Segment ${st.i + 1} of 5`}:</b> ${this.tname(target)}`
      + `<br><span class="c-muted">${Math.round(st.tT)} s${this.choice.task === 'find' ? ` · par ${this.PAR} s` : ''} · bumps ${st.cur.hits}${this.choice.task === 'find' ? ` · wrong ${st.cur.wrong}` : ''}</span>`
      + (this.hint() ? `<br>${this.hint()}` : '') + '</div>';
  },

  say(text, kind, ms) {
    const m = this.el && this.el.msg;
    if (!m) return;
    clearTimeout(this.msgTimer);
    if (!text) { m.style.opacity = 0; return; }
    m.innerHTML = text; m.className = kind || '';
    m.style.opacity = 1;
    this.msgTimer = setTimeout(() => { m.style.opacity = 0; }, ms || 6500);
  },

  refresh() {
    const ch = this.choice, e = this.el;
    const mark = (el, v) => el.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.v === String(v)));
    mark(e.tasks, ch.task); mark(e.levels, ch.level);
    e.setup.classList.toggle('locked', this.phase !== 'setup');
    const task = this.TASKS.find((k) => k.id === ch.task);
    const real = ch.level === 'real';
    e.brief.innerHTML = `<b>Intubated adult${real ? ` (${this.pt.sex === 'F' ? 'woman' : 'man'})` : ''}</b> · scope down the tracheal tube`
      + `<p class="d-task">${task.name}: ${task.desc}</p>`
      + `<p class="c-muted">${real ? 'Real-life: every bronchial tree is a little different, no labels, and the map shows only the target.'
        : 'Learning: labels (L), your position on the map and a hint for the next opening.'}</p>`;
    // Steps
    const st = this.st;
    let s = [];
    if (this.phase === 'setup') s = ['<li>Choose what to practise and the difficulty</li>', '<li>Press Start</li>'];
    else if (this.clin()) s = BR.Clin.steps();
    else s = st.targets.map((id, i) => `<li class="${i < st.i ? 'done' : i === st.i && this.phase === 'run' ? 'now' : ''}">${ch.task === 'tour' ? BR.Tree.short(id) : BR.Tree.get(id).name}</li>`);
    e.steps.innerHTML = s.join('');
    e.mapBox.hidden = this.phase === 'setup' || (ch.task === 'lost' && this.phase === 'run' && !BR.Clin.answered());
    // Actions
    const B = (a, label, opt = {}) => `<button data-a="${a}"${opt.dis ? ' disabled' : ''}${opt.cls ? ` class="${opt.cls}"` : ''}>${label}</button>`;
    const row = (...b) => `<div class="b-row">${b.join('')}</div>`;
    if (this.phase === 'setup') e.actions.innerHTML = row(B('start', 'Start &#9654;', { cls: 'c-primary' }));
    else if (this.phase === 'run' && this.clin()) e.actions.innerHTML = BR.Clin.actions(B, row) + row(B('carina', '&#8617; Back above the carina', { dis: ch.task === 'lost' && !BR.Clin.answered() }), B('finish', 'Finish now'), B('menu', '&#9776; Menu'));
    else if (this.phase === 'run') e.actions.innerHTML = row(B('carina', '&#8617; Back above the carina'), B('skip', 'Skip this one')) + row(B('finish', 'Finish now'), B('menu', '&#9776; Menu'));
    else e.actions.innerHTML = row(B('again', '&#8634; Same tree again', { cls: 'c-primary' }), B('newpt', 'New patient')) + row(B('menu', '&#9776; Back to the menu'));
    e.noview.innerHTML = this.phase === 'setup'
      ? '<div class="d-nv-ico">&#127795;</div>Choose what to practise, then press <b>Start &#9654;</b> in the panel.<br><small>You can already look around: the scope is in the trachea.</small>'
      : '';
    e.noview.hidden = this.phase !== 'setup';
    this.status();
    this.drawMap();
  },

  // ==== Front-view map of the tree (patient's right on the LEFT, like the scope screen) =====================
  drawMap() {
    const cv = this.el.map; if (!cv || this.el.mapBox.hidden) return;
    const g = cv.getContext('2d'), W = cv.width, H = cv.height;
    g.clearRect(0, 0, W, H);
    const st = this.st, run = this.phase === 'run' || this.phase === 'done';
    const real = this.choice.level === 'real', ch = this.choice;
    // Real-life mucus plug: the map must not give the lobe away (read the X-ray).
    const target = run && !(ch.task === 'plug' && real && this.phase === 'run') ? this.curTarget() : null;
    const tPath = target && this.phase === 'run' ? BR.Tree.path(target) : [];
    const showHere = !real || this.phase === 'done' || (ch.task === 'lost' && BR.Clin.answered());
    const here = this.here && showHere ? BR.Tree.path(this.here.id) : [];
    const done = new Set((st.rec || []).filter((r) => !r.skipped).map((r) => r.id));
    const CAR = [140, 70];
    const end = (id) => (id === 'TR' ? CAR : BR.Tree.get(id).map);
    const line = (a, b, col, w) => { g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); };
    // trachea
    line([140, 8], CAR, here.length ? '#d9c26a' : '#56616b', 9);
    BR.Tree.all().forEach((n) => {
      const a = end(n.parent), b = n.map, w = n.seg ? 3 : n.parent === 'TR' ? 7 : 5;
      line(a, b, '#4a545d', w);
      if (tPath.includes(n.id)) line(a, b, '#5fbf6f', w);
      if (here.includes(n.id)) line(a, b, '#d9c26a', Math.max(2, w - 2));
    });
    g.font = '10px system-ui, sans-serif'; g.textAlign = 'center';
    BR.Tree.all().forEach((n) => {
      if (!n.seg) return;
      const [x, y] = n.map, isT = n.id === target && this.phase === 'run';
      g.fillStyle = isT ? '#7ee08d' : done.has(n.id) ? '#8fb0c8' : '#7d8992';
      g.beginPath(); g.arc(x, y, isT ? 5 : 3, 0, Math.PI * 2); g.fill();
      g.fillText(n.id.replace('LB12', 'LB1+2').replace('LB78', 'LB7+8'), x, y + (y < 60 ? -8 : 14));
    });
    // lobar names
    g.fillStyle = '#9aa3ab';
    [['RUL', 88, 76], ['RML', 92, 158], ['RLL', 120, 160], ['LUL', 214, 108], ['LLL', 176, 142]].forEach(([t, x, y]) => g.fillText(t, x, y));
    g.fillStyle = '#737d86'; g.textAlign = 'left'; g.fillText('patient\'s R', 4, H - 6); g.textAlign = 'right'; g.fillText('L', W - 4, H - 6);
    if (here.length) { const p = end(here[here.length - 1]); g.fillStyle = '#ffd84a'; g.beginPath(); g.arc(p[0], p[1], 6, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#000'; g.lineWidth = 1.5; g.stroke(); }
  },
};
