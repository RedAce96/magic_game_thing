// Windseed Ridge. All scenery shares a seed, a light source and a brush grain.
const ridge = (() => {
  const { sin, cos, PI, hypot } = Math;
  let seed = 417;
  function roll(a = 0, b = 1) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return a + ((b - a) * seed) / 4294967296;
  }
  const hill = new THREE.Group();
  hill.position.set(ridgeX, 0, ridgeZ);
  scene.add(hill);
  const floor = (x, z) => surfaceHeight(ridgeX + x, ridgeZ + z);
  const path = (z) => -1.18 + 0.71 * sin(z * 0.57) - 0.13 * z;
  function paint(size, draw) {
    const sheet = document.createElement("canvas");
    sheet.width = sheet.height = size;
    draw(sheet.getContext("2d"), size);
    const map = new THREE.CanvasTexture(sheet);
    map.anisotropy = 4;
    return map;
  }
  const grain = paint(512, (ctx, n) => {
    ctx.fillStyle = "#bebbb1";
    ctx.fillRect(0, 0, n, n);
    for (let i = 0; i < 12000; i++) {
      const x = roll(0, n),
        y = roll(0, n),
        w = roll(2, i < 1800 ? 51 : 15);
      ctx.fillStyle = i % 2 ? "#fff5d84d" : "#554f542e";
      ctx.beginPath();
      ctx.ellipse(x, y, w, w * roll(0.08, 0.45), roll(-0.68, 0.08), 0, 2 * PI);
      ctx.fill();
    }
  });
  grain.wrapS = grain.wrapT = THREE.RepeatWrapping;
  const pigment = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  pigment.onBeforeCompile = (shader) => {
    shader.uniforms.grain = { value: grain };
    shader.vertexShader =
      "varying vec3 brushPos;\n" +
      shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\nbrushPos=position;");
    shader.fragmentShader =
      "varying vec3 brushPos; uniform sampler2D grain;\n" +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `
      #include <color_fragment>
      vec3 axis=abs(cross(dFdx(brushPos),dFdy(brushPos)));
      axis/=max(.000001,axis.x+axis.y+axis.z);
      vec3 p=brushPos*.49;
      float g=dot(axis,vec3(texture2D(grain,p.zy).g,texture2D(grain,p.xz).g,texture2D(grain,p.xy).g));
      diffuseColor.rgb*=clamp(1.09+1.06*(g-.71),.76,1.29);
    `,
      );
  };
  // Merge static strokes into one indexed draw per material group.
  const verts = [],
    hues = [],
    indices = [];
  function vertex(x, y, z, c, k = 1) {
    verts.push(x, y, z);
    hues.push(c.r * k, c.g * k, c.b * k);
    return verts.length / 3 - 1;
  }
  function quad(a, b, c, d) {
    indices.push(a, b, c, a, c, d);
  }
  function flush(parent = hill) {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(verts, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(hues, 3));
    g.setIndex(indices.slice());
    g.computeVertexNormals();
    const mesh = shade(new THREE.Mesh(g, pigment));
    parent.add(mesh);
    skyBlockers.push(mesh);
    rayTargets.push(mesh);
    verts.length = hues.length = indices.length = 0;
    return mesh;
  }
  // Weathered blocks have chipped corners, darker feet and lichen along the lip.
  function stone(x, y, z, w, h, d, angle = 0, tilt = 0, moss = false) {
    const col = new THREE.Color([0xbaa787, 0xcbb692, 0xc1b59b, 0xada58e, 0xc3ae91][Math.floor(roll(0, 5))]);
    const green = new THREE.Color(0x888439);
    const outline = [
      [-0.43, -0.5],
      [-0.5, -0.41],
      [-0.5, 0.41],
      [-0.4, 0.5],
      [0.42, 0.5],
      [0.5, 0.39],
      [0.5, -0.43],
      [0.4, -0.5],
    ];
    const start = verts.length / 3;
    for (const [level, k] of [
      [-0.5, 0.9],
      [-0.39, 1],
      [0.41, 1],
      [0.5, 0.93],
    ]) {
      for (const [u, v] of outline) {
        const a = w * (u * k + roll(-0.04, 0.04)),
          b = d * (v * k + roll(-0.04, 0.04)),
          c = h * (level + roll(-0.046, 0.046));
        const dx = a * cos(tilt) - c * sin(tilt);
        vertex(
          x + dx * cos(angle) + b * sin(angle),
          y + c * cos(tilt) + a * sin(tilt),
          z + b * cos(angle) - dx * sin(angle),
          moss && level > roll(0.15, 0.49) ? green : col,
          roll(0.89, 1.04) * (0.93 + 0.18 * level),
        );
      }
    }
    for (let j = 0; j < 24; j++) {
      const a = start + j,
        b = start + 8 * Math.floor(j / 8) + ((j + 1) % 8);
      quad(a, b, b + 8, a + 8);
    }
    for (let j = 1; j < 7; j++)
      indices.push(start, start + j + 1, start + j, start + 24, start + 24 + j, start + 25 + j);
  }
  for (let j = 0; j < 220; j++) {
    const x = roll(-12, 13),
      z = roll(-11, 3);
    if (Math.abs(x - path(z)) < 1.14) continue;
    const r = roll(0.09, 0.45) * (Math.abs(x) > 4 ? 1.75 : 1);
    stone(x, floor(x, z), z, r * 1.5, r, r * 1.31, roll(-3, 3), roll(-0.44, 0.44), true);
  }
  for (let j = 0; j < 24; j++) {
    const z = 1 - j * 0.52,
      x = path(z) + roll(-0.25, 0.25);
    stone(
      x,
      floor(x, z) - 0.08,
      z,
      roll(0.94, 1.51),
      0.23,
      0.66,
      roll(-0.42, 0.42),
      roll(-0.09, 0.09),
      false,
    );
  }
  flush();
  // Each seed head is a spiral of individual parachutes. The same seed that
  // sits on the plant lifts off, righting itself as it catches the wind.
  const struck = { value: -30 };
  const gustCentre = new THREE.Vector2();
  const fluff = paint(128, (ctx) => {
    for (let i = 0; i < 72; i++) {
      const a = i * 2.4,
        r = roll(35, 62);
      ctx.strokeStyle = i % 3 ? "#fffbe9cc" : "#ffefc988";
      ctx.lineWidth = roll(0.75, 1.63);
      ctx.beginPath();
      ctx.moveTo(64, 64);
      ctx.quadraticCurveTo(
        64 + cos(a - 0.14) * 21,
        64 + sin(a - 0.14) * 21,
        64 + cos(a) * r,
        64 + sin(a) * r,
      );
      ctx.stroke();
    }
    const wash = ctx.createRadialGradient(64, 64, 1, 64, 64, 57);
    wash.addColorStop(0, "#fffbde4e");
    wash.addColorStop(1, "#ffeebe00");
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, 128, 128);
  });
  const silk = new THREE.PlaneGeometry(0.235, 0.235, 4, 4).rotateX(-PI / 2);
  const points = silk.attributes.position;
  for (let i = 0; i < points.count; i++)
    points.setY(i, 0.27 + 2.8 * (points.getX(i) ** 2 + points.getZ(i) ** 2));
  const sail = new THREE.MeshBasicMaterial({
    map: fluff,
    opacity: 0.76,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
  });
  const thread = new THREE.CylinderGeometry(0.003, 0.005, 0.28, 4).translate(0, 0.14, 0);
  const straw = new THREE.MeshBasicMaterial({ color: 0xffdda0 });
  const up = new V3(0, 1, 0);
  const heads = [];
  const coreGeo = new THREE.SphereGeometry(1, 16, 12);
  const centreMat = new THREE.MeshLambertMaterial({ color: 0xce8033 });
  const stemMat = new THREE.MeshLambertMaterial({ color: 0x92a343 });
  function seedHead(x, z, height, lean, radius) {
    const root = new V3(x, floor(x, z) - 0.09, z);
    const centre = root.clone().add(new V3(lean, height, 0.07));
    const stalk = new THREE.CatmullRomCurve3([
      root,
      root.clone().add(new V3(-lean * 0.24, height * 0.34, 0.12)),
      centre.clone().add(new V3(-lean * 0.26, -height * 0.3, -0.12)),
      centre,
    ]);
    const stem = shade(new THREE.Mesh(new THREE.TubeGeometry(stalk, 18, (0.038 * height) / 3, 7), stemMat));
    hill.add(stem);
    for (let j = 0; j < 9; j++) {
      const a = j * 2.4,
        l = roll(0.45, 1.1);
      const point = stalk.getPoint(0.06 + j * 0.02);
      const green = new THREE.Color(j % 2 ? 0x778f34 : 0x99a943);
      for (let k = 0; k <= 10; k++) {
        const u = k / 10,
          w = 0.155 * sin(PI * u) * (k % 2 ? 0.67 : 1);
        for (let side = -1; side <= 1; side++) {
          const id = vertex(
            point.x + u * l * cos(a) + side * w * sin(a),
            point.y + l * (1.9 * u - 1.65 * u * u) + Math.abs(side) * w * 0.36,
            point.z + u * l * sin(a) - side * w * cos(a),
            green,
            0.62 + 0.42 * u,
          );
          if (k && side !== -1) quad(id - 4, id - 3, id, id - 1);
        }
      }
    }
    const core = shade(new THREE.Mesh(coreGeo, centreMat));
    core.scale.setScalar(0.19 * radius);
    core.position.copy(centre);
    hill.add(core);
    // Aim against the seed head, including spaces between fine hairs.
    const target = new THREE.Mesh(coreGeo, new THREE.MeshBasicMaterial({ visible: false }));
    target.scale.setScalar(radius * 0.93);
    target.position.copy(centre);
    hill.add(target);
    rayTargets.push(target);
    const count = LOWEND ? 99 : 142;
    const tips = new THREE.InstancedMesh(silk, sail, count);
    const threads = new THREE.InstancedMesh(thread, straw, count);
    const seeds = [];
    for (let i = 0; i < count; i++) {
      const y = 1 - (2 * (i + 0.5)) / count,
        r = Math.sqrt(1 - y * y),
        a = i * 2.4;
      const dir = new V3(r * cos(a), y, r * sin(a));
      const length = radius * roll(0.87, 1.08);
      seeds.push({ dir, length, delay: roll(0.02, 1.58), phase: roll(0, PI * 2), speed: roll(0.64, 1.72) });
      tips.setColorAt(i, new THREE.Color(0xfff9e4).multiplyScalar(0.94 + 0.23 * y));
    }
    hill.add(threads, tips);
    heads.push({ centre, radius, target, threads, tips, seeds });
  }
  seedHead(-3.63, -7.4, 3.54, 0.69, 0.88);
  seedHead(-2.16, -7.08, 2.22, 0.78, 0.55);
  seedHead(-4.43, -6.36, 2.12, -0.26, 0.59);
  seedHead(-1.66, -5.68, 1.18, 0.16, 0.33);
  seedHead(-5.42, -9.65, 2.48, 0.22, 0.57);
  flush();
  function strike(point) {
    if (clockT - struck.value < 7) return;
    for (const { centre, radius } of heads) {
      const dx = point.x - ridgeX - centre.x,
        dz = point.z - ridgeZ - centre.z;
      if (hypot(dx, point.y - centre.y, dz) > radius + 0.14) continue;
      struck.value = clockT;
      gustCentre.set(centre.x, centre.z);
      noise(2.9, "bandpass", 660, 2600, 0.12, point, 0, 0.54, 0.5);
      return;
    }
  }
  const tuft = new THREE.Object3D(),
    axis = new V3();
  let resting = false;
  function scatter(t) {
    const age = t - struck.value;
    if (resting && age > 7) return;
    resting = age > 7;
    for (const { centre, radius, seeds, threads, tips, target } of heads) {
      target.scale.setScalar(
        radius * (1 - 0.68 * smoothGarden(1.3, 2, age) * (1 - smoothGarden(4.4, 6.7, age))),
      );
      for (let i = 0; i < seeds.length; i++) {
        const { dir, length, delay, phase, speed } = seeds[i];
        // Leave the sheltered side intact until the exposed seeds regrow.
        const u = dir.x < -0.53 ? 0 : Math.max(0, age - delay);
        const lift = smoothGarden(0, 0.91, u);
        const grow = smoothGarden(4.15, 5.46, u);
        // Reuse instances only after the drifting tuft has faded to zero.
        const fly = u < 4.15 ? u : 0,
          drifting = fly ? lift : 0;
        tuft.position.copy(centre).addScaledVector(dir, radius * 0.14);
        tuft.position.x += fly * speed * 1.62 + drifting * (0.54 * sin(phase + u * 2) + dir.x);
        tuft.position.y +=
          fly * (0.49 + 0.33 * sin(phase)) + drifting * (0.64 + 0.3 * cos(u * 3 + phase) + dir.y * 0.62);
        tuft.position.z += fly * (-1.03 + 0.82 * cos(phase)) + drifting * dir.z;
        axis
          .set(0.37 * sin(phase + u * 3), 1, 0.29 * cos(phase + u * 2))
          .normalize()
          .lerp(dir, 1 - drifting)
          .normalize();
        tuft.quaternion.setFromUnitVectors(up, axis);
        const size = 1 - smoothGarden(2.7, 4.12, u) + grow;
        tuft.scale.setScalar(length * 2.6 * size * (1 - 0.48 * drifting));
        tuft.updateMatrix();
        threads.setMatrixAt(i, tuft.matrix);
        tips.setMatrixAt(i, tuft.matrix);
      }
      threads.instanceMatrix.needsUpdate = tips.instanceMatrix.needsUpdate = true;
    }
  }
  // Wind-bent oaks. Sweep fluted bark around each limb and let the last
  // forks carry clusters of small leaf strokes in several intersecting planes.
  const sprays = [];
  function oak(x, z, s) {
    const h = floor(x, z) - 0.23;
    const point = (u, y, v) => new V3(x + s * u, h + s * y, z + s * v);
    function limb(controls, radius, end) {
      const curve = new THREE.CatmullRomCurve3(controls);
      const steps = controls.length * 3,
        frame = curve.computeFrenetFrames(steps, false);
      const start = verts.length / 3;
      const flutes = Array.from({ length: 11 }, () => roll(0.78, 1.16));
      for (let i = 0; i <= steps; i++) {
        const p = curve.getPointAt(i / steps),
          r = s * (end + (radius - end) * (1 - i / steps) ** 1.45);
        for (let j = 0; j < 11; j++) {
          const a = (j * 2 * PI) / 11 + i * 0.059;
          const v = p
            .clone()
            .addScaledVector(frame.normals[i], r * cos(a) * flutes[j])
            .addScaledVector(frame.binormals[i], r * sin(a) * flutes[j]);
          const n = vertex(
            v.x,
            v.y,
            v.z,
            new THREE.Color(j % 3 ? 0x775239 : 0x503d32),
            flutes[j] * roll(0.89, 1.18),
          );
          if (i) {
            const b = start + i * 11 + ((j + 1) % 11);
            quad(n - 11, b - 11, b, n);
          }
        }
      }
    }
    limb(
      [
        point(0, 0, 0),
        point(0.35, 1.5, 0),
        point(0.16, 2.65, 0.23),
        point(1.27, 4.46, 0),
        point(1.04, 6.9, -0.68),
      ],
      1.08,
      0.15,
    );
    for (let j = 0; j < 9; j++) {
      const a = j * 2.4;
      limb(
        [
          point(0.26, 1.59, 0),
          point(0.8 * cos(a), 0.58, 0.8 * sin(a)),
          point(1.8 * cos(a), 0.29, 1.8 * sin(a)),
          point(3 * cos(a), -0.23, 3 * sin(a)),
        ],
        0.38,
        0.025,
      );
    }
    for (let j = 0; j < 19; j++) {
      const a = j * 2.4,
        l = roll(2.3, 4.8),
        dx = l * cos(a),
        dz = l * sin(a),
        y = 6.37 + j * 0.15;
      const joint = point(0.86 + dx * 0.73, y - 0.84, dz * 0.67);
      const tip = point(1.52 + dx, y, dz);
      limb(
        [
          point(j < 6 ? 0.22 : 1, 2.6 + j * 0.14, 0.06),
          point(0.63 + dx * 0.38, y - 1.18, dz * 0.43),
          joint,
          tip,
        ],
        0.34,
        0.042,
      );
      for (let k = 0; k < 3; k++) {
        const to = tip
          .clone()
          .add(new V3(roll(-1.4, 1.36), roll(-0.52, 1.18), roll(-1.28, 1.28)).multiplyScalar(s));
        limb([joint, tip.clone().lerp(to, 0.43), to], 0.11, 0.014);
        sprays.push([to, s, roll(0.92, 1.25)]);
      }
    }
  }
  oak(-6.01, -3.56, 1.05);
  oak(11.84, -5.1, 0.62);
  oak(-10, 2, 0.94);
  flush();
  const leaves = paint(256, (ctx) => {
    for (let j = 0; j < 420; j++) {
      const a = j * 2.4,
        r = 109 * Math.sqrt(roll()),
        x = 128 + r * cos(a),
        y = 128 + 0.86 * r * sin(a);
      const b = Math.round(roll(120, 242) + 0.2 * (128 - y));
      ctx.fillStyle = "rgb(" + b + "," + b + "," + Math.round(b * 0.86) + ")";
      ctx.beginPath();
      ctx.ellipse(x, y, roll(7, 17), roll(3, 7), roll(-1.4, 0.62), 0, 2 * PI);
      ctx.fill();
    }
  });
  function windMaterial(map, strength) {
    const mat = new THREE.MeshBasicMaterial({ map, alphaTest: 0.43, side: THREE.DoubleSide });
    map.premultiplyAlpha = true;
    mat.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <map_fragment>",
        "#include <map_fragment>\ndiffuseColor.rgb/=max(.43,diffuseColor.a);",
      );
      shader.uniforms.time = gardenTime;
      shader.uniforms.struck = struck;
      shader.uniforms.gustCentre = { value: gustCentre };
      shader.fragmentShader =
        "varying float pulse;\n" +
        shader.fragmentShader.replace(
          "#include <color_fragment>",
          "#include <color_fragment>\ndiffuseColor.rgb+=pulse*vec3(.41,.24,.055);",
        );
      shader.uniforms.breeze = { value: strength };
      shader.vertexShader =
        "uniform float time,breeze,struck; uniform vec2 gustCentre; varying float pulse;\n" +
        shader.vertexShader.replace(
          "#include <project_vertex>",
          `
        vec4 p=instanceMatrix*vec4(transformed,1.);
        vec2 offset=instanceMatrix[3].xz-gustCentre;
        float front=length(offset)-(time-struck)*5.2;
        pulse=max(0.,1.-abs(front)*.82)*smoothstep(.07,.09,breeze);
        p.xz+=pulse*.27*uv.y*offset/max(.2,length(offset));
        float wave=sin(time*1.83-dot(instanceMatrix[3].xz,vec2(.81,.36)));
        float ripple=sin(time*3.6+dot(instanceMatrix[3].xz,vec2(-1.34,.62)));
        p.xz+=vec2(1.,.34)*breeze*uv.y*uv.y*(wave+.32*ripple);
        vec4 mvPosition=modelViewMatrix*p;
        gl_Position=projectionMatrix*mvPosition;
      `,
        );
    };
    return mat;
  }
  const planes = new THREE.PlaneGeometry();
  const batch = new THREE.Object3D();
  function stamp(mesh, n, x, y, z, w, h, a, rx, rz, color) {
    batch.position.set(x, y, z);
    batch.scale.set(w, h, 1);
    batch.rotation.set(rx, a, rz, "YXZ");
    batch.updateMatrix();
    mesh.setMatrixAt(n, batch.matrix);
    mesh.setColorAt(n, color);
  }
  const count = LOWEND ? 12 : 19;
  const crown = new THREE.InstancedMesh(planes, windMaterial(leaves, 0.065), sprays.length * count);
  let n = 0;
  for (const [p, s, k] of sprays) {
    for (let j = 0; j < count; j++) {
      const a = j * 2.4,
        dy = roll(-1, 1),
        r = s * 1.45 * Math.sqrt(1 - dy * dy);
      const c = new THREE.Color(0x416349).lerp(new THREE.Color(0xf8d149), 0.51 + 0.46 * dy).multiplyScalar(k);
      stamp(
        crown,
        n++,
        p.x + r * cos(a),
        p.y + dy * s,
        p.z + r * sin(a),
        s * roll(1.52, 2.45),
        s * 1.62,
        PI / 2 - a,
        -dy * 1.35,
        roll(-0.6, 0.6),
        c,
      );
    }
  }
  hill.add(crown);
  // Separate low-poly shadow volumes avoid rendering every leaf into the depth map.
  const shadeMass = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1),
    new THREE.MeshBasicMaterial(),
    sprays.length,
  );
  sprays.forEach(([p, s], i) => {
    batch.position.copy(p);
    batch.scale.set(s * 1.04, s * 0.79, s * 1.08);
    batch.updateMatrix();
    shadeMass.setMatrixAt(i, batch.matrix);
  });
  shadeMass.material.colorWrite = false;
  shadeMass.material.depthWrite = false;
  shadeMass.castShadow = true;
  hill.add(shadeMass);
  const grass = paint(256, (ctx) => {
    for (let j = 0; j < 58; j++) {
      const x = roll(-12, 219),
        h = roll(78, 242),
        lean = roll(12, 62),
        w = roll(4, 11);
      const paint = ctx.createLinearGradient(0, 256, 0, 256 - h);
      paint.addColorStop(0, "#474f43");
      paint.addColorStop(0.67, j % 2 ? "#d6d496" : "#a1ae7c");
      paint.addColorStop(1, "#fff4b6");
      ctx.fillStyle = paint;
      ctx.beginPath();
      ctx.moveTo(x - w, 256);
      ctx.quadraticCurveTo(x, 256 - h * 0.72, x + lean, 256 - h);
      ctx.quadraticCurveTo(x + w, 256 - h * 0.65, x + w, 256);
      ctx.fill();
      if (j % 10 === 0) {
        ctx.fillStyle = "#fff4ca";
        for (let k = 0; k < 6; k++) {
          ctx.beginPath();
          ctx.ellipse(x + lean - k * 1.43 + (k % 2) * 3, 256 - h + k * 4, 2.1, 5, 0.45, 0, PI * 2);
          ctx.fill();
        }
      }
    }
  });
  const groundCover = [];
  function field(map, total, breeze, flowers) {
    const mesh = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(1, 1, 1, 2).translate(0, 0.5, 0),
      windMaterial(map, breeze),
      total,
    );
    let i = 0;
    for (let j = 0; j < total; j++) {
      const a = j * 2.4,
        r = 15 * Math.sqrt(roll()),
        x = r * cos(a),
        z = r * sin(a) - 3;
      const lane = Math.abs(x - path(z));
      if (lane < roll(0.44, 0.81) && z > -11) continue;
      const tuft = 0.48 + 0.24 * sin(x * 1.42 + z * 0.8) + 0.27 * sin(x * 0.61 - z * 1.27);
      if (flowers && tuft < 0.5) continue;
      const size = roll(0.55, 1.22) * (0.6 + 0.64 * tuft);
      const c = flowers
        ? new THREE.Color(0xfff9e9)
        : new THREE.Color(0x72a84b).lerp(new THREE.Color(0xf5d964), tuft);
      const shade =
        1 - 0.41 * (1 - smoothGarden(1, 5, hypot(x + 4, z + 3))) * (0.77 + 0.22 * cos(x * 3 + z * 4));
      c.multiplyScalar(roll(0.82, 1.17) * shade);
      const w = flowers ? 0.36 : 0.67,
        h = flowers ? 0.64 : 0.45;
      stamp(mesh, i++, x, floor(x, z) - 0.046, z, size * w, size * h, roll(-PI, PI), 0, 0, c);
    }
    groundCover.push({ mesh, total: i });
    mesh.count = i;
    hill.add(mesh);
  }
  field(grass, LOWEND ? 15500 : 29000, 0.09, false);
  function flower(red) {
    return paint(256, (ctx) => {
      for (let j = 0; j < 3; j++) {
        const x = 64 + j * 64,
          y = roll(30, 139),
          bend = roll(-43, 40);
        ctx.strokeStyle = "#627132";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(x + bend, 256);
        ctx.quadraticCurveTo(x, 184, x, y);
        ctx.stroke();
        for (let k = 0; k < 6; k++) {
          const a = (k * PI) / 3;
          ctx.fillStyle = red ? ["#fc5527", "#c72e14", "#ff7234"][k % 3] : k % 2 ? "#fff7db" : "#e3dcbc";
          ctx.beginPath();
          ctx.ellipse(x + 11 * cos(a), y + 9 * sin(a), 13, 10, a, 0, 2 * PI);
          ctx.fill();
        }
        ctx.fillStyle = red ? "#612b20" : "#e8a136";
        ctx.beginPath();
        ctx.arc(x, y, 6, 0, PI * 2);
        ctx.fill();
      }
    });
  }
  field(flower(true), 650, 0.135, true);
  field(flower(false), 940, 0.12, true);
  function update(t, eye) {
    const distance = hypot(eye.x - ridgeX, eye.z - ridgeZ);
    hill.visible = distance < 65;
    // Each prefix of the seeded spiral covers the entire hillside. Thin it
    // gradually, skipping the foliage passes entirely back in the garden.
    const density = 1 - smoothGarden(16, 39, distance);
    for (const { mesh, total } of groundCover) {
      mesh.count = Math.floor(total * density);
      mesh.visible = mesh.count > 0;
    }
    if (hill.visible) scatter(t);
  }
  return { update, strike };
})();
