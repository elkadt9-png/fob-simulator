// quiz-data.js (DLT, 8c-3) — the double-lumen tube quiz (shown by js/quiz.js on dlt-quiz.html).
//
// Original questions written for this simulator (not copied from any question bank).
// dlt-quiz.html adds the "Double-lumen tubes" questions of the main quiz (js/quiz-data.js) to these.
// The user (an anaesthesiologist) checks each one for accuracy — edit freely.
// answer = index (0-based) of the correct option as written below; options are shuffled on screen.

window.DLT = window.DLT || {};

DLT.QUIZ = {
  id: 'dlt',
  title: 'Double-lumen tube &amp; one-lung ventilation quiz',
  questions: [
    // ---------------- Indications and choice ----------------
    {
      topic: 'Indications',
      q: 'Which of these is an ABSOLUTE reason to separate the lungs?',
      options: ['Massive bleeding from one lung, to keep blood out of the other', 'A right upper lobectomy in a fit patient',
        'Thoracic spine surgery through the chest', 'An oesophagectomy through a right thoracotomy'],
      answer: 0,
      explain: 'Protecting the good lung from blood or pus is absolute. Lobectomy, spine and oesophageal surgery need separation for the surgeon\'s view (relative) — a blocker can also do the job there.',
    },
    {
      topic: 'Indications',
      q: 'Why is a LEFT double-lumen tube used for most operations, even many on the left lung?',
      options: ['The right upper lobe bronchus comes off only 1.5–2.5 cm below the carina, so a right tube easily blocks it',
        'The left main bronchus is wider than the right', 'The left bronchus is straighter, so the tube enters it by itself',
        'Right-sided tubes are no longer made'],
      answer: 0,
      explain: 'The left main bronchus is about 4.5–5 cm long before it splits, giving a big safety margin. A right DLT must line its side slot up with the early right upper lobe opening, and it slips out of line easily.',
    },
    {
      topic: 'Indications',
      q: 'When is a RIGHT-sided double-lumen tube the better choice?',
      options: ['A tumour inside the left main bronchus, or a left pneumonectomy', 'Any right-sided thoracotomy',
        'A short, slim woman', 'Massive haemoptysis from the right lung'],
      answer: 0,
      explain: 'Choose a right DLT when the left main bronchus cannot or should not take a tube: a lesion there, compression from outside, left pneumonectomy or sleeve resection, left lung transplant.',
    },
    {
      topic: 'Indications',
      q: 'A patient with a known very difficult airway needs one-lung ventilation for a VATS. A sensible plan is:',
      options: ['Secure the airway with a single-lumen tube (awake fibreoptic if needed), then place a bronchial blocker',
        'Blind DLT placement with a bougie after induction', 'A size larger DLT, so it is easier to see the cords',
        'Avoid lung separation; ask the surgeon to retract harder'],
      answer: 0,
      explain: 'A DLT is long, stiff and wide — the worst tube for a difficult airway. Get a single-lumen tube in safely first; a blocker through it separates the lungs.',
    },
    {
      topic: 'Indications',
      q: 'A patient with a tracheostomy needs one-lung ventilation. The usual choice is:',
      options: ['A bronchial blocker through the tracheostomy tube (or a specially shortened tube)', 'A standard left DLT through the stoma',
        'A standard left DLT through the mouth, with the stoma covered', 'No lung separation is possible'],
      answer: 0,
      explain: 'A standard DLT is far too long from the stoma to the carina: the tracheal cuff would sit outside. A blocker through the tracheostomy tube is simplest.',
    },
    // ---------------- Size and depth ----------------
    {
      topic: 'Size and depth',
      q: 'A woman, 152 cm. The CT shows a left main bronchus 10.5 mm wide. Which left DLT fits best?',
      options: ['35 Fr (bronchial limb about 9.5 mm)', '37 Fr, because it is the usual size for women', '39 Fr, a bigger tube seals better', '41 Fr'],
      answer: 0,
      explain: 'The limb should be about 1–2 mm narrower than the bronchus. A tube too big stops early with its cuff over the carina, and forcing it can tear the bronchus.',
    },
    {
      topic: 'Size and depth',
      q: 'The usual starting depth at the teeth for a left DLT in a 180 cm man is about:',
      options: ['30 cm (12 + height/10)', '24 cm, like a single-lumen tube', '34 cm', '27 cm'],
      answer: 0,
      explain: '12 + 180/10 = 30 cm. Only a starting point: real people differ by about ±1 cm, which is the whole safety margin in a short left main bronchus. The scope sets the final depth.',
    },
    // ---------------- Reading the scope ----------------
    {
      topic: 'Reading the scope',
      q: 'From the TRACHEAL lumen you see the blue cuff bulging up over the carina. The depth formula fits and the cuff holds 3.5 mL. What is it?',
      options: ['A herniated (over-filled) cuff: let air out until the bulge goes but the seal stays', 'Normal for a left DLT',
        'Too deep: advance', 'Wrong side: withdraw above the carina'],
      answer: 0,
      explain: 'Too much air squeezes the cuff up and out of the bronchus; it can block the right main bronchus. 1–2 mL is usually enough. If it still bulges at a small volume, the tube is too shallow instead.',
    },
    {
      topic: 'Reading the scope',
      q: 'Through the BRONCHIAL lumen you see the carina ahead of you, with two openings. Where is the tube?',
      options: ['Still in the trachea — no lung separation at all', 'Perfectly placed', 'In the left main bronchus, too deep', 'In the right main bronchus'],
      answer: 0,
      explain: 'The bronchial lumen should look at the lobar split of the left lung, not the main carina. Seeing the carina means both lumens open into the trachea. Railroad over the scope into the left main bronchus.',
    },
    {
      topic: 'Reading the scope',
      q: 'From the TRACHEAL lumen, the blue cuff disappears into the bronchus on the LEFT of the picture, and the bronchus on the right of the picture is empty. Where is the tube?',
      options: ['In the RIGHT main bronchus (the patient\'s right is on the left of the picture)', 'In the left main bronchus — correct', 'Too shallow', 'In the oesophagus'],
      answer: 0,
      explain: 'With the front of the patient at the top of the picture, the patient\'s right is on the left. Withdraw above the carina, steer the scope into the left main bronchus and railroad.',
    },
    {
      topic: 'Reading the scope',
      q: 'After turning the patient to the lateral position, which tube movement is most common?',
      options: ['Outward (shallower) — often by 1 cm or more', 'Inward (deeper) — always', 'It never moves if the cuffs are up', 'It rotates into the right main bronchus'],
      answer: 0,
      explain: 'Most tubes move out on turning (head extension pulls them out, flexion pushes them in). That is why you look again after every position change, before the surgeon starts.',
    },
    {
      topic: 'Reading the scope',
      q: 'Clamp-and-listen: with the TRACHEAL lumen clamped you still hear breath sounds on both sides. Likely causes?',
      options: ['The bronchial cuff is not sealing, or the tube tip is still in the trachea', 'Normal: both lungs should still move',
        'The tube is perfectly placed but too small', 'The tracheal cuff is over-filled'],
      answer: 0,
      explain: 'With the tracheal lumen clamped, only the lung the bronchial limb is in should be ventilated. Air reaching both lungs means it leaks past the bronchial cuff, or both lumens are above the carina. Look with the scope.',
    },
    // ---------------- One-lung ventilation ----------------
    {
      topic: 'One-lung ventilation',
      q: 'CPAP to the collapsed (operated) lung during one-lung ventilation: what pressure, and what first?',
      options: ['About 2–5 cmH₂O — after telling the surgeon, as it partly re-inflates their field', '15–20 cmH₂O, to fully open it',
        'CPAP is never used during surgery', 'Same as the PEEP on the ventilated lung, without telling anyone'],
      answer: 0,
      explain: 'Low CPAP lets oxygen into the shunted lung and often fixes a falling saturation, at the cost of a slightly bulkier lung in the surgeon\'s view. Warn them first.',
    },
    {
      topic: 'One-lung ventilation',
      q: 'Why does the saturation usually improve 20–30 minutes into one-lung ventilation?',
      options: ['Hypoxic pulmonary vasoconstriction diverts blood away from the collapsed lung', 'The collapsed lung re-inflates by itself',
        'The ventilated lung grows more alveoli', 'The surgeon stops the bleeding'],
      answer: 0,
      explain: 'Vessels in the collapsed, airless lung constrict and blood goes to the ventilated lung, cutting the shunt. Vasodilators and deep volatile anaesthesia blunt this.',
    },
    // ---------------- Haemoptysis and the end ----------------
    {
      topic: 'Haemoptysis',
      q: 'Massive haemoptysis from the RIGHT lung, before the airway is secured. How do you position the patient?',
      options: ['Right side down, so blood stays in the bleeding lung', 'Left side down, so the bleeding lung is on top',
        'Flat on the back', 'Head down, to drain the blood out'],
      answer: 0,
      explain: 'Bleeding side down keeps blood out of the good lung (gravity). Then separate the lungs: DLT, blocker in the bleeding side, or a tube pushed into the good main bronchus.',
    },
    {
      topic: 'End of the case',
      q: 'Changing a DLT to a single-lumen tube over an airway exchange catheter: how deep should the catheter go?',
      options: ['Not past the end of the tube — the catheter tip stays above the carina', 'As deep as it goes, for safety',
        'Into the left lower lobe', 'At least 10 cm beyond the tube tip'],
      answer: 0,
      explain: 'Deep exchange catheters can tear a bronchus and cause a pneumothorax (especially with oxygen given through them). Keep the tip in the trachea; have a video laryngoscope ready.',
    },
    // ---------------- 8e: other ways to separate the lungs (lung-isolation page) ----------------
    {
      topic: 'Other ways to separate',
      q: 'During a case with a bronchial blocker, ventilation suddenly fails: very high pressure, no CO₂, no chest movement. First move?',
      options: ['Deflate the blocker balloon', 'Increase the tidal volume', 'Give a bronchodilator', 'Pull the tracheal tube back 2 cm'],
      answer: 0,
      explain: 'A blocker that slipped back can lie in the trachea and block BOTH lungs. Deflating it restores ventilation at once; then re-place it under vision.',
    },
    {
      topic: 'Other ways to separate',
      q: 'Why disconnect the circuit for ~30 s (FiO₂ 1.0) just before inflating a bronchial blocker?',
      options: ['The blocker channel is tiny, so once the balloon is up the lung empties only slowly by absorption',
        'To check the cuff of the tracheal tube', 'To lower the airway pressure before the balloon is inflated', 'It prevents the blocker slipping'],
      answer: 0,
      explain: 'A DLT lumen lets the lung empty quickly; a blocker\'s 1–2 mm channel does not. Letting the lung empty first (or suctioning through the channel) gives a quick, complete collapse.',
    },
    {
      topic: 'Other ways to separate',
      q: 'When is a RIGHT double-lumen tube the better choice?',
      options: ['Left pneumonectomy or a tumour / aneurysm involving the left main bronchus', 'Any right-sided operation',
        'A short patient', 'Massive bleeding from the right lung'],
      answer: 0,
      explain: 'When the left main bronchus must stay free (the surgeon works on it, or it is distorted), the bronchial limb goes right — and its slot must be lined up with the right upper lobe.',
    },
    {
      topic: 'Other ways to separate',
      q: 'A right DLT is in. How do you prove the right upper lobe is ventilated?',
      options: ['Scope down the BRONCHIAL lumen: the upper lobe opening must be seen through the side slot',
        'Scope down the tracheal lumen: the blue cuff just below the carina', 'Listen over the right base', 'Check the depth at the teeth'],
      answer: 0,
      explain: 'The tracheal lumen shows only the cuff top at the carina. Only the bronchial lumen shows whether the slot faces the upper lobe opening — check again after turning, the tube twists.',
    },
    {
      topic: 'Other ways to separate',
      q: 'Massive bleeding from the LEFT lung, no DLT available. You push the single-lumen tube into the right main bronchus. What usually happens?',
      options: ['The cuff covers the right upper lobe opening: two lobes ventilated, saturation around 90 %',
        'All three right lobes are ventilated normally', 'The left lung is still ventilated through the Murphy eye', 'The tube cannot pass the carina'],
      answer: 0,
      explain: 'The right upper lobe comes off ~2 cm down; a tube cuff (about 2.5 cm long) in the right main bronchus covers it. It saves the right lung from blood; a left-sided blocker or a DLT later frees the upper lobe.',
    },
    {
      topic: 'Other ways to separate',
      q: 'Pushing a single-lumen tube into a main bronchus: which side do you go into?',
      options: ['The HEALTHY lung — the one you want to protect and ventilate', 'The bleeding lung, to plug it',
        'Always the right, because it is straighter', 'Always the left, because it is longer'],
      answer: 0,
      explain: 'Opposite to a blocker: the tube ventilates the side it is in. Blindly pushed tubes go right; the scope makes the side certain (scope into the healthy bronchus, railroad the tube).',
    },
  ],
};
