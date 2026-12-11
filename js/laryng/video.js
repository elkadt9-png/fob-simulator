// video.js — 8f-2: VIDEO LARYNGOSCOPY on the laryngoscopy page. Two video blades:
//   vmac  — Macintosh-shaped video blade: a better view than direct, a normal "hockey-stick" stylet works, a bougie
//           works, and you can still look directly into the mouth when the camera is soiled.
//   hyper — hyperangulated video blade: the camera sees round the tongue (grade 1–2 in most patients, little head
//           movement needed) — but "seeing is not intubating": the tube must make a sharp turn up to the glottis.
// The teaching points it simulates (ASSUMPTIONS, the user checks them):
//   · watch the tube go into the mouth, THEN look at the screen (a rigid styletted tube pushed in blind injures the
//     tonsillar pillar / palate: here 40 % in Real-life);
//   · hyperangulated blade: the stylet must be shaped to the blade's curve (60–90°); a hockey-stick stylet aims the
//     tip below the glottis (toward the arytenoids / oesophagus), no stylet cannot make the turn at all;
//   · don't get too close: with the blade fully seated the glottis fills the screen and the tube cannot be aimed up to
//     it — pull back so the glottis sits in the upper half of the screen;
//   · at the cords the tube's tip catches on the front wall of the trachea (Real-life 70 %): pull the stylet back
//     4–5 cm while advancing the tube off it (or turn the tube 90° clockwise); pushing injures;
//   · lens fog at insertion (unless warmed / anti-fog: Real-life 50 %) clears in ~8 s; fluid over the lens = a brown
//     blur that suction does not clear: blade out and wipe, or look directly (Mac-shaped blade only).
// Tube on the screen: tx = left/right offset of its tip from the glottis (turning the tube moves it), ty = how far
// below (posterior to) the glottis it aims (set by the stylet, the blade distance and the patient).

window.LARYNG = window.LARYNG || {};

