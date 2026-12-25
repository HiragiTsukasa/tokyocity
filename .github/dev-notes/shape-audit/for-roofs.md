# Audit: what belongs to roofs

From the audit of shapes; whole list in /tmp/claude-0/s/543019230490/scratchpad/audit/REPORT.md. The number is the place in the list over all kinds. Class: A = something stands there that does not exist; B = something real is missing; C = real thing in a wrong form; D = technical fault. Coordinates: lat, lon. Structure data: /tmp/claude-0/s/543019230490/scratchpad/st/struct-data/out/.github/dev-notes/structures-data.md

## 1. J01 Roof plate in the air (station roof, platform shed, concourse, low arcade) (class C, 20 points)

**Wrong:** A real roof is drawn as a slab 0.45 m thick, no posts, no beams, no walls, often black from below. This is what the owner saw at 久我山 (1,310 m2 at 9.3 m and 620 m2 at 5.5 m).

**How often:** 484 plates, 217,929 m2, at 269 places (240 of 650 stations) with nothing under them; 31 more (19,466 m2) with hardly anything; by eye at 18 of 42 stations. All Tokyo: about 240 stations. Tracks between stations are not measured, so this is a lower bound.

**Where:**
- 久我山 35.68798, 139.59946 — /tmp/claude-0/s/543019230490/scratchpad/audit/air/pics/x/x_kuga.png
- 東村山 35.76010, 139.46560 — /tmp/claude-0/s/543019230490/scratchpad/audit/air/pics/all/whole_1.png
- 上中里 35.74715, 139.74674 — /tmp/claude-0/s/543019230490/scratchpad/audit/air/pics/all/whole_4.png

**Cause:** js/plateau.js `_survey` (constants in line 111: CANOPY_SHED_H 11.6, CANOPY_ROAD_H 8.4, CANOPY_SLAB 0.45, CANOPY_CLEAR 4.6): a model with tracks under 25 % of it that is lower than 11.6 m, or a low long roof over a street, is given cut kind 2 = "whole". Everything below the roof is dropped, `lines` stays empty: no posts, no collision; `_raise` lifts all lower vertices to one height.

**Data:** PLATEAU LOD2 has the outline and the true roof, nothing below it. Platforms and their roofs: `t.stations` of the structure data (937 open platforms, 153 km, 463 stations). Post spacing is in no data: rule.

**In reality:** Platform shed: a row of steel posts every 5 to 10 m in the middle of the platform (or two rows), beams, thin roof 3 to 4.5 m over the platform. 橋上駅舎: a closed storey with windows standing on columns between the tracks, stairs down to the street.

**Gone when:** Detector: `cd /tmp/claude-0/s/543019230490/scratchpad/audit/air; ROOT=<checkout> . ./env.sh; node sweep.js points_geo.json res/<new>.ndjson 118; python3 -I agg.py res/<new>.ndjson` (agg.py overwrites res/kinds.json and plates.json: copy them first). Kind "plate" whole must fall to nearly 0 at the 438 places of air/plates.json. Then look from the platform and from the crossing at 久我山, 東村山, 上中里.

**Note:** Being worked on now: branch wt-roofs. The owner's own picture is owner_kugayama.png. The small petrol-station and shelter roofs (7 cases, 230 m2, `_passages`) belong here too.

## 3. J05 Track runs into the wall of a closed real building (class C, 16 points)

**Wrong:** The viaduct or the ground track ends at a facade; trains drive through windows. Largest: 葛西 1,196 m, 浮間舟渡 892 m, 高島平 824 m, 石神井公園 816 m, 青砥 595 m. At 高尾山口 and 山下 the deck cuts through a block with windows.

**How often:** 209 cases, 24.4 km of track: elevated 175 cases at 134 places (117 stations, 20.3 km), at ground level 34 cases at 34 places (30 stations, 4.1 km). All Tokyo: about 120 to 150 stations.

