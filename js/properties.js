// Property states: spells change an object's physical properties (friction, polarity, heat)
// rather than firing one-off effects, and the physics in bodies.js reads them.
// The player keeps at most PROP_BUDGET changes going; casting another releases the oldest.
// Opposite casts on one object cancel back to normal. See the design doc for the full plan.
// ---------- property states
const PROP_LIFE = 20,
  PROP_BUDGET = 3;
const PROPS = {
  friction: { label: "Friction", names: { "-1": "Slick", 0: "Normal", 1: "Sticky" } },
  polarity: { label: "Polarity", names: { "-1": "Repel", 0: "None", 1: "Attract" } },
  heat: { label: "Heat", names: { "-1": "Frozen", 0: "Normal", 1: "Hot" } },
};
const PROP_COLOR = {
  "friction-1": "#cfefff",
  friction1: "#a8dc4a",
  "polarity-1": "#ff7a45",
  polarity1: "#c77dff",
  "heat-1": "#8fd3ff",
  heat1: "#ff9a3d",
};
const FIRE = "#ff6a1f";
const WOODEN = new Set(["crate", "barrel", "dummy", "chest"]);
const BURN_TIME = 6, // seconds a burning object lasts before it falls apart
  IGNITE_AT = 2, // seconds of heat before wood catches
  MELT_TIME = 3; // seconds next to fire before ice melts
let propEffects = []; // every active change, oldest first: { body, prop, level, until }

function propLevel(b, prop) {
  const e = b.props && b.props[prop];
  return e ? e.level : 0;
}
// Frozen objects are slick unless something set their friction directly.
function frictionLevel(b) {
  const f = propLevel(b, "friction");
  return f || (propLevel(b, "heat") === -1 ? -1 : 0);
}
// A brief enchantment (grammar.js) is stronger while it lasts.
function strength(b) {
  const e = b.props && b.props.polarity;
  return (e && e.mult) || 1;
}
function isBrittle(b) {
  return propLevel(b, "heat") === -1;
}
// Collider friction and how it combines with what it touches, read by updateBodies:
// slick objects take the lower of the two (so they also slide down slopes), sticky ones the higher.
function frictionCoef(b) {
  const f = frictionLevel(b),
    R = RAPIER.CoefficientCombineRule;
  if (f < 0) return [0.01, R.Min];
  if (f > 0) return [1.5, R.Max];
  return [b.kind === "orb" ? 0.3 : 0.7, R.Average];
}
// Sticky objects that hit a wall stay stuck to it until shoved.
function propsHitWall(b) {
  if (frictionLevel(b) !== 1) return;
  b.stuck = 1;
  b.vel.set(0, 0, 0);
  b.av.set(0, 0, 0);
}

function dropEffect(e, quiet) {
  const i = propEffects.indexOf(e);
  if (i >= 0) propEffects.splice(i, 1);
  const b = e.body;
  if (b.props && b.props[e.prop] === e) delete b.props[e.prop];
  if (!quiet && !b.dead) burst(b.mesh.position, PROP_COLOR[e.prop + e.level], 14, 1.2, 0.5);
}
function clearProps(b) {
  for (const e of [...propEffects]) if (e.body === b) dropEffect(e, true);
  b.props = {};
  b.burn = 0;
  b.heatT = 0;
  b.meltT = 0;
  b.stuck = 0;
  if (b.polFx) b.polFx.visible = false;
  if (b.readout) b.readout.mesh.visible = false;
  if (b.tinted) {
    for (const m of b.mats) if (m.emissive) m.emissive.setRGB(0, 0, 0);
    b.tinted = false;
  }
}
function castProp(b, prop, level) {
  b.props = b.props || {};
  const names = PROPS[prop].names,
    cur = b.props[prop];
  if (prop === "heat" && level < 0 && b.burn > 0) {
    // Putting a fire out leaves the object frozen; nearby fire must melt the ice before it can catch again.
    b.burn = 0;
    b.heatT = 0;
    if (cur) dropEffect(cur, true);
    burst(b.mesh.position, 0xdff4ff, 30, 2, 0.8, 1);
    return "Fire put out · " + castProp(b, prop, level);
  }
  if (cur && cur.level === -level) {
    dropEffect(cur);
    return `${PROPS[prop].label} back to ${names[0]}`;
  }
  if (cur) {
    cur.until = clockT + PROP_LIFE;
    return `${names[level]} renewed`;
  }
  const e = { body: b, prop, level, until: clockT + PROP_LIFE };
  b.props[prop] = e;
  propEffects.push(e);
  let note = names[level];
  if (propEffects.length > PROP_BUDGET) {
    const old = propEffects[0];
    dropEffect(old);
    note += ` · oldest released (${PROPS[old.prop].names[old.level]})`;
  }
  note += ` · ${propEffects.length}/${PROP_BUDGET} held`;
  if (
    prop === "polarity" &&
    level > 0 &&
    !bodies.some((o) => o !== b && !o.dead && propLevel(o, "polarity") > 0)
  )
    note += " · magnetize another to pull them together";
  return note;
}
// The object a property spell lands on: the one aimed at, or the nearest close to the aim point.
function propTarget(c) {
  if (c.body && !c.body.dead) return c.body;
  let best = null,
    bd = 1.5;
  for (const b of bodies)
    if (!b.dead && b.kind !== "debris") {
      const d = b.mesh.position.distanceTo(c.point);
      if (d < bd) {
        bd = d;
        best = b;
      }
    }
  return best;
}
function propMod(name, prop, level) {
  return {
    name,
    prop,
    level,
    fn: (c) => {
      const b = propTarget(c),
        col = PROP_COLOR[prop + level];
      if (!b) {
        burst(c.point, col, 16, 1.5);
        return "Nothing to enchant there";
      }
      burst(b.mesh.position, col, 30, 2);
      const note = castProp(b, prop, level);
      showReadout(b, 4);
      return note;
    },
  };
}

