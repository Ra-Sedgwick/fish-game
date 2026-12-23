# Art Reference & Visual Direction

## Primary Reference
- **World & Style:** [Tinh Hoang — Low poly - game art](https://tinhhoang.artstation.com/projects/0mEk5)
- **Artist:** Tinh Hoang
- **Technique:** Hard-edged, flat-shaded low-poly diorama aesthetic with gradient color mapping across faceted geometry ("1 material & 1 texture" look translated to Three.js via vertex-color gradients + `flatShading: true`).
- **Fisherman Character Inspiration:** [Dale Gribble](https://kingofthehill.fandom.com/wiki/Dale_Gribble) — bright orange trucker baseball cap, dark wraparound aviator sunglasses, unbuttoned maroon shirt over a white undershirt, navy jeans, glowing cigarette, and a red-and-white bow cooler on the rowboat.

## Color Palette
| Element | Hex Values | Usage |
| --- | --- | --- |
| Sky / Backdrop | `#1CA3EC` → `#5D98D6` | Cheerful sunlit cerulean daytime sky |
| Diorama Rim | `#45485C` | Chunky beveled polygonal outer frame |
| Pond Bed / Sand | `#D4C0B2`, `#C4AD9D` | Warm pale sand floor under translucent water |
| Cliff & Pond Rocks | `#9AA6B2` (lit), `#6C7885` / `#535D69` (shadow) | Cool slate-grey faceted rocks & stepping stones |
| Grass Terraces | `#3BE083` (top), `#1DB88A` / `#149E7A` (bevel) | Overhanging mint-emerald platforms with teal rims |
| Water Surface | `#10D4C8` → `#1CA3EC` | Translucent, animated flat-shaded turquoise water + `#F7F5EE` foam rings |
| Foliage & Lily Pads | `#10D4C8` → `#5BF068`, `#1E4EC8`, `#F2E229` | Cyan-to-lime palms/pads; confetti-like cobalt, cyan, emerald & lemon leaf shards |
| Flowers & Accents | `#D9299B`, `#A81CE0`, `#F2E229` | Magenta/violet blooms with bright yellow centers |
| Hero Fish | `#F59E1B` → `#E07A16`, `#F5E6C8`, `#1CA8F2` | Marigold-orange koi body, cream belly, cyan/gold origami fins |
| Fisherman & Boat | `#D9A066` → `#6B4022`, `#FF7B1C`, `#9C5A5A`, `#2B4570`, `#D93B48` | Cedar rowboat, orange trucker cap, maroon overshirt, navy jeans, red/white bow cooler |
| Clouds | `#F7F5EE` (top), `#C4CA58` (flat underside) | Faceted icosphere clouds with warm olive-yellow bounce |

## Geometry & Lighting Rules
1. **Crisp Facets:** Use non-indexed geometries or `flatShading: true` on `MeshStandardMaterial` so every triangle catches distinct stepped light.
2. **Vertex Gradients:** Paint subtle top-to-bottom or base-to-tip vertex color gradients on fronds, rocks, water, fish, and banks instead of flat uniform fills.
3. **Chunky Diorama Framing:** Frame the pond inside an octagonal, beveled diorama island with tiered overhanging banks and angular cliff slabs below.
4. **Bright Airy Lighting:** High midday warm sunlight (`DirectionalLight` with soft shadows) + cool cerulean sky / warm olive-sand `HemisphereLight` so shadows stay luminous and never muddy.
