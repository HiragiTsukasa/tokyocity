# cell-worker: the map cells are calculated in a worker

Branch `wt-cell-worker` (starts at the published state of items 3-4, 29bf321, `?v=5`). Task: the heavy calculations of
the map cells leave the main thread, with the same results. The branch is published alone as a small release.

Sections 1–6 describe the code as it is: they are the interface that the next builders rely on. Section 7: decisions and
measurements. STATE (what is done, what is left) is kept at the end.

## 1. Which module runs where

| module | runs in | what it does |
|---|---|---|
| `js/early.js` | main thread, before everything else | works out where the walk starts and starts the three map workers while the rest of the game is still being loaded |
| `js/celllink.js` `class CellLink` | main thread | starts the workers and connects them, notices when one ends, starts them again once, after that the builder runs on the main thread |
| `js/cellworker.js` | cell worker (module worker) | thin shell: messages in, messages out, slices of 12 ms so that news and cancels are heard |
| `js/cellbuilder.js` `class CellBuilder` | cell worker; main thread where there is none | holds map tiles, elevation (`js/terrain.js`), water (`js/water.js`), tracks (`js/tracks.js`); decides what is built next, builds it step by step (`_buildGen`), looks again when better data arrives |
| `js/cellmesh.js` | with CellBuilder | all geometry: ground, layers, roads, beds, water, banks, decks, piers, fences, buildings → typed arrays (`cell.meshes`) |
| `js/meshwriter.js` | with CellBuilder | the tools every builder of geometry uses: `GB` (vertex writer), `emit` (one writer → one mesh), `fillPoly`, `triangulate`, `hash2` |
| `js/surfaces.js` | both sides | codes and colours of the surface textures (`C`, `col`) |
| `js/water.js`, `tracks.js`, `beds.js`, `streets.js`, `opening.js`, `drape.js`, `terrain.js` | with CellBuilder | levels and shapes, as before |
| `js/lattice.js`, `levels.js`, `grid.js`, `step.js`, `config.js`, `geo.js` | both sides | free of state: the height surface, what lies on which level (`deckAt`, `bedAt`, …), the grid of the cells, the step clock |
| `js/cellpack.js` | both sides | a finished cell as one message (`KEEP`: what the main thread gets) |
| `js/world.js` `class World` | main thread | what is wanted (player, arrivals), the standing cells, all questions: heights, walls, decks, water, collision |
| `js/meshers.js` | main thread | textures, materials, shader patches; wraps the arrays of a cell into three.js geometries (`mountCell`) |
| `js/elevation.js` | main thread | `G.terrain`: elevation questions, answered from what the cells brought along |
| `js/tileworker.js`, `js/terrainworker.js` | own workers (classic) | download and decode; their answers go straight to the cell worker through a MessagePort, not through the main thread |
| `js/helperworker.js`, `js/helper.js` | helper worker (module worker) / main thread | paints the generated textures and the sign boards, works out where real models are opened over streets and tracks (`js/openings.js`). `ask(message)` gives a slip or `null`: whoever asks does it himself then |

Rules for everything that runs with CellBuilder:

- no `three`, no `document`, no `window`, no canvas; data comes in as arguments (`cell`, `tile`) or from the builder (`this`);
- loops that can take longer than 3 ms are generators that `yield` when `due()` (js/step.js) says so. In the worker that is
  what keeps cancelling quick, on the main thread (fallback) it is what keeps the frames short;
- the same input gives the same output (no `Math.random()`, no clock);
- one version query on every import (`?v=…`, as in `index.html`).

## 2. What a step gets, and in which order the steps run

`CellBuilder._buildGen(cell, tile)`:

`_heights` (levels of water, decks and tracks around the cell) → `_surface` (the ground: `cell.lat`) → `_openWater` → `_decks`
→ `_levels` → `_tracks` → `cell.over = _overhang` (what the neighbours lay on this cell) → `buildCellMeshes(cell)` (js/cellmesh.js)
→ `_collision(cell)` → `cell.tw.keep(cell)`. Then `_finishBuild` packs the record and sends it.

A new step is `yield* myStep(this, cell, tile)` in that list, in a module of its own. It can use

- `tile.data`: what js/tileworker.js made of the map tile (flat arrays, see its head). New data (structures) is loaded by the
  tile worker beside the tile and put into `data` as typed arrays (js/tileworker.js: `m.type === 'load'`; name their buffers in
  `transferList`, otherwise they are copied); it stays with the builder, the main thread never sees it. A file that is missing
  must not hold the tile up;
