# Audit: what belongs to roadmap-8

From the audit of shapes; whole list in /tmp/claude-0/s/543019230490/scratchpad/audit/REPORT.md. The number is the place in the list over all kinds. Class: A = something stands there that does not exist; B = something real is missing; C = real thing in a wrong form; D = technical fault. Coordinates: lat, lon. Structure data: /tmp/claude-0/s/543019230490/scratchpad/st/struct-data/out/.github/dev-notes/structures-data.md

## 12. J13 Utility poles and wires where the cables lie underground (class A, 12 points)

**Wrong:** Poles with transformers and bundles of wires stand along the airport and the new bay districts.

**How often:** 9 places: 羽田, 丸の内, 都庁, お台場, 晴海, 汐留, 天王洲, 青山霊園, 東京タワー前; doubtful 歌舞伎町. All Tokyo: the small streets of 千代田, 中央, 港 and the bay area: some hundred km (guess).

**Where:**
- 羽田空港 第2ターミナル 35.55078, 139.78620 — /tmp/claude-0/s/543019230490/scratchpad/audit/city/sheets/haneda2.jpg
- お台場 35.62790, 139.77170 — /tmp/claude-0/s/543019230490/scratchpad/audit/city/sheets/odaiba.jpg
- 天王洲 35.62240, 139.74900 — /tmp/claude-0/s/543019230490/scratchpad/audit/city/sheets/tennozu.jpg

**Cause:** js/props.js about line 1427: poles for every street of class minor or tertiary, no exception.

**Data:** No open list of 無電柱化 streets was found by the finders. OSM `power=pole` is patchy. Rule by district: bay landfills, airport, 丸の内・大手町・有楽町, 新宿副都心, 汐留, and big parks and cemeteries: none.

**In reality:** No poles in these districts; elsewhere they are right and typical.

**Gone when:** Pole count within 220 m of the nine places: 0; unchanged at 京島 and 久我山.

## 22. J20 Vending machines, trees, poles, signals inside real buildings (class D, 8 points)

**Wrong:** Things stand inside a real model; crowns are cut by walls.

**How often:** 556 cases: vending machines 259 at 189 places, trees 147, poles 105, signals 33, station signs 9, lamps 3; 19 trees through a roof. All Tokyo: some 4 per square kilometre and kind in built-up Tokyo; mostly invisible, i.e. missing from the street.

**Where:**
- 品川 35.62876, 139.74049 — /tmp/claude-0/s/543019230490/scratchpad/audit/air/pics/all/through_1.png
- 田町 35.64489, 139.74822 — /tmp/claude-0/s/543019230490/scratchpad/audit/air/pics/all/through_2.png
- 桜橋 35.71742, 139.80437 — /tmp/claude-0/s/543019230490/scratchpad/audit/air/pics/all/tree_1.png

**Cause:** js/props.js `makeQueries` / `buildingAt` know only the outlines of the map, not the real models (which arrive later and differ by some metres).

**Data:** `plateau.footAt` / `solidAt` exist; ask them, and again when a model arrives (`regenerate` is there already for signs).

**In reality:** Machines stand with their back to the wall, trees beside the building.

**Gone when:** Detector: `cd /tmp/claude-0/s/543019230490/scratchpad/audit/air; ROOT=<checkout> . ./env.sh; node sweep.js points_geo.json res/<new>.ndjson 118; python3 -I agg.py res/<new>.ndjson` (agg.py overwrites res/kinds.json and plates.json: copy them first). Kind "prop in building": near 0 for all six sorts.

**Note:** Most cases are hidden in the walls and cannot be photographed; the picture at 桜橋 shows hardly anything.

## 23. J21 Cemeteries are empty fields (class B, 8 points)

**Wrong:** Paved or grassy emptiness without graves, trees, walls.

**How often:** 4 of 4: 青山, 谷中, 雑司ヶ谷, 多摩. All Tokyo: every cemetery.

**Where:**
- 青山霊園 35.66558, 139.72204 — /tmp/claude-0/s/543019230490/scratchpad/audit/city/sheets/aoyama.jpg
- 谷中霊園 35.72500, 139.77050 — /tmp/claude-0/s/543019230490/scratchpad/audit/city/deep/yanaka_cem.png
- 雑司ヶ谷霊園 35.72200, 139.71850 — /tmp/claude-0/s/543019230490/scratchpad/audit/city/deep/zoshigaya_cem.png

**Cause:** js/tileworker.js LU_KINDS cemetery = 3 gives a ground surface only; js/props.js has nothing for it.

**Data:** Outline and inner paths from the map; graves by rule.

**In reality:** Rows of grey granite stones 1.5 to 2 m high on plots of 2 to 6 m2 with kerbs, cherry trees along the main paths, wooden 卒塔婆.

**Gone when:** Eye at the three places; frame time in 青山霊園.
