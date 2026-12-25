RELEASE GATE — TERRAIN AND WATER (roadmap items 3 and 4): PASS (ship)

Tested: branch `claude/dazzling-albattani-mkq9ta` after the four fixers (1bf1f7c) plus the changes of section 4. 2026-12-25.
Conditions: headless Chromium with software GL (2 to 7 fps: frame times mean nothing, draw calls, triangles, memory and bytes do), desktop 1280x720
and iPhone 13 emulation with real touch events; remote answers replayed from disk. No real phone was used.
Scratch tools: `/tmp/claude-0/s/543019230490/scratchpad/tv/tools` (mine) and those of the reviewers and fixers named in the text.

## 1. Block A

| Check | Result | Numbers |
|---|---|---|
| A1 merge | ok | all four fixer branches contained, 0 conflict markers, `node --check` on 35 files |
| A2 cache-busting | ok | `?v=4` → `?v=5`: 85 references in 23 files, 0 left; at run time each of 42 local files is asked for under one address. Without a query, unchanged since the published version: `lib/three.module.min.js`, `data/landmarks|rail|wards.json` |
| A3 boots | ok | 30 boots with real buildings (iPhone and desktop, low / mid / high, data saver): 0 errors, 0 warnings, 0 failed requests |
| A4 street bot, stalled streets | ok | 丸の内 0 (257 streets, 16.1 km), 銀座 0 (665, 33.5), 西新宿 0 (624, 29.0), 歌舞伎町 0 (654, 28.8), 渋谷 2 (579, 26.2), 世田谷 0, 八王子 0, 奥多摩 1 (87); allowed 0, 0, 3, 0, 0, 0, 0, 1 with 渋谷 3. "No way within 12 m": 0 everywhere |
| A5 findings of review-3-4.md | ok | 18 of 18 critical and major findings, section 2 |
| A6 walking | ok | touch 19 / 0 and keys 23 / 0 (pass / fail); 道玄坂 down 113 m and up again, feet never more than 0.15 m (the kerb) off the ground, no step above 0.14 m; kerb crossed; piers at 玉川通り and 吾妻橋 rammed 14 times, never inside; banks of 隅田川, 神田川, 目黒川: never in the water |
| A6 ramming | ok | ten buildings each at 歌舞伎町 (12 / 0) and 道玄坂 (12 / 0) |
| A6 travel | ok | list 23 / 0, map 81 / 0 (refused points included), train 24 / 0 |
| A6 saving | ok | 24 / 0, old formats included; game saved on 永代橋 in an outage of the elevation data: on the bridge again when the data come |
| A6 outages | ok | 89 / 0 with map, real buildings or map library refused or answering 500 (dialog, 再試行, 一覧から); elevation host down: walkable after 11 to 12 s, 5 s after its return the data come in, all cells final 36 s (渋谷) and 46 s (奥多摩) after it |
| A6 texts | ok | attribution line, 出典 menu, help; licence files of three.js and MapLibre load |
| A7 pictures | ok after a fix | 24 pictures at the 12 places in `/tmp/claude-0/s/543019230490/scratchpad/shots/final-b/`, all looked at. One wrong one (a tower beside 聖橋), fixed: section 4 |

## 2. The critical and major findings of review-3-4.md

