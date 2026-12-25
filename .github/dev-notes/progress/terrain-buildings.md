# terrain-buildings — hand-over log

Task: second half of roadmap item 3 — the real buildings (MLIT PLATEAU models) stand at their true elevation on the
terrain. Files: `js/plateau.js`, `js/plateauworker.js`, README, this log. `data/plateau.json`, `js/minimap.js`,
`js/world.js` and `js/terrain.js` were NOT changed (the existing API was enough: `terrain.ellipsoidalToY`,
`terrain.heightAt` / `qualityAt` / `on('update')`, `world.cellAt` → `cell.lat.heightAt`, `world.kerbAt`,
`world.onCellBuilt`).

Status: code complete and committed. Part of the closing checks is still OPEN and has been handed to the review round
and the release gate of roadmap items 3-4: see section 7.

## 1. What is built

- `js/plateauworker.js`: geometry stays building-relative (y = 0 at the building's lowest vertex, as before) and the
  worker also returns, per building, the ellipsoidal height of that vertex (`bld[10]`; the record is 12 numbers now),
  per wall line the height of its foot above the building's lowest vertex (`segb`), a foundation colour per building
  (`skc`, linear bytes: the wall colour half-way to concrete) and, at the start of the plain mesh, room for foundation
  walls (`plain.skirt` quads × 6 vertices, `bid` 65535). Wall lines are now one a → b per straight stretch of wall
  (merged per building and wall plane), outside on the side (bz − az, ax − bx).
- `js/plateau.js`:
  - `_trueY` = `terrain.ellipsoidalToY(lon, lat, bld[10])`: the true elevation of a model's floor.
  - `_shift(t, i, base, ways)` measures the drawn ground (the cell lattices), the elevation data and, at street
    fronts, the walking surface (kerb included) along the wall lines every 2 m and applies the rule of 2.3.
  - `_preseat(p)`: for a tile that is about to be shown, the shifts and then the vertex heights of its meshes are
    worked out in slices inside the per-frame budget of the tile queue (`APPLY_MS` 4 ms, shared with the uploads);
    `_seat(t, true)` at the swap only adopts them. A tile that comes again with the same buildings (sharper photos,
    other edition) keeps its seats without measuring again (`stats.seatsKept`).
  - `_groundChanged(cell)` / `_reseatIn(rect, now)` / `_reseat(t0)` / `_seat(t, false, until)`: buildings are seated
    again when a cell is built or rebuilt, when an elevation tile arrives (`terrain.on('update')`) and once when the
    geoid grid of `data/dem.json` has arrived. Normally in slices of `SEAT_MS` 2.5 ms per frame (the new seats are
    collected in `t.ns` and applied to the meshes in one go when the tile is done); in the same frame only where the
    ground under the buildings was replaced (cell rebuilt) or is a stand-in (`t.sdNow`).
  - `_skirt(t)`: foundation walls under every wall line whose foot is above the ground, written into the reserved
    front part of the tile's plain mesh (`geometry.setDrawRange(first used vertex, ∞)`): no draw call of its own.
    Written only where a value differs; uploaded only then.
  - Canopies / gates ground-relative: `clearance(seat, top, whole, gHi)`, `_openGround`, `t.y0` / `t.yg`, `t.dip`
    (how deep a floor lies under the lowest ground at its outline: all height thresholds — obstacle or not, arcade,
    platform shed, gate — are heights above the ground). What `_raise` / `_cutWalls` change is remembered (`t.undo`)
    and done again from the pristine state on a re-seat (`_restore`), only for buildings whose seat or ground changed;
    a way cut again reuses the vertices of the earlier cut (the geometry does not grow). Liner walls start 0.6 m
    under the lowest ground of the way.
  - API for other modules: `baseAt(x, z)` (world y of the floor of the model at a point), `wallNear(…).base`,
    `seating()` (counts: at true elevation / moved / stand-in / no ground).

## 2. Decisions (with the measured reason)

1. NO DATUM OFFSET. True floor − lowest elevation data along the outline: median −0.04 … +0.01 m at all eight places
   (table in 3). Heights in the tiles are ellipsoidal; `terrain.ellipsoidalToY` (GSIGEO2011 grid) is exact enough.
2. TRUE ELEVATION IS THE DEFAULT, NOT "FLOOR ON THE GROUND". A first version clamped the floor into the range of the
   drawn ground along the walls; measured consequence: 69 % of buildings raised at 渋谷, and models that the data
   really put deep in the ground were lifted out of it:
   - 八王子 (PLATEAU 2025): 41 buildings near the station have floors 11.3–12.1 m below the ground (2-storey houses
     with `bldg:measuredHeight` 18–24 m; checked in the batch table of data432.b3dm: roof heights are right, the ground
     height the dataset used is wrong). At true elevation they show 7–10 m above ground, as in reality; the old
     flat-world code (and the clamp) showed 2-storey houses 20 m tall.
   - 丸の内: towers with floors 2.0–3.4 m below street level (ramps / sunken gardens). Lifting them would raise every
     floor line of the photo texture above the street.
   - 御茶ノ水駅 side: a 94 × 72 m model with its floor 3.8 m under the lowest data (river bank).
3. THE MODEL MOVES ONLY WHERE THE DRAWN GROUND LEAVES THE ELEVATION DATA. Along the outline, x = drawn ground −
   max(elevation data, floor) (the second term is the real ground line of the wall). Rule (`seatShift`):
   (a) e = clamp(0, q25(x) − 0.10, q75(x) + 0.25): moved only if more than three quarters of the outline would be
   sunk by more than 0.10 m or stand more than 0.25 m above the ground, and then by the smallest amount;
   (b) street fronts (outline within 3 m of the outer edge of a street or footway): F = walking surface 0.5 m outside
   the wall (lattice + `world.kerbAt`) − real ground line; e is brought into [q75(F) − 0.15, q25(F) + 0.15] (one step
   either way) if a move of at most 0.5 m does it.
   Reason for (a) rather than a median or "nowhere sunk": the departures over 0.65 m are almost all road / rail beds
   (`world._bedOf` levels the ground 8 m beside every way and blends over 8 m more): 渋谷 17.0 % of outline samples,
   of which 0.7 % with no way within 16 m; 御茶ノ水 22.2 % / 0.5 %; 歌舞伎町 4.1 %; 多摩センター 20.0 % / 3.1 %.
   A bed on one side of a building is the street level there (the building really stands lower or higher behind a
   retaining wall), so the building keeps its true height and that side is covered or stands on a foundation wall;
   only when the ground is off nearly all around (のんべい横丁 beside the JR embankment: +3.3…+4.1 m; 新宿大ガード
   +4.2 m; 駿河台 above the 中央線 cutting: −4…−5 m) does the building go with it.
   Reason for (b): requirement 5. Measuring the lattice without the kerb left 17–36 % of sills more than 0.15 m above
   the pavement; with the kerb and a symmetric band 2–6 % (table in 3).
4. SOURCE MODELS THAT ARE DISPLACED. 宮益坂 35.660262,139.705352 (渋谷区 data468.b3dm, batch 19: office, 10 storeys,
   `measuredHeight` 31.1, model 36.7 m tall, ellipsoidal 85.24…121.94): the whole model floats 16 m above the ground in
   the source (neighbours' roofs 65.8–71.3 m). Rule (a) puts it on the ground (−16.1 m, roof then 69.1 m). A second
   one 3.3 m too high at 35.655816,139.69952. Floating models are rare: 3 of 2983 at 宮益坂 (> 2 m), 0 of 1901 at
   多摩センター, 0 of 4808 at 御茶ノ水 (> 1.5 m).
5. STAND-IN GROUND (elevation data missing / coarse under the outline, or the cell built from such data): the real
   ground line is unknown, so the floor goes on the lowest ground drawn along the walls, like the generated buildings
   (`how` 3). Re-seated when the cell is rebuilt on real data.
6. THE LATTICE WAS NOT CHANGED. Root cause of the big departures is the 8 m + 8 m bed on a 7.75 m lattice (see the note
   for the next agents in 5); narrowing it brings back tilted carriageways and platforms (the previous agent's numbers)
   and cannot be done from this task's files.
7. Collision stays 2D: PLATEAU buildings are flat-bottomed prisms (checked offline on 12 tiles: undersides above 1 m
   exist only as high overhangs), so the outline at the floor is the outline at the player's height on every side.
8. MAIN-THREAD BUDGET. Measured (warm): `_shift` 0.018–0.054 ms per building (largest 0.7–1.3 ms: 150 × 410 m models),
   a full write of the foundation walls of a tile ≤ 0.4 ms, a whole re-seat of the largest tile 3.4 ms (道玄坂, 237
   buildings) / 7.5 ms (世田谷, 556 buildings). Hence: arriving tiles are seated in slices before the swap, later
   re-seats in slices, and only ground replaced under buildings is followed in the same frame (the cell build that
   precedes it costs 3–16 ms itself).

## 3. Measured (final code, q=high, all buildings on final terrain, 0 errors in every run)

Requirement 1 — true floor − lowest elevation data along the outline (the datum check, before any correction), and
true floor − lowest drawn ground:

| place (radius) | n | vs data: median | p5 | p95 | min | max | vs drawn ground: median | p5 | p95 |
|---|---|---|---|---|---|---|---|---|---|
| 東京駅 (520 m) | 368 | −0.02 | −0.26 | +0.05 | −1.96 | +1.56 | −0.03 | −0.89 | +0.26 |
| 銀座 (320 m) | 545 | −0.03 | −0.08 | +0.01 | −1.23 | +0.12 | +0.05 | −0.25 | +0.45 |
| 歌舞伎町 (320 m) | 767 | +0.00 | −0.19 | +0.06 | −1.41 | +1.31 | −0.02 | −0.45 | +0.32 |
| 渋谷 (320 m) | 518 | +0.00 | −0.20 | +0.08 | −0.97 | +0.71 | −0.08 | −1.17 | +0.47 |
| 御茶ノ水 (320 m) | 511 | −0.03 | −1.04 | +0.17 | −3.82 | +1.33 | −0.02 | −1.24 | +2.94 |
| 世田谷 (320 m) | 1037 | +0.01 | −0.14 | +0.08 | −1.46 | +0.48 | +0.04 | −0.35 | +0.52 |
| 多摩センター (520 m) | 449 | −0.04 | −0.27 | +0.16 | −2.14 | +2.36 | +0.22 | −0.40 | +1.75 |
| 八王子 (320 m) | 760 | −0.01 | −0.95 | +0.16 | −12.08 | +0.53 | +0.05 | −0.72 | +0.48 |

Notes' figures (terrain-data.md, median / sd of base − DEM): 丸の内 −0.02 / 0.22, 銀座 −0.03 / 0.04, 渋谷駅 −0.02 /
0.05, 御茶ノ水 −0.01 / 0.72, 八王子 +0.03 / 0.09 — the medians agree within 0.04 m; the tails (八王子 −12 m) are the
deep-floor models the notes' samples did not contain.

Worst cases: 八王子 35.652674,139.338339 (−12.08), 35.652911,139.339827 (−11.97), 35.65273,139.338484 (−11.87);
御茶ノ水 35.698594,139.766517 (94 × 72 m, h 130: −3.82); 東京 35.678471,139.764842 (67 × 119 m, h 170: −1.96),
35.683548,139.764705 (−1.50); 多摩センター 35.621861,139.426401 (+2.36: 25 × 38 m on a slope, data 103.7…116.5),
35.621539,139.426582 (−2.14); 歌舞伎町 35.695458,139.701845 (72 × 89 m, h 134: −1.41); 世田谷 35.64644,139.652994
(−1.46); 渋谷 35.657721,139.698438 (−0.97); 銀座 35.670426,139.767827 (−1.23).

How the buildings stand (same runs):

| place | at true elevation | moved | moved > 0.25 m | > 0.5 m | > 1 m | > 2 m | largest moves (lat,lon: m) |
|---|---|---|---|---|---|---|---|
| 東京駅 | 53.3 % | 46.7 % | 5.7 % | 0.8 % | 2 | 0 | 35.677958,139.764658: +1.75 (3 × 3 m kiosk) |
| 銀座 | 44.2 % | 55.8 % | 10.6 % | 1.5 % | 0 | 0 | 35.670231,139.765445: −0.59 |
| 歌舞伎町 | 43.2 % | 56.8 % | 9.8 % | 2.3 % | 4 | 3 | 35.694067,139.700101: +4.16 (大ガード) |
| 渋谷 | 37.8 % | 62.2 % | 18.9 % | 8.5 % | 27 | 9 | 35.659877,139.701515: +4.08 (のんべい横丁) |
| 御茶ノ水 | 43.1 % | 56.9 % | 25.6 % | 14.7 % | 48 | 20 | 35.699624,139.76414: −5.01 (above the 中央線) |
| 世田谷 | 52.3 % | 47.7 % | 7.9 % | 1.9 % | 4 | 0 | 35.64776,139.653638: −1.42 |
| 多摩センター | 47.0 % | 53.0 % | 22.5 % | 9.4 % | 20 | 2 | 35.626308,139.420939: −3.73 |
| 八王子 | 50.8 % | 49.2 % | 13.4 % | 3.6 % | 1 | 0 | 35.655949,139.335254: +1.99 |

(median size of a move: 0.06–0.26 m. "Moved" counts every building that left its true elevation by more than 4 mm.)

Requirement 5 — street fronts on sloping streets (walking surface incl. kerb − real ground line of the wall, median
per building over its front; + = front sunk, − = sill above the pavement):

| street | fronts | p5 | median | p95 | sunk > 0.15 m | > 0.3 m | > 0.5 m | > 1 m | sill above > 0.15 m | > 0.3 m | > 0.5 m | > 1 m |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 道玄坂 | 403 | −0.17 | −0.01 | +0.29 | 8.2 % | 5.2 % | 3.5 % | 2.0 % | 6.0 % | 4.0 % | 3.7 % | 0.5 % |
| 宮益坂 | 160 | −0.15 | −0.01 | +0.20 | 8.1 % | 4.4 % | 3.1 % | 0.6 % | 3.1 % | 1.9 % | 1.9 % | 0.6 % |
| 九段坂 | 55 | −0.16 | −0.03 | +0.20 | 12.7 % | 3.6 % | 3.6 % | 3.6 % | 5.5 % | 3.6 % | 1.8 % | 0 |
| 神楽坂 | 415 | −0.15 | −0.01 | +0.17 | 5.3 % | 2.7 % | 1.9 % | 0 | 4.8 % | 2.4 % | 1.9 % | 0.2 % |
| 目白台 | 320 | −0.14 | +0.01 | +0.15 | 2.2 % | 0.9 % | 0.6 % | 0.3 % | 2.2 % | 0 | 0 | 0 |

For comparison, the same fronts with every model simply at its true elevation (道玄坂): sunk > 0.15 m 22.6 %, > 0.3 m
11.7 %, > 0.5 m 6.9 %; and with the first front rule (lattice without the kerb): sill above > 0.15 m 25.3 % (道玄坂),
20.0 % (宮益坂), 36.4 % (九段坂), 17.3 % (神楽坂), 18.8 % (目白台).
What remains off by more than a step: large buildings beside wide streets whose bed is metres off the elevation data
at the wall (道玄坂 35.656959,139.698482: +2.94; 35.658208,139.697142: +2.44; 九段坂 35.696645,139.749706: +2.58;
宮益坂 35.659138,139.704716: +2.08) — one-sided, left by design (rule 2.3); and 奥多摩 (LOD1 boxes on steep ground:
sunk > 0.5 m 10 %, above > 0.5 m 6.8 %).

Other places, same measure (fronts; sunk > 0.3 m / sill above > 0.3 m): 東京駅 142: 1.4 % / 0.7 %; 銀座 313: 0 / 0;
歌舞伎町 475: 1.7 % / 0.4 %; 渋谷 322: 4.7 % / 3.4 %; 御茶ノ水 267: 6.7 % / 3.7 %; 世田谷 628: 0.6 % / 0.3 %;
多摩センター 195: 2.6 % / 9.2 % (buildings on terraces above the streets, worst 35.623502,139.420375: −4.08 and
35.6221,139.423222: −3.60 — the bed of the street cuts the ground down to street level at their walls and they stand
on foundation walls there); 八王子 510: 0.4 % / 0.4 %.

## 4. Remaining

- Verification rounds on the final code: pictures at the 13 places, collision ramming on slopes, passability bot
  (baseline 0, 0, 0, 0, 3, 0, 0), boot matrix, elevation host down / slow / recovering, PLATEAU host failing, memory
  over 8 travels, budgets per preset. Results are appended in section 7 as they finish.
- README (PLATEAU and terrain paragraphs, roadmap item 3).

## 5. Notes for the next agents

- Height of a real building: `G.plateau.baseAt(x, z)` → world y of the model's floor (NaN where no real model stands);
  `G.plateau.wallNear(x, z, nx, nz, r)` → `.base` (the same) and `.top` (height of the model ABOVE ITS FLOOR, not above
  the ground). The floor can lie well below the ground (uphill side of a slope; models with deep bases, e.g. 八王子,
  丸の内): for anything fixed to a wall (signs, lamps, wires) use the ground beside the wall (`world.groundY`) as the
  lower limit and `base + top` as the upper.
- `G.plateau.seating()` tells how many shown buildings stand at their true elevation, were moved with the drawn
  ground, stand on stand-in ground (elevation data not there yet) or have no ground drawn under them yet.
- Buildings move: after a cell is rebuilt or better elevation data arrive, seats change (mostly by centimetres, up to
  metres when a stand-in is replaced). Anything that caches a wall height must be redone when `cell.plateauRev`
  changes (props already do) or re-read `baseAt` when its cell is rebuilt.
- Water: models on river banks and quays keep their true elevation; their floors reach below the bank (御茶ノ水
  −3.8 m). A water surface drawn at its real level may therefore meet walls that continue below it — that is the
  model, not an error.
- Road / rail beds remove retaining walls: within 16 m of a way the drawn ground is the level of the way, not of the
  lot (`world._bedOf`, BED_FLAT 8 m + BED_BLEND 8 m on a 7.75 m lattice). Buildings whose lot really lies more than
  about 1 m above or below the way are covered on that side or stand on a foundation wall there, and where the bed
  surrounds a building it moves with it (のんべい横丁 +4 m, 駿河台 −5 m). A root fix needs the lattice: a bed that
  ends at the building line (the map has the footprints) or lattice nodes pinned to the elevation data under real
  footprints, with a drawn retaining wall where the two levels meet. Not attempted here: it changes the ground that
  every other layer stands on.

## 6. Scratch tools (not in the repository)

`/tmp/claude-0/s/543019230490/scratchpad/tb/tools` (run with `NODE_USE_ENV_PROXY=1 NODE_PATH=$(npm root -g)`):
`prof.js <place> <out.json> [--q high] [--r 320]` (per building: drawn ground, elevation data, street distance and kerb
along the outline, true floor, seat) and `prof_all.sh <tag> place[:r] …`; `report.py` (tables of 3 from those files);
`tol.py`, `rules*.py`, `front.py`, `big.py` (offline comparison of seating rules on the same profiles); `bedcause.js`
(which ways' beds cause the departures); `floaters.js`, `outl.js`, `buried.py`, `bt.cjs` (outliers and their batch
tables); `closeup.js` (close-ups: `--kind skirt|sunkfront|floatfront|open`), `tour.js` / `tour_all.sh` (three pictures
per place), `views.js` (free camera); `t_slope.js` / `slope_all.sh` (ramming buildings on slopes from both sides);
`pass_all.sh` (passability bot at the seven baseline areas); `seatms.js`, `steps.js`, `steps2.js`, `micro*.js`
(main-thread cost of seating by kind), `stream.js`, `heap.js` (streaming load, collected heap; `ROOT=<checkout>` runs
them on another checkout, e.g. the baseline in `…/tb/base`). Outputs in `…/tb/out`, pictures in `…/tb/shots`.
Harness: `…/gate/tools/g.js` (real responses replayed from disk).

## 7. State of the closing checks (2026-12-24, second run; no code was changed in it)

Done:
- Pictures: contact sheets of the 13 places looked at twice (coordinator and agent); no floating building, no gap under a
  wall, foundation strips right at 神楽坂. Not looked at closely: 世田谷, most of the second ground views (g1).
- Ramming on slopes (68 of 70 rammings clean): 道玄坂 22 / 0, 目白台 16 / 0, 神楽坂 19 / 1, 御茶ノ水 19 / 1. 九段: none of
  53 candidates qualified as a test building. 神楽坂 #2 of round a was a test artefact (clean in the last round); 神楽坂 #5
  is a 1.0 m high model, and models under 2.2 m are not obstacles by design.

CLOSED by the release gate on 2026-12-25 (`../verify-b.md`): all four were checked on the final code and passed. They were:
- 御茶ノ水 #3 (a 19.3 m building opened where tracks cross it): the player gets 0.75 m into it. Walls do not block within
  0.8 m of such an opening (`OPEN_PAD`), so this looks like the tolerance of the opening; not confirmed.
- Street passability bot at the seven baseline areas (0, 0, 0, 0, 3, 0, 0).
- Boots at six places (iPhone emulation with the saver on and off, desktop) with 0 errors, and the load numbers.
- Elevation host down / slow / recovering with real buildings on; PLATEAU host failing; memory over several travels.

Wall photos (question of the owner, 12/24). Photo pixels per metre of wall, source → shown, phone defaults (preset mid,
saver on): 東京駅 station building 6.0 → 4.2; 銀座四丁目, building across the street 7.3 → 2.6; other photographed walls near the
player 6–7 → 1–1.4. With the saver off at 丸の内: 0–40 m 6.5 → 4.6, 40–100 m 6.4 → 2.9, 100–250 m 6.4 → 1.8. At 東京駅 the
source at full size looks hardly better from close by; at 銀座 it is much better (lettering and patterns readable). Showing
everything at source size costs 343 MB instead of 27 MB of textures at 銀座 and 109 instead of 15 MB at 東京駅, so only the
nearest faces can have it. It needs no more traffic: the full photo is downloaded anyway and reduced on the device.
Budgets: `js/plateau.js` lines 40–47 (the comment above them names only the source resolution as the cause).
