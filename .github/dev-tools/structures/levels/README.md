# Level model: heights of all ways that are not simply on the ground

These scripts make `data/levels/*.bin` (read by the `js/levels.js` beside this folder; the game reads `data/struct/` with `js/structlevels.js`). They are not deployed. Every script writes to `work/`; folders are found by looking upwards from the scripts, or set by `STRUCT_SCRATCH` (folder with `st-viaducts`, `st-bridges`, `st-levels`, `sd-levels`) and `TW_REPO` (the repository); see `common.py` and `paths.mjs`.

Run them with `nice -n 15 <venv>/bin/python -I -B script.py` (numpy, scipy, shapely, laspy with lazrs, matplotlib for the pictures) and Node 22. One script at a time; the largest needs 6 GB of address space and 1.5 GB of memory.

## Inputs
| What | Where from | Licence |
|---|---|---|
| Lines of the map: raw OpenStreetMap ways of Tokyo and 1 km around (`st-viaducts/data/osm`, `st-bridges/data`, `st-levels/data`) | OpenStreetMap contributors | ODbL |
| Railways and expressways every 2 m (`st-viaducts/data/chains.pkl`, `tracks.json`) | measured there from the laser scan | CC BY 4.0 (scan) |
| Road, footway and bridge heights read by the other two stages (`fused.ndjson`, `deck_samples.ndjson`, `foot_levels.ndjson`, `tunnels_open.ndjson`) | scan, PLATEAU models | CC BY 4.0 |
| Laser scan "Tokyo Digital Twin", 23 wards 2024 and Tama 2023: columns of points along the ways, 343 whole sheets more (`morepoints.py`), 0.5 m ground grids | Tokyo Metropolitan Government | CC BY 4.0 |
| Ground of the game, zoom 15 (elevation tiles of GSI, as shipped) | repository | see README of the repository |
| 576 vector tiles, zoom 14 | OpenFreeMap (OpenMapTiles schema, OpenStreetMap data) | ODbL; only for the tests, for the outlines of the decks and for the water |
| Platforms (`sd-walls/work/st6.json`) | stage of walls and stations | as the scan |

## Order
| Step | Script | Makes | Time |
|---|---|---|---|
| 1 | `net.py` | network of all ways: nodes, classes, marks | 63 s |
| 2 | `stations.py 25`, `columns.py`, `extend.py`, `stations.py 25 ext`, `columns.py` | a place every 2 to 3 m, scan points above each of them; plain ways added where the scan shows that a deck goes on | 13 + 220 + 34 + 13 + 220 s |
| 2b | `missing.py`, `morepoints.py work/want.json <number>` (or sheet names), then `columns.py` again | the sheets with most raised ways without points; points from whole scan sheets (network: 1 to 200 MB each, two at a time) | 5 s a sheet |
| 2c | `sides.py` | the ground beside every place | 109 s |
| 3 | `rails.py`, `surf.py`, `railfill.py` (calls `follow.py`, `mouths.py`, `twintracks.py`) | railways and expressways: all chains, surfaces the scan holds where the measuring stage left a gap, the track followed through these gaps, ends joined, lines newer than the scan raised, heights at tunnel mouths from the 0.5 m ground, tracks that cannot differ from the one beside them | 64 + 170 + 20 s |
| 4 | `cross.py` (`cross.c`), `over.py`, `falseground.py`, `water.mjs`, `wet.py`, `plats.py`, `roady.py` | crossings; decks above and below a place; streets under a deck that the ground grid took for ground (once after every `columns.py`: it changes `col.npz` and `col_z.npy`; `-n -v` only lists the places); places on water; platforms; roads of the run before | 60 + 9 + 44 + 4 + 2 + 8 + 2 s |
| 5 | `levels.py` (`bp.c`), `solve.py`, then `roady.py`, `levels.py`, `solve.py` once more (the second round knows the roads beside the footways and the streets above the tunnels) | on which level does every way run (search over the whole network), smooth heights | twice 60 to 90 + 20 to 40 s |
| 6 | `kinds.py` | kind, source and confidence of every piece | 20 to 35 s |
| 7 | `lines.py` | the lines, smooth into the ground at their ends | 11 to 35 s |
| 8 | `edges.py` (`edges.c`), `strips.py` | edges of the decks and walls from the scan; ways that share a deck | 75 + 32 s |
| 9 | `cuts.py` | abutments and tunnel mouths at their exact places | 33 s |
| 9a | `descend.py [--want]`, `pathpoints.py` (network, 1 to 200 MB a sheet), `descend.py` | what happens where a line ends above the ground: unmarked ways are followed with the scan until they lie on the ground or meet another line; where the scan shows nothing they go down with the usual gradient of their class (assumed); ends no scan point confirms are bent to what the scan shows ahead; small bridges in the hills without a scan get the ground of their approaches; roads in front of tunnels. `ramps.json`: ten expressway ramps from the street up to the measured line; `linefix.json`: single lines read by eye (heights by coordinates or metres; "tunnel": the map puts the way under another one, nothing shows how deep: kind 7, assumed; "apart": nodes that keep two heights, turns of helical ramps and floors of car parks). `joints.py` (a module, used before and after the open ends are followed; `joints.py lines3d.pkl --list` alone shows what it would change): footbridges and stairs that lie on the tracks between raised ends are raised, floors of car parks put on one level, every road gets one height at a node (the one the scan shows there, else the more certain one), heights then taken from the scan where it shows a surface. Reads `work/lines3r.pkl`, writes `work/lines3d.pkl`, `descend.ndjson` (every way followed and how it ended), `want2.json` (sheets without points), `joints_left.json` (nodes with two heights that stay) | 240 s; 5 to 10 s a sheet |
| 9b | `fix.py [--list]` | corrections found by the later stages: courses (`../shapes/line_fixes.json`), heights and kinds from the ground survey (`work/survey.json`, made by `../join/groundprof.mjs` and `../join/survey.mjs` from the lines of the run before), floors of platforms and beds of their tracks, footways on platforms. Reads `work/lines3d.pkl` (step 9a), writes `work/lines3.pkl`, `courses.json`, `floor_fixes.json` | 35 s |
| 10 | `polys.mjs` (once), `areas.py` | pedestrian decks (polygons of the map) | 40 + 35 s |
| 11 | `pack.py` (`pack.py fast`: without zopfli, for tests) | the files in `data/levels`; the last 5 % of the size come from zopfli (`pip install --target work/pylib zopfli`) | 170 + 180 s |
| 12 | `ndjson.py` | `lines.ndjson`: the same lines as text, for people and other tools | 20 s |

