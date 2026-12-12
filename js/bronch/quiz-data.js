// quiz-data.js (bronchoscopy navigation, 8g-3, 2026-12-12) — the quiz of bronch.html (shown by js/quiz.js on bronch-quiz.html).
// Original scenario questions written for this simulator. The user (an anaesthesiologist) checks each one — edit freely.
// answer = index (0-based) of the correct option as written below; options are shuffled on screen.

window.BR = window.BR || {};

BR.QUIZ = {
  id: 'bronch',
  title: 'Bronchoscopy navigation quiz',
  questions: [
    // ---------------- Orientation ----------------
    {
      topic: 'Orientation',
      q: 'The scope is in the trachea of a supine patient. You have rotated it and lost track of which way is which. What on the tracheal wall tells you where POSTERIOR is?',
      options: ['The flat, soft membranous wall without cartilage rings', 'The most vascular part of the wall', 'The direction the secretions pool', 'The widest part of the lumen'],
      answer: 0,
      explain: 'The cartilage rings are C-shaped and open at the back; the posterior wall is the membranous trachealis. Secretions pool posteriorly in a supine patient too, but they move — the membranous wall does not.',
    },
    {
      topic: 'Orientation',
      q: 'Scope neutral, rotation 0°, operator at the head of the bed. On the screen, where is the right main bronchus at the carina?',
      options: ['On the left of the screen', 'On the right of the screen', 'At the top', 'At the bottom'],
      answer: 0,
      explain: 'Looking down from the head, the patient\'s right is on your left — the same as looking down a laryngoscope. (Standing face-to-face for an awake intubation flips this.)',
    },
    {
      topic: 'Orientation',
      q: 'You rotate the scope 90° clockwise to enter a bronchus. Where is anterior now on the screen?',
      options: ['On the right side of the screen', 'On the left side of the screen', 'Still at the top', 'At the bottom'],
      answer: 0,
      explain: 'Rotating the scope clockwise turns the picture clockwise with it: what was at 12 o\'clock (anterior) moves to 3 o\'clock. Name the openings only after working out the rotation.',
    },
    // ---------------- Anatomy ----------------
    {
      topic: 'Anatomy',
      q: 'Shortly after entering the right main bronchus you see an opening on its LATERAL wall leading to THREE segmental openings. Which lobe?',
      options: ['Right upper lobe', 'Right middle lobe', 'Right lower lobe', 'Lingula'],
      answer: 0,
      explain: 'The right upper lobe bronchus arises from the lateral wall of the right main bronchus about 1.5–2.5 cm below the carina and divides into apical, posterior and anterior segments.',
    },
    {
      topic: 'Anatomy',
      q: 'At the end of the bronchus intermedius there is an opening ANTERIORLY and, almost opposite it, one POSTERIORLY. What are they?',
      options: ['Anterior: middle lobe; posterior: superior segment of the lower lobe (RB6)', 'Anterior: RB6; posterior: middle lobe',
        'Anterior: right upper lobe; posterior: basal trunk', 'Both are basal segments'],
      answer: 0,
      explain: 'The middle lobe arises from the front of the bronchus intermedius; RB6 from the back of the lower lobe bronchus at about the same level. Mixing them up is a classic navigation error.',
    },
    {
      topic: 'Anatomy',
      q: 'How many segmental bronchi does the LEFT lung usually have, and why fewer than the right?',
      options: ['8 — apical + posterior (LB1+2) and medial + anterior basal (LB7+8) share bronchi', '10 — the same as the right',
        '9 — there is no lingula', '7 — there is no superior segment on the left'],
      answer: 0,
      explain: 'Right: 10 segments (3 upper, 2 middle, 5 lower). Left: 8 named bronchi — the upper division gives LB1+2 and LB3, the lingula LB4 and LB5, the lower lobe LB6, LB7+8, LB9, LB10.',
    },
    {
      topic: 'Anatomy',
      q: 'What is the left-sided counterpart of the right middle lobe?',
      options: ['The lingula', 'The left upper division', 'The superior segment of the left lower lobe', 'The anteromedial basal segment'],
      answer: 0,
      explain: 'The lingula (superior and inferior lingular segments) arises from the left upper lobe bronchus and occupies the same front, lower position as the middle lobe.',
    },
    {
      topic: 'Anatomy',
      q: 'Why does an endotracheal tube pushed too deep, or an inhaled peanut, usually end up on the RIGHT?',
      options: ['The right main bronchus is wider, shorter and more in line with the trachea', 'The right lung is bigger, so it pulls air harder',
        'The left main bronchus is closed by the aortic arch', 'The carina points to the left'],
      answer: 0,
      explain: 'The right main bronchus leaves the trachea at a smaller angle (about 25° vs 45°) and is wider, so things travelling straight down go right.',
    },
    {
      topic: 'Anatomy',
      q: 'A patient aspirated while lying flat on their back. Which segments are most at risk?',
      options: ['The superior segments of the lower lobes (RB6/LB6) and the posterior segment of the upper lobe', 'The anterior segments of the upper lobes',
        'The lingula and middle lobe', 'The medial basal segments'],
      answer: 0,
      explain: 'Supine, the dependent bronchi point backward: the superior lower-lobe segments and the posterior upper-lobe segments. Aspiration while upright goes to the basal segments, more often on the right.',
    },
    {
      topic: 'Anatomy',
      q: 'You enter a bronchus that divides into FOUR openings near each other. Where are you most likely to be?',
      options: ['The right basal trunk (RB7–RB10)', 'The right upper lobe bronchus', 'The left upper division', 'The lingula'],
      answer: 0,
      explain: 'Four = right basal trunk (medial, anterior, lateral, posterior basal). On the left the basal trunk has three (LB7+8, LB9, LB10). Three openings high up on the right = upper lobe.',
    },
    // ---------------- The ventilated patient ----------------
    {
      topic: 'Ventilated patient',
      q: 'A 5.5 mm scope is to pass through a 7.0 mm tracheal tube in a ventilated patient. What is the main problem?',
      options: ['The scope takes up most of the tube: high resistance, poor ventilation and intrinsic PEEP', 'The scope will not reach the segments',
        'The view will be worse', 'There is no problem; the scope always fits'],
      answer: 0,
      explain: 'A useful rule: the tube\'s inner diameter at least 2 mm larger than the scope, or the scope filling no more than about half the cross-section. Otherwise expiration is slow (air trapping) and tidal volumes fall.',
    },
    {
      topic: 'Ventilated patient',
      q: 'During bronchoscopy in volume control, the peak pressure alarm keeps sounding and the exhaled tidal volume is half the set value. Most likely reason?',
      options: ['The scope narrows the tube, raising resistance; the pressure limit cuts the breaths short', 'A pneumothorax every time',
        'The patient is breathing against the ventilator', 'A leak at the cuff'],
      answer: 0,
      explain: 'Expected with a scope in the tube. Adjust the pressure limit carefully for the procedure, watch the exhaled volume and CO₂, and allow a longer expiratory time. Persistent change after withdrawing the scope needs another explanation.',
    },
    {
      topic: 'Ventilated patient',
      q: 'Why is FiO₂ raised to 1.0 before bronchoscopy in a ventilated patient?',
      options: ['Ventilation, PEEP and tidal volume are all reduced during the procedure — oxygen reserve buys time', 'Oxygen improves the view',
        'It prevents bleeding', 'It is needed for the scope light'],
      answer: 0,
      explain: 'The scope, suction and saline all impair gas exchange. A high FiO₂ before and during the procedure delays desaturation.',
    },
    {
      topic: 'Ventilated patient',
      q: 'Thick secretions: you hold suction continuously for 20 seconds. SpO₂ falls from 95 % to 84 %. What happened?',
      options: ['Suction removed tidal volume and PEEP, causing alveolar collapse — use short bursts', 'The scope is in the oesophagus',
        'The patient had a pulmonary embolus', 'The sedation wore off'],
      answer: 0,
      explain: 'Suction through the scope removes gas from the lungs as well as secretions. Use bursts of a few seconds, let the patient recover in between, and recruit the lung afterwards if needed.',
    },
    // ---------------- BAL ----------------
    {
      topic: 'BAL',
      q: 'You are about to perform a BAL for suspected ventilator-associated pneumonia. Why avoid suction on the way to the segment?',
      options: ['It carries upper-airway secretions into the channel and contaminates the sample', 'It damages the scope',
        'It makes wedging impossible', 'It is not possible to suction through a scope'],
      answer: 0,
      explain: 'The sample comes through the same channel. Suction (and plenty of lidocaine, which may inhibit bacterial growth) before the lavage reduces its value.',
    },
    {
      topic: 'BAL',
      q: 'What does "wedging" the scope mean during a BAL?',
      options: ['Advancing until the tip closes off a segmental or subsegmental bronchus', 'Flexing the tip hard against the wall',
        'Inflating a balloon on the scope', 'Holding the scope at the carina'],
      answer: 0,
      explain: 'The wedged tip seals the segment so the saline reaches the alveoli of that segment and can be recovered from it.',
    },
    {
      topic: 'BAL',
      q: 'You instil four aliquots of 20 mL and recover 12 mL in total. What most likely went wrong?',
      options: ['The scope was not wedged, or the suction was too strong and collapsed the airway', 'Too little saline was used',
        'The patient absorbed the saline normally — 15 % is expected', 'The first aliquot should have been larger'],
      answer: 0,
      explain: 'A return of at least about 30 % is usually considered adequate. Poor returns come from a lost wedge, strong suction collapsing the bronchus, or emphysematous lungs.',
    },
    {
      topic: 'BAL',
      q: 'Diffuse bilateral infiltrates in a supine ventilated patient. Which area is commonly chosen for the lavage because the return is good?',
      options: ['The middle lobe or the lingula', 'The superior segment of a lower lobe', 'The apical segment of an upper lobe', 'The trachea'],
      answer: 0,
      explain: 'Middle lobe and lingula bronchi point forward (non-dependent in a supine patient), so the saline flows back into the scope easily.',
    },
    // ---------------- Plugs ----------------
    {
      topic: 'Mucus plug',
      q: 'Sudden desaturation, higher airway pressure, quiet left base; the X-ray shows a triangular opacity behind the heart with the left hemidiaphragm outline lost. Where is the plug most likely?',
      options: ['Left lower lobe bronchus', 'Right middle lobe bronchus', 'Left upper lobe bronchus', 'Right main bronchus'],
      answer: 0,
      explain: 'The "sail sign" behind the heart with loss of the left hemidiaphragm is left lower lobe collapse.',
    },
    {
      topic: 'Mucus plug',
      q: 'A thick plug will not come away with suction. Next step?',
      options: ['Flush 5–10 mL saline through the channel onto it, then suction again', 'Push it deeper with the scope',
        'Hold suction continuously until it moves', 'Withdraw and give up'],
      answer: 0,
      explain: 'Saline loosens and dilutes thick mucus. Pushing a plug deeper just moves the collapse further out; continuous suction derecruits the lungs.',
    },
    {
      topic: 'Mucus plug',
      q: 'A patient desaturates acutely with high airway pressures. Before reaching for the bronchoscope, what should you check first?',
      options: ['The tube itself: blocked, kinked or displaced — pass a suction catheter', 'The blood sugar', 'The chest drain bottle', 'The nasogastric tube position'],
      answer: 0,
      explain: 'A blocked or displaced tube is common, quick to check and immediately life-threatening. A suction catheter that will not pass means the tube is blocked.',
    },
    // ---------------- When lost ----------------
    {
      topic: 'Navigation',
      q: 'Deep in the left lung you no longer know which segment you are in. Best move?',
      options: ['Withdraw to the last carina you recognise (the main carina if needed) and start again', 'Keep advancing until something looks familiar',
        'Rotate the scope until the view makes sense', 'Turn on suction to clear the view'],
      answer: 0,
      explain: 'Systematic navigation is built from known landmarks. Advancing while lost risks wedging, injury and wasted time.',
    },
    {
      topic: 'Navigation',
      q: 'Why does the left main bronchus seem "endless" compared with the right?',
      options: ['It is about twice as long (about 4.5–5 cm vs 2 cm) before the upper lobe arises', 'It is narrower so the view is magnified',
        'The scope moves slower on the left', 'It has more cartilage rings visible'],
      answer: 0,
      explain: 'The left main bronchus passes under the aortic arch before dividing; the right upper lobe arises only 1.5–2.5 cm below the carina.',
    },
  ],
};
