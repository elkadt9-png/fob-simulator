// main.js — sets up the 3D scene and runs the animation loop.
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

    // Airway + scope. Only the oral route is offered for now (user's choice); the nasal
    // route's data is kept in anatomy.js for later — loadRoute('nasal') would build it.
    let airway = null, scope = null;
    const loadRoute = (name) => {
      if (airway) airway.dispose();
      airway = FOB.Airway.create(scene, name);
      scope = FOB.Scope.create(airway, cfg.scope);
      FOB.Hud.setRoute(airway.name);
      FOB.debug = { scene, camera, airway, scope, renderer, loadRoute }; // for the browser console (F12)
    };
    loadRoute(cfg.startRoute);

    // Keyboard.
    FOB.Input.init();
    FOB.Input.onPress('KeyR', () => { FOB.Touch.cancelLever(); scope.reset(); });
    FOB.Hud.init();

    // Touch controls (iPhone / iPad).
    FOB.Touch.init(cfg.scope);
    FOB.Touch.onReset = () => scope.reset();

    // Ctrl is the "tip down" key, and Ctrl+W closes the browser tab (the page can't block
    // that). So once the scope is in the airway, ask "Leave site?" before closing/reloading.
    window.addEventListener('beforeunload', (e) => {
      if (scope.insertionDepth !== null) { e.preventDefault(); e.returnValue = ''; }
    });
    FOB.Hud.setRoute(airway.name);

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
      scope.update(dt, FOB.Main.combine(FOB.Input.getCommand(), FOB.Touch.getCommand()));
      scope.applyToCamera(camera);
      FOB.Hud.update(scope);
      FOB.Touch.update(scope);
      renderer.render(scene, camera);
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
    };
  },
};
