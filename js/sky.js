// The sky follows the viewer so the stars stay at infinity in stereo.
const tideLight = { value: 0 };
const heavens = new THREE.Group();
scene.add(heavens);
{
  const mat = new THREE.ShaderMaterial({
    uniforms: { tide: tideLight },
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `varying vec3 ray;
      void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 ray;uniform float tide;
    void main(){
      vec3 d=normalize(ray);
      float h=d.y+.023*sin(9.*d.x+4.*d.y);
      vec3 col=mix(vec3(1.,.74,.55),vec3(.89,.45,.64),smoothstep(-.02,.16,h));
      col=mix(col,vec3(.28,.26,.61),smoothstep(.09,.42,h));
      col=mix(col,vec3(.045,.085,.265),smoothstep(.29,.78,h));
      col=mix(col, mix(vec3(.35,.14,.51),vec3(.014,.032,.147),smoothstep(.0,.52,h)),tide);
      vec3 moon=normalize(vec3(-.095,.49,-1.));
      float r=distance(d,moon);
      float bite=distance(d,normalize(moon+vec3(.052,.066,0.)));
      float disk=1.-smoothstep(.111,.113,r);
      float light=disk*smoothstep(.104,.106,bite);
      col+=vec3(.4,.21,.08)*exp(-7.*r);
      col+=vec3(.16,.095,.06)*exp(-95.*abs(r-.112))*smoothstep(.08,.12,bite);
      col=mix(col,vec3(1.,.956,.72),light);
      gl_FragColor=vec4(col,1.);
    }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(450, 48, 32), mat);
  dome.renderOrder = -10;
  heavens.add(dome);
  const stars = [],
    power = [];
  for (let i = 0; i < 4900; i++) {
    const a = i * 2.4,
      y = rand(0.075, 1),
      r = Math.sqrt(1 - y * y);
    const p = new V3(r * Math.cos(a), y, r * Math.sin(a));
    if (p.distanceTo(new V3(-0.095, 0.49, -1).normalize()) < 0.115) continue;
    stars.push(...p.multiplyScalar(300).toArray());
    power.push(0.16 + Math.pow(Math.random(), 6));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(stars, 3));
  g.setAttribute("power", new THREE.Float32BufferAttribute(power, 1));
  heavens.add(
    new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        uniforms: { time: gardenTime },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `attribute float power;uniform float time;varying float sparkle;
      void main(){sparkle=power*(.72+.27*sin(time*1.9+position.x))*smoothstep(20.,100.,position.y);
        gl_PointSize=2.+10.*sparkle*power;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
        fragmentShader: `varying float sparkle;
      void main(){vec2 p=abs(gl_PointCoord-.5)*2.;
      float star=max(0.,1.-length(p))*(.38+exp(-45.*p.x*p.y));
      gl_FragColor=vec4(1.,.88,.68,star*sparkle);}`,
      }),
    ),
  );
}
// Scalloped cloud banks with warm relief along their top edges.
const clouds = new THREE.Group();
heavens.add(clouds);
{
  function bank() {
    const canvas = document.createElement("canvas");
    canvas.width = 1024;
    canvas.height = 512;
    const g = canvas.getContext("2d");
    for (let i = 0; i < 220; i++) {
      const x = rand(85, 939),
        w = Math.sin(((x - 80) * Math.PI) / 864);
      const y = 160 + i * 1.43 - w * (106 + Math.sin(x * 0.016) * 45) + rand(-22, 22);
      const r = rand(24, 92) * (0.42 + w * 0.6);
      const fill = g.createLinearGradient(x, y - r, x, y + r * 0.6);
      fill.addColorStop(0, "#fff4c3");
      fill.addColorStop(0.12, "#ffcfb1");
      fill.addColorStop(0.52, "#f4a4bc");
      fill.addColorStop(1, "#ae83bc");
      g.fillStyle = fill;
      g.beginPath();
      g.ellipse(x, y, r * 1.5, r, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.globalCompositeOperation = "destination-in";
    const grad = g.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, "white");
    grad.addColorStop(0.52, "#ffffffca");
    grad.addColorStop(1, "transparent");
    g.fillStyle = grad;
    g.fillRect(0, 0, 1024, 512);
    return new THREE.CanvasTexture(canvas);
  }
  const maps = [bank(), bank(), bank()];
  const geo = new THREE.PlaneGeometry(1, 1);
  for (let i = 0; i < 31; i++) {
    const a = i * 2.4,
      r = 128 + i * 3;
    const m = new THREE.Mesh(
      geo,
      basic(0xffffff, { map: maps[i % 3], fog: false, transparent: true, opacity: 0.82, depthWrite: false }),
    );
    m.position.set(Math.sin(a) * r, rand(-18, 6), -Math.cos(a) * r);
    m.scale.set(r * rand(0.7, 1.3), r * rand(0.18, 0.44), 1);
    m.lookAt(0, 0, 0);
    m.renderOrder = -3;
    clouds.add(m);
  }
}
// Occasional paired shooting stars. Each pass chooses a different patch of
// sky, with the second star chasing the first along a shorter arc.
const shootingStars = (() => {
  const trail = new THREE.PlaneGeometry(1, 1);
  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: `varying vec2 q;
   void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 q;
   void main(){
    vec2 d=(q-vec2(.9,.5))*vec2(5.,1.);
    float tail=exp(-abs(d.y)*70.)*smoothstep(-4.5,0.,d.x)*step(d.x,0.);
    float star=exp(-length(d)*14.)+exp(-abs(d.x*d.y)*460.)*max(0.,1.-length(d)*3.);
    gl_FragColor=vec4(mix(vec3(.48,.85,1.),vec3(1.,.85,.51),q.x),tail+star);
   }`,
  });
  const pair = [0, 1].map(() => {
    const m = new THREE.Mesh(trail, material);
    heavens.add(m);
    return m;
  });
  return (t) => {
    const pass = Math.floor(t / 8),
      yaw = pass * 2.4;
    for (let i = 0; i < 2; i++) {
      const p = ((t % 8) - 0.52 - i * 0.34) / 1.87,
        m = pair[i];
      m.visible = p > 0 && p < 1;
      if (!m.visible) continue;
      m.position.set(208 * p - 130 - i * 11, 135 - 68 * p + i * 16, -170).applyAxisAngle(UP, yaw);
      m.rotation.set(0, yaw, -0.316, "YXZ");
      const s = Math.sin(Math.PI * p) * (i ? 0.62 : 1);
      m.scale.set(65 * s, 13 * s, 1);
    }
  };
})();
