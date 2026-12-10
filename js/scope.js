// scope.js — the bronchoscope.
//
// What it keeps track of ("state"):
//   tip       — 3D position of the scope tip (where the camera is)
//   flexDeg   — tip flex: + = up, - = down (degrees)
//   rotDeg    — rotation of the whole scope: + = right (clockwise as you look down it)
//   depth     — insertion depth (mm along the path the tip has travelled)
//   trail     — the path the tip has travelled, so the shaft can follow it and
//               withdrawing can retrace it
//
// Movement model (simplified — see CLAUDE.md):
//   * Advance moves the tip in the direction the tip camera is pointing.
//   * The shaft follows the tip's path ("follow the leader"), using the tip
//     position one bending-section length back.
//   * Withdraw retraces the trail.
//   * The tip is kept inside the lumen and cannot pass through the epiglottis (step 4).
//     pressure (0 … 1) says how much of the push was blocked — 0 = gliding freely or
//     sliding along a wall, 1 = pushing straight into it. contact.js turns it into feedback.

window.FOB = window.FOB || {};

FOB.Scope = {
  create(airway, cfg) {
    const DEG = Math.PI / 180;

    // Reusable helpers (direction arrows in the scope's own frame of reference).
    const FORWARD = new THREE.Vector3(0, 0, -1); // cameras look down -Z
    const X_AXIS = new THREE.Vector3(1, 0, 0);
    const Z_AXIS = new THREE.Vector3(0, 0, 1);
    const tmpQ1 = new THREE.Quaternion(), tmpQ2 = new THREE.Quaternion();

    const scope = {
      tip: new THREE.Vector3(),
      flexDeg: 0,
      rotDeg: 0,
      depth: 0,
      wallContact: false,   // true while the tip touches the wall or the epiglottis
      contactWith: null,    // 'wall' or 'epiglottis' (what it touched)
      pressure: 0,          // 0 … 1: how hard the tip is pushing into it (see top of file)
      location: '',         // anatomical region the tip is in (e.g. "Oropharynx")
      insertionDepth: null, // mm past the lips/nostril (null = still outside)
      entryDepth: null,     // trail depth at the moment the tip passed the lips/nostril
      trail: [],            // list of { p: position, d: depth at that position }
      // Orientations are stored as "quaternions" — a compact way computers store a 3D rotation.
      shaftQuat: new THREE.Quaternion(), // which way the shaft points (without the user's rotation)
      viewQuat: new THREE.Quaternion(),  // which way the tip camera points (shaft + rotation + flex)
    };

    // ---- Reset to the starting position ---------------------------------
    scope.reset = function () {
      scope.tip.copy(airway.startPoint);
      scope.flexDeg = 0;
      scope.rotDeg = 0;
      scope.depth = 0;
      scope.wallContact = false;
      scope.contactWith = null;
      scope.pressure = 0;
      scope.entryDepth = null;
      if (airway.resetCollision) airway.resetCollision();
      scope.trail = [{ p: airway.startPoint.clone(), d: 0 }];
      // Point the shaft down the airway with "up" toward startUp.
      const m = new THREE.Matrix4().lookAt(
        airway.startPoint,
        airway.startPoint.clone().add(airway.startDirection),
        airway.startUp
      );
      scope.shaftQuat.setFromRotationMatrix(m);
      updateView();
    };

    // ---- Called every frame ----------------------------------------------
    // dt = seconds since last frame; cmd = { flex, rotate, advance } from input.js
    scope.update = function (dt, cmd) {
      // 1. Flex and rotation: change the angle while the key is held; clamp to limits.
      scope.flexDeg = clamp(scope.flexDeg + cmd.flex * cfg.flexSpeed * dt, -cfg.maxFlexDown, cfg.maxFlexUp);
      // Touch lever: the tip moves quickly toward the angle the lever is set to.
      if (cmd.flexTarget !== undefined) {
        const step = cfg.leverFollowSpeed * dt;
        scope.flexDeg += clamp(cmd.flexTarget - scope.flexDeg, -step, step);
      }
      scope.rotDeg = clamp(scope.rotDeg + cmd.rotate * cfg.rotateSpeed * dt, -cfg.maxRotation, cfg.maxRotation);
      updateView();

      // 2. Advance or withdraw.
      scope.wallContact = false;
      scope.contactWith = null;
      scope.pressure = 0;
      if (cmd.advance > 0) advance(cfg.advanceSpeed * cmd.advance * dt);
      if (cmd.advance < 0) withdraw(cfg.advanceSpeed * -cmd.advance * dt);

      // 3. Shaft follows the path, then recompute where the camera looks.
      followTheLeader();
      updateView();

      // 4. Where are we? (for the readout, and labels later)
      updateLocation();
    };

    // Put the 3D camera at the tip, looking where the tip looks.
    scope.applyToCamera = function (camera) {
      camera.position.copy(scope.tip);
      camera.quaternion.copy(scope.viewQuat);
    };

    // ---- Internals -------------------------------------------------------

    function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

    // view = shaft, then roll by the rotation, then tilt by the flex.
    function updateView() {
      tmpQ1.setFromAxisAngle(Z_AXIS, -scope.rotDeg * DEG); // + rotation = clockwise as seen by the operator
      tmpQ2.setFromAxisAngle(X_AXIS, scope.flexDeg * DEG); // + flex = tip up
      scope.viewQuat.copy(scope.shaftQuat).multiply(tmpQ1).multiply(tmpQ2);
    }

    function advance(distance) {
      const dir = FORWARD.clone().applyQuaternion(scope.viewQuat);
      const target = scope.tip.clone().addScaledVector(dir, distance);
      scope.wallContact = keepInsideAirway(target);
      // Too tight to pass: going deeper into a slit narrower than the scope (swollen glottis,
      // squeezed trachea, cords shut by a cough or laryngospasm) — the tip stops there.
      scope.blocked = false;
      if (distance > 0 && airway.narrowest) {
        const ahead = airway.narrowest(target);
        if (ahead.width < 2 * cfg.tipRadius - 0.05) {
          const here = airway.narrowest(scope.tip);
          if (ahead.branch !== here.branch || ahead.s > here.s + 0.01) {
            target.copy(scope.tip);
            scope.wallContact = true; scope.blocked = true;
          }
        }
      }
      // R3b: a clot or mucus plug lying in the lumen (debris.js) stops the tip too.
      if (distance > 0 && FOB.Debris && FOB.Debris.blocks(target, cfg.tipRadius) && !FOB.Debris.blocks(scope.tip, cfg.tipRadius)) {
        target.copy(scope.tip);
        scope.wallContact = true; scope.blocked = true;
      }
      if (scope.wallContact) {
        scope.contactWith = airway.lastHit || 'wall';
        // How much of the forward push actually happened?
        const moved = target.clone().sub(scope.tip).dot(dir);
        scope.pressure = clamp(1 - moved / distance, 0, 1);
      }

      // Add to the trail. Points closer than 0.5 mm are merged to keep the list short.
      const trail = scope.trail;
      const last = trail[trail.length - 1];
      const prev = trail[trail.length - 2];
      if (prev && last.p.distanceTo(prev.p) < 0.5) {
        last.p.copy(target);
        last.d = prev.d + prev.p.distanceTo(target);
      } else if (target.distanceTo(last.p) > 1e-4) {
        trail.push({ p: target.clone(), d: last.d + last.p.distanceTo(target) });
      }
      const end = trail[trail.length - 1];
      scope.tip.copy(end.p);
      scope.depth = end.d;
    }

    function withdraw(distance) {
      const trail = scope.trail;
      while (distance > 0 && trail.length > 1) {
        const last = trail[trail.length - 1];
        const prev = trail[trail.length - 2];
        const seg = last.d - prev.d;
        if (seg <= distance) {
          trail.pop();            // pull back past this whole piece of path
          distance -= seg;
        } else {
          last.p.lerp(prev.p, distance / seg); // pull back part-way
          last.d -= distance;
          distance = 0;
        }
      }
      const end = trail[trail.length - 1];
      scope.tip.copy(end.p);
      scope.depth = end.d;
    }

    // Where was the tip when the depth was d? (Before the start: extend straight back.)
    function trailPointAt(d) {
      const trail = scope.trail;
      if (d <= 0) return airway.startPoint.clone().addScaledVector(airway.startDirection, d);
      let lo = 0, hi = trail.length - 1;
      if (d >= trail[hi].d) return trail[hi].p.clone();
      while (hi - lo > 1) {            // binary search: halve the list each time
        const mid = (lo + hi) >> 1;
        if (trail[mid].d < d) lo = mid; else hi = mid;
      }
      const a = trail[lo], b = trail[hi];
      return a.p.clone().lerp(b.p, (d - a.d) / (b.d - a.d));
    }

    // Turn the shaft to point from (tip one bending-section ago) to (tip now),
    // using the smallest possible turn so the rotation stays consistent.
    function followTheLeader() {
      const back = trailPointAt(scope.depth - cfg.bendingSectionLength);
      const newDir = scope.tip.clone().sub(back);
      if (newDir.lengthSq() < 1e-6) return;
      newDir.normalize();
      const curDir = FORWARD.clone().applyQuaternion(scope.shaftQuat);
      tmpQ1.setFromUnitVectors(curDir, newDir);
      scope.shaftQuat.premultiply(tmpQ1).normalize();
    }

    // Move point p back inside the airway if needed. Returns true if it touched the wall.
    function keepInsideAirway(p) {
      return airway.constrain(p, cfg.tipRadius, scope.tip);
    }

    // Region name, and insertion depth measured from the lips / nostril.
    function updateLocation() {
      const loc = airway.locate(scope.tip);
      scope.location = loc.region;
      const outside = loc.onMain && loc.s < airway.openingS;
      if (outside) {
        scope.entryDepth = null;
      } else if (scope.entryDepth === null) {
        scope.entryDepth = scope.depth - (loc.onMain ? loc.s - airway.openingS : 0);
      }
      scope.insertionDepth = outside ? null : Math.max(0, scope.depth - scope.entryDepth);
    }

    scope.reset();
    updateLocation();
    return scope;
  },
};
