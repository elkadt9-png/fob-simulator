// model.js — 8b-1: the NUMBERS behind the rigid-handle intubating laryngeal mask (iLMA) page (ilma.html).
// No drawing here: main.js asks this file what happens, side.js and view3d.js draw it.
//
// Generic device (no brand look): a rigid curved metal airway tube with a handle, a laryngeal mask with a cuff, and
// a movable bar in the mask's opening that lifts the epiglottis when the tube pushes it (the "elevating bar"). It
// comes with its own straight, soft-tipped, wire-reinforced tube and a stabilising rod used to take the mask out
// over the tube.
//
// ---- ASSUMPTIONS (typical teaching values; the user checks them — makers differ) ----------------------------------
//   Size by weight: 3 = 30–50 kg, 4 = 50–70 kg, 5 = 70–100 kg (and above). Cuff maximum 20 / 30 / 40 mL.
//   Cuff pressure: never above 60 cmH₂O. Here pressure = 60 × (mL / seal volume)² where the seal volume is about
//     half the maximum; it seals from ~0.8 × the seal volume.
//   Tube depth is read at the top of the handle. 15 cm (the transverse line) = the tube tip is just at the elevating bar.
//   Past 15 cm (x = depth − 15):
//     epiglottis folded down ........ firm resistance at x ≈ 1.5 cm
//     aimed too anterior / lateral .. resistance at x ≈ 2.5–3 cm (anterior commissure, vallecula, arytenoid)
//     aimed too posterior / too deep  NO resistance — it goes into the oesophagus (only the capnogram tells you)
//     good alignment ................ a slight give through the cords at x ≈ 2.5 cm (gc)
//   Good final depth: tip 4–8 cm below the cords (cuff below the cords, tip well above the carina).
//   Alignment that still lets the tube in: sagittal error within −10°…+12°, depth within ±8 mm, sideways within 5 mm.
//   Chandy step 2 (lifting the handle a few mm) widens the window by 6° and 4 mm.
//   Up-down manoeuvre (mask withdrawn ~6 cm, cuff up, pushed back in): unfolds the epiglottis 75 % of the time.
//   Ventilation: tidal volume and leak follow the alignment and the cuff. Apnoea while the tube is being passed.
//   Oxygen: a "reserve" in seconds after pre-oxygenation (case value); once used up the SpO₂ falls, faster and faster.

window.ILMA = window.ILMA || {};

