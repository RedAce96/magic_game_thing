// A half-turn of painted landscape, mirrored along the two cloud banks.
const tideLight = { value: 0 };
const valleyPaint = new THREE.TextureLoader().load("assets/valley.jpg");
const skyPaint = `
      uniform sampler2D valley;
      uniform float tide;
      vec3 skyPaint(vec3 d){
        float u=1.-abs(mod(atan(d.x,-d.z)*.318309886+.655,2.)-1.);
        float v=.283+.91*asin(clamp(d.y,-1.,1.));
        vec3 paint=texture2D(valley,vec2(u,v)).rgb;
        vec3 sky=mix(paint,vec3(.14,.426,.76),smoothstep(.89,1.,v));
        sky=mix(vec3(.69,.79,.82),sky,smoothstep(-.06,.14,v));
        float sun=max(dot(d,normalize(vec3(-27.,24.,17.))),0.);
        sky+=vec3(1.,.83,.55)*(.44*pow(sun,10.)+pow(sun,380.));
        sky=mix(sky,sky*vec3(1.08,.97,.84)+vec3(.08,.034,.01),tide*.8);
        return sky;
      }`;
const heavens = new THREE.Group();
scene.add(heavens);
{
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { valley: { value: valleyPaint }, tide: tideLight },
    vertexShader: `
      varying vec3 ray;
      void main(){
        ray=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec3 ray;
      ${skyPaint}
      void main(){
        gl_FragColor=vec4(skyPaint(normalize(ray)),1.);
      }`,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(450, 48, 32), mat);
  dome.renderOrder = -10;
  heavens.add(dome);
}
