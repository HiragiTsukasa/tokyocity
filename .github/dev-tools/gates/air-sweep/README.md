# Air sweep: does anything hang in the air?

From this release on (2026-12-25, "roofs") this is part of every release gate. A phone-sized browser runs the game, travels to every point of a
list, waits until the place is complete and measures the drawn triangles within 150 m: surfaces with nothing under them that carries them
("plate"), walls that end above the ground, streets and tracks that run into closed buildings, ceilings too low over a track, holes in
the ground, steps, props in the air or in walls.

1. Copy this folder to a scratch folder (results go into `res/` beside the scripts, never into the repository).
2. The harness is `gate_tools/g.js` of these copies. Set `G_JS=<path of g.js>` if it is not at its old scratch place (look.js, ev.js, under.js, cost5.js name it in their first lines).
3. `./two.sh <snapshot> now`: two browsers side by side → `res/now.ndjson`, about 12 minutes, starts again where it stopped, ends with `res/now.done`. The snapshot is a copy of the
   checkout at an absolute path without `..`. `P=pts_bad.json` before it: only the 117 places that had something of item 5. (`run.sh` is the same with one browser.)
4. `gunzip -k baseline.ndjson.gz`, then `python3 -I cmp.py baseline.ndjson res/now.ndjson`: cases | places | sum, before and now, for every kind.
   Only the places both files have are compared. `python3 -I agg.py res/now.ndjson` alone writes `res/kinds.json`; `python3 -I lst.py res/kinds.json '<kind|kind>' 10` lists the worst places.
5. `python3 -I ridesum.py baseline.ndjson res/now.ndjson`: a train is moved along every track in the 438 places (ride.js, part of the sweep; 237,539 points): what it touches, on raised tracks (`up`)
   and on the ground, by gen (house of the map), cv0/cv1 (closed model), cv2 to cv4 (opened model), L (lining); posts in the gauge, on a road, on a platform.
6. No kind may get worse without a reason that is written down. Look at every new case: `look.js <points> <outdir> <names>` (from the track, the platform, the street, above).

More tools: `under.js` walks with the keys of the game along the streets under opened buildings (arrived, share of the way under it, largest step of the floor); a path that bends makes it miss
its goal (中野, with and without a change). `ev.js` runs a function at a place. `cost5.js` with `cost5p.js` and `cost5.sh`: time on the main thread, meshes and triangles at five stations, before and after in
turns; `prof5.js` the same as a profile by function (put another place before the one you want to see: the first is opened while the game starts). `meshsum.js` checksums of the meshes: the same picture or not.
`arr.sh` with `kinds.js` and `pts_arr.json`: what each model becomes when one arrives directly and from four sides; must be the same (compare by outline, not by number). `ceil1.js` with `pts_ceil.json`: is the ceiling
over tracks complete. `pts_low.json`: places where a track or street on the ground runs through or beside a closed model. `tot.py`: sums of a cost run. `pts40.json`: forty stations for `look.js`, verdicts in `dev-notes/roofs.md`.
The tools of `roofs/` that load the game's modules by themselves (`rig.mjs`) run again (2026-12-26, with the cell builder). They build a few cells around a point; whether the structure data is loaded there was not checked.
For a verdict use the sweep and the ride, which measure in the real game.

`pts438.json`: the 438 places where the audit of 2026-12-25 found something; `points_geo.json`: all 800 (650 stations, 150 other places):
use it when a change concerns more than roofs. `measure.js` counts posts, beams and lids of an opened model as parts of it.

How to read it: a "plate" is a piece with nothing that carries it within a few metres. The ends of a roof that stands on posts further in are
reported too. "deck, viaduct or bridge drawn by the game" is what is left over from roadmap item 5.

## Baseline: item 5, struct-roofs, end of its second run (query v=8, 2026-12-27), 438 places

Sum = m² for plates, m² for "blocked" by tracks, m of street for the other "blocked" and "low". The per-place data is `baseline.ndjson.gz` ("after", with the ride). "Before" is the state
at the start of struct-roofs measured with the same detector: `measure.js` was changed in this stage (what stands on a deck or a raised platform counts as carried, the landmark bridges are measured too, the height of streets and tracks is the real one),
so these numbers do not compare with the table of v6 below. Cars and people move: the "traffic" lines change from run to run.