- `B._records(tile, gx, gy)`, `B._split(tile, records)`: ways, walks, areas, patches of any of the nine cells around;
- `cell.tw` (TileWater: `level`, `deck(di)`, `lifted(di, s)`, `crossing`, `inWater` …), `B.tracks`, `B.hydro.groundAt(x, z)`;
- `cell.lat.heightAt(x, z)` (after `_surface`), `cell.demY(x, z)` (elevation, also outside the cell), `cell.deckY`.

If something rests on data that has not arrived, set `cell.settled = false` and leave a probe (`cell.probes`,
`cell.deckProbes`, `cell.railProbes`): the cell is looked at again later and built again when something has moved.

`cell.mask` (what the ground opens for) is made at the start of `buildCellMeshes` from `cell.opening` and `cell.beds.cut`
(`{ rings, quads, edges }`): add the outline of stairs or of an underpass there, and write walls and floor into the
`elevated` mesh.

## 3. Meshes

What is written into one `GB` becomes one mesh = one draw call. Existing ones in `buildCellMeshes`:

| writer | mesh name | `mat` (js/meshers.js: `MATS`) | shadows | order |
|---|---|---|---|---|
| `gg` | `ground` | `ground`, or `cut` where the cell has a mask | receives | 21 |
| `sf` → draped into `gf` | `roads` | `flat` or `cut` | receives | 20 |
| `ge` | `elevated`: decks, girders, piers, walls, banks, beds, fences | `elevated` | receives, casts | 0 |
| `gb` | `buildings` (facade atlas) | `building` | receives, casts | 0 |
| `gw` | `water` | `water` | receives | 0 |

- To add to an existing mesh: write into its writer from a generator called in `buildCellMeshes`, at the place where the other
  bodies of that mesh are written: `yield* buildX(ge, cell)`. This costs no draw call; for structures (piers, stairs, walls,
  tunnels) it is the normal case.
- To add a mesh of its own (a material that does not exist yet):

      const g = new GB(false, 1024);              // true: facade texture coordinates, as for buildings
      buildX(g, cell);                             // positions local to the cell's centre (cell.ox, cell.oz) in x / z, absolute in y
      emit(cell, 'stairs', g, { mat: 'stairs', receive: true, cast: true });

  and an entry `stairs: M.stairs` in `MATS` of js/meshers.js. Nothing else: the arrays are packed, sent and wrapped by the
  shared code. A material is only known by its name on the worker's side.
- `GB`: `v(x, y, z, nx, ny, nz, r, g, b)`, `uv(i, u, v)`, `tri`, `quad`, `flatQuad`; `use(C.pillar)` before the vertices of a
  surface (it carries the texture code), `C` from js/surfaces.js, `col(0xrrggbb)` for a colour without a surface.
- What exists in js/cellmesh.js and can be used by a new module: `prep` + `ribbon` / `ribbonDown` / `wallStrip` (bands along a
  way), `railPiece` (railing), `pier`, `buildDeck`, `platePiece`: export what you need. That js/cellmesh.js then imports the new
  module, too, does no harm (nothing of either is used while they are being loaded).

## 4. Collision and walking

The questions stay on the main thread and are answered from what the cell brings along. A builder only fills lists:

- `cell.barriers.push({ pts, di, y })`: a line nobody passes. `y` (Float32Array, one height per point) = the height of its
  foot: who is more than 1.5 m below or 1 m above passes; without `y` it stands on the ground or on the deck `di`;
- `cell.columns.push({ x, z, ux, uz, nx, nz, a, w, … })`: piers and columns (rotated boxes, as js/cellmesh.js: `buildDeck` makes them);
- `cell.decks.push({ pts, ey, l, r, th, rail, path, rd } | { ring, y, th, … })`: something one stands on that is a roof for
  those below (levels: `World._decksAt`);
- `cell.buildings[i].minH`: parts that hang over a way (from 2.4 m up nobody bumps into them).

The grids over them (`cell._col`, `_fbb`, `_cbb`) are made by the shared step `_collision` afterwards.

## 5. What goes to the main thread

Only the fields named in `KEEP` (js/cellpack.js), without the keys in `LOCAL` of the records in them. To hand over something new:
put it on the cell and add its name to `KEEP`.

