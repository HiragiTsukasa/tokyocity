# Rally candidate and prototype in one tree (wt/rally-13)

Branch wt-rally-13, from 362b16f (rally candidate) and 0de9849 (published, prototype behind `?dense=1`). Address query v=12. Nothing pushed. The last commit is named in the answer to the coordinator.
Without the switch the game is the candidate. With the switch the eight dressed buildings and the 15 rooms stand on the candidate's ground, with its things and its camera.
Timings (start, hitches, frame) were **not** measured here: see "Not run".

## 1. Conflicts

The query was raised to v=12 in a commit of its own (70 files), so that it hides nothing in the merge. Seven files conflicted:

| file | conflict | solved |
|---|---|---|
| cellbuilder, cellmesh, meshers, traffic, world, props (first) | import lines only | the candidate's line, which names everything the other had. `drapePolygon` stays out of world.js: `World.drape` no longer exists in the candidate |
| props.js, the loop of the trees | both sides added lines at one place | both kept: the prototype's "no tree before these fronts", then the candidate's rules |
| camera.js, height of the lens | the candidate had moved the calculation into `_far()` | the prototype's line "not into the ceiling of a shop" moved there, its two arguments written out |

Proof that nothing was lost: a script looked for each of the 13,025 lines added by either side since their common start. One is missing in its old wording, the camera line above.

## 2. Changed in game files beyond the merge

| file | what | why |
|---|---|---|
| js/camera.js | the candidate's search for a place beside a wall (`_way`, `_pick`) asks the shop when he is in one | it asked the street only and knew nothing of shop walls and ceilings |
| js/denseroom.js, js/dense.js | the answers to those questions (`shuts`, `hangs`) | same |
| js/dense.js | `keep`: the ground before every door of the dressed buildings, closed doors too (0 to 1.85 m), counts as taken; `before`: the same question for long things | the candidate's things knew only the doors of the published houses |
| js/props.js | four short lines: `keep` in both passes that place things, `before` for guard rails and kerb hedges, and for garden walls | same |

Tools: `dense/things.js` (new), `rally/cam.js --extra "&dense=1"`. Data and baker are unchanged: the floors of the rooms are fitted to the ground when they load, so the new ground needed no new baking.

## 3. Without the switch

| | candidate | joined |
|---|---|---|
| requests at the crossing, of them "dense" | 292, none | 292, none |
| workers / shader programs | 6 / 24 | 6 / 24 |
| draw calls, ten views, mid | 65 to 90 | the same in every view |
| triangles, the same views | | +86 in the views compared; see below |
| graphics memory, mid: buffers / textures | 57.89 / 97.84 MB | 57.89 / 97.84 MB |
| behave.js 渋谷: camera sum / ways sum | 10768.73 / -883825 | the same (two runs each) |
| behave.js 東京駅 | 8942.57 / -9327 | the same |
| page errors | 0 | 0 |

- The 86 triangles are the merged mesh of small street things, which had 832 triangles in one run and 746 in another. The candidate also differs from itself between two runs, in which far cells already have their things and in the traffic.
- The counts of cars and walkers in behave.js differ from run to run on both trees (example: walkers in a column 15 and 11 on the candidate, 13 and 14 here). They are not a proof either way.

Lines that run without the switch: each asks whether one field (`G.dense`, in plateau.js `this.dense`) is empty.
- **Each frame:** main.js 1; camera.js in `_limit`, `_near`, `_reach`, `_rise`, `_nearFor`, `_way`, `_pick`, `_far` and in update when the lens draws in, several of them asked more than once in a search; player.js in floor, step and "stuck" tests. In the camera's collection of faces: `t.dress`, once per tile.
- **When a tile or cell arrives:** plateau.js 6; props.js: `keep` twice per cell, and one test per rail, garden wall, wall sign and tree.
- **Once:** main.js, the address, the list of materials and the saving of the quality setting.
Their time was not measured; `behave.js` and the draw calls show no effect.

## 4. With the switch

### Doors and rooms (walkin.js, 15 rooms)
| | prototype alone | joined, mid | joined, low (data saver) |
|---|---|---|---|
| rooms open | 15 | 15 | 15 |
| ways in and out | 108 of 108 | 108 of 108 | 108 of 108 |
| floating, sinking, in a wall or furniture, seen from the street | 0 | 0 | 0 |
| largest step in the walk | | 3.9 cm | 3.9 cm |
| walked at random, went through something | | 0 of 6,000 | 0 of 1,500 |
| tile rebuilt while he is inside, stays and stands still | | 15 of 15 | 15 of 15 |
| camera, 24,000 places: behind a wall, over the ceiling, in a thing | 0 | 0 | 0 |

