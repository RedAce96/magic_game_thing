// World weaving and repeat decay for the two-ring weave.
//
// A weave with no Create step, cast without aiming at a creation, changes the
// world instead of making something. Aim at an object and the weave lands on
// it; aim at open ground and Bind picks an area: Ground is a small area at the
// cursor, Self the area around you. Either way Bind is the reference that
// Push drives away from and Pull draws toward, as it is for creations.
// Objects with `ward` set ignore it.
//
// Repeat decay: the same form on the same thing works at full strength twice,
// then at half, a quarter and so on. Each use wears off over WEAR_RECOVER
// seconds, so normal play never notices but casting Lift twenty times does
// little more than casting it three times.
const WEAR_RECOVER = 12,
  GROUND_R = 2,
  SELF_R = 2.5;
const wear = (() => {
  const marks = new WeakMap(); // body or creation -> { form: { n, t } }
  const spots = []; // areas: { form, pos, n, t }
  const decays = new Set([
    "Lift",
    "Grow",
    "Shrink",
    "Push",
    "Pull",
    "Spin",
    "Compress",
    "Harden",
    "Soften",
    "Accelerate",
    "Slow",
  ]);
  const left = (r) => (r ? Math.max(0, r.n - (clockT - r.t) / WEAR_RECOVER) : 0);
  const factor = (i) => (i < 2 ? 1 : 0.5 ** (i - 1));
  function record(key, form) {
    if (key && typeof key === "object" && !key.isVector3) {
      let m = marks.get(key);
      if (!m) marks.set(key, (m = {}));
      return m[form] || (m[form] = { n: 0, t: clockT });
    }
    // An area: share a record with any earlier cast of this form close by.
    for (let i = spots.length - 1; i >= 0; i--) if (!left(spots[i])) spots.splice(i, 1);
    let r = spots.find((s) => s.form === form && s.pos.distanceTo(key) < GROUND_R);
    if (!r) spots.push((r = { form, pos: key.clone(), n: 0, t: clockT }));
    return r;
  }
  return {
    decays,
    // Uses already worn into this thing, recovered for elapsed time.
    used: (key, form) => (decays.has(form) && key ? left(record(key, form)) : 0),
    factor: (uses) => factor(Math.floor(uses + 1e-6)),
    // Commit `count` uses after a cast.
    spend(key, form, count = 1) {
      if (!decays.has(form) || !key) return;
      const r = record(key, form);
      r.n = left(r) + count;
      r.t = clockT;
    },
  };
})();

