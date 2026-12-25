# Audit: what belongs to struct-shapes

From the audit of shapes; whole list in /tmp/claude-0/s/543019230490/scratchpad/audit/REPORT.md. The number is the place in the list over all kinds. Class: A = something stands there that does not exist; B = something real is missing; C = real thing in a wrong form; D = technical fault. Coordinates: lat, lon. Structure data: /tmp/claude-0/s/543019230490/scratchpad/st/struct-data/out/.github/dev-notes/structures-data.md

## 4. J07 Decks and bridges without piers, girders, arches, towers (class B, 16 points)

**Wrong:** Railway viaducts, decks and footbridges hang as flat slabs. 永代橋 has no arch, 清洲橋 no chains, the Rainbow Bridge no towers and lies low on many short piers.

**How often:** 315 decks without a pier within 15 m at 163 places (140 stations), 171,479 m2; 3 of 3 big bridges (永代橋, 清洲橋, レインボーブリッジ) are flat slabs. All Tokyo: known item 5, counted only.

**Where:**
- 有明 35.63393, 139.79385 — /tmp/claude-0/s/543019230490/scratchpad/audit/air/pics/all/deck_1.png
- 赤羽 35.77726, 139.72093 — /tmp/claude-0/s/543019230490/scratchpad/audit/air/pics/all/deck_3.png
- 永代橋 35.67630, 139.78750 — /tmp/claude-0/s/543019230490/scratchpad/audit/rail/sheets/eitai.jpg

**Cause:** js/meshers.js (from line 2070) builds elevated ways as a slab with a pier every 28 m, moved along the deck where a street or a track is below and left out where no free place is found; bridges get a slab and railing only (line 1877 says so itself: the real structure is not known yet).

**Data:** `t.shapes` (bents, spans, parapets) and `data/struct/landmarks` (205 bridges).

**In reality:** Rows of concrete columns or portals every 8 to 12 m under railways; 永代橋: steel arch of 184.7 m.

**Gone when:** Detector: `cd /tmp/claude-0/s/543019230490/scratchpad/audit/air; ROOT=<checkout> . ./env.sh; node sweep.js points_geo.json res/<new>.ndjson 118; python3 -I agg.py res/<new>.ndjson` (agg.py overwrites res/kinds.json and plates.json: copy them first). Kind "deck without piers". Eye: 永代橋, 清洲橋, レインボーブリッジ from the bank.

## 14. J16 Pavement roofs and raised walkways are solid walls (class C, 12 points)

**Wrong:** Black or grey blocks 4.5 m high stand on the pavement before the shops; raised walkways cut a garden in two like a wall 5 to 10 m high.

**How often:** pavement roofs: 3 blocks probed on 雷門通り; walkways: 品川セントラルガーデン, 都庁, 天王洲. All Tokyo: pavement roofs in the order of a hundred streets, walkways some hundred (guesses).

**Where:**
- 浅草 雷門通り 35.71073, 139.79669 — /tmp/claude-0/s/543019230490/scratchpad/audit/city/deep/kaminari_ar.png
- 品川セントラルガーデン 35.62741, 139.74144 — /tmp/claude-0/s/543019230490/scratchpad/audit/city/deep/shinagawa_r0.png
- 都庁 都民広場 35.69010, 139.69267 — /tmp/claude-0/s/543019230490/scratchpad/audit/city/sheets/tocho.jpg

**Cause:** PLATEAU pulls every roof and deck down to the ground; js/plateau.js `_survey` opens a low roof only with 55 % street or footway under it. Pavements are not ways of their own in the map.

**Data:** `t.ways()` kind 8 and 9 with height, `t.shapes` supports. For pavement roofs: model lower than 6 m, 2 to 6 m wide, parallel to a kerb.

**In reality:** Walkway: slim deck on columns, glass railing, people pass below. Pavement roof: thin roof on posts at the kerb, open to the street.

**Gone when:** Cameras kaminari_ar and shinagawa: free view and free way below.

**Note:** The pavement roofs need the post builder of wt-roofs (js/roofs.js): take it from there.

## 18. J18 Monorail and ゆりかもめ as a ballasted railway on a slab (class C, 8 points)

**Wrong:** Ballast, sleepers and two steel rails on a wide flat deck.

**How often:** 5 of 5 places (多摩センター, 多摩動物公園, 天王洲アイル, 汐留, 台場). All Tokyo: 東京モノレール, 多摩モノレール, ゆりかもめ and probably 日暮里・舎人ライナー: about 60 km.

**Where:**
- 天王洲アイル駅 35.62274, 139.75079 — /tmp/claude-0/s/543019230490/scratchpad/audit/rail/sheets/tennozu.jpg
- 多摩センター駅 35.62394, 139.42287 — /tmp/claude-0/s/543019230490/scratchpad/audit/rail/sheets/tamacenter.jpg
- 汐留駅 35.66292, 139.75998 — /tmp/claude-0/s/543019230490/scratchpad/audit/rail/sheets/shiodome.jpg

**Cause:** js/tileworker.js classifies every track as `rail` or `transit`; js/meshers.js `layTrack` draws the same bed for both.

**Data:** Class code 3 (monorail) in `t.levels`, beam width in the structure data, `deck.cls` monorail in `t.shapes`; ゆりかもめ and 舎人 are class 2.

**In reality:** Monorail: two slim concrete beams on T-shaped piers, open between them. ゆりかもめ and 舎人ライナー: smooth concrete track with side guide rails, no ballast.

**Gone when:** Eye at the three places; no ballast texture on class 2 and 3 above ground.

**Note:** The trains on it belong to struct-dependents.

## 19. J19 Elevated station box without columns and stairs (class C, 8 points)

**Wrong:** The station hangs as a box over the street.

**How often:** 3 of 5 stations of these lines: 多摩センター, 台場, 汐留. All Tokyo: 20 to 35 stations.

**Where:**
- 多摩センター駅 35.62394, 139.42287 — /tmp/claude-0/s/543019230490/scratchpad/audit/rail/sheets/tamacenter.jpg
- 台場駅 35.62589, 139.77141 — /tmp/claude-0/s/543019230490/scratchpad/audit/rail/sheets/daiba.jpg
- 汐留駅 35.66292, 139.75998 — /tmp/claude-0/s/543019230490/scratchpad/audit/rail/sheets/shiodome.jpg

**Cause:** js/plateau.js `_passages` opens the whole street strip under it; the piers of the line are not known to the game today.

**Data:** `t.shapes` bents under the station, stairs and lifts.

**In reality:** Large portal columns in the median or at both kerbs, stairs and lifts to the pavement.

**Gone when:** Eye: columns under the box, none on a lane.
