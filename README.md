# magic_game_thing

Rune Rings: a WebXR prototype of a radial "verb" magic system for VR.

Hold the trigger and drag your hand into a rune to pick a verb (Force, Bind, Shape, Reveal, Create, Break), drag again to pick its form, or drag down into **Chain** to add another verb (up to three). Pause to see the currents. Reach partway toward a spell to see its name and watch loose sparks gather into an animated charm. Pull back to let the sparks drift away. Release to cast; your other hand aims. Combos are hidden: some fizzle, and blank stone slabs in the garden show recipes when hit with Reveal.

Cast **Reveal** toward open sky to summon the Moon Tide. Aim with your other hand in VR or look up on desktop.

Play it at https://camodeny.github.io/magic_game_thing/ in the Quest browser and press **Enter VR**. On desktop, select **Enter garden** to play with a mouse. Use **Menu** or **Esc** to return to the launch screen. **Controls & settings** includes the casting guide, sound, ring visibility, and garden reset.

Tick **Two-ring test** on the launch panel (or add `?rings=2` to the address) to try the two-ring test: two upright verb rings cross like an X seen from above, sharing the top and bottom slots, and the second ring's four own slots are placeholders (VR only).

## Two-ring spell weaving

Turn on both **Spell weaving · prototype** and **Two-ring test** at launch for ten verbs. Reveal at the top and Break at the bottom belong to both rings. Create, Shape, Transform and Divide change matter. Force, Bind, Animate and Influence change its behavior. Force moves the creation, while Influence affects nearby props. Open the spellbook with B or Y for the full list.

Hold the trigger through any number of verb and form pairs. Release to cast, or aim at a creation and cast another pair to edit it. Start with **Create → Stone**, add **Shape → Plane**, then **Bind → Self**. Look down, aim with your other hand and cast **Force → Lift** to ride the platform. **Break → Undo** reverses one edit. **Break → Dispel** removes a creation. Up to ten creations can be active at once.

Try **Create → Light**, **Divide → Duplicate**, **Animate → Orbit**, **Bind → Self**. Pause after Duplicate to count from two to eight with notes and haptics. Continue to the next verb to lock the count, or release to cast. Copies share one editable spell. Aim at any copy or the central diamond.

**Order doesn't matter.** Each pair sets its own part of the spell, and no pair quietly undoes another: Freeze makes something ice without stopping its orbit, and Push no longer unbinds it. Pairs that depend on the whole weave (merging, which way a kick goes, Line or Ring on a single piece) are settled after every pair is read. Two pairs that set the same part (Harden then Soften, two materials) still go to the last one. Break → Sever clears bindings, motion, fields and spin.

**Bind is the reference.** Whatever a creation is bound to is what it rests at, orbits, follows and springs back to, and what forces push from:

- **Orbit** circles what it's bound to: Bind → Self orbits you (walls face outward like a shield), Bind → Target orbits that object. Unbound copies circle their own centre.
- **Follow** trails what it's bound to (you by default). **Seek** hunts the bound object, or the object nearest you with Bind → Self.
- **Push** sends a creation away from its reference and **Pull** draws it in (toward you when unbound). A flick sets the direction outright.
- A bound creation is on a tie: kick it and it flies out, slows, and comes back, like a boomerang. Binding a creation draws it in from where it is. An unbound creation drifts after a kick until drag stops it.

**Merge.** **Bind → Together** fuses copies into one piece with their combined volume, so four copies merged are about 1.6× the size, and Split then Together gets the original back. On a single piece it absorbs the nearest creation within 3 m.

**Weave the world.** Leave out Create and aim at something that isn't a creation, and the weave changes the world instead. Aim at an object and the weave lands on it. Aim at open ground and Bind picks an area: **Ground** is 2 m at the cursor and **Self** is 2.5 m around you. Bind is still the reference, so **Force → Pull + Bind → Self** aimed at a crate pulls it to you. Transform grows, shrinks, hardens (heavier), softens (lighter) or freezes; Force pushes, pulls, lifts, spins or compresses; Influence magnetizes, repels, slows or speeds up; Shape makes a slab, a beam or the original form; Break shatters or dispels. **Transform → Freeze + Bind → Ground** freezes what's there and leaves a slick ice patch for 20 s. Objects marked as warded turn the spell aside. Reveal on an object reads its enchantments.

**Repeats weaken.** The same form on the same thing (an object, a creation, or one patch of ground) works at full strength twice, then at half, a quarter and so on, whether the repeats come in one weave or several. Each use wears off over 12 s. The sealed circle shows a weakened rune small and faded.

