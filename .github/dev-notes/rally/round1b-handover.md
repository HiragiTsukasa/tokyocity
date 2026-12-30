# Round 1, second list (her four points after ?v=11): the joined candidate
Checkout `wt/r1b`, branch wt-r1b, base c0641a2 (= published ?v=11). Address query untouched, not pushed. Parts merged in the order dent (b4b5d09), poles (6307e75), camera (a2b2def): no conflict, no file touched by two parts, each part's js files are byte for byte those of its branch.
Notes of the parts: `.github/dev-notes/progress/rally1b-dent.md`, `rally1b-poles.md`, `rally1b-camera.md`. Logs and pictures of the join: `<scratchpad>/rally/r1b/join` (b/ = browser logs, pic/ = pictures).

## 1. What changed
1. **He is shown in narrow places.** With less than about 1 m of room straight behind him the camera no longer goes into his head. It takes the best free place around him (over a shoulder, higher, beside, above) and stops short of the wall. From 1.25 m on he becomes translucent. His own eyes are left only where no place has 0.45 m of room.
2. **日本橋.** The camera now knows the shapes of the landmark bridges. No bridge ornament comes in between any more (published: 3 pictures). One other picture is left there, see 4.
3. **Poles and wires at the border of a part of the map that is not there.** A wire is drawn only while the things at both its ends are there; a pole only while it has a drawn wire. What waits is kept and appears complete as soon as the neighbour is there.
4. **恵比寿, triangle on the pavement.** It was a fault of the ground: one measured point of a low retaining wall stood about 0.6 m above the pavement and pulled a triangle of pavement up. A rule for all of Tokyo now lowers such single raised points. At 恵比寿 the dark triangle is gone (a very faint edge can be found if one looks for it at low quality).

To be said in the same report: the tree beds were confirmed in the pictures of the last gate.

## 2. Numbers
### Camera, counted in the browser on the joined tree (432 views standing, 480 frames walking per place; quality low; published -> now, each "standing / walking")
Not shown = drawn with less than 0.3 opacity, head and chest outside the picture, or covered. Older = "his own eyes" while walking, before the camera was reworked (her 36 / 60 / 51; it is a narrower count than "not shown").

| place | not shown | (older, walking) | translucent | in between, middle of the lens | in between, only a corner | ms per frame |
|---|---|---|---|---|---|---|
| 東京駅前 | 134/223 -> 3/0 | - | 13/17 -> 14/35 | 0/0 -> 0/0 | 3/2 -> 2/2 | 0.15 -> 0.20 |
| 桜丘側高架下 | 14/40 -> 0/0 | 9 | 12/11 -> 8/0 | 0/0 -> 0/0 | 0/0 -> 0/0 | 0.07 -> 0.08 |
| 高架下 (under 246) | 62/84 -> 0/0 | - | 18/5 -> 11/16 | 0/0 -> 0/0 | 1/0 -> 1/0 | 0.07 -> 0.11 |
| スクランブル交差点 | 59/70 -> 0/0 | 28 | 8/1 -> 4/10 | 0/0 -> 0/0 | 0/0 -> 0/0 | 0.06 -> 0.07 |
| 恵比寿 | 13/76 -> 0/0 | 18 | 14/18 -> 7/26 | 0/0 -> 0/0 | 1/0 -> 0/0 | 0.11 -> 0.12 |
| 祖師ヶ谷大蔵 | 29/113 -> 0/0 | 51 | 13/24 -> 7/34 | 0/0 -> 0/0 | 0/0 -> 0/0 | 0.08 -> 0.10 |
| 有楽町 | 119/144 -> 0/0 | 36 | 11/15 -> 17/36 | 0/0 -> 0/0 | 0/3 -> 0/2 | 0.12 -> 0.20 |
| 上野 | 47/122 -> 0/11 | 60 | 14/8 -> 7/30 | 0/0 -> **0/4** | 1/1 -> **0/5** | 0.18 -> 0.32 |
| 日本橋 | 77/89 -> 0/2 | 39 | 18/11 -> 12/24 | 1/2 -> **0/1** (ornaments 1/2 -> 0/0) | 7/1 -> 6/1 | 0.08 -> 0.12 |
| 常盤橋 (extra) | 54/77 -> 0/2 | - | 6/5 -> 5/27 | 0/0 -> 0/0 | 8/3 -> 6/3 | 0.09 -> 0.11 |

- Sum of the nine places: not shown 554 / 961 -> 3 / 13 of 3,888 / 4,320.
- Her own count (lens within 0.75 m of his head; today he can still be seen translucent there; walking): 有楽町 97 -> 0, 上野 105 -> 15, 祖師ヶ谷大蔵 92 -> 0.
- "Camera inside something": whatever it stands in would lie between the lens and him, so it is part of the two columns "in between". Separately, walking and driving test 渋谷 (2,051 readings): in a house 0, below the ground 0, inside a wall by its measures 3 (published 4).
- 両国橋 and 吾妻橋 (joined tree only, no published figures): nothing in between; 両国橋 not shown 0/7. At 吾妻橋 only one place to stand was found (48 views), so that says little.
- Calm while walking (published -> now, changes of direction / jumps over 0.3 m): 東京駅 16/23 -> 14/22, 桜丘 12/22 -> 12/21, under 246 18/25 -> 18/25, スクランブル 11/10 -> 11/9, 恵比寿 21/23 -> 21/31, 祖師ヶ谷大蔵 10/15 -> 10/20, 有楽町 13/11 -> 10/15, 上野 20/15 -> 25/19, 日本橋 12/18 -> 14/28. More jumps at five places: the camera has more places to go to.

