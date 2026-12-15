// Static solids that bodies and the player stand on, and the high ledge.
// Each solid is a box collider that follows its mesh: fixed when permanent,
// kinematic otherwise so it can rise out of the ground and push props as it goes.
// ---------- solids
const solids = [];
const solidByCollider = new Map();
const solidPos = new V3(),
  solidQuat = new THREE.Quaternion(),
  solidScale = new V3(),
  solidBox = new THREE.Box3();
function solidExtents(s) {
  s.mesh.updateWorldMatrix(true, false);
  s.mesh.matrixWorld.decompose(solidPos, solidQuat, solidScale);
  const g = s.mesh.geometry;
  if (!g.boundingBox) g.computeBoundingBox();
  solidBox.copy(g.boundingBox);
  const size = solidBox.getSize(tv1).multiply(solidScale).multiplyScalar(0.5);
  return { x: Math.max(0.005, size.x), y: Math.max(0.005, size.y), z: Math.max(0.005, size.z) };
}
function addSolid(mesh, perm, sphere = false) {
  const s = { mesh, perm, sphere };
  const he = solidExtents(s),
    centre = solidBox.getCenter(tv1).multiply(solidScale);
  s.rb = world.createRigidBody(
    (perm ? RAPIER.RigidBodyDesc.fixed() : RAPIER.RigidBodyDesc.kinematicPositionBased())
      .setTranslation(solidPos.x, solidPos.y, solidPos.z)
      .setRotation(solidQuat),
  );
  s.col = world.createCollider(
    (sphere
      ? RAPIER.ColliderDesc.ball(Math.min(he.x, he.y, he.z))
      : RAPIER.ColliderDesc.cuboid(he.x, he.y, he.z)
    )
      .setTranslation(centre.x, centre.y, centre.z)
      .setFriction(0.8)
      .setCollisionGroups(GROUND_GROUPS),
    s.rb,
  );
  s.he = he;
  solidByCollider.set(s.col.handle, s);
  solids.push(s);
  return s;
}
// Call after moving, turning or scaling a kinematic solid's mesh.
function syncSolid(s) {
  const he = solidExtents(s);
  moveKinematic(s.rb, solidPos, solidQuat);
  if (Math.abs(he.x - s.he.x) + Math.abs(he.y - s.he.y) + Math.abs(he.z - s.he.z) > 1e-4) {
    if (s.sphere) s.col.setRadius(Math.min(he.x, he.y, he.z));
    else s.col.setHalfExtents(he);
    s.col.setTranslationWrtParent(solidBox.getCenter(tv1).multiply(solidScale));
    s.he = he;
  }
}
function removeSolid(s) {
  const k = solids.indexOf(s);
  if (k < 0) return;
  solids.splice(k, 1);
  kinematicMoves.delete(s.rb);
  solidByCollider.delete(s.col.handle);
  world.removeRigidBody(s.rb);
}
const stoneMat = toon(0xa9a39a);
{
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d");
  g.fillStyle = "#e8e6df";
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3000; i++) {
    const x = rand(0, 256),
      y = rand(0, 256);
    g.fillStyle = i % 2 ? "rgba(86,83,72,0.055)" : "rgba(255,255,245,0.1)";
    g.fillRect(x, y, rand(0.5, 3), rand(0.5, 2));
  }
  // Fine mineral seams, kept subtle so the hidden glyphs remain legible.
  for (let i = 0; i < 16; i++) {
    const x = rand(0, 256),
      y = rand(0, 256);
    g.strokeStyle = "rgba(65,68,61,0.14)";
    g.lineWidth = rand(0.5, 1.3);
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + rand(-12, 12), y + rand(8, 24));
    g.lineTo(x + rand(-16, 16), y + rand(24, 40));
    g.stroke();
  }
  stoneMat.map = new THREE.CanvasTexture(c);
}
{
  // The lantern house keeps the ledge's three-metre collision box and flat roof.
  const facade = document.createElement("canvas");
  facade.width = facade.height = 512;
  const g = facade.getContext("2d");
  g.fillStyle = "#6a3755";
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 16; i++) {
    g.fillStyle = i % 2 ? "#ae8456" : "#bc9064";
    g.fillRect(i * 32 + 1, 0, 30, 512);
  }
  for (const y of [52, 92, 465]) {
    g.fillStyle = "#573d2a";
    g.fillRect(0, y, 512, 23);
    g.fillStyle = "#ce8462";
    g.fillRect(0, y, 512, 5);
  }
  for (const x of [0, 470]) {
    g.fillStyle = "#563f2e";
    g.fillRect(x, 0, 42, 512);
    g.fillStyle = "#ffc46d";
    g.fillRect(x, 81, 42, 12);
    g.fillRect(x, 438, 42, 12);
  }
  for (const x of [151, 361]) {
    g.shadowColor = "#ff9547";
    g.shadowBlur = 50;
    g.fillStyle = "#ffda84";
    g.beginPath();
    g.roundRect(x - 69, 157, 138, 200, [69, 69, 8, 8]);
    g.fill();
    g.shadowBlur = 0;
    g.lineWidth = 14;
    g.strokeStyle = "#492843";
    g.stroke();
    g.fillStyle = "#773848";
    g.fillRect(x - 5, 155, 10, 201);
    g.fillRect(x - 70, 235, 140, 10);
    g.fillStyle = "#432344";
    g.fillRect(x - 84, 351, 168, 26);
    for (let j = 0; j < 42; j++) {
      g.fillStyle = ["#448a81", "#2b6166", "#ff99a2", "#fec277"][j % 4];
      g.beginPath();
      g.arc(x + rand(-68, 68), rand(326, 352), rand(5, 13), 0, Math.PI * 2);
      g.fill();
    }
  }
  const walls = basic(0xffffff, { map: new THREE.CanvasTexture(facade) });
  const roof = toon(0x864430);
  const m = new THREE.Mesh(new THREE.BoxGeometry(3, 3, 3), [walls, walls, roof, roof, walls, walls]);
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(3.24, 0.22, 3.24), roof);
  cornice.position.y = 1.38;
  m.add(cornice);
  m.position.set(LEDGE.x, 1.5, LEDGE.z);
  scene.add(shade(m));
  rayTargets.push(m);
  addSolid(m, true);
}