- plain data only: numbers, strings, booleans, `null`, arrays, plain objects, typed arrays. No functions, no class instances
  (exception: the height surface `Lattice`, which gets its methods back on arrival), no `Map` or `Set` (js/cellpack.js throws);
- typed arrays may be parts of larger ones (subarray): the packer copies them into one buffer and transfers that; the arrays of
  the meshes change hands without a copy;
- objects that appear twice in the record are one object again on the other side (a deck and its road, a fence in two lists).

Cost on the main thread, measured: 0.1–0.8 ms for the record of a cell (300–1100 objects), 5000 numbers more or less do not
matter, 1000 small objects cost about 0.5 ms.

## 6. For the branch `wt-roofs` (changes js/plateau.js)

(Done with the release gate, 2026-12-26: ../roofs.md, ../verify-cell-worker.md section 2.)

What a real model is opened for is no longer worked out in js/plateau.js but in js/openings.js, which runs in the helper worker and,
where there is none, on the main thread. When both branches are merged:

- changes of `Plateau._survey(t, i, ways, mapped)` belong into `survey(t, i, ways, mapped, stands)` of js/openings.js: same names,
  `this._standsOn(t, i)` → `stands(i)` (`null`: the triangles are not here, answer `MODEL` and they are sent), `this._stand` →
  `stand`, `this._cutsOf` → `cutsOf`, `this._passages` → `passages`, `this.G.world.cells.values()` → `ways.cells` (rectangles);
- everything new that `survey` reads (`ways.plats`) has to be added to `surveyJob` (packs a question) and `surveyAll` (unpacks it);
- what `survey` returns must be plain data; `C.tris` is not sent back (js/plateau.js gets the triangles itself, `_decide`);
- js/roofs.js must stay free of three.js, DOM and window: it then runs in the helper worker as it is.
- `_openAgain` is gone: a tile that comes in a sharper edition is opened *before* it is swapped in, in slices (`_preopen(p)`, js/plateau.js), and
  `_opened(t)` marks its height map afterwards. What the roofs branch adds in `_openAgain` belongs there:
  - per model, after `_cut` / `_raise` in `_preopen`: `this._frame(N, i, D)`; `plain: null` beside `res: null, lifts: null` in the copy `D`. Whatever
    else the branch changes in place in such a record (`C.roof`, `C.lines` …) has to be copied there as well: the tile on screen keeps its own;
  - `N` stands for the tile as it will be. It has `ox oz hm bld skc seat group meshes bids tix stale liner cut`, no `skirt`, `open`, `foot`, `cv` or `dip`: what
    `_frame` reads beyond that has to be added to it;
  - an opening that is taken back again (loop over `N.src`) has to undo what `_frame` has done, as `_close` does;
  - the loop over `t.foot` / `t.open` goes into `_opened`;
  - test: `.github/dev-tools/cells/reopen.txt` (an `--eval` for shot.js) lets all opened tiles come again and compares them with cuts made in one go.


Trial of the merge (wt-roofs at 01acbf4, nothing committed): git reports conflicts in 13 files, in most of them only because the query number was raised
beside changed imports. With one number in base, ours and theirs (`sed` over the three versions of a file, then `git merge-file`) only js/plateau.js (7 places) and js/meshers.js (1 place) are left to settle by hand.

## 7. Decisions and measurements

Decisions:

- **A second worker, not a larger tile worker.** Tile and elevation workers only download and decode; their answers go to the cell
  worker through a MessagePort. The map tiles are only held there, the elevation tiles too; the main thread holds the finished
  records and one patch of elevation (25.6 KB) per cell. All workers are started by the main thread, because Safari before 15.5
  cannot start workers from workers.
- **One packed record in both modes.** Without a cell worker the same builder runs on the main thread in slices (`import()` on
  demand) and its cells take the same way through `packCell` / `unpack`: there is one format to keep right.
- **A helper worker of its own** for textures, sign boards and openings: at the start the cell worker is the bottleneck.
- **What stays on the main thread:** the generator of the props (it asks the world and the real models at every step; ≤ 4 ms per
  frame), seating the real models, cutting their triangles (`_cut`, `_compile`), traffic. Seats and openings are worked out once per
  tile behind the title, when the ground under it has come in, not again with every cell.
