# terrain-buildings — hand-over log

Task: second half of roadmap item 3 — the real buildings (MLIT PLATEAU models) stand at their true elevation on the
terrain. Files: `js/plateau.js`, `js/plateauworker.js`, `data/plateau.json`, `js/minimap.js`, README; small hooks in
`js/world.js` / `js/terrain.js` only if the API lacks something (none needed so far).

Status: IN PROGRESS (see "Remaining"). Everything committed boots with zero console / page errors.

## 1. What is built

- `js/plateauworker.js`: geometry stays building-relative (y = 0 at the building's lowest vertex, as before) and the
  worker also returns, per building, the ellipsoidal height of that vertex (`bld[10]`; the record is 12 numbers now),
  per wall line the height of its foot above the building's lowest vertex (`segb`), a foundation colour per building
  (`skc`, linear bytes: the wall colour half-way to concrete) and, at the start of the plain mesh, room for foundation
  walls (`plain.skirt` quads × 6 vertices, `bid` 65535). Wall lines are now one a → b per straight stretch of wall
  (merged per building and wall plane), outside on the side (bz − az, ax − bx).
- `js/plateau.js`:
  - `_seat(t, all)` puts every building of a tile on the terrain (per-building vertical shift of its vertices, boxes and
    spheres updated). `_trueY` = `terrain.ellipsoidalToY(lon, lat, bld[10])`. `_shift` measures the drawn ground (the
    cell lattices) and the elevation data along the wall lines every 2 m and applies the rule below.
  - `_skirt(t)`: foundation walls under every wall line whose foot is above the ground, written into the reserved
    front part of the tile's plain mesh (`geometry.setDrawRange(first used vertex, ∞)`): no draw call of its own.
  - `_groundChanged(cell)` / `_reseatIn(rect, now)` / `_reseat(t0)`: buildings are seated again when a cell is built
    or rebuilt (same frame when the cell was rebuilt or is a stand-in; otherwise within 2.5 ms per frame), when an
    elevation tile arrives (`terrain.on('update')`) and once when the geoid grid of `data/dem.json` has arrived.
  - Canopies / gates ground-relative: `clearance(seat, top, whole, gHi)`, `_openGround`, `t.y0` / `t.yg`; what
    `_raise` / `_cutWalls` change is remembered (`t.undo`) and done again from the pristine state on a re-seat
    (`_restore`); liner walls start 0.6 m under the lowest ground of the way.
  - API for other modules: `baseAt(x, z)` (world y of the floor of the model at a point), `wallNear(…).base`,
    `seating()` (counts: at true elevation / moved / stand-in / no ground).

## 2. Decisions (with the measured reason)

1. NO DATUM OFFSET. True floor − lowest elevation data along the outline: median −0.04 … +0.01 m at all eight places
   (table in 3). Heights in the tiles are ellipsoidal; `terrain.ellipsoidalToY` (GSIGEO2011 grid) is exact enough.
2. TRUE ELEVATION IS THE DEFAULT, NOT "FLOOR ON THE GROUND". First version clamped the floor into the range of the
   drawn ground along the walls; measured consequence: 69 % of buildings raised at 渋谷, and — worse — models that the
   data really put deep in the ground were lifted out of it:
   - 八王子 (PLATEAU 2025): 41 buildings near the station have floors 11.3–12.0 m below the ground (2-storey houses
     with `bldg:measuredHeight` 18–24 m; checked in the batch table of data432.b3dm: roof heights are right, the ground
     height the dataset used is wrong). At true elevation they show 7–10 m above ground, as in reality; the old
     flat-world code (and the clamp) showed 2-storey houses 20 m tall.
   - 丸の内: towers with floors 2.6–3.4 m below street level (the elevation data has a pit there: ramps / sunken
     gardens). Lifting them would raise every floor line of the photo texture above the street.
   - 御茶ノ水駅: floor at −0.14 m (river bed) under a ground of 9.6–18.7 m.
3. THE MODEL MOVES ONLY WHERE THE DRAWN GROUND LEAVES THE ELEVATION DATA. x = drawn ground − max(elevation data,
   floor) along the outline. Rule (`seatShift`): (a) e = clamp(0, q25(x) − 0.10, q75(x) + 0.25): moved only if more
   than three quarters of the outline would be sunk by more than 0.10 m or stand more than 0.25 m above the ground;
   (b) street fronts (outline within 3 m of the outer edge of a street or footway): brought inside the same two
   tolerances if a move of at most 0.5 m does it. Reason for (a) rather than a median or "nowhere sunk": the departures
   over 0.65 m are almost all road / rail beds (`world._bedOf` levels the ground 8 m beside every way and blends over
   8 m more): 渋谷 17.0 % of outline samples, of which 0.7 % with no way within 16 m; 御茶ノ水 22.2 % / 0.5 %;
   歌舞伎町 4.1 %; 多摩センター 20.0 % / 3.1 %. A bed on one side of a building is the real street level there (the
   building really stands lower or higher behind a retaining wall), so the building keeps its true height and that
   side is covered or stands on a foundation wall; only when the ground is off nearly all around (のんべい横丁 beside
   the JR embankment: +3.6 m; 駿河台 above the 中央線: −4…−6 m) does the building go with it. Reason for (b):
   requirement 5 (numbers in 3).
4. STAND-IN GROUND (elevation data missing / coarse under the outline, or the cell built from such data): the real
   ground line is unknown, so the floor goes on the lowest ground drawn along the walls, like the generated buildings.
   Re-seated when the cell is rebuilt.
5. THE LATTICE WAS NOT CHANGED. Root cause of the big departures is the 8 m + 8 m bed on a 7.75 m lattice (see the note
   for the next agents in 5); narrowing it brings back tilted carriageways and platforms (the previous agent's numbers)
   and cannot be done from this task's files.
6. Collision stays 2D: PLATEAU buildings are flat-bottomed prisms (checked offline on 12 tiles: undersides above 1 m
   exist only as high overhangs), so the outline at the floor is the outline at the player's height on every side.

## 3. Measured (q=high, r 320 m around each place, all on final terrain) — first full pass, rule of 2.3 pending re-run

True floor − lowest elevation data along the outline (the datum check), before any correction:

| place | n | median | p5 | p95 | min | max |
|---|---|---|---|---|---|---|
| 東京駅 | 122 | −0.02 | −0.23 | +0.07 | −1.50 | +0.82 |
| 銀座 | 545 | −0.02 | −0.08 | +0.02 | −1.22 | +0.12 |
| 歌舞伎町 | 767 | +0.00 | −0.19 | +0.07 | −1.41 | +1.32 |
| 渋谷 | 344 | +0.00 | −0.13 | +0.08 | −0.86 | +0.71 |
| 御茶ノ水 | 511 | −0.03 | −1.04 | +0.17 | −3.82 | +1.33 |
| 世田谷 | 1037 | +0.01 | −0.14 | +0.08 | −1.46 | +0.49 |
| 多摩センター | 148 | −0.04 | −0.23 | +0.11 | −0.76 | +1.31 |
| 八王子 | 760 | −0.01 | −0.95 | +0.17 | −12.08 | +0.53 |

(東京駅 and 多摩センター have fewer than 200 buildings within 320 m: to be re-measured with a larger radius.)

道玄坂 with the rule of 2.3 (563 buildings): at true elevation 44.8 %, moved 55.2 % (up 170, median +0.15 m; down 136,
median −0.14 m), moved by more than 0.25 m 15.3 %, 0.5 m 4.3 %, 1 m 10 buildings. Street fronts (403 buildings, walking
surface incl. kerb − real ground line of the wall, median per front): p5 −0.25, median −0.03, p95 +0.25; sunk by more
than 0.15 m 6.5 %, 0.3 m 4.7 %, 0.5 m 3.7 %, 1 m 2.2 %; sill above the ground by more than 0.3 m 3.2 %.
At true elevation only (no rule) the same fronts: sunk > 0.15 m 22.6 %, > 0.3 m 11.7 %, > 0.5 m 6.9 %.

## 4. Remaining

- Final statistics at the eight places (≥ 200 buildings each) and the street-front table for 道玄坂, 宮益坂, 九段坂,
  神楽坂, 目白 with the final code.
- Screenshots at the 13 places, collision ramming on slopes, passability bot (baseline 0, 0, 0, 0, 3, 0, 0), boot
  matrix, elevation host down / slow / recovering, PLATEAU host failing, memory over 8 travels, budgets per preset.
- README (PLATEAU and terrain paragraphs, roadmap item 3).

## 5. Notes for the next agents

- Height of a real building: `G.plateau.baseAt(x, z)` → world y of the model's floor (NaN where no real model stands);
  `G.plateau.wallNear(x, z, nx, nz, r)` → `.base` (the same) and `.top` (height of the model ABOVE ITS FLOOR, not above
  the ground). The floor can lie well below the ground (uphill side of a slope; models with deep bases, e.g. 八王子):
  for anything fixed to a wall (signs, lamps) use the ground beside the wall (`world.groundY`) as the lower limit and
  `base + top` as the upper.
- Road / rail beds remove retaining walls: within 16 m of a way the drawn ground is the level of the way, not of the
  lot. Buildings whose lot really lies more than about 1 m above or below the way are covered on that side or stand on
  a foundation wall there. A finer lattice next to ways, or a bed that ends at the building line, would be the root fix.

## 6. Scratch tools (not in the repository)

`/tmp/claude-0/s/543019230490/scratchpad/tb/tools`: `prof.js <place> <out.json> [--q high] [--r 320]` (per building:
drawn ground, elevation data, street distance and kerb along the outline, true floor, seat), `report.py` (tables of 3
from those files), `rules*.py`, `front.py`, `big.py` (offline comparison of seating rules on the same profiles),
`bedcause.js` (which ways' beds cause the departures), `views.js` (free-camera screenshots), `seat.js` (first-pass
statistics), `bottoms.cjs` (are the bottoms flat?), `outl.js` (buildings whose floor is far from the data, with tile).
Outputs in `…/tb/out`, pictures in `…/tb/shots`. Harness: `…/gate/tools/g.js` (real responses replayed from disk).
