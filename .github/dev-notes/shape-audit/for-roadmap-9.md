# Audit: what belongs to roadmap-9

From the audit of shapes; whole list in /tmp/claude-0/s/543019230490/scratchpad/audit/REPORT.md. The number is the place in the list over all kinds. Class: A = something stands there that does not exist; B = something real is missing; C = real thing in a wrong form; D = technical fault. Coordinates: lat, lon. Structure data: /tmp/claude-0/s/543019230490/scratchpad/st/struct-data/out/.github/dev-notes/structures-data.md

## 11. J11 Eaves, gates and overhangs of big buildings filled down to the ground (class C, 12 points)

**Wrong:** Walls stand at the outer edge of the eaves; gates have no way through; the four inverted pyramids of ビッグサイト are one box standing on the ground.

**How often:** 浅草寺 宝蔵門 and 本堂, 増上寺 三解脱門 and 大殿, 大円寺, 築地本願寺, 東京ビッグサイト, 都庁 colonnade. All Tokyo: every temple, shrine and hall with a LOD2 model: some hundred.

**Where:**
- 浅草寺 宝蔵門 35.71386, 139.79668 — /tmp/claude-0/s/543019230490/scratchpad/audit/city/deep/senso_mon.png
- 増上寺 三解脱門 35.65704, 139.75040 — /tmp/claude-0/s/543019230490/scratchpad/audit/city/deep/zojo_sanmon.png
- 東京ビッグサイト 35.62991, 139.79414 — /tmp/claude-0/s/543019230490/scratchpad/audit/city/sheets/bigsight.jpg

**Cause:** PLATEAU LOD2 (made from the air) has no undersides: every roof edge goes straight down. js/plateau.js opens only where a street crosses.

**Data:** None gives the wall line below. The map outline of the ground floor (OSM) is often the wall line: compare both outlines. Known buildings by hand.

**In reality:** Temple roofs stand out 2 to 4 m over the wall; the gates have three openings; ビッグサイト: four inverted pyramids on four legs, open hall below.

**Gone when:** Cameras senso_mon, zojo_sanmon, bigsight: one can look and walk through the gates.

## 16. J10 Landmarks as plain boxes (class C, 10 points)

**Wrong:** Office windows on a shrine, on the dome and on the budokan; the torii is a closed four-storey house on the approach; the statue is a pillar; Tokyo Tower has skin instead of lattice; the parliament ends in glass boxes.

**How often:** 12 famous ones: 明治神宮 (and its 大鳥居 as a brick house), 東京ドーム, 安田講堂, 日本武道館, 代々木第一体育館, 江戸東京博物館, 皇居 gate, 浅草寺 五重塔, 自由の女神, 東京タワー, 国会議事堂 (top), 大橋ジャンクション (ring). All Tokyo: every landmark in LOD1 districts, and every tower, torii, statue and dome also in LOD2: some hundred.

**Where:**
- 明治神宮 大鳥居 35.67375, 139.70012 — /tmp/claude-0/s/543019230490/scratchpad/audit/city/deep/meiji_ootorii.png
- 東京ドーム 35.70560, 139.75189 — /tmp/claude-0/s/543019230490/scratchpad/audit/city/deep/dome_air.png
- 東京タワー 35.65858, 139.74542 — /tmp/claude-0/s/543019230490/scratchpad/audit/city/sheets/tower.jpg

**Cause:** data/plateau.json has LOD1 there, js/plateauworker.js puts a generated facade on it; LOD2 closes everything that is lattice, arch or round. 大橋: PLATEAU has no model for the ring (roof share 0.03 of 9,710 m2, measured), so js/meshers.js builds the map outline as offices 19.5 m high.

**Data:** PLATEAU outline and height. Form: own models built from outline, known measures and photographs (as done for 雷門); no data source gives them.

**In reality:** 明治神宮: copper roofs of 流造, wood, gates; 大鳥居 12 m of cypress; 東京ドーム: white air-supported dome; 武道館: octagon with a curved 夢殿 roof; 大橋: blank concrete ring about 35 m high with a sloping garden on top.

**Gone when:** Pictures of the same cameras beside a photograph, one by one.

**Note:** 大橋 was reported as "two buildings in one footprint": measured, it is not.
