// The outer gardens share the orchard's materials, but are batched separately
// so unseen details can be culled as a group on headsets.
const districts = [];
const gladeGold = 0xf5ac5d,
  bark = 0x733550;
function makeGlade(site, id) {
  const { x, z, dx, dz, tint } = site;
  const yaw = -site.angle;
  const district = new THREE.Group();
  const details = new THREE.Group();
  district.add(details);
  scene.add(district);
  const floor = (u, v) => surfaceHeight(x - dz * u - dx * v, z + dx * u - dz * v);
  const world = (u, h, v) => new V3(x - dz * u - dx * v, h, z + dx * u - dz * v);
  function put(shape, col, u, y, v, w, h = w, d = w, rx = 0, rz = 0, glow = false) {
    const p = world(u, y, v);
    ornament(shape, col, p.x, p.y, p.z, w, h, d, rx, yaw, rz, glow);
  }
  const light = (u, y, v, s = 1) => {
    const p = world(u, y, v);
    lantern(p.x, p.y, p.z, s);
  };
  const motions = [];
  function spin(geometry, color, u, y, v, speed, tilt = 0) {
    const m = new THREE.Mesh(geometry, basic(color, { side: THREE.DoubleSide }));
    m.position.copy(world(u, y, v));
    district.add(m);
    motions.push((t, pulse) => {
      m.rotation.set(tilt, yaw + speed * t, t * 0.13, "YXZ");
      m.scale.setScalar(1 + pulse * 0.17);
    });
  }
  const lightsStart = lanternLights.length;
  // A lantern gate on each causeway and a stone trail back to the common.
  for (let j = 0; j < 44; j++) {
    const v = 3 + j * 0.78,
      u = Math.sin(j * 1.47) * 0.22;
    put("pearl", j % 2 ? 0xb2999b : 0xe3b49c, u, floor(u, v) - 0.085, v, 0.76, 0.14, 0.48);
    if (j % 5 === 1) {
      const side = j % 2 === 0 ? 1 : -1,
        w = side * 1.48,
        h = floor(w, v);
      put("post", bark, w, h + 0.51, v, 0.07, 1.16, 0.07);
      light(w, h + 1.36, v, 1.2);
    }
  }
  for (const v of [14, 26]) {
    const base = floor(0, v);
    const gate = new THREE.Mesh(gardenModels.Threshold, paintedWood);
    gate.position.copy(world(0, base, v));
    gate.rotation.y = yaw;
    district.add(gate);
    skyBlockers.push(gate);
    for (const s of [-1, 1]) light(s * 1.48, base + 2.54, v + 0.16, 1.2);
    if (v === 14) put("gem", tint, 0, base + 3.28, v + 0.21, 0.29, 0.5, 0.12, 0, 0, true);
  }
  const y = floor(0, 0);
  if (id === 0) {
    // The astrolabe.
    for (let j = 0; j < 3; j++)
      spin(
        new THREE.TorusGeometry(3.28 - j * 0.46, 0.054, 6, 64),
        j === 1 ? tint : gladeGold,
        0,
        y + 4,
        0,
        0.18 + j * 0.14,
        j * 0.7,
      );
    spin(new THREE.OctahedronGeometry(1.21), 0xffe391, 0, y + 4, 0, 0.65);
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6,
        r = 3.84,
        u = Math.cos(a) * r,
        v = Math.sin(a) * r;
      if (v > 2.8) continue;
      const h = 1.7 + 0.62 * Math.cos(a * 4);
      put("cap", 0x685283, u, y + h * 0.5, v, 0.38, h, 0.38);
      put("gem", tint, u, y + h + 0.37, v, 0.24, 0.53, 0.24, 0, 0, true);
    }
  } else if (id === 1) {
    // Bellwood's curved arcade. Brass bells hang at different heights.
    const pivots = [];
    for (let i = 0; i < 7; i++) {
      const a = (i - 3) * 0.46,
        u = Math.sin(a) * 4.8,
        v = -Math.cos(a) * 4.8,
        h = y + 4.8 + 1.6 * Math.cos(a);
      put("post", bark, u, (h + y) / 2, v, 0.19, h - y, 0.19);
      put("pearl", 0xff985d, u, h + 0.13, v, 1.84, 1.03, 1.45);
      put("pearl", 0xf95b77, u + 0.72, h + 0.63, v, 1.17, 0.85, 1.22);
      put("brick", bark, u, h - 0.6, v + 1.26, 0.23, 0.24, 2.88);
      const drop = 1.21 + (i % 3) * 0.38;
      pivots.push({ origin: world(u, h - 0.61, v + 2.4), drop });
    }
    // Keep all seven moving bells in four draws, with one pivot per rope.
    const parts = [
      ["stem", toon(gladeGold), 0, 0.025, 0],
      ["cap", toon(0xf5af49), 0.34, 0.59, 0.77],
      ["loop", basic(0xffdf8b), 0.74, 0.62, 0.62],
      ["pearl", basic(0xffe9a2), 0.89, 0.17, 0.21],
    ];
    const pivot = new THREE.Object3D();
    for (const [shape, material, offset, w, h] of parts) {
      const batch = new THREE.InstancedMesh(gardenForms[shape], material, 7);
      batch.frustumCulled = false;
      district.add(batch);
      const piece = new THREE.Object3D();
      piece.rotation.x = shape === "loop" ? Math.PI / 2 : 0;
      motions.push((t, pulse) => {
        pivots.forEach(({ origin, drop }, i) => {
          pivot.position.copy(origin);
          pivot.rotation.set(0, yaw, (0.035 + pulse * 0.55) * Math.sin(t * 3.6 - i * 0.8), "YXZ");
          pivot.updateMatrix();
          piece.position.y = h ? -drop - offset : -drop / 2;
          piece.scale.set(w, h || drop, w);
          piece.updateMatrix();
          batch.setMatrixAt(i, pivot.matrix.multiply(piece.matrix));
        });
        batch.instanceMatrix.needsUpdate = true;
      });
    }
  } else if (id === 2) {
    // A cluster of crooked, warm-windowed houses with polka-dot roofs.
    for (let i = 0; i < 7; i++) {
      const u = (i - 3) * 2.76,
        v = -5.1 + Math.abs(i - 3) * 2.9,
        s = [1.1, 0.86, 1.1, 1.84, 0.92, 1.34, 0.84][i],
        h = floor(u, v);
      const cottage = gardenCottage(district, world(u, h, v), s * 1.06, yaw - u * 0.084);
      const lamp = new V3(0.87, 1.18, 0.94).applyMatrix4(cottage.matrix);
      lantern(lamp.x, lamp.y, lamp.z, s * 0.82);
    }
  } else {
    // Lotus Spring. The pond is shallow enough to walk across.
    put("post", 0x226b88, 0, y + 0.02, 0, 5, 0.055, 5);
    for (let j = 0; j < 4; j++)
      spin(new THREE.TorusGeometry(1.2 + j * 0.9, 0.023, 5, 64), 0x87ffdc, 0, y + 0.085, 0, 0, Math.PI / 2);
    for (let j = 0; j < 16; j++) {
      const a = j * 2.4,
        r = j < 8 ? 1.3 : 0.65;
      const p = world(Math.cos(a) * r, y + 0.93, Math.sin(a) * r);
      ornament(
        "ball",
        j < 8 ? 0xfd659b : 0xffb2b5,
        p.x,
        p.y,
        p.z,
        0.56,
        1.52,
        0.41,
        0,
        yaw - a,
        j < 8 ? -0.98 : -0.53,
      );
    }
    put("pearl", 0xffed9a, 0, y + 2.03, 0, 0.58, 0.58, 0.58, 0, 0, true);
    for (let i = 0; i < 21; i++) {
      const a = i * 2.4,
        r = 3.14 + (i % 5) * 0.46;
      put("pearl", 0x389b89, r * Math.cos(a), y + 0.09, r * Math.sin(a), 0.53, 0.06, 0.46);
    }
  }
  buildOrchard(district);
  // Small flowering trees surround each glade and lead back into the mist.
  for (let i = 0; i < 24; i++) {
    const a = i * 2.4,
      r = rand(9.5, 14.7),
      u = Math.cos(a) * r,
      v = Math.sin(a) * r;
    if (v > 0 && Math.abs(u) < 3) continue;
    const base = floor(u, v),
      s = rand(0.67, 1.54);
    put("cap", bark, u, base + 1.16 * s, v, 0.25 * s, 2.6 * s, 0.25 * s);
    for (let j = 0; j < 6; j++) {
      const k = j * 2.4;
      put(
        "pearl",
        j % 3 ? tint : 0xf15b92,
        u + s * Math.sin(k),
        base + (2.24 + j * 0.24) * s,
        v + s * Math.cos(k),
        1.27 * s,
        0.94 * s,
        1.26 * s,
      );
    }
    if (i % 2) light(u, base + 1.57 * s, v + s, s * 0.88);
  }
  buildOrchard(district);
  const positions = lanternLights.slice(lightsStart);
  const lights = new THREE.Points(
    new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(positions, 3)),
    lightCloud.material,
  );
  district.add(lights);
  const clumps = new THREE.InstancedMesh(meadow.geo, meadow.mat, LOWEND ? 5800 : 11000);
  const o = new THREE.Object3D(),
    col = new THREE.Color(),
    top = new THREE.Color(tint);
  for (let i = 0; i < clumps.count; i++) {
    const a = i * 2.4,
      r = rand(1.28, 14);
    const u = i % 5 === 0 ? (i % 2 ? 1 : -1) * rand(1.04, 3.4) : r * Math.cos(a),
      v = i % 5 === 0 ? rand(11, 25) : r * Math.sin(a);
    const h = floor(u, v);
    o.position.copy(world(u, h - 0.022, v));
    o.rotation.y = a;
    const clear = (v > 0 && Math.abs(u) < 0.8) || (id === 3 && Math.hypot(u, v) < 5);
    o.scale.setScalar(clear ? 0.01 : rand(0.8, 1.64));
    o.updateMatrix();
    clumps.setMatrixAt(i, o.matrix);
    clumps.setColorAt(i, col.set(0x20616a).lerp(top, rand(0.02, 0.63)).multiplyScalar(0.74));
    if (i % 18 === 0 && !clear) {
      put("stem", 0x257f80, u, h + 0.2, v, 0.013, 0.44, 0.013);
      put("bud", i % 36 ? tint : 0xffdaa6, u, h + 0.44, v, 0.069, 0.105, 0.069, 0, 0, true);
    }
  }
  details.add(clumps);
  buildOrchard(details);
  // A loose spiral of light gathers around each landmark and rises on a cast.
  const embers = new THREE.BufferAttribute(new Float32Array(3 * 144), 3);
  const glow = lightCloud.material.clone();
  glow.color.set(tint);
  const swarm = new THREE.Points(new THREE.BufferGeometry().setAttribute("position", embers), glow);
  swarm.position.set(x, y, z);
  swarm.frustumCulled = false;
  details.add(swarm);
  motions.push((t, pulse) => {
    if (!details.visible) return;
    glow.size = 0.25 + 0.3 * pulse;
    glow.opacity = 0.76 + pulse * 0.24;
    for (let i = 0; i < embers.count; i++) {
      const a = i * 2.4 + t * 0.36;
      const r = 2.9 + 1.2 * Math.sin(i * 13 + t * 0.53) + pulse * 1.9;
      const h =
        0.4 +
        1.4 * (1 + Math.sin(2 * a + t * 0.51)) +
        0.49 * Math.sin(i * 71 + t) +
        pulse * (1 + (i % 5) * 0.6);
      embers.setXYZ(i, r * Math.sin(a), h, r * Math.cos(a));
    }
    embers.needsUpdate = true;
  });
  const home = world(-1.47, 1.08, 6);
  lanternHare(home.x, surfaceHeight(home.x, home.z) + 1, home.z, 1, tint);
  const sign = document.createElement("canvas");
  sign.width = 512;
  sign.height = 120;
  const g = sign.getContext("2d");
  g.fillStyle = "#3d2549";
  g.strokeStyle = "#ffd48b";
  g.lineWidth = 6;
  g.beginPath();
  g.roundRect(4, 4, 504, 112, 32);
  g.fill();
  g.stroke();
  g.fillStyle = "#fff3ca";
  g.font = "italic bold 55px Georgia,serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(site.name, 256, 63, 460);
  const plaque = new THREE.Mesh(
    new THREE.PlaneGeometry(2.36, 0.554),
    basic(0xffffff, { map: new THREE.CanvasTexture(sign), transparent: true }),
  );
  plaque.position.copy(world(0, floor(0, 26) + 3.24, 26.3));
  plaque.rotation.y = yaw;
  district.add(plaque);
  // Instanced meshes in r128 have no automatic culling. Bound the trail
  // separately to avoid extending the entire grove back to the spawn.
  const grove = new THREE.Box3().setFromCenterAndSize(world(0, 2, 0), new V3(39, 21, 39));
  const path = new THREE.Box3();
  for (const u of [-3, 3])
    for (const v of [12, 38]) for (const h of [-2, 6]) path.expandByPoint(world(u, h, v));
  districts.push({ site, district, details, motions, grove, path });
}
glades.forEach(makeGlade);
// A single draw for all the drifting wisps. Keep their origins in world space.
const smokeOrigins = [],
  smokePhases = [];
