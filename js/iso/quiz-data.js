// quiz-data.js (lung isolation, 8e-3, 2026-12-11) — the quiz of iso.html (shown by js/quiz.js on iso-quiz.html).
//
// Original questions written for this simulator (not copied from any question bank). Mostly real-life scenarios:
// what you see, what it means, what you do. iso-quiz.html adds the "Other ways to separate" questions of the DLT quiz.
// The user (an anaesthesiologist) checks each one for accuracy — edit freely.
// answer = index (0-based) of the correct option as written below; options are shuffled on screen.

window.ISO = window.ISO || {};

ISO.QUIZ = {
  id: 'iso',
  title: 'Lung isolation quiz: blockers, right DLT, tube into one bronchus',
  questions: [
    // ---------------- Choosing ----------------
    {
      topic: 'Choosing',
      q: 'An awake fibreoptic intubation was needed for a patient with a fixed cervical spine. The surgeon now asks for left lung isolation. Best plan?',
      options: ['A bronchial blocker through the tube that is already in', 'Exchange to a left double-lumen tube over a tube exchanger',
        'Direct laryngoscopy and a left double-lumen tube', 'Push the single-lumen tube into the right main bronchus for the whole case'],
      answer: 0,
      explain: 'The airway is secured — keep it. A blocker goes through the existing tube with no exchange. An exchange over a catheter is possible but risks losing a difficult airway; pushing the tube into a bronchus is an emergency move, not a plan for an operation.',
    },
    {
      topic: 'Choosing',
      q: 'Left pneumonectomy for a central tumour that reaches 1 cm into the left main bronchus. Which device is most suitable?',
      options: ['A right double-lumen tube', 'A left double-lumen tube placed shallow', 'A bronchial blocker in the left main bronchus',
        'A single-lumen tube in the trachea with low tidal volumes'],
      answer: 0,
      explain: 'Anything in the left main bronchus sits in the tumour and in the surgeon\'s staple line. A right DLT ventilates the right lung and leaves the left main bronchus empty. (Some use a left DLT pulled back before the bronchus is cut — but the right tube is the classic answer.)',
    },
    {
      topic: 'Choosing',
      q: 'After a lobectomy the patient will stay ventilated in intensive care because of a swollen airway. Which device avoids a risky tube exchange at the end?',
      options: ['A bronchial blocker through an ordinary tube', 'A left double-lumen tube', 'A right double-lumen tube',
        'A double-lumen tube with the bronchial cuff left down'],
      answer: 0,
      explain: 'Remove the blocker and the ordinary tube stays in for ventilation. A double-lumen tube would need exchanging in a swollen airway — or leaving in, which is poor for long-term ventilation and suction.',
    },
    {
      topic: 'Choosing',
      q: 'Which job does a bronchial blocker do LEAST well compared with a double-lumen tube?',
      options: ['Suctioning and giving CPAP to the collapsed lung, or switching sides', 'Lung isolation through a tracheostomy',
        'Collapsing a single lobe', 'Isolation in a patient who needs a small tube'],
      answer: 0,
      explain: 'The blocker channel is only 1–2 mm wide: suction and CPAP through it are poor, and switching sides means re-placing it. The other three are where blockers shine.',
    },
    // ---------------- Blocker ----------------
    {
      topic: 'Bronchial blocker',
      q: 'You inflate the blocker balloon in the left main bronchus. Ten minutes later the surgeon says the left lung is still half inflated. The balloon is sealed and in place. Most likely reason?',
      options: ['The lung was not emptied before the balloon went up: it can only collapse slowly by absorption',
        'The balloon is too small for the bronchus', 'The blocker is in the right main bronchus', 'Too much PEEP on the right lung'],
      answer: 0,
      explain: 'With the balloon sealed, air trapped in the lung leaves only through the tiny channel or by absorption — slow, especially with nitrogen in it. Disconnect the circuit for 20–30 s on 100 % oxygen before inflating.',
    },
    {
      topic: 'Bronchial blocker',
      q: 'During a right thoracoscopy the peak pressure suddenly jumps from 24 to 45 cmH₂O, the end-tidal CO₂ trace flattens and the saturation starts to fall. A blocker is in the right main bronchus. First action?',
      options: ['Deflate the blocker balloon', 'Increase FiO₂ and PEEP', 'Ask the surgeon to stop and look for a pneumothorax', 'Give a bronchodilator'],
      answer: 0,
      explain: 'Think "balloon in the trachea": surgical traction or turning pulled it back and it now blocks both lungs. Deflating restores ventilation in seconds; then look and re-place it.',
    },
    {
      topic: 'Bronchial blocker',
      q: 'Blocker for a right lower lobectomy. Where should the balloon sit?',
      options: ['In the right main bronchus, its top just below the carina and above the upper lobe opening',
        'In the bronchus intermedius, just below the upper lobe opening', 'Half in the trachea so it cannot slip down',
        'In the right lower lobe bronchus only'],
      answer: 0,
      explain: 'To collapse the whole right lung the balloon must close the right main bronchus above the upper lobe opening — a window of only about 1.5–2 cm. In the bronchus intermedius the upper lobe stays inflated (useful only if you WANT just the lower and middle lobes down).',
    },
    {
      topic: 'Bronchial blocker',
      q: 'The balloon is in the right place but leaks. What should you do?',
      options: ['Add air in small steps while watching it from the tube, stopping as soon as it seals',
        'Fill it to the maximum volume printed on the device', 'Push the blocker 1 cm deeper with the balloon up',
        'Pull it back with the balloon up until it wedges'],
      answer: 0,
      explain: 'Smallest volume that seals, under vision. Over-filling makes the balloon herniate over the carina and press on the mucosa; moving a blocker with the balloon up injures the bronchus and drags it out of place.',
    },
    {
      topic: 'Bronchial blocker',
      q: 'Wire-loop blocker. You railroad it off the scope into the left main bronchus. Why must the scope come back to the tube tip BEFORE you inflate?',
      options: ['To see the balloon and the carina together while it fills', 'The balloon cannot inflate with the scope in the loop',
        'To let the lung empty through the scope channel', 'Because the loop must be cut first'],
      answer: 0,
      explain: 'From the tube tip you can see the top of the balloon, the carina and the other main bronchus at once: you see it seal, bulge or slip. (In some devices the scope must also be out of the loop before the blocker can be moved freely.)',
    },
    // ---------------- Right DLT ----------------
    {
      topic: 'Right DLT',
      q: 'Right DLT. Through the TRACHEAL lumen everything looks perfect: carina visible, blue cuff just inside the right main bronchus. What have you NOT proved yet?',
      options: ['That the right upper lobe is ventilated', 'That the tube is in the right main bronchus', 'That the left main bronchus is open',
        'That the bronchial cuff is not over the carina'],
      answer: 0,
      explain: 'The tracheal view proves the side and the cuff level, but cannot see the slot. Only the bronchial lumen, looking out through the slot, shows whether the upper lobe opening lines up.',
    },
    {
      topic: 'Right DLT',
      q: 'Right DLT, one-lung ventilation of the right lung. The saturation is 86 % and the peak pressure is higher than you expected. Breath sounds are absent in the right upper zone. Most likely?',
      options: ['The slot has moved off the right upper lobe opening', 'Bronchospasm in the left lung', 'The tracheal cuff is leaking',
        'The tube has slipped into the left main bronchus'],
      answer: 0,
      explain: 'Two lobes are doing the work of three: higher pressure, lower saturation, a silent upper zone. Look through the bronchial lumen and move / twist the tube until the opening is seen through the slot again.',
    },
    {
      topic: 'Right DLT',
      q: 'CT: the right upper lobe comes off 8 mm below the carina. What is the main problem with a right DLT?',
      options: ['With the slot on the opening, the bronchial cuff reaches the carina: almost no room for error',
        'The tube cannot enter the right main bronchus', 'The left main bronchus will be blocked by the tracheal cuff', 'Nothing: the slot is long enough'],
      answer: 0,
      explain: 'The cuff starts just above the slot. A very short right main bronchus leaves no length for it: the cuff bulges over the carina, or the slot misses the lobe. Consider a blocker or a left tube pulled back.',
    },
    {
      topic: 'Right DLT',
      q: 'A blind right DLT stops with firm resistance 2 cm short of the planned depth in a small woman. What is the right response?',
      options: ['Stop: the bronchial limb is too big for her bronchus — use a smaller tube or another device',
        'Twist and push harder: the depth formula says it should go further', 'Inflate the bronchial cuff to open the way',
        'Accept it: resistance means the right depth'],
      answer: 0,
      explain: 'Resistance short of the expected depth means a tube that is too big — usually jammed in the bronchus intermedius before the slot reaches the upper lobe. Forcing it is how bronchial tears happen.',
    },
    // ---------------- Tube into one bronchus ----------------
    {
      topic: 'Tube into one bronchus',
      q: 'Massive bleeding from the LEFT lung. You have only a single-lumen tube and a scope. Where does the tube go?',
      options: ['Into the RIGHT main bronchus — the healthy side', 'Into the LEFT main bronchus to tamponade the bleeding',
        'Just above the carina with a large cuff volume', 'Into the left lower lobe bronchus'],
      answer: 0,
      explain: 'A tube in one bronchus protects and ventilates THAT lung: go into the healthy side (the opposite of a blocker, which goes into the bleeding side).',
    },
    {
      topic: 'Tube into one bronchus',
      q: 'You advanced a 7.0 tube into the RIGHT main bronchus to protect it from a left-sided bleed. The saturation settles at 89–91 % on 100 % oxygen. Why?',
      options: ['The cuff covers the right upper lobe opening: only two lobes are ventilated', 'The tube is too small for the bronchus',
        'Blood has crossed into the right lung', 'The ventilator rate is too low'],
      answer: 0,
      explain: 'The upper lobe opens about 2 cm down; a 24 mm cuff almost always covers it. Expected — add PEEP, and once stable place a definitive device (a blocker in the left bronchus, or a double-lumen tube).',
    },
    {
      topic: 'Tube into one bronchus',
      q: 'Without a scope, you push a single-lumen tube blindly past the carina to isolate the right (bleeding) lung. Where does it usually go?',
      options: ['Into the RIGHT main bronchus — the wrong side here', 'Into the left main bronchus, because of the bevel',
        'Equally often left or right', 'It stays in the trachea'],
      answer: 0,
      explain: 'The right main bronchus is wider and closer to the trachea\'s line, so blind tubes go right. To aim left: turn the tube 90° to the left and the head to the right — and still prove the side by listening and, as soon as possible, by looking.',
    },
    {
      topic: 'Tube into one bronchus',
      q: 'Tube into the left main bronchus. Looking from the tube tip, you see only the openings of the lower lobe segments, no split ahead. What now?',
      options: ['Deflate the cuff and pull back until the upper / lower lobe split is ahead of the tip',
        'Nothing: the left lung is protected', 'Inflate the cuff more to stop it moving', 'Advance further to wedge it'],
      answer: 0,
      explain: 'The tip is in the lower lobe: the left upper lobe is not ventilated. The tip must sit above the split with the whole cuff in the left main bronchus — a window under 1 cm with an ordinary cuff. Always deflate before moving.',
    },
    // ---------------- Haemoptysis ----------------
    {
      topic: 'Massive haemoptysis',
      q: 'Massive haemoptysis, side unknown, patient intubated, blood welling up the tube. What helps MOST to find the bleeding side?',
      options: ['The scope: see which main bronchus the blood is coming out of', 'Which lung has more blood pooled in it on the scope',
        'Which side has quieter breath sounds', 'The side of the patient\'s chest pain'],
      answer: 0,
      explain: 'Blood pools wherever gravity takes it, often into the good lung. Look for active flow out of a bronchus. The CT and chest X-ray, if there was time for them, help too.',
    },
    {
      topic: 'Massive haemoptysis',
      q: 'Massive haemoptysis from the right lung; you will place a blocker. Which position for the patient while you work?',
      options: ['Right side down', 'Left side down', 'Flat on the back', 'Head-down'],
      answer: 0,
      explain: 'Bleeding side down: gravity keeps the blood in the right lung and away from the healthy left one.',
    },
    {
      topic: 'Massive haemoptysis',
      q: 'Why is a double-lumen tube NOT always the best first device in massive haemoptysis?',
      options: ['It takes skill to place in a bloody airway, and its narrow lumens clog with clot and are hard to suction',
        'It cannot isolate the lungs from each other', 'It cannot be placed in the left main bronchus', 'It cannot be used with 100 % oxygen'],
      answer: 0,
      explain: 'A double-lumen tube isolates well, but placing it in a bloody airway is hard and its lumens are too narrow for a big suction scope. A large single-lumen tube (for suction) plus a blocker, or a tube into the healthy bronchus, is often quicker.',
    },
    // ---------------- After turning ----------------
    {
      topic: 'After turning',
      q: 'Which device is MOST likely to move out of place when the patient is turned to the lateral position?',
      options: ['A bronchial blocker in the right main bronchus', 'A left double-lumen tube', 'A single-lumen tube in the trachea',
        'A tracheostomy tube'],
      answer: 0,
      explain: 'Blockers are thin and smooth, and the short right main bronchus gives the balloon little to hold. Look again with the scope after every change of position.',
    },
    {
      topic: 'After turning',
      q: 'After turning to lateral, the scope from the tube tip shows the blue balloon bulging over the carina into the left main bronchus. The right lung is meant to be blocked. Next step?',
      options: ['Deflate, advance the blocker until the whole balloon is inside the right main bronchus, re-inflate under vision',
        'Add 2 mL so the balloon grips better', 'Leave it: the right lung is still sealed', 'Pull it back a little with the balloon up'],
      answer: 0,
      explain: 'A balloon over the carina is one step from falling into the trachea and blocking both lungs. Deflate, move, re-inflate while watching. More air only makes it bulge further.',
    },
  ],
};
