# Air sweep: does anything hang in the air?

From this release on (2026-12-25, "roofs") this is part of every release gate. A phone-sized browser runs the game, travels to every point of a
list, waits until the place is complete and measures the drawn triangles within 150 m: surfaces with nothing under them that carries them
("plate"), walls that end above the ground, streets and tracks that run into closed buildings, ceilings too low over a track, holes in
the ground, steps, props in the air or in walls.

1. Copy this folder to a scratch folder (results go into `res/` beside the scripts, never into the repository).
2. The harness is `gate_tools/g.js` of these copies. Set `G_JS=<path of g.js>` if it is not at its old scratch place.
3. `./run.sh <checkout> pts438.json res/now.ndjson` (absolute path of the checkout without `..`; about 25 minutes; starts again where it stopped;
   the log `res/now.ndjson.log` ends with `END`).
4. `gunzip -k baseline.ndjson.gz`, then `python3 -I cmp.py baseline.ndjson res/now.ndjson`: cases | places | sum, before and now, for every kind.
   Only the places both files have are compared. `python3 -I agg.py res/now.ndjson` alone writes `res/kinds.json` with the worst places of each kind.
5. No kind may get worse without a reason that is written down. Look at every new case: `mktargets.py`, `shot.js`, `sheet.py`.

`pts438.json`: the 438 places where the audit of 2026-12-25 found something; `points_geo.json`: all 800 (650 stations, 150 other places):
use it when a change concerns more than roofs. `measure.js` counts posts, beams and lids of an opened model as parts of it.

How to read it: a "plate" is a piece with nothing that carries it within a few metres. The ends of a roof that stands on posts further in are
reported too. "deck, viaduct or bridge drawn by the game" is roadmap item 5 (the game draws no piers of its own for many of them yet).

## Baseline: the "roofs" release (query v=6, 2026-12-25), 438 places

Sum = m² for plates, m of street or track for "blocked" and "low". The per-place data is `baseline.ndjson.gz`. Cars and people move: the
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
