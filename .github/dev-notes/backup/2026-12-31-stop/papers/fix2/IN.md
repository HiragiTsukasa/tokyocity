# IN: walking into the shops (worker "doors")

Branch `wt-dense-fix2-in`, checkout `/tmp/claude-0/s/543019230490/scratchpad/wt/dense-fix2-in`, from 0de9849 (published, v=12). The address query stays v=12. Nothing was pushed.

## What was wrong
- **The corner of QFRONT (TSUTAYA and STARBUCKS).** It is not the shop and not the switch: the published collision holds a walker 0.45 m from the wall lines of the real model and only lets him slide along them. Who walks from the crossing to the east door of TSUTAYA comes to the corner of the building first, at the place where the face lies square to his way. There is no sideways part left to slide with, so he stands, 0.8 m from the open south door. With the rooms off (`?dense=1`, compare button) he stops at the same place to the centimetre. So every corner in the published game does this. I did not change the published path.
- On the published site, with real keys, walked by `realwalk.js`: aim at door 16: stopped at (-6027.97, 2377.86); aim at STARBUCKS: he slips into TSUTAYA through the corner door and stands at the wall between the two shops (-6028.44, 2372.42).
- LUSH (door 12), straight from the crossing: he was drawn into the open door of the drugstore before it and stood there at the glass.
- Smaller ones: getting stuck at the jambs when walking along a front (doors 13, 14, 17, 18), in the way out (doors 2, 3, 4, 6, 8, 13, 14, 15), pillars one could stand in, and 5.9 m of the MAGNET front (south end) one could walk into although a wall is drawn there.
- **Why the old test missed it:** test `walk` began 4 m in front of each door, straight and at 30 degrees, on ground that was free. Nobody was ever sent from where a player arrives.

## What changed (only with ?dense=1)
- `js/denseroom.js`: near the dressed buildings (10 m), when a pressed step moves him less than 0.45 of its length, the game looks to both sides for the nearest place from which he gets on (1.6 m at once, 6 m after 0.35 s) and walks him there at walking speed. Who goes along a front at less than 22 degrees passes a door, at less than 40 where the next shop's door follows at once. Pillars and upright bars are solid as drawn.
- `js/dense.js`: `&door=1…18`.
- Data source: `units-shibuya.json` has a new table `walls` with one entry (building 1314, front 0, 0 to 5.9 m); `units.mjs` writes it into the pack as `shut`; the pack was baked again (+10 bytes sent). No door was moved or widened: every drawn opening already has the width of its door.
- Tests: `walkin.js` (`ways`, `snap=`, count of too long steps), new `ways.mjs`, `fronts.mjs`, `realwalk.js`. README.md and CODE-NOTES-IN.md are up to date.
- js/main.js, plateau.js, props.js, player.js, camera.js are byte-identical to the published ones.

## Figures
All 18 doors, walking and running, frame steps 1/120, 1/60, 1/30, 1/15, 0.1 s and irregular (node, on a snapshot of the real collision, mid; low gives the same). Passed / tried:

| way | published | now |
|---|---|---|
| a straight from the arrival place | 172 / 204 | 216 / 216 |
| b from 12 places 25 m round the door | 1,402 / 1,438 | 1,688 / 1,688 |
| b, the building or a house stands between: he comes to rest only where nothing leads on | 904 / 962 | 737 / 739 |
| c along the front, 0.3 and 1 m from it, towards the door | 513 / 564 | 632 / 632 |
| e along the front with a fixed heading (35, 60 degrees) | 785 / 816 | 816 / 816 |
| d out again and 4 m away | 2,714 / 2,829 | 3,277 / 3,277 |
| his line leads through another shop's open door and he is in that shop | 180 | 73 |
| got in, but stood more than 1 s on the way (at most 1.6 s) | 4 | 6 |

The numbers of tries differ because a try changes its class with where he ends (who gets in also has to get out).

Per door, published → now:

