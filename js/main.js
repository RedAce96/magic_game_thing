// Page buttons and the frame loop.
// ---------- UI
// The title looks out over the meadow. The player and XR rig never move.
const vista = new THREE.PerspectiveCamera(54, innerWidth / innerHeight, 0.05, 700);
vista.position.set(ridgeX, surfaceHeight(ridgeX, ridgeZ) + 1.45, ridgeZ);
function frameVista() {
  const narrow = Math.max(0, 1 - vista.aspect);
  vista.rotation.set(0.132 + narrow * 0.15, -narrow * 0.23, 0, "YXZ");
  vista.updateProjectionMatrix();
}
frameVista();
const launch = $("launch");
let ridgeStart = false;
function setWeaving(enabled) {
  if (cast.active) cancelCast();
  weaving = enabled;
  $("weave").checked = enabled;
  $("classicNote").hidden = $("classicChain").hidden = $("forget").hidden = enabled;
  if (!enabled || TWO_RINGS) weave.clear();
  if (!twinMode()) twin.clear();
  $("weaveHint").hidden = $("weaveHelp").hidden = !enabled || TWO_RINGS;
  $("twinHint").hidden = $("twinHelp").hidden = !twinMode();
  $("weave").setAttribute("aria-describedby", twinMode() ? "twinHint" : "weaveHint");
  drawBook();
}
$("weave").addEventListener("change", (e) => {
  setWeaving(e.target.checked);
  try {
    localStorage.setItem("runerings.weaving", weaving ? "1" : "0");
  } catch {}
});
function showMenu(open) {
  if (!open && ridgeStart !== $("ridge").checked) {
    ridgeStart = $("ridge").checked;
    releaseTether();
    grap = null;
    pvy = yaw = pitch = 0;
    player.rotation.set(0, 0, 0);
    if (ridgeStart) player.position.set(ridgeX, surfaceHeight(ridgeX, ridgeZ), ridgeZ);
    else player.position.set(0, 0, 0);
  }
  launch.hidden = !open;
  $("menu").hidden = open;
  $("controls").open = false;
  keys.clear();
  if (!open) document.activeElement.blur();
}
$("desktop").disabled = false;
$("desktop").onclick = () => showMenu(false);
$("menu").onclick = () => showMenu(true);
addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !cast.active && !renderer.xr.isPresenting) showMenu(launch.hidden);
});
const vrBtn = $("vr");
(async () => {
  let ok = false;
  try {
    ok = !!navigator.xr && (await navigator.xr.isSessionSupported("immersive-vr"));
  } catch (e) {
    ok = false;
  }
  vrBtn.disabled = !ok;
  vrBtn.hidden = !ok;
  vrBtn.textContent = "Enter VR";
  if (ok) $("desktop").textContent = "Play on screen";
  $("vrnote").hidden = ok;
})();
vrBtn.addEventListener("click", async () => {
  audio();
  try {
    const s = await navigator.xr.requestSession("immersive-vr", {
      optionalFeatures: ["local-floor", "bounded-floor", "hand-tracking"],
    });
    await renderer.xr.setSession(s);
    showMenu(false);
    s.addEventListener("end", () => {
      camera.position.set(0, 1.6, 0);
      camera.rotation.set(pitch, 0, 0);
      showMenu(true);
    });
  } catch (e) {
    showMsg("Could not start VR", "#ffffff", String(e.message || e));
  }
});
$("reset").addEventListener("click", resetYard);
$("sound").addEventListener("change", (e) => {
  soundOn = e.target.checked;
  audio();
  if (master) master.gain.value = soundOn ? 0.9 : 0;
});
$("always").addEventListener("change", (e) => {
  alwaysRings = e.target.checked;
});
$("tworings").checked = TWO_RINGS;
$("tworings").addEventListener("change", (e) => {
  TWO_RINGS = e.target.checked;
  setWeaving(weaving);
  try {
    localStorage.setItem("runerings.tworings", TWO_RINGS ? "1" : "0");
  } catch (e) {}
  showMsg(TWO_RINGS ? "Two-ring test on" : "Two-ring test off", RING2_COLOR);
});
$("forget").addEventListener("click", () => {
  discovered.clear();
  VERBS.forEach((v) => discovered.add(v));
  saveFound();
  for (const m of murals) {
    m.revealed = false;
    m.face.material.opacity = 0.04;
  }
  drawBook();
  showMsg("Spellbook wiped", "#ffffff");
});
addEventListener("resize", () => {
  camera.aspect = innerWidth / innerHeight;
  vista.aspect = camera.aspect;
  frameVista();
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
try {
  weaving = localStorage.getItem("runerings.weaving") === "1";
} catch {}
setWeaving(weaving);

// ---------- loop
const clock = new THREE.Clock();
let clockT = 0;
function updatePlayer(dt) {
  if (grap) {
    grap.t += dt / grap.dur;
    const k = Math.min(1, grap.t),
      e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
    player.position.lerpVectors(grap.from, grap.to, e);
    if (k >= 1) {
      grap = null;
      pvy = 0;
    }
    return;
  }
  const cw = camera.getWorldPosition(tv1);
  const h = groundAt(cw.x, cw.z, player.position.y);
  if (h >= player.position.y) {
    player.position.y = h;
    pvy = 0;
  } else {
    pvy -= 9.8 * dt;
    player.position.y += pvy * dt;
    if (player.position.y <= h) {
      player.position.y = h;
      pvy = 0;
    }
  }
}
renderer.setAnimationLoop(() => {
  const dt = Math.min(0.05, clock.getDelta());
  clockT += dt;
  pollPads(dt);
  desktopMove(dt);
  updatePlayer(dt);
  $("cross").style.display = renderer.xr.isPresenting || !launch.hidden ? "none" : "block";
  if (cast.active) updateCast(dt);
  if (weaving) activeWeave().update(dt);
  updateBodies(dt);
  updateProps(dt);
  updatePuzzles(dt);
  runEffects(dt);
  updateParticles(dt);
  tide.update(dt);
  updateScenery(dt);
  updateAudio(dt);
  if (tethered && !tethered.dead) {
    const r = refRay(tetherRef),
      g = tLine.geometry.attributes.position;
    g.setXYZ(0, r.pos.x, r.pos.y, r.pos.z);
    const p = tethered.mesh.position;
    g.setXYZ(1, p.x, p.y, p.z);
    g.needsUpdate = true;
    tLine.visible = true;
  } else tLine.visible = false;
  if (!cast.active && labelT < 90) {
    labelT -= dt;
    if (labelT <= 0) label.mesh.visible = false;
  }
  label.mesh.quaternion.copy(camera.getWorldQuaternion(tq));
  if (toastT > 0) {
    toastT -= dt;
    if (toastT <= 0) toast.style.opacity = 0;
  }
  renderer.render(scene, !launch.hidden && !renderer.xr.isPresenting ? vista : camera);
});
