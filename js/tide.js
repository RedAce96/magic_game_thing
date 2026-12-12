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
  // slice of the depth buffer in front of the painted sea for the swimmers.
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
  const portalMask = `
    varying vec3 sight;
    uniform float aperture;
    void maskGate(){
      if(sight.z<0. && length(sight.xy)>6.32*aperture)discard;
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
  const skin = new THREE.ShaderMaterial({
    uniforms: { t: clock, toGate, aperture },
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
      `
   uniform float t;
   varying vec3 loc,n,eye;
   float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.54);}
   void main(){
    maskGate();
    vec3 N=normalize(n);
    float rim=pow(1.-abs(dot(N,normalize(eye))),2.1);
    float x=loc.x,y=loc.y,z=abs(loc.z);
    float h=atan(y,z+.0001);
    float l=.5+.5*dot(N,normalize(vec3(-.4,.83,.37)));
    vec3 teal=vec3(.055,.74,.8),ink=vec3(.065,.08,.31);
    vec3 col=mix(ink,vec3(.33,.21,.65),smoothstep(.0,1.6,y));
    float w=h+.12*sin(2.*x+1.4*h)+.07*sin(4.*x+h);
    col=mix(col,teal,.74*exp(-4.*abs(w-.31)));
    float jaw=h+.31+.12*cos(x*1.26);
    float pleat=.5+.5*cos(38.*jaw+2.*sin(x*.9));
    vec3 belly=mix(vec3(.42,.61,.91),vec3(.99,.87,.85),.48+.28*pleat+.23*l);
    col=mix(col,belly,1.-smoothstep(-.035,.03,jaw));
    col*=.68+.46*l;
    vec3 honey=vec3(1.,.79,.38);
    col+=honey*exp(-85.*abs(jaw));
    // Gold filigree and a field of luminous plankton across the back.
    float line=h-.27-.24*sin(x*1.63+.4);
    float band=smoothstep(0.,.18,h)*smoothstep(0.,.5,2.2-x);
    col+=band*(honey*exp(-60.*abs(line))+.38*vec3(.4,1.,1.)*exp(-52.*abs(line-.09)));
    vec2 uv=vec2(x*6.,h*8.);
    vec2 id=floor(uv);
    float r=hash(id);
    vec2 d=fract(uv)-.2-.6*vec2(r,hash(id+9.));
    float dots=1.-smoothstep(.025,.085+.09*r,length(d));
    col+=smoothstep(-.17,.12,h)*dots*(.3+.7*r)*(.78+.22*sin(t*3.+r*30.))*vec3(.8,1.,1.);
    col+=rim*mix(vec3(.24,.95,1.),vec3(1.,.48,.83),smoothstep(0.,1.,y));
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
    return [p.x, p.y * Math.sin(v * tau), p.z * Math.cos(v * tau)];
  });
  const fins = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { t: clock, toGate, aperture },
    vertexShader:
      swim +
      `
    varying vec2 q;
    void main(){
      q=uv;vec3 p=position;
      if(p.x> -3.4){
        float a=.47*sin(t*1.74-uv.x*1.55)-.24;
        float side=sign(p.z);
        float span=abs(p.z)-1.;
        p.y+=span*sin(a);
        p.z=side*(1.+span*cos(a));
      }
      crossGate(modelViewMatrix*vec4(flex(p),1.));
    }`,
    fragmentShader:
      portalMask +
      `
    varying vec2 q;
    void main(){
      maskGate();
      float v=q.y;
      float rib=.5+.5*cos(53.*v+3.*sin(q.x*3.));
      vec3 c=mix(vec3(.12,.14,.44),vec3(.16,.87,.91),q.x);
      c=mix(c,vec3(.98,.64,.96),smoothstep(.54,1.,v));
      c+=.19*pow(rib,6.)*q.x;
      c+=vec3(1.,.76,.38)*(1.-smoothstep(.01,.05,min(v,1.-v)));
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
  const gate = new THREE.Group();
  root.add(gate);
  gate.position.set(-6, 10, -22);
  gate.rotation.set(0.34, 0.26, 0, "YXZ");
  // A window into a second sea. Each eye samples the landscape along its
  // own sightline, at different depths for the skyline and the near cliffs.
  function shoreline(near) {
    const c = document.createElement("canvas");
    c.width = 1536;
    c.height = 768;
    const g = c.getContext("2d");
    g.translate(768, 490);
    const paint = (color, points) => {
      g.fillStyle = color;
      g.beginPath();
      for (const [x, y] of points) g.lineTo(x, y);
      g.closePath();
      g.fill();
    };
    function tower(x, y, w, h) {
      g.fillStyle = "#93569b";
      g.fillRect(x - w, y - h, w * 2, h);
      g.fillStyle = "#ffb18c";
      g.fillRect(x - w, y - h, w * 0.66, h);
      paint("#533d89", [
        [x - w * 1.47, y - h],
        [x, y - h - w * 3.15],
        [x + w * 1.47, y - h],
      ]);
      g.fillStyle = "#ffe7a4";
      for (let j = 0; j < 3; j++) g.fillRect(x - w * 0.4, y - h + 8 + j * 21, w * 0.38, 11);
      g.fillRect(x - 1, y - h - w * 4, 2, w);
      paint("#fe608c", [
        [x, y - h - w * 4],
        [x + w * 1.55, y - h - w * 3.7],
        [x, y - h - w * 3.48],
      ]);
    }
    if (!near) {
      for (let j = 0; j < 2; j++) {
        for (let i = -12; i < 12; i++) {
          const x = i * 72,
            h = 68 + 39 * Math.sin(i * 13 + j) + 32 * Math.cos(i * 3.7) - j * 29;
          paint(j ? "#bf81ad" : "#e89ca5", [
            [x - 120, 4],
            [x, h * -1],
            [x + 100, 4],
          ]);
        }
      }
      for (let i = -4; i < 5; i++) {
        const x = 134 + i * 29;
        tower(x, 0, i === 0 ? 23 : 13, 70 + 132 * Math.exp(-0.28 * i * i) + 21 * Math.cos(i * 4));
      }
      for (let i = -9; i <= 9; i++) {
        g.fillStyle = "#664687";
        g.fillRect(i * 52, -38, 52, 45);
        g.globalCompositeOperation = "destination-out";
        g.beginPath();
        g.arc(i * 52 + 26, 1, 21, Math.PI, Math.PI * 2);
        g.fill();
        g.globalCompositeOperation = "source-over";
      }
      g.fillStyle = "#ffc080";
      g.fillRect(-468, -39, 988, 4);
    } else {
      for (const s of [-1, 1]) {
        g.save();
        g.scale(s, 1);
        paint("#313174", [
          [157, 1],
          [197, -24],
          [216, -72],
          [282, -89],
          [330, -157],
          [479, -158],
          [780, -260],
          [780, 1],
        ]);
        for (let i = 0; i < 17; i++) {
          const x = 218 + i * 22,
            y = -(x - 150) * 0.48 - 19;
          g.fillStyle = "#422865";
          g.fillRect(x, y, 5, 79);
          g.beginPath();
          g.ellipse(x, y, 34, 16 + (i % 4) * 3, 0, 0, tau);
          g.fill();
          g.fillStyle = i % 2 ? "#bb447e" : "#f56383";
          g.beginPath();
          g.ellipse(x - 6, y - 9, 30, 14, 0, 0, tau);
          g.fill();
        }
        g.restore();
      }
    }
    return new THREE.CanvasTexture(c);
  }

  mesh(
    gate,
    new THREE.CircleGeometry(6.32, 96),
    new THREE.ShaderMaterial({
      uniforms: {
        aperture,
        t: clock,
        farBank: { value: shoreline(false) },
        nearBank: { value: shoreline(true) },
      },
      side: THREE.DoubleSide,
      vertexShader: `varying vec2 p,ray;
    void main(){
      p=position.xy/6.32;
      vec4 v=modelViewMatrix*vec4(position,1.);
      vec3 sight=normalize(v.xyz*mat3(modelViewMatrix));
      ray=sight.xy/max(.35,abs(sight.z));
      gl_Position=projectionMatrix*v;
    }`,
      fragmentShader: `varying vec2 p,ray;
    uniform sampler2D farBank,nearBank;
    uniform float t,aperture;
    void main(){
      float radius=length(p);
      vec2 q=aperture*p+.036*sin(26.*radius-t*4.)*smoothstep(.78,1.,radius)*p;
      float h=q.y+.16+ray.y*.63;
      float wave=sin(193.*h+1.8*sin(19.*q.x+t)+2.*t)+.6*sin(82.*h-18.*q.x-t*3.);
      bool sea=h<0.;
      float y=sea?-h*.7+.017*wave:h;
      float x=q.x+ray.x*1.37+(sea?.024*wave:0.);
      vec3 col=mix(vec3(1.,.64,.32),vec3(1.,.37,.52),smoothstep(.03,.43,y));
      col=mix(col,vec3(.19,.09,.51),smoothstep(.28,1.23,y));
      float sun=length(vec2(x+.41,y-.34));
      col+=vec3(.52,.39,.19)*exp(-sun*4.);
      col=mix(col,vec3(1.,1.,.78),1.-smoothstep(.212,.222,sun));
      vec4 far=texture2D(farBank,vec2(.5+x*.245, .362+y*.49));
      col=mix(col,far.rgb,far.a);
      vec4 near=texture2D(nearBank,vec2(.5+(q.x+.32*ray.x)*.21,.362+y*.46));
      col=mix(col,near.rgb,near.a);
      if(sea){
        col=mix(col,vec3(.07,.36,.69),.34-.5*h);
        col+=vec3(1.,.85,.48)*smoothstep(.52,1.4,wave)*exp(-abs(x+.41)*6.);
        col+=vec3(.19,.88,1.)*smoothstep(1.22,1.56,wave)*.63;
      }
      col+=vec3(1.,.75,.32)*exp(-28.*abs(1.-radius));
      gl_FragColor=vec4(col,1.);
    }`,
    }),
  );
  // A single painted radial chart on a transparent disc.
  const chart = document.createElement("canvas");
  chart.width = chart.height = 1024;
  const ctx = chart.getContext("2d");
  ctx.translate(512, 512);
  ctx.strokeStyle = "#fff2a9";
  ctx.fillStyle = "#fff6b5";
  ctx.lineWidth = 2;
  for (const r of [308, 319, 397, 437, 442]) {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, tau);
    ctx.stroke();
  }
  for (let i = 0; i < 120; i++) {
    ctx.rotate(tau / 120);
    ctx.fillRect(-1, 402, 2, i % 5 ? 10 : 29);
    if (i % 10 === 0) {
      ctx.beginPath();
      ctx.moveTo(0, 492);
      ctx.lineTo(17, 442);
      ctx.lineTo(0, 414);
      ctx.lineTo(-17, 442);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0, 310, 78, 84, 0, 0, tau);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 353, 9, 0, tau);
      ctx.fill();
    }
  }
  const chartMat = basic(0xffca82, {
    map: new THREE.CanvasTexture(chart),
    transparent: true,
    side: THREE.DoubleSide,
    fog: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const wheel = mesh(gate, new THREE.PlaneGeometry(20.8, 20.8), chartMat);
  wheel.position.z = 0.04;
  const haze = shine(gate, 0, 0, -0.5, 22, 0x9867ff, 0.72);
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
      float a=q.x*56.;
      float fold=.52+.48*sin(a*2.+sin(a*3.-t)+t);
      float stripe=.67+.2*sin(34.*a+t)+.13*sin(79.*a);
      float light=(.36+.64*fold)*stripe*pow(1.-q.y,2.)*smoothstep(0.,.06,q.y);
      vec3 color=mix(vec3(.04,1.,.8),vec3(.77,.26,1.),smoothstep(.0,.75,q.y+.2*sin(a*.2+t*.5)));
      gl_FragColor=vec4(color,fade*light*.83*smoothstep(0.,.13,min(q.x,1.-q.x)));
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
  // Starlight rises from the ground, then streams behind the passing whales.
  const count = LOWEND ? 950 : 2100;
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
     power=.62*fade*sin(p*3.14159)*(.63+.37*sin(t*4.+u*73.));
     tint=mix(vec3(1.,.69,.25),vec3(.38,1.,.97),v);
     gl_PointSize=clamp((36.+100.*h)/-mv.z,2.,28.);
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
    // The additive sprite is only needed once the crown clears the sea.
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
      vec3 col=mix(vec3(.18,.85,1.),vec3(.87,.36,.88),q.x);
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
    gate.scale.setScalar(1);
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
    gate.scale.setScalar(open);
    wheel.rotation.z = age * 0.23;
    chartMat.opacity = open * 0.78;
    haze.material.opacity = 0.39 * open;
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
