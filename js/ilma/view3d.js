// view3d.js — 8b-1: the SCOPE VIEW through the intubating mask (scope-guided technique on ilma.html).
//
// The FOB simulator's 3D airway (normal adult, oral route, with the oesophagus) is reused. With the tube at the 15 cm
// line its tip is at the mask's elevating bar; the scope goes down the tube and comes out there. So the scope starts
// on the airway's centre line about 25 mm above the cords (gc), aimed at the glottis — moved and tilted by the mask's
// misplacement (model.js align()): + angle aims it posterior (arytenoids, oesophagus), − angle anterior (epiglottis,
// front wall), dz deeper / shallower, lat sideways. A ring = the rim of the mask bowl around the scope. A folded-down
// epiglottis is a pink flap across the view with a gap at the back, that the scope cannot go through.

window.ILMA = window.ILMA || {};

ILMA.View3D = {
  create(scene, airway, stations, m) {
    const main = airway.branches[0], ids = stations.map((s) => s.id);
    const sG = main.keyframes[ids.indexOf('glottis')].s;
    const idx = (s) => { const i = main.s.findIndex((x) => x >= s); return i < 0 ? main.s.length - 1 : i; };
    const al = ILMA.Model.align(m);
    const i0 = idx(sG - m.k.gc * 10 + al.dz * 0.8);
    const P = main.P[i0].clone(), T = main.T[i0].clone(), U = main.U[i0].clone(), R = main.R[i0].clone();
    // Aim: toward the glottis, tilted by the error (+ = posterior, i.e. away from U).
    const toG = main.P[idx(sG)].clone().sub(P).normalize();
    const a = THREE.MathUtils.degToRad(al.ang);
    const dir = toG.clone().multiplyScalar(Math.cos(a)).addScaledVector(U, -Math.sin(a)).normalize();
    P.addScaledVector(R, al.lat).addScaledVector(U, -al.ang * 0.12);
    const up = U.clone().addScaledVector(dir, -U.dot(dir)).normalize();
    const group = new THREE.Group(); scene.add(group);
    // Mask bowl rim, just behind the start.
    const rim = new THREE.Mesh(new THREE.TorusGeometry(8, 2, 10, 40),
      new THREE.MeshStandardMaterial({ color: m.dev === 'gel' ? 0x8fcfa6 : 0x9aa6ae, roughness: 0.5, transparent: true, opacity: 0.85 }));
    rim.position.copy(P).addScaledVector(dir, 1.5);
    rim.lookAt(rim.position.clone().add(dir));
    group.add(rim);
    // Elevating bar (lifted, across the top of the opening).
    const bar = new THREE.Mesh(new THREE.BoxGeometry(12, 1.2, 4), new THREE.MeshStandardMaterial({ color: 0xc9d1d6, roughness: 0.4 }));
    bar.position.copy(P).addScaledVector(dir, 3).addScaledVector(up, 7);
    bar.quaternion.copy(rim.quaternion);
    if (m.dev !== 'gel') group.add(bar);        // 8b-2: the gel mask has a plain outlet, no bar
    // Folded epiglottis: a flat flap 12 mm ahead (radius 12 mm, centre 3 mm anterior), open at the back below 7 mm.
    const FR = 12, GAP = 7;
    const flapC = P.clone().addScaledVector(dir, 12).addScaledVector(up, 3);
    let flap = null;
    if (al.down) {
      const a0 = -Math.asin(GAP / FR), sh = new THREE.Shape();
      sh.absarc(0, 0, FR, a0, Math.PI - a0, false); sh.closePath();
      const geo = new THREE.ShapeGeometry(sh, 24), uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 40 + 0.5, uv.getY(i) / 40 + 0.5);   // one stretch of mucosa texture
      // Same wet mucosa as the airway walls (texture drawn once, kept for later runs).
      if (!ILMA.View3D.tex) ILMA.View3D.tex = FOB.Airway.makeMucosaTexture();
      flap = new THREE.Mesh(geo, FOB.Airway.wetMaterial(ILMA.View3D.tex, { color: 0xe39a92 }));
      const zz = dir.clone().negate(), xx = up.clone().cross(zz).normalize();
      flap.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xx, up, zz));
      flap.position.copy(flapC);
      group.add(flap);
    }
    return {
      group, start: { p: P, T: dir, U: up },
      // Collider: the flap (a thin disc ~15 mm radius, its centre 4 mm anterior) — push the scope back to the near side.
      push(p, r) {
        if (!flap) return false;
        const v = p.clone().sub(flapC), n = v.dot(dir);
        if (Math.abs(n) > r + 1.2) return false;
        const lat = v.clone().addScaledVector(dir, -n);
        if (lat.length() > FR) return false;
        if (lat.dot(up) < -GAP) return false;               // the gap at the back
        p.addScaledVector(dir, -(r + 1.3) - n);
        return true;
      },
      dispose() { scene.remove(group); group.traverse((o) => { if (o.geometry) o.geometry.dispose(); }); },
    };
  },
};
