// The Grammar Grove, behind where you start: a board that explains the spell grammar, and the Plinth, a puzzle
// built for it. A heavy urn stands on a tall plinth; bring it down to the rune socket beside the iron post.

// ---------- the grammar board
const groveBoard = (() => {
  const c = document.createElement("canvas");
  c.width = 1024;
  c.height = 800;
  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.92, 1.5), basic(0xffffff, { map: tex }));
  const slab = new THREE.Mesh(new THREE.BoxGeometry(2.04, 1.62, 0.1), runGold);
  const legs = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.7, 0.06), runEnamel);
  legs.position.y = -1.1;
  face.position.z = 0.055;
  const g = new THREE.Group();
  g.add(slab, face, legs);
  g.position.set(1.4, 1.5, 3.6);
  g.rotation.y = Math.PI - 0.25;
  scene.add(shade(g));
  rayTargets.push(slab);
  return { g: c.getContext("2d"), tex, mana: -1 };
})();
function drawGroveBoard() {
  const g = groveBoard.g,
    W = 1024;
  g.fillStyle = "#2c2040";
  g.fillRect(0, 0, W, 800);
  g.textAlign = "center";
  g.fillStyle = "#ffedae";
  g.font = "700 50px Georgia,serif";
  g.fillText(GRAMMAR ? "The Spell Grammar" : "Spell grammar is off (?classic)", W / 2, 66);
  g.font = "italic 27px Georgia,serif";
  g.fillStyle = "#e7caef";
  g.fillText("The first verb is what happens. A second verb is how it gets there.", W / 2, 110);
  const cols = [70, 300, 610];
  g.font = "600 26px Georgia,serif";
  g.fillStyle = "#ffedae";
  g.textAlign = "left";
  ["Verb", "First: what happens", "Second: how it arrives"].forEach((s, i) => g.fillText(s, cols[i], 168));
  VERBS.forEach((v, i) => {
    const y = 220 + i * 62;
    g.fillStyle = VC[v];
    g.font = "700 30px Georgia,serif";
    g.fillText(v, cols[0], y);
    g.fillStyle = "#f3e9ff";
    g.font = "26px Georgia,serif";
    g.fillText(`${HEAD_WORD[v]}: ${SPELLS[v].mods.map((m) => m.name).join(", ")}`, cols[1], y, 290);
    g.fillText(`${DELIVERY[v].word}: ${DELIVERY[v].tip}`, cols[2], y, 380);
  });
  g.textAlign = "center";
  g.fillStyle = "#e7caef";
  g.font = "italic 25px Georgia,serif";
  g.fillText(`Pick a verb, then Chain for a second. Plain casts reach ${REACH} m.`, W / 2, 625);
  g.fillText("Three verbs make an ultimate: it costs mana, and warded puzzle pieces ignore it.", W / 2, 663);
  const m = Math.floor(mana);
  g.fillStyle = "#3a2c55";
  g.fillRect(212, 700, 600, 34);
  g.fillStyle = m >= ULT_COST ? "#83e4e7" : "#9a86c9";
  g.fillRect(212, 700, (600 * m) / MANA_MAX, 34);
  g.fillStyle = "#ffedae";
  g.fillRect(212 + (600 * ULT_COST) / MANA_MAX - 2, 694, 4, 46);
  g.font = "600 24px Georgia,serif";
  g.fillText(`Mana ${m} of ${MANA_MAX} · an ultimate costs ${ULT_COST}`, W / 2, 775);
  groveBoard.tex.needsUpdate = true;
  groveBoard.mana = m;
}
drawGroveBoard();

