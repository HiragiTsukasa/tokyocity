# Finding 4: the camera near buildings

> ご指摘のとおりで、公開版では背後に建物があるとカメラが近く低くなり、足元が切れていました。次の版では視線を下げて足元まで入れるように直し、足が切れる場面は縦持ちで歩行4,320コマ中1,130から77に、横持ちで1,394から531に減りました（横持ちで壁際に約1.5mまで寄ると、全身は画面に収まりません）。
> 建物の角や柱が画面端に大きく被る場面は、縦持ちでは150から49コマに減りましたが、横持ちでは357から306コマとほとんど減っておらず、壁沿いを歩くときや木の幹・柱のそばではまだ残ります。

Branch wt-rally-r2-cam, commit d277a4f, from 7736756 (address query v=12). The game changes in js/camera.js only. Not pushed.

## What was measured
Walks of 8 s, eight a place, every fourth frame, by cam.js in the software browser, quality low; phone 390 x 844 upright and 844 x 390 lying.
- **Feet cut:** the point under him lies below the lower edge while the boom is shorter than 3/4 of what was chosen. A third of the walks looks 20 degrees up on purpose, a third a little down, a third steeply down.
- **Lens under 1 m:** in the same frames, the lens is less than 1.0 m over his feet.
- **Side covered:** things nearer than 2 m to the lens (not he, not the ground) cover more than a fifth of the picture within its left or right third. A long wall beside him counts as well as a corner; the tool does not tell them apart.

"Published" = 0de9849 with its own camera; "joined" = the camera of 7736756; "now" = d277a4f.

**Phone upright** (480 frames a place; published / joined / now)

| place | feet cut | of these looking level or down | lens under 1 m | side covered (of these begun and over within 1 s: events) | not shown | jumps over 0.8 m |
|---|---|---|---|---|---|---|
| スクランブル | 85 / 55 / 4 | 57 / 27 / 0 | 4 / 11 / 2 | 0 / 0 / 0 (0 / 0 / 0) | 70 / 0 / 0 | 5 / 5 / 4 |
| 同 ?dense=1 | 85 / 55 / 4 | 57 / 27 / 0 | 4 / 11 / 2 | 0 / 0 / 0 (0 / 0 / 0) | 72 / 0 / 0 | 5 / 5 / 4 |
| 東京駅前 | 227 / 96 / 12 | 167 / 36 / 0 | 45 / 42 / 2 | 40 / 3 / 3 (0 / 1 / 1) | 222 / 0 / 0 | 7 / 7 / 7 |
| 桜丘 高架下 | 66 / 73 / 2 | 15 / 15 / 0 | 23 / 21 / 1 | 11 / 1 / 1 (1 / 1 / 1) | 40 / 0 / 0 | 11 / 10 / 10 |
| 恵比寿 | 101 / 83 / 11 | 35 / 20 / 4 | 55 / 55 / 0 | 16 / 5 / 11 (1 / 1 / 1) | 77 / 0 / 0 | 13 / 19 / 19 |
| 祖師ヶ谷大蔵 | 154 / 76 / 5 | 142 / 64 / 4 | 5 / 5 / 1 | 23 / 14 / 6 (1 / 1 / 2) | 113 / 0 / 0 | 8 / 10 / 10 |
| 有楽町 | 129 / 76 / 7 | 81 / 43 / 6 | 4 / 3 / 0 | 20 / 16 / 11 (2 / 4 / 4) | 144 / 3 / 3 | 5 / 6 / 6 |
| 上野 | 158 / 96 / 17 | 101 / 47 / 0 | 69 / 71 / 14 | 34 / 16 / 14 (3 / 5 / 4) | 122 / 13 / 13 | 7 / 10 / 10 |
| 日本橋 | 125 / 88 / 15 | 87 / 52 / 14 | 34 / 78 / 16 | 6 / 3 / 3 (1 / 1 / 1) | 88 / 2 / 2 | 7 / 8 / 9 |
| sum of 4,320 | 1130 / 698 / 77 | 742 / 331 / 28 | 243 / 297 / 38 | 150 / 58 / 49 (9 / 14 / 14) | 948 / 18 / 18 | 68 / 80 / 79 |

**Phone lying** (480 frames a place; published / joined / now)

| place | feet cut | of these looking level or down | lens under 1 m | side covered (of these begun and over within 1 s: events) | not shown | jumps over 0.8 m |
|---|---|---|---|---|---|---|
| スクランブル | 100 / 84 / 56 | 71 / 55 / 29 | 3 / 3 / 1 | 17 / 26 / 21 (2 / 4 / 2) | 70 / 2 / 1 | 5 / 4 / 3 |
| 同 ?dense=1 | 103 / 84 / 57 | 74 / 55 / 30 | 3 / 3 / 1 | 14 / 18 / 18 (2 / 2 / 2) | 72 / 2 / 1 | 5 / 4 / 3 |
| 東京駅前 | 270 / 119 / 76 | 200 / 49 / 32 | 40 / 39 / 3 | 79 / 55 / 49 (5 / 6 / 5) | 223 / 0 / 0 | 7 / 6 / 6 |
| 桜丘 高架下 | 93 / 98 / 23 | 31 / 31 / 0 | 18 / 15 / 1 | 38 / 27 / 29 (7 / 9 / 9) | 40 / 0 / 0 | 10 / 9 / 9 |
| 恵比寿 | 130 / 106 / 19 | 58 / 36 / 18 | 52 / 53 / 0 | 9 / 8 / 6 (4 / 4 / 4) | 77 / 0 / 0 | 11 / 9 / 9 |
| 祖師ヶ谷大蔵 | 168 / 131 / 79 | 154 / 117 / 68 | 4 / 4 / 0 | 60 / 65 / 69 (5 / 6 / 6) | 113 / 0 / 0 | 6 / 7 / 7 |
| 有楽町 | 161 / 110 / 65 | 112 / 64 / 31 | 3 / 2 / 0 | 60 / 52 / 51 (3 / 5 / 5) | 143 / 1 / 2 | 6 / 6 / 5 |
| 上野 | 215 / 213 / 91 | 107 / 107 / 48 | 69 / 70 / 0 | 53 / 40 / 37 (1 / 4 / 4) | 122 / 13 / 11 | 5 / 7 / 6 |
| 日本橋 | 154 / 163 / 65 | 99 / 98 / 42 | 31 / 57 / 1 | 27 / 24 / 26 (6 / 7 / 7) | 88 / 2 / 1 | 8 / 7 / 8 |
| sum of 4,320 | 1394 / 1108 / 531 | 906 / 612 / 298 | 223 / 246 / 7 | 357 / 315 / 306 (35 / 47 / 44) | 948 / 20 / 16 | 63 / 59 / 56 |