- **Shader programs** are asked for behind the title (js/programs.js), also for the shadows, for materials that are not in the scene
  yet and for the reduction of photos; their variables are looked up there, too.
- **Signs of stations and rasters of the small map** are worked out in steps of a few ms.

Browsers: module workers: Chrome 80, Safari 15, Firefox 114; canvas in workers: Chrome 69, Firefox 105, Safari 16.4 (before that
the textures and boards are painted on the main thread behind the title); `modulepreload` is only a help (Safari 17, Firefox 115).
Where there are no module workers the main thread builds as before. (From general knowledge, not tried on devices.)

Main thread, 東京駅, phone profile, thread time until playable (`cw/tools/startcost.js`, two or three runs, one version after the other):

| | before | after |
|---|---|---|
| normal, thread time | 2.66–3.71 s | 0.95–0.99 s |
| 1.5 Mbit/s, page 4 × slower, workers not: thread time | 16.4 / 18.1 s | 7.8 / 7.6 s |
| the same: playable after | 41.3 / 50.7 s | 35.4 / 38.6 s |
| 1.5 Mbit/s, page **and** new workers 4 × slower (`SLOWCELL=4`), quiet machine: playable after | 24.8 / 26.1 / 25.7 s | 26.1 / 23.1 / 26.1 s |
| the same: all 16 cells stand after | 48.2 / 39.9 / 40.4 s | 27.2 / 24.1 / 27.3 s |
| the same: thread time until playable | 10.6–11.6 s | 4.7–5.6 s |
| first picture (東京駅, not slowed) | 1.7–2.4 s | 0.15 s |

The CPU throttling of the browser slows only the page itself down, not its workers. A phone is slow in both, so the rows with `SLOWCELL=4`
(cw/tools/slownet.js lets the cell and helper worker wait three times as long as they have worked) are the honest ones: there the time
until one can walk is about the same as before (download and the first nine cells decide it), what is gained is the free main thread
and the cells around. On such a link the start button of the title comes later (about 9 instead of 4 s), because map, elevation and
program share the line from the first moment.

Trip 東京駅 → 渋谷, 1.5 Mbit/s, everything 4 × slower: 29.2 / 23.6 / 19.4 s before, 27.6 / 24.4 / 23.8 s after (the last pairs on the quiet machine): not faster.

Walking (profile, ms per new cell, 銀座 600 m, not slowed): `World._tick` 301 → 10 (all frames of the walk; taking a cell over 3.6, its
message 1.7, wrapping it 0.3). Props 80 ms per cell in steps of at most 4 ms, as before.
Longest step with the page 4 × slower: three changes at the end brought it down.
- What was opened below in a real model is opened in its sharper edition in slices before the swap (`_preopen`). Longest step per tile, best of 6, not slowed,
  busy machine (`reopen_ms.sh`), before → after: 渋谷 14.6 → 7.9, 東京駅 9.2 → 4.5, 上野 7.3 → 5.7, 新宿 2.1 → 2.3 ms.
- Photos of real models of 0.4 million pixels and more come from the worker in strips of about 0.26 million pixels and go to the graphics card one strip at a
  time (`cutStrips` in js/plateauworker.js, `fillStrip` in js/plateau.js; WebGL 2 only, otherwise whole). `photosteps.js`, CPU 4 × slower, three runs each, alternating,
  whole → strips: longest upload step 64 / 58 / 110 → 9 / 30 / 45 ms (one earlier pair on a busy machine: 31 → 49), median of the longest per tile 12–26 → 8–12 ms. Price: a
  tile is shown later after it has arrived, median 0.5–0.9 → 1.1–1.6 s. The photos on the graphics card are bit for bit the same (13 photos, full size and reduced, `photocmp.sh`).
- Putting tiles on screen and their upkeep take turns once a frame has used 4 ms (`update`, `_part`): before, the steps of both and of the requests added up.

Walk of 300 m in 渋谷, CPU of the page 4 × slower, profile (`walkprof.js --cpu 4`, `longsteps.mjs`): longest stretch in one `update`, ms, published / new, last
pair (load 11 to 16, the quietest): world 49 / 19, props 77 / 39, real models 66 / 40, ui 35 / 26: none of the new above 50. The machine was never quiet, and these are wall times:
in the three other new runs with this frame order (load 15 to 24) real models had 2, 7 and 10 stretches above 50 (longest 61, 82, 144; published 9, 10 and 3, longest 149, 120, 108),
among them garbage collections of 27 to 82 ms. So: the target holds on a quiet machine as far as measured, one pair, and drawing itself (software GPU) is not counted.

