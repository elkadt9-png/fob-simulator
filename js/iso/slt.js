// slt.js — 8e-2: a SINGLE-LUMEN TUBE PUSHED INTO ONE MAIN BRONCHUS (endobronchial intubation) on the
// lung-isolation page. Device controller used by ISO.Main (js/iso/main.js) when that device chip is on.
//
// The emergency move when there is no double-lumen tube or no time: advance the tube that is already in into
// the main bronchus of the HEALTHY lung (the opposite of a blocker — you ventilate the side you go into). The
// cuff must lie wholly inside that bronchus. Left: the left main bronchus is long, but the safe window is under a
// centimetre (cuff below the carina, tip above the upper / lower lobe split). Right: the upper lobe opening is
// ~2 cm down, a cuff there always covers it — the right upper lobe is lost (saturation suffers).
// Two ways: fibreoptic (scope into the bronchus, railroad the tube — the reliable way) or blind (a tube pushed
// blindly goes RIGHT; to go left, turn it 90° left and turn the head to the right — it still often goes right).
//
// Tube parts (ASSUMPTIONS, an ordinary adult cuffed tube; makers differ): Murphy eye 3–8 mm above the tip, cuff
// from 9 to 33 mm above the tip (24 mm long). High-volume cuff: radius = tube + 0.3 + 1.6 × mL until the wall;
// seals a bronchus at need = 0.3 + 0.5 × (width − tube OD) mL; more than need + 3 mL = bronchial injury risk.

window.ISO = window.ISO || {};