// ---------- property spells: added as extra forms on the existing verbs
SPELLS.Bind.mods.push(propMod("Grip", "friction", 1), propMod("Magnetize", "polarity", 1));
SPELLS.Break.mods.push(propMod("Slick", "friction", -1), propMod("Freeze", "heat", -1));
SPELLS.Force.mods.push(propMod("Repel", "polarity", -1));
SPELLS.Create.mods.push(propMod("Heat", "heat", 1));
SPELLS.Reveal.mods.push({
  name: "Read",
  fn: (c) => {
    const b = propTarget(c);
    const n = revealNear(c.point, 10);
    burst(c.point, VC.Reveal, 30, 2, 0.8, 0.5, 0.2);
    if (b) {
      showReadout(b, 6);
      return describeProps(b);
    }
    return n ? "Enchantments shown" : "No enchantments nearby";
  },
});
{
  const pulse = SPELLS.Reveal.mods.find((m) => m.name === "Pulse");
  if (pulse) {
    const pulseFn = pulse.fn;
    pulse.fn = (c) => {
      const r = pulseFn(c);
      revealNear(camera.getWorldPosition(new V3()), 15);
      return r;
    };
  }
}

// ---------- readouts (what Reveal shows)
function describeProps(b) {
  const parts = [];
  for (const prop in PROPS) {
    const e = b.props && b.props[prop];
    if (e) parts.push(`${PROPS[prop].names[e.level]} ${Math.ceil(e.until - clockT)}s`);
  }
  if (b.burn > 0) parts.unshift("Burning");
  else if (b.heatT > 0.3) parts.unshift("Warming");
  return parts.length ? parts.join(" · ") : "No enchantments";
}
function showReadout(b, secs) {
  if (!b.readout) {
    b.readout = makeTextPlane(0.62, 0.2, 620, 200);
    scene.add(b.readout.mesh);
    b.readout.drawn = 0;
  }
  b.readout.t = secs;
  b.readout.drawn = 0;
  b.readout.mesh.visible = true;
}
function revealNear(p, r) {
  let n = 0;
  for (const b of bodies)
    if (!b.dead && b.kind !== "debris" && b.mesh.position.distanceTo(p) < r) {
      const has = (b.props && Object.keys(b.props).length) || b.burn > 0;
      if (has) {
        n++;
        showReadout(b, 6);
      }
    }
  return n;
}
function drawReadout(b) {
  const ro = b.readout,
    g = ro.g;
  g.clearRect(0, 0, 620, 200);
  g.fillStyle = "rgba(14,18,36,.78)";
  g.beginPath();
  g.roundRect ? g.roundRect(4, 4, 612, 192, 28) : g.rect(4, 4, 612, 192);
  g.fill();
  const lines = [];
  if (b.burn > 0) lines.push([`Burning ${Math.ceil(BURN_TIME - b.burn)}s`, FIRE]);
  else if (b.heatT > 0.3) lines.push(["Warming", PROP_COLOR.heat1]);
  for (const prop in PROPS) {
    const e = b.props && b.props[prop];
    if (e)
      lines.push([
        `${PROPS[prop].label}: ${PROPS[prop].names[e.level]}  ${Math.ceil(e.until - clockT)}s`,
        PROP_COLOR[prop + e.level],
      ]);
  }
  if (!lines.length) lines.push(["No enchantments", "#c9cde0"]);
  g.textAlign = "center";
  g.textBaseline = "middle";
  const top = 100 - ((lines.length - 1) * 50) / 2;
  lines.slice(0, 3).forEach(([s, col], i) => {
    g.fillStyle = col;
    g.font = "600 40px system-ui,sans-serif";
    g.fillText(s, 310, top + i * 50, 580);
  });
  ro.tex.needsUpdate = true;
}

