# perf-cells: less computing and less memory in the cell worker, same output

Started 2026-12-28 00:40 UTC. Checkout: scratchpad/wt/perf-cells (branch wt-perf-cells). Tools: scratchpad/perffix/perf-cells
(at the end also in .github/dev-tools/perf/): cells.mjs (cpu / sum / prof / mem), chk.sh (checksums against 246ce21), ab.sh (CPU of
74a3aff, 246ce21 and this tree in turn), alloc.mjs (bytes allocated per function), agg.py and files.py (profiles).

## Rules
- Same output, bit for bit: 189 cells at eleven places against the reference of 246ce21. Visiting order and tie-breaks stay.
- A hot loop inside a generator that runs once per cell stays in the slowest tier of the engine: such loops go into plain functions.

## Done (all with the same output: 189 of 189 cells; the texture sets byte for byte)
- Opening of the ground, streets, water, beds, lattice, walls, texture pixels: hot loops out of the generators into plain functions.
- Looked at once and remembered: latitude (js/terrain.js), pieces of walls per pixel square (js/walldata.js), banks of the cell asked
  for last (Hydro.cook, forgotten when a map tile goes), decks near a square of 32 m (TileWater.beside), marks of the wall squares
  (js/cellwalls.js), feet of the stairs of a tile (js/lowways.js), lattice coordinates of the wall triangles (js/drape.js).
- Only what is near is tried: bounds before exact tests in js/streets.js (_beside, _beneath, _strip), js/beds.js, js/railhouses.js,
  js/stairs.js, js/terraces.js, js/housetops.js, js/wallground.js, js/lowways.js, TileWater.slab.
- js/grid.js sq(u, v): keys of look-up squares as small whole numbers (KEYM keys are heap numbers).
- js/wallground.js: merge sort on typed arrays instead of sort with a comparison, triangles straight into a typed array.
- js/meshwriter.js: in a worker finished writers leave their room to the next ones (free()).
- js/cellbuilder.js rest(), called by js/cellworker.js after 2.5 s without work: scratch arrays, spare room of the writers and the
  records of the ways (tile.recs, read from the tile's data again) are given back; a cell that stands keeps only the heights of its
  surface, not normals and blocks. Building every cell from that state gives the same 189 cells (REST=1 bash chk.sh) and costs
  about 20 ms a cell more, once after each rest.

## What was found
- An arrival outside the modules of roadmap 5 costs no more than in the published version now (need.py: profiles of both, time in
  and below modules that the published version does not have). The rest IS those modules: walls and terraces from the survey
  (cellwalls, wallground, walldata, wallfaces, wallsquares), bodies of bridges (spans), stairs, low ways, houses at tracks, skirts.
- Half of a cold arrival is the engine starting up on new code (interpreter, compiling: twice as many functions as before), and the
  second round in the same process takes a bit over half. Object shapes made alike (all fields of a way named at the start) did not
  help: 298 -> 284 deoptimisations, no time won; not kept. V8 flags, fewer steps: no gain either.

## Tools
.github/dev-tools/perf/cells/ (paths of the scratchpad inside): cells.mjs (cpu / sum / prof / mem), chk.sh, ab.sh (paired CPU),
prof.sh + agg.py / self.py / lines.py / sub.py / inc.py / need.py, alloc2.mjs (bytes per function), held2.mjs (who holds memory),
tex.mjs (texture sets), dm.mjs + dm.py (deoptimisations), lane.sh + tab.py (paired harness runs).
