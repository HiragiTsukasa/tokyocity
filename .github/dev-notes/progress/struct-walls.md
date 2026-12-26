# struct-walls: retaining walls, level lots, the ground beside them

Hand-over log (roadmap 5). Checkout `/tmp/claude-0/s/543019230490/scratchpad/wt/struct-walls` (branch wt-struct-walls, never pushed under that name). Started 2026-12-26 02:43 UTC on 044b96f.

## Log
- 03:40 UTC DECISIONS. (A) `js/wallfit.js` (tile worker): walls that lie up to 2.5 m inside the drawn footprint of a street are moved to its edge, deeper pieces are cut out; pure per map tile. Ten places: about 1.2 km of 42 km of walls lay inside before, 60 m after. (B) `js/cellwalls.js` (cell worker): field of walldata.js + marks; the block division gets the 7.75 m squares with walls as smallest blocks that are never divided; Streets does not reach through a wall (`_behind`), raw ground = `TWWallGround.level`. (C) `js/wallsquares.js` (both threads): the triangles of those squares hang on the Lattice (`wz wn wf wc wt`); heightAt, normalAt, rangeUnder, drape, footLine, drapePolygon, emitGround use them. (J27) drape(): pieces get the corners of finer neighbours on their edges (`seamed`), the T-junctions were what let the light base through.
- Tools (scratch ws/tools): h.mjs (Node harness, `NOWALLS=1` = without walls), acc.mjs (surface against the 0.5 m grid, borders), streets.mjs (walls inside of footprints).

## 03:30 UTC (26 Dec): wall faces
- `js/wallfaces.js` (faces, copings, what stands on top, hanging plants) + `js/walltextures.js` (five ground layers: KENCHI, OYA, RUBBLE, BLOCK, FRAME; averages in `GROUND_AVG`). Written into the elevated mesh of the cell (no new draw call); strips are simplified by 5 cm (`plain`). Pictures: `node pics.js denen1,… ` with `views.json` in ws/tools.
- hash2 of meshwriter.js returns a 32-bit integer, not 0 … 1.
- Next: collision, buildings, open points.

## 04:05 UTC: walking and buildings
- Barriers with `top` and `run` = retaining walls (made in js/wallfaces.js `stop`, read in js/world.js `_fencePush`).
- `TWWallFit.gaps`: walls are opened where a mapped way crosses them.
- `siteLevel` (js/cellmesh.js): floor of generated buildings from the ground 0.9 m before the walls; plain foundation where it shows; door on a wall with level ground.
- ws/tools/cross.js walks against every wall, ALWAYS with its control (barriers off). The first version probed places outside the ready radius: `_hop` returns null there and "0 crossings" meant nothing. Now: on 35 of 9,104 walks cross, off 5,211 of 9,474 (five places).
- ws/tools/base.mjs: ground > 0.85 m above the floor: 3,883 of 12,765 generated buildings before, 0 after (measured with the same sample points as the rule, so it proves the rule, not the real floor heights); foundation > 1.5 m: 0 → 1,128.
- ws/tools/seat.js (real models, seven places): moved from true height 1,801 of 4,752 → 1,507 of 4,742; floor > 0.5 m above the low ground 0.9 m before the wall: 114 → 227.

## 04:19 (clock of the machine): woods (J27, J28), joined walls
- J27, three causes, all measured: (1) corners of finer squares missing on the edges of coarser ones (js/drape.js `seamed`); (2) squares filled by a layer lay 4–12 mm below the pieces of the same layer beside them (now `cover.up`); (3) the main one: the map has lawn below the wood; two layers with 2 ranks between them are not told apart by the renderer from about 100 m on, and the lawn came through in streaks. js/fill.js draws each square of the ground only in the top-most area; two layers are left on the rim only. (Slivers were my first guess for (3): cutting into good shapes alone only moved the streaks.)
- J28, two causes: a wood is missing in the next map tile (`softenGreen`: 新宿御苑 S border 96 m, 代々木公園 77 m), and outlines that are simplified in the source (the square end in 新宿御苑 is a 10-point polygon: `roughGreen`, ±2.2 m). Where the real edge is, no source says.
- `TWWallFit.join`: walls of the same height with a gap < 3.5 m and no known opening are one wall. Accuracy against the 0.5 m grid unchanged (ws/out/acc2.txt).
- Faces stand 8 cm before the edge of the ground, never without a rim of 3 cm.
- Measured (ws/tools/wood20.js, only the ground drawn, 20 cameras, 12 of them see wood): streak pixels 1,168 before, 458 now, of 1.17 million wood pixels. The rest is on the narrow lawn between wood and path in the four pictures looked at (六義園, 清滝, 上野, 井の頭). A first version of the count without hiding trees was worthless (it counted tree crowns).
- Merged with struct-levels and struct-shapes (dd6e391): conflicts in js/surfaces.js (their layers BRICK, STEEL, FORM keep 11-13, mine are now KENCHI 14 ... FRAME 18, painted after theirs, averages measured again) and js/cellbuilder.js (both lists of fields). Boots 渋谷 (phone), 多摩センター, 東京 (phone): 0 errors, 0 warnings; draw calls at most 99, 96, 96.

