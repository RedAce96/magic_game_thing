// The spell grammar (GRAMMAR, on unless the page is opened with ?classic): the ring's verb order is a sentence.
// The first verb is the head, what happens: the form picked under it (Push, Magnetize, Wall...) is the effect.
// A second verb is the delivery, how that effect reaches the world. Each verb keeps one meaning as a delivery,
// so every head + delivery pair is built from its parts rather than looked up in a table.
// Three verbs make an ultimate: spectacle that costs mana and that warded puzzle objects ignore.
// Plain casts reach REACH metres; a Force delivery throws a spell farther.

// ---------- vocabulary
const DELIVERY = {
  Force: { word: "thrown", tip: "fired as a bolt, past your reach" },
  Bind: { word: "linked", tip: "between two things" },
  Shape: { word: "spread", tip: "over an area" },
  Create: { word: "embodied", tip: "a charm you can carry" },
  Break: { word: "brief", tip: "stronger, for a moment" },
  Reveal: { word: "triggered", tip: "when something crosses it" },
};
const HEAD_WORD = {
  Force: "Motion",
  Bind: "Attach",
  Shape: "Form",
  Reveal: "Sense",
  Create: "Matter",
  Break: "Undo",
};
const REACH = 7;
const MOTION_HEADS = new Set(["Push", "Pull", "Lift", "Slam", "Hold", "Float"]);
const MAKE_HEADS = new Set(["Wall", "Pillar", "Spikes", "Crate", "Platform", "Orb"]);
function headKind(m) {
  if (m.prop) return "prop";
  if (MOTION_HEADS.has(m.name)) return "motion";
  return MAKE_HEADS.has(m.name) ? "make" : "other";
}
// Ultimates are looked up by their set of three verbs, in any order.
const ULTIMATES = {
  "Force+Shape+Create": SPELLS["Force+Shape+Create"],
  "Force+Bind+Shape": SPELLS["Force+Bind+Shape"],
  "Force+Shape+Break": { name: "Quake", mods: SPELLS["Force+Shape"].mods },
  "Force+Create+Break": { name: "Detonate", mods: SPELLS["Force+Break"].mods },
  "Force+Reveal+Create": { name: "Barrage", mods: SPELLS["Force+Create"].mods },
};
const MANA_MAX = 100,
  ULT_COST = 60,
  MANA_REGEN = 2.5;
let mana = MANA_MAX;

// ---------- wards: while an ultimate (or anything it set going) runs, warded bodies ignore it
let inUlt = 0;
function warded(b) {
  return inUlt > 0 && !!b.ward;
}
function wrapUlt(f) {
  const w = (dt) => {
    const arr = effects,
      n = arr.length;
    inUlt++;
    let r;
    try {
      r = f(dt);
    } finally {
      inUlt--;
    }
    wrapNew(arr, n);
    return r;
  };
  w.ult = true;
  return w;
}
// Effects an ultimate adds (after(), addFx) are wrapped too, so its delayed blasts honour wards.
function wrapNew(arr, n) {
  for (let i = n; i < arr.length; i++) if (!arr[i].ult) arr[i] = wrapUlt(arr[i]);
}
function runUltimate(fn, c) {
  const arr = effects,
    n = arr.length;
  inUlt++;
  let r;
  try {
    r = fn(c);
  } finally {
    inUlt--;
  }
  wrapNew(arr, n);
  return r;
}

// ---------- helpers
function subCtx(c, o) {
  return Object.assign(
    {
      origin: c.origin,
      dir: c.dir,
      ref: c.ref,
      body: null,
      creation: null,
      normal: UP.clone(),
      point: c.point,
    },
    o,
  );
}
function bodyCtx(c, b, o) {
  return subCtx(c, Object.assign({ body: b, point: b.mesh.position.clone() }, o));
}
function targetOf(c) {
  return c.body && !c.body.dead ? c.body : null;
}
function nearBodies(p, r, skip) {
  return bodies.filter(
    (b) => !b.dead && b !== skip && b.kind !== "debris" && b.mesh.position.distanceTo(p) < r,
  );
}
function neighbour(b, r = 5) {
  let best = null,
    bd = r;
  for (const o of nearBodies(b.mesh.position, r, b)) {
    const d = o.mesh.position.distanceTo(b.mesh.position);
    if (d < bd) {
      bd = d;
      best = o;
    }
  }
  return best;
}
function acrossDir(c) {
  const d = flatDir(c);
  return new V3(-d.z, 0, d.x);
}
function myFeet() {
  const me = camera.getWorldPosition(new V3());
  return new V3(me.x, groundAt(me.x, me.z, player.position.y + 0.5), me.z);
}
function reachOf(c) {
  const p = c.body ? c.body.mesh.position : c.point;
  return p.distanceTo(camera.getWorldPosition(new V3()));
}
const fail = (msg) => ({ fail: msg });

