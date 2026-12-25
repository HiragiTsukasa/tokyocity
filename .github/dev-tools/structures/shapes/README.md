# Build scripts: shapes of structures

They make `data/struct/landmarks/`, `data/struct/shapes/` for `js/structshapes.js`. Not deployed. Formats and rules: `notes.md` of the stage.

Folders: `STRUCT_SCRATCH` = folder with the results of the preparation (`st-bridges`, `st-viaducts`, `st-levels`, `sd-levels`, `sd-walls`),
`SHAPES_DIR` = own folder with `work/` (intermediate) and `out/` (result). Both have defaults in `lib/geo.mjs`; the Python scripts take theirs from `lib/scan.py`.
Scripts that ask for the elevation of the game need `NODE_USE_ENV_PROXY=1` behind a proxy (the elevation tiles are kept by the preparation).
Everything is single-threaded; run one after the other, `nice -n 15`. Times on one core of the build machine while other work kept all cores busy (load 7 to 12); on a quiet machine about half.

| # | Step | Reads | Writes | Time |
|---|---|---|---|---|
| 1 | `osmx/` (Go, no modules): `osmx in.osm.pbf outdir lon0 lat0 lon1 lat1` | raw OpenStreetMap extract | `work/osm/*.ndjson` | 2 min |
| 2 | `node mapdump.mjs` | map tiles, tile worker of the game | `work/map/<x>_<y>.json` (what the game draws on the ground) | 3 min |
| 3 | `python -I -B edges.py` | deck edges and parapets of the level stage (`sd-levels/work/edges.npz`) | `work/edges.f32` | 10 s |
| 4 | `node chains.mjs [lines]` | level lines, 3, edges of the viaduct measurements, elevation | `work/chains.ndjson` (every way on a structure: samples with edges, parapets, ground) | 30 s |
| 5 | `node ctx.mjs [lines]` | level lines, elevation | `work/ctx/*.json` (surroundings of the landmarks) | 10 s |
| 6 | `./build_land.sh [key,…]` | survey meshes, 5, `lib/trusses.json`, `lib/landnew.mjs` | `out/data/struct/landmarks/` (with keys: only their files and their entries in `index.json`; delete the files of removed keys by hand), `work/land_spans.json` | 10 s |
| 7 | `node models.mjs` | survey models of all other bridges | `work/models2.json` (columns, caps, decks) | 3 s |
| 8 | `node own.mjs` | 4, 6, 7, `known_spans.json` | `work/own.json`, `work/whole.json`, `work/heights_differ.json` | 40 s |
| 9 | `node bents.mjs rail`, then `node bents.mjs road` (boxes `'x0,z0,x1,z1;…'` as second argument: only the decks that touch them, for tests and for `merge_box.mjs`) | 2, 4, 7, 8, measured monorail piers, platforms of `sd-walls` | `work/bents_*.ndjson`, `work/conflicts_*.json`, `work/unmatched.json` | 28 + 24 min |
| 10 | `python -I -B stairpts.py` | scan points, map stairs | `work/stairpts.ndjson` (profile of every open stair) | 8 min |
| 11 | `node footscan.mjs`, `python -I -B footscan.py` | 4, scan points | `work/footstyle.json` (railing height, roof, width of footbridges) | 1 min |
| 12 | `node names.mjs [lines]` | 1, level lines | `work/names.ndjson` | 20 s |
| 13 | `node stairs.mjs [lines]` | 1, 2, 4, 10, level lines, 0.5 m ground grids of `sd-walls` | `work/stairs.ndjson`, `work/lifts.ndjson`, `work/conflicts_stairs.json`; `LIFTS_ONLY=1` does only the lifts; `BOX="x0,z0,x1,z1;…" STAIRS_OUT=/folder/` tests some places without touching `work/` | 31 min |
| 14 | `node shapes.mjs [lines]` | 4, 6, 8, 9, 11–13, level lines, 0.5 m ground grids of `sd-walls` | `out/data/struct/shapes/`, `work/retie.json`, `work/feet.json` (ground read at the feet of the columns: eight minutes less in the next run; delete it when the ground grids change) | 7 to 16 min |
| 15 | `node test_shapes.mjs [folder]` | the result | — (exit code 1 = a test failed) | 30 s |
| 16 | `node check_lines.mjs [lines] [folder]` | the result, level lines | table, `work/check.json` | 7 min |
| 17 | `node columns.mjs [folder]` | the result, 2 (raster of the ground), elevation | counts and places: does a support that was set by rule stand in a carriageway, on a track, in a doorway, on a stair or on a footway narrower than 2 m (exit code 1 = yes) | 2 min |
| 18 | `node contradictions.mjs` | lists of 9, 13, 14, 16 | `contradictions.json` beside the scripts: everything that does not fit, with places | 2 s |
| 19 | `node inside.mjs [lines] [folder]` | the result, level lines | list: lines that run inside a solid body (a survey model that closes a covered track or walkway into a box) | 2 min |
| 20 | `node floors.mjs [lines] [folder]` | the result, level lines | table, `work/floors.json`: is there a floor under every line on a structure (deck of a tile, landmark, survey model) | 2 min |
| 21 | `node beds.mjs` | 2, 9 | list: railway bridges whose supports stand too closely in a dry river bed (open point, item 30 of the known errors) | 10 s |
| 22 | `node numbers.mjs [folder] > tables.md` | the result | tables of the notes | 10 s |

