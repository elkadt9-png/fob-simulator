// config.js — every tunable number in one place.
// All distances are in MILLIMETRES, all angles in DEGREES, times in SECONDS.
// To change how the simulator feels, edit the numbers here and reload the page (F5).

// "FOB" is one shared object that all our files hang their code on.
window.FOB = window.FOB || {};

FOB.config = {
  scope: {
    advanceSpeed: 20,        // mm per second while Up/Down (or a touch button) is held
    flexSpeed: 60,           // degrees per second while Shift/Ctrl is held
    leverFollowSpeed: 240,   // degrees per second the tip follows the on-screen lever (touch)
    rotateSpeed: 90,         // degrees per second while Left/Right (or a touch button) is held
    maxFlexUp: 120,          // ASSUMPTION: tip flex range up (deg)
    maxFlexDown: 120,        // ASSUMPTION: tip flex range down (deg)
    maxRotation: 180,        // ASSUMPTION: rotation allowed each way (deg)
    bendingSectionLength: 25,// ASSUMPTION: mm; how far back the shaft "follows" the tip
    tipRadius: 2.5,          // ASSUMPTION: half of a 5.0 mm outer diameter scope
  },

  camera: {
    fov: 90,                 // (replaced at start-up by view.scopeFov below)
    near: 0.2,               // closest distance drawn (mm)
    far: 1000,               // farthest distance drawn (mm)
  },

  // The bronchoscope picture (scopeview.js).
  view: {
    scopeFov: 100,           // ASSUMPTION: field of view across the round image (deg); real scopes ~90–120°
    circleFill: 0.97,        // round image diameter as a fraction of the screen height (or width if narrower)
    distortion: 0.35,        // wide-angle lens bending: 0 = none; larger = centre more magnified
    vignette: 0.45,          // how much darker the rim is (0 … 1)
    exposure: 1.45,          // overall brightness
    fiberPattern: 0.18,      // honeycomb of a fibreoptic bundle: 0 = off (looks like a video scope)
    fiberCount: 120,         // fibres across the image radius (more = finer honeycomb)
  },

  // Route, patient and scenario are chosen in the start menu (menu.js). The child case uses its
  // own smaller scope size (anatomy.js), overriding the scope numbers above.

  // Wall / epiglottis contact feedback (contact.js, step 4). All ASSUMPTIONS (game feel).
  contact: {
    pushThreshold: 0.3,      // how much of a push must be blocked to count as "pushing into" (0 … 1)
    redoutBuild: 3,          // how fast the red-out appears while pushing (per second)
    redoutClear: 2.5,        // how fast it clears when you stop
    traumaSeconds: 1.5,      // seconds of hard pushing in one place before the mucosa bleeds
    traumaSecondsNose: 0.7,  // …in the nose (turbinates bleed easily)
    bleedAmount: 0.2,        // how much blood lands on the lens (0 … 1)
  },

  light: {
    intensity: 260,          // brightness of the light at the scope tip
    decay: 1.7,              // how fast light fades with distance (higher = darker far away;
                             //   2 = real physics; a bit less keeps distant landmarks visible)
    spread: 0.6,             // light cone: 0 = even all round, 1 = strongly brighter straight ahead
  },
};