// ---------- Force: thrown
function thrown(head, c, col) {
  const from = c.origin.clone().addScaledVector(c.dir, 0.3);
  bolt(from, c.dir.clone().multiplyScalar(20), col, (p, b) => {
    const make = headKind(head) === "make";
    const cc = b && !make ? bodyCtx(c, b) : subCtx(c, { point: p });
    const note = head.fn(cc);
    if (note) showMsg(head.name, col, note);
  });
  return "Thrown";
}

// ---------- Bind: linked, between the target and its nearest neighbour (or you)
function linked(head, c, col) {
  const t = targetOf(c);
  if (head.name === "Wall" || head.name === "Pillar" || head.name === "Platform") return plank(head, c);
  if (head.name === "Crate" || head.name === "Orb") {
    const before = new Set(bodies);
    head.fn(subCtx(c, { point: c.point, normal: c.normal }));
    for (const b of bodies)
      if (!before.has(b)) {
        b.fixed = true;
        b.vel.set(0, 0, 0);
      }
    return "Anchored in the air";
  }
  if (head.name === "Pull" && !t) return grappleTo(c) || "Pulled yourself there";
  if (!t) return fail("Link what? Aim at an object");
  const n = neighbour(t);
  if (!n) {
    head.fn(c);
    return "Nothing nearby to link it to";
  }
  if (head.name === "Push") {
    const away = t.mesh.position.clone().sub(n.mesh.position).setY(0).normalize();
    head.fn(bodyCtx(c, t, { dir: away }));
    head.fn(bodyCtx(c, n, { dir: away.clone().negate() }));
  } else if (head.name === "Pull") {
    head.fn(bodyCtx(c, t, { origin: n.mesh.position.clone() }));
    head.fn(bodyCtx(c, n, { origin: t.mesh.position.clone() }));
  } else {
    head.fn(bodyCtx(c, t));
    head.fn(bodyCtx(c, n));
  }
  const until = clockT + 1.2;
  tetherFilament(
    () => t.mesh.position,
    () => n.mesh.position,
    () => clockT < until && !t.dead && !n.dead,
  );
  return `Linked with the ${n.kind}`;
}
// Shape + Bind: a ramp from where you aim to where you stand.
let lastPlankT = -99;
function plank(head, c) {
  const a = c.body ? c.body.mesh.position.clone() : c.point.clone();
  let b = myFeet();
  if (a.distanceTo(b) > 7.5) b = a.clone().add(b.sub(a).setLength(7.5));
  if (a.distanceTo(b) < 0.8) return fail("Too close: step back from where you aim");
  // The high end sits flush with what it leans on, so things slide onto it; the low end runs into the ground.
  const hi = a.y >= b.y ? a : b,
    lo = hi === a ? b : a;
  const w = head.name === "Pillar" ? 0.5 : head.name === "Platform" ? 1.8 : 1.2,
    L = a.distanceTo(b) + 0.3;
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.14, L), toon(0xb7ad9c));
  if (head.name === "Platform") conjure(m, 20);
  m.position.copy(hi).addScaledVector(lo.clone().sub(hi).normalize(), L / 2);
  m.lookAt(lo);
  m.translateY(-0.09);
  scene.add(shade(m));
  const s = addSolid(m, false);
  addCreation({ mesh: m, solid: s, life: 20 });
  lastPlankT = clockT;
  burst(a, VC.Shape, 24, 2);
  burst(b, VC.Bind, 24, 2);
  sndRise(a);
  return "A ramp from there to your feet";
}

