# Development Log

## Current State & Next Up

### Current State
* **Status:** Pass 7 complete & visually verified (auto-enter shop circle & `Exit Shop` UI, pond **Jump** replacing Dash with boat-wobble attack interrupts and **Boat-Slam Finisher** for all fish, experimental **Pig Helicopter Rescue** animation toggleable in Debug Menu, and scoped browser testing guidelines in `AGENTS.md`).
* **What Works:**
  * Octagonal low-poly diorama pond (`src/world/pond.ts`, `src/world/levelManager.ts`) matching Tinh Hoang's flat-shaded gradient aesthetic ([ART_REFERENCE.md](./ART_REFERENCE.md)).
  * Animated translucent turquoise water surface, warm sandy pond bed, exposed boulders with foam rings & moss caps, tiered mint-emerald grass banks, segmented palms, confetti-leaf trees, bobbing lily pads with lotus blooms, drifting flat-bottomed clouds, and ambient floating leaf shards.
  * Articulated player fish (`src/entities/fish.ts`, `src/assets/fishModels.ts`) — starts as a marigold-orange koi and can transform into a river **Catfish** (broad shovel head, 6 backward-swept animated barbels, forked tail, dedicated Catfish stage names) via **Tuna Maki**. Species-specific `2×` damage upgrades: the **Koi** bolts on gleaming chomping **fur-trap Iron Jaws**, while the **Catfish** straps on a bolted **Tesla Coil & Battery Rig** with pulsing cyan energy rings, crackling brass electrodes, jagged lightning-bolt attacks, electric spark bursts, and high-voltage zap SFX (`src/audio.ts`, `src/entities/effects.ts`). Smooth steering, turning bank, speed-linked tail wag, obstacle slide-off, arcing pond **Jump** (`Space` / `Shift`) that leaps out of the water (wobbling boats and interrupting enemy attacks when jumping inside an enemy's attack zone, and launching a **Boat-Slam Finisher** onto near-death boats to crush and sink them for both Koi and Catfish), lunge attack (`Left Click` or `F`), **5-HP health system** (knockback, invulnerability frames, color-coded HUD pips, `+1 HP` heal on golden pellets, belly-up death animation, and **Belly Up! Respawn modal** with animated 3D trophy vignette reflecting your active fish & species upgrade), and 5 growth stages.
  * **Territorial Fisherman in a Boat** (`src/entities/boat.ts`, `src/assets/daleModel.ts`): wooden boat with red-and-white bow cooler, compact stern outboard motor (vintage striped cowling, tiller handle, steering pivot, spinning 3-blade propeller, and prop-wash wake), and an articulated Dale Gribble-inspired fisherman (orange trucker cap, aviator sunglasses, maroon overshirt, glowing cigarette with rising smoke puffs, 3-segment flexing rod & 6-segment catenary line). Navigates via look-ahead tangential obstacle avoidance and turn-rate-damped heading. Sinking the boat bursts **3 collectible wriggling Gummy Worms** (`src/entities/worms.ts`) into the pond alongside `+3` bonus pellets and a respawn timer.
  * **Chef Tako's Sushi Stall** (`src/entities/shop.ts`, `src/assets/squidModel.ts`, `src/scenes/shopPortraitScene.ts`): wooden pier shack on the pond edge with striped red/white awning, swaying glowing lanterns, Tuna Maki & Iron Jaws counter displays, glowing dock interaction circle (swimming into the circle automatically opens the shop, with an **Exit Shop** button and zone-exit hysteresis to prevent immediate re-triggering), an animated 8-tentacle **Sushi Chef Squid** NPC, and a live animated 3D shop portrait (sharing `sharedPortraitRenderer`). Combat & enemy attacks suspend cleanly while shopping, with a `0.9s` post-shop grace window.
  * **Adaptive Lo-Fi Ambient Web Audio Music & Punchy SFX** (`src/audio.ts`): slow, detuned Rhodes-style major-9th/7th chords crossfading smoothly into brooding Phrygian/minor drones and underwater heartbeat pulses in combat, paired with a dedicated dry SFX bus, master limiter, and crisp water/jump/wobble/finisher/wood/reel/metallic/gummy/shop/chopper SFX.
  * Expandable top-right **Debug Menu** (`src/ui/debugMenu.ts`, gated by `SHOW_DEBUG_MENU` in `src/game/gameApp.ts`) for switching fish, toggling Iron Jaws, toggling the experimental **Pig Helicopter Rescue** (`src/entities/pigRescue.ts`, `src/assets/pigChopperModel.ts`, default On), and adding pellets/worms; 4 ambient minnows, respawning golden pellets, ripple/splash/splinter VFX, and zero-allocation follow/orbit camera (`src/camera.ts`).

### TODO List (Next Up — Full Game Expansion)
1. [ ] **Menus (Title, Pause & Level Select):** Add a title screen, pause menu (`Esc`), and level selector in `src/ui/` wired through `GameApp.setMode()` (`menu | playing | paused`).
2. [ ] **More Levels / Biomes:** Add new `LevelDefinition` entries in `src/data/levelCatalog.ts` (distinct palettes/lighting, obstacle layouts, shop placements, and enemy patrol routes) selectable via `LevelManager.load()`.
3. [ ] **More Player Fish Types:** Add new species to `src/data/fishCatalog.ts` and `src/assets/fishModels.ts` (unique silhouettes, stage titles, and stat tradeoffs).
4. [ ] **More Enemies:** Implement additional `Enemy` classes in `src/entities/` (e.g., kayak angler, snapping turtle, wading heron, or boss boat) registered via `EnemyManager` / `LevelManager`.
5. [ ] **More Player Upgrades:** Expand `src/data/upgradeCatalog.ts` with additional shop upgrades (speed/jump mods, armor/HP boosts, active abilities, visual attachments) rendered automatically in `ShopModal`.
6. [ ] **Rendering & Pool Optimizations (Phase 4):** Batch static pond scenery (`InstancedMesh` / `mergeGeometries`) and pool `PondEffects` particles/ripples before building larger levels.
7. [ ] **Hide Debug Menu for Release:** Flip `SHOW_DEBUG_MENU` to `false` (or gate behind a dev hotkey / URL flag) before shipping.

### Future Backlog Ideas
* [ ] Additional fish-specific finisher animations beyond the default boat-slam crush.
* [ ] Underwater diving / depth control (`Q`/`E` or vertical pitch) with underwater bubbles and caustics.
* [ ] Skimming dragonflies or surface bugs to chase and leap for bonus points.
* [ ] Time-of-day lighting toggle (sunny midday, golden sunset, lantern-lit twilight).
* [ ] Optional Blender `.glb` asset pipeline for custom hero fish or diorama props.

---

## Milestones

### 2026-12-24 — Pass 7d: Species-Specific Fish Upgrades (Koi Iron Jaws vs. Catfish Tesla Coil)
* **Built:**
  * Differentiated damage upgrades per fish species via `targetFish` in `src/data/upgradeCatalog.ts`: **Iron Jaws** (`6` Worms) is now exclusive to the **Koi**, and a new **Tesla Coil** (`6` Worms) upgrade is exclusive to the **Catfish** (both grant `+1` damage / `2×` total and `+0.33` attack reach).
  * Built `buildTeslaCoilRig()` in `src/assets/fishModels.ts` (Option 2: forged-iron harness straps with side buckles, bolted yellow/black heavy-duty battery cell & power lead, wound copper Tesla spire with pulsing glowing electric-cyan rings, rotating 3-sphere brass electrode crown, sporadic idle lightning crackle, and explosive forked forward lightning discharge on attack), shared across `PlayerFish` and `TrophyCatchScene` (`src/scenes/trophyScene.ts`).
  * Added jagged electric spark bursts (`spawnElectricBurst()` in `src/entities/effects.ts`), high-voltage zap & boat-shock Web Audio SFX (`src/audio.ts`), species-aware equipped/owned labels in `ShopModal` (`src/ui/shopModal.ts`), and side-by-side `Jaws` / `Tesla` Debug Menu toggles (`src/ui/debugMenu.ts`).

### 2026-12-24 — Pass 7c: Experimental Pig Helicopter Rescue Animation (`c663a20`)
* **Built:**
  * Added tactical utility helicopter, deadpan aviator-shades pig pilot, and articulated 3-prong mechanical grappling claw builders in `src/assets/pigChopperModel.ts`, plus an articulated full-body `buildSwimmingDaleRig()` in `src/assets/daleModel.ts` and new olive/yellow/pig palette tokens in `src/palette.ts`.
  * Implemented `PigHelicopterRescue` (`src/entities/pigRescue.ts`, owned & disposed by `LevelManager`): when a fisherman's boat sinks (via regular attack or Boat-Slam Finisher), Dale resurfaces and frantically treads water while a pig-piloted tactical utility helicopter banks in from off-screen (oriented in a 3/4 view toward the live camera so the pig pilot and winch bay stay clearly readable), lowers a 3-prong grappling claw on a winch cable, snaps onto Dale, hoists him dangling & kicking out of the pond, and flies him off-screen with rotor-wash ripples, water splashes, and procedural rotor/claw/hoist Web Audio SFX (`src/audio.ts`).
  * Added an **Experimental — Pig Rescue: On / Off** toggle (defaulting to **On**) in `src/ui/debugMenu.ts` wired through `GameApp` (`src/game/gameApp.ts`), plus optional `suppressDeathProp()` on `Enemy`/`FishermanBoat` so no duplicate floating cap appears during the rescue.
* **Verified:** Passed `npm run build` and scoped browser check confirming the Debug Menu toggle, zero console errors, Dale resurfacing, chopper hover, and claw hoist.

### 2026-12-24 — Pass 7b: Pond Jump, Attack Interrupts & Boat-Slam Finisher (`cc0dd4d`)
* **Built:**
  * Replaced **Dash** with **Jump** (`Space` / `Shift`) in `src/entities/fish.ts`, `src/game/gameApp.ts`, `src/ui/hud.ts`, and `src/audio.ts`: all fish types now launch in a parabolic leap out of the pond with pitch-up takeoff, airborne tail flick, dive-in re-entry, takeoff/splashdown ripples & splashes, and water-breach/plunge SFX.
  * Added generic jump-interaction and finisher hooks to `Enemy` (`src/entities/enemy.ts`), `EnemyManager` (`src/entities/enemyManager.ts`), and `FishermanBoat` (`src/entities/boat.ts`):
    * Jumping inside an enemy's attack zone rocks/wobbles the boat heavily, jolts Dale, and immediately cancels any active attack windup/strike (with `Attack Interrupted!` toast & wobble SFX).
    * Jumping inside a near-death enemy's attack zone (`isFinishable`, `1 HP` on the boat, highlighted by `Space: Finisher!` on the combat bar) launches a 3-phase **Boat-Slam Finisher** for both Koi and Catfish: soaring vault onto the boat deck, crushing impact that sinks the boat in a burst of splinters and Gummy Worms, and a bounce back into clear water.
  * Removed the `Drag Orbit` text hint from the bottom HUD controls pill while preserving mouse-drag orbit camera functionality (`src/ui/hud.ts`).

### 2026-12-24 — Pass 7a: Shop Auto-Entry, Input Cleanup & Scoped Testing Guidelines (`3a307a3`)
* **Changed:**
  * Removed the `E` (and `B`) shop keybinding and unbound `E` from the basic lunge attack (`src/game/gameApp.ts`); attack remains on `Left Click` / `F` / `J`.
  * Made Chef Tako's Sushi Stall open automatically upon swimming into the glowing circle in front of the stall (`zoneRadius = 1.5`, with `0.35`-unit exit hysteresis so closing the shop doesn't immediately re-open it, while retaining a wider `3.2`-unit wave greeting radius in `src/entities/shop.ts`). Removed the obsolete `[E]` dock prompt and HUD controls-pill hint (`src/ui/hud.ts`, `src/style.css`).
  * Renamed the shop modal's close button from **Keep Swimming** to **Exit Shop** (`src/ui/shopModal.ts`).
  * Added a tiered **Testing & Verification Strategy** section to `AGENTS.md` (scoped browser checks for small changes; full-suite tests reserved for major milestones or explicit requests) and updated controls in `README.md`.

