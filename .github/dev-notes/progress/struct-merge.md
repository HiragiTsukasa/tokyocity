# struct-merge: cell worker and measured heights together; the interface for new builders

State: `wt-cell-worker` 57ec4d5 (all of it, with the roofs release of main, 1f52d84, that it contains) and struct-heights are one code on the shared branch, `?v=7`.
Checked against the code, not only against the older notes. More on the worker: `cell-worker.md` sections 1 to 5; on the data: `../structures-data.md` sections 2 to 8; on roofs: `../roofs.md`.
Where this file and those two differ, this one is right.

## A. What runs where

| thread | modules | in, out |
|---|---|---|
| tile worker (classic) | `tileworker.js`, by `importScripts` `structdata, structlevels, structshapes, walldata, stationdata, waysplit` | map tile + one structure file → `data` (typed arrays) + `struct` (everything unpacked) → cell worker. Waits at most 2.5 s for the structure file (`KNOW_WAIT`), then builds by the map alone |
| cell worker (module) | `cellworker.js` → `cellbuilder.js`, `cellmesh.js`, `water.js`, `tracks.js`, `beds.js`, `streets.js`, `drape.js`, `opening.js`, `levels.js`, the five readers | tiles, elevation → one packed record per cell |
| main thread | `world.js` (questions, collision), `meshers.js` (materials, wraps meshes), `plateau.js` with `deckcut.js` (rooms cut into real models), props, traffic | the record |
| helper worker (module) | `helperworker.js`: `openings.js` (what a real model over ways is: `survey`; what stands under it: `posts`) with `roofs.js`, `cutout.js`; `signs.js`, textures | questions of the main thread |

No worker available: the same code runs on the main thread. So in every builder: no three.js, DOM, window, clock or `Math.random()`; a loop over 3 ms is a generator that yields on `due()` (js/step.js).

New module: import it in js/cellbuilder.js or js/cellmesh.js **and** name it in js/cellworker.js (all is fetched at once then); a script for the tile worker goes into the `importScripts` of js/tileworker.js **and**
as an import into js/cellbuilder.js (or `_startHere`), for the case without workers. js/wallground.js is imported nowhere yet: struct-walls adds it (cellbuilder + cellworker). One query everywhere.

## B. A step of the builder

`CellBuilder._buildGen(cell, tile)`: `_heights` → `_surface` (`cell.lat`) → `_openWater` → `_decks` → `_levels` → `_tracks` → `cell.over = _overhang` → `buildCellMeshes(cell)` → `_collision(cell)`.
A new step: `yield* myStep(this, cell, tile)`. It has

- `this.struct.tile(cell.tx, cell.ty)` → `{ levels, shapes, walls, stations }`, each may be null; the whole is null where nothing is known **or the file came too late**: build as without data. `near(x, z, r)`: all tiles there.
  (js/cellmesh.js does not know the builder: put what a writer needs on the cell in a step before; what is not named in `KEEP` does not travel.)
- `cell.lat.heightAt(x, z)`: the ground as drawn. After `_surface` it is fixed: whoever changes the ground does it in `_surface` (js/streets.js `adjust`, js/beds.js) or opens it with the mask (`cell.opening`, `cell.beds.cut`)
- `cell.demY(x, z)`: elevation, also outside the cell; `cell.tw`: water and decks (`known(di)`: measured profile of deck di; `lifted(di, s)`: height where it is off the ground, else NaN; `clearance(di)`)
- profiles: `rd.pr` on every road whose height is measured, else null: `{ s, y, kind, open, tails }`, height `profileY(rd.pr, rd.s0 + s)`, s = metres along the piece in this cell; kind 0 ground 1 viaduct 2 bridge 3 ramp 4 bank 5 cutting 6 underpass
  7 tunnel 8 footbridge 9 deck. `pr` stays with the builder (js/cellpack.js `LOCAL`)
- dug-in streets of the tile: `tile.data.water.low` = [ax, az, bx, bz, height a, height b, half width] × n

If it rests on data still missing: `cell.settled = false` and a probe (`cell.probes`, `deckProbes`, `railProbes`): the cell is built again when they move. Structure data that comes late rebuilds nothing.

