# terrain-dependents — progress log (roadmap items 3-5, everything that stands or moves on the ground)

Status: IN PROGRESS on branch `claude/dazzling-albattani-mkq9ta`, started from 7f1f767 (work branch only, never main).

Files of this step: js/props.js, js/traffic.js, js/trainride.js, js/ui.js (arrival spots), js/minimap.js if needed, small
hooks in js/world.js / js/meshers.js. README where it speaks about props, vehicles and trains.

## State

| part | state |
|---|---|
| 1. Baseline copy, measuring tools, "before" numbers | done |
| 2. js/props.js | done (see below) |
| 3. js/traffic.js: cars, pedestrians, trains | done (see below) |
| 4. js/ui.js: arrival spots | done (see below); after-run of the 12 stations open |
| 5. Pictures at all places, boot matrix, timings (alone, not in parallel), README | open |

## Findings before the work (reading of 7f1f767)

- js/props.js lifted EVERY vertex by the ground under it (`MB.v`, `LIFT`), templates by the ground under their foot: wires followed
  the ground instead of hanging between pole tops, poles leaned, props on pavements stood on the ground under the kerb (15 cm too
  low), shop signs used heights above the ground under the sign, not the floor of the building.
- js/traffic.js: heading + pitch only, no roll; pitch from ±1.4 m differences, eased; pedestrians' height sampled every 4th
  frame and eased (lag up to 8 cm on slopes); trains stand on the ground under the track, not on the drawn track level
  (`cell.tracks`), both bogies clamped to one segment.
- js/trainride.js draws a procedural 2D scene and samples nothing of the world: no change needed.

## Hooks added to other modules

- js/world.js `_finishBuild`: a rebuilt cell is announced to the disposed callbacks as `old.next = cell`, so that what stands in
  the old one can move over instead of vanishing until it is made again. `world.shoreDist(x, z, reach)`: distance to the nearest
  real shore. Roads carry `rd.line` (the drawn level of a track: `{pts, y, s, air, paved}`) and `rd.deckLine` (the drawn level of
  an elevated carriageway).
- js/meshers.js `buildDeck`: writes `rd.deckLine`; exports `ROAD_Y`, `Y_PATH`, `Y_RAIL`, `Y_FLUSH` (the heights of the drawn layers).
- js/player.js `teleport(x, z, heading, y)`: y = height of the feet, decides between a bridge and the way below it.
- js/save.js keeps `low` (the player stood below a bridge), js/main.js restores with it and refuses places in water.
- js/tileworker.js: platforms of underground stations that the map draws without a layer are dropped (a platform along a track in a
  tunnel with no surface track beside it). They lay as grey slabs 12 - 15 cm high across 外堀通り (市ケ谷), 丸の内, 鍛冶橋通り, 新宿.

## js/props.js: how it works now

- Every prop has ONE foot: `_foot(x, z, ref)` = `world.groundY` (ground + kerb) or, on a bridge, the height of the deck. All its
  heights count from there (`stand()` / `stood()`), vertical things stay vertical, bases reach 0.1 – 0.7 m into the ground.
- Rails and hedges are cut where the ground bends (`footBends`) and drawn as sloped bars; wires hang between the real pole tops;
  a service drop ends at the real wall; wall signs count from the floor of the building they hang on.
- Crosswalks and stop lines are laid on the ground along its lattice (`world.drape`), on a street bridge in pieces of 0.55 m
  (`_bridgeY`: only the carriageway of a street bridge counts, not a path deck that touches it). Nothing is painted or put up
  over open water beside a bridge that is narrower than its street.
- `firm()`: no foot on a brink (cutting, retaining wall, shore), inside a railway opening, or on ground steeper than its kind allows.
- The record of a cell keeps where each prop stands (`rec.items`, `rec.wires`, `rec.paint`). When the ground of a cell or of its
  neighbour changes, `_reseat` moves the vertices by the difference and `_repaint` lays the paint again; only then is the cell
  queued for a full regeneration. Nothing disappears in between.

Measured (q = high, desktop, about 26 cells per place; props within 3 cm of `world.groundY`, before → after): okutamaeki 100 → 100 %
(2,660 props) · takaosanguchi 100 → 100 % · dogenzaka 62.4 → 100 % · kudan 69.6 → 100 % · kagurazaka 66.6 → 100 % · tamacenter
65.6 → 100 % · chidori 75.3 → 100 % · nihonbashi 53.5 → 100 %. Ground of a cell exchanged while its props stand (elevation host
down and back): dogenzaka 14 of 14 cells kept their props, nihonbashi 12 of 12, foot error at that moment 0, no orphans, errors 0.
Generation per cell 3.4 – 4.4 ms (before 3.3 – 4.5), longest single step 1.4 ms, idle `update()` about 1 µs, triangles unchanged.

Known defects of this part
- Crosswalk paint at the very ends of three low bridges is off by up to 0.17 m (nakameguro (-5982, 4156): 24 of 3,940 triangles;
  nihonbashi (128, -564): 19 of 8,799; kagurazaka (-1993, -2401), where the 飯田橋 junction lies over the moat: 8 of 5,286).
- A crosswalk that is crossed by a path deck lies partly under that deck (dogenzaka (-6010, 2633)).

## js/traffic.js: how it works now

