// The Moon Tide. Everything lives in a frame fixed at the summoning point,
// so the visitor can pass overhead without ever steering the player's view.
const tide = (() => {
  const root = new THREE.Group();
  scene.add(root);
  root.visible = false;
  const clock = { value: 0 };
  let age = -1;
  const tau = Math.PI * 2;
  const white = 0xffefb0;
  const soft = (a, b, x) => THREE.MathUtils.smoothstep(x, a, b);
  function mesh(parent, geometry, material) {
    const m = new THREE.Mesh(geometry, material);
    parent.add(m);
    return m;
  }
  function shine(parent, x, y, z, size, color, opacity) {
    const s = new THREE.Sprite(glowMat(color, opacity));
    s.position.set(x, y, z);
    s.scale.setScalar(size);
    parent.add(s);
    return s;
  }
  const gold = basic(white, { fog: false });
  const dark = basic(0x141538, { fog: false });
  const aperture = { value: 0 };
  // Keep the pod's real perspective and stereo separation. Behind the
  // threshold, clip each eye's sightline to the opening and reserve a thin
  // slice of the depth buffer in front of the painted gorge for the swimmers.
  const toGate = { value: new THREE.Matrix4() };
  const portalView = `
    uniform mat4 toGate;
    uniform float t;
    varying vec3 sight;
    void crossGate(vec4 mv){
      gl_Position=projectionMatrix*mv;
      sight=vec3(0.);
      if(t>7.7)return;
      vec3 eyePos=(toGate*vec4(cameraPosition,1.)).xyz;
      vec3 delta=mat3(toGate)*(mv.xyz*mat3(viewMatrix));
      float depth=eyePos.z+delta.z;
      if(eyePos.z<=0. || delta.z>=-.001)return;
      float ratio=-eyePos.z/delta.z;
      sight=vec3(eyePos.xy+ratio*delta.xy,depth);
      // Monotone compression keeps fins, eyes and crowns correctly sorted.
      if(depth<1.){
        float z=1./(2.-depth);
        float k=(eyePos.z-z)/(-delta.z);
        vec4 compressed=projectionMatrix*vec4(mv.xyz*k,1.);
        gl_Position.z=gl_Position.w*compressed.z/compressed.w;
      }
    }`;
  const gateEdge = `
    uniform float aperture,t;
    float openingRadius(vec2 p){
      vec2 q=p/vec2(8.48,6.42);
      float a=atan(q.y,q.x);
      float edge=1.+.055*sin(3.*a+t*.24)+.024*sin(7.*a-t*.38)+.009*cos(13.*a+t*.52);
      return length(q)/(max(.0001,aperture)*edge);
    }`;
  const portalMask =
    gateEdge +
    `
    varying vec3 sight;
    void maskGate(){
      if(sight.z<0. && openingRadius(sight.xy)>1.)discard;
    }`;
  for (const mat of [gold, dark]) {
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { t: clock, toGate, aperture });
      shader.vertexShader =
        portalView +
        "\n" +
        shader.vertexShader.replace(
          "#include <project_vertex>",
          "#include <project_vertex>\ncrossGate(mvPosition);",
        );
      shader.fragmentShader =
        portalMask + "\n" + shader.fragmentShader.replace("void main() {", "void main() {\nmaskGate();");
    };
  }
  const sphere = new THREE.SphereGeometry(1, 20, 14);
  function bead(parent, mat, x, y, z, a, b = a, c = a) {
    const m = mesh(parent, sphere, mat);
    m.position.set(x, y, z);
    m.scale.set(a, b, c);
    return m;
  }
  // The spine wave starts behind the shoulders. Fins have their own strokes.
  const swim =
    portalView +
    `
 vec3 flex(vec3 p){
   float tail=smoothstep(0.,5.4,-p.x);
   p.y+=tail*(1.04*sin(t*2.15+p.x*.79)+.35);
   p.z+=tail*.28*cos(t*1.8+p.x*.74);
   return p;
 }`;
  // Borrow the actual cloud colour along each eye ray. The nearer portal
  // swimmers retain their markings while the distant whale fades into the air.
  const aerialPaint =
    skyPaint +
    `
    vec3 aerial(vec3 col,vec3 eye){
      vec3 direction = -normalize(eye)*mat3(viewMatrix);
      vec3 air = mix(vec3(.46,.70,.94),skyPaint(direction),.51);
      float depth=max(0.,-sight.z);
      air=mix(air,vec3(1.,.86,.68),smoothstep(0.,14.,depth));
      return mix(col,air,1.-exp(-length(eye)*.0104-depth*.011));
    }`;
  const skin = new THREE.ShaderMaterial({
    uniforms: { t: clock, toGate, aperture, valley: { value: valleyPaint }, tide: tideLight },
    side: THREE.DoubleSide,
    vertexShader:
      swim +
      `
    varying vec3 loc,n,eye;
    void main(){
      loc=position;
      vec4 mv=modelViewMatrix*vec4(flex(position),1.);
      eye=-mv.xyz;n=normalMatrix*normal;
      crossGate(mv);
    }`,
    fragmentShader:
      portalMask +
      aerialPaint +
      `
   varying vec3 loc,n,eye;
   float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.54);}
   void main(){
    maskGate();
    vec3 N=normalize(n);
    float rim=pow(1.-abs(dot(N,normalize(eye))),2.1);
    float x=loc.x,y=loc.y,z=abs(loc.z);
    float h=atan(y,z+.0001);
    float l=.5+.5*dot(N,normalize(vec3(-.4,.83,.37)));
    vec3 teal=vec3(.41,.56,.62),ink=vec3(.11,.21,.33);
    vec3 col=mix(ink,vec3(.27,.43,.55),smoothstep(.0,1.6,y));
    float w=h+.12*sin(2.*x+1.4*h)+.07*sin(4.*x+h);
    col=mix(col,teal,.74*exp(-4.*abs(w-.31)));
    float jaw=h+.33+.072*cos(x*1.26)-.34*smoothstep(2.8,4.46,x);
    float pleat=.5+.5*cos(38.*jaw+2.*sin(x*.9));
    vec3 belly=mix(vec3(.49,.55,.61),vec3(1.,.95,.81),.48+.28*pleat+.23*l);
    col=mix(col,belly,1.-smoothstep(-.035,.03,jaw));
    // Broken brush marks follow the curvature of the back.
    vec2 daub=vec2(x*5.,h*13.);
    daub.y+=sin(daub.x*.53)+sin(daub.x*.81+daub.y*.31);
    float grain=hash(floor(daub))+.5*hash(floor(daub*2.7));
    col+=smoothstep(-.45,.17,h)*(.26*grain-.124);
    col+=.13*max(0.,sin(3.*x+sin(7.*h)))*grain;
    col*=.66+.4*l;
    vec3 honey=vec3(1.,.79,.38);
    col*=1.-.64*exp(-50.*abs(jaw))*smoothstep(2.,3.,x);
    float pupil=length(vec2(x-2.99,y+.14));
    col=mix(col,vec3(.035,.072,.12),1.-smoothstep(.073,.109,pupil));
    col+=honey*.6*exp(-80.*abs(pupil-.115));
    // Gold filigree and a field of luminous plankton across the back.
    float line=h-.27-.24*sin(x*1.63+.4);
    float band=smoothstep(0.,.18,h)*smoothstep(0.,.5,2.2-x);
    col+=.18*band*(honey*exp(-60.*abs(line))+.38*vec3(.4,1.,1.)*exp(-52.*abs(line-.09)));
    vec2 uv=vec2(x*6.,h*8.);
    vec2 id=floor(uv);
    float r=hash(id);
    vec2 d=fract(uv)-.2-.6*vec2(r,hash(id+9.));
    float dots=1.-smoothstep(.025,.085+.09*r,length(d));
    col+=.62*smoothstep(-.17,.12,h)*dots*(.3+.7*r)*(.78+.22*sin(t*3.+r*30.))*vec3(.8,1.,1.);
    col+=rim*vec3(.27,.31,.32);
    col=aerial(col,eye);
    gl_FragColor=vec4(col,1.);
   }`,
  });
  // Cross sections from the tail stock to the broad, rounded forehead.
  const profile = new THREE.CatmullRomCurve3(
    [
      [-4.7, 0.08, 0.12],
      [-4.15, 0.23, 0.23],
      [-3, 0.46, 0.46],
      [-1.4, 0.94, 0.98],
      [0.4, 1.38, 1.42],
      [1.9, 1.53, 1.56],
      [3.16, 1.33, 1.47],
      [4.04, 0.85, 1.04],
      [4.37, 0.39, 0.48],
      [4.46, 0, 0],
    ].map((p) => new V3(...p)),
    false,
    "catmullrom",
    0.46,
  );
  function surface(cols, rows, fn) {
    const points = [],
      uv = [],
      idx = [];
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= cols; i++) {
        const a = i / cols,
          b = j / rows;
        points.push(...fn(a, b));
        uv.push(a, b);
        const k = j * (cols + 1) + i;
        if (i * j) idx.push(k - cols - 2, k - 1, k, k - cols - 2, k, k - cols - 1);
      }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  const body = surface(86, 52, (u, v) => {
    const p = profile.getPoint(u);
    return [p.x, p.y * Math.sin(v * tau) - 0.12 * Math.max(0, p.x - 2.6), p.z * Math.cos(v * tau)];
  });
  const fins = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { t: clock, toGate, aperture, valley: { value: valleyPaint }, tide: tideLight },
    vertexShader:
      swim +
      `
    varying vec3 finEye; varying vec2 q;
    void main(){
      q=uv;vec3 p=position;
      if(p.x> -3.4){
        float a=.31*sin(t*1.74-uv.x*1.55)-.47;
        float side=sign(p.z);
        float span=abs(p.z)-1.;
        p.y+=span*sin(a);
        p.z=side*(1.+span*cos(a));
      }
      vec4 mv=modelViewMatrix*vec4(flex(p),1.);
      finEye=-mv.xyz;
      crossGate(mv);
    }`,
    fragmentShader:
      portalMask +
      aerialPaint +
      `
    varying vec3 finEye; varying vec2 q;
    void main(){
      maskGate();
      float v=q.y;
      float rib=.5+.5*cos(53.*v+3.*sin(q.x*3.));
      vec3 c=mix(vec3(.13,.23,.35),vec3(.4,.55,.66),q.x);
      c=mix(c,vec3(.96,.89,.72),smoothstep(.54,1.,v));
      c+=.19*pow(rib,6.)*q.x;
      c+=vec3(.23,.19,.13)*(1.-smoothstep(.01,.05,min(v,1.-v)));
      c=aerial(c,finEye);
      gl_FragColor=vec4(c,1.);
    }`,
  });
  const wings = [];
  for (const side of [-1, 1]) {
    wings.push(
      surface(32, 18, (u, v) => {
        const w = Math.pow(Math.sin(u * Math.PI), 0.64);
        return [
          1.43 - 3.83 * u + (v - 0.5) * (1.48 * w + 0.55 * (1 - u)),
          -0.48 + 0.38 * w * Math.sin(Math.PI * v) + 0.41 * u * u,
          side * (1.02 + 3.68 * u + 0.4 * w),
        ];
      }),
    );
    wings.push(
      surface(32, 16, (u, v) => {
        const w = Math.pow(Math.sin(u * Math.PI), 0.71);
        return [
          -4.44 - 1.55 * u + (v - 0.5) * (1.33 * w + 0.52 * (1 - u)),
          0.15 * w + 0.22 * u * u,
          side * 2.48 * u,
        ];
      }),
    );
  }
  function visitor(scale) {
    const group = new THREE.Group();
    root.add(group);
    group.scale.setScalar(scale);
    mesh(group, body, skin);
    for (const wing of wings) mesh(group, wing, fins);
    for (const s of [-1, 1]) {
      const eye = new THREE.Group();
      group.add(eye);
      eye.position.set(3.14, -0.09, s * 1.47);
      eye.rotation.y = s * 0.29;
      bead(eye, gold, 0, 0, 0, 0.225, 0.222, 0.077);
      bead(eye, dark, 0, 0, s * 0.052, 0.19, 0.19, 0.082);
      bead(eye, gold, 0.047, 0.066, s * 0.133, 0.055);
      bead(eye, gold, -0.067, -0.065, s * 0.127, 0.024);
      for (let i = 0; i < 4; i++)
        bead(group, gold, 2.7 - i * 0.17, 0.12 + 0.13 * Math.sin(i), s * 1.544, 0.046 - i * 0.006);
    }
    // A tilted solar crown, with a single suspended wish.
    const crown = mesh(group, new THREE.TorusGeometry(0.88, 0.026, 8, 64), gold);
    crown.position.set(2.08, 1.91, 0);
    crown.rotation.z = 0.2;
    crown.rotation.x = 1.21;
    const jewel = mesh(group, new THREE.OctahedronGeometry(0.22), gold);
    jewel.position.set(2.08, 2.26, 0);
    jewel.scale.y = 1.56;
    group.userData.halo = shine(group, 2.08, 2.26, 0, 1.7, 0xffb747, 0.82);
    return group;
  }
  const pod = [visitor(1.48), visitor(0.58), visitor(0.41)];
  // A solitary whale circles beyond the glades. Its clock runs independently
  // so the portal never clips it or resets its stroke during a Reveal.
  const migrant = new THREE.Group();
  scene.add(migrant);
  const drift = { value: 10 };
  for (const [geometry, source] of [[body, skin], ...wings.map((wing) => [wing, fins])]) {
    const material = source.clone();
    material.uniforms.t = drift;
    material.uniforms.valley = source.uniforms.valley;
    material.uniforms.tide = tideLight;
    mesh(migrant, geometry, material);
  }
  migrant.scale.set(4.52, 3.38, 4.07);
  const gate = new THREE.Group();
  root.add(gate);
  gate.position.set(-6, 10, -22);
  gate.rotation.set(0.34, 0.26, 0, "YXZ");
  // The opening cuts through a fixed landscape. Only the mask expands:
  // mountains, falls and whales keep their world scale as the gap widens.
  const gorge = surface(96, 80, (u, v) => {
    const x = (u - 0.5) * 3.6,
      y = (v - 0.5) * 3.6;
    const west = 1 - soft(-0.52, -0.18, x + 0.11 * y);
    const east = soft(0.53, 0.91, x - 0.16 * y);
    const cliffs = Math.max(west, east) * (1 - soft(0.23, 0.84, y));
    const cloud = 1 - soft(-0.96, -0.57, y);
    const depth = 135 - 93 * Math.max(cliffs, cloud);
    // Project reference rays from the trailhead onto the relief. Outside
    // the central painting the extra margin covers lateral head movement.
    const scale = 1 + depth / 24.6;
    return [x * 6.32 * scale, y * 6.32 * scale, -depth];
  });
  const opening = mesh(
    gate,
    gorge,
    new THREE.ShaderMaterial({
      uniforms: {
        aperture,
        toGate,
        t: clock,
        tide: tideLight,
        valley: { value: valleyPaint },
        cliff: { value: new THREE.TextureLoader().load("assets/cloudfall.jpg") },
      },
      side: THREE.DoubleSide,
      vertexShader: `
      uniform mat4 toGate;
      varying vec3 local,eye;
      varying vec2 paintUV;
      void main(){
        local=position;
        eye=(toGate*vec4(cameraPosition,1.)).xyz;
        paintUV=(uv-.5)*1.44+.5;
        // Rasterise behind the pod but in front of distant garden scenery.
        vec3 delta=local-eye;
        vec3 cut=eye+delta*(-eye.z/delta.z);
        vec4 projected=projectionMatrix*modelViewMatrix*vec4(cut,1.);
        gl_Position=projected*(delta.z/-max(eye.z,.001));
      }`,
      fragmentShader:
        skyPaint +
        gateEdge +
        `
      uniform sampler2D cliff;
      uniform mat4 toGate;
      varying vec3 local,eye;
      varying vec2 paintUV;
      void main(){
        vec3 delta=local-eye;
        vec2 p=eye.xy-delta.xy*(eye.z/delta.z);
        float rim=openingRadius(p);
        if(rim>1. || eye.z<=0.)discard;
        vec2 uv=paintUV;
        vec3 rock=texture2D(cliff,uv).rgb;
        // Light on falling spray follows the two painted cataracts.
        float fall=abs(uv.x-(.314-.066*uv.y));
        float ribbon=1.-smoothstep(.004,.021,fall);
        float spray=ribbon*smoothstep(.29,.49,uv.y)*(1.-smoothstep(.66,.69,uv.y));
        float glint=sin(uv.y*113.+uv.x*52.+t*7.)*sin(uv.x*385.+uv.y*32.+t*3.);
        rock+=vec3(.14,.17,.18)*spray*(.55+.45*glint);
        vec3 air=skyPaint(normalize(delta*mat3(toGate)));
        float margin=max(abs(uv.x-.5),abs(uv.y-.5));
        float mist=smoothstep(.74,1.,rim);
        vec3 col=mix(rock,air,max(mist,smoothstep(.45,.5,margin)));
        float gleam=exp(-abs(rim-.89)*40.);
        col+=vec3(1.,.73,.36)*(.11*gleam+.065*sin(mist*3.14159));
        gl_FragColor=vec4(col,1.);
      }`,
    }),
  );
  opening.frustumCulled = false;
  const haze = shine(gate, 0, 0, -0.5, 21, 0xffd080, 0.12);
  const spark = shine(gate, 0, 0, 0.1, 12, 0xffdf91, 1);
  const arc = new THREE.ShaderMaterial({
    uniforms: { t: clock, fade: tideLight },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 q;uniform float t;
   void main(){
     q=uv;vec3 p=position;
     p.y+=sin(p.x*.19+t*.8)*2.8+sin(p.x*.47-t*.62)*1.15;
     gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
   }`,
    fragmentShader: `varying vec2 q;uniform float t,fade;
    void main(){
      // Long, broken streaks of gold sweep out horizontally with the breeze.
      float a=q.x*15.-t*.69;
      float v=q.y-.22-.032*sin(a)-.015*sin(2.7*a+t);
      float wisp=exp(-abs(v)*22.)+.49*exp(-abs(v+.06*sin(a*1.6+t))*97.);
      float gap=smoothstep(.0,.58,.46+.54*cos(a*.79));
      gl_FragColor=vec4(1.,.81,.42,fade*wisp*gap*.18*smoothstep(0.,.17,min(q.x,1.-q.x)));
    }`,
  });
  for (let i = 0; i < 2; i++) {
    const curtain = mesh(
      root,
      surface(180, 4, (u, v) => [130 * (u - 0.5), 10 + i * 10 + v * 24, -41 + 8 * Math.sin(12 * u + i * 4)]),
      arc,
    );
    curtain.renderOrder = -2;
  }
  // Pollen rises from the ground, then streams behind the passing whales.
  const count = LOWEND ? 270 : 520;
  const seeds = [];
  for (let i = 0; i < count; i++) seeds.push(Math.random(), Math.random(), Math.random());
  const dust = new THREE.BufferGeometry();
  dust.setAttribute("position", new THREE.Float32BufferAttribute(seeds, 3));
  const glitter = new THREE.Points(
    dust,
    new THREE.ShaderMaterial({
      uniforms: { t: clock, fade: tideLight },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: `uniform float t,fade;varying float power;varying vec3 tint;
   void main(){
     float u=position.x,v=position.y,h=position.z;
     float p=fract(u+t*.11);
     float a=6.283*v+p*3.;
     vec3 pos=vec3(24.*(v-.5),p*17.-1.,-2.-h*21.);
     if(h<.57){
       float r=(.35+5.2*smoothstep(.0,1.,p))*(.82+.27*h);
       pos=vec3(-6.*p+r*cos(a),10.*p+r*sin(a),-4.-18.*p);
     }
     vec4 mv=modelViewMatrix*vec4(pos,1.);
     power=.43*fade*sin(p*3.14159)*(.63+.37*sin(t*4.+u*73.));
     tint=mix(vec3(1.,.69,.25),vec3(1.,.96,.71),v);
     gl_PointSize=clamp((30.+80.*h)/-mv.z,2.,28.);
     gl_Position=projectionMatrix*mv;
   }`,
      fragmentShader: `varying float power;varying vec3 tint;
   void main(){vec2 p=abs(gl_PointCoord*2.-1.);
     float b=max(0.,1.-length(p));
     gl_FragColor=vec4(tint,power*b*(.47+exp(-29.*p.x*p.y)));
   }`,
    }),
  );
  glitter.frustumCulled = false;
  root.add(glitter);
  const path = new THREE.CatmullRomCurve3(
    [
      [-6, 10, -22],
      [-5, 9, -17],
      [-2.3, 7.7, -12],
      [2, 7, -9.6],
      [8, 8.4, -8.4],
      [16, 13, -12],
      [28, 19, -21],
      [49, 36, -46],
    ].map((p) => new V3(...p)),
  );
  const up = new V3(0, 1, 0),
    forward = new V3(),
    right = new V3(),
    matrix = new THREE.Matrix4();
  function place(group, time, i) {
    const p = THREE.MathUtils.clamp(time / 11, 0, 1);
    path.getPoint(p, group.position);
    path.getTangent(p, forward);
    // The whole family is already swimming beyond the window at t=0.
    // Bank into the approach, matching the garden path at the threshold.
    if (time < 0) {
      const d = -time;
      // Both calves flank the leader before converging on the doorway.
      const bend = [-0.55, 0.15, -0.48][i];
      const lift = [0.44, 0.57, 0.69][i];
      const speed = 4.7 + 1.68 * d;
      group.position.addScaledVector(forward, -d * (4.7 + 0.84 * d));
      group.position.x += bend * d * d;
      group.position.y += lift * d * d;
      forward.multiplyScalar(speed);
      forward.x -= 2 * bend * d;
      forward.y -= 2 * lift * d;
      forward.normalize();
    }
    right.crossVectors(forward, up).normalize();
    matrix.makeBasis(forward, new V3().crossVectors(right, forward), right);
    group.quaternion.setFromRotationMatrix(matrix);
    group.rotateX(0.21 + 0.23 * Math.sin(time * 1.3));
    group.position.y += 0.46 * Math.sin(time * 1.45);
    if (i) group.position.addScaledVector(right, (i === 1 ? -4.5 : 3.4) * (0.74 + 0.26 * soft(0, 2, time)));
    if (i) group.position.y += i === 1 ? 2.35 : -1.42;
    const size = [1.48, 0.58, 0.41][i] * (1 - soft(8.1, 10.7, time));
    group.scale.setScalar(size);
    group.visible = size > 0.001;
    // The additive sprite is only needed once the crown clears the gorge.
    group.userData.halo.material.opacity = 0.82 * soft(0, 0.55, time);
  }
  // Sample the actual swimming flukes at fixed intervals. A short history
  // gives each tip a continuous ribbon even when headset frame rates vary.
  const wakeMaterial = new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { t: clock },
    vertexShader: `varying vec2 q; void main(){
     q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
   }`,
    fragmentShader: `varying vec2 q; uniform float t;
    void main(){
      float v=q.y*2.-1.;
      float line=exp(-abs(v)*18.)+.4*exp(-abs(v-.46*sin(q.x*17.+t*3.))*32.);
      float mist=exp(-v*v*5.);
      vec3 col=mix(vec3(1.,.89,.62),vec3(.81,.79,.54),q.x);
      gl_FragColor=vec4(col*.42*mist+vec3(1.,.88,.52)*line,pow(1.-q.x,1.4));
    }`,
  });
  const trails = [-1, 1].map((side) => {
    const ribbon = mesh(
      root,
      surface(72, 1, () => [0, 0, 0]),
      wakeMaterial,
    );
    ribbon.frustumCulled = false;
    const history = Array.from({ length: 73 }, () => new V3());
    const tip = new V3();
    let last = 0;
    return (g, time) => {
      ribbon.visible = g.visible && time > 5.8;
      if (!ribbon.visible) {
        last = 0;
        return;
      }
      const x = -5.99;
      tip
        .set(
          x,
          0.22 + 1.04 * Math.sin(time * 2.15 + x * 0.79) + 0.35,
          side * 2.48 + 0.28 * Math.cos(time * 1.8 + x * 0.74),
        )
        .applyMatrix4(g.matrix);
      if (!last) {
        for (const point of history) point.copy(tip);
        last = time;
      }
      const steps = Math.min(73, Math.floor((time - last) * 30));
      if (steps > 0) {
        for (let i = 72; i >= steps; i--) history[i].copy(history[i - steps]);
        for (let i = 0; i < steps; i++) history[i].copy(tip);
        last += steps / 30;
      }
      const positions = ribbon.geometry.attributes.position;
      for (let i = 0; i <= 72; i++) {
        const p = i ? history[i] : tip;
        const w = (0.41 + i * 0.007) * g.scale.x;
        positions.setXYZ(i, p.x, p.y - w, p.z);
        positions.setXYZ(i + 73, p.x, p.y + w, p.z);
      }
      positions.needsUpdate = true;
    };
  });
  function begin(direction) {
    if (age >= 0) return;
    age = 0;
    root.visible = true;
    root.position.copy(player.position);
    // Follow the aiming hand in VR. Directly overhead, use the viewer's heading.
    if (Math.hypot(direction.x, direction.z) < 0.1) camera.getWorldDirection(forward);
    else forward.copy(direction);
    root.rotation.y = Math.atan2(-forward.x, -forward.z);
    gate.updateWorldMatrix(true, false);
    toGate.value.copy(gate.matrixWorld).invert();
    for (const [i, f] of [392, 587, 784, 988, 1175, 1568].entries())
      tone(f, f * 1.002, 2.3, "sine", 0.055, null, i * 0.22, 0.8);
  }
  function stop() {
    age = -1;
    root.visible = false;
    tideLight.value = 0;
  }
  function update(dt) {
    const a = 0.008 * clockT - 0.576;
    drift.value = 10 + clockT * 0.39;
    migrant.position.set(-111 * Math.sin(a), 35 + 3 * Math.sin(a * 4), -111 * Math.cos(a));
    migrant.rotation.set(-0.39 + 0.12 * Math.sin(a * 5), Math.PI + a, 0.08 * Math.cos(a * 4), "YXZ");
    if (age < 0) return;
    age += dt;
    clock.value = age;
    if (age > 16.5) {
      stop();
      return;
    }
    tideLight.value = soft(0, 1.8, age) * (1 - soft(12, 16.5, age));
    const open = soft(0, 1.45, age) * (1 - soft(7.8, 10.7, age));
    aperture.value = open;
    gate.visible = open > 0.001;
    spark.scale.setScalar(10 * open);
    haze.material.opacity = 0.07 * open;
    spark.material.opacity = open * (1 - soft(0.35, 1.48, age));
    for (const [beat, note] of [
      [1.45, 196],
      [3.7, 294],
      [5.3, 247],
      [7.2, 392],
      [9.1, 294],
      [10.6, 196],
    ]) {
      if (age - dt < beat && age >= beat) {
        for (const ratio of [1, 1.5, 2])
          tone(note * ratio, note * ratio * 0.998, 3.8, "sine", 0.044 / ratio, null, 0, 0.7);
      }
    }
    pod.forEach((g, i) => place(g, age - 3.58 - i * 0.97, i));
    pod[0].updateMatrix();
    for (const trail of trails) trail(pod[0], age);
  }
  return { begin, update, stop };
})();
