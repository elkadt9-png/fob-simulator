// anatomy.js — THE ANATOMY DATA. This is the file to edit to correct anatomy.
// Every number here is an ASSUMPTION for the clinician to check (also listed in CLAUDE.md).
// Difficult-airway changes live in scenarios.js; this file is the NORMAL airway.
//
// ---- Coordinates (millimetres) ----------------------------------------------
//   X = toward the patient's RIGHT
//   Y = toward the HEAD (cranial)
//   Z = ANTERIOR
//   The middle of the glottis is at (0, 0, 0).
//
// ---- View orientation -------------------------------------------------------
//   Operator at the HEAD of a supine patient. Below the mouth, screen-up = anterior,
//   so the epiglottis is at the top of the view, the posterior wall at the bottom,
//   and the patient's RIGHT is on the screen's LEFT (right main bronchus on the left).
//   In the mouth, screen-up = the tongue. In the nose, screen-up = the nasal floor.
//
// ---- How a route is described -----------------------------------------------
//   A list of stations along the centre line. Each station has:
//     id:      short name, so scenarios.js can change that station
//     at:      [x, y, z] position of the centre line
//     region:  name shown on screen while the scope tip is between this station and the next
//     section: the lumen outline there (see shapes.js for a / b meaning):
//                { ellipse: [width, height, shiftUp] }
//                { dShape:  [width, height, flatAt] }   (flat posterior wall)
//                { outline: [...points] }               (custom shape)
//     tissue:  colour scheme of the wall from this station to the next
//     opening: true for the lips / nostril (the face is drawn there)
//   Optional (mostly used by scenarios.js, see airway.js for how they are drawn):
//     size:    [sx, sy] stretch the outline (0.5 = half as wide)
//     bulges:  [{ angle, depth, width }] wall pushed inward (swelling, mass, tonsil…)
//              angle in degrees on the screen: 0 = right, 90 = up, 180 = left, 270 = down
//     rough:   mm of lumpiness (tumour, polyps)
//     tint:    { color, amount } colour the whole wall here
//     lesionColor: colour of the bulges at this station

window.FOB = window.FOB || {};