Ground before all 23 doors, as drawn against as walked, 0 to 4 m out: at most 2 cm apart. No kerb, slope or block lies there.

### Things of the street before doors, in rooms, through walls (things.js)
| | mid | high | low |
|---|---|---|---|
| switch on: before a door / in a room or doorway / cutting / in a stair roof | 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 |
| switch on, without the new rule | 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 | 0 / 0 / 0 / 0 |
| published look, asked against the same dressed walls | 0 / 0 / 2 / 0 | 0 / 0 / 4 / 0 | 0 / 0 / 1 / 0 |

- So **the rule repaired no fault that was there**. It takes away one bollard, 1.7 m before a door of building 1695, and guards against later things. "Before a door" in this count means nearer than 1.6 m.
- The cuts in the published look are that look's own wall signs. They go when the dressed look is on.
- The test tested: of 20 things put before a door it finds 13 to 19, of 20 put into a front 18 to 20. It is not blind, and it is not complete.
- The rule for long things finds a stretch laid 1 m before a door at 23 of 23 doors, and at 4 m at 0. No guard rail, kerb hedge or garden wall stands within 14 m of these buildings today.
- `things.mjs` with DRAWN=1 round the block has no browser and cannot know the switch: every fault count there is 0 and no place is lost.

### Camera
| | prototype alone | candidate | joined, switch off | joined, switch on |
|---|---|---|---|---|
| cam.js スクランブル, low: not shown, standing (432) / walking (480) | 0 / 0 (mid) | 1 / 0 | 1 / 0 | 1 / 0 (mid also 1 / 0) |
| in the rooms, at their doors and on the way in and out (18,756 views): not shown | 1,970 | | | **0** |
| the same: translucent | 1,603 | | | **647** |

- The one hidden standing view is the candidate's own (a post or trunk between him and the lens, open in its log). It is not caused by the join, but it is one more than the prototype alone had.
- In the shops he no longer vanishes when he stands against a wall: the candidate's view over the shoulder takes over (2,572 of those views).
- While walking through doors, the line to the lens crosses a wall in 128 of 20,279 frames (prototype alone 155).

### Button 試作 ⇄ 公開版
Pressed twice in front of a shop: moved 0.000 m, height 0.000 m. Pressed inside a room, all 15, mid and low: he is put on free ground before the door and gets back in.

### Limits
Dressed look against published look in the same session, the largest of ten views.

| | limit | prototype alone, mid / low | joined, mid / low |
|---|---|---|---|
| draw calls | +8 | +7 / +7 | +4 / +4 |
| triangles | +27,700 | +18,514 / +9,052 | +18,578 / +9,172 |
| graphics memory (switch on against off) | 18 / 7 MB | 7.2 / 4.0 MB | 7.2 / 4.0 MB |
| download, compressed | 100 KB | 98.3 KB | **99.0 KB** |
| rooms: calls | 3 | 2 / 2 | 2 / 2 |
| rooms: triangles | 9,000 | 8,196 / 2,098 | 8,196 / 2,098 |
| rooms: memory | 1.5 MB | 0.59 / 0.37 MB | 0.59 / 0.37 MB |
| rooms: data | 12 KB | 4.7 KB | 4.7 KB (not changed) |
| rooms: distance | 80 m | 80 m | not changed |

