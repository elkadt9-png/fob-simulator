// hand.js (cric) — a gloved right hand holding the scalpel like a pencil / dart.
//
// Built in the SCALPEL's own coordinates (see scalpel.js): the blade tip is at the origin, the blade
// and handle go up local +Y (handle from y = 30 to 115, 8 mm wide in x, 3 mm thick in z),
// and the sharp edge faces local +X. The hand sits on the +X side (= towards the operator) and
// pinches the handle between thumb (+Z face) and index finger (−Z face), middle finger underneath.
// Shapes are simple rounded capsules: it only needs to read clearly as "a hand holding a scalpel".

window.CRIC = window.CRIC || {};

CRIC.buildHand = () => {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const glove = new THREE.MeshStandardMaterial({ color: 0x6d8fe0, roughness: 0.55, metalness: 0 });  // blue nitrile glove
  const cuff = new THREE.MeshStandardMaterial({ color: 0x2c5e8f, roughness: 0.8 });                 // gown sleeve
  const hand = new THREE.Group();
  const up = V(0, 1, 0);

  // A rounded tube between two points.
  const bone = (a, b, r, mat = glove) => {
    const d = b.clone().sub(a), len = d.length();
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.1, len), 6, 12), mat);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(up, d.normalize());
    hand.add(m);
  };
  // A finger = a chain of points, getting thinner towards the tip.
  const finger = (pts, r0, r1) => {
    for (let i = 0; i < pts.length - 1; i++) bone(pts[i], pts[i + 1], r0 + (r1 - r0) * (i / Math.max(1, pts.length - 2)));
  };

  // Palm: a flattened ball, behind the knuckles.
  const palm = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), glove);
  palm.scale.set(13, 30, 25);
  palm.position.set(46, 108, 2);
  palm.rotation.z = 0.35;
  hand.add(palm);

  finger([V(30, 96, 20), V(20, 82, 17), V(9, 69, 8), V(3.5, 62, 3)], 6.5, 5.2);        // thumb: on the +Z face
  finger([V(34, 112, -16), V(22, 96, -16), V(10, 78, -9), V(3.5, 64, -3)], 5.8, 4.8);  // index: on the −Z face
  finger([V(40, 104, -6), V(32, 86, -14), V(20, 68, -10), V(10, 58, -4)], 5.8, 4.8);   // middle: supports from below
  finger([V(44, 100, 4), V(38, 86, -2), V(33, 76, 3)], 5.4, 4.6);                       // ring: curled into the palm
  finger([V(46, 96, 12), V(41, 86, 9), V(37, 80, 12)], 4.8, 4.2);                       // little finger: curled
  bone(V(52, 128, 4), V(78, 196, 10), 19);              // wrist / forearm (glove)
  bone(V(70, 175, 9), V(95, 245, 14), 23, cuff);        // gown sleeve
  return hand;
};
