# Development Log

## Current State & Next Up

### Current State
* **Status:** Pass 3 playable & visually verified (two-way combat: Dale's territorial close-range lure slam attack, player fish health/healing/death, and animated 3D trophy-catch respawn screen).
* **What Works:**
  * Octagonal low-poly diorama pond matching Tinh Hoang's flat-shaded gradient aesthetic ([ART_REFERENCE.md](./ART_REFERENCE.md)).
  * Animated translucent turquoise water surface, warm sandy pond bed, exposed boulders with foam rings & moss caps, tiered mint-emerald grass banks, segmented palms, confetti-leaf trees, bobbing lily pads with lotus blooms, drifting flat-bottomed clouds, and ambient floating leaf shards.
  * Articulated marigold-orange player koi with smooth steering, turning bank, speed-linked tail wag, obstacle slide-off, dash burst with cooldown, **basic lunge attack** (`Left Click` or `F` / `E`) with cyan shockwave arc, **5-HP health system** (knockback, invulnerability frames, color-coded HUD pips, `+1 HP` heal on golden pellets, belly-up death animation, and **Belly Up! Respawn modal** with animated 3D trophy vignette of Dale holding you on the line), and 5 growth stages (*Pond Fry* → *Pond Sovereign*).
  * **Territorial Fisherman in a Boat** (`src/boat.ts`): wooden rowboat with red-and-white bow cooler, oars, and a Dale Gribble-inspired fisherman (orange trucker cap with visor & front patch, dark aviator sunglasses, unbuttoned maroon shirt over white undershirt, navy jeans, glowing cigarette, fishing rod & bobber). Patrols smoothly without chasing; when the fish gets close, winds up his rod with a red/orange water telegraph ring and slams his lure down to deal `1` damage. Still takes 3 hits to sink with wood splinters, floating orange cap, `+3` bonus pellets, `Boats Sunk` counter, and respawn timer.
  * **Adaptive Lo-Fi Ambient Web Audio Music** (`src/audio.ts`): slow, detuned Rhodes-style major-9th/7th chords with warm tape-filter rolloff, subtle vinyl/water noise bed, and hazy feedback delay that smoothly crossfades into brooding low-passed Phrygian/minor drones, muffled underwater heartbeat pulses, and sparse dark echoes during boat combat, plus organic water/wood/cast/hit/death SFX.
  * 4 ambient cyan-to-lime companion minnows, respawning golden pellets, ripple/splash/splinter VFX, and third-person follow/orbit camera.

### TODO List (Next Up)
1. [ ] **Refine enemy mechanics & animations:** Fix the fisherman's boat getting hung up on pond rocks/obstacles and jittering (smooth obstacle avoidance / steering pathing), and polish the fisherman's wind-up, casting, and attack animations so they feel fluid and expressive rather than crude.
2. [ ] **Add currency — Gummy Worms:** Reward the player with collectible/awarded **Gummy Worms** after defeating and sinking a fisherman's boat (with HUD counter and juicy drop/pickup feedback).
3. [ ] **Sushi Chef Squid Item Shop:** Add an in-pond item shop run by a low-poly **sushi chef squid** where players spend Gummy Worms on upgrades:
   * A new unlockable **fish skin / visual look**.
   * **Metal Jaws** attack upgrade (new visual jaws + stronger/upgraded bite attack).

### Future Backlog Ideas
* [ ] Leaping out of the water (arcing jump on dash or dedicated jump key with splashdown).
* [ ] Underwater diving / depth control (`Q`/`E` or vertical pitch) with underwater bubbles and caustics.
* [ ] Skimming dragonflies or surface bugs to chase and leap for bonus points.
* [ ] Time-of-day lighting toggle (sunny midday, golden sunset, lantern-lit twilight).
* [ ] Optional Blender `.glb` asset pipeline for custom hero fish or diorama props.

---

## Milestones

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