- What the new ground and things changed: nothing beyond about 100 triangles. Fewer draw calls are added; I did not trace why.
- The download has 1 KB left. (The prototype's papers say 98.0; counted the same way as here it is 98.3.)
- With the switch at the crossing: 304 requests (12 more), 7 workers (1 more), 29 programs (5 more).

## 5. The candidate's own counts on the joined tree

| tool | result |
|---|---|
| all js files parse; hints.mjs; vercheck v=12 | pass (42 hints) |
| dense node tests (test-make, stub, test-units) | 23 passed / passed / 10 groups passed |
| wires.mjs, 13 cases, 10,098 steps | poles alone 0, open wire ends 0 |
| things.mjs, 30 places | every line identical to the candidate's stored result |
| underfoot.mjs, 11 places | identical |
| cam.mjs, 4,032 views | 12 not shown / 9 middle / 16 corner, as the candidate |

wires.mjs: 12 of 13 cases are identical to the stored files. 桜丘 has 772 steps instead of 774, in another order. Run again twice on both trees, all four results are the same, so the stored file is what differs, not the code. I did not trace why.

## 6. Every cost that changed against the candidate

| | candidate | joined |
|---|---|---|
| program text without the switch, bytes | 3,197,052 | 3,199,574 (+2,522) |
| the same as sent (gzip, file by file) | 1,080,831 | 1,081,571 (**+740**) |
| requests, workers, programs, draw calls, graphics memory without the switch | | no change |
| only with the switch, as sent | none | +99.0 KB, 12 requests |

(STAGE-B gives 1,084,311 for the candidate's gzip; my figures use the strongest setting on both sides.) Against the version published now, without the switch: +272,796 bytes, +87,756 as sent. That is the rally's own rise.

## 7. Open

- One of 432 standing views at the crossing does not show him (the candidate's, see above).
- 1 KB is left of the 100 KB for the download with the switch.
- A strip of grass with a low edge lies about 5 m before the door of マツモトキヨシ (building 1695). It is not before the door by the rule and he walks over it, but the eye meets it.
- A shop opens a moment after one comes near. In one run where I moved him by script without letting time pass, the door was still shut and he stood before it; after a wait of two seconds it was open. A player walking there gives it that time; on a slow phone this is worth a look.
- The rule for garden walls and rails has only been tried on made-up stretches: there is none near these buildings.
- Everything open in STAGE-B.md section 5 stays open.

## 8. Not run

- Start time, long tasks, hitches, time of a frame, time of `keep` and `before`, memory over a long walk: they need the machine alone. **So "start and hitches not worse than published" is not shown here.**
- Suites for map travel, train, saving, failing data; arrive.js; boom.mjs; signals, walkers, sweep, neigh.
- cam.js at the other eight places; the camera inside rooms on low by the "not shown" count.
- walkin.js "walk" and "random" on low, start.js, wires.mjs and cam.mjs ran before the last small change (rails and garden walls). After it ran: walkin mid walk and camera, walkin low button and rebuild, things.js mid, behave.js 渋谷, underfoot.mjs, 11 of the 30 places of things.mjs, meshes in view without the switch.
- A real phone, Safari, a real graphics card. Pixel comparison with the candidate.

## 9. Where to look

Add to the address of the served tree (`&autostart=1` starts at once):

| point | address |
|---|---|
| crossing with / without the switch | `?lat=35.6595&lon=139.7005&dense=1` / without `&dense=1` |
| the corner I walked round (駅前ビル, building 2102) | south-west of the crossing, about 50 m |
| the shop I walked into (マツモトキヨシ, building 1695) | west of the crossing, about 70 m, yellow front |
| button 試作 ⇄ 公開版 | top right, under メニュー, only with the switch |

Pictures: `pic/sheet_on.jpg` (round the corner of 駅前ビル, before the shop, inside, out again, button pressed twice) and `pic/sheet_off.jpg` (the same corner without the switch). Seen: he stands on the ground everywhere, the shop is entered and left, no thing before its door, he does not move when the button is pressed. In the picture on the way out the lens is still inside the shop, so the lintel and the hanging boards are large in view.
Raw results: `out/` (browser), `n/` (node); running notes: `NOTES-MERGE.md`.

## 10. Repairs after the gate (FIX-13.md)

- **What moves is drawn where it is again.** js/traffic.js `_bulge` used the base of the drawing group as scratch. It has variables of its own now. This fault is in the rally candidate too (362b16f), so its pictures of cars and walkers do not count. Proof: base.js in the browser, 90 s at eight places, shift 0 everywhere (before: six of eight, up to 146 m); walkers.mjs at スクランブル, 7,192 of 7,200 frames shifted before, 0 now, every other count the same.
- **Arrival.** Where a post would stand within 0.75 m of him, or he would stand on the blocks before a crossing, he is put aside, at most 4 m. js/ui.js `_aside`. Of 218 stations asked in node 9 move, by 0.4 to 2.4 m; the rest arrive exactly where they did.
- walkers.mjs has a new count `shifted`; it must be 0.
- Left: the lens at the door of 2102-2 (published does the same); cars over the line on red (18 here, 58 published, 240 s at スクランブル).
- Program text as sent: +708 bytes against section 6.
