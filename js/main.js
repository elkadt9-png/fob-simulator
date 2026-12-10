// main.js — sets up the 3D scene, the start menu, and runs the animation loop.
//
// Three.js basics in one breath:
//   scene    = the 3D world (the airway lives here)
//   camera   = the eye we look through (here: the scope tip)
//   renderer = draws the scene, as seen by the camera, onto the page ~60 times per second

window.FOB = window.FOB || {};

FOB.Main = {
  start() {
    const cfg = FOB.config;
    document.getElementById('loading').style.display = 'none';

    // Renderer: draws into the #app box.
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)); // cap for phone performance
    renderer.setSize(window.innerWidth, window.innerHeight);
    document.getElementById('app').appendChild(renderer.domElement);

    // Scene with a black background.
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000000);

    // Camera = the scope tip.
    const camera = new THREE.PerspectiveCamera(
      cfg.camera.fov, window.innerWidth / window.innerHeight, cfg.camera.near, cfg.camera.far
    );
    scene.add(camera);

    // Light carried on the scope tip (it moves with the camera): a wide cone shining ahead
    // (like the scope's light guides) plus a weaker glow all round for the walls beside the tip.
    const L = cfg.light;
    const tipSpot = new THREE.SpotLight(0xfff1e0, L.intensity * L.spread, 0, THREE.MathUtils.degToRad(70), 1, L.decay);
    tipSpot.position.set(0, 0, 0);
    tipSpot.target.position.set(0, 0, -1);           // points where the camera looks
    camera.add(tipSpot, tipSpot.target);
    const tipGlow = new THREE.PointLight(0xfff1e0, L.intensity * (1 - L.spread), 0, L.decay);
    camera.add(tipGlow);
    scene.add(new THREE.AmbientLight(0xffffff, 0.02)); // tiny fill light so nothing is pitch black

    // The round bronchoscope picture (step 3).
    FOB.ScopeView.init(renderer, cfg.view);
    FOB.ScopeView.resize(camera);

    FOB.Input.init();
    FOB.Hud.init();
    FOB.Touch.init(cfg.scope);
    FOB.Effects.init();
    FOB.Debris.init(scene);
    FOB.Jaw.init();
    FOB.Awake.init();
    FOB.Contact.init(cfg.contact);
    FOB.Labels.init();
    FOB.Monitor.init((kind) => FOB.Session.finish(kind));
    FOB.TubeStep.init();

    // ---- One "case" = route + nostril + patient + scenario, chosen in the menu ----
    let airway = null, scope = null, lastChoice = null;
    const loadCase = (choice) => {
      lastChoice = choice;
      if (airway) airway.dispose();
      const c = FOB.Anatomy.build(choice);
      airway = FOB.Airway.create(scene, c);
      const scopeCfg = { ...cfg.scope, ...c.scope }; // child case → smaller scope
      scope = FOB.Scope.create(airway, scopeCfg);
      // A child's tip light doesn't need to reach as far; keep brightness similar up close.
      const lk = c.k < 1 ? 0.6 : 1;
      tipSpot.intensity = L.intensity * L.spread * lk;
      tipGlow.intensity = L.intensity * (1 - L.spread) * lk;
      FOB.Hud.setRoute(c.label);
      FOB.Effects.setCase(c, scene);
      FOB.Debris.setCase(c, airway);
      FOB.Jaw.setCase(c, airway);
      document.body.classList.toggle('flush', !!c.flush);
      FOB.Awake.setCase(c, airway);
      FOB.Contact.reset(c);
      FOB.Lesion.setCase(c);
      FOB.Labels.setCase(airway, c);
      FOB.Session.setCase(c);
      FOB.Monitor.setCase(c);
      document.body.classList.toggle('fluid', !!c.fluid);
      FOB.debug = { scene, camera, airway, scope, renderer, loadCase, kase: c }; // for the browser console (F12)
    };

    const reset = () => { if (scope) { FOB.Touch.cancelLever(); scope.reset(); FOB.Effects.restart(); FOB.Debris.reset(); FOB.Jaw.reset(); FOB.Contact.reset(); FOB.Lesion.reset(); FOB.Session.reset(); FOB.Monitor.restart(); FOB.Awake.setCase(FOB.debug.kase, airway); } };   // (Awake: counters, numbness and the prepared dose start again)
    // Nothing may stay "pressed" across the menu: the operator starts every case hands-off.
    const releaseAll = () => { FOB.Input.clear(); FOB.Touch.releaseAll(); FOB.Main.mouseSuction = false; };
    FOB.Main.releaseAll = releaseAll;   // (the end screen uses it too)
    FOB.Main.debug = () => ({ scope, airway });
    // R3b batch 4 (deviated septum): withdraw and go through the OTHER nostril. Same patient (c.carry keeps the
    // septum's side), same clock, same score so far; +30 s to withdraw, re-lubricate and spray the other side.
    FOB.Main.switchNostril = () => {
      if (!scope || !lastChoice || !FOB.debug.kase.nasal) return;
      const S = FOB.Session, C = FOB.Contact, Mo = FOB.Monitor, A = FOB.Awake, old = FOB.debug.kase;
      const keep = { time: S.time + 30, started: S.started, contacts: C.contacts, injuries: C.injuries, P: Mo.P, shown: Mo.shown,
        minSpo2: Mo.minSpo2, attempts: Mo.attempts, mg: A.mg, coughs: A.coughs, gags: A.gags, numb: { ...A.numb },
        oeso: FOB.Jaw.oesoEntries, switches: (old.switches || 0) + 1 };
      releaseAll();
      loadCase({ ...lastChoice, side: old.side === 'right' ? 'left' : 'right', carry: old.carry });
      const c = FOB.debug.kase;
      c.switches = keep.switches;
      Object.assign(S, { time: keep.time, started: keep.started });
      Object.assign(C, { contacts: keep.contacts, injuries: keep.injuries });
      Object.assign(FOB.Lesion, { contacts: keep.contacts, injuries: keep.injuries });
      Object.assign(Mo, { P: keep.P, shown: keep.shown, minSpo2: keep.minSpo2, attempts: keep.attempts, lastContacts: keep.contacts });
      delete keep.numb.nose;                                  // the other nostril is not numb yet
      Object.assign(A, { mg: keep.mg, coughs: keep.coughs, gags: keep.gags, numb: keep.numb });
      FOB.Jaw.oesoEntries = keep.oeso;
      A.say(`Scope out — lubricated and into the ${c.side.toUpperCase()} nostril (+30 s)`, 'info');
    };   // for testing from the browser console only
    const openMenu = () => { if (!FOB.Menu.visible) { releaseAll(); FOB.Session.hide(); FOB.Menu.show(!!scope); } };
    // End screen buttons: Try again = reset the same case; New case = menu.
    FOB.Session.init(() => { releaseAll(); reset(); }, openMenu);

    FOB.Menu.init((choice) => { releaseAll(); loadCase(choice); }, releaseAll);
    FOB.Prep.init();   // R4a: preparation screen before an awake case (opened by the menu's Start)
    // Manual / anatomy panel: nothing stays pressed while reading; the loop below pauses.
    FOB.Docs.init(releaseAll);
    FOB.Input.onPress('KeyR', () => { if (!FOB.Menu.visible) reset(); });
    FOB.Input.onPress('KeyM', openMenu);
    FOB.Input.onPress('KeyO', () => FOB.Monitor.mask());   // mask ventilation (asleep)
    // L / Labels button: anatomical labels on / off.
    const toggleLabels = () => { if (!FOB.Menu.visible) FOB.Labels.toggle(); };
    FOB.Input.onPress('KeyL', toggleLabels);
    document.getElementById('labels-btn').addEventListener('click', toggleLabels);
    // A / Spray button: lidocaine spray (awake patient).
    const spray = () => { if (scope && !FOB.Menu.visible) FOB.Awake.spray(scope); };
    FOB.Input.onPress('KeyA', spray);
    // W / Flush button: 5 mL saline down the working channel (thick secretions, R3b).
    const flush = () => { if (scope && !FOB.Menu.visible) FOB.Effects.flush(scope); };
    FOB.Input.onPress('KeyW', flush);
    document.getElementById('flush-btn').addEventListener('click', flush);
    document.getElementById('t-flush').addEventListener('pointerdown', (e) => { e.preventDefault(); flush(); });
    // J / Jaw thrust button: the assistant lifts the jaw (on until pressed again) — jaw.js, R3b batch 3.
    const jaw = () => { if (scope && !FOB.Menu.visible) FOB.Jaw.toggle(); };
    FOB.Input.onPress('KeyJ', jaw);
    document.getElementById('jaw-btn').addEventListener('click', jaw);
    document.getElementById('t-jaw').addEventListener('pointerdown', (e) => { e.preventDefault(); jaw(); });
    document.getElementById('spray-btn').addEventListener('click', spray);
    document.getElementById('t-spray').addEventListener('pointerdown', (e) => { e.preventDefault(); spray(); });
    // F: fibreoptic honeycomb on / off (off looks like a video scope).
    FOB.Input.onPress('KeyF', () => {
      const u = FOB.ScopeView.material.uniforms.fiber;
      u.value = u.value > 0 ? 0 : cfg.view.fiberPattern || 0.18;
    });
    FOB.Touch.onReset = reset;
    document.getElementById('menu-btn').addEventListener('click', openMenu);

    // Suction button for the mouse: works while the button is held down.
    const sBtn = document.getElementById('suction-btn');
    const sOn = (e) => { e.preventDefault(); FOB.Main.mouseSuction = true; sBtn.classList.add('down'); };
    const sOff = () => { FOB.Main.mouseSuction = false; sBtn.classList.remove('down'); };
    sBtn.addEventListener('pointerdown', sOn);
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((t) => sBtn.addEventListener(t, sOff));
    FOB.Menu.show(false);

    // Ctrl is the "tip down" key, and Ctrl+W closes the browser tab (the page can't block
    // that). So once the scope is in the airway, ask "Leave site?" before closing/reloading.
    window.addEventListener('beforeunload', (e) => {
      if (scope && scope.insertionDepth !== null) { e.preventDefault(); e.returnValue = ''; }
    });

    // Keep the picture the right shape when the window is resized.
    window.addEventListener('resize', () => {
      renderer.setSize(window.innerWidth, window.innerHeight);
      FOB.ScopeView.resize(camera);
      if (FOB.Touch.enabled) FOB.Touch.drawKnob();
    });

    // Animation loop: runs every screen refresh.
    const clock = new THREE.Clock();
    renderer.setAnimationLoop(() => {
      const dt = Math.min(clock.getDelta(), 0.1); // seconds since last frame (capped)
      if (scope && !FOB.Menu.visible && !FOB.Session.visible && !FOB.Docs.visible && !FOB.TubeStep.visible) {
        const cmd = FOB.Main.combine(FOB.Input.getCommand(), FOB.Touch.getCommand());
        if (FOB.Main.mouseSuction) cmd.suction = true;
        scope.update(dt, cmd);
        FOB.Debris.update(dt, scope, cmd.suction);
        FOB.Jaw.update(dt, scope);
        FOB.Effects.update(dt, scope, cmd.suction);
        FX.suction(!!cmd.suction);                 // hiss + gurgle while suction is held (fx.js)
        FOB.Awake.update(dt, scope);
        FOB.Contact.update(dt, scope);
        FOB.Lesion.update(dt, scope);
        FOB.Session.update(dt, scope);
        FOB.Monitor.update(dt, scope);
        FOB.Hud.update(scope);
        FOB.Touch.update(scope);
      } else FX.suction(false);                    // menu / end screen / reading page: stop the suction sound
      if (scope) { scope.applyToCamera(camera); FOB.Awake.applyShake(camera); FOB.Labels.update(dt, camera); }
      FOB.ScopeView.render(scene, camera); // (shows the case behind the menu, too)
    });
  },

  // Keyboard and touch can both be used; add them together (each limited to -1 … +1).
  combine(keys, touch) {
    if (!touch) return keys;
    const lim = (v) => Math.max(-1, Math.min(1, v));
    return {
      flex: lim(keys.flex + touch.flex),
      rotate: lim(keys.rotate + touch.rotate),
      advance: lim(keys.advance + touch.advance),
      flexTarget: touch.flexTarget,
      suction: keys.suction || touch.suction,
    };
  },
};
