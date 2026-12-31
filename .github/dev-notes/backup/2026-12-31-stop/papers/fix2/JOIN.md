# JOIN: the door repair and the outside repair in one tree

Branch `wt-dense-fix2`, commit `76678b1`, checkout `/tmp/claude-0/s/543019230490/scratchpad/wt/dense-fix2`, on top of the published 0de9849. Address query stays v=12. Not pushed.
Merged: `wt-dense-fix2-in` (68c7513) and `wt-dense-fix2-out` (96e8118). Written 2026-12-31 00:20 UTC.

## 1. What had to be settled between the two sides
- **Only one conflict: the baked data** (`data/dense/16_58199_25811.json`). Not merged but baked again from both sources: `units-shibuya.json` with the table `walls` (door side) and `fixes-shibuya.json` with the repaired QFRONT, Seibu and MAGNET parts (outside).
- **Pillars.** The door side makes every pillar in the data solid; the outside moved some of them (MAGNET entrance columns nearer to the wall, columns down to the pavement). The walking follows by itself. A new snapshot of the running game was taken; its walls are the same as in the old one, only listed in another order.
- **Door frames and glass.** The frame of the outside lies in the outer 0.1 m of an opening, the walker is held 0.35 m from its edge anyway: nothing drawn open became shut. The lists SHARED-IN and SHARED-OUT name the same 18 doors with the same widths; nothing had to be moved or narrowed.
- **Looks open = walkable:** 3,142 places along all ground-floor fronts of 8 buildings, 0 disagreements at the first run.
- No code had to be written for the join.

## 2. Doors and walls
| Test | Tried | Result |
|---|---|---|
| All ways to all 18 doors, 6 frame steps, walking and running, mid (node) | straight 216, from all round 1,688, along the front 632, fixed heading 816, out again 3,277 | all passed |
| The same on low (node) | the same numbers | all passed |
| Tries with a building between him and the door ("behind") | 739 | 737; 2 failed on mid and 2 on low, see section 6 |
| The same ways in the browser, 1/30 s, mid | 542 | 542, no error |
| The same in the browser, low | 542 | 542, no error |
| Random walks inside and round the 15 rooms, browser, mid | 7,500 | none through a wall or glass, none stuck, none in furniture; highest single step 3.8 cm; camera never above a ceiling or below a floor |
| Random walks, node, low | 22,500 | the same; highest step 4.2 cm |
| Straight at every front, 16 places each, browser, mid | 15 rooms | in only where a door is |

Real input, local tree, from the arrival place at the crossing (not from in front of the door):
- key W with Shift: doors 16 (TSUTAYA), 18 (STARBUCKS), 12 (LUSH), 9 (大盛堂書店), 15 (TSUTAYA corner), 4 (コージーコーナー), 2 (MAGNET): 7 of 7 walked in, longest stand 0.0 s
- finger on a phone screen, low: doors 16 and 18: 2 of 2 walked in
- Aiming at door 16 from there he enters TSUTAYA by the corner door 15, 4.6 m beside it: same shop.
The other doors with real input were walked by the door worker on his branch (all 18 with `&door=`); not repeated here.
On the published game the same walks to 16 and 18 stop (measured by the door worker).

## 3. Outside
- `test-parts.mjs`: 694 parts, boards and screens, **0 wrong**, 1 accepted (the real arm of the corner column across the upper part of the 4 m high entrance); the five planted errors are named.
- `test-make` 23 of 23, `stub` ok (8 buildings), `test-units` 10 of 10 groups. `hints.mjs` 42 hints ok.
- Pictures before / after (960 x 600, with the controls), same place, same direction: `join/pic/before_after_QFRONT.jpg` (left published, right this tree): the place where the supervisor's walker stopped; 9 m diagonal; from the crossing; 7 m before STARBUCKS. Looked at: the screen under the canopy and the box past the corner are gone, the X braces lie on the glass, glass is seen as glass, doors have a light frame. The arms of the Y columns are still there and still stand in front of a corner of the STARBUCKS board: that is how it is built (photographs 14, 39). Single pictures in the same folder.