// ---------- Shape: spread over an area
function spread(head, c, col) {
  const k = headKind(head),
    gp = groundPoint(c);
  if (k === "prop") return makePatch(head, c);
  if (k === "motion") {
    const hit = nearBodies(c.point, 3);
    for (const b of hit) head.fn(bodyCtx(c, b));
    wave(gp, col, 3);
    return hit.length ? `${hit.length} moved` : "Nothing in the area";
  }
  if (k === "make") {
    const x = acrossDir(c),
      d = flatDir(c),
      sq = [
        [-0.5, -0.5],
        [0.5, -0.5],
        [-0.5, 0.5],
        [0.5, 0.5],
      ];
    const offs = {
      Wall: [
        [-1.3, 0],
        [1.3, 0],
      ],
      Pillar: [
        [-1.3, 0],
        [0, 0],
        [1.3, 0],
      ],
      Crate: sq,
      Orb: sq,
      Platform: sq.map(([u, v]) => [u * 1.8, v * 1.8]),
      Spikes: [[0, 0]],
    }[head.name];
    for (const [u, v] of offs)
      head.fn(
        subCtx(c, { point: c.point.clone().addScaledVector(x, u).addScaledVector(d, v), normal: c.normal }),
      );
    return "Spread out";
  }
  if (head.name === "Shatter") {
    const hit = nearBodies(c.point, 2);
    hit.forEach(shatter);
    wave(gp, col, 2);
    return hit.length ? "" : "Nothing to break";
  }
  if (head.name === "Unmake") {
    let n = 0;
    for (const cr of [...creations])
      if (creationPos(cr).distanceTo(c.point) < 3.5) {
        removeCreation(cr);
        n++;
      }
    return n ? `${n} unmade` : "Nothing made nearby";
  }
  const n = revealNear(c.point, 6);
  wave(gp, col, 6);
  return n ? "Enchantments shown" : "Nothing enchanted nearby";
}
// A property spread over the ground: a patch that fits the flat surface it lands on. Friction and ice patches
// are thin solids with their own friction; the rest enchant whatever stands on them.
const patches = [];
const PATCH_W = 2.4,
  PATCH_L = 5,
  PATCH_LIFE = 20,
  PATCH_MAX = 2;
