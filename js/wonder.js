// The sky gardens, lantern koi and path flowers all run without a cast.
// Bake small painted parts together once. Copies share a single geometry.
const wonder = (() => {
  const { sin, cos, PI } = Math,
    tau = PI * 2;
  const { ball, pearl, post, brick, gem, loop } = gardenForms;
  const gold = 0xffca61,
    cream = 0xffefbc,
    plum = 0x54305d,
    leaf = 0x41d7b2;
  const paint = basic(0xffffff, { vertexColors: true, side: THREE.DoubleSide, fog: false });
  function model(draw) {
    const pos = [],
      rgb = [],
      idx = [],
      o = new THREE.Object3D(),
      v = new V3(),
      c = new THREE.Color();
    draw((geo, color, x, y, z, w, h = w, d = w, rz = 0, rx = 0, ry = 0, lit = false) => {
      o.position.set(x, y, z);
      o.rotation.set(rx, ry, rz, "YXZ");
      o.scale.set(w, h, d);
      o.updateMatrix();
      const start = pos.length / 3,
        attr = geo.attributes;
      for (let i = 0; i < attr.position.count; i++) {
        v.fromBufferAttribute(attr.position, i).applyMatrix4(o.matrix);
        pos.push(v.x, v.y, v.z);
        v.fromBufferAttribute(attr.normal, i).applyQuaternion(o.quaternion);
        const light = lit ? 1 : 0.83 + 0.17 * v.y - 0.09 * v.x;
        c.set(color);
        rgb.push(c.r * light, c.g * light, c.b * light + (1 - light) * 0.24);
      }
      for (let i = 0; i < (geo.index || attr.position).count; i++)
        idx.push(start + (geo.index ? geo.index.getX(i) : i));
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3));
    g.setIndex(idx);
    return g;
  }
  function add(parent, geo, mat = paint, x = 0, y = 0, z = 0) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }
  const cone = new THREE.ConeGeometry(1, 1, 14);
  const land = new THREE.CylinderGeometry(1, 0.26, 1, 11);
  function island(kind) {
    return model((part) => {
      part(land, 0x694787, 0, -1.65, 0, 3.74, 3.3, 3.74);
      for (let i = 0; i < 15; i++) {
        const a = i * 2.4,
          s = 0.65 + 0.44 * sin(i * 47);
        part(gem, i % 2 ? 0x72548f : 0x493763, cos(a) * 2.54, -0.88, sin(a) * 2.54, 0.91, 1.87 * s, 1.1);
        part(pearl, i % 2 ? 0x229892 : leaf, cos(a) * 2.99, 0.14, sin(a) * 2.99, 0.83, 0.47 + 0.19 * s, 0.87);
        if (i % 3 === 0) {
          const r = 3.37,
            drop = 1.6 + s * 2.3;
          part(post, gold, cos(a) * r, -drop / 2, sin(a) * r, 0.025, drop, 0.025);
          part(gem, cream, cos(a) * r, -drop, sin(a) * r, 0.23, 0.51, 0.23);
        }
      }
      part(pearl, 0x5bc19c, 0, 0.27, 0, 3.52, 0.59, 3.52);
      part(gem, 0xffbb7f, 0, -3.71, 0, 0.66, 1.34, 0.66);
      part(loop, gold, 0, -3.39, 0, 1, 1, 1, 0, 1.57);
      for (const i of [-1, 1]) {
        const x = i * 2.35;
        part(post, plum, x, 1.5, 0.35, 0.16, 2.1, 0.16, -i * 0.14);
        for (let k = 0; k < 7; k++) {
          const a = k * 2.4;
          part(
            pearl,
            [0xff82ae, 0xffb8ac, 0xde4c8e][k % 3],
            x + 0.68 * cos(a),
            2.36 + k * 0.13,
            0.39 + 0.75 * sin(a),
            0.94,
            0.76,
            0.91,
          );
        }
      }
      if (kind === 0) {
        part(new THREE.CylinderGeometry(0.83, 1.36, 4.24, 16), 0xffddac, 0, 2.64, -0.49, 1);
        for (const y of [1, 3.5, 4.69])
          part(post, plum, 0, y, -0.49, 1.39 - y * 0.099, 0.16, 1.39 - y * 0.099);
        part(cone, 0xdc5276, 0, 5.71, -0.49, 1.53, 2.29, 1.53);
        part(ball, gold, 0, 6.94, -0.49, 0.19);
        part(brick, plum, 0, 1.37, 0.79, 0.79, 1.32, 0.13);
        part(ball, cream, 0, 1.64, 0.89, 0.23, 0.23, 0.06);
        for (let i = 0; i < 8; i++) {
          const a = (i * PI) / 4;
          part(ball, 0xffad42, 1.12 * cos(a), 2.86, 1.12 * sin(a) - 0.49, 0.21, 0.34, 0.21);
        }
      } else {
        for (const i of [-1, 0, 1]) {
          const x = i * 1.23,
            y = i ? 2.35 : 3.78,
            z = i ? 0.12 : -0.95;
          part(post, 0xec9a85, x, y * 0.5 + 0.33, z, 0.73, y, 0.73);
          part(cone, 0x5352a5, x, y + 1.35, z, 1.12, 2.25, 1.12);
          part(gem, gold, x, y + 2.67, z, 0.15, 0.39, 0.15);
          for (let j = 0; j < 6; j++)
            part(
              ball,
              cream,
              x + 0.73 * cos((j * PI) / 3),
              y - 0.22,
              z + 0.73 * sin((j * PI) / 3),
              0.15,
              0.27,
              0.15,
            );
        }
      }
    });
  }
  const lands = [island(0), island(1)];
  const sails = model((part) => {
    for (let i = 0; i < 4; i++) {
      const a = (i * PI) / 2;
      part(brick, plum, -sin(a) * 1.5, cos(a) * 1.5, 0, 0.11, 3.08, 0.11, a);
      part(
        brick,
        cream,
        -sin(a) * 1.98 + 0.31 * cos(a),
        cos(a) * 1.98 + 0.31 * sin(a),
        0,
        0.56,
        2.12,
        0.067,
        a,
      );
      part(
        brick,
        0xf07770,
        -sin(a) * 2.76 + 0.31 * cos(a),
        cos(a) * 2.76 + 0.31 * sin(a),
        0.05,
        0.57,
        0.21,
        0.052,
        a,
      );
    }
    part(ball, gold, 0, 0, 0.1, 0.39);
    part(ball, cream, 0, 0, 0.36, 0.2);
  });
  const cascade = new THREE.ShaderMaterial({
    uniforms: { t: gardenTime },
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
    vertexShader: `uniform float t; varying vec2 q;
   void main(){q=uv;vec3 p=position;
     float f=1.-uv.y;
     p.x*=.81+f*.52;p.x+=f*(.46*sin(6.*f+t)+.28*sin(11.*f-t));
     p.z+=.83*(1.-exp(-13.*f));
     gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
   }`,
    fragmentShader: `uniform float t;varying vec2 q;
   void main(){
     float f=1.-q.y,u=q.x+.016*sin(17.*f+t);
     float streak=.5+.5*sin(83.*u+3.*sin(17.*u));
     float falling=.5+.5*cos(39.*sqrt(f+.04)-6.*t+22.*u+3.*streak);
     float edge=smoothstep(.0,.11,min(u,1.-u));
     float a=(1.-smoothstep(.22,1.,f))*(.66+.3*streak+.2*falling);
     vec3 c=mix(vec3(.21,.93,1.),vec3(.69,.64,1.),f)+.4*pow(falling,5.)+.19*streak;
     gl_FragColor=vec4(c,edge*a);
   }`,
  });
  const sheet = new THREE.PlaneGeometry(1.38, 11, 4, 28);
  const isles = [];
  // Off the trail axes, keeping the gates and the moon clear.
  for (const [i, [x, y, z, size]] of [
    [-19, 11, -32, 1.41],
    [23, 14, -34, 1.15],
    [34, 10, -9, 1.26],
    [28, 15, 30, 1.69],
    [-18, 12, 35, 1.54],
    [-38, 13, 17, 1.21],
    [-40, 14, -22, 0.84],
    [8, 14, -66, 1.34],
    [65, 11, 15, 1.27],
    [-9, 15, 67, 1.51],
    [-69, 12, -14, 1.45],
  ].entries()) {
    const g = new THREE.Group();
    scene.add(g);
    g.position.set(x, y, z);
    g.scale.setScalar(size);
    g.rotation.y = Math.atan2(-x, -z);
    const land = add(g, lands[i % 2]);
    skyBlockers.push(land);
    const rotor = i % 2 ? null : add(g, sails, paint, 0, 4.32, 1.72);
    if (rotor) skyBlockers.push(rotor);
    add(g, sheet, cascade, 0.68, -5.1, 3.49);
    isles.push({ g, rotor, y });
  }
  // Lantern koi. The spine bends progressively from gills to the long tail.
  const koi = model((part) => {
    part(new THREE.SphereGeometry(1, 32, 18), 0xffecc2, 0, 0, 0, 0.88, 0.39, 0.364);
    part(ball, 0xff8750, -0.65, 0, 0, 0.43, 0.2, 0.16);
    for (const side of [-1, 1]) {
      part(ball, 0xff9b60, -1.14, 0.21 * side, 0, 0.57, 0.163, 0.069, -side * 0.54);
      part(ball, 0xffdb87, -1.22, 0.145 * side, 0, 0.54, 0.09, 0.05, -side * 0.35);
      part(ball, 0xff9d64, -0.19, -0.16, 0.42 * side, 0.43, 0.057, 0.21, -0.04, side * 0.33, -side * 0.4);
      part(ball, 0xffc24d, 0.53, 0.05, side * 0.29, 0.117, 0.123, 0.065);
      part(ball, 0x281942, 0.54, 0.055, side * 0.325, 0.092, 0.103, 0.054);
      part(pearl, cream, 0.574, 0.088, side * 0.37, 0.029);
      part(ball, gold, 0.84, -0.12, side * 0.154, 0.027, 0.024, 0.18, 0, side * 0.48);
    }
    part(ball, 0xffbf69, -0.18, 0.34, 0, 0.39, 0.115, 0.05, 0.25);
  });
  const fishMat = new THREE.ShaderMaterial({
    uniforms: { t: gardenTime },
    side: THREE.DoubleSide,
    vertexShader: `uniform float t;attribute vec3 color;varying vec3 c,p;
    void main(){
      c=color;p=position;
      vec3 v=p;
      float wave=t*4.9+instanceMatrix[3].x*.41;
      float tail=1.-smoothstep(-1.65,.38,p.x);
      v.z+=tail*.43*sin(wave+3.4*v.x);
      v.y+=tail*.09*sin(wave+v.x*4.);
      if(abs(p.z)>.39)v.y+=.14*sin(wave*1.2);
      gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(v,1.);
    }`,
    fragmentShader: `varying vec3 c,p;uniform float t;
    void main(){
      vec3 col=c;
      if(c.g>.68&&c.b>.54&&p.x<.83){
        float mark=sin(p.x*8.+p.y*4.)+.56*sin(11.*p.z+4.*p.x)+.31*cos(18.*p.y);
        col=mix(col,vec3(1.,.29,.19),smoothstep(.33,.43,mark+p.y*.8));
        float scales=pow(.5+.5*sin(37.*p.x+sin(41.*p.y)-t),8.);
        col+=vec3(.35,.25,.08)*scales;
      }
      if(p.x<-.87)col+=vec3(.2,.21,.13)*sin(38.*p.y+6.*p.x);
      gl_FragColor=vec4(col,1.);
    }`,
  });
  const schools = [
    { x: 0, z: 0, r: 6.1, y: 4.24 },
    ...glades.map((g, i) => {
      // Keep the village school in the clearing in front of the roofs.
      const offset = i === 2 ? 3.4 : 0;
      return {
        x: g.x - g.dx * offset,
        z: g.z - g.dz * offset,
        r: [6.34, 7.2, 2.86, 5.6][i],
        y: [4.6, 6.1, 4.23, 4.6][i],
      };
    }),
  ];
  const fish = new THREE.InstancedMesh(koi, fishMat, schools.length * 4);
  fish.frustumCulled = false;
  scene.add(fish);
  const swimmer = new THREE.Object3D();
  const moteCount = 16;
  const sparks = new THREE.BufferAttribute(new Float32Array(fish.count * moteCount * 3), 3);
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute("position", sparks);
  const motes = new THREE.Points(
    moteGeo,
    new THREE.PointsMaterial({
      map: dotTex,
      color: 0xffcf70,
      size: 0.12,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  motes.frustumCulled = false;
  scene.add(motes);
  function swim(t, eye) {
    let count = 0;
    for (let i = 0; i < schools.length; i++) {
      const { x, z, r, y } = schools[i];
      const fade = 1 - smoothGarden(25, 32, Math.hypot(eye.x - x, eye.z - z));
      if (!fade) continue;
      for (let j = 0; j < 4; j++) {
        const a = t * 0.31 + i * 1.42 - 0.91 - j * 0.235;
        const radius = r + 0.53 * sin(j * 5) + 0.47 * cos(2 * a);
        const h = y + 0.81 * sin(3 * a + i) + 0.34 * cos(t * 1.6 - j) + 0.48 * sin(j * 2);
        const s = (j === 0 ? 0.79 : 0.42 + 0.12 * cos(j * 2)) * fade;
        swimmer.position.set(x + sin(a) * radius, h, z - cos(a) * radius);
        const pitch = 0.29 * cos(3 * a + i) - 0.11 * sin(t * 1.6 - j);
        swimmer.rotation.set(0, -a, pitch, "YZX");
        swimmer.rotateX(0.21 * sin(t * 1.4 + j));
        swimmer.scale.setScalar(s);
        swimmer.updateMatrix();
        fish.setMatrixAt(count, swimmer.matrix);
        for (let k = 0; k < moteCount; k++) {
          const f = (k / moteCount + t * 0.67) % 1,
            b = a - ((1.28 + f * 2.4) * s) / radius;
          sparks.setXYZ(
            count * moteCount + k,
            x + sin(b) * radius + 0.23 * sin(51 * k + t),
            h + 0.26 * cos(k * 27 + t) + f * 0.39,
            z - cos(b) * radius + 0.21 * sin(k * 9 + t),
          );
        }
        count++;
      }
    }
    fish.count = count;
    fish.instanceMatrix.needsUpdate = true;
    moteGeo.setDrawRange(0, count * moteCount);
    sparks.needsUpdate = true;
  }
  // Each pair of wings folds around its own spine. Moths keep their home
  // on a flowered verge and scatter upwards as someone passes.
  const wing = new THREE.Shape();
  wing.moveTo(0, 0);
  wing.bezierCurveTo(0.17, 0.61, 0.83, 0.76, 0.68, 0.33);
  wing.quadraticCurveTo(0.61, 0.04, 0.36, -0.01);
  wing.bezierCurveTo(0.7, -0.36, 0.27, -0.69, 0.1, -0.26);
  wing.lineTo(0, 0);
  const wingGeo = new THREE.ShapeGeometry(wing, 7);
  const wings = model((part) => {
    for (const side of [-1, 1]) part(wingGeo, cream, 0, 0, 0, side, 1, 1);
    part(pearl, cream, 0, 0, 0, 0.052, 0.32, 0.04);
  });
  const mothMaterial = new THREE.ShaderMaterial({
    uniforms: { t: gardenTime },
    side: THREE.DoubleSide,
    vertexShader: `uniform float t; varying vec2 pattern;varying vec3 tint;
     void main(){
       vec3 p=position;
       pattern=vec2(abs(p.x),p.y);tint=instanceColor;
       float beat=.57+.73*sin(t*14.+instanceMatrix[3].x*2.);
       p.z+=abs(p.x)*sin(beat);p.x*=cos(beat);
       gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.);
     }`,
    fragmentShader: `varying vec2 pattern;varying vec3 tint;
     void main(){
       float r=length(pattern);
       float dotA=length(pattern-vec2(.49,.34)),dotB=length(pattern-vec2(.31,-.25));
       float glow=1.-smoothstep(.0,.34,r)+smoothstep(.62,.82,r);
       glow+=1.-smoothstep(.063,.081,min(dotA,dotB));
       glow+=.26*pow(.5+.5*cos(17.*atan(pattern.y,pattern.x)),6.);
       gl_FragColor=vec4(mix(tint,vec3(1.,1.,.8),min(1.,glow)),1.);
     }`,
  });
  const moths = new THREE.InstancedMesh(wings, mothMaterial, glades.length * 21);
  moths.frustumCulled = false;
  scene.add(moths);
  moths.setColorAt(0, new THREE.Color());
  const homes = [];
  for (const site of glades) {
    for (let j = 0; j < 21; j++) {
      const dist = 3 + j * 2.11;
      const w = (j % 2 ? -1 : 1) * (1.16 + 0.47 * sin(j * 3.7));
      const x = site.dx * dist - site.dz * w,
        z = site.dz * dist + site.dx * w;
      homes.push({
        x,
        z,
        y: surfaceHeight(x, z),
        hue: new THREE.Color([0x55ffe2, 0xff9d46, 0xff81d3, 0x9d98ff][j % 4]),
      });
    }
  }
  const flutter = new THREE.Object3D();
  function flutterBy(t, eye) {
    let n = 0;
    for (let i = 0; i < homes.length; i++) {
      const { x, z, y, hue } = homes[i];
      const d = Math.hypot(x - eye.x, z - eye.z);
      if (d > 16) continue;
      const lift = 1 - smoothGarden(0.72, 3.1, d),
        a = t * 1.52 + i * 7;
      const s = (0.16 + 0.045 * cos(i * 31)) * (1 - smoothGarden(12, 16, d));
      flutter.position.set(
        x + 0.42 * sin(a) + lift * (x - eye.x) * 0.2,
        y + 0.73 + 0.26 * cos(a * 1.43) + lift * 0.88 + 0.069 * sin(t * 7 + i),
        z + 0.49 * cos(a),
      );
      flutter.rotation.set(-0.61 + 0.29 * sin(a), a * 0.69, 0.46 * sin(a * 1.8), "YXZ");
      flutter.scale.setScalar(s);
      flutter.updateMatrix();
      moths.setMatrixAt(n, flutter.matrix);
      moths.setColorAt(n++, hue);
    }
    moths.count = n;
    moths.instanceMatrix.needsUpdate = true;
    moths.instanceColor.needsUpdate = true;
  }
  // A short lived trail blooms under walking feet, including room-scale steps.
  const blossom = model((part) => {
    for (let i = 0; i < 6; i++) {
      const a = (i * tau) / 6;
      part(
        pearl,
        i % 2 ? 0xff8ebb : 0xffcbc2,
        0.089 * cos(a),
        0.035,
        0.089 * sin(a),
        0.087,
        0.036,
        0.054,
        0.24,
        0,
        -a,
      );
    }
    part(pearl, cream, 0, 0.078, 0, 0.068, 0.055, 0.068);
  });
  const petals = new THREE.InstancedMesh(blossom, paint, 48);
  petals.frustumCulled = false;
  scene.add(petals);
  const prints = Array.from({ length: 48 }, () => ({ p: new V3(), born: -10 }));
  const previous = new V3(),
    bloom = new THREE.Object3D();
  let cursor = 0,
    walking = false;
  function walk(t, eye) {
    const x = eye.x,
      z = eye.z;
    const dx = x - previous.x,
      dz = z - previous.z,
      d = Math.hypot(dx, dz);
    if (!launch.hidden || !walking || d > 1.6) {
      previous.copy(eye);
      walking = launch.hidden;
    } else if (d > 0.32) {
      previous.copy(eye);
      if (Math.abs(player.position.y - surfaceHeight(x, z)) < 0.22) {
        for (const side of [-1, 1]) {
          const entry = prints[cursor++ % prints.length];
          const width = side * rand(0.24, 0.52),
            u = x + (dz / d) * width + (dx / d) * 1.18,
            v = z - (dx / d) * width + (dz / d) * 1.18;
          entry.p.set(u, surfaceHeight(u, v), v);
          entry.born = t;
          entry.s = rand(0.61, 1.12);
        }
      }
    }
    let n = 0;
    for (const entry of prints) {
      const age = t - entry.born;
      if (age > 2.65) continue;
      const grow = smoothGarden(0, 0.28, age) * (1 - smoothGarden(1.24, 2.65, age));
      bloom.position.copy(entry.p);
      bloom.position.y += 0.05 + age * 0.18;
      bloom.rotation.set(age * 0.37, age * 0.86, 0.23 * sin(t * 3 + entry.p.x));
      bloom.scale.setScalar(entry.s * grow);
      bloom.updateMatrix();
      petals.setMatrixAt(n++, bloom.matrix);
    }
    petals.count = n;
    petals.visible = n > 0;
    if (n) petals.instanceMatrix.needsUpdate = true;
  }
  return (t, eye) => {
    for (let i = 0; i < isles.length; i++) {
      const { g, rotor, y } = isles[i];
      g.position.y = y + 0.67 * sin(t * 0.52 + i * 2.4);
      if (rotor) rotor.rotation.z = -t * 0.74 + i;
    }
    swim(t, eye);
    walk(t, eye);
    flutterBy(t, eye);
  };
})();
