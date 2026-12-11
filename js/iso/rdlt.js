// rdlt.js — 8e-2: RIGHT double-lumen tube on the lung-isolation page (iso.html). Device controller used by
// ISO.Main (js/iso/main.js) when the "Right DLT" device chip is on; the tube itself is js/iso/rtube.js.
//
// When a right tube: the LEFT main bronchus must stay free — left pneumonectomy, left sleeve resection, a tumour
// in / an aneurysm pressing on the left main bronchus. The catch: the right upper lobe (RUL) opening is ~2 cm below
// the carina, so the slot in the bronchial limb must face it. You:
//   1. get the bronchial limb into the RIGHT main bronchus (blind: turn 90° right and advance; or fibreoptic:
//      scope down the bronchial lumen into the right main bronchus, railroad the tube),
//   2. tracheal cuff up, then check with the scope:
//        tracheal lumen  — carina in view, the blue cuff top just inside the right main bronchus, left main free;
//        bronchial lumen — scope past the slot: the RUL opening must show THROUGH the slot (twist / move to line up),
//   3. bronchial cuff under vision, listen (clamp each side), turn lateral, look again (it moves), finish.
// One-lung ventilation of the right lung then depends on the RUL: a blocked RUL = a third of that lung lost.

window.ISO = window.ISO || {};