// ---------- the Plinth
const PLINTH = { x: -6.8, z: 6.5, h: 1.5 },
  SOCKET = { x: -2.8, z: 6.5 },
  PLINTH_POST = { x: -1.7, z: 6.5 };
{
  const m = new THREE.Mesh(new THREE.BoxGeometry(1.1, PLINTH.h + 0.3, 1.1), runEnamel);
  const trim = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.06, 1.14), runGold);
  trim.position.y = (PLINTH.h + 0.3) / 2 - 0.03;
  m.add(trim);
  m.position.set(PLINTH.x, surfaceHeight(PLINTH.x, PLINTH.z) + PLINTH.h / 2 - 0.15, PLINTH.z);
  scene.add(shade(m));
  rayTargets.push(m);
  addSolid(m, true);
}
const socketGlow = basic(0x83e4e7, { transparent: true, opacity: 0.35, depthWrite: false });
{
  const y = surfaceHeight(SOCKET.x, SOCKET.z) + 0.03;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.62, 32), socketGlow);
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(SOCKET.x, y, SOCKET.z);
  const disc = new THREE.Mesh(new THREE.CircleGeometry(0.42, 32), socketGlow);
  disc.rotation.x = -Math.PI / 2;
  disc.position.set(SOCKET.x, y - 0.005, SOCKET.z);
  scene.add(ring, disc);
}
const plinthPost = (() => {
  const g = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 1.6, 10), ironMat);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 8), basic(0x90ffed));
  cap.position.y = 0.85;
  g.add(shaft, cap);
  g.position.set(PLINTH_POST.x, surfaceHeight(PLINTH_POST.x, PLINTH_POST.z) + 0.8, PLINTH_POST.z);
  const b = addBody(g, { h: 0.8, r: 0.24, kind: "iron", home: true });
  b.fixed = true;
  return b;
})();
const urn = (() => {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.24, 0.62, 14), ironMat));
  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(0.31, 0.29, 0.08, 14),
    basic(0x83e4e7, { transparent: true, opacity: 0.6 }),
  );
  band.position.y = 0.12;
  g.add(band);
  g.position.set(PLINTH.x, surfaceHeight(PLINTH.x, PLINTH.z) + PLINTH.h + 0.32, PLINTH.z);
  const b = addBody(g, { h: 0.31, r: 0.32, kind: "urn", home: true, bounce: 0.1, shape: "cylinder" });
  b.mass = 6;
  b.ward = true;
  return b;
})();
const PLINTH_WAYS = [
  { key: "ramp", name: "Down a ramp", hint: "Shape + Bind" },
  { key: "magnet", name: "Magnetism", hint: "Bind" },
  { key: "own", name: "A way of your own", hint: "Anything else" },
];
const plinthFound = new Set();
const plinthTablet = (() => {
  const c = document.createElement("canvas");
  c.width = 640;
  c.height = 480;
  const tex = new THREE.CanvasTexture(c);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.9), basic(0xffffff, { map: tex }));
  const slab = new THREE.Mesh(new THREE.BoxGeometry(1.32, 1.02, 0.12), runGold);
  const g = new THREE.Group();
  face.position.z = 0.065;
  g.add(slab, face);
  g.position.set(-4.4, 1.25, 3.7);
  g.rotation.y = Math.PI + 0.2;
  scene.add(shade(g));
  rayTargets.push(slab);
  return { g: c.getContext("2d"), tex };
})();
function drawPlinthTablet() {
  const g = plinthTablet.g;
  g.fillStyle = "#362444";
  g.fillRect(0, 0, 640, 480);
  g.fillStyle = "#ffedae";
  g.textAlign = "center";
  g.font = "700 46px Georgia,serif";
  g.fillText("The Plinth", 320, 66);
  g.font = "italic 26px Georgia,serif";
  g.fillText("Bring the urn down to the socket by the post.", 320, 110);
  g.font = "26px Georgia,serif";
  g.fillText(`Ways found: ${plinthFound.size} of ${PLINTH_WAYS.length}`, 320, 160);
  if (GRAMMAR) {
    const left = plinthZone.budget - plinthZone.used;
    g.fillStyle = left ? "#ffedae" : "#ff9db8";
    g.font = "italic 24px Georgia,serif";
    g.fillText(`Casts left: ${left} of ${plinthZone.budget}`, 320, 196);
  }
  PLINTH_WAYS.forEach((w, i) => {
    const y = 262 + i * 70,
      got = plinthFound.has(w.key);
    g.textAlign = "left";
    g.fillStyle = got ? "#83ffdc" : "#e7caef";
    g.font = "600 34px Georgia,serif";
    g.fillText(got ? "✓" : "○", 60, y);
    g.fillText(got ? w.name : "? ? ?", 110, y);
    g.font = "italic 24px Georgia,serif";
    g.fillStyle = "#e7caef";
    g.textAlign = "right";
    if (!got) g.fillText(w.hint, 590, y);
  });
  plinthTablet.tex.needsUpdate = true;
}
let plinthSeatT = 0,
  plinthSolved = false;
const plinthZone = addZone({
  name: "The Plinth",
  budget: 3,
  inside: (p) => p.x > -8.6 && p.x < -0.9 && p.z > 3.4 && p.z < 9.4,
  solved: () => plinthSolved,
  reset: () => {
    resetBody(urn);
    resetBody(plinthPost);
    plinthSolved = false;
    plinthSeatT = 0;
  },
  redraw: drawPlinthTablet,
});
drawPlinthTablet();
function inSocket(p) {
  return Math.hypot(p.x - SOCKET.x, p.z - SOCKET.z) < 0.75 && p.y < surfaceHeight(SOCKET.x, SOCKET.z) + 0.9;
}
function solvePlinth() {
  plinthSolved = true;
  const way = propLevel(urn, "polarity") > 0 ? "magnet" : clockT - lastPlankT < 25 ? "ramp" : "own",
    isNew = !plinthFound.has(way);
  plinthFound.add(way);
  drawPlinthTablet();
  const p = urn.mesh.position;
  burst(p, 0x83e4e7, 60, 4, 1, 2);
  wave(new V3(p.x, 0.05, p.z), "#83e4e7", 2.2, 0.8);
  [0, 4, 7, 12].forEach((n, i) =>
    tone(587 * 2 ** (n / 12), 587 * 2 ** (n / 12), 0.6, "sine", 0.1, p, i * 0.12),
  );
  showMsg(
    "Urn set down",
    "#83e4e7",
    `${PLINTH_WAYS.find((w) => w.key === way).name}${isNew ? " · new way" : ""} · ${plinthFound.size} of ${PLINTH_WAYS.length} found`,
  );
  after(5, () => resetZone(plinthZone));
}
function updateGrove(dt) {
  if (Math.floor(mana) !== groveBoard.mana && (clockT * 4) % 1 < dt * 4) drawGroveBoard();
  const b = urn,
    seated = !b.dead && !plinthSolved && inSocket(b.mesh.position) && b.vel.length() < 0.6;
  plinthSeatT = seated ? plinthSeatT + dt : 0;
  if (plinthSeatT > 0.6) solvePlinth();
  const glow = plinthSolved ? 0.9 : inSocket(b.mesh.position) ? 0.6 : 0.3 + Math.sin(clockT * 2) * 0.05;
  socketGlow.opacity += (glow - socketGlow.opacity) * Math.min(1, dt * 4);
}
