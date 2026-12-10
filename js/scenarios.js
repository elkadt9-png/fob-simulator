// scenarios.js — DIFFICULT-AIRWAY SCENARIOS. Each one changes the normal airway from
// anatomy.js. Every number is an ASSUMPTION for the clinician to check.
//
// A scenario has:
//   id, name, group      — shown in the start menu (grouped)
//   ages, routes         — where it is offered (e.g. croup: child only; polyps: nasal only)
//   desc                 — what you will see and why it is hard (shown in the menu)
//   apply(c, T)          — changes the case. T = tools below.
//
// ---- Tools (T) -----------------------------------------------------------------
//   Station ids (see anatomy.js):
//     mouth: lips, mouth, mouthBack, uvula, oro1, oro2
//     nose:  nostril, vestibule, nasalAnt, nasalMid, nasalMid2, nasalPost, choana, naso1, naso2, oroN
//     both:  epi, inlet, vest, falseCords, cords, glottis, sub1, sub2, tr1, tr2, car1, car2
//   Ids that don't exist in the chosen route are simply skipped.
//
//   T.size(ids, sx, sy)            stretch the lumen (0.6 = 60 % as wide)
//   T.bulge(ids, angle, depth, width)  push the wall in (depth in ADULT mm; halved-ish for a child)
//   T.rough(ids, mm)               lumpy surface
//   T.tint(ids, color, amount)     colour the wall (amount 0…1)
//   T.lesion(ids, color)           colour of the bulges
//   T.move(ids, dx, dy, dz)        move the centre line (ADULT mm, X right / Y head / Z anterior)
//   T.region(ids, name)            rename the region shown on screen
//   T.range(firstId, lastId)       all ids from first to last, in order
//   T.rotate(ids, deg)             turn the outline on the screen (an oblique slit)
//   T.insert(afterId, station)     add a station (e.g. extra points along a squeezed trachea)
//
// Difficulty levels (R3): scenarios with  levels: true  are offered as "Real-life" (default: as hard
// as the real thing, varying a little each run — c.rand(a, b)) or "Learning" (milder). c.level says
// which. descLearn = the menu text for the learning version. c.physio / c.tube: see anatomy.js.
// tips(c) (optional) = extra teaching notes for the end screen.
// c.fluid = 'blood' / 'secretions' / 'pus'; c.fluidWhere = region starts where it is (default: everywhere);
// c.dripEvery = [a, b] s between drips (effects.js).
// R3b batch 2: c.clot / c.wallClots / c.strands / c.plug (debris.js); c.bleedRate, c.fogReturn, c.smearMul,
// c.suctionMul, c.clogs, c.flush, c.dripCough (effects.js); c.vlOption (monitor.js); dryChoice: true = menu
// asks whether glycopyrrolate was given (c.glyco).
//
//   Angles on the screen: 0 = right, 90 = up, 180 = left, 270 = down. Below the mouth:
//   up = ANTERIOR, down = POSTERIOR, left = patient RIGHT, right = patient LEFT.
//   In the mouth up = tongue. In the RIGHT nose: right = septum, left = turbinates, up = floor
//   (the left nose is mirrored automatically).

window.FOB = window.FOB || {};

