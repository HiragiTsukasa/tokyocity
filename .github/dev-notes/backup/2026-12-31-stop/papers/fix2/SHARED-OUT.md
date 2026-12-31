# SHARED-OUT: what is drawn along the fronts of the ground floor after the repair of the outside (from the worker "outside")

Branch wt-dense-fix2-out (checkout /tmp/claude-0/s/543019230490/scratchpad/wt/dense-fix2-out), on top of the published 0de9849. For the worker "doors" and the joiner.

## What matters for doors and walking
- No door was moved, widened, narrowed or added. `units-shibuya.json` and `units.mjs` are untouched in this branch; the 18 doors of SHARED-IN stand as they are.
- Every way in now has a light steel frame INSIDE its opening: 0.1 m at both sides, from 0.1 m under the pavement to the head, and 0.1 m under the head
  (js/denseplan.js `front()`; drawn 1 cm behind the wall plane, seen from the street only, not solid). It lies in the outer 0.35 m of the door that stops
  walkers anyway. The lowest clear head is now 2.09 m (L'OCCITANE, second door, head 2.19 m). The automatic leaves slide behind the frame.
- Glass between the doors is shut and now looks shut: every pane throws back sky and street, has two slanting streaks of light, and a dark rail of 0.15 m
  at its foot (the wall below the pane, 0 to 76 cm high, is as before). Nothing on the ground floor but the 18 framed openings looks like a way in.
- Columns and upright bars: no place along a face changed. QFRONT's three columns and the one of MAGNET F4 now stand on the pavement (they floated 4 to
  23 cm); the four square columns of the MAGNET main entrance stand out 0.30 m instead of 0.52 m (their middle 0.07 m before the wall, was 0.30).
- Slanted bars: the arms of the QFRONT corner column are 0.42 m thick (were 0.50); places unchanged: F0 from 16.8 m at 1.9 m up to 15.0 m at 4.7 m
  (sheet heights), F1 from 0.6 to 2.6 m and from 11.4 to 9.5 m. None has its low end inside a door: over door 15 the arm is 2.6 m and more over the
  pavement, doors 16 and 18 are clear. The arm over door 15 is real (photograph 14) and stays.
- Taken away: the screen that hung before the glass over door 16 (QFRONT F1, 1.9 to 4.8 m along, 2.9 to 4.8 m up). The screen in the 2F glass of the
  front (F0, 11.66 to 17.04 m along, 6.35 m and more over the pavement) is flat on the glass now; nothing of it is near a door.
- If a door is moved or resized later: `frontlook.mjs` prints the table below again, `test-units.mjs` checks the frames against the openings
  (the rail only in the lowest 0.15 m of a pane, the frame only in the outer 0.1 m of a door).