| door | a | b | c | e | d |
|---|---|---|---|---|---|
| 1 | 12/12 → 12/12 | 81/81 → 84/84 | 48/48 → 48/48 | 46/48 → 48/48 | 187/187 → 192/192 |
| 2 | 12/12 → 12/12 | 92/92 → 96/96 | 48/48 → 48/48 | 44/48 → 48/48 | 190/196 → 204/204 |
| 3 | 12/12 → 12/12 | 96/96 → 113/113 | 24/24 → 24/24 | 44/48 → 48/48 | 164/176 → 197/197 |
| 4 | 12/12 → 12/12 | 81/81 → 108/108 | 48/48 → 48/48 | 48/48 → 48/48 | 180/189 → 216/216 |
| 5 | 12/12 → 12/12 | 60/72 → 77/77 | 24/24 → 24/24 | 24/24 → 24/24 | 120/120 → 134/134 |
| 6 | 12/12 → 12/12 | 84/84 → 91/91 | 48/48 → 48/48 | 44/48 → 48/48 | 173/188 → 199/199 |
| 7 | - → 12/12 | 70/70 → 84/84 | 24/24 → 48/48 | 48/48 → 48/48 | 139/142 → 179/179 |
| 8 | 12/12 → 12/12 | 62/62 → 72/72 | 24/24 → 48/48 | 48/48 → 48/48 | 138/146 → 168/168 |
| 9 | 12/12 → 12/12 | 27/27 → 83/83 | - → - | 46/48 → 48/48 | 84/85 → 143/143 |
| 10 | 12/12 → 12/12 | 74/74 → 91/91 | 24/24 → 24/24 | 48/48 → 48/48 | 158/158 → 175/175 |
| 11 | 12/12 → 12/12 | 93/93 → 110/110 | 24/24 → 24/24 | 48/48 → 48/48 | 177/177 → 194/194 |
| 12 | 4/12 → 12/12 | 91/91 → 96/96 | 48/48 → 48/48 | 44/48 → 48/48 | 181/187 → 204/204 |
| 13 | 12/12 → 12/12 | 105/105 → 108/108 | 16/24 → 24/24 | 42/48 → 48/48 | 156/175 → 192/192 |
| 14 | 12/12 → 12/12 | 95/95 → 108/108 | 41/48 → 48/48 | 48/48 → 48/48 | 167/196 → 216/216 |
| 15 | 12/12 → 12/12 | 89/101 → 120/120 | 24/24 → 24/24 | 45/48 → 48/48 | 165/170 → 204/204 |
| 16 | 0/12 → 12/12 | 84/84 → 104/104 | - → 8/8 | 46/48 → 48/48 | 107/109 → 148/148 |
| 17 | 12/12 → 12/12 | 48/60 → 61/61 | 24/48 → 48/48 | 24/24 → 24/24 | 108/108 → 145/145 |
| 18 | 0/12 → 12/12 | 70/70 → 84/84 | 24/36 → 48/48 | 48/48 → 48/48 | 120/120 → 168/168 |

In the browser:
- ways a, c, d, e at 1/30 s, mid, all 18 doors: 542 of 542, no error (run before the last repair, which made the side step shorter; the node figures above and the low run below are of the final code).
- the same on low, at 1/30 and 0.1 s: 1,086 of 1,086, no error.
- 7,500 random walks, mid, on the final code: nobody through a wall or glass, nobody stuck, highest step 3.8 cm. Camera: nowhere above a ceiling or below a floor. (90,000 random walks in node: the same, but a few single frames above 4 cm at STARBUCKS, at most 4.6 cm; the published version in the same test 4.8 cm.)
- real input, `realwalk.js`, this branch: all 18 doors walked in from `&door=` (16 with the keys, doors 4 and 13 with a finger on a phone screen), and doors 12, 15, 16, 18 from the crossing. Published site, same tool: 16 and 18 from the crossing stopped.
- without the switch: `perf/behave.js` gives the sums of the published version: Shibuya 10611.3 and -883825, Tokyo 8766.14 and -9327, no error.
- one start with the switch, mid: no error, playable; the start time was not measured against the published version in repeated runs (the added work at the start is reading the pillars out of data that is there already).
Fronts, node, every 0.25 m, 3,142 places on 8 buildings: published 44 disagreements (23 a wall one can walk through at the MAGNET, 21 standing in a pillar), now 0. None of the kind "looks like a door but is shut".

## Download and limits
| | limit | before | now |
|---|---|---|---|
| download of the prototype, compressed | 100 KB | 98.0 KB | 99.75 KB |
| draw calls, triangles, graphics memory | +8, +27,700, +18/7 MB | | unchanged: nothing drawn was touched |
| time of one player step near a front | | | mean 0.05 to 0.26 ms, at most 6 ms in the frame in which he looks for a way (node) |
The outside branch adds 383 bytes by its own figure: both together come to about 100.1 KB, 0.1 KB over the aim and under the ceiling of 105 KB. Cutting comments in the joined files can bring it back.

## For the joiner
A trial merge with the outside branch (02d2ccc) conflicts in the pack only, `data/dense/16_58199_25811.json`: merge the sources, bake again, then test-units.mjs, ways.mjs and fronts.mjs. For the last two take a new snapshot if fronts or pillars changed (they read the pillars from the pack, but the drawn walls from the snapshot).

## What is open
- 2 of 739 tries "behind" (one frame step only, 0.1 s): he stands in the back lanes at (-6056.37, 2362.27) and (-6040.41, 2367.87), from where no shop door can be reached in a straight line. The published collision holds him there.
- One notch behind the 大盛堂書店 building (-6066.7, 2358.1), and one place between the shelves of LUSH: 1.1 to 1.6 s until he gets free.
- From the crossing straight at door 16 he goes into TSUTAYA by the corner door 15, 4.5 m before it: same shop, the nearer opening on that line.
- The corner stop exists at every building of the published game. The aid could be used there too, but that changes the published path and was not asked.
- Glass beside open doors reads as open at QFRONT: SHARED-IN.md, for the outside worker.
- `&door=` waits until all 15 rooms stand; if the data fails he stays at the arrival place.