ISO.STube = {
  OD: { 6.0: 8.2, 6.5: 8.9, 7.0: 9.6, 7.5: 10.2, 8.0: 10.9 },
  CUFF_D: 9, CUFF_LEN: 24, MAX_ML: 10,

  create(scene, airway, id, u0) {
    const S = this;
    const branches = airway.branches, main = branches[0];
    const nE = main.P.length - 1;
    const body = { L: main.R[nE].clone(), A: main.U[nE].clone(), C: main.T[nE].clone() };
    const group = new THREE.Group(); scene.add(group);
    const pvc = new THREE.MeshStandardMaterial({ color: 0x8e9ba2, transparent: true, opacity: 0.24, roughness: 0.08,
      metalness: 0, side: THREE.DoubleSide, depthWrite: false });
    const cuffM = new THREE.MeshStandardMaterial({ color: 0xcfe6ff, transparent: true, opacity: 0.5, roughness: 0.2,
      metalness: 0, side: THREE.DoubleSide, depthWrite: false });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1a2a44, roughness: 0.4 });
    const kids = (br) => branches.filter((b) => b.parent === br);
    const byName = (start) => branches.find((b) => !b.isMain && b.name.toLowerCase().startsWith(start));
    const descend = (br) => { const out = [br]; while (br.hasChildren) { const k = kids(br); br = k.find((b) => /lower|intermedius/i.test(b.name)) || k[0]; out.push(br); } return out; };
    const ancestors = (br) => { const out = []; while (br) { out.unshift(br); br = br.parent; } return out; };

    const t = {
      id, od: S.OD[id] || 9.6, r: (S.OD[id] || 9.6) / 2, body, group,
      side: null, chain: [main], u: u0, ml: 0,
      lmbLen: byName('left main').length, rmbLen: byName('right main').length,
      setChain(chain) {
        this.chain = chain;
        const pts = []; let base = 0;
        for (const b of chain) {
          if (b.isMain) { for (let i = 0; i < b.P.length; i++) if (b.s[i] >= b.length - 230) pts.push({ p: b.P[i], U: b.U[i], u: b.s[i] - b.length }); }
          else { for (let i = 1; i < b.P.length; i++) pts.push({ p: b.P[i], U: b.U[i], u: base + b.s[i] }); base += b.length; }
        }
        this.pts = pts; this.uMin = pts[0].u; this.uMax = pts[pts.length - 1].u;
        this.uRes = Infinity;
        if (chain.length > 1) { for (let u = 0; u < this.uMax - 2; u += 1) if (airway.narrowest(this.at(u).p).width < this.od + 0.4) { this.uRes = u; break; } if (this.uRes === Infinity) this.uRes = this.uMax - 3; }
      },
      chainFor(side) { return [main, ...descend(byName(side === 'left' ? 'left main' : 'right main'))]; },
      locate(p) {
        const q = airway.query(p), br = q.branch;
        if (br.isMain || br.isOeso) return { u: q.sAlong - main.length, chain: [main], branch: main };
        const anc = ancestors(br); let u = q.sAlong;
        for (const b of anc) if (!b.isMain && b !== br) u += b.length;
        return { u, chain: [...anc.slice(0, -1), ...descend(br)], branch: br };
      },
      at(u) {
        const P = this.pts; u = Math.max(this.uMin, Math.min(this.uMax, u));
        let lo = 0, hi = P.length - 1;
        while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P[m].u < u) lo = m; else hi = m; }
        const a = P[lo], b = P[hi], f = b.u > a.u ? (u - a.u) / (b.u - a.u) : 0;
        return { p: a.p.clone().lerp(b.p, f), U: a.U.clone().lerp(b.U, f).normalize() };
      },
      tangent(u) { return this.at(u + 1).p.sub(this.at(u - 1).p).normalize(); },
      // Tube centre: middle of the trachea, bending into the middle of the bronchus between u −15 and +10.
      center(u) {
        if (!this.side || u <= -15) return this.at(u).p;
        if (u >= 10) return this.at(u).p;
        const f = (u + 15) / 25;
        return this.at(-15).p.lerp(this.at(10).p, f);
      },
      width(u) { return airway.narrowest(this.at(u).p).width; },
      cuffA() { return this.u - S.CUFF_D; },
      cuffB() { return this.u - S.CUFF_D - S.CUFF_LEN; },
      need() { return Math.max(0.5, 0.3 + 0.5 * (this.width(this.u - S.CUFF_D - 4) - this.od)); },
      sealed() { return this.ml >= this.need() - 1e-6; },
      cuffR(u) {
        const a = this.cuffA(), b = this.cuffB();
        if (u > a || u < b) return 0;
        let rr = this.ml < 0.2 ? this.r + 0.3 : Math.min(this.r + 0.3 + 1.6 * this.ml, this.width(u) / 2 - 0.1);
        rr = Math.max(this.r + 0.3, rr);
        const edge = Math.min(a - u, u - b, 3) / 3;
        return this.r + (rr - this.r) * Math.sin((Math.PI / 2) * edge);
      },
      // Scope: inside the tube, 6 mm back from its tip.
      tubeView() { const u = this.u - 6; return { p: this.center(u), T: this.tangent(u), U: this.at(u).U }; },

      rebuild() {
        while (group.children.length) { const o = group.children.pop(); o.geometry.dispose(); }
        const P = [];
        for (let u = this.u; u >= Math.max(this.uMin, this.u - 170); u -= 2) P.push(this.center(u));
        group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), P.length * 2, this.r, 32, false), pvc));
        const sp = P.map((p, i) => p.clone().addScaledVector(this.at(this.u - 2 * i).U, this.r + 0.05));
        group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(sp), sp.length * 2, 0.4, 6, false), dark));
        // Murphy eye: a dark oval on the tube's right side near the tip.
        const tg = this.tangent(this.u - 5.5), c = this.center(this.u - 5.5);
        const side = body.L.clone().negate(); side.addScaledVector(tg, -side.dot(tg)).normalize();
        const eye = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.25, 6, 18), dark);
        eye.position.copy(c).addScaledVector(side, this.r + 0.05);
        eye.lookAt(eye.position.clone().add(side)); eye.scale.set(1, 1.6, 1);
        group.add(eye);
        const rings = [];
        for (let u = this.cuffA(); u >= this.cuffB() - 0.01; u -= 0.5) rings.push({ u, c: this.center(u), r: Math.max(this.r + 0.05, this.cuffR(u)), T: this.tangent(u), U: this.at(u).U });
        group.add(new THREE.Mesh(ISO.sleeve(rings, null), cuffM));
      },

      // target = the HEALTHY side (the one to go into). pos: 'ideal' | 'ok' | 'deep' | 'shallow' | 'wrong' | 'trachea'.
      // cp = top of the cuff, mm below the carina. rul = the right upper lobe is covered (right side).
      classify(target) {
        const cp = this.cuffB();
        let pos;
        if (!this.side || this.u < 4) pos = 'trachea';
        else if (this.side !== target) pos = 'wrong';
        else if (cp < 0) pos = 'shallow';
        else if (this.side === 'left') pos = this.u > this.lmbLen - 2 ? 'deep' : cp <= 6 ? 'ideal' : 'ok';
        else pos = this.u > this.rmbLen + 25 * 0.95 - 2 ? 'deep' : 'ideal';
        return { pos, cp, rul: this.side === 'right' && this.u > this.rmbLen - 6, over: this.ml > this.need() + 3, split: this.side === 'left' ? this.lmbLen - this.u : null };
      },
      // Lungs separated? true when the cuff is sealed wholly inside a main bronchus.
      isolated() { return !!this.side && this.cuffB() >= 0 && this.sealed(); },

      dispose() { scene.remove(group); while (group.children.length) group.children.pop().geometry.dispose(); pvc.dispose(); cuffM.dispose(); dark.dispose(); },
    };
    t.setChain([main]);
    t.rebuild();
    return t;
  },
};

