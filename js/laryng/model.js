// model.js — 8f-1: the NUMBERS behind the laryngoscopy page (laryngoscopy.html): direct laryngoscopy with a curved
// (Macintosh-type) blade, external laryngeal manipulation, the bougie, and the physiology around it.
// No drawing here: main.js asks this file what happens; view.js draws the operator's view, side.js the side drawing.
//
// ---- ASSUMPTIONS (teaching values; the user checks them) ----------------------------------------------------------
//   The VIEW is one number x (exposure): −1 nothing … 1+ whole glottis. Cormack–Lehane grade from x:
//     ≥ 0.85 grade 1 · ≥ 0.6 2a · ≥ 0.38 2b · ≥ 0.12 3a · ≥ 0 3b · < 0 grade 4.
//   x = what this patient allows (best) + head position + blade fit + BURP − cricoid pressure − tongue not swept,
//     reached only with enough LIFT (need = the force this patient needs, 0…1) and only with the blade tip in the
//     vallecula. Lift by levering back on the upper teeth counts for 55 % and risks the incisors.
//   Blade depth (mm past the teeth): vallecula at V (patient ±8 mm); 8 mm short or 6 mm past it is still fine;
//     further past, the tip traps the epiglottis and pushes the larynx; > 22 mm past = in the oesophagus.
//   Tube with a stylet, chance of the trachea by grade: 1 98 % · 2a 92 % · 2b 60 % · 3a 30 % · 3b 15 % · 4 5 %.
//   Bougie: 99 / 97 / 90 / 75 / 35 / 10 %. In the trachea it clicks on the rings (85 %) and is held up at 25–35 cm
//     (small bronchus); in the oesophagus no clicks and no hold-up.
//   Railroading over the bougie: held up at the arytenoids 40 % (Learning: always, the first time) unless the tube
//     is turned 90° anticlockwise; 70 % if the laryngoscope was taken out first.
//   Oxygen: a reserve in seconds after induction (full pre-oxygenation = case value; none = a quarter); nasal oxygen
//     during apnoea makes it last 1.7×; once used up the SpO₂ falls, faster and faster up to 0.75 %/s (obese × 2.2).
//   Laryngoscopy raises heart rate and blood pressure with the lift force (up to +40 bpm, +40 mmHg).
//   Good tube depth at the teeth: women 20–22 cm, men 22–24; deeper than 25 / 27 = right main bronchus.

window.LARYNG = window.LARYNG || {};

