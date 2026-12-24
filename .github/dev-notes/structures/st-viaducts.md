# st-viaducts: real heights of railways and expressways in Tokyo (data complete)

Tokyo has 2,996 km of single track and carriageway outside tunnels. Heights exist for 98.2 %: 91.4 % measured in the laser scan, 3.5 % from short gaps or the second track, 1.4 % derived, 1.9 % interpolated over longer gaps. Reading the 2,872 sheets along the lines took 39.5 GB; nothing was left out for traffic reasons.

## 1. Files

Folder: /tmp/claude-0/s/543019230490/scratchpad/st/st-viaducts/

|File in that folder|Content|Size|
|---|---|---|
|tracks/index.json|Index of 306 z14 tiles `tracks/<x>_<y>.json`: 3D polylines with type, source, deck edges, wall tops, road cross slope. **Best input for the game**|3.5 MB, gzip 1.1 MB, largest 95 kB|
|tracks.json.gz|The same in one file; units in its header|0.9 MB|
|decks.ndjson|Requested format, about every 10 m, everything not at grade: 171,034 samples. Extra: `t` type, `l`/`r` deck edges, `pl`/`pr` wall tops above y, `c`/`s` chain and metre, `flag`|38 MB|
|grade.ndjson|The same at grade: 123,632 samples|26 MB|
|stretches.json|3,366 tracks split into viaduct, embankment, grade, cutting, tunnel, with positions and heights|3.1 MB|
|stops.json, platforms.json|1,774 stops with bed level; 739 platforms (455 reliable)|0.5 MB|
|shape.json, crossings.json, piers_monorail.ndjson|Widths and walls; 682 street crossings with depth; monorail piers|0.3 MB|
|LOG.md|All fields, method, how to repeat||

- **y = top of ballast/slab, road surface or monorail beam (T.P.). Rail top = y + 0.17 m** (measured at 159 level crossings).
- Stretches without a height are absent (no row, polyline ends), not null.
- `th` is not filled per sample; depths are in crossings.json.

## 2. Source and licences

The scan comes as 400 x 300 m sheets (LAS in ZIP, 53 points/m2 in the one I examined completely). I found no lighter form; range requests read 6-14 MB instead of about 120 MB per sheet.