Memory (`memproc.js`: heaps and arrays of page and workers after a garbage collection, 8 travels, iPhone profile, mean of the last
four): 239 → 250 MB (+4 %), the page alone 157 → 108 MB; private memory of the renderer process 619 → 595 MB, of the graphics process 192 → 211 MB (+10 %).

Same results: `same.mjs`, 16 places, 165 cells, 93.9 million values: identical (elevation facade of the main thread: ≤ 3e-7 m rounding).
Fields that no longer travel, because nobody asked for them: `roads/tracks/walks.parts`, `roads.elevRel`, `areas.nrm`, `shores.P`, `shores.room`.
Openings of real models: 149 tiles, 21,778 buildings at 8 places, no difference (`open_same.sh`). Signs of stations identical. Painted
textures identical, except the layer of the castle walls: the canvas of a worker smooths the edges of clipped shapes a little differently
(4 % of the values, at most 25 of 255).

Seen, and the same in the published version: the shadow of the player at 御茶ノ水 begins some centimetres behind his feet (shadow bias; his feet
are on the road to the millimetre).

## STATE

Done: everything in sections 1–7. Left: see the end of this list (kept current).

- [x] memory; late elevation, change of quality, data saver, loss of the network (`t_behave.js` 15 / 0); failing workers (`t_workers.js` 34 / 0); same results
- [x] gate programs on d3d49f6 or shortly before it: controls touch 19 / 0, keys 23 / 0; train 24 / 0; travel list 23 / 0; save 24 / 0; ramming 歌舞伎町 12 / 0; outages 89 / 0
- [x] on the final code (d3d49f6): map 81 / 0 (`gate_tools/t_map.js` expects five workers now), travel list 23 / 0, save 24 / 0, workers plain / classic / none / shut down 16 / 0,
  boots at 8 places on phone and desktop (`boots8.sh`) 16 of 16 without errors or warnings, pictures looked at; 1 km each from 渋谷 and 世田谷: the ground
  was there in every frame, `World` 0.07 ms per frame on average, 10.8 ms at most, 0 errors
- [x] second run (snapshot of 2270485, unless noted): street bot at the 8 areas: all within the baseline (渋谷 2 of 3 allowed, 奥多摩 1 of 1, else 0); crossing test over 110 map tiles, 14,623 walks:
  published and new code word for word the same (`xpc.sh`; 188 blocked in both; fences count here, unlike in the gate's own run: 182)
- [x] ramming 道玄坂: 11 / 1. The FAIL is in the published code as well: at the corner (−6308.77, 2632.6) of a real model the path cuts 6 to 14 cm through the drawn wall
  (seen in 1 of 1 repeated runs of the published code, the release gate had passed it once). 60,000 collision answers there and around: same checksum in both. Not repaired here
- [x] `_openAgain` split (7c58060): 25 opened tiles in 上野 and 新宿 let come again: meshes identical to cuts made in one go (`reopen.txt`); with this code 16 of 16 boots without errors
- [x] third run (snapshot s22 = 426ada8): photos in strips, taking turns; see "Longest step" above. Checks on it: 16 of 16 boots at 8 places on phone and desktop without errors or
  warnings; `t_behave.js` 16 / 0, `t_workers.js` 34 / 0, train 24 / 0, travel list 23 / 0, outages 89 / 0; 18 opened tiles in 上野 and 新宿 let come again: identical
  (`reopen.txt`, wait 60 s: after 9 s there are no opened tiles yet and the test says nothing). Not repeated: street bot, crossings, `same.mjs` (only js/plateau.js and js/plateauworker.js changed)
- [ ] nothing was tried on a real device, nor the walk at 4 × on a really quiet machine
- [ ] merge origin/main once the roofs release is published (section 6; at 22:07 UTC it was still 29bf321)

Not pushed since d3d49f6: struct-heights has pushed to the shared branch. It takes the local branch `wt-cell-worker`.

Scratch tools: `/tmp/claude-0/s/543019230490/scratchpad/cw/tools` (copies in `.github/dev-tools/cells/`), walk with timings per module: `cw/fp`
(copies in `.github/dev-tools/cells/walk`).
