// A spell condenses from the same particles that run along the ring. Sample
// the surfaces once, keeping a stable destination for every spark.
const relicCache = new Map();
function spellRelic(name, form, variant) {
  const id = name || "unknown";
  if (relicCache.has(id)) return relicCache.get(id);
  const vertices = [],
    seams = [],
    point = new V3(),
    part = new THREE.Object3D();
  const { brick, gem, ball } = gardenForms;
  function append(geo, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    part.position.set(x, y, z);
    part.scale.set(w, h, d);
    part.rotation.set(rx, ry, rz);
    part.updateMatrix();
    const attr = geo.attributes.position;
    for (let i = 0; i < (geo.index || attr).count; i++) {
      point.fromBufferAttribute(attr, geo.index ? geo.index.getX(i) : i).applyMatrix4(part.matrix);
      seams.push(-rz);
      vertices.push(point.x, point.y, point.z);
    }
  }
  const ring = new THREE.TorusGeometry(1, 0.155, 6, 32);
  if (variant >= 1 && variant <= 3) {
    const [w, h, d] = [
      [1.72, 1.2, 0.27],
      [1.55, 0.25, 1.25],
      [1.13, 1.13, 1.13],
    ][variant - 1];
    append(brick, 0, 0, 0, w, h, d, 0.24, 0.41);
  } else if (variant === 4) append(new THREE.CylinderGeometry(0.31, 0.39, 1.7, 6), 0, 0, 0, 1, 1, 1);
  else if (variant === 6) append(new THREE.IcosahedronGeometry(0.73, 1), 0, 0, 0, 1, 1, 1);
  else if (variant === 5 || variant === 7 || variant === 8) {
    for (let i = 0; i < 3; i++) {
      const r = 0.86 - 0.22 * i;
      append(ring, 0, (i - 1) * 0.34, 0, r, r, r, 1.19);
    }
  } else if (form === 0) {
    // Swept, fluted comet with a long tail.
    append(new THREE.IcosahedronGeometry(0.4, 1), 0, 0.35, 0, 1, 1.06, 1);
    for (let i = -1; i <= 1; i++) {
      const path = new THREE.CatmullRomCurve3([
        new V3(0.34 * i, 0.24, 0),
        new V3(0.22 * i - 0.11, -0.16, 0.13 * i),
        new V3(0.32 * i + 0.05, -0.54, 0),
        new V3(0.34 * i + 0.18, -0.82 + 0.21 * Math.abs(i), 0.06),
      ]);
      append(new THREE.TubeGeometry(path, 10, 0.063, 5), 0, 0, 0, 1, 1, 1);
    }
  } else if (form === 1) {
    for (const s of [-1, 1]) append(ring, s * 0.26, s * 0.14, 0, 0.54, 0.41, 0.51, 0.83 * s, 0.23, 0.41);
  } else if (form === 2) {
    for (let i = -1; i <= 1; i++)
      append(
        gem,
        i * 0.43,
        -0.08 * Math.abs(i),
        0.09 * i,
        0.29,
        0.91 - 0.29 * Math.abs(i),
        0.32,
        0,
        0.42,
        -i * 0.34,
      );
  } else if (form === 3) {
    for (const s of [-1, 1]) {
      append(ball, s * 0.42, 0.28, 0, 0.32, 0.61, 0.079, 0.17, -s * 0.34, -s * 0.78);
      append(ball, s * 0.34, -0.29, 0, 0.25, 0.41, 0.07, 0, -s * 0.3, s * 0.56);
    }
    append(gem, 0, 0, 0, 0.082, 0.56, 0.104);
    for (const side of [-1, 1]) {
      append(ball, side * 0.14, 0.54, 0.07, 0.021, 0.25, 0.022, 0, 0, -side * 0.54);
      append(ball, side * 0.27, 0.75, 0.07, 0.055, 0.055, 0.055);
    }
  } else if (form === 4) {
    for (let i = 0; i < 7; i++) {
      const a = (i * Math.PI * 2) / 7;
      append(ball, 0.51 * Math.sin(a), 0.51 * Math.cos(a), 0, 0.226, 0.424, 0.146, 0, 0, -a);
    }
    append(ball, 0, 0, 0.16, 0.31, 0.31, 0.22);
  } else if (form === 5) {
    // Five individual points separate along their radial seams.
    for (let i = 0; i < 5; i++) {
      const a = (i * Math.PI * 2) / 5;
      const tip = new THREE.Shape();
      tip.moveTo(0, 0.02);
      tip.lineTo(-0.255, 0.35);
      tip.quadraticCurveTo(-0.14, 0.41, -0.04, 0.85);
      tip.quadraticCurveTo(0, 0.98, 0.04, 0.85);
      tip.lineTo(0.255, 0.35);
      tip.closePath();
      append(
        new THREE.ExtrudeGeometry(tip, {
          depth: 0.1,
          bevelThickness: 0.04,
          bevelSize: 0.015,
          bevelSegments: 2,
          curveSegments: 4,
        }),
        0,
        0,
        0,
        1,
        1,
        1,
        0,
        0,
        -a,
      );
    }
  } else append(gem, 0, 0, 0, 0.375, 0.64, 0.38);
  const shell = new THREE.BufferGeometry();
  shell.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  shell.setAttribute("seam", new THREE.Float32BufferAttribute(seams, 1));
  shell.computeVertexNormals();
  const attr = shell.attributes.position,
    a = new V3(),
    b = new V3(),
    c = new V3(),
    face = new THREE.Triangle();
  const sums = [];
  let total = 0;
  for (let i = 0; i < attr.count; i += 3) {
    face.set(
      a.fromBufferAttribute(attr, i),
      b.fromBufferAttribute(attr, i + 1),
      c.fromBufferAttribute(attr, i + 2),
    );
    total += face.getArea();
    sums.push(total);
  }
  const dust = dustGeometry.clone(),
    angles = [],
    dest = [];
  for (let i = 0; i < dust.attributes.position.count; i++) {
    const area = Math.random() * total;
    let low = 0,
      high = sums.length - 1;
    while (low < high) {
      const mid = (low + high) >> 1;
      if (sums[mid] < area) low = mid + 1;
      else high = mid;
    }
    const k = low * 3;
    a.fromBufferAttribute(attr, k);
    b.fromBufferAttribute(attr, k + 1);
    c.fromBufferAttribute(attr, k + 2);
    const u = Math.sqrt(Math.random()),
      v = i % 4 === 0 ? 0 : Math.random();
    point
      .copy(a)
      .multiplyScalar(1 - u)
      .addScaledVector(b, u * (1 - v))
      .addScaledVector(c, u * v);
    angles.push(seams[k]);
    dest.push(point.x, point.y, point.z);
  }
  dust.setAttribute("seam", new THREE.Float32BufferAttribute(angles, 1));
  dust.setAttribute("destination", new THREE.Float32BufferAttribute(dest, 3));
  const relic = { shell, dust };
  relicCache.set(id, relic);
  return relic;
}
// Shared motion keeps the sparks attached as each miniature moves.
const charmMotion = `
 attribute float seam;
 uniform int form,variant;
 uniform float time,seed,focus;
 vec3 charm(vec3 v){
   float t=time+seed;
   if(variant==0){
     if(form==0){
       v.x+=.24*v.y+.18*sin(5.*v.y+t*4.)*max(0.,.25-v.y);
     }else if(form==1){
       float twist=.43*sin(t*2.+v.x*3.);
       v.yz=mat2(cos(twist),sin(twist),-sin(twist),cos(twist))*v.yz;
     }else if(form==2){
       v.y*=.92+.15*sin(t*2.+v.x*5.);
       v.x*=1.+.13*cos(t*1.8);
     }else if(form==3){
       float flap=.49+.48*sin(t*4.6);
       v.z+=abs(v.x)*sin(flap);
       v.x*=cos(flap);
     }else if(form==4){
       float bloom=.5+.5*sin(t*1.95);
       v.z+=bloom*dot(v.xy,v.xy)*.64;
       v.xy*=1.-bloom*.26;
     }else if(form==5){
       float a=seam;
       v.xy+=vec2(sin(a),cos(a))*.31*pow(.5+.5*sin(t*2.9),3.);
     }
   }
   v.y+=.076*sin(t*2.);
   return v;
 }`;
