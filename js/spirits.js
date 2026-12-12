// Lantern hares. Each one drifts near its home, then springs towards a spell.
const hares = [];
function lanternHare(x, y, z, s, tint) {
  const hare = new THREE.Group();
  const petalMat = basic(tint),
    faceMat = basic(0x292441);
  function oval(mat, x, y, z, w, h, d, tilt = 0) {
    const m = new THREE.Mesh(gardenForms.ball, mat);
    m.scale.set(w, h, d);
    m.position.set(x, y, z);
    m.rotation.z = tilt;
    hare.add(m);
    return m;
  }
  oval(petalMat, 0, 0, 0, 0.26, 0.234, 0.228);
  oval(faceMat, 0, -0.025, 0.169, 0.193, 0.149, 0.082);
  const eyes = [],
    ears = [];
  for (const side of [-1, 1]) {
    ears.push(oval(petalMat, 0.112 * side, 0.232, 0, 0.071, 0.184, 0.068, -side * 0.39));
    eyes.push(oval(basic(0xffe394), 0.078 * side, -0.018, 0.249, 0.02, 0.038, 0.012));
    oval(basic(0xfa8179), side * 0.126, -0.064, 0.232, 0.026, 0.011, 0.011);
    oval(petalMat, 0.21 * side, -0.136, 0, 0.088, 0.066, 0.082);
  }
  const halo = new THREE.Sprite(glowMat(tint, 0.38));
  halo.scale.setScalar(1.5);
  hare.add(halo);
  hare.scale.setScalar(s);
  scene.add(hare);
  hares.push({ hare, home: new V3(x, y, z), eyes, ears, s });
}
lanternHare(-1.39, 0.84, -3.21, 0.81, 0xffe9ab);
lanternHare(2.76, 1.48, -4.55, 0.65, 0x8bfff1);
lanternHare(1.03, 0.94, -13.43, 0.97, 0xffefbe);
lanternHare(0.14, 1.34, -13.97, 0.56, 0x99f9ff);
const wishPoint = new V3();
let wishAge = 20;
function wakeGarden(point) {
  wishPoint.copy(point);
  wishAge = 0;
}
const flurryCount = LOWEND ? 320 : 650;
const flurry = new THREE.InstancedMesh(
  new THREE.CircleGeometry(1, 6),
  basic(0xffffff, { side: THREE.DoubleSide }),
  flurryCount,
);
const flecks = [];
for (let i = 0; i < flurryCount; i++) {
  flecks.push([rand(-15, 15), rand(0, 10), rand(-23, 8), rand(0.3, 1.1)]);
  flurry.setColorAt(i, new THREE.Color([0xff9ab4, 0xffd2c4, 0xffefe1][i % 3]));
}
flurry.frustumCulled = false;
scene.add(flurry);
const wrap = (n, center) => n - 32 * Math.floor((n - center + 16) / 32);
const pollen = new THREE.Points(
  new THREE.BufferGeometry().setAttribute(
    "position",
    new THREE.BufferAttribute(new Float32Array(380 * 3), 3),
  ),
  new THREE.PointsMaterial({
    color: 0xffde77,
    map: dotTex,
    size: 0.12,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }),
);
pollen.frustumCulled = false;
scene.add(pollen);
const observerPos = new V3();
function updateScenery(dt) {
  const t = clockT;
  gardenTime.value = t;
  wishAge += dt;
  const view = !launch.hidden && !renderer.xr.isPresenting ? vista : camera;
  view.getWorldPosition(observerPos);
  heavens.position.copy(observerPos);
  clouds.rotation.y = t * 0.004;
  sun.target.position.copy(player.position);
  sun.position.copy(player.position).add(daylight.sunOffset);
  const energy = Math.max(0, 1 - wishAge / 3);
  updateGlades(t, observerPos, energy, view);
  shootingStars(t);
  wonder(t, observerPos);
  hares.forEach(({ hare, home, eyes, ears, s }, i) => {
    hare.visible = home.distanceToSquared(observerPos) < 28 * 28;
    if (!hare.visible) return;
    const a = t * 1.57 + i * 2.4,
      k = Math.min(0.72, 3 / Math.max(0.1, home.distanceTo(wishPoint))) * Math.sin(Math.PI * energy);
    hare.position.copy(home).lerp(wishPoint, k);
    hare.position.x += Math.sin(a * 0.6) * 0.34;
    hare.position.y += 0.14 * Math.sin(a) + k * 0.92;
    hare.position.z += 0.21 * Math.cos(a * 0.79);
    hare.lookAt(observerPos);
    hare.rotateZ(0.12 * Math.sin(a));
    for (const eye of eyes) eye.scale.y = 0.038 * (Math.sin(a * 1.3) > 0.993 ? 0.11 : 1);
    ears.forEach(
      (ear, j) => (ear.rotation.z = (j ? -0.4 : 0.4) + Math.sin(a * 2.8) * (0.07 + energy * 0.55)),
    );
    hare.scale.setScalar(s * (1 + energy * 0.17));
  });
  for (let i = 0; i < flurryCount; i++) {
    const [x, y, z, v] = flecks[i],
      a = t * v + i,
      o = orchardObject;
    // Wrap around the viewer so petals drift through the outer gardens too.
    o.position.set(
      wrap(x + 1.84 * Math.sin(a * 0.7), observerPos.x),
      ((y + 10 - ((t * v) % 10)) % 10) + player.position.y,
      wrap(z + Math.cos(a), observerPos.z),
    );
    if (energy > 0) {
      const d = o.position.distanceTo(wishPoint);
      if (d < 5) o.position.y += Math.sin(Math.PI * energy) * (5 - d) * 0.63;
    }
    o.rotation.set(a, 2 * a, i);
    o.scale.set(0.047, 0.023, 1);
    o.updateMatrix();
    flurry.setMatrixAt(i, o.matrix);
  }
  flurry.instanceMatrix.needsUpdate = true;
  const pos = pollen.geometry.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const [x, y, z] = flecks[i % flurryCount];
    pos.setXYZ(
      i,
      x + Math.cos(t + i) + player.position.x,
      y * 0.5 + Math.sin(t * 0.8 + i) * 0.28 + player.position.y,
      z + Math.sin(i + t * 0.5) + player.position.z,
    );
  }
  pos.needsUpdate = true;
  lightCloud.material.opacity = 0.66 + 0.08 * Math.sin(t * 2);
  if (flashT > 0) {
    flashT -= dt;
    flashLight.intensity = flashI * Math.max(0, flashT / flashDur);
  }
}
