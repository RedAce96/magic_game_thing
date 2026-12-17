// The sealed cast. In the two-ring weave, squeezing the grip after a form folds
// the rune rings into a magic circle held in front of the casting hand. That
// hand then aims. Releasing the trigger casts; letting go of the grip opens
// the rings again to add more pairs. The circle is drawn from the spell
// itself, and a small live model of the result turns at its centre.
const sealCircle = (() => {
  const R = 0.1; // outer radius in metres
  const PREVIEW = 0.05; // metres of preview per metre of spell
  const tau = Math.PI * 2;
  const glyphs = {
    Create: () => new THREE.CircleGeometry(0.0075, 16),
    Shape: () => new THREE.PlaneGeometry(0.012, 0.012),
    Transform: () => new THREE.CircleGeometry(0.0085, 4),
    Divide: () => new THREE.RingGeometry(0.0035, 0.0075, 3),
    Force: () => new THREE.CircleGeometry(0.009, 3),
    Bind: () => new THREE.RingGeometry(0.005, 0.0082, 20),
    Animate: () => new THREE.RingGeometry(0.0045, 0.008, 16, 1, 0, 4.4),
    Influence: () => new THREE.CircleGeometry(0.0085, 5),
    Reveal: () => new THREE.CircleGeometry(0.0085, 6),
    Break: () => new THREE.PlaneGeometry(0.016, 0.0035),
  };
  const fieldColour = { Attract: 0x8fd9ff, Repel: 0xffa767, Slow: 0xb99cff, Accelerate: 0xffe36a };
  const root = new THREE.Group(); // the circle, facing the player
  const model = new THREE.Group(); // the preview, upright in the world
  root.visible = model.visible = false;
  scene.add(root, model);
  let key = "",
    parts = null,
    born = 0;
  const flat = (geometry, color, opacity = 0.9) => {
    const m = new THREE.Mesh(
      geometry,
      basic(color, { transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }),
    );
    m.renderOrder = 990;
    return m;
  };
  const loop = (points, color, opacity = 0.9) => {
    const l = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(points),
      new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false }),
    );
    l.renderOrder = 991;
    return l;
  };
  const polygon = (n, r, turn = 0, sx = 1, sy = 1) =>
    Array.from({ length: n }, (_, i) => {
      const a = turn + (i * tau) / n;
      return new V3(Math.sin(a) * r * sx, Math.cos(a) * r * sy, 0);
    });
  function clear() {
    for (const g of [root, model])
      g.traverse((o) => {
        if (o === g) return;
        o.geometry?.dispose();
        o.material?.dispose();
      });
    root.clear();
    model.clear();
    parts = null;
  }
  // The shape figure at the heart of the circle.
  function figure(s, color) {
    const r = R * 0.4;
    switch (s?.shape) {
      case "Plane":
        return [loop(polygon(4, r, Math.PI / 4), color)];
      case "Wall":
        return [loop(polygon(4, r, Math.PI / 4, 1.15, 0.7), color)];
      case "Ring":
        return [loop(polygon(40, r), color), loop(polygon(40, r * 0.82), color, 0.6)];
      case "Line":
        return [loop([new V3(-r, 0, 0), new V3(r, 0, 0)], color)];
      case "World": // a world weave: two crossed triangles
        return [loop(polygon(3, r), color), loop(polygon(3, r, Math.PI), color)];
      default:
        return [loop(polygon(40, r), color)];
    }
  }
  function build(draft, steps, verbs) {
    clear();
    const s = draft.state,
      bad = !!draft.error,
      world = !!draft.world,
      tool = !s && !bad && !world;
    const lead = world ? verbs[draft.actions[0].i] : verbs[0];
    const main = bad ? 0x8a6a6a : s ? twin.colour(s) : new THREE.Color(twin.colors[lead] || VC[lead]);
    const weak = new Set(world ? draft.actions.filter((a) => a.k < 1).map((a) => a.i) : draft.weak || []);
    const anchor = s?.anchor || (world ? draft.scope : null);
    const gold = bad ? 0x9a8f8f : 0xffe3a0;
    parts = { spin: new THREE.Group(), counter: new THREE.Group(), bad, state: s };
    root.add(parts.spin, parts.counter);
    // A dark backing so the circle reads over sky and foliage alike.
    const back = flat(new THREE.CircleGeometry(R * 1.02, 64), 0x142a22, 0.45);
    back.position.z = -0.001;
    root.add(back);
    // Outer band in the material's colour, edged in gold, a fine gold ring inside.
    const band = new THREE.Color(main).lerp(new THREE.Color(0xffffff), bad ? 0 : 0.25);
    parts.spin.add(flat(new THREE.RingGeometry(R * 0.92, R, 64), band, 1));
    parts.spin.add(flat(new THREE.RingGeometry(R * 0.995, R * 1.015, 64), gold, 1));
    parts.spin.add(flat(new THREE.RingGeometry(R * 0.77, R * 0.79, 64), gold, 0.9));
    // Ticks on the band; they turn with the spell's motion.
    for (let i = 0; i < 24; i++) {
      const t = flat(new THREE.PlaneGeometry(0.002, i % 6 ? 0.005 : 0.011), gold, 1);
      const a = (i * tau) / 24;
      t.position.set(Math.sin(a) * R * 0.9, Math.cos(a) * R * 0.9, 0.0005);
      t.rotation.z = -a;
      parts.spin.add(t);
    }
    // One rune per pair, in its verb's colour, on the middle track.
    steps.forEach((form, i) => {
      const verb = verbs[i];
      const g = flat((glyphs[verb] || glyphs.Reveal)(), twin.colors[verb] || VC[verb] || 0xffffff, 0.95);
      const a = (i * tau) / Math.max(steps.length, 3);
      // A weakened repeat shows as a small, faded rune.
      g.scale.setScalar(weak.has(i) ? 0.9 : 1.5);
      if (weak.has(i)) g.material.opacity = 0.4;
      g.position.set(Math.sin(a) * R * 0.64, Math.cos(a) * R * 0.64, 0.001);
      g.rotation.z = -a;
      if (bad) g.material.color.lerp(new THREE.Color(0x7a6a6a), 0.6);
      parts.counter.add(g);
    });
    // The shape figure, with one node for each copy.
    for (const f of figure(world ? { shape: "World" } : s, gold)) parts.counter.add(f);
    // One node per copy, or per object a world weave will reach.
    const copies = world ? draft.targets.length : s?.copies || 1;
    if (copies > 1 || (world && copies))
      for (let i = 0; i < copies; i++) {
        const a = (i * tau) / copies;
        const n = flat(new THREE.CircleGeometry(0.0045, 10), main, 0.95);
        n.position.set(Math.sin(a) * R * 0.5, Math.cos(a) * R * 0.5, 0.001);
        parts.counter.add(n);
      }
    // Bindings: a centre point for Self, inward ticks for Target, a base line for Ground.
    if (anchor === "Self") parts.counter.add(flat(new THREE.CircleGeometry(0.005, 12), gold));
    if (anchor === "Target")
      for (let i = 0; i < 4; i++) {
        const a = (i * tau) / 4 + Math.PI / 4;
        const t = flat(new THREE.PlaneGeometry(0.002, 0.014), gold);
        t.position.set(Math.sin(a) * R * 1.08, Math.cos(a) * R * 1.08, 0);
        t.rotation.z = -a;
        root.add(t);
      }
    if (anchor === "Ground") {
      const t = flat(new THREE.PlaneGeometry(R * 1.6, 0.0025), gold);
      t.position.y = -R * 1.12;
      root.add(t);
    }
    // An Influence field pulses as a halo outside the band.
    if (s?.field) {
      parts.halo = flat(new THREE.RingGeometry(R * 1.06, R * 1.12, 64), fieldColour[s.field], 0.5);
      root.add(parts.halo);
    }
    if (tool) parts.counter.add(flat(glyphs[verbs[0]]?.() || new THREE.CircleGeometry(0.01, 6), main, 0.9));
    if (s) buildModel(s);
    born = clockT;
  }
  // A tiny version of the creation, using the creation's own sizes.
  function buildModel(s) {
    const d = twin.dimsOf(s).multiplyScalar(PREVIEW);
    const min = 0.012;
    if (Math.max(d.x, d.y, d.z) < min) d.multiplyScalar(min / Math.max(d.x, d.y, d.z));
    const solid = twin.hard(s);
    const mat = solid
      ? toon(twin.colour(s))
      : basic(twin.colour(s), { transparent: true, opacity: 0.8, depthWrite: false });
    const box = ["Plane", "Wall", "Line"].includes(s.shape);
    const geo = box
      ? new THREE.BoxGeometry(1, 1, 1)
      : s.shape === "Ring"
        ? new THREE.TorusGeometry(0.48, 0.06, 6, 24)
        : new THREE.IcosahedronGeometry(0.5, 1);
    parts.pieces = [];
    const n = s.copies || 1;
    const spacing = (Math.max(d.x, d.z) + 0.006) * (s.compact ? 0.65 : 1);
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(i ? geo.clone() : geo, i ? mat.clone() : mat);
      m.scale.copy(d);
      let p;
      if (s.motion === "Orbit" || (s.layout === "Ring" && n > 1)) {
        const r = Math.max(0.03 * (s.radius || 1), spacing / (2 * Math.sin(Math.PI / Math.max(2, n))));
        const a = (i * tau) / n;
        p = new V3(Math.cos(a) * r, 0, Math.sin(a) * r);
      } else if (s.layout === "Scatter")
        p = new V3(Math.cos(i * 2.4) * spacing * Math.sqrt(i), 0, Math.sin(i * 2.4) * spacing * Math.sqrt(i));
      else p = new V3((i - (n - 1) / 2) * spacing, 0, 0);
      m.position.copy(p);
      model.add(m);
      parts.pieces.push(m);
    }
    // Keep the whole arrangement within the circle.
    const box3 = new THREE.Box3().setFromObject(model);
    const size = box3.getSize(new V3()).length();
    if (size > R * 1.3) model.scale.setScalar((R * 1.3) / size);
    else model.scale.setScalar(1);
  }
  function show(draft, steps, verbs) {
    const k =
      steps.join(",") +
      "|" +
      (draft.error || "") +
      "|" +
      (draft.state ? twin.summary(draft.state) + draft.state.size.toFixed(1) + (draft.state.lift || 0) : "") +
      (draft.world ? draft.scope + draft.targets.length + draft.actions.map((a) => a.k).join() : "") +
      "|" +
      (draft.weak || []).join();
    if (k !== key) {
      key = k;
      build(draft, steps, verbs);
      return true;
    }
    return false;
  }
  // Place the circle in front of the casting hand, square to its aim.
  function update(hp, dir) {
    if (!parts) return;
    const t = clockT - born,
      s = parts.state;
    const grow = Math.min(1, t / 0.18);
    root.visible = model.visible = true;
    root.position.copy(hp).addScaledVector(dir, 0.13);
    root.lookAt(tv1.copy(root.position).sub(dir));
    root.scale.setScalar(grow * (parts.bad ? 1 + 0.03 * Math.sin(t * 40) : 1));
    const motion = s?.motion,
      turn = s?.spin ? s.spin * 0.6 : motion === "Orbit" ? 1.6 : motion ? 0.8 : 0.25;
    parts.spin.rotation.z = -t * turn;
    parts.counter.rotation.z = t * 0.15;
    if (parts.halo) {
      parts.halo.material.opacity = 0.3 + 0.25 * Math.sin(t * 4);
      const k = s.field === "Repel" || s.field === "Accelerate" ? 1 + 0.05 * Math.sin(t * 4) : 1;
      parts.halo.scale.setScalar(k);
    }
    if (!s) {
      model.visible = false;
      return;
    }
    // The model floats at the circle's centre, a little toward the player.
    model.position.copy(root.position).addScaledVector(dir, -0.02);
    model.position.y +=
      (s.lift ? Math.min(0.03, s.lift * 0.008) : 0) +
      (motion === "Repeat" ? 0.01 * (1 - Math.cos(t * 2)) : 0);
    if (motion === "Wander") model.position.x += 0.008 * Math.sin(t);
    const yaw =
      Math.atan2(dir.x, dir.z) + (s.spin ? t * s.spin : t * 0.4) + (motion === "Orbit" ? t * 0.85 : 0);
    // Tip it toward the player so the layout of copies shows.
    model.rotation.set(0.45, yaw, 0, "YXZ");
    if (grow < 1) model.visible = grow > 0.6;
  }
  function hide() {
    clear();
    key = "";
    root.visible = model.visible = false;
  }
  return { show, update, hide };
})();