LARYNG.Model = {
  GRADES: ['1', '2a', '2b', '3a', '3b', '4'],
  grade(x) { return x >= 0.85 ? '1' : x >= 0.6 ? '2a' : x >= 0.38 ? '2b' : x >= 0.12 ? '3a' : x >= 0 ? '3b' : '4'; },
  gi(g) { return this.GRADES.indexOf(g); },

  // Patients. best = view this patient allows with ideal technique and position (no BURP); need = lift force needed;
  // pos = view change per head position; V = blade depth to the vallecula (mm); reserve = s of apnoea after full
  // pre-oxygenation; desat = how fast the SpO₂ falls once it starts; mv = how well bag-mask ventilation works.
  CASES: [
    { id: 'normal', name: 'Routine', op: 'Elective knee arthroscopy', sex: 'F', age: 34, h: 165, kg: 64, blade: [3],
      best: 1.02, need: 0.45, burp: 0.1, pos: { flat: -0.15, sniff: 0, ramp: -0.05, inline: -0.22 }, V: 88, mouth: 1,
      reserve: 330, desat: 1, mv: 1, sd: 0.06,
      desc: 'Mallampati 1, good mouth opening, normal neck. A textbook airway — learn the moves here: sniffing position, blade in on the right, sweep the tongue, tip into the vallecula, lift along the handle.' },
    { id: 'obese', name: 'Obese', op: 'Laparoscopic gastric bypass', sex: 'F', age: 46, h: 162, kg: 121, blade: [3, 4],
      best: 0.86, need: 0.62, burp: 0.12, pos: { flat: -0.5, sniff: -0.3, ramp: 0, inline: -0.5 }, V: 96, mouth: 0.92,
      reserve: 110, desat: 2.2, mv: 0.55, sd: 0.1, nasal: true,
      desc: 'BMI 46, sleep apnoea. Lying flat her chest and breasts get in the way and the line of sight is poor. Ramp her (ear level with the sternum). She desaturates fast: pre-oxygenate well and give oxygen through the nose.' },
    { id: 'anterior', name: 'Anterior larynx', op: 'Laparoscopic cholecystectomy', sex: 'M', age: 52, h: 176, kg: 84, blade: [3, 4],
      best: 0.44, need: 0.75, burp: 0.3, pos: { flat: -0.15, sniff: 0, ramp: -0.05, inline: -0.2 }, V: 92, mouth: 0.9,
      reserve: 300, desat: 1.1, mv: 0.9, sd: 0.1,
      desc: 'Receding chin, thyromental distance 5 cm, Mallampati 3. Expect to see only the back of the glottis. External laryngeal pressure and a bougie are your friends.' },
    { id: 'cspine', name: 'Neck injury', op: 'Trauma — unstable C5 fracture', sex: 'M', age: 28, h: 182, kg: 85, blade: [3, 4], inlineOnly: true,
      best: 0.62, need: 0.7, burp: 0.2, pos: { flat: 0, sniff: 0, ramp: 0, inline: -0.22 }, V: 94, mouth: 0.75,
      reserve: 260, desat: 1.2, mv: 0.85, sd: 0.1, collar: true,
      desc: 'Collar on, a colleague ready to hold the head in line. The head must stay neutral — no pillow, no extension. The collar\'s front stops the mouth opening: open it before you start. Expect a grade 2b–3 view: BURP and a bougie.' },
    { id: 'rsi', name: 'Full stomach', op: 'Emergency laparotomy — bowel obstruction', sex: 'M', age: 67, h: 174, kg: 78, blade: [3, 4],
      best: 0.92, need: 0.55, burp: 0.1, pos: { flat: -0.15, sniff: 0, ramp: -0.05, inline: -0.22 }, V: 92, mouth: 1,
      reserve: 200, desat: 1.3, mv: 0.9, sd: 0.08, regurg: true,
      desc: 'Vomiting for two days, a nasogastric tube was aspirated. Rapid sequence induction: pre-oxygenate, no bag-mask ventilation before the tube unless the saturation falls, suction ready (large-bore rigid). The view itself should be easy — if you can see it.' },
    { id: 'as', name: 'Fixed neck', op: 'Hip replacement — ankylosing spondylitis', sex: 'M', age: 61, h: 170, kg: 72, blade: [3, 4], hard: true,
      best: 0.06, need: 0.85, burp: 0.14, pos: { flat: 0, sniff: 0, ramp: 0, inline: 0 }, V: 92, mouth: 0.8,
      reserve: 280, desat: 1.1, mv: 0.8, sd: 0.12,
      desc: 'Rigid, flexed spine: the head cannot be extended, the chin is near the chest. Mouth opening 3 cm. This one is about judgement: oxygenate, limit the attempts, and know when to stop.' },
  ],

  // A fresh patient + laryngoscopy state.
  create(kase, level) {
    const real = level === 'real';
    const rn = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    return {
      k: kase, real,
      best: kase.best + (real ? rn() * kase.sd : 0),
      need: Math.max(0.3, Math.min(0.95, kase.need + (real ? rn() * 0.06 : 0))),
      V: kase.V + (real ? rn() * 5 : 0),
      pos: null, bladeSize: 3, preox: false, nasal: false, collarOpen: !kase.collar, inlineHeld: false,
      induced: false, in: false, depth: 0, F: 0, lever: false, swept: true, burp: false, cric: false,
      fluid: 0, regurgDone: false, regurgP: kase.regurg ? (real ? 0.6 : 1) : 0,
      attempts: 0, chipped: false, trauma: 0, overT: 0,
      tube: null,          // { where: 'trachea'|'oeso'|'stuck', depth cm at the teeth, cuff, via: 'stylet'|'bougie' }
      bougie: null,        // { where: 'trachea'|'oeso', d: cm, clicks: bool, heldUp: bool }
      rotate: false, sad: false,
      spo2: 99, reserve: 0, apnoea: 0, low: 99, hr: 76, bp: 128,
      bestGrade: '4', gradeAtPass: null, aspirated: false,
    };
  },

  // Where the blade tip is: 'out' | 'tongue' | 'short' | 'vall' | 'deep' | 'oeso'.
  zone(m) {
    if (!m.in) return 'out';
    const d = m.depth - m.V;
    return d < -35 ? 'tongue' : d < -8 ? 'short' : d <= 6 ? 'vall' : d <= 22 ? 'deep' : 'oeso';
  },
  // What this patient allows right now (blade in the vallecula, full lift).
  // 8f-2: what each laryngoscope changes (ASSUMPTIONS). add = better view (the camera at the tip looks round the
  // tongue); pos / burp / cric = how much head position, BURP and cricoid pressure still matter; need = lift force
  // needed; short = penalty for a tip short of the vallecula (the camera still sees from there).
  DEV: {
    mac:   { add: 0,    pos: 1,   burp: 1,   cric: 1,   need: 1,    short: 1 },
    vmac:  { add: 0.35, pos: 0.6, burp: 0.8, cric: 0.7, need: 0.75, short: 0.5 },
    hyper: { add: 0.75, pos: 0.3, burp: 0.5, cric: 0.5, need: 0.5,  short: 0.2 },
  },
  dev(m) { return this.DEV[m.direct ? 'mac' : m.dev || 'mac']; },      // m.direct: looking past a video Mac blade directly
  target(m) {
    const k = m.k, D = this.dev(m);
    let t = m.best + (k.pos[m.pos] || 0) * D.pos + D.add;
    if (!k.blade.includes(m.bladeSize) && m.dev !== 'hyper') t -= 0.12;
    if (m.burp) t += k.burp * D.burp;
    if (m.cric) t -= 0.12 * D.cric;
    if (!m.swept) t -= 0.25;
    if (k.collar && !m.collarOpen) t -= 0.25;
    return t;
  },
  // The view now (exposure x) and the lifted state of the epiglottis 0…1.
  view(m) {
    const z = this.zone(m);
    if (z === 'out') return { x: -1, zone: z, epi: 0 };
    if (z === 'tongue') return { x: -0.9, zone: z, epi: 0 };
    if (z === 'oeso') return { x: -0.8, zone: z, epi: 0 };
    const t = this.target(m);
    const L = m.F * (m.lever ? 0.55 : 1);
    const f = Math.pow(Math.max(0, Math.min(1, L / (m.need * this.dev(m).need))), 0.8);
    const x0 = Math.min(0.05, t - 0.1);                     // no lift: the epiglottis lying over (or nothing)
    let x = x0 + (t - x0) * f;
    const d = m.depth - m.V;
    if (z === 'short') x -= (0.15 + 0.5 * (-8 - d) / 27) * this.dev(m).short;
    // video blades: lens fog (clears as the lens warms) and a lens soiled by blood / vomit (nothing seen)
    if (m.fog && !m.direct) x -= 0.6 * m.fog;
    if (m.lensDirty && !m.direct) x = Math.min(x, -0.3);
    if (z === 'deep') x -= 0.12 + 0.25 * (d - 6) / 16;
    return { x, zone: z, epi: Math.max(0, Math.min(1, z === 'deep' ? 0.9 : f * (t > 0.15 ? 1 : 0.35))) };
  },

  // Chance the tube / bougie ends up in the trachea at this grade.
  P_TUBE: { 1: 0.98, '2a': 0.92, '2b': 0.6, '3a': 0.3, '3b': 0.15, 4: 0.05 },
  P_BOUGIE: { 1: 0.99, '2a': 0.97, '2b': 0.9, '3a': 0.75, '3b': 0.35, 4: 0.1 },

  // Oxygen over dt seconds. vent = being ventilated (bag-mask, tube in the trachea or a supraglottic airway), 0…1.
  oxygen(m, vent, dt) {
    const k = m.k;
    if (vent > 0) {
      m.apnoea = 0;
      m.spo2 = Math.min(99, m.spo2 + vent * 1.1 * dt);
      m.reserve = Math.min(k.reserve, Math.max(0, m.reserve) + vent * 2 * dt);
    } else if (m.induced) {
      m.apnoea += dt;
      m.reserve -= dt / (m.nasal ? 1.7 : 1);
      // once the reserve is used up the fall speeds up over ~90 s to 0.75 %/s (× desat: obese ≈ 1.6 %/s)
      if (m.reserve < 0) m.spo2 = Math.max(30, m.spo2 - (0.25 + 0.5 * Math.min(1, -m.reserve / 90)) * k.desat * dt);
    }
    m.low = Math.min(m.low, m.spo2);
    // heart rate / blood pressure: laryngoscopy stress, then hypoxia
    const stress = m.in ? m.F : 0;
    let hr = 76 + 40 * stress + (m.spo2 < 88 ? (88 - m.spo2) * 1.5 : 0);
    if (m.spo2 < 65) hr = Math.max(38, 120 - (65 - m.spo2) * 4);
    m.hr += (hr - m.hr) * Math.min(1, dt * 1.5);
    m.bp += (128 + 40 * stress - (m.spo2 < 70 ? (70 - m.spo2) * 2 : 0) - m.bp) * Math.min(1, dt * 1.2);
  },

  // Tube depth classes (cm at the teeth).
  depthClass(m) {
    const t = m.tube; if (!t || t.where !== 'trachea') return null;
    const male = m.k.sex === 'M';
    if (t.depth > (male ? 26 : 24)) return 'bronch';
    if (t.depth < (male ? 20 : 18)) return 'shallow';
    return 'ok';
  },
};