## The 18 doors
Put the address behind https://laxiel.com/tokyo-walk/ . `door=` works from the next release on; the plain address names the place 4 m before the door, but the game then picks a spot with an open view near it (door 16: 9 m from the front, looking away), so turn the camera first.

| no. | shop | with door= | plain |
|---|---|---|---|
| 1 | Lululemon (1314-1, door 1) | ?dense=1&lat=35.6595&lon=139.7005&door=1 | ?dense=1&lat=35.660050&lon=139.700836 |
| 2 | MAGNET (1314-2, door 1) | ?dense=1&lat=35.6595&lon=139.7005&door=2 | ?dense=1&lat=35.659808&lon=139.700773 |
| 3 | Pop Mart (1314-3, door 1) | ?dense=1&lat=35.6595&lon=139.7005&door=3 | ?dense=1&lat=35.659588&lon=139.700826 |
| 4 | 銀座コージーコーナー (1314-4, door 1) | ?dense=1&lat=35.6595&lon=139.7005&door=4 | ?dense=1&lat=35.659560&lon=139.700947 |
| 5 | マツモトキヨシ (1695-1, door 1) | ?dense=1&lat=35.6595&lon=139.7005&door=5 | ?dense=1&lat=35.659659&lon=139.699790 |
| 6 | 西村フルーツパーラー (1695-2, door 1) | ?dense=1&lat=35.6595&lon=139.7005&door=6 | ?dense=1&lat=35.659667&lon=139.699873 |
| 7 | もんじゃ (1695-3, door 1) | ?dense=1&lat=35.6595&lon=139.7005&door=7 | ?dense=1&lat=35.659678&lon=139.699998 |
| 8 | 三千里薬品 (1695-4, door 1) | ?dense=1&lat=35.6595&lon=139.7005&door=8 | ?dense=1&lat=35.659682&lon=139.700036 |
| 9 | 大盛堂書店 (1695-5, door 1) | ?dense=1&lat=35.6595&lon=139.7005&door=9 | ?dense=1&lat=35.659745&lon=139.700152 |
| 10 | サンドラッグ (2102-1, door 1) | ?dense=1&lat=35.6595&lon=139.7005&door=10 | ?dense=1&lat=35.659035&lon=139.700054 |
| 11 | サンドラッグ (2102-2, door 1) | ?dense=1&lat=35.6595&lon=139.7005&door=11 | ?dense=1&lat=35.659441&lon=139.699944 |
| 12 | LUSH (2102-3, door 1) | ?dense=1&lat=35.6595&lon=139.7005&door=12 | ?dense=1&lat=35.659444&lon=139.699864 |
| 13 | L'OCCITANE (2102-4, door 1) | ?dense=1&lat=35.6595&lon=139.7005&door=13 | ?dense=1&lat=35.659355&lon=139.700091 |
| 14 | L'OCCITANE (2102-4, door 2) | ?dense=1&lat=35.6595&lon=139.7005&door=14 | ?dense=1&lat=35.659378&lon=139.700068 |
| 15 | TSUTAYA (223-1, door 1) | ?dense=1&lat=35.6595&lon=139.7005&door=15 | ?dense=1&lat=35.659736&lon=139.700501 |
| 16 | TSUTAYA (223-1, door 2) | ?dense=1&lat=35.6595&lon=139.7005&door=16 | ?dense=1&lat=35.659799&lon=139.700566 |
| 17 | TSUTAYA (223-1, door 3) | ?dense=1&lat=35.6595&lon=139.7005&door=17 | ?dense=1&lat=35.659839&lon=139.700158 |
| 18 | STARBUCKS (223-2, door 1) | ?dense=1&lat=35.6595&lon=139.7005&door=18 | ?dense=1&lat=35.659833&lon=139.700575 |
How to go in: open the address, press the start button, press W (phone: finger up on the left half). Nothing else is needed. From the crossing: turn the camera to the opening and press W.

## How to run
In `.github/dev-tools/dense`; the browser ones through perffix/run.sh.
- `NODE_PATH=$(npm root -g) node ways.mjs <checkout> <snap.json> [q=low] [doors=16] [list=1]` (16 s) and `node fronts.mjs <checkout> <snap.json>` (15 s). Snapshot: `/tmp/claude-0/s/543019230490/scratchpad/dense/fix2/in/snap2.json`, or a new one by `node walkin.js <checkout> none mid tests= snap=<file>` (needed when the ground, the walls or the drawn fronts change).
- `node walkin.js <checkout> none mid tests=ways ways=a,c,d,e dts=0.0333` (70 s); `node walkin.js <checkout> all mid tests=random,front n=500` (70 s).
- `node realwalk.js live doors=1,2,3,4,5,6,7,8,9 run=1`, then `doors=10,11,12,13,14,15,16,17,18` : the published game after the release; `from=home` from the crossing; `phone=1` with a finger. It exits with 1 when somebody is stopped.
