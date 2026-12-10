// quiz-data.js (FOB) — the fiberoptic intubation quiz (shown by js/quiz.js on quiz.html).
//
// Original questions written for this simulator (not copied from any question bank), one group per
// real-life difficult airway. R3b adds more as each scenario is made real-life.
// The user (an anaesthesiologist) checks each one for accuracy — edit freely.
// answer = index (0-based) of the correct option as written below; options are shuffled on screen.

window.FOB = window.FOB || {};

FOB.QUIZ = {
  id: 'fob',
  title: 'Fiberoptic intubation &amp; difficult airway quiz',
  questions: [
    // ---------------- Epiglottitis ----------------
    {
      topic: 'Epiglottitis',
      q: 'An adult has a severe sore throat, drools, sits forward and speaks with a muffled voice. Stridor at rest. What is the safest airway plan?',
      options: ['Awake fiberoptic intubation sitting up, in theatre, with front-of-neck access ready and an ENT surgeon scrubbed',
        'Lie them flat and do a rapid sequence induction with direct laryngoscopy',
        'Look at the throat with a tongue depressor first, to confirm the diagnosis',
        'Nebulised adrenaline, then review in the morning'],
      answer: 0,
      explain: 'Keep them sitting up and calm. Lying flat, upsetting them or a tongue depressor can turn partial obstruction into complete obstruction. Secure the airway in the most controlled place, with the front-of-neck kit open.',
    },
    {
      topic: 'Epiglottitis',
      q: 'During awake scopy you keep bumping the swollen epiglottis and aryepiglottic folds. What happens?',
      options: ['The swelling increases with each touch, and the unnumbed larynx may go into spasm',
        'The swelling goes down, because pressure pushes the oedema away',
        'Nothing — infected tissue has no sensation',
        'It bleeds, which helps you see the inlet'],
      answer: 0,
      explain: 'Inflamed tissue swells more when it is handled, and the gap gets smaller. Touching the unnumbed larynx can trigger laryngospasm. Move only when you can see the way, and spray as you go.',
    },
    {
      topic: 'Epiglottitis',
      q: 'The worse aryepiglottic fold is on the patient\'s RIGHT. Where do you expect the glottis?',
      options: ['Pushed toward the patient\'s left, away from the bigger fold', 'Pushed toward the patient\'s right',
        'Exactly in the midline, as always', 'Behind the epiglottis, pulled forward'],
      answer: 0,
      explain: 'A one-sided swelling pushes the inlet and glottis toward the other side, and turns them. Steer toward the dark gap you can actually see, not toward where the midline should be.',
    },
    {
      topic: 'Epiglottitis',
      q: 'Which tube do you load on the scope for an adult with epiglottitis?',
      options: ['6.0–6.5 mm, smaller than usual', '8.0 mm, to keep the work of breathing low',
        'Your usual 7.5 mm', 'A double-lumen tube'],
      answer: 0,
      explain: 'The swollen supraglottis only lets a smaller tube through. A tube that is too big hangs up on the arytenoids. Forcing it tears the tissue and makes the swelling worse.',
    },
    // ---------------- Croup / tracheitis ----------------
    {
      topic: 'Croup',
      q: 'In croup, where is the narrowing?',
      options: ['Just below the cords, at the cricoid ring (subglottis)', 'At the vocal cords', 'At the epiglottis', 'At the carina'],
      answer: 0,
      explain: 'Croup causes subglottic oedema (the "steeple sign"). In a small child the cricoid is the narrowest part of the airway, and it is a complete ring that cannot stretch.',
    },
    {
      topic: 'Croup',
      q: 'A child\'s subglottis is 4 mm across. It gets 1 mm of oedema all the way round. Roughly how much does the cross-sectional area fall?',
      options: ['About 75 % (resistance rises about 16 times)', 'About 25 %', 'About 50 %', 'It does not change, the trachea widens'],
      answer: 0,
      explain: 'The diameter falls from 4 to 2 mm, so the radius halves. Area depends on the radius squared (it falls to a quarter). Resistance depends on the radius to the fourth power (it rises 16 times, in laminar flow). This is why every bump with the scope counts in a child.',
    },
    {
      topic: 'Croup',
      q: 'A child with croup needs intubation. Which tube?',
      options: ['½ to 1 size smaller than the size for age, and check there is a leak',
        'The size for age, with the cuff blown up to seal',
        'One size bigger, to splint the swelling open',
        'The size for age plus 0.5 mm, uncuffed'],
      answer: 0,
      explain: 'A smaller tube passes the swollen ring without injuring it. A tight tube presses on the mucosa and causes post-extubation stridor or subglottic stenosis. Check for a leak, and keep the cuff pressure low.',
    },
    {
      topic: 'Croup',
      q: 'Which finding points to bacterial tracheitis rather than viral croup?',
      options: ['A toxic, febrile child with thick pus and loose membranes in the trachea, not helped by nebulised adrenaline',
        'A steeple sign on the neck X-ray',
        'A barking cough that settles after dexamethasone',
        'Drooling and sitting forward in the tripod position'],
      answer: 0,
      explain: 'Bacterial tracheitis: high fever, toxic, fast heart rate, purulent secretions and membranes below the cords. It needs intubation, repeated suction (the membranes can block the tube), antibiotics and PICU. Drooling and tripod position suggest epiglottitis.',
    },
    // ---------------- Angioedema ----------------
    {
      topic: 'Angioedema',
      q: 'Why is ACE-inhibitor angioedema often not helped by adrenaline, antihistamines and steroids?',
      options: ['It is caused by bradykinin, not histamine', 'The doses are always too small',
        'It is caused by a bacterial infection', 'The drugs cannot reach the tongue'],
      answer: 0,
      explain: 'ACE breaks down bradykinin. When it is blocked, bradykinin builds up and causes the swelling. Allergy drugs act on histamine, so they help little. Plan to secure the airway early.',
    },
    {
      topic: 'Angioedema',
      q: 'In severe laryngeal swelling, the scope only passes the glottis at one moment. When?',
      options: ['When the patient breathes in, because the cords open (abduct)', 'When the patient breathes out',
        'When the patient coughs', 'When the patient swallows'],
      answer: 0,
      explain: 'The cords move apart on inspiration and toward each other on expiration. When there is very little room, wait for the breath in and advance then.',
    },
    // ---------------- Goitre ----------------
    {
      topic: 'Goitre',
      q: 'A retrosternal goitre squeezes the trachea. Which tube?',
      options: ['A small reinforced tube, chosen from the narrowest width on CT, passed beyond the narrowing',
        'The largest tube that fits through the cords', 'A short tube that stops above the narrowing',
        'A standard tube, because a goitre only pushes the trachea sideways'],
      answer: 0,
      explain: 'Measure the narrowest part on CT before you start. A reinforced tube does not kink or get squashed, and its tip must lie beyond the narrowing.',
    },
    {
      topic: 'Goitre',
      q: 'Why can a compressed trachea get worse after induction?',
      options: ['The muscles relax and breathing stops, so the soft, squeezed trachea collapses — the mask may fail',
        'Anaesthetic drugs make the thyroid gland swell', 'The trachea always widens under anaesthesia',
        'The tube pushes the goitre further in'],
      answer: 0,
      explain: 'Awake, muscle tone and negative-pressure breathing keep the airway open. After induction it can collapse. That is why awake fiberoptic intubation, with the scope beyond the narrowing, is often chosen.',
    },
    // ---------------- Rescue ----------------
    {
      topic: 'Rescue',
      q: 'The SpO₂ keeps falling despite your best mask, supraglottic airway and intubation attempts. What now?',
      options: ['Declare CICO and do front-of-neck access (scalpel cricothyrotomy) now',
        'Keep trying to intubate — you are almost there', 'Wait for the saturation to recover on its own',
        'Give more sedation so the patient stops moving'],
      answer: 0,
      explain: 'Cannot intubate, cannot oxygenate: front-of-neck access before the heart slows down. Declaring early is a sign of good judgement, not failure.',
    },
  ],
};