**Seal the cast with the grip.** After choosing a form, keep holding the trigger and squeeze the casting hand's grip (hold G on desktop). The rings fold into a magic circle held in front of that hand, and the casting hand now aims. The circle is drawn from the spell: the band takes the material's colour, each pair adds a rune in its verb's colour, the centre figure follows the shape with one node per copy, and the band turns with the spell's motion. A small live model of the result turns at the centre. If the weave would fizzle, the circle greys out and shakes. Release the trigger to cast, or open the grip to bring the rings back and add more pairs.

While sealed, move the casting hand to tune the last form. Vary hand spacing for Plane, Grow, Shrink, Compress or Orbit. Twist for Spin, flick for Push or Pull (the creation travels the way you flick), or draw a Line for copies. **Reveal → Hidden** aimed into clear sky calls the Moon Tide.

## Blender assets

The game loads the committed `assets/garden.glb` directly. It contains the owl guardian, chest, lotus crock, gate and cottage. The models share baked vertex colors with short-range ambient occlusion. To regenerate them with Blender 5.3, run this from the project root.

```sh
blender --background --factory-startup --python-exit-code 1 --python art/garden.py
```

On macOS use `/Applications/Blender.app/Contents/MacOS/Blender` if the command line shortcut cannot find Blender's Python runtime.

## Code layout

There is no build step. `index.html` loads three.js r128 from a CDN, imports and initialises the [Rapier](https://rapier.rs) physics engine (`@dimforge/rapier3d-compat`, WebAssembly) from jsDelivr, then adds the game scripts in `js/` in order. They are plain (non-module) scripts sharing one global scope, so code that runs while a file loads can only use what earlier files declare.

| File               | What it holds                                                             |
| ------------------ | ------------------------------------------------------------------------- |
| `js/config.js`     | Verbs and colours, ring layout, garden layout                             |
| `js/atmosphere.js` | Shared lighting palette and garden animation time                         |
| `js/render.js`     | Renderer, scene, sun and shadows, toon shading                            |
| `js/sky.js`        | Crescent moon, stars and drifting clouds                                  |
| `js/terrain.js`    | Terrain height function, ground mesh, height sampling                     |
| `js/physics.js`    | Rapier world, terrain heightfield, player collider, stepping, ray queries |
| `js/orchard.js`    | Wishing trees, houses, lanterns and instanced scenery                     |
| `js/glades.js`     | Lantern trails, four outer gardens and their spell reactions              |
| `js/wonder.js`     | Floating gardens, lantern koi, moths and walking blossoms                 |
| `js/tide.js`       | Moon Tide sky event and its music                                         |
| `js/spirits.js`    | Lantern hares, falling petals and scenery animation                       |
| `js/vegetation.js` | Path, compass floor, meadow, blossoms and mushrooms                       |
| `js/solids.js`     | Solids to stand on (box colliders that follow their meshes), the ledge    |
| `js/effects.js`    | Particles and timed effects                                               |
| `js/audio.js`      | Synthesized, spatialized sound                                            |
| `js/bodies.js`     | Rapier rigid bodies for props, spell states, Shape reshaping, creations   |
| `js/spellbook.js`  | Rune glyphs, spellbook, hidden murals                                     |
| `js/spells.js`     | The spell table: what every verb and combo does                           |
| `js/properties.js` | Property states (friction, polarity, heat), fire, and the 3-change budget |
| `js/puzzles.js`    | Puzzle areas (the Lodestone Run), heavy and fixed bodies                  |
| `js/input.js`      | Tether and grapple, controllers, mouse and keyboard                       |
| `js/relics.js`     | Procedural spell models and particle targets                              |
| `js/orbs.js`       | Spell particle shaders and flowing aurora ribbons                         |
| `js/casting.js`    | The rune rings and casting flow                                           |
| `js/main.js`       | Page buttons and the frame loop                                           |

Spells never call Rapier directly. They read `b.mesh.position`, write `b.vel` and `b.av`, and set the spell timers (`hold`, `float`, `tether`, `wellT`) and flags (`stuck`, `mass`, `fixed`, property states). `updateBodies` in `js/bodies.js` copies those into Rapier before each step and reads the results back.

Follow the lantern paths to Starfall Court, Bellwood, Buttoncap Village and Lotus Spring. Cast near a landmark to stir its lights.

The garden is procedural. The launch view uses a separate camera. Entering the garden returns to the player camera without moving the XR rig.

Format with `npx prettier --write .`.

Every spell is a placeholder for playtesting the feel of the rings.
