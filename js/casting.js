// The rune rings: casting state, ring building, picking, aiming and releasing a spell.
// ---------- casting
const cast = {
  active: false,
  anchor: new V3(),
  verbs: [],
  level: "verb",
  modIdx: null,
  ring: null,
  lock: 0,
  hover: -1,
  lastEmit: new V3(),
};
const label = makeTextPlane(0.44, 0.1, 1024, 232);
scene.add(label.mesh);
label.mesh.visible = false;
let labelT = 0;
const laser = new THREE.Line(
  new THREE.BufferGeometry().setFromPoints([new V3(), new V3()]),
  new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 }),
);
laser.frustumCulled = false;
laser.visible = false;
scene.add(laser);
const reticle = new THREE.Mesh(
  new THREE.RingGeometry(0.1, 0.14, 32),
  basic(0xffffff, { transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthTest: false }),
);
reticle.renderOrder = 998;
reticle.visible = false;
scene.add(reticle);
const toast = $("toast");
let toastT = 0;
function showMsg(a, color, b = "") {
  const g = label.g;
  g.clearRect(0, 0, 1024, 232);
  g.fillStyle = "rgba(24,40,32,.88)";
  g.beginPath();
  g.roundRect ? g.roundRect(8, 8, 1008, 216, 40) : g.rect(8, 8, 1008, 216);
  g.fill();
  g.fillStyle = "#" + new THREE.Color(color).lerp(new THREE.Color(0xfff1c1), 0.4).getHexString();
  g.font = "700 64px system-ui,sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(a, 512, b ? 84 : 116, 980);
  if (b) {
    g.fillStyle = "#fff2cf";
    g.font = "400 44px system-ui,sans-serif";
    g.fillText(b, 512, 166, 980);
  }
  label.tex.needsUpdate = true;
  label.mesh.visible = renderer.xr.isPresenting;
  labelT = 2.6;
  toast.textContent = b ? a + " — " + b : a;
  toast.style.opacity = 1;
  toastT = 2.6;
}
function handPos(out) {
  return cast.hand === "mouse" ? mouseHand(out) : cast.hand.getWorldPosition(out);
}
// A combo takes the colour of its first verb in spell-table order, so it looks the same whatever order you pick in.
function curColor() {
  if (weaving && cast.verbs.length) return twin.colors[cast.verbs.at(-1)] || VC[cast.verbs.at(-1)];
  return cast.verbs.length ? VC[comboKey(cast.verbs).split("+")[0]] : "#ffffff";
}
function knownMods() {
  if (weaving) return activeWeave().forms[cast.verbs[cast.verbs.length - 1]];
  const k = comboKey(cast.verbs),
    sp = SPELLS[k];
  return sp && discovered.has(k) ? sp : null;
}
// Two-ring test (TWO_RINGS): where a slot sits, as a direction from the rings' centre in the face's frame
// (x right, y up, z toward the face). Both rings are upright; ring 1's right side swings away from the face,
// ring 2's swings toward it.
// The rings are squat: wider than they are tall. This returns a slot's place on a ring of radius 1.
function leanDir(deg, toward) {
  const a = THREE.MathUtils.degToRad(deg),
    side = Math.sin(a) * LEAN * RING2_WIDE;
  return new V3(side, Math.cos(a) * RING2_TALL, toward ? side : -side);
}
function nearestSlot(local) {
  let best = -1,
    bd = -2;
  cast.ring.userData.meshes.forEach((m, i) => {
    if (!m) return;
    const dot = local.dot(m.userData.dir);
    if (dot > bd) {
      bd = dot;
      best = i;
    }
  });
  return best;
}
const centerGeometry = new THREE.OctahedronGeometry(0.004);
function removeRing() {
  if (!cast.ring) return;
  scene.remove(cast.ring);
  cast.ring.userData.pips?.dispose();
  cast.ring.userData.links.geometry.dispose();
  cast.ring.traverse((o) => {
    if (o.material) o.material.dispose();
  });
  cast.ring = null;
}
function buildRing() {
  removeRing();
  const slots = new Array(6).fill(null);
  if (cast.level === "verb")
    (twinMode() ? twin.verbs : VERBS).forEach(
      (v, i) => (slots[i] = { label: v, off: !weaving && cast.verbs.includes(v) }),
    );
  else if (cast.level === "mod") {
    const sp = knownMods();
    if (sp) sp.mods.forEach((m, i) => (slots[MOD_SLOTS[i]] = { label: m.name }));
    else MOD_SLOTS.forEach((s) => (slots[s] = { label: "" }));
    if (!weaving && cast.verbs.length < 3) slots[3] = { label: "Chain" };
  }
  const grp = new THREE.Group();
  grp.userData.born = clockT;
  grp.userData.meshes = [];
  const center = new THREE.Mesh(
    centerGeometry,
    basic(curColor(), { transparent: true, depthTest: false, depthWrite: false }),
  );
  center.renderOrder = 999;
  grp.add(center);
  const two = TWO_RINGS && cast.level === "verb";
  if (TWO_RINGS) grp.scale.setScalar(RING2_SCALE);
  if (two && !twinMode()) for (const [, label] of RING2_SLOTS) slots.push({ label });
  slots.forEach((data, i) => {
    if (!data) {
      grp.userData.meshes.push(null);
      return;
    }
    const a = (i * Math.PI) / 3;
    const dir =
      two && twinMode()
        ? twin.direction(i, cast.hand === "mouse")
        : two
          ? leanDir(i < 6 ? i * 60 : RING2_SLOTS[i - 6][0], i >= 6)
          : new V3(Math.sin(a), Math.cos(a), 0);
    data.showName = weaving && (twinMode() || i < 6);
    if (twinMode()) {
      data.family = two ? data.label : cast.verbs.at(-1);
      data.tint = twin.colors[data.family] || VC[data.family];
    }
    const orb = spellOrb(data, dir, TWO_RINGS ? RING2_DISC : 1);
    grp.userData.meshes.push(orb);
    grp.add(orb);
  });
  grp.userData.links = connectOrbs(grp.userData.meshes, two);
  grp.add(grp.userData.links);
  grp.position.copy(cast.anchor);
  scene.add(grp);
  cast.ring = grp;
  if (twin.counting()) twin.preview();
}
function startCast(h) {
  releaseTether();
  Object.assign(cast, {
    active: true,
    hand: h,
    verbs: [],
    steps: [],
    counts: {},
    params: {},
    grip: null,
    sealed: false,
    gripWas: false,
    level: "verb",
    modIdx: null,
    lock: 0,
    hover: -1,
  });
  handPos(cast.anchor);
  cast.lastEmit.copy(cast.anchor);
  buildRing();
  sndOpen();
  pulse(h, 0.2, 15);
}
function pathText() {
  if (weaving) {
    const words = cast.steps.map((s, i) => (cast.counts[i] ? s + " ×" + cast.counts[i] : s)).slice(-4);
    if (cast.level === "mod") words.push(cast.verbs[cast.verbs.length - 1] + " …");
    return words.join(" › ");
  }
  let s = cast.verbs.join(" › ");
  if (cast.level === "verb" && cast.verbs.length) s += " › …";
  if (cast.level === "done") {
    const sp = knownMods();
    s += " · " + (sp ? sp.mods[cast.modIdx].name : "?");
  }
  return s;
}
function pick(slot, hp) {
  if (cast.level === "verb" && slot >= 6 && !twinMode()) {
    // a placeholder on the second ring: name it and stay on the verb rings so another can be tried
    sndPick(slot - 6, 2);
    pulse(cast.hand, 0.45, 25);
    burst(hp, RING2_COLOR, 16, 1.2, 0.4);
    cast.anchor.copy(hp);
    cast.lock = 0.3;
    showMsg("Second ring · " + RING2_SLOTS[slot - 6][1], RING2_COLOR, "No spell here yet");
    labelT = 99;
    return;
  }
  if (cast.level === "verb") {
    const v = (twinMode() ? twin.verbs : VERBS)[slot];
    if (!weaving && cast.verbs.includes(v)) return;
    cast.verbs.push(v);
    cast.level = "mod";
  } else if (cast.level === "mod") {
    if (!weaving && slot === 3 && cast.verbs.length < 3) {
      cast.level = "verb";
    } else {
      const mi = MOD_SLOTS.indexOf(slot);
      if (mi < 0) return;
      const sp = knownMods();
      if (sp && mi >= sp.mods.length) return;
      cast.modIdx = mi;
      if (weaving) {
        cast.steps.push(sp.mods[mi].name);
        if (twinMode() && cast.steps.at(-1) === "Duplicate") {
          cast.counts[cast.steps.length - 1] = 2;
          cast.countStart = clockT;
        }
        cast.level = !twinMode() && cast.steps.length === weave.maxSteps ? "done" : "verb";
      } else cast.level = "done";
    }
  } else return;
  sndPick(slot, Math.min(3, cast.verbs.length - 1));
  pulse(cast.hand, 0.45, 25);
  cast.anchor.copy(hp);
  cast.lock = weaving ? 0.17 : 0.1;
  buildRing();
  const hint =
    weaving && cast.level !== "mod"
      ? cast.level === "done"
        ? "Release to cast"
        : "Release or choose another verb"
      : "";
  showMsg(pathText(), curColor(), twin.counting() ? "Hold still to add copies" : hint);
  labelT = 99;
}
// ---------- the sealed cast (two-ring weave)
function canSeal() {
  return cast.level === "verb" && cast.steps.length > 0 && cast.steps.length === cast.verbs.length;
}
function seal() {
  cast.sealed = true;
  cast.grip = null;
  cast.tuneFirst = cast.tuning = null;
  removeRing();
  sndPick(3, 2);
  pulse(cast.hand, 0.55, 40);
}
function unseal(hp) {
  cast.sealed = false;
  cast.grip = null;
  sealCircle.hide();
  cast.anchor.copy(hp);
  cast.lock = 0.17;
  buildRing();
  pulse(cast.hand, 0.3, 25);
  showMsg(pathText(), curColor(), "Choose another verb, or release to cast");
  labelT = 99;
}
function updateSealed(hp, dt) {
  const src = aimSource(),
    c = makeCtx(src);
  // Report a tuned value only once the hand has actually changed it.
  let tuning = twin.adjust(hp, dt);
  if (tuning && cast.tuneFirst == null) cast.tuneFirst = tuning;
  if (tuning === cast.tuneFirst) tuning = null;
  const tool =
    cast.verbs[0] === "Reveal" ||
    (c.weave && cast.steps.length === 1 && ["Dispel", "Shatter"].includes(cast.steps[0]));
  const draft = tool ? {} : twin.compose(c, cast.steps, cast.verbs);
  if (draft.error === "undo-remove") draft.error = null;
  const changed = sealCircle.show(draft, cast.steps, cast.verbs);
  const dir = cast.hand === "mouse" ? src.dir : ctrlRay(cast.hand).dir;
  sealCircle.update(hp, dir);
  if (changed || (tuning && tuning !== cast.tuning)) {
    cast.tuning = tuning;
    const s = draft.state;
    const n = draft.targets?.length;
    const head = draft.error
      ? "Fizzles: " + draft.error
      : draft.world
        ? draft.actions.map((a) => a.form).join(" · ") +
          " · " +
          (n ? n + (n === 1 ? " object" : " objects") : "the ground")
        : s
          ? twin.summary(s)
          : pathText();
    const weak = draft.world ? draft.actions.some((a) => a.k < 1) : draft.weak?.length;
    showMsg(
      tuning || head,
      draft.error ? "#d9a0a0" : s ? twin.colour(s) : curColor(),
      draft.error
        ? "Open the grip to fix it"
        : (weak ? "Weakened by repeats · " : "") +
            "Release the trigger to cast · open the grip to keep weaving",
    );
    labelT = 99;
  }
  label.mesh.position.copy(hp).add(new V3(0, 0.26, 0));
  const g = laser.geometry.attributes.position;
  g.setXYZ(0, src.pos.x, src.pos.y, src.pos.z);
  g.setXYZ(1, c.point.x, c.point.y, c.point.z);
  g.needsUpdate = true;
  laser.material.color.set(curColor());
  laser.visible = true;
  reticle.position.copy(c.point).addScaledVector(c.normal, 0.02);
  reticle.lookAt(c.point.clone().add(c.normal));
  reticle.material.color.set(curColor());
  reticle.visible = true;
}
function updateCast(dt) {
  const hp = handPos(new V3());
  if (cast.lock > 0) {
    cast.lock -= dt;
    cast.anchor.copy(hp);
  }
  if (twinMode()) {
    // The grip seals the weave into a circle (on desktop, hold G).
    const grip =
      cast.hand === "mouse" ? keys.has("g") : !!cast.hand.userData.src?.gamepad?.buttons[1]?.pressed;
    if (grip && !cast.gripWas && canSeal()) seal();
    else if (!grip && cast.sealed) unseal(hp);
    cast.gripWas = grip;
  }
  if (cast.sealed) return updateSealed(hp, dt);
  if (twin.counting()) twin.count();
  const r = cast.ring;
  r.position.copy(cast.anchor);
  r.quaternion.copy(camera.getWorldQuaternion(tq));
  const local = hp
    .clone()
    .sub(cast.anchor)
    .applyQuaternion(r.quaternion.clone().invert())
    .divideScalar(r.scale.x);
  let d = Math.hypot(local.x, local.y);
  let a = Math.atan2(local.x, local.y);
  if (a < 0) a += Math.PI * 2;
  let slot = Math.round(a / (Math.PI / 3)) % 6;
  if (TWO_RINGS && cast.level === "verb") {
    // with two crossed rings the hand's depth counts too: take whichever slot it is heading for
    d = local.length();
    slot = nearestSlot(local);
  }
  const vis = alwaysRings ? 1 : THREE.MathUtils.clamp((clockT - r.userData.born - RING_DELAY) / 0.12, 0, 1);
  const hover = d > 0.015 ? slot : -1;
  r.userData.meshes.forEach((m, i) => {
    if (m) m.userData.animate(clockT, vis, i === hover ? 1 : 0);
  });
  r.userData.links.userData.update(vis, hover);
  if (d > SELECT_R && cast.lock <= 0 && cast.level !== "done") pick(slot, hp);
  if (hp.distanceTo(cast.lastEmit) > 0.012) {
    burst(hp, curColor(), 2, 0.08, 0.7, 0, 0.15);
    cast.lastEmit.copy(hp);
  }
  label.mesh.position.copy(hp).add(new V3(0, weaving ? 0.22 : 0.13, 0));
  if (cast.verbs.length) {
    const src = aimSource();
    const c = makeCtx(src);
    const g = laser.geometry.attributes.position;
    g.setXYZ(0, src.pos.x, src.pos.y, src.pos.z);
    g.setXYZ(1, c.point.x, c.point.y, c.point.z);
    g.needsUpdate = true;
    laser.material.color.set(curColor());
    laser.visible = true;
    reticle.position.copy(c.point).addScaledVector(c.normal, 0.02);
    reticle.lookAt(c.point.clone().add(c.normal));
    reticle.material.color.set(curColor());
    reticle.visible = true;
  }
}
// A sealed cast aims with the casting hand; otherwise the other hand aims.
function aimSource() {
  if (cast.hand === "mouse" || !renderer.xr.isPresenting) return camRay();
  if (cast.sealed) return ctrlRay(cast.hand);
  const o = controllers.find((c) => c !== cast.hand && c.userData.connected);
  return ctrlRay(o || cast.hand);
}
const raycaster = new THREE.Raycaster();
function makeCtx(src) {
  raycaster.set(src.pos, src.dir);
  raycaster.far = 70;
  const hits = raycaster.intersectObjects(rayTargets, true);
  const c = {
    origin: src.pos,
    dir: src.dir,
    ref: src.ref,
    body: null,
    creation: null,
    normal: new V3(0, 1, 0),
    point: null,
  };
  for (const h of hits) {
    let o = h.object,
      skip = false;
    while (o) {
      if (o.userData.weave) {
        c.weave = o.userData.weave;
        break;
      }
      if (o.userData.body) {
        if (o.userData.body === tethered) skip = true;
        else c.body = o.userData.body;
        break;
      }
      if (o.userData.creation) {
        c.creation = o.userData.creation;
        break;
      }
      o = o.parent;
    }
    if (skip) {
      c.body = null;
      continue;
    }
    c.point = h.point.clone();
    if (h.face) c.normal = h.face.normal.clone().transformDirection(h.object.matrixWorld);
    break;
  }
  // Record the miss before assigning the fallback point used by spell effects.
  c.openSky = !c.point && src.dir.y > 0.1;
  if (!c.point) {
    c.point = src.pos.clone().addScaledVector(src.dir, 14);
    if (src.dir.y < -0.01) {
      const t = -src.pos.y / src.dir.y;
      if (t > 0 && t < 70) c.point = src.pos.clone().addScaledVector(src.dir, t);
    }
  }
  return c;
}
function cancelCast() {
  cast.active = false;
  cast.sealed = false;
  sealCircle.hide();
  removeRing();
  laser.visible = reticle.visible = label.mesh.visible = false;
  toast.style.opacity = 0;
  toastT = 0;
}
function endCast() {
  if (!cast.active) return;
  cast.active = false;
  removeRing();
  laser.visible = false;
  reticle.visible = false;
  labelT = 2.6;
  if (!cast.verbs.length) {
    label.mesh.visible = false;
    return;
  }
  const c = makeCtx(aimSource());
  const hp = handPos(new V3());
  cast.sealed = false;
  sealCircle.hide();
  if (weaving) {
    if (cast.steps.length !== cast.verbs.length) {
      showMsg("Choose a form for each verb", curColor(), "Incomplete weave cancelled");
      return;
    }
    return activeWeave().release(c, hp, cast.steps, cast.verbs, cast.hand);
  }
  const k = comboKey(cast.verbs),
    sp = SPELLS[k];
  if (!sp) {
    burst(hp, 0x9aa0b5, 26, 2.2, 0.6, 1);
    burst(hp, 0xffd27a, 10, 3, 0.35);
    sndFizzle();
    pulse(cast.hand, 0.8, 120);
    showMsg("Fizzle", "#b8bdd6", FIZZLE[k] || "The runes slip apart.");
    return;
  }
  const mod = sp.mods[(cast.modIdx ?? 0) % sp.mods.length];
  const skyReveal = k === "Reveal" && c.openSky && !raycaster.intersectObjects(skyBlockers).length;
  const note = mod.fn(c) || "";
  if (cast.verbs.length === 1) playVerbVisual(cast.verbs[cast.verbs.length - 1], c);
  sndCast(cast.verbs, c.point);
  wakeGarden(c.point);
  if (skyReveal) tide.begin(c.dir);
  flash(c.point, curColor());
  glow(c.point, curColor(), 1.6);
  glow(hp, curColor(), 0.5, 0.25);
  const isNew = !discovered.has(k);
  if (isNew) {
    discovered.add(k);
    saveFound();
    drawBook();
    sndNew();
  }
  pulse(cast.hand, 0.9, 60);
  burst(hp, curColor(), 20, 1.5, 0.5);
  showMsg(
    sp.name + " · " + mod.name,
    curColor(),
    skyReveal ? "The Moon Tide" : isNew ? "New spell discovered!" + (note ? " " + note : "") : note,
  );
}