### 2026-12-23 — Pass 6: Full-Game Architecture Refactor (Shared Assets, Catalogs, `EnemyManager`, `LevelManager` & Modular UI)
* **Built:**
  * **Shared 3D Asset Factories & Single Portrait Renderer (`src/assets/`, `src/utils/dispose.ts`):** Extracted Koi/Catfish/Iron Jaws (`fishModels.ts`), 8-tentacle Chef Tako & counter props (`squidModel.ts`), and seated/standing Dale + cap + cooler (`daleModel.ts`) into single-source-of-truth builders shared across gameplay and modal vignettes. Consolidated `TrophyCatchScene` and `ShopPortraitScene` onto one singleton `sharedPortraitRenderer` (`portraitRenderer.ts`), eliminating redundant WebGL contexts.
  * **Data-Driven Catalogs (`src/data/`):** Created `fishCatalog.ts`, `upgradeCatalog.ts`, and `levelCatalog.ts` so adding new fish species, shop upgrades, or levels is data-driven instead of hardcoded across `main.ts`.
  * **Generic Enemy & Level Lifecycles (`src/entities/`, `src/world/`):** Introduced the `Enemy` interface (`enemy.ts`), multi-enemy `EnemyManager` (`enemyManager.ts`), data-driven `PondEnvironment` (`world/pond.ts`), and `LevelManager` (`world/levelManager.ts`) with clean `.dispose()` GPU cleanup across all entities, shared gummy worm assets (`worms.ts`), and zero-allocation `PondCameraController` (`camera.ts`).
  * **Game State Machine & Modular UI (`src/game/`, `src/ui/`):** Slimmed `src/main.ts` to a 7-line bootstrapper, moved orchestration and explicit `GameMode` transitions (`menu | playing | paused | shop | dead`) into `GameApp` (`game/gameApp.ts`), and split DOM panels into `hud.ts`, `shopModal.ts`, `respawnModal.ts`, and `debugMenu.ts`.
