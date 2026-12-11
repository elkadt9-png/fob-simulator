// olv.js — 8c-2: ONE-LUNG VENTILATION with the left double-lumen tube (dlt.html), and the massive haemoptysis case.
//
// After the tube is placed (or with it already placed, task "One-lung ventilation"):
//   1. Supine: clamp-and-listen test — clamp one lumen, ventilate the other, listen to both sides.
//   2. Turn to lateral (operated side up): the tube often MOVES (usually out 0.5–1.5 cm) → look again with the scope.
//   3. One-lung ventilation: clamp the lumen going to the OPERATED lung (its cap open so the lung collapses), ventilate
//      the other lung PROTECTIVELY (tidal volume 4–6 mL/kg predicted body weight, PEEP 5, more breaths per minute).
//   4. Some minutes in, the saturation falls — either the shunt through the collapsed lung (physiology) or the tube
//      has moved (surgical traction). Stepwise: FiO₂ 1.0 → check the tube with the scope → recruit + PEEP to the
//      ventilated lung → CPAP to the operated lung → back to two-lung ventilation (severe / sudden).
//   5. End: re-expand the operated lung under vision, then extubate, exchange to a single-lumen tube over a catheter
//      (patient stays ventilated) or keep the DLT (ongoing bleeding).
// Massive haemoptysis (task "bleed"): place the DLT fast, find the bleeding side, seal it off and ventilate only the
// healthy lung. The saturation falls until the lungs are separated.
//
// The physiology is a SIMPLE teaching model (ASSUMPTIONS, not a full simulation):
//   shunt S (0 … 1): two lungs 0.05; one lung ~0.22–0.36 once hypoxic pulmonary vasoconstriction has settled
//   (more at first); + blocked part of the ventilated lung; − PEEP 5–10, − recent recruitment, − CPAP to the other lung.
//   effective = S − 0.18·(FiO₂ − 0.5);  SpO₂ target = 99 − 60·max(0, effective − 0.10);  SpO₂ follows with τ 40 s.
//   Calibrated so that settled one-lung ventilation gives ≈ 96 % on FiO₂ 1.0 and ≈ 91 % on FiO₂ 0.5 (PEEP 5);
//   the extra shunt of the event ≈ 89 % on FiO₂ 1.0, ≈ 92 % after recruitment, ≈ 96 % with CPAP to the other lung.
//   Peak pressure = PEEP + VT / C + 5, C = 50 mL/cmH₂O two lungs, 25 one lung, less if part of the lung is blocked.
//   EtCO₂ = 38 × (normal minute volume for the patient) / (minute volume).
// Time runs 4× faster during the operation (surgery clock), 1× in the haemoptysis case.

window.DLT = window.DLT || {};