**Where:**
- 葛西 35.66362, 139.87292 — /tmp/claude-0/s/543019230490/scratchpad/audit/air/pics/all/eltrackreal_1.png
- 浮間舟渡 35.79117, 139.69134 — /tmp/claude-0/s/543019230490/scratchpad/audit/air/pics/all/eltrackreal_2.png
- 高尾山口 35.63245, 139.26928 — /tmp/claude-0/s/543019230490/scratchpad/audit/rail/p/takaosanguchi_3.png

**Cause:** js/plateau.js `_survey`: the opening is planned from the ground (ground + 4.6 m) and only for tracks at ground level; tracks on a viaduct are not used, so a cut model (kind 3) stays closed at deck height. Models higher than 32 m (CANOPY_MAX_H) over ground tracks stay uncut.

**Data:** Height of every elevated track: `t.ways()` (kind 1, 2), edges `l`, `r`, body below: `t.shapes`. Platform level: `t.stations`.

**In reality:** Viaduct station: platforms and roof above the deck are open at the ends, the station rooms lie under the deck; the hall roof spans both.

**Gone when:** Detector: `cd /tmp/claude-0/s/543019230490/scratchpad/audit/air; ROOT=<checkout> . ./env.sh; node sweep.js points_geo.json res/<new>.ndjson 118; python3 -I agg.py res/<new>.ndjson` (agg.py overwrites res/kinds.json and plates.json: copy them first). Kinds "eltrack/track into real" at 葛西, 浮間舟渡, 高島平, 石神井公園, 青砥. Ride one train through each.

**Note:** wt-roofs has opened the high buildings over ground tracks (恵比寿, 立川, 大井町, 大森 …). The elevated tracks need the heights of struct-heights first: agree on the order. The "floating equipment" pictures of 新宿, 新宿南口 and 品川 are this error seen from inside the closed model.

## 7. J06 Track or street runs into a block invented from the map (class A, 15 points)

**Wrong:** Where PLATEAU has no model, the station outline of the map becomes a closed block of flats or offices up to 31 m high across all tracks. 中野: 1,070 m of track inside one block.

**How often:** track: 94 cases, 9.4 km, at 43 places on viaducts and 25 at ground level; streets 21 cases, 540 m; expressway 8 cases, 833 m. All Tokyo: about 55 to 60 stations; expressway: 水天宮前 / 箱崎 and a few more.

**Where:**
- 中野 35.70573, 139.66443 — /tmp/claude-0/s/543019230490/scratchpad/audit/air/pics/all/trackgen_1.png
- 亀有 35.76613, 139.84682 — /tmp/claude-0/s/543019230490/scratchpad/audit/rail/p/c_kame_deck.png
- 八幡山 35.66991, 139.61545 — /tmp/claude-0/s/543019230490/scratchpad/audit/air/pics/all/eltrackgen_1.png

**Cause:** js/tileworker.js building loop with `guessHeights`: every footprint is pulled up from the ground; long thin footprints without a height are only kept low (5.2 m, line 823) and strips narrower than about 1.5 m over a street are lifted (line 1318); the rest stands closed on the ground. Nothing asks whether a track or a carriageway passes. The opening code works on PLATEAU models only.

**Data:** Track lines are in the same map tile; heights from `t.ways()`; `building=train_station`, `building=roof` and `layer` are in the OSM extract, not in the map tile.

**In reality:** 中野: a new 橋上駅舎 (passage opened 2026-12-06) with one storey over the tracks, open sheds below. 亀有, 八幡山, 五反野, 小菅, 神田: viaduct stations.

**Gone when:** Detector: `cd /tmp/claude-0/s/543019230490/scratchpad/audit/air; ROOT=<checkout> . ./env.sh; node sweep.js points_geo.json res/<new>.ndjson 118; python3 -I agg.py res/<new>.ndjson` (agg.py overwrites res/kinds.json and plates.json: copy them first). Kinds "into gen". Eye: 中野 platform, 亀有 deck, 八幡山.

**Note:** Without PLATEAU data (network failure, plateau=0) nearly every ground station looks like this: 久我山 becomes 6-storey flats over both tracks. The same rule fixes both.

