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
    fov: 90,                 // ASSUMPTION: field of view (deg, vertical); revisit in step 3
    near: 0.2,               // closest distance drawn (mm)
    far: 1000,               // farthest distance drawn (mm)
  },

  // Route, patient and scenario are chosen in the start menu (menu.js). The child case uses its
  // own smaller scope size (anatomy.js), overriding the scope numbers above.

  light: {
    intensity: 70,           // brightness of the light at the scope tip
    decay: 1.2,              // how fast light fades with distance (higher = darker far away)
  },
};