// ---------- per-frame update: expiry, magnetism, heat and fire, visuals
let propTick = 0;
const propCol = new THREE.Color(),
  propTmp = new THREE.Color();
function updateProps(dt) {
  for (const e of [...propEffects]) if (e.body.dead || clockT > e.until) dropEffect(e);

  // Magnetism: attract-charged objects pull toward each other; repel-charged ones push everything away.
  const free = (b) => !b.dead && !b.fixed && !(b.hold > 0) && !(b.tether > 0) && !(b.wellT > 0);
  const charged = bodies.filter((b) => !b.dead && propLevel(b, "polarity") !== 0);
  for (const a of charged) {
    const pa = a.mesh.position;
    if (propLevel(a, "polarity") > 0) {
      for (const o of charged) {
        if (o === a || propLevel(o, "polarity") <= 0 || !free(a)) continue;
        tv1.subVectors(o.mesh.position, pa);
        const d = tv1.length();
        if (d > 9 || d < 1e-3) continue;
        const touching = d < a.r + o.r + 0.08;
        if (touching) a.vel.multiplyScalar(Math.exp(-dt * 8));
        // the lighter object does most of the moving; drawnT lets it glide (bodies.js)
        else {
          a.drawnT = clockT;
          a.vel.addScaledVector(
            tv1.divideScalar(d),
            14 * (1 - d / 9) * dt * Math.min(1, massOf(o) / massOf(a)) * Math.max(strength(a), strength(o)),
          );
        }
      }
    } else {
      for (const o of bodies) {
        if (o === a || !free(o) || o.kind === "debris") continue;
        tv1.subVectors(o.mesh.position, pa);
        tv1.y = 0;
        const d = tv1.length();
        if (d > 3.5 || d < 1e-3) continue;
        const k = ((1 - d / 3.5) * dt) / massOf(o);
        o.vel.addScaledVector(tv1.divideScalar(d), 18 * k * strength(a));
        o.vel.y += 3 * k;
        o.stuck = 0;
      }
    }
  }

  // Heat and fire, a few times a second: hot wood catches, fire spreads to touching wood and melts ice.
  propTick += dt;
  if (propTick >= 0.25) {
    const step = propTick;
    propTick = 0;
    for (const b of bodies) {
      if (b.dead) continue;
      const hot = propLevel(b, "heat") > 0;
      if (b.burn > 0) {
        b.burn += step;
        for (const o of bodies) {
          if (o === b || o.dead) continue;
          const d = o.mesh.position.distanceTo(b.mesh.position);
          if (d > b.r + o.r + 0.5) continue;
          if (isBrittle(o)) {
            o.meltT = (o.meltT || 0) + step;
            if (o.meltT >= MELT_TIME) {
              o.meltT = 0;
              dropEffect(o.props.heat);
            }
          } else if (WOODEN.has(o.kind) && !(o.burn > 0)) o.heatT = (o.heatT || 0) + step * 2;
        }
        if (b.burn >= BURN_TIME) {
          b.burn = 0;
          shatter(b);
          continue;
        }
      } else if (hot && WOODEN.has(b.kind)) b.heatT = (b.heatT || 0) + step;
      else if (b.heatT > 0) b.heatT = Math.max(0, b.heatT - step * 0.4);
      if (!(b.burn > 0) && b.heatT >= IGNITE_AT && WOODEN.has(b.kind)) {
        b.burn = 0.01;
        b.heatT = 0;
        sndHit(b.mesh.position);
        burst(b.mesh.position, FIRE, 40, 3, 0.7, 2, -0.2);
      }
    }
  }

  // Visuals: an emissive tint per state, particles, and a pulsing field ring for polarity.
  for (const b of bodies) {
    if (b.dead) continue;
    const p = b.mesh.position,
      fr = frictionLevel(b),
      po = propLevel(b, "polarity"),
      he = propLevel(b, "heat"),
      burning = b.burn > 0;
    const any = fr || po || he || burning || b.heatT > 0.3;
    if (any && b.flash <= 0) {
      propCol.setRGB(0, 0, 0);
      let n = 0;
      const add = (hex, k = 1) => {
        propCol.add(propTmp.set(hex).multiplyScalar(k));
        n += k;
      };
      if (burning) add(FIRE, 2 + Math.sin(clockT * 23) * 0.6);
      if (he) add(PROP_COLOR["heat" + he]);
      else if (b.heatT > 0.3) add(PROP_COLOR.heat1, b.heatT / IGNITE_AT);
      if (propLevel(b, "friction")) add(PROP_COLOR["friction" + fr]);
      if (po) add(PROP_COLOR["polarity" + po], 0.6);
      const k = (0.32 + 0.1 * Math.sin(clockT * 4)) / Math.max(1, n);
      for (const m of b.mats) if (m.emissive) m.emissive.setRGB(propCol.r * k, propCol.g * k, propCol.b * k);
      b.tinted = true;
    } else if (!any && b.tinted && b.flash <= 0) {
      for (const m of b.mats) if (m.emissive) m.emissive.setRGB(0, 0, 0);
      b.tinted = false;
    }
    if (any && Math.random() < dt * 14) {
      tv2.set(rand(-1, 1), rand(-0.6, 1), rand(-1, 1)).multiplyScalar(b.r);
      const at = tv2.add(p);
      if (burning) burst(at, Math.random() < 0.5 ? FIRE : 0xffd27a, 3, 0.5, 0.6, 2.2, -0.3);
      else if (he > 0) burst(at, PROP_COLOR.heat1, 1, 0.2, 0.6, 1.2, -0.2);
      else if (he < 0) burst(at, 0xeef9ff, 1, 0.15, 0.9, 0, 0.15);
      if (fr < 0 && !(he < 0)) burst(at, 0xffffff, 1, 0.05, 0.35, 0, 0);
      if (propLevel(b, "friction") > 0)
        burst(
          new V3(p.x + rand(-0.5, 0.5) * b.r, p.y - b.h * 0.8, p.z + rand(-0.5, 0.5) * b.r),
          PROP_COLOR.friction1,
          1,
          0.05,
          0.6,
          0,
          1.2,
        );
    }
    if (po && !b.polFx) {
      b.polFx = new THREE.Mesh(
        new THREE.TorusGeometry(1, 0.025, 6, 40),
        basic(0xffffff, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
      );
      b.polFx.rotation.x = Math.PI / 2;
      scene.add(b.polFx);
    }
    if (b.polFx) {
      b.polFx.visible = !!po;
      if (po) {
        // attract rings shrink inward, repel rings spread outward
        const ph = (clockT * 0.9) % 1,
          s = po > 0 ? b.r * (2.6 - 1.4 * ph) : b.r * (1.2 + 3 * ph);
        b.polFx.position.set(p.x, p.y + b.h + 0.08, p.z);
        b.polFx.scale.setScalar(s);
        b.polFx.material.color.set(PROP_COLOR["polarity" + po]);
        b.polFx.material.opacity = po > 0 ? 0.2 + 0.7 * ph : 0.9 * (1 - ph);
      }
    }
    const ro = b.readout;
    if (ro && ro.mesh.visible) {
      ro.t -= dt;
      if (ro.t <= 0) ro.mesh.visible = false;
      else {
        ro.drawn -= dt;
        if (ro.drawn <= 0) {
          drawReadout(b);
          ro.drawn = 0.25;
        }
        ro.mesh.position.set(p.x, p.y + b.h + 0.35, p.z);
        ro.mesh.quaternion.copy(camera.getWorldQuaternion(tq));
        // keep the readout legible from across the yard
        const far = ro.mesh.position.distanceTo(camera.getWorldPosition(tv2));
        ro.mesh.scale.setScalar(THREE.MathUtils.clamp(far / 2.5, 1, 4));
        ro.mesh.position.y += 0.1 * ro.mesh.scale.x;
      }
    }
  }
  for (const b of bodies) if (b.dead && b.readout && b.readout.mesh.visible) b.readout.mesh.visible = false;
}
