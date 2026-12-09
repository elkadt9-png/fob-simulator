// quiz-data.js (us) — the airway ultrasound quiz questions (shown by js/quiz.js on us-quiz.html).
//
// Original questions written for this simulator (not copied from any question bank).
// The user (an anaesthesiologist) checks each one for accuracy — edit freely.
// answer = index (0-based) of the correct option as written below; options are shuffled on screen.
// Options are kept about the same length, so the longest one is not always the right one.

window.US = window.US || {};

US.QUIZ = {
  id: 'us-airway',
  title: 'Airway ultrasound quiz',
  questions: [
    // ---------------- Reading the picture ----------------
    {
      topic: 'Basics',
      q: 'Which probe is best for looking at the cricothyroid membrane?',
      options: ['Linear, high frequency', 'Curved, low frequency', 'Phased array (cardiac)', 'Endocavity probe'],
      answer: 0,
      explain: 'The membrane is only about 1 cm deep in most adults. A linear high-frequency probe gives the sharpest picture of the first few centimetres.',
    },
    {
      topic: 'Basics',
      q: 'On a transverse view of the neck, the patient\'s <b>right</b> side is shown on:',
      options: ['The left of the screen', 'The right of the screen', 'The top of the screen', 'Whichever side you choose'],
      answer: 0,
      explain: 'By convention a transverse picture is seen as if from the patient\'s feet, so the patient\'s right is on the left of the screen. The probe marker matches the left of the picture.',
    },
    {
      topic: 'Basics',
      q: 'What do you see <b>below</b> the bright air–mucosa line of the trachea?',
      options: ['Fainter copies of the same line', 'The back wall of the trachea', 'The oesophagus behind it', 'The vertebral body, clearly'],
      answer: 0,
      explain: 'Almost all the sound bounces back at the air. What appears deeper is only reverberation: fainter copies of the air line at regular steps. The back wall of the trachea is never seen.',
    },
    {
      topic: 'Basics',
      q: 'In a young adult, how do the thyroid and cricoid cartilages usually look?',
      options: ['Dark (hypoechoic)', 'Very bright, with a shadow', 'Black, like fluid', 'Same grey as muscle'],
      answer: 0,
      explain: 'Uncalcified cartilage is hypoechoic (dark grey). With age, especially in men, it calcifies: it gets brighter and can cast a shadow, which can hide the vocal cords.',
    },
    {
      topic: 'Basics',
      q: 'A structure is a bright curve with a black <b>shadow</b> behind it. It is most likely:',
      options: ['Bone, such as the hyoid', 'A blood vessel', 'The thyroid gland', 'A strap muscle'],
      answer: 0,
      explain: 'Bone reflects or absorbs almost all of the sound: a bright surface with a shadow behind it. Vessels are black with brighter tissue behind them.',
    },

    // ---------------- Finding the membrane ----------------
    {
      topic: 'Membrane',
      q: 'What does the "TACA" technique stand for?',
      options: ['Thyroid – Airline – Cricoid – Airline', 'Trachea – Artery – Cricoid – Air', 'Thyroid – Air – Cartilage – Artery', 'Tilt – Angle – Compress – Align'],
      answer: 0,
      explain: 'Probe transverse, slide down: Thyroid cartilage, then the Airline (the membrane), then the Cricoid, then back up to the Airline. The membrane is the airline between the two cartilages.',
    },
    {
      topic: 'Membrane',
      q: 'On a transverse scan, the thyroid cartilage typically looks like:',
      options: ['A dark upside-down "V"', 'A dark round ring', 'A row of dark beads', 'A bright line with a shadow'],
      answer: 0,
      explain: 'The two thyroid laminae meet in front, so across the neck they make an inverted V. The cricoid is a thicker round arch; the rings look like beads only on a longitudinal view.',
    },
    {
      topic: 'Membrane',
      q: 'In the longitudinal "string of pearls" view, what are the "pearls"?',
      options: ['The tracheal rings', 'The thyroid nodules', 'Lymph nodes', 'Air bubbles in mucus'],
      answer: 0,
      explain: 'In the midline, lengthways, the anterior parts of the tracheal rings sit on the bright air line like dark beads on a string. The cricoid is a bigger pearl, and the membrane lies just above it.',
    },
    {
      topic: 'Membrane',
      q: 'Moving up the "string of pearls", where is the cricothyroid membrane?',
      options: ['Just above the cricoid', 'Just below the cricoid', 'Between rings 2 and 3', 'Over the thyroid notch'],
      answer: 0,
      explain: 'The cricoid is the biggest "pearl". The membrane is the bright line just cephalad to it, between the cricoid and the thyroid cartilage.',
    },
    {
      topic: 'Membrane',
      q: 'Why is ultrasound especially useful before a possible front-of-neck access in an <b>obese</b> patient?',
      options: ['The landmarks often cannot be felt', 'The membrane is shallower in obesity', 'It avoids the need for a scalpel', 'It removes the need to pre-oxygenate'],
      answer: 0,
      explain: 'In a thick neck palpation often fails. Ultrasound shows the membrane even when it is 3–4 cm deep, so it can be marked before induction, with the head in the position you would cut in.',
    },
    {
      topic: 'Membrane',
      q: 'You have the membrane in the middle of a transverse picture. How do you mark the skin?',
      options: ['Mark the middle of the probe on the skin', 'Mark the end with the probe marker', 'Mark 2 cm below the probe', 'Mark where the carotid pulse is felt'],
      answer: 0,
      explain: 'The middle of the picture is under the middle of the probe. Mark the skin there (or slide a needle under the probe until its shadow falls on the membrane). In the simulator you tap the membrane on the picture.',
    },

    // ---------------- Other structures ----------------
    {
      topic: 'Anatomy',
      q: 'Low in the neck, where is the oesophagus most often seen?',
      options: ['Behind and to the left of the trachea', 'Behind and to the right of the trachea', 'In front of the trachea', 'Lateral to the carotid artery'],
      answer: 0,
      explain: 'The oesophagus usually lies posterior and to the left of the trachea at the level of the sternal notch. On a transverse picture it appears to the right of the trachea (patient\'s left).',
    },
    {
      topic: 'Anatomy',
      q: 'How do you tell the internal jugular vein from the carotid artery?',
      options: ['The vein squashes with gentle pressure', 'The vein pulsates and is smaller', 'The vein is medial to the artery', 'The vein looks bright, the artery dark'],
      answer: 0,
      explain: 'The internal jugular vein lies lateral to the carotid, is usually larger and oval, and compresses easily. The carotid is round, thick-walled and pulsatile, and does not compress.',
    },
    {
      topic: 'Anatomy',
      q: 'On a transverse view below the cricoid, what lies across the front of the upper tracheal rings?',
      options: ['The thyroid isthmus', 'The cricothyroid membrane', 'The thyrohyoid membrane', 'The sternocleidomastoid'],
      answer: 0,
      explain: 'The isthmus of the thyroid gland crosses rings 2–4: fine, bright, even tissue in front of the trachea. A cut that is too low can hit it and bleed.',
    },

    // ---------------- Tube check ----------------
    {
      topic: 'Tube check',
      q: 'During intubation, a <b>second</b> bright curved air line appears beside the trachea. This means:',
      options: ['The tube is in the oesophagus', 'The tube is in the trachea', 'The cuff is overinflated', 'The tube is in a main bronchus'],
      answer: 0,
      explain: 'This is the "double tract" sign: the oesophagus opens around the tube and its air makes a second air line next to the trachea. Take the tube out, oxygenate, and try again.',
    },
    {
      topic: 'Tube check',
      q: 'What does a <b>tracheal</b> intubation look like on a transverse view low in the neck?',
      options: ['A brief flutter of the air line, one air line only', 'A second air line beside the trachea', 'The trachea becomes black with no air line', 'The oesophagus fills with black fluid'],
      answer: 0,
      explain: 'As the tube passes, the trachea\'s air line flickers for a moment (a "snowstorm"). No second air line appears, because the oesophagus stays flat.',
    },
    {
      topic: 'Tube check',
      q: 'Where is the best place to put the probe to watch the tube go in?',
      options: ['Transverse, just above the sternal notch', 'Longitudinal, over the thyroid notch', 'Transverse, over the hyoid bone', 'On the chest, over the heart'],
      answer: 0,
      explain: 'Low in the neck, across, you can see the trachea and the oesophagus (behind and to the left) in the same picture, so you can watch which one the tube enters.',
    },
    {
      topic: 'Tube check',
      q: 'Ultrasound shows the tube going into the trachea. What remains the standard confirmation?',
      options: ['Sustained capnography trace', 'Hearing breath sounds', 'Misting in the tube', 'Chest rise on one side'],
      answer: 0,
      explain: 'A sustained waveform capnography trace is the standard for confirming tracheal intubation. Ultrasound adds a direct look, which helps when there is little or no CO2 (for example in cardiac arrest). Bilateral lung sliding suggests the tube is not in a main bronchus.',
    },
  ],
};
