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
  const BLOOD = 0x5e0d0b, MUCUS = 0xf1ead2;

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
      id: 'epiglottitis', name: 'Epiglottitis / supraglottitis', group: 'Swelling',
      desc: 'Infection of the epiglottis and aryepiglottic folds: a big, round, cherry-red epiglottis '
          + 'hides the inlet. Get under its tip gently; the arytenoids are swollen too. Avoid wall contact.',
      apply(c, T) {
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
    },
    {
      id: 'croup', name: 'Croup (subglottic swelling)', group: 'Swelling', ages: ['child'],
      desc: 'Viral laryngotracheobronchitis: red, swollen subglottis just below the cords ("steeple sign"). '
          + 'The cords look normal — the narrowing is below them, at the cricoid.',
      apply(c, T) {
        T.size(['sub1'], 0.6, 0.6);
        T.size(['sub2'], 0.75, 0.75);
        T.tint(['glottis', 'sub1', 'sub2', 'tr1'], CHERRY, 0.4);
        T.region(['sub1', 'sub2'], 'Subglottis (swollen)');
        // The scope fills the swollen cricoid ring — the narrowest part of a child's airway.
        Object.assign(c.physio, { obstruction: 0.18, swellOnContact: 0.03, spasm: true, stress: 0.6, hrBase: 140,
                                  cork: { regions: ['Subglottis (swollen)'], add: 0.35 }, safeApnoea: 100, maskable: 0.75 });
      },
    },

    // ------------------------------------------------------------------ Distorted anatomy
    {
      id: 'anteriorLarynx', name: 'Anterior larynx', group: 'Distorted anatomy',
      desc: 'The larynx sits high and forward. After the uvula you need a lot of tip-UP flex to see '
          + 'the glottis, and a sharp turn to enter it.',
      apply(c, T) {
        T.move(T.range('epi', 'car2'), 0, 5, 11);
        c.epiglottis.spine.forEach((p) => { p[1] += 5 * c.k; p[2] += 11 * c.k; });
      },
    },
    {
      id: 'obese', name: 'Obesity / sleep apnoea', group: 'Distorted anatomy', ages: ['adult'],
      desc: 'Large tongue, long thick soft palate, and bulky lateral pharyngeal walls that leave a narrow, '
          + 'slit-like oropharynx. Easy to lose the midline.',
      apply(c, T) {
        T.bulge(['mouth', 'mouthBack'], TONGUE, 4, 70);
        T.size(['uvula'], 0.85, 0.8);
        T.bulge(['uvula'], PALATE, 3.5, 50);
        T.size(['oro1', 'oro2', 'oroN', 'naso2'], 0.5, 0.75);
        T.rough(['oro1', 'oro2', 'oroN'], 1);
        T.size(['epi'], 0.75, 0.85);
        // Small FRC, high O2 use: desaturates in ~2½ min instead of 6; hard to mask (two hands).
        Object.assign(c.physio, { safeApnoea: 150, maskable: 0.6, obstruction: 0.12, hrBase: 84 });
      },
    },
    {
      id: 'tonsils', name: 'Large tonsils & adenoids', group: 'Distorted anatomy', ages: ['child'],
      desc: 'Adenotonsillar hypertrophy (childhood sleep apnoea). Huge tonsils almost meet in the midline; '
          + 'by the nose, a large adenoid fills the nasopharynx.',
      apply(c, T) {
        T.bulge(['uvula', 'oro1', 'oro2'], PT_RIGHT, 9, 50);
        T.bulge(['uvula', 'oro1', 'oro2'], PT_LEFT, 9, 50);
        T.bulge(['naso1', 'naso2'], POST, 9, 70);
        T.rough(['oro1', 'oro2', 'naso1'], 1);
        T.lesion(['uvula', 'oro1', 'oro2', 'naso1', 'naso2'], 0xd66c6a);
        Object.assign(c.physio, { obstruction: 0.15, maskable: 0.65, hrBase: 120 });
      },
    },
    {
      id: 'tumor', name: 'Supraglottic tumour', group: 'Distorted anatomy', ages: ['adult'],
      desc: 'An irregular mass on the RIGHT aryepiglottic fold and false cord pushes into the inlet '
          + 'and hides part of the glottis. Steer around it without touching it (it bleeds).',
      apply(c, T) {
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
    },
    {
      id: 'peritonsillar', name: 'Peritonsillar abscess', group: 'Distorted anatomy',
      desc: 'A tense, red swelling above and beside the RIGHT tonsil pushes the soft palate and uvula across '
          + 'the midline. The oropharynx is lopsided.',
      apply(c, T) {
        T.bulge(['mouthBack'], PT_RIGHT, 3, 50);
        T.bulge(['uvula', 'oro1'], PT_RIGHT, 9, 60);
        T.bulge(['oro2', 'naso2', 'oroN'], PT_RIGHT, 5, 55);
        T.lesion(['mouthBack', 'uvula', 'oro1', 'oro2', 'naso2', 'oroN'], PUS_RED);
        Object.assign(c.physio, { obstruction: 0.1, stress: 0.5, maskable: 0.75, hrBase: 104 });
      },
    },
    {
      id: 'retropharyngeal', name: 'Retropharyngeal abscess', group: 'Distorted anatomy',
      desc: 'The posterior pharyngeal wall bulges forward, narrowing the pharynx from behind and '
          + 'pushing the view toward the epiglottis. Do not rupture it.',
      apply(c, T) {
        T.bulge(['naso2', 'oroN', 'oro1'], POST, 7, 80);
        T.bulge(['oro2'], POST, 9, 85);
        T.bulge(['epi'], POST, 6, 80);
        T.lesion(['naso2', 'oroN', 'oro1', 'oro2', 'epi'], PUS_RED);
        Object.assign(c.physio, { obstruction: 0.18, stress: 0.5, maskable: 0.6, hrBase: 112 });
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
        c.tube = { tight: 9.5, at: 'tr1' };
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
        c.tube = { tight, at: 'tr2' };
        Object.assign(c.physio, {
          obstruction: 0.1,                       // mild stridor lying flat
          cork: { regions: ['Trachea (compressed'], add: 0.32 },  // the scope fills the slit
          maskable: 0.7,                          // under GA the soft trachea collapses: mask partly works
        });
      },
    },
    {
      id: 'radiation', name: 'Post-radiation neck', group: 'Distorted anatomy', ages: ['adult'],
      desc: 'After head & neck radiotherapy: pale, stiff, scarred tissue; a thick, flattened epiglottis; '
          + 'lopsided, narrowed larynx. Landmarks look less familiar.',
      apply(c, T) {
        const all = T.range(c.nasal ? 'naso2' : 'oro1', 'sub2');
        T.tint(all, PALE_RAD, 0.55);
        T.lesion(all, PALE_RAD);
        T.rough(['oro2', 'epi', 'inlet', 'vest'], 0.7);
        T.size(['inlet', 'vest', 'falseCords'], 0.8, 0.8);
        T.bulge(['vest', 'falseCords'], PT_LEFT, 2.5, 60);
        Object.assign(c.epiglottis, { thickness: 4, cup: 1, color: 0xf0d2c8 });
        Object.assign(c.physio, { obstruction: 0.08, maskable: 0.55 });   // stiff tissue: mask seal / jaw thrust hard
      },
    },

    // ------------------------------------------------------------------ Nasal problems
    {
      id: 'septum', name: 'Deviated septum', group: 'Nasal problems', routes: ['nasal'],
      desc: 'The septum bows into this side of the nose with a bony spur further back. Squeeze '
          + 'between septum and inferior turbinate, or try the other nostril.',
      apply(c, T) {
        T.bulge(['nasalAnt'], SEPTUM, 3, 60);
        T.bulge(['nasalMid'], SEPTUM, 3.5, 55);
        T.bulge(['nasalMid2'], SEPTUM + 20, 3, 35);   // spur
      },
    },
    {
      id: 'turbinates', name: 'Enlarged turbinates', group: 'Nasal problems', routes: ['nasal'],
      desc: 'Swollen, boggy, dark-red inferior turbinates (rhinitis) fill the nose. Stay low, along the '
          + 'nasal FLOOR (tip slightly up), where there is still a channel.',
      apply(c, T) {
        T.bulge(['nasalAnt', 'nasalMid', 'nasalMid2', 'nasalPost'], LATERAL + 15, 4, 80);
        T.bulge(['nasalAnt', 'nasalMid', 'nasalMid2'], LATERAL + 60, 3, 50);
        T.rough(['nasalMid', 'nasalMid2'], 0.5);
        T.lesion(['nasalAnt', 'nasalMid', 'nasalMid2', 'nasalPost'], BOGGY);
        T.tint(['nasalAnt', 'nasalMid', 'nasalMid2', 'nasalPost'], BOGGY, 0.25);
      },
    },
    {
      id: 'polyps', name: 'Nasal polyps', group: 'Nasal problems', routes: ['nasal'],
      desc: 'Pale grey, glistening, grape-like polyps hang from the middle meatus into the nasal cavity '
          + 'and choana. Find the gap between them.',
      apply(c, T) {
        T.bulge(['nasalMid', 'nasalMid2'], LATERAL + 50, 3, 40);
        T.bulge(['nasalMid2', 'nasalPost'], LATERAL + 100, 2.5, 35);
        T.bulge(['nasalPost', 'choana'], 300, 4, 45);
        T.bulge(['choana'], LATERAL + 40, 4, 40);
        T.rough(['nasalMid', 'nasalMid2', 'nasalPost', 'choana'], 1.4);
        T.lesion(['nasalMid', 'nasalMid2', 'nasalPost', 'choana'], POLYP);
      },
    },

    // ------------------------------------------------------------------ Blood & secretions
    {
      id: 'blood', name: 'Blood in the airway', group: 'Blood & secretions',
      desc: 'Bleeding (trauma, after surgery, or a nosebleed). Blood pools on the posterior wall and '
          + 'smears the lens when you touch the wall or it drips. Hold SUCTION (S key) to clear the view.',
      apply(c, T) {
        c.fluid = 'blood';
        const pooled = T.range(c.nasal ? 'naso1' : 'oro1', 'sub2');
        T.bulge(pooled, POST, 0.01, 75);          // tiny bulge: just marks where the blood pools
        T.lesion(pooled, BLOOD);
        T.tint(T.range('nasalAnt', 'choana'), 0x8a1a18, 0.3);
        T.tint(pooled, 0x9a2420, 0.2);
        Object.assign(c.physio, { safeApnoea: c.age === 'child' ? 120 : 280, maskable: 0.8, hrBase: c.awake ? 104 : 90 });
      },
    },
    {
      id: 'secretions', name: 'Thick secretions', group: 'Blood & secretions',
      desc: 'Copious thick secretions pool in the pharynx and around the larynx and coat the lens. '
          + 'Hold SUCTION (S key) to clear the view.',
      apply(c, T) {
        c.fluid = 'secretions';
        const pooled = T.range(c.nasal ? 'naso1' : 'oro1', 'sub1');
        T.bulge(pooled, POST, 0.01, 80);
        T.rough(pooled, 0.4);
        T.lesion(pooled, MUCUS);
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
