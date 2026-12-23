# Development Log

## Current State & Next Up

### Current State
* **Status:** Playable v1 prototype complete and visually verified.
* **What Works:**
  * Octagonal low-poly diorama pond matching Tinh Hoang's flat-shaded gradient aesthetic ([ART_REFERENCE.md](./ART_REFERENCE.md)).
  * Animated translucent turquoise water surface, warm sandy pond bed, exposed boulders with foam rings & moss caps, tiered mint-emerald grass banks, segmented palms, confetti-leaf trees, bobbing lily pads with lotus blooms, drifting flat-bottomed clouds, and ambient floating leaf shards.
  * Articulated marigold-orange player koi with smooth steering, turning bank, speed-linked tail wag, obstacle slide-off, dash burst with cooldown, and 5 growth stages (*Pond Fry* → *Pond Sovereign*).
  * 4 ambient cyan-to-lime companion minnows that gently veer away from the player.
  * Respawning golden pellets with score counter, splash particles, expanding surface ripple rings, and procedural Web Audio pentatonic chimes.
  * Third-person follow camera with drag-to-orbit and scroll-to-zoom.

### Next Up / Backlog Ideas
* [ ] Leaping out of the water (arcing jump on dash or dedicated jump key with splashdown).
* [ ] Underwater diving / depth control (`Q`/`E` or vertical pitch) with underwater bubbles and caustics.
* [ ] Skimming dragonflies or surface bugs to chase and leap for bonus points.
* [ ] Koi color/pattern customization or unlockable skins per growth stage.
* [ ] Time-of-day lighting toggle (sunny midday, golden sunset, lantern-lit twilight).
* [ ] Optional Blender `.glb` asset pipeline for custom hero fish or diorama props.

---

## Milestones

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
