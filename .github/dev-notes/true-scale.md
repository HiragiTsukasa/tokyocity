ROADMAP ITEM 1 (world back to TRUE SCALE) — finished in the working tree /home/user/tokyocity. Nothing committed or pushed by me. (HEAD moved f7a0016 -> f8b6332 during the run: another agent's commit, only .github/dev-notes and .github/dev-tools.)
Final state checks: node --check passes for all 26 js files; one cache version only (52 references, all ?v=3); no TODO/準備中/placeholder text in my files; no scratch files in the repo; no test process left running.

== 1. WHAT CHANGED (before -> after) ==
js/config.js: WORLD_SCALE 0.6 -> 1 (single-constant mechanism kept). QUALITY viewRadius/fogNear/fogFar: low 220/125/255 -> 280/165/325, mid 290/170/335 -> 380/225/425, high 400/240/455 -> 520/310/565. CELLS 6 -> 8. STATION_RADIUS 60 -> 100, STATION_LINE_EXTRA 9 -> 15, LANDMARK_RADIUS 80 -> 130. Walk 1.4 / run 4.2 m/s unchanged.
js/geo.js: metres per degree now GRS80 at the origin latitude: MX 90,422.03 -> 90,525.18, MZ 110,946 -> 110,953.10.
js/world.js: MAX_TILES 9 -> 8.
js/tileworker.js: carriageway widths by class [14,16,14,10,8,5.5,4] -> [14,16,14,9,7,5,4] m, sidewalks [0,4,3.5,3,2,0,0], rural set [14,7,7,6,5.5,4,3.5], rail 3.5 -> 3.8 m; widths are fitted to the real frontages; the set-back pass now acts only on genuine carriageway overlaps.
js/meshers.js: lane markings follow the fitted width. js/traffic.js: real train formations, MAX_TRAIN_CARS 8 -> 15. js/minimap.js: real PLATEAU outline raster wherever a real model is shown.
js/plateau.js presets (low/mid/high): radius 150/220/330 -> 335/435/575 m (10 m beyond the fog), photoRadius 285/375/575, texture budget 512²/724²/1024² (1024²/1448²/2048² within 25/35/50 m), maxTiles 44/66/110, maxTexMB 70/180/600, maxTris 0.6/1.0/2.0 M, concurrency 2/3/4, cache 40/80/128 MB.
Data saver (my change): shape radius 190/250/340 -> full 335/435/575; photos within 60 m only; shapes for every ward come from the no-texture edition (data/plateau.json `nu`, 45 LOD2 sets; 新宿区 `z:1`).
Streets through buildings (new, my change): a model that blocks the full carriageway where the map continues the street gets a gate cut out of its walls (street width incl. sidewalks, 4.6 m high) with a plain liner. Applies where the map has no building and the model is under 48 m over the street, and where the map itself draws a public street through a building (any height). Service roads only under models below 48 m overall.
README.md: scale, distance, data and passage sentences updated to the measured numbers. index.html: ONE sentence in the #plateau-lite button text (outside my files; previous agent edited it once, I once).
Not modified: js/props.js, js/trainride.js.

== 2. DECISIONS ==
Set-back pass: kept only for genuine overlaps. Trigger rate 丸の内 0/131, 銀座 3/983 (0.3 %), 歌舞伎町 23/1254 (1.8 %), 道玄坂 20/1157 (1.7 %), 世田谷 39/2862 (1.4 %), 八王子 3/890 (0.3 %); no building dropped. Previous build: 29–54 %.
Data-saver default: ON for phones/tablets unless the browser reports a non-cellular connection (iOS Safari never reports, so iPhones always start with it on; one-time toast, one toggle). Reason: a wrong guess on cellular costs 46–83 MB per arrival at 中; a wrong guess on Wi-Fi costs only photo range.

== 3. MEASUREMENTS (headless Chromium, software GL; 0 console/page errors and 0 PLATEAU failures in every run) ==
Boot matrix: 63 runs (7 places x low/mid/high x desktop / iPhone saver-off / iPhone default) + 21 saver runs + 22-run final smoke matrix on the final bytes (same numbers).
Normal mode, desktop/iPhone: calls, triangles (k), heap MB | tiles (photo/shape), texture MB, downloaded MB
東京駅   low 83/70, 128/91, 54/55 | 28 (26/2), 37.9, 30.9 · mid 104/87, 200/150, 69/66 | 38 (33/5), 90.1, 45.6 · high 155/115, 326/230, 91/101 | 48 (48/0), 262.5, 77.2
銀座四丁目 low 83/67, 273/246, 73/81 | 18 (12/6), 28.1, 49.5 · mid 91/70, 294/263, 90/104 | 28 (23/5), 85.7, 83.3 · high 139/99, 373/312, 112/127 | 43 (43/0), 276.8, 123.5
歌舞伎町 low 77/61, 212/169, 95/89 | 20 (20/0), 30.8, 46.2 · mid 87/71, 235/192, 86/103 | 23 (23/0), 77.7, 52.9 · high 130/103, 330/256, 110/118 | 43 (40/3), 245.6, 72.9
渋谷     low 80/70, 172/155, 74/78 | 21 (16/5), 29.5, 48.8 · mid 105/91, 250/206, 90/100 | 33 (26/7), 85.7, 74.6 · high 141/108, 342/261, 107/108 | 50 (48/2), 289.4, 105.5
世田谷   low 66/55, 120/88, 61/61 | 9 (0/9), 0, 5.3 · mid 83/63, 176/139, 73/70 | 15 (0/15), 0, 9.5 · high 107/78, 216/163, 92/95 | 22 (0/22), 0, 14.3
八王子   low 59/50, 124/103, 57/87 | 13 (6/7), 12.1, 21.2 · mid 70/59, 156/135, 68/69 | 15 (13/2), 42.9, 31.7 · high 110/87, 222/190, 82/84 | 25 (24/1), 176.9, 51.4
奥多摩駅 low 60/49, 99/94 · mid 58/48, 119/112 · high 92/66, 173/152 | 1 LOD1 tile, 2.4 MB
Data saver (iPhone default): calls, triangles (k), heap MB | tiles (photo/shape), texture MB, downloaded MB
東京駅 low 60, 90, 60 | 28 (3/25), 8.0, 11.1 · mid 76, 150, 67 | 38 (3/35), 14.7, 16.0 · high 100, 230, 95 | 48 (3/45), 28.1, 26.3
銀座 low 61, 246, 85 | 18 (4/14), 13.4, 34.5 · mid 63, 263, 105 | 28 (4/24), 26.8, 43.6 · high 88, 314, 130 | 43 (4/39), 53.6, 52.7
歌舞伎町 low 55, 169, 85 | 20 (3/17), 8.0, 12.7 · mid 65, 192, 104 | 23 (3/20), 16.1, 13.3 · high 94, 256, 134 | 43 (3/40), 32.2, 15.9
渋谷 low 64, 154, 80 | 21 (2/19), 6.7, 19.9 · mid 81, 204, 94 | 33 (2/31), 13.4, 28.7 · high 96, 261, 120 | 50 (2/48), 26.8, 36.2
世田谷 5.3 / 9.5 / 14.3 MB (no photos there, no saving) · 八王子 16.0 / 18.0 / 25.1 MB · 奥多摩 2.4 MB
Against the previous build (mid about 70–80 calls, 80–140k triangles): iPhone mid is 48–91 calls (55–83 with the saver) and 112–263k triangles; desktop mid 58–105 calls. Triangles are up to about 2x at dense places because real shapes now fill the whole fog radius.
Ring check (generated building inside the fog with no real tile loaded): 0 in all runs except 歌舞伎町 mid = 1 (新宿駅 footprint, nearest edge 393 m of 425 m fog).
Data reduction: no-texture edition for saver shapes saves 7 MB (銀座) / 5 MB (東京) per arrival versus ranged photo-edition geometry; both editions have identical building lists and boxes (19/24/9 tiles compared at 銀座/渋谷/八王子).
Walking 600 m at mid, iPhone: 銀座 normal 84 -> 129 MB (75 MB/km), saver 45 -> 76 MB (52 MB/km); 歌舞伎町 normal 53 -> 62 MB (15 MB/km), saver 14 -> 33 MB (32 MB/km); 渋谷 saver 29 -> 51 MB (36 MB/km).
Distances, in-game vs GRS80 geodesic: 東京〜有楽町 773.6 / 773.6 m; 東京〜新宿 6074.8 / 6074.5; 東京〜渋谷 6416.7 / 6417.4; 新宿〜八王子 32912.1 / 32915.5; 東京〜奥多摩 62292.9 / 62245.6 (+47.3 m, 0.08 %).
Road widths (urban median): minor 5.0 m, tertiary 7 (+1.94 sidewalk), secondary 9, trunk 16; 奥多摩 minor 4, trunk 6.7.
Passability bot, stalled streets, previous 0.6 build -> final tree: 丸の内 0 -> 0, 銀座 6 -> 0, 歌舞伎町 5 -> 1, 道玄坂 9 -> 3, 世田谷 0 -> 0, 八王子 2 -> 0, 奥多摩 1 -> 1. Streets with no way round within 12 m: 0 at all seven. No new blocked street. Extra places: 秋葉原 no-way 3 -> 0, 新橋 3 -> 0, 池袋 0, 上野 0, 新宿 8 (see defects).
Fast travel / train arrivals at 10 stations, desktop and iPhone: 10/10 on free ground and unblocked; full camera room at 7/10.
Old saves from the 0.6 build at 5 places resume at identical lon/lat with the same place labels.
Minimap (銀座, saver): 28 real tiles rasterised, 1,723 of 1,887 OSM footprints replaced, draw 0.67 ms.

== 4. FILES TOUCHED ==
/home/user/tokyocity/js/config.js, geo.js, world.js, tileworker.js, meshers.js, traffic.js, minimap.js, plateau.js, plateauworker.js; /home/user/tokyocity/data/plateau.json; /home/user/tokyocity/README.md; one sentence in /home/user/tokyocity/index.html.
Scratch tooling and raw results (not in the repo): /tmp/claude-0/s/543019230490/scratchpad/ts2/ and /tmp/claude-0/s/543019230490/scratchpad/ts/ (patch script /tmp/claude-0/s/543019230490/scratchpad/ts2/patch/cut2.py, results in /tmp/claude-0/s/543019230490/scratchpad/ts/out/).

== 5. KNOWN DEFECTS AND LIMITS ==
1. Not run on a real phone. "Phone-safe" rests on draw calls, triangles and memory only; frame times under software GL mean nothing. Triangle counts are above the previous build at dense places.
2. Hitches while a tile's walls/openings are derived: up to 42 ms (渋谷) and 124 ms (東京駅 tile, re-surveyed 4 times at 28–124 ms) on headless desktop. Present before my passage rule; the rule adds 13–17 % to the total (178 -> 208 ms 渋谷, 307 -> 347 ms 東京 per arrival). Not fixed.
3. 西新宿六丁目 北通り/東通り (139.6942–139.6947, 35.6923–35.6928): 8 street pieces blocked with no way round. Cause: a generated OSM-footprint building (thin curved strip, 7.3 m, stand-in shop fronts and an invented sign) stands across the street; no PLATEAU model there. Same in the 0.6 build. Not fixed: needs a rule for generated buildings lying across a carriageway.
4. Still stalled but passable within 3–12 m: 歌舞伎町一番街通り, 玉川通り, SAKURAストリート (139.70276, 35.65604), a 渋谷二丁目 minor street (a real tower overlaps the OSM centreline, 1.25–1.5 m gap), one 奥多摩 minor street.
5. Passages are not real inside: height 4.6 m is assumed, the liner is plain grey, side walls are stair-stepped on diagonal streets, jambs appear where sidewalks are cut separately, sides are soft (up to about 1.1 m penetration), street props can stand inside. A service road only partly open gives a dead-end recess. Service roads inside buildings of 48 m or more stay closed (the map cannot tell バスタ新宿 or マークシティ upper-floor bus decks from ground roads). Pedestrian-class paths and indoor footways are never opened. Models opened by the older roof rule still use vertex lifting. Cell ownership is approximate (bounding box + height).
6. Arrival camera shortened at 東京 4.71, 秋葉原 4.31, 吉祥寺 4.86 m of 5.4 m wanted (6.16 m on iPhone). The arrival scoring is in js/ui.js, not mine; not changed.
7. One flat frame for all of Tokyo: east-west error grows away from the origin latitude (+47 m at 奥多摩). A transverse-Mercator frame would fix it but touches every worker; not done.
8. Data saver saves mainly at arrival: walking costs 32–52 MB/km (more per km than normal mode in 歌舞伎町, because tiles are fetched again from the photo edition within 60 m; total after 600 m still lower, 33 vs 62 MB). No saving in photo-less areas. On for iPhones even on Wi-Fi.
9. PLATEAU parent tiles hold only a subset of buildings, so they cannot serve as a cheap far level; none exists.
10. Estimated, not real: kerb positions and lane counts, rural road classification, 4.6 m gate height. 奥多摩 has LOD1 block models only.
11. Checked before the passage patch and not re-run after it (it touches only the survey logic in js/plateau.js): set-back rates, road widths, distances, save test, minimap, walking cost, edition comparison. Re-run on the final bytes: smoke matrix (22), arrivals (20), passability (7 places + 新宿), gate pictures (GINZA SIX あづま通り, 八王子 footbridge, 新橋 汐留口, 秋葉原 footbridge).