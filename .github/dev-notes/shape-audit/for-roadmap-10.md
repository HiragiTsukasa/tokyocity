# Audit: what belongs to roadmap-10

From the audit of shapes; whole list in /tmp/claude-0/s/543019230490/scratchpad/audit/REPORT.md. The number is the place in the list over all kinds. Class: A = something stands there that does not exist; B = something real is missing; C = real thing in a wrong form; D = technical fault. Coordinates: lat, lon. Structure data: /tmp/claude-0/s/543019230490/scratchpad/st/struct-data/out/.github/dev-notes/structures-data.md

## 9. J12 Far buildings as sky-blue cut-outs in front of clouds (class D, 15 points)

**Wrong:** Towers in the distance turn bright blue while the sky behind them is white.

**How often:** 4 places in the city round; also in the rail pictures of 東京, 品川, 汐留. All Tokyo: wherever a tower 300 to 425 m away stands before a cloud: the whole centre.

**Where:**
- 増上寺 → 東京タワー 35.65722, 139.74974 — /tmp/claude-0/s/543019230490/scratchpad/audit/city/deep/zojo_tower.png
- 東京駅 丸の内 35.68080, 139.76500 — /tmp/claude-0/s/543019230490/scratchpad/audit/city/deep/gst_front.png
- 東京駅 ホーム 35.68126, 139.76670 — /tmp/claude-0/s/543019230490/scratchpad/audit/rail/sheets/tokyo.jpg

**Cause:** js/sky.js: the fog mixes to `twSky()`, the sky WITHOUT clouds; the dome adds the clouds afterwards (line 72). Far buildings cover the clouds with clear-sky blue.

**Data:** None needed.

**In reality:** Distant towers become paler and greyer toward the horizon colour, never bluer than the sky beside them.

**Gone when:** Camera zojo_tower and gst_front with a cloud behind the tower: no blue silhouette. Mix toward a haze colour, or let the far piece fade out over the finished sky.

**Note:** A few lines of shader; could be pulled forward. Goes together with J04.
