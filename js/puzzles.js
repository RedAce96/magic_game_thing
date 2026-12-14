// Puzzle areas. The Lodestone Run: an iron block too heavy to lift must be brought into the walled bay at the
// end of a stone lane. Each way of doing it needs different spells, and the tablet records the ways found.
// Heavy bodies (b.mass > 1) take only a fraction of any push from spells; fixed bodies (b.fixed) never move.

// ---------- heavy and fixed bodies
function massOf(b) {
  return b.fixed ? Infinity : b.mass || 1;
}
let heavyMsgT = -9;
// Called by updateBodies before a heavy body moves: scale down whatever velocity spells added since the last
// physics step (gravity wells excepted), and refuse to let it be floated or tethered.
function heavyStep(b) {
  if (b.float > 0 || b.tether > 0 || (GRAMMAR && b.hold > 0)) {
    b.float = 0;
    b.hold = 0;
    if (tethered === b) releaseTether();
    b.tether = 0;
    if (clockT - heavyMsgT > 3) {
      heavyMsgT = clockT;
      showMsg("Too heavy to lift", "#c9cde0", "Change how it moves instead");
    }
  }
  // In a gravity well, keep a running average of where it has orbited: that is the well's heart.
  if (b.wellT > 0) {
    if (!b.inWell) b.inWell = { sum: new V3(), n: 0 };
    b.inWell.sum.add(b.mesh.position);
    b.inWell.n++;
    return;
  }
  // Released by a well: too heavy to be flung, it drops toward the well's heart instead.
  if (b.inWell) {
    const heart = b.inWell.sum.divideScalar(b.inWell.n),
      p = b.mesh.position,
      fall = Math.sqrt((2 * Math.max(0.1, p.y - b.h - groundAt(heart.x, heart.z, p.y))) / 9.8);
    b.inWell = null;
    b.vel.set((heart.x - p.x) / fall, 0, (heart.z - p.z) / fall);
    return;
  }
  if (!b.v0) return;
  tv2.subVectors(b.vel, b.v0);
  if (tv2.y < 0) tv2.y = 0; // falls are not softened
  b.vel.addScaledVector(tv2, 1 / b.mass - 1);
}
// Called once per frame after all physics, so heavyStep can see what spells changed.
function recordHeavy() {
  for (const b of bodies)
    if (b.mass > 1 && !b.dead) {
      b.v0 = b.v0 || new V3();
      b.v0.copy(b.vel);
    }
}

// ---------- puzzle zones: under the grammar each puzzle allows a budget of casts
// Casting while standing in a zone (or aiming into one) spends from its budget. Once it is spent, the puzzle
// resets ZONE_RESET seconds later unless it has been solved.
const ZONES = [];
const ZONE_RESET = 15;
function addZone(z) {
  Object.assign(z, { used: 0, spentT: 0 });
  ZONES.push(z);
  return z;
}
function zoneAt(p) {
  if (!GRAMMAR) return null;
  return ZONES.find((z) => z.inside(p)) || null;
}
function resetZone(z) {
  clearGrammar(z.inside);
  z.used = 0;
  z.spentT = 0;
  z.reset();
  z.redraw();
}
function updateZones(dt) {
  for (const z of ZONES) {
    if (z.used < z.budget || z.solved()) continue;
    z.spentT += dt;
    if (z.spentT > ZONE_RESET) {
      resetZone(z);
      showMsg(z.name + " reset", "#ffffff", `${z.budget} casts to try again`);
    }
  }
}

// ---------- the Lodestone Run
const RUN = { x0: 8.4, x1: 12.6, bayX: 14.8, half: 1.1, wall: 0.4 }; // the lane runs along +x at z = 0
const LODE_START = { x: 9.2, z: 0 },
  POST = { x: 15.7, z: 0 };
const ironMat = toon(0x48416a);
const runeGlow = basic(0x83e4e7, { transparent: true, opacity: 0.35, depthWrite: false });
const RUN_WAYS = [
  { key: "magnet", name: "Magnetism", hint: "Bind" },
  { key: "slick", name: "A slick slide", hint: "Break" },
  GRAMMAR
    ? { key: "own", name: "A way of your own", hint: "Anything else" }
    : { key: "well", name: "Gravity", hint: "Force + Bind + Shape" },
];
const RUN_FLOOR = 0.12; // a flat stone floor under the lane and bay: a heightfield snags sliding blocks
const runFound = new Set();
const runEnamel = toon(0x315074),
  runGold = toon(0xf6ae60, 0.13);
