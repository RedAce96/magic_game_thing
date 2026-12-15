// Hares sit in the grass, spring towards magic, then settle back at home.
const hares = [];
function meadowHare(x, z, s, facing = 0) {
  const hare = new THREE.Mesh(gardenModels.Hare, paintedWood);
  hare.castShadow = true;
  scene.add(hare);
  hares.push({ hare, home: new V3(x, surfaceHeight(x, z), z), s, facing });
}
meadowHare(-1.39, -3.21, 0.81, 1);
meadowHare(2.76, -4.55, 0.65, -0.7);
meadowHare(1.03, -13.43, 0.97, -1.2);
meadowHare(15.32, -13.88, 0.94, -1.92);
const wishPoint = new V3();
let wishAge = 20;
function wakeGarden(point) {
  ridge.strike(point);
  wishPoint.copy(point);
  wishAge = 0;
}
const flurryCount = LOWEND ? 86 : 156;
const flurry = new THREE.InstancedMesh(
  new THREE.CircleGeometry(1, 6),
  basic(0xffffff, { side: THREE.DoubleSide }),
  flurryCount,
);
const flecks = [];
for (let i = 0; i < flurryCount; i++) {
  flecks.push([rand(-15, 15), rand(0, 10), rand(-23, 8), rand(0.3, 1.1)]);
  flurry.setColorAt(i, new THREE.Color([0xffcc58, 0xffea96, 0xffefe1][i % 3]));
}
flurry.frustumCulled = false;
scene.add(flurry);
const wrap = (n, center) => n - 32 * Math.floor((n - center + 16) / 32);
const pollen = new THREE.Points(
  new THREE.BufferGeometry().setAttribute(
    "position",
    new THREE.BufferAttribute(new Float32Array(170 * 3), 3),
  ),
  new THREE.PointsMaterial({
    color: 0xffde77,
    map: dotTex,
    size: 0.075,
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
  sun.target.position.copy(player.position);
  sun.position.copy(player.position).add(daylight.sunOffset);
  const energy = Math.max(0, 1 - wishAge / 3);
  updateGlades(t, observerPos, energy, view);
  wonder(t, observerPos);
  ridge.update(t, observerPos);
  hares.forEach(({ hare, home, facing, s }, i) => {
    hare.visible = home.distanceToSquared(observerPos) < 28 * 28;
    if (!hare.visible) return;
    const a = t * 1.57 + i * 2.4,
      k = Math.min(0.72, 3 / Math.max(0.1, home.distanceTo(wishPoint))) * Math.sin(Math.PI * energy);
    hare.position.copy(home).lerp(wishPoint, k);
    hare.position.y += k * 0.92;
    hare.rotation.y = facing + 0.14 * Math.sin(a * 0.44);
    hare.scale.set(s, s * (1 + 0.015 * Math.sin(a * 2)), s);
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
  lightCloud.material.opacity = 0.21 + 0.03 * Math.sin(t * 2);
  if (flashT > 0) {
    flashT -= dt;
    flashLight.intensity = flashI * Math.max(0, flashT / flashDur);
  }
}
