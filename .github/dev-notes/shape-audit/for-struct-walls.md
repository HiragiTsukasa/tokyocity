# Audit: what belongs to struct-walls

From the audit of shapes; whole list in /tmp/claude-0/s/543019230490/scratchpad/audit/REPORT.md. The number is the place in the list over all kinds. Class: A = something stands there that does not exist; B = something real is missing; C = real thing in a wrong form; D = technical fault. Coordinates: lat, lon. Structure data: /tmp/claude-0/s/543019230490/scratchpad/st/struct-data/out/.github/dev-notes/structures-data.md

## 5. J08 Grass cliffs instead of retaining walls, earth bowls, tilted lots (class C, 16 points)

**Wrong:** Beside streets and cuttings the ground falls as smooth steep grass. The square of 新宿西口 has grassy pits, the 都民広場 is an earthen bowl, the schoolyard of 永山 is a tilted plane.

**How often:** 618 steps beside streets at 160 places (130 stations); tilted or bowl-shaped lots by eye at 永山, 都庁 都民広場, 新宿西口, 国立競技場, 羽田. All Tokyo: known item 5; all cuttings, expressway ramps and hill districts.

**Where:**
- 新宿駅西口広場 35.69160, 139.69873 — /tmp/claude-0/s/543019230490/scratchpad/audit/join/p_shinwest_N.png
- 浜離宮 35.66421, 139.76458 — /tmp/claude-0/s/543019230490/scratchpad/audit/air/pics/x/x_step2.png
- 永山の校庭 35.62586, 139.44789 — /tmp/claude-0/s/543019230490/scratchpad/audit/city/deep/tama_school.png

**Cause:** js/terrain.js: elevation tiles with 3.9 m cells smear walls into slopes; js/tileworker.js levels only the streets; there are no walls and no levelled lots. Open issues 10e, 16, 18.

**Data:** `t.walls`, `TWWalls.field`, `TWWallGround` (error over 0.5 m near walls falls from 31 % to 2 % by their own measurement). Level lots behind houses: rule.

**In reality:** Concrete or stone retaining walls with a level lot on top; 都民広場 is a paved, level, sunken court; 新宿西口 has walled openings with ramps to the underground level.

**Gone when:** Detector: `cd /tmp/claude-0/s/543019230490/scratchpad/audit/air; ROOT=<checkout> . ./env.sh; node sweep.js points_geo.json res/<new>.ndjson 118; python3 -I agg.py res/<new>.ndjson` (agg.py overwrites res/kinds.json and plates.json: copy them first). Kind "step". Eye: join/p_shinwest_N camera, tocho_plaza, tama_school, x_step2.

## 26. J25 House sunk into the slope (class C, 6 points)

**Wrong:** Ground-floor windows and doors stand half in the hillside.

**How often:** 3 places in the hills: 多摩動物公園, 滝本, 清滝. All Tokyo: common on slopes; not counted.

**Where:**
- 多摩動物公園駅 35.64911, 139.40450 — /tmp/claude-0/s/543019230490/scratchpad/audit/rail/p/tamadobutsu_2.png
- 滝本駅 35.79608, 139.16125 — /tmp/claude-0/s/543019230490/scratchpad/audit/rail/p/takimoto_5.png
- 清滝駅 35.63111, 139.26667 — /tmp/claude-0/s/543019230490/scratchpad/audit/rail/sheets/kiyotaki2.jpg

**Cause:** js/meshers.js gives a generated house one base height; the hillside is not levelled for it.

**Data:** `t.walls` for walls that exist, elevation; the level lot is a rule (floor at the entrance side).

**In reality:** A level lot cut into the hill with a retaining wall behind the house.

**Gone when:** Eye at the three places; no window sill below the ground.
