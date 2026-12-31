# Stage B: the one candidate for the release gate

Tree: `S/wt/rally-12`, branch wt-rally-12, commit 362b16f902b6ff3faa9336b365b9c417692eb21f (S = /tmp/claude-0/s/543019230490/scratchpad). Address query still v=11 in every file: the coordinator raises it at the release. Nothing pushed.
"Published" = c0641a2 (v=11). Log of the tree: `.github/dev-notes/progress/rally1-join.md`. Raw outputs: `S/rally/join12/b/` (`b/first/` = before the last repair). Pictures: `S/rally/join12/pic/cand_<place>.jpg`, published left, candidate right.
Counts below come from tools without a browser unless "browser" is said. Browser: 4 runs on c3ea14d, 1 by the reviewer on b88564e, 2 on the last code; software renderer, phone size.
The independent review of b88564e (`S/rally/join12/review/`) found no blocker and no major, three minor points; all three are repaired (section 4).

## 1. For the report to the supervisor, finding by finding

Base of the addresses: https://laxiel.com/tokyo-walk/ . Those marked * were opened on the candidate (the others: near that point on it). An address puts him on open ground near the point.

### Finding 2: roads
What was wrong: the surfaces of carriageway, pavement, square and footway lay on top of each other; corners were sharp; no real kerb; crossings ended short of the pavement or ran onto it; two stop lines at one place; lane lines stopped at a circle round the junction.
What was done: the surfaces are cut so that one remains at every spot. Kerbs 15 cm high (11 cm at small streets), lowered with a slope at crossings; corners rounded or cut off; yellow tactile blocks at the ends of crossings and a guide line along wide pavements; gutters; lane lines run to the stop line. Whole crossings also on divided avenues. Signals stand at the crossings they belong to; both ends have a light for people; cars wait at the painted line.
Figures, published / now: carriageway lying on pavement or square 13,346 / 0.1 m2, on carriageway 50,801 / 24 m2 (64 map tiles all over Tokyo); crossings that leave the carriageway 125 of 1,007 / 0; ends of crossings at signals with a light 438 of 750 / 834 of 1,016 (159 more lie in the middle of a divided road with a light beyond, 23 are dark, before 305); signal posts on the yellow line 60 / 0.
How to check:
- スクランブル交差点 * `?lat=35.6595&lon=139.7005`: at his feet. One surface only, the corner is rounded, yellow blocks where the stripes begin, no stripe on the pavement. Cars stop before the line under red (some do not, see below).
- 銀座四丁目 * `?lat=35.67134&lon=139.76506`: rounded corner, whole crossings on every side, blocks for both, lights at both ends.
- 東京駅前 * `?lat=35.6812&lon=139.7671`, then the junction to the west at the end of the square: two crossings meet at a round corner.
- 祖師ヶ谷大蔵, 恵比寿 (travel list): low kerb, gutter and white side line beside the small streets.
To be told as it is: about 2 to 4 of 100 ends of crossings have no light for people and 2 to 3 of 100 stop lines no signal, because a house stands at the kerb or streets lie over each other (30 places of the part: 23 of 1,016 ends, 6 of 327 lines; 12 places of the reviewer: 26 of 638, 7 of 219; worst seen 新橋, 15 of 164 ends = 9 %, published there 53 of 114 = 46 %). A few lights stand without a crossing (3 at the 30 places, 2 at 新橋). Where a street is cut just before a junction a car can pass the line on red, not only at スクランブル: in 240 s スクランブル 18, 晴海 11, 府中 3, 新橋 0 times (not countable in the published version, which keeps no stop lines); a few corners stay sharp (19 of 1,346).

### Finding 6: street furniture
What was wrong: squares were bare paving; residential streets had only poles.
What was done, all by rule for the whole of Tokyo: benches, lamps, guide boards with a small map (no invented words), bollards on squares and near stations; garden walls, fences, hedges, pots, bicycles in residential streets. They stand on level ground, clear of kerbs, blocks and yellow lines, not before doors. He cannot walk through walls; benches and bicycles push a little.
Figures: at 111 places all over Tokyo 16,994 pieces of garden wall and fence, 5,138 of hedge, 5,575 bicycles, 2,184 pots, 875 bollards, 234 benches, 111 lamps on squares, 66 boards (published: none). None of them on a carriageway, kerb, slope, blocks or yellow line, before a door or in the air.
How to check:
- 東京駅前 * `?lat=35.6812&lon=139.7671`: walk over the square: lamps along the edges and ways, benches, a board near the way out.
- residential street * `?lat=35.6446&lon=139.6083`: garden walls, a gate, hedges, bicycles. Go between wall and house and turn round: he stays visible, the wall opens in dots.
- 有楽町 * `?lat=35.67480&lon=139.76270`: bollards between kerb and yellow line.
To be told as it is: right at the arrival points of 桜丘側高架下 and of 恵比寿 (side street) nothing new stands; walk some way. What is farther than 20 m may come up one to three seconds after an arrival.

