// A closed spline runs through the spell centres. Its parameter is measured in
// slots so the light leaving one spell enters its neighbour on the same beat.
const currentMath = `
 const float TAU=6.2831853;
 float beat(float phase){return pow(.5+.5*cos(TAU*phase),6.);}
 float current(float u,float t,float strand){
    float nearSpell=.5+.5*cos(TAU*u);
    float spread=.008+.006*nearSpell;
    return spread*(.6*sin(TAU*u-t*1.5+strand)+.37*sin(2.*TAU*u-t*2.3+strand*2.));
 }
 float pulseAt(float u,float t){return beat(u*.5-t*.57);}
`;
// Captions only appear as the hand approaches a spell.
const orbCaption = new THREE.PlaneGeometry(SLOT_SIZE * 1.48, SLOT_SIZE * 0.36);
const orbHalo = new THREE.PlaneGeometry(SLOT_SIZE * 1.66, SLOT_SIZE * 1.66);
const orbNames = new Map();
const overlay = { transparent: true, depthWrite: false, depthTest: false, fog: false };
function orbName(label) {
  if (orbNames.has(label)) return orbNames.get(label);
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 128;
  const g = c.getContext("2d");
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = "italic 72px Georgia,serif";
  g.shadowColor = "#312813";
  g.shadowBlur = 19;
  g.strokeStyle = "#392c18";
  g.lineWidth = 7;
  g.lineJoin = "round";
  g.strokeText(label, 256, 66, 458);
  g.fillStyle = "#fff8dd";
  g.fillText(label, 256, 66, 458);
  const tex = new THREE.CanvasTexture(c);
  orbNames.set(label, tex);
  return tex;
}
// Luminous grains trace each spell in three dimensions. The first stream is
// dense enough to read at rest. A second, sparser stream sheds free sparks.
const dustGeometry = (() => {
  const g = new THREE.BufferGeometry(),
    seed = [];
  // Negative seed distinguishes evenly sampled strands from loose particles.
  for (let j = 0; j < 2; j++) for (let i = 0; i < 300; i++) seed.push(i / 300, j ? 0.77 : 0.26, -0.4);
  for (let i = 0; i < (LOWEND ? 490 : 760); i++) seed.push(Math.random(), Math.random(), Math.random());
  g.setAttribute("position", new THREE.Float32BufferAttribute(seed, 3));
  return g;
})();
const streamVertex = `
 uniform float disc;
 ${charmMotion}
 ${currentMath}

 uniform float phase;
 uniform vec3 tangent;
 attribute vec3 destination;
 varying float light,hot,fibre;
 const float tau=6.283185;
 void main(){
  float t=time+seed;
  float k=position.x,h=position.y,j=position.z;
  bool thread=j<0.;
  fibre=thread?-h:j;
  float a=tau*k,side=h>.5?1.:-1.;
  float p=fract(k+t*.37);
  vec3 v=charm(destination);
  light=.33+j*.44;
  hot=pow(max(j,0.),4.);
  if(thread){
    v+=.07*vec3(cos(3.*a+t),sin(a+t),cos(a-t));
  }
  // Form spells have their own silhouettes and motion within each colour family.
  if(variant==1 || variant==2 || variant==3){
    float axis=floor(k*3.);
    float edge=fract(k*3.+t*.22)*2.-1.;
    float corner=mod(floor(k*12.),2.)*2.-1.;
    v=axis<1.?vec3(edge,side,corner):(axis<2.?vec3(side,edge,corner):vec3(corner,side,edge));
    v*=variant==1?vec3(.83,.62,.14):(variant==2?vec3(.82,.14,.62):vec3(.52));
    float angle=.48+.32*sin(t);
    v.xz=mat2(cos(angle),sin(angle),-sin(angle),cos(angle))*v.xz;
    v.y+=v.z*.31;
  }else if(variant==4){
    float r=.27+.11*cos(p*12.-t);
    v=vec3(r*cos(a*6.),1.7*k-.85,r*sin(a*6.));
  }else if(variant==5){
    v=vec3(cos(a),.47*sin(a),sin(a))*(.18+.75*fract(t*.54+floor(h*3.)/3.));
  }else if(variant==6){
    a+=t;
    v=vec3(cos(a),sin(a)*cos(3.*a),sin(a)*sin(3.*a))*.72;
  }else if(variant==7){
    float r=.92*(1.-p);
    v=vec3(r*cos(16.*p+t),r*sin(16.*p+t),p-.5);
  }else if(variant==8){
    v=vec3(cos(a),.22*sin(a)+side*.32,sin(a))*.73;
    v.y+=.22*sin(t*2.);
  }
  if(!thread)v+=vec3(sin(h*633.),cos(j*170.),sin(k*777.))*(.024+.053*j);
  if(!thread&&h<.175){
    v*=1.+p*.47;
    v.y+=p*.38;
    light*=1.-p;
  }
  v.y+=.045*sin(t*2.);
  // Loose sparks peel off the filament, join the spell, then rejoin the
  // outgoing current. The bright pulse follows the same phase on both.
  float surge=pulseAt(phase,time);
  if(!thread && h<.44){
    float f=fract(k+time*.94);
    float u=phase+(f-.5)*.74;
    float bend=current(u,time,floor(j*3.)*2.1)/.035;
    vec3 sideway=normalize(cross(tangent,vec3(0.,0.,1.)));
    vec3 trail=tangent*((f-.5)*2.45)+sideway*(bend+(j-.5)*.17);
    float blend=smoothstep(.0,.36,min(f,1.-f));
    v=mix(trail,v,blend);
    light*=.75+surge*.4;
  }
  v*=1.+.08*surge;
  light*=.94+.25*surge;
  // Two springy loops carry the loose sparks. The charm only resolves
  // when the hand approaches, and unwinds along the same paths on retreat.
  float drift=time*1.18+seed*5.;
  float lane=thread?side:(h-.5)*2.;
  float theta=a+.43*lane+drift*.73;
  float radius=.62+.13*sin(3.*theta+drift)+.09*cos(2.*theta-drift*1.6);
  float squash=.19*sin(drift*1.72);
  vec3 wisp=vec3(cos(theta)*(1.+squash),sin(theta)*(1.-squash),.46*sin(2.*theta+drift))*radius;
  wisp+=lane*vec3(.14*sin(3.*theta-drift),.15*cos(theta+drift),.24);
  wisp+=vec3(.16*sin(drift),.17*cos(drift*1.3),.16*sin(drift*.88));
  float gather=smoothstep(.03+.19*k,.9+.1*k,focus);
  float loose=thread?1.:(h<.44?.23:.43);
  v=mix(mix(v,wisp,loose),charm(destination),gather);
  vec4 mv=modelViewMatrix*vec4(v*.035,1.);
  gl_Position=projectionMatrix*mv;
  gl_PointSize=clamp((thread?4.3:2.1+hot*4.8+focus)*disc*projectionMatrix[1][1]*.36/-mv.z,1.15,14.);
  if(thread){light=.42+.09*surge;hot=.09;}
  light*=.91-.69*gather;
 }`;
