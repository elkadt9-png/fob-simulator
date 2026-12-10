// main.js (blocks) — the airway nerve blocks page (R4b).
//
//   Three blocks for an awake intubation, each with its own steps, complications and score:
//     Glossopharyngeal (gp)  — drawn view into the mouth (mouth.js): injection at the base of the anterior
//                              pillar, or lidocaine pledgets. Numbs the PHARYNX (gag).
//     Superior laryngeal (sln) — 3D neck: feel the greater horn of the hyoid, needle onto it, walk off its lower
//                              border through the thyrohyoid membrane (give), aspirate, inject; both sides.
//                              Numbs the LARYNX above the cords.
//     Transtracheal (tt)     — 3D neck: needle (or cannula) through the cricothyroid membrane (pop), aspirate
//                              air, inject 4 mL of 4 % — the patient coughs and spreads it. Numbs the CORDS
//                              and TRACHEA.
//   Every injection: aspirate first (air / blood / nothing tells you where you are).
//   Results are saved (localStorage "fobBlocks") — the preparation screen of an awake case can use them.
//
// Keys: ↑ / ↓ advance / withdraw the needle (0.5 mm), Shift + arrows redirect 1 mm, A aspirate, I inject,
// O needle out, X X-ray (see-through skin; in the mouth view it marks the targets).
// ASSUMPTIONS (doses, depths, scoring): see CLAUDE.md R4b.

window.BLK = window.BLK || {};