| Kind: cases / places / sum | before | after |
|---|---|---|
| blocked: elevated road runs into a closed generated building | 3 / 2 / 161 | 3 / 2 / 161 |
| blocked: elevated road runs into a closed real building | 1 / 1 / 3 | 0 / 0 / 0 |
| blocked: elevated track runs into a closed generated building | 37 / 23 / 4,537 | 0 / 0 / 0 |
| blocked: elevated track runs into a closed real building | 73 / 60 / 1,811 | 4 / 4 / 52 |
| blocked: public street runs into a closed generated building | 9 / 9 / 156 | 5 / 5 / 32 |
| blocked: public street runs into a closed real building | 30 / 30 / 338 | 0 / 0 / 0 |
| blocked: service road runs into a closed generated building | 6 / 7 / 366 | 6 / 7 / 144 |
| blocked: service road runs into a closed generated building (covered way of the map) | 1 / 1 / 23 | 1 / 1 / 23 |
| blocked: service road runs into a closed real building | 135 / 107 / 2,484 | 127 / 103 / 2,280 |
| blocked: service road runs into a closed real building (covered way of the map) | 36 / 30 / 1,912 | 34 / 27 / 1,902 |
| blocked: track on the ground runs into a closed generated building | 11 / 13 / 2,693 | 0 / 0 / 0 |
| blocked: track on the ground runs into a closed real building | 17 / 20 / 181 | 1 / 2 / 32 |
| floating: generated building whose walls end above the ground | 33 / 33 / 1,501 | 22 / 21 / 942 |
| floating: real building whose walls end above the ground | 60 / 49 / 18,408 | 20 / 22 / 1,459 |
| hole: nothing drawn | 294 / 125 / 2,486 | 294 / 125 / 2,486 |
| low: underside of an opened model too low over a street | 3 / 3 / 30 | 3 / 3 / 18 |
| low: underside of an opened model too low over a track | 5 / 4 / 223 | 0 / 0 / 0 |
| plate: deck, viaduct or bridge drawn by the game — nobody carries it | 92 / 22 / 1,041 | 91 / 21 / 1,018 |
| plate: generated building — nobody carries it | 3 / 3 / 1,077 | 4 / 4 / 1,098 |
| plate: part of a real model a street passes through — nobody carries it | 6 / 7 / 188 | 4 / 5 / 97 |
| plate: part of a real model cut along a street or tracks — hardly carried | 2 / 2 / 187 | 1 / 1 / 74 |
| plate: part of a real model cut along a street or tracks — nobody carries it | 3 / 3 / 261 | 5 / 5 / 368 |
| plate: real model opened as a whole — hardly carried | 4 / 4 / 689 | 5 / 5 / 3,378 |
| plate: real model opened as a whole — nobody carries it | 10 / 14 / 720 | 11 / 15 / 651 |
| plate: underside of an uncut real model — nobody carries it | 4 / 4 / 698 | 4 / 4 / 857 |
| prop buried: wall | 11 / 7 / 1 | 11 / 7 / 1 |
| prop float: wall | 163 / 71 / 593 | 162 / 70 / 588 |
| prop in-building: lamp | 3 / 3 / 28 | 3 / 3 / 28 |
| prop in-building: pole | 51 / 45 / 449 | 44 / 41 / 377 |
| prop in-building: pylon | 6 / 6 / 62 | 5 / 5 / 48 |
| prop in-building: signal | 20 / 20 / 216 | 20 / 20 / 216 |
| prop in-building: tree | 99 / 36 / 886 | 99 / 36 / 886 |
| prop in-building: vending | 140 / 101 / 1,719 | 138 / 100 / 1,694 |
| prop through-roof: tree | 16 / 9 / 72 | 23 / 12 / 104 |
| step: drop of the ground without a drawn wall away from streets | 589 / 181 / 10,847 | 588 / 182 / 10,836 |
| step: drop of the ground without a drawn wall beside a street (< 3 m) | 511 / 171 / 11,238 | 511 / 171 / 11,238 |
| sunk: real building with its roof less than 1.7 m above the ground | 13 / 14 / 566 | 14 / 15 / 589 |
| sunk: real building with its roof under the ground | 7 / 4 / 945 | 7 / 4 / 945 |
| traffic car-in-building | 22 / 16 / 261 | 5 / 5 / 22 |
| traffic car-off | 56 / 29 / 408 | 55 / 27 / 437 |
| traffic ped-in-water | 16 / 15 / 0 | 22 / 16 / 0 |
| traffic ped-off | 66 / 50 / 236 | 58 / 46 / 229 |

## Baseline: the "roofs" release (query v=6, 2026-12-25), 438 places

Sum = m² for plates, m of street or track for "blocked" and "low". (Its per-place data is in the history of this folder.) Cars and people move: the
"traffic" lines change from run to run.