|Source|Licence|Attribution (my wording; I found no prescribed text)|
|---|---|---|
|Laser scan and its ground grid, [区部](https://www.geospatial.jp/ckan/dataset/tokyopc-23ku-2024) and [多摩](https://www.geospatial.jp/ckan/dataset/tokyopc-tama-2023)|CC BY 4.0|「東京都デジタルツイン実現プロジェクト 区部点群データ・多摩地域点群データ」（東京都、CC BY 4.0）を加工して作成|
|Map lines|ODbL 1.0|© OpenStreetMap contributors|
|PLATEAU models (17.5 km, via st-bridges)|PDL1.0|出典：国土交通省 Project PLATEAU|

GSI tiles served only for checks and are not contained.

## 3. Coverage inside Tokyo

Lengths in km, shares in % of the length outside tunnels. Short = gap up to 60 m or second track. Derived = PLATEAU, joining track, deck above, or read by eye. Long = interpolated over 60 m to 1.55 km.

|Class|km|viaduct|bank|grade|cutting|tunnel|measured|short|derived|long|missing|viaduct height p50/p90 (m)|
|---|---|---|---|---|---|---|---|---|---|---|---|---|
|Rail|1668|512|164|575|179|213|92.0|4.0|0.4|1.8|1.8|6.9/11.5|
|Subway|488|41|2|4|3|438|88.5|6.4|0.1|2.9|2.0|7.4/11.0|
|Monorail|70|59|0|0|0|9|80.6|6.8|0.5|9.3|2.9|12.0/17.1|
|AGT|62|50|0|10|0|0|76.5|7.4|11.9|0.9|3.3|12.7/19.2|
|Tram|24|1|0|22|2|0|98.1|1.9|0|0|0|3.8/7.1|
|Sidings|692|70|31|547|22|8|94.4|1.4|1.0|1.3|1.9|7.1/11.9|
|Expressway|548|357|31|35|30|92|90.0|3.8|3.3|2.1|0.7|11.5/19.9|
|Ramps|210|121|14|43|17|7|87.9|3.8|2.8|1.8|3.8|10.8/21.5|

Viaduct = mapped bridge off the ground, or more than 1.8 m above the bare-earth grid (`unmarked`, 34 km of main rail lines). Bank/cutting = 1.5 m above/below the ground beside.

## 4. Accuracy

|Test|Result|
|---|---|
|Ground stretches against GSI 1 m terrain (n 56,221; whether GSI used the same flights is unknown)|median 0.00; p95 0.17 at grade, 0.50 banks, 0.44 cuttings|
|Expressway against PLATEAU road models (n 12,405)|median +0.09; absolute p50 0.18, p90 1.85 m|
|2023 against 2024 flight (0.2 km only)|0.02-0.05 m|
|Two measured tracks at a common map node, before joining (n 1,784)|p95 0.03 m rail, 0.06 m road|
|Steps over 0.3 m on running lines|0 after correction, about 700 before: consistency, not accuracy|

Steepest measured gradient at every open-air place for which I found a published value:

|Place|Over 60 m|Over 100 m|Published (‰)|
|---|---|---|---|
|上野東京ライン 神田|34.8-35.1|35.1-35.6|[35](https://jcmanet.or.jp/bunken/kikanshi/2010/12/035.pdf)|
|日比谷線 南千住-三ノ輪|39.5-40.9|39.2-40.0|[39](https://trafficnews.jp/post/536405/2)|
|東西線 深川 depot line|42.6-43.7|41.4-42.1|[40](https://trafficnews.jp/post/536405/2)|
|舎人ライナー 扇大橋-足立小台 (one track)|50.3|50.1|[50](https://tabi-mag.jp/tk0558/)|
|ゆりかもめ 有明 depot branch|60.4|60.3|[60](https://trafficnews.jp/post/130398)|
|都電 王子駅前-飛鳥山|61.7-69.8|49.4-64.8|[66.7](https://trafficnews.jp/post/536405)|

Largest error inside artificial gaps, p50/p90 in m:

|Gap|Rail|Expressway|Monorail/AGT|
|---|---|---|---|
|60 m|0.04/0.11|0.06/0.18|0.06/0.18|
|120 m|0.08/0.20|0.12/0.49|0.12/0.36|
|300 m|0.24/0.65|0.41/2.13|0.76/1.54|
|600 m|0.65/2.00|1.16/4.20|2.15/4.77|

**st-bridges** read the same scan. Before it had my data, 277 samples agreed (p50 0.01 m); later agreement proves nothing. 297 places still differ by over 1 m. I examined 15 and kept my level in all (it had read roofs, trusses, streets or other decks); the rest are unchecked. PLATEAU LOD2 decks differ from the scan by over 1 m in 27-28 % of 672 samples, cause not examined.

## 5. Known places

Bed level in T.P. m, height above ground in brackets; * = hidden there, interpolated or derived.

|Place|Level|
|---|---|
|東京|山手 8.0 (4.7), 新幹線 11.2-11.3, 中央 17.05 (13.5)|
|神田|中央 10.5, 山手 10.7, 新幹線 14.4*, 上野東京ライン 23.5 (18.8)|
|秋葉原 / 御徒町|山手 10.8, 総武 17.55 (13.7) / 10.1 (6.8)|
|上野|upper 11.8-12.2 (6.7); ground-level platforms missing, their tracks 4.4-4.5 just north|
|日暮里|JR 6.4-6.6, 京成 7.0* and 20.0, 舎人 18.7 (14.7)|
|中目黒 / 高円寺|14.5 (5.3) / 49.5 (7.7)|
|京急蒲田|20.3 (18) and 12.0* (9.7)|
|品川 / 高輪ゲートウェイ|JR 2.9-3.1, 京急 9.6 (6.6), 新幹線 2.2-2.8* / 3.3-3.5|
|新宿|37.5 at grade; the 甲州街道 crosses above it at 44.1-44.2 (st-bridges), not below|
|渋谷|JR 20.1 (4.5); 銀座線 hidden by its roof, 26.8 (11.5) just outside|
|舎人ライナー 扇大橋 / 足立小台|15.6 / 19.9|
|ゆりかもめ 新橋 / 有明|20.3 (16.8) / 24.8|
|多摩モノレール 立川北|103.6 (19.4)|
|東京モノレール 天王洲アイル / 羽田第3|12.0* / 16.5|

The only published height I found is for the 上野東京ライン structure, [20-24 m above ground](https://jcmanet.or.jp/bunken/kikanshi/2010/12/035.pdf). Measured there: wall tops 21.2 m (median), bed 18.4 m.

## 6. Shapes (measured unless marked)

|Class|Deck width p25/p50/p75 (m)|Walls 0.3-1.6 m: share, median|Higher walls: share, median|
|---|---|---|---|
|Rail, 2 tracks|9.5/10.4/11.6|53 %, 1.26|35 %, 1.92|
|Rail, 4 tracks|18.4/19.2/21.8|as above|as above|
|Shinkansen, 2 tracks|11.0/11.4/11.7|32 %, 1.16|56 %, 2.06|
|AGT, 2 tracks|7.8/7.9/9.9|94 %, 1.07|3 %|
|Expressway, 1 carriageway|8.6/9.6/11.8|41 %, 0.93|48 %, 2.86|
|Expressway, 2 carriageways|16.9/18.3/21.4|as above|as above|

- Depth from bed to street clearance sign: rail median 2.0 m (p25-p75 1.3-3.0, n 605), expressway 3.1 m (n 29). Upper bounds, because signs understate clearance.
- Platforms: y + 1.26, AGT 1.08, monorail 1.23. Shinkansen 1.42: assumption.
- Slope width/height: rail bank 0.96, cutting 0.69; about a quarter of the sides are vertical walls.
- Piers: 多摩モノレール every 22 m (longest 43), 東京モノレール about 20 m (40), 中央線 upper viaduct 東京-神田 36-58 m. Expressway models of st-bridges: median 41 m, 72 % single columns, about 2 x 2 m.
- Assumption: other columns and arches are invisible from the air. Use frames every 8-10 m, brick arches of 8-12 m at 東京-神田/有楽町.

## 7. Missing or uncertain

|Place|Now|How to fill|
|---|---|---|
|青梅線 beyond 青梅, 10.7 km|missing, sheets not published|GSI terrain; bridges by hand|
|Mapped tunnels (underpasses, covered depots), 11 km|missing, hidden|between portals|
|Other ground stretches, 18 km|missing|terrain (p95 0.17 m)|
|Bridges, 16.5 km (ramps 2.4, 保土ヶ谷バイパス 1.2, 川口線 0.6, 銀座線 渋谷 0.5)|missing, hidden or ambiguous|from neighbours, by hand|
|荒川 mouth, 湾岸線 and 京葉線, 0.75 km|interpolated, crest about 29.5/28; sheet not published|drawings|
|京浜運河: 東京モノレール 1.55 km, 1号羽田線 1.5 km|interpolated|later scan|
|川口線 at the prefecture border, 0.8 km|interpolated|Saitama data (not checked)|
|新幹線 at 神田 and 品川, 0.5 km each|interpolated; my estimate 0.5-1 m off|drawings|
|Rainbow Bridge|PLATEAU shape tied to measured ends: road 67.2, ゆりかもめ 59.4|good enough|
|京王線 千歳烏山-仙川, 1.7 km|[raised after the scan](https://trafficnews.jp/post/686326), old level kept (`newer-than-scan`)|later scan|
|西武新宿線 東村山|[new viaduct](https://www.metro.tokyo.lg.jp/information/press/2026/03/2026030527), partly interpolated|later scan|

About 140 ambiguous places were decided by hand; reasons are in scripts/manual.py.

## 8. Recommendations

1. Load the tiles. Run trains at y + 0.17, put platforms at y + 1.26.
2. Use the type `t`, never the map's bridge tag. A "tunnel" with a height is a short underpass.
3. Build decks from `l`/`r` and walls from `pl`/`pr` (tiles: `a`/`b`); use section 6 where absent. Depth 2.0 m for rail, 3.1 m for expressways, less where a street needs clearance.
4. Trust `conf` from 0.8 up. Below 0.6 (33 km, gaps over 200 m) expect the 300-600 m errors above.
5. Where st-bridges covers the same structure, take rail and expressways from here so that ends meet.