## C. Meshes

- Into an existing mesh (no draw call more): a generator called in `buildCellMeshes`, where `ge` ("elevated": concrete, steel, walls, piers, stairs), `sf` (flat, is draped on the ground) or `gb` (facades) are written.
- A mesh of its own (one draw call per cell, and one more in the shadow pass if it casts): `const g = new GB(false, 1024); …; emit(cell, 'name', g, { mat: 'elevated', receive: true, cast: true })`; `mat` is a key of `MATS` in js/meshers.js.
- Arrays that are ready (`TWShapes.builder(…).split()`): `cell.meshes.push({ name, mat, receive, cast, order: 0, a })` as in ../structures-data.md section 2; two meshes never share a buffer.
- x, z relative to `cell.ox`, `cell.oz`; y absolute. Before the vertices of a surface `g.use(C.…)` (js/surfaces.js).

## D. Collision, floors, roofs: lists on the cell, before `_collision`

| list | entry | meaning (js/world.js) |
|---|---|---|
| `cell.decks` | `{ pts, ey, l, r, th, rail, path, motor, rd, x0, z0, x1, z1 }` | a way off the ground. `ey` = world height per point, `l`/`r` half widths, `th` thickness, box = its extent + `l`/`r` + 0.1. Floor and roof; with `rail` or `motor` only a roof: nobody walks there. `rd` must be an object (`{ width, di }` travel) or absent |
| | `{ ring, y, th, rail: false, x0, z0, x1, z1 }`, or `along` + `y: NaN` | an area as a floor: level, or following a profile |
| `cell.barriers` | `{ pts, y }` | a line nobody passes; `y` = height of its foot per point: stops whoever has his feet from 1 m below to 1.5 m above it. Without `y`: on the ground, or on deck `di` |
| `cell.fences` | `{ pts, y? }` | drawn as a railway fence; goes into `barriers` too |
| `cell.columns` | `{ x, z, ux, uz, a, w, y1 }` | rotated box, half sizes `a` along (ux, uz), `w` across, top `y1`. No lower end: it also stops whoever walks in an underpass below it. (cell-worker.md names other fields: out of date) |
| `cell.buildings[i].minH` | m | a part that hangs over a way: from 2.4 m up nobody bumps into it |

A deck is entered from its end at a step of no more than `STEP_UP`; what is raised and has no way up needs no barrier for those below. Every entry of `cell.decks` also cuts its room (rail 4.4, motor and road 4.6, path 2.6 m)
out of real models (js/deckcut.js): do not list as a deck what is not one.

## E. Questions on the main thread

`G.world`: `floorY(x, z, y)`, `terrainY`, `groundY` (with kerb), `roofY(x, z, y)` (underside of the lowest deck above feet at y), `standing(x, z, y)`, `collide(x, z, r, y)`, `isBlocked(x, z, r, water, y)`, `cellAt(x, z)`, `isWater`, `onCellBuilt(fn)`, `onCellDisposed(fn)`.
Always give `y` where levels lie above each other. The boxes of `cell.decks`, `patches`, `patchesUp` are kept at the first question (`_dbx`, `_pbx`, `_pbu`): these lists do not change after the cell has arrived. On a road record there: `rd.ey`, `rd.on` (height, on a deck: per point), `rd.high` (more than 4.5 m up over all its length in the cell), `rd.covered`, `rd.line` (tracks: `profileY(rd.line, s)`).
To hand over a field of your own: put it on the cell and add its name to `KEEP` in js/cellpack.js; plain objects, arrays, typed arrays only (a Map, Set or function throws or is dropped); 1000 small objects cost the main thread about 0.5 ms.

### Real models over raised ways (js/plateau.js, js/openings.js)

