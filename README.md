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
| `Space` or `Shift` | Jump out of the pond (wobbles boats & interrupts attacks in an enemy's attack zone; triggers a boat-crushing **Finisher** when an enemy is close to death) |
| Swim into Shop Circle | Automatically open Chef Tako's Sushi Stall (`Esc` or **Exit Shop** to close) |
| Left-Click + Drag | Orbit camera around the pond |
| Mouse Wheel | Zoom camera in / out |
| `Enter` / `Space` / `R` | Respawn after reaching 0 HP |

## Project Structure

```text
├── ART_REFERENCE.md       # ArtStation reference, hex palette & shading guidelines
├── DEVLOG.md              # Current state, backlog, and chronological milestone log
├── AGENTS.md              # Auto-loaded instructions for AI coding agents
├── index.html             # App shell
└── src/
    ├── main.ts            # Thin app bootstrap mounting GameApp
    ├── palette.ts         # Centralized color tokens & vertex-color gradient helpers
    ├── audio.ts           # Adaptive lo-fi ambient/suspense Web Audio music & punchy SFX
    ├── camera.ts          # Third-person follow + mouse-drag orbit & zoom controller
    ├── style.css          # Diorama HUD, shop, respawn & debug styling
    ├── utils/
    │   └── dispose.ts     # Deduplicated Three.js Object3D GPU disposal helper
    ├── data/
    │   ├── fishCatalog.ts    # Fish species definitions, stage names & socket configs
    │   ├── upgradeCatalog.ts # Data-driven shop upgrade catalog (costs, stats, icons)
    │   └── levelCatalog.ts   # Level definitions (boulders, pads, waypoints, shop, spawns)
    ├── assets/
    │   ├── fishModels.ts       # Shared Koi, Catfish, Iron Jaws (Koi) & Tesla Coil (Catfish) 3D builders
    │   ├── squidModel.ts       # Shared 8-tentacle Chef Tako & sushi counter prop builders
    │   ├── daleModel.ts        # Shared seated/standing/swimming Dale, cap & cooler builders
    │   ├── pigChopperModel.ts  # Experimental tactical utility pig helicopter & 3-prong claw builders
    │   └── portraitRenderer.ts # Shared singleton WebGLRenderer for all 3D UI portraits
    ├── entities/
    │   ├── enemy.ts       # Generic Enemy interface, obstacle & strike event contracts
    │   ├── enemyManager.ts# Multi-enemy registry, combat queries & hit routing
    │   ├── boat.ts        # FishermanBoat enemy (outboard motor, steering & lure slam)
    │   ├── pigRescue.ts   # Experimental pig helicopter grappling rescue sequence
    │   ├── fish.ts        # PlayerFish controller + AmbientMinnow
    │   ├── shop.ts        # Pond-edge Chef Tako Sushi Stall & dock zone
    │   ├── pellets.ts     # Collectible golden pellets spawner
    │   ├── worms.ts       # Shared-asset wriggling Gummy Worm currency drops
    │   └── effects.ts     # Expanding water ripples, splash droplets & wood splinters
    ├── world/
    │   ├── pond.ts        # Data-driven low-poly pond environment builder
    │   └── levelManager.ts# Loads/unloads LevelDefinitions with full GPU disposal
    ├── scenes/
    │   ├── trophyScene.ts       # Animated 3D death trophy vignette (uses shared assets)
    │   └── shopPortraitScene.ts # Animated 3D Chef Tako portrait (uses shared assets)
    ├── ui/
    │   ├── hud.ts         # Top stat bar, combat bar & toasts
    │   ├── shopModal.ts   # Data-driven shop modal rendered from upgradeCatalog
    │   ├── respawnModal.ts# Belly Up! death modal hosting TrophyCatchScene
    │   └── debugMenu.ts   # Collapsible top-right Debug Menu (SHOW_DEBUG_MENU flag)
    └── game/
        ├── state.ts       # GameMode state machine & RunState types
        └── gameApp.ts     # Top-level game orchestrator, input routing & main loop
```

## Architecture & Extending the Game

The codebase separates **content data**, **reusable 3D models**, **runtime entities**, **UI panels**, and **game state**:

* **`src/data/`** — Declarative catalogs (`fishCatalog`, `upgradeCatalog`, `levelCatalog`) that drive UI, stats, and level spawning.
* **`src/assets/`** — Single-source-of-truth 3D model factories (`fishModels`, `squidModel`, `daleModel`, `pigChopperModel`) shared across live gameplay and modal vignettes, plus the singleton `sharedPortraitRenderer` (`portraitRenderer.ts`) so all 3D UI portraits share one `WebGLRenderer`.
* **`src/entities/` & `src/world/`** — Simulation entities (`PlayerFish`, `Enemy`/`EnemyManager`, `SushiShop`, `PelletManager`, `GummyWormManager`, `PondEffects`, `PigHelicopterRescue`) and `LevelManager`, each exposing `.dispose()` for clean level swaps.
* **`src/game/` & `src/ui/`** — `GameApp` runs a central `GameMode` state machine (`menu | playing | paused | shop | dead`), routes input, and delegates DOM rendering to standalone panels in `src/ui/`.

### How to Add New Content

* **Add a New Level:**
  1. Append a `LevelDefinition` entry to `LEVEL_CATALOG` in `src/data/levelCatalog.ts` (seed, radii, sky/fog colors, boulder & lily pad layouts, shop anchor, enemy spawns/waypoints, and player spawn).
  2. Call `gameApp.loadLevel('<level-id>')` to unload/dispose the current pond and mount the new one cleanly via `LevelManager`.
* **Add a New Player Fish Type:**
  1. Add the new ID to `FishId` and append a `FishDefinition` (label, 5 stage names, jaw socket transform, speed multiplier) in `src/data/fishCatalog.ts`.
  2. Add its articulated mesh builder branch to `buildFishModelRig()` in `src/assets/fishModels.ts`.
  3. It automatically becomes selectable in `PlayerFish`, `TrophyCatchScene`, and `DebugMenu` (and can be sold in the shop via `upgradeCatalog.ts`).
* **Add a New Enemy:**
  1. Create a class in `src/entities/` implementing the `Enemy` interface (`src/entities/enemy.ts`), including `update(ctx)`, `tryDamage(...)`, `isInAttackZone(...)`, `onPlayerJumpInZone(...)`, `isFinishable`, `prepareForFinisher()`, `triggerFinisherSink()`, `resetForNewRun()`, and `dispose()`.
  2. Put reusable character/prop meshes in `src/assets/`.
  3. Add its spawn type to `EnemySpawnConfig` (`src/data/levelCatalog.ts`) and instantiate it inside `LevelManager.load()` (`src/world/levelManager.ts`). `EnemyManager` handles collision footprints, player hit detection, jump interrupts, finishers, and combat HUD targeting automatically.
* **Add a New Shop Upgrade:**
  1. Add the ID to `UpgradeId` and append an `UpgradeDefinition` (cost, category, stat modifiers, SVG icon, toast text) in `src/data/upgradeCatalog.ts`.
  2. `ShopModal` renders the card automatically. Apply any new stat modifier or visual attachment inside `GameApp.handleShopUpgradeSelect()` and `PlayerFish`.
* **Add a New Menu / UI Screen (Title, Pause, Level Select, Settings):**
  1. Create a panel class in `src/ui/` that owns its DOM overlay and callbacks.
  2. Wire its show/hide lifecycle into `GameApp.setMode()` (`src/game/gameApp.ts`) using `GameMode` (`'menu' | 'playing' | 'paused' | 'shop' | 'dead'`).
  3. If the screen needs a live 3D preview, attach its scene/camera to `sharedPortraitRenderer` (`src/assets/portraitRenderer.ts`) instead of creating a new `WebGLRenderer`.