- Cars: the four wheels ask for the drawn road under them (`_axle`, `_floor`): the lattice of the cell (a street keeps to it where a
  railway has been cut below or raised above), on a bridge the higher of deck and dry ground. Height, pitch and roll come from the
  wheels, tilt changes by at most 1.4 degrees per step, a step in the road is taken within a tenth of a second (`res`).
- Walkers: floor of the way + kerb / way surface (`_pedLayer`), no smoothing lag. A way that leads up or down a wall (> 0.6 m) or
  through a railway bed is refused: the walker turns round (`_turn`).
- Trains run on `rd.line` (the drawn level) bogie by bogie; the ways under a train are a chain (`cSeg …`), joints where the rails do not
  meet (height or plan) are evened over 8 - 25 m; the way ahead is chosen 30 m early. The shader hides what is beyond the end of the track.
- `_pickNext` passes on only to ways at the same level (1.2 m; tracks 4 m).
- Nobody drives on back streets that the ground tilts sideways by more than 35 % (`_banked`).
- A cell built again: everybody goes on along the same way (`_moveOver`, matched by the index of the road in the cell).

Measured (60 s, q = high; share of wheel contacts / footsteps more than 5 cm off the drawn surface, before → after)

| place | cars | walkers |
|---|---|---|
| dogenzaka | 6.55 → 0.36 % | 9.71 → 0.14 % |
| kudan | 5.99 → 0.04 | 3.86 → 0.32 |
| kagurazaka | 5.61 → 0.27 | 3.90 → 0.00 |
| mejirodai | 0.52 → 0.02 | 7.49 → 0.08 |
| tamacenter | 6.78 → 1.30 | 3.41 → 1.58 |
| takaosanguchi | 11.97 → 2.66 | 12.59 → 2.37 |
| okutamaeki | 16.78 → 1.58 | 13.88 → 0.00 |
| nihonbashi | 2.41 → 1.43 | 2.55 → 0.82 |
| ichigaya | 7.71 → 0.26 | 7.02 → 2.96 (one walker stuck at a step, fixed since) |
| sumida | 1.37 → 0.84 | 6.07 → 0.62 |
| tokyo | 0.95 → 0.02 | 0.71 → 0.36 |

Trains (rail top): okutamaeki 65.1 → 0.1 %, takaosanguchi 51.8 → 0, mejiro 65.6 → 0.7, nippori 51.8 → 0.1, sumida 54.8 → 0.1, ichigayaeki
52.0 → 0.2, ochanomizu 61.2 → 2.7, tamacenter 51.3 → 3.1, dogenzaka 47.6 → 5.0 (the rest: steps in the drawn track itself).
Pitch step per frame at most 0.3 degrees (before up to 38.9), height step 5 cm (before 2.98 m).
Rebuild of all cells under traffic: dogenzaka 27/27 cars, 36/36 walkers, 3/3 trains went on; nihonbashi 26/26, 35/35; okutamaeki 18/18,
22/22, 1/1; ochanomizu 10/10, 12/12, 2/2; nothing left that points to a cell that is gone.

What is left belongs to the drawn world, not to the traffic (known defects)
- Railway bridges and footbridges that are drawn 0 - 0.6 m above the street below them (roadmap item 5): 高尾山口 (-44984, 5345), 多摩センター
  東通り (-30921, 6148), 浅草 江戸通り (2923, -3497), 渋谷 国道246 (-6010, 2638), 奥多摩 (-60697, -14062). Cars pass through them.
- Carriageways above underpass ramps are drawn tilted by up to 84 % (山手通り 中目黒), 66 % (昭和通り), 128 % (多摩モノレール通り); cars lean at most 31 degrees.
- Steps in the drawn tracks at joints: 御茶ノ水 (564, -2042) 0.98 m, 渋谷 (-5925, 1954) 0.84, (-5945, 2425) 0.68; no track drawn at (-5878, 2603).
- Step of 0.7 m across the pavement at the north end of 市ケ谷橋 (-2844, -1160).
- The railing of a joining motorway ramp stands in the lane of the other one (首都高 at 渋谷入口, 江戸橋); roadmap item 5.

## js/ui.js: arrival spots

- `_footing(x, z, low)`: what speaks against a place, in metres of detour: slope over 6 %, less than 4 m from a shore, a bridge right
  above, relief around (two rings). `_streetSpot` and `_pointSpot` choose by distance + footing, `placePlayerNear` turns the player so
  that no bank or bridge is behind the camera.
- 16 difficult arrivals (scratch out/arr_before2, arr_after2): 奥多摩 mountainside slope 0.82 → 0.25, 高尾 view 3 → 60 m, 桜田濠 slope 0.51 at 1.4 m
  from the water → 0.09 on top of the bank; the other 13 as good as before.

## Scratch tools (…/scratchpad/td, not in the repo)

`base/` frozen copy of 7f1f767 (`ROOT=…/td/base`), `stage/` newest version under test, `tools/`: lib.js, t_props.js (foot test),
t_rebuild.js (props) and t_retraffic.js (traffic) while cells are built again, t_traffic.js (`--where N` groups what is off by place),
run_where.sh / run_trains.sh + cmp.py (tables), t_arrive.js, look.js (contact sheets), viewat.js (pictures from given positions),
probe.js + `probes/*.js`; `out/*_before.txt`, `out/where_t4.txt`, `out/trains_after2.txt`.
