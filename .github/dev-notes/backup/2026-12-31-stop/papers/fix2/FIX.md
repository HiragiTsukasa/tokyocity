# FIX: repairs after the review of the joined dense tree

Branch `wt-dense-fix2`, checkout `/tmp/claude-0/s/543019230490/scratchpad/wt/dense-fix2`, on top of the reviewed 76678b1 (published: 0de9849). Address query v=12. Not pushed.
Working files: `/tmp/claude-0/s/543019230490/scratchpad/dense/fix2/fix/` (NOTES.md, logs r1 to r10, tests in t/, pictures in shots/, sheets s1 to s7.jpg).

## 1. Doors (REVIEW-IN)

| Finding | State | What was done | Proof |
|---|---|---|---|
| B1 camera set once, then only W: he walks past the doors | repaired | The game notes which door his line leads to when he sets off (`_line`) and keeps it while walls, pillars or stair roofs push him aside. That door is never "passed by", and he is led in there (`_at`). | table below; browser, real keys: 16, 18, 12, 2, 9, 15 walked in from the arrival place; finger on a phone screen: 16, 18 |
| S2 stands at the jamb and trembles | repaired | At his door there is no side step left/right any more: along the front until he is before the opening, then towards its middle | reviewer's test: 16,200 of 16,200 in (was 682 standing) |
| M3 `&door=` pending without limit | repaired | dropped as soon as he walks, or is more than 99 m from where he began | r10 |
| M4 pushes square at a wall and glides along it | reduced, rest kept on purpose | Looks 3.2 m to the side instead of 6 m, 6 m only when his line leads to a door. 170 of 1,032 places (was 301, published 16), into a shop at 231 (was 234). Shorter still leaves people standing behind the buildings. | j.mjs |
| M5 6 cm too near the QFRONT corner column | not repaired | now up to 9.5 cm (browser) of a 30 cm margin, never inside the column. Strict there would narrow the way into TSUTAYA's corner door. | attack test |
| Note: 127 bytes left | solved | 43 comments of js/densemake.js moved into CODE-NOTES.md | 99,216 bytes |

Camera set once on the middle of the door, node (mid):

| test | published | reviewed 76678b1 | now |
|---|---|---|---|
| l.mjs, all doors, 0-60 degrees | 3,926 / 3,926 | 3,862 | **3,926** |
| 61-70 degrees | 810 / 810 | 387 | **810** |
| 71-82 degrees | 544 / 548 | 0 | **548** |
| new way f of ways.mjs (all doors, 6 frame steps) | 5,853 / 6,836 | 4,259 / 6,852 | **6,852 / 6,852** |
| from the arrival place, doors 2 4 8 9 12 15 16 18 | 4 to 12 of 12 | 0 of 12 at five doors | **12 of 12 at each** |
| the finger wavers by 3 / 6 degrees, 3,849 tries | 3,829 / 3,831 | - | 3,848 / 3,843 |

The other ways (node, mid and low the same): straight 204/204, all round 1,625/1,625, along the front 623/623, fixed heading 816/816, out again 10,022/10,022.
Browser, mid, way f: 994 of 996 (rest: section 4).

From the arrival place and 6 places near it, in the browser (r9): **every door that can be seen from there is entered, 284 of 284** tries (published 279).
Doors 3, 4, 5, 6, 7, 8 and 10 cannot be seen from there: roofs over the underground stairs and other things stand in the line. With a camera set once he is pushed aside
there and may end in the shop next door or walk on; the published version does the same. Who turns the camera when he sees the door gets in.
So for the check on the published game use `&door=<n>` for these.

New in the tools: way `f` (camera set once) in walkin.js and ways.mjs; `aim=once` in realwalk.js.

## 2. Outside (REVIEW-OUT)

| Finding | State | What was done | Proof |
|---|---|---|---|
| M1 arms of the Y columns too low | repaired | all three begin at 2.35 m (sheet heights) instead of 1.9 m and reach about 1.5 m; the front arm leaves its column 2.94 m over the pavement (photograph 2.9 m) and covers 4 % of the open door (was 7 %) | s1.jpg, s2.jpg (each pair: before, after) |
| M2 columns not there from inside | repaired | columns have a back now; pier and arm hang together | s2.jpg, s6.jpg right |
| L1 black slab past the corner | repaired | taken out: by the note of the sheet it is the underside of the 2nd floor, not a canopy | s2.jpg |
| L2 "by SHIBUYA109" behind the beam | repaired | stands on the front edge of the beam, 0.3 m high, clear of MAGNET | s7.jpg |
| L3 fins across TSUTAYA | repaired | the letters stand 0.3 m out, before the fins. My choice: the photographs do not show whether fins cross it. "Time based CAFE" higher up left as it was. | s3.jpg |
| L4 small letters on big ones | repaired | BOOKS TAISEIDO lower and smaller, GINZA 7 cm higher | s5.jpg, cover check. BOOKS TAISEIDO is hidden by the shop's own awning from 10 m. |
| L5 dark red box over LUSH | left | read from a photograph ("mauve box standing out left of the board", depth uncertain) | sheet B10 |
| L6 corner column square instead of round | left | needs a new kind of part | - |
| L7 porch display missing | left, to be said | real, on the back wall of the deep porch; the model has no porch | - |

Data baked again. test-parts: 693 parts, 0 wrong, 1 accepted; test-make 23 of 23; stub ok; test-units 10 of 10.

## 3. Figures after

| | limit | mid | low |
|---|---|---|---|
| draw calls more | +8 | +7 | +7 |
| triangles more | +27,700 | 18,682 | 9,114 |
| graphics memory more | 18 / 7 MB | 7.2 | 4.0 |
| download as sent (each file gzip -9) | 100,000 bytes | 99,216 (reviewed 99,873) | the same |

- The start time was not measured again: nothing was added to the start.
- One step while pushing at a wall (node): mean 0.024 ms (published 0.022), 99 % 0.28 ms, longest 6.1 ms (published 5.3).
- Reviewer's attack: node 3,000 each on mid and low: in a wall 0, in furniture 0, wrong height 0, wall lines crossed 0. Browser 700 each: the same zeros;
  wall lines crossed 13 (mid) and 9 (low), those listed are at the tracks in the east, as in the published version. No page errors.
- Looks open = walkable: 3,142 places, 0 disagreements.
- Without the switch: js/main.js, plateau.js, props.js, player.js, camera.js and index.html byte-identical; no dense request. hints.mjs ok (42).

## 4. Open
- Door 14 (L'OCCITANE), camera set once from 22 m at 70 degrees: passed, 2 of 996 browser tries. Not in node, so I take it that something on the pavement pushes him aside.
- Door 2 (MAGNET) from 5 m at 75 degrees: he stands in a notch of the front beside it, 7 of 640 tries in the reviewer's test (published misses 16 there).
- Camera kept on a point behind doors 7, 8, 16, 18 from a flat angle: his line leads through the open door next to it, and he stands in that shop (42 of about 2,600 tries; reviewed tree 3).
  Aimed at the opening itself this did not happen (3,849 tries).
- 4 of 775 "behind" tries (a building between him and the door) end standing where a way on exists (2 before): the price of M4.
- No real phone. Items 3 (truck) and 4 (camera) are not part of this branch.