* **Verified:** Passed strict `tsc --noEmit && vite build` (34 modules, zero errors) and completed live end-to-end browser verification across Debug controls, Catfish progression, shared `PortraitRenderer` shop opening/reopening, Iron Jaws purchase, and 2-hit boat sinking with Gummy Worm drops.
* **Post-Refactor Polish:**
  * Swept Catfish main whiskers and chin barbels cleanly backward (`-Z`) with quaternion-aligned segments and backward swimming trail (`src/assets/fishModels.ts`, `src/entities/fish.ts`).
  * Reshaped Iron Jaws into a lean, angular 6-facet forged-iron fur-trap curve with interlocking serrated sawtooth spikes and side hinge brackets across player fish, trophy screen, counter display, and shop icon (`src/assets/fishModels.ts`, `src/assets/squidModel.ts`, `src/data/upgradeCatalog.ts`).
  * Suspended enemy attacks, combat HUD/music, and boat hull nudging while the shop modal is open (while keeping background pond/boat/portrait animations alive) plus added a `0.9s` post-shop grace window (`src/game/gameApp.ts`).

### 2026-12-23 — Pass 5: Gummy Worms Currency & Chef Tako's Sushi Stall
* **Built:**
  * Added **Gummy Worms** currency (`src/worms.ts`): sinking a fisherman's boat bursts `3` animated low-poly bi-color wriggling gummy worms into the pond that bounce onto the water, magnetize when swimming nearby, increment the HUD `Worms` counter, and persist across respawns.
  * Added **Chef Tako's Sushi Stall** (`src/shop.ts`) on wooden pier stilts along the North-East pond edge: striped coral/cream awning, swaying warm chochin lanterns, counter displays of Tuna Maki & miniature Iron Jaws, glowing dock interaction ring, and an animated **Sushi Chef Squid** NPC (tall white toque, red hachimaki headband, waving & knife-chopping tentacles).
  * Added **Tuna Maki** (`3` Worms) in `src/fish.ts` & `src/trophyScene.ts`: unlocks and toggles a full low-poly **Catfish** form (broad shovel head, 6 trailing animated whiskers/barbels, slate-blue gradient, forked tail), reflected both in-pond and on the 3D trophy death screen.
  * Added **Iron Jaws** (`6` Worms) in `src/fish.ts`, `src/boat.ts`, `src/trophyScene.ts`, & `src/audio.ts`: bolts gleaming chomping steel jaws onto either fish form, doubles bite damage (`1` → `2`), extends lunge reach, and adds metallic jaw-snap/crunch VFX & SFX.
  * Added interactive dock prompt (`E` / click), shop modal UI with an animated 3D **Chef Tako portrait vignette** (`src/shopPortraitScene.ts`, with celebratory hop & sparkle bursts on purchase), an expandable top-right **Debug Menu** (switch Koi/Catfish, toggle Iron Jaws, add Pellets & Gummy Worms; gated behind `SHOW_DEBUG_MENU` in `src/main.ts`), and safe shopping pause so Dale never attacks while browsing.
