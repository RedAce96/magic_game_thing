// Tether and grapple state, VR controllers, mouse, keyboard and movement.
// ---------- tether & grapple
let tethered = null,
  tetherRef = null,
  grap = null,
  pvy = 0;
const tLine = new THREE.Line(
  new THREE.BufferGeometry().setFromPoints([new V3(), new V3()]),
  new THREE.LineBasicMaterial({ color: 0xffb070, transparent: true, opacity: 0.9 }),
);
tLine.frustumCulled = false;
tLine.visible = false;
scene.add(tLine);
function refRay(ref) {
  if (ref && ref !== "camera" && ref.userData && ref.userData.connected) return ctrlRay(ref);
  return camRay();
}
function tetherPoint() {
  const r = refRay(tetherRef);
  return r.pos.addScaledVector(r.dir, 2.4);
}
function releaseTether() {
  if (tethered) {
    tethered.tether = 0;
    tethered = null;
  }
  tLine.visible = false;
}

// ---------- input: controllers, mouse, keys
function ctrlRay(c) {
  const pos = c.getWorldPosition(new V3());
  const dir = new V3(0, 0, -1).applyQuaternion(c.getWorldQuaternion(new THREE.Quaternion()));
  return { pos, dir, ref: c };
}
function camRay() {
  const pos = camera.getWorldPosition(new V3());
  const dir = new V3();
  camera.getWorldDirection(dir);
  return { pos, dir, ref: "camera" };
}
const controllers = [0, 1].map((i) => {
  const c = renderer.xr.getController(i);
  c.addEventListener("connected", (e) => {
    c.userData.src = e.data;
    c.userData.connected = true;
  });
  c.addEventListener("disconnected", () => {
    c.userData.connected = false;
    c.userData.src = null;
    if (cast.active && cast.hand === c) endCast();
  });
  c.addEventListener("selectstart", () => {
    audio();
    if (tethered) {
      releaseTether();
      sndThrow();
      pulse(c, 0.6, 40);
      return;
    }
    if (!cast.active) startCast(c);
  });
  c.addEventListener("selectend", () => {
    if (cast.active && cast.hand === c) endCast();
  });
  c.add(new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 8), basic(0xfff3c4)));
  const ptr = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new V3(), new V3(0, 0, -0.15)]),
    new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5 }),
  );
  c.add(ptr);
  player.add(c);
  return c;
});
function pulse(h, s = 0.5, ms = 25) {
  if (!h || h === "mouse") return;
  const a = h.userData.src && h.userData.src.gamepad && h.userData.src.gamepad.hapticActuators;
  try {
    if (a && a[0]) a[0].pulse(s, ms);
  } catch (e) {}
}
function camForwardFlat() {
  const d = new V3();
  camera.getWorldDirection(d);
  d.y = 0;
  if (d.lengthSq() < 1e-4) d.set(0, 0, -1);
  return d.normalize();
}
function rotateRig(a) {
  const cw = camera.getWorldPosition(new V3());
  player.position.sub(cw);
  player.position.applyAxisAngle(UP, a);
  player.position.add(cw);
  player.rotation.y += a;
}
const prevBtn = new Map();
let snapLatch = false;
function edge(c, i, p) {
  const k = c.uuid + i,
    was = prevBtn.get(k) || false;
  prevBtn.set(k, p);
  return p && !was;
}
function pollPads(dt) {
  for (const c of controllers) {
    const src = c.userData.src,
      gp = src && src.gamepad;
    if (!gp) continue;
    const x = gp.axes[2] || 0,
      y = gp.axes[3] || 0;
    if (src.handedness === "left") {
      if (Math.hypot(x, y) > 0.18 && !grap) {
        const f = camForwardFlat(),
          r = new V3(-f.z, 0, f.x);
        player.position.addScaledVector(f, -y * 2.4 * dt).addScaledVector(r, x * 2.4 * dt);
      }
    } else {
      if (!snapLatch && Math.abs(x) > 0.7) {
        rotateRig(x > 0 ? -Math.PI / 6 : Math.PI / 6);
        snapLatch = true;
      } else if (Math.abs(x) < 0.3) snapLatch = false;
    }
    const b = gp.buttons,
      p4 = !!(b[4] && b[4].pressed),
      p5 = !!(b[5] && b[5].pressed);
    if (edge(c, 4, p4)) {
      if (src.handedness === "left") toggleRings();
      else resetYard();
    }
    if (edge(c, 5, p5)) summonBook();
  }
}
const mouse = { x: innerWidth / 2, y: innerHeight / 2 };
let looking = null,
  yaw = 0,
  pitch = 0;
