# Agent Guidelines — Koi Diorama (`fish-game`)

## Session Startup
1. Read `DEVLOG.md` (especially **Current State & Next Up**) and `ART_REFERENCE.md` before making major changes.
2. Keep the visual style faithful to `ART_REFERENCE.md`: crisp `flatShading: true`, vibrant vertex-color gradients via `applyVertexGradient()` in `src/palette.ts`, sunny airy lighting, and toy-diorama framing.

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
