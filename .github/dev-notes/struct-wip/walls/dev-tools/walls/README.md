# Build scripts: retaining walls, stations open to the sky

They make `data/walls/` (393 files), `data/stations/` (33 files) and the lists of files inside `js/walldata.js` and `js/stationdata.js`. Not deployed. Formats, rules and known errors: `notes.md` of this stage.

**Folders.** `STRUCT_SCRATCH` = folder with the results of the preparation (`st-viaducts`, `st-levels`, `sd-levels`), `WALLS_DIR` = own folder with `work/` (intermediate, 4.6 GB) and `out/` (result: `out/data/…`, `out/js/…`); default `$STRUCT_SCRATCH/sd-walls`. Without the variables the folders above the scripts are searched for `st-levels`. The checks look for `js/` and `data/` beside themselves (`../../js`) and in the repository (`../../../../js`); `WALLS_JS` overrides this.

**Needs.** Node 22 without packages; Go for `osmw/` (no modules); Python with numpy, scipy, shapely, pyproj, tifffile, Pillow, always started with `-I -B` because it reads downloaded files. One process at a time, `nice -n 15`. `all.sh` runs everything in order; every step can be repeated, the long ones go on where they stopped. Times: one core of the build machine, other work beside it.

## Walls

| # | Step | Reads | Writes | Time |
|---|---|---|---|---|
| 1 | `grids.py` | survey sheets of the 0.5 m ground grid (`grd50`, about 9,000 downloaded one by one, 4 GB, at most 4 at a time), helpers `st-levels/tools/lib.py` | `work/grid/<x>_<y>.g` (ground of a map tile, 5 MB each), `work/crop_tiles.json` (tiles with cut sheets). 85 sheets on the border of the wards and Tama exist in both surveys, each with its own half: both are read | 40 min |
| 2 | `rebake.py [x_y …]` | 1, wall extractor `st-levels/tools/walls.py`, `bake.py` | `work/wl1/` (raw wall lines of the tiles with cut or double sheets, take the place of `st-levels/walls_all`) | 25 min |
| 3 | `osmw in.osm.pbf work/osm 138.93 35.48 139.94 35.91` | raw OpenStreetMap extract | `work/osm/*.ndjson` (ways, areas, barriers, water, coast, platforms, tracks, nodes; `ONLY=coast` = one kind alone) | 3 min |
| 4 | `split.mjs` | 3 | `work/map/<x>_<y>.nd` | 1 min |
| 5 | `z15.mjs` | elevation tiles through `js/terrain.js` in Node (`terrain/tools/tnode.mjs`) | `work/z15/<x>_<y>.z` | 1 min |
| 6 | `banks.py [x_y …]` | 1, 2, 4, the same extractor | `work/wl3/` (raw lines of steps that are not steep in the survey: built banks, walls smeared by its interpolation), resumable | 35 min |
| 7 | `walls.mjs [x_y …]` | 1, 2, 4, 6, `st-levels/walls_all` | `work/w1/` (clean lines, parts, kinds, marks, heights, openings); done tiles are skipped unless `FORCE=1` | 16 to 40 min |
| 8 | `border.mjs` | 7 | `work/w2/` (cut at the tile borders, both halves meet) | 11 s |
| 9 | `flat.mjs` | 8, 1 | slope of the ground beside every part, into `work/w2/` | 85 s |
| 10 | `pits.mjs` | 9, 4, 1 | `work/pits.json` (buildings that were an open pit when the survey flew) | 2 min |
| 11 | `pack.mjs` | 9, 10, 4, `sd-levels/lines.ndjson` (or `LINES=file`) | `out/data/walls/`, list of files in `out/js/walldata.js` | 45 s |

`walls.mjs` uses `trace.mjs` (step profile across a line, straight pieces, crisp corners), `join.mjs` (duplicates, corners, short gaps, T-junctions, openings, heights along the final line), `ctx.mjs` (map around a tile: streets with width, buildings, areas, water, tracks). `pack.mjs` uses `pick.mjs` (what goes in: natural scarps and short pieces out), `both.mjs` (one fate for both halves of a wall at a border), `twins.mjs` (two faces over each other become one), `cutways.mjs` (last openings where a way of the map runs through), `under.mjs` (abutments under bridges, mouths of tunnels: from the level lines of `sd-levels`; run step 11 again when those change), `pits.mjs` (walls of building pits go under their house), `platsides.mjs` (walls that are the side of a platform of `out/data/stations` count as side of a railway; run step 11 again after the stations). `vlq.mjs` = number columns as text, `geo.mjs` = frame, grids, raw lines, `hashgrid.mjs` = spatial index.

A new `lines.ndjson` from `sd-levels` means: step 11, then `test.mjs`, then `check.mjs --walls`; nothing before it depends on the level lines. Of the stations `st2d.py` (tracks that end at a building) and `st6.py` (two raised Keio stations) read them: steps 4 to 8 below, if something has changed there, before step 11.

**Sheets of the survey that are cut (step 1).** At the edge of the survey area a sheet holds only the part with data; its tie point says where that part lies (some files give the middle, some the corner of the first cell: `floor()` of the offset in cells is right for both). Whoever lays every sheet at its north-west corner, as `st-levels` did, gets ground that is up to 300 m off: 463 of 1,686 sheets looked at, 135 map tiles. And the sheets kept in `st-viaducts/data/grd` are not whole: outside the corridor of the railways they are empty.

**Lean (`lean()` in `pick.mjs`).** `leancal.mjs` shows how wide a wall of known lean looks on the 0.5 m grid (made-up walls; with tile names the walls of those tiles).

