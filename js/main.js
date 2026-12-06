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

    // Light carried on the scope tip (it moves with the camera).
    const tipLight = new THREE.PointLight(0xfff4e8, cfg.light.intensity, 0, cfg.light.decay);
    camera.add(tipLight);
    scene.add(new THREE.AmbientLight(0xffffff, 0.04)); // tiny fill light so nothing is pitch black

    FOB.Input.init();
    FOB.Hud.init();
    FOB.Touch.init(cfg.scope);
    FOB.Effects.init();

    // ---- One "case" = route + nostril + patient + scenario, chosen in the menu ----
    let airway = null, scope = null;
    const loadCase = (choice) => {
      if (airway) airway.dispose();
      const c = FOB.Anatomy.build(choice);
      airway = FOB.Airway.create(scene, c);
      const scopeCfg = { ...cfg.scope, ...c.scope }; // child case → smaller scope
      scope = FOB.Scope.create(airway, scopeCfg);
      // A child's tip light doesn't need to reach as far; keep brightness similar up close.
      tipLight.intensity = cfg.light.intensity * (c.k < 1 ? 0.6 : 1);
      FOB.Hud.setRoute(c.label);
      FOB.Effects.setCase(c, scene);
      document.body.classList.toggle('fluid', !!c.fluid);
      FOB.debug = { scene, camera, airway, scope, renderer, loadCase, kase: c }; // for the browser console (F12)
    };

    const reset = () => { if (scope) { FOB.Touch.cancelLever(); scope.reset(); FOB.Effects.level = 0; } };
    // Nothing may stay "pressed" across the menu: the operator starts every case hands-off.
    const releaseAll = () => { FOB.Input.clear(); FOB.Touch.releaseAll(); FOB.Main.mouseSuction = false; };
    const openMenu = () => { if (!FOB.Menu.visible) { releaseAll(); FOB.Menu.show(!!scope); } };

    FOB.Menu.init((choice) => { releaseAll(); loadCase(choice); }, releaseAll);
    FOB.Input.onPress('KeyR', () => { if (!FOB.Menu.visible) reset(); });
    FOB.Input.onPress('KeyM', openMenu);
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
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
      if (FOB.Touch.enabled) FOB.Touch.drawKnob();
    });

    // Animation loop: runs every screen refresh.
    const clock = new THREE.Clock();
    renderer.setAnimationLoop(() => {
      const dt = Math.min(clock.getDelta(), 0.1); // seconds since last frame (capped)
      if (scope && !FOB.Menu.visible) {
        const cmd = FOB.Main.combine(FOB.Input.getCommand(), FOB.Touch.getCommand());
        if (FOB.Main.mouseSuction) cmd.suction = true;
        scope.update(dt, cmd);
        FOB.Effects.update(dt, scope, cmd.suction);
        FOB.Hud.update(scope);
        FOB.Touch.update(scope);
      }
      if (scope) scope.applyToCamera(camera);
      renderer.render(scene, camera); // (shows the case behind the menu, too)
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
