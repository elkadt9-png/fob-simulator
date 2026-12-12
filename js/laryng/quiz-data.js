// quiz-data.js (laryngoscopy + intubation, 8f-3, 2026-12-12) — the quiz of laryngoscopy.html (shown by js/quiz.js on
// laryngoscopy-quiz.html).
//
// Original questions written for this simulator (not copied from any question bank). Mostly real-life scenarios:
// what you see or feel, what it means, what you do. The user (an anaesthesiologist) checks each one — edit freely.
// answer = index (0-based) of the correct option as written below; options are shuffled on screen.

window.LARYNG = window.LARYNG || {};

LARYNG.QUIZ = {
  id: 'laryng',
  title: 'Laryngoscopy and intubation quiz',
  questions: [
    // ---------------- Preparation ----------------
    {
      topic: 'Preparation',
      q: 'A 150 kg patient for laparoscopic surgery lies flat on the table. Before induction, what single change most improves both the laryngoscopy view and the time to desaturation?',
      options: ['Ramp her until the ear canal is level with the sternum, head-up', 'A thicker pillow under the head only',
        'A size 4 blade instead of a size 3', 'Cricoid pressure from the start'],
      answer: 0,
      explain: 'Ramping lines up the ear and sternum, which improves the view, and the head-up position lets the diaphragm drop so the lungs hold more oxygen. A pillow alone leaves the chest and breasts in the way; a longer blade or cricoid pressure do nothing for the oxygen reserve.',
    },
    {
      topic: 'Preparation',
      q: 'Why give 15 L/min oxygen through nasal prongs during laryngoscopy in a patient expected to desaturate quickly?',
      options: ['Oxygen keeps flowing into the lungs during apnoea, so the saturation holds for longer', 'It reduces the gag reflex',
        'It improves the Cormack–Lehane grade', 'It makes bag-mask ventilation unnecessary between attempts'],
      answer: 0,
      explain: 'Apnoeic oxygenation: oxygen moves down to the alveoli while the patient is not breathing, as long as the airway is open. It buys time; it does not replace ventilation if the saturation falls.',
    },
    {
      topic: 'Preparation',
      q: 'Which pre-oxygenation endpoint shows the lungs are well filled with oxygen?',
      options: ['End-tidal oxygen of about 90 %', 'SpO₂ of 100 %', 'One minute of normal breathing on room air', 'The patient feels comfortable'],
      answer: 0,
      explain: 'SpO₂ reaches 100 % long before the lungs are denitrogenated. The end-tidal oxygen fraction tells you how much of the lung volume is oxygen — that is the reserve you will use during apnoea.',
    },
    // ---------------- Technique ----------------
    {
      topic: 'Technique',
      q: 'You lift hard and see only the tongue. The blade tip is clearly short of the epiglottis. What is the best next move?',
      options: ['Advance the blade a little until the tip sits in the vallecula, then lift again', 'Lift harder',
        'Rock the handle back to tilt the tip up', 'Pass a bougie blindly in the midline'],
      answer: 0,
      explain: 'A curved blade works by pulling on the hyoepiglottic ligament from the vallecula. Short of it, no amount of force will lift the epiglottis. Rocking back on the teeth risks the incisors and worsens the view; a blind bougie on a grade 4 view is a guess.',
    },
    {
      topic: 'Technique',
      q: 'The view suddenly worsens as you advance: the glottis disappears upward and you see a pink, collapsed tube with no landmarks. What has happened?',
      options: ['The blade is far too deep and the larynx has been lifted out of view; you are in the oesophagus', 'Laryngospasm',
        'Cricoid pressure is being released', 'The patient has regurgitated'],
      answer: 0,
      explain: 'Going too deep traps the epiglottis and then passes behind the larynx. Withdraw slowly while lifting: the larynx drops back into view from the top of the picture.',
    },
    {
      topic: 'Technique',
      q: 'After inserting the blade in the midline, a bulge of tongue fills the right half of the view and pushes the blade to the left. Correct fix?',
      options: ['Take the blade out, re-insert it on the right side and sweep the tongue to the left', 'Lift harder to compress the tongue',
        'Ask for BURP', 'Switch to a smaller blade'],
      answer: 0,
      explain: 'The Macintosh flange is on the left: the blade must enter on the right and sweep the tongue across, leaving a channel on the right for your view and the tube.',
    },
    {
      topic: 'Technique',
      q: 'Which description of the lift is correct?',
      options: ['Along the handle, up and away toward where the ceiling meets the far wall', 'Rotating the handle back toward you, using the upper teeth as a pivot',
        'Straight up toward the ceiling', 'Pushing the blade tip down into the larynx'],
      answer: 0,
      explain: 'The force must lift the tongue and jaw forward. Rotating back on the teeth turns the blade into a lever — it chips incisors and tips the blade so the view gets worse.',
    },
    // ---------------- The view ----------------
    {
      topic: 'The view',
      q: 'You can see the arytenoids and the very back of the cords, but nothing anterior to them. What grade is this, and what is the usual plan?',
      options: ['Grade 2b: bougie aimed just above the arytenoids, BURP to improve the view', 'Grade 3a: change to a supraglottic airway',
        'Grade 1: pass the tube directly', 'Grade 4: abandon laryngoscopy'],
      answer: 0,
      explain: 'Grade 2a shows part of the cords, 2b only the arytenoids (± the very posterior cords). With a 2b view a tube passed directly often goes into the oesophagus; a bougie aimed anterior to the arytenoids works well.',
    },
    {
      topic: 'The view',
      q: 'Only the epiglottis is visible and it is lying flat against the posterior pharyngeal wall; it will not lift. What does this grade mean for your plan?',
      options: ['Grade 3b: a blind bougie rarely works — change the device (video laryngoscope) or move to the next plan',
        'Grade 3a: bougie under the epiglottis, expect success', 'Grade 2b: pass the tube with BURP', 'It is grade 1 seen too close'],
      answer: 0,
      explain: 'The split of grade 3 matters: 3a (epiglottis liftable) often allows a bougie under its tip; 3b (epiglottis stuck to the back wall) does not. Recognising 3b early saves futile attempts.',
    },
    {
      topic: 'The view',
      q: 'Your assistant is applying cricoid pressure during an RSI. The view is grade 3. What should you ask for first?',
      options: ['Release cricoid pressure (suction ready), then reassess the view, and try BURP', 'More cricoid pressure',
        'Bag-mask ventilation with high pressures', 'Neck extension'],
      answer: 0,
      explain: 'Cricoid pressure can distort and push the larynx out of view. Guidelines accept releasing it when it hinders laryngoscopy or ventilation; external laryngeal manipulation (BURP) often then brings the glottis back.',
    },
    // ---------------- Bougie ----------------
    {
      topic: 'Bougie',
      q: 'On a grade 3a view you pass a bougie under the epiglottis. It advances 45 cm smoothly with no clicks and no resistance. What does this mean?',
      options: ['It is probably in the oesophagus: withdraw it and try again or change the approach', 'It is in the trachea; railroad the tube',
        'It is in the right main bronchus', 'Normal — clicks are rare'],
      answer: 0,
      explain: 'In the trachea the bougie tip usually clicks on the rings and meets a hold-up in a small bronchus well before its full length. Smooth passage to 45 cm without either strongly suggests the oesophagus.',
    },
    {
      topic: 'Bougie',
      q: 'The bougie clicks and then stops firmly at 30 cm. What do you do with it?',
      options: ['Stop: it is held up in a small bronchus. Withdraw to about 25 cm and railroad the tube', 'Push through the resistance so the tube can follow deeper',
        'Remove it — resistance means the oesophagus', 'Rotate it 360° and push again'],
      answer: 0,
      explain: 'Hold-up is the confirmation you wanted. Pushing past it can perforate a small bronchus. Pull back a little so the tube has room, keep the laryngoscope in, and railroad.',
    },
    {
      topic: 'Bougie',
      q: 'Railroading over a bougie, the tube stops at the glottis. What is the classic fix?',
      options: ['Pull back 2 cm, rotate the tube 90° anticlockwise, advance again', 'Push harder', 'Remove the laryngoscope first',
        'Use a larger tube'],
      answer: 0,
      explain: 'The tube bevel usually catches on the right arytenoid. Turning it anticlockwise brings the bevel round so the tip leads through. Removing the laryngoscope makes it worse (the tongue falls back); a smaller tube catches less, a larger one more.',
    },
    // ---------------- Video laryngoscopy ----------------
    {
      topic: 'Video laryngoscopy',
      q: 'Hyperangulated video blade: you have a perfect grade 1 view, the glottis fills the screen, but the tube keeps sliding below the glottis toward the arytenoids. Most likely cause?',
      options: ['The blade is too close / fully seated: pull back so the glottis sits in the upper half of the screen', 'The patient needs a larger tube',
        'The view is actually grade 3', 'The cuff is inflated'],
      answer: 0,
      explain: '"Seeing is not intubating." Too close to the larynx, the tube cannot make the turn up to the glottis. Withdrawing slightly gives room and a better angle of approach.',
    },
    {
      topic: 'Video laryngoscopy',
      q: 'Which stylet shape suits a hyperangulated video blade?',
      options: ['Shaped to follow the blade\'s curve (about 60–90°), or a dedicated rigid stylet', 'A straight stylet', 'A gentle 35° "hockey stick" bend', 'No stylet'],
      answer: 0,
      explain: 'The tube must follow the blade around the tongue and then point up to the glottis. A hockey-stick bend suits a Macintosh-shaped blade; on a hyperangulated blade it aims too low, and an unstyletted tube cannot make the turn.',
    },
    {
      topic: 'Video laryngoscopy',
      q: 'Why look in the patient\'s mouth, not at the screen, while introducing a styletted tube with a video laryngoscope?',
      options: ['A rigid tube pushed in blind can tear the tonsillar pillar or palate', 'The screen is not on yet',
        'To check the cuff', 'To see the cords directly'],
      answer: 0,
      explain: 'The camera only shows the larynx. Until the tube tip appears on the screen it is travelling unseen past the soft palate and tonsillar pillars — pharyngeal injuries are a known complication of video laryngoscopy.',
    },
    {
      topic: 'Video laryngoscopy',
      q: 'During a full-stomach RSI with a video Macintosh blade, vomit covers the camera: the screen is a brown blur. Suction does not clear it. Best option?',
      options: ['Look directly past the blade into the mouth (Macintosh shape allows it), suction, and intubate', 'Keep watching the screen until it clears',
        'Push the tube in the midline blindly', 'Switch to a hyperangulated blade first'],
      answer: 0,
      explain: 'A soiled lens does not clear itself. The advantage of a Macintosh-shaped video blade is that it doubles as a direct laryngoscope. A hyperangulated blade would only soil again in a flooded pharynx.',
    },
    // ---------------- Special patients ----------------
    {
      topic: 'Special patients',
      q: 'Trauma patient in a cervical collar, unstable C5 fracture. In what order do you prepare?',
      options: ['Assistant holds the head in line first, then open the collar front, keep the head neutral during laryngoscopy',
        'Open the collar, then extend the head for the best view', 'Leave the collar fully closed during laryngoscopy', 'Sniffing position with a pillow'],
      answer: 0,
      explain: 'Manual in-line stabilisation replaces the collar\'s protection before it is opened; the front must come off or the mouth will not open. Expect a worse view and plan BURP, a bougie and a video laryngoscope — not extension.',
    },
    {
      topic: 'Special patients',
      q: 'Rapid sequence induction. Two minutes after the drugs, SpO₂ falls from 99 % to 91 % after a failed first attempt. What do you do?',
      options: ['Gentle, low-pressure bag-mask ventilation to reoxygenate, then reattempt', 'Second attempt immediately — no bag-mask in a full stomach',
        'Wake the patient by waiting for the drugs to wear off', 'Cricoid pressure harder and wait'],
      answer: 0,
      explain: 'In a full stomach, avoid bag-mask ventilation before the tube only while the saturation is fine. Once it falls, oxygenation comes first: gentle breaths with low pressures limit gastric inflation.',
    },
    // ---------------- Confirmation ----------------
    {
      topic: 'Confirmation',
      q: 'After intubation the capnogram shows three small humps, then a flat line. Breath sounds were "heard on both sides". What is the tube\'s position?',
      options: ['The oesophagus: take it out, oxygenate, try again', 'The trachea, with a leak', 'The right main bronchus',
        'The trachea in a patient with low cardiac output'],
      answer: 0,
      explain: 'No trace = wrong place. Gas in the stomach from mask ventilation can give a few small humps that fade. Breath sounds transmitted from the stomach mislead often. A tracheal tube gives a sustained trace breath after breath (low but present even in cardiac arrest with good compressions).',
    },
    {
      topic: 'Confirmation',
      q: 'A 60 kg woman is intubated with the tube at 26 cm at the teeth. Airway pressure is high and breath sounds are quiet on the left. Next step?',
      options: ['Deflate the cuff, withdraw to about 21 cm, re-check breath sounds and pressures', 'Increase the tidal volume',
        'Suction the left lung', 'Remove the tube and re-intubate'],
      answer: 0,
      explain: 'A tube too deep usually enters the right main bronchus: one-lung ventilation with high pressures and a quiet left chest. About 21 cm at the teeth is a usual starting depth for a woman (23 cm for a man).',
    },
    // ---------------- Failure ----------------
    {
      topic: 'When it fails',
      q: 'Three laryngoscopy attempts by an experienced anaesthetist have failed. Bag-mask ventilation works, SpO₂ 95 %. What is the next step?',
      options: ['Declare failed intubation and insert a supraglottic airway (Plan B)', 'A fourth attempt by the same operator with the same blade',
        'Immediate surgical airway', 'Keep bag-mask ventilating until the surgery finishes'],
      answer: 0,
      explain: 'Guidelines limit laryngoscopy to 3 attempts (+1 by a more experienced colleague). Each attempt swells the airway. Plan B — a supraglottic airway — maintains oxygenation while you stop and think. Front-of-neck access is for when you cannot oxygenate.',
    },
    {
      topic: 'When it fails',
      q: 'A second-generation supraglottic airway is in after failed intubation. It ventilates well, SpO₂ 97 %, the surgery is elective. What is the most appropriate decision?',
      options: ['Stop and think: usually wake the patient; intubating through the device with a fibrescope is an option for experienced hands',
        'Remove it and try laryngoscopy again', 'Proceed with surgery regardless of type and length', 'Perform a cricothyrotomy to secure the airway'],
      answer: 0,
      explain: 'Once oxygenation is secure, the emergency is over. Waking the patient is often the safest choice for elective surgery; proceeding on the supraglottic airway or intubating through it depends on the surgery, the risk of aspiration and the team\'s skills.',
    },
    {
      topic: 'When it fails',
      q: 'Failed intubation, the supraglottic airway does not ventilate, two-person bag-mask fails, SpO₂ 74 % and falling. What now?',
      options: ['Declare "can\'t intubate, can\'t oxygenate" and perform front-of-neck access (scalpel–bougie–tube)', 'Another attempt at laryngoscopy',
        'A different supraglottic airway, then wait', 'Wake the patient with reversal and keep trying bag-mask'],
      answer: 0,
      explain: 'CICO: when every upper-airway route fails to oxygenate, the next step is front-of-neck access. Delay, not the procedure, is the usual cause of harm. Ensure full neuromuscular block; reversal is not a reliable rescue.',
    },
  ],
};