## Stations

| # | Step | Reads | Writes | Time |
|---|---|---|---|---|
| 1 | `st2.py` (with `st1.py`) | tracks and scan points of `st-viaducts`, platforms of the map (walls 3) | `work/st1.pkl`, `work/st2.pkl`: outline at the right distance from the track, level = bed + height | 1 min |
| 2 | `st2b.py` | 1, table `HAND` | platforms drawn too far off, stations whose tracks have no height (table with source), the western Ome line on the ground of the elevation tiles | 30 s |
| 3 | `st2c.py` | 2, stops of `st-viaducts` | platforms for stops without one on the map | 15 s |
| 4 | `st2d.py` (with `back.py`, uses a part of `st2b.py`) | 3, scan points, raw map, `sd-levels/lines.ndjson`; tables `OWN`, `ADD`, `FALSE`, `MOVE`, `NOT`, `STOREY`, `UNDER`, `INSIDE`, `LONG`, `GRID`, `CAP`, `ASMAP`, `NOEDGE`, `FENCE` in it | tracks that end at a building carried on with the level lines; made platforms: outline of the map where it has one under another tag, false ones out, ends read off top views (`topv.py`), widths measured (`back.py`); outlines of the map mended: wrong storeys, platforms of underground lines, doubles, tracks inside buildings, tracks running through an outline (cut), outlines that keep away from their track (filled), outlines that end before the platform does (lengthened along the track where the scan shows floor or canopy, or by hand); sides closed by a fence; the log names every platform | 3 to 6 min |
| 5 | `st4.py` (with `st3.py`) | 4, scan points | roof stretches, walls behind, what is above | 1 min |
| 6 | `st5.py` | 5, map | names, track numbers, roofs of the map | 5 s |
| 7 | `st6.py` (with `floor.py`, `ringfix.py`) | 6, `sd-levels/lines.ndjson` for the raised Keio stations | `work/st6.json`: final outline (made simple: no doubles, spikes, notches or crossings; two platforms of one storey keep clear of each other), level, edges, doors | 40 s |
| 8 | `packst.mjs` | 7 | `out/data/stations/`, list of files in `out/js/stationdata.js` | 1 s |

## Tests and checks

| Script | What | Needs | Time |
|---|---|---|---|
| `test.mjs [data] [js]` | all files and readers, broken files, store without network, ground mesh, stations; exit code 1 = failed | result only | 10 s |
| `check.mjs [lines.ndjson] [--walls] [--list]` | platform edges against tracks (distance, side, level); walls against ways of the level model | result, level lines | 10 s, with walls 1 min |
| `count.mjs [--list]` | stations of the map with and without platforms | result, walls 3 | 2 s |
| `crossings.mjs [x_y …] [--list]` | ways of the map that run through a wall without an opening | result, walls 4 | 1 min |
| `ground.mjs [x_y …]` | ground beside walls (`field()`) against the 0.5 m grid | result, walls 1, 4, 5 | 3 min |
| `patch.mjs x_y [a b]` | ground mesh (`wallground.js`) on the lattice of the game: accuracy, gaps, common edges of cells, times | the same, `TW_REPO` | 20 s |
| `streets.mjs x_y [a b]` | the same with streets made level, next to what the game does today | the same | 20 s |
| `table.mjs`, `sttable.mjs` | the tables of `notes.md` | result | 15 s, 1 s |
| `gaps.py [m2]` | places inside Tokyo the survey leaves out (no walls there) | walls 1 | 3 min |
| `slices.mjs x_y [x_y ...]` | time of the ground mesh per cell and of its longest slice, streets level | the same, `TW_REPO` | 5 to 15 s a tile |
| `stairfit.mjs [stairs.ndjson] [--list]` | ends of the stairs on the ground (`sd-shapes/work/stairs.ndjson`) against the ground with walls; stairs through a wall without an opening | result, walls 5 | 20 s |
| `leancal.mjs [x_y …]` | see above | walls 1 | 10 s |

`topv.py out.png id,id,… [margin] [pkl]`: platforms seen from above in the frame of their track with the scan points (floor green, lower red, canopy blue) and the roofs and station outlines of the map; with `t<track>:<from>:<to>:<+ or ->` instead of an id any stretch of a track. `python back.py` alone tries the widths on the platforms the map does draw.

Pictures: `node wexport.mjs x z size | python wplot.py scale out.png` (walls of a place with sections), `node stexport.mjs NAME | python stplot.py out.png` (a station with sections and scan points), `node render.mjs lon lat size out.ppm [azimuth] [elevation] [raw]` (oblique view of the ground with walls; `raw` = the lattice of today).

Pictures from the street in a browser (`view3d/`; Playwright from `NODE_PATH`, three.js from `lib/` of the repository, `TW_REPO`): `node view3d/scene.mjs lon lat file.json [cells around]` builds what the implementer would build (lattice with walls as steps, streets made level by `beds()`, faces of the walls, houses as boxes), `node view3d/stscene.mjs file.json lon lat NAME` adds the platforms of a station; `node view3d/shot.mjs file.json name [x y z tx ty tz …]` takes the pictures `name_1.png` … beside the scene.

`node pack.mjs` and `node packst.mjs` write into `WALLS_DIR/out`: copy `data/walls` or `data/stations` and, if the list of files has changed, the line between `/*FILES*/` and `/*END*/` of `js/walldata.js` or `js/stationdata.js` into the repository, and raise the version in the address.
