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

// A gloved hand GRIPPING A ROD (the tube or the bougie) in its fist — used in step 3.
// Built in the rod's own coordinates: the rod runs along local +Y through the origin (+Y = into the
// patient), its radius is r. The palm sits on the +X side (toward the operator); the four fingers wrap
// around the back (−Z) and the thumb closes over the front (+Z) at the end nearest the patient.
// arm = direction of the forearm in these local coordinates (where the elbow is).
CRIC.buildGrip = (r, arm) => {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const glove = new THREE.MeshStandardMaterial({ color: 0x6d8fe0, roughness: 0.55, metalness: 0 });
  const cuff = new THREE.MeshStandardMaterial({ color: 0x2c5e8f, roughness: 0.8 });
  const hand = new THREE.Group();
  const up = V(0, 1, 0);
  const bone = (a, b, rad, mat = glove) => {
    const d = b.clone().sub(a), len = d.length();
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(rad, Math.max(0.1, len), 6, 12), mat);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(up, d.normalize());
    hand.add(m);
  };
  const chain = (pts, r0, r1) => {
    for (let i = 0; i < pts.length - 1; i++) bone(pts[i], pts[i + 1], r0 + (r1 - r0) * (i / Math.max(1, pts.length - 2)));
  };
  const fr = 4.4;                              // finger radius (mm)
  const R = r + fr + 0.4;                      // fingers lie on this circle around the rod
  const ring = (deg, y) => { const a = deg * Math.PI / 180; return V(R * Math.cos(a), y, R * Math.sin(a)); };

  // Palm / back of the hand on the operator side of the rod.
  const palm = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), glove);
  palm.scale.set(10, 23, 15);
  palm.position.set(r + 15, -2, -2);
  hand.add(palm);

  // Four fingers (index nearest the patient), curling round the back of the rod.
  [10, 2, -6, -14].forEach((y, i) => {
    const k = 1 - i * 0.07;                   // little finger a bit thinner
    chain([V(r + 14, y, -6), ring(-50, y), ring(-110, y), ring(-170, y), ring(-205, y)], fr * k, fr * 0.85 * k);
  });
  // Thumb: from the base of the palm, over the front of the rod.
  chain([V(r + 16, 4, 10), V(r + 9, 13, 10), ring(60, 18), ring(120, 18), ring(160, 17)], 5.2, 4.2);

  // Forearm and gown sleeve.
  const a = arm.clone().normalize(), w = V(r + 18, -4, -2);
  bone(w, w.clone().addScaledVector(a, 70), 13);
  bone(w.clone().addScaledVector(a, 60), w.clone().addScaledVector(a, 130), 17, cuff);
  return hand;
};

// A gloved hand POINTING its index finger (blunt finger dissection in the vertical incision).
// Local coordinates: the fingertip is at the origin and the finger runs up local +Y; the other
// fingers are curled into a loose fist above it, then the wrist and the gown sleeve.
CRIC.buildFinger = () => {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const glove = new THREE.MeshStandardMaterial({ color: 0x6d8fe0, roughness: 0.55, metalness: 0 });
  const cuff = new THREE.MeshStandardMaterial({ color: 0x2c5e8f, roughness: 0.8 });
  const hand = new THREE.Group();
  const up = V(0, 1, 0);
  const bone = (a, b, rad, mat = glove) => {
    const d = b.clone().sub(a), len = d.length();
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(rad, Math.max(0.1, len), 6, 12), mat);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(up, d.normalize());
    hand.add(m);
  };
  bone(V(0, 3.5, 0), V(0, 30, 1), 4.6);                 // index finger, straight
  bone(V(0, 30, 1), V(1, 50, 4), 5.2);                  // its base
  const fist = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), glove);
  fist.scale.set(13, 20, 14); fist.position.set(4, 62, 9);   // curled fingers + palm
  hand.add(fist);
  bone(V(-9, 52, 10), V(-11, 38, 15), 5);               // thumb resting on the side
  bone(V(4, 70, 10), V(8, 130, 18), 14);                // wrist / forearm
  bone(V(7, 115, 17), V(11, 185, 24), 18, cuff);        // gown sleeve
  return hand;
};
