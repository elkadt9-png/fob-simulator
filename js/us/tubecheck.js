// tubecheck.js (us) — step U3: CONFIRM THE TUBE WITH ULTRASOUND — trachea or oesophagus?
//
// What the learner does:
//   1. Put the probe across the neck, low down (just above the sternal notch), so the picture shows the
//      trachea AND the oesophagus beside it (behind and to the patient's LEFT = right of the picture).
//   2. Press "Intubate": an assistant passes the tube (about 3 s) while you WATCH the picture.
//   3. Say where it went.
//
// What the picture shows (real-time ultrasound during intubation):
//   TRACHEA   — the trachea's air line flutters for a moment as the tube passes ("snowstorm");
//               nothing else changes. Only ONE air line.
//   OESOPHAGUS — beside the trachea a second bright curved air line appears, with a dirty shadow under it,
//               where the oesophagus was a small collapsed target before = "DOUBLE TRACT" sign → oesophageal.
// The tube goes to the oesophagus about 4 times in 10 (random), so you can't guess.
// Labels, X-ray and presets are off until you answer. Then: score, and X-ray to see the tube in 3D.

window.US = window.US || {};

US.TubeCheck = {
  STEPS: [
    { id: 'low', label: 'Probe across the neck, low (above the sternal notch)', hint: 'Transverse probe, slide down toward the feet: just above the sternal notch, below the thyroid gland.' },
    { id: 'trachea', label: 'Trachea in the picture (bright air line)', hint: 'Keep the trachea in the picture: the bright curved air line with rings over it.' },
    { id: 'oeso', label: 'Oesophagus in the picture (beside the trachea)', hint: 'Slide a little to the patient\'s LEFT (→): the oesophagus is the small round "target" behind and beside the trachea. Too deep to see? More depth (+).' },
  ],
  PASS_S: 3.2,             // seconds the tube takes to pass the probe level
  P_OESO: 0.4,             // chance the tube goes into the oesophagus

  active: false,           // the task is running (until answered)
  done: false,             // answered

  init(main) {
    this.main = main;
    const $ = (id) => document.getElementById(id);
    $('u-t-go').onclick = () => this.intubate();
    $('u-t-replay').onclick = () => this.intubate(true);
    $('u-t-tr').onclick = () => this.answer('trachea');
    $('u-t-oe').onclick = () => this.answer('oeso');
    $('u-t-again').onclick = () => this.reset();
    $('u-t-show').onclick = () => { const m = this.main; m.state.xray = true; m.state.labels = true; m.applyLook(); m.dirty = true; };
    // 3D tube (seen with X-ray after the answer): a pale blue cylinder down the trachea or the oesophagus.
    // Drawn on top of everything (so it shows behind the trachea too), and only with X-ray on (main.applyLook).
    this.mesh = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 1, 20, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x2fa8ff, transparent: true, opacity: 0.9, depthTest: false, side: THREE.DoubleSide }));
    this.mesh.renderOrder = 25;
    this.mesh.visible = false; main.scene.add(this.mesh);
    this.showMesh = false;
  },

  locked() { return this.active && !this.done; },

  // New attempt: the tube is out, the probe starts in the middle of the neck, a new random answer.
  reset() {
    const m = this.main;
    this.active = true; this.done = false;
    this.where = Math.random() < this.P_OESO ? 'oeso' : 'trachea';
    this.got = new Set(); this.phase = 'setup';      // setup → passing → ask → done
    this.passes = 0; this.watched = false; this.t0 = performance.now();
    m.N.tube = null; m.eng.storm = null;
    this.showMesh = false;
    Object.assign(m.eng.probe, { x: 0, y: -20, rot: 0, tilt: 0 });
    m.eng.depth = m.N.tissue > 15 ? 55 : 40;     // obese neck: the oesophagus is ~5 cm deep
    m.applyLook(); m.dirty = true;
    this.paint();
  },

  stop() {
    this.active = false; this.done = false; this.phase = null;
    if (this.main.N) this.main.N.tube = null;
    if (this.main.eng) this.main.eng.storm = null;
    this.showMesh = false;
    this.mesh.visible = false;
  },

  // Is the current picture a good one for watching the tube go in?
  views() {
    const e = this.main.eng, p = e.probe, A = US.AT, n = e.countIds();
    const a = Math.abs(p.rot), trans = a < 20 || a > 160;
    return {
      low: trans && p.y < -32,
      trachea: trans && ((n[A.RING] || 0) + (n[A.ANNULAR] || 0) > 40) && (n[A.AIR] || 0) > 200,
      oeso: trans && p.y < -32 && ((n[A.OESO] || 0) + (n[A.OAIR] || 0) > 60),
    };
  },

  // After every new picture.
  update() {
    if (!this.active || this.done) return;
    const v = this.views();
    if (this.phase === 'setup') {
      for (const s of this.STEPS) if (v[s.id] && !this.got.has(s.id)) { this.got.add(s.id); FX.tick(); }
      // A step can be lost again by moving away: the button only works with all three on screen now.
      this.now = v;
      this.paint();
    } else if (this.phase === 'passing') {
      // Watching = the oesophagus AND the trachea stayed in the picture while the tube went past the probe.
      if (this.tipNearProbe() && v.trachea && v.oeso) this.watched = true;
    }
  },

  tipNearProbe() { const N = this.main.N; return N.tube && Math.abs(N.tube.tipY - this.main.eng.probe.y) < 20; },

  // "Intubate": the tube goes down from the larynx past the probe in PASS_S seconds.
  intubate(replay = false) {
    if (this.phase !== 'setup' && !(replay && this.phase === 'ask')) return;
    const N = this.main.N;
    this.passes++;
    this.phase = 'passing';
    this.passT = 0;
    this.yStart = CRIC.A.cricoidBottom + 4; this.yEnd = this.main.eng.probe.y - 35;
    N.tube = { where: this.where, tipY: this.yStart };
    this.paint();
  },

  // Every frame (main.js): move the tube tip; the snowstorm while it slides past the probe in the trachea.
  tick(dt) {
    if (this.phase !== 'passing') return;
    const m = this.main, N = m.N;
    this.passT += dt;
    const k = Math.min(1, this.passT / this.PASS_S);
    N.tube.tipY = this.yStart + (this.yEnd - this.yStart) * k;
    const near = Math.max(0, 1 - Math.abs(N.tube.tipY - m.eng.probe.y) / 14);
    m.eng.storm = this.where === 'trachea' && near > 0 ? { id: US.AT.AIR, amount: 0.9 * near } : null;
    if (this.where === 'oeso' && near > 0.5 && FX.throttle('tubeoeso', 900)) FX.buzz(40);
    m.dirty = true;
    if (k >= 1) {
      m.eng.storm = null;
      this.phase = 'ask';
      this.paint();
    }
  },

  answer(said) {
    if (this.phase !== 'ask') return;
    this.done = true; this.phase = 'done';
    const m = this.main, right = said === this.where;
    const secs = (performance.now() - this.t0) / 1000;
    // Score (100): right answer 60, set-up 10 per step at the moment of intubation, watched the pass 10.
    let score = 0;
    const lines = [];
    if (right) { score += 60; lines.push(`✔ Correct: the tube is in the ${this.where === 'trachea' ? 'trachea' : 'OESOPHAGUS'}`); }
    else lines.push(`✘ Wrong: the tube is in the ${this.where === 'trachea' ? 'trachea' : 'OESOPHAGUS'} <b>(−60)</b>`);
    const nGot = this.STEPS.filter((s) => this.setAtGo && this.setAtGo[s.id]).length;
    score += nGot * 10;
    lines.push(`${nGot === 3 ? '✔' : '✘'} Probe set up before intubation: ${nGot} of 3 (${nGot * 10}/30)`);
    if (this.watched) { score += 10; lines.push('✔ Trachea and oesophagus watched as the tube went past (10/10)'); }
    else lines.push('✘ The trachea and oesophagus were not both on screen as the tube passed (0/10)');
    if (this.passes > 1) { score -= 10 * (this.passes - 1); lines.push(`• Watched again ${this.passes - 1}× (−${10 * (this.passes - 1)}) — in real life you see it once`); }
    score = Math.max(0, score);
    lines.push(this.where === 'oeso'
      ? '<b>Double tract sign:</b> a second bright curved air line with a dirty shadow appeared beside the trachea — the oesophagus opened around the tube. Take the tube out, oxygenate, try again.'
      : '<b>Trachea:</b> the air line fluttered as the tube passed ("snowstorm") and no second air line appeared. Confirm with <b>capnography</b> (the standard) and bilateral lung sliding.');
    if (right) FX.success(); else FX.fail();
    const best = this.saveBest(score);
    const $ = (id) => document.getElementById(id);
    $('u-t-result').hidden = false;
    $('u-t-result').className = 'u-card ' + (right ? 'good' : 'bad');
    $('u-t-res-title').textContent = `${right ? '✔ Right' : '✘ Wrong'} — ${score}/100 · ${Math.round(secs)} s`;
    $('u-t-res-text').innerHTML = lines.join('<br>') + (best ? `<br><span class="u-muted">${best}</span>` : '');
    // Show the tube in 3D (with X-ray).
    this.placeMesh();
    this.paint();
    $('u-t-result').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    m.applyLook(); m.dirty = true;
  },

  placeMesh() {
    const N = this.main.N, A = CRIC.A, top = A.cricoidBottom + 6, bot = N.tube ? N.tube.tipY : A.neckBottom;
    const oe = this.where === 'oeso';
    this.mesh.scale.set(1, top - bot, 1);
    this.mesh.position.set(oe ? 11 : 0, (top + bot) / 2, oe ? -26 : A.airwayZ);
    this.showMesh = true;
  },

  saveBest(score) {
    const key = 'tube-' + this.main.state.neck;
    try {
      const all = JSON.parse(localStorage.getItem('usBest') || '{}');
      const before = all[key];
      if (before == null || score > before) { all[key] = score; localStorage.setItem('usBest', JSON.stringify(all)); return before == null ? '' : '⭐ New personal best!'; }
      return `Your best: ${before}/100`;
    } catch (e) { return ''; }
  },

  paint() {
    const $ = (id) => document.getElementById(id), ph = this.phase, now = this.now || {};
    const ready = ph === 'setup' && this.STEPS.every((s) => now[s.id]);
    $('u-t-steps').innerHTML = this.STEPS.map((s) => `<li class="${now[s.id] || (ph !== 'setup' && this.setAtGo && this.setAtGo[s.id]) ? 'done' : ''}">${s.label}</li>`).join('');
    const next = this.STEPS.find((s) => !now[s.id]);
    $('u-t-hint').innerHTML = ph === 'setup' ? (ready ? 'Ready. Keep the probe still and press <b>Intubate</b>: watch the trachea AND the oesophagus.' : next.hint)
      : ph === 'passing' ? '&#9654; The tube is going in… <b>watch the picture</b>.'
      : ph === 'ask' ? '<b>Where did the tube go?</b> One bright air line, or two?' : '';
    $('u-t-go').hidden = ph !== 'setup';
    $('u-t-go').disabled = !ready;
    if (ph === 'setup') this.setAtGo = { ...now };
    $('u-t-ask').hidden = ph !== 'ask';
    if (ph === 'ask') $('u-t-ask').scrollIntoView({ block: 'nearest', behavior: 'smooth' });   // small screens: bring the question into view
    if (ph !== 'done') $('u-t-result').hidden = true;
  },
};
