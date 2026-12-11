// video.js — 8b-3: the VIDEO LARYNGEAL MASK (third device on the intubating-mask page, ilma.html).
// Generic device (no brand look): a second-generation laryngeal mask with an inflatable cuff, a small CAMERA + LED in
// the bowl looking at the larynx, a screen, an intubation channel that takes a standard tube, and a pull-tab
// "epiglottis lifter" in the bowl. You SEE the glottis while you line the mask up, and you watch the tube go through
// the cords (or not).
//
// It reuses the rigid mask's numbers (model.js): size, cuff, alignment errors, where the tube goes (decide / moveTube /
// tubeClass), ventilation, oxygen. What is new here: the live camera picture (rendered with the shared 3D airway),
// the lens (fog, secretions), the lifter, the sideways shift, the tube sizes, and the score.
//
// Flow (main.js phases while ILMA.Main.choice.dev === 'video'):
//   mask   → screen on + anti-fog, cuff flat, insert, cuff up, centre the glottis ON THE SCREEN (tilt, in / out, shift),
//            lifter for a folded epiglottis, clear the lens if it is smeared
//   tube   → tube (≤ 7.5) through the channel to the 15 cm line, advance it under vision through the cords;
//            caught or going the wrong way? back to 15 cm, fix the view, again → tube cuff up → capnography
//   remove → leave the mask in with its cuff down (bite block), or take it out over the tube with the stabiliser
//
// ---- ASSUMPTIONS (teaching values; the user checks them — makers differ) ------------------------------------------
//   Size by weight and cuff as the rigid mask (3 = 30–50 kg, 4 = 50–70 kg, 5 = 70–100 kg; ≤ 60 cmH₂O).
//   The channel takes a standard tube up to 7.5 mm inner diameter; an 8.0 does not pass.
//   Tube depth is read at the mask connector; 15 cm = its tip at the outlet in the bowl (as the rigid mask).
//   Camera: in the bowl ~8 mm behind the outlet, wide angle (75° vertical), lit by its own LED.
//   Lens at insertion — Learning: fogged only if not prepared. Real-life: fog 60 % unprepared / 8 % with anti-fog;
//     secretions on the lens 20 % (obese 40 %). "Clear the lens" (suction, slide ~1 cm out and back so the lens wipes
//     on the mucosa) works 70 % of the time in Real-life, always in Learning.
//   Lifter tab: lifts a folded epiglottis 85 % of the time (Real-life), always in Learning; while pulled it also
//     widens the window like Chandy step 2.
//   Sideways shift: 2 mm a press; in Real-life the mask also tilts a little (±4°) 30 % of the time.
//   Real-life, radiotherapy neck: stiff tissues spring back — each tilt / in-out / shift does only 60 % of what you ask.
//   Real-life: secretions run back onto a clear lens — obese about once every 45 s, the others once every 150 s.
//   A good view for passing the tube = view quality ≥ 0.5 (0 … 1 from how far the glottis is off-centre, a folded
//     epiglottis and a smeared lens).

window.ILMA = window.ILMA || {};