## 13. J14 Opened station is a tunnel between blank walls (class C, 12 points)

**Wrong:** Smooth concrete walls stand directly beside track and platform; one cannot look across the station. In 上野 the ceiling shows bright hairlines.

**How often:** 7 of 42 stations: 町田, 下高井戸, 東京, 上野, 駒込, 国分寺, 三鷹. All Tokyo: 50 to 100 stations.

**Where:**
- 下高井戸駅 35.66614, 139.64160 — /tmp/claude-0/s/543019230490/scratchpad/audit/rail/sheets/shimotakaido.jpg
- 町田駅 35.54207, 139.44543 — /tmp/claude-0/s/543019230490/scratchpad/audit/rail/sheets/machida.jpg
- 東京駅 35.68126, 139.76670 — /tmp/claude-0/s/543019230490/scratchpad/audit/rail/sheets/tokyo.jpg

**Cause:** js/cutout.js `closings` / `planOpening`: the opening is cut along each track and every cut face is closed with a plain liner; platforms between the tracks stay solid.

**Data:** Platforms and tracks: `t.stations`. Column places: rule (between the tracks, on the platforms).

**In reality:** One open hall under the building with rows of columns; tracks and platforms side by side.

**Gone when:** Standing on the middle platform of 東京, 上野, 下高井戸 one sees the neighbouring platforms. No bright lines in the ceiling.

## 15. J17 Part of a building hangs in the air over the way (class C, 12 points)

**Wrong:** The lower part was cut away with the street or the track, the upper part stays as a block: 新橋 ゆりかもめ 868 m2, 立川南口, 有明.

**How often:** 47 cases without support, 10,289 m2, at 54 places; 19 more hardly carried; small boxes over the tracks of 東京 (3). All Tokyo: about 60 stations.

**Where:**
- 新橋 35.66555, 139.75949 — /tmp/claude-0/s/543019230490/scratchpad/audit/air/pics/all/cutpart_1.png
- 立川南口 35.69611, 139.41227 — /tmp/claude-0/s/543019230490/scratchpad/audit/air/pics/all/cutpart_3.png
- 有明 35.63454, 139.79333 — /tmp/claude-0/s/543019230490/scratchpad/audit/air/pics/all/cutpart_2.png

**Cause:** js/plateau.js cut kind 3 with js/cutout.js: everything below the clearance is removed over the whole strip, no column is left at its edges.

**Data:** Columns of the line itself: `t.shapes`; else rule (columns at the kerbs).

**In reality:** Such blocks stand on columns or on closed storeys beside the way.

**Gone when:** Detector: `cd /tmp/claude-0/s/543019230490/scratchpad/audit/air; ROOT=<checkout> . ./env.sh; node sweep.js points_geo.json res/<new>.ndjson 118; python3 -I agg.py res/<new>.ndjson` (agg.py overwrites res/kinds.json and plates.json: copy them first). Kind "plate" part. Eye at the three places.

**Note:** The boxes at 東京 stand over sheds that are all cut (kind 3); that they are left-over roof pieces of these is likely, not proved.

## 17. J15 Covered shopping streets are open to the sky (class B, 10 points)

**Wrong:** The roof that makes these streets what they are is missing.

**How often:** 5 of 5: 中野サンモール, ハッピーロード大山, 吉祥寺サンロード, 阿佐ヶ谷パールセンター, 武蔵小山パルム. All Tokyo: a few dozen arcades (from memory).

**Where:**
- 中野サンモール 35.70700, 139.66575 — /tmp/claude-0/s/543019230490/scratchpad/audit/rail/p/c_arc_sunmall.png
- ハッピーロード大山 35.74912, 139.70002 — /tmp/claude-0/s/543019230490/scratchpad/audit/rail/p/c_arc_happy.png
- 武蔵小山パルム 35.61900, 139.70650 — /tmp/claude-0/s/543019230490/scratchpad/audit/rail/p/c_arc_palm.png