* **Bugs Caught in Live Verification:**
  * Moved `.toast` downward (`top: 90px` → `108px`) so toast banners never clip the bottom edge of the expanded top-left stat card, and positioned `.debug-panel` absolutely below the toggle so expanding Debug never clips the top-right bar on narrower viewports.
  * Added dedicated Catfish stage names (`Whisker Fry` → `River Catfish` → `Mud Stalker` → `Channel Titan` → `Abyssal Catfish`) so HUD/toast/death-screen text never refers to `Koi` when playing as Catfish.
  * Replaced rectangular Iron Jaws boxes with beveled rounded U-arch horseshoe plates (`createRoundedJawArchGeometry`) across the player fish, trophy fish, counter props, and shop SVG icon, and added an extra articulated pair of curling side tentacles (one per side) to Chef Tako in both the pond stall and 3D shop portrait.

### 2026-12-23 — Pass 4: Smooth Boat Obstacle Avoidance & Expressive Fisherman Animations
* **Built:**
  * Replaced the fisherman boat's parametric oval + post-hoc push-out in `src/boat.ts` with a 7-waypoint open-water patrol loop, **look-ahead tangential obstacle avoidance** around pond boulders and banks, and **turn-rate-damped velocity steering** decoupled from position deltas (so even heavy hit recoil never jerks or jitters the boat's heading).
  * Articulated the boat & Dale rig in `src/boat.ts`: replaced oars with a compact stern **outboard motor** (vintage marine-blue cowling with white/red stripes, pull-starter cap, tiller handle, turn-steering pivot, subtle engine vibration, spinning 3-blade propeller, and frothy stern prop-wash wake); added torso twist/lean, head tracking when the koi swims nearby, trucker-cap hit jolt, dual articulated arms (rod arm + free counterbalance arm), and a **3-segment flexing fishing rod** with an exact world-space tip anchor.
  * Upgraded Dale's close-range cast into a fluid 4-phase animation (`windup` → `strike` → `recovery` → `cooldown`) with cubic/quadratic easing, rod-tip whip lag and damped rebound, parabolic bobber cast arcs (splashdown synced to exact strike impact), a **6-segment catenary fishing line**, and rising low-poly cigarette smoke puffs (`PALETTE.smokePuff` in `src/palette.ts`).
  * Boosted and rebalanced combat SFX in `src/audio.ts`: added a dedicated dry `sfxBus` + master compressor limiter, brighter noise buffer for splashes/cracks, dry+wet routing for tonal stingers (fixing delayed/attenuated sink, death, and collect chords), and sharper mid/high combat cues (fishing-reel ratchet clicks + whip swoosh on wind-up, woody hull knock, juicy lure splashdown, crisp lunge slash, and clear player-hit sting).