ISO.RDLT = {
  id: 'rdlt',
  label: 'Right DLT',
  sub: 'right double-lumen tube · slot onto the right upper lobe',
  CASES: [
    { id: 'pneum', name: 'Left pneumonectomy', op: 'Left pneumonectomy (central tumour)', pt: 'std',
      desc: 'The tumour reaches into the LEFT main bronchus: a left tube would sit in the tumour and be cut across by the surgeon. Place a RIGHT double-lumen tube and line its slot up with the right upper lobe.' },
    { id: 'small', name: 'Small woman', op: 'Left sleeve upper lobectomy', pt: 'small',
      desc: 'The surgeon will cut and re-join the left main bronchus. Small woman: her bronchus intermedius is narrow — a big tube stops before the slot reaches the upper lobe.' },
    { id: 'short', name: 'Short right main bronchus', op: 'Descending thoracic aortic aneurysm repair', pt: 'std', shortR: true,
      desc: 'The aneurysm presses on the left main bronchus. CT: the right upper lobe comes off only about 1 cm below the carina. With the slot on the opening the cuff top reaches the carina — little room for error.' },
  ],
  TECHS: [
    { k: 'tech', v: 'blind', html: 'Blind<small>turn 90° RIGHT and advance</small>' },
    { k: 'tech', v: 'fob', html: 'Fibreoptic-guided<small>scope into the right main bronchus, railroad</small>' },
  ],
  SIZES: [35, 37, 39, 41],

  M: null,
  kase() { return this.CASES.find((k) => k.id === this.M.choice.kase) || this.CASES[0]; },

  newPatient() {
    const M = this.M, k = this.kase(), real = M.choice.level === 'real';
    const pt = DLT.Tree.patient(k.pt, M.choice.level);
    // Tree value; the opening's centre ends up ~4.5 mm further down (branch geometry) → about 1.2 cm from the carina.
    if (k.shortR) pt.rmbLen = real ? 6.5 + Math.random() * 2 : 7.5;
    pt.rmbD = 15 * pt.s;
    M.pt = pt;
    if (!this.SIZES.includes(M.choice.fr)) M.choice.fr = pt.chartFr;
  },

  begin() {
    const M = this.M, pt = M.pt, real = M.choice.level === 'real';
    const fr = this.SIZES.includes(M.choice.fr) ? M.choice.fr : pt.chartFr;
    this.T = ISO.RTube.create(M.scene, M.airway, fr, pt.rmbD);
    this.T.u = -35; this.T.rebuild();
    M.st = { t: 0, rotated: false, checkedT: false, checkedB: false, seenT: 0, seenB: 0, listened: false, turned: false,
      move: 0, movedInflated: 0, blindCuff: false, forced: 0, atRes: false, hits: 0, wasHit: false, everWrong: false, real };
    M.phase = 'place';
    this.mode = 'off';
    if (M.choice.tech === 'fob') this.setMode('bronch', true);
    M.say(M.choice.tech === 'fob' ? 'Tube through the cords, stylet out. The scope is down the BRONCHIAL lumen: steer it into the RIGHT main bronchus, then railroad the tube.'
      : 'Tube through the cords, stylet out, tip in the trachea. Turn it 90° to the RIGHT and advance.', 'info');
  },

  dispose() { if (this.T) { this.T.dispose(); this.T = null; } this.mode = 'off'; },
  collider() { return this.mode === 'trach' ? this.T : null; },

  setMode(mode, quiet) {
    const M = this.M, T = this.T;
    this.mode = mode;
    if (mode === 'off') { M.scope = null; if (!quiet) M.say('Scope out.', 'info'); return; }
    M.makeScope(mode === 'trach' ? T.portView(M.scopeCfg.tipRadius) : T.tipView());
    if (!quiet) M.say(mode === 'trach' ? 'Scope down the TRACHEAL lumen: it comes out above the carina, beside the bronchial limb.'
      : 'Scope down the BRONCHIAL lumen: it starts above the side slot — advance slowly and look at the slot on your RIGHT (the patient\'s right is on the LEFT of the picture).', 'info');
  },

  act(a) {
    const M = this.M, T = this.T, st = M.st;
    switch (a) {
      case 'trach': case 'bronch': this.setMode(a); break;
      case 'scopeout': this.setMode('off'); break;
      case 'rotate': st.rotated = true; M.say('Tube turned 90° to the RIGHT (clockwise, seen from above): the bronchial tip now points to the right main bronchus.', 'info'); break;
      case 'in10': this.move(10); break;
      case 'in5': this.move(5); break;
      case 'out5': this.move(-5); break;
      case 'out10': this.move(-10); break;
      case 'twl': T.err -= 15; T.rebuild(); this.changed(); this.rehome(); M.say('Tube twisted 15° anticlockwise.', 'info'); break;
      case 'twr': T.err += 15; T.rebuild(); this.changed(); this.rehome(); M.say('Tube twisted 15° clockwise.', 'info'); break;
      case 'rail': this.railroad(); break;
      case 'tcuff': M.phase = 'check'; M.say('Tracheal cuff up. Now prove where the tube is: tracheal lumen first, then the bronchial lumen and the slot.', 'info'); if (this.mode === 'off') this.setMode('trach', true); break;
      case 'cuffup': this.cuff(0.5); break;
      case 'cuffdown': this.cuff(-0.5); break;
      case 'cuff0': this.cuff(-T.cuffB); break;
      case 'listen': this.listen(); break;
      case 'turn': this.turn(); break;
      default: return false;
    }
    return true;
  },

  changed() { const st = this.M.st; st.checkedT = st.checkedB = false; st.seenT = st.seenB = 0; st.listened = false; },
  rehome() { if (this.mode !== 'off') this.setMode(this.mode, true); },

  move(d) {
    const M = this.M, T = this.T, st = M.st, real = st.real;
    if (T.cuffB >= 0.5) { st.movedInflated++; M.say(`Moved with ${T.cuffB} mL in the bronchial cuff — deflate it before moving the tube.`, 'warn'); }
    let u = T.u + d;
    if (d > 0 && !T.side && T.u < 0 && u >= 0) {
      const side = st.rotated ? (real && Math.random() < 0.15 ? 'left' : 'right') : (Math.random() < 0.5 ? 'right' : 'left');
      T.side = side; T.setChain(T.chainFor(side));
      T.err = st.rotated ? (Math.random() * 2 - 1) * (real ? 35 : 10) : (Math.random() * 2 - 1) * 60;
      if (side !== 'right') st.everWrong = true;
    }
    if (T.side && u > T.uRes) {
      u = T.uRes;
      if (st.atRes && d > 0) { st.forced++; M.say('You pushed against resistance — that is how a bronchus tears. Too big a tube for this bronchus: pull back, or choose a smaller size.', 'warn'); FX.wrong(); }
      else M.say('Gentle resistance: the limb is as deep as it will go.', 'info');
      st.atRes = true;
    } else st.atRes = false;
    u = Math.max(-60, u);
    if (T.side && u < -2) { T.side = null; T.setChain([M.airway.branches[0]]); }
    T.u = u; T.rebuild();
    this.changed(); this.rehome();
  },

  railroad() {
    const M = this.M, T = this.T, st = M.st;
    if (this.mode !== 'bronch' || !M.scope) { M.say('The scope must be down the BRONCHIAL lumen and out in front of the tube.', 'info'); return; }
    const loc = T.locate(M.scope.tip);
    if (!loc || loc.u < 15 || loc.chain.length < 2) { M.say('Put the scope at least 1.5 cm into the main bronchus first, then railroad.', 'info'); return; }
    const side = /^left/i.test(loc.chain[1].name) ? 'left' : 'right';
    T.side = side; T.setChain(T.chainFor(side));
    T.u = Math.min(T.uRes, loc.u - 2);
    T.err = (Math.random() * 2 - 1) * (st.real ? 30 : 10);
    if (side !== 'right') st.everWrong = true;
    T.rebuild(); this.changed();
    this.setMode('bronch', true);
    M.say(`Tube slid over the scope into the ${side} main bronchus. Scope back above the slot — look for the right upper lobe through it, then tracheal cuff up.`, side === 'right' ? 'ok' : 'warn');
  },

  cuff(d) {
    const M = this.M, T = this.T, st = M.st;
    const v = Math.max(0, Math.min(ISO.RTube.MAX_ML, T.cuffB + d));
    if (v === T.cuffB) return;
    if (v > T.cuffB && !(this.mode === 'trach' && M.carinaVisible)) st.blindCuff = true;
    T.cuffB = v; T.rebuild(); st.listened = false;
    const c = T.classify(this.kase().shortR);
    let m = `Bronchial cuff ${v} mL`;
    if (!v) m += ' (deflated)';
    else if (!T.side) m += ' — it is in the trachea';
    else m += T.sealed() ? ' — sealed ✔' : ' — not sealing yet';
    if (c.hern) m += ' · the cuff is bulging over the carina!';
    M.say(m, c.hern ? 'warn' : T.sealed() ? 'ok' : 'info');
  },

  listen() {
    const M = this.M, T = this.T, st = M.st, c = T.classify(this.kase().shortR);
    st.listened = true;
    if (!T.side) { M.say('Clamp either side: both lungs still move — the bronchial limb is in the TRACHEA.', 'warn'); return; }
    if (T.side === 'left') { M.say('Clamp tracheal: only the LEFT chest moves. Clamp bronchial: only the RIGHT. The limb is in the LEFT main bronchus — the wrong side for this operation.', 'warn'); return; }
    const up = c.f >= 0.8 ? 'good in the right upper zone too' : c.f >= 0.3 ? 'right upper zone QUIET (upper lobe partly blocked)' : 'right upper zone SILENT — the upper lobe is blocked';
    const leak = T.cuffB && !T.sealed() ? ' A leak: some air reaches the left side.' : !T.cuffB ? ' Cuff down: air goes both ways.' : '';
    const left = c.hern || c.cp < -2 ? 'LEFT chest moves poorly, pressure high — the cuff bulges over the carina into the left main bronchus.' : 'left chest moves well.';
    M.say(`Clamp tracheal (right lung only): right lower zone good, ${up}.${leak} Clamp bronchial (left lung only): ${left}`, c.f >= 0.8 && !c.hern ? 'info' : 'warn');
  },

  turn() {
    const M = this.M, T = this.T, st = M.st;
    if (st.turned) return;
    st.turned = true;
    let d = 0, e = 0;
    if (!st.real) { d = -6; e = 15; }
    else { const r = Math.random(); if (r < 0.5) { d = -(4 + Math.random() * 5); e = (Math.random() < 0.5 ? -1 : 1) * (5 + Math.random() * 15); } else if (r < 0.7) { d = 2 + Math.random() * 2; e = (Math.random() * 2 - 1) * 8; } else e = (Math.random() * 2 - 1) * 5; }
    if (T.side) { T.u = Math.max(0.5, T.u + d); T.err += e; T.rebuild(); }
    st.move = d;
    this.changed(); this.rehome();
    M.say('Patient turned to the right-side-up lateral position. Double-lumen tubes move on turning — and a right tube\'s slot is unforgiving. Look again.', 'info');
  },

  // Looking: tracheal lumen with the carina in view for 1 s; bronchial lumen with the scope at the slot for 1 s.
  watch(dt) {
    const M = this.M, T = this.T, st = M.st, sc = M.scope;
    if (!sc || !T.side) return;
    if (this.mode === 'trach' && M.carinaVisible) { st.seenT += dt; if (st.seenT > 1 && !st.checkedT) { st.checkedT = true; M.refresh(); } }
    if (this.mode === 'bronch') {
      const loc = T.locate(sc.tip), su = T.u - ISO.RTube.SLOT_C;
      const near = T.side === 'right' ? Math.abs(loc.u - su) < 7 : loc.u > T.u - 14;
      if (near) { st.seenB += dt; if (st.seenB > 1 && !st.checkedB) { st.checkedB = true; M.refresh(); } }
    }
  },

  hud() {
    const sc = this.M.scope, f = Math.round(sc.flexDeg), r = Math.round(sc.rotDeg);
    return `<b>Scope · ${this.mode === 'trach' ? 'tracheal' : 'bronchial'} lumen</b><br>${sc.location}<br>`
      + `Tip ${f === 0 ? 'neutral' : Math.abs(f) + '° ' + (f > 0 ? 'up' : 'down')} · rotation ${r === 0 ? '0°' : Math.abs(r) + '° ' + (r > 0 ? 'cw' : 'acw')}`;
  },

  teeth(u) { return ((this.M.pt.carinaAtTeeth + u) / 10).toFixed(1); },

  brief() {
    const M = this.M, pt = M.pt, real = M.choice.level === 'real';
    return ` CT: right main bronchus ${pt.rmbD.toFixed(1)} mm wide${real ? '' : `, right upper lobe opening ${Math.round(pt.rmbLen + 4.5)} mm below the carina`}.`
      + (real ? '' : ` Usual size: <b>${pt.chartFr} Fr</b>; depth ≈ ${pt.formulaCm} cm.`);
  },
  line() { const M = this.M; return `<b>${this.T ? this.T.fr : M.choice.fr} Fr</b> right DLT · ${M.choice.tech === 'blind' ? 'blind' : 'fibreoptic-guided'}`; },

  steps() {
    const M = this.M, T = this.T, st = M.st, ph = M.phase, k = this.kase();
    const done = (x) => (x ? ' class="done"' : '');
    if (ph === 'setup') return ['<li>Choose the patient, the size and the technique</li>', '<li>Press Start</li>'];
    const c = T.classify(k.shortR), inR = T.side === 'right';
    const s = [];
    if (M.choice.tech === 'blind') {
      s.push(`<li${done(st.rotated)}>Turn the tube 90° to the RIGHT</li>`);
      s.push(`<li${done(inR)}>Advance into the right main bronchus (≈ ${M.pt.formulaCm} cm, or gentle resistance)</li>`);
    } else {
      s.push(`<li${done(inR)}>Scope into the RIGHT main bronchus → railroad the tube</li>`);
    }
    s.push(`<li${done(ph !== 'place')}>Tracheal cuff up</li>`);
    s.push(`<li${done(st.checkedT)}>Tracheal lumen: carina, blue cuff top just inside the right main bronchus, left main free</li>`);
    s.push(`<li${done(st.checkedB && c.f >= 0.8)}>Bronchial lumen: the right upper lobe opening seen THROUGH the slot (move / twist)</li>`);
    s.push(`<li${done(T.sealed() && !c.hern)}>Bronchial cuff under vision until it seals</li>`);
    s.push(`<li${done(st.listened)}>Clamp-and-listen: right upper zone too</li>`);
    s.push(`<li${done(st.turned)}>Turn to lateral</li>`);
    s.push(`<li${done(st.turned && st.checkedB && st.checkedT)}>Look again through both lumens</li>`);
    s.push(`<li${done(ph === 'done')}>Finish</li>`);
    return s;
  },

  status() {
    const M = this.M, T = this.T, real = M.choice.level === 'real';
    const c = T.classify(this.kase().shortR);
    let slot = '';
    if (!real && T.side === 'right') slot = `<br>Slot: ${Math.abs(c.slotOff) < 1 ? 'level with' : `${Math.abs(Math.round(c.slotOff))} mm ${c.slotOff < 0 ? 'ABOVE' : 'BELOW'}`} the RUL opening, turned ${Math.round(Math.abs(c.err))}° ${c.err > 0 ? 'anterior' : c.err < 0 ? 'posterior' : ''}`;
    return `Depth at the teeth: <b>${this.teeth(T.u)} cm</b> · ${T.fr} Fr<br>`
      + `Bronchial cuff: <b>${T.cuffB} mL</b>${T.cuffB && T.side ? (T.sealed() ? ' (sealed)' : ' (leak)') : ''}<br>`
      + `Scope: ${this.mode === 'off' ? 'out' : this.mode === 'trach' ? 'tracheal lumen' : 'bronchial lumen'}${slot}`;
  },

  actions(B, row) {
    const M = this.M, T = this.T, st = M.st, m = this.mode, ph = M.phase;
    const scopeRow = row(B('trach', 'Scope: tracheal', { cls: m === 'trach' ? 'on' : '' }), B('bronch', 'Scope: bronchial', { cls: m === 'bronch' ? 'on' : '' }), B('scopeout', 'Scope out', { dis: m === 'off' }));
    let h = '';
    if (ph === 'place') {
      if (M.choice.tech === 'blind') {
        h += row(B('rotate', '&#8635; Turn 90° right', { dis: st.rotated }));
        h += row(B('out5', '&#9650; Out 0.5'), B('in5', '&#9660; In 0.5'), B('in10', '&#9660; In 1 cm'));
      } else {
        h += scopeRow + row(B('rail', '&#10140; Railroad the tube over the scope', { dis: m !== 'bronch' }));
      }
      h += row(B('tcuff', 'Tracheal cuff up · check &#9654;', { cls: 'c-primary', dis: T.u < -40 }));
      return h;
    }
    h += scopeRow;
    h += '<div class="c-label">Bronchial cuff</div>' + row(B('cuffdown', '&minus; 0.5 mL'), B('cuffup', '+ 0.5 mL'), B('cuff0', 'Deflate', { dis: !T.cuffB }));
    h += '<div class="c-label">Tube</div>' + row(B('out10', '&#9650; Out 1'), B('out5', 'Out 0.5'), B('in5', 'In 0.5'), B('in10', '&#9660; In 1'));
    h += row(B('twl', '&#8634; Twist 15°', { title: 'Twist the tube 15° anticlockwise (seen from above)' }), B('twr', 'Twist 15° &#8635;', { title: 'Twist the tube 15° clockwise' }));
    h += '<div class="c-label">Check</div>' + row(B('listen', '&#127897; Clamp &amp; listen'), B('turn', 'Turn to lateral', { dis: st.turned }));
    h += row(B('finish', '&#10004; Position confirmed — finish', { cls: 'c-primary' }));
    return h;
  },

  noview() {
    const M = this.M, T = this.T, ph = M.phase;
    const big = (a, label, sub) => `<button class="d-nv-btn" data-a="${a}">${label}<small>${sub}</small></button>`;
    if (ph === 'place') return `<div class="d-nv-title">Laryngoscopy — tube through the cords</div><div class="d-depth">${this.teeth(T.u)} cm</div>`
      + `<small>at the teeth${M.st.rotated ? ' · turned 90° right' : ''}</small>`
      + `<div class="d-nv-next">Next: ${!M.st.rotated ? 'Press <b>Turn 90° right</b>' : 'Advance with <b>In 1 cm / In 0.5</b>, then <b>Tracheal cuff up</b>'}</div>`;
    return '<div class="d-nv-title">Scope out of the tube</div><div class="d-nv-next">Put the scope down one lumen to see inside:</div>'
      + `<div class="d-nv-row">${big('trach', '&#128301; Tracheal lumen', 'carina and the blue cuff top')}${big('bronch', '&#128301; Bronchial lumen', 'the slot and the upper lobe')}</div>`;
  },

  // Front-view drawing of the tube (main.js draws the tree).
  schema(line, dot) {
    const T = this.T; if (!T) return;
    const C = []; for (let u = T.u - 60; u <= T.u; u += 1.5) C.push(T.center(u));
    line(C, T.limbOD, 'rgba(226,234,238,0.45)');
    for (let u = T.u - ISO.RTube.CUFF_D; u > T.u - ISO.RTube.CUFF_TOP - T.herniation(); u -= 1) line([T.center(u), T.center(u - 1)], 2 * Math.max(T.cuffR(u), T.limbR), 'rgba(42,107,224,0.75)');
    if (T.side === 'right') dot(T.center(T.u - ISO.RTube.SLOT_C).addScaledVector(T.slotDir(T.u - ISO.RTube.SLOT_C), T.limbR), '#ffb347');
  },
  legend: 'grey = tube · blue = cuff · orange = slot · yellow = scope',

  finish() {
    const M = this.M, T = this.T, st = M.st, k = this.kase();
    const c = T.classify(k.shortR);
    const rows = [], tips = [];
    const pen = (label, p) => rows.push({ label, points: -p });
    const ok = (label) => rows.push({ label, points: 0 });
    let cap = 100, head;
    const cpTxt = c.cp >= 0 ? `${Math.round(c.cp)} mm below the carina` : `${Math.round(-c.cp)} mm ABOVE the carina`;
    const offTxt = `slot ${Math.abs(Math.round(c.slotOff))} mm ${c.slotOff < 0 ? 'above' : 'below'} the opening, turned ${Math.round(Math.abs(c.err))}°`;
    switch (c.pos) {
      case 'ideal': ok(`Position: slot on the right upper lobe, cuff top ${cpTxt}`); head = 'Right DLT in place ✔';
        if (c.cp < -1) tips.push('Short right main bronchus: with the slot on the upper lobe the cuff top touches the carina. That was the best possible — watch it closely, it can bulge into the left main bronchus.');
        break;
      case 'rulpartial': pen(`Right upper lobe PARTLY blocked (${offTxt}) — one-lung ventilation: SpO₂ 91 %`, 15); head = 'In the right bronchus — upper lobe partly blocked';
        tips.push('Through the bronchial lumen the right upper lobe opening must fill the slot. Move the tube in or out by 0.5 cm and twist it until you see the three segment openings through the window.'); break;
      case 'rulblocked': pen(`Right upper lobe BLOCKED (${offTxt}) — one-lung ventilation: SpO₂ 85 %`, 30); cap = 60; head = 'Right upper lobe blocked ✖';
        tips.push('With the upper lobe blocked, one-lung ventilation runs on two lobes: the saturation falls as soon as the surgeon starts. The slot must face the opening — check through the bronchial lumen after every move and after turning.'); break;
      case 'shallow': pen(`Too shallow — cuff top ${cpTxt}: it bulges over the carina into the left main bronchus`, 25); cap = 60; head = 'Too shallow ✖';
        tips.push('Through the tracheal lumen the top of the blue cuff should sit just inside the right main bronchus. Over the carina it narrows the left main bronchus — and for a left pneumonectomy the surgeon staples right there.'); break;
      case 'wrong': pen('Bronchial limb in the LEFT main bronchus', 50); cap = 30; head = 'Wrong side ✖';
        tips.push('The left main bronchus is exactly where the surgeon works. In the picture the patient\'s right is on the LEFT. Pull back into the trachea, turn the tube to the right and re-advance — or railroad over the scope placed in the right main bronchus.'); break;
      case 'trachea': pen('Bronchial limb in the trachea — no lung separation', 50); cap = 30; head = 'Not in a bronchus ✖'; break;
    }
    if (T.side) {
      if (!T.cuffB) { pen('Bronchial cuff not inflated — no separation', 30); cap = Math.min(cap, 50); }
      else if (c.hern) pen(`Bronchial cuff over-filled (${T.cuffB} mL) — bulging over the carina`, 10);
      else if (!T.sealed()) { pen(`Bronchial cuff leaking (${T.cuffB} of ≈ ${T.need.toFixed(1)} mL)`, 15); tips.push('A right main bronchus is wide: the bronchial cuff needs a little more air than on the left. Add 0.5 mL at a time while watching from the tracheal lumen.'); }
      else ok(`Bronchial cuff sealed with ${T.cuffB} mL`);
    }
    if (st.forced) { pen(`Pushed against resistance ${st.forced}×`, Math.min(20, 10 * st.forced)); tips.push('Resistance means the tube is too big for the bronchus. Pushing harder is how bronchial tears happen — choose a smaller size.'); }
    if (st.blindCuff) pen('Cuff inflated without watching it from the tracheal lumen', 5);
    if (st.movedInflated) pen(`Moved with the bronchial cuff up (${st.movedInflated}×)`, Math.min(12, 3 * st.movedInflated));
    if (!st.listened) pen('No clamp-and-listen after the last change', 5); else ok('Clamp-and-listen done');
    if (!st.checkedT) pen('No look through the tracheal lumen after the last change', 10); else ok('Tracheal lumen checked');
    if (!st.checkedB) { pen('No look at the slot through the bronchial lumen after the last change', 15); tips.push('The tracheal lumen cannot show the slot. Only the bronchial lumen proves the right upper lobe is open.'); }
    else ok('Slot checked through the bronchial lumen');
    if (!st.turned) pen('Not turned to lateral / not re-checked after turning', 10);
    if (st.hits > 4) pen(`Scope hit the walls ${st.hits}×`, Math.min(8, st.hits - 4));
    const t = Math.round(st.t);
    if (t > 300) pen(`Time ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} (over 5 min)`, Math.min(10, Math.floor((t - 300) / 30) + 1));
    else ok(`Time ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`);
    if (!tips.length) tips.push('Clean placement. Try the short right main bronchus, the small woman (size matters), or Real-life, where the tube twists on turning.');
    return { head, rows, tips, cap };
  },
};
