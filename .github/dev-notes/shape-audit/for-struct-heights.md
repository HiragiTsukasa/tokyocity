# Audit: what belongs to struct-heights

From the audit of shapes; whole list in /tmp/claude-0/s/543019230490/scratchpad/audit/REPORT.md. The number is the place in the list over all kinds. Class: A = something stands there that does not exist; B = something real is missing; C = real thing in a wrong form; D = technical fault. Coordinates: lat, lon. Structure data: /tmp/claude-0/s/543019230490/scratchpad/st/struct-data/out/.github/dev-notes/structures-data.md

## 27. J29 Track or road at the wrong level: hump, viaduct at a ground station (class C, 6 points)

**Wrong:** The road beside 代田橋 waves up and down under the expressway. At 千歳烏山 the tracks stand on a slab the sheds do not fit.

**How often:** 代田橋 (lane lines in zigzag), 千歳烏山 (tracks on a deck 3.5 m up, level crossing lost). All Tokyo: street under the 首都高 with a hump of the deck in it: 256 places, 5.6 km by the structure data; 千歳烏山: this section of 京王線 only.

**Where:**
- 代田橋 35.67232, 139.65994 — /tmp/claude-0/s/543019230490/scratchpad/audit/air/pics/y/y_warp2.png
- 千歳烏山駅 35.66801, 139.60085 — /tmp/claude-0/s/543019230490/scratchpad/audit/rail/sheets/karasuyama.jpg
- 代田橋 (car) 35.67247, 139.66013 — /tmp/claude-0/s/543019230490/scratchpad/audit/air/pics/x/x_carout.png

**Cause:** 代田橋: elevation tiles contain parts of the expressway deck, js/terrain.js and the street heights follow them (open issues 10c, 16). 千歳烏山: the map marks the track as bridge, js/tracks.js lifts it by the rule of 3.5 m.

**Data:** `t.ways()`: kind and measured height; the rule for kind 5 and the ground under expressways.

**In reality:** Level road under the expressway; 千歳烏山 still a ground station with its famous level crossing (高架化 under construction).

**Gone when:** Slope along the road at 代田橋 under 5 %; rails at 千歳烏山 at street level, crossing passable.
