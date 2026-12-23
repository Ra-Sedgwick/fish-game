# Agent Guidelines — Koi Diorama (`fish-game`)

## Session Startup
1. Read `DEVLOG.md` (especially **Current State & Next Up**) and `ART_REFERENCE.md` before making major changes.
2. Keep the visual style faithful to `ART_REFERENCE.md`: crisp `flatShading: true`, vibrant vertex-color gradients via `applyVertexGradient()` in `src/palette.ts`, sunny airy lighting, and toy-diorama framing.

## Architecture Guardrails
See `README.md` (**Architecture & Extending the Game**) for step-by-step recipes. Keep these boundaries intact as the game grows:
* **Single source of truth for 3D assets (`src/assets/`):** Put reusable character, fish, enemy, and prop mesh builders in `src/assets/` so gameplay entities and modal 3D portraits never duplicate geometry.
* **One shared portrait renderer:** Never instantiate extra `THREE.WebGLRenderer` contexts for new UI portraits or previews — attach scenes to `sharedPortraitRenderer` in `src/assets/portraitRenderer.ts`.
* **Data-driven catalogs (`src/data/`):** Register new fish species (`fishCatalog.ts`), shop upgrades (`upgradeCatalog.ts`), and levels (`levelCatalog.ts`) in data catalogs rather than hardcoding branches across `GameApp` or UI files.
* **Generic enemies & clean level disposal:** New enemies must implement `Enemy` (`src/entities/enemy.ts`) and register via `EnemyManager` / `LevelManager`. Every world and entity class must implement `.dispose()` (using `disposeObject3D` in `src/utils/dispose.ts`) so switching levels never leaks GPU memory.
* **Thin entry & modular UI:** Keep `src/main.ts` as a minimal bootstrapper, route game states (`menu | playing | paused | shop | dead`) through `GameApp.setMode()` in `src/game/gameApp.ts`, and keep DOM panels isolated in `src/ui/`.

## Code & Build Conventions
* **Stack:** TypeScript (`strict: true`, `noUnusedLocals: true`, `noUnusedParameters: true`), Vite, and Three.js.
* **Colors:** Add new colors to `PALETTE` in `src/palette.ts` rather than scattering raw hex literals across modules.
* **Geometry:** Always verify custom `BufferGeometry` triangle winding produces outward/upward (`+Y`) normals so meshes are not back-face culled.
* **Verification:** Run `npm run build` (`tsc --noEmit && vite build`) before committing any change, and visually inspect significant rendering changes in the browser.
* **Windows note:** On Windows PowerShell with restricted script execution, invoke `npm.cmd` (or ensure Node is on `PATH`).

## Persisting Progress
* Whenever committing a new feature or milestone, update `DEVLOG.md`:
  * Refresh **Current State & Next Up** at the top.
  * Add a concise dated entry under **Milestones** summarizing what changed, key decisions, and any bugs caught.
* Update `README.md` if controls, scripts, or module structure change.