| Kind: cases / places / sum | before (v5) | now |
|---|---|---|
| blocked: elevated road runs into a closed generated building | 3 / 2 / 55 | 3 / 2 / 55 |
| blocked: elevated road runs into a closed real building | 3 / 3 / 40 | 3 / 3 / 40 |
| blocked: elevated track runs into a closed generated building | 51 / 28 / 4,778 | 49 / 25 / 4,504 |
| blocked: elevated track runs into a closed real building | 111 / 89 / 14,587 | 2 / 2 / 42 |
| blocked: public street runs into a closed generated building | 11 / 11 / 174 | 10 / 10 / 162 |
| blocked: public street runs into a closed real building | 31 / 29 / 286 | 27 / 27 / 226 |
| blocked: public street runs into a closed real building (covered way of the map) | 1 / 3 / 44 | 0 / 0 / 0 |
| blocked: service road runs into a closed generated building | 6 / 7 / 534 | 6 / 7 / 534 |
| blocked: service road runs into a closed generated building (covered way of the map) | 1 / 1 / 23 | 1 / 1 / 23 |
| blocked: service road runs into a closed real building | 146 / 116 / 3,367 | 141 / 115 / 3,255 |
| blocked: service road runs into a closed real building (covered way of the map) | 26 / 24 / 1,732 | 25 / 23 / 1,726 |
| blocked: track on the ground runs into a closed generated building | 21 / 23 / 3,082 | 15 / 18 / 2,963 |
| blocked: track on the ground runs into a closed real building | 33 / 33 / 4,014 | 15 / 15 / 142 |
| floating: generated building whose walls end above the ground | 36 / 36 / 1,630 | 35 / 35 / 1,615 |
| floating: real building whose walls end above the ground | 14 / 15 / 1,434 | 14 / 15 / 1,434 |
| gap: drawn ground and walking ground differ > 0.5 m | 7 / 6 / 29 | 7 / 6 / 29 |
| hole: nothing drawn | 77 / 36 / 218 | 76 / 36 / 214 |
| low: underside of an opened model too low over a street | 3 / 3 / 29 | 2 / 2 / 24 |
| low: underside of an opened model too low over a track | 87 / 81 / 7,512 | 1 / 1 / 16 |
| plate: deck, viaduct or bridge drawn by the game — hardly carried | 31 / 30 / 33,271 | 33 / 32 / 29,274 |
| plate: deck, viaduct or bridge drawn by the game — nobody carries it | 208 / 110 / 121,649 | 261 / 126 / 184,971 |
| plate: generated building — hardly carried | 1 / 1 / 1,061 | 1 / 1 / 1,061 |
| plate: generated building — nobody carries it | 6 / 7 / 2,032 | 9 / 10 / 2,815 |
| plate: part of a real model a street passes through — nobody carries it | 7 / 7 / 230 | 6 / 6 / 149 |
| plate: part of a real model cut along a street or tracks — hardly carried | 19 / 20 / 4,342 | 16 / 17 / 7,565 |
| plate: part of a real model cut along a street or tracks — nobody carries it | 47 / 54 / 10,289 | 37 / 41 / 5,624 |
| plate: real model opened as a whole — hardly carried | 31 / 28 / 19,466 | 5 / 5 / 2,272 |
| plate: real model opened as a whole — nobody carries it | 484 / 269 / 217,929 | 8 / 9 / 1,236 |
| plate: underside of an uncut real model — nobody carries it | 4 / 4 / 694 | 4 / 4 / 694 |
| prop float: wall | 10 / 10 / 44 | 2 / 3 / 6 |
| prop in-building: lamp | 3 / 3 / 28 | 3 / 3 / 28 |
| prop in-building: pole | 51 / 47 / 453 | 50 / 46 / 446 |
| prop in-building: pylon | 6 / 7 / 72 | 4 / 4 / 34 |
| prop in-building: signal | 22 / 19 / 236 | 21 / 18 / 229 |
| prop in-building: tree | 98 / 38 / 852 | 104 / 39 / 931 |
| prop in-building: vending | 144 / 106 / 1,739 | 143 / 105 / 1,724 |
| prop through-roof: tree | 18 / 11 / 83 | 18 / 10 / 81 |
| step: drop of the ground without a drawn wall away from streets | 149 / 64 / 7,069 | 150 / 65 / 7,062 |
| step: drop of the ground without a drawn wall beside a street (< 3 m) | 349 / 93 / 21,689 | 349 / 93 / 21,646 |
| sunk: generated building with its roof less than 1.7 m above the ground | 1 / 1 / 47 | 1 / 1 / 47 |
| sunk: real building with its roof less than 1.7 m above the ground | 9 / 9 / 320 | 9 / 9 / 320 |
| sunk: real building with its roof under the ground | 6 / 3 / 916 | 6 / 3 / 916 |
| traffic car-in-building | 25 / 15 / 397 | 19 / 13 / 253 |
| traffic car-off | 71 / 27 / 596 | 61 / 25 / 513 |
| traffic ped-in-water | 34 / 23 / 0 | 26 / 19 / 0 |
| traffic ped-off | 2 / 2 / 7 | 2 / 1 / 11 |