(function () {
  const ANT = 90, POST = 270, PT_RIGHT = 180, PT_LEFT = 0;
  const TONGUE = 90, PALATE = 270;
  const SEPTUM = 0, LATERAL = 180, FLOOR = 90;

  const PALE_EDEMA = 0xf0c4bc, CHERRY = 0xb52a26, PALE_RAD = 0xf2ddd6;
  const TUMOR = 0xe6cfa8, PUS_RED = 0xc4453f, BOGGY = 0x9c3c52, POLYP = 0xd9d2c8;
  const BLOOD = 0x5e0d0b, MUCUS = 0xf1ead2, PUS = 0xe3cf86;

  // R3b batch 3: a floppy epiglottis fallen back toward the posterior wall. It turns back about its base by
  // deg degrees; the normal position is kept so a jaw thrust can lift it there (jaw.js → airway.liftEpiglottis).
  function floppyEpiglottis(c, deg) {
    const sp = c.epiglottis.spine;
    c.epiSpineLifted = sp.map((p) => [...p]);
    const a = (deg * Math.PI) / 180, [, y0, z0] = sp[0];
    sp.forEach((p, i) => {
      if (!i) return;
      const f = a * Math.min(1, i / 2);                     // bends more toward the tip (a curve, not a hinge)
      const dy = p[1] - y0, dz = p[2] - z0;
      p[1] = y0 + dy * Math.cos(f) + dz * Math.sin(f);
      p[2] = z0 - dy * Math.sin(f) + dz * Math.cos(f);
    });
  }

  // R3b batch 4: the nose bleeds at a touch — much less after a vasoconstrictor (c.vaso). Lesion.js keeps it oozing.
  const NASAL_REGIONS = ['Nasal', 'Choana', 'Nasopharynx', 'Oropharynx', 'Epiglottis'];
  function nasalFriable(c, vaso) {
    c.friable = { re: /^(Nostril|Nasal|Choana)/, seconds: vaso ? 2.2 : 0.9,
                  msg: vaso ? 'Nosebleed — less than it could have been: the vasoconstrictor helps.' : 'NOSEBLEED — the congested mucosa bleeds at a touch.' };
    c.bleedStarts = { where: NASAL_REGIONS, dripEvery: vaso ? [7, 12] : [3, 6], fogReturn: vaso ? 0.08 : 0.15,
                      msg: vaso ? 'A slow ooze from the nose — suction now and then.' : 'Blood keeps running back from the nose into the pharynx — suction, and keep off the walls.' };
  }
  // Largest tube outer diameter that passes a nose (adult mm); a 2-year-old's nose takes ~0.62 × that.
  const noseLimit = (c, mm) => mm * (c.age === 'child' ? 0.62 : 1);
  const NOSE4 = ['nasalAnt', 'nasalMid', 'nasalMid2', 'nasalPost'];

  const LIST = [
    // ------------------------------------------------------------------------ Normal
    {
      id: 'normal', name: 'Normal airway', group: 'Normal',
      desc: 'Normal anatomy. Learn the landmarks and the hand movements.',
      apply() {},
    },

    // ------------------------------------------------------------------------ Swelling
    {
      id: 'angioedema', name: 'Angioedema', group: 'Swelling', levels: true,
      desc: 'REAL-LIFE: ACE-inhibitor / allergic angioedema with stridor. Glassy, pale, massively swollen '
          + 'epiglottis lying back on the posterior wall; arytenoids and aryepiglottic folds almost touch. '
          + 'The glottis is a slit just wide enough for the scope — and only while the patient breathes IN. '
          + 'Touch the cords before they are numb and they clamp shut (laryngospasm). Every wall hit swells it '
          + 'more. Awake, the patient is frightened and moves. Asleep, a mask may not ventilate this airway.',
      descLearn: 'LEARNING: angioedema of the tongue, uvula, epiglottis, aryepiglottic folds and arytenoids — '
          + 'swollen, pale and glassy. Little room: stay in the midline and go slowly.',
      apply(c, T) {
        if (c.level === 'real') return this.real(c, T);
        T.size(['mouth', 'mouthBack'], 0.85, 0.6);
        T.bulge(['mouth', 'mouthBack'], TONGUE, 4, 70);
        T.size(['uvula'], 0.8, 0.7);
        T.bulge(['uvula'], PALATE, 3, 50);
        T.size(['oro1', 'oro2', 'oroN', 'naso2'], 0.7, 0.7);
        T.size(['epi', 'inlet'], 0.6, 0.55);
        T.size(['vest', 'falseCords'], 0.6, 0.65);
        T.bulge(['vest', 'falseCords'], POST, 2.5, 60);                // swollen arytenoids
        T.size(['cords', 'glottis'], 0.85, 0.8);                       // learning: the scope still fits on expiration
        const swollen = T.range(c.nasal ? 'naso1' : 'mouth', 'sub1');
        T.tint(swollen, PALE_EDEMA, 0.45);
        T.lesion(swollen, PALE_EDEMA);
        Object.assign(c.epiglottis, { thickness: 6 * c.k, maxHalfWidth: c.epiglottis.maxHalfWidth * 1.3,
                                      cup: c.epiglottis.cup * 0.5, color: 0xf0bdb2 });
        Object.assign(c.physio, { obstruction: 0.1, swellOnContact: 0.01, stress: 0.3 });
      },
      // Real-life severity. Glottis: normal ~8 mm across; here 5.6–6.2 mm on inspiration (5 mm scope),
      // ~3.8 mm at the end of expiration (the cords move in by ~35 %) → passable only on inspiration.
      real(c, T) {
        T.size(['mouth', 'mouthBack'], 0.85, 0.6);
        T.bulge(['mouth', 'mouthBack'], TONGUE, 4, 70);
        T.size(['uvula'], 0.8, 0.7);
        T.bulge(['uvula'], PALATE, 3, 50);
        T.size(['oro1', 'oro2', 'oroN', 'naso2'], 0.65, 0.65);
        T.size(['epi'], 0.55, 0.45);                                   // the epiglottis fills the space
        T.size(['inlet'], 0.5, 0.5);
        T.size(['vest', 'falseCords'], 0.5, 0.6);
        T.bulge(['inlet', 'vest', 'falseCords'], POST, 3.5, 70);       // arytenoids like two grapes
        T.bulge(['inlet', 'vest'], PT_RIGHT + 25, 2.5, 40);            // aryepiglottic folds
        T.bulge(['inlet', 'vest'], PT_LEFT - 25, 2.5, 40);
        T.rough(['epi', 'inlet', 'vest', 'falseCords'], 0.35);         // glassy, wobbly surface
        const g = c.rand(0.7, 0.78);
        T.size(['cords', 'glottis'], g, 0.85);
        const swollen = T.range(c.nasal ? 'naso1' : 'mouth', 'sub1');
        T.tint(swollen, PALE_EDEMA, 0.55);
        T.lesion(swollen, PALE_EDEMA);
        // Huge, thick epiglottis with curled-in sides (omega), leaning back toward the posterior wall
        // in one smooth curve (no kink): you have to get under its tip.
        const sp = c.epiglottis.spine, lean = c.rand(5.5, 7.5) * c.k;
        sp[1][2] -= lean * 0.25; sp[2][2] -= lean * 0.65; sp[3][2] -= lean;
        Object.assign(c.epiglottis, { thickness: 7 * c.k, maxHalfWidth: c.epiglottis.maxHalfWidth * 1.1,
                                      cup: c.epiglottis.cup * 1.5, color: 0xf2c3b8 });
        Object.assign(c.physio, {
          obstruction: c.rand(0.28, 0.38),        // stridor: SpO2 ~92–94 % on nasal O2 at the start
          swellOnContact: 0.035, spasm: true, stress: 1, hrBase: 108,
          cork: { regions: ['Laryngeal', 'False vocal', 'Vocal cords'], add: 0.3 },
          safeApnoea: c.age === 'child' ? 90 : 210, maskable: 0.15,   // asleep: little reserve, mask fails
        });
      },
    },
    {
      id: 'epiglottitis', name: 'Epiglottitis / supraglottitis', group: 'Swelling', levels: true,
      desc: 'REAL-LIFE: bacterial supraglottitis — fever, drooling, sitting forward, muffled voice. A huge, '
          + 'cherry-red, curled epiglottis lies back on the posterior wall; one aryepiglottic fold is far worse '
          + 'than the other, so the inlet is lopsided and the glottis is off the midline. How bad it is varies '
          + 'every time. Saliva pools and coats the lens — but suction irritates. Every touch swells it more, and '
          + 'touching the unnumbed larynx can close it off (laryngospasm). The swollen inlet takes a smaller tube.',
      descLearn: 'LEARNING: infection of the epiglottis and aryepiglottic folds: a big, round, cherry-red '
          + 'epiglottis hides the inlet. Get under its tip gently; the arytenoids are swollen too. Avoid wall contact.',
      apply(c, T) {
        if (c.level === 'real') return this.real(c, T);
        T.size(['epi', 'inlet'], 0.65, 0.6);
        T.bulge(['vest', 'falseCords'], POST, 2.5, 70);
        T.tint(['epi', 'inlet', 'vest', 'falseCords'], CHERRY, 0.5);
        T.lesion(['vest', 'falseCords'], CHERRY);
        Object.assign(c.epiglottis, { thickness: 7 * c.k, maxHalfWidth: c.epiglottis.maxHalfWidth * 1.25,
                                      cup: c.epiglottis.cup * 0.4, color: 0xb83530 });
        // Real-life physiology (monitor.js): sitting up, drooling, stridor; touching it can close it off.
        Object.assign(c.physio, { obstruction: 0.22, swellOnContact: 0.03, spasm: true, stress: 0.7, hrBase: 110,
                                  cork: { regions: ['Epiglottis', 'Laryngeal'], add: 0.2 },
                                  safeApnoea: c.age === 'child' ? 90 : 240, maskable: 0.4 });
      },
      // Real-life: severity 0 (mild) … 1 (near-closed), random each run. The worse aryepiglottic fold (random
      // side) pushes the inlet and glottis 2–3.5 mm toward the other side. The cords themselves are only a little
      // swollen (they still narrow on expiration in the awake patient — awake.js).
      real(c, T) {
        const sev = c.rand(0, 1);
        const right = Math.random() < 0.5;                      // the worse fold is on the patient's RIGHT?
        c.worseSide = right ? 'right' : 'left';
        const worse = right ? PT_RIGHT : PT_LEFT, other = right ? PT_LEFT : PT_RIGHT;
        T.size(['oro2'], 0.85, 0.85);
        T.size(['epi'], 0.62 - 0.08 * sev, 0.5 - 0.06 * sev);   // the epiglottis fills the space
        T.size(['inlet'], 0.56 - 0.06 * sev, 0.52);
        T.size(['vest', 'falseCords'], 0.56, 0.62);
        T.bulge(['inlet', 'vest', 'falseCords'], POST, 3 + sev, 70);              // swollen arytenoids
        T.bulge(['inlet', 'vest'], worse + (right ? 25 : -25), 4 + 2 * sev, 45);  // the worse fold
        T.bulge(['inlet', 'vest'], other + (right ? -25 : 25), 1.5, 40);
        T.rough(['epi', 'inlet', 'vest', 'falseCords'], 0.3);
        const dx = (right ? -1 : 1) * (2 + 1.5 * sev);          // pushed toward the other side (X: patient left = −)
        T.move(['vest', 'falseCords', 'cords', 'glottis'], dx, 0, 0);
        T.rotate(['vest', 'falseCords', 'cords', 'glottis'], (right ? 1 : -1) * (6 + 6 * sev));
        T.size(['cords', 'glottis'], 0.8 - 0.07 * sev, 0.88);
        const red = T.range('oro2', 'falseCords');
        T.tint(red, CHERRY, 0.55);
        T.lesion(red, CHERRY);
        // Huge, thick, curled (omega) epiglottis lying back toward the posterior wall: get under its tip.
        const sp = c.epiglottis.spine, lean = c.rand(5.5, 7.5) * c.k;
        sp[1][2] -= lean * 0.25; sp[2][2] -= lean * 0.65; sp[3][2] -= lean;
        Object.assign(c.epiglottis, { thickness: (7 + sev) * c.k, maxHalfWidth: c.epiglottis.maxHalfWidth * 1.2,
                                      cup: c.epiglottis.cup * 1.5, color: 0xb3302b });
        c.fluid = 'secretions';                                 // can't swallow: saliva pools above the cords (effects.js)
        c.fluidWhere = ['Oral', 'Soft palate', 'Nasopharynx', 'Oropharynx', 'Epiglottis', 'Laryngeal', 'False vocal'];
        Object.assign(c.physio, {
          obstruction: c.rand(0.24, 0.3) + 0.08 * sev,         // inspiratory stridor at rest
          swellOnContact: 0.04, spasm: true, stress: 0.8, hrBase: 118,   // febrile, frightened
          cork: { regions: ['Epiglottis', 'Laryngeal', 'False vocal'], add: 0.3 },
          safeApnoea: c.age === 'child' ? 75 : 200, maskable: 0.3,
          suctionIrritates: true,                               // suction in the unnumbed larynx → cough / spasm
        });
        // The swollen inlet only takes a smaller tube: adult 6.0–6.5 (7.0 catches), child 3.5 cuffed (4.0 catches).
        c.tube = { where: 'inlet', limit: c.age === 'child' ? c.rand(5.0, 5.5) : c.rand(8.9, 9.4) };
      },
      // Teaching notes for the end screen (session.js).
      tips(c) {
        if (c.level !== 'real') return [];
        return [`This patient's worse aryepiglottic fold was on the ${c.worseSide.toUpperCase()}, so the inlet and glottis `
          + `were pushed to the ${c.worseSide === 'right' ? 'left' : 'right'}. Epiglottitis: keep them sitting up, don't `
          + 'lie them flat, don\'t upset them; scope awake (or gas induction in a child) with the front-of-neck kit open '
          + 'and an ENT surgeon scrubbed. Choose a tube half to one size smaller.'];
      },
    },
    {
      id: 'croup', name: 'Croup (subglottic swelling)', group: 'Swelling', ages: ['child'], levels: true,
      desc: 'REAL-LIFE: a 2-year-old with barking cough and stridor, worse when crying. The cords look normal — '
          + 'the narrowing is just below them, at the cricoid ring, the narrowest part of a child\'s airway. '
          + 'How tight varies: sometimes the 2.8 mm scope barely fits. Every hit swells it more, and the scope in '
          + 'the ring almost blocks the airway. Not every "croup" is croup — look at what lies below the ring. '
          + 'The tube must be smaller than the size for age.',
      descLearn: 'LEARNING: viral laryngotracheobronchitis: red, swollen subglottis just below the cords '
          + '("steeple sign"). The cords look normal — the narrowing is below them, at the cricoid.',
      apply(c, T) {
        if (c.level === 'real') return this.real(c, T);
        T.size(['sub1'], 0.6, 0.6);
        T.size(['sub2'], 0.75, 0.75);
        T.tint(['glottis', 'sub1', 'sub2', 'tr1'], CHERRY, 0.4);
        T.region(['sub1', 'sub2'], 'Subglottis (swollen)');
        // The scope fills the swollen cricoid ring — the narrowest part of a child's airway.
        Object.assign(c.physio, { obstruction: 0.18, swellOnContact: 0.03, spasm: true, stress: 0.6, hrBase: 140,
                                  cork: { regions: ['Subglottis (swollen)'], add: 0.35 }, safeApnoea: 100, maskable: 0.75 });
      },
      // Real-life: the cricoid ring is 3.2–3.9 mm across (normal ~6.5 mm; scope 2.8 mm). 1 run in 4 is really
      // BACTERIAL TRACHEITIS: thick pus and loose membranes on the tracheal wall below the ring, which keep coming
      // back after suction. The child is toxic (fast heart rate) and does not get better with nebulised adrenaline.
      real(c, T) {
        const ring = c.rand(3.2, 3.9), f = ring / 6.5;
        c.ringMm = ring;
        T.size(['sub1'], f, f);
        T.size(['sub2'], f * 1.35, f * 1.35);
        T.rough(['sub1', 'sub2'], 0.12);
        T.tint(['glottis', 'sub1', 'sub2', 'tr1'], CHERRY, 0.45);
        T.region(['sub1', 'sub2'], 'Subglottis (swollen)');
        c.tracheitis = Math.random() < 0.25;
        Object.assign(c.physio, {
          obstruction: c.rand(0.2, 0.28), swellOnContact: 0.04, spasm: true, stress: 0.8, hrBase: 145,
          cork: { regions: ['Subglottis (swollen)'], add: 0.4 },
          safeApnoea: 80, maskable: 0.7,                        // a mask with CPAP still helps in croup
        });
        if (c.tracheitis) {
          T.rough(['tr1', 'tr2'], 0.8);
          T.bulge(['sub2', 'tr1'], 60, 2, 35);                   // membranes hanging off the wall
          T.bulge(['tr1', 'tr2'], 250, 2.4, 50);
          T.bulge(['tr1', 'tr2'], 150, 1.6, 30);
          T.lesion(['sub2', 'tr1', 'tr2'], PUS);
          T.tint(['sub2', 'tr1', 'tr2'], PUS, 0.45);
          c.fluid = 'pus';                                      // only below the ring (effects.js)
          c.fluidWhere = ['Subglottis', 'Trachea', 'Carina', 'Right main', 'Left main'];
          c.dripEvery = [2, 5];                                 // the pus keeps coming back
          Object.assign(c.physio, { obstruction: c.rand(0.28, 0.34), hrBase: 165, maskable: 0.55 });
        }
        // Tube: OD ≤ ring + 1.5 mm (the oedema compresses a little; the cricoid ring itself doesn't stretch).
        // Age-based cuffed size 4.0 never fits; 3.5 fits about half the runs; 3.0 always.
        c.tube = { where: 'cricoid', limit: ring + 1.5 };
      },
      tips(c) {
        if (c.level !== 'real') return [];
        const t = [`The cricoid ring was ${c.ringMm.toFixed(1)} mm across (normal about 6.5 mm). A tube ½–1 size smaller `
          + 'than the size for age, with a leak, protects the swollen ring; a tight tube causes post-extubation stridor and stenosis.'];
        t.push(c.tracheitis
          ? 'This was BACTERIAL TRACHEITIS, not viral croup: pus and loose membranes in the trachea that kept coming back. '
            + 'Clues: toxic, high fever, fast heart rate, no response to adrenaline. It needs intubation, repeated suction '
            + '(the membranes can block the tube), antibiotics and PICU.'
          : 'This was viral croup: the trachea below the ring was clean. Most croup never needs a tube — steroids and '
            + 'nebulised adrenaline first. If the trachea is full of pus, think bacterial tracheitis.');
        return t;
      },
    },

    // ------------------------------------------------------------------ Distorted anatomy
    {
      id: 'anteriorLarynx', name: 'Anterior larynx', group: 'Distorted anatomy', levels: true,
      desc: 'REAL-LIFE: the larynx sits high and far forward (how far changes each run) and a long, floppy '
          + 'epiglottis has fallen back toward the posterior pharyngeal wall, like a lid over the inlet. Straight '
          + 'ahead lies the OESOPHAGUS. Get under the epiglottis tip with near-maximal tip-UP flex — or ask the '
          + 'assistant for a jaw thrust (J), which lifts it forward.',
      descLearn: 'LEARNING: the larynx sits high and forward. After the uvula you need a lot of tip-UP flex to see '
          + 'the glottis, and a sharp turn to enter it.',
      apply(c, T) {
        if (c.level === 'real') return this.real(c, T);
        T.move(T.range('epi', 'car2'), 0, 5, 11);
        c.epiglottis.spine.forEach((p) => { p[1] += 5 * c.k; p[2] += 11 * c.k; });
      },
      real(c, T) {
        const up = c.rand(4, 7), fwd = c.rand(12, 17);
        T.move(T.range('epi', 'car2'), 0, up, fwd);
        c.epiglottis.spine.forEach((p) => { p[1] += up * c.k; p[2] += fwd * c.k; });
        c.fwdMm = Math.round(fwd);
        // Long, narrow, floppy (omega) epiglottis fallen back: the gap under its tip changes each run.
        c.floppy = c.rand(0, 1);
        floppyEpiglottis(c, (c.age === 'child' ? 16 : 30) + c.floppy * (c.age === 'child' ? 14 : 22));   // gap under the tip: adult ~9 → 1 mm, child ~5 → 1.5 mm
        Object.assign(c.epiglottis, { maxHalfWidth: c.epiglottis.maxHalfWidth * 0.8, cup: c.epiglottis.cup * 1.6 });
        c.jawMask = 0.15;
      },
      tips(c) {
        return [`This larynx sat about ${c.fwdMm} mm further forward than normal${c.floppy > 0.5 ? ', with the epiglottis almost on the posterior wall' : ''}. `
          + 'The fiberoptic route: stay in the midline, flex UP early and hard after the uvula, slide under the epiglottis tip; '
          + 'a jaw thrust (or pulling the tongue forward) lifts the epiglottis off the posterior wall. Straight on is the oesophagus.'];
      },
    },
    {
      id: 'obese', name: 'Obesity / sleep apnoea', group: 'Distorted anatomy', ages: ['adult'], levels: true,
      desc: 'REAL-LIFE: BMI ~55 with severe sleep apnoea. Asleep, the pharynx FALLS IN to a closed slit — the scope '
          + 'cannot pass until the assistant holds a jaw thrust (J). Awake, the walls suck in on every breath in. '
          + 'Redundant folds hide the midline, the epiglottis is floppy, and the saturation falls fast.',
      descLearn: 'LEARNING: large tongue, long thick soft palate, and bulky lateral pharyngeal walls that leave a narrow, '
          + 'slit-like oropharynx. Easy to lose the midline.',
      apply(c, T) {
        if (c.level === 'real') return this.real(c, T);
        T.bulge(['mouth', 'mouthBack'], TONGUE, 4, 70);
        T.size(['uvula'], 0.85, 0.8);
        T.bulge(['uvula'], PALATE, 3.5, 50);
        T.size(['oro1', 'oro2', 'oroN', 'naso2'], 0.5, 0.75);
        T.rough(['oro1', 'oro2', 'oroN'], 1);
        T.size(['epi'], 0.75, 0.85);
        // Small FRC, high O2 use: desaturates in ~2½ min instead of 6; hard to mask (two hands).
        Object.assign(c.physio, { safeApnoea: 150, maskable: 0.6, obstruction: 0.12, hrBase: 84 });
      },
      // Real-life: collapsible pharynx (jaw.js). Asleep the oropharynx shuts to a slit ~3–5 mm (scope 5.2 mm);
      // a jaw thrust opens ~65 % of it back. Apnoea to 90 % in ~2 min after pre-oxygenation (small FRC).
      real(c, T) {
        T.bulge(['mouth', 'mouthBack'], TONGUE, 5, 70);
        T.size(['uvula'], 0.8, 0.75);
        T.bulge(['uvula'], PALATE, 4, 50);
        T.size(['oro1', 'oro2', 'oroN', 'naso2'], 0.5, 0.7);
        T.rough(['oro1', 'oro2', 'oroN', 'naso2'], 1.5);
        c.foldSide = Math.random() < 0.5 ? PT_RIGHT : PT_LEFT;               // redundant folds push the lumen off-centre
        T.bulge(['oro1', 'oro2', 'oroN'], c.foldSide + c.rand(-20, 20), c.rand(3, 5), 45);
        T.bulge(['oro2', 'oroN'], POST + c.rand(-30, 30), c.rand(2, 3.5), 50);
        T.size(['epi'], 0.75, 0.8);
        floppyEpiglottis(c, c.rand(18, 32));
        c.collapse = { ids: ['uvula', 'oro1', 'oro2', 'naso2', 'oroN'], sx: 0.25, sy: 0.35, asleep: 1, awake: 0.45 };
        c.jawMask = 0.3;
        Object.assign(c.physio, { safeApnoea: 120, maskable: 0.45, obstruction: 0.15, hrBase: 88, stress: 0.6 });
      },
      tips(c) {
        return [c.awake
          ? 'Awake, the obese pharynx sucks in on each breath in: advance during the breath OUT, keep the patient sitting up, '
            + 'and a jaw thrust or tongue pull widens the space. Sedate lightly — sedation makes the collapse worse.'
          : 'Asleep, the obese pharynx collapses completely: the scope cannot pass until the airway is opened (jaw thrust, '
            + 'tongue pull, an oral airway/intubating airway). Pre-oxygenate head-up and expect desaturation in about 2 minutes.',
          'Redundant folds pushed the lumen to the ' + (c.foldSide === PT_RIGHT ? 'patient’s right' : 'patient’s left')
            + ' — find the midline again by looking for the dark lumen, not the middle of the screen.'];
      },
    },
    {
      id: 'tonsils', name: 'Large tonsils & adenoids', group: 'Distorted anatomy', ages: ['child'], levels: true,
      desc: 'REAL-LIFE: a 2-year-old with obstructive sleep apnoea. Asleep, the huge tonsils KISS in the midline and the '
          + 'pharynx closes — open it with a jaw thrust (J). By the nose, the large adenoid bleeds at a touch. '
          + 'A small child desaturates in about a minute.',
      descLearn: 'LEARNING: adenotonsillar hypertrophy (childhood sleep apnoea). Huge tonsils almost meet in the midline; '
          + 'by the nose, a large adenoid fills the nasopharynx.',
      apply(c, T) {
        if (c.level === 'real') return this.real(c, T);
        T.bulge(['uvula', 'oro1', 'oro2'], PT_RIGHT, 9, 50);
        T.bulge(['uvula', 'oro1', 'oro2'], PT_LEFT, 9, 50);
        T.bulge(['naso1', 'naso2'], POST, 9, 70);
        T.rough(['oro1', 'oro2', 'naso1'], 1);
        T.lesion(['uvula', 'oro1', 'oro2', 'naso1', 'naso2'], 0xd66c6a);
        Object.assign(c.physio, { obstruction: 0.15, maskable: 0.65, hrBase: 120 });
      },
      real(c, T) {
        const r = c.rand(10, 12), l = c.rand(10, 12);                         // grade 4 tonsils, not quite equal
        T.bulge(['uvula', 'oro1', 'oro2'], PT_RIGHT, r, 50);
        T.bulge(['uvula', 'oro1', 'oro2'], PT_LEFT, l, 50);
        T.bulge(['naso1', 'naso2'], POST, c.rand(9, 11), 70);
        T.rough(['oro1', 'oro2', 'naso1', 'naso2'], 1.2);
        T.lesion(['uvula', 'oro1', 'oro2', 'naso1', 'naso2'], 0xd66c6a);
        c.bigSide = r > l ? 'right' : 'left';
        c.collapse = { ids: ['uvula', 'oro1', 'oro2', 'naso2', 'oroN'], sx: 0.35, sy: 0.5, asleep: 1, awake: 0.3 };
        c.jawMask = 0.35;
        c.friable = { re: /^Nasopharynx/, seconds: 0.5, msg: 'The adenoid BLEEDS — friable lymphoid tissue. Keep off the posterior wall.' };
        Object.assign(c.physio, { obstruction: 0.2, maskable: 0.5, safeApnoea: 75, hrBase: 125, stress: 0.7 });
      },
      tips(c) {
        return ['Big tonsils fall together when the child is asleep: jaw thrust (and CPAP, or an oral airway) opens the pharynx '
          + 'for the scope and for the mask. A small child with sleep apnoea desaturates within about a minute of apnoea.',
          c.nasal ? 'By the nose the adenoid fills the nasopharynx and bleeds at a touch — the oral route is usually kinder in these children.'
                  : `The ${c.bigSide} tonsil was the bigger one — steer through the gap, not into the tonsil.`];
      },
    },
    {
      id: 'tumor', name: 'Supraglottic tumour', group: 'Distorted anatomy', ages: ['adult'], levels: true,
      desc: 'REAL-LIFE: a 64-year-old smoker with a hoarse voice and noisy breathing. An ulcerated, friable mass on one '
          + 'side of the supraglottis (which side, and how big, changes) fills the inlet and leaves only a SLIT of glottis. '
          + 'It bleeds at a touch and keeps oozing. Asleep, this airway may close and the mask may fail. A small tube only.',
      descLearn: 'LEARNING: an irregular mass on the RIGHT aryepiglottic fold and false cord pushes into the inlet '
          + 'and hides part of the glottis. Steer around it without touching it (it bleeds).',
      apply(c, T) {
        if (c.level === 'real') return this.real(c, T);
        T.bulge(['oro2'], PT_RIGHT + 20, 3, 50);
        T.bulge(['epi'], PT_RIGHT + 15, 6, 60);
        T.bulge(['inlet'], PT_RIGHT + 10, 9, 65);
        T.bulge(['vest'], PT_RIGHT, 6, 70);
        T.bulge(['falseCords'], PT_RIGHT, 4, 60);
        T.bulge(['cords', 'glottis'], PT_RIGHT, 1.5, 50);
        T.rough(['epi', 'inlet', 'vest', 'falseCords'], 1.3);
        T.lesion(T.range('oro2', 'glottis'), TUMOR);
        // Friable mass: the scope beside it fills the inlet; under GA the airway may close (mask fails).
        Object.assign(c.physio, { obstruction: 0.2, swellOnContact: 0.02, maskable: 0.35, safeApnoea: 300,
                                  cork: { regions: ['Laryngeal', 'False vocal'], add: 0.25 } });
      },
      real(c, T) {
        const side = Math.random() < 0.5 ? PT_RIGHT : PT_LEFT, m = side === PT_RIGHT ? 1 : -1, s = c.rand(0.85, 1.25);
        c.tumSide = side === PT_RIGHT ? 'right' : 'left'; c.tumBig = s > 1.1;
        T.bulge(['oro2'], side + 20 * m, 3 * s, 50);
        T.bulge(['epi'], side + 15 * m, 6 * s, 60);
        T.bulge(['inlet'], side + 10 * m, 9 * s, 65);
        T.bulge(['vest'], side, 7 * s, 70);
        T.bulge(['falseCords'], side, 5 * s, 60);
        T.bulge(['cords', 'glottis'], side, c.rand(2.5, 3.5), 55);          // only a slit of glottis is left
        T.rough(['epi', 'inlet', 'vest', 'falseCords'], 1.6);
        T.lesion(T.range('oro2', 'glottis'), TUMOR);
        c.friable = { re: /^(Epiglottis|Laryngeal|False vocal|Vocal)/, seconds: 0.4, msg: 'The tumour BLEEDS at a touch — an ulcerated, friable surface.' };
        c.bleedStarts = { where: ['Oropharynx', 'Epiglottis', 'Laryngeal', 'False vocal', 'Vocal'], dripEvery: [3, 6],
                          msg: 'The tumour keeps oozing — blood pools in the inlet. Suction, and stay off it.' };
        Object.assign(c.physio, { obstruction: c.rand(0.2, 0.28), swellOnContact: 0.02, stress: 0.6, hrBase: 92,
                                  maskable: 0.15, safeApnoea: 240,                // asleep: the airway may close, mask fails
                                  cork: { regions: ['Laryngeal', 'False vocal'], add: 0.3 } });
        // The narrowed inlet takes a 6.0 (8.4 mm); a 6.5 (8.9 mm) only sometimes.
        c.tube = { where: 'inlet', limit: c.rand(8.5, 9.0) };
      },
      tips(c) {
        if (c.level !== 'real') return [];
        const t = [`The tumour was on the ${c.tumSide.toUpperCase()}${c.tumBig ? ' and large' : ''}: the slit of glottis lay to the `
          + `${c.tumSide === 'right' ? 'left' : 'right'}. Pass on the free side, and never push the scope or tube against the mass.`];
        t.push(c.awake ? 'Awake fiberoptic intubation was the right plan: the patient keeps breathing and keeps the airway open while you work.'
          : 'Asleep, a supraglottic tumour can close the airway completely and the mask may fail. Plan awake (fiberoptic or '
            + 'awake tracheostomy under local), with the front of neck marked and a surgeon in the room.');
        return t;
      },
    },
    {
      id: 'peritonsillar', name: 'Peritonsillar abscess', group: 'Distorted anatomy', levels: true,
      desc: 'REAL-LIFE: quinsy. A tense, red, shiny swelling above one tonsil pushes the swollen uvula across the midline. '
          + 'TRISMUS: by the mouth there is little room to work. Press on the bulge and it may BURST — pus floods the '
          + 'pharynx and runs toward the larynx. Which route would you choose?',
      descLearn: 'LEARNING: a tense, red swelling above and beside the RIGHT tonsil pushes the soft palate and uvula across '
          + 'the midline. The oropharynx is lopsided.',
      apply(c, T) {
        if (c.level === 'real') return this.real(c, T);
        T.bulge(['mouthBack'], PT_RIGHT, 3, 50);
        T.bulge(['uvula', 'oro1'], PT_RIGHT, 9, 60);
        T.bulge(['oro2', 'naso2', 'oroN'], PT_RIGHT, 5, 55);
        T.lesion(['mouthBack', 'uvula', 'oro1', 'oro2', 'naso2', 'oroN'], PUS_RED);
        Object.assign(c.physio, { obstruction: 0.1, stress: 0.5, maskable: 0.75, hrBase: 104 });
      },
      real(c, T) {
        const side = Math.random() < 0.5 ? PT_RIGHT : PT_LEFT;
        c.absSide = side === PT_RIGHT ? 'right' : 'left';
        T.bulge(['mouthBack'], side, 3, 50);
        T.bulge(['uvula', 'oro1'], side, c.rand(10, 12), 60);
        T.bulge(['oro2', 'naso2', 'oroN'], side, c.rand(4, 6), 55);
        T.rough(['uvula', 'oro1'], 0.4);
        T.lesion(['mouthBack', 'uvula', 'oro1', 'oro2', 'naso2', 'oroN'], PUS_RED);
        T.tint(['uvula'], PALE_EDEMA, 0.3);                                   // swollen uvula
        if (!c.nasal) { T.size(['lips'], 0.4, 0.45); T.size(['mouth'], 0.6, 0.55); c.trismus = true; }   // ~15–20 mm opening
        c.rupture = { re: /^(Soft palate|Oropharynx)/, chance: 1 / 3, msg: 'The abscess BURST.',
                      where: ['Oral', 'Soft palate', 'Oropharynx', 'Epiglottis', 'Laryngeal'] };
        Object.assign(c.physio, { obstruction: 0.12, stress: 0.6, maskable: 0.7, hrBase: c.age === 'child' ? 140 : 108,
                                  safeApnoea: c.age === 'child' ? 90 : 300 });
      },
      tips(c) {
        if (c.level !== 'real') return [];
        return [`The abscess was on the ${c.absSide.toUpperCase()}. ` + (c.trismus
          ? 'Trismus limits the oral route (no room for a bite block or intubating airway, and the abscess is right in the way); '
            + 'the NASAL route goes above and behind it. Trismus from pain often does NOT go away after induction — it may be mechanical.'
          : 'The nasal route avoided the trismus and passed above the abscess — a good choice. Stay in the midline of the nasopharynx.'),
          'Do not press on the bulge: a burst abscess floods the pharynx with pus. Have two suctions ready and consider draining it under local first.'];
      },
    },
    {
      id: 'retropharyngeal', name: 'Retropharyngeal abscess', group: 'Distorted anatomy', levels: true,
      desc: 'REAL-LIFE: fever, a stiff neck, drooling. The posterior pharyngeal wall bulges forward and pushes the view onto '
          + 'the epiglottis. The scope must slide past without touching the bulge — a firm press may BURST it and pus runs '
          + 'straight into the larynx. By the nose, the scope (and tube) run right along it.',
      descLearn: 'LEARNING: the posterior pharyngeal wall bulges forward, narrowing the pharynx from behind and '
          + 'pushing the view toward the epiglottis. Do not rupture it.',
      apply(c, T) {
        if (c.level === 'real') return this.real(c, T);
        T.bulge(['naso2', 'oroN', 'oro1'], POST, 7, 80);
        T.bulge(['oro2'], POST, 9, 85);
        T.bulge(['epi'], POST, 6, 80);
        T.lesion(['naso2', 'oroN', 'oro1', 'oro2', 'epi'], PUS_RED);
        Object.assign(c.physio, { obstruction: 0.18, stress: 0.5, maskable: 0.6, hrBase: 112 });
      },
      real(c, T) {
        const big = c.rand(8, 10);
        T.bulge(['naso2', 'oroN', 'oro1'], POST + c.rand(-15, 15), big * 0.85, 80);
        T.bulge(['oro2'], POST, big, 85);
        T.bulge(['epi'], POST, big * 0.65, 80);
        T.rough(['naso2', 'oroN', 'oro1', 'oro2'], 0.4);
        T.lesion(['naso2', 'oroN', 'oro1', 'oro2', 'epi'], PUS_RED);
        c.rupture = { re: /^(Nasopharynx|Oropharynx|Epiglottis)/, chance: c.nasal ? 0.5 : 1 / 3, msg: 'The retropharyngeal abscess BURST.',
                      where: ['Nasopharynx', 'Oropharynx', 'Epiglottis', 'Laryngeal', 'False vocal'] };
        const child = c.age === 'child';
        Object.assign(c.physio, { obstruction: 0.2, stress: 0.6, maskable: 0.55, hrBase: child ? 145 : 112, safeApnoea: child ? 90 : 240 });
      },
      tips(c) {
        if (c.level !== 'real') return [];
        return [(c.nasal ? 'By the nose the scope and the tube slide along the posterior wall — right over the abscess (a burst was more likely). '
          : 'The oral route kept the scope off the posterior wall better than the nose would have. ')
          + 'Stay anterior, under the epiglottis, and never push against the bulge. Most common in young children; a CT shows how big it is.'];
      },
    },
    {
      id: 'goiter', name: 'Goitre — tracheal deviation', group: 'Distorted anatomy', ages: ['adult'], levels: true,
      desc: 'REAL-LIFE: a large multinodular goitre, partly behind the sternum. The larynx is pushed off the '
          + 'midline and rotated, so the glottis is not where you expect it. Below the cords the trachea bends '
          + 'away and is squeezed into a sabre-sheath slit for several centimetres, tightest low down at the '
          + 'thoracic inlet. Which side? Work it out from what you see. Then the tube has to follow.',
      descLearn: 'LEARNING: a goitre pushes the trachea to the LEFT and squeezes it from the right into a '
          + 'narrow slit below the cords. The larynx itself is normal.',
      apply(c, T) {
        if (c.level === 'real') return this.real(c, T);
        T.move(['sub2'], -3, 0, 0);
        T.move(['tr1'], -10, 0, 0);
        T.move(['tr2'], -6, 0, 0);
        T.size(['tr1'], 0.5, 1);
        T.size(['tr2'], 0.75, 1);
        T.region(['sub2', 'tr1', 'tr2'], 'Trachea (compressed by goitre)');
        c.tube = { tight: 9.5, at: 'tr1', where: 'trachea', kink: true };
        Object.assign(c.physio, { obstruction: 0.05, cork: { regions: ['Trachea (compressed'], add: 0.12 } });
      },
      // Real-life: random side; larynx shifted 4–7 mm and rotated; S-shaped trachea squeezed side to side,
      // tightest (5.7–6.6 mm across, 5 mm scope) retrosternally, then back toward the midline at the carina.
      real(c, T) {
        const to = Math.random() < 0.5 ? -1 : 1;           // −1: pushed to the patient's left (goitre on the right)
        const L = c.rand(4, 7), tight = c.rand(5.7, 6.6), turn = to * c.rand(12, 20);
        T.move(T.range('epi', 'sub1'), to * L, 0, 0);
        c.epiglottis.spine.forEach((p) => { p[0] += to * L * c.k; });
        T.rotate(['inlet', 'vest', 'falseCords', 'cords', 'glottis'], turn);
        T.move(['sub2'], to * (L + 3), 0, 0);
        T.move(['tr1'], to * (L + 9), 0, 0);
        T.size(['tr1'], 0.62, 1);
        T.rotate(['tr1'], -turn * 0.5);
        T.insert('tr1', { id: 'trM', at: [to * (L + 12), -62, -12.9], region: 'Trachea', section: { dShape: [19, 18, -7] }, tissue: 'trachea' });
        T.size(['trM'], (tight + 1.4) / 19, 1);
        T.rotate(['trM'], -turn);
        T.move(['tr2'], to * (L + 6), 0, 0);
        T.size(['tr2'], tight / 19, 0.92);
        T.rotate(['tr2'], turn * 0.9);
        T.insert('tr2', { id: 'trL', at: [to * 2, -96, -20.2], region: 'Trachea', section: { dShape: [19, 18, -7] }, tissue: 'trachea' });
        T.size(['trL'], 0.78, 1);
        T.region(['sub2', 'tr1', 'trM', 'tr2'], 'Trachea (compressed by goitre)');
        c.tube = { tight, at: 'tr2', where: 'trachea', kink: true };
        Object.assign(c.physio, {
          obstruction: 0.1,                       // mild stridor lying flat
          cork: { regions: ['Trachea (compressed'], add: 0.32 },  // the scope fills the slit
          maskable: 0.7,                          // under GA the soft trachea collapses: mask partly works
        });
      },
    },
    {
      id: 'radiation', name: 'Post-radiation neck', group: 'Distorted anatomy', ages: ['adult'], levels: true,
      desc: 'REAL-LIFE: years after radiotherapy for a throat cancer. Woody, pale, fixed tissue: a jaw thrust moves NOTHING '
          + 'and the mask seals badly. The thin mucosa tears and oozes at a touch. The larynx is lopsided, and in some '
          + 'patients the glottis is scarred narrow — then only a small tube passes.',
      descLearn: 'LEARNING: after head & neck radiotherapy: pale, stiff, scarred tissue; a thick, flattened epiglottis; '
          + 'lopsided, narrowed larynx. Landmarks look less familiar.',
      apply(c, T) {
        if (c.level === 'real') return this.real(c, T);
        const all = T.range(c.nasal ? 'naso2' : 'oro1', 'sub2');
        T.tint(all, PALE_RAD, 0.55);
        T.lesion(all, PALE_RAD);
        T.rough(['oro2', 'epi', 'inlet', 'vest'], 0.7);
        T.size(['inlet', 'vest', 'falseCords'], 0.8, 0.8);
        T.bulge(['vest', 'falseCords'], PT_LEFT, 2.5, 60);
        Object.assign(c.epiglottis, { thickness: 4, cup: 1, color: 0xf0d2c8 });
        Object.assign(c.physio, { obstruction: 0.08, maskable: 0.55 });   // stiff tissue: mask seal / jaw thrust hard
      },
      real(c, T) {
        const all = T.range(c.nasal ? 'naso2' : 'oro1', 'sub2');
        T.tint(all, PALE_RAD, 0.65);
        T.lesion(all, PALE_RAD);
        T.rough(['oro2', 'epi', 'inlet', 'vest'], 0.9);
        T.size(['oro1', 'oro2', 'oroN'], 0.85, 0.85);
        T.size(['inlet', 'vest', 'falseCords'], 0.75, 0.75);
        const side = Math.random() < 0.5 ? PT_RIGHT : PT_LEFT;
        T.bulge(['vest', 'falseCords'], side, c.rand(2.5, 3.5), 60);          // lopsided, scarred larynx
        T.bulge(['epi', 'inlet'], side, c.rand(1.5, 2.5), 50);
        c.scarred = Math.random() < 1 / 3;
        if (c.scarred) { T.size(['cords', 'glottis'], 0.7, 0.75); c.tube = { where: 'inlet', limit: c.rand(8.5, 9.0) }; }
        Object.assign(c.epiglottis, { thickness: 4.5 * c.k, cup: 0.8, color: 0xf0d2c8 });
        c.jawEffect = 0;                                                    // fibrosed: the jaw thrust does nothing
        c.friable = { re: /^(Oropharynx|Epiglottis|Laryngeal|False vocal|Vocal)/, seconds: 1.0, msg: 'The thin irradiated mucosa tears and BLEEDS.' };
        c.bleedStarts = { where: ['Oropharynx', 'Epiglottis', 'Laryngeal', 'False vocal'], dripEvery: [5, 9], fogReturn: 0.1,
                          msg: 'It keeps oozing — irradiated tissue heals and stops bleeding poorly.' };
        Object.assign(c.physio, { obstruction: 0.1, maskable: 0.3, safeApnoea: 240, hrBase: 80 });
      },
      tips(c) {
        if (c.level !== 'real') return [];
        return ['After radiotherapy the tissue is fibrosed: jaw thrust, mask seal and laryngoscopy all fail more often, and the mucosa '
          + 'bleeds at a touch. Awake fiberoptic intubation is often the plan — and front of neck may be hard too (woody, scarred neck).',
          c.scarred ? 'This glottis was scarred narrow: only a 6.0 tube passed. Choose a small tube before you start.'
                    : 'This glottis was not scarred — but check the tube size on the scope view before railroading.'];
      },
    },

    // ------------------------------------------------------------------ Nasal problems
    {
      id: 'septum', name: 'Deviated septum', group: 'Nasal problems', routes: ['nasal'], levels: true, vasoChoice: true, otherNostril: true,
      desc: 'REAL-LIFE: a crooked septum — but which side is the narrow one? On that side it bows in with a bony spur: the '
          + 'scope may squeeze past where a TUBE will not. The other side is wider, with a bigger inferior turbinate. Every '
          + 'touch makes the nose bleed. Look first; if this is the narrow side, switch nostrils (↔ on the monitor).',
      descLearn: 'LEARNING: the septum bows into this side of the nose with a bony spur further back. Squeeze '
          + 'between septum and inferior turbinate, or try the other nostril.',
      apply(c, T) {
        if (c.level === 'real') return this.real(c, T);
        T.bulge(['nasalAnt'], SEPTUM, 3, 60);
        T.bulge(['nasalMid'], SEPTUM, 3.5, 55);
        T.bulge(['nasalMid2'], SEPTUM + 20, 3, 35);   // spur
      },
      real(c, T) {
        const other = c.side === 'right' ? 'left' : 'right';
        // Kept when switching nostrils (main.js): the same septum, seen from the other side.
        c.carry = c.carry || { badSide: Math.random() < 1 / 3 ? c.side : other, spurAt: Math.random() < 0.5 ? 'nasalMid' : 'nasalMid2', spur: c.rand(4.5, 5.5) };
        const cr = c.carry, v = c.vaso;
        c.badHere = cr.badSide === c.side;
        if (c.badHere) {                                     // convex side: septum bulges in, bony spur
          T.bulge(['nasalAnt'], SEPTUM, 4, 60);
          T.bulge(['nasalMid', 'nasalMid2'], SEPTUM, 4.5, 55);
          T.bulge([cr.spurAt], SEPTUM + 20, cr.spur, 30);
          T.bulge(['nasalAnt', 'nasalMid', 'nasalMid2'], LATERAL + 15, v ? 1 : 2.5, 70);
          if (!v) T.size(NOSE4, 0.9, 0.8);
          c.tube = { where: 'trachea', limit: 99, nose: noseLimit(c, c.rand(8.4, 8.9) + (v ? 0.4 : 0)) };   // only the 6.0 is sure to pass
        } else {                                             // concave side: wide, but a compensatory big turbinate
          T.size(['nasalAnt', 'nasalMid', 'nasalMid2'], 1.15, 1);
          if (!v) T.size(NOSE4, 0.85, 0.8);                // congested mucosa without a vasoconstrictor
          T.bulge(NOSE4, LATERAL + 15, v ? 1.5 : 3.5, 80);
          c.tube = { where: 'trachea', limit: 99, nose: noseLimit(c, v ? c.rand(9.8, 10.4) : c.rand(9.0, 9.7)) };
        }
        T.tint(NOSE4, v ? 0xf0c8c0 : BOGGY, v ? 0.25 : 0.15);
        nasalFriable(c, v);
      },
      tips(c) {
        if (c.level !== 'real') return [];
        const t = [];
        if (c.switches) t.push(`You switched nostrils${c.badHere ? ' — but ended on the NARROW side' : ' to the wider side ✔'}. `
          + 'Checking both sides (ask which side breathes better, look with the scope) before choosing saves time and bleeding.');
        else t.push(c.badHere ? 'You stayed on the narrow, spurred side: the scope got through, but the tube had less room. The other nostril was wider.'
          : 'You were on the wider (concave) side — the right choice. The big inferior turbinate there is the compensation for the crooked septum.');
        t.push(c.vaso ? 'The vasoconstrictor shrank the turbinates and reduced the bleeding.'
          : 'No vasoconstrictor: congested turbinates, less room and more bleeding. Phenylephrine or oxymetazoline 10 minutes before helps a lot.');
        return t;
      },
    },
    {
      id: 'turbinates', name: 'Enlarged turbinates', group: 'Nasal problems', routes: ['nasal'], levels: true, vasoChoice: true,
      desc: 'REAL-LIFE: allergic rhinitis. Boggy, dark-red inferior turbinates almost touch the septum — only a slit along the '
          + 'nasal FLOOR is left, and the congested mucosa bleeds at a touch. A vasoconstrictor given 10 minutes before '
          + 'shrinks them (menu choice). The tube must fit through the same slit.',
      descLearn: 'LEARNING: swollen, boggy, dark-red inferior turbinates (rhinitis) fill the nose. Stay low, along the '
          + 'nasal FLOOR (tip slightly up), where there is still a channel.',
      apply(c, T) {
        if (c.level === 'real') return this.real(c, T);
        T.bulge(['nasalAnt', 'nasalMid', 'nasalMid2', 'nasalPost'], LATERAL + 15, 4, 80);
        T.bulge(['nasalAnt', 'nasalMid', 'nasalMid2'], LATERAL + 60, 3, 50);
        T.rough(['nasalMid', 'nasalMid2'], 0.5);
        T.lesion(['nasalAnt', 'nasalMid', 'nasalMid2', 'nasalPost'], BOGGY);
        T.tint(['nasalAnt', 'nasalMid', 'nasalMid2', 'nasalPost'], BOGGY, 0.25);
      },
      // Vasoconstrictor: the turbinates shrink to ~45 % of the swelling, the nose bleeds much less.
      real(c, T) {
        const v = c.vaso, f = v ? 0.45 : 1;
        // Congested mucosa shrinks the whole cavity (no vasoconstrictor: about half the cross-section left).
        if (v) T.size(NOSE4, 0.95, 0.9); else T.size(NOSE4, 0.75, 0.65);
        T.bulge(NOSE4, LATERAL + 15, c.rand(5.5, 6.5) * f, 100);                 // inferior turbinate onto the septum
        T.bulge(['nasalAnt', 'nasalMid', 'nasalMid2'], LATERAL + 60, 4.5 * f, 60); // middle turbinate
        T.bulge(['nasalMid', 'nasalMid2', 'nasalPost'], 270, 5 * f, 50);          // the upper nose filled: a slit along the floor
        T.rough(['nasalMid', 'nasalMid2'], v ? 0.3 : 0.7);
        T.lesion(NOSE4, v ? 0xe8b4ae : BOGGY);
        T.tint(NOSE4, v ? 0xf0c8c0 : BOGGY, v ? 0.25 : 0.35);
        c.tube = { where: 'trachea', limit: 99, nose: noseLimit(c, v ? c.rand(9.8, 10.4) : c.rand(8.5, 9.2)) };
        nasalFriable(c, v);
      },
      tips(c) {
        if (c.level !== 'real') return [];
        return [c.vaso ? 'The vasoconstrictor shrank the boggy turbinates: more room for the scope and the tube, and less bleeding.'
          : 'Without a vasoconstrictor the turbinates filled the nose and bled at a touch. Phenylephrine / oxymetazoline (with the topical '
            + 'local anaesthetic) 10 minutes before is part of preparing a nose — and gently dilating it with lubricated nasal airways.',
          'In the nose stay LOW: along the floor, under the inferior turbinate, tip slightly up.'];
      },
    },
    {
      id: 'polyps', name: 'Nasal polyps', group: 'Nasal problems', routes: ['nasal'], levels: true,
      desc: 'REAL-LIFE: an asthmatic with nasal polyps (where they hang changes each run). Pale, glistening, grape-like masses '
          + 'fill the middle meatus and the choana. Find the gap between them — push against one and it may TEAR OFF and '
          + 'drop into the pharynx, where it could be aspirated.',
      descLearn: 'LEARNING: pale grey, glistening, grape-like polyps hang from the middle meatus into the nasal cavity '
          + 'and choana. Find the gap between them.',
      apply(c, T) {
        if (c.level === 'real') return this.real(c, T);
        T.bulge(['nasalMid', 'nasalMid2'], LATERAL + 50, 3, 40);
        T.bulge(['nasalMid2', 'nasalPost'], LATERAL + 100, 2.5, 35);
        T.bulge(['nasalPost', 'choana'], 300, 4, 45);
        T.bulge(['choana'], LATERAL + 40, 4, 40);
        T.rough(['nasalMid', 'nasalMid2', 'nasalPost', 'choana'], 1.4);
        T.lesion(['nasalMid', 'nasalMid2', 'nasalPost', 'choana'], POLYP);
      },
      real(c, T) {
        T.bulge(['nasalMid', 'nasalMid2'], LATERAL + 50 + c.rand(-15, 15), c.rand(3.5, 4.5), 40);
        T.bulge(['nasalMid2', 'nasalPost'], LATERAL + 100 + c.rand(-15, 15), c.rand(3, 4), 35);
        T.bulge(['nasalPost', 'choana'], 300 + c.rand(-20, 20), c.rand(4, 5.5), 45);
        T.bulge(['choana'], LATERAL + 40, c.rand(4, 5), 40);
        T.bulge(['nasalMid'], SEPTUM + 60, c.rand(2, 3), 30);
        T.rough(['nasalMid', 'nasalMid2', 'nasalPost', 'choana'], 1.6);
        T.lesion(['nasalMid', 'nasalMid2', 'nasalPost', 'choana'], POLYP);
        c.breaks = { re: /^(Nasal cavity|Choana)/, chance: 0.35, max: 2 };
        c.friable = { re: /^(Nasal|Choana)/, seconds: 1.2, msg: 'The polyp bed bleeds.' };
        c.tube = { where: 'trachea', limit: 99, nose: noseLimit(c, c.rand(8.6, 9.3)) };
      },
      tips(c) {
        if (c.level !== 'real') return [];
        const t = [];
        const loose = FOB.Debris.loose ? FOB.Debris.loose() : 0;
        if (FOB.Lesion.broken) t.push(`${FOB.Lesion.broken} polyp${FOB.Lesion.broken > 1 ? 's' : ''} tore off. `
          + (loose ? `${loose} loose piece${loose > 1 ? 's were' : ' was'} LEFT in the pharynx — it can be aspirated. Suction it out before you leave.`
            : 'Every piece was suctioned out ✔.'));
        t.push('Nasal polyps + asthma: ask about aspirin/NSAID sensitivity (aspirin-exacerbated respiratory disease). The oral route avoids the polyps altogether.');
        return t;
      },
    },

    // ------------------------------------------------------------------ Blood & secretions
    {
      id: 'blood', name: 'Blood in the airway', group: 'Blood & secretions', levels: true,
      desc: 'REAL-LIFE: active bleeding — after surgery or trauma (adult), or a bleeding tonsil bed after '
          + 'tonsillectomy (child: pale, fast pulse, a stomach full of swallowed blood). The blood keeps welling up: '
          + 'suction clears the view only for seconds. A clot may hide the inlet — it looks like tissue. Masking pushes '
          + 'blood down. How fast it bleeds varies: sometimes the fiberoptic is the wrong tool — switching to a '
          + 'videolaryngoscope with big suction is the right call. Decide.',
      descLearn: 'LEARNING: bleeding (trauma, after surgery, or a nosebleed). Blood pools on the posterior wall and '
          + 'smears the lens when you touch the wall or it drips. Hold SUCTION (S key) to clear the view.',
      apply(c, T) {
        if (c.level === 'real') return this.real(c, T);
        c.fluid = 'blood';
        const pooled = T.range(c.nasal ? 'naso1' : 'oro1', 'sub2');
        T.bulge(pooled, POST, 0.01, 75);          // tiny bulge: just marks where the blood pools
        T.lesion(pooled, BLOOD);
        T.tint(T.range('nasalAnt', 'choana'), 0x8a1a18, 0.3);
        T.tint(pooled, 0x9a2420, 0.2);
        Object.assign(c.physio, { safeApnoea: c.age === 'child' ? 120 : 280, maskable: 0.8, hrBase: c.awake ? 104 : 90 });
      },
      // Real-life: bleeding rate 0…1 (1 run in 3 heavy: 0.75–1, where a videolaryngoscope with big suction is
      // the right tool; otherwise 0.25–0.55). Drips, haze returning after suction, smear on wall contact all scale
      // with the rate. A clot sits in the laryngeal inlet (debris.js); a few decoy clots on the walls.
      // The child's 2.8 mm scope has a tiny suction channel (clears at 45 %). Each mask attempt works ~20 % less
      // and drives blood below the cords.
      real(c, T) {
        const child = c.age === 'child';
        c.heavyBleed = Math.random() < 1 / 3;
        const rate = c.heavyBleed ? c.rand(0.75, 1) : c.rand(0.25, 0.55);
        c.bleedRate = rate;
        c.bleedSource = child ? 'tonsil' : (c.nasal && Math.random() < 0.5 ? 'nose' : 'pharynx');
        c.fluid = 'blood';
        const pooled = T.range(c.nasal ? 'naso1' : 'oro1', 'vest');
        T.bulge(pooled, POST, 0.01, 75);
        T.lesion(pooled, BLOOD);
        T.tint(T.range('nasalAnt', 'choana'), 0x8a1a18, c.bleedSource === 'nose' ? 0.55 : 0.3);
        T.tint(pooled, 0x9a2420, 0.2 + 0.25 * rate);
        if (c.bleedSource === 'tonsil') {
          const side = Math.random() < 0.5 ? PT_RIGHT : PT_LEFT;
          c.bleedSide = side === PT_RIGHT ? 'right' : 'left';
          T.bulge(['oro1', 'oro2'], side, 2.5, 40);             // clot-filled tonsil bed
          T.rough(['oro1', 'oro2'], 0.5);
        }
        c.fluidWhere = ['Nostril', 'Nasal', 'Choana', 'Oral', 'Soft palate', 'Nasopharynx', 'Oropharynx', 'Epiglottis', 'Laryngeal', 'False vocal'];
        c.dripEvery = [5 - 3.8 * rate, 11 - 8 * rate];          // s: heavy ≈ every 1–3 s
        c.fogReturn = 0.08 + 0.35 * rate;                       // the red haze comes back fast
        c.smearMul = 1 + rate;
        c.suctionMul = child ? 0.45 : 1;
        c.clot = { at: 'vest', life: child ? 3 : 2.2 };         // in the vestibule, just behind the inlet; s of suction held close
        c.wallClots = 4;
        c.vlOption = true;                                      // monitor: "Switch to videolaryngoscope"
        Object.assign(c.physio, child
          ? { safeApnoea: 90, maskable: 0.75, maskDecay: 0.2, hrBase: 140 + 20 * rate, stress: 0.6 }   // hypovolaemic, anaemic
          : { safeApnoea: 240, maskable: 0.8, maskDecay: 0.2, hrBase: (c.awake ? 104 : 92) + 15 * rate, stress: 0.4 });
      },
      tips(c) {
        if (c.level !== 'real') return [];
        const how = c.bleedRate > 0.75 ? 'brisk (heavy)' : c.bleedRate > 0.45 ? 'moderate' : 'slow (ooze)';
        const t = [`The bleeding was ${how}. ${c.heavyBleed
          ? 'At this rate the fiberoptic lens is red-out within seconds: the best plan is a videolaryngoscope (or direct laryngoscope) with a large-bore rigid suction, and front of neck ready.'
          : 'At this rate the fiberoptic can work: suction close, keep off the walls, and clear the clot before you look for the cords.'}`];
        if (c.bleedSource === 'tonsil') t.push(`Post-tonsillectomy bleed (${c.bleedSide} tonsil bed): the child is more hypovolaemic than they look and has `
          + 'swallowed blood (full stomach). Resuscitate first, most experienced anaesthetist, two suctions, RSI, a tube ½ size smaller than last time.');
        if (FOB.Monitor.attempts) t.push('Mask ventilation in a bleeding airway drives blood and clots into the lungs — each attempt helped less. Clear and secure the airway instead.');
        return t;
      },
    },
    {
      id: 'secretions', name: 'Thick secretions', group: 'Blood & secretions', levels: true, dryChoice: true,
      desc: 'REAL-LIFE: a smoker with a chest infection (adult), or a child with a runny nose and a cold (twitchy '
          + 'airway). Thick, sticky secretions keep collecting, strands bridge the lumen and the lens goes white. Thick '
          + 'mucus can BLOCK the suction channel — flush saline (W) to thin it. A mucus plug may hide the carina. '
          + 'Was a drying agent given 20 minutes before? (choose below)',
      descLearn: 'LEARNING: copious thick secretions pool in the pharynx and around the larynx and coat the lens. '
          + 'Hold SUCTION (S key) to clear the view.',
      apply(c, T) {
        if (c.level === 'real') return this.real(c, T);
        c.fluid = 'secretions';
        const pooled = T.range(c.nasal ? 'naso1' : 'oro1', 'sub1');
        T.bulge(pooled, POST, 0.01, 80);
        T.rough(pooled, 0.4);
        T.lesion(pooled, MUCUS);
      },
      // Real-life: no glycopyrrolate = about twice the secretions (drips twice as often, more smear, more strands,
      // the channel clogs more often). The channel clogs after 2.5–5 s of suction (65 % of runs without a drying
      // agent, 35 % with); a saline flush (W) unblocks it and thins the mucus for 20 s. A mucus plug fills the lower
      // trachea or the carina: suction clears it in 5 s, 3× faster just after a flush.
      real(c, T) {
        const dry = c.glyco, child = c.age === 'child';
        c.fluid = 'secretions';
        const pooled = T.range(c.nasal ? 'naso1' : 'oro1', 'sub1');
        T.bulge(pooled, POST, 0.01, 80);
        T.rough(pooled, dry ? 0.4 : 0.7);
        T.lesion(pooled, MUCUS);
        T.tint(pooled, MUCUS, dry ? 0.1 : 0.25);
        c.dripEvery = dry ? [5, 10] : [2.5, 5];
        c.smearMul = dry ? 1 : 1.6;
        c.clogs = Math.random() < (dry ? 0.35 : 0.65);
        c.flush = true;                                         // saline flush button / W key (effects.js)
        const pick = (list, n) => list.filter(() => Math.random() < n / list.length);
        c.strands = pick(c.nasal ? ['naso2', 'oroN', 'epi', 'inlet', 'tr1'] : ['oro1', 'oro2', 'epi', 'inlet', 'tr1'], dry ? 1.5 : 3.5);
        c.plug = { at: Math.random() < 0.5 ? 'tr2' : 'car1', life: 5 };
        c.dripCough = true;                                     // awake: secretions dripping onto unnumbed cords → cough
        Object.assign(c.physio, child
          ? { safeApnoea: 120, maskable: 0.8, obstruction: 0.1, spasm: true, hrBase: 120 }   // URTI: laryngospasm risk
          : { safeApnoea: 260, maskable: 0.85, obstruction: 0.06, hrBase: c.awake ? 96 : 80 });
      },
      tips(c) {
        if (c.level !== 'real') return [];
        const t = [];
        t.push(c.glyco
          ? 'Glycopyrrolate was given 20 minutes before: fewer secretions, better topical anaesthesia and a clearer view.'
          : 'No drying agent: about twice the secretions. Glycopyrrolate (adult ~0.2 mg IV, child ~5 µg/kg) 15–30 minutes before an awake FOB dries the airway, so the local anaesthetic touches the mucosa and the lens stays clear.');
        if (FOB.Effects.clogs) t.push(`The suction channel blocked ${FOB.Effects.clogs}× with thick mucus. Flush 2–5 mL saline down the channel, then suction; if it stays blocked, withdraw and clear it outside.`);
        if (FOB.Debris.cleared && FOB.Debris.cleared.includes('plug')) t.push('Mucus plug: saline to loosen it, then suction close to it. After intubation, suction through the tube and think about physiotherapy.');
        if (c.age === 'child') t.push('A child with a cold has an irritable airway for weeks: secretions on the cords trigger coughing and laryngospasm. Numb, dry and suction before passing the cords.');
        return t;
      },
    },
  ];

  FOB.Scenarios = {
    list: LIST,
    get(id) { return LIST.find((s) => s.id === id) || LIST[0]; },

    // Is scenario s offered for this route / age?
    offered(s, route, age) {
      return (!s.routes || s.routes.includes(route)) && (!s.ages || s.ages.includes(age));
    },

    // The tools handed to apply(c, T).
    tools(c) {
      const each = (ids, fn) => ids.forEach((id) => { const st = c.get(id); if (st) fn(st); });
      return {
        size: (ids, sx, sy) => each(ids, (st) => {
          st.size = st.size ? [st.size[0] * sx, st.size[1] * sy] : [sx, sy];
        }),
        bulge: (ids, angle, depth, width = 50) => each(ids, (st) => {
          st.bulges.push({ angle, depth: depth * c.k, width });
        }),
        rough: (ids, mm) => each(ids, (st) => { st.rough = (st.rough || 0) + mm * c.k; }),
        tint: (ids, color, amount) => each(ids, (st) => { st.tint = { color, amount }; }),
        lesion: (ids, color) => each(ids, (st) => { st.lesionColor = color; }),
        move: (ids, dx, dy, dz) => each(ids, (st) => {
          st.at = [st.at[0] + dx * c.k, st.at[1] + dy * c.k, st.at[2] + dz * c.k];
        }),
        region: (ids, name) => each(ids, (st) => { st.region = name; }),
        rotate: (ids, deg) => each(ids, (st) => { st.rot = (st.rot || 0) + deg; }),
        insert: (afterId, st) => {
          const i = c.stations.findIndex((q) => q.id === afterId);
          if (i < 0) return;
          const k = c.k;
          c.stations.splice(i + 1, 0, { bulges: [], ...st, at: st.at.map((v) => v * k), section: { ...st.section } });
        },
        range: (first, last) => {
          const ids = c.stations.map((st) => st.id);
          const i = ids.indexOf(first), j = ids.indexOf(last);
          return i < 0 || j < 0 ? [] : ids.slice(i, j + 1);
        },
      };
    },
  };
})();