## 04:59 UTC: cost of the walls
- Walls in view at the worst of 25 positions and 16 directions, view distance 360 m, 75 degrees (ws/tools/view.mjs), before / after thinning: 道玄坂 30,486 / 17,800; 宮益坂 17,788 / 9,786; 神楽坂 30,250 / 20,666; 九段 23,844 / 14,536; 目白台 36,354 / 20,100; 本郷 31,488 / 16,692; 麻布 49,432 / 33,822; 田園調布 48,198 / 22,266; 多摩 32,240 / 19,802; 八王子 27,994 / 18,230. The limit of 20,000 is NOT kept at 麻布 and, by a little, at 田園調布, 神楽坂, 目白台.
- How: rails, posts, plants and the copings of walls under 3 m are written last into the mesh and drawn within 70 m only (the way struct-shapes made for viaducts; js/structures.js `_details`, `_wallMesh`). No draw call more.
- Still open in the pictures: 浜離宮 (bowl with grass flanks), 新宿駅西口広場 (grass at the foot of the walls).
- Walls of expressways in a cut (mark 3) are drawn and stepped too: nobody else did (浜離宮/汐留: the C1 in the former 築地川, 12 m; 築地川 銀座). Town ground steeper than 45 degrees is concrete, not lawn (js/meshers.js).
- **Street bot, for struct-levels / struct-shapes and the coordinator**: stalls came in with dd6e391. Baseline 044b96f: 道玄坂 0, 八王子 0. dd6e391 WITHOUT walls: 道玄坂 4, 渋谷 7 (3 allowed), 神楽坂 7, 奥多摩 2 (1 allowed), 八王子 9. (CORRECTED: a run "with the walls" that gave the same lists was made on a copy that had no walls, see the trap below; it says nothing about them. Measured again, see further down.) First places at 八王子: 35.65314,139.34174; 35.65318,139.34168; 35.65294,139.34084; 野猿街道 35.65603,139.33513. All are "way within 3 m". Lists: tv/out/pass_<place>_up.log. Not looked into further here.
- **A trap**: js/walldata.js has to be evaluated after js/structdata.js. An import that brought it in earlier (js/wallfaces.js -> js/cellwalls.js) left the browser without any wall, with 0 errors and 0 warnings; Node did not show it. js/cellwalls.js now imports js/structdata.js first. Check with ws/tools/cnt.js (walls that stop the player, counted in the browser), not with the boot alone. It was never in a commit.
- Street bot again on a copy with walls (931 counted in the browser): 道玄坂 4, 渋谷 7, 神楽坂 7, 田園調布 0, 奥多摩 2, 八王子 9: as dd6e391 without walls. Entry by entry the walls change: 神楽坂 one stall more (strict bot, 目白通り 35.702739,139.745264), 奥多摩 one more (35.807126,139.098351) and two fewer.
- Crossing test (110 tiles): 26,476 walk, 150 blocked, 71 jumps, as before. It looks at ways and decks and does not know walls: it only says that these are untouched.
- 10a: js/wallfit.js keeps a measured wall between two streets side by side, midway between them, up to 2.4 m into a lane of the map (lanes of the map are often wider than the real ones). Back at 上野 (3.2 m), 職安通り (1.8 m), 環七 中川 (1.4 m). 赤坂見附: still taken out (deeper in the lane). 多摩センター 35.63765,139.43844, 目黒 and 池袋 (-4455.9,-5915.7): the survey has no wall there.
- Walks against walls from both sides (ws/tools/cross.js: 道玄坂, 目白台, 麻布, 多摩, 浜離宮): 32 of 6,294 get across, 4,026 of 6,591 with the barriers switched off. Places beside a wall that cannot be left within 3 m: 115 with, 73 without the barriers.
- Limit: a map tile waits 2.5 s for its structure data (js/tileworker.js KNOW_WAIT), then it is built without walls. Seen once in the browser under heavy load (390 of 931 walls); on a slow connection the same will happen.
- Merged with 6a2509d (js/structures.js: both kept). Boots 渋谷, 奥多摩, 東京 (phone), 多摩センター (desktop): 0 errors, 0 warnings; draw calls at most 97, 61, 96, 100.