**With ?dense=1, at the 18 doors** (along each front 1.2 m off, in and out, one turn round 1 m before it; look slightly down)

| | frames | feet cut | side covered | not shown |
|---|---|---|---|---|
| upright, published | 2,376 | 497 | 23 | 335 |
| upright, joined | 2,376 | 429 | 4 | 13 |
| upright, now | 2,376 | 90 | 4 | 12 |
| lying, joined (14 of 18 doors, out of time) | 1,851 | 424 (23 %) | 172 (9 %) | 6 |
| lying, now | 2,376 | 340 (14 %) | 228 (10 %) | 10 |

Lying was not measured at the doors in the published version. The row "upright, now" was taken two commits earlier, with the moving aside that was dropped again; it does not change the feet.

## What was changed
- `_feet`: with the boom pulled in, the look goes further down until his feet are in the picture. His head stays in it. It is eased, weaker when the look is turned up on purpose, and nothing at the steepest.
- `_ideal`: a pulled-in boom keeps the lens about 1 m over his feet when the look goes up.
- Tools: `cam.js --sides --lying --cams --doors`, `boom.mjs` (feet, low, down).

Tried and dropped: moving the lens aside of what stands close (lying, seven places: 245 -> 229 of 3,360 frames; no real gain); the same looking ahead (three times as much swaying); choosing the near place by the look with his feet in it.

## The rules that hold
| | joined | now |
|---|---|---|
| standing, 432 views a place, not shown: 東京駅, 桜丘, under 246, スクランブル, 恵比寿, 祖師ヶ谷大蔵, 有楽町, 上野, 日本橋 | 3, 0, 0, 1, 0, 0, 1, 0, 0 (STAGE-B) | the same |
| walking, upright / lying, not shown, nine rows above | 18 / 20 | 18 / 16 |
| cam.mjs, 4,032 views: not shown / middle / corner | 12 / 9 / 16 | 12 / 9 / 16 |
| boom.mjs, 17,280 frames: jumps over 0.3 m / leaps / turns | 170 / 82 / 106 | 169 / 80 / 101 |
| the same: the look turns by more than 0.2 rad in a frame | 7 | 4 |
| walkin.js, 15 rooms: ways in and out | 108 of 108 | 108 of 108 |
| … camera, 24,000 places: behind a wall, over the ceiling, in a thing | 0 | 0 |
| … walking through doors, line to the lens crosses a wall, of 20,279 | 128 to 129 | 130 |
| page errors | 0 | 0 |

Cost: camera.js as sent 15,108 -> 15,721 bytes (+0.6 kB), for everybody, not only with the switch. No request, no draw call more. Time a frame 0.09 to 0.36 ms against 0.09 to 0.31 (one noisy run each).

A price: the horizon leaves the upper edge more often while he looks no steeper than usual: boom.mjs upright 462 -> 673, lying 602 -> 1,556 of 17,280 frames. Close to a wall the picture then shows mostly ground.

## The remaining frames at 上野 and 日本橋: not fewer
- 上野, 12 of the 13 not shown: near (874, -3557) he stands in a slit of less than half a metre, his shoulder 3 cm inside a house face. Free room is only in front of him, so no place of the lens can show his back. He should not get in there; that is a matter of the walls, not of the camera.
- 上野 (836, -3614) and 日本橋 (687, -280), railing before the lens: he stands in the railing, its bar is 4 to 6 cm from his shoulder. He is shown in these frames except one at 上野.
- 日本橋 2: once in his own eyes in front of the bridge pillar, once out of the picture beside the railing.
- 東京駅, 3 standing views from his own eyes: unchanged.

## Open
- Side covered, phone lying: 306 of 4,320 frames (7 %), 44 times over within a second. Causes seen: a house face beside a long boom, an elevated structure, and at 有楽町 a trunk or post. The camera does not know trunks and posts. Pulling the lens in before each corner would help but makes the boom jump.
- Phone lying, feet: what is left is mostly with the lens nearer than about 1.5 m.
- Not run: a real phone, Safari, a wide desktop window, quality mid and high in the walks, start and frame times alone on the machine.

Raw: `S/rally/r2/cam/` (Z1, Z2, D1 = now; P1 to P3, D1p = published; J1 to J3, B1, a1, a2, F2 = joined); `python3 sum.py <log>` prints one line per walk set, `tab.py` the tables. Notes: `NOTES.md`.