### Finding 7: grass, trees, walkers
What was wrong: bright green lawns with a bare straight edge; three tree models, upright, all alike; walkers leaned because the trunk was turned about the shoulders, all with one figure.
What was done: dull grass with a stone edging; five kinds of trees with leaves, different in size, lean up to 3 degrees, colour; walkers upright, feet on the ground, different in height, build, clothes, bags, hair, pace, some waiting, some in twos. They go round corners on the pavement and cross at crossings only.
Figures, published / now: samples of walkers on the carriageway away from a crossing (8 minutes each) スクランブル 1,758 / 35, 東京駅 739 / 2, 銀座四丁目 2,313 / 8, 多摩 2,942 / 0 of about 31,600; waiting on the road 153 / 0. Trees: 16,266 / 16,071, on a kerb 15 / 0. 3 models / 5 kinds.
How to check:
- 皇居外苑 * `?lat=35.6783&lon=139.759`: lawn dull, grey stone at the edge, no gap at the corner of the pavement.
- 桜丘側高架下 * `?lat=35.65686&lon=139.70192`: the tree beside him: leaves instead of one smooth green ball, foot in its bed.
- スクランブル交差点: watch the walkers for a minute: upright, none in the middle of the carriageway away from the crossings.

### Her four further points
**1. He is shown in narrow places.** Wrong: with no room behind him the camera went into his own eyes, so the picture was empty. Done: it takes the best free place close to him (over a shoulder, higher, beside) and stops before the wall; very near he is translucent.
Browser, 432 views standing / 480 pictures walking per place:
| place | not shown, published | not shown, candidate | translucent, published | candidate | something before the middle of the lens | candidate |
|---|---|---|---|---|---|---|
| 東京駅前 | 134 / 223 | 3 / 0 | 13 / 17 | 14 / 35 | 0 / 0 | 0 / 0 |
| 桜丘側高架下 | 14 / 40 | 0 / 0 | 12 / 11 | 8 / 0 | 0 / 0 | 0 / 0 |
| 高架下 (under 246) | 62 / 84 | 0 / 0 | 18 / 5 | 11 / 15 | 0 / 0 | 0 / 0 |
| スクランブル交差点 | 59 / 70 | 1 / 0 | 8 / 1 | 4 / 14 | 0 / 0 | 1 / 0 (post) |
| 恵比寿 | 13 / 76 | 0 / 0 | 14 / 18 | 7 / 37 | 0 / 0 | 0 / 0 |
| 祖師ヶ谷大蔵 | 29 / 113 | 0 / 0 | 13 / 24 | 7 / 32 | 0 / 0 | 0 / 0 |
| 有楽町 | 119 / 144 | 1 / 1 | 11 / 15 | 17 / 35 | 0 / 0 | 1 / 1 (post or trunk) |
| 上野 | 47 / 122 | 0 / 11 | 14 / 8 | 7 / 17 | 0 / 0 | 0 / 4 (railing) |
| 日本橋 | 77 / 89 | 0 / 2 | 18 / 11 | 12 / 24 | 1 / 2 (ornaments) | 0 / 1 (railing) |
| sum | 554 / 961 | 5 / 14 | 121 / 110 | 87 / 209 | 1 / 2 | 2 / 6 |

(standing of 432 / walking of 480 per place; `cam.js`, quality low. Published figures: measured by the second list with the same tool. That list alone had 3 / 13 not shown: the two more standing and one more walking are street furniture before him.)
Check: 有楽町 * `?lat=35.67480&lon=139.76270`, go under the brick arches of the railway, back to the brick, turn round: published empty picture, now he is in it. The same (both addresses opened on the tree of the second list, not again on the candidate) between the houses 15 m north of 祖師ヶ谷大蔵 `?lat=35.643139&lon=139.610129` and along the walls near 上野 `?lat=35.713240&lon=139.776472`.
Not solved: 上野 at the railing of a stair (4 of 480 pictures with its bar before the lens; 11 not shown at two spots), 日本橋 1 and 2 of 480, 東京駅 3 of 432 from his own eyes. New: a post or trunk between him and the camera in 3 of 8,208 pictures (スクランブル 1 standing, 有楽町 1 standing and 1 walking); the camera knows no posts.