LARYNG.Video = {
  is(m) { return !!m && (m.dev === 'vmac' || m.dev === 'hyper'); },
  NAME: { mac: 'Macintosh (direct)', vmac: 'Video Macintosh', hyper: 'Hyperangulated video' },
  // how far below the glottis the tube aims, by blade and stylet shape
  MIS: { hyper: { curved: 0, hockey: 0.32, none: 0.6 }, vmac: { curved: 0.06, hockey: 0, none: 0.24 } },
  close(m) { return m.dev === 'hyper' && m.depth > m.V - 4 && m.F > 0.6; },
  // screen magnification: the closer the camera to the larynx, the bigger it looks
  zoom(m) { return 1 + 0.7 * Math.max(0, Math.min(1, (m.depth - (m.V - 30)) / 30)); },
  aim(main) { const m = main.m; return this.MIS[m.dev][m.stylet] + (this.close(m) ? 0.25 : 0) + (m.k.id === 'as' ? 0.08 : 0); },

  onInsert(main) {
    const m = main.m;
    if (!this.is(m)) return;
    m.vt = null; m.lensDirty = false; m.direct = false; main.st.soilT = 0;
    m.fog = !m.antifog && (main.real() ? Math.random() < 0.5 : true) ? 1 : 0;
    if (m.fog) m.fogSeen = true;
    if (m.fog) setTimeout(() => { if (main.m === m && m.in && m.fog > 0.5) main.say('The screen is milky — the lens has fogged. It clears in a few seconds as it warms (next time: warm it, or anti-fog).', 'info'); }, 300);
  },

  tick(main, dt) {
    const m = main.m, st = main.st;
    if (!this.is(m) || !m.in) return;
    if (m.fog) m.fog = Math.max(0, m.fog - dt / 8);
    if (m.fluid > 0.5 && !m.lensDirty) {
      st.soilT = (st.soilT || 0) + dt;
      if (st.soilT > 1.2) { m.lensDirty = true; st.soiled = true; main.say(`Fluid has covered the camera lens: only a brown blur. Suction will not clean it — ${m.dev === 'vmac' ? 'look directly into the mouth, or ' : ''}blade out and wipe it.`, 'warn'); }
    }
  },

  act(main, a) {
    const m = main.m, st = main.st, real = main.real(), k = main.kase(), M = LARYNG.Model;
    const say = (t, c) => main.say(t, c || 'info');
    switch (a) {
      case 'dMac': case 'dVmac': case 'dHyper':
        m.dev = { dMac: 'mac', dVmac: 'vmac', dHyper: 'hyper' }[a];
        if (m.dev === 'hyper' && m.stylet === 'hockey') say('Hyperangulated blade: the tube needs a stylet shaped to the blade\'s curve.', 'info');
        FX.click(); return true;
      case 'sNone': m.stylet = 'none'; FX.click(); return true;
      case 'sHock': m.stylet = 'hockey'; FX.click(); return true;
      case 'sCurve': m.stylet = 'curved'; FX.click(); return true;
      case 'antifog': m.antifog = true; FX.click(); say('Blade warmed and anti-fog on the lens.', 'ok'); return true;
      case 'vlDirect': m.direct = !m.direct; FX.click(); say(m.direct ? 'Looking directly into the mouth, as with a normal Macintosh.' : 'Back to the screen.', 'info'); return true;
      case 'vlMouth': case 'vlScreen': {
        const tx = real ? (Math.random() < 0.5 ? -1 : 1) * (0.05 + Math.random() * 0.12) : 0.12;
        m.vt = { stage: 'pharynx', tx, below: false, hung: false, pop: false, rot: false };
        FX.tick();
        if (a === 'vlScreen' && m.stylet !== 'none' && (!real || Math.random() < 0.4)) {
          st.palate = true; m.fluid = Math.max(m.fluid, 0.25); FX.bump(0.6);
          say('Eyes on the screen, the rigid tube went in blind — its tip tore the right tonsillar pillar. Blood in the pharynx. Watch the MOUTH until the tip passes the tongue.', 'warn');
        } else say(a === 'vlMouth' ? 'You watched the tube into the mouth along the blade until its tip passed the tongue — now it appears on the screen.' : 'The tube is in; its tip appears at the bottom right of the screen.', 'info');
        return true;
      }
      case 'vlL': if (m.vt) { m.vt.tx -= 0.06; FX.tick(); } return true;
      case 'vlR': if (m.vt) { m.vt.tx += 0.06; FX.tick(); } return true;
      case 'vlBack': if (m.vt) { m.vt.stage = 'pharynx'; m.vt.below = false; m.vt.hung = false; FX.tick(); say('Tube pulled back a little; its tip in the pharynx again.', 'info'); } return true;
      case 'vlShape':
        // tube out, stylet bent to the blade's curve: 20 s of apnoea
        for (let i = 0; i < 20; i++) M.oxygen(m, 0, 1);
        st.t += 20; st.tInd += 20; m.stylet = 'curved'; m.vt = null; FX.click();
        say('Tube out, the stylet bent to match the blade (about 70°). 20 seconds gone.', 'info');
        return true;
      case 'vlAdv': this.advance(main); return true;
      case 'vlPop':
        if (!m.vt) return true;
        m.vt.pop = true; FX.tick();
        if (m.vt.hung) this.through(main, 'Stylet pulled back 4 cm while you advanced the tube: it slid off the stylet, down the trachea.');
        else if (m.vt.stage === 'pharynx') say('Stylet pulled back too early: the soft tube cannot make the turn up to the glottis any more.', 'warn');
        return true;
      case 'vlRot':
        if (!m.vt) return true;
        m.vt.rot = true; FX.tick();
        if (m.vt.hung) { if (!real || Math.random() < 0.6) this.through(main, 'Turned 90° clockwise: the bevel rolled off the tracheal wall and the tube slid in.'); else say('Still caught on the front wall. Pull the stylet back as you advance.', 'warn'); }
        return true;
      case 'vlPush':
        st.vlForced = (st.vlForced || 0) + 1; FX.bump(0.8);
        if (Math.random() < 0.4) this.through(main, 'Forced through — it went, but that bruises the trachea.');
        else say('It will not go: you are driving the tip into the front wall of the trachea.', 'warn');
        return true;
    }
    return false;
  },

  advance(main) {
    const m = main.m, st = main.st, real = main.real(), k = main.kase(), vt = m.vt;
    if (!vt) return;
    const say = (t, c) => main.say(t, c || 'info');
    FX.tick();
    if (vt.stage === 'glottis') {
      if (m.dev === 'hyper' && m.stylet !== 'none' && !vt.pop && !vt.rot && (!real || Math.random() < 0.7)) {
        vt.hung = true; FX.bump(0.4);
        say('The tip is through the cords but stops: the stylet\'s curve drives it into the FRONT wall of the trachea.', 'warn');
        return;
      }
      this.through(main, 'The tube slid between the cords into the trachea — you watched it on the screen.');
      return;
    }
    if (vt.below) {
      m.tube = { where: 'oeso', depth: 24, cuff: false, via: 'video' }; st.oesoTubes++; m.vt = null;
      say('The tube went down BEHIND the arytenoids — into the oesophagus. You saw it on the screen.', 'warn');
      return;
    }
    if (main.view && main.view.x < 0.12) { say('You cannot see the glottis on the screen — get a view first, then aim the tube.', 'warn'); return; }
    const ty = this.aim(main);
    if (Math.abs(vt.tx) > 0.09) {
      st.vlSide = (st.vlSide || 0) + 1;
      say(`The tip hits the ${vt.tx > 0 ? 'right' : 'left'} side of the larynx (aryepiglottic fold). Turn the tube to bring its tip to the middle.`, 'warn');
      return;
    }
    if (ty > 0.45 && m.stylet === 'none') { st.vlStylet = true; say('The soft tube falls back below the glottis — it cannot make the turn. With this blade it needs a stylet bent to the blade\'s curve.', 'warn'); return; }
    if (ty > 0.15) {
      vt.below = true;
      if (this.close(m)) st.tooClose = true;
      if (m.dev === 'hyper' && m.stylet === 'hockey') st.vlStylet = true;
      say(this.close(m) ? 'The tip aims BELOW the glottis, at the arytenoids. The glottis fills the screen — you are too close: pull the blade back so it sits in the upper half of the screen.'
        : 'The tip aims BELOW the glottis, at the arytenoids — the stylet\'s bend is too gentle for this blade.', 'warn');
      return;
    }
    vt.stage = 'glottis';
    say('The tip is at the cords.', 'ok');
  },

  through(main, msg) {
    const m = main.m, k = main.kase();
    if (m.fluid > 0.35) m.aspirated = true;       // passed through a pool of fluid
    m.tube = { where: 'trachea', depth: k.sex === 'M' ? 23 : 21, cuff: false, via: 'video' };
    m.vt = { ...m.vt, stage: 'through', hung: false };
    main.say(msg, 'ok');
  },

  // Panel buttons while the video blade is in and no tube / bougie yet.
  actions(main, B, row, lab) {
    const m = main.m, vt = m.vt;
    let h = '';
    if (m.dev === 'vmac') h += row(B('vlDirect', m.direct ? '&#128250; Back to the screen' : '&#128065; Look directly into the mouth'));
    if (!vt) {
      h += lab('Tube') + row(B('vlMouth', 'Tube in — watch the MOUTH, then the screen &#9654;', { cls: 'c-primary' }));
      h += row(B('vlScreen', 'Tube in — eyes on the screen'), m.dev === 'vmac' ? B('bougie', 'Bougie first') : B('bougie', 'Bougie'));
    } else {
      h += lab('Tube on the screen') + row(B('vlL', '&#8634; Turn: tip left'), B('vlR', 'Tip right &#8635;'));
      if (vt.hung) {
        h += row(B('vlPop', 'Pull the stylet back 4 cm, advance', { cls: 'c-primary' }), B('vlRot', 'Turn 90° clockwise'));
        h += row(B('vlPush', 'Push harder', { cls: 'c-warn' }));
      } else h += row(B('vlAdv', 'Advance the tube &#9654;', { cls: 'c-primary' }), B('vlPop', 'Pull the stylet back'));
      h += row(B('vlBack', 'Pull the tube back a little'));
    }
    if (m.dev === 'hyper' && m.stylet !== 'curved') h += row(B('vlShape', 'Tube out: bend the stylet to the blade (20 s)'));
    return h;
  },

  // Score rows + tips for the video parts.
  score(main, pen, ok, tips) {
    const m = main.m, st = main.st, k = main.kase();
    if (!this.is(m)) {
      if (['cspine', 'as'].includes(k.id) && main.st.passes.length && LARYNG.Model.gi(m.bestGrade) >= 3) tips.push('With a fixed or unstable neck a video laryngoscope (especially a hyperangulated one) often turns a grade 3 into a grade 1 without moving the head. Try it.');
      return;
    }
    ok(`Laryngoscope: ${this.NAME[m.dev]}${m.dev === 'hyper' ? ` (stylet ${m.stylet === 'curved' ? 'bent to the blade' : m.stylet === 'hockey' ? 'hockey stick' : 'none'})` : ''}`);
    if (st.palate) { pen('Pharyngeal injury: the tube went in blind while you watched the screen', 15);
      tips.push('Video laryngoscopy: watch the tube enter the mouth and pass the tongue, THEN look at the screen. A rigid styletted tube pushed in blind can tear the tonsillar pillar or the soft palate.'); }
    if (st.vlForced) { pen(`Forced the tube against the tracheal wall (${st.vlForced}×)`, Math.min(20, 10 * st.vlForced)); }
    if (st.vlStylet) tips.push('Hyperangulated blade: shape the stylet to the blade\'s curve (60–90°). A gentle hockey-stick bend aims the tube below the glottis; without a stylet it cannot make the turn.');
    if (st.tooClose) tips.push('Don\'t get too close. A huge glottis filling the screen looks great but leaves no angle for the tube: pull the blade back until the glottis sits in the upper half of the screen.');
    if (st.vlForced) tips.push('Tube caught on the front wall of the trachea: pull the stylet back 4–5 cm while you advance the tube off it, or turn the tube 90° clockwise. Never push.');
    if (st.soiled) tips.push('Blood or vomit on the camera lens blinds a video laryngoscope; suction does not clear it. Suction before the blade goes deep, and keep a Mac-shaped blade (you can look directly) or a standard laryngoscope ready in a soiled airway.');
    if (st.vlSide) tips.push('Tube tip off to one side on the screen: turn the tube (rotate it between your fingers) to bring the tip to the middle before advancing.');
    if (m.fogSeen && !m.antifog) tips.push('Warm the blade or use anti-fog before going in: a fogged lens costs seconds of apnoea.');
  },
};