| # | Finding | Before | Now | |
|---|---|---|---|---|
| 1 | critical: railway fences across streets below JR bridges | 94 streets, 60 paths; 111 street walks stopped | 0 streets, 1 path; 1 of 2,687 walks (王子 (−2268, −7594)) and 13 on paths | ok |
| 2 | 夢の大橋, 和田倉橋 under water | feet at −0.43 / −0.49 m | feet 7.6 to 9.6 m / 2.8 m; lowest while running about 7.3 / 2.6 m | ok |
| 3 | fall through a bridge when the ground is rebuilt | 687 of 1,846 and 547 of 1,670 places | 0 of 1,842 and 0 of 1,666 | ok |
| 4 | same `?v=4` as the published version | v=4 | v=5 | ok |
| 5 | craters on main streets | cross slope over 10 / 20 / 30 %: 6,852 / 2,832 / 1,348 m; humps 1,872 m | 904 / 324 / 172 m; 60 m | ok, rest open-issues 10 |
| 6 | sawtooth scarps | false pits above 1 m 1,933, mounds 1,479 | 392, 607; mounds above 2 m unchanged 250 | ok, rest open-issues 10e |
| 7 | pavement beside the moats at 外堀通り | bends above 0.35 / 0.6 m: 5,592 / 3,244 m | 1,084 / 436 m | ok |
| 8 | slanted plates of opened models | 127,006 m² in 105 models | 0 at 16 places | ok |
| 9 | invented towers in the palace and 赤坂御用地 | 28 and 9 above 20 m | 0 and 0 | ok |
| 10 | hump on 山手通り below 大坂橋 | 16.7 → 20.9 → 17.4 m | 16.9 to 17.0 m | ok |
| 11 | slow link, 300 kbit/s, 東京駅 → 渋谷 | 168 to 192 s, 2 false dialogs, 21 rebuilds | 68 s, no dialog, nothing thrown away, 0 rebuilds | ok |
| 12 | main-thread work of the start at 東京駅 | 4.35 s (fixer's machine state) | 2.6 to 2.8 s on a quiet machine; published version there 1.0 to 1.1 s | better, still 2.6 times |
| 13 | facades across opened streets | 54 | 0 | ok |
| 14 | walls beside openings let the player in | 7,465 m | 63 m; rams that cross a drawn wall 27 of 6,000 at four places (23 of them at 宮下公園), 3 of 2,500 on 道玄坂, 0 of 2,000 at 御茶ノ水 | ok, rest open-issues 9 |
| 15 | camera leaps | 宮下公園 2.8 m above the eyes (median), 7 m at most | 0.65 m, 3.2 m | ok |
| 16 | piers of the expressways | 151 in a carriageway, 23 close a pavement, not solid | 0, 0, solid | ok |
| 17 | JR bridge over 玉川通り | 0.6 to 1.1 m of room | 3.45 m; streets with less than 1.9 m below a track 56 → 0 | ok |
| 18 | trench of 職安通り | edges up to 37.8 m high | level, 30.4 to 30.9 m over 32 m; the two side carriageways lean by up to 28° | ok, rest open-issues 10a |

Findings a fixer was cut off from: none.

## 3. Block B

**Memory** (iPhone, mid, real buildings, saver off): 31 checks, 0 failed. 東京駅 after round 1 / round 2 of 8 travels: heap 41.5 / 41.1 MB, buffers 108.9 / 108.9 MB,
100 / 100 geometries, 52 / 52 textures. After 10 cycles of the 全体地図: heap 41.7 MB (41.2 after the second), 1 WebGL context, 3 workers.

**Load** (largest of four directions; real buildings on; MB downloaded on arrival by host, the same for both devices). In brackets the published version (verify-a.md).

| Place | Preset | Calls iPhone | Calls desktop | Triangles iPhone | Triangles desktop | Textures MB | PLATEAU MB | Map MB | Elevation MB |
|---|---|---|---|---|---|---|---|---|---|
| 東京駅 | low | 75 (70) | 94 (84) | 141,906 (93,719) | 161,611 (127,786) | 37.9 | 31.8 | 0.83 | 0.80 |
| | mid | 83 (87) | 121 (103) | 212,084 (149,802) | 261,209 (199,946) | 90.1 | 46.6, saver 17.3 | 0.83 | 0.80 |
| | high | 112 (116) | 153 (155) | 302,470 (233,561) | 413,055 (327,033) | 262.5 | 78.2 | 1.50 | 0.80 |
| 渋谷 | low | 81 (67) | 93 (82) | 244,621 (153,340) | 270,748 (172,232) | 29.5 | 49.3 | 1.38 | 0.63 |
| | mid | 85 (89) | 113 (106) | 276,430 (204,114) | 339,620 (250,455) | 85.7 | 75.2, saver 29.4 | 1.38 | 0.83 |
| | high | 113 (109) | 158 (142) | 341,012 (262,343) | 450,200 (342,930) | 289.4 | 106.0 | 1.38 | 0.83 |
| 世田谷 | low | 54 (54) | 72 (66) | 123,043 (88,478) | 145,521 (119,531) | 0 | 5.8 | 0.57 | 0.77 |
| | mid | 56 (63) | 90 (83) | 165,285 (138,570) | 212,433 (176,957) | 0 | 10.1 | 0.57 | 0.77 |
| | high | 80 (78) | 113 (106) | 237,165 (166,772) | 290,063 (217,505) | 0 | 14.1 | 0.81 | 0.77 |
| 奥多摩 | low | 61 | 65 | 150,343 | 150,646 | 0 | 2.5 | 0.04 | 0.52 |
| | mid | 58 | 64 | 162,529 | 172,682 | 0 | 2.5 | 0.04 | 0.71 |
| | high | 78 | 105 | 226,956 | 256,506 | 0 | 2.5 | 0.04 | 1.42 |

Heap before garbage collection 65 to 190 MB. PLATEAU tiles and texture MB are those of the published version. Also booted: 御茶ノ水 (mid iPhone 88 calls, 254,677 triangles;
high desktop 174, 465,910) and 八王子 (80, 218,345; 135, 368,633).

**Costs in the README** (real buildings off, desktop, mid, eight places, quiet machine): calls 47 to 82, mean 67.8; triangles 89,601 to 195,502, mean 144,415; heap 21.6 MB;
elevation 0.49 to 1.31 MB; cell 64 ms on average, 650 ms at most; longest step on the phone profile at a quarter of the CPU speed 39 ms (中目黒), 90 ms (聖橋), on the
desktop 45 and 63 ms. Trip 東京駅 → 渋谷 at 1.5 Mbit/s and a quarter of the CPU speed: 17.9 s.

**Heights** (game / 1 m laser data): 東京駅丸の内口 3.15 / 3.08, 渋谷ハチ公前 15.36 / 15.36, 道玄坂上 35.68 / 35.79, 新宿駅東口 38.42 / 38.48, 高尾山口駅前 190.49 / 190.56, 奥多摩駅前 339.67 / 339.36,
東砂 −2.77 / −2.68, 愛宕山 26.18 / 26.18, 飛鳥山 24.70 / 25.02, 九段下 6.79 / 6.64. 50 points: median 0.00 m, 80 % within −0.33 and +0.20 m, largest 1.27 m (椿山荘前).
14 streets followed along their middle: median difference 0.04 m or less, steepest 30 m within 1.1 % of the data where the data are not a bridge's underside.

**Water levels** (game / data): 牛ヶ淵 3.80 / 3.80, 千鳥ヶ淵 16.31 / 16.30, 桜田濠 4.18 / 4.0, 日比谷濠 1.72 / 1.80, 市ヶ谷濠 11.23 / 11.20, 不忍池 4.22 / 4.28, 奥多摩湖 520.86 / 520.8, 多摩湖 (lower lake) 97.32 / 97.4,
小名木川 east −1.64 / −1.83, 神田川 御茶ノ水 0.00 / −0.40 and 日本橋川 0.00 / −0.46 (tidal: the game uses the mean sea level).
Decks above the water: 聖橋 16.7 m, 日本橋 4.5 m, 国道411 near 奥多摩駅 29 to 34 m.
