// quiz-data.js (intubating laryngeal mask, 8b-4, 2026-12-11) — the quiz of ilma.html (shown by js/quiz.js on ilma-quiz.html).
//
// Original questions written for this simulator (not copied from any question bank). Mostly real-life scenarios:
// what you see or feel, what it means, what you do. The user (an anaesthesiologist) checks each one — edit freely.
// answer = index (0-based) of the correct option as written below; options are shuffled on screen.

window.ILMA = window.ILMA || {};

ILMA.QUIZ = {
  id: 'ilma',
  title: 'Intubating laryngeal mask quiz',
  questions: [
    // ---------------- When and whether ----------------
    {
      topic: 'When and whether',
      q: 'Rapid sequence induction for an urgent laparotomy. Three laryngoscopy attempts fail. A second-generation mask goes in and ventilates well, SpO₂ 96 %. What comes next?',
      options: ['Stop and think: wake up, intubate through the mask with a scope, or another plan — decided by urgency and skills',
        'A blind tube through the mask straight away, before the saturation falls', 'A fourth laryngoscopy with a different blade',
        'An immediate surgical airway'],
      answer: 0,
      explain: 'The patient is oxygenated: the emergency is over for now. This is the moment to decide, not to rush. Repeated laryngoscopy causes swelling and can turn "can ventilate" into "cannot"; a surgical airway is for when oxygenation fails.',
    },
    {
      topic: 'When and whether',
      q: 'Which is the strongest reason NOT to pass a tube through the mask yet?',
      options: ['The mask ventilates poorly: small tidal volumes and a sloping CO₂ trace', 'The patient is obese',
        'There is no fibrescope in the room', 'The surgery is elective'],
      answer: 0,
      explain: 'A mask that ventilates poorly is badly aligned with the glottis — the tube will follow the same bad path. Fix the mask first (reposition, size, re-insert). The other points change how you do it, or whether you wake the patient up, not the order.',
    },
    {
      topic: 'When and whether',
      q: 'Why do many guidelines prefer a fibrescope to a blind technique for intubating through a supraglottic airway?',
      options: ['Blind passes can enter the oesophagus or hit the larynx unseen, cost time and cause trauma', 'Blind techniques never work',
        'Scopes are faster in every hand', 'Only a scope can confirm the tube without capnography'],
      answer: 0,
      explain: 'Blind passage does work often, especially with devices designed for it — but each failure is unseen, takes time without ventilation and can injure the larynx. Vision lets you correct before you commit. Capnography is still needed after any technique.',
    },
    // ---------------- Rigid mask ----------------
    {
      topic: 'Rigid mask & Chandy',
      q: 'You have just seated a rigid-handle intubating mask. Ventilation works but the tidal volume is low and the CO₂ trace is rounded. What is Chandy step 1?',
      options: ['Rock the mask in the sagittal plane with the handle until ventilation is easiest', 'Lift the handle as the tube is advanced',
        'Add 10 mL to the cuff', 'Pass the tube and see whether it goes'],
      answer: 0,
      explain: 'Step 1: rotate the mask (handle) in the sagittal plane, and a little in / out, until bag ventilation is best — that is when the opening faces the glottis. Step 2 is the slight LIFT of the handle while the tube goes in. Extra cuff air does not fix the alignment.',
    },
    {
      topic: 'Rigid mask & Chandy',
      q: 'Blind technique. The tube meets firm resistance about 1.5 cm beyond the 15 cm line. Most likely cause and the fix?',
      options: ['The epiglottis is folded down — tube back to the line, up-down manoeuvre', 'The tube is on the anterior commissure — push harder',
        'The tube is in the oesophagus — inflate the tube cuff', 'The tube is too large — change to a 6.0'],
      answer: 0,
      explain: 'Early resistance, just past the bar, is classically the downfolded epiglottis (often from a cuff that was not flat). Withdraw to the line, take the mask out about 6 cm with the cuff up and push it back in. The oesophagus gives no resistance.',
    },
    {
      topic: 'Rigid mask & Chandy',
      q: 'The tube advanced 6 cm past the line with no resistance and no "give". You inflate its cuff: the capnogram shows two small humps, then a flat line. What now?',
      options: ['Oesophagus: cuff down, back to the 15 cm line, ventilate through the mask, re-aim more anterior', 'Wait — it takes several breaths to rise',
        'Bronchospasm: give a bronchodilator', 'Tube too deep: pull back 2 cm'],
      answer: 0,
      explain: 'A trace that fades to flat is the oesophagus (a little CO₂ from the stomach washes out). Smooth passage with no give at the cords is typical of it. Back to the line, re-oxygenate through the mask, then correct the aim (too posterior or too deep).',
    },
    {
      topic: 'Rigid mask & Chandy',
      q: 'Why must the cuff of an intubating mask be fully deflated and flat before insertion?',
      options: ['A curled cuff tip catches the epiglottis and folds it over the glottis', 'A flat cuff seals better',
        'Air in the cuff makes the mask too big for the mouth', 'Lubricant sticks only to a flat cuff'],
      answer: 0,
      explain: 'The leading edge must slide behind the epiglottis. A partly inflated tip catches it and folds it down — the mask may still ventilate, but the tube then hits the epiglottis.',
    },
    {
      topic: 'Rigid mask & Chandy',
      q: 'An adult weighing 82 kg. Which rigid intubating mask size (sizes 3–5)?',
      options: ['5', '4', '3', 'Either 4 or 5, it makes no difference'],
      answer: 0,
      explain: 'Typical teaching: 3 = 30–50 kg, 4 = 50–70 kg, 5 = 70–100 kg. A mask that is too small sits too deep and aims the tube at the oesophagus; one that is too large sits high.',
    },
    {
      topic: 'Rigid mask & Chandy',
      q: 'A trauma patient with an unstable C5 fracture is held in line. Laryngoscopy has failed. Why does the rigid intubating mask suit this situation?',
      options: ['It is inserted with the head neutral — no sniffing position or neck movement is needed', 'It holds the neck still like a collar',
        'It does not need any mouth opening', 'Blind intubation through it is always successful in a neutral neck'],
      answer: 0,
      explain: 'Its curved rigid tube follows the palate and pharynx with the head neutral. It still needs some mouth opening, it moves the neck a little, and success is not guaranteed — but neck movement is less than with laryngoscopy.',
    },
    // ---------------- Catheter ----------------
    {
      topic: 'Catheter technique',
      q: 'You plan to place an intubation catheter (19 Fr, inner diameter 4.7 mm) through a gel mask. Which scope do you load it on?',
      options: ['A scope of 4.0 mm or less', 'A standard 5.5 mm adult scope', 'Any scope — the catheter stretches', 'A paediatric 2.2 mm scope only'],
      answer: 0,
      explain: 'The scope must slide inside the catheter: 4.0 mm or less for a 4.7 mm lumen. About 1.5 cm of scope sticks out beyond the catheter so the tip can still bend. A very thin scope works but is floppier and gives a smaller picture.',
    },
    {
      topic: 'Catheter technique',
      q: 'The catheter is in the trachea, the scope is out. Before you take the mask off, the best way to confirm the catheter is:',
      options: ['Capnography through the catheter with its 15 mm adapter and a few gentle breaths', 'High-flow oxygen through it and watch the chest rise',
        'Listening over the stomach only', 'Its depth mark at the teeth'],
      answer: 0,
      explain: 'A CO₂ trace through the catheter proves the trachea before you give up the mask. High-pressure or high-flow oxygen through a catheter in a closed system can cause barotrauma — the gas cannot get out around it.',
    },
    {
      topic: 'Catheter technique',
      q: 'The mask is off, and an assistant holds the catheter at the teeth. A 7.0 tube railroaded over it stops about 2 cm short of the cords. What do you do?',
      options: ['Pull back 2 cm, rotate the tube 90° anticlockwise, advance again', 'Push firmly — it will give', 'Change to an 8.0 tube',
        'Withdraw the catheter and try blind'],
      answer: 0,
      explain: 'The tube\'s bevel catches the right arytenoid (or the epiglottis). Rotating 90° anticlockwise turns the bevel to face backwards so it slides past. A bigger tube leaves a bigger gap around the catheter and catches more often; pushing injures the larynx.',
    },
    {
      topic: 'Catheter technique',
      q: 'During scoping through a gel mask the saturation drifts from 96 to 88 % over 40 seconds. The circuit was disconnected to pass the scope. What should have been used?',
      options: ['A swivel elbow with a bronchoscopy port, to keep ventilating during scoping', 'A bigger catheter', 'A higher fresh-gas flow',
        'Jet oxygen through the catheter'],
      answer: 0,
      explain: 'With the port, the scope goes through the elbow while the circuit stays connected, so ventilation through the mask carries on. Without it, every second of scoping is apnoea.',
    },
    {
      topic: 'Catheter technique',
      q: 'The catheter tip sits only 1.5 cm below the cords before you take the mask off. The risk?',
      options: ['It can be pulled out of the larynx with the mask', 'It will enter the right main bronchus', 'The tube will be too deep',
        'Capnography will read falsely high'],
      answer: 0,
      explain: 'Aim for the tip a few centimetres above the carina. Too shallow and the mask drags it out as it slides off — and then there is nothing to guide the tube, and no mask either.',
    },
    // ---------------- Video mask ----------------
    {
      topic: 'Video mask',
      q: 'Video mask seated. On the screen the glottis is near the TOP and the dark oesophageal inlet fills the middle. What will a tube do, and what do you change?',
      options: ['Go into the oesophagus — tilt the mask to aim more anterior until the glottis is centred', 'Go into the trachea — the glottis is in view',
        'Hit the epiglottis — pull the lifter tab', 'Go into the trachea — but push in 1 cm first'],
      answer: 0,
      explain: 'The camera looks where the tube will go. With the opening aimed too far back, the tube follows the middle of the picture: the oesophagus. Move the mask toward the glottis on the screen.',
    },
    {
      topic: 'Video mask',
      q: 'Straight after insertion the screen is milky and soft. Ventilation is fine. Best next step?',
      options: ['Clear the lens (suction, slide out ~1 cm and back) before passing the tube', 'Pass the tube — the camera is only a guide',
        'Increase the screen brightness', 'Deflate the cuff and re-inflate it'],
      answer: 0,
      explain: 'A fogged lens (or secretions) throws away the reason for using a video mask. Prepare the lens with anti-fog beforehand, and clear it before the tube goes. A tube passed without a view is a blind pass.',
    },
    {
      topic: 'Video mask',
      q: 'You watched the tube go between the cords on the screen. Do you still need capnography?',
      options: ['Yes — always: sustained CO₂ is the standard confirmation', 'No — seeing it go through is enough',
        'Only if the saturation falls', 'Only in Real-life cases'],
      answer: 0,
      explain: 'A quick look, a smeared lens or a tube that slipped back can all mislead. Every intubation is confirmed with sustained capnography, however confident you are.',
    },
    {
      topic: 'Video mask',
      q: 'On the screen a pink wall with a small gap at the bottom covers most of the picture. What is it?',
      options: ['The epiglottis folded down over the glottis', 'The posterior pharyngeal wall — the mask is too shallow',
        'The tongue — the mask is in the mouth', 'The tracheal wall — the mask is too deep'],
      answer: 0,
      explain: 'A downfolded epiglottis lies across the inlet, open only at the back. Use the epiglottis lifter if the device has one, or the up-down manoeuvre; do not push the tube into it.',
    },
    // ---------------- Afterwards ----------------
    {
      topic: 'Removing the mask',
      q: 'Rigid intubating mask, tube confirmed. You slide the mask off without the stabilising rod. What is the danger?',
      options: ['The tube comes out with the mask (friction), or ends up too shallow', 'The cuff bursts', 'The tube goes into the right bronchus',
        'Nothing — the rod is optional'],
      answer: 0,
      explain: 'The mask grips the tube as it comes out. The rod holds the tube in place while the mask slides off. Afterwards check the capnogram again: the tube may have moved.',
    },
    {
      topic: 'Removing the mask',
      q: 'After taking the mask out over the tube, the most important check is:',
      options: ['Capnography again (and listen to both sides)', 'The cuff pressure of the mask', 'A chest X-ray before anything else',
        'Nothing if the tube depth mark looks unchanged'],
      answer: 0,
      explain: 'Removal is when tubes get pulled out or back. A square CO₂ trace breath after breath and equal breath sounds confirm it is still where you left it.',
    },
    // ---------------- Patients ----------------
    {
      topic: 'Hard patients',
      q: 'Neck dissection after radiotherapy. The mask never ventilates very well whatever you do. Which plan is safest?',
      options: ['Intubate under vision (scope or camera) with few, short attempts — and have front-of-neck access ready',
        'Several blind passes — one will work', 'Bigger cuff volume until it seals', 'Change to a smaller mask so it sits deeper'],
      answer: 0,
      explain: 'Irradiated tissue is stiff: the larynx does not move and the mask often cannot line up. Blind passes mostly fail and injure. Vision tells you early whether it is possible; the front-of-neck plan must be ready because this is the patient in whom it may be needed.',
    },
    {
      topic: 'Hard patients',
      q: 'Bariatric patient, BMI 47, mask ventilating well. The tube attempt is going on and the SpO₂ is 89 % and falling. Best action?',
      options: ['Abandon the attempt: tube back to the 15 cm line (or scope out), ventilate through the mask until it recovers',
        'Keep going — you are nearly through', 'Increase the mask cuff volume', 'Give a muscle relaxant'],
      answer: 0,
      explain: 'Obese patients desaturate quickly and fall steeply below 90 %. The mask is your oxygenation — return to it, recover, then try again with a better plan. Short attempts.',
    },
    {
      topic: 'Hard patients',
      q: 'Which finding suggests the mask is sitting too DEEP (or is a size too small)?',
      options: ['On camera the glottis is huge and close, and blind tubes keep going into the oesophagus', 'The epiglottis hangs over a small, distant glottis',
        'Firm resistance at 1.5 cm', 'A large leak at the mouth'],
      answer: 0,
      explain: 'A mask that is too deep has its opening beyond the glottis, aimed at the oesophagus: close-up glottis on camera, smooth oesophageal passes blind. A small, distant glottis under the epiglottis means too shallow.',
    },
  ],
};
