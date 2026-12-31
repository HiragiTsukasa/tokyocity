# REVIEW-IN: doors, code and safety of 76678b1 (wt/dense-fix2), compared with the published 0de9849

Written 2026-12-31. Nothing was changed in the checkout. Tools and raw results: `/tmp/claude-0/s/543019230490/scratchpad/dense/fix2/review-in/`.
Result: 1 blocking, 1 serious, 3 minor, 1 note.

## B1 (blocking): who turns the camera to a door once and then only presses W walks past the door
This is worse than the published version, and it is worst at STARBUCKS and TSUTAYA, seen from the crossing.
- **Browser, real keys W+Shift, start at the arrival place, camera turned once to the middle of the door.** This tree: door 18 (STARBUCKS) and door 16 (TSUTAYA) both passed; he ends 15 to 20 m further on (`brA.log`). Published tree, same run: in at both doors (`brR.log`).
- **Node, from the arrival place, 3 aims, walk/run, 1/60 and 1/30 s (g.mjs):**

| door | in, this tree | in, published |
|---|---|---|
| 18 | 0/12 | 10/12, and 2 in TSUTAYA |
| 16 | 0/12 | 11/12 |
| 12 (LUSH) | 0/12, 11 of them end standing at (-6100,2426) or (-6107,2426) | 12/12 |
| 8 | 0/12, all in the shop next door | 11/12 |
| 4 | 0/12 | 12/12 |
| 2, 9 | 12/12 | 12/12 |
| 15 | 12/12 | 4/12 (this is the repaired corner) |

- **Node, all 18 doors, from every free place 8 to 30 m away with free sight of the door, 1/60 s (l.mjs):**

| angle to the straight way in | in, this tree | in, published |
|---|---|---|
| 0-45 | 2840/2840 | 2840/2840 |
| 46-60 | 1022/1086 | 1086/1086 |
| 61-70 | 387/810 | 810/810 |
| 71-82 | 0/548 | 544/548 |

- **Cause 1:** `_passing` (js/denseroom.js:531). Below 22 degrees to the wall (40 degrees where another door follows) a door is ignored, also when his line leads exactly into it. From the crossing doors 16 and 18 lie at 13 to 14 degrees.
- **Cause 2:** the side step in `hop` (js/denseroom.js:499-515) starts at the jamb and carries him past the opening. With `_passing` taken out, 689 of the 1,358 tries above 60 degrees still fail.
- **Why the tests of the branch did not see it:** `ways` (a, b, c) and `realwalk.js` turn the camera to the door again all the time; way e counts the next shop as passed.
- **Direction for the repair, tried in a scratch copy (`trial.patch`, +282 bytes compressed):** remember the last free line before he touches a wall. If that line leads through an opening, neither `_passing` nor the side step may take him past it. Then 5,269 of 5,284 of the tries above get in and none stands still.
- **The patch is NOT finished.** It switches the side step off at that door. With a camera that keeps turning he then stands at jambs again (329 tries of f.mjs), and way a to doors 16 and 18 ends in TSUTAYA's corner door more often. At "his" door the side step has to go towards the middle of the opening.
- Add a way "camera set once" to `ways` and to `realwalk.js`.

## S2 (serious): he stands for good at a jamb and trembles
- Camera set once, aimed inside the doorway at 60 to 74 degrees, tries that stood more than 8 s (i.mjs, 2,700 tries per line):

| | 1/120 s | 1/60 s | 1/30 s |
|---|---|---|---|
| walk, this tree | 246 | 117 | 4 |
| run, this tree | 256 | 59 | 0 |
| walk, published | 0 | 0 | 0 |
| run, published | 0 | 0 | 394 |

- It happens at 17 of 18 doors, most at 15, 2, 6, 12 and 3. Phones run at 60 or 120 frames a second.
- Also with a camera that keeps turning: 8 of 5,380 tries, for example door 2 at (-6000.24, 2371.84) and door 3 at (-5997.40, 2395.01).
- Cause: `A.side` changes between -1 and +1 every frame (js/denseroom.js:505-508). The gain of one side step ends the aid, the next frame chooses the other side. Nothing remembers that he has not moved on.

## Minor
- **M3** js/dense.js:508: `&door=n` stays pending without a limit. Start at Tokyo station with `&door=5`, go to the crossing later: he is put before door 5. With data 14 s late he is moved 10 s after he could already walk. Drop it once he has walked, or when he started elsewhere.
- **M4** Pushing square at a wall makes him walk along it by himself: 301 of 1,032 places along the fronts (published 16), and into a shop at 234 (published 143), up to 6 m aside. Wanted for doors, odd in front of a shop window. Decide.
- **M5** Column at the QFRONT corner: he comes up to 6 cm closer than the 0.3 m margin. Never inside the column.
- **Note** 127 bytes are left under 100 KB. The repair of B1 and S2 needs cuts first.

## What held
- **Own attack in node**, 3,000 approaches from ground reachable on foot, 6 frame steps, doors and fronts: in a wall 0, in furniture 0, wrong floor height 0. One leap of 1.2 m at (-6104, 2425.7), through a wall line; I read it as js/player.js freeing him, as in the published version.
- **Own attack in the browser**, 700 on mid and 700 on low: in a wall 0, furniture 0, wrong height 0. Wall lines crossed (12 and 5) only on the east side at the tracks, where the published version does it too (9). No page errors.
- With a turning camera every door that could be seen was entered in the browser. All 36 (mid) and 30 (low) misses had a fixed camera.
- **Free places:** of 73,125 places (0.4 m grid, 68 m round) 8 were lost, all beside pillars, and none was gained. The crossing and the pavements are as before. Snapshot only: railings and stair mouths are not in it.
- **MAGNET:** the hole in the wall is shut.
- **Cost of one frame, pushing at a wall (node):** mean 0.022 ms (published 0.019), 99 % 0.53 ms (0.05), longest 2.2 ms (2.3).
- **`&door=`:** 1 to 18 each put him 4.0 m before the middle of the door; 0, 19, -1 and 999 do nothing. Words count as 0, fractions are cut (read in the code). Without the switch: no dense object, no dense request, he stays at the arrival place.
- **Pack missing:** no error, he stays at the arrival place and walks (7.7 m in 2 s).
- **Compare button:** 378 places in and at the doors and all 9 pillars and shut stretches, on low: he can always walk on. (The list of the same test on mid was cut off after 25 lines.)
- **Without the switch:** js/main.js, plateau.js, props.js, player.js, camera.js and index.html are byte-identical. Download 99,873 bytes, measured again.
- **Phones:** read only. Nothing in the diff that Safari or Chrome lacks. No real phone was used.

## Not done
- The 843 tries of the random attack that ended standing (published 794) were not sorted one by one into "nothing leads on" and "stuck".
- Railings and the mouths of the underground stairs were met only by chance in the browser attack.