DLT.OLV = {
  SPEED: 4,

  reset() {
    this.on = false;
    this.lastBeep = 0;
    this.removeBlood();
    const v = document.getElementById('d-vitals'); if (v) { v.hidden = true; delete v.dataset.built; }
    document.body.classList.remove('d-olv');
  },

  // mode: 'case' (after placement), 'olv' (tube already in), 'bleed' (haemoptysis, runs during the placement)
  start(mode) {
    const M = DLT.Main, pt = M.pt, real = M.choice.level === 'real';
    const kase = DLT.Tree.CASES.find((k) => k.id === M.choice.kase);
    const R = (a, b) => (real ? a + Math.random() * (b - a) : (a + b) / 2);
    this.M = M; this.mode = mode; this.on = true; this.real = real;
    this.pbw = (pt.sex === 'F' ? 45.5 : 50) + 0.91 * (pt.h - 152.4);
    this.v = { vt: Math.round(this.pbw * 7.5 / 25) * 25, rr: 12, peep: 5, fio2: 0.5 };
    this.clampT = false; this.clampB = false; this.cpap = false; this.recruitAt = -1e9;
    this.t = 0; this.olvT = 0; this.spo2 = mode === 'bleed' ? 90 : 99; this.minSpo2 = this.spo2; this.hr = 78; this.bp = [125, 72];
    this.sBase = R(0.22, 0.32); this.extraShunt = 0;
    this.stage = mode === 'bleed' ? 'bleed' : 'supine';
    this.opSide = mode === 'bleed' ? null : kase.opSide;
    this.bleedSide = mode === 'bleed' ? (real ? (Math.random() < 0.5 ? 'right' : 'left') : 'right') : null;
    this.staysVentilated = mode === 'bleed' || kase.id === 'short';
    // Things the score looks at.
    this.s = { testT: false, testB: false, recheck: false, wrongClamp: 0, over6: 0, noPeep: 0, highP: 0, below90: 0,
      fio2Late: false, below92At: null, fio2At: null, event: null, eventAt: null, scopedInEvent: false, tlvEarly: false,
      reexpanded: false, end: null, exchange: null, isolatedAt: null, contaminated: 0, olvTime: 0 };
    this.eventDue = R(260, 420);           // surgery-clock seconds of one-lung ventilation before the desaturation
    this.stableFor = 0;
    if (mode === 'bleed') this.makeBlood();
    document.getElementById('d-vitals').hidden = false;
    document.body.classList.add('d-olv');                 // makes room for the monitor (dlt.css)
    this.say(mode === 'bleed'
      ? `MASSIVE HAEMOPTYSIS. Blood is pouring up the airway. Place the left DLT fast, find the bleeding side with the scope, seal it off and ventilate only the healthy lung.`
      : `${kase.op}: the ${this.opSide.toUpperCase()} lung will be operated on. First the clamp-and-listen test, then turn the patient onto the ${this.opSide === 'left' ? 'RIGHT' : 'LEFT'} side.`, 'info');
  },

  say(m, k) { this.M.say(m, k); },

  // ---- Which lung does each lumen reach? ----------------------------------------------------------------
  // → { side: 'left' | 'right' | 'both', blocked: part of that lung not reached (0 … 1) }
  reach(lumen) {
    const T = this.M.tube, pos = T.classify();
    if (!T.side || pos.pos === 'trachea') return { side: 'both', blocked: 0 };
    const other = T.side === 'left' ? 'right' : 'left';
    if (lumen === 'bronchial') {
      let blocked = 0;
      if (T.side === 'left' && pos.pos === 'deep') blocked = 0.35;                // tip in the lower lobe: upper lobe shut off
      if (T.side === 'right') blocked = 0.3;                                     // a left tube in the right: RUL shut off
      return { side: T.side, blocked };
    }
    let blocked = 0;
    if (pos.pos === 'shallow' || pos.hern) blocked = 0.4;                        // cuff over the carina, half blocking the other side
    return { side: other, blocked };
  },
  // Lungs getting air, and how much of each is blocked: { left: blocked | null, right: blocked | null }
  ventilated() {
    const out = { left: null, right: null };
    const add = (r) => {
      const sides = r.side === 'both' ? ['left', 'right'] : [r.side];
      sides.forEach((s) => { out[s] = out[s] === null ? r.blocked : Math.min(out[s], r.blocked); });
    };
    if (!this.clampT) add(this.reach('tracheal'));
    if (!this.clampB) add(this.reach('bronchial'));
    // Unsealed bronchial cuff: air leaks across to the other lung (it does not stay collapsed).
    const T = this.M.tube;
    if ((this.clampT !== this.clampB) && T.side && !T.sealed()) { if (out.left === null) out.left = 0.7; if (out.right === null) out.right = 0.7; this.leaking = true; }
    else this.leaking = false;
    return out;
  },
  oneLung() { const v = this.ventilated(); return (v.left === null) !== (v.right === null) ? (v.left === null ? 'right' : 'left') : null; },

  // ---- Every frame ----------------------------------------------------------------------------------------
  update(dt) {
    if (!this.on) return;
    const sp = this.mode === 'bleed' ? 1 : this.SPEED, d = dt * sp;
    this.t += d;
    const vent = this.ventilated(), one = this.oneLung(), v = this.v, s = this.s;
    const none = vent.left === null && vent.right === null;
    // Shunt.
    let S;
    if (none) S = 1;
    else if (one) {
      this.olvT += d;
      S = this.sBase + this.extraShunt + 0.06 * Math.exp(-this.olvT / 180) + 0.3 * vent[one];   // early: before HPV
      if (v.peep >= 5 && v.peep <= 10) S -= 0.03; else if (v.peep < 3) S += 0.04; else if (v.peep > 12) S += 0.03;
      const sinceRecruit = this.t - this.recruitAt;
      if (sinceRecruit < 900) S -= 0.05 * (v.peep >= 5 ? 1 : Math.max(0, 1 - sinceRecruit / 120));
      if (this.cpap && (one === 'left' ? this.clampT : this.clampB)) S -= 0.12;
    } else S = 0.05 + 0.1 * ((vent.left || 0) + (vent.right || 0)) / 2;
    // Haemoptysis: blood floods the airway until the healthy lung is sealed off and ventilated alone.
    if (this.mode === 'bleed') {
      const isolated = this.isolated();
      if (isolated && s.isolatedAt === null) { s.isolatedAt = this.t; this.say('Lungs separated ✔ — the healthy lung is ventilated on its own; the bleeding side is sealed off (suction it through its lumen).', 'ok'); this.M.refresh(); }
      if (!isolated) {
        S = Math.max(S, 0.42);
        if (vent[this.bleedSide] !== null && vent[this.bleedSide === 'left' ? 'right' : 'left'] !== null) s.contaminated += d;   // blood blown into the good lung
        S += Math.min(0.25, s.contaminated / 200);
      } else S = Math.min(S, 0.18 + Math.min(0.15, s.contaminated / 300));
      this.bloodShow(isolated);
    }
    S = Math.max(0, Math.min(1, S));
    const eff = S - 0.18 * (v.fio2 - 0.5);
    let target = none ? 50 : 99 - 60 * Math.max(0, eff - 0.10);
    target = Math.max(50, Math.min(100, target));
    this.spo2 += (target - this.spo2) * (1 - Math.exp(-d / (none ? 25 : 40)));
    this.minSpo2 = Math.min(this.minSpo2, this.spo2);
    // Pressures, CO₂, heart.
    const C = (one ? 25 : none ? 10 : 50) * (1 - 0.8 * (one ? vent[one] : 0)) * (this.leaking ? 1.5 : 1);
    this.ppeak = Math.round(v.peep + v.vt / C + 5);
    const mvNorm = 6000 * this.pbw / 70, mv = none ? 1 : v.vt * v.rr;
    this.etco2 = none ? 0 : Math.round(Math.min(90, 38 * mvNorm / mv));
    const hyp = Math.max(0, 92 - this.spo2);
    this.hr = Math.round(78 + hyp * 1.6 + (this.t - this.recruitAt < 25 ? 8 : 0));
    this.bp = this.t - this.recruitAt < 25 ? [92, 55] : [125 - hyp * 0.6, 72];
    // Score bookkeeping during one-lung ventilation.
    if (one && (this.stage === 'olv' || this.stage === 'event')) {
      s.olvTime += d;
      if (v.vt / this.pbw > 6.5) s.over6 += d;
      if (v.peep < 3) s.noPeep += d;
      if (this.ppeak > 35) s.highP += d;
    }
    if (this.spo2 < 90) s.below90 += d;
    if (this.spo2 < 92 && s.below92At === null && this.stage !== 'supine') s.below92At = this.t;
    if (v.fio2 >= 0.99 && s.fio2At === null) s.fio2At = this.t;
    if (this.stage === 'event' && this.M.mode !== 'off') s.scopedInEvent = true;
    // The desaturation event.
    if (this.stage === 'olv' && one && this.olvT > this.eventDue) this.startEvent();
    if (this.stage === 'event') {
      this.stableFor = this.spo2 >= 93 && this.ppeak <= 35 ? this.stableFor + d : 0;
      if (this.stableFor > 90) { this.stage = 'closing'; this.closeAt = this.t + 150; this.say('Saturation stable again ✔. The operation goes on…', 'ok'); this.M.refresh(); }
    }
    if (this.stage === 'closing' && this.t > this.closeAt && !this.closingAsked) {
      this.closingAsked = true;
      this.say('Surgeon: "Finished — please re-inflate the lung, I want to see it expand and check for air leaks."', 'info'); this.M.refresh();
    }
    // Pulse oximeter beep: pitch falls with the saturation (the sound everyone in theatre listens to).
    if (this.t - this.lastBeep > 60 / this.hr * sp && FX.on && FX.on()) { this.lastBeep = this.t; FX.tone(300 + (this.spo2 - 60) * 14, 0.07, 0.05); }
    // 2026-12-11: monitor alarms (js/fx.js FX.Alarm).
    FX.Alarm.vitals({ spo2: this.spo2, hr: this.hr, paw: this.ppeak, bpSys: this.bp[0] });
    this.vt = (this.vt || 0) + dt;
    if (this.vt > 0.25) { this.vt = 0; this.vitals(); }     // the monitor redraws 4× a second
  },

  startEvent() {
    const M = this.M, T = M.tube, one = this.oneLung();
    this.stage = 'event'; this.s.eventAt = this.t;
    const migrate = this.real ? Math.random() < 0.5 : true;
    if (migrate && T.side === 'left') {
      // Surgical traction / head movement: the tube moves — out if the right lung is ventilated (cuff over the carina),
      // in if the left lung is ventilated (tip into the lower lobe, upper lobe shut off).
      const d = one === 'right' ? -(T.u - DLT.Tube.CUFF_DIST - DLT.Tube.CUFF_LEN + 7) : (T.lmbLen - T.u + 1);
      T.u += d; T.rebuild(); M.changed();
      if (M.mode !== 'off') M.setMode(M.mode, true);
      this.s.event = 'migrate';
    } else { this.extraShunt = 0.12; this.s.event = 'shunt'; }
    this.say('The saturation is falling… (surgeon is working on the lung)', 'warn');
    M.refresh();
  },

  // Haemoptysis: the healthy lung ventilated alone, the bleeding side sealed off.
  isolated() {
    if (this.mode !== 'bleed') return false;
    const T = this.M.tube, pos = T.classify(), vent = this.ventilated();
    const good = this.bleedSide === 'left' ? 'right' : 'left';
    return T.side && T.sealed() && !pos.hern && pos.pos !== 'trachea' && pos.pos !== 'shallow'
      && vent[good] !== null && vent[this.bleedSide] === null;
  },

  // ---- Blood in the airway (haemoptysis): dark red pools at the bleeding bronchus, and in the trachea until sealed ----
  makeBlood() {
    this.removeBlood();
    const M = this.M, a = M.airway;
    const br = a.branches.find((b) => !b.isMain && b.name.toLowerCase().startsWith(this.bleedSide + ' main'));
    const mat = new THREE.MeshStandardMaterial({ color: 0x3d0204, roughness: 0.08, metalness: 0.1, emissive: 0x120000, emissiveIntensity: 0.5 });
    // A pool: a flattened ellipsoid lying on the posterior wall (the patient is supine), long along the airway.
    // depth = how far it fills up from the wall (fraction of the radius), len = its length in mm.
    const POST = -Math.PI / 2;
    const pool = (b, i, depth, len) => {
      const r = FOB.Airway.profileAt(b, i, 0, POST);
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), mat);
      m.matrixAutoUpdate = false;
      const basis = new THREE.Matrix4().makeBasis(b.R[i], b.U[i], b.T[i]);
      const scale = new THREE.Matrix4().makeScale(r * 0.92, r * depth, len / 2);
      const pos = b.P[i].clone().addScaledVector(b.U[i], -r);
      m.matrix.copy(basis).multiply(scale).setPosition(pos);
      M.scene.add(m); return m;
    };
    this.blood = { mat, bronchus: pool(br, Math.floor(br.P.length * 0.7), 0.3, 24) };   // a level of blood in the bleeding bronchus
    // Blood on the lens: a red see-through layer over the scope circle (dlt.css #d-bloodlens), strong until the
    // lungs are separated (fresh blood keeps welling up), faint after.
    document.getElementById('d-bloodlens').hidden = false;
  },
  bloodShow(isolated) {
    const el = document.getElementById('d-bloodlens');
    if (!el) return;
    el.style.opacity = this.M.mode === 'off' ? 0 : isolated ? 0.25 : 0.85;
    // Sit exactly on the scope circle (centred in the 3D picture, radius from scopeview.js).
    const box = document.getElementById('app').getBoundingClientRect();
    const r = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--scope-r')) || 200;
    Object.assign(el.style, { left: `${box.left + box.width / 2 - r}px`, top: `${box.top + box.height / 2 - r}px`, width: `${2 * r}px`, height: `${2 * r}px` });
  },
  removeBlood() {
    const el = document.getElementById('d-bloodlens'); if (el) el.hidden = true;
    if (!this.blood) return;
    const M = DLT.Main;
    M.scene.remove(this.blood.bronchus); this.blood.bronchus.geometry.dispose();
    this.blood.mat.dispose(); this.blood = null;
  },

  // ---- Listening (both sides, with the clamps as they are) ----
  listen() {
    const vent = this.ventilated(), T = this.M.tube;
    const side = (s) => {
      const b = vent[s];
      if (b === null) return 'silent';
      if (b >= 0.6) return 'faint (air leaking across)';
      if (b > 0.3) return s === 'left' ? 'upper zone silent, lower zone heard' : 'upper zone silent, lower zone heard';
      if (b > 0.2) return 'reduced';
      return 'clear breath sounds';
    };
    if (this.clampT && !this.clampB) this.s.testT = true;
    if (this.clampB && !this.clampT) this.s.testB = true;
    let m = `Listening — LEFT: <b>${side('left')}</b> · RIGHT: <b>${side('right')}</b>.`;
    if (this.clampT !== this.clampB && T.side && !T.sealed()) m += ' Air hisses out of the open cap of the clamped lumen: the bronchial cuff is not sealing.';
    if (this.clampT && this.clampB) m = 'Both lumens clamped — no ventilation at all! Unclamp one.';
    if (this.mode === 'bleed') m += ` Coarse crackles over the ${this.bleedSide.toUpperCase()} side.`;
    this.say(m, 'info');
  },

  // ---- Buttons ----
  act(a) {
    const M = this.M, v = this.v, s = this.s;
    if (!this.on) return false;
    // Steps that only belong to one stage of the operation (their buttons are shown only then).
    const only = { turn: ['supine'], olvgo: ['lateral'], reexpand: ['closing'], recruit: ['olv', 'event', 'closing', 'bleed'],
      cpap: ['olv', 'event', 'closing'], tlv: ['olv', 'event', 'closing', 'bleed'], aec1: ['exchange'], aec2: ['exchange'], aec3: ['exchange'],
      extubate: ['end', 'bleed'], keep: ['end', 'bleed'], exchange: ['end', 'bleed'] };
    if (only[a] && !only[a].includes(this.stage)) return true;
    switch (a) {
      case 'clampT': this.clampT = !this.clampT; this.clampMsg('tracheal', this.clampT); break;
      case 'clampB': this.clampB = !this.clampB; this.clampMsg('bronchial', this.clampB); break;
      case 'listen': this.listen(); break;
      case 'tlv':
        if (this.stage === 'event' && this.spo2 > 88 && s.fio2At === null) s.tlvEarly = true;
        this.clampT = this.clampB = false; this.cpap = false;
        this.say('Back to two-lung ventilation (both lumens open) — the surgeon has to stop until the saturation recovers.', 'info'); break;
      case 'cpap': this.cpap = !this.cpap;
        this.say(this.cpap ? 'CPAP 5 cmH₂O (oxygen) to the operated lung through the clamped lumen — it stays partly inflated: tell the surgeon.' : 'CPAP off.', 'info'); break;
      case 'recruit':
        if (!this.oneLung() && this.ventilated().left === null && this.ventilated().right === null) { this.say('No lung is being ventilated.', 'warn'); break; }
        this.recruitAt = this.t;
        this.say('Recruitment of the ventilated lung (30 cmH₂O for 20 s): watch the blood pressure. Keep PEEP ≥ 5 afterwards or it collapses again.', 'info'); break;
      case 'fio2up': v.fio2 = Math.min(1, Math.round((v.fio2 + 0.1) * 10) / 10); break;
      case 'fio2dn': v.fio2 = Math.max(0.3, Math.round((v.fio2 - 0.1) * 10) / 10); break;
      case 'fio2max': v.fio2 = 1; break;
      case 'peepup': v.peep = Math.min(15, v.peep + 1); break;
      case 'peepdn': v.peep = Math.max(0, v.peep - 1); break;
      case 'vtup': v.vt = Math.min(800, v.vt + 25); break;
      case 'vtdn': v.vt = Math.max(150, v.vt - 25); break;
      case 'rrup': v.rr = Math.min(30, v.rr + 1); break;
      case 'rrdn': v.rr = Math.max(6, v.rr - 1); break;
      case 'turn': this.turn(); break;
      case 'olvgo': this.goOLV(); break;
      case 'reexpand':
        this.clampT = this.clampB = false; this.cpap = false; this.recruitAt = this.t; s.reexpanded = true;
        this.stage = 'end';
        this.say('Both lumens open, gentle manual breaths: the operated lung re-expands under the surgeon\'s eyes ✔ (no air leak). Now: what happens to the tube?', 'ok'); break;
      case 'extubate': this.endChoice('extubate'); break;
      case 'keep': this.endChoice('keep'); break;
      case 'exchange': this.stage = 'exchange'; this.say(`Exchange: FiO₂ 1.0, suction both lumens, videolaryngoscope ready, deflate both cuffs. How deep does the exchange catheter go? The DLT is at ${M.teeth(M.tube.u)} cm.`, 'info'); break;
      case 'aec1': case 'aec2': case 'aec3': this.exchange(a); break;
      default: return false;
    }
    M.refresh();
    return true;
  },

  clampMsg(lumen, on) {
    const r = this.reach(lumen);
    const to = r.side === 'both' ? 'both lungs (the tip is in the trachea)' : `the ${r.side.toUpperCase()} lung`;
    this.say(on ? `${lumen === 'tracheal' ? 'Tracheal' : 'Bronchial'} lumen clamped, its cap opened — ${to} is no longer ventilated.`
      : `${lumen === 'tracheal' ? 'Tracheal' : 'Bronchial'} lumen unclamped — it ventilates ${to}.`, 'info');
    if (on && this.stage === 'olv' || on && this.stage === 'event') this.checkClamp();
  },

  turn() {
    const M = this.M, T = M.tube;
    let d = 0;
    if (this.real) { const r = Math.random(); d = r < 0.6 ? -(6 + Math.random() * 8) : r < 0.8 ? 4 + Math.random() * 4 : 0; }
    else d = -9;
    T.u += Math.round(d); T.rebuild(); M.changed();
    if (M.mode !== 'off') M.setMode(M.mode, true);
    this.stage = 'lateral';
    this.turnedAt = this.t;
    this.say(`Turned onto the ${this.opSide === 'left' ? 'RIGHT' : 'LEFT'} side, ${this.opSide} side up. Head and neck moved — the tube may have moved too. Look again before one-lung ventilation.`, 'warn');
  },

  goOLV() {
    const M = this.M;
    if (M.st.checkedT) this.s.recheck = true;
    this.stage = 'olv'; this.olvStart = this.t;
    if (!this.clampT && !this.clampB) { this.say(`Surgeon: "Start one-lung ventilation please." — clamp the lumen that goes to the ${this.opSide.toUpperCase()} lung.`, 'info'); return; }
    this.checkClamp();
  },

  // Is the operated lung collapsing?
  checkClamp() {
    const vent = this.ventilated(), op = this.opSide;
    if (!this.clampT && !this.clampB) return;
    if (vent[op] !== null && !this.leaking) {
      this.s.wrongClamp++;
      this.say(`Surgeon: "The ${op} lung is INFLATING — that's the side I'm operating on!" The wrong lumen is clamped.`, 'warn');
    } else if (this.leaking) this.say('Surgeon: "The lung goes down slowly and keeps coming back up." — the bronchial cuff is not sealing.', 'warn');
    else this.say(`Surgeon: "Good — the ${op} lung is collapsing nicely." Now protective settings for one lung.`, 'ok');
  },

  endChoice(c) {
    const M = this.M;
    this.s.end = c;
    const msg = {
      extubate: 'Cuffs down, suction, the patient wakes and is extubated at the end.',
      keep: 'The DLT stays in — the patient goes to intensive care with the lungs still separated.',
    }[c];
    this.say(msg, 'info');
    this.stage = 'done';
    M.finish();
  },

  exchange(a) {
    const M = this.M, D = Number(M.teeth(M.tube.u));
    const depth = a === 'aec1' ? D - 2 : a === 'aec2' ? D + 1 : D + 6;
    this.s.end = 'exchange'; this.s.exchange = a;
    this.say(`Catheter to ${depth.toFixed(0)} cm. ${a === 'aec3' ? 'It went well past the tube tip — the catheter can perforate a bronchus (pneumothorax). ' : ''}`
      + 'DLT withdrawn over it, single-lumen tube railroaded under videolaryngoscopy, capnography confirms ✔', a === 'aec3' ? 'warn' : 'ok');
    this.stage = 'done';
    M.finish();
  },

  // ---- Panel buttons for this part (B = button maker, row = row maker; from main.js) ----
  actions(B, row) {
    const st = this.stage, v = this.v, M = this.M;
    let h = '';
    // (The ventilator buttons are on the monitor itself — see vitals().)
    const scopeRow = row(B('trach', 'Scope: tracheal', { cls: M.mode === 'trach' ? 'on' : '' }), B('bronch', 'Scope: bronchial', { cls: M.mode === 'bronch' ? 'on' : '' }), B('scopeout', 'Scope out', { dis: M.mode === 'off' }));
    const clampRow = row(B('clampT', this.clampT ? '&#128274; Tracheal clamped' : 'Clamp tracheal', { cls: this.clampT ? 'on' : '' }),
      B('clampB', this.clampB ? '&#128274; Bronchial clamped' : 'Clamp bronchial', { cls: this.clampB ? 'on' : '' }), B('listen', '&#129658; Listen'));
    const tubeRow = row(B('cuffdown', '&minus; 0.5 mL'), B('cuffup', '+ 0.5 mL'), B('out5', 'Tube out 0.5'), B('in5', 'Tube in 0.5'));
    if (st === 'end') return row(B('extubate', 'Extubate')) + row(B('exchange', 'Exchange to a single-lumen tube')) + row(B('keep', 'Keep the DLT (to ICU)'));
    if (st === 'exchange') {
      const D = Number(M.teeth(M.tube.u));
      return `<div class="c-muted">Exchange catheter depth (DLT at ${D} cm):</div>`
        + row(B('aec1', `${(D - 2).toFixed(0)} cm`), B('aec2', `${(D + 1).toFixed(0)} cm`), B('aec3', `${(D + 6).toFixed(0)} cm`));
    }
    h += scopeRow + clampRow + tubeRow;
    if (st === 'bleed') {
      if (this.s.isolatedAt !== null) h += row(B('keep', 'Keep the DLT → ICU', { cls: 'c-primary' })) + row(B('exchange', 'Exchange tube'), B('extubate', 'Extubate'));
      return h;
    }
    if (st === 'supine') h += row(B('turn', `Turn to the ${this.opSide === 'left' ? 'right' : 'left'} side &#9654;`, { cls: 'c-primary' }));
    else if (st === 'lateral') h += row(B('olvgo', 'Surgery starts: one-lung ventilation &#9654;', { cls: 'c-primary' }));
    else if (st === 'olv' || st === 'event' || st === 'closing') {
      h += row(B('recruit', 'Recruit'), B('cpap', this.cpap ? 'CPAP on' : 'CPAP op. lung', { cls: this.cpap ? 'on' : '' }), B('tlv', 'Two-lung ventilation'));
      if (st === 'closing' && this.closingAsked) h += row(B('reexpand', 'Re-expand the operated lung &#9654;', { cls: 'c-primary' }));
    }
    return h;
  },

  steps() {
    const st = this.stage, s = this.s, d = (x) => (x ? ' class="done"' : '');
    const order = ['supine', 'lateral', 'olv', 'event', 'closing', 'end', 'exchange', 'done'];
    const past = (x) => order.indexOf(st) > order.indexOf(x);
    if (this.mode === 'bleed') {
      return [`<li${d(this.M.tube && this.M.tube.side)}>Left DLT into a bronchus (fast)</li>`,
        `<li${d(s.isolatedAt !== null)}>Bleeding side sealed off, healthy lung ventilated alone</li>`,
        `<li${d(st === 'done')}>Decide what happens to the tube → finish</li>`];
    }
    return [`<li${d(s.testT && s.testB)}>Clamp-and-listen: each lumen clamped in turn</li>`,
      `<li${d(past('supine'))}>Turn to lateral, ${this.opSide} side up</li>`,
      `<li${d(s.recheck || past('lateral') && this.M.st.checkedT)}>Look again with the scope after turning</li>`,
      `<li${d(past('lateral'))}>Clamp the lumen to the ${this.opSide} lung → one-lung ventilation</li>`,
      `<li${d(past('event'))}>Protective settings; treat the falling saturation step by step</li>`,
      `<li${d(s.reexpanded)}>Re-expand the operated lung under vision</li>`,
      `<li${d(st === 'done')}>Extubate, exchange or keep the tube</li>`];
  },

  // The monitor + ventilator box (bottom-right). Built once so its buttons stay clickable; then only the
  // numbers are rewritten (4× a second).
  vitals() {
    const el = document.getElementById('d-vitals'); if (!el) return;
    if (!el.dataset.built) {
      el.dataset.built = '1';
      const knob = (k, label, unit) => `<div class="v-knob"><span>${label}</span><button data-a="${k}dn">&minus;</button>`
        + `<b data-f="${k}"></b><button data-a="${k}up">+</button><small>${unit}</small></div>`;
      el.innerHTML = `<div class="v-mon"><div class="v-sp" data-f="sp"></div><div data-f="hr"></div><div data-f="co2"></div></div>`
        + `<div class="v-vent"><div class="v-t">Ventilator</div>${knob('vt', 'VT', 'mL')}<div class="v-kg" data-f="kg"></div>`
        + `${knob('rr', 'Rate', '/min')}${knob('peep', 'PEEP', 'cmH₂O')}${knob('fio2', 'FiO₂', '')}`
        + `<button class="v-max" data-a="fio2max">FiO₂ 1.0</button></div>`
        + `<div data-f="lungs"></div><div class="v-clock" data-f="clock"></div>`;
      el.addEventListener('click', (e) => { const b = e.target.closest('button[data-a]'); if (b) { DLT.Main.act(b.dataset.a); this.vitals(); } });
    }
    const f = (k) => el.querySelector(`[data-f="${k}"]`);
    const sp = Math.round(this.spo2), v = this.v, one = this.oneLung(), vent = this.ventilated();
    const clock = Math.round(this.t), mm = Math.floor(clock / 60), ss = String(clock % 60).padStart(2, '0');
    const sc = f('sp'); sc.className = `v-sp ${sp >= 94 ? '' : sp >= 90 ? 'warn' : 'bad'}`; sc.innerHTML = `SpO₂ <b>${sp}</b>%`;
    f('hr').textContent = `HR ${this.hr} · BP ${Math.round(this.bp[0])}/${this.bp[1]}`;
    f('co2').innerHTML = `EtCO₂ ${this.etco2 || '—'} · P<sub>peak</sub> <span class="${this.ppeak > 35 ? 'bad' : this.ppeak > 30 ? 'warn' : ''}">${this.ppeak}</span>`;
    f('vt').textContent = v.vt; f('rr').textContent = v.rr; f('peep').textContent = v.peep; f('fio2').textContent = v.fio2.toFixed(1);
    const kg = v.vt / this.pbw, kgEl = f('kg');
    kgEl.textContent = `= ${kg.toFixed(1)} mL/kg predicted weight (${Math.round(this.pbw)} kg)`;
    kgEl.className = `v-kg ${one && kg > 6.5 ? 'warn' : ''}`;
    f('lungs').innerHTML = (vent.left === null && vent.right === null ? '<b class="bad">NO VENTILATION</b>'
      : one ? `One lung: <b>${one.toUpperCase()}</b>` : 'Two lungs')
      + (this.cpap ? ' · CPAP other lung' : '') + (this.leaking ? ' · <span class="warn">cuff leak</span>' : '');
    f('clock').textContent = `${this.mode === 'bleed' ? 'Time' : 'Surgery clock (4×)'} ${mm}:${ss}`;
  },

  // ---- Score rows for this part ----
  score() {
    const s = this.s, rows = [], tips = [];
    let cap = 100;
    const pen = (label, p) => rows.push({ label, points: -p });
    const ok = (label) => rows.push({ label, points: 0 });
    const min = Math.round(this.minSpo2);
    if (this.mode === 'bleed') {
      if (s.isolatedAt === null) { pen('Lungs NOT separated', 50); cap = 30; tips.push(`Bleeding from the ${this.bleedSide.toUpperCase()} lung: the cuff must seal off the bleeding side and only the healthy lung may be ventilated. ${this.bleedSide === 'right' ? 'Left DLT in the left main bronchus: inflate the bronchial cuff, ventilate through the bronchial lumen, clamp the tracheal lumen (and suction the right side through it).' : 'Left DLT in the bleeding left main bronchus: the bronchial cuff seals it off; clamp the bronchial lumen (suction through it) and ventilate the right lung through the tracheal lumen.'}`); }
      else {
        const t = Math.round(s.isolatedAt);
        if (t > 120) pen(`Lungs separated after ${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`, Math.min(20, Math.round((t - 120) / 10)));
        else ok(`Lungs separated in ${t} s`);
      }
      if (s.contaminated > 10) { pen('Blood blown into the healthy lung (both sides ventilated while bleeding)', Math.min(15, Math.round(s.contaminated / 10))); tips.push('While the bleeding side is open, every breath to both lungs spreads blood into the healthy one. Clamp the bleeding side as soon as the tube is in.'); }
      const e = s.end;
      if (e === 'keep') ok('DLT kept for intensive care');
      else if (e === 'exchange') { pen('Tube exchanged during active bleeding', 15); tips.push('With the bleeding not yet controlled, keep the DLT: an exchange loses the isolation and can lose the airway. Interventional radiology (bronchial artery embolisation) or surgery comes next.'); }
      else if (e === 'extubate') { pen('Extubated during massive haemoptysis', 30); cap = Math.min(cap, 40); }
    } else {
      if (s.testT && s.testB) ok('Clamp-and-listen test, both lumens');
      else { pen(`Clamp-and-listen test incomplete${!s.testT && !s.testB ? '' : ' (one lumen)'}`, (s.testT ? 0 : 3) + (s.testB ? 0 : 3)); tips.push('Clamp-and-listen: clamp the tracheal lumen (open its cap) → only the left side should move and be heard, and no air should hiss out of the cap (cuff sealed). Then clamp the bronchial lumen → only the right. It is quick, but the scope is the real proof.'); }
      if (s.recheck) ok('Looked again with the scope after turning');
      else { pen('Not re-checked with the scope after turning', 10); tips.push('Turning to lateral (head and neck moving) moves a DLT — most often OUT by 1–2 cm. Always look again through the tracheal lumen before one-lung ventilation.'); }
      if (s.wrongClamp) { pen(`Wrong lumen clamped (${s.wrongClamp}×)`, 10); tips.push(`Left DLT: the BRONCHIAL lumen goes to the left lung, the TRACHEAL lumen to the right. To collapse the ${this.opSide} lung, clamp the ${this.opSide === 'left' ? 'bronchial' : 'tracheal'} lumen and open its cap.`); }
      const T = s.olvTime || 1;
      if (s.over6 / T > 0.3) { pen('Tidal volume above 6 mL/kg predicted body weight during one-lung ventilation', 8); tips.push(`Protective one-lung ventilation: VT 4–6 mL/kg PREDICTED body weight (here ${Math.round(this.pbw * 4 / 10) * 10}–${Math.round(this.pbw * 6 / 10) * 10} mL), PEEP 5, plateau pressure under 25 cmH₂O; raise the rate and accept some extra CO₂.`); }
      else ok('Protective tidal volume');
      if (s.noPeep / T > 0.3) pen('No PEEP on the ventilated lung', 5);
      if (s.highP > 20) pen('Peak pressure above 35 cmH₂O', 5);
      if (s.event) {
        if (s.below92At !== null && (s.fio2At === null || s.fio2At - s.below92At > 30)) { pen('FiO₂ not raised to 1.0 promptly when the saturation fell', 5); }
        if (!s.scopedInEvent) pen('Tube position not checked with the scope during the desaturation', s.event === 'migrate' ? 5 : 5);
        if (s.event === 'migrate') {
          const pos = this.M.tube.classify();
          if (this.stage !== 'done' || pos.pos === 'deep' || pos.pos === 'shallow' || pos.hern) { /* judged by the final position rows */ }
          tips.push(this.opSide === 'left'
            ? 'This time the tube had been pulled OUT: the blue cuff sat over the carina and half blocked the right main bronchus (the ventilated lung) — high pressure, low saturation. Deflate, advance under vision, re-inflate.'
            : 'This time the tube had slipped IN: its tip in the left lower lobe shut off the left upper lobe of the ventilated lung — high pressure, low saturation. Deflate, withdraw under vision, re-inflate.');
        } else tips.push('This time the cause was physiology — blood still flowing through the collapsed lung (shunt). The steps: FiO₂ 1.0 → check the tube with the scope → recruit the ventilated lung and keep PEEP 5–10 → CPAP 5 cmH₂O to the operated lung → if still falling, back to two-lung ventilation.');
        if (s.tlvEarly) pen('Two-lung ventilation before the simple steps', 3);
      }
      if (min < 80) { pen(`Lowest SpO₂ ${min} %`, 20); cap = Math.min(cap, 60); }
      else if (min < 85) pen(`Lowest SpO₂ ${min} %`, 10);
      else ok(`Lowest SpO₂ ${min} %`);
      if (s.below90 > 30) { const b = Math.round(s.below90); pen(`SpO₂ under 90 % for ${Math.floor(b / 60)} min ${b % 60} s (surgery clock)`, Math.min(10, Math.round(b / 20))); }
      if (!s.reexpanded) { pen('Operated lung not re-expanded under vision', 5); }
      const e = s.end, sv = this.staysVentilated;
      if (sv) {
        if (e === 'exchange') ok('Exchanged to a single-lumen tube for ventilation in ICU');
        else if (e === 'keep') { pen('DLT left in for ventilation in ICU', 5); tips.push('For ventilation after surgery, change to a single-lumen tube: a DLT is easily displaced, harder to suction and to manage for ICU staff.'); }
        else { pen('Extubated although planned to stay ventilated', 10); }
      } else {
        if (e === 'extubate') ok('Extubated at the end');
        else if (e === 'exchange') { pen('Unnecessary tube exchange', 3); }
        else pen('DLT kept without a reason', 10);
      }
      if (s.exchange === 'aec3') { pen('Exchange catheter pushed past the tube tip', 10); tips.push('Insert the exchange catheter no deeper than the DLT tip (or a little less): beyond it, it can perforate a small bronchus. Use a long, soft-tipped catheter made for DLTs, and a videolaryngoscope for the new tube.'); }
    }
    if (min < 70) { cap = Math.min(cap, 30); tips.unshift(`The saturation fell to ${min} % — dangerous hypoxaemia.`); }
    return { rows, tips, cap };
  },
};