C parts: `gcc -O3 -march=native -shared -fPIC -o work/lib<name>.so <name>.c -lm` (scan, cross, bp, edges).
From step 3 on a whole run takes about 20 minutes.

## Tests
| Script | What |
|---|---|
| `node test.mjs` | files and reader: damaged and foreign files, seams between the tiles, store, times, memory. Needs only `data/levels` and `js/levels.js`; it finds them beside this folder (`out/`) or in the root of the repository. Run it after every change of the two |
| `node matchtest.mjs out.bin [shift in m] [folder with other tiles]`, `matchtest.py out.bin` | all lines of the 576 map tiles against the raw map: found, wrong, height error; also moved lines and another edition of the map |
| `node places.mjs places.json` | known places |
| `railcheck.py`, `footcheck.py` | every raised station against the scan: is there another surface with far more points than ours? |
| `trackpairs.py` | tracks beside each other (2.4 to 6 m): how far apart in height; places where one leaves the height of the other and comes back (roofs of parked trains, gaps filled differently) |
| `consist.py` | did a later step damage what an earlier one found (gaps inside lines, heights, ways without a line, lines in the river) |
| `solve.py hide` | readings hidden over 10 to 160 m: how good is what is put between |
| `physics.py`, `stacked.py` | everything that cannot be: headroom, order of the levels, gradients, kinks, steps (`work/physics.ndjson`); pairs of crossing ways told apart |
| `coverage.py` | kilometres by kind and source |
| `plots.py <out prefix> <seed> <pages>` | 25 random stretches a page with the scan points |
| `section.py out.png w<way id> ...`, `railsection.py out.png x,z[,length] ...`, `crossview.py`, `planview.py` | pictures of single ways, of railways and expressways, cross sections, plans. Grey = scan points, green crosses = readings of the first stages, red = level chosen by the search, blue = result, brown = ground |

`matchtest.mjs`, `polys.mjs` and `water.mjs` read map tiles with `st-levels/tools/tl.mjs` and the repository's `js/mvt.js`.

`hand.json` holds the few heights read by eye in section pictures: way id -> p: [[metres along the way, height], ...], cut: [metres where the way jumps], k: kind of search for the whole way (7 = above the ground, the scan is not used; 3 = covered tunnel).
`falseground.json` lists the places where the 0.5 m ground grid (and mostly the zoom 15 ground of the game too) holds the deck of a railway or an expressway instead of the street below it: x, z, height in the grid, ground put in its place, places of the graph, one way there.

## When the map changes
The game finds the lines by position, not by number: new map tiles need no new run. Run everything again when much has been built (new raw ways, a new scan), about 35 minutes without downloads.