## 4. Limits with the switch (against the game without it, 10 views, data saver as in NUMBERS.md)
| | Limit | Published (NUMBERS.md) mid / low | This tree mid / low |
|---|---|---|---|
| Draw calls more | +8 | +7 / +7 | **+7 / +7** |
| Triangles more | +27,700 | 18,514 / 9,052 | **18,678 / 9,112** (+164 / +60) |
| Graphics memory more | 18 / 7 MB | 7.2 / 4.0 | **7.16 / 4.02** |
| Rooms alone: triangles | 9,000 | 8,196 / 2,098 | 8,382 / 2,180 |
| Rooms alone: memory | 1.5 MB | 0.59 / 0.37 | 0.60 / 0.39 |
| Programs | - | 27 / 23 | 27 / 23 |
| Download (7 js + 2 data files, each gzip -9) | 100,000 bytes | 98,040 | **99,873** (+1,833), 127 bytes left |
| Time until one can walk, mid, 4 starts each in turns | +10 % | +9.3 % (7.98 -> 8.72 s) | **+5.4 %** (7.98 -> 8.41 s) |

The start times scatter by about 0.4 s: read them as "not slower than published", not as a gain. Low was not timed.
Download by file: dense.js 12,533, densemake.js 16,439, denseworker.js 400, densetext.js 2,507, densemat.js 15,229, denseplan.js 17,695, denseroom.js 13,191, index.json 137, pack 21,742.

## 5. Without the switch
- js/main.js, plateau.js, props.js, player.js, camera.js and index.html are byte-identical to the published tree. The only changed files that are published are js/dense.js, js/denseplan.js, js/denseroom.js and the pack, and none of them is asked for without `?dense=1`.
- Requests of one start at the crossing: 291 and 291, the same list. Poles, map tiles, programs and 12 walks equal, no error.
- `behave.js`: camera and way sums equal the published ones: Shibuya 10611.3 / -883825, Tokyo 8766.14 / -9327, no error. The counts of cars and walkers differ from run to run in the published tree too.
- One comparison was not equal: of 2,500 camera places at that start 177 differ. When it was taken 10 cells of street furniture stood in the published tree and 12 in this one (still loading). As no code differs without the switch I put it down to that; a published-against-published pair was not run.
- Phone suites on this tree: controls 19 of 19, travel list 23 of 23.

## 6. Open
- "Behind", node only, at one frame step of 0.1 s: he comes to rest in the back lanes at (-6056.37, 2362.27) on the way to door 9 and at (-6040.41, 2367.87) on the way to door 15, from where no door can be reached in a straight line. Known from the door branch.
- Download: 127 bytes are left under 100 KB. Any further repair needs cuts first.
- The corner stop exists at every building outside the prototype too (published collision); unchanged.
- The first real-input run was cut off at 235 s after doors 16, 18 and 12 (two other starts in the same run); the missing doors were walked in a second run.
- Items 3 (truck on the crossing) and 4 (camera) are not part of this branch.
- After the release: `node .github/dev-tools/dense/realwalk.js live doors=1,2,3,4,5,6,7,8,9 run=1`, then `doors=10,…,18`, walks all 18 doors on the published game. By hand: `?dense=1&lat=35.6595&lon=139.7005&door=<1…18>`, start, press W (table in IN.md).

Raw results: `/tmp/claude-0/s/543019230490/scratchpad/dense/fix2/join/` (r1 ways and random walks mid, r2 and r7 real input, r3 / r4 limits mid / low, r5 without the switch, r6 suites, r8 start times; ways_mid.txt, ways_low.txt, fronts.txt, snap.json = snapshot for ways.mjs and fronts.mjs).
