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
* **Verification:** Run `npm run build` (`tsc --noEmit && vite build`) before committing any change, and follow the scoped browser testing strategy below.
* **Windows note:** On Windows PowerShell with restricted script execution, invoke `npm.cmd` (or ensure Node is on `PATH`).

## Testing & Verification Strategy
Keep browser testing proportional to the change — avoid running exhaustive end-to-end test passes after every small iteration:
* **Build Check (Always):** Run `npm run build` (`tsc --noEmit && vite build`) after every code change to verify strict TypeScript compilation and bundling.
* **No Browser Check Needed:** Skip browser testing for documentation-only edits, comments, or pure static/type changes with no runtime or visual effect.
* **Scoped Browser Check (Default for Small/Targeted Changes):** For focused UI, input, gameplay, or single-asset changes (e.g., button labels, keybindings, one interaction zone, a stat tweak, or one 3D model adjustment), verify **only the affected behavior and zero console errors** in a quick, targeted browser check rather than re-running unrelated flows.
* **Full-Suite Browser Check (Milestones & Explicit Requests Only):** Run a full end-to-end playthrough (combat, boat sinking, gummy worms, shop purchases, fish forms, death/respawn, HUD, audio/console health) only when:
  * The user explicitly requests a full test pass,
  * Completing a major milestone or cross-cutting architectural refactor (e.g., new level, state-machine change, renderer/disposal overhaul), or
  * Preparing a release where multi-system regressions are likely.

## Persisting Progress
* Whenever committing a new feature or milestone, update `DEVLOG.md`:
  * Refresh **Current State & Next Up** at the top.
  * Add a concise dated entry under **Milestones** summarizing what changed, key decisions, and any bugs caught.
* Update `README.md` if controls, scripts, or module structure change.