const enchant = (() => {
  const unsupported = {
    Create: "",
    Divide: "Divide needs a creation · aim at one or start with Create",
    Animate: "Animate needs a creation · aim at one or start with Create",
  };
  const scopeOf = (steps, verbs) => {
    let scope = "Target";
    steps.forEach((f, i) => {
      if (verbs[i] === "Bind" && f !== "Together") scope = f;
    });
    return scope;
  };
  const centreOf = (scope, c) =>
    scope === "Self" ? player.position.clone() : scope === "Ground" ? groundPoint(c) : c.point.clone();
  // An object hit directly is always the target; Bind then only sets the reference.
  const struck = (c) => c.body && !c.body.dead && c.body.kind !== "debris";
  function targetsOf(scope, c) {
    if (struck(c)) return [c.body];
    if (scope === "Target") {
      const b = propTarget(c);
      return b ? [b] : [];
    }
    const p = centreOf(scope, c),
      r = scope === "Self" ? SELF_R : GROUND_R,
      out = [];
    area(p, r, (b) => {
      if (b.kind !== "debris") out.push(b);
    });
    return out;
  }
  // Work out a world weave without changing anything. The seal previews this.
  function compose(c, steps, verbs) {
    const scope = scopeOf(steps, verbs);
    const actions = [];
    for (let i = 0; i < steps.length; i++) {
      const verb = verbs[i],
        form = steps[i];
      if (verb in unsupported)
        return { error: unsupported[verb] || "Start with Create or aim at a creation" };
      if (verb === "Bind") continue;
      if (verb === "Break" && form !== "Shatter" && form !== "Dispel")
        return { error: form + " works on creations" };
      actions.push({ verb, form, i });
    }
    if (!actions.length) return { error: "Add something to do · Bind only chooses where it lands" };
    const all = targetsOf(scope, c),
      targets = all.filter((b) => !b.ward),
      warded = all.length - targets.length;
    const single = scope === "Target" || struck(c);
    const freezesGround = !single && actions.some((a) => a.form === "Freeze");
    if (!targets.length && !freezesGround)
      return {
        error: warded
          ? "A ward turns the spell aside"
          : scope === "Target"
            ? "Aim at an object, or Bind to Ground or Self"
            : "Nothing in range",
      };
    // Strength of each decaying action on the first target, for the preview.
    const key = targets[0] || centreOf(scope, c);
    const tally = {};
    for (const a of actions) {
      tally[a.form] = (tally[a.form] || 0) + 1;
      a.k = wear.factor(wear.used(key, a.form) + tally[a.form] - 1);
    }
    return { world: true, scope, single, targets, actions, warded, centre: centreOf(scope, c), freezesGround };
  }

  // ---------- applying actions to one body
  function resize(b, sx, sy) {
    sx = THREE.MathUtils.clamp(sx, 0.3, 3);
    sy = THREE.MathUtils.clamp(sy, 0.2, 3);
    const x0 = b.sx,
      y0 = b.sy,
      id = ++b.morph;
    let t = 0;
    b.flash = 0.3;
    addFx((dt) => {
      if (b.dead || b.morph !== id) return false;
      t += dt;
      const k = Math.min(1, t / 0.3),
        e = 1 - (1 - k) ** 3;
      b.sx = x0 + (sx - x0) * e;
      b.sy = y0 + (sy - y0) * e;
      b.r = b.r0 * b.sx;
      b.h = b.h0 * b.sy;
      bodyScale(b);
      return k < 1;
    });
  }
  function setMass(b, m) {
    if (!("mass0" in b)) b.mass0 = b.mass || 1;
    b.mass = THREE.MathUtils.clamp(m, 0.25, 12);
  }
  function act(b, a, ctx) {
    const { form } = a,
      k = a.k,
      p = b.mesh.position,
      opts = cast.params[a.i] || {};
    // The reference is you for Target, otherwise the Bind point. A flick wins.
    const fromYou = ctx.scope === "Target";
    const away = () => {
      if (opts.dir) return opts.dir.clone();
      if (fromYou) return ctx.dir.clone();
      const v = p.clone().sub(ctx.centre);
      // Straight above or below the reference (Ground on a single object): up.
      if (v.x * v.x + v.z * v.z < 0.04) return UP.clone();
      return v.setY(0).normalize().setY(0.25).normalize();
    };
    const toward = () => {
      if (opts.dir) return opts.dir.clone();
      const r = fromYou ? player.position : ctx.centre;
      const v = r.clone().setY(p.y).sub(p);
      if (v.lengthSq() < 0.04) return UP.clone().negate();
      return v.normalize().setY(0.15).normalize();
    };
    switch (form) {
      case "Push":
      case "Pull":
        if (b.fixed) return;
        shove(b, (form === "Push" ? away() : toward()).multiplyScalar((opts.speed ?? 6) * k));
        return;
      case "Lift":
        if (b.fixed) return;
        shove(b, new V3(0, 6 * k, 0));
        return;
      case "Spin":
        if (b.fixed) return;
        b.av.y += (opts.spin ?? 3) * 2 * k;
        b.flash = 0.3;
        return;
      case "Compress":
        resize(b, b.sx, b.sy * 0.6 ** k);
        return;
      case "Grow":
      case "Shrink": {
        const m = (opts.scale ?? 1.35) ** ((form === "Grow" ? 1 : -1) * k);
        resize(b, b.sx * m, b.sy * m);
        return;
      }
      case "Harden":
      case "Soften":
        setMass(b, (b.mass || 1) * 2 ** ((form === "Harden" ? 1 : -1) * k));
        b.flash = 0.3;
        return;
      case "Freeze":
        castProp(b, "heat", -1);
        return;
      case "Attract":
      case "Repel":
        castProp(b, "polarity", form === "Attract" ? 1 : -1);
        return;
      case "Slow":
        b.vel.multiplyScalar(1 - 0.85 * k);
        b.av.multiplyScalar(1 - 0.85 * k);
        b.flash = 0.3;
        return;
      case "Accelerate":
        b.vel.multiplyScalar(1 + 1.5 * k).clampLength(0, 14);
        b.flash = 0.3;
        return;
      case "Plane":
        reshape(b, "slab");
        return;
      case "Wall":
      case "Line":
        reshape(b, "beam");
        return;
      case "Sphere":
      case "Ring":
        reshape(b, null);
        return;
      case "Shatter":
        shatter(b);
        return;
      case "Dispel":
        clearProps(b);
        reshape(b, null);
        if ("mass0" in b) {
          b.mass = b.mass0;
          delete b.mass0;
        }
        return;
    }
  }
  // A frozen patch of ground for Freeze on Ground or Self: slick ice for 20 s.
  const ice = basic(0xbff4ff, { transparent: true, opacity: 0.55, depthWrite: false });
  function icePatch(p, r) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.06, 28), ice);
    m.position.set(p.x, p.y + 0.01, p.z);
    scene.add(m);
    const s = addSolid(m, false);
    s.col.setFriction(0.01);
    s.col.setFrictionCombineRule(RAPIER.CoefficientCombineRule.Min);
    burst(p, 0xdff8ff, 40, 2.4, 0.9, 0.4);
    after(20, () => {
      removeSolid(s);
      scene.remove(m);
      m.geometry.dispose();
    });
  }
  function release(c, hp, plan, verbs, hand) {
    const ctx = { scope: plan.scope, centre: plan.centre, dir: c.dir };
    for (const b of plan.targets) {
      const tally = {};
      for (const a of plan.actions) {
        tally[a.form] = (tally[a.form] || 0) + 1;
        const k = wear.factor(wear.used(b, a.form) + tally[a.form] - 1);
        act(b, { ...a, k }, ctx);
        if (b.dead) break;
      }
      for (const f in tally) wear.spend(b, f, tally[f]);
      if (!b.dead) {
        burst(b.mesh.position, curColor(), 18, 1.3, 0.5);
        showReadout(b, 3);
      }
    }
    if (plan.freezesGround) icePatch(plan.centre, plan.scope === "Self" ? 1.8 : 1.4);
    if (!plan.single) wave(plan.centre.clone().setY(plan.centre.y + 0.05), curColor(), 2, 0.6);
    wakeGarden(c.point);
    sndCast(verbs, c.point);
    pulse(hand, 0.65, 45);
    const weak = plan.actions.filter((a) => a.k < 1);
    const n = plan.targets.length;
    showMsg(
      plan.actions.map((a) => a.form).join(" · ") + " · " + plan.scope,
      curColor(),
      (n ? n + (n === 1 ? " object" : " objects") : "The ground") +
        (plan.warded ? " · " + plan.warded + " warded" : "") +
        (weak.length ? " · weakened by repeats" : ""),
    );
  }
  return { compose, release };
})();
