// gel.js — 8b-2: the GEL-CUFF SECOND-GENERATION SUPRAGLOTTIC AIRWAY + FIBRESCOPE + AINTREE intubation catheter
// (second device on the intubating-mask page, ilma.html). Generic device: a soft gel cuff that needs no inflation, a
// wide straight airway channel, a bite block and a gastric channel. A tube is NOT passed through it directly (the
// channel is too short and a standard tube's cuff would sit in the cords); instead a hollow intubation catheter is
// placed over a thin fibrescope, the mask comes off over the catheter, and a tube goes over the catheter.
//
// Flow (main.js phases while ILMA.Main.choice.dev === 'gel'):
//   mask   → lubricate, insert (nothing to inflate), check ventilation, re-seat if poor, swivel elbow with a
//            bronchoscopy port (ventilation goes on while the scope is in), load the catheter on a thin scope
//   tube   → scope through the mask, through the cords, to just above the carina → advance the catheter over it →
//            scope out, catheter held → capnography through the catheter (15 mm adapter)
//   remove → adapter off, slide the mask off over the catheter while holding it at the mouth
//   ett    → a tube (≥ 7.0 mm) over the catheter; held up at the larynx? pull back 2 cm, rotate 90° anticlockwise, again
//            → catheter out, cuff up, ventilate, capnography → Finish
//
// ---- ASSUMPTIONS (teaching values; the user checks them — makers differ) ------------------------------------------
//   Mask size by weight: 3 = 30–60 kg, 4 = 50–90 kg, 5 = 90 kg and above (the simulator picks 3 < 55 kg ≤ 4 < 90 ≤ 5).
//     One size off: the seal is 25 % worse (leak); two sizes: 50 %.
//   Intubation catheter: 19 Fr (outer 6.3 mm, inner 4.7 mm), 56 cm long, with 15 mm and Luer adapters.
//     It fits over a fibrescope of 4.0 mm or less; the scope tip sticks out about 1.5 cm beyond it.
//     Over it go tubes of 7.0 mm inner diameter or larger (a 6.0 does not fit over 6.3 mm).
//   Catheter tip: aim 2–3 cm above the carina. Less than 2 cm below the cords = it can be pulled out with the mask.
//   Never jet oxygen through the catheter (barotrauma, pneumothorax, surgical emphysema). Short CO₂ check only.
//   Tube held up at the larynx (right arytenoid / epiglottis) on the first pass: 7.0 mm 35 %, 8.0 mm 55 % (bigger gap
//     between tube and catheter); a 90° anticlockwise turn before / after pulling back 2 cm → 8 %. Learning: the first
//     pass without the turn is always held up, to teach the turn.
//   Mask removal without holding the catheter: Learning it slides back 3 cm; Real-life 50 % 3 cm, 30 % 6 cm.
//   Tube advanced over the catheter to 22 cm at the teeth (≈ 4–5 cm below the cords in these patients).

window.ILMA = window.ILMA || {};