const relicVertex = `
 ${charmMotion}
 varying vec3 norm,local;
 void main(){
   norm=normalize(normalMatrix*normal);
   local=position;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(charm(position)*.035,1.);
 }`;
const relicFragment = `
 varying vec3 norm,local;
 uniform vec3 tint;
 uniform int form,variant;
 uniform float focus,visibility;
 void main(){
   float lit=dot(normalize(norm),normalize(vec3(-.4,.8,.48)))*.5+.5;
   float edge=pow(1.-abs(norm.z),2.);
   vec3 base=tint;
   vec3 honey=vec3(.98,.68,.19);
   vec3 cream=vec3(1.,.946,.72);
   float a=atan(local.y,abs(local.x)+.0001);
   float grain=.5+.5*sin(44.*local.y+6.*sin(local.x*8.)+2.*sin(31.*local.z));
   if(form==0){
     // An ember with three tongues of flame.
     base=mix(vec3(.73,.24,.068),cream,smoothstep(-.81,.66,local.y+.14*grain));
   }else if(form==1){
     base=mix(vec3(.45,.23,.065),honey,.52+.36*sin(a*16.+local.z*7.));
   }else if(form==2){
     // Layers of greenstone with warm mineral veins.
     base=mix(vec3(.12,.38,.32),vec3(.66,.84,.73),lit);
     base=mix(base,cream,.66*smoothstep(.915,1.,grain));
   }else if(form==3 && variant==0){
     float veins=smoothstep(.89,1.,cos(15.*a+2.*sin(7.*length(local.xy))));
     base=mix(vec3(.25,.54,.62),cream,smoothstep(.22,.88,abs(local.x)));
     base=mix(base,honey,.63*veins);
     if(abs(local.x)<.078)base=vec3(.43,.24,.12);
   }else if(form==4 && variant==0){
     base=local.z>.15?honey:mix(vec3(.52,.69,.18),cream,smoothstep(.25,.75,length(local.xy)));
   }else if(form==5){
     base=mix(vec3(.66,.19,.083),honey,smoothstep(0.,.97,length(local.xy)));
   }
   vec3 color=base*(.61+.42*lit+.09*grain)+cream*(.29*pow(lit,6.)+.32*edge);
   gl_FragColor=vec4(color,visibility*.98*smoothstep(.48,.98,focus));
 }`;