ISO.SLT = {
  id: 'slt',
  label: 'Tube into one bronchus',
  sub: 'single-lumen tube into the healthy lung\'s main bronchus',
  CASES: [
    { id: 'bleedR', name: 'Bleeding right lung', op: 'Massive haemoptysis — RIGHT lung', pt: 'std', ett: 7.5, target: 'left', bleed: true,
      desc: 'Bronchiectasis, blood pouring from the RIGHT lung. Intubated with a 7.5 tube, saturation falling, no double-lumen tube in the room. Protect the LEFT lung: advance the tube into the left main bronchus.' },
    { id: 'bleedL', name: 'Bleeding left lung', op: 'Massive haemoptysis — LEFT lung', pt: 'std', ett: 7.0, target: 'right', bleed: true,
      desc: 'Blood from a LEFT lung tumour. 7.0 tube in. Protect the RIGHT lung: advance into the right main bronchus — and see what happens to the right upper lobe.' },
    { id: 'small', name: 'Small woman', op: 'Right lung abscess draining pus', pt: 'small', ett: 6.0, target: 'left', shortL: true,
      desc: 'Pus pouring from a RIGHT lung abscess in a small woman. A 7.0 tube would jam in her narrow left main bronchus, so she was re-intubated with a 6.0. Her left main bronchus is also short: the window between "cuff below the carina" and "tip in the lower lobe" is only a few mm.' },
  ],
  TECHS: [
    { k: 'tech', v: 'fob', html: 'Fibreoptic-guided<small>scope into the bronchus, railroad the tube</small>' },
    { k: 'tech', v: 'blind', html: 'Blind<small>turn the tube, turn the head, push</small>' },
  ],

  M: null,
  kase() { return this.CASES.find((k) => k.id === this.M.choice.kase) || this.CASES[0]; },

  newPatient() {
    const M = this.M, k = this.kase();
    M.pt = DLT.Tree.patient(k.pt, M.choice.level);
    if (k.shortL) M.pt.lmbLen = M.choice.level === 'real' ? 37 + Math.random() * 3 : 38.5;
    M.pt.ettU = -40 + (M.choice.level === 'real' ? Math.random() * 12 - 6 : 0);
  },

  begin() {
    const M = this.M, k = this.kase(), real = M.choice.level === 'real';
    this.T = ISO.STube.create(M.scene, M.airway, k.ett, M.pt.ettU);
    M.st = { t: 0, real, turnedLeft: false, checked: false, seen: 0, listened: false, movedInflated: 0, forced: 0, atRes: false,
      hits: 0, wasHit: false, everWrong: false, spo2: k.bleed ? (real ? 88 : 91) : 95, low: 100, isoAt: null, alarm: false };
    M.phase = 'place';
    this.scopeIn(true);
    M.say(k.bleed ? `Blood is coming up the tube. Scope in through the tube — get into the ${k.target.toUpperCase()} main bronchus, fast.`
      : `Scope in through the tube. Get it into the ${k.target.toUpperCase()} main bronchus.`, k.bleed ? 'warn' : 'info');
  },

  dispose() { if (this.T) { this.T.dispose(); this.T = null; } },
  collider() { return null; },
  scopeIn(quiet) { this.M.makeScope(this.T.tubeView()); if (!quiet) this.M.say('Scope back at the tip of the tube.', 'info'); },

  act(a) {
    const M = this.M, T = this.T;
    switch (a) {
      case 'home': this.scopeIn(); break;
      case 'in10': this.move(10); break;
      case 'in5': this.move(5); break;
      case 'out5': this.move(-5); break;
      case 'out10': this.move(-10); break;
      case 'tleft': M.st.turnedLeft = !M.st.turnedLeft; M.say(M.st.turnedLeft ? 'Tube turned 90° to the left and the head turned to the right: that aims the tip at the left main bronchus (it still often goes right).' : 'Tube and head back to neutral.', 'info'); break;
      case 'rail': this.railroad(); break;
      case 'cup': this.cuff(1); break;
      case 'cdn': this.cuff(-0.5); break;
      case 'c0': this.cuff(-T.ml); break;
      case 'listen': this.listen(); break;
      default: return false;
    }
    return true;
  },

  changed() { const st = this.M.st; st.checked = false; st.seen = 0; st.listened = false; },

  move(d) {
    const M = this.M, T = this.T, st = M.st, k = this.kase();
    if (T.ml >= 0.5) { st.movedInflated++; M.say(`Moved with ${T.ml} mL in the cuff — deflate before moving the tube.`, 'warn'); }
    let u = T.u + d;
    if (d > 0 && !T.side && T.u < 0 && u >= 0) {
      const pLeft = st.turnedLeft ? (st.real ? 0.65 : 0.9) : 0.12;
      const side = Math.random() < pLeft ? 'left' : 'right';
      T.side = side; T.setChain(T.chainFor(side));
      if (side !== k.target) st.everWrong = true;
    }
    if (T.side && u > T.uRes) {
      u = T.uRes;
      if (st.atRes && d > 0) { st.forced++; M.say('Pushed against resistance — the tube is too wide for this bronchus here. Forcing it tears the bronchus.', 'warn'); FX.wrong(); }
      else M.say('Resistance: the tube will go no further.', 'info');
      st.atRes = true;
    } else st.atRes = false;
    u = Math.max(M.pt.ettU - 20, u);
    if (T.side && u < -3) { T.side = null; T.setChain([M.airway.branches[0]]); }
    T.u = u; T.rebuild();
    this.changed();
    this.scopeIn(true);                 // the scope rides inside the tube
    const where = !T.side ? 'in the trachea' : `in the ${T.side} bronchus`;
    M.say(`Tube ${d > 0 ? 'in' : 'out'} ${Math.abs(d) / 10} cm — tip ${where}. The scope rides with it, at the tip.`, 'info');
  },

  railroad() {
    const M = this.M, T = this.T, st = M.st, k = this.kase();
    const loc = M.scope ? T.locate(M.scope.tip) : null;
    if (!loc || loc.u < 15 || loc.chain.length < 2) { M.say('Put the scope at least 1.5 cm into the main bronchus you want first, then railroad the tube over it.', 'info'); return; }
    if (T.ml >= 0.5) { st.movedInflated++; M.say('Cuff still up — deflate before moving the tube.', 'warn'); }
    const side = /^left/i.test(loc.chain[1].name) ? 'left' : 'right';
    T.side = side; T.setChain(T.chainFor(side));
    let u = loc.u - 3;
    if (u > T.uRes) { u = T.uRes; M.say('The tube stopped short of the scope tip — the bronchus is narrower than the tube.', 'warn'); }
    T.u = u; T.rebuild();
    if (side !== k.target) st.everWrong = true;
    this.changed();
    this.scopeIn(true);
    M.say(`Tube slid over the scope into the ${side} main bronchus. Scope at the tube tip: ${side === 'left' ? 'the split into upper and lower lobe should be ahead, about 1 cm away' : 'the bronchus intermedius ahead'}. Now the cuff.`, side === k.target ? 'ok' : 'warn');
  },

  cuff(d) {
    const M = this.M, T = this.T;
    const v = Math.max(0, Math.min(ISO.STube.MAX_ML, T.ml + d));
    if (v === T.ml) return;
    T.ml = v; T.rebuild(); M.st.listened = false;
    const c = T.classify(this.kase().target);
    let m = `Cuff ${v} mL`;
    if (!v) m += ' (deflated)';
    else if (!T.side) m += ' — the cuff is in the trachea: both lungs connected';
    else if (c.cp < 0) m += ' — part of the cuff is ABOVE the carina';
    else m += T.sealed() ? ' — sealed ✔' : ' — leaking';
    if (c.over) m += ' · far more than needed: the bronchial wall is at risk';
    M.say(m, c.over ? 'warn' : T.isolated() ? 'ok' : 'info');
  },

  listen() {
    const M = this.M, T = this.T, k = this.kase(), c = T.classify(k.target);
    M.st.listened = true;
    if (!T.side) { M.say('Breath sounds on BOTH sides — the tube is still in the trachea.', 'warn'); return; }
    const other = T.side === 'left' ? 'right' : 'left';
    if (!T.isolated()) { M.say(`Breath sounds ${T.side} good, ${other} still heard — ${c.cp < 0 ? 'the cuff straddles the carina' : 'the cuff leaks'}: the lungs are NOT separated.`, 'warn'); return; }
    let s = `${T.side === 'left' ? 'Left' : 'Right'} chest: breath sounds`;
    if (T.side === 'left') s += c.pos === 'deep' ? ' only at the base — the left upper lobe is blocked (tube in the lower lobe)' : ' all over';
    else s += c.rul ? ', but the right UPPER zone is silent (the cuff covers the upper lobe opening)' : ' all over';
    M.say(`${s}. ${other === 'left' ? 'Left' : 'Right'} chest: silent. Lungs separated${T.side !== k.target ? ' — but you are ventilating the BLEEDING side!' : ''}.`, T.side === k.target ? 'info' : 'warn');
  },

  // Saturation (bleeding cases): falls until the healthy lung is sealed off and ventilated alone.
  frame(dt) {
    const M = this.M, st = M.st, T = this.T, k = this.kase();
    if (M.phase !== 'place' || !k.bleed || !T) return;
    const c = T.classify(k.target);
    const iso = T.isolated();
    let goal, rate;
    if (iso && T.side === k.target) { goal = c.pos === 'deep' ? 90 : c.rul ? 90 : 96; rate = 0.9; if (st.isoAt === null) st.isoAt = st.t; }
    else if (iso) { goal = 60; rate = -0.6; }
    else { goal = 55; rate = st.real ? -0.3 : -0.15; }
    if (rate > 0) st.spo2 = Math.min(goal, st.spo2 + rate * dt);
    else st.spo2 = Math.max(goal, st.spo2 + rate * dt);
    st.low = Math.min(st.low, st.spo2);
    if (st.spo2 < 80 && !st.alarm) { st.alarm = true; FX.wrong(); M.say('SpO₂ under 80 % — separate the lungs now!', 'warn'); }
    if (st.spo2 > 85) st.alarm = false;
  },

  // Checked = the scope looking from the tube tip with the tube in a bronchus, for 1 s.
  watch(dt) {
    const M = this.M, T = this.T, st = M.st, sc = M.scope;
    if (!sc || !T.side) return;
    const loc = T.locate(sc.tip);
    if (loc.u > T.u - 8 && loc.u < T.u + 18) { st.seen += dt; if (st.seen > 1 && !st.checked) { st.checked = true; M.refresh(); } }
  },

  hud() {
    const sc = this.M.scope, f = Math.round(sc.flexDeg), r = Math.round(sc.rotDeg);
    return `<b>Scope (through the tube)</b><br>${sc.location}<br>`
      + `Tip ${f === 0 ? 'neutral' : Math.abs(f) + '° ' + (f > 0 ? 'up' : 'down')} · rotation ${r === 0 ? '0°' : Math.abs(r) + '° ' + (r > 0 ? 'cw' : 'acw')}<br>`
      + `${(Math.max(0, sc.depth) / 10).toFixed(1)} cm out of the tube`;
  },

  brief() {
    const M = this.M, pt = M.pt, k = this.kase(), real = M.choice.level === 'real';
    return ` ${k.ett.toFixed(1)} tube (outer ${ISO.STube.OD[k.ett]} mm), tip ${Math.round(-pt.ettU / 5) * 0.5} cm above the carina${real ? ' (about)' : ''}; its cuff top is 3.3 cm above its tip.`
      + ` CT: left main bronchus ${pt.lmbD.toFixed(1)} mm${real ? '' : `, ${Math.round(pt.lmbLen)} mm long; right upper lobe opening ${Math.round(pt.rmbLen + 4.5)} mm below the carina`}.`;
  },
  line() { const M = this.M; return `<b>${this.kase().ett.toFixed(1)} tube</b> into the ${this.kase().target} bronchus · ${M.choice.tech === 'blind' ? 'blind' : 'fibreoptic-guided'}`; },

  steps() {
    const M = this.M, T = this.T, st = M.st, ph = M.phase, k = this.kase();
    const done = (x) => (x ? ' class="done"' : '');
    if (ph === 'setup') return ['<li>Choose the patient and the technique</li>', '<li>Press Start</li>'];
    const c = T.classify(k.target), inS = T.side === k.target;
    const s = [];
    if (M.choice.tech === 'fob') s.push(`<li${done(inS)}>Scope into the ${k.target.toUpperCase()} main bronchus (the healthy side) → railroad the tube</li>`);
    else { if (k.target === 'left') s.push(`<li${done(st.turnedLeft || inS)}>Turn the tube 90° left and the head to the right</li>`); s.push(`<li${done(inS)}>Push the tube in past the carina — then look where it went</li>`); }
    s.push(`<li${done(c.pos === 'ideal' || c.pos === 'ok' || (k.target === 'right' && c.pos === 'ideal'))}>Depth: whole cuff below the carina${k.target === 'left' ? ', tip above the lobe split' : ''}</li>`);
    s.push(`<li${done(T.isolated())}>Cuff up until it seals (small volume)</li>`);
    s.push(`<li${done(st.checked)}>Look from the tube tip after the last change</li>`);
    s.push(`<li${done(st.listened)}>Listen: healthy side ventilated, bleeding side silent</li>`);
    s.push(`<li${done(ph === 'done')}>Finish</li>`);
    return s;
  },

  status() {
    const M = this.M, T = this.T, st = M.st, k = this.kase(), real = M.choice.level === 'real';
    const where = !T.side ? 'in the trachea' : `${T.side} bronchus, ${Math.round(T.u)} mm past the carina`;
    const sp = Math.round(st.spo2);
    const c = T.classify(k.target);
    return `Tube tip: <b>${where}</b><br>Cuff: <b>${T.ml} mL</b>${T.ml && T.side ? (T.isolated() ? ' (sealed in the bronchus)' : ' (NOT separating)') : ''}`
      + (!real && T.side ? `<br>Cuff top ${c.cp >= 0 ? Math.round(c.cp) + ' mm below' : Math.round(-c.cp) + ' mm ABOVE'} the carina` : '')
      + (k.bleed ? `<br>SpO₂ <b class="${sp < 85 ? 'i-alarm' : ''}">${sp} %</b>` : '');
  },

  actions(B, row) {
    const M = this.M, T = this.T, st = M.st, k = this.kase();
    let h = '<div class="c-label">Tube</div>';
    h += row(B('out10', '&#9650; Out 1'), B('out5', 'Out 0.5'), B('in5', 'In 0.5'), B('in10', '&#9660; In 1'));
    if (M.choice.tech === 'fob') h += row(B('rail', '&#10140; Railroad the tube over the scope'));
    else if (k.target === 'left') h += row(B('tleft', st.turnedLeft ? 'Tube + head back to neutral' : '&#8634; Turn tube 90° left + head right', { cls: st.turnedLeft ? 'on' : '' }));
    h += '<div class="c-label">Cuff</div>' + row(B('cdn', '&minus; 0.5 mL'), B('cup', '+ 1 mL'), B('c0', 'Deflate', { dis: !T.ml }));
    h += '<div class="c-label">Check</div>' + row(B('home', '&#10226; Scope to the tube tip'), B('listen', '&#127897; Listen'));
    h += row(B('finish', '&#10004; Finish', { cls: 'c-primary' }));
    return h;
  },

  noview() { return ''; },

  schema(line, dot) {
    const T = this.T; if (!T) return;
    const P = []; for (let u = T.u - 70; u <= T.u; u += 2) P.push(T.center(u));
    line(P, T.od, 'rgba(226,234,238,0.45)');
    for (let u = T.cuffA(); u > T.cuffB(); u -= 1) line([T.center(u), T.center(u - 1)], 2 * Math.max(T.cuffR(u), T.r), 'rgba(160,205,255,0.7)');
  },
  legend: 'grey = tube · pale blue = cuff · yellow = scope',

  finish() {
    const M = this.M, T = this.T, st = M.st, k = this.kase();
    const c = T.classify(k.target);
    const rows = [], tips = [];
    const pen = (label, p) => rows.push({ label, points: -p });
    const ok = (label) => rows.push({ label, points: 0 });
    let cap = 100, head;
    const cpTxt = c.cp >= 0 ? `${Math.round(c.cp)} mm below the carina` : `${Math.round(-c.cp)} mm ABOVE the carina`;
    switch (c.pos) {
      case 'ideal':
        if (T.side === 'right') { ok(`In the right main bronchus, cuff top ${cpTxt}`); head = 'Right lung protected ✔';
          tips.push('As expected the cuff covers the right upper lobe opening: you ventilate two lobes, the saturation settles around 90 %. Next step when stable: a blocker in the left main bronchus, or a double-lumen tube, frees the right upper lobe.'); }
        else { ok(`In the left main bronchus, cuff top ${cpTxt}, tip ${Math.round(c.split)} mm above the lobe split`); head = 'Left lung protected ✔'; }
        break;
      case 'ok': pen(`A little deep — cuff top ${cpTxt}, tip ${Math.round(c.split)} mm above the lobe split`, 5); head = 'Protected (a little deep)'; break;
      case 'deep': pen(T.side === 'left' ? 'TOO DEEP — tube in the left lower lobe: the left upper lobe is blocked' : 'TOO DEEP — past the middle lobe', 25); cap = 60; head = 'Too deep ✖';
        tips.push('Looking from the tube tip, the split into upper and lower lobe must be AHEAD of you (about 1 cm). If you see only one lobe\'s segments, pull back.'); break;
      case 'shallow': pen(`Cuff top ${cpTxt} — it straddles the carina: the lungs are NOT separated`, 40); cap = 40; head = 'Not separated ✖';
        tips.push('The cuff is 2.4 cm long and starts ~1 cm above the tip: the tip must be at least 3.3 cm past the carina. Watch from the tip: pull back until the carina just appears, then advance about 3.5 cm.'); break;
      case 'wrong': pen(`Tube in the ${T.side} bronchus — the BLEEDING side`, 60); cap = 20; head = 'Wrong side ✖';
        tips.push(`You go into the HEALTHY lung (the ${k.target}) — the opposite of a blocker. ${M.choice.tech === 'blind' ? 'A blindly pushed tube goes right most of the time: the fibreoptic scope makes the side certain.' : 'In the picture the patient\'s left is on the RIGHT.'}`); break;
      case 'trachea': pen('Tube still in the trachea — no separation', 50); cap = 30; head = 'Not in a bronchus ✖'; break;
    }
    if (T.side) {
      if (!T.ml) { pen('Cuff not inflated — no separation', 30); cap = Math.min(cap, 50); }
      else if (c.over) { pen(`Cuff over-filled (${T.ml} mL; ≈ ${T.need().toFixed(1)} seals) — bronchial injury risk`, 10); tips.push('In a bronchus a high-volume cuff seals with very little air. Add it slowly and stop as soon as the leak stops.'); }
      else if (!T.sealed()) pen(`Cuff leaking (${T.ml} of ≈ ${T.need().toFixed(1)} mL)`, 15);
      else ok(`Cuff sealed with ${T.ml} mL`);
    }
    if (k.bleed) {
      const low = Math.round(st.low);
      if (low < 70) { pen(`Lowest SpO₂ ${low} %`, 20); tips.push('In massive haemoptysis every second counts: the scope makes the side certain in seconds — go straight for the healthy bronchus.'); }
      else if (low < 80) pen(`Lowest SpO₂ ${low} %`, 10);
      else ok(`Lowest SpO₂ ${low} %`);
    }
    if (st.forced) pen(`Pushed against resistance ${st.forced}×`, Math.min(20, 10 * st.forced));
    if (st.movedInflated) pen(`Moved with the cuff up (${st.movedInflated}×)`, Math.min(12, 3 * st.movedInflated));
    if (!st.checked) pen('Not checked with the scope after the last change', 10); else ok('Checked from the tube tip');
    if (!st.listened) pen('Did not listen after the last change', 5); else ok('Listened');
    if (st.everWrong && c.pos !== 'wrong') tips.push(`The tube went to the wrong side at first. ${M.choice.tech === 'blind' ? 'That is the usual result of blind pushing.' : ''}`);
    const t = Math.round(st.t);
    if (t > 240) pen(`Time ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} (over 4 min)`, Math.min(10, Math.floor((t - 240) / 30) + 1));
    else ok(`Time ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`);
    if (!tips.length) tips.push('Clean and quick. Try the small woman (a window of a few mm), the left-sided bleed (the right upper lobe problem), or the blind technique.');
    return { head, rows, tips, cap };
  },
};