const keys = new Set();
function mouseHand(out) {
  camera.getWorldPosition(out);
  const q = camera.getWorldQuaternion(tq);
  const k = (0.45 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / (innerHeight / 2);
  out
    .addScaledVector(new V3(0, 0, -1).applyQuaternion(q), 0.45)
    .addScaledVector(new V3(1, 0, 0).applyQuaternion(q), (mouse.x - innerWidth / 2) * k)
    .addScaledVector(new V3(0, 1, 0).applyQuaternion(q), -(mouse.y - innerHeight / 2) * k);
  return out;
}
const cv = renderer.domElement;
cv.addEventListener("contextmenu", (e) => e.preventDefault());
cv.addEventListener("pointerdown", (e) => {
  audio();
  if (renderer.xr.isPresenting) return;
  mouse.x = e.clientX;
  mouse.y = e.clientY;
  if (e.button === 2) {
    looking = { x: e.clientX, y: e.clientY };
  } else if (e.button === 0 && tethered) {
    releaseTether();
    sndThrow();
  } else if (e.button === 0 && !cast.active) {
    startCast("mouse");
  }
  try {
    cv.setPointerCapture(e.pointerId);
  } catch (err) {}
});
cv.addEventListener("pointermove", (e) => {
  if (looking) {
    yaw -= (e.clientX - looking.x) * 0.004;
    pitch = THREE.MathUtils.clamp(pitch - (e.clientY - looking.y) * 0.004, -1.3, 1.3);
    looking = { x: e.clientX, y: e.clientY };
  }
  mouse.x = e.clientX;
  mouse.y = e.clientY;
});
cv.addEventListener("pointerup", (e) => {
  if (e.button === 2) looking = null;
  if (e.button === 0 && cast.active && cast.hand === "mouse") endCast();
});
addEventListener("keydown", (e) => {
  if (!$("launch").hidden) return;
  if (e.target.tagName === "INPUT" || e.target.tagName === "BUTTON") return;
  keys.add(e.key.toLowerCase());
  if (e.key === "r" || e.key === "R") resetYard();
  if (e.key === "b" || e.key === "B") summonBook();
});
addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
function desktopMove(dt) {
  if (renderer.xr.isPresenting) return;
  if (keys.has("arrowleft")) yaw += 1.8 * dt;
  if (keys.has("arrowright")) yaw -= 1.8 * dt;
  if (keys.has("arrowup")) pitch = Math.min(1.3, pitch + 1.2 * dt);
  if (keys.has("arrowdown")) pitch = Math.max(-1.3, pitch - 1.2 * dt);
  player.rotation.y = yaw;
  camera.position.set(0, 1.6, 0);
  camera.rotation.set(pitch, 0, 0);
  const f = camForwardFlat(),
    r = new V3(-f.z, 0, f.x);
  let mx = 0,
    mz = 0;
  if (keys.has("w")) mz += 1;
  if (keys.has("s")) mz -= 1;
  if (keys.has("d")) mx += 1;
  if (keys.has("a")) mx -= 1;
  if ((mx || mz) && !grap) player.position.addScaledVector(f, mz * 3 * dt).addScaledVector(r, mx * 3 * dt);
}
function summonBook() {
  const cp = camera.getWorldPosition(new V3()),
    f = camForwardFlat();
  book.mesh.scale.setScalar(1);
  book.mesh.position.copy(cp).addScaledVector(f, 0.95);
  book.mesh.position.y = cp.y - 0.1;
  book.mesh.lookAt(cp.x, book.mesh.position.y, cp.z);
}
function toggleRings() {
  alwaysRings = !alwaysRings;
  $("always").checked = alwaysRings;
  showMsg(alwaysRings ? "Rings always visible" : "Rings appear when you pause", "#ffffff");
}
function resetYard() {
  if (cast.active) cancelCast();
  weave.clear();
  twin.clear();
  tide.stop();
  for (const b of bodies) {
    if (b.home) resetBody(b);
    else killBody(b);
  }
  for (const c of [...creations]) removeCreation(c, true);
  releaseTether();
  grap = null;
  ridgeStart = $("ridge").checked = false;
  player.position.set(0, 0, 0);
  player.rotation.set(0, 0, 0);
  yaw = 0;
  pitch = 0;
  placeBook();
  showMsg("Garden reset", "#ffffff");
}