* **Verified:** Passed strict `tsc --noEmit && vite build` and verified live in the browser with zero console/WebGL errors across smooth boulder avoidance, rowing strokes, wind-up/strike/recovery casting, and hit recoil.

### 2026-12-23 — Pass 3: Two-Way Combat, Fish Health & Respawn Flow
* **Built:**
  * Added a territorial close-range **lure slam attack** to `FishermanBoat` (`src/boat.ts`): Dale stays strictly on his oval patrol (never chases) and winds up his fishing rod whenever the player swims within `4.7` units, projecting a filling red/orange water-surface telegraph ring (`0.68s` windup) before whipping the lure down to deal `1` damage inside the strike zone (`1.45` radius) followed by a `1.45s` recovery cooldown.
  * Added **player fish health (`5 HP`)**, invulnerability frames (`1.05s`), knockback impulse, red hit flash, `+1 HP` pellet healing, and a belly-up floating death animation in `src/fish.ts`.
  * Added a color-coded 5-pip **Health** HUD bar (green → amber at 2 HP → red at 1 HP) and a **Belly Up! Respawn modal** (`Respawn` button + `Enter`/`Space`/`R` shortcut) in `src/main.ts` & `src/style.css` that resets the run cleanly.
  * Added an animated low-poly 3D **trophy-catch vignette** (`src/trophyScene.ts`) inside the `Belly Up!` death screen: Dale stands proudly on a wooden dock in a classic trophy pose (hand on hip, orange trucker cap, aviator shades, drifting cigarette smoke, red/white cooler) holding up his bent rod with your koi dangling and wriggling on the fishing line, scaled to your stage with dripping water drops.
  * Added organic Web Audio cast telegraph, lure splash, underwater hit thump, and descending lo-fi death cadence in `src/audio.ts`.