**2. 日本橋.** Wrong: the camera did not know the shapes of the landmark bridges. Now it does. Pictures with a bridge ornament in between: published 1 standing, 2 walking; now 0 and 0.
Check: * `?lat=35.68400&lon=139.77440`, go north to the stone pillar and the parapet, turn round: no pillar, no figure between him and the camera.

**3. Poles while loading.** Wrong: at the border of a part of the map that is still missing, poles stood without wires for some seconds. Now a wire is drawn only while both its ends are there, a pole only while it has a wire.
Figures: 13 cases of loading, looked at after every one of 10,100 steps: 0 with a pole alone or an open wire (published: 56 to 456 steps in 12 of 13 cases).
Check: travel list -> 祖師ヶ谷大蔵 on mobile data, look along the street in the first seconds; walk away and come back. The published fault was rare in play; the proof is the count.

**4. The dent at 恵比寿.** It was a fault of the ground, not a shadow: one measured point of a low retaining wall stood 0.6 m above the pavement and pulled a triangle of it up. A rule for all of Tokyo lowers such single points. Raised corner 17.64 -> 17.24 m, tilt 18 -> 6 degrees; over 80 stations 17 such points gone, none new (measured by the part; its code is unchanged here).
Check: travel list -> 恵比寿, first picture, pavement at the lower right, best with quality "low".

To add: the tree beds were confirmed in the pictures of the last gate; here none of 2,274 beds stands on a kerb or a yellow line (published 19 of 2,433).

## 2. All checks, published / candidate, with what the parts claimed

| check | claimed by the part | published | candidate |
|---|---|---|---|
| parse / hints / vercheck v=11 | ok | ok / 42 / PASS | ok / 42 / PASS |
| seat.mjs, 50 tiles, open edges: houses, stairs, footways, roads (m) | join A 15.5, 159.4, 2,716, 2,322 | 15.5, 159.6, 2,676, 2,544 | 15.5, 162.2, 2,715, 2,324 |
| seatprops.mjs, 11 places: hanging | 0 | 0 | 0 |
| things.mjs, 111 places | THINGS: 0 on road, corner, kerb, slope, blocks, line, door for walls to benches | lamps at the line 214, signs on it 59, kerb hedges on the kerb 95, beds 19 | 0, 0, 0, 0; new kinds 0 (left: section 3 of the log) |
| insp.mjs, 64 tiles: carriageway on pavement / on carriageway m2 | 0.1 / 23.8 | 13,346 / 50,801 (roads log) | 0.1 / 23.8 |
| … sharp corners, slits | SIGNALS 19, 7 | -, 74 of 689 | 19, 7 of 1,457 |
| insp.mjs, 13 tiles: sharp, slits | SIGNALS 16, 4 | - | 16, 4 |
| crossings, 24 tiles (`b/arms.mjs`; published keeps none in its records) | roads log 361 of 391 arms counted another way | - | 493 at 651 arms of 188 junctions |
| signals.mjs, 30 places: ends lit / across / dark | SIGNALS 835 / 158 / 23 | 438 / 7 / 305 | 834 / 159 / 23 |
| … the same at 12 other places (reviewer) | - | 新橋 alone 60 / 1 / 53 | 533 / 79 / 26 (新橋 126 / 23 / 15) |
| … stop lines without a signal, 30 / 12 places | - | no stop lines kept | 6 of 327 / 7 of 219 |
| … lights without a crossing, 30 / 12 places | - | - | 3 / 2 |
| cars.mjs, 240 s: over the line on red, スクランブル, 晴海, 府中, 新橋 | SIGNALS 19 (スクランブル) | not countable | 18, 11, 3, 0 |
| … posts on road, blocks, line, kerb | 0 | 0, 0, 60, 7 | 0 |
| underfoot.mjs, 11 places: posts on road, stripes, blocks, line, kerb | SIGNALS 0 of 504 | 21 of 325 (line) | 0 of 492 |
| neigh.mjs: things left in a corner | 0 | - | 0 |
| wires.mjs, 13 cases: steps with a fault | R1B 0 of 10,082 | 56 to 456 in 12 cases | 0 of 10,100 |
| cam.mjs, 4,032 views: not shown / middle / corner | R1B 12 / 9 / 16 | 676 / 14 / 14 | 12 / 9 / 16 |
| boom.mjs: own eyes, turns, jumps | R1B equal | 67, 116, 164 | 2, 106, 170 |
| walkers.mjs: off the crossings on a carriageway, five places | THINGS 15, 3, 4, 0, 1 | 1,758, 739, 2,313, 0, 2,942 | 35, 2, 8, 0, 0 |
| sweep.mjs, 12 tiles, 768 cells | as section 3 of the log | | streets and mask the same in every order; every difference from published belongs to a part |
| cnt.mjs: triangles / kB of 768 cells | | 10,740,902 / 534,769 | 11,296,769 / 558,593, nothing doubled |
| browser: controls, travel list (on the last code) | 19, 23 | not run here | 19 of 19, 23 of 23 |
| walkers' shader, 69,555 styles, division up to 2.5 units too low: read wrongly | - | (other walkers) | 0 (before the repair 36,341 hair, 6 skirt) |
| browser: cam.js, nine places, not shown standing / walking | R1B 3 / 13 | 554 / 961 | 5 / 14 |