**Cause:** Neither PLATEAU nor the map tile holds them, and nothing builds one. Only a few exist as models (大森ミルパ 13111:263#395, 新御徒町 佐竹 13106:315#66, 蒲田 13111:64#344).

**Data:** OSM extract: `covered=yes`, `arcade`, `building=roof` on the street; else a list of names with start and end, width from the frontages, height 8 to 10 m.

**In reality:** Steel frames every 5 to 8 m over the full width, a vaulted or gabled translucent roof 8 to 12 m up, round lamps, name board at the entrance.

**Gone when:** Share of the street length under a roof at the five arcades (rail measured 0 m on 1,790 to 2,810 m).

**Note:** アメ横 is open in reality: no error.

## 20. J23 Shed or shelter as a block of flats or a shop (class A, 8 points)

**Wrong:** A platform roof or tram shelter from the map becomes a house, 2 m deep and three storeys high.

**How often:** 3 seen: 福生 (five storeys on the platform), 町屋駅前 (two platforms); shelters at 赤羽; 0 of 14 other tram stops. All Tokyo: 10 to 40 places.

**Where:**
- 福生駅 35.74194, 139.32769 — /tmp/claude-0/s/543019230490/scratchpad/audit/rail/sheets/fussa.jpg
- 町屋駅前 (1) 35.74274, 139.78099 — /tmp/claude-0/s/543019230490/scratchpad/audit/rail/p/c_machi_side.png
- 町屋駅前 (2) 35.74283, 139.78092 — /tmp/claude-0/s/543019230490/scratchpad/audit/rail/p/c_machi_side2.png

**Cause:** js/tileworker.js guessHeights: no height and no type in the map tile, so the height of the neighbours is taken.

**Data:** `t.stations` platforms and roofs: an outline that lies on a platform is a roof on posts.

**In reality:** An open roof on posts, 3 m high.

**Gone when:** No generated house whose centre lies on a platform of `t.stations`.

## 21. J24 Public street runs into a closed real building (class C, 8 points)

**Wrong:** A facade stands across the carriageway: 新富町 34 m, 大森海岸 23 m, 汐留 22 m, 羽田 第3 75 m.

**How often:** 54 cases, 583 m, at 48 places. All Tokyo: about one per square kilometre of built-up area together with J06, so of the order of 1,000 (rough).

**Where:**
- 新富町 35.67184, 139.77202 — /tmp/claude-0/s/543019230490/scratchpad/audit/air/pics/all/streetreal_2.png
- 大森海岸 35.58862, 139.73584 — /tmp/claude-0/s/543019230490/scratchpad/audit/air/pics/all/streetreal_3.png
- 汐留 35.66175, 139.76153 — /tmp/claude-0/s/543019230490/scratchpad/audit/air/pics/all/streetreal_4.png

**Cause:** js/plateau.js `_survey` / `_passages`: opened only where the map way passes the tests of length and share; heights of ramps are not known (some of these streets run over or under the model).

**Data:** `t.ways()` (kind 1, 2, 6) tells which pass above or below.

**In reality:** The street passes under a building on columns, or over it on a deck.

**Gone when:** Detector: `cd /tmp/claude-0/s/543019230490/scratchpad/audit/air; ROOT=<checkout> . ./env.sh; node sweep.js points_geo.json res/<new>.ndjson 118; python3 -I agg.py res/<new>.ndjson` (agg.py overwrites res/kinds.json and plates.json: copy them first). Kind "street into real". Walk through the three.

**Note:** Service roads (246 cases) are mostly real garage entrances: only the bus stations of 東京八重洲, バスタ新宿 and 上野 deserve a look.

## 24. J22 Ceiling too low over the rails (class C, 6 points)

**Wrong:** The opened model has its underside 1.2 to 4 m above the rails; a train passes through the ceiling. 新高島平 1.2 m; the largest hit of the detector, 京急蒲田 (1.6 m, 1,185 m), is not visible in its picture.

**How often:** 102 cases, 9.7 km of track, 95 places (79 stations); 4 of 9 pictures show it: upper estimate. All Tokyo: at most 80 stations.

**Where:**
- 葛西臨海公園 35.64433, 139.86169 — /tmp/claude-0/s/543019230490/scratchpad/audit/air/pics/all/low_4.png
- 新高島平 35.79024, 139.65414 — /tmp/claude-0/s/543019230490/scratchpad/audit/air/pics/y/y_low_5.png
- 旗の台 35.60492, 139.70236 — /tmp/claude-0/s/543019230490/scratchpad/audit/air/pics/y/y_low_8.png

**Cause:** js/plateau.js clearance = ground + CANOPY_CLEAR 4.6 m, measured from the ground, not from the rails on their viaduct or bed.

**Data:** `t.ways()` for the rail level.

**In reality:** At least 4.8 to 5.5 m clear over the rail.

**Gone when:** Detector: `cd /tmp/claude-0/s/543019230490/scratchpad/audit/air; ROOT=<checkout> . ./env.sh; node sweep.js points_geo.json res/<new>.ndjson 118; python3 -I agg.py res/<new>.ndjson` (agg.py overwrites res/kinds.json and plates.json: copy them first). Kind "low". Ride a train through 葛西臨海公園 and 新高島平.

**Note:** wt-roofs already measures from the rails for ground tracks and decks of bridges.

## 28. J26 Generated building hangs low over the ground (class A, 4 points)

**Wrong:** A long box with windows hangs at the height of the head.

**How often:** 6 cases, 2,032 m2: 梅屋敷 800 m2 at 1.6 m, 片倉 638 and 531 m2 at 3 m. All Tokyo: a handful of stations.

**Where:**
- 梅屋敷 (from the street) 35.56714, 139.72840 — /tmp/claude-0/s/543019230490/scratchpad/audit/air/pics/x/x_ume.png
- 片倉 35.63953, 139.34047 — /tmp/claude-0/s/543019230490/scratchpad/audit/air/pics/all/genplate_2.png
- 梅屋敷 35.56714, 139.72840 — /tmp/claude-0/s/543019230490/scratchpad/audit/air/pics/all/genplate_1.png

**Cause:** js/tileworker.js lines 769 and 826: `render_min_height` of the map (at least 2.7 m) counts from the ground at the base of the building, not from the viaduct it belongs to; 1.6 m is what is left where the ground rises. Read from the code (these footprints are far too wide for the only other lifting rule, line 1318), not measured on the object.

**Data:** `t.ways()` deck height, `t.stations`.

**In reality:** Side walls and roof of the platforms on the viaduct.

**Gone when:** Detector: `cd /tmp/claude-0/s/543019230490/scratchpad/audit/air; ROOT=<checkout> . ./env.sh; node sweep.js points_geo.json res/<new>.ndjson 118; python3 -I agg.py res/<new>.ndjson` (agg.py overwrites res/kinds.json and plates.json: copy them first). Kind "plate" gen: 0.

## 31. J31 Building that has been pulled down (class C, 3 points)

**Wrong:** The old 橋上駅舎 of 東村山 (closed 2019, demolished) still hangs there.

**How often:** 1 certain: 東村山. All Tokyo: every rebuilt station and building since 2020 to 2023; needs a list.

**Where:**
- 東村山駅 35.76047, 139.46591 — /tmp/claude-0/s/543019230490/scratchpad/audit/rail/sheets/higashimurayama.jpg
- 東村山 (sheds) 35.76010, 139.46560 — /tmp/claude-0/s/543019230490/scratchpad/audit/air/pics/all/whole_1.png
- 東村山 (without PLATEAU) 35.76047, 139.46591 — /tmp/claude-0/s/543019230490/scratchpad/audit/rail/sheets/higashimurayama_p0.jpg

**Cause:** PLATEAU data of 2020 to 2023.

**Data:** None automatic: list of model ids to leave out.

**In reality:** Station being raised onto a viaduct.

**Gone when:** Model ids of 東村山 left out; eye.