ILMA.Gel = {
  sizeFor(kg) { return kg < 55 ? 3 : kg < 90 ? 4 : 5; },
  fit(m) { return 1 - 0.25 * Math.abs(m.size - this.sizeFor(m.k.kg)); },
  TROLL: 1.5,           // cm the scope tip sticks out past the catheter
  ETT_DEPTH: 22,        // cm at the teeth

  // Extra state on top of ILMA.Model.create().
  extend(m) {
    Object.assign(m, {
      dev: 'gel', lube: false, reseats: 0, elbow: false, scopeKind: null, loaded: false,
      aic: null,            // { path: 'trachea'|'oeso'|'sub', b: cm below the cords (trachea), held: bool }
      capAIC: false, adapterOff: false, holdAIC: false, maskOff: false, jet: 0,
      ett: null,            // { size, rot, state: 'held'|'in'|'oeso', b, tries, forced }
      ettSize: 7, rot: false, aicOut: false, ettCuff: false, connected: false,
    });
    m.flat = true;          // nothing to deflate: lets the shared rigid-mask code read the "cuff" as ready
    return m;
  },

  // Ventilation through the mask, 0…1: alignment (same as the rigid mask) × seal from the size.
  vq(m) {
    if (!m.ins || m.maskOff) return 0;
    const a = ILMA.Model.align(m);
    const mis = Math.hypot(a.ang / 18, a.dz / 13, a.lat / 8) + (a.down ? 0.35 : 0);
    return Math.max(0, Math.min(1, (1 - 0.55 * Math.min(1.4, mis)) * this.fit(m)));
  },

  // Ventilation now. via: 'mask' | 'tube' | 'oeso' | null. aicCO2 = what the capnograph reads through the catheter.
  vent(M) {
    const m = M.m;
    if (m.ett && m.connected && m.ettCuff) {
      if (m.ett.state === 'oeso') return { vt: 0, paw: 14, co2: Math.max(0, 6 - 2.5 * m.oesoBreaths), via: 'oeso' };
      if (m.ett.state !== 'in') return { vt: 0, paw: 40, co2: 0, via: null };
      return { vt: 520, paw: 19, co2: 38, via: 'tube' };
    }
    if (!m.ins || m.maskOff || m.removing) return { vt: 0, paw: 0, co2: 0, via: null };
    if (M.scope && !m.elbow) return { vt: 0, paw: 0, co2: 0, via: null };      // circuit off to pass the scope
    let q = this.vq(m);
    if (M.scope) q *= 0.85;                                                    // the scope takes some of the channel
    if (m.capAIC) {                                                            // circuit on the catheter: a short check
      const inT = m.aic && m.aic.path !== 'oeso';
      return { vt: inT ? 260 : 0, paw: inT ? 28 : 12, co2: inT ? 33 : 0, via: inT ? 'aic' : null };
    }
    return { vt: Math.round(560 * q), paw: Math.round(15 + 14 * (1 - q)), co2: Math.round(38 * Math.min(1, q * 1.25)), via: 'mask', q };
  },
  // Every frame: time without ventilation while the scope is in (no swivel elbow).
  frame(M, dt) { if (M.scope && !M.m.elbow) M.st.scopeApnoea += dt; },
  // For ILMA.Model.oxygen(): the catheter check counts as ventilation through the trachea.
  oxyV(v) { return v.via === 'aic' ? { ...v, via: 'tube' } : v; },

  // One breath (every 5 s): capnography bookkeeping.
  breath(M, v) {
    const m = M.m, st = M.st;
    if (v.via === 'oeso') m.oesoBreaths++;
    st.lastCO2 = v.via ? v.co2 : 0;
    if (v.via === 'aic' && v.co2 >= 25) { st.aicSeen = (st.aicSeen || 0) + 1; if (st.aicSeen >= 2) st.aicCO2 = true; }
    if (m.capAIC && v.via !== 'aic') st.aicFlat = (st.aicFlat || 0) + 1;
    if (v.via === 'tube' && v.co2 >= 25) { st.co2Seen++; if (st.co2Seen >= 2) st.checkedCO2 = true; }
    if (v.via === 'oeso') st.wrongSeen++;
  },

  // 3D trachea of the shared airway, to turn the scope's depth into cm below the cords of this patient.
  depthInfo(M) {
    const main = M.airway.branches[0], ids = M.c.stations.map((s) => s.id);
    const sG = main.keyframes[ids.indexOf('glottis')].s, sC = main.keyframes[ids.indexOf('car2')].s;
    const al = ILMA.Model.align(M.m);
    return { toG: M.m.k.gc * 10 - al.dz * 0.8, trach3d: sC - sG };
  },

  begin(M) {
    M.st = Object.assign(M.st, { aicSeen: 0, aicCO2: false, aicFlat: 0, scopeApnoea: 0, bigScope: false });
    M.say('Pre-oxygenated, head in the sniffing position (in line in the neck injury). Lubricate the gel mask, then insert it.', 'info');
  },

  // ==== Actions ===================================================================================================
  act(M, a) {
    const m = M.m, st = M.st, real = M.real();
    const say = (t, k = 'info') => M.say(t, k);
    switch (a) {
      case 'gLube': m.lube = true; FX.tick(); say('Lubricant on the back and the sides of the gel cuff — not on the front (it would run into the larynx).'); break;
      case 'gIns':
        m.ins = true; m.inserted++; m.ml = 0;
        if (m.inserted > 1 && real) { m.base.dz = m.base.dz * 0.5 + (Math.random() - 0.5) * 6; m.base.ang = m.base.ang * 0.6 + (Math.random() - 0.5) * 8; }
        m.down = Math.random() < m.downP + (m.lube ? 0 : 0.2);
        m.adj = { ang: 0, dz: 0 }; FX.tick();
        say(m.lube ? 'Mask in: along the hard palate until you feel definite resistance. The bite block sits at the teeth.'
          : 'Mask in — dry: it stuck on the tongue and buckled on the way in.', m.lube ? 'info' : 'warn');
        break;
      case 'gIn': m.adj.dz += 5; FX.tick(); break;
      case 'gOut': m.adj.dz -= 5; FX.tick(); break;
      case 'gJaw':                      // re-seat: pull back ~2 cm, jaw thrust, push home again
        m.reseats++; m.adj = { ang: 0, dz: 0 };
        m.base.dz *= 0.6; m.base.ang *= 0.75;
        if (m.down && Math.random() < (real ? 0.6 : 1)) m.down = false;
        FX.tick(); say('Re-seated: pulled back about 2 cm, jaw thrust by your assistant, pushed home again.'); break;
      case 'gReins': m.ins = false; m.down = false; this.act(M, 'gIns'); return;
      case 'gElbow': m.elbow = true; FX.click(); say('Swivel elbow with a bronchoscopy port on the mask: you keep ventilating while the scope is in.'); break;
      case 'gBig':
        st.bigScope = true; FX.wrong();
        say('The 5.5 mm scope does not go through the catheter (inner diameter 4.7 mm). Use a scope of 4.0 mm or less.', 'warn'); break;
      case 'gLoad': m.scopeKind = 'thin'; m.loaded = true; FX.click();
        say('Catheter loaded on the 4.0 mm scope; about 1.5 cm of scope sticks out beyond it, so the tip can still bend.'); break;
      case 'gScope':
        if (M.phase === 'mask') { st.optimised = this.vq(m); M.phase = 'tube'; }
        M.makeScope();
        if (!m.elbow) say('Circuit off to pass the scope: the patient is NOT being ventilated now. Be quick.', 'warn');
        break;
      case 'gAic': this.advanceAIC(M); break;
      case 'gScopeOut': M.dropScope(); say(m.aic ? 'Scope out; the catheter is held so it does not come out with it.' : 'Scope out.'); break;
      case 'gAin': if (m.aic) { m.aic.b += 1; this.aicSay(M); } break;
      case 'gAout': if (m.aic) { m.aic.b -= 1; if (m.aic.b < -1.5) { m.aic = null; say('The catheter came out of the larynx.', 'bad'); } else this.aicSay(M); } break;
      case 'gCap': m.capAIC = true; st.aicSeen = 0; st.aicFlat = 0; FX.click(); say('15 mm adapter on the catheter, circuit on it: two or three gentle breaths. Watch the capnogram.'); break;
      case 'gCapOff': m.capAIC = false; FX.click(); say('Circuit back on the mask.'); break;
      case 'gJet':
        m.jet++; FX.wrong();
        say('High-pressure oxygen through the catheter: the gas cannot get out fast enough — barotrauma, pneumothorax, surgical emphysema. Never jet through an intubation catheter.', 'bad');
        m.spo2 = Math.max(60, m.spo2 - 6); break;
      case 'gToRemove': M.phase = 'remove'; m.capAIC = false; M.dropScope(); say('Now take the mask off over the catheter without pulling the catheter out.'); break;
      // ---- removal ----
      case 'gAdOff': m.adapterOff = true; m.removing = true; FX.click(); say('Adapter off the catheter (the mask cannot slide over it otherwise). No ventilation now — be quick.', 'warn'); break;
      case 'gHold': m.holdAIC = !m.holdAIC; FX.tick(); break;
      case 'gSlide': this.slideOff(M); break;
      // ---- tube over the catheter ----
      case 'gE6': case 'gE7': case 'gE8': m.ettSize = Number(a[2]); FX.tick(); break;
      case 'gRot': m.rot = !m.rot; FX.tick(); break;
      case 'gRail': this.railETT(M, false); break;
      case 'gForce': this.railETT(M, true); break;
      case 'gBackRot': if (m.ett && m.ett.state === 'held') { m.rot = true; this.railETT(M, false, true); } break;
      case 'gAicOut': m.aicOut = true; m.aic = null; FX.tick(); say('Catheter out, the tube held at the teeth.'); break;
      case 'gCuff': m.ettCuff = true; m.connected = true; m.removing = false; st.co2Seen = 0; FX.hiss(); say('Tube cuff up, circuit on the tube. Watch the capnogram.'); break;
      case 'listen': M.listen(); return;
    }
    M.refresh();
  },

  aicSay(M) {
    const m = M.m, b = m.aic.b, tr = m.k.trach;
    if (m.aic.path === 'oeso') { M.say(`Catheter ${b.toFixed(0)} cm further in.`, 'info'); return; }
    M.say(b < 2 ? `Catheter tip only ${b.toFixed(1)} cm below the cords — it can come out with the mask.`
      : b > tr - 1 ? 'Catheter tip at the carina — coughing, and it can go into a bronchus. Pull back a little.'
        : `Catheter tip ${b.toFixed(1)} cm below the cords, ${(tr - b).toFixed(1)} cm above the carina.`, b < 2 || b > tr - 1 ? 'warn' : 'info');
  },

  // Catheter over the scope: it follows the scope to about 1.5 cm behind its tip.
  advanceAIC(M) {
    const m = M.m, sc = M.scope;
    if (!sc) return;
    const loc = sc.location || '', D = this.depthInfo(M);
    const bScope = (Math.max(0, sc.depth) - D.toG) / 10 * (m.k.trach * 10 / D.trach3d);
    if (/Oesophag/i.test(loc)) m.aic = { path: 'oeso', b: Math.max(2, bScope - this.TROLL) };
    else if (/Trachea|Carina|Subglottis|bronch/i.test(loc)) {
      const b = Math.max(0.3, bScope - this.TROLL);
      m.aic = { path: 'trachea', b: /bronch/i.test(loc) ? Math.max(b, m.k.trach + 0.5) : b };
    } else { M.say('The scope is not through the cords yet — the catheter would just follow it there.', 'warn'); return; }
    FX.tick();
    M.say(/bronch/i.test(loc) ? 'Catheter advanced — but the scope is in a main bronchus, so the catheter followed it there.' : 'Catheter slid over the scope. Hold it at the mouth and take the scope out.', /bronch/i.test(loc) ? 'warn' : 'info');
    M.refresh();
  },

  slideOff(M) {
    const m = M.m, real = M.real();
    m.maskOff = true; m.ins = false;
    if (!m.aic) { M.say('Mask off — there was no catheter in the trachea. Back to mask ventilation / your rescue plan.', 'bad'); M.out = true; return; }
    if (m.holdAIC) { M.say('Mask off, slid over the catheter while you held the catheter at the teeth. It did not move.'); FX.tick(); return; }
    const r = Math.random(), back = !real ? 3 : r < 0.3 ? 6 : r < 0.8 ? 3 : 0.5;
    m.aic.b -= back; m.aicDrag = back;
    if (m.aic.b < -0.5) { m.aic = null; M.say('Not held, the catheter came out WITH the mask. No route into the trachea any more.', 'bad'); FX.fail(); M.out = true; }
    else M.say(`Not held, the catheter came back ${back} cm with the mask.`, back >= 3 ? 'warn' : 'info');
  },

  // Tube over the catheter. retry = pulled back 2 cm and turned first.
  railETT(M, force, retry) {
    const m = M.m, real = M.real(), st = M.st;
    if (m.ettSize < 7) { FX.wrong(); M.say('A 6.0 tube does not go over the 19 Fr catheter (outer 6.3 mm). Use 7.0 or larger.', 'warn'); st.e6 = true; return; }
    if (!m.aic) { M.say('There is no catheter to railroad over.', 'bad'); return; }
    const ett = m.ett || (m.ett = { size: m.ettSize, tries: 0, forced: 0, state: null });
    ett.size = m.ettSize; ett.tries++;
    if (m.aic.path === 'oeso') { ett.state = 'oeso'; ett.b = null; M.say('The tube slid smoothly down over the catheter to 22 cm.'); FX.tick(); M.refresh(); return; }
    let pHold = m.rot ? 0.08 : (m.ettSize >= 8 ? 0.55 : 0.35);
    if (!real) pHold = m.rot ? 0 : 1;
    if (force) {
      ett.forced++; m.trauma++; FX.bump(0.8);
      if (Math.random() < 0.4) { ett.state = 'in'; }
      else { ett.state = 'held'; M.say('Pushed harder — it is still held up, and there is blood on the catheter.', 'bad'); M.refresh(); return; }
    } else if (Math.random() < pHold) {
      ett.state = 'held'; FX.bump(0.4);
      M.say('Held up at about 2 cm before the cords — the bevel catches the right arytenoid. Pull back 2 cm, turn the tube 90° anticlockwise, advance again.', 'warn');
      M.refresh(); return;
    } else ett.state = 'in';
    // through the cords: 22 cm at the teeth; tip below the cords — and the catheter must reach beyond the tube tip
    // 22 cm at the teeth ≈ 4.5 cm below the cords; a catheter that is barely in the trachea lets the tube only so far.
    const base = this.ETT_DEPTH - 17.5 + (m.k.gc - 2.5);
    ett.b = m.aic.b >= 2 ? Math.min(base, m.aic.b + 2.5) : Math.max(0.5, m.aic.b + 1);
    FX.tick();
    M.say(retry ? 'Pulled back, turned 90° anticlockwise — and it slides through the cords.' : force ? 'It gave way and went through (trauma).' : 'A slight give at the larynx — the tube slides over the catheter to 22 cm at the teeth.');
    M.refresh();
  },

  ettClass(m) {
    const e = m.ett;
    if (!e || !e.state) return 'none';
    if (e.state === 'oeso') return 'oeso';
    if (e.state !== 'in') return 'stuck';
    if (e.b < 3.5) return 'shallow';
    if (e.b > m.k.trach - 0.5) return 'bronch';
    return 'ok';
  },

  // ==== Panel ===================================================================================================
  steps(M) {
    const m = M.m, st = M.st, ph = M.phase;
    const done = (x) => (x ? ' class="done"' : '');
    const q = this.vq(m), past = ph !== 'mask';
    return [
      `<li${done(m.lube)}>Lubricate the back and sides of the gel cuff</li>`,
      `<li${done(m.ins || m.maskOff)}>Insert along the palate until definite resistance (no cuff to inflate)</li>`,
      `<li${done(past || q > 0.75)}>Check ventilation: chest rise, square CO₂, little leak — re-seat if poor</li>`,
      `<li${done(m.elbow)}>Swivel elbow with a bronchoscopy port (keep ventilating)</li>`,
      `<li${done(m.loaded)}>Load the catheter on a scope of ≤ 4 mm</li>`,
      `<li${done(m.aic && m.aic.path === 'trachea')}>Scope through the cords to above the carina → catheter over it</li>`,
      `<li${done(m.aic && !M.scope && past)}>Scope out, holding the catheter</li>`,
      `<li${done(st.aicCO2)}>Capnography through the catheter (15 mm adapter)</li>`,
      `<li${done(m.maskOff)}>Adapter off; slide the mask off, holding the catheter at the teeth</li>`,
      `<li${done(m.ett && m.ett.state === 'in')}>Tube (≥ 7.0) over the catheter — turn 90° anticlockwise if held up</li>`,
      `<li${done(m.aicOut && m.ettCuff && st.checkedCO2)}>Catheter out, cuff up, capnography</li>`,
      `<li${done(ph === 'done')}>Finish</li>`,
    ].join('');
  },

  status(M) {
    const m = M.m, real = M.real(), M0 = ILMA.Model;
    let h = `Gel mask size ${m.size}${m.maskOff ? ' — off' : m.ins ? ' — in' : ' — not in'}${m.elbow ? ' · swivel elbow' : ''}`;
    if (!real && m.ins && !m.maskOff) {
      const a = M0.align(m);
      h += `<br><span class="c-muted">Outlet aims ${Math.abs(Math.round(a.ang))}° ${a.ang >= 0 ? 'posterior' : 'anterior'}, ${Math.abs(Math.round(a.dz))} mm ${a.dz >= 0 ? 'deep' : 'shallow'}${a.down ? ', epiglottis FOLDED' : ''}</span>`;
    }
    if (m.aic) h += `<br>Catheter: ${m.aic.path === 'oeso' ? (real ? 'in' : '<b>OESOPHAGUS</b>') : real ? 'in' : `tip <b>${m.aic.b.toFixed(1)} cm</b> below the cords`}${m.capAIC ? ' · circuit on it' : ''}`;
    if (m.ett) h += `<br>Tube ${m.ett.size}.0: ${m.ett.state === 'held' ? '<b>held up at the larynx</b>' : m.ett.state === 'in' || m.ett.state === 'oeso' ? `22 cm at the teeth${m.ettCuff ? ', cuff up' : ''}` : '—'}`;
    return h;
  },

  actions(M, B, row, lab) {
    const m = M.m, ph = M.phase, st = M.st;
    let h = '';
    if (ph === 'mask') {
      if (!m.ins) {
        h += row(B('gLube', m.lube ? 'Lubricated ✔' : 'Lubricate the gel cuff', { dis: m.lube }));
        h += row(B('gIns', 'Insert the mask &#9654;', { cls: 'c-primary' }));
      } else {
        h += lab('Seat the mask') + row(B('gOut', '&#9650; Out 5 mm'), B('gIn', '&#9660; In 5 mm'));
        h += row(B('gJaw', 'Re-seat + jaw thrust', { title: 'Pull back ~2 cm, assistant lifts the jaw, push home again' }), B('gReins', 'Take out + re-insert'));
        h += row(B('listen', '&#127897; Listen'));
        h += lab('Get ready') + row(B('gElbow', m.elbow ? 'Swivel elbow ✔' : 'Swivel elbow (bronchoscopy port)', { dis: m.elbow }));
        h += row(B('gBig', 'Load on the 5.5 mm scope', { dis: m.loaded }), B('gLoad', m.loaded ? 'Loaded on 4.0 mm ✔' : 'Load on the 4.0 mm scope', { dis: m.loaded }));
        h += row(B('gScope', 'Scope through the mask &#9654;', { cls: 'c-primary', dis: !m.loaded }));
      }
    } else if (ph === 'tube') {
      if (M.scope) {
        h += lab('Scope (catheter loaded)') + row(B('gAic', m.aic ? 'Catheter advanced ✔' : '&#10140; Advance the catheter over the scope', { cls: m.aic ? '' : 'c-primary', dis: !!m.aic }));
        h += row(B('gScopeOut', m.aic ? 'Scope out, hold the catheter &#9654;' : 'Scope out', { cls: m.aic ? 'c-primary' : '' }));
      } else {
        if (m.aic) {
          h += lab('Catheter') + row(B('gAout', '&#9650; Out 1 cm'), B('gAin', '&#9660; In 1 cm'));
          h += lab('Check') + row(m.capAIC ? B('gCapOff', 'Circuit back to the mask') : B('gCap', 'Capnography through the catheter'), B('listen', '&#127897; Listen'));
          h += row(B('gJet', 'Jet oxygen through the catheter', { cls: 'c-warn' }));
          h += row(B('gToRemove', 'Catheter is in the trachea &#9654;', { cls: 'c-primary' }));
        } else h += row(B('gScope', 'Scope through the mask again &#9654;', { cls: 'c-primary' }));
      }
    } else if (ph === 'remove') {
      if (!m.maskOff) {
        h += lab('Take the mask off') + row(B('gAdOff', m.adapterOff ? 'Adapter off ✔' : 'Adapter off the catheter', { dis: m.adapterOff }));
        h += row(B('gHold', m.holdAIC ? 'Holding the catheter at the teeth ✔' : 'Hold the catheter at the teeth', { cls: m.holdAIC ? 'on' : '' }));
        h += row(B('gSlide', 'Slide the mask off over the catheter', { cls: 'c-primary', dis: !m.adapterOff }));
      } else if (!M.out) {
        const e = m.ett;
        if (!e || e.state !== 'in' && e.state !== 'oeso') {
          h += lab('Tube over the catheter') + row(B('gE6', '6.0', { cls: m.ettSize === 6 ? 'on' : '' }), B('gE7', '7.0', { cls: m.ettSize === 7 ? 'on' : '' }), B('gE8', '8.0', { cls: m.ettSize === 8 ? 'on' : '' }));
          h += row(B('gRot', m.rot ? 'Turned 90° anticlockwise ✔' : 'Turn the tube 90° anticlockwise', { cls: m.rot ? 'on' : '' }));
          if (e && e.state === 'held') {
            h += row(B('gBackRot', 'Pull back 2 cm, turn 90° anticlockwise, advance', { cls: 'c-primary' }));
            h += row(B('gForce', 'Push harder', { cls: 'c-warn' }));
          } else h += row(B('gRail', 'Railroad the tube over the catheter &#9654;', { cls: 'c-primary' }));
        } else {
          h += lab('Tube') + row(B('gAicOut', m.aicOut ? 'Catheter out ✔' : 'Catheter out, hold the tube', { dis: m.aicOut }));
          h += row(B('gCuff', m.ettCuff ? 'Cuff up ✔' : 'Cuff up + ventilate', { dis: m.ettCuff || !m.aicOut }), B('listen', '&#127897; Listen'));
        }
      }
    }
    return h;
  },

  // ==== Score =====================================================================================================
  finish(M) {
    const m = M.m, st = M.st, k = M.kase();
    const rows = [], tips = [];
    const pen = (label, p) => rows.push({ label, points: -p });
    const ok = (label) => rows.push({ label, points: 0 });
    let cap = 100, head;
    const c = this.ettClass(m);
    if (M.out) { pen(m.maskOff && !m.aic ? 'The catheter came out with the mask — no route into the trachea' : 'No catheter in the trachea when the mask came off', 70); cap = 10; head = 'Airway lost ✖';
      tips.push('Hold the catheter at the teeth while the mask slides off over it. The mask drags it otherwise — and without it there is no way back in.'); }
    else if (c === 'oeso') { pen(st.wrongSeen ? 'Tube in the OESOPHAGUS — and the flat capnogram was ignored' : 'Tube in the OESOPHAGUS (the catheter was there)', 70); cap = 10; head = 'Oesophageal intubation ✖';
      tips.push('Check the catheter with capnography BEFORE the mask comes off: through the 15 mm adapter a trachea gives CO₂ breath after breath, an oesophagus gives nothing.'); }
    else if (c === 'none' || c === 'stuck') { pen('Not intubated', 60); cap = 20; head = 'Not intubated ✖'; }
    else if (c === 'bronch') { pen('Tube in a main bronchus', 25); cap = 60; head = 'Too deep ✖'; }
    else if (c === 'shallow') { pen('Tube too shallow — the catheter was too short in the trachea', 20); cap = 70; head = 'Too shallow ✖'; }
    else { ok(`Tube in the trachea, tip ${m.ett.b.toFixed(1)} cm below the cords`); head = 'Intubated through the gel mask ✔'; }
    const right = this.sizeFor(k.kg);
    if (m.size !== right) { pen(`Mask size ${m.size} — size ${right} for ${k.kg} kg`, 10); tips.push('Gel mask size by weight: 3 = 30–60 kg, 4 = 50–90 kg, 5 = 90 kg and above. Too small sits deep and leaks; too big will not seat.'); }
    else ok(`Mask size ${m.size}`);
    if (!m.lube) pen('Inserted dry', 3);
    if (st.optimised != null && st.optimised < 0.55) { pen('Scope passed before ventilation through the mask was good', 8); tips.push('Make the mask work first: if ventilation is poor, re-seat it (jaw thrust) or change the size. A well-seated mask also points its outlet at the larynx.'); }
    if (st.scopeApnoea > 20) { pen(`${Math.round(st.scopeApnoea)} s without ventilation while the scope was in`, 10); tips.push('Put a swivel elbow with a bronchoscopy port on the mask: you keep ventilating through the mask while the scope and the catheter go in.'); }
    if (st.bigScope) tips.push('Only a scope of 4.0 mm or less goes through the 19 Fr catheter (inner 4.7 mm). Check the fit before you start.');
    if (m.jet) { pen('Oxygen jetted through the catheter', 20); cap = Math.min(cap, 60); tips.push('Never use high-pressure oxygen through an intubation catheter: the gas cannot escape — barotrauma, pneumothorax.'); }
    if (!M.out && c !== 'oeso') {
      if (!st.aicCO2) { pen('Catheter not checked with capnography before the mask came off', 15); tips.push('The 15 mm adapter lets you confirm the catheter with CO₂ before you commit to taking the mask off.'); }
      else ok('Catheter confirmed with capnography');
      if (m.aicDrag) { pen(`Catheter not held — it slid back ${m.aicDrag} cm with the mask`, 10); }
    }
    if (m.ett) {
      if (m.ett.forced) { pen(`Tube pushed against the larynx ${m.ett.forced}×`, Math.min(24, 12 * m.ett.forced)); tips.push('A tube held up over a catheter is caught on the right arytenoid or the epiglottis. Never push: pull back 2 cm, turn it 90° anticlockwise (bevel facing back), advance again. A tube that fits closely (7.0 over 19 Fr) catches less.'); }
      if (m.ettSize === 8 && m.ett.tries > 1) tips.push('An 8.0 tube leaves a bigger gap around the catheter and catches more often than a 7.0.');
    }
    if (st.e6) tips.push('A 6.0 tube does not fit over a 19 Fr catheter.');
    if (c !== 'oeso' && !M.out && m.ett && m.ett.state === 'in') {
      if (!st.checkedCO2) { pen('Tube not confirmed with capnography', 25); cap = Math.min(cap, 60); }
      else ok('Tube confirmed with capnography');
    }
    const low = Math.round(m.low);
    if (low < 70) { pen(`Lowest SpO₂ ${low} %`, 30); cap = Math.min(cap, 50); tips.push('Keep ventilating through the mask while the scope is in (swivel elbow), and keep the no-ventilation step — mask off, tube on — short.'); }
    else if (low < 80) pen(`Lowest SpO₂ ${low} %`, 18);
    else if (low < 90) pen(`Lowest SpO₂ ${low} %`, 8);
    else ok(`Lowest SpO₂ ${low} %`);
    if (st.hits > 5) pen(`Scope hit the walls ${st.hits}×`, Math.min(8, st.hits - 5));
    const t = Math.round(st.t);
    if (t > 480) pen(`Time ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')} (over 8 min)`, Math.min(10, Math.floor((t - 480) / 30) + 1));
    else ok(`Time ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`);
    if (!tips.length) tips.push('Clean exchange. Try Real-life: the mask lands differently each time, the tube catches at the larynx when you least expect it, and only the capnogram tells you where the catheter is.');
    return { head, rows, tips, cap };
  },
};
