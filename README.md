# Fisher-Killer — Low-Poly Pond (`fish-game`)

A cozy, flat-shaded low-poly 3D game built with **Three.js**, **TypeScript**, and **Vite**, where you play as a koi fish swimming in a floating sunlit diorama pond.

Visual style is inspired by Tinh Hoang's [Low poly - game art](https://tinhhoang.artstation.com/projects/0mEk5) — see [ART_REFERENCE.md](./ART_REFERENCE.md) for the palette, geometry, and lighting rules.

## Quick Start

```bash
npm install
npm run dev
```

Open `http://fisher-killer.localhost:5173/` (or `http://127.0.0.1:5173/`) in your browser. Modern browsers resolve `*.localhost` directly to `127.0.0.1` with no `hosts` file edits required.

### Scripts
* `npm run dev` — Start the Vite dev server with hot module reload.
* `npm run build` — Run strict TypeScript type-checking (`tsc --noEmit`) and build the production bundle into `dist/`.
* `npm run preview` — Preview the production build locally.

## Controls

| Input | Action |
| --- | --- |
| `W` / `A` / `S` / `D` or Arrow Keys | Swim forward, reverse, and steer |
| `Left Click` or `F` | Basic lunge / Iron Jaws bite attack (ram & sink the fisherman's boat) |
| `Space` or `Shift` | Dash burst with wake ripples & splash |
| `E` or Click Dock Prompt | Open / close Chef Tako's Sushi Stall when near the pond-edge dock |
| Left-Click + Drag | Orbit camera around the pond |
| Mouse Wheel | Zoom camera in / out |
| `Enter` / `Space` / `R` | Respawn after reaching 0 HP |

## Project Structure

```text
├── ART_REFERENCE.md   # ArtStation reference, hex palette & shading guidelines
├── DEVLOG.md          # Current state, backlog, and chronological milestone log
├── AGENTS.md          # Auto-loaded instructions for AI coding agents
├── index.html         # App shell
└── src/
    ├── main.ts        # Scene setup, lighting, HUD, input, progression & main loop
    ├── palette.ts     # Centralized color tokens & vertex-color gradient helpers
    ├── pond.ts        # Octagonal diorama pond, banks, trees, rocks, lily pads, water & clouds
    ├── fish.ts        # Player koi & catfish models, Iron Jaws upgrade, swimming, combat & minnows
    ├── boat.ts        # Dale-inspired fisherman, outboard boat steering, cast attack & sinking
    ├── shop.ts        # Pond-edge Sushi Chef Squid shack, dock zone & animated NPC
    ├── shopPortraitScene.ts # Animated 3D Chef Tako portrait vignette inside the shop modal
    ├── worms.ts       # Collectible wriggling Gummy Worm currency drops from sunken boats
    ├── trophyScene.ts # Animated 3D trophy-catch fisherman vignette for the Belly Up! death screen
    ├── pellets.ts     # Collectible golden pellets & safe-location spawner
    ├── effects.ts     # Expanding water ripples, splash droplets & wood splinter particles
    ├── camera.ts      # Third-person follow + mouse-drag orbit & zoom controller
    ├── audio.ts       # Adaptive lo-fi ambient/suspense Web Audio music & organic pond SFX
    └── style.css      # Diorama HUD styling
```
