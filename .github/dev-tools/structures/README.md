# Structures: build scripts, tests, checks

They make `data/struct/` (heights of ways, bridges, piers, stairs, walls, platforms) from what was measured for roadmap item 5. Nothing here is deployed. What the files hold, how the game loads them and every rule for the implementers: `../../dev-notes/structures-data.md`.

| Folder | Makes | Its own list of steps | Its long notes |
|---|---|---|---|
| `levels/` | height, kind, edges, mouths of every way that is not simply on the ground | `levels/README.md` | `levels/notes.md` |
| `shapes/` | piers, spans, parapets, stairs, lifts, names, survey models, 205 landmark bridges | `shapes/README.md` | `shapes/notes.md` |
| `walls/` | retaining walls and banks with their openings; platforms open to the sky | `walls/README.md` | `walls/notes.md` |
| `join/` | the shipped files; tests, cross-checks, load measurement, 3D page | this file | – |
| `houses/` | `js/housedata.js`: measured heights of houses beside structures; the check that no deck runs through a house | `houses/README.md` | – |
| `js/` | readers of the files between the stages (`sd-*/out/data`). Only the scripts use them: the readers of the game are the ones in `js/` of the repository (`js/levels.js` here is `js/structlevels.js` there) | – | – |
| `measure/` | small helpers of the measuring stages that the scripts import (map tiles, elevation, plane IX, wall extractor) | – | – |

The notes of the three stages describe the files **between** the stages (names of files, `Store`, columns). Kinds, fields, rules and known errors are the same in the shipped files; for loading, file names and everything else that differs, `structures-data.md` is right.

## Folders and variables

| Variable | Meaning | Default |
|---|---|---|
| `STRUCT_SCRATCH` | folder with the results of all stages: `st-viaducts`, `st-bridges`, `st-levels` (measured, input), `sd-levels`, `sd-shapes`, `sd-walls` (each with `work/` and `out/`), `struct-data` | the first folder above the script that holds `sd-levels` |
| `TW_REPO` | the repository (`js/`, `lib/`, `data/wards.json`) | the first folder above the script with `js/geo.js` |
| `STRUCT_SITE` | folder with `js/structdata.js` and `data/struct/` that `join/` reads and writes | the first folder above the script that has them |
| `PY` | Python with numpy, scipy, shapely, pyproj, laspy + lazrs, tifffile, Pillow, matplotlib; for the last 5 % of size zopfli | – |

Needs: Node 22 without packages, that Python, gcc (four small C files of `levels/`), Go (two readers of the raw map, no modules). Playwright with Chromium only for `load.mjs --browser` and the pictures. Python always with `-I -B`: it reads downloaded files.
One process at a time, `nice -n 15`; the largest needs 1.5 GB of memory. The scratch folder holds 21 GB (st-viaducts 3.6, st-bridges 2.5, st-levels 3.8, sd-levels 4.2, sd-shapes 1.8, sd-walls 4.7): scan points, 0.5 m ground grids, survey models, raw map, intermediate results.
Behind a proxy set `NODE_USE_ENV_PROXY=1` (a few elevation tiles are asked for when they are not in the cache).

## Order

| # | What | Reads | Writes | Time |
|---|---|---|---|---|
| 1 | `levels/`, steps 1 to 9a | measured stages | `sd-levels/work/lines3d.pkl` | 23 min (without downloads) |
| 2 | `join/groundprof.mjs <out.bin>`, `join/survey.mjs <out.bin> sd-levels/work/survey.json` | `sd-levels/lines.ndjson` of the run before, 0.5 m ground grids of `sd-walls` | what to do with ways that do not lie on the ground of the survey: height, or kind tunnel, cutting, raised | 5 min + 10 s |
| 3 | `levels/fix.py`, `areas.py`, `pack.py`, `ndjson.py` | 1, 2, `shapes/line_fixes.json`, platforms | `sd-levels/out/data/levels/`, `sd-levels/lines.ndjson` (the same lines as text), `courses.json`, `floor_fixes.json` | 35 + 35 + 350 + 20 s |
| 4 | `shapes/all.sh` | 3 | `sd-shapes/out/data/struct/` | 100 min |
| 5 | `walls/pack.mjs`, `walls/packst.mjs` (all before them depends only on survey and map: `walls/all.sh`, 3 h) | 3, stairs of 4 (`sd-shapes/work/stairs.ndjson`) | `sd-walls/out/data/walls/`, `stations/` | 45 + 1 s |
| 6 | `join/pack.mjs [folder] [--raw]` | 3, 4, 5 | `data/struct/`, the list of files inside `js/structdata.js` | 80 s (two to three minutes on a busy machine) |
| 7 | `join/test.mjs`, `join/cross.mjs`, `join/load.mjs`, the pictures | 6 | see below | |