## Checks of the last round
- J08 detector, 40 places with most steps outside the mountains: baseline / now with walls switched off / now: undrawn steps 49,042 / 43,239 / 21,766; ground drawn at another height than it is walked on 27 / 7,060 / 6,310 m2 (comes with the ways below the ground, not with the walls: for struct-levels, first places 東銀座 (112,1132.8), 宝町 (474,574), 新宿都庁通り (-6655.8,-906.8)); holes 10 / 36 / 42 (23 / 94 / 106 m2).
- Triangles in view for walls, worst: 麻布 33,822, 田園調布 22,266, 神楽坂 20,666, 多摩 20,122, 目白台 20,100, others below 20,000.
- Bytes per km2: wall part of the structure files about 7.0 KB packed; meshes 7.85 MB baseline, 9.46 MB with the other structures, 14.38 MB with walls and ground steps (ten places).
- Camera with a wall behind the player: 0 of 30 inside the ground.

## State at the end, and what is open
- Final tree, street bot: 渋谷 3 (3 allowed), 神楽坂 0, 田園調布 0, 八王子 0 pass; 道玄坂 1 (玉川通り 35.65607,139.69608, the same with the walls switched off); 奥多摩 2 (1 allowed): one is of the walls. Regression programs: controls 19/19 and 23/23, travel list 23/23, collisions 歌舞伎町 11 of 12 and 道玄坂 11 of 12 (the same two fail with the walls switched off).
- **Pits before bridges (open, of the walls)**: about 24 of 1,107 bridge heads (tools: heads.mjs) have the last metres of the street pulled down to the lower level, 0.6 to 4 m: 奥多摩 (-60539,-13973), (-60747,-14338); 渋谷 (-5753,2594); 麻布 (-2857,2951); 多摩 (-30762,5761), (-30769,5765); 八王子 (-39390,4839); 等々力 (-11028,8368). Tried: taking out the walls within 2.5 m of the street there. It did not help (403 instead of 399 heads, 奥多摩 deeper) and was taken back. What should work: in the last 5 m before a bridge js/cellwalls.js returns the elevation data as it is (without walls these heads are within 0.4 m), and the same heads have to be known to the neighbour cells.
- 10e (上野 中央通り) and 13 (公園口): walls of tracks (mark 2) and the bank before UENO3153 were only checked by numbers (open.mjs), not in pictures: ground of 0.5 to 2 m per metre is still 32 % (before 43 %), 29, 27, 22 % (before 29, 27, 27 %). Not solved. 18 (behind 道玄坂): a wall stands there now. Abutments 駒込, 池袋, 中川: not solved here, not looked at in pictures.
- 赤坂見附 (10a): the measured wall is taken out, it lies too deep in the lane of the map.

## Run 2 (started 07:53 UTC, 26 Dec)
- Bridge heads: cause found. The squares of the surface have 7.75 m where walls stand; the triangle from the street to the next corner (below the bridge) drew the last metres down. `TWWallFit.heads` (js/wallfit.js, called in js/tileworker.js before fit and gaps): a wall across the end of the deck (mark 4, drawn and passed as an abutment), joined to the walls beside the street; measured walls that cross the street up to 7 m behind it are led around. Tool: ws/tools/pit.mjs x z (profile), heads.mjs (all).
- 08:35 Near detail of the walls square by square (`byQuads`, js/structures.js `_quads`): triangles of walls in view, worst of 25 x 16 views: 麻布 16,422, 田園調布 12,324, others below 10,000 (limit 20,000 kept; no draw call more). Dropped for it: middle row of faces below 4.5 m, coping of walls below 5 m from afar.
- `TWWallFit.yards`: walls of railway land farther than 3.2 m from every track are ordinary walls (上野駅公園口: plaza edge right to 0.1 m; point 13). js/streets.js `_behind`: a wall between the middle line of a street and a point parts them inside the footprint too (triangles of ground stood in the lower street at 池袋 and 中川).
- `plan.mjs` (ws/tools): plan of the game's ground, of the 0.5 m grid and of the difference, with walls and streets: the quickest way to see what is wrong. Beds of tracks are not in it (red there means nothing).
- `wverify.mjs`: walls against the 0.5 m grid, both ways, ten places: 88.7 % of 9,663 steps of the grid have a wall within 1 m; 0.2 % of 16,420 wall samples have no step there; position within 1 m 97.0 %, height within 0.3 m 80.9 % (median error 0.12 m). Control with walls moved by 5 m: 11.9 %, 62.4 %, 18.9 %.
- Street bot: 奥多摩 1 (1 allowed), 道玄坂 0, 渋谷 2 (3), 神楽坂 0, 田園調布 0, 八王子 0: all pass (before yards and _behind).
- The harness answers 403 when ROOT holds "..": looks like a game that does not boot.
- 09:20 `TWWallFit.fronts`: two wall ends in one line on either side of a building front are joined along it (10e, 上野 UENO3153: shops and pavement free, seen in pictures; 4 joins in 28 map tiles, 2.5 ms a tile). Abutments (mark 4) are drawn: before, one looked through the bank below the street (池袋 (-4842,-4182), seen).