function makePatch(head, c) {
  const d = flatDir(c),
    x = acrossDir(c),
    ctr = c.body ? c.body.mesh.position.clone() : c.point.clone();
  const top = groundAt(ctr.x, ctr.z, ctr.y + 0.5);
  // stretch out from the centre while the ground stays level with it
  const reach = (dir, max) => {
    let s = 0;
    while (s + 0.25 <= max) {
      const px = ctr.x + dir.x * (s + 0.25),
        pz = ctr.z + dir.z * (s + 0.25);
      if (Math.abs(groundAt(px, pz, top + 0.5) - top) > 0.12) break;
      s += 0.25;
    }
    return s;
  };
  // a side cut short by an edge gives its length to the other side
  const back = d.clone().negate(),
    left = x.clone().negate();
  let bk = reach(back, PATCH_L / 2),
    f = reach(d, PATCH_L - bk);
  bk = reach(back, PATCH_L - f);
  let l = reach(left, PATCH_W / 2),
    r = reach(x, PATCH_W - l);
  l = reach(left, PATCH_W - r);
  const len = f + bk,
    wid = r + l;
  if (len < 0.5 || wid < 0.5) return fail("No level ground there to spread it on");
  const centre = new V3(ctr.x, top, ctr.z).addScaledVector(d, (f - bk) / 2).addScaledVector(x, (r - l) / 2);
  const col = PROP_COLOR[head.prop + head.level];
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(wid, 0.03, len),
    basic(col, { transparent: true, opacity: 0.55, depthWrite: false }),
  );
  m.rotation.y = Math.atan2(d.x, d.z);
  m.position.set(centre.x, top + 0.015, centre.z);
  scene.add(m);
  const slick = head.prop === "friction" ? head.level < 0 : head.prop === "heat" && head.level < 0;
  const solid = head.prop === "friction" || slick;
  let s = null;
  if (solid) {
    s = addSolid(m, false);
    s.col.setFriction(slick ? 0.01 : 1.6);
    s.col.setFrictionCombineRule(
      slick ? RAPIER.CoefficientCombineRule.Min : RAPIER.CoefficientCombineRule.Max,
    );
  }
  const p = {
    mesh: m,
    solid: s,
    prop: head.prop,
    level: head.level,
    slick,
    until: clockT + PATCH_LIFE,
    centre,
    d,
    x,
    len,
    wid,
    top,
    held: new Set(),
  };
  patches.push(p);
  if (patches.length > PATCH_MAX) removePatch(patches[0]);
  burst(centre, col, 50, 3, 0.8, 0.5);
  wave(centre, col, Math.max(len, wid) / 2);
  return `${PROPS[head.prop].names[head.level]} ground · ${PATCH_LIFE} s`;
}
function onPatch(p, pos) {
  tv1.subVectors(pos, p.centre);
  return (
    Math.abs(tv1.dot(p.d)) < p.len / 2 + 0.2 &&
    Math.abs(tv1.dot(p.x)) < p.wid / 2 + 0.2 &&
    pos.y > p.top - 0.3 &&
    pos.y < p.top + 2
  );
}
function removePatch(p) {
  const i = patches.indexOf(p);
  if (i < 0) return;
  patches.splice(i, 1);
  for (const b of p.held)
    if (b.props && b.props[p.prop] && b.props[p.prop].patch === p) delete b.props[p.prop];
  scene.remove(p.mesh);
  p.mesh.geometry.dispose();
  p.mesh.material.dispose();
  if (p.solid) removeSolid(p.solid);
}
function updatePatches() {
  for (const p of [...patches]) {
    if (clockT > p.until) {
      removePatch(p);
      continue;
    }
    p.mesh.material.opacity = p.until - clockT < 3 ? 0.3 + 0.25 * Math.sin(clockT * 14) : 0.55;
    for (const b of bodies) {
      if (b.dead || b.kind === "debris") continue;
      const on = onPatch(p, b.mesh.position);
      if (on && p.slick) b.patchSlickT = clockT;
      if (p.prop === "friction") continue;
      b.props = b.props || {};
      if (on && !b.props[p.prop]) {
        b.props[p.prop] = { body: b, prop: p.prop, level: p.level, until: p.until, patch: p };
        p.held.add(b);
      } else if (!on && p.held.has(b)) {
        if (b.props[p.prop] && b.props[p.prop].patch === p) delete b.props[p.prop];
        p.held.delete(b);
      }
    }
  }
}

// ---------- Create: embodied, as a charm (or a carryable version of what is made)
function embodied(head, c, col) {
  if (head.name === "Glyphs") return wisp(c);
  if (head.name === "Unmake" || head.name === "Pulse") return fail("That form cannot be held in a charm");
  const k = headKind(head);
  const at = (c.body ? c.body.mesh.position.clone() : c.point.clone().addScaledVector(c.normal, 0.3)).add(
    new V3(0, 0.6, 0),
  );
  if (k === "make") return embodyMake(head, at);
  const mat = toon(col);
  mat.emissive = new THREE.Color(col).multiplyScalar(0.35);
  const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.16, 1), mat);
  m.position.copy(at);
  const b = addBody(m, { h: 0.16, r: 0.17, kind: "charm", bounce: 0.3, life: 20, shape: "ball" });
  addCreation({ body: b });
  burst(at, col, 30, 2);
  if (k === "prop") {
    castProp(b, head.prop, head.level);
    showReadout(b, 3);
    return `${PROPS[head.prop].names[head.level]} charm · move it with Hold or Tether`;
  }
  b.charm = { head, cool: new Map() };
  return `${head.name} charm · it acts on whatever touches it`;
}
function embodyMake(head, at) {
  let m,
    o = { life: 20 };
  const stone = toon(0xb7ad9c);
  if (head.name === "Wall") {
    m = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.12, 0.5), stone);
    Object.assign(o, { h: 0.06, r: 0.5 });
  } else if (head.name === "Pillar") {
    m = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.4, 0.3), stone);
    Object.assign(o, { h: 0.7, r: 0.4 });
  } else if (head.name === "Platform") {
    m = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.14, 1.4), toon(0x9fd67a));
    Object.assign(o, { h: 0.07, r: 0.7 });
  } else if (head.name === "Crate") {
    m = makeCrate(0.9, 0x9fd67a);
    Object.assign(o, { h: 0.45, r: 0.55 });
  } else {
    m = makeOrb();
    Object.assign(o, { h: 0.18, r: 0.2, kind: "orb", bounce: 0.85 });
  }
  m.position.copy(at);
  const b = addBody(m, o);
  addCreation({ body: b });
  if (head.name === "Platform") b.float = 20;
  if (head.name === "Spikes") setSpikes(b, true);
  burst(at, VC.Create, 30, 2);
  return "Made to carry · move it with Hold or Tether";
}
function updateCharms() {
  for (const b of bodies) {
    if (b.dead || !b.charm) continue;
    const { head, cool } = b.charm,
      p = b.mesh.position;
    for (const o of bodies) {
      if (o === b || o.dead || o.kind === "debris") continue;
      const d = o.mesh.position.distanceTo(p),
        r = head.name === "Pull" ? 3 : b.r + o.r + 0.15;
      if (d > r || clockT < (cool.get(o) || 0)) continue;
      cool.set(o, clockT + 1.2);
      const dir = o.mesh.position.clone().sub(p).normalize();
      head.fn({
        origin: p.clone(),
        dir,
        ref: null,
        body: o,
        creation: null,
        normal: UP.clone(),
        point: o.mesh.position.clone(),
      });
      burst(p, VC[spellVerb(head)], 10, 1.5);
    }
  }
}
function spellVerb(head) {
  return VERBS.find((v) => SPELLS[v].mods.includes(head)) || "Create";
}

