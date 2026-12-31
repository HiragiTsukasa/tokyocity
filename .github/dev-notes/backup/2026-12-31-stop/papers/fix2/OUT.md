# OUT: the outside look of the prototype at walking distance (hand-over of the worker "outside")

Branch `wt-dense-fix2-out`, head `96e8118`, checkout `/tmp/claude-0/s/543019230490/scratchpad/wt/dense-fix2-out`, on top of the published 0de9849
(address query stays v=12). Not pushed. Notes of the work: `/tmp/claude-0/s/543019230490/scratchpad/dense/fix2/out/NOTES.md`.
For doors and walking: `/tmp/claude-0/s/543019230490/scratchpad/dense/fix2/SHARED-OUT.md` (what is drawn along every room front, metre by metre).

## 1. What the supervisor saw at the south-east corner of QFRONT, and what it was

| What was seen | What it is in the data | Real? | Done |
|---|---|---|---|
| Large slanted light-grey slab at the corner | Arm of the corner column: pack 223 F0 `parts[29]` (a `beam`; source `fixes-shibuya.json` B23 `beams[1]`). Two more of the same: F1 `parts[32]`, `parts[33]` (`beams[0]`) | Real: photograph 14 (also 39). The corner column branches like a Y under the overhang, one arm up to the left across the open entrance of the front, one along the east face; the end pier of the east face has one too | Stays where it is, in the plane of the wall. 0.42 m thick instead of 0.50 (in the photograph an arm is a little under half as wide as the column). The column it grows from floated 23 cm over the pavement: now it stands on it |
| Dark slab with a screen face on the STARBUCKS side, covering part of a sign | Screen 223 F1 `screens[0]` (sheet B23 F2: "small screen inside the 1F porch, above the inner opening", confidence medium) | Not as built: in photograph 14 it is a lit panel on the BACK wall of the deep porch. The model has no porch, its glass stands on the street line, so the screen hung 0.2 m before that glass under the canopy, over the east door of TSUTAYA, with the arm of the column running through it; from the diagonal it covered part of the green STARBUCKS board | Taken off the face (`fix` entry with `drop`) |
| Slab with a screen face past the corner, at 2F | Screen 223 F0 `screens[4]` (sheet B23 F1 "2F window screen", note "behind the glass") | Real, but behind the glass. It was built as a framed box 0.2 m before the wall that ended exactly at the corner, so its end stood out past the corner like a dark slab seen from the east face | Flat on the glass without a frame, like the 1F window screen beside it (`fix` entry). The baker now stops when a screen noted as behind the glass has no depth |
| Large X-shaped braces before windows and letters | 2F braces: 223 F0 `parts[30..32]`, F1 `parts[34, 35]` (`beams[2]`, `beams[3]`) | Real: photographs 14, 39, 54 show light steel diagonals BEHIND the glass of 2F and behind the letters S T A R B U C K S | They were drawn nearly white with their front 7 cm before the glass. Now flat on the glass (front 3 cm), in the tone they have through glass (#9ba1a5), behind the fins and the letters |

Why the first review did not see it: it compared with the photographs from where the photographs were taken (30 to 80 m away, looking at a face). From there
the porch screen sits under the canopy behind the column and the braces look as in the photograph. Nothing was looked at from nearer than about 20 m or
along a face, and the node tests asked only whether a board leaves its face, not whether a part runs through a board, a screen or a door. The arm looked
like a slab because the camera of a stopped walker stands 4 m away and 2.5 m up, right under it (picture `c4_stop`), and arm and column have one grey.

## 2. The same class of error everywhere: the check

`.github/dev-tools/dense/test-parts.mjs` (node, from the pack alone, under 1 s; README has its line). Every part, board and screen of the eight
buildings and the six glass houses is built by itself with the functions of `js/densemake.js` and measured in the frame of its face. Classes: `slant`
(not parallel, square or level; braces may slant in the plane of the wall), `outside` (past the ends of the face, under the ground, floating, over the
top, further out than its kind may, more than 0.3 m out below 2.8 m), `cuts` (before or through a board with words, a screen or a door it is not part
of), `glass` (meant behind the glass, standing before it). `try=1` plants five wrong things and wants all named: it does. Exit code 1 when anything is
wrong. Cases that are right stand in `parts-accept.json` with reason and photograph.

Published pack (`out/check-before.txt`): 695 items, **16 wrong**, 1 accepted, 185 notes. This branch (`out/check-after.txt`): 694 items, **0 wrong**, 1 accepted, 184 notes.

| Class | Before | What | Repair |
|---|---|---|---|
| glass | 5 | QFRONT 2F braces 7 cm before the glass | flat on the glass, toned (above) |
| cuts | 2 | QFRONT F1 arm through the porch screen; Seibu roof floodlights across the top of the letters SEIBU (sheet: "above the sign") | screen dropped; lamps 0.55 m up, arms still on the wall |
| outside | 4 | columns floating over the pavement: QFRONT F0 23 cm, F1 22 cm and 6 cm, MAGNET F4 13 cm (those of QFRONT were also reported by the door worker) | new rule in `bake.mjs`: a column that begins up to 0.6 m over the pavement stands on it |
| outside | 4 | MAGNET main entrance: four square columns 0.52 m out of the wall at the foot (DESIGN 3.7: 0.3 m below 2.8 m) | set into the wall, 0.30 m out |
| outside | 1 | board of the chestnut stall, 0.95 m out on the edge of its awning, foot 2.45 m over the pavement | 0.1 m up (2.55 m) |
| slant | 0 | nothing is slanted that is not a brace in the plane of its wall, the ridge of a glass house or a flight of a fire stair | |
| accepted | 1 | QFRONT F0 arm across the upper half of the 4 m high open entrance (7 % of the opening; inside the door it is 2.6 m and more over the pavement) | real, photographs 14 and 39 |

Not found by the check, found in the pictures: the 2F window screen (section 1). The pack does not say that a screen belongs behind the glass; the
sheet does, so the guard for it is in the baker (it stops).

Not errors, and the check knows why (listed as notes with `list=1`): a row of lamps 2 m before an outer corner goes round it to the mitre (Seibu roof);
boards on the front edge of a canopy stand out as far as the canopy (five have their foot 2.55 to 2.80 m over the pavement: they hang on awnings
whose underside the baker keeps at 2.8 m); boards lying on boxes of other boards; a rail and thin masts on a roof edge; bars across window glass in
the plane of the wall (45 notes: the braces and lattices of the sheets). The six glass houses: nothing found. The big slanted letters
クスリ on the red drugstore are real too (sheet B18: "three slanted angular … letters rising to the right", confidence high).

## 3. Glass reads as glass, an opening as an opening (2 to 10 m)

- `js/denseroom.js`, glass part of `paneMaterial`: a pane throws back the sky above the eye and the street below it, with two slanting streaks of light
  every 3.3 m, and most of it seen from the side. Seen straight on it covers 30 to 40 % (was 19 %), in a streak up to 60 %; shelves and counters
  stay readable. The glass leaves of doors get the same.
- `js/denseplan.js` `front()` (3 lines): a dark rail of 0.15 m at the foot of every pane; a light steel frame inside every way in, 0.1 m at both sides
  and under the head. Both are quads in the room mesh, seen from the street only, not solid, and kept out of the furniture budget, so the furniture is
  exactly as before. All 18 doors have the frame; nothing else on the ground floor has one. Why and how: `CODE-NOTES-IN.md` (two new entries).
- Doors without a room were already drawn shut (dark double leaves with handles: 2102 F0, 223 F1 north, Seibu F0; picture `out/sheets_after/shut.jpg`).
- No new texture, no photograph, no new program, no new mesh.

## 4. Pictures (phone 390x844, switch on, eye 1.6 m)

All under `/tmp/claude-0/s/543019230490/scratchpad/dense/fix2/out/`:
- `pic/before_corner_A.jpg`, `pic/before_corner_B.jpg` and `pic/after_corner_A.jpg`, `pic/after_corner_B.jpg`, `pic/after_corner_C.jpg`: the QFRONT corner
  (c1 diagonal 8 m, c2 front 6 m, c3 east 7 m, c4 where the camera of the stopped walker stood, c5 along the front, c6 diagonal 16 m, c7 along the
  east face, c8 from the east looking up at 2F; the after pictures show the data of the head of the branch).
- `pic/before_after_front10.jpg`: one pair that shows it at a glance, the front of QFRONT from 10 m, left published, right this branch (the box of
  the 2F screen with its end at the corner and the screen hanging under the canopy are gone; the dark board at the upper left is the published sign
  of the subway stairs, seen from below).
- `sheets_before/s1..s4.jpg`, `sheets_after/s1..s4.jpg`: the 18 doors, 4 m above and 10 m below (2102-2 from 7 m and 1314-4 from the side:
  at 10 m straight on the camera stands under a published stair roof / under the railway bridge). `sheets_after/shut.jpg`: the shut doors.
  `sheets_after/low_a.jpg`, `low_b.jpg`: low quality.
- Single pictures: `before/` (43, published tree), `after/` (52, this branch), `low/` (12).
- Five browser runs in all (133 s, 141 s, 131 s, 35 s, 53 s), errors 0 in each.
- Low quality: rail, frame and glass are the same (QFRONT, MAGNET and the bookshop looked at). Rooms further than 45 m from the walker are closed on
  low as published; the picture tool moves only the camera, so its far views on low show closed rooms. That is not a fault of the fronts.

## 5. Limits and download

| | Before (published) | After | Limit |
|---|---|---|---|
| Download of the prototype (7 js + 2 data files, each gzip -9) | 98,040 bytes | **98,155 bytes** (+115) | 100,000 |
| Draw calls | no new mesh, material or program: programs 27 in every picture run on mid | | +8 (was 7) |
| Triangles of the rooms, mid | 8,196 | 8,382 (+186: 39 rails, 18 frames) | 9,000 |
| Triangles of the rooms, low | 5,812 | 5,998 | (guard of test-units) |
| Large parts in the body mesh, mid / low | 5,510 / 2,620 | 5,494 / 2,604 (the boxes of the two screens) | |
| Board quads | 268 | 265 | |
| All triangles with the switch, mid / low | 18,514 / 9,052 (NUMBERS.md) | about 18,680 / 9,220 (+164, counted in node, not measured in the browser) | 27,700 |
| Graphics memory | 7.2 / 4.0 MB | + about 0.015 MB (372 corners of the room mesh; counted) | 18 / 7 MB |
| Start | not measured again: nothing new is read or built at the start beyond those 93 quads | | +10 % |

The download: the rail, the frame and the glass cost 294 bytes; 179 bytes came back by moving the tails of three long comments of `js/denseplan.js`
into `CODE-NOTES-IN.md`, as the first pass did with the others.
Both branches together, tried in a scratch copy (sources of both, baked again): **99,873 bytes**, 127 under the limit.

Guards of `test-units.mjs` raised with reason (they are the test's own, not limits of DESIGN 5.2): triangles of one room 920 -> 950 and low 650 -> 680
(most in one room now 929), all rooms on low 6,000 -> 6,100 (now 5,998). The test now also allows the rail and the frame only in their places and
probes 1 cm beside them.

Node tests on the head of the branch: `test-make` 23 passed, `stub` ok, `test-units` 10 groups passed, `test-parts` 0 wrong and `try=1` ok,
`node --check` of the two js files. The compact form of the rail and frame lines (head of the branch) builds the same 14,380 triangles as the form
that was photographed (compared triangle by triangle in node, mid and low); only their order in the mesh differs.

## 6. Sources of the data changed (the joiner bakes again; do not merge the pack)

- `.github/dev-tools/dense/fixes-shibuya.json`: B23 `beams[0]`, `beams[1]` (w 0.5 -> 0.42), `beams[2]` (z -0.11 -> -0.15, c #c3c8cb -> #9ba1a5), `beams[3]`
  (z -0.13 -> -0.17, the same colour), B23 `fix` + 2 (drop of the F2 porch screen; F1 "2F window screen" depth_m 0.02, rim 0); B24 `fix` + 1
  (F3 floodlights y 12 -> 12.55, h 1 -> 0.4); B27 `beams` entrance columns (z 0.3 -> 0.07), B27 `fix` + 1 (stall board y 2.7 -> 2.8). Every entry has its `why`.
- `.github/dev-tools/dense/bake.mjs`: one rule (columns stand on the pavement) and one stop (a screen noted as behind the glass needs a depth).
  Both apply to every building baked later too.
- Baked from them: `data/dense/16_58199_25811.json` (`index.json` unchanged). Bake and test: `out/bake.sh`.
- Untouched: `units-shibuya.json`, `units.mjs`, `block-shibuya.json`, sheets, inventory; the five hook files; everything outside `?dense=1`.
- Other files of the branch: `js/denseplan.js`, `js/denseroom.js` (section 3); `test-parts.mjs`, `parts-accept.json`, `frontlook.mjs` (new);
  `test-units.mjs`, `README.md`, `CODE-NOTES-IN.md`.
- Joining with the door branch (`wt-dense-fix2-in` at 68c7513), tried in memory and in a scratch copy that is deleted again: the only conflict is the
  pack; README, CODE-NOTES-IN.md and `js/denseroom.js` merge by themselves. In the scratch copy with the pack baked from both sources: test-make, stub,
  test-units, test-parts pass; the door worker's `fronts.mjs` 0 disagreements at 3,142 places; `ways.mjs` the same two "behind" cases as on the door
  branch alone (both with the door worker's snapshot `in/snap2.json`; my columns changed, so the joiner takes a new snapshot as IN.md says).

## 7. Open

- Not measured with `start.js`: start time, draw calls, memory. They were counted (section 5); the final verification of the joined tree measures once.
- The last two commits (fewer bytes, comments moved) were not photographed again: same triangles, same shader lines, proved in node.
- The corner column is a square pier of 0.96 m in the model and round in the photographs; the 2F braces of the east face are drawn as an upside-down V
  where photograph 14 shows an X. Both are shapes of the first pass, not errors of placing; left as they are.
- Five boards on the front edges of awnings have their foot 2.55 to 2.80 m over the pavement and stand out 0.55 to 1.55 m (two on the canopy of
  2102 F1, one each on 1695 F0 and F1, the stall of 1314 F0). The camera does not know them. They hang where the photographs show them; the check
  lists them as notes and would name one that came lower than 2.5 m.
- The view "2102-2 from 7 m" still has the published stair roof overhead; the front below it is right.
- My commits carry the session line only, no co-author line: the brief of this step forbids a model name anywhere. The coordinator decides for the real commit.
