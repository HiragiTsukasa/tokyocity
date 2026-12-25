# terrain-dependents — progress log (roadmap items 3-5, everything that stands or moves on the ground)

Status: DONE on branch `claude/dazzling-albattani-mkq9ta`, started from 7f1f767 (work branch only, never main; the release gate is the
coordinator's). Commits: 34eb136 props, debfe75 cars / walkers / trains / arrivals, 473ca9e, ba97e30, 3b5ae94, d380b06 ("sides of
bridge decks that go on …"), and the one that adds "Who comes and goes, and the haze" below.

Files of this step: js/props.js, js/traffic.js, js/trainride.js, js/ui.js (arrival spots), js/minimap.js if needed, small
hooks in js/world.js / js/meshers.js. README where it speaks about props, vehicles and trains. Outside that list, because the arrival and
the floor needed it: js/player.js (`teleport` with a height, `_ground`), js/save.js (`low`), js/main.js (restore), js/tileworker.js
(underground platforms), js/sky.js (the haze). js/trainride.js and js/minimap.js: no change needed.

## State

| part | state |
|---|---|
| 1. Baseline copy, measuring tools, "before" numbers | done |
| 2. js/props.js | done (see below) |
| 3. js/traffic.js: cars, pedestrians, trains | done (see below) |
| 4. js/ui.js: arrival spots, restore | done (see below) |
| 5. Pictures at all places, boot matrix, timings (alone, not in parallel), README | done (see "Last round") |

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

## Last round (after debfe75)

Bugs found by the closing checks and fixed
- **Own bug since debfe75: nothing braked for the player.** js/traffic.js read `player.pos.y`, which does not exist (the height of the feet is
  `player.groundY`). 道玄坂, `t_stop.js`: 4 of 15 cars stopped and no train braked; now 10 of 10 cars stop 2.6 m short, 4 of 4 trains 5.0 m.
- **Invisible walls on bridges (from the water step).** `world._keep` lets nobody nearer than 0.3 m to the side of a deck, also where the next
  deck goes on without a railing (two carriageways, footway beside the street): 聖橋 could not be crossed in the middle at any of 12 tries.
  `world._goesOn`: floor 1, 15 and 32 cm beyond that side makes it no edge. Open deck sides that can be crossed at walking pace (`sides.js`,
  9 places): 304 → 1,011 of 1,012. Real edges as before: `xpass` over 110 map tiles 239 → 236 of 14,562 crossings blocked, the same 11 steps
  (the 14,812 in terrain-water.md and in the README until now counted the blocked and the stepped ones twice; the share, 98.4 %, is the same);
  `roam` 800 walks at 5 bridges: 0 into water, 0 trapped, one step of 0.88 m (聖橋, below).
- Walkers and the player stood 13 – 15 cm above footways of bridges (`kerbAt` took the pavement of the street below, a platform below a bridge
  counted on it); a walker on a pavement goes up onto a footway deck that covers it (`_floor(…, more)`): 御茶ノ水 worst 0.60 → 0.24 m.
- A stored position between the rails (御茶ノ水) is moved to the nearest street, the tracks are fenced in now (js/main.js).
- Walkers turn round before a drop of more than 0.6 m (they look half a metre ahead); cars fade out before their front leaves the last way;
  no wires where they would hang less than about 3 m above ground or bridge (多摩センター had 15 below 2.5 m, one below the ground).
- Walkers are written into the instance matrices without garbage: allocations per traffic step 54 → 25 KB (道玄坂), 51 → 31 KB (日本橋); the
  matrices are bit-identical to those of the former code (300 frames).

Final tables (q = high, desktop, PLATEAU off, 60 s each; share more than 5 cm off the drawn surface, before → after)

| place | cars | walkers | | place | cars | walkers |
|---|---|---|---|---|---|---|
| dogenzaka | 6.55 → 0.32 % | 9.71 → 0.32 % | | nihonbashi | 2.41 → 1.66 | 2.55 → 1.12 |
| kudan | 5.99 → 0.05 | 3.86 → 0.32 | | ichigaya | 7.71 → 0.23 | 7.02 → 0.97 |
| kagurazaka | 5.61 → 0.17 | 3.90 → 0.00 | | sumida | 1.37 → 1.03 | 6.07 → 0.32 |
| mejirodai | 0.52 → 0.02 | 7.49 → 0.12 | | tokyo | 0.95 → 0.02 | 0.71 → 0.88 |
| tamacenter | 6.78 → 1.36 | 3.41 → 0.29 | | nakameguro | – → 5.02 | – → 0.61 |
| takaosanguchi | 11.97 → 2.95 | 12.59 → 2.24 | | chidori | – → 1.51 | – → 0.01 |
| okutamaeki | 16.78 → 1.43 | 13.88 → 0.00 | | ochanomizu | – → 0.10 | – → 0.72 |

The traffic is random, so a second run gives other shares (dogenzaka before 6.86 / 7.46, nakameguro after 1.59 and 5.02: more or fewer cars on the
tilted 山手通り). Largest change from one frame to the next: pitch and roll 1.38° (before 9.2), height 0.13 m for cars, 0.20 m for walkers (kerbs,
steps); cars in water 0 (before: 621 samples at 日本橋 in one run and none in another, 14 at 隅田川). Trains (9 places): 0 – 5.1 % more than 5 cm off the rail (before 47.6 – 65.6), pitch step
≤ 0.29°, height step ≤ 0.05 m (before 2.98). Props: 21,672 in 207 cells at 8 places, 100 % within 3 cm of `world.groundY`.
`update()` alone, 28 cars + 36 walkers, median ms before → after (two runs each): dogenzaka 0.08 / 0.115 → 0.07 / 0.07, okutamaeki 0.07 / 0.085 → 0.115 / 0.12,
nihonbashi 0.105 / 0.08 → 0.10 / 0.11, tamacenter 0.095 / 0.09 → 0.14 / 0.19; props ≤ 0.005 in both.
12 station arrivals (phone, mid): foot error 0, slope ≤ 0.06, dry, unblocked, 11 – 16 of 16 directions open, camera boom full. 8 free points of the map
and 13 restore cases (below / on a bridge, moat, river, tracks, mountainside): all on the surface.
Boot matrix on the final code, PLATEAU off: 36 boots (desktop and iPhone emulation × low, mid, high × tokyo, dogenzaka, tamacenter, okutamaeki, nihonbashi,
ochanomizu): 0 console or page errors, 0 warnings. PLATEAU on: 24 boots (the same without tamacenter and ochanomizu): 0 errors, 0 warnings; the models were
there in each (all 24 pairs draw 27 – 253 % more triangles than with PLATEAU off).
Cost of `_goesOn` for the player (two runs each): `world.collide` 2.0 – 2.8 → 2.1 – 4.9 µs, `player.update` 8 – 12 → 11 – 18 µs per frame; the same places are blocked.

Known defects of the drawn world, in addition to those above (all for roadmap item 5 unless noted)
- 中目黒 (-6369, 4305 … 4320): decks of 東横線 / 日比谷線 0.1 – 0.9 m above a side street, cars pass through; 道玄坂上 (-6458, 2822): the ramp 渋谷出口 comes down
  across a lane of 国道246; 渋谷 (-5985, 2666): a footbridge ends 0.5 m above the street.
- 目白台, park (-4035, -3576): the path reaches a footbridge about 1 m below its deck, walkers step up there within a few frames.
- 聖橋, south end (-148, -2107): the street's deck dips to 14.5 m (it ends in the slope of the bank), the footway beside it stays 0.9 m higher.
- Running at a low frame rate one can step off a deck side by 0.8 – 1.6 m at 3 of 1,862 sides (多摩中央公園通り (-31178, 6624), (-30784, 6394), 浅草通り
  (2807, -2973)), never into water; the same before this step.
- The height walked on and the drawn pavement differ by the kerb (0.15 m) at 4 – 12 % of the points on pavements, mostly at junctions; the same before.
- 新宿: a few underground platforms are still drawn on the ground.

## Who comes and goes, and the haze (after d380b06)

The last open sentence of the task: "nothing may pop in mid-air". Measured on d380b06 (`pops.js`, `stroll.js`: a ray from the camera to the car or walker
against everything drawn): standing still 51 of 1,809 comings and goings were in plain sight, walking down a street 501 of 11,570.

- js/world.js `hides(ax, ay, az, bx, by, bz)`: does the ground or a building of the map stand between two points (a sample every 2.5 m)?
- js/traffic.js `_seen` / `_seenCar`: in the picture or within 4 m of it, this side of the haze, not hidden. Cars and walkers begin and end only where it is
  false: out of range, above the limit after a change of quality, stuck, lost in a dead end — all of them wait until nobody looks. At most two
  places per kind are looked at in one frame.
- A pavement in sight would then stay empty when the player walks on (first try: 0.1 walkers seen on 靖国通り instead of 1.4). So walkers also come out of
  houses (`_door`: a wall within 9 m on level ground, he starts 1.4 m behind it and 0.7 m from the walls beside him, 30 m or more from the player). Half of
  them are looked for where the player is looking (`_wish`), those behind him are given up from 100 m on, the others from 150 m (180 m before).
- Every other car begins out of sight, straight on some seconds before a place in sight (`_into`); all begin within 220 m of the player (`CAR_R`, 300 m before)
  and are given up 70 m farther on, so the same number of cars is where it can be seen.
- `reset()` refreshes the camera's matrix first: the camera has been put in its new place by then, but no picture has been drawn from there.
- Cars keep away from ways that lead nowhere (`_deadEnd`); one that has got into one stops before the end and goes when nobody sees it.
- `reset()` fills the street at once, while the screen is still dark (2 – 16 ms, the first time 18 – 96 ms), not during the first five seconds.
- Trains: where the track ends in the open they stop 3 m before it, wait 18 – 40 s and go back (`_turnBack`); a way that is let go under a train far away
  is cut off, the rest of the train goes on (`_cut`); no two trains towards each other on one track (`_route`, `_meets`).
- js/sky.js (outside my list): the haze of all materials now ends in the colour of the clear sky in that direction and goes by the true distance. Before, one
  fixed colour by the depth of the picture: mountains and towers at the end of the haze stood as pale shapes against the blue sky and came and went at once
  with their cell, and on wide screens the edge of the loaded world showed at the sides. Done in `THREE.ShaderChunk.fog_*`, so it holds for every
  material; the sky itself draws with the same function. Clouds are not in it: a hazy hill before a cloud still shows faintly.

Measured
| | before (d380b06) | after |
|---|---|---|
| standing, 6 directions × 40 s, q = high (`pops.js`): comings and goings in sight | 51 of 1,809 (12 places) | 0 of 3,331 (14 places) |
| of those present in sight | 8.2 % | 14.7 % |
| walking 500 m × 4 at 9 places, phone, q = mid (`stroll.js`): comings and goings in sight | 573 of 11,718 | 3 of 14,166 |
| cars / walkers seen while walking (mean; 18 cars and 22 walkers in both) | 1.22 / 1.94 | 2.33 / 4.13 |
| share of the walk without a car / a walker in sight | 42 / 27 % | 28 / 12 % |
| running (4.2 m/s) 1,000 m × 4 at 4 places: comings and goings in sight; cars / walkers seen | 400 of 5,990; 1.52 / 1.48 | 1 of 9,632; 2.63 / 2.75 |
| real models on (stage before the last), standing, 10 places | – | 2 of 1,608, 5 and 13 pixels high |
| share of the picture that comes and goes with a cell behind the haze (`haze.js`): takaosanguchi / okutamaeki | 0.203 / 0.819 % | 0.004 / 0.020 % |
| `traffic.update()` p50 / p95, q = high (ms): kudan | 0.085 / 0.14 | 0.115 / 0.15 |
| okutamaeki | 0.10 / 0.155 | 0.135 / 0.175 |
| dogenzaka | 0.08 / 0.165 | 0.095 / 0.12 |
| nihonbashi | 0.11 / 0.18 | 0.115 / 0.18 |
| garbage per step (KB): dogenzaka / nihonbashi | 25 / 31 | 21 / 34 |

(What is left was looked at where it could be repeated: the man was 0.2 – 0.5 m behind the wall that he came out of, or the camera of the test stood inside a wall.)
Contact with the ground repeated on this version (11 places, 60 s): cars 0.02 – 4.33 % more than 5 cm off (takaosanguchi: the railway bridge drawn just above the
street, below; the next is nakameguro with 2.98), walkers 0.00 – 1.50 %, tilt per frame ≤ 1.38°; trains (9 places) 0 – 2.82 %, pitch step ≤ 0.29°. Braking for the player: 43 of 43
cars (道玄坂, 九段坂), 4 of 4 trains (道玄坂). Rebuild under traffic: 道玄坂 28 of 28 cars, 36 of 36 walkers, 1 of 1 train went on; 日本橋 27 of 27, 36 of 36.

## Walkers at the low ends of bridges (last change of this stage, taken over by the coordinator)

Seen in the last test: walkers sank at the ends of footbridges, or walked through the fence there, where the stairs are not built yet (roadmap item 5).
- js/traffic.js `_floor` also keeps the underside of the lowest bridge above the floor it found (`_roof`). With less than 1.7 m of room (`HEAD`) nobody starts
  there, nobody walks on (`_turn`), and `_pickNext` does not choose a way that leads within half a metre into the low end of a bridge or up or down a wall
  (`_shut`). The test for the end of a way also works at the very end of a piece now (before, only inside it).
- Measured (copy td/stage8 against the version before): contact with the ground at 11 places, walkers 0.00 – 1.75 % more than 5 cm off, cars 0.03 – 4.01 % (高尾山口,
  the known railway bridge just above the street); 市ケ谷 turns at walls and drops 6 → 3 in 120 s; `update()` p50 0.07 – 0.13 ms, `reset()` 3 – 46 ms, both as before;
  comings and goings in sight while walking 500 m × 4 at 道玄坂, 多摩センター and 高尾山口: 1 of 3,491.
- Seen on the way, not followed up: at 多摩センター (-30897, 6173) unseen guards beside a track close a footway; 76 ways beside tracks are closed for the player
  altogether (the known list in `terrain-water.md` section 7).

## Scratch tools (…/scratchpad/td, not in the repo)

`base/` frozen copy of 7f1f767 (`ROOT=…/td/base`), `stage/` newest version under test, `tools/`: lib.js, t_props.js (foot test),
t_rebuild.js (props) and t_retraffic.js (traffic) while cells are built again, t_traffic.js (`--where N` groups what is off by place),
run_where.sh / run_trains.sh + cmp.py (tables), t_arrive.js, look.js (contact sheets), viewat.js (pictures from given positions),
probe.js + `probes/*.js`; `out/*_before.txt`, `out/where_t4.txt`, `out/trains_after2.txt`.
Later: `t_stop.js` (do vehicles stop for the player), `t_restore.js` / `t_restore2.js` (stored positions), `t_write.js` (walker matrices old / new), `t_alloc.js`,
`asplayer.js` (ordinary third-person pictures), `run_matrix.sh` + `t_matrix.js` + `mxsum.py`, `xpass_td.sh` + `xpsum.py`, `roam_td.sh` (tests of the water step for a given
copy), `run_probe.sh` (one probe, several copies, several places), `rim.js` (wide pictures towards the edge of the loaded world), `doorpics.js` (walkers coming out
of houses), probes `pops.js` (standing), `stroll.js` (walking), `lively.js` (how many are in sight), `haze.js`, `fill.js` (cost of reset and update), `turnback.js`
(trains at the ends of the track), `doorwhy.js`, `sight.js`, `sides.js` (open deck sides), `drive.js` (the player along given lines), `kerbarea.js`, `wires.js`, `why.js`. ROOT must be an absolute path without `..`.
Run few of them at once: on 24 December the machine ran out of memory with several in parallel and killed a browser.