// ---------- Break: brief, stronger but over in a moment
function brief(head, c, col) {
  const k = headKind(head),
    t = targetOf(c);
  if (k === "prop") {
    const b = propTarget(c);
    if (!b) return "Nothing to enchant there";
    castProp(b, head.prop, head.level);
    const e = b.props && b.props[head.prop];
    if (e && e.level === head.level) {
      e.until = clockT + 3;
      e.mult = 3;
    }
    if (head.prop === "friction" && head.level > 0) {
      b.vel.set(0, 0, 0);
      b.av.set(0, 0, 0);
      b.stuck = 1;
    }
    if (head.prop === "heat" && head.level > 0 && WOODEN.has(b.kind)) b.heatT = IGNITE_AT;
    burst(b.mesh.position, PROP_COLOR[head.prop + head.level], 40, 3);
    showReadout(b, 3);
    return `${PROPS[head.prop].names[head.level]} for 3 s, three times as strong`;
  }
  if (k === "motion") {
    const snap = new Map(bodies.map((b) => [b, [b.vel.clone(), b.hold, b.float]]));
    const note = head.fn(c);
    for (const [b, [v0, h0, f0]] of snap) {
      if (b.dead) continue;
      if (!b.vel.equals(v0)) b.vel.sub(v0).multiplyScalar(2.5).add(v0);
      if (b.hold !== h0) b.hold = Math.min(b.hold, 1.5);
      if (b.float !== f0) b.float = Math.min(b.float, 1.5);
    }
    return note || "Hard and fast";
  }
  if (k === "make") return springMake(head, c, t);
  if (head.name === "Shatter" && t) {
    const p = t.mesh.position.clone();
    shatter(t);
    for (const b of nearBodies(p, 2.2)) shove(b, outward(b, p).multiplyScalar(6).setY(3));
    wave(new V3(p.x, groundAt(p.x, p.z, p.y), p.z), col, 2.2);
    return "Shattered outward";
  }
  return head.fn(c);
}
// Brief forms spring up fast and vanish: a springboard, a wall that slams up, a crate that pops.
function springMake(head, c, t) {
  const at = t ? t.mesh.position : c.point;
  const gp = new V3(at.x, groundAt(at.x, at.z, at.y + 0.3), at.z);
  if (head.name === "Platform" || head.name === "Pillar" || head.name === "Wall") {
    const [w, h, dd] = { Platform: [1.6, 0.25, 1.6], Pillar: [0.8, 1.4, 0.8], Wall: [2.4, 1.4, 0.4] }[
      head.name
    ];
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, dd), toon(0xb7ad9c));
    if (head.name === "Wall") {
      const d = flatDir(c);
      m.rotation.y = Math.atan2(d.x, d.z);
    }
    m.position.set(gp.x, gp.y - 0.05 - h / 2, gp.z);
    scene.add(shade(m));
    const s = addSolid(m, false);
    addCreation({ mesh: m, solid: s, life: 1.6 });
    const rise_ = head.name === "Platform" ? 1.05 : h;
    rise(m, m.position.y + rise_, 0.2, s);
    burst(gp, 0xd9a35b, 30, 3, 0.7, 1.5);
    sndRise(gp);
    return head.name === "Platform" ? "A springboard" : "Up and gone";
  }
  if (head.name === "Spikes") {
    if (!t) return fail("Spike what? Aim at an object");
    setSpikes(t, true);
    after(3, () => setSpikes(t, false));
    return "Spiked for 3 s";
  }
  const before = new Set(bodies);
  head.fn(subCtx(c, { point: c.point, normal: c.normal }));
  for (const b of bodies)
    if (!before.has(b)) {
      b.life = 2.6;
      after(2.5, () => {
        if (b.dead) return;
        const p = b.mesh.position.clone();
        for (const o of nearBodies(p, 2.2, b)) shove(o, outward(o, p).multiplyScalar(7).setY(3));
        burst(p, VC.Break, 40, 4);
        sndShatter(p);
        killBody(b);
      });
    }
  return "It will pop";
}