ILMA.Model = {
  SIZES: [3, 4, 5],
  MAX_ML: { 3: 20, 4: 30, 5: 40 },
  sizeFor(kg) { return kg < 50 ? 3 : kg < 70 ? 4 : 5; },

  // Patients. err: spread of the placement errors in Real-life (sd), Learning uses the fixed 'learn' errors.
  CASES: [
    { id: 'cico', name: "Can't intubate", op: 'Emergency laparotomy — failed laryngoscopy',
      sex: 'M', h: 178, kg: 82, spo2: 97, reserve: 150, gc: 2.5, trach: 12,
      sd: { ang: 7, dz: 5, lat: 2, down: 0.15 }, learn: { ang: 9, dz: 2, lat: 0, down: false },
      desc: 'Three looks with a videolaryngoscope: only the epiglottis. Mask ventilation is fine, saturation 97 %. Plan B: an intubating laryngeal mask, then a tube through it. Re-oxygenate between attempts.' },
    { id: 'obese', name: 'Obese', op: 'Bariatric surgery — difficult laryngoscopy', sex: 'F', h: 165, kg: 128, spo2: 96, reserve: 70, gc: 3, trach: 11,
      sd: { ang: 10, dz: 6, lat: 2.5, down: 0.25 }, learn: { ang: 12, dz: 4, lat: 0, down: false },
      desc: 'BMI 47, ramped. Laryngoscopy failed twice. Big tongue, short neck — the mask seats less well and her saturation falls fast once she stops being ventilated. Short attempts, re-oxygenate in between.' },
    { id: 'cspine', name: 'Neck injury', op: 'Unstable C5 fracture — in-line stabilisation', sex: 'M', h: 182, kg: 88, spo2: 98, reserve: 200, gc: 2.5, trach: 12.5,
      sd: { ang: 8, dz: 5, lat: 2, down: 0.15 }, learn: { ang: -11, dz: -3, lat: 0, down: false },
      desc: 'Collar front off, a colleague holds the head in line. The head must not move: no sniffing position. The intubating mask goes in with the head neutral — one of its strengths.' },
    { id: 'radio', name: 'Radiotherapy neck', op: 'Neck dissection after radiotherapy', sex: 'M', h: 172, kg: 66, spo2: 97, reserve: 160, gc: 2.5, trach: 11.5, hard: true,
      sd: { ang: 14, dz: 8, lat: 3.5, down: 0.3 }, learn: { ang: 14, dz: 6, lat: 3, down: true },
      desc: 'Stiff, woody neck after radiotherapy; the larynx does not move. The mask may never line up well and blind passes often fail here. The scope through the mask is the safer plan.' },
  ],

  // A fresh patient + device state for one run.
  create(kase, level, tech) {
    const real = level === 'real';
    const rn = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    return {
      k: kase, real, tech,
      size: null, flat: false, ins: false, ml: 0, inserted: 0,
      // Placement errors made by the insertion (+ang = opening aims POSTERIOR, +dz = too DEEP, lat mm sideways).
      base: real ? { ang: rn() * kase.sd.ang, dz: rn() * kase.sd.dz, lat: rn() * kase.sd.lat } : { ...kase.learn },
      downP: real ? kase.sd.down : (kase.learn.down ? 1 : 0),
      down: false,
      adj: { ang: 0, dz: 0 },        // the operator's handle changes (Chandy 1: rock; in / out)
      lift: false,                   // Chandy 2
      d: 0,                          // tube depth at the handle (cm); 0 = tube not in
      path: null,                    // once the tip passes the bar: 'trachea' | 'oeso' | 'epi' | 'ant' | 'lat'
      tml: 0,                        // tube cuff (mL)
      trauma: 0, forced: 0,
      spo2: kase.spo2, reserve: kase.reserve, low: kase.spo2, apnoea: 0,
      removed: false, rodUsed: false, maskCuffDown: false, connectorOff: false, dislodged: 0,
      connected: false, removing: false, oesoBreaths: 0, stage: 0,
    };
  },

  // The effective alignment of the mask opening with the glottis.
  align(m) {
    const right = m.dev === 'gel' ? ILMA.Gel.sizeFor(m.k.kg) : this.sizeFor(m.k.kg);   // 8b-2: gel mask sizes differ
    const fit = m.size == null ? 0 : (m.size - right) * -7;   // one size too small → 7 mm deeper
    return { ang: m.base.ang + m.adj.ang, dz: m.base.dz + m.adj.dz + fit, lat: m.base.lat + (m.adj.lat || 0), down: m.down };   // 8b-3: adj.lat = video mask shift
  },
  // 0 (nothing goes in) … 1 (perfect) for ventilation through the mask.
  vq(m) {
    if (!m.ins) return 0;
    const a = this.align(m);
    const mis = Math.hypot(a.ang / 16, a.dz / 12, a.lat / 7) + (a.down ? 0.45 : 0);
    const seal = this.seal(m);
    return Math.max(0, Math.min(1, (1 - 0.6 * Math.min(1.4, mis)) * seal));
  },
  // The best ventilation this mask placement could give with the handle (rock ±30°, in / out ±15 mm), same cuff.
  bestVq(m) {
    const keep = { ...m.adj }; let best = 0;
    for (let a = -30; a <= 30; a += 5) for (let z = -15; z <= 15; z += 5) { m.adj = { ang: a, dz: z }; best = Math.max(best, this.vq(m)); }
    m.adj = keep; return best;
  },
  sealML(m) { return m.size ? this.MAX_ML[m.size] * 0.5 : 15; },
  seal(m) { const r = m.ml / this.sealML(m); return Math.max(0, Math.min(1, (r - 0.2) / 0.6)); },
  cuffP(m) { return Math.round(60 * Math.pow(m.ml / this.sealML(m), 2)); },

  // Insert the mask. Returns a message.
  insert(m) {
    m.ins = true; m.inserted++;
    let p = m.downP + (m.flat ? 0 : 0.35);
    if (m.inserted > 1 && m.real) {             // a re-insertion lands somewhere new (a little better)
      m.base.dz = m.base.dz * 0.5 + (Math.random() - 0.5) * 6;
      m.base.ang = m.base.ang * 0.6 + (Math.random() - 0.5) * 8;
    }
    m.down = Math.random() < p;
    m.adj = { ang: 0, dz: 0 };
    return m.flat ? 'Mask in: swung along the palate, handle to the chest' : 'Mask in — but the cuff was not flat: its tip can fold the epiglottis down.';
  },
  // Up-down manoeuvre: withdraw ~6 cm with the cuff up, push back in.
  upDown(m) {
    if (m.down && Math.random() < (m.real ? 0.75 : 1)) m.down = false;
    m.base.dz *= 0.6;
  },

  // Thresholds of a successful pass (Chandy 2 widens them).
  window(m) { const w = m.lift ? 6 : 0, z = m.lift ? 4 : 0; return { angLo: -10 - w, angHi: 12 + w, dz: 8 + z, lat: 5 }; },

  // Where the tube goes once its tip passes the elevating bar (decided once, kept until it is pulled back).
  decide(m) {
    const a = this.align(m), w = this.window(m);
    if (a.down) return 'epi';
    if (a.ang > w.angHi || a.dz > w.dz) return 'oeso';
    if (a.ang < w.angLo || a.dz < -w.dz) return 'ant';
    if (Math.abs(a.lat) > w.lat) return Math.random() < 0.5 ? 'lat' : 'oeso';
    return 'trachea';
  },
  STOP: { epi: 1.5, ant: 2.75, lat: 2.5 },

  // Move the tube by dcm (cm, + = in). Returns { msg, kind, stop } — stop = resistance felt.
  moveTube(m, dcm, force) {
    const old = m.d;
    let d = Math.max(0, Math.min(32, m.d + dcm));
    if (d <= 15) { m.path = null; m.d = d; return { msg: d === 15 && old < 15 ? 'Tube at the 15 cm line: its tip is at the elevating bar.' : '' }; }
    if (!m.path) m.path = this.decide(m);
    const stopAt = this.STOP[m.path];
    if (stopAt != null && d - 15 > stopAt) {
      if (!force || dcm <= 0) { m.d = Math.min(d, 15 + stopAt); return { stop: true, msg: `Firm resistance at ${(15 + stopAt).toFixed(1)} cm.`, kind: 'warn' }; }
      // Pushing on against resistance.
      m.forced++; m.trauma++;
      if ((m.path === 'epi' || m.path === 'lat') && Math.random() < 0.55) { m.path = 'oeso'; m.d = d; return { msg: 'Pushed hard: it gave way suddenly…', kind: 'warn' }; }
      m.d = 15 + stopAt; return { stop: true, msg: 'Pushed against the resistance — it did not move, there is blood on the tube.', kind: 'bad' };
    }
    m.d = d;
    if (m.path === 'trachea') {
      const gc = m.k.gc, x0 = old - 15, x1 = d - 15;
      if (x0 < gc && x1 >= gc) return { msg: 'A slight give — and it slides on smoothly.', kind: 'info' };
    }
    return { msg: '' };
  },
  // Tube tip: cm below the cords (trachea), or null.
  below(m) { return m.path === 'trachea' ? m.d - 15 - m.k.gc : null; },
  // Where the tube tip is, in words.
  where(m) {
    if (!m.d) return 'not in';
    if (m.d <= 15) return 'inside the mask';
    if (m.path === 'trachea') { const b = this.below(m); return b < 0 ? 'above the cords' : b > m.k.trach - 0.5 ? 'in the RIGHT main bronchus' : `trachea, ${b.toFixed(1)} cm below the cords`; }
    return { oeso: 'OESOPHAGUS', epi: 'against the folded epiglottis', ant: 'against the front of the larynx', lat: 'against an arytenoid' }[m.path];
  },
  // Final tube position class.
  tubeClass(m) {
    if (m.path === 'oeso') return 'oeso';
    if (m.path !== 'trachea') return m.d > 15 ? 'stuck' : 'none';
    const b = this.below(m);
    if (b < 0) return 'none';
    if (b > m.k.trach - 0.5) return 'bronch';
    if (b < 3.5) return 'shallow';
    return b > 8 ? 'deep' : 'ok';
  },
  // Ventilation now: { vt mL, paw cmH2O, co2 mmHg, via } — via 'mask' | 'tube' | null (apnoea).
  vent(m) {
    if (m.removing) return { vt: 0, paw: 0, co2: 0, via: null };
    if (m.d > 15 && !(m.tml >= 4 && m.connected)) return { vt: 0, paw: 0, co2: 0, via: null };   // tube being passed
    if (m.d > 15) {
      const c = this.tubeClass(m);
      if (c === 'oeso') return { vt: 0, paw: 14, co2: Math.max(0, 6 - 2.5 * m.oesoBreaths), via: 'oeso' };   // main.js counts the breaths
      if (c === 'stuck' || c === 'none') return { vt: 0, paw: 40, co2: 0, via: null };
      if (c === 'shallow') return { vt: 320, paw: 16, co2: 30, via: 'tube', leak: true };
      if (c === 'bronch') return { vt: 480, paw: 34, co2: 40, via: 'tube', one: true };
      return { vt: 520, paw: 19, co2: 38, via: 'tube' };
    }
    if (!m.ins) return { vt: 0, paw: 0, co2: 0, via: null };
    const q = this.vq(m);
    return { vt: Math.round(560 * q), paw: Math.round(15 + 14 * (1 - q)), co2: Math.round(38 * Math.min(1, q * 1.25)), via: 'mask', q };
  },
  // Oxygen over dt seconds with this ventilation.
  oxygen(m, v, dt) {
    const eff = v.via === 'tube' ? (v.one ? 0.6 : 1) : v.via === 'mask' ? Math.max(0, (v.q - 0.25) / 0.6) : 0;
    if (eff > 0.05) {
      m.apnoea = 0;
      if (m.reserve < 0) m.reserve = 0;
      const top = v.one ? 93 : 99;
      if (m.spo2 < top) m.spo2 = Math.min(top, m.spo2 + eff * 0.9 * dt);
      else m.spo2 = Math.max(top, m.spo2 - 0.3 * dt);
      m.reserve = Math.min(m.k.reserve, m.reserve + eff * 1.5 * dt);
    } else {
      m.apnoea += dt; m.reserve -= dt;
      if (m.reserve < 0) m.spo2 = Math.max(35, m.spo2 - (0.35 + -m.reserve / 70) * dt);
    }
    m.low = Math.min(m.low, m.spo2);
  },
};