## Sources of the data changed in this branch (bake again after joining; do not merge the pack)
- `.github/dev-tools/dense/fixes-shibuya.json`: B23 `beams` (arms w 0.5 -> 0.42; 2F braces z -0.11/-0.13 -> -0.15/-0.17, colour #c3c8cb -> #9ba1a5),
  B23 `fix` + 2 (the porch screen dropped; the 2F window screen flat on the glass), B24 `fix` + 1 (roof lamps above the letters SEIBU),
  B27 `beams` (entrance columns z 0.3 -> 0.07), B27 `fix` + 1 (board of the chestnut stall 0.1 m up).
- `.github/dev-tools/dense/bake.mjs`: one rule added (a column that begins up to 0.6 m over the pavement is brought down onto it) and one stop
  (a screen whose note says "behind the glass" needs a depth in the fixes).
- Not touched: `units-shibuya.json`, `units.mjs`, `block-shibuya.json`, the sheets.
- Code: `js/denseplan.js` (3 lines in `front()`: the helper `street`, the rail in the loop of the glass, the frames), `js/denseroom.js` (the glass part of `paneMaterial` only). Tests: `test-units.mjs` knows the
  frames; new `test-parts.mjs` + `parts-accept.json`, `frontlook.mjs`.

## Every front of a room, stretch by stretch (as drawn when the room is open)
Metres along the face from its left end as seen from the street (F0 = first face of the building in the pack); heights over the pavement there.
wall = the wall of the building; post = wall between two panes, narrower than 0.3 m; glass = pane with its rail; DOOR = framed way in.


**2102-1 サンドラッグ · F0 0.20 to 14.50 m (world -6074.0, 2461.9 to -6071.2, 2447.9)**
-   0.20 -   0.26  wall
-   0.26 -   2.15  glass 0.05 to 2.97 m, rail at its foot
-   2.15 -   5.15  DOOR open, 3.00 m wide, head 2.49 m, glass over it to 2.98 m
-   5.15 -   7.04  glass 0.09 to 3.02 m, rail at its foot
-   7.04 -   7.45  wall
-   7.45 -  11.55  glass 0.12 to 3.04 m, rail at its foot, 2 panes, 1 thin posts between them
-  11.55 -  11.96  wall
-  11.96 -  14.44  glass 0.16 to 3.08 m, rail at its foot
-  14.44 -  14.50  wall

**2102-2 サンドラッグ · F2 1.25 to 6.15 m (world -6077.0, 2418.3 to -6081.9, 2418.1)**
-   1.25 -   1.31  wall
-   1.31 -   2.20  glass 0.29 to 2.96 m, rail at its foot
-   2.20 -   5.20  DOOR open, 3.00 m wide, head 2.48 m, glass over it to 2.95 m
-   5.20 -   6.09  glass 0.24 to 2.92 m, rail at its foot
-   6.09 -   6.15  wall

**2102-3 LUSH · F2 6.15 to 15.66 m (world -6081.9, 2418.1 to -6091.4, 2417.7)**
-   6.15 -   6.21  wall
-   6.21 -  10.00  glass 0.22 to 2.89 m, rail at its foot, 2 panes, 1 thin posts between them
-  10.00 -  11.80  DOOR automatic, 1.80 m wide, head 2.39 m, glass over it to 2.85 m
-  11.80 -  15.60  glass 0.15 to 2.83 m, rail at its foot, 2 panes, 1 thin posts between them
-  15.60 -  15.66  wall

**2102-4 L'OCCITANE · F0 26.75 to 34.45 m (world -6068.8, 2435.9 to -6067.3, 2428.3)**
-  26.75 -  26.81  wall
-  26.81 -  34.39  glass 0.18 to 2.24 m, rail at its foot, 3 panes, 2 thin posts between them
-  34.39 -  34.45  wall

**2102-4 L'OCCITANE · F1 0.00 to 8.60 m (world -6067.4, 2428.3 to -6072.9, 2421.8)**
-   0.00 -   0.11  wall
-   0.11 -   1.50  glass 0.26 to 2.17 m, rail at its foot
-   1.50 -   3.60  DOOR open, 2.10 m wide, head 2.30 m
-   3.60 -   4.60  glass 0.25 to 2.17 m, rail at its foot, 2 panes, 1 thin posts between them
-   4.60 -   7.20  DOOR open, 2.60 m wide, head 2.20 m
-   7.20 -   8.49  glass 0.25 to 2.16 m, rail at its foot
-   8.49 -   8.60  wall

**1695-1 マツモトキヨシ · F0 0.00 to 5.10 m (world -6096.3, 2386.3 to -6091.2, 2385.8)**
-   0.00 -   0.06  wall
-   0.06 -   0.80  glass 0.34 to 3.16 m, rail at its foot
-   0.80 -   4.40  DOOR open, 3.60 m wide, head 2.49 m, glass over it to 3.29 m
-   4.40 -   5.04  glass 0.37 to 3.18 m, rail at its foot
-   5.04 -   5.10  wall

**1695-2 西村フルーツパーラー · F0 5.10 to 15.20 m (world -6091.2, 2385.8 to -6081.2, 2384.6)**
-   5.10 -   5.16  wall
-   5.16 -   9.25  glass 0.23 to 3.17 m, rail at its foot, 2 panes, 1 thin posts between them
-   9.25 -  11.05  DOOR automatic, 1.80 m wide, head 2.40 m, glass over it to 3.31 m
-  11.05 -  15.14  glass 0.26 to 3.20 m, rail at its foot, 2 panes, 1 thin posts between them
-  15.14 -  15.20  wall

**1695-3 もんじゃ · F0 20.00 to 23.20 m (world -6076.4, 2384.1 to -6073.2, 2383.7)**
-  20.00 -  20.08  wall
-  20.08 -  20.90  glass 0.30 to 3.23 m, rail at its foot
-  20.90 -  22.30  DOOR swing, 1.40 m wide, head 2.20 m, glass over it to 3.37 m
-  22.30 -  23.12  glass 0.31 to 3.25 m, rail at its foot
-  23.12 -  23.20  wall

**1695-4 三千里薬品 · F0 23.20 to 26.90 m (world -6073.2, 2383.7 to -6069.6, 2383.3)**
-  23.20 -  23.25  wall
-  23.25 -  23.70  glass 0.32 to 3.25 m, rail at its foot
-  23.70 -  26.40  DOOR open, 2.70 m wide, head 2.49 m, glass over it to 3.39 m
-  26.40 -  26.85  glass 0.33 to 3.27 m, rail at its foot
-  26.85 -  26.90  wall

**1695-5 大盛堂書店 · F0 26.90 to 31.44 m (world -6069.6, 2383.3 to -6065.0, 2382.8)**
-  26.90 -  26.96  wall
-  26.96 -  31.38  glass 0.30 to 2.88 m, rail at its foot, 2 panes, 1 thin posts between them
-  31.38 -  31.44  wall

**1695-5 大盛堂書店 · F1 0.00 to 5.83 m (world -6065.0, 2382.8 to -6063.8, 2377.1)**
-   0.00 -   0.07  wall
-   0.07 -   2.00  glass 0.29 to 2.87 m, rail at its foot
-   2.00 -   4.40  DOOR open, 2.40 m wide, head 2.28 m, glass over it to 2.85 m
-   4.40 -   5.76  glass 0.24 to 2.81 m, rail at its foot
-   5.76 -   5.83  wall

**223-1 TSUTAYA · F0 0.00 to 17.04 m (world -6044.6, 2379.4 to -6027.7, 2377.4)**
-   0.00 -   0.02  wall
-   0.02 -  14.33  glass 0.15 to 4.54 m, rail at its foot, 16 panes, 15 thin posts between them
-  14.33 -  14.35  post
-  14.35 -  16.25  DOOR open, 1.90 m wide, head 4.00 m
-  16.25 -  17.02  glass 0.14 to 4.54 m, rail at its foot
-  17.02 -  17.04  wall

**223-1 TSUTAYA · F1 0.00 to 4.90 m (world -6027.7, 2377.4 to -6026.7, 2372.6)**
-   0.00 -   0.03  wall
-   0.03 -   2.75  glass 0.14 to 4.52 m, rail at its foot, 3 panes, 2 thin posts between them
-   2.75 -   4.75  DOOR open, 2.00 m wide, head 2.58 m, glass over it to 4.48 m
-   4.75 -   4.87  glass 0.07 to 4.45 m, rail at its foot
-   4.87 -   4.90  wall

**223-1 TSUTAYA · F2 0.00 to 19.98 m (world -6058.9, 2365.5 to -6044.6, 2379.4)**
-   0.00 -   0.06  wall
-   0.06 -   0.50  glass 0.28 to 4.17 m, rail at its foot
-   0.50 -   4.50  DOOR swing, 4.00 m wide, head 2.98 m, glass over it to 4.18 m
-   4.50 -  19.92  glass 0.32 to 4.22 m, rail at its foot, 7 panes, 6 thin posts between them
-  19.92 -  19.98  wall

**223-2 STARBUCKS · F1 4.90 to 13.00 m (world -6026.7, 2372.6 to -6025.0, 2364.6)**
-   4.90 -   4.93  wall
-   4.93 -   5.16  glass 0.07 to 4.45 m, rail at its foot
-   5.16 -  10.00  DOOR open, 4.84 m wide, head 2.56 m, glass over it to 4.44 m
-  10.00 -  12.97  glass 0.00 to 4.37 m, rail at its foot, 3 panes, 2 thin posts between them
-  12.97 -  13.00  wall

**1314-1 Lululemon · F0 8.60 to 29.80 m (world -5994.2, 2345.1 to -5998.5, 2365.9)**
-   8.60 -   8.67  wall
-   8.67 -   9.80  glass 0.57 to 3.92 m, rail at its foot
-   9.80 -  12.20  DOOR automatic, 2.40 m wide, head 2.58 m, glass over it to 3.94 m
-  12.20 -  29.73  glass 0.62 to 3.98 m, rail at its foot, 7 panes, 6 thin posts between them
-  29.73 -  29.80  wall

**1314-2 MAGNET · F0 31.30 to 50.40 m (world -5998.8, 2367.3 to -6002.8, 2386.0)**
-  31.30 -  31.38  wall
-  31.38 -  37.50  glass 0.64 to 5.60 m, rail at its foot, 2 panes, 1 thin posts between them
-  37.50 -  39.50  DOOR automatic, 2.00 m wide, head 2.58 m, glass over it to 5.67 m
-  39.50 -  50.32  glass 0.76 to 5.71 m, rail at its foot, 4 panes, 3 thin posts between them
-  50.32 -  50.40  wall

**1314-3 Pop Mart · F3 5.40 to 9.16 m (world -5998.0, 2393.7 to -5995.3, 2396.4)**
-   5.40 -   5.45  wall
-   5.45 -   6.48  glass 0.04 to 3.06 m, rail at its foot
-   6.48 -   8.08  DOOR open, 1.60 m wide, head 2.39 m, glass over it to 3.08 m
-   8.08 -   9.11  glass 0.09 to 3.11 m, rail at its foot
-   9.11 -   9.16  wall

**1314-3 Pop Mart · F4 0.00 to 2.50 m (world -5995.3, 2396.4 to -5992.9, 2396.6)**
-   0.00 -   0.06  wall
-   0.06 -   2.44  glass 0.29 to 2.34 m, rail at its foot
-   2.44 -   2.50  wall

**1314-4 銀座コージーコーナー · F4 4.20 to 10.00 m (world -5991.2, 2396.8 to -5985.4, 2397.3)**
-   4.20 -   4.34  wall
-   4.34 -   4.70  glass 0.03 to 2.80 m, rail at its foot
-   4.70 -   9.70  DOOR open, 5.00 m wide, head 2.57 m, glass over it to 2.83 m
-   9.70 -   9.86  glass 0.09 to 2.86 m, rail at its foot
-   9.86 -  10.00  wall

18 doors, 84 panes of glass along 128.3 m
