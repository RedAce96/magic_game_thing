// Spell discovery and the SPELLS table: what every verb and combo does.
// ---------- spells
const discovered = new Set(VERBS);
try {
  JSON.parse(localStorage.getItem("runerings.found") || "[]").forEach((k) => discovered.add(k));
} catch (e) {}
function saveFound() {
  try {
    localStorage.setItem("runerings.found", JSON.stringify([...discovered]));
  } catch (e) {}
}
const comboKey = (vs) => [...vs].sort((a, b) => VERBS.indexOf(a) - VERBS.indexOf(b)).join("+");
function flatDir(c) {
  const d = c.dir.clone();
  d.y = 0;
  if (d.lengthSq() < 1e-4) d.set(0, 0, -1);
  return d.normalize();
}
function area(p, r, fn) {
  for (const b of [...bodies])
    if (!b.dead && !warded(b)) {
      const d = b.mesh.position.distanceTo(p);
      if (d < r) fn(b, d);
    }
}
function outward(b, p) {
  const v = b.mesh.position.clone().sub(p);
  v.y = 0;
  if (v.lengthSq() < 1e-4) v.set(rand(-1, 1), 0, rand(-1, 1));
  return v.normalize();
}
function groundPoint(c) {
  return new V3(c.point.x, groundAt(c.point.x, c.point.z, c.point.y + 0.3), c.point.z);
}
function bpos(c) {
  return c.body.mesh.position;
}
function shatter(b) {
  if (b.dead || warded(b)) return;
  const p = b.mesh.position.clone();
  const col = b.mats[0] ? b.mats[0].color.getHex() : 0xaaaaaa;
  killBody(b);
  burst(p, col, 40, 5, 0.9, 1);
  sndShatter(p);
  glow(p, 0xffffff, 1.4, 0.2);
  for (let i = 0; i < (b.kind === "dummy" ? 10 : 8); i++) {
    const s = Math.max(0.08, b.r * rand(0.28, 0.45));
    const m = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), toon(col));
    m.position.copy(p).add(new V3(rand(-0.2, 0.2), rand(-0.2, 0.3), rand(-0.2, 0.2)));
    const d = addBody(m, { h: s / 2, r: s * 0.55, kind: "debris", life: rand(4, 6), bounce: 0.3 });
    d.vel.set(rand(-4, 4), rand(2, 6), rand(-4, 4));
    d.av.set(rand(-8, 8), rand(-8, 8), rand(-8, 8));
  }
}
function stoneBlock(w, h, d, gp, yaw = 0, life) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), toon(0xb7ad9c));
  m.rotation.y = yaw;
  m.position.set(gp.x, gp.y - h / 2, gp.z);
  scene.add(shade(m));
  const s = addSolid(m, false);
  addCreation({ mesh: m, solid: s, life });
  rise(m, gp.y + h / 2, 0.35, s);
  burst(gp, 0xd9a35b, 24, 2.5, 0.7, 1.5);
  burst(gp, 0x8a7a62, 14, 1.6, 1.1, 0.6, 0.4);
  sndRise(gp);
  return m;
}
function conjure(m, life) {
  m.material = basic(0x9fd67a, { transparent: true, opacity: 0.6 });
  let t = 0;
  const ed = new THREE.LineSegments(
    new THREE.EdgesGeometry(m.geometry),
    new THREE.LineBasicMaterial({ color: 0xe6ffd9 }),
  );
  ed.raycast = () => {};
  m.add(ed);
  addFx((dt) => {
    t += dt;
    if (m.userData.gone) return false;
    m.material.opacity = life - t < 3 ? 0.6 * (0.55 + 0.45 * Math.sin(t * 16)) : 0.6;
    return true;
  });
}
function lightBlock(w, h, d, gp, yaw = 0, life = 20) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d));
  conjure(m, life);
  m.rotation.y = yaw;
  m.position.set(gp.x, gp.y - h / 2, gp.z);
  scene.add(m);
  const s = addSolid(m, false);
  addCreation({ mesh: m, solid: s, life });
  rise(m, gp.y + h / 2, 0.35, s);
  comboSeal("construct", gp, Math.max(w, d), 0.7);
  burst(gp, VC.Create, 24, 2.5, 0.7, 1.5);
  sndConjure(gp);
  return m;
}
function bolt(from, vel, color, onHit, size = 0.09, grav = 0) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(size, 10, 8), basic(color));
  m.position.copy(from);
  const halo = new THREE.Sprite(glowMat(color, 0.8));
  halo.scale.setScalar(size * 7);
  const streak = new THREE.Mesh(
    new THREE.ConeGeometry(size * 1.4, size * 17, 8),
    basic(color, {
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  const backward = new V3();
  m.add(streak);
  m.add(halo);
  scene.add(m);
  let life = 3;
  addFx((dt) => {
    life -= dt;
    vel.y -= grav * dt;
    const step = vel.length() * dt,
      hit = bodyAlong(m.position, tv1.copy(vel).normalize(), step + size);
    if (hit) m.position.addScaledVector(tv1, Math.max(0, hit.t - size));
    else m.position.addScaledVector(vel, dt);
    backward.copy(vel).normalize().negate();
    streak.position.copy(backward).multiplyScalar(size * 8.5);
    streak.quaternion.setFromUnitVectors(UP, backward);
    burst(m.position, color, 1, 0.3, 0.35, 0, 0.2);
    const gy = groundAt(m.position.x, m.position.z, m.position.y + 0.2);
    if (hit || m.position.y <= gy || life <= 0) {
      scene.remove(m);
      m.geometry.dispose();
      m.material.dispose();
      halo.material.dispose();
      streak.geometry.dispose();
      streak.material.dispose();
      if (life > 0) {
        sndHit(m.position);
        glow(m.position, color, 0.9, 0.25);
        onHit(m.position.clone(), hit && hit.body, vel.clone());
      }
      return false;
    }
    return true;
  });
}
const SPELLS = {
  Force: {
    name: "Force",
    mods: [
      {
        name: "Push",
        fn: (c) => {
          if (c.body) {
            shove(c.body, flatDir(c).multiplyScalar(10).setY(3));
            burst(bpos(c), VC.Force, 30, 3);
          } else {
            area(c.point, 1.8, (b) => shove(b, outward(b, c.point).multiplyScalar(7).setY(3)));
            wave(c.point, VC.Force, 1.8);
          }
        },
      },
      {
        name: "Pull",
        fn: (c) => {
          const to = c.origin;
          const pull = (b) => {
            const v = to.clone().sub(b.mesh.position);
            v.y = 0;
            const d = v.length();
            v.normalize()
              .multiplyScalar(Math.min(11, 3 + d * 1.1))
              .setY(4 + d * 0.15);
            shove(b, v);
          };
          if (c.body) {
            pull(c.body);
            burst(bpos(c), VC.Force, 30, 3);
          } else area(c.point, 1.8, pull);
        },
      },
      {
        name: "Lift",
        fn: (c) => {
          const up = (b) => {
            b.vel.y = Math.max(b.vel.y, 0) + 9;
            b.av.set(rand(-3, 3), rand(-3, 3), rand(-3, 3));
            b.flash = 0.3;
          };
          if (c.body) {
            up(c.body);
            burst(bpos(c), VC.Force, 30, 3, 0.8, 2);
          } else {
            area(c.point, 1.8, up);
            wave(c.point, VC.Force, 1.8);
          }
        },
      },
      {
        name: "Slam",
        fn: (c) => {
          const p = c.body ? bpos(c).clone() : groundPoint(c);
          if (c.body) c.body.vel.set(0, -24, 0);
          after(c.body ? 0.15 : 0, () => {
            const gp = new V3(p.x, groundAt(p.x, p.z, p.y), p.z);
            wave(gp, VC.Force, 3);
            burst(gp, VC.Force, 40, 4, 0.8, 1);
            area(gp, 3, (b, d) => {
              if (b !== c.body)
                shove(
                  b,
                  outward(b, gp)
                    .multiplyScalar(6 * (1 - d / 3) + 1)
                    .setY(4 * (1 - d / 3) + 1),
                );
            });
          });
        },
      },
    ],
  },
  Bind: {
    name: "Bind",
    mods: [
      {
        name: "Hold",
        fn: (c) => {
          const h = (b) => {
            b.hold = 7;
            b.float = 0;
            b.vel.multiplyScalar(0.1);
          };
          if (c.body) {
            h(c.body);
            burst(bpos(c), VC.Bind, 30, 2);
          } else {
            area(c.point, 1.6, h);
            wave(c.point, VC.Bind, 1.6);
          }
        },
      },
      {
        name: "Float",
        fn: (c) => {
          const f = (b) => {
            b.float = 9;
            b.hold = 0;
            b.vel.y = 1.6;
          };
          if (c.body) {
            f(c.body);
            burst(bpos(c), VC.Bind, 30, 2);
          } else {
            area(c.point, 1.6, f);
            wave(c.point, VC.Bind, 1.6);
          }
        },
      },
    ],
  },
  Shape: {
    name: "Shape",
    mods: [
      {
        name: "Wall",
        fn: (c) => {
          if (c.body) {
            const b = c.body,
              un = b.form === "slab";
            reshape(b, un ? null : "slab");
            burst(bpos(c), VC.Shape, 30, 2);
            return un ? "Shape undone" : "Flattened";
          }
          const gp = groundPoint(c),
            d = flatDir(c);
          const yaw = Math.round(Math.atan2(d.x, d.z) / (Math.PI / 2)) * (Math.PI / 2);
          stoneBlock(2.6, 1.9, 0.45, gp, yaw);
        },
      },
      {
        name: "Pillar",
        fn: (c) => {
          if (c.body) {
            const b = c.body,
              un = b.form === "beam";
            reshape(b, un ? null : "beam");
            burst(bpos(c), VC.Shape, 30, 2);
            return un ? "Shape undone" : "Stretched";
          }
          stoneBlock(0.9, 2.6, 0.9, groundPoint(c));
        },
      },
      {
        name: "Spikes",
        fn: (c) => {
          if (c.body) {
            const b = c.body,
              un = !!b.spikes;
            setSpikes(b, !un);
            b.flash = 0.3;
            burst(bpos(c), VC.Shape, 30, 2);
            return un ? "Spikes smoothed away" : "Spiked. Throw it at something";
          }
          const gp = groundPoint(c);
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2,
              m = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.95, 6), toon(0xb7ad9c));
            m.position.set(gp.x + Math.cos(a) * 1.2, gp.y - 0.5, gp.z + Math.sin(a) * 1.2);
            m.rotation.set(Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35);
            scene.add(m);
            rise(m, gp.y + 0.45, 0.12);
            after(1.4, () => {
              scene.remove(m);
              burst(m.position, 0xd9a35b, 6, 1);
            });
          }
          area(gp, 2.4, (b) => shove(b, outward(b, gp).multiplyScalar(2).setY(7)));
          wave(gp, VC.Shape, 2.4);
        },
      },
    ],
  },
  Reveal: {
    name: "Reveal",
    mods: [
      {
        name: "Glyphs",
        fn: (c) => {
          let n = 0;
          for (const m of murals) {
            const v = m.slab.position.clone().sub(c.origin);
            const d = v.length();
            if (d < 35 && v.normalize().angleTo(c.dir) < 0.55 && revealMural(m)) n++;
          }
          burst(c.point, VC.Reveal, 40, 2.5, 1, 0.5, 0.2);
          wave(groundPoint(c), VC.Reveal, 2);
          return n ? "Hidden runes revealed" : "Nothing hidden there";
        },
      },
      {
        name: "Pulse",
        fn: (c) => {
          const me = camera.getWorldPosition(new V3());
          const gp = new V3(me.x, player.position.y, me.z);
          wave(gp, VC.Reveal, 20, 1.2);
          area(me, 25, (b) => (b.flash = 2.5));
          let n = 0;
          for (const m of murals) if (m.slab.position.distanceTo(me) < 6 && revealMural(m)) n++;
          return n ? "Something answered the pulse" : "";
        },
      },
    ],
  },
  Create: {
    name: "Create",
    mods: [
      {
        name: "Crate",
        fn: (c) => {
          const m = makeCrate(0.6, 0x9fd67a);
          m.position
            .copy(c.point)
            .addScaledVector(c.normal, 0.5)
            .add(new V3(0, 1.2, 0));
          const b = addBody(m, { h: 0.3, r: 0.36 });
          addCreation({ body: b });
          burst(m.position, VC.Create, 30, 2);
        },
      },
      {
        name: "Platform",
        fn: (c) => {
          const gp = groundPoint(c);
          const m = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.2, 1.8));
          conjure(m, 15);
          m.position.set(gp.x, gp.y + 1.1, gp.z);
          m.scale.setScalar(0.01);
          scene.add(m);
          const s = addSolid(m, false);
          addCreation({ mesh: m, solid: s, life: 15 });
          let t = 0;
          addFx((dt) => {
            t += dt;
            const k = Math.min(1, t / 0.3);
            m.scale.setScalar(Math.max(0.01, k));
            syncSolid(s);
            return k < 1;
          });
          burst(m.position, VC.Create, 30, 2);
        },
      },
      {
        name: "Orb",
        fn: (c) => {
          const m = makeOrb();
          m.position
            .copy(c.point)
            .addScaledVector(c.normal, 0.4)
            .add(new V3(0, 0.8, 0));
          const b = addBody(m, { h: 0.18, r: 0.2, kind: "orb", bounce: 0.85 });
          b.vel.set(rand(-1, 1), 3, rand(-1, 1));
          addCreation({ body: b });
          burst(m.position, VC.Create, 30, 2);
        },
      },
    ],
  },
  Break: {
    name: "Break",
    mods: [
      {
        name: "Shatter",
        fn: (c) => {
          if (c.body) {
            shatter(c.body);
            return;
          }
          if (c.creation) {
            removeCreation(c.creation);
            return;
          }
          burst(c.point, VC.Break, 20, 2);
          return "Nothing to break";
        },
      },
      {
        name: "Unmake",
        fn: (c) => {
          let best = null,
            bd = 3.5;
          for (const cr of creations) {
            const d = creationPos(cr).distanceTo(c.point);
            if (d < bd) {
              bd = d;
              best = cr;
            }
          }
          if (best) {
            removeCreation(best);
            return;
          }
          burst(c.point, VC.Break, 20, 2);
          return "Nothing made nearby";
        },
      },
    ],
  },
  "Force+Bind": {
    name: "Tether",
    mods: [
      {
        name: "Yank",
        fn: (c) => {
          if (!c.body) return "Nothing to tether";
          releaseTether();
          tethered = c.body;
          tetherRef = c.ref;
          c.body.tether = 12;
          c.body.hold = 0;
          c.body.float = 0;
          tetherFilament(
            () => bpos(c),
            () => refRay(c.ref).pos,
            () => tethered === c.body && !c.body.dead,
          );
          burst(bpos(c), VC.Bind, 30, 2);
          return "Swing it, then press trigger to throw";
        },
      },
      { name: "Grapple", fn: (c) => grappleTo(c) },
    ],
  },
  "Force+Shape": {
    name: "Quake",
    mods: [
      {
        name: "Ring",
        fn: (c) => {
          const gp = groundPoint(c);
          comboSeal("fault", gp, 6.4, 0.72);
          after(0.12, () => wave(gp, VC.Force, 5, 0.7));
          burst(gp, 0xd9a35b, 60, 5, 1, 2);
          area(gp, 5, (b, d) =>
            shove(
              b,
              outward(b, gp)
                .multiplyScalar(6 * (1 - d / 5) + 1)
                .setY(7 * (1 - d / 5) + 2),
            ),
          );
        },
      },
      {
        name: "Fault",
        fn: (c) => {
          const me = camera.getWorldPosition(new V3());
          const d = flatDir(c);
          for (let i = 0; i < 7; i++)
            after(i * 0.07, () => {
              const p = me.clone().addScaledVector(d, 1.5 + i * 0.9);
              p.y = groundAt(p.x, p.z, me.y);
              comboSeal("fault", p, 1.9, 0.32);
              burst(p, 0xd9a35b, 14, 3, 0.7, 2);
              area(p, 1.1, (b) => shove(b, d.clone().multiplyScalar(3).setY(8)));
            });
        },
      },
    ],
  },
  "Force+Create": {
    name: "Barrage",
    mods: [
      {
        name: "Volley",
        fn: (c) => {
          for (let i = 0; i < 5; i++)
            after(i * 0.09, () => {
              const tgt = (c.body && !c.body.dead ? bpos(c) : c.point)
                .clone()
                .add(new V3(rand(-0.25, 0.25), rand(-0.1, 0.3), rand(-0.25, 0.25)));
              const v = tgt.sub(c.origin).normalize().multiplyScalar(22);
              bolt(c.origin.clone(), v, VC.Force, (p, b, vel) => {
                burst(p, VC.Force, 14, 2.5);
                if (b) shove(b, vel.normalize().multiplyScalar(4).setY(2));
              });
            });
        },
      },
      {
        name: "Rain",
        fn: (c) => {
          const gp = groundPoint(c);
          for (let i = 0; i < 14; i++)
            after(i * 0.08, () => {
              const s = gp.clone().add(new V3(rand(-2.5, 2.5), 14, rand(-2.5, 2.5)));
              bolt(
                s,
                new V3(rand(-1, 1), -20, rand(-1, 1)),
                VC.Create,
                (p, b) => {
                  burst(p, VC.Create, 12, 2.5, 0.6, 1);
                  if (b) shove(b, new V3(rand(-2, 2), 4, rand(-2, 2)));
                },
                0.08,
              );
            });
        },
      },
    ],
  },
  "Force+Break": {
    name: "Detonate",
    mods: [
      {
        name: "Burst",
        fn: (c) => {
          const p = c.body ? bpos(c).clone() : c.point.clone();
          if (c.body) shatter(c.body);
          comboSeal("detonate", new V3(p.x, groundAt(p.x, p.z, p.y), p.z), 4.4, 0.55);
          glow(p, 0xff5d81, 3.4, 0.32);
          burst(p, VC.Break, 70, 6, 0.9, 1);
          burst(p, VC.Force, 40, 4, 0.7);
          area(p, 3.5, (b, d) =>
            shove(
              b,
              outward(b, p)
                .multiplyScalar(10 * (1 - d / 3.5) + 1)
                .setY(5 * (1 - d / 3.5) + 1),
            ),
          );
        },
      },
    ],
  },
  "Bind+Shape": {
    name: "Cage",
    mods: [
      {
        name: "Cage",
        fn: (c) => {
          const center = c.body ? bpos(c).clone() : c.point.clone();
          const gp = new V3(center.x, groundAt(center.x, center.z, center.y), center.z);
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2,
              m = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.4, 6), toon(0x8fa3c0));
            m.position.set(gp.x + Math.cos(a) * 0.8, gp.y - 1.2, gp.z + Math.sin(a) * 0.8);
            scene.add(m);
            addCreation({ mesh: m, life: 9 });
            rise(m, gp.y + 1.2, 0.3);
          }
          area(center, 1.0, (b) => {
            b.hold = 9;
            b.vel.set(0, 0, 0);
          });
          comboSeal("cage", gp, 1.35, 0.85);
          burst(gp, VC.Bind, 40, 2.5, 0.8, 1);
        },
      },
    ],
  },
  "Shape+Create": {
    name: "Construct",
    mods: [
      {
        name: "Steps",
        fn: (c) => {
          const me = camera.getWorldPosition(new V3());
          const d = flatDir(c);
          const base = player.position.y;
          for (let k = 1; k <= 6; k++)
            after(k * 0.08, () => {
              const p = me.clone().addScaledVector(d, 0.6 + k * 0.75);
              const gp = new V3(p.x, 0, p.z);
              const h = base + k * 0.42;
              lightBlock(1.2, h, 0.75, gp, Math.atan2(d.x, d.z));
            });
        },
      },
      {
        name: "Tower",
        fn: (c) => {
          const me = camera.getWorldPosition(new V3());
          lightBlock(1.6, player.position.y + 2.6, 1.6, new V3(me.x, 0, me.z));
          return "Hold on";
        },
      },
    ],
  },
  "Reveal+Create": { name: "Wisp", mods: [{ name: "Seek", fn: (c) => wisp(c) }] },
  "Reveal+Break": {
    name: "Dispel",
    mods: [
      {
        name: "Dispel",
        fn: (c) => {
          const p = c.point;
          for (const cr of [...creations]) if (creationPos(cr).distanceTo(p) < 8) removeCreation(cr);
          area(p, 8, (b) => {
            b.hold = b.float = b.wellT = 0;
          });
          releaseTether();
          comboSeal("dispel", groundPoint(c), 9.6, 0.95);
          burst(p, 0xffffff, 50, 4, 0.9, 1);
        },
      },
    ],
  },
  "Force+Shape+Create": { name: "Meteor", mods: [{ name: "Fall", fn: (c) => meteor(c) }] },
  "Force+Bind+Shape": { name: "Gravity Well", mods: [{ name: "Well", fn: (c) => well(c) }] },
};
const FIZZLE = {
  "Bind+Break": "Bind and Break cancel each other out.",
  "Create+Break": "Made and unmade in one breath.",
  "Force+Reveal": "You cannot push what you have only seen.",
};