**Corrections of the level lines**: `line_fixes.json` (seven ways: course or heights, each with its reason) is applied by `fixer()` of `lib/lines.mjs` in every script that reads `lines.ndjson`. `node linefix.mjs [lines]` makes the file again (5 s, needs the landmark files);
that is only necessary after new level lines, before step 4. The mark of the lines in `work/lines_used.txt` contains the sum of this file.

**Forms that are not made from the survey models** (only to be run again when a bridge is added; the results are kept beside the scripts)

| Step | Makes |
|---|---|
| `python -I -B newscan.py newscan_boxes.json [key …]` | reads the published scan (LAS sheets, partial requests, 4 at a time) in oriented boxes around single bridges, with colours → `work/newscan/<key>.npz` |
| `python -I -B trussread.py truss_rows.json out.json [key …] [--plot folder]` (`truss_rows2.json`: better first guesses for ten of them) | frames of the 50 river trusses from the scan: chords, nodes, height, distance of the ribs, curve |
| `python3 -I trusstidy.py out.json out2.json out3.json` | the hand table of supports and panels merged with these readings → `lib/trusses.json` (47 rows, 39 bridges) |
| `lib/trusses.mjs` | builds a through truss from such a row, centred on the deck lines of the game; five more rows (`PHOTO`, 4 bridges) were read from air photos |
| `lib/landnew.mjs` | 70 arches, cable-stayed bridges, trusses, masts and one drawbridge that no survey model has: one entry each with measured or published numbers and the list of what is assumed. 20 of them were found by searching the scan points of the preparation above the decks for masts (≥ 19 m) and for pairs of ribs or single ribs with a smooth line (rib lines fitted to the points themselves, error 1–5 cm), 14 on air photos of all long decks without scan points |
| `python -I -B airgrid.py out.png half_width columns key:x,z,deg,s0,s1 …` | enlarged air photos in the frame of an entry with a grid in metres (only to look at): positions of ribs, struts, supports; heights from shadows |
| `known_spans.json` | spans of girder bridges without a landmark file; ways of floating bridges (no piers); widths of twelve decks read from air photos |

`landmarks.mjs` also writes `work/land_spans.json` (where the piers of trusses, arches and stays stand, and whether the landmark file brings them); `own.mjs` hands it to `bents.mjs`.

**One more landmark without the long steps**: entry in `lib/landnew.mjs`, `places.mjs` (boxes in `ctx_places.json`), `ctx.mjs`, `build_land.sh`, `own.mjs`; then `node merge_box.mjs boxes key,key` prints the boxes,
`node bents.mjs road '<boxes>'` works out the supports there again, `node merge_box.mjs road key,key` puts them into `work/bents_road.ndjson` (it refuses when the decks are cut differently: a landmark that draws its own deck
needs the whole step); then `./all.sh shapes`. The same with `rail`.

**After new level lines**: `PY=<python> nohup nice -n 15 ./all.sh > all.out 2>&1 &` runs 3–6, 8, 9, 11–18 one after the other (about 100 minutes on one core of a busy machine; a step that fails stops the run, logs in `work/<step>.log`); `./all.sh stairs` goes on from a step; `SKIP="rail" ./all.sh` leaves a step out: the supports of the run before stay and `shapes.mjs` ties their heads to the new lines (enough when only a few lines have changed). If only heights moved by a few decimetres, 5, 6, 12, 13, 14, 15, 16 are enough: positions of the supports stay, `shapes.mjs` ties
their heights to the new lines (`work/retie.json` lists supports that have no line any more). The shortest way of all: `chains.mjs`, then `echo older > work/lines_used.txt` (says: the supports belong to other lines), then `shapes.mjs`.
Python needs numpy, scipy, pyproj (virtual environment of `st-levels`).

`lib/`: `plats` floors of the station platforms (footways on them get no body) · `tw.cjs` runs the tile worker of the game in Node (step 2; `GAME_ROOT` = folder with `js/tileworker.js`) · `openings` where railings and parapets stay open (another deck, a stair or a lift joins at the same height) · `tidy` names as a sign shows them · `geo` frame, folders · `raw` survey meshes · `kit` solids for own parts · `landfix` corrections of the survey models, one function per bridge · `rainbow` レインボーブリッジ between its anchorages from the published scan (not bent onto the lines) · `trusses`, `landnew` bridges made here · `colors` colours and where they
come from · `ctx` lines around a bridge · `decks` ways → decks (one axis, two edges) · `raster` what stands where on the ground, 0.5 m
(built at first use, 1 to 2 s a tile, and kept in `work/raster`; delete it after a change of step 2) · `median` middle of streets · `lines` level lines as a searchable set · `plane` height and cross slope of a deck from all level lines on it (superelevation) · `ownat` who draws the deck at a place (cells with a mask of square metres; the same test as `T.owner` / `T.ownerAcross` of the reader) · `tops` top faces of all landmarks
· `covers` opens survey bodies that close a covered track or walkway into a box: floor on the level line, then a steel grid, a roof on posts or a hall; list `ROOFED` of the six walkways · `carve` cuts passages for paths and stairs that lead through an abutment, a pier or a stair housing (list `CARVE`, one way at a time after looking at it) · `follow` flights and landings of a stair from a height profile: along the ground grid, up and down over embankments · `patches` short slabs below lines that no deck carries (two decks part or meet) · `pack` writers · `scan.py` scan points.