// ---------- Reveal: triggered, a rune that fires when something crosses it
const runes = [];
function triggered(head, c, col) {
  const at = c.body ? c.body.mesh.position : c.point;
  const gp = new V3(at.x, groundAt(at.x, at.z, at.y + 0.3), at.z);
  const m = new THREE.Mesh(
    new THREE.RingGeometry(0.42, 0.55, 6),
    basic(col, { transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.set(gp.x, gp.y + 0.03, gp.z);
  scene.add(m);
  runes.push({
    mesh: m,
    head,
    col,
    gp,
    until: clockT + 30,
    base: { origin: c.origin.clone(), dir: c.dir.clone(), ref: c.ref, point: gp.clone() },
    // whatever already stands on it doesn't set it off until it has moved away
    ignore: new Set(nearBodies(gp, 1)),
  });
  if (runes.length > 3) removeRune(runes[0]);
  return "Set · it fires when something crosses it";
}
function removeRune(r) {
  const i = runes.indexOf(r);
  if (i < 0) return;
  runes.splice(i, 1);
  scene.remove(r.mesh);
  r.mesh.geometry.dispose();
  r.mesh.material.dispose();
}
function updateRunes(dt) {
  for (const r of [...runes]) {
    if (clockT > r.until) {
      removeRune(r);
      continue;
    }
    r.mesh.rotation.z += dt;
    r.mesh.material.opacity = 0.55 + 0.3 * Math.sin(clockT * 5);
    for (const b of bodies) {
      if (b.dead || b.kind === "debris") continue;
      const p = b.mesh.position,
        flat = Math.hypot(p.x - r.gp.x, p.z - r.gp.z),
        dy = p.y - r.gp.y;
      if (r.ignore.has(b)) {
        if (flat > 1.2) r.ignore.delete(b);
        continue;
      }
      if (flat > 0.75 || dy < -0.5 || dy > 1.5) continue;
      const make = headKind(r.head) === "make";
      const cc = subCtx(r.base, make ? { point: r.gp.clone() } : { body: b, point: p.clone() });
      r.head.fn(cc);
      burst(r.gp, r.col, 30, 2.5);
      wave(r.gp, r.col, 1.2);
      removeRune(r);
      break;
    }
  }
}
const DELIVER = {
  Force: thrown,
  Bind: linked,
  Shape: spread,
  Create: embodied,
  Break: brief,
  Reveal: triggered,
};

// ---------- the ring and releasing a spell
function grammarMods(vs) {
  if (vs.length <= 2) return SPELLS[vs[0]];
  return ULTIMATES[comboKey(vs)] || null;
}
function grammarPath() {
  const vs = cast.verbs;
  if (!vs.length) return "";
  if (vs.length >= 3) {
    const u = ULTIMATES[comboKey(vs)];
    return `${vs.join(" + ")} · ${u ? "Ultimate: " + u.name : "no ultimate"}`;
  }
  let s = vs[0];
  if (vs[1]) s += ` › ${vs[1]} (${DELIVERY[vs[1]].word})`;
  if (cast.level === "verb") s += " › …";
  if (cast.level === "done") {
    const sp = grammarMods(vs);
    s += " · " + sp.mods[cast.modIdx].name;
  }
  return s;
}
function grammarFizzle(hp, why, sub) {
  burst(hp, 0x9aa0b5, 26, 2.2, 0.6, 1);
  burst(hp, 0xffd27a, 10, 3, 0.35);
  sndFizzle();
  pulse(cast.hand, 0.8, 120);
  showMsg(why, "#b8bdd6", sub);
}
function grammarRelease(c, hp) {
  const vs = cast.verbs,
    col = VC[vs[0]];
  const zone = zoneAt(camera.getWorldPosition(new V3())) || zoneAt(c.point);
  if (zone && zone.used >= zone.budget)
    return grammarFizzle(
      hp,
      "No casts left here",
      `${zone.name} resets in ${Math.ceil(ZONE_RESET - zone.spentT)} s`,
    );
  let name,
    note = "";
  if (vs.length >= 3) {
    const ult = ULTIMATES[comboKey(vs)];
    if (!ult) return grammarFizzle(hp, "Fizzle", "No ultimate is woven from those three");
    if (mana < ULT_COST)
      return grammarFizzle(hp, "Not enough mana", `${Math.floor(mana)} of ${ULT_COST} needed`);
    mana -= ULT_COST;
    const mod = ult.mods[(cast.modIdx ?? 0) % ult.mods.length];
    note = runUltimate(mod.fn, c) || "";
    name = `${ult.name} · ${mod.name}`;
    note = (note ? note + " · " : "") + `Mana ${Math.floor(mana)} of ${MANA_MAX}`;
  } else {
    const sp = SPELLS[vs[0]],
      head = sp.mods[(cast.modIdx ?? 0) % sp.mods.length],
      del = vs[1];
    const exempt =
      vs[0] === "Reveal" || del === "Force" || (head.name === "Pull" && del === "Bind" && !c.body);
    if (!exempt && reachOf(c) > REACH)
      return grammarFizzle(hp, "Out of reach", "Add Force to throw it farther");
    if (!del) {
      note = head.fn(c) || "";
      name = `${vs[0]} · ${head.name}`;
      playVerbVisual(vs[0], c);
    } else {
      note = DELIVER[del](head, c, col) || "";
      if (note.fail) return grammarFizzle(hp, "Fizzle", note.fail);
      name = `${head.name}, ${DELIVERY[del].word}`;
    }
  }
  if (zone) {
    zone.used++;
    zone.redraw();
    const left = zone.budget - zone.used;
    note = (note ? note + " · " : "") + (left ? `${left} cast${left > 1 ? "s" : ""} left` : "Last cast here");
  }
  const skyReveal =
    vs.length === 1 && vs[0] === "Reveal" && c.openSky && !raycaster.intersectObjects(skyBlockers).length;
  sndCast(vs, c.point);
  wakeGarden(c.point);
  if (skyReveal) tide.begin(c.dir);
  flash(c.point, col);
  glow(c.point, col, 1.6);
  glow(hp, col, 0.5, 0.25);
  pulse(cast.hand, 0.9, 60);
  burst(hp, col, 20, 1.5, 0.5);
  showMsg(name, col, skyReveal ? "The Moon Tide" : note);
}

// ---------- per frame, and resets
function updateGrammar(dt) {
  mana = Math.min(MANA_MAX, mana + MANA_REGEN * dt);
  updatePatches();
  updateRunes(dt);
  updateCharms();
  updateZones(dt);
  updateGrove(dt);
}
// Clear grammar effects, everywhere or only those inside one zone.
function clearGrammar(inside) {
  const keep = (p) => inside && !inside(p);
  for (const p of [...patches]) if (!keep(p.centre)) removePatch(p);
  for (const r of [...runes]) if (!keep(r.gp)) removeRune(r);
  if (inside) for (const cr of [...creations]) if (inside(creationPos(cr))) removeCreation(cr, true);
}
{
  const base = resetYard;
  resetYard = function () {
    base();
    clearGrammar();
    mana = MANA_MAX;
    for (const z of ZONES) resetZone(z);
  };
}