const streamFragment = `
 uniform vec3 tint;uniform float visibility;
 varying float light,hot,fibre;
 void main(){
   vec2 p=gl_PointCoord*2.-1.;
   float fade=max(0.,1.-dot(p,p));
   vec3 pollen=vec3(1.,.89,.54);
   vec3 amber=vec3(.56,.29,.074);
   vec3 c=mix(tint,pollen,.24+.65*hot);
   if(fibre<0.){
     c=mix(fibre<-.5?amber:mix(tint,pollen,.33),vec3(1.,.95,.69),smoothstep(.33,.94,fade));
   }else if(hot>.45){
     // Little sunlit seed husks with a pointed tip.
     fade*=smoothstep(.0,.52,1.-abs(p.x+.36*p.y)*1.7-abs(p.y)*.62);
     c=mix(amber,pollen,fade);
   }
   if(fibre<0.){
     c=mix(vec3(.42,.235,.057),c,smoothstep(.24,.53,fade));
     fade=smoothstep(.05,.48,fade);
   }
   gl_FragColor=vec4(c,visibility*fade*light);
 }`;
const families = [
  ["Force", "Send", "Push", "Pull", "Lift", "Slam", "Yank", "Fall"],
  ["Bind", "Self", "Target", "Free", "Chain", "Hold", "Float", "Grapple", "Well", "Ring"],
  ["Shape", "Circle", "Sphere", "Point", "Pillar", "Wall", "Spikes", "Steps", "Tower", "Cage"],
  ["Reveal", "Inspect", "Glyphs", "Pulse", "Seek", "Dispel"],
  ["Create", "Light", "Duplicate", "Crate", "Platform", "Orb"],
  ["Break", "Undo", "Shatter", "Unmake", "Rain", "Volley", "Fault", "Burst"],
];
const spectra = [...VERBS.map((name) => VC[name]), 0xe4b468];
function spellOrb(data, dir, disc) {
  const root = new THREE.Group();
  root.position.copy(dir).multiplyScalar(SLOT_R);
  root.userData.dir = dir.normalize();
  let form = families.findIndex((group) => group.includes(data.label));
  if (data.family) form = VERBS.indexOf(twin.voice[data.family] || data.family);
  if (form < 0) form = 6;
  const tint = new THREE.Color(data.tint || spectra[form]);
  // Direction of travel distinguishes rising, falling and lateral forms.
  const angle = { Push: -1.57, Pull: 1.57, Lift: 0, Slam: Math.PI, Yank: 1.57, Fall: Math.PI };
  const variants = {
    Plane: 2,
    Stone: 3,
    Divide: 8,
    Animate: 5,
    Influence: 7,
    Transform: 4,
    Wall: 1,
    Platform: 2,
    Crate: 3,
    Pillar: 4,
    Tower: 4,
    Pulse: 5,
    Ring: 5,
    Orb: 6,
    Sphere: 6,
    Circle: 5,
    Duplicate: 8,
    Light: 6,
    Unmake: 7,
    Well: 7,
    Float: 8,
  };
  const phase = { value: 0 };
  const tangent = new V3(dir.y, -dir.x, 0).normalize();
  root.userData.flow = { phase, tangent, connected: false };
  const uniforms = {
    phase,
    tangent: { value: tangent },
    variant: { value: variants[data.label] || 0 },
    tint: { value: tint },
    time: gardenTime,
    visibility: { value: 0 },
    focus: { value: 0 },
    form: { value: form },
    disc: { value: disc },
    seed: { value: dir.x + 2 * dir.y },
  };
  const relic = spellRelic(data.label, form, uniforms.variant.value);
  const solid = new THREE.Mesh(
    relic.shell,
    new THREE.ShaderMaterial({
      ...overlay,
      uniforms,
      vertexShader: relicVertex,
      fragmentShader: relicFragment,
    }),
  );
  solid.renderOrder = 1000;
  root.add(solid);
  const stream = new THREE.Points(
    relic.dust,
    new THREE.ShaderMaterial({
      ...overlay,
      uniforms,
      vertexShader: streamVertex,
      fragmentShader: streamFragment,
    }),
  );
  stream.rotation.z = angle[data.label] || 0;
  stream.frustumCulled = false;
  stream.renderOrder = 1001;
  root.add(stream);
  const halo = new THREE.Mesh(
    orbHalo,
    basic(0xffda77, { ...overlay, map: dotTex, blending: THREE.AdditiveBlending }),
  );
  halo.renderOrder = 1000;
  root.add(halo);
  const caption = new THREE.Mesh(
    orbCaption,
    basic(0xffffff, { ...overlay, map: orbName(data.label || "?") }),
  );
  caption.position.y = -0.044;
  caption.renderOrder = 1002;
  root.add(caption);
  let target = 0,
    lastTime = clockT;
  root.userData.animate = (t, vis, focus) => {
    const dt = Math.min(0.06, t - lastTime);
    lastTime = t;
    target = THREE.MathUtils.clamp(target + ((focus ? 1 : -1) * dt) / 0.29, 0, 1);
    const turn = 0.29 * Math.sin(t * 1.8 + dir.y);
    stream.rotation.y = turn * (0.47 + 0.53 * target);
    solid.rotation.copy(stream.rotation);
    solid.visible = !data.off && target > 0.48;
    const opacity = vis * (data.off ? 0.17 : 1);
    root.visible = opacity > 0.001;
    uniforms.visibility.value = opacity;
    uniforms.focus.value = target;
    root.scale.setScalar(disc * (1 + target * 0.32));
    halo.material.opacity = opacity * (0.09 + 0.035 * Math.sin(t * 3 + form) + target * 0.1);
    caption.visible = data.showName || target > 0.04;
    caption.material.opacity = opacity * (data.showName ? 0.86 + 0.14 * target : target);
  };
  root.userData.tint = tint;
  return root;
}
function connectOrbs(slots, two) {
  const positions = [],
    sides = [],
    tints = [],
    coords = [],
    indices = [],
    links = [];
  const paths = two
    ? [
        [0, 1, 2, 3, 4, 5],
        [0, 6, 7, 3, 8, 9],
      ]
    : [[0, 1, 2, 3, 4, 5]];
  const steps = 40;
  for (const path of paths) {
    const ids = path.filter((i) => slots[i]);
    if (ids.length < 2) continue;
    const centers = ids.map((i) => slots[i].position);
    const loop = new THREE.CatmullRomCurve3(centers, true, "catmullrom", 0.56);
    const count = ids.length;
    const eye = new V3(0, 0, 1);
    const cycles = Math.max(1, Math.round(count / 2)) * 2;
    for (let k = 0; k < count; k++) {
      const i = ids[k],
        j = ids[(k + 1) % count],
        a = slots[i],
        b = slots[j],
        start = positions.length / 3;
      const phase = (k * cycles) / count;
      // Shared top and bottom slots inherit the phase of the first ring.
      if (!a.userData.flow.connected) {
        a.userData.flow.phase.value = phase;
        const tangent =
          count === 2 ? new V3().subVectors(b.position, a.position).normalize() : loop.getTangent(k / count);
        a.userData.flow.tangent.copy(tangent);
        a.userData.flow.connected = true;
      }
      links.push([i, j, start]);
      for (let step = 0; step <= steps; step++) {
        const t = step / steps,
          u = (k + t) / count;
        let p, side;
        if (count === 2) {
          // A pair of spells gets two curved return paths instead of doubling back.
          side = new V3().subVectors(b.position, a.position).cross(eye).normalize();
          p = a.position
            .clone()
            .lerp(b.position, t)
            .addScaledVector(side, 0.025 * Math.sin(t * Math.PI));
        } else {
          p = loop.getPoint(u);
          side = loop.getTangent(u).cross(eye).normalize();
        }
        const color = a.userData.tint.clone().lerp(b.userData.tint, t * t * (3 - 2 * t));
        for (const d of [-1, 1]) {
          positions.push(p.x, p.y, p.z);
          sides.push(side.x, side.y, side.z);
          coords.push(u * cycles, d);
          tints.push(color.r, color.g, color.b);
        }
        const s = start + step * 2;
        if (step) indices.push(s - 2, s - 1, s, s, s - 1, s + 1);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute("across", new THREE.Float32BufferAttribute(sides, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(coords, 2));
  geo.setAttribute("tint", new THREE.Float32BufferAttribute(tints, 3));
  geo.setIndex(indices);
  const active = new THREE.BufferAttribute(new Float32Array(positions.length / 3), 1);
  geo.setAttribute("activeLink", active);
  const mat = new THREE.ShaderMaterial({
    ...overlay,
    side: THREE.DoubleSide,
    uniforms: { time: gardenTime, opacity: { value: 0 } },
    vertexShader: `attribute vec3 tint,across;attribute float activeLink;
   varying vec3 hue;varying vec2 q;varying float charge;
   void main(){
     q=uv;hue=tint;charge=activeLink;
     gl_Position=projectionMatrix*modelViewMatrix*vec4(position+across*(.032*uv.y),1.);
   }`,
    fragmentShader: `uniform float time,opacity;varying vec3 hue;varying vec2 q;varying float charge;
   ${currentMath}
   void main(){
     float u=q.x,t=time;
     float flow=u-t*.57;
     float surge=pulseAt(u,t);
     float y=q.y-current(u,t,0.)/.032;
     float silk=q.y-current(u,t,2.4)/.032;
     // A shaded edge keeps the fine filaments visible over both sky and foliage.
     float d=min(abs(y),abs(silk)*1.48);
     float gold=1.-smoothstep(.017,.064,d);
     float edge=1.-smoothstep(.045,.107,d);
     float knots=beat(flow*3.)*exp(-abs(silk)*13.);
     float gleam=.5+.5*sin(TAU*flow);
     vec3 color=mix(vec3(.31,.17,.053),vec3(1.,.74,.22),gold);
     color=mix(color,vec3(1.,.98,.78),gold*(.35+.65*gleam)+knots*.65);
     color=mix(color,hue,.18*(1.-gold));
     float weight=.97*edge+.22*exp(-y*y*12.)+.47*knots;
     // Pairs of tapered leaves ride the outer strand between charms.
     float along=fract(u+.5)-.5;
     float leafX=(abs(along)-.34)*12.;
     float leafY=(silk-.18+.14*leafX)*10.;
     float leaf=1.-smoothstep(.78,1.,leafX*leafX+abs(leafY));
     color=mix(color,mix(vec3(.52,.32,.08),vec3(1.,.91,.5),clamp(.46+.52*leafX,0.,1.)),leaf);
     weight=max(weight,leaf);
     gl_FragColor=vec4(color,opacity*weight*(.86+.44*charge+.18*surge)*(1.-.72*pow(.5+.5*cos(TAU*u),3.)));
   }`,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.renderOrder = 999;
  let last = -1;
  mesh.userData.update = (vis, hover) => {
    mat.uniforms.opacity.value = vis;
    if (last === hover) return;
    last = hover;
    for (const [a, b, start] of links) {
      for (let step = 0; step <= steps; step++) {
        const t = step / steps;
        const power = a === hover ? 1 - t : b === hover ? t : 0;
        active.setX(start + step * 2, power);
        active.setX(start + step * 2 + 1, power);
      }
    }
    active.needsUpdate = true;
  };
  return mesh;
}
