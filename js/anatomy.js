// anatomy.js — THE ANATOMY DATA. This is the file to edit to correct anatomy.
// Every number here is an ASSUMPTION for the clinician to check (also listed in CLAUDE.md).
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
//   In the mouth and nose, screen-up = toward the chin (tongue / nasal floor at top).
//
// ---- How a route is described -----------------------------------------------
//   A list of stations along the centre line. Each station has:
//     at:      [x, y, z] position of the centre line
//     region:  name shown on screen while the scope tip is between this station and the next
//     section: the lumen outline there (see shapes.js for a / b meaning):
//                { ellipse: [width, height, shiftUp] }
//                { dShape:  [width, height, flatAt] }   (flat posterior wall)
//                { outline: [...points] }               (custom shape)
//     tissue:  colour scheme of the wall from this station to the next
//     opening: true for the lips / nostril (the face is drawn there)

window.FOB = window.FOB || {};

(function () {
  const M = (half) => FOB.Shapes.mirror(half); // symmetric outline from its right half

  // ---- Custom outlines ([a, b]: a = screen right, b = screen up) -----------

  // Oral cavity: tongue bulging in from the top of the screen, palate dome below.
  const MOUTH = () => M([[0, 5], [8, 6.5], [15, 9], [19, 4], [19, -3], [14, -9], [7, -11.5], [0, -12]]);
  const MOUTH_BACK = () => M([[0, 6], [7, 7], [13, 9], [17, 4], [17, -3], [12, -8.5], [6, -10.5], [0, -11]]);
  // Back of the mouth: uvula hanging in from the palate side (bottom of screen).
  const UVULA = () => M([[0, 7], [10, 9], [16, 4], [16, -6], [9, -11], [6, -10], [3.5, -6], [0, -5]]);

  // Right nasal cavity. Screen right = septum (flat), screen left = lateral wall with
  // inferior and middle turbinates; screen up = nasal floor.
  const NASAL = () => [[4.5, 6], [2, 7.5], [-3, 7.5], [-6, 5], [-6, 2], [-3, 0], [-3, -2.5],
                       [-5, -6], [-5.5, -8], [-3, -11], [-1.5, -15], [1.5, -17], [4.5, -15]];

  // Larynx, from above down. Screen up = anterior. The two bumps at the bottom are
  // the arytenoids with the interarytenoid notch between them.
  const VESTIBULE   = () => M([[0, 10], [6, 8], [9, 2], [9, -5], [7, -10], [4, -7], [0, -10]]);
  const FALSE_CORDS = () => M([[0, 9], [4, 7], [6, 2], [6, -4], [6, -8.5], [3.5, -6.5], [0, -9]]);
  const VENTRICLE   = () => M([[0, 9], [5, 6], [8, 1], [8, -4], [6, -8.5], [3.5, -6.5], [0, -9]]);
  // Glottis (quiet breathing, cords abducted): anterior commissure at top, vocal
  // processes / posterior glottis at the bottom.
  const GLOTTIS     = () => M([[0, 9], [2, 5], [4, 0], [5, -5], [4, -8], [0, -8.5]]);

  // ---- Shared lower airway (both routes join at the oropharynx) ------------
  const TRACHEA = { dShape: [19, 18, -7] }; // ~19 mm wide, flat posterior wall
  const LOWER = [
    { at: [0, 35, -11],   region: 'Epiglottis',          section: { ellipse: [40, 30, 2] },  tissue: 'mucosa' },
    { at: [0, 22, -7],    region: 'Laryngeal inlet',     section: { ellipse: [32, 28, 2] },  tissue: 'mucosa' },
    { at: [0, 12, -3],    region: 'Laryngeal vestibule', section: { outline: VESTIBULE },    tissue: 'mucosa' },
    { at: [0, 5, -1],     region: 'False vocal cords',   section: { outline: FALSE_CORDS },  tissue: 'mucosa' },
    { at: [0, 2.5, -0.5], region: 'Vocal cords',         section: { outline: VENTRICLE },    tissue: 'cord' },
    { at: [0, 0, 0],      region: 'Vocal cords',         section: { outline: GLOTTIS },      tissue: 'mucosa' },
    { at: [0, -4, -0.8],  region: 'Subglottis',          section: { ellipse: [13, 15, -0.5] }, tissue: 'mucosa' },
    { at: [0, -12, -2.5], region: 'Subglottis',          section: { ellipse: [15, 16] },     tissue: 'trachea' },
    { at: [0, -40, -8],   region: 'Trachea',             section: TRACHEA,                   tissue: 'trachea' },
    { at: [0, -85, -18],  region: 'Trachea',             section: TRACHEA,                   tissue: 'trachea' },
    // The trachea centre line ends here; the bronchi split off below, and the carina
    // ridge itself forms ~8 mm further down where their inner walls meet.
    { at: [0, -103, -22], region: 'Carina',              section: TRACHEA,                   tissue: 'trachea' },
    { at: [0, -118, -25.5], region: 'Carina',            section: TRACHEA,                   tissue: 'trachea' },
  ];

  const OUTSIDE = { ellipse: [90, 90] }; // open air in front of the face (not drawn)

  FOB.Anatomy = {
    routes: {
      oral: {
        label: 'Oral',
        stations: [
          { at: [0, 80, 118], region: 'Outside the mouth', section: OUTSIDE },
          { at: [0, 80, 82],  region: 'Outside the mouth', section: OUTSIDE },
          { at: [0, 80, 77],  region: 'Lips',              section: { ellipse: [44, 26] }, tissue: 'oral', opening: true },
          { at: [0, 80, 55],  region: 'Oral cavity',       section: { outline: MOUTH },      tissue: 'oral' },
          { at: [0, 79, 30],  region: 'Oral cavity',       section: { outline: MOUTH_BACK }, tissue: 'oral' },
          { at: [0, 75, 8],   region: 'Soft palate & uvula', section: { outline: UVULA },    tissue: 'oral' },
          { at: [0, 66, -8],  region: 'Oropharynx',        section: { ellipse: [36, 24] },    tissue: 'mucosa' },
          { at: [0, 52, -14], region: 'Oropharynx',        section: { ellipse: [40, 26, 1] }, tissue: 'mucosa' },
          ...LOWER,
        ],
      },
      nasal: {
        label: 'Nasal (right nostril)',
        stations: [
          { at: [8, 100, 128], region: 'Outside the nose', section: OUTSIDE },
          { at: [8, 100, 92],  region: 'Outside the nose', section: OUTSIDE },
          { at: [8, 100, 87],  region: 'Nostril',          section: { ellipse: [11, 15] },    tissue: 'nasal', opening: true },
          { at: [8, 100, 75],  region: 'Nasal vestibule',  section: { ellipse: [12, 17, 1] }, tissue: 'nasal' },
          { at: [7, 99, 50],   region: 'Nasal cavity',     section: { outline: NASAL },       tissue: 'nasal' },
          { at: [6, 98, 25],   region: 'Nasal cavity',     section: { outline: NASAL },       tissue: 'nasal' },
          { at: [3, 96, 8],    region: 'Choana',           section: { ellipse: [15, 22, -2] }, tissue: 'nasal' },
          { at: [0, 88, -10],  region: 'Nasopharynx',      section: { ellipse: [28, 20] },    tissue: 'mucosa' },
          { at: [0, 74, -21],  region: 'Nasopharynx',      section: { ellipse: [32, 20] },    tissue: 'mucosa' },
          { at: [0, 56, -19],  region: 'Oropharynx',       section: { ellipse: [38, 24, 3] }, tissue: 'mucosa' },
          ...LOWER,
        ],
      },
    },

    // Epiglottis: a curved leaf attached to the front of the larynx, tip pointing up.
    // spine = its midline from base (petiole) to tip; the edges curl posteriorly.
    epiglottis: {
      spine: [[0, 12, 6], [0, 22, 2.5], [0, 32, -0.5], [0, 38, 0.5]],
      baseHalfWidth: 4,   // mm
      maxHalfWidth: 11,   // mm (widest part, ~3/4 of the way up)
      cup: 4,             // mm the side edges curl back
    },

    // Main bronchi, starting at the carina (end of the routes above).
    bronchi: [
      { name: 'Right main bronchus', side: 'right', angleDeg: 25, length: 30, diameter: 15 },
      { name: 'Left main bronchus',  side: 'left',  angleDeg: 45, length: 45, diameter: 12.5 },
    ],
  };
})();
