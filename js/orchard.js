// Repeated objects share geometry. Static instances are grouped by shape and
// material, including the tiny gold hardware on all the lanterns.
const orchardGroups = new Map();
const orchardObject = new THREE.Object3D();
const gardenForms = {
  stem: new THREE.CylinderGeometry(1, 1, 1, 3, 1, true),
  tuft: new THREE.SphereGeometry(1, 10, 7),
  ball: new THREE.SphereGeometry(1, 12, 8),
  pearl: new THREE.SphereGeometry(1, 8, 5),
  cap: new THREE.CylinderGeometry(0.38, 1, 1, 12),
  // One scalloped corolla per flower, cupped around a golden pollen centre.
  bloom: (() => {
    const positions = [0, 0.38, 0],
      colors = [1, 0.64, 0.16],
      indices = [];
    for (let i = 0; i < 20; i++) {
      const a = (i * Math.PI) / 10,
        r = i % 4 === 0 ? 0.48 : i % 2 ? 0.86 : 1;
      const x = Math.sin(a),
        z = Math.cos(a),
        j = 1 + i * 2,
        k = 1 + ((i + 1) % 20) * 2;
      positions.push(0.32 * x, 0.19, 0.32 * z, r * x, r * 0.64 - 0.15, r * z);
      colors.push(0.72, 0.43, 0.18, 1, 0.98, 0.93);
      indices.push(0, j, k, j, j + 1, k, k, j + 1, k + 1);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    return geo;
  })(),
  post: new THREE.CylinderGeometry(1, 1, 1, 10),

  brick: new THREE.BoxGeometry(),
  loop: new THREE.TorusGeometry(1, 0.065, 6, 32),
  gem: new THREE.OctahedronGeometry(),
};
function ornament(shape, tint, x, y, z, w, h = w, d = w, rx = 0, ry = 0, rz = 0, lit = false) {
  const key = shape + (lit ? "Light" : "");
  if (!orchardGroups.has(key)) orchardGroups.set(key, { geo: gardenForms[shape], lit, items: [] });
  orchardObject.position.set(x, y, z);
  orchardObject.rotation.set(rx, ry, rz, "YXZ");
  orchardObject.scale.set(w, h, d);
  orchardObject.updateMatrix();
  orchardGroups.get(key).items.push([orchardObject.matrix.clone(), new THREE.Color(tint)]);
}
// Check decorative scenery only on a sky cast, outside the per-frame aim ray.
const skyBlockers = [];
function buildOrchard(parent = scene) {
  for (const { geo, lit, items } of orchardGroups.values()) {
    const mesh = new THREE.InstancedMesh(geo, lit ? basic(0xffffff) : toon(0xffffff, 0.025), items.length);
    items.forEach(([matrix, color], i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, color);
    });
    if (geo === gardenForms.bloom)
      mesh.material = basic(0xffffff, { vertexColors: true, side: THREE.DoubleSide });
    if (geo === gardenForms.tuft) {
      mesh.material = basic(0xffffff, { map: blossomPaint() });
    }
    mesh.castShadow = geo === gardenForms.tuft;
    mesh.receiveShadow = !lit;
    parent.add(mesh);
    if (geo !== gardenForms.stem && geo !== gardenForms.bloom) skyBlockers.push(mesh);
  }
  orchardGroups.clear();
}
const lanternLights = [];
function lantern(x, y, z, s) {
  ornament("ball", 0xffc663, x, y, z, 0.17 * s, 0.245 * s, 0.17 * s, 0, 0, 0, true);
  for (const side of [-1, 1])
    ornament("post", 0x8c4a31, x, y + side * 0.22 * s, z, 0.108 * s, 0.071 * s, 0.108 * s);
  ornament("gem", 0xf05b42, x, y - 0.35 * s, z, 0.05 * s, 0.132 * s, 0.05 * s);
  lanternLights.push(x, y, z);
}
function strand(a, b, sag, count) {
  const path = [];
  for (let i = 0; i <= count * 4; i++) {
    const k = i / (count * 4),
      p = a.clone().lerp(b, k);
    p.y -= 4 * k * (1 - k) * sag;
    path.push(p);
    if (i % 4 === 2) lantern(p.x, p.y - 0.19, p.z, 0.69);
  }
  const curve = new THREE.CatmullRomCurve3(path);
  scene.add(new THREE.Mesh(new THREE.TubeGeometry(curve, count * 4, 0.016, 4), toon(0x46233a)));
}
// A continuous tapered sweep along each crooked branch.
const branches = [],
  barkColors = [];
