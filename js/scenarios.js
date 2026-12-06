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
      id: 'angioedema', name: 'Angioedema', group: 'Swelling',
      desc: 'Allergic or ACE-inhibitor angioedema. Tongue, uvula, epiglottis, aryepiglottic folds '
          + 'and arytenoids are swollen, pale and glassy. Very little room — stay in the midline, go slowly.',
      apply(c, T) {
        T.size(['mouth', 'mouthBack'], 0.85, 0.6);
        T.bulge(['mouth', 'mouthBack'], TONGUE, 4, 70);
        T.size(['uvula'], 0.8, 0.7);
        T.bulge(['uvula'], PALATE, 3, 50);
        T.size(['oro1', 'oro2', 'oroN', 'naso2'], 0.7, 0.7);
        T.size(['epi', 'inlet'], 0.6, 0.55);
        T.size(['vest', 'falseCords'], 0.6, 0.65);
        T.bulge(['vest', 'falseCords', 'cords'], POST, 2.5, 60);       // swollen arytenoids
        T.size(['cords', 'glottis'], 0.6, 0.75);
        const swollen = T.range(c.nasal ? 'naso1' : 'mouth', 'sub1');
        T.tint(swollen, PALE_EDEMA, 0.45);
        T.lesion(swollen, PALE_EDEMA);
        Object.assign(c.epiglottis, { thickness: 6 * c.k, maxHalfWidth: c.epiglottis.maxHalfWidth * 1.3,
                                      cup: c.epiglottis.cup * 0.5, color: 0xf0bdb2 });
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
      },
    },
    {
      id: 'goiter', name: 'Goitre — tracheal deviation', group: 'Distorted anatomy', ages: ['adult'],
      desc: 'A large thyroid goitre pushes the trachea to the LEFT and squeezes it from the right into '
          + 'a narrow slit below the cords. The larynx itself is normal.',
      apply(c, T) {
        T.move(['sub2'], -3, 0, 0);
        T.move(['tr1'], -10, 0, 0);
        T.move(['tr2'], -6, 0, 0);
        T.size(['tr1'], 0.5, 1);
        T.size(['tr2'], 0.75, 1);
        T.region(['sub2', 'tr1', 'tr2'], 'Trachea (compressed by goitre)');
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
        range: (first, last) => {
          const ids = c.stations.map((st) => st.id);
          const i = ids.indexOf(first), j = ids.indexOf(last);
          return i < 0 || j < 0 ? [] : ids.slice(i, j + 1);
        },
      };
    },
  };
})();