### Poles (without a browser, asked after each of 10,082 steps, 13 cases): 0 poles alone, 0 open wire ends, 0 upright lines. Published: steps with a fault in 12 of the 13 cases (56 to 456 each; the 13th, 東京駅, has no poles).
In the browser, line slowed to 10 Mbit/s, 恵比寿 and 祖師ヶ谷大蔵, arrival and 450 m away and back: 377 frames, 0 with a fault; one pole and six wires at 恵比寿 waited undrawn.

### Pavement
恵比寿: raised corner 17.64 -> 17.24 m, tilt 18 -> 6 degrees. 80 stations: single raised points over 0.2 m: 17 gone, 0 new.

### Checks of the joined tree
- All js files parse; hints.mjs ok (42, v=11); vercheck.js PASS; 355 times ?v=11 and no other.
- The parts' own checks repeated on the joined tree: boom.mjs upright and wide (9 places): all counts equal to the camera part's. crest.mjs (2 sets), seat.mjs (9 tiles), sweep.mjs (192 cells): equal line for line. wires.mjs (13 cases): equal in every count.
- cam.mjs (9 places, 4,032 views): equal, except at 日本橋 9 instead of 7 standing views in which a thin thing drawn from near by only (railing) is in the way. Traced: it comes from the pavement part (with its three files taken out it is 7 again): a wall point there is a little lower now. In the way to the middle and to the corners: 0 as before.
- Phone suites: controls 19 of 19, travel list 23 of 23. Walking 渋谷 low: ways 246 of 266 and sum -883825 as published; camera sum 10611.30 -> 10768.73 (expected: the camera changed). 0 page errors in all runs.

### Cost (every rise)
| | published -> now |
|---|---|
| program text, all js | 2,924,691 -> 2,949,709 bytes: **+25,018** (packed +7,986) |
| of it camera.js / player.js / structures.js | +17,212 / +560 / +1,538 |
| of it props.js | +2,514 |
| of it cellwalls.js / walldata.js / cellbuilder.js | +2,968 / +198 / +28 |
| camera per frame, node, 3 alternating pairs, median | 0.069 -> 0.092 ms |
| camera per frame, browser | +0.01 to +0.14 ms (上野 most); runs at different hours |
| arriving cell, worker (pavement rule) | +0.8 to 1.9 ms of about 70 to 120 ms |
| arriving cell, main thread (wires; measured by the part) | 恵比寿 0.031 -> 0.080 ms, 祖師ヶ谷大蔵 0.043 -> 0.106 ms |
| memory that stays (reckoned, not measured) | wires about 13 kB (+26 kB while something waits), bridge boxes 3 kB 日本橋 / 23 kB レインボーブリッジ, wall points about 10 kB |
| short-lived memory per frame in narrow places (measured by the part) | 35 -> 39 kB far view, 64 kB near view |
| draw calls, textures, requests | none added |

Packed = gzip on this machine, not the server's figure. The rise of the text is larger than the 16 kB she accepted last time if one counts unpacked, about 8 kB packed: to be told to her as a figure.

## 3. How she can check it
Add the usual start of the address, https://laxiel.com/tokyo-walk/ . An address or a station puts him on open ground NEAR the point, never in the narrow place itself (tried on the joined tree): the last few metres have to be walked.
1. **He is shown** (stand with his back close to a wall, turn all the way round by dragging, then walk along the wall):
   - (All addresses were opened on the joined tree except 桜丘, スクランブル and 恵比寿, which the camera count travels to; pictures: join/pic/adr.jpg.)
   - 有楽町 `?lat=35.674962&lon=139.762791`: brick arches lie to the south, across the street. Go under them, back to the brick. Published: empty picture; now: he is in it.
   - 祖師ヶ谷大蔵 `?lat=35.643139&lon=139.610129`: about 15 m north, into the gap between the houses.
   - 東京駅 `?lat=35.681559&lon=139.766724`: he arrives in the square; the narrow place is under the tracks, about 70 m to the east.
   - 上野 `?lat=35.713240&lon=139.776472`: he arrives on the street west of the station; narrow places are along the walls beside the tracks, about 75 m away.
   - 桜丘側高架下 `?lat=35.65695&lon=139.70120`, スクランブル `?lat=35.65950&lon=139.70058`, 恵比寿 (menu): walk up to any pier or house wall and turn round.
   - Looking for faults: is any wall seen from inside, does he disappear? In the tightest places he is translucent and the picture turns aside a little; that is intended.