function limb(coords, tint) {
  const path = new THREE.CatmullRomCurve3(coords.map(([x, y, z]) => new V3(x, y, z)));
  const steps = coords.length * 3,
    frame = path.computeFrenetFrames(steps, false);
  let prev;
  for (let i = 0; i <= steps; i++) {
    const ring = [],
      t = i / steps,
      idx = t * (coords.length - 1),
      lo = Math.floor(idx);
    const r = THREE.MathUtils.lerp(coords[lo][3], coords[Math.min(lo + 1, coords.length - 1)][3], idx - lo);
    for (let j = 0; j < 9; j++) {
      const a = (j * 2 * Math.PI) / 9;
      ring.push(
        path
          .getPointAt(t)
          .addScaledVector(frame.normals[i], r * Math.cos(a))
          .addScaledVector(frame.binormals[i], r * Math.sin(a)),
      );
    }
    if (prev)
      for (let j = 0; j < 9; j++) {
        const k = (j + 1) % 9,
          c = new THREE.Color(tint).multiplyScalar(0.86 + 0.14 * Math.sin(j * 3));
        for (const v of [prev[j], prev[k], ring[j], ring[j], prev[k], ring[k]]) {
          branches.push(v.x, v.y, v.z);
          barkColors.push(c.r, c.g, c.b);
        }
      }
    prev = ring;
  }
}
const blossomTufts = [];
function wishingTree(x, z, s, seed) {
  const y = surfaceHeight(x, z);
  const pt = (u, v, w, r) => [x + u * s, y + v * s, z + w * s, r * s];
  const wood = 0x805539;
  limb(
    [
      pt(0, -0.44, 0, 1.55),
      pt(-0.24, 1, 0.08, 1.16),
      pt(0.18, 2.5, 0, 0.88),
      pt(-0.24, 4.1, 0, 0.61),
      pt(0.34, 5.5, 0.22, 0.36),
      pt(-0.32, 7, 0.3, 0.04),
    ],
    wood,
  );
  for (let i = 0; i < 10; i++) {
    const a = i * 2.4,
      dx = Math.cos(a),
      dz = Math.sin(a);
    limb(
      [
        pt(0, 1.4, 0, 0.54),
        pt(dx, 0.5, dz, 0.39),
        pt(dx * 1.9, 0.23, dz * 1.8, 0.21),
        pt(dx * 3, -0.15, dz * 3, 0.04),
      ],
      wood,
    );
  }
  for (let i = 0; i < 17; i++) {
    const a = i * 2.4 + seed,
      t = i / 17,
      dx = Math.cos(a),
      dz = Math.sin(a);
    const spread = 4.35 - 3.35 * t,
      h = 4.25 + t * 3.24 + 0.33 * Math.sin(i * 6.82);
    const tip = pt(dx * spread, h, dz * spread, 0.032);
    limb(
      [
        pt(0, 2.05 + t * 3.4, 0, 0.37 - t * 0.14),
        pt(dx * spread * 0.45, h - 1.28, dz * spread * 0.47, 0.23),
        pt(dx * spread * 0.85, h - 0.98, dz * spread * 0.82, 0.14),
        tip,
      ],
      wood,
    );
    for (let j = 0; j < 5; j++) {
      const k = j * 2.4 + i,
        x0 = tip[0] + Math.cos(k) * s * 0.91,
        z0 = tip[2] + Math.sin(k) * s * 0.95,
        y0 = tip[1] + 0.58 * Math.sin(j * 4 + i) * s;
      const col = [0x657c41, 0x90a340, 0xb7bc45, 0xe1ce4b, 0xf3d150][
        Math.min(4, Math.floor(t * 3) + (j % 3))
      ];
      ornament("tuft", col, x0, y0, z0, s * 1.24, s * 0.78, s * 1.18, 0, k, 0.16 * Math.sin(k));
      blossomTufts.push([x0, y0, z0, s, t, col]);
    }
    if (i % 2 === 0) {
      const length = (1.08 + 0.83 * Math.cos(i * 5)) * s;
      ornament("post", 0xa17556, tip[0], tip[1] - length / 2 - 0.6 * s, tip[2], 0.014 * s, length, 0.014 * s);
      lantern(tip[0], tip[1] - length - 0.72 * s, tip[2], 0.87 * s);
    }
  }
}
wishingTree(4.45, -22.5, 0.937, 0.65);
wishingTree(-12, -15, 0.62, 1);
wishingTree(-15, 8, 0.79, 2);
wishingTree(11, 16, 0.92, 3);
wishingTree(8.7, -14.9, 0.83, 5);
wishingTree(19, -6, 0.62, 4);
{
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(branches, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(barkColors, 3));
  g.computeVertexNormals();
  const mat = toon(0xffffff, 0.07);
  mat.vertexColors = true;
  mat.side = THREE.DoubleSide;
  const woodMesh = shade(new THREE.Mesh(g, mat));
  scene.add(woodMesh);
  skyBlockers.push(woodMesh);
}
// Round doors, mushroom cottages and tiny amber cross-paned windows.
function windowPane(x, y, z, r) {
  ornament("ball", 0xffd272, x, y, z, r, r, r * 0.25, 0, 0, 0, true);
  ornament("loop", 0x6c3041, x, y, z + 0.03, r, r, r);
  for (let i = 0; i < 2; i++)
    ornament("brick", 0x99482e, x, y, z + r * 0.26, r * 0.1, r * 1.93, r * 0.09, 0, 0, (i * Math.PI) / 2);
  lanternLights.push(x, y, z + 0.19);
}
function door(x, y, z, s) {
  ornament("post", 0x442443, x, y + s * 0.73, z, s * 0.73, s * 0.13, s * 0.73, Math.PI / 2);
  ornament("loop", 0xf6ad56, x, y + s * 0.73, z + 0.075, s * 0.73, s * 0.73, s * 0.83);
  for (let i = -3; i <= 3; i++) {
    const h = Math.sqrt(0.64 * 0.64 - i * i * 0.029) * 2;
    ornament(
      "brick",
      i % 2 ? 0x207878 : 0x368c84,
      x + i * s * 0.17,
      y + s * 0.73,
      z + 0.083,
      s * 0.153,
      h * s,
      0.06,
    );
  }
  windowPane(x, y + s * 0.93, z + 0.12, s * 0.224);
  ornament("ball", 0xffcf69, x + s * 0.41, y + s * 0.65, z + 0.16, s * 0.077);
}
const paintedWood = basic(0xffffff, { vertexColors: true });
const chimneys = [];
function gardenCottage(parent, position, scale, yaw) {
  const cottage = new THREE.Mesh(gardenModels.Cottage, paintedWood);
  cottage.castShadow = true;
  cottage.scale.setScalar(scale);
  cottage.position.copy(position);
  cottage.rotation.y = yaw;
  cottage.updateMatrix();
  parent.add(cottage);
  skyBlockers.push(cottage);
  for (const [x, y, z] of [
    [-0.899, 0.93, 1.12],
    [0.899, 0.93, 1.12],
  ]) {
    const window = new V3(x, y, z).applyMatrix4(cottage.matrix);
    lanternLights.push(window.x, window.y, window.z);
  }
  chimneys.push(new V3(-0.73, 2.98, -0.23).applyMatrix4(cottage.matrix));
  return cottage;
}
const sy = surfaceHeight(4.45, -22.5);
door(4.28, sy, -21.26, 1.25);
windowPane(4.3, sy + 2.62, -21.56, 0.34);
for (const [x, z, s] of [
  [-6.4, -17, 0.8],
  [-9.1, -18.9, 1.27],
  [12.12, -18.1, 0.85],
  [-13, 4, 1.12],
  [4, 14, 1.4],
  [-3, 16, 0.89],
]) {
  const y = surfaceHeight(x, z);
  gardenCottage(scene, new V3(x, y, z), s, Math.atan2(-x, -z) * 0.7);
}
for (const side of [-1, 1]) {
  const a = new V3(side * 5, 3.48, -11.2);
  ornament("post", 0x593246, a.x, 1.65, a.z, 0.075, 3.7, 0.075);
  ornament("gem", 0xffcf64, a.x, 3.62, a.z, 0.13, 0.33, 0.13, 0, 0, 0, true);
  strand(a, new V3(side * 10, 4.2, -15.5), 1.28, 7);
}