* **Verified:** Confirmed live in the browser with zero console/WebGL errors across telegraphing, damage color transitions, 0 HP belly-up death modal, and full respawn recovery.

### 2026-12-23 — Pass 2: Dale-Inspired Fisherman Boat, Lunge Attack & Lo-Fi Ambient Music (`f097bb0`)
* **Built:**
  * Added `src/boat.ts` (`FishermanBoat`): low-poly wooden rowboat with red-and-white bow cooler, oars, foam ring, and a Dale Gribble-inspired fisherman (orange Mack-style trucker cap, dark aviator sunglasses, unbuttoned maroon shirt over white undershirt, navy jeans, glowing cigarette, fishing rod & bobber), peaceful patrol steering, 3-HP progressive tilt/damage states, hit flash, recoil, dramatic sinking animation with floating orange trucker cap, and 6-second respawn.
  * Added basic lunge attack to `src/fish.ts` (`Left Click` without drag or `F` / `E`), with forward speed burst, cyan shockwave arc, and `spawnSplinters()` wooden debris VFX in `src/effects.ts`.
  * Upgraded `src/audio.ts` to an adaptive lo-fi ambient Web Audio soundtrack: slow detuned Rhodes major-9th/7th chords through a warm low-pass tape filter, subtle pink-noise ambient bed, and hazy feedback delay that crossfade smoothly into dark Phrygian/minor drones and muffled underwater heartbeat pulses in combat, paired with organic water-whoosh and wood-thud SFX.
  * Added `Boats Sunk` stat and contextual `Fisherman's Boat` 3-pip combat HUD bar.
* **Bugs Caught in Live Verification:**
  * Repositioned `.boat-hud` from top-center to bottom-center above the controls pill (`bottom: 74px`) so it never overlaps the top-left stats card on narrower viewports.

### 2026-12-23 — Pass 1: Playable Low-Poly Pond Prototype (`f70d804`)
* **Built:** Scaffolded Vite + TypeScript + Three.js (`three@0.174`, `vite@6`, `typescript@5.8`) and implemented the full procedural low-poly pond, player koi, ambient minnows, ripple/splash VFX, collectible pellet growth loop, follow/orbit camera, Web Audio synth, and HUD.
* **Art Direction:** Inspected [Tinh Hoang — Low poly - game art](https://tinhhoang.artstation.com/projects/0mEk5) and translated its single-texture gradient look into reusable Three.js vertex-color gradients (`applyVertexGradient` in `src/palette.ts`) paired with `flatShading: true`.
* **Key Decisions:**
  * **Custom steering over physics engine:** Smooth velocity/drag steering, circular swim-basin clamping, and boulder circle slide-off feel far cleaner for a swimming fish than rigid-body physics.
  * **Procedural geometry first:** All diorama assets are built in code so iteration is instant with zero external asset pipeline overhead.
  * **Zero-dependency audio:** Synthesized C-major pentatonic chimes and dash swooshes via Web Audio API.
* **Bugs Caught in Live Verification:**
  * Fixed inverted triangle winding in `buildPondBasinGeometry` and `buildRadialWaterGeometry` so both the sandy pond bed and translucent turquoise water surface face upward (`+Y`).
  * Lifted boulder moss caps and flowers to avoid rock ridges poking through, and pulled back default camera framing (`distance = 15.2`, `pitch = 0.48`).