function runWall(x0, x1, z0, z1, h) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, h, z1 - z0), runEnamel);
  const trim = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0 + 0.01, 0.045, z1 - z0 + 0.01), runGold);
  trim.position.y = h / 2 - 0.03;
  m.add(trim);
  m.position.set((x0 + x1) / 2, RUN_FLOOR + h / 2, (z0 + z1) / 2);
  scene.add(shade(m));
  rayTargets.push(m);
  addSolid(m, true);
  return m;
}
// The floor, then low curbs along the lane, then the taller bay walls at its end.
{
  const { x0, bayX, half, wall } = RUN;
  const m = new THREE.Mesh(new THREE.BoxGeometry(bayX + wall - x0, 0.4, 2 * (half + wall)), toon(0x8a82a6));
  m.position.set((x0 + bayX + wall) / 2, RUN_FLOOR - 0.2, 0);
  scene.add(shade(m, false, true));
  rayTargets.push(m);
  addSolid(m, true);
}
{
  const { x0, x1, bayX, half, wall } = RUN;
  for (const s of [-1, 1]) {
    runWall(x0, x1, s > 0 ? half : -half - wall, s > 0 ? half + wall : -half, 0.3);
    runWall(x1, bayX, s > 0 ? half : -half - wall, s > 0 ? half + wall : -half, 0.6);
  }
  runWall(bayX, bayX + wall, -half - wall, half + wall, 0.6);
}
// The bay floor: a rune slab that lights when the lodestone is seated.
const bayRune = new THREE.Mesh(
  new THREE.PlaneGeometry(RUN.bayX - RUN.x1 - 0.2, RUN.half * 2 - 0.2),
  runeGlow,
);
bayRune.rotation.x = -Math.PI / 2;
bayRune.position.set((RUN.x1 + RUN.bayX) / 2, RUN_FLOOR + 0.02, 0);
scene.add(bayRune);
{
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.65, 4), runeGlow);
  ring.rotation.set(-Math.PI / 2, 0, Math.PI / 4);
  ring.position.set(bayRune.position.x, RUN_FLOOR + 0.03, 0);
  scene.add(ring);
}
// The iron post behind the bay: fixed in place, but it can be magnetized.
const runPost = (() => {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 1.6, 10), ironMat);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), basic(0x90ffed));
  cap.position.y = 0.85;
  g.add(shaft, cap);
  g.position.set(POST.x, surfaceHeight(POST.x, POST.z) + 0.8, POST.z);
  const b = addBody(g, { h: 0.8, r: 0.24, kind: "iron", home: true });
  b.fixed = true;
  return b;
})();
// The lodestone: a dark iron block with a faint rune band.
const lodestone = (() => {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), ironMat));
  const band = new THREE.Mesh(
    new THREE.BoxGeometry(0.82, 0.1, 0.82),
    basic(0x83e4e7, { transparent: true, opacity: 0.6 }),
  );
  g.add(band);
  g.position.set(LODE_START.x, RUN_FLOOR + 0.41, LODE_START.z);
  const b = addBody(g, { h: 0.4, r: 0.45, kind: "lodestone", home: true, bounce: 0.1 });
  b.mass = 8;
  b.ward = true; // its rune band: ultimates pass it by
  return b;
})();
// A tablet at the lane's mouth explains the goal and ticks off each way found.
const runTablet = (() => {
  const c = document.createElement("canvas");
  c.width = 640;
  c.height = 480;
  const tex = new THREE.CanvasTexture(c);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.9), basic(0xffffff, { map: tex }));
  const slab = new THREE.Mesh(new THREE.BoxGeometry(1.32, 1.02, 0.12), runGold);
  const g = new THREE.Group();
  face.position.z = 0.065;
  g.add(slab, face);
  g.position.set(7.6, 1.25, -2.1);
  g.rotation.y = -0.5;
  scene.add(shade(g));
  rayTargets.push(slab);
  return { g: c.getContext("2d"), tex };
})();
function drawRunTablet() {
  const g = runTablet.g;
  g.fillStyle = "#362444";
  g.fillRect(0, 0, 640, 480);
  g.fillStyle = "#ffedae";
  g.textAlign = "center";
  g.font = "700 46px Georgia,serif";
  g.fillText("The Lodestone Run", 320, 70);
  g.font = "italic 30px Georgia,serif";
  g.fillText("Too heavy to lift. Seat it in the bay.", 320, 120);
  g.font = "26px Georgia,serif";
  g.fillText(`Ways found: ${runFound.size} of ${RUN_WAYS.length}`, 320, 175);
  if (GRAMMAR) {
    const left = runZone.budget - runZone.used;
    g.fillStyle = left ? "#ffedae" : "#ff9db8";
    g.font = "italic 24px Georgia,serif";
    g.fillText(`Casts left: ${left} of ${runZone.budget}`, 320, 208);
  }
  RUN_WAYS.forEach((w, i) => {
    const y = 245 + i * 72,
      got = runFound.has(w.key);
    g.textAlign = "left";
    g.fillStyle = got ? "#83ffdc" : "#e7caef";
    g.font = "600 34px Georgia,serif";
    g.fillText(got ? "✓" : "○", 70, y);
    g.fillText(got ? w.name : "? ? ?", 120, y);
    g.font = "italic 24px Georgia,serif";
    g.fillStyle = "#e7caef";
    g.textAlign = "right";
    if (!got) g.fillText(w.hint, 580, y);
  });
  g.textAlign = "center";
  runTablet.tex.needsUpdate = true;
}
// ---------- solving
let runSeatT = 0,
  runSolved = false,
  lodeWellT = -9;
