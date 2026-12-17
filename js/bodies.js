// Physics bodies (props, debris, conjured objects), Shape reshaping, and creations.
// Every body is a Rapier rigid body. Spells never call Rapier: they read b.mesh.position and
// write b.vel / b.av (copied to Rapier before each step) or the spell timers (hold, float,
// tether, wellT), which updateBodies turns into gravity, damping and dominance.
// ---------- bodies
const bodies = [];
const colliderBody = new Map();
const SHAPE_BY_KIND = { dummy: "capsule", barrel: "cylinder", orb: "ball", boulder: "hull" };
// The mesh's bounds in its own frame at scale 1, and its vertices when it is a single mesh.
function localShape(mesh) {
  const p = mesh.position.clone(),
    q = mesh.quaternion.clone(),
    s = mesh.scale.clone();
  mesh.position.set(0, 0, 0);
  mesh.quaternion.identity();
  mesh.scale.set(1, 1, 1);
  mesh.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(mesh),
    size = box.getSize(new V3()),
    c = box.getCenter(new V3());
  mesh.position.copy(p);
  mesh.quaternion.copy(q);
  mesh.scale.copy(s);
  mesh.updateMatrixWorld(true);
  const pos = mesh.isMesh && mesh.geometry.attributes.position;
  return {
    hx: size.x / 2,
    hy: size.y / 2,
    hz: size.z / 2,
    cx: c.x,
    cy: c.y,
    cz: c.z,
    points: pos ? Float32Array.from(pos.array) : null,
  };
}
function colliderDesc(b, k) {
  const s = b.baseScale * k,
    sx = s * b.sx,
    sy = s * b.sy,
    L = b.local;
  let shape = b.shape,
    d = null;
  // A ball squashed by Shape is no longer a ball.
  if (shape === "ball" && b.sx !== b.sy) shape = L.points ? "hull" : "box";
  if (shape === "ball") d = RAPIER.ColliderDesc.ball(Math.max(L.hx, L.hy, L.hz) * sx);
  else if (shape === "capsule") {
    const r = ((L.hx + L.hz) / 2) * sx;
    d = RAPIER.ColliderDesc.capsule(Math.max(0.01, L.hy * sy - r), r);
  } else if (shape === "cylinder") d = RAPIER.ColliderDesc.cylinder(L.hy * sy, ((L.hx + L.hz) / 2) * sx);
  else if (shape === "hull" && L.points) {
    const pts = L.points.slice();
    for (let i = 0; i < pts.length; i += 3) {
      pts[i] *= sx;
      pts[i + 1] *= sy;
      pts[i + 2] *= sx;
    }
    d = RAPIER.ColliderDesc.convexHull(pts);
  }
  if (!d) d = RAPIER.ColliderDesc.cuboid(L.hx * sx, L.hy * sy, L.hz * sx);
  if (shape !== "hull") d.setTranslation(L.cx * sx, L.cy * sy, L.cz * sx);
  return d
    .setRestitution(b.bounce)
    .setRestitutionCombineRule(RAPIER.CoefficientCombineRule.Max)
    .setFriction(b.friction[0])
    .setFrictionCombineRule(b.friction[1])
    .setDensity(b.density)
    .setCollisionGroups(BODY_GROUPS)
    .setActiveEvents(RAPIER.ActiveEvents.COLLISION_EVENTS);
}
// Rebuilds the collider when the body's size has changed (Shape, or shrinking at the end of its life).
function fitCollider(b, k = 1) {
  const key = `${b.sx.toFixed(3)},${b.sy.toFixed(3)},${k.toFixed(3)}`;
  if (key === b.colKey) return;
  b.colKey = key;
  b.colK = k;
  if (b.col) {
    colliderBody.delete(b.col.handle);
    world.removeCollider(b.col, true);
  }
  b.col = world.createCollider(colliderDesc(b, k), b.rb);
  colliderBody.set(b.col.handle, b);
}
function addBody(mesh, o) {
  const b = {
    mesh,
    vel: new V3(),
    av: new V3(),
    lv: new V3(), // the velocities Rapier last reported, to spot spell writes to vel / av
    lav: new V3(),
    pv: new V3(), // velocity before the current step, for impacts
    h: o.h,
    r: o.r,
    kind: o.kind || "crate",
    home: o.home ? mesh.position.clone() : null,
    homeQuat: mesh.quaternion.clone(),
    bounce: o.bounce ?? 0.25,
    hold: 0,
    float: 0,
    tether: 0,
    wellT: 0,
    mode: null,
    thudT: 0,
    life: o.life ?? Infinity,
    dead: false,
    fx: null,
    flash: 0,
    mats: [],
    baseScale: mesh.scale.x,
    h0: o.h,
    r0: o.r,
    sx: 1,
    sy: 1,
    form: null,
    morph: 0,
    spikes: null,
    density: 1,
  };
  // properties.js loads later, so start from normal friction; updateBodies applies property states.
  b.friction = [b.kind === "orb" ? 0.3 : 0.7, RAPIER.CoefficientCombineRule.Average];
  b.shape = o.shape || SHAPE_BY_KIND[b.kind] || "box";
  b.local = localShape(mesh);
  const p = mesh.position;
  b.rb = world.createRigidBody(
    RAPIER.RigidBodyDesc.dynamic()
      .setTranslation(p.x, p.y, p.z)
      .setRotation(mesh.quaternion)
      .setAngularDamping(b.kind === "orb" ? 0.1 : 0.4)
      .setCcdEnabled(true),
  );
  fitCollider(b);
  // Training dummies have a rounded base weighted below its centre, so they roll back upright.
  if (b.kind === "dummy")
    b.rb.setAdditionalMassProperties(
      6,
      { x: 0, y: -0.75, z: 0 },
      { x: 0.4, y: 0.1, z: 0.4 },
      { x: 0, y: 0, z: 0, w: 1 },
      true,
    );
  mesh.traverse((c) => {
    c.userData.body = b;
    if (c.isMesh && c.material) {
      c.material = c.material.clone();
      b.mats.push(c.material);
    }
  });
  shade(mesh);
  scene.add(mesh);
  bodies.push(b);
  if (!rayTargets.includes(mesh)) rayTargets.push(mesh);
  if (b.home || o.contact) {
    b.contact = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      basic(0x293d25, { map: dotTex, transparent: true, opacity: 0.32, depthWrite: false }),
    );
    b.contact.rotation.x = -Math.PI / 2;
    scene.add(b.contact);
  }
  return b;
}
function killBody(b) {
  if (b.dead) return;
  b.dead = true;
  b.hold = b.float = b.tether = 0;
  scene.remove(b.mesh);
  if (b.fx) b.fx.visible = false;
  const i = rayTargets.indexOf(b.mesh);
  if (i >= 0) rayTargets.splice(i, 1);
  if (tethered === b) releaseTether();
  clearProps(b);
  if (b.home) {
    b.rb.setEnabled(false);
    after(4, () => {
      if (b.dead) resetBody(b);
    });
  } else {
    if (b.contact) {
      scene.remove(b.contact);
      b.contact.material.dispose();
      b.contact.geometry.dispose();
      b.contact = null;
    }
    colliderBody.delete(b.col.handle);
    world.removeRigidBody(b.rb);
  }
}
function resetBody(b) {
  b.dead = false;
  if (!b.mesh.parent) scene.add(b.mesh);
  if (!rayTargets.includes(b.mesh)) rayTargets.push(b.mesh);
  b.mesh.position.copy(b.home);
  b.mesh.quaternion.copy(b.homeQuat);
  b.morph++;
  b.sx = b.sy = 1;
  b.h = b.h0;
  b.r = b.r0;
  b.form = null;
  setSpikes(b, false);
  bodyScale(b);
  b.vel.set(0, 0, 0);
  b.av.set(0, 0, 0);
  b.lv.set(0, 0, 0);
  b.lav.set(0, 0, 0);
  b.hold = b.float = b.tether = b.wellT = 0;
  b.inWell = null;
  clearProps(b);
  if ("mass0" in b) {
    b.mass = b.mass0; // undo Harden or Soften from the weave
    delete b.mass0;
  }
  b.mode = null;
  b.rb.setEnabled(true);
  b.rb.setTranslation(b.home, true);
  b.rb.setRotation(b.homeQuat, true);
  b.rb.setLinvel(b.vel, true);
  b.rb.setAngvel(b.av, true);
  burst(b.mesh.position, 0xffffff, 16, 1.5, 0.6);
}
// The first live body along a ray from `from` (unit `dir`) within `len`: { body, t } or null.
function bodyAlong(from, dir, len) {
  const hit = castPhysRay(from, dir, len, QUERY_BODY),
    body = hit && colliderBody.get(hit.collider.handle);
  return body && !body.dead ? { body, t: hit.t } : null;
}
// Shape: bodies can be reshaped (sx = width factor, sy = height factor) and spiked
function bodyScale(b, k = 1) {
  const s = b.baseScale * k;
  b.mesh.scale.set(s * b.sx, s * b.sy, s * b.sx);
  fitCollider(b, k);
}
const FORMS = { slab: [1.9, 0.32], beam: [0.6, 2.3] };
function reshape(b, form) {
  const [tx, ty] = form ? FORMS[form] : [1, 1];
  b.form = form;
  b.h = b.h0 * ty;
  b.r = b.r0 * tx;
  const x0 = b.sx,
    y0 = b.sy,
    id = ++b.morph;
  let t = 0;
  b.flash = 0.3;
  addFx((dt) => {
    if (b.dead || b.morph !== id) return false;
    t += dt;
    const k = Math.min(1, t / 0.25),
      e = 1 - (1 - k) ** 3;
    b.sx = x0 + (tx - x0) * e;
    b.sy = y0 + (ty - y0) * e;
    bodyScale(b);
    return k < 1;
  });
}
function setSpikes(b, on) {
  if (!!b.spikes === on) return;
  if (!on) {
    for (const m of b.spikes) b.mesh.remove(m);
    b.spikes = null;
    return;
  }
  b.spikes = [];
  const L = b.r0 * 1.1;
  for (const [x, y, z] of [
    [1, 0, 0],
    [-1, 0, 0],
    [0, 0, 1],
    [0, 0, -1],
    [0, 1, 0],
  ]) {
    const m = new THREE.Mesh(new THREE.ConeGeometry(b.r0 * 0.3, L, 6), toon(0xb7ad9c));
    const n = new V3(x, y, z);
    m.position.copy(n).multiplyScalar((y ? b.h0 : b.r0 * 0.85) + L * 0.4);
    m.quaternion.setFromUnitVectors(new V3(0, 1, 0), n);
    m.userData.body = b;
    m.castShadow = true;
    b.mats.push(m.material);
    b.mesh.add(m);
    b.spikes.push(m);
  }
}
function shove(b, v) {
  if (tethered === b) releaseTether();
  b.vel.add(v);
  b.stuck = 0;
  b.hold = 0;
  b.float = 0;
  // heavy bodies (puzzles.js) barely spin, or a push on a slick floor would send them sideways
  const spin = 5 / massOf(b);
  b.av.set(rand(-spin, spin), rand(-spin, spin), rand(-spin, spin));
  b.flash = 0.3;
}
// Keep the group as the physics root. The child can be scaled without
// affecting Shape's body scale or the dimensions of a summoned crate.
function paintedProp(name, scale = 1, color = 0xffffff) {
  const group = new THREE.Group();
  const material = new THREE.MeshLambertMaterial({ color, vertexColors: true });
  material.color.multiplyScalar(1.43);
  const model = new THREE.Mesh(gardenModels[name], material);
  model.scale.setScalar(scale);
  group.add(model);
  return group;
}
function makeCrate(s = 0.6, col = 0xffffff) {
  return paintedProp("Casket", s, col);
}
function makeBarrel() {
  return paintedProp("Lotus");
}
function makeDummy() {
  return paintedProp("Guardian");
}
function makeOrb() {
  return new THREE.Mesh(new THREE.SphereGeometry(0.18, 16, 12), basic(0xffe680));
}
function placeBody(mesh, x, y, z, o) {
  mesh.position.set(x, y, z);
  mesh.lookAt(0, y, 0);
  return addBody(mesh, Object.assign({ home: true }, o));
}
for (const [x, z] of PROP_SPOTS.dummy) placeBody(makeDummy(), x, 0.85, z, { h: 0.85, r: 0.3, kind: "dummy" });
for (const [x, z] of PROP_SPOTS.crate) placeBody(makeCrate(), x, 0.3, z, { h: 0.3, r: 0.36 });
for (const [x, z] of PROP_SPOTS.barrel)
  placeBody(makeBarrel(), x, 0.4, z, { h: 0.4, r: 0.32, kind: "barrel" });
