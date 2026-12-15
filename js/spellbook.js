// Rune glyph drawing, the spellbook, and the hidden murals.
// ---------- canvas drawing
function drawGlyph(g, key, cx, cy, s, color) {
  g.save();
  g.translate(cx, cy);
  g.strokeStyle = color;
  g.fillStyle = color;
  g.lineWidth = s * 0.12;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.beginPath();
  switch (key) {
    case "Force":
      g.moveTo(-s * 0.45, s * 0.45);
      g.lineTo(s * 0.45, -s * 0.45);
      g.moveTo(s * 0.45, -s * 0.45);
      g.lineTo(-s * 0.02, -s * 0.45);
      g.moveTo(s * 0.45, -s * 0.45);
      g.lineTo(s * 0.45, s * 0.02);
      break;
    case "Bind":
      g.arc(-s * 0.18, 0, s * 0.3, 0, Math.PI * 2);
      g.moveTo(s * 0.48, 0);
      g.arc(s * 0.18, 0, s * 0.3, 0, Math.PI * 2);
      break;
    case "Shape":
      g.moveTo(0, -s * 0.48);
      g.lineTo(s * 0.48, s * 0.38);
      g.lineTo(-s * 0.48, s * 0.38);
      g.closePath();
      break;
    case "Reveal":
      g.moveTo(-s * 0.55, 0);
      g.quadraticCurveTo(0, -s * 0.55, s * 0.55, 0);
      g.quadraticCurveTo(0, s * 0.55, -s * 0.55, 0);
      g.stroke();
      g.beginPath();
      g.arc(0, 0, s * 0.14, 0, Math.PI * 2);
      g.fill();
      g.restore();
      return;
    case "Create":
      g.moveTo(0, -s * 0.48);
      g.lineTo(0, s * 0.48);
      g.moveTo(-s * 0.48, 0);
      g.lineTo(s * 0.48, 0);
      g.moveTo(-s * 0.32, -s * 0.32);
      g.lineTo(s * 0.32, s * 0.32);
      g.moveTo(s * 0.32, -s * 0.32);
      g.lineTo(-s * 0.32, s * 0.32);
      break;
    case "Break":
      g.moveTo(-s * 0.12, -s * 0.52);
      g.lineTo(s * 0.2, -s * 0.08);
      g.lineTo(-s * 0.2, s * 0.08);
      g.lineTo(s * 0.12, s * 0.52);
      break;
    case "Return": {
      g.arc(0, 0, s * 0.36, -Math.PI * 0.15, Math.PI * 1.25);
      g.stroke();
      g.beginPath();
      const a = Math.PI * 1.25,
        ex = Math.cos(a) * s * 0.36,
        ey = Math.sin(a) * s * 0.36;
      g.moveTo(ex + s * 0.2, ey - s * 0.02);
      g.lineTo(ex, ey);
      g.lineTo(ex - s * 0.02, ey + s * 0.2);
      break;
    }
    case "?":
      g.font = `700 ${s * 0.95}px system-ui,sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("?", 0, s * 0.04);
      g.restore();
      return;
    default:
      g.arc(0, 0, s * 0.16, 0, Math.PI * 2);
      g.fill();
      g.restore();
      return;
  }
  g.stroke();
  g.restore();
}
function makeTextPlane(w, h, cw, ch) {
  const c = document.createElement("canvas");
  c.width = cw;
  c.height = ch;
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 4;
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    basic(0xffffff, {
      map: t,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
  );
  m.renderOrder = 1001;
  return { mesh: m, canvas: c, g: c.getContext("2d"), tex: t };
}

// ---------- spellbook
const ORDER = [
  "Force",
  "Bind",
  "Shape",
  "Reveal",
  "Create",
  "Break",
  "Force+Bind",
  "Force+Shape",
  "Force+Create",
  "Force+Break",
  "Bind+Shape",
  "Shape+Create",
  "Reveal+Create",
  "Reveal+Break",
  "Force+Shape+Create",
  "Force+Bind+Shape",
];
const book = makeTextPlane(0.74, 1.0, 1024, 1384);
book.mesh.material.depthTest = true;
book.mesh.renderOrder = 0;
scene.add(book.mesh);
const lectern = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.9, 8), toon(0x7a5232));
lectern.position.set(-2.15, 0.45, -2.35);
scene.add(lectern);
function placeBook() {
  book.mesh.scale.setScalar(0.78);
  book.mesh.position.set(-2.15, 1.28, -2.35);
  book.mesh.lookAt(0, 1.92, 0);
}
placeBook();
function drawBook() {
  const g = book.g,
    W = 1024;
  if (weaving) return activeWeave().drawBook(g);
  g.clearRect(0, 0, W, 1384);
  const cover = g.createLinearGradient(0, 0, W, 1384);
  cover.addColorStop(0, "#572e61");
  cover.addColorStop(0.6, "#241836");
  cover.addColorStop(1, "#342657");
  g.fillStyle = cover;
  g.fillRect(0, 0, W, 1384);
  g.strokeStyle = "#c9a56b";
  g.lineWidth = 10;
  g.strokeRect(10, 10, W - 20, 1364);
  g.lineWidth = 2;
  g.strokeRect(24, 24, W - 48, 1336);
  g.fillStyle = "#ffdda1";
  g.font = "700 56px Georgia,serif";
  g.textAlign = "left";
  g.textBaseline = "alphabetic";
  g.fillText("Spellbook", 50, 90);
  g.font = "500 28px system-ui,sans-serif";
  g.fillStyle = "#d9deef";
  g.textAlign = "right";
  g.fillText(`${ORDER.filter((k) => discovered.has(k)).length} of ${ORDER.length} found`, W - 50, 88);
  g.textAlign = "left";
  const known = ORDER.filter((k) => discovered.has(k)),
    unknown = ORDER.length - known.length,
    rowH = Math.min(120, 1035 / Math.max(1, known.length + (unknown ? 1 : 0))),
    // Text and glyphs scale with the row so a full book doesn't overlap.
    titlePx = Math.min(38, Math.round(rowH * 0.5)),
    subPx = Math.min(27, Math.round(rowH * 0.36)),
    glyphR = Math.min(24, rowH * 0.38),
    glyphY = Math.min(29, rowH * 0.45);
  known.forEach((k, i) => {
    const y = 135 + i * rowH,
      sp = SPELLS[k],
      vs = k.split("+");
    g.strokeStyle = "rgba(248,212,151,.3)";
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(40, y + rowH - 4);
    g.lineTo(W - 40, y + rowH - 4);
    g.stroke();
    vs.forEach((v, j) => {
      const cx = 75 + j * 58,
        cy = y + glyphY;
      g.beginPath();
      g.arc(cx, cy, glyphR, 0, Math.PI * 2);
      g.fillStyle = "#1c1f33";
      g.fill();
      g.strokeStyle = VC[v];
      g.stroke();
      drawGlyph(g, v, cx, cy, glyphR * 1.3, VC[v]);
    });
    g.fillStyle = "#fff1cd";
    g.font = `700 ${titlePx}px system-ui,sans-serif`;
    g.fillText(sp.name, 250, y + Math.min(30, rowH * 0.45));
    g.font = `400 ${subPx}px system-ui,sans-serif`;
    g.fillStyle = "#d9deef";
    g.fillText(
      (vs.length > 1 ? vs.join(" + ") + " · " : "") + sp.mods.map((m) => m.name).join(", "),
      250,
      y + Math.min(60, rowH * 0.85),
      W - 300,
    );
  });
  if (unknown) {
    g.fillStyle = "#e4c68e";
    g.font = "600 32px system-ui,sans-serif";
    g.fillText(`${unknown} undiscovered`, 55, 135 + known.length * rowH + 35);
  }
  g.fillStyle = "#f4e6cb";
  g.font = "600 35px system-ui,sans-serif";
  [
    "Hold trigger: drag to a rune, then its form.",
    "Release to cast. Use the other hand to aim.",
    "Chain adds verbs. Swing and trigger to throw.",
    "A reset · B/Y book · X show rings",
  ].forEach((s, i) => g.fillText(s, 50, 1205 + i * 43, W - 100));
  book.tex.needsUpdate = true;
}

// ---------- murals (hidden hints)
const murals = [];
function makeMural(x, z, recipe, lineA, lineB) {
  const slab = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.8, 0.45), toon(0x57456e, 0.09));
  slab.position.set(x, 1.4, z);
  slab.lookAt(0, 1.4, 0);
  slab.castShadow = slab.receiveShadow = true;
  scene.add(slab);
  rayTargets.push(slab);
  addSolid(slab, true);
  // Weathered carved border provides a silhouette even before the hint is revealed.
  const trim = toon(0xab6875, 0.1),
    inlay = toon(0xb8ab86, 0.12);
  for (const [px, py, w, h] of [
    [-1.08, 0, 0.12, 2.65],
    [1.08, 0, 0.12, 2.65],
    [0, 1.25, 2.25, 0.13],
    [0, -1.25, 2.25, 0.13],
  ]) {
    const edge = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.08), trim);
    edge.position.set(px, py, 0.26);
    slab.add(edge);
  }
  const crest = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.032, 6, 20), inlay);
  crest.position.set(0, 0.97, 0.31);
  slab.add(crest);
  const arch = new THREE.Mesh(
    new THREE.CylinderGeometry(1.2, 1.2, 0.44, 32, 1, false, -Math.PI / 2, Math.PI),
    slab.material,
  );
  arch.rotation.x = -Math.PI / 2;
  arch.position.y = 1.39;
  arch.scale.z = 0.62;
  slab.add(arch);
  const medallion = new THREE.Mesh(new THREE.OctahedronGeometry(0.145), basic(0xffcc87));
  medallion.position.set(0, 0.97, 0.31);
  medallion.scale.x = 0.57;
  slab.add(medallion);
  const tp = makeTextPlane(2.05, 2.4, 512, 600);
  const g = tp.g;
  g.clearRect(0, 0, 512, 600);
  const n = recipe.length,
    gap = 150,
    x0 = 256 - ((n - 1) * gap) / 2;
  g.strokeStyle = "rgba(255,255,255,.5)";
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(x0, 200);
  g.lineTo(x0 + (n - 1) * gap, 200);
  g.stroke();
  recipe.forEach((v, i) => {
    const cx = x0 + i * gap;
    g.beginPath();
    g.arc(cx, 200, 58, 0, Math.PI * 2);
    g.fillStyle = "#1b1e33";
    g.fill();
    g.shadowColor = VC[v];
    g.shadowBlur = 24;
    drawGlyph(g, v, cx, 200, 70, VC[v]);
    g.shadowBlur = 0;
    g.fillStyle = "#fff";
    g.font = "600 30px system-ui,sans-serif";
    g.textAlign = "center";
    g.fillText(v, cx, 300);
  });
  g.fillStyle = "#fff6d8";
  g.font = "italic 30px Georgia,serif";
  g.textAlign = "center";
  g.fillText(lineA, 256, 420, 480);
  g.fillText(lineB, 256, 465, 480);
  tp.tex.needsUpdate = true;
  tp.mesh.material.depthTest = true;
  tp.mesh.renderOrder = 0;
  tp.mesh.material.opacity = 0.04;
  tp.mesh.position.z = 0.231;
  slab.add(tp.mesh);
  const front = new V3(x, 1.6, z).addScaledVector(new V3(-x, 0, -z).normalize(), 1.4);
  const m = { slab, face: tp.mesh, recipe, revealed: false, front };
  slab.userData.mural = m;
  murals.push(m);
}
makeMural(5.5, -8.5, ["Force", "Bind"], "Push and hold as one,", "and the unseen rope will carry it.");
makeMural(
  -9.5,
  3,
  ["Force", "Shape", "Create"],
  "Make stone, shape it, hurl it down:",
  "the sky itself will fall.",
);
makeMural(2.5, 10.5, ["Force", "Bind", "Shape"], "Bind the ground’s own pull", "to a single point.");
function revealMural(m) {
  if (m.revealed) return false;
  m.revealed = true;
  let t = 0;
  burst(m.front, 0xf5e15a, 50, 2.5, 1.2, 0.5, 0.2);
  addFx((dt) => {
    t += dt;
    m.face.material.opacity = Math.min(1, 0.04 + t / 1.2);
    return t < 1.2;
  });
  return true;
}