(function () {
  const M = (half) => FOB.Shapes.mirror(half); // symmetric outline from its right half

  // ---- Custom outlines ([a, b]: a = screen right, b = screen up) -----------

  // Oral cavity: tongue bulging in from the top of the screen, palate dome below.
  const MOUTH = () => M([[0, 5], [8, 6.5], [15, 9], [19, 4], [19, -3], [14, -9], [7, -11.5], [0, -12]]);
  const MOUTH_BACK = () => M([[0, 6], [7, 7], [13, 9], [17, 4], [17, -3], [12, -8.5], [6, -10.5], [0, -11]]);
  // Back of the mouth: uvula hanging in from the palate side (bottom of screen).
  const UVULA = () => M([[0, 7], [10, 9], [16, 4], [16, -6], [9, -11], [6, -10], [3.5, -6], [0, -5]]);

  // RIGHT nasal cavity (the left one is a mirror image, made in build()).
  //   screen right = septum (medial, nearly flat)
  //   screen left  = lateral wall, with the inferior turbinate (near the floor) and the
  //                  middle turbinate (higher up); the meatuses are the grooves under each
  //   screen up    = nasal floor; screen down = roof (olfactory cleft, narrow)
  // The centre line runs low, in the common meatus between septum and inferior turbinate.
  const NASAL_ANT = () => [ // ~2 cm in: head of the inferior turbinate appearing
    [5, 7], [5, 0], [4.5, -10], [3, -20], [1, -24], [-2, -22], [-4, -14], [-5, -8],
    [-5, -5], [-4.6, -2], [-5, 2], [-7, 5], [-4.5, 8], [0, 9]];
  const NASAL = () => [     // mid cavity: inferior + middle turbinates fully formed
    [5, 7.5], [5, 0], [4.5, -10], [3.5, -20], [2, -27], [-0.5, -28], [-3, -22],
    [-2.6, -17], [-2.6, -13], [-4, -10.5], [-7, -8.5], [-5.5, -6], [-4.5, -3], [-4.5, 0.5],
    [-6, 3], [-8.5, 4.5], [-8, 7], [-4.5, 9], [0, 9.5]];
  const NASAL_POST = () => [ // back of the cavity: turbinate tails, getting wider
    [5.5, 8], [5.5, 0], [5, -10], [4, -18], [1, -22], [-3, -20], [-3.2, -15], [-5, -11],
    [-7.5, -8], [-5.8, -5], [-5, -2], [-5, 2], [-7, 5], [-8.5, 7], [-4.5, 9.5], [0, 10]];

  // Larynx, from above down. Screen up = anterior. The two bumps at the bottom are
  // the arytenoids with the interarytenoid notch between them.
  const VESTIBULE   = () => M([[0, 10], [6, 8], [9, 2], [9, -5], [7, -10], [4, -7], [0, -10]]);
  const FALSE_CORDS = () => M([[0, 9], [4, 7], [6, 2], [6, -4], [6, -8.5], [3.5, -6.5], [0, -9]]);
  const VENTRICLE   = () => M([[0, 9], [5, 6], [8, 1], [8, -4], [6, -8.5], [3.5, -6.5], [0, -9]]);
  // Glottis (quiet breathing, cords abducted): anterior commissure at top, vocal
  // processes / posterior glottis at the bottom.
  const GLOTTIS     = () => M([[0, 9], [2, 5], [4, 0], [5, -5], [4, -8], [0, -8.5]]);

  const OUTSIDE = { ellipse: [90, 90] }; // open air in front of the face (not drawn)

  // ===========================================================================
  // ADULT
  // ===========================================================================
  const ADULT_ORAL = [
    { id: 'out1',      at: [0, 80, 118], region: 'Outside the mouth', section: OUTSIDE },
    { id: 'out2',      at: [0, 80, 82],  region: 'Outside the mouth', section: OUTSIDE },
    { id: 'lips',      at: [0, 80, 77],  region: 'Lips',              section: { ellipse: [44, 26] }, tissue: 'oral', opening: true },
    { id: 'mouth',     at: [0, 80, 55],  region: 'Oral cavity',       section: { outline: MOUTH },      tissue: 'oral' },
    { id: 'mouthBack', at: [0, 79, 30],  region: 'Oral cavity',       section: { outline: MOUTH_BACK }, tissue: 'oral' },
    { id: 'uvula',     at: [0, 75, 8],   region: 'Soft palate & uvula', section: { outline: UVULA },    tissue: 'oral' },
    { id: 'oro1',      at: [0, 66, -8],  region: 'Oropharynx',        section: { ellipse: [36, 24] },    tissue: 'mucosa' },
    { id: 'oro2',      at: [0, 52, -14], region: 'Oropharynx',        section: { ellipse: [40, 26, 1] }, tissue: 'mucosa' },
  ];

  // Right nostril. (Left nostril = mirror image, made in build().)
  // Nostril to choana ~ 8 cm; nasal floor ~ 9 mm below the centre line.
  const ADULT_NASAL = [
    { id: 'out1',      at: [8, 100, 128], region: 'Outside the nose', section: OUTSIDE, nose: true },
    { id: 'out2',      at: [8, 100, 92],  region: 'Outside the nose', section: OUTSIDE, nose: true },
    { id: 'nostril',   at: [8, 100, 87],  region: 'Nostril',          section: { ellipse: [11, 15] },    tissue: 'nasal', opening: true, nose: true },
    { id: 'vestibule', at: [8, 100, 78],  region: 'Nasal vestibule',  section: { ellipse: [12, 17, 1] }, tissue: 'nasal', nose: true },
    { id: 'nasalAnt',  at: [8, 99, 64],   region: 'Nasal cavity — inferior turbinate', section: { outline: NASAL_ANT }, tissue: 'nasal', nose: true },
    { id: 'nasalMid',  at: [7.5, 99, 46], region: 'Nasal cavity — inferior & middle turbinates', section: { outline: NASAL }, tissue: 'nasal', nose: true },
    { id: 'nasalMid2', at: [7, 98, 28],   region: 'Nasal cavity — inferior & middle turbinates', section: { outline: NASAL }, tissue: 'nasal', nose: true },
    { id: 'nasalPost', at: [5, 97, 14],   region: 'Nasal cavity — turbinate tails', section: { outline: NASAL_POST }, tissue: 'nasal', nose: true },
    { id: 'choana',    at: [3, 95, 4],    region: 'Choana',           section: { ellipse: [16, 24, -3] }, tissue: 'nasal', nose: true },
    { id: 'naso1',     at: [0, 88, -10],  region: 'Nasopharynx',      section: { ellipse: [28, 20] },    tissue: 'mucosa' },
    { id: 'naso2',     at: [0, 74, -21],  region: 'Nasopharynx',      section: { ellipse: [32, 20] },    tissue: 'mucosa' },
    { id: 'oroN',      at: [0, 56, -19],  region: 'Oropharynx',       section: { ellipse: [38, 24, 3] }, tissue: 'mucosa' },
  ];

  // Shared lower airway (both routes join at the oropharynx).
  const TRACHEA = { dShape: [19, 18, -7] }; // ~19 mm wide, flat posterior wall
  const ADULT_LOWER = [
    { id: 'epi',        at: [0, 35, -11],   region: 'Epiglottis',          section: { ellipse: [40, 30, 2] },  tissue: 'mucosa' },
    { id: 'inlet',      at: [0, 22, -7],    region: 'Laryngeal inlet',     section: { ellipse: [32, 28, 2] },  tissue: 'mucosa' },
    { id: 'vest',       at: [0, 12, -3],    region: 'Laryngeal vestibule', section: { outline: VESTIBULE },    tissue: 'mucosa' },
    { id: 'falseCords', at: [0, 5, -1],     region: 'False vocal cords',   section: { outline: FALSE_CORDS },  tissue: 'mucosa' },
    { id: 'cords',      at: [0, 2.5, -0.5], region: 'Vocal cords',         section: { outline: VENTRICLE },    tissue: 'cord' },
    { id: 'glottis',    at: [0, 0, 0],      region: 'Vocal cords',         section: { outline: GLOTTIS },      tissue: 'mucosa' },
    { id: 'sub1',       at: [0, -4, -0.8],  region: 'Subglottis',          section: { ellipse: [13, 15, -0.5] }, tissue: 'mucosa' },
    { id: 'sub2',       at: [0, -12, -2.5], region: 'Subglottis',          section: { ellipse: [15, 16] },     tissue: 'trachea' },
    { id: 'tr1',        at: [0, -40, -8],   region: 'Trachea',             section: TRACHEA,                   tissue: 'trachea' },
    { id: 'tr2',        at: [0, -85, -18],  region: 'Trachea',             section: TRACHEA,                   tissue: 'trachea' },
    // The trachea centre line ends here; the bronchi split off below, and the carina
    // ridge itself forms ~8 mm further down where their inner walls meet.
    { id: 'car1',       at: [0, -103, -22], region: 'Carina',              section: TRACHEA,                   tissue: 'trachea' },
    { id: 'car2',       at: [0, -118, -25.5], region: 'Carina',            section: TRACHEA,                   tissue: 'trachea' },
  ];

  const ADULT = {
    label: 'Adult',
    k: 1,                 // size factor used by scenarios.js (adult = 1)
    upper: { oral: ADULT_ORAL, nasal: ADULT_NASAL },
    lower: ADULT_LOWER,
    // Epiglottis: a curved leaf attached to the front of the larynx, tip pointing up.
    // spine = its midline from base (petiole) to tip; the edges curl posteriorly.
    epiglottis: {
      spine: [[0, 12, 6], [0, 22, 2.5], [0, 32, -0.5], [0, 38, 0.5]],
      baseHalfWidth: 4,   // mm
      maxHalfWidth: 11,   // mm (widest part, ~3/4 of the way up)
      cup: 4,             // mm the side edges curl back
      thickness: 2,       // mm
      color: 0xe9a898,
    },
    // Main bronchi, starting at the carina (end of the routes above).
    bronchi: [
      { name: 'Right main bronchus', side: 'right', angleDeg: 25, length: 30, diameter: 15 },
      { name: 'Left main bronchus',  side: 'left',  angleDeg: 45, length: 45, diameter: 12.5 },
    ],
    scope: { tipRadius: 2.5, bendingSectionLength: 25, advanceSpeed: 20 }, // 5.0 mm adult scope
  };

  // ===========================================================================
  // CHILD (about 2 years old)
  //   - Everything smaller; larynx HIGHER (C3–4 rather than C5–6), so the mouth and
  //     nose sit closer to the larynx in the head-to-foot direction.
  //   - Relatively large tongue; tonsils and adenoids relatively large.
  //   - Epiglottis long, narrow, floppy and curled (omega-shaped), leaning back over the inlet.
  //   - Narrowest point = the cricoid ring (subglottis), not the cords.
  //   - Trachea short (~5.5 cm) and narrow (~8 mm); bronchial angles more symmetrical.
  //   - 2.8 mm scope.
  // The mouth / nose part is made from the adult one, scaled down (CHILD_UPPER_SCALE).
  // ===========================================================================
  const CHILD_UPPER_SCALE = { x: 0.6, y: 0.5, z: 0.62, section: 0.6 };
  const CHILD_TRACHEA = { dShape: [8.5, 8, -3.2] };
  const CHILD_LOWER = [
    { id: 'epi',        at: [0, 18, -6],    region: 'Epiglottis',          section: { ellipse: [20, 15, 1] },  tissue: 'mucosa' },
    { id: 'inlet',      at: [0, 11, -4],    region: 'Laryngeal inlet',     section: { ellipse: [15, 13, 1] },  tissue: 'mucosa' },
    { id: 'vest',       at: [0, 6.5, -2],   region: 'Laryngeal vestibule', section: { outline: VESTIBULE },    tissue: 'mucosa', size: [0.5, 0.5] },
    { id: 'falseCords', at: [0, 3, -0.6],   region: 'False vocal cords',   section: { outline: FALSE_CORDS },  tissue: 'mucosa', size: [0.5, 0.5] },
    { id: 'cords',      at: [0, 1.3, -0.3], region: 'Vocal cords',         section: { outline: VENTRICLE },    tissue: 'cord',   size: [0.5, 0.5] },
    { id: 'glottis',    at: [0, 0, 0],      region: 'Vocal cords',         section: { outline: GLOTTIS },      tissue: 'mucosa', size: [0.55, 0.5] },
    { id: 'sub1',       at: [0, -3, -0.4],  region: 'Subglottis (cricoid — narrowest point)', section: { ellipse: [6.5, 6.5] }, tissue: 'mucosa' },
    { id: 'sub2',       at: [0, -7, -1.2],  region: 'Subglottis',          section: { ellipse: [7.5, 7.5] },   tissue: 'trachea' },
    { id: 'tr1',        at: [0, -20, -4],   region: 'Trachea',             section: CHILD_TRACHEA,             tissue: 'trachea' },
    { id: 'tr2',        at: [0, -40, -8],   region: 'Trachea',             section: CHILD_TRACHEA,             tissue: 'trachea' },
    { id: 'car1',       at: [0, -50, -10],  region: 'Carina',              section: CHILD_TRACHEA,             tissue: 'trachea' },
    { id: 'car2',       at: [0, -57, -11.5], region: 'Carina',             section: CHILD_TRACHEA,             tissue: 'trachea' },
  ];

  const CHILD = {
    label: 'Child (2 yr)',
    k: 0.55,
    upperScale: CHILD_UPPER_SCALE,
    upper: { oral: ADULT_ORAL, nasal: ADULT_NASAL },
    lower: CHILD_LOWER,
    // Typical (normal) childhood features added on top of the scaled adult shape.
    extras: [
      { id: 'oro1',  bulges: [{ angle: 0, depth: 2, width: 45 }, { angle: 180, depth: 2, width: 45 }] }, // tonsils
      { id: 'oro2',  bulges: [{ angle: 0, depth: 1.5, width: 45 }, { angle: 180, depth: 1.5, width: 45 }] },
      { id: 'mouth', bulges: [{ angle: 90, depth: 1.5, width: 70 }] },     // relatively large tongue
      { id: 'mouthBack', bulges: [{ angle: 90, depth: 1.5, width: 70 }] },
      { id: 'naso1', bulges: [{ angle: 270, depth: 3, width: 60 }], rough: 0.3 }, // adenoid
    ],
    epiglottis: {
      spine: [[0, 6, 3], [0, 11, 1.2], [0, 16, -1], [0, 20, -3]], // leans back over the inlet
      baseHalfWidth: 2,
      maxHalfWidth: 4.5,  // narrow
      cup: 3.5,           // strongly curled ("omega")
      thickness: 1.2,
      color: 0xeaa597,
    },
    bronchi: [
      { name: 'Right main bronchus', side: 'right', angleDeg: 30, length: 15, diameter: 6.5 },
      { name: 'Left main bronchus',  side: 'left',  angleDeg: 40, length: 22, diameter: 5.5 },
    ],
    scope: { tipRadius: 1.4, bendingSectionLength: 15, advanceSpeed: 12 }, // 2.8 mm paediatric scope
  };

  // ===========================================================================
  // LANDMARK LABELS (L key, labels.js). Where each label sits:
  //   at:    station id; angle = direction around the cross-section (degrees, as seen on
  //          screen: 0 = screen right, 90 = screen up, 180 = screen left, 270 = screen down);
  //          r = fraction of the way from the centre to the wall (1 = on the wall).
  //          Nose angles are for the RIGHT nostril (mirrored automatically for the left).
  //   epi:   a point on the epiglottis midline (0 = base … 1 = tip); front: mm in front of it.
  //   carina / bronchus: the end of the trachea / the start of a main bronchus.
  // Same list for adult and child (child sizes come from the stations).
  const LANDMARKS = {
    oral: [
      { name: 'Tongue',                at: 'mouth',     angle: 90,  r: 1 },
      { name: 'Hard palate',           at: 'mouth',     angle: 270, r: 1 },
      { name: 'Uvula',                 at: 'uvula',     angle: 270, r: 1 },
      { name: 'Tongue base',           at: 'oro1',      angle: 90,  r: 1 },
      { name: 'Posterior pharyngeal wall', at: 'oro2',  angle: 270, r: 1 },
    ],
    nasal: [
      { name: 'Septum',                at: 'nasalAnt',  angle: 0,   r: 1 },
      { name: 'Inferior turbinate',    at: 'nasalAnt',  angle: 200, r: 1 },
      { name: 'Floor of nose',         at: 'nasalAnt',  angle: 270, r: 1 },
      { name: 'Middle turbinate',      at: 'nasalMid',  angle: 150, r: 1 },
      { name: 'Choana',                at: 'choana',    angle: 90,  r: 1 },
      { name: 'Posterior pharyngeal wall', at: 'oroN',  angle: 270, r: 1 },
    ],
    lower: [
      { name: 'Epiglottis',            epi: 0.93 },
      { name: 'Vallecula',             epi: 0.3, front: 4 },
      { name: 'Aryepiglottic fold',    at: 'inlet',     angle: 200, r: 1 },
      { name: 'Arytenoids',            at: 'falseCords', angle: 270, r: 1 },
      { name: 'Anterior commissure',   at: 'glottis',   angle: 90,  r: 1 },
      { name: 'Right vocal cord',      at: 'glottis',   angle: 175, r: 1 },
      { name: 'Left vocal cord',       at: 'glottis',   angle: 5,   r: 1 },
      { name: 'Cricoid ring',          at: 'sub2',      angle: 90,  r: 1 },
      { name: 'Tracheal rings',        at: 'tr1',       angle: 90,  r: 1 },
      { name: 'Membranous wall',       at: 'tr1',       angle: 270, r: 1 },
      { name: 'Carina',                carina: true },
      { name: 'Right main bronchus',   bronchus: 'right' },
      { name: 'Left main bronchus',    bronchus: 'left' },
    ],
  };

  // ---- Helpers ----------------------------------------------------------------
  const cloneStation = (st) => ({
    ...st,
    at: [...st.at],
    section: { ...st.section },
    size: st.size ? [...st.size] : undefined,
    bulges: st.bulges ? st.bulges.map((b) => ({ ...b })) : [],
  });

  FOB.Anatomy = {
    ages: { adult: ADULT, child: CHILD },
    routes: { oral: 'Oral', nasal: 'Nasal' },

    // Build one case: { route: 'oral'|'nasal', side: 'right'|'left', age: 'adult'|'child',
    // scenario: id from scenarios.js }. Returns everything airway.js needs.
    build(opts) {
      const base = this.ages[opts.age] || ADULT;
      const route = opts.route === 'nasal' ? 'nasal' : 'oral';
      const side = route === 'nasal' && opts.side === 'left' ? 'left' : 'right';

      // 1. Stations: mouth/nose part (scaled for a child), then the larynx and below.
      let upper = base.upper[route].map(cloneStation);
      if (base.upperScale) {
        const s = base.upperScale;
        upper.forEach((st) => {
          st.at = [st.at[0] * s.x, st.at[1] * s.y, st.at[2] * s.z];
          st.size = st.size ? [st.size[0] * s.section, st.size[1] * s.section] : [s.section, s.section];
        });
      }
      const stations = upper.concat(base.lower.map(cloneStation));

      const c = {
        route, side, age: opts.age === 'child' ? 'child' : 'adult',
        awake: opts.state === 'awake',   // awake patient: breathing cords, cough / gag (awake.js)
        nasal: route === 'nasal',
        k: base.k,
        stations,
        epiglottis: { ...base.epiglottis, spine: base.epiglottis.spine.map((p) => [...p]) },
        bronchi: base.bronchi.map((b) => ({ ...b })),
        scope: { ...base.scope },
        fluid: null,        // 'blood' / 'secretions' (scenarios.js)
        // Difficulty (R3): 'real' = as hard as real life (varies a little each run), 'learn' = milder.
        level: opts.level === 'learn' ? 'learn' : 'real',
        glyco: opts.glyco === 'yes',   // R3b: glycopyrrolate given before (thick secretions case)
        vaso: opts.vaso === 'yes',     // R3b batch 4: nasal vasoconstrictor given before (nasal cases)
        carry: opts.carry || null,     // R3b batch 4: what stays the same when switching to the other nostril
        rand: (a, b) => a + Math.random() * (b - a),
        // Physiology for the monitor (monitor.js). Scenarios change these. ASSUMPTIONS — see CLAUDE.md.
        physio: {
          safeApnoea: opts.age === 'child' ? 150 : 360, // s from the start (asleep, pre-oxygenated) to SpO2 ~90 %
          maskable: 1,        // how well mask ventilation re-oxygenates (1 = fully, 0 = not at all)
          obstruction: 0,     // awake: how blocked the airway is at rest (0 … 1)
          swellOnContact: 0,  // awake: extra obstruction per wall hit in the swollen area
          cork: null,         // { regions: [...region starts], add } — the scope itself fills a tight lumen
          spasm: false,       // awake: laryngospasm when unnumbed cords / larynx are touched
          stress: 0,          // awake: anxiety — head movements, faster heart rate (0 … 1)
          hrBase: opts.state === 'awake' ? 88 : 72,
        },
        tube: null,           // railroading step after the carina (tubestep.js), set by a scenario
        get(id) { return this.stations.find((st) => st.id === id) || null; },
      };
      c.minLumen = c.scope.tipRadius + 0.25; // swellings never close the airway completely

      // 2. Normal childhood features.
      for (const ex of base.extras || []) {
        const st = c.get(ex.id);
        if (!st) continue;
        st.bulges.push(...ex.bulges.map((b) => ({ ...b })));
        if (ex.rough) st.rough = (st.rough || 0) + ex.rough;
      }

      // 3. The chosen difficult-airway scenario.
      const scen = FOB.Scenarios.get(opts.scenario);
      scen.apply(c, FOB.Scenarios.tools(c));
      c.scenario = scen;
      // R4a: the airway preparation chosen before an awake case (prep.js) — numbness, dose, sedation, nose.
      c.prep = null;
      if (c.awake && opts.prep && FOB.Prep) FOB.Prep.apply(c, opts.prep);

      // 4. Left nostril = mirror image of the right one (nose stations only).
      if (side === 'left') {
        c.stations.forEach((st) => {
          if (!st.nose) return;
          st.at[0] = -st.at[0];
          st.mirror = true;
          st.bulges.forEach((b) => { b.angle = 180 - b.angle; });
        });
      }

      // 5. Landmark labels for this route (nose angles mirrored for the left nostril).
      c.landmarks = LANDMARKS[route].concat(LANDMARKS.lower).map((l) => ({ ...l }));
      if (side === 'left') {
        c.landmarks.forEach((l) => {
          const st = l.at && c.get(l.at);
          if (st && st.nose) l.angle = 180 - l.angle;
        });
      }

      c.routeLabel = route === 'nasal' ? `Nasal (${side})` : 'Oral';
      c.ageLabel = base.label;
      c.label = `${c.routeLabel} · ${base.label}${c.awake ? ' · Awake' : ''} · ${scen.name}`;
      return c;
    },
  };
})();