shown.mjs and marks.mjs are parts of cam.mjs and cam.js and ran with them.

## 3. Every rise in cost

| what | published | candidate | rise |
|---|---|---|---|
| program text, all js files, bytes | 2,924,691 | 3,197,052 | **+272,361** (+9.3 %) |
| the same as sent (gzip, file by file) | 996,363 | 1,084,311 | **+87,948** (+8.8 %) |
| of it, gzip: props.js / streetplan.js (new) / traffic.js / tileworker.js / camera.js / levels.js | 38,587 / 0 / 36,221 / 59,433 / 9,752 / 4,054 | 69,346 / 24,933 / 47,462 / 65,155 / 15,086 / 7,009 | +30.8 / +24.9 / +11.2 / +5.7 / +5.3 / +3.0 kB |
| js files | 90 | 91 | one request more |
| map, model and picture data | | | none |
| 768 cells of 12 map tiles, triangles kept | 10,740,902 | 11,296,769 | +5.2 % (streets +551,188, all else within 5,000) |
| of the streets drawn from any distance | 2,844,665 | 2,325,441 | -18 % (the rest only within about 41 m) |
| the same cells, geometry, kB | 534,769 | 558,593 | +23,824 (+4.5 %): **+31 kB a cell** |
| the same cells, records without meshes, kB | 309,290 | 316,764 | +7,474: **+10 kB a cell** (slopes and low kerbs for the walker 5.8) |
| things along the streets, 238 cells: triangles / kB | 1,142,243 / 45,659 | about 1,048,000 / 37,960 | -8 % / -17 % |
| a walker, triangles | 12 | 280 | 22 walkers: +5,900 |
| walkers, ms a frame (node, 8 minutes, five places) | 0.042, 0.033, 0.035, 0.012, 0.048 | 0.089, 0.037, 0.070, 0.050, 0.068 | +0.004 to +0.047 ms |
| camera, ms a frame (browser, single runs at different hours) | 0.06 to 0.18 | 0.08 to 0.29 | +0.01 to +0.11 ms |

Measured by the parts, not again here (no timing in this stage):
- worker, per cell: roads +2.5 ms (+7 %), wall points +0.8 to +1.9 ms; worker per map tile +3.4 %. Beside the main thread.
- main thread, per arriving cell: wires +0.05 to +0.06 ms; things along the street 2.2 to 4.7 -> 2.9 to 6.2 ms; small things 5 to 34 ms, once for the few cells near him, in slices of 2.5 ms.
- memory that stays: geometry in the browser up to +1.24 MB (桜丘側高架下; mean +0.75) from the roads, -0.1 to -1.2 MB from the props; wires about 13 kB, bridge shapes 3 to 23 kB, wall points about 10 kB.
- in view, middle setting: draw calls 58.7 -> 53.8 and triangles -2.2 % (roads, mean of eight places); triangles -3.2 to +1.8 % and draw calls about equal (props). The two were never measured together.

