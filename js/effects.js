// Particle bursts and the timed-effects queue (after, wave, rise).
// ---------- particles
const PN = 1200,
  pPos = new Float32Array(PN * 3),
  pFade = new Float32Array(PN),
  pBase = new Float32Array(PN * 3),
  pVel = new Float32Array(PN * 3),
  pLife = new Float32Array(PN),
  pMax = new Float32Array(PN),
  pGrav = new Float32Array(PN);
for (let i = 0; i < PN; i++) pPos[i * 3 + 1] = -999;
const pGeo = new THREE.BufferGeometry();
pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
pGeo.setAttribute("pigment", new THREE.BufferAttribute(pBase, 3));
pGeo.setAttribute("fade", new THREE.BufferAttribute(pFade, 1));
pGeo.setAttribute(
  "seed",
  new THREE.BufferAttribute(
    Float32Array.from({ length: PN }, (_, i) => (i * 0.618034) % 1),
    1,
  ),
);
// Small seed husks tumble as they slow down. Their darker edge remains
// visible against the sky even when no light can be added to the background.
const points = new THREE.Points(
  pGeo,
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { time: gardenTime },
    vertexShader: `
    attribute vec3 pigment; attribute float fade,seed;
    uniform float time;
    varying vec3 colour;
    varying vec2 axis;
    varying float strength;
    void main(){
      vec4 mv=modelViewMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*mv;
      float a=seed*31.+time*(1.5+seed*3.);
      axis=vec2(cos(a),sin(a));
      strength=fade;
      colour=mix(pigment,vec3(1.,.83,.39),seed*.54);
      gl_PointSize=clamp((18.+40.*seed)*projectionMatrix[1][1]/max(.1,-mv.z),2.,17.);
    }`,
    fragmentShader: `
    varying vec3 colour;
    varying vec2 axis;
    varying float strength;
    void main(){
      vec2 p=gl_PointCoord*2.-1.;
      vec2 leaf=mat2(axis.x,-axis.y,axis.y,axis.x)*p;
      float core=1.-smoothstep(.26,.84,leaf.x*leaf.x+abs(leaf.y)*1.64);
      float bloom=max(0.,1.-dot(p,p));
      vec3 c=mix(colour*.71,vec3(1.,.974,.73),core*.86);
      gl_FragColor=vec4(c,strength*(.87*core+.19*bloom*bloom));
    }`,
  }),
);
points.frustumCulled = false;
scene.add(points);
let pNext = 0;
const tc = new THREE.Color();
function burst(pos, color, n = 24, speed = 3, life = 0.8, up = 0, grav = 1) {
  tc.set(color);
  for (let k = 0; k < n; k++) {
    const i = pNext;
    pNext = (pNext + 1) % PN;
    pPos[i * 3] = pos.x;
    pPos[i * 3 + 1] = pos.y;
    pPos[i * 3 + 2] = pos.z;
    const th = rand(0, Math.PI * 2),
      ph = Math.acos(rand(-1, 1)),
      s = speed * rand(0.3, 1);
    pVel[i * 3] = Math.sin(ph) * Math.cos(th) * s;
    pVel[i * 3 + 1] = Math.cos(ph) * s + up;
    pVel[i * 3 + 2] = Math.sin(ph) * Math.sin(th) * s;
    const l = rand(0.85, 1.15);
    pBase[i * 3] = Math.min(1, tc.r * l);
    pBase[i * 3 + 1] = Math.min(1, tc.g * l);
    pBase[i * 3 + 2] = Math.min(1, tc.b * l);
    pLife[i] = pMax[i] = life * rand(0.6, 1);
    pGrav[i] = grav;
    pFade[i] = 1;
  }
  pGeo.attributes.pigment.needsUpdate = true;
}
function updateParticles(dt) {
  for (let i = 0; i < PN; i++) {
    if (pLife[i] <= 0) continue;
    pLife[i] -= dt;
    if (pLife[i] <= 0) {
      pFade[i] = 0;
      pPos[i * 3 + 1] = -999;
      continue;
    }
    pVel[i * 3 + 1] -= 3 * pGrav[i] * dt;
    const d = Math.exp(-dt * 1.5);
    for (let k = 0; k < 3; k++) {
      pVel[i * 3 + k] *= d;
      pPos[i * 3 + k] += pVel[i * 3 + k] * dt;
    }
    const f = Math.min(1, (pLife[i] / pMax[i]) * 2);
    pFade[i] = f;
  }
  pGeo.attributes.position.needsUpdate = true;
  pGeo.attributes.fade.needsUpdate = true;
}