2. **日本橋** `?lat=35.683860&lon=139.774273`: he arrives about 7 m south of the bridge's stone pillar. Go up to the pillar and the parapet, turn round there. No pillar and no figure should come between him and the camera.
3. **Poles**: menu -> 祖師ヶ谷大蔵 (best on mobile data, not on Wi-Fi), look along the street during the first seconds; then walk or travel away and come back. No pole without a wire, no wire ending in the air. The published fault was rare in play, so not seeing it proves little; the proof is the count above.
4. **恵比寿**: menu -> 恵比寿駅, first picture, pavement at the lower right. Seen best with quality "low" (no shadows).

## 4. Still open, or not as good as hoped
- **上野, stair railing (836, -3614):** nothing stops him from standing in the sloping railing of a stair. 4 of 480 walking frames have its bar in front of the middle of the lens (published 0). He still counts as shown in those. The cause is what stops the walker, not the camera.
- **日本橋 (686.9, -280.5):** the same kind of railing, 1 of 480 walking frames. It is no bridge ornament. The camera part's final report said 0 here; it had counted 日本橋 just before its last change of one clearance.
- **上野 (874, -3557):** own eyes in 8 walking frames, 3 more with him just outside the picture. 東京駅 (-34, -39.8): 3 standing views from his own eyes. 日本橋 (651, -295.6) and (688, -281): 1 frame each. 有楽町 (-397.7, 732.2), four directions: own eyes (found without a browser).
- More small jumps of the camera while walking at five places than published (table above); the view turns aside in narrow places and the compass with it.
- In the tightest places (東京駅 picture 09d) his translucent head and shoulders fill much of the picture; the dot pattern has not been seen on a real phone.
- 上野 (892, -3599): one wall is missing from what the camera knows; a corner of the lens can get behind it.
- Pavement: only single raised points are lowered. Edges raised over several points and walls of 3 m and more stay as measured. At 青山一丁目 one steep triangle more than before (12 -> 13), not looked at.
- Poles: a waiting pole may appear from about 100 m away together with the other things of that part of the map. Wires to a house replaced by a real model farther than 130 m away were not examined.

## 5. For the later merge
| file | functions changed (new ones marked +) |
|---|---|
| js/camera.js | constants; `Faces.gather`, `Faces.reach`; `FollowCamera`: constructor, `snap`, `update`, `_forget`, `_calm`, `_apply`; + `_far` `_way` `_aim` `_worth` `_wayTo` `_pick` `_start` `_blend` `_railing` `_across`; gone: `HIDE_AT`, `_eyes` |
| js/player.js | `_build` (material), `setOpacity` |
| js/structures.js | `_mesh`; + `facesNear` |
| js/props.js | `_onDisposed` (last line), `_reseat`, `_tieUp`, `_fell`, `_gen`; + `_veilBy` `_veil` |
| js/cellwalls.js | constructor (new last argument `dem`), constants; + `_lower` |
| js/walldata.js | `heightOf` |
| js/cellbuilder.js | `_surface` (`dem` made earlier, `cell.demY`) |

- **With wt-rally-12** (state 60f995e, the roads job already on top of c0641a2): git merges it WITHOUT a conflict (tried without touching any checkout). In that merged text all js files parse, the last line of `_onDisposed` reads `this._free(rec); this._veilBy(cell);`, wires.mjs gives 0 faults (恵比寿 512 steps, 祖師ヶ谷大蔵 470 steps), and boom.mjs gives the same counts as here at nine places. No browser run of it. That job goes on, so try again with its final state.
- **With wt-rally-props directly** (base b8c7422): one file with conflicts, js/props.js. It conflicts with the published version alone, too. To watch: the last line of `_onDisposed`. That branch has `this.recs.delete(cell.key); this.N.stale = true;` beside it; the end must stay `this._free(rec); this._veilBy(cell);`. If `_veilBy` is lost, bare poles come back whenever a part of the map goes. Then run `.github/dev-tools/perf/wires.mjs`.
- **With wt-rally-roads directly** (base b8c7422): cellbuilder.js, cellmesh.js, meshers.js, world.js conflict, the same four as with the published version alone. In cellbuilder.js `_surface` must hand `dem` to CellWalls.
- `_veil` counts on the index list of `rec.solid` following the order of the vertices. Whoever sorts those triangles has to look there.
- `_railing` in the camera reads `d.stair`, `d.pts`, `d.ey`, `d.l`, `d.r` of the cells' decks and the railing measures of js/stairs.js (1.25 m high, 0.06 m outside the edge). A change of the stairs' railings has to be repeated there.

## 6. Not run
- Start and arrival times, long tasks, memory in the browser (left to the release gate, as ordered); draw calls not counted.
- Suites: map travel, train, save, failing data. Train passed 24 of 24 on the camera part before its last repair.
- behave.js at 東京駅 and at mid quality; seat.mjs on the gate's 112 tiles (9 here).
- cam.js was run at low quality only, without `--stand` (trembling while standing: 0 in boom.mjs).
- No published camera figures for 両国橋 and 吾妻橋. No real phone, no Safari.
- The first pictures in pic/cam_b.jpg 13c and 13d are not pairs (published was photographed at other spots).
