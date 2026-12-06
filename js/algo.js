// algo.js — the interactive difficult-airway flowcharts on algorithm.html.
//
// Each algorithm is DATA: a list of boxes ("nodes", with a position on a 760-wide drawing)
// and arrows ("edges"). This file draws them as an SVG, opens a detail card when a box is
// tapped, and runs "Guide me" mode (one box at a time, with Yes / No buttons, the path lit up).
//
// The wording is our own short summary of the guidelines — see the sources on the page.
// To fix a clinical detail, edit the text in ASA or DAS below.

(function () {
  const KINDS = {
    info:     { c: '#6aa8ff', fill: '#14243a', name: 'Plan / prepare' },
    action:   { c: '#3fd0b0', fill: '#10302b', name: 'Do this' },
    question: { c: '#f5c542', fill: '#352b10', name: 'Decision' },
    caution:  { c: '#ff9f5a', fill: '#372212', name: 'Options / caution' },
    danger:   { c: '#ff6068', fill: '#3a1418', name: 'Emergency' },
    success:  { c: '#63dd84', fill: '#122f1b', name: 'Success' },
    plan:     { c: '#4fd17a', fill: '#12301d', name: 'Plan', swatch: 'linear-gradient(90deg,#4fd17a,#3fc6e0,#b48cff,#ff6068)' },
    say:      { c: '#ff7eb6', fill: '#3a1529', name: 'Say it out loud' },
  };

  // ---------------------------------------------------------------------------------------
  // ASA 2022 — adult difficult airway algorithm (simplified)
  // ---------------------------------------------------------------------------------------
  const ASA = {
    height: 1010,
    start: 'assess',
    nodes: {
      assess: { x: 130, y: 10, w: 500, h: 74, kind: 'info', title: '1  Assess & prepare',
        lines: ['Could mask, SGA, intubation or front-of-neck be hard?', 'Aspiration risk · apnoea tolerance · cooperation'],
        body: `<p>Before any airway, think about what could go wrong and how much it would matter:</p>
          <ul><li>Difficult <b>face-mask</b> ventilation</li><li>Difficult <b>supraglottic airway</b> (SGA) placement or ventilation</li>
          <li>Difficult <b>laryngoscopy / intubation</b></li><li>Difficult <b>front-of-neck</b> access (obesity, radiation, tumour…)</li>
          <li><b>Aspiration</b> risk</li><li>How long the patient can tolerate <b>apnoea</b> (low reserve: obesity, pregnancy, children, critical illness)</li>
          <li>Patient <b>cooperation</b> and consent</li></ul>
          <p>Review the plan with the team: equipment and monitoring checked, roles assigned, backup and rescue plans.</p>
          <div class="why"><b>Oxygen throughout:</b> low- or high-flow nasal oxygen and head-up position; consider non-invasive ventilation during pre-oxygenation.</div>`,
        next: [{ label: 'Next', to: 'decide' }] },

      decide: { x: 180, y: 110, w: 400, h: 64, kind: 'question', title: '2  Awake intubation needed?',
        lines: ['Suspected difficult intubation + a red flag? (tap)'],
        body: `<p>ASA suggests an <b>awake intubation</b> when difficult intubation is suspected <b>and</b> at least one of these applies. Try it:</p>
          <div class="checker">
            <label><input type="checkbox" data-c="base"> <span><b>Difficult intubation suspected</b></span></label>
            <label><input type="checkbox" data-c="f"> Difficult ventilation expected (face mask or SGA)</label>
            <label><input type="checkbox" data-c="f"> Increased risk of aspiration</label>
            <label><input type="checkbox" data-c="f"> Unlikely to tolerate even a brief apnoea</label>
            <label><input type="checkbox" data-c="f"> Emergency front-of-neck rescue expected to be difficult</label>
            <div class="verdict asleep" id="verdict">Induction of anaesthesia is reasonable (with a plan for difficulty).</div>
          </div>
          <div class="why">Uncooperative patients and children may make awake intubation impossible; intubation after induction may then be the safest choice.</div>`,
        next: [{ label: 'Yes: awake', to: 'awake' }, { label: 'No: induce', to: 'induce' }] },

      awake: { x: 20, y: 210, w: 330, h: 64, kind: 'action', title: 'Awake intubation',
        lines: ['Flexible scope, videolaryngoscope, others', 'Topical anaesthesia, light sedation'],
        body: `<p>Techniques: <b>flexible bronchoscope</b> (what this simulator trains), videolaryngoscopy, direct laryngoscopy, combined techniques,
          retrograde wire-aided intubation. Keep oxygen going.</p>
          <div class="why">Practise it: start menu &rarr; <b>Patient state: Awake</b>. Spray as you go and pass the cords as they open.</div>`,
        next: [{ label: 'Next', to: 'awakeOK' }] },

      awakeOK: { x: 20, y: 300, w: 205, h: 60, kind: 'question', title: 'Tube in?', lines: ['Check capnography'],
        body: `<p>Did the awake intubation succeed? Confirm with <b>capnography / end-tidal CO&#8322;</b>.</p>`,
        next: [{ label: 'Yes', to: 'okA' }, { label: 'No', to: 'awakeFail' }] },
      okA: { x: 240, y: 306, w: 110, h: 48, kind: 'success', title: '✓ Confirmed', lines: [], body: CONFIRM(), next: [{ label: 'Afterwards', to: 'after' }] },

      awakeFail: { x: 20, y: 390, w: 330, h: 96, kind: 'caution', title: 'Awake attempt failed',
        lines: ['Postpone & return with resources', 'Try another awake technique', 'Awake invasive airway (cric / trach)', 'Unstable? Induce with FONA ready'],
        body: `<ul><li><b>Postpone</b> the case and return with the right people, equipment and preparation</li>
          <li>Try an <b>alternative awake technique</b></li><li><b>Awake elective invasive airway</b> (e.g. tracheostomy, cricothyrotomy)</li>
          <li>Other anaesthetic techniques (e.g. regional)</li>
          <li>If the patient is <b>unstable</b> or the airway can't wait: induce anaesthesia <b>with an emergency invasive airway prepared</b></li></ul>`,
        next: [{ label: 'Unstable: induce', to: 'induce' }, { label: 'Start again', to: 'assess' }] },

      induce: { x: 410, y: 210, w: 330, h: 64, kind: 'action', title: 'Induce anaesthesia',
        lines: ['Pre-oxygenate · nasal O₂ · head up', 'Plan your sequence of devices'],
        body: `<ul><li>Pre-oxygenate; keep <b>nasal oxygen</b> running during apnoea; head elevated</li>
          <li>Decide your <b>preferred sequence of devices</b> before you start</li>
          <li>Videolaryngoscopy is an option for the first attempt</li></ul>`,
        next: [{ label: 'Next', to: 'first' }] },

      first: { x: 410, y: 300, w: 205, h: 60, kind: 'question', title: 'First attempt OK?', lines: ['Check capnography'],
        body: `<p>Was the first intubation attempt successful (confirmed with capnography)?</p>`,
        next: [{ label: 'Yes', to: 'okB' }, { label: 'No', to: 'help' }] },
      okB: { x: 630, y: 306, w: 110, h: 48, kind: 'success', title: '✓ Confirmed', lines: [], body: CONFIRM(), next: [{ label: 'Afterwards', to: 'after' }] },

      help: { x: 410, y: 390, w: 330, h: 74, kind: 'caution', title: 'Call for help · optimise oxygen',
        lines: ['Consider waking the patient', 'or restoring spontaneous breathing'],
        body: `<ul><li><b>Call for help</b> and get the difficult airway trolley</li><li><b>Optimise oxygenation</b>; mask-ventilate between attempts when feasible</li>
          <li>Decide whether <b>waking the patient</b> or <b>restoring spontaneous breathing</b> is the best move</li>
          <li>Use an algorithm or cognitive aid</li><li>Keep track of <b>time, attempts and SpO&#8322;</b></li></ul>`,
        next: [{ label: 'Next', to: 'vent' }] },

      vent: { x: 410, y: 490, w: 205, h: 60, kind: 'question', title: 'Can you ventilate?', lines: ['Mask or SGA adequate?'],
        body: `<p>Is <b>face-mask or SGA ventilation adequate</b>? Judge by the <b>capnography trace</b>, chest movement and SpO&#8322;.</p>`,
        next: [{ label: 'Yes: non-emergency', to: 'nonEm' }, { label: 'No: emergency', to: 'emerg' }] },

      nonEm: { x: 20, y: 580, w: 330, h: 120, kind: 'action', title: 'Non-emergency pathway',
        lines: ['Alternative intubation approaches:', 'Videolaryngoscope · bougie / stylet', 'Other blade · intubating SGA ± scope', 'Flexible scope · lighted stylet', 'Limit: ~3 per device + 1 by expert'],
        body: `<p>You can oxygenate, so there is time. Try <b>alternative approaches</b>:</p>
          <ul><li>Videolaryngoscopy (incl. hyperangulated), alternative blades</li><li>Introducer / bougie, rigid or intubating stylets</li>
          <li>Intubating SGA, with or without flexible bronchoscope guidance</li><li>Flexible bronchoscopy, lighted stylet</li>
          <li>External laryngeal manipulation; <b>combination</b> techniques</li></ul>
          <div class="why"><b>Limit attempts.</b> A reasonable approach: up to <b>3 attempts per technique</b> (mask, SGA, tube) plus <b>1</b> by a more skilled clinician.
          Repeated attempts cause bleeding and swelling that can turn "can ventilate" into "can't".</div>`,
        next: [{ label: 'Next', to: 'nonEmOK' }] },

      nonEmOK: { x: 20, y: 730, w: 205, h: 60, kind: 'question', title: 'Intubated?', lines: ['Check capnography'],
        body: `<p>Did an alternative approach work?</p>`,
        next: [{ label: 'Yes', to: 'okC' }, { label: 'No', to: 'nonEmFail' }] },
      okC: { x: 240, y: 736, w: 110, h: 48, kind: 'success', title: '✓ Confirmed', lines: [], body: CONFIRM(), next: [{ label: 'Afterwards', to: 'after' }] },

      nonEmFail: { x: 20, y: 820, w: 330, h: 80, kind: 'caution', title: 'Still not intubated',
        lines: ['Wake up / postpone (return awake)', 'Carry on with mask or SGA', 'Invasive airway'],
        body: `<ul><li><b>Wake the patient</b> / postpone, and return with resources (e.g. awake intubation)</li>
          <li><b>Proceed</b> with surgery on face mask or SGA (only if ventilation is not a problem)</li>
          <li><b>Invasive airway</b></li></ul>
          <div class="why">If ventilation starts to fail at any point, switch to the emergency pathway.</div>`,
        next: [{ label: 'Ventilation failing', to: 'emerg' }, { label: 'Start again', to: 'assess' }] },

      emerg: { x: 410, y: 580, w: 330, h: 74, kind: 'danger', title: 'Emergency pathway',
        lines: ['Insert / optimise an SGA', 'Size, design, position, 2nd generation'],
        body: `<p>Cannot ventilate adequately: <b>help, now</b>. Rescue oxygenation with a <b>supraglottic airway</b>:</p>
          <ul><li>Consider size, design, repositioning, first vs second generation</li>
          <li>Optimise: suction, muscle relaxation, repositioning</li><li>Face mask: oral / nasal airway, two-hand grip</li>
          <li>Think of other causes: laryngospasm, bronchospasm</li></ul>`,
        next: [{ label: 'Next', to: 'emVent' }] },

      emVent: { x: 410, y: 680, w: 205, h: 60, kind: 'question', title: 'Ventilating now?', lines: ['Capnography trace?'],
        body: `<p>Has the SGA restored adequate ventilation?</p>`,
        next: [{ label: 'Yes: non-emergency', to: 'nonEm' }, { label: 'No: invasive airway', to: 'fona' }] },

      fona: { x: 410, y: 780, w: 330, h: 100, kind: 'danger', title: 'Emergency invasive airway',
        lines: ['Surgical cric (scalpel-bougie)', 'Needle / large-bore cannula cric', 'Surgical tracheostomy', 'Consider ECMO'],
        body: `<p>Cannot intubate, cannot ventilate. Do it <b>as quickly as possible</b>, by the person <b>trained</b> in it whenever possible:</p>
          <ul><li>Surgical cricothyrotomy (e.g. scalpel-bougie technique)</li><li>Needle cricothyrotomy with <b>pressure-regulated</b> ventilation</li>
          <li>Large-bore cannula cricothyrotomy (incl. Seldinger)</li><li>Surgical tracheostomy</li></ul>
          <p>If one approach fails, go to an alternative. Start <b>ECMO</b> when appropriate and available.</p>
          <div class="why">Coming soon in this app: a surgical cricothyrotomy simulator.</div>`,
        next: [{ label: 'Afterwards', to: 'after' }] },

      after: { x: 130, y: 930, w: 500, h: 70, kind: 'info', title: 'Afterwards (every pathway)',
        lines: ['Extubation plan · post-extubation care', 'Tell the patient · document · debrief'],
        body: `<p><b>Extubation strategy</b> (a difficult intubation is often a difficult extubation):</p>
          <ul><li>Assess readiness; skilled help present; right time and place</li><li>Consider an airway exchange catheter or SGA as a guide for re-intubation (sparingly in children)</li>
          <li>Weigh awake extubation vs deep; consider elective tracheostomy; oxygen throughout</li></ul>
          <p><b>Follow-up:</b> tell the patient (or family) about the difficulty, document it clearly, team debrief, encourage registering with a difficult-airway registry.</p>`,
        next: [{ label: 'Start again', to: 'assess' }] },
    },
    edges: [
      ['assess', 'decide', [[380, 84], [380, 110]]],
      ['decide', 'awake', [[180, 142], [185, 142], [185, 210]], 'Yes'],
      ['decide', 'induce', [[580, 142], [575, 142], [575, 210]], 'No'],
      ['awake', 'awakeOK', [[185, 274], [185, 287], [122, 287], [122, 300]]],
      ['awakeOK', 'okA', [[225, 330], [240, 330]], ''],
      ['awakeOK', 'awakeFail', [[122, 360], [122, 390]], 'No'],
      ['induce', 'first', [[575, 274], [575, 287], [512, 287], [512, 300]]],
      ['first', 'okB', [[615, 330], [630, 330]], ''],
      ['first', 'help', [[512, 360], [512, 390]], 'No'],
      ['help', 'vent', [[512, 464], [512, 490]]],
      ['vent', 'nonEm', [[410, 520], [185, 520], [185, 580]], 'Yes'],
      ['vent', 'emerg', [[512, 550], [512, 580]], 'No'],
      ['emerg', 'emVent', [[512, 654], [512, 680]]],
      ['emVent', 'nonEm', [[410, 710], [378, 710], [378, 640], [350, 640]], 'Yes'],
      ['emVent', 'fona', [[512, 740], [512, 780]], 'No'],
      ['nonEm', 'nonEmOK', [[122, 700], [122, 730]]],
      ['nonEmOK', 'okC', [[225, 760], [240, 760]], ''],
      ['nonEmOK', 'nonEmFail', [[122, 790], [122, 820]], 'No'],
    ],
  };

  // ---------------------------------------------------------------------------------------
  // DAS 2025 — unanticipated difficult tracheal intubation in adults (simplified)
  // ---------------------------------------------------------------------------------------
  const DAS = {
    height: 760,
    start: 'prep',
    nodes: {
      prep: { x: 130, y: 10, w: 500, h: 70, kind: 'info', title: 'Before: plan, prepare, brief',
        lines: ['Videolaryngoscope + front-of-neck (eFONA) kit ready', 'Roles agreed · oxygen: facemask ± nasal O₂'],
        body: `<ul><li>Team brief: plan, roles, who is the <b>airway assistant</b></li><li>Difficult airway trolley and <b>eFONA kit</b> in the room</li>
          <li><b>Peroxygenation</b> (DAS term): oxygen before, during and after — facemask ± nasal oxygen</li>
          <li>Optimise the <b>physiologically difficult</b> patient (shock, hypoxia, obesity); ramped / head-up position</li></ul>`,
        next: [{ label: 'Start Plan A', to: 'A' }] },

      A: { x: 20, y: 110, w: 420, h: 84, kind: 'plan', c: '#4fd17a', fill: '#12301d', title: 'Plan A · Tracheal intubation',
        lines: ['Videolaryngoscope · full muscle relaxation', 'Max 3 + 1 attempts · watch the clock', 'Bougie/stylet, ELM, position, change blade'],
        body: `<ul><li><b>Use a videolaryngoscope</b></li><li>Ensure adequate <b>neuromuscular blockade</b></li><li>Be aware of <b>time</b></li></ul>
          <p>If it isn't working, consider: introducer (bougie, stylet), external laryngeal manipulation, removing cricoid force, optimising position,
          changing blade or device.</p>
          <div class="why"><b>Maximum 3 + 1 attempts</b> (the "+1" is usually understood as one more by a more experienced operator).
          The assistant counts attempts and time, hands equipment, and gets the SGA ready for Plan B. Call for help early.</div>`,
        next: [{ label: 'Success', to: 'okA' }, { label: 'Failed', to: 'decA' }] },
      okA: { x: 470, y: 120, w: 270, h: 64, kind: 'success', title: '✓ Two-point check',
        lines: ['1 Waveform capnography', '2 See the tube through the cords'],
        body: `<p>Confirm with <b>two</b> checks: a sustained <b>waveform capnography</b> trace and <b>visual confirmation</b> (on the videolaryngoscope).</p>`,
        next: [{ label: 'Start again', to: 'prep' }] },
      decA: { x: 60, y: 218, w: 340, h: 46, kind: 'say', title: 'Say it: "Failed intubation"', lines: ['eFONA kit within reach'],
        body: `<p><b>Declare failed intubation</b> out loud, so the whole team moves on together. Make sure the eFONA kit is immediately accessible.</p>`,
        next: [{ label: 'Plan B', to: 'B' }] },

      B: { x: 20, y: 290, w: 420, h: 84, kind: 'plan', c: '#3fc6e0', fill: '#0f2e36', title: 'Plan B · Supraglottic airway',
        lines: ['2nd-generation device · keep relaxed', 'Max 3 attempts', 'Change size or type of device'],
        body: `<ul><li>Use a <b>second-generation</b> supraglottic airway device (SAD)</li><li>Ensure adequate neuromuscular blockade</li>
          <li>If unsuccessful: change size, try an alternative SAD</li></ul>
          <div class="why"><b>Maximum 3 attempts.</b> Oxygen continues (facemask ± nasal). The assistant tracks attempts and time and checks the eFONA kit is ready.</div>`,
        next: [{ label: 'Ventilating', to: 'stopB' }, { label: 'Failed', to: 'decB' }] },
      stopB: { x: 470, y: 290, w: 270, h: 100, kind: 'caution', title: 'Stop, think, communicate',
        lines: ['Wake the patient up', 'Intubate through the SAD', 'Carry on without a tube', 'Planned front-of-neck airway'],
        body: `<p>Oxygenation is rescued — <b>pause</b>. As a team, choose:</p>
          <ul><li>Wake the patient up</li><li>Intubate the trachea <b>via the SAD</b> (e.g. with a flexible scope)</li><li>Proceed without intubating</li>
          <li>Front-of-neck airway (tracheostomy or cricothyroidotomy)</li></ul>`,
        next: [{ label: 'Start again', to: 'prep' }] },
      decB: { x: 60, y: 398, w: 340, h: 46, kind: 'say', title: 'Say it: "Failed SAD ventilation"', lines: ['Open the eFONA kit'],
        body: `<p><b>Declare failed SAD ventilation</b>. <b>Open</b> the eFONA kit now.</p>`,
        next: [{ label: 'Plan C', to: 'C' }] },

      C: { x: 20, y: 470, w: 420, h: 84, kind: 'plan', c: '#b48cff', fill: '#24183c', title: 'Plan C · Final facemask attempt',
        lines: ['100% O₂ · full relaxation · adequate depth', 'Oral/nasal airway · two-person technique', 'Help present or on the way'],
        body: `<ul><li>Deliver 100% oxygen</li><li>Adequate neuromuscular blockade and depth of anaesthesia</li><li>Optimise position</li>
          <li>Adjuncts: oropharyngeal and/or nasopharyngeal airway</li><li><b>Two-person</b> technique (assistant helps)</li></ul>
          <div class="why">This is the <b>final</b> attempt. The assistant opens the eFONA kit.</div>`,
        next: [{ label: 'Ventilating', to: 'stopC' }, { label: 'Failed', to: 'decC' }] },
      stopC: { x: 470, y: 470, w: 270, h: 84, kind: 'caution', title: 'Stop, think, communicate',
        lines: ['With senior input:', 'Reverse the block & wake up', 'or front-of-neck airway'],
        body: `<p>With <b>senior input</b>, consider:</p><ul><li>Reversing neuromuscular blockade and waking the patient up</li>
          <li>Front-of-neck airway (tracheostomy or cricothyroidotomy)</li></ul>`,
        next: [{ label: 'Start again', to: 'prep' }] },
      decC: { x: 40, y: 578, w: 380, h: 46, kind: 'say', title: 'Say it: "Can\'t intubate, can\'t oxygenate"',
        lines: ['CICO: go straight to Plan D'],
        body: `<p><b>Declare CICO</b>: cannot intubate, cannot oxygenate. No more attempts from above — move straight to Plan D.</p>`,
        next: [{ label: 'Plan D', to: 'D' }] },

      D: { x: 20, y: 650, w: 420, h: 100, kind: 'plan', c: '#ff6068', fill: '#3a1418', title: 'Plan D · Emergency front-of-neck',
        lines: ['Scalpel (size 10) → bougie → tube (6.0 mm)', 'Neck extended · fully paralysed · suction', 'Fails? smaller tube, longer incision,', 'change position or operator'],
        body: `<p><b>Scalpel–bougie–tube</b>: size 10 scalpel, bougie, 6.0 mm cuffed tube.</p>
          <ul><li>Maximal neck extension, full neuromuscular blockade, suction available</li>
          <li>Keep giving 100% oxygen to the upper airway</li>
          <li>If unsuccessful: smaller tube, extend the incision, change position and/or operator</li></ul>
          <div class="why">The assistant provides the kit, loads the tube onto the bougie, removes the bougie, inflates the cuff and connects capnography.
          Coming soon in this app: a cricothyrotomy simulator.</div>`,
        next: [{ label: 'Next', to: 'okD' }] },
      okD: { x: 470, y: 668, w: 270, h: 64, kind: 'success', title: '✓ Confirm ventilation', lines: ['Waveform capnography'],
        body: `<p>Confirm ventilation with <b>waveform capnography</b>.</p>`,
        next: [{ label: 'Start again', to: 'prep' }] },
    },
    edges: [
      ['prep', 'A', [[230, 80], [230, 110]]],
      ['A', 'okA', [[440, 152], [470, 152]], ''],
      ['A', 'decA', [[230, 194], [230, 218]]],
      ['decA', 'B', [[230, 264], [230, 290]]],
      ['B', 'stopB', [[440, 332], [470, 332]], ''],
      ['B', 'decB', [[230, 374], [230, 398]]],
      ['decB', 'C', [[230, 444], [230, 470]]],
      ['C', 'stopC', [[440, 512], [470, 512]], ''],
      ['C', 'decC', [[230, 554], [230, 578]]],
      ['decC', 'D', [[230, 624], [230, 650]]],
      ['D', 'okD', [[440, 700], [470, 700]], ''],
    ],
  };

  function CONFIRM() {
    return `<p>Confirm tracheal intubation with <b>capnography / end-tidal CO&#8322;</b>.</p>
      <p>Not sure where the tube is? Either remove it and ventilate, or check another way (e.g. look with a flexible scope).</p>`;
  }

  const ALGOS = { asa: ASA, das: DAS };
  const SVGNS = 'http://www.w3.org/2000/svg';
  const mk = (tag, attrs, parent) => {
    const e = document.createElementNS(SVGNS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  };

  // Draw one algorithm as an SVG.
  function draw(id) {
    const A = ALGOS[id];
    const holder = document.getElementById('chart-' + id);
    const svg = mk('svg', { viewBox: `0 0 760 ${A.height}`, role: 'img', 'aria-label': 'Flowchart' });
    const defs = mk('defs', {}, svg);
    for (const [name, col] of [['arr', '#6b7682'], ['arrOn', '#9fe39f']]) {
      const m = mk('marker', { id: `${id}-${name}`, viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' }, defs);
      mk('path', { d: 'M0,0 L10,5 L0,10 z', fill: col }, m);
    }
    A.edgeEls = [];
    for (const [from, to, pts, label] of A.edges) {
      const d = 'M' + pts.map((p) => p.join(',')).join(' L');
      const path = mk('path', { d, class: 'edge', 'marker-end': `url(#${id}-arr)` }, svg);
      A.edgeEls.push({ from, to, path });
      if (label) {
        // Put the label in the middle of the longest straight piece of the arrow.
        let best = 0;
        for (let i = 1; i < pts.length - 1; i++) {
          const L = (j) => Math.hypot(pts[j + 1][0] - pts[j][0], pts[j + 1][1] - pts[j][1]);
          if (L(i) > L(best)) best = i;
        }
        const [x1, y1] = pts[best], [x2, y2] = pts[best + 1];
        const lx = (x1 + x2) / 2, ly = (y1 + y2) / 2;
        mk('rect', { x: lx - 15, y: ly - 9, width: 30, height: 17, rx: 4, class: 'elabel-bg' }, svg);
        const t = mk('text', { x: lx, y: ly + 4, 'text-anchor': 'middle', class: 'elabel' }, svg);
        t.textContent = label;
      }
    }
    for (const key in A.nodes) {
      const n = A.nodes[key], K = { ...KINDS[n.kind], ...(n.c ? { c: n.c, fill: n.fill } : {}) };
      const g = mk('g', { class: 'node', tabindex: 0, role: 'button', 'aria-label': n.title }, svg);
      mk('rect', { x: n.x, y: n.y, width: n.w, height: n.h, rx: n.kind === 'question' ? 22 : 12, fill: K.fill, stroke: K.c }, g);
      const cx = n.x + n.w / 2;
      const lines = n.lines || [];
      const total = 18 + lines.length * 15.5;
      let y = n.y + (n.h - total) / 2 + 14;
      const t = mk('text', { x: cx, y, 'text-anchor': 'middle', class: 't' }, g);
      t.textContent = n.title;
      for (const line of lines) {
        y += 15.5;
        const l = mk('text', { x: cx, y: y + 2, 'text-anchor': 'middle', class: 'l' }, g);
        l.textContent = line;
      }
      g.addEventListener('click', () => open(id, key, false));
      g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(id, key, false); } });
      n.el = g;
    }
    holder.appendChild(svg);
    // Legend: only the kinds this algorithm uses
    const used = new Set(Object.values(A.nodes).map((n) => n.kind));
    document.getElementById('legend-' + id).innerHTML = Object.keys(KINDS).filter((k) => used.has(k))
      .map((k) => `<span style="--c:${KINDS[k].swatch || KINDS[k].c}">${KINDS[k].name}</span>`).join('');
  }

  // ---- Detail card / Guide me ----
  const sheet = document.getElementById('sheet');
  const dim = document.getElementById('dim');
  let cur = null;          // { id, key }
  let trail = [];          // keys visited in Guide me mode
  let guiding = false;

  function highlight(id) {
    const A = ALGOS[id];
    for (const k in A.nodes) {
      A.nodes[k].el.classList.toggle('sel', cur && k === cur.key);
      A.nodes[k].el.classList.toggle('trail', guiding && trail.includes(k));
    }
    for (const e of A.edgeEls) {
      const on = guiding && trail.some((k, i) => k === e.from && trail[i + 1] === e.to);
      e.path.classList.toggle('trail', on);
      e.path.setAttribute('marker-end', `url(#${id}-${on ? 'arrOn' : 'arr'})`);
    }
  }

  function open(id, key, fromGuide) {
    const A = ALGOS[id], n = A.nodes[key], K = { ...KINDS[n.kind], ...(n.c ? { c: n.c } : {}) };
    if (!fromGuide) { guiding = false; trail = []; }
    cur = { id, key };
    const stepNo = guiding ? `Step ${trail.length}` : 'Tap the buttons to follow the arrows';
    const choices = (n.next || []).map((c, i) =>
      `<button data-to="${c.to}" style="--c:${A.nodes[c.to] ? (A.nodes[c.to].c || KINDS[A.nodes[c.to].kind].c) : '#3a4046'}">${c.label} &rarr;</button>`).join('');
    sheet.innerHTML = `
      <div class="bar"><span class="kind" style="--c:${K.c}">${K.name}</span><span class="step">${stepNo}</span>
        <button class="x" aria-label="Close">&#10005;</button></div>
      <h3>${n.title.replace(/^\d\s+/, '')}</h3>
      ${n.body}
      <div class="choices">${guiding && trail.length > 1 ? '<button class="back">&larr; Back</button>' : ''}${choices}</div>
      <div class="src">${id === 'asa' ? 'Summary of ASA 2022 practice guidelines' : 'Summary of DAS 2025 guidelines'} — our own words; see sources below.</div>`;
    sheet.classList.add('open'); dim.classList.add('open');
    sheet.scrollTop = 0;
    sheet.querySelector('.x').onclick = close;
    sheet.querySelectorAll('[data-to]').forEach((b) => b.onclick = () => go(id, b.dataset.to));
    const back = sheet.querySelector('.back');
    if (back) back.onclick = () => { trail.pop(); open(id, trail[trail.length - 1], true); };
    setupChecker();
    highlight(id);
    // Keep the box in view above the card.
    // (near the top of the screen, because the card covers the lower part)
    const r = n.el.getBoundingClientRect();
    window.scrollBy({ top: r.top - (document.querySelector('.topbar')?.offsetHeight || 0) - 16, behavior: 'smooth' });
  }

  function go(id, to) {
    if (!guiding) { guiding = true; trail = [cur.key]; }
    if (to === ALGOS[id].start) trail = [];
    trail.push(to);
    open(id, to, true);
  }

  function guide(id) {
    guiding = true;
    trail = [ALGOS[id].start];
    open(id, ALGOS[id].start, true);
  }

  function close() {
    sheet.classList.remove('open'); dim.classList.remove('open');
    const id = cur && cur.id;
    cur = null; guiding = false; trail = [];
    if (id) highlight(id);
  }

  // Awake-or-asleep checker (ASA box 2)
  function setupChecker() {
    const boxes = sheet.querySelectorAll('.checker input');
    if (!boxes.length) return;
    const v = sheet.querySelector('#verdict');
    const update = () => {
      const base = sheet.querySelector('[data-c="base"]').checked;
      const any = [...sheet.querySelectorAll('[data-c="f"]')].some((b) => b.checked);
      const awake = base && any;
      v.className = 'verdict ' + (awake ? 'awake' : 'asleep');
      v.textContent = awake ? 'Consider AWAKE intubation (ASA criteria met).'
        : base ? 'Difficult intubation alone: induction may be reasonable, with a full backup plan. Any red flag above tips it to awake.'
        : 'Induction of anaesthesia is reasonable (with a plan for difficulty).';
    };
    boxes.forEach((b) => b.addEventListener('change', update));
  }

  // ---- Page wiring ----
  draw('asa');
  draw('das');
  dim.addEventListener('click', close);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && cur) { e.stopImmediatePropagation(); close(); } }, true);
  document.querySelectorAll('[data-guide]').forEach((b) => b.addEventListener('click', () => guide(b.dataset.guide)));
  const views = ['asa', 'das', 'cmp'];
  document.querySelectorAll('#switch button').forEach((b) => b.addEventListener('click', () => {
    close();
    document.querySelectorAll('#switch button').forEach((x) => x.classList.toggle('on', x === b));
    views.forEach((v) => { document.getElementById('view-' + v).hidden = v !== b.dataset.view; });
  }));
})();
