// The crossed rings share Reveal at the crown and Break at the base.
// The original weaving and classic spell tables stay independent.
const twinMode = () => weaving && TWO_RINGS;
const activeWeave = () => (twinMode() ? twin : weave);
const twin = (() => {
  const verbs = [
    "Reveal",
    "Create",
    "Shape",
    "Break",
    "Transform",
    "Divide",
    "Force",
    "Bind",
    "Animate",
    "Influence",
  ];
  const voice = { Transform: "Shape", Divide: "Break", Animate: "Create", Influence: "Force" };
  const colors = { Transform: "#8fe1ce", Divide: "#ffa296", Animate: "#eef584", Influence: "#c6a5ff" };
  const names = {
    Create: ["Stone", "Light", "Water", "Fire", "Plant"],
    Shape: ["Plane", "Sphere", "Wall", "Ring", "Line"],
    Transform: ["Grow", "Shrink", "Harden", "Soften", "Freeze"],
    Divide: ["Duplicate", "Split", "Scatter"],
    Force: ["Lift", "Push", "Pull", "Spin", "Compress"],
    Bind: ["Self", "Target", "Ground", "Together"],
    Animate: ["Orbit", "Follow", "Seek", "Wander", "Repeat"],
    Influence: ["Attract", "Repel", "Slow", "Accelerate"],
    Reveal: ["Properties", "Connections", "Hidden", "Memory"],
    Break: ["Undo", "Dispel", "Sever", "Shatter"],
  };
  const forms = Object.fromEntries(
    Object.entries(names).map(([k, v]) => [k, { mods: v.map((name) => ({ name })) }]),
  );
  const limit = 8, // copies in one creation
    maxLive = 10; // creations alive at once
  function direction(i, mouse) {
    // Spread the two arcs in projection so desktop drags can resolve all ten.
    const a = ([0, 36, 144, 180, 216, 324, 72, 108, 252, 288][i] * Math.PI) / 180;
    const x = Math.sin(a);
    return new V3(x * 1.27, Math.cos(a) * 0.97, mouse ? 0 : x * (i < 6 ? -0.72 : 0.57));
  }
  function counting() {
    return twinMode() && !cast.sealed && cast.level === "verb" && cast.steps.at(-1) === "Duplicate";
  }
  const pipGeo = new THREE.IcosahedronGeometry(0.006, 1);
  const pipMat = basic(0xffe7a0, { depthTest: false, depthWrite: false });
  function preview() {
    const pips = new THREE.InstancedMesh(pipGeo, pipMat.clone(), limit);
    pips.renderOrder = 1003;
    pips.frustumCulled = false;
    for (let i = 0; i < limit; i++)
      pips.setMatrixAt(i, new THREE.Matrix4().makeTranslation((i - 3.5) * 0.015, 0.027, 0));
    pips.count = 2;
    cast.ring.userData.pips = pips;
    cast.ring.add(pips);
  }
  function count() {
    const i = cast.steps.length - 1;
    const n = Math.min(limit, 2 + Math.floor((clockT - cast.countStart) / 0.62));
    if (n <= cast.counts[i]) return;
    cast.counts[i] = n;
    cast.ring.userData.pips.count = n;
    pulse(cast.hand, 0.38, 28);
    sndPick((n - 3) % 6, n === limit ? 2 : 1);
    showMsg(pathText(), curColor(), n === limit ? "Release or add a verb" : "Hold still to add copies");
    labelT = 99;
  }

  // While a cast is sealed (grip held), moving the casting hand tunes the
  // last form: hand spacing for size, a twist for Spin, a flick for Push or
  // Pull (speed and direction), or a drawn path for Line.
  const adjustable = new Set([
    "Grow",
    "Shrink",
    "Compress",
    "Spin",
    "Push",
    "Pull",
    "Orbit",
    "Line",
    "Plane",
  ]);
  const q = new THREE.Quaternion(),
    otherPos = new V3();
  const handQuat = (hand, out) =>
    hand === "mouse" ? camera.getWorldQuaternion(out) : hand.getWorldQuaternion(out);
  function adjust(hp, dt) {
    const hand = cast.hand,
      i = cast.steps.length - 1,
      form = cast.steps[i];
    if (!adjustable.has(form)) return null;
    const other = hand === "mouse" ? null : controllers.find((h) => h !== hand && h.userData.connected);
    const span = other ? other.getWorldPosition(otherPos).distanceTo(hp) : 0.45;
    if (!cast.grip) {
      cast.grip = {
        origin: hp.clone(),
        last: hp.clone(),
        span,
        rotation: handQuat(hand, new THREE.Quaternion()).invert(),
        points: [new V3()],
        speed: 0,
      };
      return null;
    }
    const g = cast.grip,
      opts = (cast.params[i] ??= {});
    if (form === "Spin") {
      handQuat(hand, q).premultiply(g.rotation);
      opts.spin = THREE.MathUtils.clamp(-4 * Math.atan2(q.z, q.w), -4, 4);
      g.text = opts.spin.toFixed(1) + " rad/s";
    } else if (form === "Push" || form === "Pull") {
      const step = hp.distanceTo(g.last),
        v = step / Math.max(0.01, dt);
      if (v > g.speed && v > 0.6) {
        g.speed = v;
        opts.dir = hp.clone().sub(g.last).normalize();
      }
      opts.speed = THREE.MathUtils.clamp(g.speed * 2.5, 0.5, 8);
      g.text = opts.speed.toFixed(1) + " m/s" + (opts.dir ? " · flicked" : "");
    } else if (form === "Line") {
      const p = hp.clone().sub(g.origin);
      if (g.points.length < 64 && g.points.at(-1).distanceTo(p) > 0.025) g.points.push(p);
      if (g.points.length > 1) opts.path = g.points;
      g.text = "Path · " + g.points.length + " points";
    } else {
      opts.scale = THREE.MathUtils.clamp(1 + (span - g.span) * 2.4, 0.3, 2.6);
      g.text = opts.scale.toFixed(1) + "×";
    }
    g.last.copy(hp);
    return form + " · " + g.text;
  }
  const live = [];
  const palette = {
    Light: 0xffcf58,
    Stone: 0x829b99,
    Water: 0x4ecaff,
    Fire: 0xff773a,
    Plant: 0x8ace67,
    Ice: 0xa0f5ff,
  };
  const colour = (s) => palette[s.frozen ? "Ice" : s.material];
  const hard = (s) => s.frozen || s.solid === true || (s.solid == null && s.material === "Stone");
  const box = new THREE.BoxGeometry(),
    ball = new THREE.IcosahedronGeometry(0.5, 2);
  const fieldRing = new THREE.TorusGeometry(0.48, 0.002, 4, 72);
  const ring = new THREE.TorusGeometry(0.48, 0.028, 6, 56);
  const gem = new THREE.OctahedronGeometry(0.5);
  const edges = new THREE.EdgesGeometry(box);
  const tau = 2 * Math.PI;
  const summary = (s) =>
    [s.frozen ? "Ice" : s.material, s.shape, s.copies > 1 ? "×" + s.copies : "", s.anchor, s.motion, s.field]
      .filter(Boolean)
      .join(" · ");
  const newState = () => ({
    material: null,
    shape: "Sphere",
    base: null, // the body shape chosen with Plane, Sphere or Wall
    size: 1,
    copies: 1,
    anchor: null,
    layout: null, // Line, Ring or Scatter
    lift: 0,
  });
  // Line and Ring arrange copies; on a single piece they are its shape.
  // Worked out after every pair so the order they were cast in never matters.
  function resolve(s) {
    s.shape =
      s.copies === 1 && !s.base && !s.path && (s.layout === "Line" || s.layout === "Ring")
        ? s.layout
        : s.base || "Sphere";
  }
  function nearest(pos, except, within = Infinity) {
    let best,
      dist = within * within;
    for (const b of bodies) {
      if (b.dead || b.fixed || b === except) continue;
      const d = pos.distanceToSquared(b.mesh.position);
      if (d < dist) {
        best = b;
        dist = d;
      }
    }
    return best;
  }
  // Each pair edits a draft. A failed pair discards the entire draft.
  function apply(s, verb, form, c, w, n, opts = {}) {
    switch (verb) {
      case "Create":
        s.material = form;
        break;
      case "Shape":
        if (form === "Plane" && opts.scale) s.size = opts.scale;
        if (form === "Line" || form === "Ring") {
          s.layout = form;
          s.path = opts.path;
        } else s.base = form;
        break;
      case "Transform":
        if (form === "Grow" || form === "Shrink")
          s.size = THREE.MathUtils.clamp(
            s.size * (opts.scale ?? (form === "Grow" ? 1.4 : 1 / 1.4)) ** (opts.k ?? 1),
            0.25,
            3,
          );
        else if (form === "Freeze") s.frozen = true;
        else {
          s.solid = form === "Harden";
          s.frozen = false;
        }
        break;
      case "Divide":
        if (form === "Duplicate") {
          s.copies = n;
          break;
        }
        if (form === "Split") {
          if (s.copies * 2 > limit) return "Eight pieces maximum";
          s.copies *= 2;
          s.size *= Math.cbrt(0.5);
        } else {
          s.layout = "Scatter";
          s.path = null;
          s.copies = Math.max(2, s.copies);
        }
        break;
      case "Force":
        if (form === "Spin")
          s.spin = THREE.MathUtils.clamp(
            opts.spin != null ? opts.spin * (opts.k ?? 1) : (s.spin || 0) + (opts.k ?? 1),
            -6,
            6,
          );
        if (form === "Compress") s.compressed = opts.scale ?? 0.45;
        if (form === "Lift") s.lift += 1.2 * (opts.k ?? 1);
        // A kick. Its direction is worked out once the whole weave is known,
        // because it depends on what the creation is bound to (see kickOf).
        if (form === "Push" || form === "Pull")
          s.kick = { pull: form === "Pull", speed: (opts.speed ?? 3) * (opts.k ?? 1), dir: opts.dir || null };
        break;
      case "Bind":
        // Together merges; it is resolved once the weave is complete.
        if (form === "Together") {
          s.merge = true;
          break;
        }
        // Bind sets what the creation refers to: where it rests, what it
        // orbits, follows or springs back to, and where forces push from.
        s.anchor = form;
        s.body = null;
        if (form === "Target") {
          let body = w?.originBody || c.body;
          if (!body || body.dead || body.fixed) body = nearest(w?.group.position || c.point, null, 4);
          if (!body) return "No movable object nearby to bind to";
          s.body = body;
        }
        if (form === "Self") s.offset = camera.getWorldDirection(new V3()).multiplyScalar(2.25);
        break;
      case "Animate":
        s.motion = form;
        if (form === "Orbit") s.radius = opts.scale ?? 1;
        break;
      case "Influence":
        s.field = form;
        break;
      case "Break":
        if (form !== "Sever") return "Cast Shatter or Dispel on its own";
        s.anchor = null;
        s.body = null;
        s.motion = null;
        s.field = null;
        s.kick = null;
        s.velocity = null;
        s.spin = false;
        break;
      default:
        return "Cast Reveal on its own";
    }
    s.last = form;
  }

  // Free stone spheres belong to the same physics world as garden props.
  // Bind and Animate take over positioning. Platforms remain walkable solids.
  const looseStone = (s) =>
    s.material === "Stone" &&
    hard(s) &&
    s.shape === "Sphere" &&
    !s.anchor &&
    !s.motion &&
    !s.frozen;
  function dropStones(w, previous, prior) {
    const s = w.state;
    for (const [i, m] of w.surfaces.entries()) {
      // addBody expects an unparented world-space mesh. Keep the weave tag
      // for editing and leave the field and selection hub on the group.
      scene.attach(m);
      const h = w.dims.y / 2,
        r = w.dims.x / 2;
      const old = previous.length === s.copies ? previous[i] : null;
      if (old) {
        m.position.copy(old.mesh.position);
        m.quaternion.copy(old.mesh.quaternion);
        if (h > old.h) m.position.y += h - old.h;
      }
      const b = addBody(m, { kind: "orb", r, h, bounce: 0.18, contact: true });
      if (h !== r) {
        b.sy = h / r;
        fitCollider(b);
      }
      w.materials.push(...b.mats);
      w.stones.push(b);
      if (old) {
        b.vel.copy(old.vel);
        b.av.copy(old.av);
      }
      // A force is an impulse, not a velocity to reapply on every edit.
      if (s.velocity && s.velocity !== prior?.velocity) b.vel.copy(s.velocity);
      if (s.lift > (prior?.lift || 0)) b.vel.y = Math.sqrt(2 * 9.8 * (s.lift - (prior?.lift || 0)));
      if (s.spin !== prior?.spin) b.av.y = s.spin || 0;
    }
  }
  function teardown(w) {
    for (const b of w.stones) killBody(b);
    w.stones = [];
    for (const solid of w.solids) removeSolid(solid);
    w.solids = [];
    for (const m of w.hits) {
      const i = rayTargets.indexOf(m);
      if (i !== -1) rayTargets.splice(i, 1);
    }
    w.hits = [];
    for (const m of w.materials) m.dispose();
    w.materials = [];
    w.group.clear();
  }
  function remove(w) {
    teardown(w);
    scene.remove(w.group);
    live.splice(live.indexOf(w), 1);
  }
  function clear() {
    while (live.length) remove(live.at(-1));
  }
  function hit(w, m) {
    m.userData.weave = w;
    w.hits.push(m);
    rayTargets.push(m);
  }
  function add(parent, geometry, mat, x, y, z, a, b = a, c = a) {
    const m = new THREE.Mesh(geometry, mat);
    m.position.set(x, y, z);
    m.scale.set(a, b, c);
    parent.add(m);
    return m;
  }
  // Bake the sun inlay once so each extra slab only costs one trim draw.
  function sunInlay() {
    const face = new THREE.Group();
    add(face, ring, null, 0, 0, 0, 0.58, 0.58, 0.04);
    for (let k = 0; k < 8; k++) {
      const a = (k * tau) / 8;
      add(face, gem, null, 0.17 * Math.sin(a), 0.17 * Math.cos(a), 0.008, 0.067, 0.205, 0.024).rotation.z =
        -a;
    }
    for (const x of [-0.43, 0.43])
      for (const y of [-0.43, 0.43]) add(face, gem, null, x, y, 0, 0.09, 0.09, 0.12);
    const points = [],
      p = new V3();
    for (const child of face.children) {
      child.updateMatrix();
      const {
        index,
        attributes: { position },
      } = child.geometry;
      for (let i = 0; i < (index || position).count; i++) {
        p.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(child.matrix);
        points.push(p.x, p.y, p.z);
      }
    }
    return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  }
  const sun = sunInlay();
  function dimsOf(s) {
    const d =
      s.shape === "Plane"
        ? [1.85, 0.21, 1.85]
        : s.shape === "Wall"
          ? [2, 1.65, 0.24]
          : s.shape === "Line"
            ? [2, 0.16, 0.16]
            : s.shape === "Ring"
              ? [1.2, 1.2, 1.2]
              : s.material === "Light"
                ? [0.22, 0.22, 0.22]
                : [0.54, 0.54, 0.54];
    const v = new V3(...d).multiplyScalar(s.size);
    if (s.compressed) v.y *= s.compressed;
    return v;
  }
  function build(w) {
    teardown(w);
    const s = w.state,
      col = colour(s),
      solid = hard(s);
    const plane = s.shape === "Plane",
      wall = s.shape === "Wall",
      line = s.shape === "Line";
    w.dims = dimsOf(s);
    const mat = solid
      ? toon(col)
      : basic(col, { transparent: true, opacity: s.material === "Light" ? 0.95 : 0.73, depthWrite: false });
    if (solid && s.material === "Stone" && !s.frozen) mat.map = stoneMat.map;
    const trim = basic(s.frozen ? 0xe5ffff : 0xffe6a2);
    const seam = new THREE.LineBasicMaterial({ color: 0xffe9ad, transparent: true, opacity: 0.85 });
    const halo = glowMat(col, 0.34);
    const leaf = toon(0x4f9d67);
    const aura = basic(s.field === "Repel" ? 0xffaa70 : 0x9ceaff, {
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    });
    w.materials.push(mat, trim, seam, halo, leaf, aura);
    w.parts = [];
    w.surfaces = [];
    w.path = null;
    if (s.path && s.copies > 1) {
      const center = s.path.at(-1).clone().multiplyScalar(0.5);
      w.path = new THREE.CatmullRomCurve3(
        s.path.map((p) => p.clone().sub(center).multiplyScalar(4).applyAxisAngle(UP, -w.yaw)),
      ).getSpacedPoints(s.copies - 1);
    }
    const geom = plane || wall || line ? box : s.shape === "Ring" ? ring : ball;
    for (let i = 0; i < s.copies; i++) {
      const part = new THREE.Group();
      w.group.add(part);
      w.parts.push(part);
      const m = add(part, geom, mat, 0, 0, 0, 1);
      m.scale.copy(w.dims);
      hit(w, m);
      if (geom === box) {
        const border = new THREE.LineSegments(edges, seam);
        border.raycast = () => {};
        m.add(border);
        // Inlaid sun and brass corners on the top of a slab or the front of a wall.
        if (plane || wall) {
          const face = add(m, sun, trim, 0, 0, 0, 1);
          if (plane) {
            face.position.y = 0.505;
            face.rotation.x = -Math.PI / 2;
          } else face.position.z = 0.505;
        }
      } else if (geom === ball) {
        if (s.material === "Plant") {
          for (let k = 0; k < 5; k++) {
            const a = (k * tau) / 5;
            add(m, gem, leaf, 0.48 * Math.sin(a), 0.29, 0.48 * Math.cos(a), 0.42, 1, 0.42).rotation.set(
              0.9 * Math.cos(a),
              0,
              -0.9 * Math.sin(a),
            );
          }
        } else if (s.material === "Fire") {
          add(m, gem, mat, 0, 0.43, 0, 0.73, 1.65, 0.73).rotation.z = -0.2;
          add(m, gem, trim, 0, 0.1, 0.35, 0.42, 0.89, 0.45);
        } else if (s.material === "Light" || s.material === "Water") {
          add(m, ring, trim, 0, 0, 0, 1.25).rotation.x = 1;
        }
        if (!solid) {
          const glow = new THREE.Sprite(halo);
          glow.scale.setScalar(1.01 * s.size);
          glow.raycast = () => {};
          part.add(glow);
        }
      }
      if (solid && geom !== ring) w.surfaces.push(m);
    }
    // A hub marks the centre of a group; none when it would sit in your head.
    if ((s.copies > 1 || s.motion === "Orbit" || geom === ring) && !(s.anchor === "Self" && s.motion === "Orbit")) {
      const hub = add(w.group, gem, trim, 0, 0, 0, 0.16, 0.25, 0.16);
      hit(w, hub);
    }
    if (s.field) {
      w.aura = add(w.group, fieldRing, aura, 0, 0, 0, 5, 5, 0.28);
      w.aura.rotation.x = Math.PI / 2;
    } else w.aura = null;
  }

  const delta = new V3(),
    goal = new V3(),
    head = new V3();
  // A bound creation is held to its rest point by a tie. Thrown off, it slows
  // against a steady pull like a boomerang, then the tie reels it back in
  // without overshooting. Unbound, a kick sends it drifting until drag stops it.
  const TIE_PULL = 6,
    TIE_K = 1,
    TIE_W = 2.6,
    DRAG = 0.5;
  const tieAcc = new V3();
  function tie(w, dt) {
    const off = w.off,
      vel = w.vel;
    if (vel.dot(off) > 0)
      tieAcc
        .copy(off)
        .normalize()
        .multiplyScalar(-TIE_PULL)
        .addScaledVector(off, -TIE_K);
    else tieAcc.copy(off).multiplyScalar(-TIE_W * TIE_W).addScaledVector(vel, -2 * TIE_W);
    vel.addScaledVector(tieAcc, dt);
    off.addScaledVector(vel, dt);
  }
  // Where a creation rests, given what it is bound to. Orbit circles this point.
  function restPoint(w, out) {
    const s = w.state,
      d = w.dims;
    camera.getWorldPosition(head);
    if (s.anchor === "Self") {
      out.copy(head);
      if (s.motion === "Orbit") out.y -= 0.35;
      else if (s.shape === "Plane") out.y = w.floor + d.y * 0.5;
      else out.add(s.offset);
    } else if (s.body) {
      out.copy(s.body.mesh.position);
      if (s.motion !== "Orbit") out.addScaledVector(UP, s.body.r + d.y * 0.5 + 0.12);
    } else {
      out.copy(w.origin);
      if (s.anchor === "Ground") out.y = surfaceHeight(out.x, out.z) + d.y * 0.5;
    }
    return out;
  }
  const travels = (s) => s.motion === "Follow" || s.motion === "Seek";
  function animate(w, dt) {
    w.age += dt;
    const s = w.state,
      g = w.group,
      t = w.age,
      d = w.dims;
    camera.getWorldPosition(head);
    if (w.stones.length) {
      // Keep a moving field centered on the simulated copies.
      w.origin.set(0, 0, 0);
      for (const b of w.stones) w.origin.add(b.mesh.position);
      w.origin.divideScalar(w.stones.length);
      g.position.copy(w.origin);
      g.updateMatrixWorld(true);
      applyField(w, dt);
      return;
    }
    if (travels(s)) {
      // Follow and Seek move toward a goal at their own pace. Bind picks the
      // goal: Follow trails what it is bound to (you by default), and Seek
      // hunts the bound object or the object nearest its reference.
      let target = null;
      if (s.motion === "Seek")
        target =
          s.anchor === "Target" && s.body
            ? s.body
            : nearest(s.anchor === "Self" ? player.position : w.origin, s.body);
      if (target) goal.copy(target.mesh.position).addScaledVector(UP, target.r + 0.6);
      else if (s.anchor) restPoint(w, goal);
      else goal.copy(head).addScaledVector(camForwardFlat(), 2);
      w.origin.lerp(goal, 1 - Math.exp(-dt * 2));
      w.origin.addScaledVector(w.vel, dt);
      w.vel.multiplyScalar(Math.exp(-DRAG * dt));
      if (s.anchor === "Ground") w.origin.y = surfaceHeight(w.origin.x, w.origin.z) + d.y * 0.5;
      g.position.copy(w.origin);
    } else if (s.anchor || s.body) {
      restPoint(w, goal);
      tie(w, dt);
      g.position.copy(goal).add(w.off);
    } else {
      w.origin.addScaledVector(w.vel, dt);
      w.vel.multiplyScalar(Math.exp(-DRAG * dt));
      g.position.copy(w.origin);
    }
    w.height = THREE.MathUtils.lerp(w.height, s.lift, 1 - Math.exp(-dt * 1.9));
    g.position.y += w.height;
    if (s.motion === "Wander")
      g.position.add(delta.set(0.62 * Math.sin(t), 0.32 * Math.cos(t * 1.45), 0.49 * Math.sin(t * 0.78)));
    if (s.motion === "Repeat") g.position.y += 0.42 * (1 - Math.cos(t * 2));
    g.rotation.y = w.yaw + (s.spin ? t * s.spin : 0);
    const spacing = Math.max(d.x, d.z) + 0.22;
    // Bound to something, Orbit circles it level and wide enough to clear it;
    // unbound, the copies circle their own centre.
    const circling = s.motion === "Orbit" && (s.anchor || s.body);
    const radius = Math.max(
      (circling ? 1.3 : 0.86) * (s.radius || 1),
      circling ? Math.max(d.x, d.z) / 2 + 0.75 + (s.body ? s.body.r : 0) : 0,
      spacing / (2 * Math.sin(Math.PI / Math.max(2, s.copies))),
    );
    for (let i = 0; i < s.copies; i++) {
      const part = w.parts[i],
        p = part.position;
      const a = (tau * i) / s.copies + (s.motion === "Orbit" ? t * 0.85 : 0);
      part.rotation.y = 0;
      if (s.motion === "Orbit" || (s.layout === "Ring" && s.copies > 1)) {
        const tilt = circling || s.shape === "Plane" ? 0 : 0.96;
        p.set(
          radius * Math.cos(a),
          radius * Math.sin(a) * Math.sin(tilt),
          radius * Math.sin(a) * Math.cos(tilt),
        );
        // Walls and slabs in a level circle face outward, like a shield.
        if (!tilt) part.rotation.y = Math.PI / 2 - a;
      } else if (w.path) p.copy(w.path[i]);
      else if (s.layout === "Scatter")
        p.set(
          Math.cos(i * 2.4) * spacing * Math.sqrt(i),
          0.23 * Math.sin(i * 4),
          Math.sin(i * 2.4) * spacing * Math.sqrt(i),
        );
      else p.set((i - (s.copies - 1) / 2) * spacing, 0, 0);
    }
    if (w.aura) w.aura.scale.set(5.1 + 0.12 * Math.sin(t * 3), 5.1 + 0.12 * Math.sin(t * 3), 0.5);
    g.updateMatrixWorld(true);
    for (const solid of w.solids) {
      const m = solid.mesh.matrixWorld;
      if (!solid.lastPose?.equals(m)) {
        syncSolid(solid);
        (solid.lastPose ??= new THREE.Matrix4()).copy(m);
      }
    }
    applyField(w, dt);
  }
  function applyField(w, dt) {
    const s = w.state,
      g = w.group;
    if (!s.field || !dt) return;
    for (const b of bodies) {
      if (b.dead || b.fixed || b === tethered || b === s.body || b.mesh.userData.weave === w) continue;
      delta.subVectors(g.position, b.mesh.position);
      const dist = delta.length();
      if (dist > 2.5) continue;
      const k = dt * (1 - dist / 2.5);
      if (s.field === "Slow") b.vel.multiplyScalar(Math.exp(-5 * k));
      else if (s.field === "Accelerate") b.vel.multiplyScalar(Math.exp(2 * k)).clampLength(0, 12);
      else b.vel.addScaledVector(delta.normalize(), (s.field === "Attract" ? 22 : -22) * k);
    }
  }
  function update(dt) {
    for (let i = live.length - 1; i >= 0; i--) {
      const w = live[i];
      if (
        w.state.body?.dead ||
        w.stones.some((b) => b.dead || b.mesh.position.distanceToSquared(player.position) > 6400) ||
        w.group.position.distanceToSquared(player.position) > 6400
      )
        remove(w);
      else animate(w, dt);
    }
  }
  // A cast that does not build or edit a creation: Reveal, or Dispel and
  // Shatter on their own.
  const utility = (steps, verbs) =>
    verbs[0] === "Reveal" || (steps.length === 1 && (steps[0] === "Dispel" || steps[0] === "Shatter"));
  // Apply every pair to a draft without touching the world. The seal uses it
  // to preview the spell, and release uses it to cast.
  function compose(c, steps, verbs) {
    const w = c.weave;
    // No creation aimed at and nothing created: the weave changes the world.
    if (!w && !verbs.includes("Create")) return enchant.compose(c, steps, verbs);
    const tally = {},
      weak = [];
    let state = w?.state || newState();
    const history = w ? w.history.slice() : [];
    for (let i = 0; i < steps.length; i++) {
      if (steps[i] === "Undo") {
        if (!history.length) return { error: "No earlier edit" };
        state = history.pop();
        continue;
      }
      const next = { ...state };
      // Repeats of a form on one creation weaken (enchant.js).
      tally[steps[i]] = (tally[steps[i]] || 0) + 1;
      const k = wear.factor(wear.used(w, steps[i]) + tally[steps[i]] - 1);
      if (k < 1) weak.push(i);
      const err = apply(next, verbs[i], steps[i], c, w, cast.counts[i] || 2, { ...cast.params[i], k });
      if (err) return { error: err };
      history.push(state);
      state = next;
    }
    if (!state.material)
      return {
        error: w && steps.includes("Undo") ? "undo-remove" : "Start with Create or aim at a creation",
      };
    // Pairs that depend on the whole weave are settled last, so a cast reads
    // the same in any order.
    state = { ...state };
    const absorb = [];
    if (state.merge) {
      state.merge = false;
      if (state.copies > 1) {
        // Copies fuse into one piece with their combined volume.
        state.size = THREE.MathUtils.clamp(state.size * Math.cbrt(state.copies), 0.25, 3);
        state.copies = 1;
        state.layout = null;
        state.path = null;
      } else {
        const here = w?.group.position || c.point;
        const other = live
          .filter((o) => o !== w && o.group.position.distanceTo(here) < 3)
          .sort((a, b) => a.group.position.distanceTo(here) - b.group.position.distanceTo(here))[0];
        if (!other) return { error: "Nothing to merge · Duplicate it first, or cast near another creation" };
        const o = other.state;
        state.size = THREE.MathUtils.clamp(Math.cbrt(state.size ** 3 + o.size ** 3 * o.copies), 0.25, 3);
        absorb.push(other);
      }
    }
    if (state.kick && state.kick !== w?.state?.kick) state.velocity = kickOf(state, w, c);
    if (
      state.motion === "Seek" &&
      !(state.anchor === "Target" && state.body) &&
      !nearest(state.anchor === "Self" ? player.position : w?.group.position || c.point, state.body)
    )
      return { error: "No movable object to seek" };
    resolve(state);
    return { state, history, tally, weak, absorb };
  }
  // Push sends a creation away from what it is bound to, Pull draws it in:
  // toward you when unbound or bound to you, toward the object it is bound to,
  // or down to the ground. A flick sets the direction outright.
  function kickOf(s, w, c) {
    const k = s.kick,
      from = w ? w.group.position : c.point;
    let dir;
    if (k.dir) dir = k.dir.clone();
    else {
      if (s.anchor === "Target" && s.body) dir = s.body.mesh.position.clone().sub(from);
      else if (s.anchor === "Ground") dir = new V3(0, -1, 0);
      else dir = c.dir.clone().negate();
      if (!k.pull) dir.negate();
    }
    return dir.normalize().multiplyScalar(k.speed);
  }
  function release(c, hp, steps, verbs, hand) {
    let w = c.weave;
    const fail = (msg) => {
      showMsg(msg, "#ffe4ab");
      sndFizzle();
    };
    const first = steps[0];
    if (first === "Hidden" && steps.length === 1) return weave.release(c, hp, ["Glyphs"], verbs, hand);
    if (verbs[0] === "Reveal") {
      if (steps.length !== 1) return fail("Cast Reveal on its own");
      if (!w) {
        const b = propTarget(c);
        if (!b) return fail("Aim at a creation or an object");
        showReadout(b, 6);
        sndCast(verbs, c.point);
        return showMsg(b.kind, VC.Reveal, (b.ward ? "Warded · " : "") + describeProps(b));
      }
      const s = w.state;
      if (first === "Memory")
        showMsg(
          "Memory",
          VC.Reveal,
          [...w.history, s]
            .map((x) => x.last)
            .filter(Boolean)
            .slice(-5)
            .join(" › "),
        );
      else if (first === "Connections")
        showMsg(
          s.anchor || "Unbound",
          VC.Reveal,
          [s.body?.kind, s.motion, s.field].filter(Boolean).join(" · ") ||
            "No active links",
        );
      else showMsg(summary(s), VC.Reveal, (hard(s) ? "Hard" : "Soft") + " · " + s.size.toFixed(2) + "× size");
      return;
    }
    if (steps.length === 1 && (first === "Dispel" || first === "Shatter") && w) {
      if (first === "Shatter")
        for (const p of w.stones.length ? w.surfaces : w.parts)
          burst(p.getWorldPosition(new V3()), colour(w.state), 38, 3, 0.8, 1, 4);
      remove(w);
      sndCast(verbs, c.point);
      showMsg(first, VC.Break);
      return;
    }
    const draft = compose(c, steps, verbs);
    if (draft.error === "undo-remove") {
      remove(w);
      showMsg("Weave undone", VC.Break);
      return;
    }
    if (draft.error) return fail(draft.error);
    if (draft.world) return enchant.release(c, hp, draft, verbs, hand);
    let { state, history } = draft;
    // Bind › Together folds a nearby creation into this one.
    for (const o of draft.absorb || []) {
      burst(o.group.position, colour(o.state), 22, 1.1, 0.5, 0.5, 0.2);
      remove(o);
    }
    if (!w) {
      if (live.length >= maxLive) return fail("Ten creations · Dispel one first");
      const pos = c.point.clone();
      if (c.body) pos.copy(c.body.mesh.position).addScaledVector(UP, c.body.r + 0.5);
      else if (pos.distanceTo(c.origin) > 8) pos.copy(c.origin).addScaledVector(c.dir, 3);
      else pos.addScaledVector(c.normal, looseStone(state) ? 0.72 + 0.27 * state.size : 0.38);
      const forward = camForwardFlat();
      const group = new THREE.Group();
      group.position.copy(pos);
      scene.add(group);
      w = {
        group,
        origin: pos,
        originBody: c.body,
        age: 0,
        height: 0,
        floor: player.position.y,
        vel: new V3(),
        off: new V3(),
        yaw: Math.atan2(-forward.x, -forward.z),
        stones: [],
        solids: [],
        hits: [],
        materials: [],
      };
      live.push(w);
    }
    // Where it is now, so a change of binding moves it there smoothly.
    const was = w.group.position.clone().addScaledVector(UP, -w.height);
    const prior = w.state,
      previous = w.stones;
    if (previous.length) {
      w.origin.set(0, 0, 0);
      for (const b of previous) w.origin.add(b.mesh.position);
      w.origin.divideScalar(previous.length);
      if (!looseStone(state))
        state = {
          ...state,
          velocity: state.velocity === prior.velocity ? null : state.velocity,
          lift: Math.max(0, state.lift - prior.lift),
        };
    }
    if (looseStone(state)) {
      if (prior && !previous.length) w.origin.copy(w.group.position);
      w.height = 0;
    }
    w.state = state;
    w.history = history.slice(-32);
    for (const f in draft.tally) wear.spend(w, f, draft.tally[f]);
    build(w);
    const tied = (x) => !!(x && (x.anchor || x.body) && !travels(x));
    if (
      !looseStone(state) &&
      (prior?.anchor !== state.anchor || prior?.body !== state.body || travels(prior || {}) !== travels(state))
    ) {
      // Newly bound: it starts where it was and the tie draws it in.
      w.origin.copy(was);
      w.off.set(0, 0, 0);
      if (tied(state)) w.off.copy(was).sub(restPoint(w, new V3())).clampLength(0, 15);
    }
    if (state.velocity && state.velocity !== prior?.velocity && !looseStone(state)) w.vel.copy(state.velocity);
    if (
      state.shape === "Plane" &&
      !state.anchor &&
      !c.body &&
      !w.originBody &&
      w.height === 0 &&
      (!c.weave || w.origin.y - surfaceHeight(w.origin.x, w.origin.z) < 0.5)
    ) {
      w.origin.y = surfaceHeight(w.origin.x, w.origin.z) + w.dims.y * 0.5 + 0.06;
    }
    animate(w, 0);
    // Create colliders only once the finished arrangement is in place.
    // Otherwise Rapier sweeps each copy out from the caster on its first step.
    if (looseStone(state)) dropStones(w, previous, prior);
    else for (const m of w.surfaces) w.solids.push(addSolid(m, false, m.geometry === ball));
    sndCast(verbs.slice(-5), w.group.position);
    pulse(hand, 0.65, 45);
    burst(w.group.position, colour(state), 25, 1.3, 0.6, 0.5, 0.2);
    showMsg(summary(state), colour(state), "Aim at the creation to edit");
  }
  function drawBook(g) {
    g.fillStyle = "#15372f";
    g.fillRect(0, 0, 1024, 1384);
    g.strokeStyle = "#e5bd78";
    g.lineWidth = 3;
    g.strokeRect(22, 22, 980, 1340);
    g.textBaseline = "middle";
    g.textAlign = "left";
    function line(text, y, size = 32, color = "#fff3d3", x = 60, width = 910) {
      g.font = size + "px Georgia,serif";
      g.fillStyle = color;
      g.fillText(text, x, y, width);
    }
    line("Two rings  ·  Spell weaving", 92, 55, "#ffda84");
    line("Choose a verb and form. Release to cast or keep weaving.", 165);
    line("Aim at a creation to edit it. Hold Duplicate to count up.", 211);
    Object.keys(names).forEach((v, i) => {
      const y = 305 + i * 77;
      if (i === 4 || i === 8) {
        g.fillStyle = "#698474";
        g.fillRect(58, y - 39, 900, 2);
      }
      line(v, y, 39, colors[v] || VC[v], 60, 200);
      line(names[v].join("  ·  "), y, 33, "#fff3d3", 277, 685);
    });
    line("Try a rising platform", 1112, 42, "#ffda84");
    line("Create › Stone   +   Shape › Plane   +   Bind › Self", 1172);
    line("Look down and cast Force › Lift on your platform.", 1224);
    line("Reveal › Hidden at the sky calls the Moon Tide.", 1305, 30, "#ffe2a0");
    book.tex.needsUpdate = true;
  }
  return {
    verbs,
    forms,
    voice,
    compose,
    utility,
    dimsOf,
    colour,
    hard,
    summary,
    palette,
    colors,
    direction,
    counting,
    count,
    preview,
    adjust,
    release,
    drawBook,
    clear,
    update,
  };
})();
