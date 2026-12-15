// Renderer, scene, camera rig, sun and shadows, painted toon shading, and small glow/flash helpers.
// ---------- renderer & scene
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.xr.enabled = true;
const LOWEND = /OculusBrowser|Quest|Android|Mobile/i.test(navigator.userAgent);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = LOWEND ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
renderer.xr.setReferenceSpaceType("local-floor");
$("stage").appendChild(renderer.domElement);
const scene = new THREE.Scene();
// Meshes that spell aiming and clicks can hit.
const rayTargets = [];
scene.fog = new THREE.Fog(daylight.fogColor, 9, 71);
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.03, 700);
camera.position.set(0, 1.6, 0);
const player = new THREE.Group();
player.add(camera);
scene.add(player);
scene.add(new THREE.HemisphereLight(0xdbeaff, 0xc0a181, 0.68));
const sun = new THREE.DirectionalLight(daylight.sunColor, 0.64);
sun.position.copy(daylight.sunOffset);
scene.add(sun, sun.target);
sun.castShadow = true;
sun.shadow.mapSize.set(LOWEND ? 1024 : 2048, LOWEND ? 1024 : 2048);
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.03;
{
  const sc = sun.shadow.camera;
  sc.left = sc.bottom = -24;
  sc.right = sc.top = 24;
  sc.near = 1;
  sc.far = 70;
}
// shadow flags for a mesh or group
function shade(o, cast = true, recv = true) {
  o.traverse((m) => {
    if (m.isMesh) {
      m.castShadow = cast;
      m.receiveShadow = recv;
    }
  });
  return o;
}
// soft round sprite shared by particles, glows and the sun
const dotTex = (() => {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d"),
    r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, "rgba(255,255,255,1)");
  r.addColorStop(0.3, "rgba(255,255,255,.6)");
  r.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
})();
const glowMat = (c, o = 1) =>
  new THREE.SpriteMaterial({
    map: dotTex,
    color: c,
    transparent: true,
    opacity: o,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
// one pooled light that flashes where spells land
const flashLight = new THREE.PointLight(0xffffff, 0, 10, 2);
scene.add(flashLight);
let flashT = 0,
  flashDur = 1,
  flashI = 0;
function flash(pos, color, i = 2.4, dur = 0.4) {
  flashLight.position.copy(pos);
  flashLight.position.y += 0.5;
  flashLight.color.set(color);
  flashI = i;
  flashDur = flashT = dur;
}
function glow(pos, color, size = 1.2, dur = 0.35) {
  const sp = new THREE.Sprite(glowMat(color));
  sp.position.copy(pos);
  scene.add(sp);
  let t = 0;
  addFx((dt) => {
    t += dt;
    const k = t / dur;
    sp.scale.setScalar(size * (0.35 + k * 0.65));
    sp.material.opacity = 1 - k;
    if (k < 1) return true;
    scene.remove(sp);
    sp.material.dispose();
    return false;
  });
}
const gradTex = new THREE.DataTexture(
  new Uint8Array([105, 105, 105, 255, 105, 105, 105, 255, 255, 255, 255, 255, 255, 255, 255, 255]),
  4,
  1,
  THREE.RGBAFormat,
);
gradTex.minFilter = gradTex.magFilter = THREE.LinearFilter;
gradTex.generateMipmaps = false;
gradTex.needsUpdate = true;
const toon = (c, rim) => {
  const m = new THREE.MeshToonMaterial({ color: c, gradientMap: gradTex });
  if (rim != null) m.userData.rim = rim;
  return m;
};
// every toon material gets the painted look; userData.rim sets how strong its rim light is
const CEL_SNIP = `{vec3 nv=normalize(vViewPosition),nn=normalize(normal);
float lum=dot(outgoingLight,vec3(.3,.59,.11)),base=max(dot(diffuseColor.rgb,vec3(.3,.59,.11)),.02);
float lit=smoothstep(.6,.95,lum/base);
outgoingLight=mix(outgoingLight*vec3(.66,.88,1.24),outgoingLight*vec3(1.04,1.0,.90),lit);
float rim=pow(1.0-clamp(dot(nn,nv),0.,1.),3.0);
outgoingLight+=uRim*rim*(.3+.7*lit)*vec3(1.,.95,.82);
// Reflected skylight softens the far edge of the garden.
float haze = 1.0-exp(-max(0.,length(vViewPosition)-12.)*.0036);
outgoingLight=mix(outgoingLight,vec3(.48,.77,.87),haze*.71);}
gl_FragColor = vec4( outgoingLight, diffuseColor.a );`;
function celShader(sh) {
  sh.uniforms.uRim = { value: this.userData.rim ?? 0.32 };
  // A little skylight reaches shadowed surfaces so toon shadows don't become black cutouts.
  const shadow =
    "getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] )";
  const lighting = THREE.ShaderChunk.lights_fragment_begin.replace(shadow, `mix(0.34, 1.0, ${shadow})`);
  sh.fragmentShader = sh.fragmentShader
    .replace("#include <lights_fragment_begin>", lighting)
    .replace("uniform vec3 diffuse;", "uniform vec3 diffuse;\nuniform float uRim;")
    .replace("gl_FragColor = vec4( outgoingLight, diffuseColor.a );", CEL_SNIP);
}
THREE.MeshToonMaterial.prototype.onBeforeCompile = celShader;
const basic = (c, o = {}) => new THREE.MeshBasicMaterial(Object.assign({ color: c }, o));
