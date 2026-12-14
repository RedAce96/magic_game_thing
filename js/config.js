// Shared constants: verbs and their colours, ring layout, practice-yard layout, scratch vectors.
const $ = (id) => document.getElementById(id);
const rand = (a, b) => a + Math.random() * (b - a);
const V3 = THREE.Vector3;
const UP = new V3(0, 1, 0);
const VERBS = ["Force", "Bind", "Shape", "Reveal", "Create", "Break"];
const VC = {
  Force: "#ff9663",
  Bind: "#ffc64e",
  Shape: "#70e5ec",
  Reveal: "#b69aff",
  Create: "#67ecad",
  Break: "#ff779e",
};
// The spell grammar (grammar.js): on unless the page is opened with ?classic.
const GRAMMAR = !new URLSearchParams(location.search).has("classic");
const MOD_SLOTS = [0, 1, 5, 2, 4];
const SLOT_R = 0.115,
  SLOT_SIZE = 0.075,
  SELECT_R = 0.07,
  RING_DELAY = 0.18;
// Practice-yard layout, shared by the props and by the grass that keeps clear of them.
const LEDGE = { x: -6.5, z: -9.5 };
const PROP_SPOTS = {
  dummy: [
    [-2, -5],
    [0, -6.5],
    [2.2, -5],
    [-4.5, -7],
  ],
  crate: [
    [-3.5, -3],
    [-4.4, -3.6],
    [-3.2, -4.1],
    [4, -2.5],
    [4.8, -3.3],
  ],
  barrel: [
    [3.3, -4.6],
    [-1, -8.5],
  ],
};
let alwaysRings = false;
// Two-ring test, switched on from the launch panel (or ?rings=2 in the address) and remembered between visits.
// Two upright rings cross like an X seen from above, each turned 45 degrees from the face. They share the slot
// at the top and the one at the bottom, so there are ten in all, at least 60 degrees apart. The verb ring's right
// side swings away from you; the second ring's right side swings toward you, and its four own slots are
// placeholders with no spells yet. Everything is drawn larger.
let TWO_RINGS = new URLSearchParams(location.search).get("rings") === "2";
try {
  TWO_RINGS = TWO_RINGS || localStorage.getItem("runerings.tworings") === "1";
} catch (e) {}
// second-ring slots: angle round the ring in degrees from its top, and a name
const RING2_SLOTS = [
  [60, "Up right"],
  [120, "Down right"],
  [240, "Down left"],
  [300, "Up left"],
];
const RING2_SCALE = 1.4,
  RING2_DISC = 0.75,
  RING2_WIDE = 1.12, // the two rings are squat: wider than a circle and not as tall
  RING2_TALL = 0.82,
  LEAN = Math.SQRT1_2;
const RING2_COLOR = "#b9a4ff";
const tv1 = new V3(),
  tv2 = new V3(),
  tq = new THREE.Quaternion();