BLK.Main = {
  VIEWS: {
    front:   { pos: [0, 24, 300],   look: [0, 18, 0] },
    oblique: { pos: [175, 60, 235], look: [0, 22, -10] },
    side:    { pos: [300, 24, -10], look: [0, 18, -10] },
  },
  MAX_MG: 630,               // 9 mg/kg × 70 kg (adults only on this page)
  DOSE: { gp: 40, sln: 40, tt: 160 },   // mg per injection (2 mL 2 %, 2 mL 2 %, 4 mL 4 %)
  INFO: {
    gp: { name: 'Glossopharyngeal', what: 'pharynx', brief: '<b>Glossopharyngeal nerve block</b><p>Numbs the back of the tongue, the tonsillar area and the pharynx: abolishes the GAG reflex. '
      + 'The tongue was sprayed so the blade is tolerated. Anterior approach: 2 mL of 2 % lidocaine 2–5 mm under the mucosa at the BASE of each anterior tonsillar pillar. '
      + 'The internal carotid artery is about 1 cm away — always aspirate. Or: lidocaine-soaked pledgets held there for 5 minutes.</p>' },
    sln: { name: 'Superior laryngeal', what: 'larynx', brief: '<b>Superior laryngeal nerve block</b><p>Its internal branch carries sensation from the base of the tongue, epiglottis and larynx down to the cords. '
      + 'Feel the greater horn of the hyoid (displace it toward the side you block), needle onto it, walk off its LOWER border and through the thyrohyoid membrane (a give), '
      + 'aspirate, inject 2 mL of 2 % lidocaine. Both sides. Too deep = air (you are in the airway). Not over infection or a tumour at the site.</p>' },
    tt: { name: 'Transtracheal', what: 'cords and trachea', brief: '<b>Transtracheal (cricothyroid) injection</b><p>Numbs the cords and trachea (the recurrent laryngeal nerve area). '
      + 'Midline, through the cricothyroid membrane (lower half — the cricothyroid artery runs across the top): a POP, then aspirate — AIR must bubble freely. '
      + 'Inject 4 mL of 4 % lidocaine at end-expiration: the patient coughs and spreads it up and down. A cannula (needle out, catheter left in) is safer during the cough.</p>' },
  },

  start() {
    document.getElementById('loading').style.display = 'none';
    const app = document.getElementById('app');
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(window.innerWidth, window.innerHeight);
    app.appendChild(renderer.domElement);
    this.renderer = renderer;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x101418);
    this.scene = scene;
    this.camera = new THREE.PerspectiveCamera(32, window.innerWidth / window.innerHeight, 5, 2000);
    scene.add(new THREE.HemisphereLight(0xfff4ea, 0x2a2f36, 1.1));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(-80, 160, 220); scene.add(sun);
    const rim = new THREE.DirectionalLight(0x9fc4ff, 0.5); rim.position.set(200, -50, -100); scene.add(rim);

    // Finger ring and the needle (shaft + hub + syringe), pointing straight back (−z) from the skin.
    this.finger = new THREE.Mesh(new THREE.RingGeometry(4, 6.2, 32), new THREE.MeshBasicMaterial({ color: 0x9fe39f, transparent: true, opacity: 0.85, depthTest: false }));
    this.finger.renderOrder = 20; this.finger.visible = false; scene.add(this.finger);
    this.needleMesh = this.buildNeedle(); scene.add(this.needleMesh);

    this.ray = new THREE.Raycaster();
    this.state = { neck: 'male', xray: false, view: 'front', block: 'sln' };
    try { Object.assign(this.state, JSON.parse(localStorage.getItem('blkPrefs') || '{}')); } catch (e) { /* ignore */ }
    this.shake = 0;
    this.newBlocks();
    this.ui();
    BLK.Mouth.init(this);
    this.loadNeck(this.state.neck);
    this.setView(this.state.view, true);
    this.setBlock(this.state.block);
    window.addEventListener('resize', () => {
      renderer.setSize(window.innerWidth, window.innerHeight);
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
    });
    renderer.setAnimationLoop(() => this.frame());
  },

  // Fresh state for every block.
  newBlocks(only) {
    const ev = () => ({ noAsp: 0, ivInj: 0, bloodAsp: 0, hard: 0, airwayInj: 0, scratch: 0, backWall: 0, gags: 0, carotid: false });
    const side = () => ({ q: 0, mg: 0, pledget: null });
    const fresh = {
      gp: { tech: 'inject', sides: { right: side(), left: side() }, mg: 0, ev: ev(), finished: false },
      sln: { sides: { right: side(), left: side() }, mg: 0, ev: ev(), finished: false, felt: false, bone: false, give: false, aspOk: false },
      tt: { tech: 'cannula', q: 0, mg: 0, ev: ev(), finished: false, felt: false, midline: false, pop: false, air: false, catheter: false },
    };
    if (!this.blocks) this.blocks = fresh;
    else if (only) this.blocks[only] = fresh[only];
    else this.blocks = fresh;
  },

  buildNeedle() {
    const g = new THREE.Group();
    const steel = new THREE.MeshStandardMaterial({ color: 0xdfe6ec, metalness: 0.8, roughness: 0.25 });
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 45, 10), steel);
    shaft.rotation.x = Math.PI / 2; shaft.position.z = 22.5; g.add(shaft);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 1.1, 6, 14), new THREE.MeshStandardMaterial({ color: 0x5b8bd8 }));
    hub.rotation.x = Math.PI / 2; hub.position.z = 48; g.add(hub);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(5, 5, 50, 20), new THREE.MeshStandardMaterial({ color: 0xe6f0f6, transparent: true, opacity: 0.45 }));
    barrel.rotation.x = Math.PI / 2; barrel.position.z = 76; g.add(barrel);
    const fluid = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.4, 30, 16), new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 }));
    fluid.rotation.x = Math.PI / 2; fluid.position.z = 68; g.add(fluid);
    this.syringeFluid = fluid;
    // The cannula (catheter) — pink, shown once the needle is out and the catheter stays in.
    const cath = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 30, 10), new THREE.MeshStandardMaterial({ color: 0xf08ab0 }));
    cath.rotation.x = Math.PI / 2; cath.position.z = 15; cath.visible = false; g.add(cath);
    this.cathMesh = cath; this.shaftMesh = shaft;
    g.visible = false;
    return g;
  },

  // ---- Page controls ----
  ui() {
    document.querySelectorAll('#b-views button').forEach((b) => b.addEventListener('click', () => this.setView(b.dataset.view)));
    document.getElementById('b-xray').addEventListener('click', () => this.toggleXray());
    document.getElementById('c-panel-toggle').addEventListener('click', () => { document.body.classList.toggle('panel-min'); BLK.Mouth.visible && BLK.Mouth.draw(); });
    document.querySelectorAll('#b-tabs button').forEach((b) => b.addEventListener('click', () => this.setBlock(b.dataset.block)));
    const necks = document.getElementById('b-necks');
    necks.innerHTML = Object.keys(CRIC.NECKS).map((id) => `<button data-neck="${id}">${{ male: 'Male', female: 'Female', obese: 'Obese' }[id] || id}</button>`).join('');
    necks.addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) { this.loadNeck(b.dataset.neck); this.restartBlock(); } });
    document.getElementById('b-equip').addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const B = this.blocks[this.state.block];
      if (B.mg > 0 || this.needle) { this.say('Finish or restart this block before changing the technique.', 'info'); return; }
      B.tech = b.dataset.tech; this.refresh(); BLK.Mouth.visible && BLK.Mouth.draw();
    });
    document.getElementById('b-again').addEventListener('click', () => this.restartBlock());
    document.getElementById('b-use').addEventListener('click', () => this.save());

    // Needle buttons (advance / withdraw repeat while held).
    const hold = (id, fn) => {
      const el = document.getElementById(id); let t = null;
      const stop = () => { clearInterval(t); t = null; };
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); fn(); stop(); t = setInterval(fn, 90); });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => el.addEventListener(ev, stop));
    };
    hold('b-adv', () => this.act('move', 0.5));
    hold('b-back', () => this.act('move', -0.5));
    document.getElementById('b-asp').addEventListener('click', () => this.act('aspirate'));
    document.getElementById('b-inj').addEventListener('click', () => this.act('inject'));
    document.getElementById('b-out').addEventListener('click', () => this.act('out'));
    document.getElementById('b-extra').addEventListener('click', () => this.act('extra'));
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.code;
      if (e.shiftKey && k.startsWith('Arrow')) { e.preventDefault(); this.redirect({ ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[k]); return; }
      if (k === 'ArrowUp') { e.preventDefault(); this.act('move', 0.5); }
      else if (k === 'ArrowDown') { e.preventDefault(); this.act('move', -0.5); }
      else if (e.repeat) return;
      else if (k === 'KeyA') this.act('aspirate');
      else if (k === 'KeyI') this.act('inject');
      else if (k === 'KeyO') this.act('out');
      else if (k === 'KeyX') this.toggleXray();
    });

    // Pointer on the 3D neck: feel, then click to put the needle in.
    const cv = this.renderer.domElement;
    cv.addEventListener('pointermove', (e) => this.pointer(e, false));
    cv.addEventListener('pointerdown', (e) => this.pointer(e, true));
    cv.addEventListener('pointerleave', () => { this.finger.visible = false; });
  },

  toggleXray() {
    this.state.xray = !this.state.xray;
    this.applyLook();
    if (BLK.Mouth.visible) BLK.Mouth.draw();
    this.savePrefs();
  },

  savePrefs() {
    const { neck, xray, view, block } = this.state;
    try { localStorage.setItem('blkPrefs', JSON.stringify({ neck, xray, view, block })); } catch (e) { /* ignore */ }
  },

  loadNeck(id) {
    if (!CRIC.NECKS[id]) id = 'male';
    if (this.neck) this.neck.dispose();
    this.state.neck = id;
    this.N = { ...CRIC.NECKS[id], id };
    this.neck = CRIC.buildNeck(this.scene, this.N);
    this.applyLook();
    document.querySelectorAll('#b-necks button').forEach((b) => b.classList.toggle('on', b.dataset.neck === id));
    this.savePrefs();
  },

  applyLook() {
    if (!this.neck) return;
    const skin = this.neck.parts.skin.material;
    skin.opacity = this.state.xray ? 0.16 : 1;
    skin.depthWrite = !this.state.xray;
    document.getElementById('b-xray').classList.toggle('on', this.state.xray);
  },

  setView(name, instant) {
    if (!this.VIEWS[name]) name = 'front';
    this.state.view = name;
    const v = this.VIEWS[name];
    this.camTo = { pos: new THREE.Vector3(...v.pos), look: new THREE.Vector3(...v.look) };
    if (instant || !this.camAt) this.camAt = { pos: this.camTo.pos.clone(), look: this.camTo.look.clone() };
    document.querySelectorAll('#b-views button').forEach((b) => b.classList.toggle('on', b.dataset.view === name));
    this.savePrefs();
  },

  setBlock(id) {
    if (!this.INFO[id]) id = 'sln';
    this.needleOut(true);
    BLK.Mouth.needle = null;
    this.state.block = id;
    document.querySelectorAll('#b-tabs button').forEach((b) => b.classList.toggle('on', b.dataset.block === id));
    document.getElementById('b-brief').innerHTML = this.INFO[id].brief;
    const mouth = id === 'gp';
    BLK.Mouth.show(mouth);
    document.getElementById('b-views').style.display = mouth ? 'none' : '';
    document.getElementById('b-neckbox').hidden = mouth;
    document.getElementById('b-feel-label').textContent = mouth ? 'You see' : 'You feel';
    this.showFeel(null);
    this.setGauge(null);
    this.savePrefs();
    this.refresh();
  },

  restartBlock() {
    const id = this.state.block;
    this.needleOut(true);
    this.newBlocks(id);
    if (id === 'gp') BLK.Mouth.reset();
    document.getElementById('b-result').hidden = true;
    this.say(`${this.INFO[id].name} block: start again.`, 'info');
    this.refresh();
  },

  // ---- The needle in the neck (sln, tt) ----
  pointer(e, down) {
    if (this.state.block === 'gp') return;
    const r = this.renderer.domElement.getBoundingClientRect();
    const m = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.ray.setFromCamera(m, this.camera);
    const hit = this.ray.intersectObject(this.neck.parts.skin)[0];
    if (!hit) { this.finger.visible = false; return; }
    const { x, y } = hit.point;
    if (!this.needle) {
      this.finger.visible = true;
      this.finger.position.set(x, y, CRIC.skinZ(this.N, x, y) + 0.6);
      const f = BLK.feel(this.N, x, y);
      this.showFeel(f);
      const B = this.blocks[this.state.block];
      if (this.state.block === 'sln' && f.id === 'horn' && !B.felt) { B.felt = true; this.refresh(); }
      if (this.state.block === 'tt' && (f.id === 'ctm' || f.id === 'ctmDeep') && !B.felt) { B.felt = true; this.refresh(); }
    }
    if (down && e.button === 0) {
      if (this.needle) { this.say('Take the needle out first (O) — or redirect with Shift + arrows.', 'info'); return; }
      const B = this.blocks[this.state.block];
      if (B.finished) { this.say('This block is finished — "Do this block again" to repeat it.', 'info'); return; }
      this.needle = { x, y, d: 0 };
      this.finger.visible = false;
      this.aspAt = null;
      this.lastTip = BLK.tip(this.N, x, y, 0);
      this.say('Needle on the skin — advance with ↑ (or hold ▼ Advance).', 'info');
      this.updateNeedle();
    }
  },

  act(what, arg) {
    if (this.state.block === 'gp') {
      const M = BLK.Mouth;
      if (what === 'move') M.move(arg); else if (what === 'aspirate') M.aspirate(); else if (what === 'inject') M.inject();
      else if (what === 'out') { if (M.needle) M.out(); } else if (what === 'extra') M.extra();
      return;
    }
    if (what === 'move') this.move(arg);
    else if (what === 'aspirate') this.aspirate();
    else if (what === 'inject') this.inject();
    else if (what === 'out') this.needleOut();
    else if (what === 'extra') this.extra();
  },

  move(dd) {
    const n = this.needle, B = this.blocks[this.state.block];
    if (!n) return;
    if (n.catheter && dd > 0) { this.say('The soft cannula stays where it is — do not push it further.', 'info'); return; }
    if (n.catheter) { this.needleOut(); return; }
    const prev = this.lastTip;
    let d = Math.max(0, n.d + dd);
    if (d <= 0) { this.needleOut(); return; }
    let t = BLK.tip(this.N, n.x, n.y, d);
    if (t.hard && d > t.stop) {        // bone / cartilage: the needle stops on it
      d = Math.max(0.5, t.stop); t = BLK.tip(this.N, n.x, n.y, d);
      if (!prev.hard) { B.ev.hard++; FX.bump && FX.bump(0.5); this.say(t.text, t.id === 'backWall' ? 'warn' : 'info'); if (t.id === 'backWall') B.ev.backWall++; if (t.id === 'hyoid' && this.state.block === 'sln') B.bone = true; }
    }
    n.d = d;
    this.aspAt = null;
    // The give of the thyrohyoid membrane / the pop through the cricothyroid membrane.
    if (t.id !== prev.id) {
      if (t.id === 'slnTarget' && prev.id !== 'slnTarget') { FX.pop && FX.pop(); this.say('A GIVE — through the thyrohyoid membrane.', 'ok'); if (this.state.block === 'sln') B.give = true; }
      else if (t.id === 'lumen' && prev.id === 'ctm') { FX.pop && FX.pop(); this.say('POP — loss of resistance.', 'ok'); if (this.state.block === 'tt') B.pop = true; }
      else if (t.zone === 'carotid' && prev.zone !== 'carotid') this.say('Deep and lateral — this is where the carotid is!', 'warn');
      else if (t.id === 'piriform') this.say('Through the mucosa — you are INSIDE the airway now (too deep for this block).', 'warn');
    }
    this.lastTip = t;
    this.updateNeedle();
  },

  // Redirect: move the needle 1 mm in the skin (walk off the hyoid, back to the midline…). The tip stays at
  // the same depth unless something hard is in the way.
  redirect(dir) {
    if (this.state.block === 'gp' || !this.needle || this.needle.catheter) return;
    const n = this.needle;
    n.x += dir[0]; n.y += dir[1];
    const t = BLK.tip(this.N, n.x, n.y, n.d);
    if (t.hard && n.d > t.stop) n.d = t.stop;
    const prev = this.lastTip;
    this.lastTip = BLK.tip(this.N, n.x, n.y, n.d);
    this.aspAt = null;
    if (prev.id === 'hyoid' && this.lastTip.id !== 'hyoid' && dir[1] < 0) this.say('Walked off the lower border of the hyoid — now advance 2–3 mm through the membrane.', 'ok');
    this.updateNeedle();
  },

  aspirate() {
    const n = this.needle, id = this.state.block, B = this.blocks[id];
    if (!n || n.d < 1) { this.say('Put the needle in first.', 'info'); return; }
    const t = this.lastTip, res = n.catheter ? 'air' : t.asp;
    this.aspAt = this.posKey();
    this.aspRes = res;
    FX.click && FX.click();
    if (res === 'bigblood') { B.ev.bloodAsp++; this.flash('blood'); this.say('BRIGHT RED, pulsatile blood — the CAROTID. Do NOT inject. Withdraw and come back medially.', 'warn'); }
    else if (res === 'blood') { B.ev.bloodAsp++; this.flash('blood'); this.say('Blood in the syringe — do NOT inject here. Withdraw slightly, redirect, aspirate again.', 'warn'); }
    else if (res === 'air') {
      this.flash('air');
      if (id === 'tt') { B.air = true; this.say(n.catheter ? 'Air through the cannula ✔ — still in the airway.' : 'AIR bubbles freely into the syringe ✔ — the tip is in the airway.', 'ok'); }
      else this.say('AIR — the needle is in the airway (too deep). Withdraw until aspiration is negative.', 'warn');
    } else {
      this.flash('none');
      if (id === 'tt') this.say('Nothing — no air: the tip is NOT in the airway. Do not inject.', 'info');
      else { this.say('Negative aspiration — no air, no blood.', 'ok'); if (t.zone === 'slnTarget') B.aspOk = true; }
    }
    this.refresh();
  },

  inject() {
    const n = this.needle, id = this.state.block, B = this.blocks[id];
    if (!n || n.d < 1) { this.say('Put the needle in first.', 'info'); return; }
    const t = this.lastTip;
    if (!n.catheter && t.hard) { this.say('It won’t go — very high resistance: the tip is in bone / cartilage. Withdraw 1 mm.', 'info'); return; }
    const asped = this.aspAt === this.posKey();
    if (!asped) { B.ev.noAsp++; this.say('You injected WITHOUT aspirating first!', 'warn'); }
    const dose = this.DOSE[id];
    if (id === 'sln') {
      const side = n.x < 0 ? 'right' : 'left', S = B.sides[side];
      S.mg += dose; B.mg += dose;
      if (t.zone === 'carotid') this.toxic(B, true);
      else if (t.zone === 'vessel') this.toxic(B, false);
      else if (t.zone === 'slnTarget') { S.q = Math.max(S.q, 0.95); this.later(`2 mL deep to the thyrohyoid membrane — ${side.toUpperCase()} superior laryngeal nerve blocked ✔`, 'ok'); }
      else if (t.zone === 'slnSuperficial') { S.q = Math.max(S.q, 0.5); this.later('Injected SUPERFICIAL to the membrane — the nerve may be missed (partial block).', 'info'); }
      else if (t.zone === 'airway') { B.ev.airwayInj++; S.q = Math.max(S.q, 0.3); FX.cough && FX.cough(); this.shake = 1; this.later('Into the airway: a violent COUGH. Only a topical effect — withdraw out of the airway.', 'warn'); }
      else this.later(`Injected into the ${t.name.toLowerCase()} — no useful block.`, 'warn');
      this.needleOut(true);
    } else {
      // Transtracheal.
      B.mg += dose;
      if (t.zone === 'carotid') this.toxic(B, true);
      else if (t.zone === 'vessel') this.toxic(B, false);
      else if (n.catheter || t.id === 'lumen') {
        B.q = 0.9;
        FX.cough && FX.cough(); this.shake = 1.2;
        if (!n.catheter) { B.ev.scratch++; this.later('The patient COUGHS hard with a sharp needle in the airway — the tip scratched the back wall. (A cannula, or withdrawing at once, avoids this.)', 'warn'); }
        else this.later('4 mL of 4 % — the patient coughs hard and sprays it up onto the cords and down the trachea ✔', 'ok');
      } else if (t.id === 'backWall') { B.ev.airwayInj++; this.later('Into the back wall (submucosal) — withdraw into the lumen first.', 'warn'); }
      else this.later('NOT in the airway — a paratracheal injection: no block.', 'warn');
      this.needleOut(true);
    }
    this.finishCheck(id);
  },

  // Transtracheal with a cannula: slide the catheter in, take the needle out.
  extra() {
    const n = this.needle, B = this.blocks.tt;
    if (this.state.block === 'sln') { this.redirect([0, -1]); return; }
    if (this.state.block !== 'tt' || !n || n.catheter) return;
    if (this.lastTip.id !== 'lumen' || this.aspAt !== this.posKey() || this.aspRes !== 'air') { this.say('First confirm the tip is in the airway: aspirate AIR.', 'info'); return; }
    n.catheter = true; B.catheter = true;
    this.aspAt = null;
    this.say('Cannula slid into the airway, needle removed — now aspirate again through the cannula, then inject.', 'ok');
    this.updateNeedle();
  },

  toxic(B, carotid) {
    B.ev.ivInj++; if (carotid) B.ev.carotid = true;
    FX.fail && FX.fail();
    this.later(carotid
      ? 'Into the CAROTID: straight to the brain — immediate SEIZURE. Stop, call for help, airway and oxygen, benzodiazepine, 20 % lipid emulsion.'
      : 'Into a vessel: tinnitus, metallic taste, perioral tingling — local anaesthetic toxicity. Stop injecting, oxygen, watch for seizures and arrhythmias.', 'warn');
  },

  needleOut(quiet) {
    if (this.needle && !quiet) this.say('Needle out.', 'info');
    this.needle = null;
    this.aspAt = null;
    this.needleMesh.visible = false;
    this.setGauge(null);
    this.refresh();
  },

  posKey() { const n = this.needle; return n ? `${n.x.toFixed(1)},${n.y.toFixed(1)},${n.d.toFixed(1)},${!!n.catheter}` : null; },

  updateNeedle() {
    const n = this.needle;
    if (!n) return;
    const z0 = CRIC.skinZ(this.N, n.x, n.y);
    this.needleMesh.visible = true;
    this.needleMesh.position.set(n.x, n.y, z0 - n.d);
    this.shaftMesh.visible = !n.catheter;
    this.cathMesh.visible = !!n.catheter;
    this.setGauge(n.d, 40, this.lastTip);   // (obese neck: up to ~35 mm)
    this.refresh();
  },

  // ---- Feedback ----
  setGauge(d, max, tip) {
    const el = document.getElementById('b-gauge');
    if (d === null || d === undefined) { el.hidden = true; return; }
    el.hidden = false;
    document.getElementById('b-g-fill').style.height = `${Math.min(100, (d / max) * 100)}%`;
    document.getElementById('b-g-val').textContent = `${d.toFixed(1)} mm`;
    document.getElementById('b-g-tip').textContent = tip ? tip.name : '';
    el.className = tip && (tip.zone === 'slnTarget' || tip.zone === 'gpTarget' || tip.id === 'lumen') ? 'good' : '';
    if (tip) this.showFeel(tip);
  },

  flash(kind) {
    const f = this.syringeFluid.material;
    f.color.set(kind === 'blood' ? 0xc0141c : kind === 'air' ? 0xbfe8ff : 0xffffff);
    f.opacity = kind === 'blood' ? 0.85 : 0.5;
    const el = document.getElementById('b-gauge');
    el.classList.remove('air', 'blood'); if (kind !== 'none') el.classList.add(kind);
    clearTimeout(this.flashT);
    this.flashT = setTimeout(() => { f.color.set(0xffffff); f.opacity = 0.5; el.classList.remove('air', 'blood'); }, 2500);
  },

  showFeel(f) {
    const box = document.getElementById('b-feel');
    document.getElementById('b-feel-name').textContent = f ? f.name : '—';
    document.getElementById('b-feel-text').textContent = f ? f.text : (this.state.block === 'gp' ? 'Move the mouse over the mouth.' : 'Put your finger on the neck.');
    box.classList.toggle('ok', !!(f && (f.ok || f.zone === 'slnTarget' || f.zone === 'gpTarget' || f.id === 'lumen')));
  },

  say(text, kind = 'info') {
    const el = document.getElementById('b-msg');
    el.textContent = text; el.className = kind; el.style.opacity = 1;
    clearTimeout(this.sayT);
    this.sayT = setTimeout(() => { el.style.opacity = 0; }, kind === 'warn' ? 5000 : 3200);
  },
  // A message that should not be overwritten at once by "needle out".
  later(text, kind) { setTimeout(() => this.say(text, kind), 0); },

  // ---- Steps, completion, score ----
  steps() {
    const id = this.state.block, B = this.blocks[id];
    if (id === 'gp') {
      if (B.tech === 'pledget') return [
        ['Pledget at the base of the RIGHT anterior pillar', !!B.sides.right.pledget],
        ['Pledget at the base of the LEFT anterior pillar', !!B.sides.left.pledget],
        ['Hold them 5 minutes (button below)', !!B.waited]];
      return [
        ['Find the base of the anterior pillar (where it meets the tongue)', !!B.aspOkOnce || B.sides.right.q > 0 || B.sides.left.q > 0],
        ['2–5 mm under the mucosa, aspirate (carotid nearby!)', !!B.aspOkOnce],
        ['Inject 2 mL — RIGHT side', B.sides.right.q >= 0.9],
        ['Inject 2 mL — LEFT side', B.sides.left.q >= 0.9]];
    }
    if (id === 'sln') return [
      ['Feel the greater horn of the hyoid', B.felt],
      ['Needle onto the horn — bone contact', B.bone],
      ['Walk off its lower border, through the membrane (give)', B.give],
      ['Aspirate: no air, no blood', B.aspOk],
      ['Inject 2 mL — RIGHT side', B.sides.right.q >= 0.9],
      ['Inject 2 mL — LEFT side', B.sides.left.q >= 0.9]];
    const s = [
      ['Feel the cricothyroid membrane', B.felt],
      ['POP through the membrane, midline, lower half', B.pop],
      ['Aspirate: AIR bubbles freely', B.air]];
    if (B.tech === 'cannula') s.push(['Slide the cannula in, needle out', B.catheter]);
    s.push(['Inject 4 mL of 4 % — the patient coughs', B.q > 0]);
    return s;
  },

  finishCheck(id) {
    const B = this.blocks[id];
    const done = id === 'tt' ? B.mg > 0 && !this.needle
      : (B.sides.right.mg > 0 && B.sides.left.mg > 0) && (B.tech !== 'pledget' || B.waited);
    if (B.ev.carotid) B.finished = true;
    if (done) B.finished = true;
    this.refresh();
    if (B.finished) this.showResult(id);
    this.save(true);
  },

  score(id) {
    const B = this.blocks[id], E = B.ev, rows = [], tips = [];
    let pts = 100;
    const add = (n, label) => { if (n) { pts -= n; rows.push(`${label} −${n}`); } };
    add(Math.min(40, E.noAsp * 20), `Injected without aspirating (${E.noAsp}×)`);
    add(Math.min(80, E.ivInj * 40), `Intravascular injection (${E.ivInj}×)`);
    add(Math.min(9, E.bloodAsp * 3), `Blood on aspiration (${E.bloodAsp}×)`);
    add(Math.min(10, Math.max(0, E.hard - 3) * 2), `Bone / cartilage hits (${E.hard})`);
    add(Math.min(20, E.airwayInj * 10), `Injected into the airway / wall (${E.airwayInj}×)`);
    add(Math.min(20, E.scratch * 10), 'Sharp needle in the airway during the cough');
    add(Math.min(16, E.backWall * 8), `Hit the back wall of the airway (${E.backWall}×)`);
    add(Math.min(12, E.gags * 3), `Gags (${E.gags})`);
    let q;
    if (id === 'tt') q = B.q;
    else {
      q = (B.sides.right.q + B.sides.left.q) / 2;
      const full = B.tech === 'pledget' ? 0.7 : 0.9;   // well-placed pledgets = their full (lesser) effect, no penalty
      for (const s of ['right', 'left']) if (B.sides[s].q < full) add(B.sides[s].q >= 0.45 ? 8 : 15, `${s.toUpperCase()} side ${B.sides[s].q >= 0.45 ? 'partial' : 'not blocked'}`);
    }
    const total = this.totalMg();
    if (total > this.MAX_MG) add(25, `All blocks together ${total} mg — above ${this.MAX_MG} mg`);
    if (E.noAsp) tips.push('Aspirate before EVERY injection, and again after every redirection: blood = a vessel, air = the airway.');
    if (E.ivInj) tips.push(E.carotid ? 'Carotid injection: even 1–2 mL reaches the brain directly and causes an immediate seizure. Stay superficial (2–5 mm) and medial, aspirate first.'
      : 'An intravascular injection gives local anaesthetic toxicity (LAST): stop, oxygen, benzodiazepine for seizures, 20 % lipid emulsion for arrhythmias or arrest.');
    if (E.bloodAsp && !E.ivInj) tips.push('Blood on aspiration and you did not inject — correct. Withdraw, redirect slightly, aspirate again.');
    if (id === 'sln') {
      if (E.airwayInj) tips.push('Air on aspiration means you are through the mucosa into the airway: withdraw until aspiration is negative, then inject.');
      if (!B.bone) tips.push('Use the greater horn of the hyoid as a depth landmark: touch it, then walk off its lower border — the nerve is 2–3 mm deeper, just through the membrane.');
      tips.push('Contraindications: infection or tumour at the site, coagulopathy; and remember a blocked larynx cannot protect against aspiration.');
    } else if (id === 'tt') {
      if (E.backWall) tips.push('The back wall (cricoid lamina, oesophagus behind) is only about 2 cm behind the membrane: once air bubbles, stop advancing.');
      if (B.tech === 'needle') tips.push('A 20 G cannula (needle removed, catheter left) is safer than a needle when the patient coughs after the injection.');
      tips.push('Inject at end-expiration: the next breath in and the cough spread lidocaine onto the cords and down the trachea. Avoid in an unstable neck or where coughing is dangerous.');
    } else {
      if (E.gags) tips.push('Touching the back wall of the pharynx makes the patient gag — stay on the lateral floor, at the base of the pillar.');
      if (B.tech === 'pledget') tips.push('Pledgets avoid the needle (no carotid risk) but block less completely; many combine them with topical lidocaine.');
      tips.push('The glossopharyngeal block takes away the gag; it does not numb the larynx (that is the superior laryngeal nerve).');
    }
    return { pts: Math.max(0, pts), rows, tips, q };
  },

  showResult(id) {
    const s = this.score(id), el = document.getElementById('b-result');
    el.hidden = false;
    el.className = 'c-card ' + (s.pts >= 75 && s.q >= 0.8 ? 'good' : s.pts < 50 ? 'bad' : '');
    document.getElementById('b-res-title').textContent = `${this.INFO[id].name} block: ${s.pts}/100`;
    document.getElementById('b-res-text').innerHTML = `${this.INFO[id].what.charAt(0).toUpperCase() + this.INFO[id].what.slice(1)} numbness: ${Math.round(s.q * 100)} %`
      + (s.rows.length ? `<br><small>${s.rows.join('<br>')}</small>` : '<br><small>No points lost.</small>')
      + (s.tips.length ? `<br><br>${s.tips.map((t) => '• ' + t).join('<br>')}` : '');
    if (s.pts >= 75) FX.success && FX.success();
  },

  totalMg() { return this.blocks.gp.mg + this.blocks.sln.mg + this.blocks.tt.mg; },

  // What the blocks numb, for the FOB case (awake.js zones).
  zones() {
    const B = this.blocks, avg = (b) => (b.sides.right.q + b.sides.left.q) / 2;
    const ph = avg(B.gp), lx = avg(B.sln), tt = B.tt.q;
    return { pharynx: ph, larynx: lx, glottis: Math.min(1, 0.85 * tt / 0.9 + 0.3 * lx), trachea: 0.95 * tt / 0.9 };
  },

  save(quiet) {
    const z = this.zones(), mg = this.totalMg();
    const parts = [];
    for (const id of ['gp', 'sln', 'tt']) {
      const B = this.blocks[id];
      if (!B.mg) continue;
      const q = id === 'tt' ? B.q : (B.sides.right.q + B.sides.left.q) / 2;
      parts.push(`${this.INFO[id].name} ${Math.round(q * 100)} %`);
    }
    try {
      if (mg > 0) localStorage.setItem('fobBlocks', JSON.stringify({ t: Date.now(), zones: z, mg, text: parts.join(', ') }));
    } catch (e) { /* ignore */ }
    if (!quiet && !mg) { this.say('No block done yet.', 'info'); }
  },

  refresh() {
    const id = this.state.block, B = this.blocks[id];
    // Technique choice.
    const eq = document.getElementById('b-equip');
    const box = document.getElementById('b-equip-box');
    if (id === 'gp') eq.innerHTML = `<button data-tech="inject" class="${B.tech === 'inject' ? 'on' : ''}">Injection<small>25 G needle, 2 mL of 2 % each side</small></button>`
      + `<button data-tech="pledget" class="${B.tech === 'pledget' ? 'on' : ''}">Pledgets<small>soaked in 4 % lidocaine, held 5 min (Krause forceps)</small></button>`;
    else if (id === 'tt') eq.innerHTML = `<button data-tech="cannula" class="${B.tech === 'cannula' ? 'on' : ''}">20 G cannula<small>catheter stays in during the cough</small></button>`
      + `<button data-tech="needle" class="${B.tech === 'needle' ? 'on' : ''}">22 G needle<small>simple — but sharp when they cough</small></button>`;
    box.hidden = id === 'sln';
    // Steps.
    document.getElementById('b-steps').innerHTML = this.steps().map(([t, done]) => `<li class="${done ? 'done' : ''}">${t}</li>`).join('');
    if (!B.finished) document.getElementById('b-result').hidden = true;
    else if (document.getElementById('b-result').hidden) this.showResult(id);
    // Buttons.
    const needle = id === 'gp' ? BLK.Mouth.needle : this.needle;
    const pledget = id === 'gp' && B.tech === 'pledget';
    ['b-adv', 'b-back', 'b-asp', 'b-inj', 'b-out'].forEach((b) => { document.getElementById(b).disabled = !needle || pledget; });
    const ex = document.getElementById('b-extra');
    ex.hidden = true;
    if (pledget) { ex.hidden = false; ex.textContent = '⏱ Wait 5 minutes'; ex.disabled = B.waited || B.finished; }
    else if (id === 'tt' && B.tech === 'cannula' && needle && !needle.catheter) { ex.hidden = false; ex.textContent = 'Slide cannula, needle out'; ex.disabled = false; }
    else if (id === 'sln' && needle && this.lastTip && this.lastTip.id === 'hyoid') { ex.hidden = false; ex.textContent = '▼ Walk off (1 mm down)'; ex.disabled = false; }
    // Summary of all blocks.
    const lines = [];
    for (const k of ['gp', 'sln', 'tt']) {
      const b = this.blocks[k];
      const q = k === 'tt' ? b.q : (b.sides.right.q + b.sides.left.q) / 2;
      lines.push(`<b>${this.INFO[k].name}:</b> ${b.mg ? `${Math.round(q * 100)} % numb (${this.INFO[k].what}), ${b.mg} mg` : 'not done'}`);
    }
    const mg = this.totalMg();
    lines.push(`<b>Lidocaine:</b> ${mg} of ${this.MAX_MG} mg${mg > this.MAX_MG ? ' — ABOVE THE MAXIMUM' : ''} (topical and sprays will add to this)`);
    document.getElementById('b-summary').innerHTML = lines.join('<br>');
  },

  frame() {
    const k = 0.12;
    this.shake = Math.max(0, this.shake - 0.03);
    if (BLK.Mouth.visible) { if (this.shake > 0) BLK.Mouth.draw(); return; }
    this.camAt.pos.lerp(this.camTo.pos, k);
    this.camAt.look.lerp(this.camTo.look, k);
    const panelW = document.body.classList.contains('panel-min') ? 0 : Math.min(300, window.innerWidth * 0.34);
    const shift = (panelW / window.innerWidth) * 0.5;
    this.camera.position.copy(this.camAt.pos);
    if (this.shake > 0) this.camera.position.x += Math.sin(performance.now() / 25) * this.shake * 4;
    this.camera.lookAt(this.camAt.look);
    this.camera.setViewOffset(window.innerWidth, window.innerHeight, -shift * window.innerWidth, 0, window.innerWidth, window.innerHeight);
    const zoom = window.innerHeight / window.innerWidth > 0.75 ? 0.7 : 0.95;
    if (this.camera.zoom !== zoom) { this.camera.zoom = zoom; this.camera.updateProjectionMatrix(); }
    this.renderer.render(this.scene, this.camera);
  },
};
