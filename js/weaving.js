// Optional casting mode. A form edits one property of a living spell.
// Both a held chain and a later cast on the same spell use applyStep.
let weaving = false;
const weave = (() => {
  const maxSteps = 4,
    limit = 6;
  const forms = Object.fromEntries(
    Object.entries({
      Force: ["Pull", "Push", "Lift", "Send"],
      Bind: ["Self", "Target", "Free"],
      Shape: ["Sphere", "Circle", "Point"],
      Reveal: ["Inspect", "Glyphs"],
      Create: ["Light", "Duplicate"],
      Break: ["Undo", "Dispel"],
    }).map(([verb, names]) => [verb, { mods: names.map((name) => ({ name })) }]),
  );
  const live = [];
  const colours = { Light: 0xffcb51, Pull: 0x6ed8df, Push: 0xff9554, Lift: 0xb5ed80 };
  const labelOf = (s) =>
    [s.effect, s.shape, s.anchor, s.copies > 1 ? "×" + s.copies : "", s.travel ? "Moving" : ""]
      .filter(Boolean)
      .join(" · ");
  function applyStep(s, form, c, originBody) {
    switch (form) {
      case "Light":
      case "Push":
      case "Pull":
      case "Lift":
        s.effect = form;
        break;
      case "Circle":
      case "Point":
      case "Sphere":
        s.shape = form;
        if (form === "Circle") s.normal = c.dir.clone().negate();
        break;
      case "Duplicate": {
        if (s.copies === 6) return "Already at six copies";
        s.copies = 6;
        break;
      }
      case "Send":
        s.travel = c.dir.clone().multiplyScalar(2.6);
        s.anchor = "Free";
        s.body = null;
        break;
      case "Free":
      case "Self":
      case "Target": {
        if (form === "Target" && (!originBody || originBody.dead || originBody.fixed))
          return "Aim at a movable prop first";
        s.anchor = form;
        if (form === "Self") s.offset = camera.getWorldDirection(new V3()).multiplyScalar(2.55);
        s.body = form === "Target" ? originBody : null;
        s.travel = null;
        break;
      }
    }
  }

  // All six copies share a single targetable family. The bright seeds, their
  // orbits and the wind particles use the same centres as the force simulation.
  const seedGeo = new THREE.IcosahedronGeometry(0.096, 1);
  const hitGeo = new THREE.SphereGeometry(0.23, 10, 8);
  const hitMat = basic(0xffffff, { visible: false });
  const ringGeo = new THREE.TorusGeometry(1, 0.009, 4, 80);
  const tau = 2 * Math.PI;
  function makeSpell(pos, originBody) {
    const group = new THREE.Group();
    group.position.copy(pos);
    scene.add(group);
    const core = new THREE.InstancedMesh(seedGeo, basic(0xfff2bd), 6);
    const line = new THREE.InstancedMesh(
      ringGeo,
      basic(0xffce72, { transparent: true, opacity: 0.78, depthWrite: false }),
      4,
    );
    const dustGeo = new THREE.BufferGeometry();
    const dustPos = new THREE.BufferAttribute(new Float32Array(260 * 3), 3);
    dustGeo.setAttribute("position", dustPos);
    const dust = new THREE.Points(
      dustGeo,
      new THREE.PointsMaterial({
        map: dotTex,
        size: 0.054,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      }),
    );
    for (const m of [core, line, dust]) {
      m.frustumCulled = false;
      group.add(m);
    }
    const spell = { group, originBody, core, line, dust, dustPos, history: [], targets: [] };
    const halo = glowMat(0xffca50, 0.8);
    // The seventh hit area stays at the hub while the six seeds orbit.
    for (let i = 0; i < 7; i++) {
      const target = new THREE.Mesh(hitGeo, hitMat);
      target.userData.weave = spell;
      const light = new THREE.Sprite(halo);
      light.scale.setScalar(i === 6 ? 0.49 : 0.73);
      light.raycast = () => {};
      if (i === 6) {
        const hub = new THREE.Mesh(seedGeo, core.material);
        hub.scale.setScalar(0.5);
        target.add(hub);
      }
      target.add(light);
      group.add(target);
      spell.targets.push(target);
    }
    spell.halo = halo;
    live.push(spell);
    return spell;
  }
  function remove(spell) {
    live.splice(live.indexOf(spell), 1);
    scene.remove(spell.group);
    for (const target of spell.targets) {
      const i = rayTargets.indexOf(target);
      if (i >= 0) rayTargets.splice(i, 1);
    }
    spell.core.dispose();
    spell.line.dispose();
    for (const m of [spell.core, spell.line, spell.dust]) m.material.dispose();
    spell.halo.dispose();
    spell.dust.geometry.dispose();
  }
  function clear() {
    while (live.length) remove(live[live.length - 1]);
  }
  const obj = new THREE.Object3D(),
    delta = new V3();
  function animate(spell, dt) {
    const { group, state: s, targets, core, line, dustPos } = spell;
    if (s.anchor === "Self") {
      camera.getWorldPosition(group.position);
      group.position.add(s.offset);
    } else if (s.body) {
      group.position.copy(s.body.mesh.position);
      group.position.y += s.body.r + 0.49;
    } else if (s.travel) {
      group.position.addScaledVector(s.travel, dt);
    }
    const sphere = s.shape === "Sphere",
      circle = s.shape === "Circle";
    if (circle) group.quaternion.setFromUnitVectors(UP, s.normal);
    else group.quaternion.identity();
    const radius = sphere ? 1.23 : circle ? 0.94 : 0.38;
    const t = clockT;
    core.count = s.copies;
    for (let i = 0; i < s.copies; i++) {
      const p = targets[i].position;
      const a = t * 0.43 + (tau * i) / s.copies;
      if (s.copies === 1) p.set(0, 0, 0);
      else
        p.set(
          radius * Math.cos(a),
          sphere ? radius * 0.71 * Math.sin(2 * a) : 0.09 * Math.sin(a * 2),
          radius * Math.sin(a),
        );
      obj.position.copy(p);
      obj.rotation.set(t * 0.78, a, t * 0.51);
      obj.scale.setScalar(1 + 0.11 * Math.sin(t * 3 + i));
      obj.updateMatrix();
      core.setMatrixAt(i, obj.matrix);
    }
    core.instanceMatrix.needsUpdate = true;
    line.count = sphere ? 3 : circle ? 1 : 2;
    for (let j = 0; j < line.count; j++) {
      obj.position.set(0, 0, 0);
      obj.rotation.set(Math.PI / 2 + (circle ? 0 : 0.91 * j), t * 0.41 + j * 1.8, 0, "YXZ");
      obj.scale.setScalar(radius);
      obj.updateMatrix();
      line.setMatrixAt(j, obj.matrix);
    }
    line.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < dustPos.count; i++) {
      const p = targets[i % s.copies].position;
      const f = (i * 0.618034 + t * 0.45) % 1,
        a = i * 2.4 + t * 0.8;
      const reach = s.effect === "Pull" ? 1 - f : s.effect === "Push" ? f : 0.66 + 0.21 * Math.sin(t + i);
      const r = reach * radius * (s.copies > 1 ? 0.33 : 1.05);
      const y =
        s.effect === "Lift" ? (f - 0.5) * 1.8 : sphere ? r * Math.sin(i * 7) : 0.11 * Math.sin(i * 5 + t);
      dustPos.setXYZ(i, p.x + r * Math.cos(a), p.y + y, p.z + r * Math.sin(a));
    }
    dustPos.needsUpdate = true;
    group.updateMatrixWorld(true);
    if (!dt || s.effect === "Light") return;
    // Bound objects carry their fields without accelerating themselves.
    for (const body of bodies) {
      if (body.dead || body.fixed || body === s.body || body === tethered) continue;
      for (let i = 0; i < s.copies; i++) {
        delta.setFromMatrixPosition(targets[i].matrixWorld).sub(body.mesh.position);
        const d = delta.length(),
          range = sphere ? 3 : circle ? 2.3 : 1.25;
        if (d >= range || (circle && Math.abs(delta.dot(s.normal)) > 1)) continue;
        const strength = (dt * (1 - d / range)) / s.copies;
        if (s.effect === "Lift") body.vel.y += 26 * strength;
        else body.vel.addScaledVector(delta.normalize(), (s.effect === "Pull" ? 19 : -19) * strength);
      }
    }
  }
  function update(dt) {
    for (let i = live.length - 1; i >= 0; i--) {
      const w = live[i];
      if (w.state.body?.dead || w.group.position.distanceToSquared(player.position) > 80 * 80) remove(w);
      else animate(w, dt);
    }
  }
  function commit(w, state, history) {
    w.state = state;
    w.history = history.slice(-16);
    w.halo.color.set(colours[state.effect]);
    w.line.material.color.copy(w.halo.color);
    w.dust.material.color.copy(w.halo.color);
    w.core.material.color.copy(w.halo.color).lerp(new THREE.Color(0xfffbe1), 0.68);
    w.targets.forEach((target, i) => {
      const index = rayTargets.indexOf(target);
      target.visible = i < state.copies || (i === 6 && state.copies > 1);
      if (target.visible && index < 0) rayTargets.push(target);
      if (!target.visible && index >= 0) rayTargets.splice(index, 1);
    });
    animate(w, 0);
  }
  function release(c, hp, steps, verbs, hand) {
    let w = c.weave;
    const fail = (why) => {
      sndFizzle();
      showMsg(why, "#ffdd9f");
    };
    if (steps.includes("Glyphs")) {
      if (steps.length !== 1) return fail("Cast Glyphs on its own");
      const sky = c.openSky && !raycaster.intersectObjects(skyBlockers).length;
      const note = SPELLS.Reveal.mods[0].fn(c);
      if (sky) tide.begin(c.dir);
      wakeGarden(c.point);
      sndCast(verbs, c.point);
      showMsg("Glyphs", VC.Reveal, sky ? "The Moon Tide" : note);
      return;
    }
    if (steps.includes("Inspect") || steps.includes("Dispel")) {
      if (steps.length !== 1) return fail("Inspect or Dispel on its own");
      if (!w) return fail("Aim at a spell’s bright centre");
      if (steps[0] === "Inspect") showMsg(labelOf(w.state), VC.Reveal, "Cast another pair to edit");
      else {
        remove(w);
        showMsg("Dispelled", VC.Break);
      }
    } else {
      // Apply to a draft so an invalid final pair never changes a live spell.
      let state = w?.state || {
        effect: null,
        shape: "Point",
        anchor: "Free",
        body: null,
        travel: null,
        copies: 1,
      };
      const history = w ? w.history.slice() : [];
      for (const form of steps) {
        if (form === "Undo") {
          if (!history.length) return fail("No earlier edit to undo");
          state = history.pop();
        } else {
          const next = { ...state };
          const error = applyStep(next, form, c, w?.originBody || c.body);
          if (error) return fail(error);
          history.push(state);
          state = next;
        }
      }
      if (!state.effect) {
        if (w && steps.includes("Undo")) {
          remove(w);
          showMsg("Weave undone", VC.Break);
          return;
        }
        return fail("Start with Light, Pull, Push or Lift");
      }
      if (!w) {
        if (live.length >= limit) return fail("Six spells active · Dispel one first");
        const pos = c.point.clone();
        if (c.body) pos.copy(c.body.mesh.position).addScaledVector(UP, c.body.r + 0.49);
        else if (pos.distanceTo(c.origin) > 6) pos.copy(c.origin).addScaledVector(c.dir, 4);
        else pos.addScaledVector(c.normal, 0.58);
        w = makeSpell(pos, c.body);
      }
      commit(w, state, history);
      showMsg(labelOf(state), colours[state.effect], "Aim at a bright centre to edit");
      burst(w.group.position, colours[state.effect], 28, 1.6, 0.7, 0.4, 0.15);
    }
    sndCast(verbs, c.point);
    pulse(hand, 0.65, 45);
    glow(hp, curColor(), 0.45, 0.2);
  }
  function drawBook(g) {
    g.fillStyle = "#19372f";
    g.fillRect(0, 0, 1024, 1384);
    g.strokeStyle = "#d8b66f";
    g.lineWidth = 4;
    g.strokeRect(20, 20, 984, 1344);
    g.textAlign = "left";
    g.textBaseline = "alphabetic";
    function row(text, y, size = 33, color = "#fff3ce") {
      g.fillStyle = color;
      g.font = size + "px Georgia,serif";
      g.fillText(text, 62, y, 900);
    }
    row("Spell weaving", 108, 62, "#ffda84");
    row("Choose a verb, then a form. Hold to add up to four pairs.", 175);
    row("Release to cast. Aim at a bright seed to edit its spell.", 224);
    VERBS.forEach((verb, i) => {
      const y = 318 + 88 * i;
      row(verb, y, 44, VC[verb]);
      g.fillStyle = "#fff3ce";
      g.font = "36px Georgia,serif";
      g.fillText(forms[verb].mods.map((m) => m.name).join("   ·   "), 275, y, 670);
    });
    row("Try a constellation", 896, 45, "#ffda84");
    row("Create › Light   +   Bind › Self", 957);
    row("Shape › Circle   +   Create › Duplicate", 1009);
    row("Try a moving field", 1102, 45, "#ffda84");
    row("Force › Pull   +   Shape › Sphere   +   Force › Send", 1163);
    row("Bind › Target follows the prop you cast on.", 1240);
    row("Cast Glyphs at the sky for Moon Tide.", 1290);
    book.tex.needsUpdate = true;
  }
  return { forms, maxSteps, release, update, clear, drawBook };
})();
