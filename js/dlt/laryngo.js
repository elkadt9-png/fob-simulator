// laryngo.js — the LARYNGOSCOPE VIEW for the blind part of tube placement (DLT page and the right DLT on the
// lung-isolation page). Fix 2026-12-10: before the scope goes in, the picture used to be an empty dark screen
// (users took it for a broken page). Now the 3D airway is shown as you see it at laryngoscopy: the cords, and the
// tube coming in from the right of the picture and passing between them.
//
// The real tube is drawn see-through (right for the scope pictures, nearly invisible from above), so here a solid
// copy is drawn instead and the real one is hidden. Its dark line shows the 90° turn: on top (anterior) before
// turning, on the side after. The camera sits on the airway's centre line 50 mm above the glottis, looking at it,
// anterior (epiglottis side) at the top.

window.DLT = window.DLT || {};

DLT.Laryngo = {
  // airway = FOB.Airway object; stations = the anatomy's station list (c.stations).
  create(scene, airway, stations) {
    const main = airway.branches[0];
    const ids = stations.map((s) => s.id);
    const sG = main.keyframes[ids.indexOf('glottis')].s;
    const idx = (s) => { const i = main.s.findIndex((x) => x >= s); return i < 0 ? main.s.length - 1 : i; };
    const iC = idx(sG - 50), iT = idx(sG + 15);
    const group = new THREE.Group(); group.visible = false; scene.add(group);
    const white = new THREE.MeshStandardMaterial({ color: 0xdde6ea, roughness: 0.35 });
    const line = new THREE.MeshStandardMaterial({ color: 0x1d3f8a, roughness: 0.4 });
    const blue = new THREE.MeshStandardMaterial({ color: 0x2a6be0, roughness: 0.3, transparent: true, opacity: 0.9 });
    return {
      cordsU: sG - main.length, group,
      // Point the camera (call each frame while the view is on).
      view(camera, fov) {
        camera.position.copy(main.P[iC]);
        camera.up.copy(main.U[iC]);
        camera.lookAt(main.P[iT]);
        if (camera.fov !== fov) { camera.fov = fov; camera.updateProjectionMatrix(); }
      },
      // Draw the solid tube for tube T (DLT.Tube or ISO.RTube); turn = 0 (not turned), +1 left, −1 right.
      draw(T, turn) {
        while (group.children.length) group.children.pop().geometry.dispose();
        const L = T.body.L, A = T.body.A, cu = this.cordsU;
        // Above the cords the tube swings toward the right of the picture (it comes from the right corner of the
        // mouth) and a little anterior.
        const off = (u) => { const k = Math.max(0, cu - u); return T.center(u).addScaledVector(L, 0.3 * k).addScaledVector(A, 0.08 * k); };
        const P = [], S = [];
        for (let u = T.u; u >= T.u - 200; u -= 2) {
          const p = off(u); P.push(p);
          const d = turn ? L.clone().multiplyScalar(turn) : T.at(u).U.clone();
          S.push(p.clone().addScaledVector(d, T.limbR + 0.1));
        }
        group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P), P.length * 2, T.limbR, 24, false), white));
        group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(S), S.length * 2, 0.6, 6, false), line));
        const C = [];
        for (let u = T.u - 3; u >= T.u - 22; u -= 1) C.push(off(u));
        group.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(C), 24, T.limbR + 0.5, 24, false), blue));
      },
      dispose() {
        scene.remove(group);
        while (group.children.length) group.children.pop().geometry.dispose();
        white.dispose(); line.dispose(); blue.dispose();
      },
    };
  },
};
