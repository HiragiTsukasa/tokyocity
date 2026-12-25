# Audit: what belongs to roadmap-6

From the audit of shapes; whole list in /tmp/claude-0/s/543019230490/scratchpad/audit/REPORT.md. The number is the place in the list over all kinds. Class: A = something stands there that does not exist; B = something real is missing; C = real thing in a wrong form; D = technical fault. Coordinates: lat, lon. Structure data: /tmp/claude-0/s/543019230490/scratchpad/st/struct-data/out/.github/dev-notes/structures-data.md

## 2. J02 Ordinary houses with a flat lid (class C, 20 points)

**Wrong:** Small wooden houses are boxes with a horizontal lid; the roof tiles are painted on the flat lid. From above and on slopes whole districts look like a field of boxes.

**How often:** 466 of 466 low buildings in 文京 関口, 67 of 69 in 永山, 46 of 46 at 明治神宮, 216 of 628 in 浅草 (city probe). All Tokyo: every ward and city that PLATEAU has only as LOD1: by the places looked at the larger part of the land; share of all Tokyo not measured.

**Where:**
- 京島 橘銀座 35.71635, 139.82162 — /tmp/claude-0/s/543019230490/scratchpad/audit/city/sheets/kyojima.jpg
- 文京 関口 35.71265, 139.72314 — /tmp/claude-0/s/543019230490/scratchpad/audit/city/sheets/bunkyo.jpg
- 永山 35.62586, 139.44789 — /tmp/claude-0/s/543019230490/scratchpad/audit/city/sheets/tamanew.jpg

**Cause:** data/plateau.json lists LOD1 tiles for these districts; js/plateauworker.js draws LOD1 as the outline pulled up to one height with a generated facade. The generated houses of js/meshers.js have pitched roofs, the LOD1 models do not get them.

**Data:** LOD1 gives outline and one height. No roof shape in PLATEAU there. Rule from outline, area, height and use (map tag; the PLATEAU attributes 用途 and 階数 of the city model would be better, not in the game data today).

**In reality:** Gable or hip roofs of 20 to 30 degrees with eaves of 0.3 to 0.6 m; flat only for blocks of flats and shops.

**Gone when:** Count models under 11 m whose roof is one level within 300 m of 江戸川橋, 永山, 京島; look at the same three cameras.

## 10. J03 White rectangles all over every flat roof (class A, 15 points)

**Wrong:** The same few white units repeat every 8 m over the whole roof: on houses, on the shrine, on platform sheds, on the dome. From any higher point the city looks spotted.

**How often:** in every picture from above where the photo textures of PLATEAU are missing (own observation; not counted by the finders): 明治神宮, 東京ドーム, 大橋, 品川, 滝本, 京島. All Tokyo: all of Tokyo wherever the roof is generated.

**Where:**
- 明治神宮 35.67534, 139.69941 — /tmp/claude-0/s/543019230490/scratchpad/audit/city/deep/meiji_r5.png
- 大橋ジャンクション 35.65108, 139.68797 — /tmp/claude-0/s/543019230490/scratchpad/audit/join/p_ohashi.png
- 品川駅 (above) 35.62867, 139.73917 — /tmp/claude-0/s/543019230490/scratchpad/audit/rail/sheets/shinagawa.jpg

**Cause:** js/textures.js, about line 613: layer ROOF_FLAT is an 8 m tile with four painted "rooftop units"; js/meshers.js and js/plateauworker.js use it for every flat roof whatever its size or use.

**Data:** None needed: plain waterproofing layer without units; units as separate things only on blocks of flats and offices, few and at random places.

**In reality:** Large flat roofs are plain grey or green sheets with a parapet and some groups of machines; houses, shrines and sheds have none.

**Gone when:** Look straight down at 明治神宮 and 大橋: no repeating rectangles. The plain layer must still show no visible 8 m repeat.

**Note:** Small change with a large effect; could be pulled forward.
