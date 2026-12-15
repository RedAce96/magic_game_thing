// A floating garden sloping gently onto a walkable sea of mist.
const smoothGarden = (a, b, x) => {
  const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
// Local +z faces back towards the garden. The four routes avoid the cast
// targets, tree house and puzzle lane. Both physics and the mesh use this map.
const glades = ["Starfall Court", "Bellwood", "Buttoncap Village", "Lotus Spring"].map((name, i) => {
  const angle = [-0.16, 1.99, Math.PI, 4.79][i];
  const dx = Math.sin(angle),
    dz = -Math.cos(angle);
  return { name, angle, dx, dz, x: dx * 46, z: dz * 46, tint: [0xb4acff, 0xffd579, 0xff91b4, 0x70ffdd][i] };
});
// Windseed Ridge. Positions in the art pass are relative to the trailhead.
const ridgeX = 39,
  ridgeZ = -29;
function gardenHeight(x, z) {
  const r = Math.hypot(x, z) + 1.6 * Math.sin(x * 0.34) * Math.sin(z * 0.45);
  const hills = Math.sin(x * 0.37 + z * 0.19) * 0.45 + Math.cos(z * 0.46) * 0.48;
  let height = smoothGarden(13, 21, r) * hills - 4.8 * smoothGarden(23, 34, r);
  if (r < 17) return height;
  for (const site of glades) {
    const along = x * site.dx + z * site.dz;
    if (along < 16) continue;
    const distance = Math.hypot(x - site.x, z - site.z);
    const bank = smoothGarden(6, 19, distance);
    const garden = 1.1 - bank * 5.9 + bank * (1 - bank) * hills * 4;
    const across = Math.abs(x * site.dz - z * site.dx);
    const route = smoothGarden(2, 7, across);
    const trail = (0.15 + 0.75 * smoothGarden(22, 41, along)) * (1 - route) - 4.8 * route;
    height = Math.max(height, garden);
    if (along < 46) height += Math.max(0, trail - height) * smoothGarden(17, 21, along);
  }
  const u = x - ridgeX,
    v = z - ridgeZ;
  const crest = Math.hypot(u * 0.88, v + 3);
  const slope =
    8 - 0.036 * v - 0.085 * u + 0.24 * Math.sin(0.38 * u - 0.23 * v) + 0.17 * Math.sin(0.71 * v + 0.26 * u);
  return Math.max(height, THREE.MathUtils.lerp(slope, -5.8, smoothGarden(9, 25, crest)));
}
// Cache the one-metre terrain samples used for grass, Rapier and player movement.
const heightGrid = new Float32Array(201 * 201);
for (let z = -100; z <= 100; z++)
  for (let x = -100; x <= 100; x++) heightGrid[(z + 100) * 201 + x + 100] = gardenHeight(x, z);
function terrainH(x, z) {
  if (Number.isInteger(x) && Number.isInteger(z) && Math.abs(x) <= 100 && Math.abs(z) <= 100)
    return heightGrid[(z + 100) * 201 + x + 100];
  return gardenHeight(x, z);
}
const ground = (() => {
  const n = 200,
    g = new THREE.PlaneGeometry(n, n, n, n).rotateX(-Math.PI / 2),
    p = g.attributes.position;
  const colors = [],
    c = new THREE.Color(),
    shade = new THREE.Color(0x84b0c9),
    mist = new THREE.Color(0xbcd8ee);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      y = terrainH(x, z);
    p.setY(i, y);
    const k = 0.45 + 0.22 * Math.sin(x * 0.46 + z * 0.5) + 0.22 * Math.sin(x * 0.24 - z * 0.78);
    c.set(0xfff6b2)
      .lerp(shade, k)
      .lerp(mist, smoothGarden(1.6, 4.6, -y));
    colors.push(c.r, c.g, c.b);
  }
  g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  const brush = new THREE.TextureLoader().load("assets/meadow.jpg");
  brush.wrapS = brush.wrapT = THREE.RepeatWrapping;
  brush.repeat.set(44, 44);
  brush.anisotropy = 4;
  const mat = new THREE.MeshLambertMaterial({ map: brush });
  mat.vertexColors = true;
  const m = new THREE.Mesh(g, mat);
  m.receiveShadow = true;
  scene.add(m);
  rayTargets.push(m);
  return m;
})();
function surfaceHeight(x, z) {
  const a = Math.floor(x),
    b = Math.floor(z),
    u = x - a,
    v = z - b;
  const left = terrainH(a + 1, b),
    right = terrainH(a, b + 1);
  return u + v <= 1
    ? terrainH(a, b) * (1 - u - v) + left * u + right * v
    : terrainH(a + 1, b + 1) * (u + v - 1) + left * (1 - v) + right * (1 - u);
}