// ---------- effects
let effects = [];
const addFx = (f) => effects.push(f);
// effects may add more effects while running (e.g. after() spawning a block), so collect into a fresh list
function runEffects(dt) {
  const cur = effects;
  effects = [];
  for (const f of cur) if (f(dt)) effects.push(f);
}
function after(t, fn) {
  addFx((dt) => {
    t -= dt;
    if (t > 0) return true;
    fn();
    return false;
  });
}
// Shared world-space surface effects. Each cast owns its uniforms and lifetime.
function spellSurface(color, fragment) {
  return new THREE.ShaderMaterial({
    uniforms: { tint: { value: new THREE.Color(color) }, phase: { value: 0 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `
      varying vec2 effectUV;
      void main() {
        effectUV = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 tint;
      uniform float phase;
      varying vec2 effectUV;
      ${fragment}
    `,
  });
}
function removeSpellVisual(mesh) {
  scene.remove(mesh);
  mesh.geometry.dispose();
  mesh.material.dispose();
}
function wave(pos, color, maxR, dur = 0.6) {
  const mat = spellSurface(
    color,
    `
    void main() {
      vec2 p = 2.0 * effectUV - 1.0;
      float r = length(p);
      float angle = atan(p.y, p.x);
      float edge = .88 + .028*sin(angle*5.0+phase*7.0)+.019*sin(angle*9.-phase*4.);
      float front = exp(-pow(abs(r-edge)/.026, 2.0));
      float echo = exp(-pow(abs(r-edge+.13)/.042, 2.0)) * .34;
      float wake = exp(-pow(abs(r-edge+.05)/.095, 2.0)) * .24;
      vec3 color = mix(tint, vec3(1.,.81,.36), .55+.36*front);
      gl_FragColor = vec4(color, (front+echo+wake)*pow(1.0-phase, 1.4)*.82);
    }`,
  );
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  m.rotation.x = -Math.PI / 2;
  m.position.copy(pos);
  m.position.y += 0.075;
  scene.add(m);
  let t = 0;
  addFx((dt) => {
    t += dt;
    const k = Math.min(1, t / dur);
    if (k >= 1) {
      removeSpellVisual(m);
      return false;
    }
    m.scale.setScalar(0.1 + (1 - (1 - k) ** 1.7) * maxR);
    mat.uniforms.phase.value = k;
    return true;
  });
}

function meteorFlame(direction) {
  const mat = spellSurface(
    0xff6930,
    `
    void main() {
      float y = effectUV.y;
      float streak = .65 + .35*sin(effectUV.x*75.4 + y*21.0 - phase*34.0);
      float heat = pow(1.0-y, 2.0);
      vec3 color = mix(tint, vec3(1.0,.96,.69), heat);
      gl_FragColor = vec4(color, heat*streak*.8);
    }`,
  );
  const flame = new THREE.Mesh(new THREE.CylinderGeometry(0, 1.05, 6, 18, 1, true), mat);
  flame.quaternion.setFromUnitVectors(UP, direction);
  scene.add(flame);
  return flame;
}

function wellSpiral(center) {
  const count = LOWEND ? 96 : 180;
  const coordinates = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    const color = i % 4 === 0 ? [0.69, 0.84, 0.61] : [1.0, 0.78, 0.39];
    colors.set(color, i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(coordinates, 3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("position", position);
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const spiral = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({
      size: 0.23,
      map: dotTex,
      transparent: true,
      vertexColors: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  spiral.position.copy(center);
  spiral.frustumCulled = false;
  scene.add(spiral);
  return {
    update(t) {
      for (let i = 0; i < count; i++) {
        const travel = 1 - ((i / count + t * 0.58) % 1);
        const angle = (i % 3) * ((2 * Math.PI) / 3) + travel * 7 - t * 3;
        const radius = 0.22 + travel * 3.2;
        position.setXYZ(
          i,
          radius * Math.cos(angle),
          travel * (0.3 + Math.sin(angle) * 0.75),
          radius * Math.sin(angle),
        );
      }
      position.needsUpdate = true;
      spiral.material.opacity = Math.min(1, t * 6, Math.max(0, (4.5 - t) * 5));
    },
    dispose() {
      removeSpellVisual(spiral);
    },
  };
}
function rise(mesh, toY, dur, solid) {
  const fromY = mesh.position.y;
  let t = 0;
  addFx((dt) => {
    t += dt;
    // Solids ease in as well as out: they carry props on top with them, and a sudden start would fling them.
    const k = Math.min(1, t / dur),
      e = solid ? k * k * (3 - 2 * k) : 1 - (1 - k) ** 3;
    mesh.position.y = fromY + (toY - fromY) * e;
    if (solid) syncSolid(solid);
    return k < 1 && !mesh.userData.gone;
  });
}

// Short visual signatures share a lifetime and material, with a different
// silhouette for each verb. Sustained effects belong to the individual spell.
const verbPatterns = {
  Force: "return ring(r, .44) * smoothstep(.05, .85, abs(p.x)) + ring(r, .71) * .6;",
  Bind: "return ring(r, .59) * (.35 + .65 * step(.15, cos(a*12.0))) + ring(r, .77)*.4;",
  Shape: "return ring(max(abs(p.x), abs(p.y)), .58) + ring(abs(p.x)+abs(p.y), .85)*.65;",
  Reveal: "return ring(r, .29+.37*abs(cos(a))+.08*sin(3.*a+phase*6.))*.47 + ring(r,.57+.12*cos(4.*a))*.28;",
  Create: "return ring(r, .67)*.42 + ring(r, .52)*pow(abs(cos(a*6.0)), 6.0);",
  Break: "return ring(r, .52 + .12*sin(a*7.0)) * step(.16, sin(a*9.0));",
};
function playVerbVisual(verb, context) {
  const pattern = verbPatterns[verb];
  if (!pattern) return;
  const { point, normal, dir, body } = context;
  const center = body ? body.mesh.position.clone() : point.clone().addScaledVector(normal, 0.06);
  const radius = body ? Math.max(1.15, body.r * 2.1) : 1.65;
  const mat = spellSurface(
    VC[verb],
    `
    float ring(float x, float center) {
      float d = abs(x - center);
      return exp(-d*d*1200.0) + .42*exp(-d*d*125.0);
    }
    float mark(vec2 p, float r, float a) { ${pattern} }
    void main() {
      vec2 p = effectUV * 2.0 - 1.0;
      float r = length(p);
      float a = atan(p.y, p.x);
      float ink = mark(p, r, a);
      gl_FragColor = vec4(mix(tint, vec3(1.,.79,.33), clamp(.39+ink*.54, 0., 1.)),
        min(ink*1.3, 1.0) * (1.0-smoothstep(.18, 1.0, phase)));
    }`,
  );
  const sigil = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  const acrossTarget = verb === "Force" || verb === "Break" || verb === "Bind";
  const axis = acrossTarget ? dir.clone().negate() : body ? UP : normal;
  sigil.quaternion.setFromUnitVectors(new V3(0, 0, 1), axis);
  if (acrossTarget && body) center.addScaledVector(axis, body.r * 0.85);
  sigil.position.copy(center);
  sigil.scale.setScalar(radius * 0.65);
  scene.add(sigil);
  let elapsed = 0;
  const duration = verb === "Force" || verb === "Break" ? 0.42 : 0.8;
  addFx((dt) => {
    elapsed += dt;
    const progress = elapsed / duration;
    if (progress >= 1) {
      removeSpellVisual(sigil);
      return false;
    }
    mat.uniforms.phase.value = progress;
    const expansion = verb === "Bind" ? 1.55 - progress * 0.75 : 0.65 + progress * 0.85;
    sigil.scale.setScalar(radius * expansion);
    sigil.rotateZ(dt * (verb === "Shape" ? 1.5 : 0.6));
    if (verb === "Create") sigil.position.y = center.y + progress * 0.9;
    if (verb === "Bind" && body && !body.dead) {
      sigil.position.copy(body.mesh.position).addScaledVector(axis, body.r * 0.85);
    }
    return true;
  });
}

// Combo motifs are drawn at the actual gameplay effect, rather than at the aim reticle.
const comboMotifs = {
  fault: [0xffb757, "abs(r - .72 - .11*sin(a*9.0) - .06*cos(a*17.0))", "1.0"],
  detonate: [0xe9783b, "abs(r - .66 - .15*cos(a*11.0))", ".35 + .65*step(.05, cos(a*11.0))"],
  cage: [0x83b7a6, "abs(r - .67)", ".45 + .55*step(.2, cos(a*8.0))"],
  construct: [0xc6d46c, "min(abs(max(abs(p.x),abs(p.y))-.62), abs(abs(p.x)+abs(p.y)-.97))", "1.0"],
  dispel: [0xffdfa3, "min(abs(r-.78), abs(r-.59))", ".45 + .55*step(.0, sin(a*24.0+phase*9.0))"],
};
function comboSeal(kind, center, radius, duration) {
  const [color, contour, stencil] = comboMotifs[kind];
  const mat = spellSurface(
    color,
    `
    void main() {
      vec2 p = effectUV*2.0-1.0;
      float r = length(p), a = atan(p.y,p.x);
      float d = ${contour};
      float edge = exp(-d*d*980.0);
      float aura = exp(-d*d*150.0)*.35;
      float alpha = (edge+aura)*(${stencil})*(1.0-phase);
      gl_FragColor = vec4(mix(tint, vec3(1.0), edge*.58), alpha);
    }`,
  );
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.copy(center);
  mesh.position.y += 0.09;
  scene.add(mesh);
  let elapsed = 0;
  addFx((dt) => {
    elapsed += dt;
    const phase = Math.min(1, elapsed / duration);
    if (phase === 1) {
      removeSpellVisual(mesh);
      return false;
    }
    mesh.scale.setScalar(radius * (kind === "cage" || kind === "construct" ? 1 : 0.2 + 0.8 * phase ** 0.6));
    mat.uniforms.phase.value = phase;
    if (kind === "cage") mesh.position.y = center.y + 0.1 + phase * 2.2;
    return true;
  });
}

// The player has one active tether or grapple.
let activeFilament = null;
function tetherFilament(end, source, isActive) {
  const segments = 24;
  const positions = new Float32Array((segments + 1) * 3);
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("position", position);
  const line = new THREE.Line(
    geometry,
    new THREE.LineBasicMaterial({
      color: 0xeacc81,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
    }),
  );
  line.frustumCulled = false;
  activeFilament = line;
  scene.add(line);
  const direction = new V3(),
    side = new V3(),
    vertical = new V3(),
    point = new V3();
  let time = 0;
  addFx((dt) => {
    if (activeFilament !== line || !isActive()) {
      if (activeFilament === line) activeFilament = null;
      removeSpellVisual(line);
      return false;
    }
    time += dt;
    const from = source(),
      to = end();
    direction.subVectors(to, from).normalize();
    side.crossVectors(direction, UP).normalize();
    vertical.crossVectors(direction, side);
    for (let i = 0; i <= segments; i++) {
      const t = i / segments,
        wave = t * 35 - time * 16,
        width = 0.12 * Math.sin(Math.PI * t);
      point
        .lerpVectors(from, to, t)
        .addScaledVector(side, Math.cos(wave) * width)
        .addScaledVector(vertical, Math.sin(wave) * width);
      position.setXYZ(i, point.x, point.y, point.z);
    }
    position.needsUpdate = true;
    return true;
  });
}
