function onGardenPath(x, z) {
  for (const { dx, dz } of glades) {
    if (x * dx + z * dz > 9 && Math.abs(x * dz - z * dx) < 0.86) return true;
  }
  return false;
}
// Paint a gradient of leaf shadows and broken highlights onto the crown.
function blossomPaint() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 256;
  const g = c.getContext("2d"),
    wash = g.createLinearGradient(0, 0, 0, 256);
  wash.addColorStop(0, "#fffcee");
  wash.addColorStop(0.47, "#dfdaab");
  wash.addColorStop(1, "#445467");
  g.fillStyle = wash;
  g.fillRect(0, 0, 512, 256);
  for (let j = 0; j < 850; j++) {
    const x = rand(0, 512),
      y = rand(0, 256),
      r = rand(1, 4);
    g.fillStyle = j % 2 ? "#ffe7d95e" : "#242b4329";
    for (let k = 0; k < 5; k++) {
      g.beginPath();
      g.arc(x + Math.sin(k * 1.257) * r, y + Math.cos(k * 1.257) * r, r * 0.82, 0, 6.29);
      g.fill();
    }
  }
  return new THREE.CanvasTexture(c);
}
// A trail of warm stones winding towards the door in the wishing tree.
function pathX(z) {
  return 4.28 * smoothGarden(7, 21, -z) + Math.sin(z * 0.69) * 0.53;
}
for (let i = 0; i < 27; i++) {
  const z = -3.3 - i * 0.66,
    x = pathX(z) + Math.sin(i * 4) * 0.32;
  ornament(
    "ball",
    i % 2 ? 0x887b66 : 0xa4927c,
    x,
    surfaceHeight(x, z) - 0.07,
    z,
    rand(0.58, 0.83),
    0.122,
    rand(0.31, 0.43),
    0,
    Math.cos(i) * 0.32,
  );
}
// Inlaid compass floor.
{
  const c = document.createElement("canvas");
  c.width = c.height = 1024;
  const g = c.getContext("2d");
  g.translate(512, 512);
  g.fillStyle = "#254356";
  g.fillRect(-512, -512, 1024, 1024);
  for (let i = 0; i < 36; i++) {
    g.rotate(Math.PI / 18);
    g.fillStyle = i % 2 ? "#415b69" : "#3c5667";
    g.beginPath();
    g.arc(0, 0, 505, 0.004, 0.17);
    g.lineTo(0, 0);
    g.fill();
    g.strokeStyle = "#d9af76";
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(402, 0);
    g.lineTo(449, 22);
    g.lineTo(485, 0);
    g.lineTo(449, -22);
    g.closePath();
    g.stroke();
    if (i % 3 === 0) {
      g.fillStyle = "#82e4d5";
      g.beginPath();
      g.arc(449, 0, 8, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.ellipse(180, 0, 208, 56, 0, 0, Math.PI * 2);
      g.stroke();
    }
  }
  for (const r of [68, 91, 265, 388, 396, 489, 497]) {
    g.beginPath();
    g.arc(0, 0, r, 0, 2 * Math.PI);
    g.stroke();
  }
  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(2.9, 96),
    basic(0xffffff, { map: new THREE.CanvasTexture(c) }),
  );
  floor.position.y = 0.009;
  floor.rotation.x = -Math.PI / 2;
  scene.add(floor);
}
// Florets are brushed onto scalloped cutouts that follow the branch tips.
{
  const c = document.createElement("canvas");
  c.width = c.height = 192;
  const g = c.getContext("2d");
  for (let i = 0; i < 190; i++) {
    const a = i * 2.4,
      r = Math.sqrt(Math.random()) * 77,
      x = 96 + Math.cos(a) * r,
      y = 96 + Math.sin(a) * r * 0.82;
    const b = Math.floor(239 - y * 0.38 + rand(-24, 32));
    g.fillStyle = "rgb(255," + b + "," + b + ")";
    for (let k = 0; k < 5; k++) {
      g.beginPath();
      g.ellipse(x + Math.cos(k * 1.257) * 9, y + Math.sin(k * 1.257) * 9, 8, 3, k * 1.257, 0, 6.29);
      g.fill();
    }
  }
  const count = LOWEND ? 9 : 15;
  const m = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(),
    basic(0xffffff, { map: new THREE.CanvasTexture(c), side: THREE.DoubleSide, alphaTest: 0.55 }),
    blossomTufts.length * count,
  );
  const obj = new THREE.Object3D(),
    tint = new THREE.Color();
  let n = 0;
  for (const [x, y, z, s, t, col] of blossomTufts)
    for (let j = 0; j < count; j++) {
      const a = j * 2.4 + x,
        h = rand(-0.8, 0.95),
        r = Math.sqrt(1 - h * h);
      obj.position.set(x + s * r * Math.cos(a) * 1.19, y + h * s * 0.85, z + s * r * Math.sin(a) * 1.17);
      obj.rotation.set(-h, Math.PI / 2 - a, rand(-0.55, 0.55), "YXZ");
      obj.scale.set(s * 1.74, s * 1.56, 1);
      obj.updateMatrix();
      m.setMatrixAt(n, obj.matrix);
      m.setColorAt(n++, tint.set(col).multiplyScalar(0.78 + 0.21 * h + rand(0, 0.15)));
    }
  scene.add(m);
}
// Paint curved leaves on a shared cutout so even the headset can draw
// rounded tips without tessellating every leaf.
const meadow = (() => {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 192;
  const ctx = canvas.getContext("2d");
  ctx.lineCap = "round";
  for (const [root, tip, height, width] of [
    [72, 14, 103, 9],
    [96, 56, 144, 8],
    [108, 91, 115, 10],
    [128, 154, 177, 9],
    [143, 195, 126, 8],
    [159, 240, 94, 10],
    [110, 35, 74, 11],
    [134, 129, 111, 9],
    [155, 199, 72, 10],
  ]) {
    const paint = ctx.createLinearGradient(0, 192, 0, 192 - height);
    paint.addColorStop(0, "#706d64");
    paint.addColorStop(0.68, "#eae2ac");
    paint.addColorStop(1, "#ffffeb");
    ctx.strokeStyle = paint;
    for (let i = 0; i < 20; i++) {
      const point = (t) => [root + (tip - root) * t * t, 192 - height * t * (1.45 - 0.45 * t)];
      ctx.beginPath();
      ctx.moveTo(...point(i / 20));
      ctx.lineTo(...point((i + 1) / 20));
      ctx.lineWidth = width * (1.32 - 0.86 * Math.pow(i / 20, 3));
      ctx.stroke();
    }
  }
  const map = new THREE.CanvasTexture(canvas);
  map.premultiplyAlpha = true;
  const mat = basic(0xffffff, { map, alphaTest: 0.38, side: THREE.DoubleSide });
  const geo = new THREE.PlaneGeometry(0.61, 0.38, 1, 2).translate(0, 0.19, 0);
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.time = gardenTime;
    // Restore the edge colour after filtering transparent texels in distant tufts.
    sh.fragmentShader = sh.fragmentShader.replace(
      "#include <map_fragment>",
      "#include <map_fragment>\ndiffuseColor.rgb /= max(.38,diffuseColor.a);",
    );
    sh.vertexShader =
      "uniform float time;\n" +
      sh.vertexShader.replace(
        "#include <project_vertex>",
        `
     vec4 meadowPos=instanceMatrix*vec4(transformed,1.);
     vec2 root=instanceMatrix[3].xz;
     float wave=sin(time*1.7-dot(root,vec2(.83,.51)));
     float ripple=sin(time*3.4+dot(root,vec2(-1.52,.83)));
     float bend=.25+.47*wave+.12*ripple;
     float flex=position.y*position.y*instanceMatrix[1].y;
     meadowPos.xz+=flex*vec2(bend,bend*.38+.13*ripple);
     meadowPos.y-=flex*bend*bend*.28;
     vec4 mvPosition=modelViewMatrix*meadowPos;
     gl_Position=projectionMatrix*mvPosition;
   `,
      );
  };
  return { geo, mat };
})();
{
  const { geo, mat } = meadow;
  const n = LOWEND ? 27000 : 49000,
    grass = new THREE.InstancedMesh(geo, mat, n),
    o = new THREE.Object3D(),
    color = new THREE.Color();
  const a = new THREE.Color(0xffdc67),
    b = new THREE.Color(0x77aa45);
  for (let i = 0; i < n; i++) {
    const angle = i * 2.4,
      r = rand(2.8, 23),
      x = Math.sin(angle) * r,
      z = Math.cos(angle) * r;
    const k = 0.5 + 0.25 * Math.cos(z * 0.7 + x * 0.93) + 0.25 * Math.sin(x * 0.63 - z * 0.4);
    const lane = (x > 6.9 && x < 16.3 && Math.abs(z) < 1.62) || onGardenPath(x, z);
    const trail = Math.abs(x - (11.8 + 0.51 * Math.cos(z))) < 0.53 && z < -10 && z > -18;
    const s = lane || trail ? 0.01 : rand(0.46, 1.28) * (z < 0 && Math.abs(x - pathX(z)) < 0.85 ? 0.16 : 1);
    o.position.set(x, surfaceHeight(x, z) - 0.03, z);
    o.rotation.y = angle * 3.7;
    o.scale.set(s, s, s);
    o.updateMatrix();
    grass.setMatrixAt(i, o.matrix);
    grass.setColorAt(i, color.copy(a).lerp(b, k).multiplyScalar(rand(0.55, 1)));
  }
  scene.add(grass);
}
// Bellflowers and small clusters of luminous mushrooms.
for (let i = 0; i < 560; i++) {
  const a = i * 2.4,
    r = rand(3.2, 22),
    x = Math.cos(a) * r,
    z = Math.sin(a) * r;
  if (
    onGardenPath(x, z) ||
    (x > 6.7 && x < 16.5 && Math.abs(z) < 2) ||
    (z < 0 && Math.abs(x - pathX(z)) < 1.1)
  )
    continue;
  const c = [0xffcd62, 0xef552f, 0xfffbee, 0xa694ed, 0xffeac4][i % 5];
  for (let j = 0; j < 4; j++) {
    const u = x + rand(-0.42, 0.42),
      v = z + rand(-0.42, 0.42),
      y = surfaceHeight(u, v),
      h = rand(0.24, 0.53);
    ornament("stem", 0x627532, u, y + h * 0.5, v, 0.009, h, 0.009);
    ornament("bloom", c, u, y + h, v, 0.078, 0.061, 0.078, 0.69, 0, rand(-0.6, 0.6), true);
  }
}
for (let i = 0; i < 55; i++) {
  const a = i * 2.4,
    r = rand(5, 21),
    x = r * Math.cos(a),
    z = r * Math.sin(a);
  if (
    onGardenPath(x, z) ||
    (x > 6.7 && x < 16.5 && Math.abs(z) < 2) ||
    (z < 0 && Math.abs(x - pathX(z)) < 1.1)
  )
    continue;
  for (let j = 0; j < 3; j++) {
    const u = x + rand(-0.39, 0.39),
      v = z + rand(-0.39, 0.39),
      y = surfaceHeight(u, v),
      s = rand(0.35, 1.1);
    ornament("post", 0xffdbb7, u, y + s * 0.23, v, 0.069 * s, 0.46 * s, 0.069 * s);
    ornament(
      "ball",
      i % 2 ? 0xd26437 : 0xd3ab70,
      u,
      y + s * 0.43,
      v,
      0.148 * s,
      0.091 * s,
      0.148 * s,
      0,
      0,
      0.12,
      true,
    );
    if (!j) lanternLights.push(u, y + s * 0.4, v);
  }
}
// Broken sandstone path and a split-rail fence along the brow of the hill.
for (let i = 0; i < 11; i++) {
  const z = -10.9 - i * 0.55,
    x = 11.8 + 0.51 * Math.cos(z);
  ornament(
    "pearl",
    i % 2 ? 0x827969 : 0x93826a,
    x,
    surfaceHeight(x, z) - 0.09,
    z,
    0.54,
    0.16,
    0.36,
    0.045,
    i * 0.35,
    -0.02,
  );
}
for (let i = 0; i < 6; i++) {
  const x = 13.45 + i * 0.86,
    z = -18.35 + i * 0.56,
    y = surfaceHeight(x, z);
  ornament("brick", 0x745139, x, y + 0.32, z, 0.112, 0.82, 0.116, 0, -0.58, 0.06 * Math.cos(i));
  if (i === 0) continue;
  const prev = surfaceHeight(x - 0.86, z - 0.56);
  for (const h of [0.24, 0.54])
    ornament(
      "brick",
      0x906342,
      x - 0.43,
      (y + prev) * 0.5 + h,
      z - 0.28,
      1.12,
      0.09,
      0.078,
      0,
      -0.58,
      Math.atan(y - prev),
    );
}
buildOrchard();
const lightCloud = new THREE.Points(
  new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(lanternLights, 3)),
  new THREE.PointsMaterial({
    map: dotTex,
    color: 0xff873a,
    size: 1.82,
    opacity: 0.65,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  }),
);
scene.add(lightCloud);