- `rd.high` ways never open a model from the ground up. A model that raised ways pass gets their room cut out at their height (js/deckcut.js), whatever else it is. `ways.up[k]` (metres above the ground, 0 = not raised) goes with the job to the helper worker.
- What a model over tracks is depends on its height over the rails: `Plateau._railY(t, bed, i)`, on a deck `railDeck()`: the highest track that is at least 3 m below the roof of model i. `bed` = [x, z, 0 ground | 1 deck | 2 raised over all its length]×n.
- Over tracks that are mostly raised (`up`) a model is opened as a whole, a roof on posts, only where the map has no building (神田, 高円寺). Else it keeps its rooms and walls (葛西, 石神井公園, 青砥).
- `Plateau._foot(x, z)`: what a post stands on. Under a roof over a viaduct (`C.up`) the deck counts where one is there; such a post blocks nobody below. Beside the decks the posts go down to the ground:
  whoever builds raised platforms lets `_frame` (or `world.groundY`) answer their surface, and the posts end there.
- A footprint of the map with `estimated`, `minH` > 2.4 and less than 0.5 m thick is a shelter: a plate on posts (js/cellmesh.js `buildShelter`).

## F. Load: what new work may cost

Start, phone profile, 5 pairs in turns (load 2 to 7), thread time of the main thread until playable:

| | cell worker alone (53cb610) | merged | |
|---|---|---|---|
| 東京 | 714 ms, playable after 7.9 s | 728 ms, 7.7 s | +2.0 % |
| 渋谷 | 771 ms, 8.6 s | 833 ms, 9.2 s | +8.0 % |

With 57ec4d5 on both sides (load 8 to 12): 東京 835 → 823 ms (−1 %), 渋谷 886 → 937 (+6 %). One series scatters by some 5 % (one step before the last speed-ups: +1 % and +12 %): always measure pairs in turns.
Most of the 10 % allowed for structures is used up: what comes on top has to go to a worker or be paid for by something saved. Tools: `.github/dev-tools/structures/merge/` (cost.sh, mean.sh: pairs; prof.sh, sum.mjs, top.mjs: where the time goes;
dump.mjs: checksums of all tile and cell data, before and after a change that must change nothing; worldeq.mjs, cuteq.mjs: the same for the questions of js/world.js and for js/deckcut.js).
Work per triangle of real models (js/plateau.js `_cut`) is the dearest place: reject by a box first (js/deckcut.js `near`).

## Log
Started 2026-12-25 23:37 UTC on e12e6fe. wt-cell-worker 739ee82 (its last commit) was already merged by struct-heights; nothing missing. Task left: check, interface note.
- Heights at 62 places and 11 lines on e12e6fe: word for word the tables of struct-heights (28,791 of 29,272).
- 23:50 start cost, thread time until playable, e12e6fe against 739ee82, 5 pairs: 東京 +11 %, 渋谷 +18 %: over the 10 % allowed. Profile: `cutBands` (js/deckcut.js) 135 ms on the main thread.
  Mended: bands carry a box, triangles and pieces outside are not looked at (`near`, `misses`); same results (`sm/tools/cuteq.mjs`: 62,700 triangles, 0 different). `js/cellworker.js` names the structure scripts too (one round trip less).
  Scratch: `/tmp/claude-0/s/543019230490/scratchpad/sm` (snap/cw, snap/new, snap/new2; tools/cost.sh, prof.sh, sum.mjs, acc.sh).
- 00:05 UTC workers at 渋谷, own CPU time of the thread (`sm/tools/cpu.mjs`, 9 cells, 4 tiles, mean of 5): cell worker state 2.63 s, merged 3.11, after the next change 2.95. Boxes looked at first in `trace` (js/structlevels.js),
  `passOver` / `overStreets` (js/waysplit.js), list of viaducts and their lengths kept in `_beneath` (js/streets.js). Checksums of all data of 22 places (81 map tiles, 201 cells) before and after: identical (`sm/tools/dump.mjs`).
- 00:12 UTC main thread again: `kerbAt`, `_onSidewalk`, `_decksAt` (js/world.js) look at boxes first (`_dbx`, `_pbx`, `_pbu`, made on the cell when first asked for), the lining in js/deckcut.js without spare arrays.
  Same answers: 180,000 places at 渋谷, 東京, 箱崎, floor, decks, roof, kerb, collision: 0 different, 30 to 40 % less time (`sm/tools/worldeq.mjs`).
  Start, 5 pairs in turns, load 12 to 15, thread time until playable: 東京 744 → 808 ms (+8.6 %), 渋谷 809 → 865 (+7 %); playable after 10.9 → 10.9 s, 13.3 → 13.6 s.