function grappleTo(c) {
  if (!c.point) return "Nothing to grab";
  const d = flatDir(c);
  let land = null;
  const inside = c.point.clone().addScaledVector(d, 0.5);
  const top = groundAt(inside.x, inside.z, c.point.y + 0.7);
  if (c.normal.y > 0.5) land = new V3(c.point.x, groundAt(c.point.x, c.point.z, c.point.y + 0.3), c.point.z);
  else if (top > 0 && top > c.point.y - 0.8) land = new V3(inside.x, top, inside.z);
  else {
    const back = c.point.clone().addScaledVector(d, -0.5);
    land = new V3(back.x, groundAt(back.x, back.z, c.point.y + 0.3), back.z);
  }
  const cw = camera.getWorldPosition(new V3());
  const off = new V3(cw.x - player.position.x, 0, cw.z - player.position.z);
  const to = new V3(land.x - off.x, land.y, land.z - off.z);
  if (to.distanceTo(player.position) > 30) return "Too far";
  grap = { from: player.position.clone(), to, t: 0, dur: 0.35 + to.distanceTo(player.position) * 0.025 };
  burst(c.point, VC.Bind, 30, 2);
  const grapple = grap;
  tetherFilament(
    () => c.point,
    () => refRay(c.ref).pos,
    () => grap === grapple,
  );
  sndZip(grap.dur);
}
function wisp(c) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 8), basic(0xfff6a0));
  m.position.copy(c.origin).addScaledVector(c.dir, 0.4);
  scene.add(m);
  const orbit = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.022, 6, 36), basic(0xffcf78));
  const lantern = new THREE.Sprite(glowMat(0xffc866, 0.68));
  lantern.scale.setScalar(1.1);
  m.add(orbit, lantern);
  const target = murals
    .filter((x) => !x.revealed)
    .sort((a, b) => a.front.distanceTo(m.position) - b.front.distanceTo(m.position))[0];
  const goal = target ? target.front.clone() : c.point.clone().setY(Math.max(1.3, c.point.y + 1));
  let t = 0,
    phase = "seek",
    ot = 0;
  addFx((dt) => {
    t += dt;
    orbit.rotation.set(t * 2.8, t * 3.7, 0);
    burst(m.position, 0xfff6a0, 1, 0.2, 0.6, 0, 0.1);
    if (phase === "seek") {
      const d = goal.clone().sub(m.position),
        L = d.length();
      if (L < 0.5 || t > 16) {
        phase = "orbit";
        if (target) revealMural(target);
      } else m.position.addScaledVector(d.normalize(), Math.min(L, 4.5 * dt));
    } else {
      ot += dt;
      m.position.set(
        goal.x + Math.cos(ot * 3) * 0.6,
        goal.y + Math.sin(ot * 2) * 0.2,
        goal.z + Math.sin(ot * 3) * 0.6,
      );
      if (ot > 6) {
        removeSpellVisual(orbit);
        lantern.material.dispose();
        removeSpellVisual(m);
        burst(m.position, 0xfff6a0, 30, 2);
        return false;
      }
    }
    return true;
  });
  return target ? "It drifts toward something hidden" : "Nothing hidden is left";
}
function meteor(c) {
  const gp = groundPoint(c);
  const start = gp.clone().add(new V3(5, 26, -4));
  const impact = gp.clone().setY(gp.y + 0.7);
  const trailDirection = start.clone().sub(impact).normalize();
  const flame = meteorFlame(trailDirection);
  const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.8, 0), toon(0x8a7f74));
  m.material.emissive = new THREE.Color(0x662200);
  m.position.copy(start);
  scene.add(m);
  let t = 0;
  sndMeteorFall(gp);
  addFx((dt) => {
    t += dt / 0.9;
    const k = Math.min(1, t);
    m.position.lerpVectors(start, impact, k * k);
    flame.position.copy(m.position).addScaledVector(trailDirection, 2.8);
    flame.material.uniforms.phase.value = k;
    m.rotation.x += dt * 4;
    burst(m.position, 0xff8a3d, 4, 1.2, 0.6, 1, 0.3);
    if (k < 1) return true;
    removeSpellVisual(m);
    removeSpellVisual(flame);
    sndBoom(gp);
    flash(gp, 0xff8a3d, 6, 0.9);
    glow(gp.clone().setY(gp.y + 1), 0xffb060, 9, 0.5);
    wave(gp, VC.Force, 7, 0.8);
    after(0.1, () => wave(gp, VC.Shape, 6, 0.9));
    burst(gp, 0xff8a3d, 100, 8, 1.2, 3);
    burst(gp, 0xd9a35b, 60, 5, 1, 2);
    area(gp, 7, (b, d) => {
      if (d < 1.3 && b.kind !== "boulder") shatter(b);
      else
        shove(
          b,
          outward(b, gp)
            .multiplyScalar(12 * (1 - d / 7) + 2)
            .setY(8 * (1 - d / 7) + 2),
        );
    });
    const r = new THREE.Mesh(new THREE.IcosahedronGeometry(0.7, 0), toon(0x8a7f74));
    r.position.set(gp.x, gp.y + 0.7, gp.z);
    const b = addBody(r, { h: 0.6, r: 0.75, kind: "boulder", bounce: 0.1, life: 30 });
    addCreation({ body: b });
    return false;
  });
}
function well(c) {
  const center = groundPoint(c).add(new V3(0, 1.3, 0));
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.25, 16, 12), basic(0x2a1f55));
  core.position.copy(center);
  scene.add(core);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.6, 0.03, 6, 40),
    basic(0x8a6bff, { transparent: true, blending: THREE.AdditiveBlending }),
  );
  ring.position.copy(center);
  scene.add(ring);
  const spiral = wellSpiral(center);
  let t = 0;
  sndWell(center);
  addFx((dt) => {
    t += dt;
    spiral.update(t);
    core.scale.setScalar(1 + Math.sin(t * 10) * 0.15);
    ring.rotation.x += dt * 3;
    ring.rotation.y += dt * 2;
    for (const b of bodies) {
      if (b.dead || b.tether > 0 || warded(b)) continue;
      const p = b.mesh.position;
      const to = center.clone().sub(p);
      if (to.length() < 7.5) {
        b.wellT = 0.15;
        b.hold = 0;
        const tang = new V3(-to.z, 0, to.x).normalize().multiplyScalar(2.5);
        b.vel.lerp(to.multiplyScalar(2.2).add(tang), 1 - Math.exp(-dt * 3));
      }
    }
    const a = rand(0, Math.PI * 2),
      p = center.clone().add(new V3(Math.cos(a) * 5, rand(-1, 1.5), Math.sin(a) * 5));
    burst(p, 0x8a6bff, 1, 0.1, 0.8, 0, 0);
    if (t < 4.5) return true;
    removeSpellVisual(core);
    removeSpellVisual(ring);
    spiral.dispose();
    VSND.Force(center, 0);
    flash(center, 0x8a6bff, 3, 0.5);
    wave(center.clone().setY(center.y - 1.3), "#8a6bff", 4, 0.6);
    burst(center, 0x8a6bff, 60, 5, 0.9);
    area(center, 3.5, (b) => {
      b.wellT = 0;
      shove(b, outward(b, center).multiplyScalar(8).setY(4));
    });
    return false;
  });
}
