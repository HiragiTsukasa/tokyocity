# Audit: what belongs to struct-dependents

From the audit of shapes; whole list in /tmp/claude-0/s/543019230490/scratchpad/audit/REPORT.md. The number is the place in the list over all kinds. Class: A = something stands there that does not exist; B = something real is missing; C = real thing in a wrong form; D = technical fault. Coordinates: lat, lon. Structure data: /tmp/claude-0/s/543019230490/scratchpad/st/struct-data/out/.github/dev-notes/structures-data.md

## 8. J04 Far view and skyline cut off at 425 m (class B, 15 points)

**Wrong:** From its own foot Skytree disappears above the first deck. From お台場 one sees empty water: no bridge, no city.

**How often:** 3 famous views probed (東京スカイツリー from its own foot, レインボーブリッジ from お台場, 丸の内 towers). All Tokyo: everywhere; the middle quality shows nothing beyond 425 m (low 325 m, high 565 m).

**Where:**
- 東京スカイツリー 35.71009, 139.81051 — /tmp/claude-0/s/543019230490/scratchpad/audit/city/sheets/skytree.jpg
- お台場海浜公園 35.62930, 139.77531 — /tmp/claude-0/s/543019230490/scratchpad/audit/city/deep/od_bridge.png
- 東京駅 丸の内 35.68080, 139.76500 — /tmp/claude-0/s/543019230490/scratchpad/audit/city/deep/gst_front.png

**Cause:** js/config.js QUALITY.mid: viewRadius 380, fogNear 225, fogFar 425; js/sky.js measures the fog in three dimensions (`length(vFogP)`), so height is fogged like distance.

**Data:** Landmark bridges with a show distance exist: `TWStruct.landmarks` (205 bridges, `item.show`). For towers: a light silhouette from PLATEAU roofs (height map per tile) or from the 3D map tiles; does not exist yet.

**In reality:** On a clear day the skyline stands bluish and pale up to 10 km and more; Skytree (634 m) is seen from all of the east.

**Gone when:** Cameras skytree, od_bridge, gst_front: tower complete to the top, bridge seen from the beach. Frame time on the phone must not rise by more than the owner of the task allows.