ILMA.Video = {
  TUBES: [6.5, 7, 7.5, 8],
  MAX_TUBE: 7.5,
  FOV: 75,               // camera field of view (deg, vertical)
  BACK: 8,               // mm: the camera sits this far behind the tube outlet

  // Extra state on top of ILMA.Model.create().
  extend(m) {
    Object.assign(m, { dev: 'video', fogFix: false, lens: null, lifter: false, ettSize: 7, cleans: 0, leftIn: false, gScr: null });
    return m;
  },

  // How good the camera picture of the glottis is, 0 … 1 (alignment, folded epiglottis, lens).
  vis(m) {
    if (!m.ins) return 0;
    const a = ILMA.Model.align(m);
    let q = Math.max(0, 1 - Math.hypot(a.ang / 22, a.dz / 14, a.lat / 7));
    if (a.down) q *= 0.25;
    if (m.lens === 'fog') q *= 0.45; else if (m.lens === 'secr') q *= 0.55;
    return q;
  },

  begin(M) {
    M.st = Object.assign(M.st, { passView: null, passLens: null, big: false, sawWrong: false });
    M.say('Pre-oxygenated, head neutral. Switch the screen on and prepare the lens, deflate the cuff flat, then insert the mask.', 'info');
  },

  // What lands on the lens at insertion.
  lensOn(M) {
    const m = M.m, real = M.real(), r = Math.random;
    m.lens = null;
    if (!real) { if (!m.fogFix) m.lens = 'fog'; return; }
    if (r() < (m.k.id === 'obese' ? 0.4 : 0.2)) m.lens = 'secr';
    else if (r() < (m.fogFix ? 0.08 : 0.6)) m.lens = 'fog';
    if (m.lens === 'secr') this.blobs();
  },
  // Random smears of secretions on the lens (drawn by CSS gradients).
  blobs() {
    const el = document.getElementById('i-vsec'); if (!el) return;
    const g = []; for (let i = 0; i < 5; i++) {
      const x = 15 + Math.random() * 70, y = 20 + Math.random() * 65, s = 12 + Math.random() * 18;
      g.push(`radial-gradient(circle at ${x}% ${y}%, rgba(236,226,190,0.78) 0, rgba(236,226,190,0.5) ${s * 0.6}%, transparent ${s}%)`);
    }
    el.style.background = g.join(',');
    el.style.webkitMaskImage = el.style.maskImage = g.join(',');
  },

  // ==== Actions: returns true if handled here; anything else goes to the rigid mask's handlers in main.js ==========
  act(M, a) {
    const m = M.m, st = M.st, real = M.real(), Mo = ILMA.Model;
    const say = (t, k = 'info') => M.say(t, k);
    switch (a) {
      case 'vFog': m.fogFix = true; FX.click(); say('Screen on: a live picture. Lens warmed and wiped with anti-fog.'); return true;
      case 'insert': case 'reinsert':
        if (a === 'insert') st.flatAtInsert = st.flatAtInsert == null ? m.flat : st.flatAtInsert;
        m.ml = 0; m.d = 0; m.path = null; m.lifter = false; m.lift = false;
        Mo.insert(m); this.lensOn(M); FX.tick();
        say(!m.flat ? 'Mask in — but the cuff was not flat: its tip can fold the epiglottis down.'
          : m.lens === 'fog' ? 'Mask in. The screen is milky — the lens has fogged.'
            : m.lens === 'secr' ? 'Mask in. Blobs of secretions smear the picture.'
              : 'Mask in along the palate. Look at the screen: where is the glottis?', m.flat && !m.lens ? 'info' : 'warn');
        return true;
      case 'vLift':
        m.lifter = !m.lifter; m.lift = m.lifter; FX.tick();
        if (m.lifter && m.down) {
          if (!real || Math.random() < 0.85) { m.down = false; say('Lifter tab pulled: the epiglottis swings up out of the picture.'); }
          else say('Lifter pulled — but the epiglottis is caught under the mask tip. Try the up-down manoeuvre.', 'warn');
        } else if (m.lifter) say('Lifter tab pulled: the inlet opens up a little more.');
        return true;
      case 'rockA': case 'rockP': case 'mIn': case 'mOut': {
        const f = this.give(M);
        if (a === 'rockA') m.adj.ang -= 5 * f; else if (a === 'rockP') m.adj.ang += 5 * f; else m.adj.dz += (a === 'mIn' ? 5 : -5) * f;
        FX.tick(); return true;
      }
      case 'vL': case 'vR':
        m.adj.lat = (m.adj.lat || 0) + (a === 'vL' ? -2 : 2) * this.give(M);
        if (real && Math.random() < 0.3) m.adj.ang += (Math.random() - 0.5) * 8;
        FX.tick(); return true;
      case 'vClean':
        m.cleans++; FX.hiss();
        if (!m.lens) { say('Suctioned and wiped — the lens was already clear.'); return true; }
        if (!real || Math.random() < 0.7) { m.lens = null; say('Suction, mask slid out ~1 cm and back: the lens wiped on the mucosa. Clear picture.'); }
        else say('Still smeared. Try again — or take it out, clean it and re-insert.', 'warn');
        if (real) m.adj.dz += (Math.random() - 0.5) * 4;
        return true;
      case 'vE65': case 'vE70': case 'vE75': case 'vE80':
        m.ettSize = Number(a.slice(2)) / 10; FX.tick(); return true;
      case 'tube15':
        if (m.ettSize > this.MAX_TUBE) { st.big = true; FX.wrong(); say('The 8.0 tube jams in the channel at the connector. This channel takes up to 7.5.', 'warn'); return true; }
        if (st.optimised == null) { st.optimised = this.vis(m); st.bestQ = Mo.bestVq(m); }
        m.d = 15; m.path = null; M.phase = 'tube'; FX.tick();
        say(`${m.ettSize.toFixed(1)} tube, lubricated, through the channel to the 15 cm line: its tip peeps out of the outlet on the screen.`);
        return true;
      case 'tin5': case 'tin10': case 'force': {
        const dcm = a === 'tin10' ? 1 : 0.5;
        if (m.d <= 15 && m.d + dcm > 15 && st.passView == null) { st.passView = this.vis(m); st.passLens = m.lens; }
        const r = Mo.moveTube(m, dcm, a === 'force');
        if (a === 'force') FX.bump(0.8);
        M.afterMove();
        let t = r.msg || '';
        if (m.d > 15 && m.path && m.path !== 'trachea' && !M.real()) {
          t += (t ? ' ' : '') + { oeso: 'On the screen the tube slides BEHIND the arytenoids — oesophagus. Pull it back.', epi: 'On the screen the tip butts into the folded epiglottis.',
            ant: 'On the screen the tip catches on the front of the larynx.', lat: 'On the screen the tip catches on an arytenoid.' }[m.path];
        }
        if (m.path === 'oeso') st.sawWrong = true;
        if (t) say(t, r.kind || (m.path && m.path !== 'trachea' ? 'warn' : 'info'));
        return true;
      }
      case 'confirm':
        if (Mo.tubeClass(m) !== 'ok' && Mo.tubeClass(m) !== 'deep') st.confirmedWrong = Mo.tubeClass(m);
        M.phase = 'remove'; m.stage = 0;
        say('Tube in. Now the mask: leave it in with the cuff down, or take it out over the tube with the stabiliser.');
        return true;
      case 'vLeave':
        m.maskCuffDown = true; m.ml = 0; m.leftIn = true; m.removed = true; FX.hiss();
        say('Mask cuff down: the mask stays in as a bite block, the tube taped to it. Nothing moved.');
        return true;
    }
    return false;
  },

  // How much of a handle movement stays (stiff, irradiated tissues spring back in Real-life).
  give(M) { return M.real() && M.m.k.hard ? 0.6 : 1; },

  // Every frame while the case runs: secretions run back onto the lens (Real-life).
  tick(M, dt) {
    const m = M.m;
    if (!M.real() || !m.ins || m.lens || m.stage || M.phase === 'remove') return;
    if (Math.random() < dt / (m.k.id === 'obese' ? 45 : 150)) { m.lens = 'secr'; this.blobs(); M.say('Secretions have run onto the lens — the picture is smeared again.', 'warn'); }
  },

  // ==== Camera picture ============================================================================================
  // Camera pose from the mask's misplacement (same rules as the scope start in view3d.js, BACK mm further out).
  pose(M) {
    const m = M.m, main = M.airway.branches[0], ids = M.c.stations.map((s) => s.id);
    const sG = main.keyframes[ids.indexOf('glottis')].s;
    const idx = (s) => { const i = main.s.findIndex((x) => x >= s); return i < 0 ? main.s.length - 1 : Math.max(0, i); };
    const al = ILMA.Model.align(m);
    const i0 = idx(sG - m.k.gc * 10 - this.BACK + al.dz * 0.8), iG = idx(sG);
    const P = main.P[i0].clone(), U = main.U[i0].clone(), R = main.R[i0].clone();
    const G = main.P[iG].clone();
    const toG = G.clone().sub(P).normalize();
    const a = THREE.MathUtils.degToRad(al.ang);
    const dir = toG.clone().multiplyScalar(Math.cos(a)).addScaledVector(U, -Math.sin(a)).normalize();
    P.addScaledVector(R, al.lat).addScaledVector(U, -al.ang * 0.12);
    const up = U.clone().addScaledVector(dir, -U.dot(dir)).normalize();
    return { P, dir, up, R, G, al, main, idx, sG, Ug: main.U[iG].clone(), Rg: main.R[iG].clone() };
  },

  // Rebuild the extra 3D pieces (folded epiglottis, tube) when something changed.
  build(M, p) {
    const m = M.m;
    if (this.group) { M.scene.remove(this.group); this.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); }
    const group = this.group = new THREE.Group(); M.scene.add(group);
    if (!ILMA.View3D.tex) ILMA.View3D.tex = FOB.Airway.makeMucosaTexture();
    // Folded epiglottis: a flap across the view 14 mm ahead of the camera, a gap at the back (bottom of the screen).
    const flapC = p.P.clone().addScaledVector(p.dir, 14).addScaledVector(p.up, 3);
    if (p.al.down) {
      const FR = 13, GAP = 7, a0 = -Math.asin(GAP / FR), sh = new THREE.Shape();
      sh.absarc(0, 0, FR, a0, Math.PI - a0, false); sh.closePath();
      const geo = new THREE.ShapeGeometry(sh, 24), uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 40 + 0.5, uv.getY(i) / 40 + 0.5);
      const flap = new THREE.Mesh(geo, FOB.Airway.wetMaterial(ILMA.View3D.tex, { color: 0xe39a92, side: THREE.DoubleSide }));
      const zz = p.dir.clone().negate(), xx = p.up.clone().cross(zz).normalize();
      flap.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xx, p.up, zz));
      flap.position.copy(flapC);
      group.add(flap);
    }
    // The tube: from the outlet (below the camera) along the path the model chose, as far as its tip has gone.
    const x = (m.d - 15) * 10 + 4;                         // mm past the outlet (+4: the tip shows at the 15 cm line)
    if (m.d >= 14.6 && x > 1) {
      const O = p.P.clone().addScaledVector(p.dir, this.BACK - 2).addScaledVector(p.up, -10);
      const G = p.G, lerp = (A, B, t) => A.clone().lerp(B, t);
      const at = (ds) => p.main.P[p.idx(p.sG + ds)].clone();
      const ob = M.airway.branches.find((b) => b.name === 'Oesophagus');
      const gcm = m.k.gc * 10 + 4;
      let pts, L;
      const path = m.d > 15 ? m.path : null;
      const s = p.al.lat >= 0 ? 1 : -1;
      const stopL = (st) => Math.min(x, st * 10 + 4) / (st * 10 + 4);
      if (path === 'oeso' && ob) {
        // low on the screen: under the arytenoids, behind the larynx, down the oesophagus
        pts = [O, lerp(O, G, 0.5).addScaledVector(p.Ug, -9), G.clone().addScaledVector(p.Ug, -15), ...[0.5, 0.75, 0.95].map((f) => ob.P[Math.round(f * (ob.P.length - 1))].clone())];
        L = (c) => x;
      } else if (path === 'epi') { pts = [O, flapC.clone().addScaledVector(p.dir, -1.5).addScaledVector(p.up, -3)]; L = (c) => stopL(1.5) * c.getLength(); }
      else if (path === 'ant') { pts = [O, lerp(O, G, 0.5).addScaledVector(p.Ug, 3), G.clone().addScaledVector(p.Ug, 9).addScaledVector(p.dir, -4)]; L = (c) => stopL(2.75) * c.getLength(); }
      else if (path === 'lat') { pts = [O, lerp(O, G, 0.5).addScaledVector(p.Rg, 3 * s), G.clone().addScaledVector(p.Rg, 9 * s).addScaledVector(p.Ug, -3)]; L = (c) => stopL(2.5) * c.getLength(); }
      else {                                               // toward / through the cords (also the straight part before a path is chosen)
        pts = [O, lerp(O, G, 0.55), G.clone(), at(15), at(50), at(110)];
        const D = new THREE.CatmullRomCurve3([O, lerp(O, G, 0.55), G.clone()], false, 'centripetal').getLength();
        L = () => (x <= gcm ? x * D / gcm : D + (x - gcm));
      }
      const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), len = curve.getLength();
      const u1 = Math.min(1, L(curve) / len);
      if (u1 > 0.01) {
        const n = Math.max(4, Math.round(u1 * 40)), sp = [];
        for (let i = 0; i <= n; i++) sp.push(curve.getPointAt(u1 * i / n));
        const c2 = new THREE.CatmullRomCurve3(sp);
        const mat = new THREE.MeshStandardMaterial({ color: 0xeef3f5, roughness: 0.25, metalness: 0, transparent: true, opacity: 0.93 });
        group.add(new THREE.Mesh(new THREE.TubeGeometry(c2, n * 2, 3.1, 14, false), mat));
        const tip = new THREE.Mesh(new THREE.SphereGeometry(3.1, 14, 10), mat); tip.position.copy(sp[sp.length - 1]); group.add(tip);
        // black depth line near the tip (helps to see it move)
        const ring = new THREE.Mesh(new THREE.TorusGeometry(3.15, 0.3, 6, 20), new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.6 }));
        const k = Math.max(0, sp.length - 1 - Math.round(n * 0.25 / u1 * 0.1)), q = sp[Math.max(0, Math.min(sp.length - 2, k))], q2 = sp[Math.min(sp.length - 1, k + 1)];
        ring.position.copy(q); ring.lookAt(q2); if (u1 > 0.3) group.add(ring);
      }
    }
  },

  // Draw the camera picture if the mask is in. Returns true if it drew.
  render(M) {
    const m = M.m;
    const on = m && m.dev === 'video' && m.ins && !m.stage && ['mask', 'tube', 'remove'].includes(M.phase);
    document.body.classList.toggle('vid-on', !!on);
    if (!on) { this.drop(M); return false; }
    const p = this.pose(M), cam = M.camera;
    const key = [p.al.ang.toFixed(1), p.al.dz.toFixed(1), p.al.lat.toFixed(1), p.al.down, m.d.toFixed(2), m.d > 15 ? m.path : ''].join('|');
    if (key !== this.key) { this.key = key; this.build(M, p); }
    cam.position.copy(p.P); cam.up.copy(p.up); cam.lookAt(p.P.clone().add(p.dir));
    const w = M.app.clientWidth || 1, h = M.app.clientHeight || 1;
    const fov = this.fovFor(w / h);
    if (cam.fov !== fov || Math.abs(cam.aspect - w / h) > 1e-3) { cam.fov = fov; cam.aspect = w / h; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
    const r = M.renderer;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = FOB.config.view.exposure * 0.9;
    r.setRenderTarget(null); r.render(M.scene, cam);
    r.toneMapping = THREE.NoToneMapping;
    this.wasOn = true;
    const g = p.G.clone().project(cam); m.gScr = { x: g.x, y: g.y };
    const fog = document.getElementById('i-vfog'), sec = document.getElementById('i-vsec');
    if (fog) fog.style.opacity = m.lens === 'fog' ? 1 : 0;
    // the lens itself: blur the picture (fog = milky and soft, secretions = a little soft behind the smears)
    const fl = m.lens === 'fog' ? 'blur(7px) contrast(0.7) brightness(1.15)' : m.lens === 'secr' ? 'blur(1.5px)' : '';
    if (r.domElement.style.filter !== fl) r.domElement.style.filter = fl;
    if (sec) sec.style.opacity = m.lens === 'secr' ? 1 : 0;
    const t = document.getElementById('i-vtxt');
    if (t) t.textContent = `VIDEO MASK · size ${m.size}${m.d ? ` · tube ${m.d.toFixed(1)} cm` : ''}${m.lifter ? ' · lifter ▲' : ''}`;
    M.el.hud.innerHTML = M.real() ? '' : `<b>Mask camera</b><br>${this.hint(m)}`;
    return true;
  },
  // Vertical field of view: 75°, but on a wide screen no more than 80° across (the side walls are so close to the LED
  // that wider they glare white).
  fovFor(aspect) { return Math.min(this.FOV, 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(40)) / aspect) * 180 / Math.PI); },
  // Learning: what the screen shows, in words.
  hint(m) {
    const a = ILMA.Model.align(m), g = m.gScr;
    if (m.lens) return m.lens === 'fog' ? 'Fogged lens — clear it' : 'Secretions on the lens — clear it';
    if (a.down) return 'Folded epiglottis across the view — lifter tab or up-down';
    if (m.d > 15 && m.path) return m.path === 'trachea' ? 'Tube between the cords' : 'Tube going the wrong way — back to 15 cm';
    if (!g) return '';
    const parts = [];
    if (g.y > 0.15) parts.push('glottis HIGH on the screen → aim anterior'); else if (g.y < -0.15) parts.push('glottis LOW on the screen → aim posterior');
    if (g.x > 0.15) parts.push('off to the RIGHT → shift right'); else if (g.x < -0.15) parts.push('off to the LEFT → shift left');
    if (a.dz > 8) parts.push('too close (mask deep) → out'); else if (a.dz < -8) parts.push('far away (mask shallow) → in');
    return parts.length ? parts.join('; ') : 'Glottis centred ✔';
  },
  drop(M) {
    if (this.group) { M.scene.remove(this.group); this.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); this.group = null; }
    this.key = null;
    if (M.renderer) M.renderer.domElement.style.filter = '';
    if (this.wasOn) { this.wasOn = false; FOB.ScopeView.resize(M.camera); M.el.hud.innerHTML = ''; }
    document.body.classList.remove('vid-on');
  },

  // ==== Panel ===================================================================================================
  steps(M) {
    const m = M.m, st = M.st, ph = M.phase, Mo = ILMA.Model;
    const done = (x) => (x ? ' class="done"' : '');
    const past = ph !== 'mask';
    return [
      `<li${done(m.fogFix)}>Screen on, anti-fog on the lens</li>`,
      `<li${done(m.flat)}>Deflate the cuff flat, lubricate the back</li>`,
      `<li${done(m.ins || past)}>Insert along the palate</li>`,
      `<li${done(m.ml && Mo.seal(m) > 0.8 && Mo.cuffP(m) <= 60 || past)}>Cuff up — no more than 60 cmH₂O</li>`,
      `<li${done(m.ins && !m.lens)}>Clear picture (clear the lens if smeared)</li>`,
      `<li${done(past || this.vis(m) > 0.75)}>Centre the glottis on the screen: tilt, in / out, shift; lifter for the epiglottis</li>`,
      `<li${done(past)}>Tube (≤ 7.5) through the channel to the 15 cm line</li>`,
      `<li${done(m.path === 'trachea' && m.d > 15 + m.k.gc)}>Advance under vision through the cords</li>`,
      `<li${done(m.tml && m.connected)}>Tube cuff up, ventilate through it</li>`,
      `<li${done(st.checkedCO2)}>Capnography: CO₂ breath after breath</li>`,
      `<li${done(m.removed)}>Mask: leave in with the cuff down — or out over the stabiliser</li>`,
      `<li${done(ph === 'done')}>Finish</li>`,
    ].join('');
  },

  statusExtra(M) {
    const m = M.m;
    let h = '';
    if (m.ins) h += `<br>Screen: ${m.lens === 'fog' ? '<b>fogged</b>' : m.lens === 'secr' ? '<b>smeared</b>' : 'clear'}${m.lifter ? ' · lifter pulled' : ''} · tube ${m.ettSize.toFixed(1)}`;
    if (m.leftIn) h += '<br>Mask left in, cuff down';
    return h;
  },

  actions(M, B, row, lab) {
    const m = M.m, ph = M.phase;
    let h = '';
    if (ph === 'mask' || (ph === 'tube' && m.d <= 15)) {
      if (!m.ins) {
        h += row(B('vFog', m.fogFix ? 'Screen on, anti-fog ✔' : 'Screen on + anti-fog the lens', { dis: m.fogFix }));
        h += row(B('flat', m.flat ? 'Cuff flat ✔' : 'Deflate cuff flat + lubricate', { dis: m.flat }));
        h += row(B('insert', 'Insert the mask &#9654;', { cls: 'c-primary' }));
      } else {
        h += lab('Mask cuff') + row(B('cdn', '&minus; 2 mL'), B('cup', '+ 5 mL'));
        h += lab('Centre the glottis on the screen') + row(B('rockA', '&#8630; Tilt: aim anterior', { title: 'Tilt the mask 5°: the camera and the outlet aim more toward the front of the larynx' }), B('rockP', 'Aim posterior &#8631;', { title: 'Tilt 5° the other way: toward the back (oesophagus)' }));
        h += row(B('mOut', '&#9650; Out 5 mm'), B('mIn', '&#9660; In 5 mm'));
        h += row(B('vL', '&#9664; Shift left 2 mm'), B('vR', 'Shift right 2 mm &#9654;'));
        h += lab('Fix the picture') + row(B('vLift', m.lifter ? 'Lifter pulled ✔' : 'Pull the epiglottis lifter', { cls: m.lifter ? 'on' : '' }), B('vClean', 'Clear the lens'));
        h += row(B('updown', 'Up-down manoeuvre', { title: 'Withdraw ~6 cm with the cuff up and push back in — unfolds a folded epiglottis' }), B('reinsert', 'Take out + re-insert'));
        h += row(B('listen', '&#127897; Listen'));
        if (ph === 'mask') {
          h += lab('Tube') + row(...this.TUBES.map((s) => B(`vE${Math.round(s * 10)}`, s.toFixed(1), { cls: m.ettSize === s ? 'on' : '' })));
          h += row(B('tube15', 'Tube through the channel to 15 cm &#9654;', { cls: 'c-primary', dis: !m.ml }));
        } else h += row(B('tin5', 'Advance the tube 0.5 cm &#9660;', { cls: 'c-primary' }));
      }
    } else if (ph === 'tube') {
      h += lab('Tube (watch the screen)');
      h += row(B('tout10', '&#9650; Out 1'), B('tin5', 'In 0.5'), B('tin10', '&#9660; In 1'));
      if (M.lastStop()) h += row(B('force', 'Push harder', { cls: 'c-warn', title: 'Push on against the resistance' }));
      h += row(B('tback', 'Back to 15 cm, ventilate'));
      h += lab('Check') + row(m.tml ? B('tcuff0', 'Tube cuff down') : B('tcuff', 'Tube cuff up + ventilate'), B('listen', '&#127897; Listen'));
      h += row(B('confirm', 'Tube is in the trachea &#9654;', { cls: 'c-primary', dis: !m.tml }));
    } else if (ph === 'remove') {
      const s = m.stage;
      if (m.leftIn) h += row(B('listen', '&#127897; Listen'));
      else {
        h += lab('Leave the mask in') + row(B('vLeave', 'Cuff down, leave it in as a bite block', { dis: s > 0 || m.connectorOff }));
        h += lab('…or take it out over the tube');
        h += row(B('rDefl', m.maskCuffDown ? 'Mask cuff down ✔' : 'Deflate the mask cuff', { dis: m.maskCuffDown || s > 0 }), B('rConn', m.connectorOff ? 'Connector off ✔' : 'Tube connector off', { dis: m.connectorOff }));
        h += row(B('rSwing', 'Ease the mask out to the mouth', { dis: !m.connectorOff || s > 0 }));
        h += row(B('rRod', m.rodUsed ? 'Stabiliser in ✔' : 'Stabiliser into the tube', { dis: s !== 1 || m.rodUsed }), B('rOff', 'Slide the mask off', { dis: s !== 1 }));
        h += row(B('rRodOut', 'Stabiliser out, pilot balloon through', { dis: s !== 2 }));
        h += row(B('rReconn', 'Reconnect + ventilate', { dis: s < 2 || m.removed || M.out }), B('listen', '&#127897; Listen'));
      }
    }
    return h;
  },

  // ==== Score =====================================================================================================
  finish(M) {
    const m = M.m, st = M.st, Mo = ILMA.Model, k = M.kase();
    const rows = [], tips = [];
    const pen = (label, p) => rows.push({ label, points: -p });
    const ok = (label) => rows.push({ label, points: 0 });
    let cap = 100, head;
    const c = Mo.tubeClass(m);
    if (M.out) { pen('The tube came out with the mask — patient not intubated', 70); cap = 10; head = 'Tube pulled out ✖';
      tips.push('Hold the tube in with the stabiliser while the mask slides off — or simply leave the mask in with its cuff down.'); }
    else if (c === 'oeso') { pen(st.wrongSeen ? 'Tube in the OESOPHAGUS — and the flat capnogram was ignored' : 'Tube in the OESOPHAGUS', 70); cap = 10; head = 'Oesophageal intubation ✖';
      tips.push(st.sawWrong ? 'The screen showed the tube slipping behind the arytenoids. When it does, pull back to 15 cm, aim more anterior (or lift), and go again under vision.' : 'No CO₂ breath after breath = not in the trachea.'); }
    else if (c === 'none' || c === 'stuck') { pen('The tube is not in the trachea', 60); cap = 20; head = 'Not intubated ✖'; }
    else if (c === 'bronch') { pen('Tube in the right main bronchus — the left lung is not ventilated', 25); cap = 60; head = 'Too deep ✖';
      tips.push('Once the cuff is past the cords on the screen, a few more centimetres are enough.'); }
    else if (c === 'shallow') { pen('Tube too shallow — its cuff at the cords', 20); cap = 70; head = 'Too shallow ✖'; }
    else { ok(`Tube in the trachea, tip ${Mo.below(m).toFixed(1)} cm below the cords`); head = 'Intubated through the video mask ✔'; if (c === 'deep') pen('A little deep', 3); }
    const right = Mo.sizeFor(k.kg);
    if (m.size !== right) { pen(`Mask size ${m.size} — size ${right} for ${k.kg} kg`, 10); tips.push('Size by weight: 3 = 30–50 kg, 4 = 50–70 kg, 5 = 70–100 kg. On the screen a small mask sits too deep (glottis huge, tube heads for the oesophagus).'); }
    else ok(`Mask size ${m.size}`);
    if (st.flatAtInsert === false) { pen('Inserted with the cuff not deflated flat', 5); tips.push('A partly inflated cuff tip catches the epiglottis and folds it down — you then see a pink wall on the screen.'); }
    if (st.overP) pen('Mask cuff above 60 cmH₂O', 5);
    if (!m.fogFix) { pen('Lens not prepared (anti-fog) before insertion', 3); tips.push('Switch the screen on and treat the lens with anti-fog before it goes in: a fogged lens throws away the reason for using a video mask.'); }
    if (st.passView != null && st.passView < 0.5) {
      pen(`Tube advanced without a good view of the glottis${st.passLens ? ` (${st.passLens === 'fog' ? 'fogged' : 'smeared'} lens)` : ''}`, 12);
      tips.push('Make the picture good first: clear the lens, centre the glottis (tilt, in / out, shift), lift a folded epiglottis. Then the tube goes where you see.');
    } else if (st.passView != null) ok('Tube passed with a good view');
    if (st.big) tips.push('The channel takes a standard tube up to 7.5. An 8.0 does not pass — check the fit before you start.');
    if (m.forced) { pen(`Pushed against resistance ${m.forced}×`, Math.min(25, 12 * m.forced)); tips.push('The screen shows you what the tube is caught on: folded epiglottis → lifter or up-down; front of the larynx → aim posterior a little; arytenoid → shift sideways. Never push harder.'); }
    if (m.trauma && !m.forced) pen('Airway trauma (mask moved out with its cuff up)', 5);
    if (c !== 'oeso' && !M.out) {
      if (!st.checkedCO2) { pen('Tube position not confirmed with capnography', 25); cap = Math.min(cap, 60); tips.push('Even a tube you watched go through the cords needs CO₂ breath after breath — the picture can mislead (a fogged lens, the tube behind the arytenoids).'); }
      else ok('Confirmed with capnography');
    }
    if (st.confirmedWrong === 'oeso' && c !== 'oeso') tips.push('You moved on with the tube in the oesophagus — the capnogram was flat.');
    if (!M.out && c !== 'oeso') {
      if (m.leftIn) ok('Mask left in with its cuff down');
      else if (!m.removed) pen('The mask was left with its cuff up', 5);
      else {
        if (!m.rodUsed) { pen('Mask removed without the stabiliser', m.dislodged ? 15 : 10); tips.push('If you take the mask out, hold the tube in with the stabiliser. Leaving the mask in, cuff down, is also fine.'); }
        if (!st.co2After) { pen('No capnography check after taking the mask out', 15); cap = Math.min(cap, 75); }
        else ok('Capnography checked again after removal');
      }
    }
    const low = Math.round(m.low);
    if (low < 70) { pen(`Lowest SpO₂ ${low} %`, 30); cap = Math.min(cap, 50); tips.push('Between attempts pull the tube back to 15 cm and ventilate through the mask until the saturation recovers.'); }
    else if (low < 80) pen(`Lowest SpO₂ ${low} %`, 18);
    else if (low < 90) pen(`Lowest SpO₂ ${low} %`, 8);
    else ok(`Lowest SpO₂ ${low} %`);
    const t = Math.round(st.t);
    if (t > 420) pen(`Time ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} (over 7 min)`, Math.min(10, Math.floor((t - 420) / 30) + 1));
    else ok(`Time ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`);
    if (k.hard && c === 'ok') tips.push('After radiotherapy the mask rarely lines up by feel — the camera let you see and correct it.');
    if (!tips.length) tips.push('Clean intubation under vision. Try Real-life: the lens fogs or smears, the epiglottis folds, and the mask lands differently every time.');
    return { head, rows, tips, cap };
  },
};