## 4. Repaired in this stage
After the review:
- F1, js/traffic.js, walkers' shader: the packed number for skirt, hair and bag is read without `mod`. The same slip also concerned the hair, which the review had not named: on a chip that rounds a division slightly down, people with a bag would have got long hair, and those without a skirt a flat piece of cloth 10 m above them. Proved: in arithmetic for all 69,555 styles at -2.5 to +2.5 units in the last place, and in the software browser with the rounding forced (`pic/fix_walkers.jpg`: the third in the lower row gets hair with the old line only). Not proved: that any real phone does this. The rounding of the other packed values: the colours are safe within the same limits (0 of 58 colours wrong); three other `mod` by 2 and 4 (lamps of signals, class of small things, dots of the translucent player) were left, since dividing by a power of two is exact on hardware that multiplies by the reciprocal; that is reasoned, not measured.
- F2, README.md: low kerbstones are walked at their drawn height (11 cm), as the code does (59 such places on a grid of 25 cm round 新橋).
- F3: the figures of the signals and cars at other places are in section 1 and 2; the cars were counted again here with the same result as the reviewer's.
Run again after it: parse, hints, vercheck, walkers.mjs at five places (every count equal), cars.mjs, both suites, picture of 銀座四丁目. Nothing else was: the repair changes one line of a shader and one sentence.

Before the review:
Two lights for people stood side by side at the corners of divided roads (seen in the picture of 銀座四丁目: 4 pairs there, 1 on 昭和通り; now 0). One is left out now where another that faces the same way and serves the same crossing stands within 3 m. At 30 places 3 pairs are left, the number of dark ends is the same (23), 5 posts fewer. All counts that depend on js/props.js were run again after it. cam.js and the cand_ pictures were made on c3ea14d, before it: cand_ginza.jpg still shows the pair, fix_ginza.jpg (last code) shows one post.

## 5. Open
See section 6 of the log; the points she may notice are named above. From the review, not traced: crest.mjs at 6 stations reported one wall point newly more than 0.2 m off its line. At 銀座四丁目 one more cell of small things came 3.2 s after the picture appeared (slow software renderer).

## 6. Not run, left to the gate
- Suites: map travel, train, saving, failing data. Start and arrival times, long tasks, memory in the browser, time of a frame: alone on the machine.
- Draw calls and triangles in view of the joined tree (each part measured itself: rally1-roads.md, rally1-props.md; figures in section 3).
- behave.js, arrive.js, wirepage.js, calm.mjs, spots.mjs, crest.mjs, gap.mjs on this commit (the reviewer looked at one place each on low and high in pictures, and at crest.mjs for 6 stations). A real phone, Safari.
- border.mjs and drawn.mjs on this commit; the near camera against benches, bicycles and leaning trees.
- After the release: is js/streetplan.js served (one file more than before)?

## 7. Pictures, one line each (0 errors on the page)
- cand_tokyo.jpg: he stands on the square, lawn dull with a stone edge; west junction with a round corner, blocks at both crossings; under the tracks the published picture is empty, now he is in it.
- cand_sakuragaoka.jpg: the tree beside him has leaves; the corner under the viaduct is round with blocks, the pier meets the ground as before.
- cand_scramble.jpg: the corner he stands on is rounded, blocks at the crossing; the island has a kerb and its white wedge on the carriageway is gone; a signal post moved from the edge of the kerb to its crossing.
- cand_ebisu.jpg: first picture after the travel list: he is shown, pavement at the lower right flat, low kerb beside the street; round corner with blocks; tree between rail and yellow line. At this setting the published triangle is hard to see as well.
- cand_soshigaya.jpg: arrival beside the street behind a low kerb, he faces another way than in the published picture; corner cut off with blocks; tree in its bed; between the houses he is shown in both.
- cand_ginza.jpg: round corner, whole crossings, blocks; two lights side by side (repaired afterwards).
- fix_ginza.jpg: the same arrival on the last code: one post at the corner, blocks, guide line.
- fix_walkers.jpg: eight walkers; left the shader as it is, middle the same with divisions rounded down (equal), right the earlier line rounded down.
- cand_garden.jpg (皇居外苑): lawn dull with grey stone edge, round corner without a slit, stripes, blocks, two signals where the published corner has none.
- cand_yurakucho.jpg: under the arches two empty pictures published, now he is in both; arrival with tree, bollards and yellow line side by side.
- cand_nihombashi.jpg: at the parapet he is shown close up in both; behind the wall the published picture shows only the top of his head, now he is seen from above without pillar or figure before him.
- cand_gardenwalls.jpg (published pictures have no walls): a block wall between him and the street, the camera sees him over it, its upper edge opens in dots.
