# Review of the outside look of the repaired dense prototype

Tree reviewed: `/tmp/claude-0/s/543019230490/scratchpad/wt/dense-fix2` (branch wt-dense-fix2, commit 76678b1, on the published 0de9849). Nothing in any
checkout was changed by this review. Everything of the review is in `/tmp/claude-0/s/543019230490/scratchpad/dense/fix2/review-out/` (called W below).

**Result: high 0, medium 2, low 7.** The repair made no new error that I could find. The jutting screen of the supervisor's finding 2 is gone from
every side. Her slanted "braces" are real structure, but one arm hangs about 0.9 m lower than in the photograph, and from inside the two shops of
QFRONT the columns cannot be seen, so the arms hang in the air there.

Severity as used here: high = her finding would come back or a way in is misread; medium = plain to see at walking distance and wrong against the
photograph or physically impossible; low = small, far, or a simplification that still reads plausibly.

## 1. What was done

- ONE browser run through the queue (class dense, 188 s, 00:29 to 00:33 UTC): 78 of 78 pictures, 0 errors, phone viewport 390 x 844, switch on,
  quality mid, all 15 rooms open; triangles 267,870, draw calls 92. Script `W/run1.sh`, log `W/run1.log`, pictures `W/shots/<name>_dress.png`.
  Standpoints (east, south, eye height, heading, pitch, angle of view; metres from 35.659497, 139.700577): `W/views-mine.txt`, `W/views-doors.txt`.
  - QFRONT corner: 13 views (k01 to k13: from the arrival point 27 m south, 12 m, 6 m, the place where the published game stopped her, the same
    looking up, 7 m and 16 m east, the south-east diagonal, along the east face from south and from north, along the front from the west).
  - 18 doors, each from 4 m and from 10 m (36 views). Sheets: `W/look/d_<room>_<door>.jpg` (4 m left, 10 m right).
  - Inside four rooms looking out, 9 views (STARBUCKS 2, TSUTAYA 3, MAGNET 2, L'OCCITANE 2). Sheets `W/look/i1.jpg` to `i3.jpg`.
  - Eight headings from the middle of the crossing (ring000 to ring315). Sheets `W/look/r1.jpg`, `r2.jpg`.
  - 12 extra views: three doors drawn shut, long glass fronts seen at a flat angle, along four fronts. Sheets `W/look/x1.jpg` to `x3.jpg`.
- Copies looked at: 42 of the game (limit 60; two of them pictures of other workers), 11 looks at reduced copies of photographs 14, 39, 53, 54, 64
  (copies in `W/ref/`, reference only).
- Node checks without a browser (all outputs in W):
  - `test-parts.mjs` of the tree: 694 items, 0 wrong, 1 accepted (the front arm across 7 % of TSUTAYA's door) - as the joiner says.
  - `W/tools/packdiff.mjs` (`packdiff.txt`): against the published pack the repair changed only: 2F screen of QFRONT flat; porch screen gone; three
    columns down to the pavement; three arms 0.5 -> 0.42 m; five braces of 2F further back and toned; Seibu lamps; the 天津甘栗 board 0.1 m up; four
    entrance columns of MAGNET 0.3 -> 0.07 m; MAGNET's corner column down; one key for walking. `js/densemake.js` is untouched.
  - `W/tools/cover.mjs` (`cover-now.txt`, `cover-pub.txt`): boards with words hidden by other parts, for eyes of a walker: the same 9 entries
    before and after the repair. The repair covered no sign.
  - `W/tools/gap.mjs` (`gap-now.txt`): things standing off their wall with nothing behind them: only pin-mounted letters, signs on canopies, roof
    braces. Nothing floating outside.
  - `W/tools/back.mjs` (`back-now.txt`): glass of walk-in rooms with a part of the building standing before it (finding M2).
  - `W/tools/arms.mjs`: where the three arms leave their columns (finding M1).
  - `W/tools/ways.mjs`: 23 doors in the pack, 18 belong to rooms; the other 5 are drawn dark and shut. No door drawn open without a room.
  - `frontlook.mjs` of the tree (`frontlook.txt`): 18 ways in, no odd stretch.

## 2. The supervisor's finding 2, side by side

| Her words | What it was | Now | Verdict |
|---|---|---|---|
| a large screen surface juts out slantwise over the STARBUCKS entrance and lies over part of a sign | the porch screen, a box 0.2 m before the glass of the east face, and the end of the 2F screen box showing past the corner | porch screen gone; 2F screen flat in the glass | GONE from every side looked at: south 27 / 12 / 6 m, the stop place level and looking up, south-east 8 m, east 7 and 16 m, along the east face both ways, along the front, from across the street (inside MAGNET), from across the crossing (inside L'OCCITANE), from the middle of the crossing |
| large slanted braces (like an X) before windows and signs | (a) the upside-down V of steel on 2F, (b) the three arms of the columns under the overhang | (a) further back, toned, behind fins and letters; (b) slimmer, otherwise as before | (a) REAL and now right: photographs 14, 39, 54 show the same light steel behind the glass and behind the letters S T A R B U C K S (`W/ref/p14_2f.jpg`, k07_east7up). (b) REAL in kind, but placed too low: finding M1 |

Note for the report to her: the porch screen is a real display (photograph 14: lit, on the back wall of the deep porch, left of the green STARBUCKS
board). The model has no porch, so the repair took it away instead of leaving it hanging at the street line. That is a fair choice; it should be
said as it is (L7).

## 3. Findings

### M1 (medium) - the arms of the Y columns of QFRONT hang too low; the one on the east face at the corner by about 0.9 m
- Standpoints and pictures: 10 m before TSUTAYA's east door `W/shots/223-1_1_10m_dress.png` (sheet `W/look/d_223-1_1.jpg`): a big slanted beam
  before the corner glass, leaving the column at two thirds of the door's height; the stop place `W/shots/k04_stop_dress.png`,
  `W/shots/k05_stopup_dress.png` (sheet `W/look/c6.jpg`); 6 m south `W/shots/k03_way6_dress.png`; 4 m before TSUTAYA's front door
  `W/shots/223-1_0_4m_dress.png`, sheet `W/look/d_223-1_0.jpg` (the front arm: a bright slanted slab across the top right of the open door).
- Model (`W/tools/arms.mjs`), underside of each arm where it comes out of its column, over the pavement there: front arm (face F0, part 29) 2.52 m;
  east arm at the corner column (F1, part 32) 1.97 m; arm of the end pier (F1, part 33) 2.47 m. They reach 1.48 / 2.01 / 1.47 m sideways.
- Photograph 14 (`W/ref/p14_grid.jpg`, grid in pixels: eye level of the crowd at 405, soffit at the corner at 62, undersides of both arms meet the
  column at 265 to 275, the fork at 199; with the soffit 4.98 m up as in the model that is 100 pixels per metre): undersides about 2.9 m (+-0.2),
  fork about 3.6 m; the same at the end pier. The column is round and about 1.1 m thick (model: square 0.96 m - fine in size).
  Free of the assumed soffit height: in the photograph the underside leaves the column at 39 % of the way from eye level to the soffit
  (37 to 42 % for the doubt about eye level); in the model at 28 % (front arm), 12 % (east arm at the corner), 29 % (pier arm).
- So the east arm at the corner starts about 0.9 m too low, just over a walker's head, and reaches a third further than the other two; the other
  two start about 0.4 m low. This is what is left of "a large slanted slab before window and sign". Not made by the repair (it made the arms
  slimmer only). The joiner's sentence "that is how it is built" is true of the kind of structure, not of its place.
- Side effect: TSUTAYA's east door is 1 m narrower than it was read: 2.75 to 4.75 m instead of 1.8 to 4.8 m (units file: "a brace hangs before
  1.0 to 2.7").
- Hint for a repair (my estimate from one photograph, +-0.2 m; fixes file, building B23, heights as written there): begin each arm on the centre
  line of its column at about 2.35 m instead of 1.9 m and end it at 4.68 m about 1.5 m from that centre line: east arm about
  [[0.27,2.35,1.9,4.68]], pier arm about [[11.4,2.35,9.8,4.68]], front arm about [[16.78,2.35,15.25,4.68]]. The front arm then crosses about 4 %
  of TSUTAYA's door instead of 7 %.

### M2 (medium) - from inside STARBUCKS and TSUTAYA the columns are not there, their arms hang in the air
- Standpoint and picture: inside STARBUCKS, 4 m from the east glass, looking out to the north-east: `W/shots/in_223-2_2_dress.png`, enlarged
  `W/look/z_in_223-2_2.jpg`. Where the 2 m wide end pier stands one looks through to the street; its arm ends in mid-air at 2 m.
- Cause, checked in code and by `W/tools/back.mjs`: a column is drawn without a back (`js/densemake.js` line 450, `block(..., 'kb')`), and the
  room has glass behind it: STARBUCKS glass 10.00 to 12.97 m of face F1, pier 10.8 to 12.8 m (8.9 m2 of glass); TSUTAYA: the corner column stands
  before 3.3 m2 (F1) and 3.2 m2 (F0) of glass, so the two arms of the corner float the same way (by calculation; my inside pictures of TSUTAYA do
  not show that corner). MAGNET's columns are bars with four sides and are seen from inside (`W/shots/in_1314-2_1_dress.png`).
- Older than the repair, but nobody could stand there before: with the doors repaired this is now reached in a few steps.
- Either give columns a back, or make the room's front a wall behind them (pier 10.8 to 12.8 m of F1; corner 16.3 to 17.0 m of F0, 0 to 0.76 m of F1).

### L1 (low) - black slab over the STARBUCKS entrance sticks out past the corner
- `W/shots/k05_stopup_dress.png` (the stop place, looking up: a black wedge beside the corner column), `W/shots/ring000_dress.png` (from the middle
  of the crossing: a dark tongue to the right of the corner), `W/shots/k03_way6_dress.png`, `W/shots/k09_alongeast_s_dress.png`.
- Face F1 part 1: canopy 13 m long, 1 m out, about 4.9 m over the pavement (5.1 m in the pack), underside nearly black. Photograph 14 has no such slab: the dark band there is the ceiling
  of the porch, nothing stands out past the glass of 2F. Published already. It is the one thing that still juts out over that entrance.
  0.3 m deep (level with the columns) or starting behind the corner column would end it.

### L2 (low) - "by SHIBUYA109" under MAGNET is hidden by the black beam from near
- `W/shots/1314-2_0_10m_dress.png` (10 m before MAGNET's door: only the big word). Face F0 sign 1 stands 0.48 m behind the front of beam part 60,
  10 cm over its top: hidden whole from under 8 m, about three quarters at 10 m, about a quarter at 20 m (cover check: 50 % on average).
  Published already.

### L3 (low) - fins cross the word TSUTAYA on the front of QFRONT
- `W/shots/k08_diag8_dress.png`, `W/shots/223-1_0_10m_dress.png`: readable, but sliced. Fins of F0 (parts 16, 17, 18 at 13.4, 14.3, 15.2 m) stand
  0.27 m out, the letters 0.12 m: 10 % hidden from the front, up to 40 % from the side. Photographs 14 and 39 show the white word on a dark
  band; they are too small to say whether real fins cross it, so this is a covered sign, not a proven difference. "Time based CAFE" higher up is
  built the same way. Published already.

### L4 (low) - small letters lie on bigger ones in two places
- Bookshop: red "BOOKS TAISEIDO" lies on the feet of the big blue 堂書店 (`W/shots/1695-5_0_10m_dress.png`); from near the awning hides it.
- Cake shop: "GINZA" and "Cozy Corner" overlap by 5 cm (MAGNET building, face F4, signs 5 and 6; cover check 25 %). Both published already.

### L5 (low, not checked against a photograph) - dark red box on the wall over LUSH
- `W/shots/2102-3_0_10m_dress.png`: a box 1.7 m wide, 1.9 m high, 0.8 m out, 8.9 to 10.8 m up (station-front building, face F2, part 0, kind
  "canopy"). Reads as a box stuck on the wall. Photograph 53 shows that face too flat to judge. Published already.

### L6 (low, known) - the corner column is a square pier, in the photographs it is round
- `W/shots/k04_stop_dress.png`. Listed as open in the outside worker's paper; size is right (0.96 m against about 1.1 m).

### L7 (low) - the porch display of QFRONT is gone although it is real
- See the note under the table in section 2. Missing, not wrong-looking. Its true place would be the back wall inside.

## 4. Looked at and found right

- All 18 ways in read as ways in from 4 m and from 10 m: light frame, floor running in; the four sliding doors and the two swing doors read as
  glass doors. Of the five doors without a room behind them, the three photographed (QFRONT north, station-front building, Seibu) read as shut:
  dark leaves, handles. The other two (MAGNET building: a swing door 5.5 m left of Pop Mart's, a solid side door by the cake shop) are of the same
  kinds by the units file; from my door standpoints one is hidden behind a stair roof, so I have no picture of them.
- Glass reads as glass everywhere looked at (streaks, dark rail at the foot, posts), also at a flat angle along MAGNET, QFRONT, the row of five
  shops and the station-front building. No glass that reads as an opening, no opening that reads as closed. Rooms are still seen through it.
- Nothing floats, leans or sticks out in the eight headings from the middle of the crossing. The black brackets at the top of QFRONT are the
  flood lamps on arms (real: photographs 5 and 41 by the fixes file). The two big roof boards of the station-front building match photograph 53.
- "CARER" under サンドラッグ is real (earlier review of that front). L'OCC | ITANE is divided over the bend of the corner on purpose.
- The upside-down V on 2F of QFRONT: real, behind letters and fins (section 2).
- Blank boards (blue box at QFRONT's corner, yellow boards of L'OCCITANE, white box on the awning of 三千里薬品): by the rule "no logo, no text that
  could not be read".
- TSUTAYA's ceiling is black on purpose (dark corner in `W/shots/in_223-1_3_dress.png`).

## 5. Not judged

- Movement: flicker of the flat braces (3 cm before the wall) cannot be seen in still pictures. Boards and screens are drawn with a depth offset.
- Night, low and high quality, other viewport sizes: not looked at (one run, mid, phone).
- The supervisor's findings 1, 3 and 4 (walking in, cars, camera): not part of this review.
- Seen and outside the scope: a flat green patch on the pavement before the row of five shops (published ground), published stair roofs of the
  underground that fill the upper half of two of my pictures (k12_front10, 2102-2_0_10m).