placeBody(makeCrate(0.5, 0xe0b13a), LEDGE.x, 3.25, LEDGE.z, { h: 0.25, r: 0.3, kind: "chest" });

// Each spell state maps to [gravity scale, linear damping, dominance]. Held, tethered and
// stuck bodies dominate the others, so props bounce off them instead of shoving them.
// Fixed bodies (puzzles.js) become Rapier fixed bodies and never move.
const BODY_MODES = {
  fixed: [0, 0, 0],
  free: [1, 0.05, 0],
  drawn: [1, 5, 0],
  float: [-1 / 9.8, 0.9, 0],
  hold: [0, 6, 1],
  stuck: [0, 0, 1],
  tether: [0, 0, 1],
  well: [0, 0, 0],
};
function bodyMode(b) {
  if (b.fixed) return "fixed";
  if (b.tether > 0) return "tether";
  if (b.wellT > 0) return "well";
  if (b.hold > 0) return "hold";
  if (b.stuck) return "stuck";
  if (b.float > 0) return "float";
  // Drawn by a magnet: friction is lifted and drag takes its place, so even a weak pull moves it.
  return clockT - (b.drawnT ?? -9) < 0.1 ? "drawn" : "free";
}
// Whether a sticky body is pressed against the side of a solid (properties.js sticks it there).
function touchingWall(b) {
  let wall = false;
  world.contactPairsWith(b.col, (other) => {
    if (wall || !solidByCollider.has(other.handle)) return;
    world.contactPair(b.col, other, (m) => {
      if (m.numContacts() && Math.abs(m.normal().y) < 0.5) wall = true;
    });
  });
  return wall;
}
function updateBodies(dt) {
  for (const b of bodies) {
    if (b.dead) continue;
    if (b.life !== Infinity) {
      b.life -= dt;
      if (b.life <= 0) {
        killBody(b);
        continue;
      }
      if (b.life < 0.6) bodyScale(b, Math.max(0.01, b.life / 0.6));
    }
    if (b.flash > 0) {
      b.flash -= dt;
      const f = Math.max(0, Math.min(1, b.flash * 2));
      for (const m of b.mats) if (m.emissive) m.emissive.setRGB(f * 0.9, f * 0.75, f * 0.3);
    }
    if (b.fixed) {
      b.vel.set(0, 0, 0);
      b.av.set(0, 0, 0);
    }
    // heavy ones take only part of any push (puzzles.js), and weigh more in collisions
    if (b.mass > 1) heavyStep(b);
    if ((b.mass || 1) !== b.density) {
      b.density = b.mass || 1;
      b.col.setDensity(b.density);
    }
    // property states (properties.js) set the collider's friction
    const fr = b.mode === "drawn" ? [0, RAPIER.CoefficientCombineRule.Min] : frictionCoef(b);
    if (fr[0] !== b.friction[0] || fr[1] !== b.friction[1]) {
      b.friction = fr;
      // Contacts keep the friction they were made with, so rebuild the collider to apply it now.
      b.colKey = null;
      fitCollider(b, b.colK);
    }
    if (b.stuck && frictionLevel(b) !== 1) b.stuck = 0;
    if (b.tether > 0) {
      b.tether -= dt;
      const want = tetherPoint().sub(b.mesh.position).multiplyScalar(12);
      b.vel.lerp(want, 1 - Math.exp(-dt * 14));
      b.av.set(0, 1, 0);
      if (b.tether <= 0) releaseTether();
    } else if (b.wellT > 0) {
      b.wellT -= dt;
      b.av.set(0, 3, 0);
    } else if (b.hold > 0) {
      b.hold -= dt;
      b.av.set(0, 0.6, 0);
    } else if (b.stuck) {
      b.vel.set(0, 0, 0);
      b.av.set(0, 0, 0);
    } else if (b.float > 0) b.float -= dt;
    const mode = bodyMode(b);
    if (mode !== b.mode) {
      const [g, damp, dom] = BODY_MODES[mode];
      if (mode === "fixed" || b.mode === "fixed")
        b.rb.setBodyType(mode === "fixed" ? RAPIER.RigidBodyType.Fixed : RAPIER.RigidBodyType.Dynamic, true);
      b.mode = mode;
      b.rb.setGravityScale(g, true);
      b.rb.setLinearDamping(damp);
      b.rb.setDominanceGroup(dom);
    }
    if (!b.vel.equals(b.lv)) b.rb.setLinvel(b.vel, true);
    if (!b.av.equals(b.lav)) b.rb.setAngvel(b.av, true);
    b.pv.copy(b.vel);
  }
  syncPlayerCollider();
  stepWorld(dt);
  // Spiked bodies shatter whatever they hit hard enough; frozen ones shatter on a hard knock.
  const pierced = [];
  physEvents.drainCollisionEvents((h1, h2, started) => {
    if (!started) return;
    const a = colliderBody.get(h1),
      c = colliderBody.get(h2);
    if (!a || !c || a.dead || c.dead) return;
    tv1.subVectors(c.mesh.position, a.mesh.position).normalize();
    const rel = tv2.subVectors(c.pv, a.pv).dot(tv1);
    if (rel < -2.5 && !a.spikes !== !c.spikes) {
      const hit = a.spikes ? c : a;
      if (hit.kind !== "debris") pierced.push(hit);
    }
    if (rel < -4) {
      if (isBrittle(a)) pierced.push(a);
      if (isBrittle(c)) pierced.push(c);
    }
  });
  for (const b of bodies) {
    if (b.dead) continue;
    const p = b.mesh.position;
    p.copy(b.rb.translation());
    b.mesh.quaternion.copy(b.rb.rotation());
    b.lv.copy(b.rb.linvel());
    b.lav.copy(b.rb.angvel());
    b.vel.copy(b.lv);
    b.av.copy(b.lav);
    // An impact is any change in velocity that gravity doesn't explain.
    b.thudT -= dt;
    if (b.mode === "free" || b.mode === "float" || b.mode === "drawn") {
      const g = BODY_MODES[b.mode][0] * 9.8 * dt,
        hit = Math.hypot(b.vel.x - b.pv.x, b.vel.y - b.pv.y + g, b.vel.z - b.pv.z);
      if (hit > 6 && isBrittle(b)) pierced.push(b);
      if (hit > 2.5 && b.thudT <= 0) {
        b.thudT = 0.15;
        sndThud(p, hit, b.kind);
        if (hit > 5) burst(p.clone().setY(p.y - b.h), 0xcdbf9a, 8, 1.5, 0.5, 0.5, 0.6);
      }
    }
    if (b.mode === "free" && frictionLevel(b) === 1 && touchingWall(b)) propsHitWall(b);
    if (p.y < -30 || p.length() > 90) {
      if (b.home) resetBody(b);
      else killBody(b);
    }
  }
  for (const b of pierced) shatter(b);
  for (let i = bodies.length - 1; i >= 0; i--) if (bodies[i].dead && !bodies[i].home) bodies.splice(i, 1);
  for (const b of bodies) {
    if (b.contact) {
      const p = b.mesh.position,
        y = groundAt(p.x, p.z, p.y - b.h),
        height = Math.max(0, p.y - b.h - y);
      b.contact.visible = !b.dead && height < 2;
      b.contact.position.set(p.x, y + 0.025, p.z);
      b.contact.material.opacity = 0.55 * Math.max(0, 1 - height / 2);
      b.contact.scale.setScalar(Math.max(0.8, b.r * 3.7 + height * 0.3));
    }
    const on = !b.dead && (b.hold > 0 || b.float > 0 || b.tether > 0 || b.wellT > 0);
    if (on && !b.fx) {
      b.fx = new THREE.Mesh(
        new THREE.TorusGeometry(b.r * 1.5, 0.02, 6, 32),
        basic(0x4fc3ff, { transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending }),
      );
      scene.add(b.fx);
    }
    if (b.fx) {
      b.fx.visible = on;
      if (on) {
        b.fx.position.copy(b.mesh.position);
        b.fx.rotation.x = Math.PI / 2 + Math.sin(clockT * 2) * 0.4;
        b.fx.rotation.z += 0.03;
        b.fx.material.color.set(
          b.tether > 0 ? VC.Force : b.wellT > 0 ? "#8a6bff" : b.float > 0 ? "#bfe9ff" : VC.Bind,
        );
      }
    }
  }
}

// ---------- creations
let creations = [];
function tagCreation(mesh, c) {
  mesh.traverse((o) => (o.userData.creation = c));
}
function addCreation(c) {
  creations = creations.filter((x) => !(x.body && x.body.dead));
  creations.push(c);
  if (c.mesh) {
    tagCreation(c.mesh, c);
    rayTargets.push(c.mesh);
  }
  if (creations.length > 16) removeCreation(creations[0], true);
  if (c.life) after(c.life, () => removeCreation(c, true));
  return c;
}
function removeCreation(c, quiet) {
  const i = creations.indexOf(c);
  if (i < 0) return;
  creations.splice(i, 1);
  if (c.body) killBody(c.body);
  if (c.mesh) {
    c.mesh.userData.gone = true;
    const pos = new V3();
    c.mesh.getWorldPosition(pos);
    scene.remove(c.mesh);
    const k = rayTargets.indexOf(c.mesh);
    if (k >= 0) rayTargets.splice(k, 1);
    if (!quiet) burst(pos, 0xd9cbb0, 30, 3, 0.8, 1);
  }
  if (c.solid) removeSolid(c.solid);
}
function creationPos(c) {
  return c.body ? c.body.mesh.position : c.mesh.getWorldPosition(new V3());
}