Steps 1 and 2 go in a circle once: the ground check needs lines, `fix.py` puts its result in. After a new edition of the lines all of 4 to 6 has to run again, in this order; after a change of a wall script only 5 and 6; after a change of a reader in `js/` of the game only 7.
After step 6 raise the cache version of the game (`?v=`): the files keep their names.

## Tests, checks, pictures

| Script | What | Time |
|---|---|---|
| `join/test.mjs [folder]` | every shipped file and reader: both ways to unpack, cut and foreign files, list of files, borders of the tiles, worker and page entry with a slow, missing and broken network, the way through a second worker, the builder of the bodies, memory; exit code 1 = failed. Needs only the game's `js/` and `data/`: run it after every change of the two | 6 s |
| `join/cross.mjs [out] [--tiles x_y,…] [--only numbers,piers,landmarks,bodies,stairs,platforms,walls,ends,borders]` | do levels, piers, slabs, stairs, platforms, walls and landmarks fit each other, the ground and what the game draws there; table on the screen, every place beyond the limit in `cross.ndjson` | 4 to 6 min |
| `join/known.py cross.ndjson known.tsv` | the places that stay, condensed to clusters of 20 m: `join/known.tsv`, with coordinates, for whoever builds there | 2 s |
| `join/load.mjs [--browser [--repeat 3]] [--out file.json]` | requests, bytes, times, memory: 12 places, three walks of 1 km, all of Tokyo; with a browser whose page is slowed down 4 times, and the way tile worker, port, cell worker, page at full speed | 30 s + 2 min for each repetition |
| `join/view/scene.mjs places.json <folder> [names]`, `shots.mjs <folder> [names]`, `sheet.py <folder> out.png names…` | a simple 3D page of a place from the shipped files alone (ground with walls, streets, tracks, decks, piers, stairs, platforms, buildings of the map as boxes) and four pictures of it: two at eye level, from below, from above | 3 s a place |
| `join/groundtest.mjs [n] [x z]` | the ground beside walls (`js/wallground.js`) in every cell of the game that has one (every n-th; only the one at x, z): every number finite, the triangles fill each square exactly, no hole, no overlap | 2.5 min |
| `walls/test.mjs`, `walls/check.mjs --walls`, `walls/crossings.mjs`, `walls/stairfit.mjs`; `shapes/test_shapes.mjs`, `check_lines.mjs`, `columns.mjs`, `floors.mjs`, `inside.mjs`, `beds.mjs`; `levels/test.mjs`, `physics.py`, `stacked.py`, `matchtest.*` | tests of the stages on their own files | see their README |

`pack.mjs` does more than pack. Five steps fit the stages to each other, because each stage only saw its own files; `--raw` leaves them out:
1. `edges.mjs`, `trim.beside`: where two ways of different height run side by side, the surface of each ends between the two (the survey often gave both the edge of the whole deck).
2. `slabs.mjs`: the slabs are laid under the ways they carry (cross slope of expressways, edges beside a lower ramp, height of the supports by least squares), columns and undersides stay; the columns `ul`, `ur` of the table `bent` say how far the way at an edge lies above its slab.
3. `edges.mjs`, `trim`: the edges of the ways are cut back to the outline of the slab, landmark or survey model that carries them.
4. `tops.mjs`: the upper faces of the landmark bridges and of the survey models are laid under the ways on them, divided where they conflict.
5. `edges.mjs`, `trim.mark`: a mark where there is no body below a raised way, or one more than 0.3 m lower, and how far.
The files between the stages (`sd-*/out/data`) are not changed by these steps. `stages.mjs` reads them.

## When something changes

- New map tiles of the game: nothing to do, lines are found by position. When much has been built (new ways, a new scan): all steps.
- One more bridge as a landmark: `shapes/README.md`, "One more landmark without the long steps", then step 6.
- A wrong height of a way: `levels/hand.json` (heights read by eye, with the way id: the search and its neighbours follow it) and steps 1, 3 to 6, or `levels/linefix.json` (only this line) and `levels/descend.py`, then steps 3 to 6; a wrong course: `shapes/line_fixes.json`.
- A wrong platform: the tables at the head of `walls/st2b.py` and `walls/st2d.py`, then `walls/all.sh stations`, steps 5 and 6.
