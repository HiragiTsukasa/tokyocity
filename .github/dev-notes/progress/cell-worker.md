# cell-worker: the map cells are calculated in a worker

Branch `wt-cell-worker` (starts at the published state of items 3-4, 29bf321, `?v=5`). Task: the heavy calculations of
the map cells leave the main thread, with the same results. The branch is published alone as a small release.

STATE is kept at the end of this file. Everything above it is the interface that the next builders rely on.

## 1. Which module runs where

| module | runs in | what it does |
|---|---|---|
| `js/cellworker.js` | cell worker | thin shell: messages in, messages out, slices of 12 ms so that news and cancels are heard |
| `js/cellbuilder.js` `class CellBuilder` | cell worker; main thread when no worker can be started | holds map tiles, elevation (`js/terrain.js`), water (`js/water.js`), tracks (`js/tracks.js`); decides what is built next, builds it step by step (`_buildGen`), looks again when better data arrives |
| `js/cellmesh.js` | with CellBuilder | all geometry: ground, layers, roads, beds, water, banks, decks, piers, fences, buildings → typed arrays |
| `js/water.js`, `tracks.js`, `beds.js`, `streets.js`, `opening.js`, `terrain.js` | with CellBuilder | levels and shapes, as before |
| `js/lattice.js`, `drape.js`, `step.js`, `config.js`, `geo.js`, small functions of `beds.js` / `water.js` (`bedAt`, `deckAt`) | both sides | free of state |
| `js/world.js` `class World` | main thread | what is wanted (player, arrivals), the standing cells, all questions: heights, walls, decks, water, collision |
| `js/meshers.js` | main thread | textures, materials, shader patches; wraps the arrays of a cell into three.js geometries |
| `js/tileworker.js`, `js/terrainworker.js` | own workers | download and decode; their answers go straight to the cell worker through a MessagePort, not through the main thread |

Rules for everything that runs with CellBuilder:

- no `three`, no `document`, no `window`, no canvas; data comes in as arguments (`cell`, `tile`, or the builder `B`);
- loops that can take longer than 3 ms are generators that `yield` when `due()` (js/step.js) says so. In the worker that is
  what keeps cancelling quick, on the main thread (fallback) it is what keeps the frames short;
- the same input gives the same output (no `Math.random()`, no clock);
- one version query on every import (`?v=…`, as in `index.html`).

## 2. What a step gets, and in which order the steps run

`CellBuilder._buildGen(cell, tile)`:

`_heights` (levels of water, decks and tracks around the cell) → `_surface` (the ground: `cell.lat`) → `_openWater` → `_decks`
→ `_levels` → `_tracks` → `cell.over` (what the neighbours lay on this cell) → `buildCellMeshes(cell)` (js/cellmesh.js)
→ `_collision(cell)` → the record is packed and sent.

A new step is `yield* myStep(B, cell, tile)` in that list, in a module of its own. It can use

- `tile.data`: what js/tileworker.js made of the map tile (flat arrays, see its head). New data (structures) is loaded by the
  tile worker with the tile and put into `data` as typed arrays; it stays with the builder, the main thread never sees it;
- `B._records(tile, gx, gy)`, `B._split(tile, records)`: ways, walks, areas, patches of any of the nine cells around;
- `cell.tw` (TileWater: `level`, `deck(di)`, `lifted(di, s)`, `crossing`, `inWater` …), `B.tracks`, `B.hydro.groundAt(x, z)`;
- `cell.lat.heightAt(x, z)` (after `_surface`), `cell.demY(x, z)` (elevation, also outside the cell), `cell.deckY`.

If something rests on data that has not arrived, set `cell.settled = false` and leave a probe (`cell.probes`,
`cell.deckProbes`, `cell.railProbes`): the cell is looked at again later and built again when something has moved.

## 3. Meshes

`buildCellMeshes(cell)` hands out writers (`GB`: `v(x, y, z, nx, ny, nz, …)`, `tri`, `quad`, `ribbon` … as before). What is
written into one writer becomes one mesh = one draw call:

| writer / mesh | material (js/meshers.js) | shadows | order |
|---|---|---|---|
| `ground` | ground, with the mask of the openings where there are any | receives | 21 |
| `roads` | flat layers on the ground | receives | 20 |
| `elevated` | elevated: decks, girders, piers, walls, banks, beds, fences | receives, casts | – |
| `buildings` | building (facade atlas) | receives, casts | – |
| `water` | water | receives | – |

- To add to an existing mesh: write into its writer from a generator called in `buildCellMeshes`, at the place where the other
  bodies of that mesh are written: `yield* buildX(cell, E)`.
- To add a mesh of its own (a material that does not exist yet): `emit(cell, 'name', gb, { mat: 'name', cast, receive, order })`
  in js/cellmesh.js and an entry `name: material` in `MATS` of js/meshers.js. Nothing else: the arrays are packed, sent and
  wrapped by the shared code. A material is always known by its name on the worker's side.
- Colours: `col(hex)` gives the linear bytes for a vertex; surfaces of the ground family take theirs from the averages of
  the generated textures (`setupSurfaces`), which are sent to the worker before the first cell is meshed.

## 4. Collision and walking

The questions stay on the main thread and are answered from what the cell brings along. A builder only fills lists:

- `cell.barriers.push({ pts, di, y })`: a line nobody passes. `y` (Float32Array, one height per point) = the height of its
  foot: who is more than 1.5 m below or 1 m above passes; without `y` it stands on the ground or on the deck `di`;
- `cell.columns.push({ x, z, … })`: piers and columns (rotated boxes, as js/cellmesh.js `pier` makes them);
- `cell.decks.push({ pts, ey, l, r, th, rail, path, rd } | { ring, y, th, … })`: something one stands on that is a roof for
  those below (levels: `World._decksAt`);
- `cell.buildings[i].minH / pass`: parts that hang over a way.

The grids over them (`cell._col`, `_fbb`, `_cbb`) are made by the shared step `_collision` afterwards.

## 5. What goes to the main thread

Only the fields named in `KEEP` (js/cellbuilder.js). To hand over something new: put it on the cell and add its name there.

- plain data only: numbers, strings, booleans, `null`, arrays, plain objects, `Map`, typed arrays. No functions, no class
  instances (exception: the ground surface `Lattice`, which gets its methods back on arrival);
- typed arrays may be parts of larger ones (subarray): the packer copies them together into a few buffers and transfers those;
- objects that appear twice in the record are one object again on the other side (a deck and its road, a fence in two lists).

Cost on the main thread, measured: 0.2–0.8 ms for the record of a cell (300–1100 objects), 5000 numbers more or less do not
matter, 1000 small objects cost about 0.5 ms.

## STATE

2026-12-25 12:50 UTC: sections 1–5 are the design the code is being changed to; not in the code yet. Names may still change
until the first milestone is committed (see the log of commits: the subject says so).