- 00:20 to 01:05 UTC checks on this code (snapshot new4 = the committed scripts):
  - boots at 東京, 渋谷, 上野, 銀座, 八王子, 奥多摩, phone and desktop: 12 of 12, 0 errors, 0 warnings, 0 failed requests; pictures looked at.
  - street bot, streets where it is stuck: 銀座 0 (allowed 0), 渋谷 2 (3), 八王子 0 (0), as before. Crossing test over the map tiles of struct-heights' list: word for word the same (26,476 walk through, 150 blocked, 71 jumps).
  - real models inside the room over decks: 東京 34 m², 上野 16, 渋谷 18: as struct-heights left it. Join of the data 10,282 of 10,282. Workers missing or failing 34 of 34, late and broken data 16 of 16.
  - slow link (1.5 Mbit/s, page and workers 4 times slower, 東京, 11 pairs): playable after 32.1 s (cell worker alone), 34.0 s (merged), single runs 26 to 43 s; thread time the same. The merged state loads 239 kB more there
    (about 90 kB scripts, 150 kB structure files), the first script of the game runs about 1.3 s later.
- 00:49 UTC wt-cell-worker has a new commit, 53cb610: the merge of the published roofs release, `?v=7`. Merged here (27 commits, 26 of them those of the release). Conflicts in cellbuilder, cellworker, streets, tracks (only the query),
  openings and plateau (both sides had changed how raised tracks are judged): settled as in "Real models over raised ways" above.
  Found while checking: with the rule of the roofs release alone 葛西 and 石神井公園 lost their walls and became roofs on 81 and 65 posts, 16 m high: rule of struct-heights put back. The Shinkansen deck (23 m) above the platform roofs of 神田
  and 東京 counted as the track under them: only what is at least 3 m under the roof counts now.
- 01:30 UTC start cost against the new state of the cell worker: 東京 +10.5 %, 渋谷 +9.1 %. Mended without a change of the result: `liningOf` looks at the bands beside a band only, one box around all bands first (`bands.box`), models that are
  only passed by raised ways skip the geometry of triangles far from them, the cells with decks are listed once per pass (`_dc`). 3 places, 117 tiles of real models: meshes and blocking lines identical (`meshsum.js`). Now the table in F.
- `wallNear()` finds the walls of models again that were only cut for raised ways (signs hang on them).
- 02:20 UTC final code (`?v=7`, 183 places), checked:
  - boots 東京, 渋谷, 上野, 銀座, 八王子, 葛西, phone and desktop: 12 of 12, 0 errors, 0 warnings, 0 failed requests. Street bot: 銀座 0, 渋谷 2 (allowed 3), 八王子 0.
  - one step earlier (the later changes only make js/plateau.js and js/deckcut.js faster, meshes identical): heights at 62 places (28,791 of 29,272 within 0.3 m) and 11 lines word for word those of struct-heights;
    crossings on 110 map tiles word for word the same; workers missing or failing 34 of 34; late and broken data 16 of 16; join of the data 10,282 of 10,282; real models in the room over decks 東京 34 m², 上野 13, 渋谷 0.
  - not repeated after the merge of the roofs release: the slow link (before it: first script 1.3 s later, playable about 2 s later on 1.5 Mbit/s). Nothing was tried on a real phone. The audit's own detector and the train rides of roofs were not run on the merged code.
- Left for struct-levels: raised platforms (the posts of roofs over viaducts go down to the ground between the decks, as at 神田) and rooms that begin at the deck (a station model has one closed box with a tunnel for the trains).
- 02:50 UTC wt-cell-worker 57ec4d5 merged (only js/props.js: signs of stations first; its own recheck of that was still running then). On this very tree: 12 of 12 boots at the same 6 places with 0 errors, street bot 0 / 2 / 0, start cost as in F.
  Whatever wt-cell-worker gets after 57ec4d5 has to be merged again.