for (const [i, origin] of chimneys.entries()) {
  for (let j = 0; j < 7; j++) {
    smokeOrigins.push(origin.x, origin.y, origin.z);
    smokePhases.push((j + i * 0.618) / 7);
  }
}
const smokeGeo = new THREE.BufferGeometry();
smokeGeo.setAttribute("position", new THREE.Float32BufferAttribute(smokeOrigins, 3));
smokeGeo.setAttribute("phase", new THREE.Float32BufferAttribute(smokePhases, 1));
const chimneySmoke = new THREE.Points(
  smokeGeo,
  new THREE.ShaderMaterial({
    uniforms: { t: gardenTime },
    transparent: true,
    depthWrite: false,
    vertexShader: `uniform float t; attribute float phase; varying float strength;
    void main(){
      float age=fract(t*.29+phase);
      vec3 p=position+vec3(age*(.69+.37*sin(t+position.x+age*5.)),age*2.76,.36*age*cos(t*1.4+phase*7.));
      vec4 mv=modelViewMatrix*vec4(p,1.);
      gl_Position=projectionMatrix*mv;
      gl_PointSize=clamp((45.+240.*age)*projectionMatrix[1][1]/max(.1,-mv.z),1.,140.);
      strength=.36*(1.-age)*smoothstep(0.,.09,age)*(1.-smoothstep(22.,48.,-mv.z));
    }`,
    fragmentShader: `varying float strength;
    void main(){float r=length(gl_PointCoord-.5);gl_FragColor=vec4(1.,.81,.85,strength*(1.-smoothstep(.16,.5,r)));}`,
  }),
);
chimneySmoke.frustumCulled = false;
scene.add(chimneySmoke);
const gardenFrustum = new THREE.Frustum(),
  gardenProjection = new THREE.Matrix4();
function updateGlades(t, eye, energy, view) {
  const xr = renderer.xr.isPresenting;
  if (!xr)
    gardenFrustum.setFromProjectionMatrix(
      gardenProjection.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse),
    );
  for (const { site, district, details, motions, grove, path } of districts) {
    const range = Math.hypot(site.x - eye.x, site.z - eye.z);
    // The headset has separate eye frusta. Keep both views at the edges.
    district.visible =
      range < 105 && (xr || gardenFrustum.intersectsBox(grove) || gardenFrustum.intersectsBox(path));
    details.visible = range < 34;
    if (!district.visible) continue;
    const pulse = energy * Math.max(0, 1 - Math.hypot(site.x - wishPoint.x, site.z - wishPoint.z) / 12);
    for (const animate of motions) animate(t, pulse);
  }
}