function inBay(p) {
  return p.x > RUN.x1 && p.x < RUN.bayX && Math.abs(p.z) < RUN.half && p.y < RUN_FLOOR + 0.7;
}
// Which way the player used, judged from the lodestone's state when it settles in the bay.
function runWay() {
  if (propLevel(lodestone, "polarity") > 0) return "magnet";
  if (frictionLevel(lodestone) < 0 || clockT - (lodestone.patchSlickT ?? -9) < 4) return "slick";
  if (GRAMMAR) return "own";
  if (clockT - lodeWellT < 8) return "well";
  return null;
}
function solveRun() {
  runSolved = true;
  const way = runWay(),
    isNew = way && !runFound.has(way);
  if (way) runFound.add(way);
  drawRunTablet();
  const p = lodestone.mesh.position;
  burst(p, 0x83e4e7, 60, 4, 1, 2);
  wave(new V3(p.x, 0.05, p.z), "#83e4e7", 2.2, 0.8);
  [0, 4, 7, 12].forEach((n, i) =>
    tone(523 * 2 ** (n / 12), 523 * 2 ** (n / 12), 0.6, "sine", 0.1, p, i * 0.12),
  );
  const name = way ? RUN_WAYS.find((w) => w.key === way).name : "Something new";
  showMsg(
    "Lodestone seated",
    "#83e4e7",
    `${name}${isNew ? " · new way" : ""} · ${runFound.size} of ${RUN_WAYS.length} found`,
  );
  // Reset for another attempt.
  after(5, () => {
    if (GRAMMAR) resetZone(runZone);
    else runZone.reset();
  });
}
const runZone = addZone({
  name: "The Lodestone Run",
  budget: 3,
  inside: (p) => p.x > 6.8 && p.x < 16.6 && Math.abs(p.z) < 3.2,
  solved: () => runSolved,
  reset: () => {
    resetBody(lodestone);
    resetBody(runPost);
    runSolved = false;
    runSeatT = 0;
  },
  redraw: drawRunTablet,
});
drawRunTablet();
function updatePuzzles(dt) {
  recordHeavy();
  const b = lodestone;
  if (b.wellT > 0) lodeWellT = clockT;
  const seated = !b.dead && !runSolved && inBay(b.mesh.position) && b.vel.length() < 0.6;
  runSeatT = seated ? runSeatT + dt : 0;
  if (runSeatT > 0.6) solveRun();
  const glow = runSolved ? 0.9 : inBay(b.mesh.position) ? 0.55 : 0.3 + Math.sin(clockT * 2) * 0.05;
  runeGlow.opacity += (glow - runeGlow.opacity) * Math.min(1, dt * 4);
}
