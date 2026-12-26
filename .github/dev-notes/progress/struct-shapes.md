# struct-shapes: the bodies of viaducts, expressways, bridges and raised stations

Hand-over log of this step (roadmap 5). Go-ahead of the owner: `../decisions.md` (23 Dec 07:18, 26 Dec 01:16 「順次5番を進めて」), checked in the coordinator's transcript at the start of this run.
Checkout: `/tmp/claude-0/s/543019230490/scratchpad/wt/struct-shapes` (branch `wt-struct-shapes`, never pushed itself; milestones go to `claude/dazzling-albattani-mkq9ta`), from 044b96f (`?v=7`).
Scratch: `/tmp/claude-0/s/543019230490/scratchpad/ss/` (`tools/`, `out/` = pictures and results, `base/` = snapshot of 044b96f for comparisons).

## Who draws what (for struct-levels and struct-walls, who work beside this)

| Thing | Who | Where |
|---|---|---|
| Bodies of decks of the classes rail, road, motorway, monorail in the tile files (slab, side walls, noise barriers, girders, arches, frames, piers, abutments), the survey models of `T.meshes` | struct-shapes | `js/spans.js`, into the mesh `elevated` of the cell; details into meshes `spandetail` |
| Decks of the class `foot` (footbridges, pedestrian decks), stairs, lifts | struct-levels | their writer; `js/spans.js` skips `cls === 'foot'`; `buildSpan` of js/cellmesh.js is untouched for paths |
| Landmark bridges (`data/struct/landmarks`), also those that are footbridges (桜橋 …) | struct-shapes | `js/structures.js` (main thread) |
| Track on a deck: ballast, slab track, guideway, nothing on a monorail beam | struct-shapes | `trackForm()` of `js/spans.js`, asked by `buildRoad` of js/cellmesh.js |
| Retaining walls, banks | struct-walls | – |

## How it works

- `js/spans.js` (cell worker or main thread, no three.js):
  - `planSpans(builder, cell)`: a step of `CellBuilder._buildGen` before `buildCellMeshes`. `cell.spans = { T (t.shapes of the tile of the cell), P (the struct page), bents, meshes, under, roofs, n }`; fills `cell.columns` (columns, walls between arches, abutments of the data: box a × b up to the head of the support).
  - `spanOwns(cell, p)`: true when the data has a slab under at least half of the sample points of the deck part p (`P.deckAt`, tolerance 1.4 m) or a landmark / survey model owns it (`T.owner`). Then `buildSpan` (js/cellmesh.js) draws nothing: the old plain slab, the piers every 28 m and the parapet by hash stay only where the data has nothing (no file, file too late, the 0.02 % of the lines without a floor). The same for the slab of `buildTrack` kind `air`.
  - `trackForm(cell, rd)`: `'ballast' | 'slab' | 'beam' | 'guideway'` from the deck under the middle of the part (class monorail → beam; name ゆりかもめ / 舎人ライナー … → guideway; a list of lines with slab track).
  - `buildSpans(ge, cell)`: called in `buildCellMeshes` right before the mesh `elevated` is emitted, and it has to stay the last writer of that mesh. One body for every span of the data that starts in the cell (a bent belongs to the cell of its middle, the span to the bent it starts from).
  - `nearPart(cell)`: after `emit`: marks in the mesh record where the part for near by begins (`near`) and where the roofs over platforms lie (`roofs`, `roofEnd`); `mountCell` (js/meshers.js) copies them to `mesh.userData`.
- The mesh `elevated` of a cell is laid out as `[roofs over platforms][everything else][what is seen from near by only]`. No draw call is added for either: js/structures.js sets the draw range (`start` behind the roofs when a real model holds all of them, `count` up to `near` when the camera is more than 70 m from the cell).
- `js/platforms.js` (cell worker): platforms of raised stations from `t.stations` (see below).
- `js/structures.js` (main thread, `G.structures`): landmark bridges by distance (a `TWStruct.page()` of its own), the draw ranges above, `modelRoof(x, z)`, boxes of landmark piers added to `cell.columns`.
- Texture layers appended in `js/surfaces.js` / `js/textures.js`: `GROUND.BRICK = 11` (3.2 m), `GROUND.STEEL = 12` (4 m, laid by tuv: upper half riveted, lower half welded), `GROUND.FORM = 13` (4 m, formwork concrete); `GROUND.COUNT = 14`. `surfaceTint(code, hex)` gives a colour of any hex for a layer.

## Roofs over platforms: one source (for struct-roofs)

`Structures.modelRoof(x, z)` in js/structures.js is THE one function that decides. Today: `plateau.enabled && (plateau.openAt(x, z) || plateau.heightAt(x, z) >= 0)`, asked once a second for a place under every piece of roof that js/platforms.js made from `p.roofs` (the middle of the platform at the middle of the piece). Where it says yes the triangles of that piece are not drawn (all pieces of a cell held: the draw range starts behind them; some: their indices are folded onto one corner and unfolded when the model goes). js/platforms.js builds no roof either where a thin roof of the map (`estimated`, `minH > 2.4`, thinner than 0.5 m: `buildShelter` of js/cellmesh.js) covers that place. To switch the rule over, change `modelRoof` only.

## Interfaces for later steps

- Roadmap 7 (shops under viaducts): `cell.spans.under` (in the worker, at mesh time): one record for every brick arch: `{ kind: 'arch', x, z, dx, dz (along the line), clear (m between the piers), depth (m through the viaduct), y0 (ground), y1 (crown), spring, state: 'open' (a way of the map passes) | 'closed' (a recessed front is drawn), line, sides (bit 1 left, 2 right: which faces are free) }`. The front is one polygon per free side, 0.45 m behind the face, in `archSpan` of js/spans.js: replace it there. `cell.spans` is not sent to the main thread (js/cellpack.js KEEP); add `spans` there with a slim copy when the main thread needs it.
- Roadmap 12–13 (stations): js/platforms.js `raised(cell, S)` lists the platforms a cell builds (`p` of js/stationdata.js with all its numbers, `H` height over the bed). Floors are closed (holes of the outlines are not cut), every edge without a track has a wall of 1.15 m (or up to `p.back`), so nothing is open and no stair leads anywhere. Platforms on the ground keep the flat walkable area of the map (0.156 m): raising them needs the way up.

## Log

- 26 Dec 02:45 UTC started on 044b96f, reading (README, structures-data.md, struct-merge.md, struct-heights.md, terrain-water.md, verify-b.md, open-issues.md, st-viaducts.md, st-bridges.md, shapes/notes.md, the audit file `shape-audit/for-struct-shapes.md`: J07, J16, J18, J19). No earlier run of this task.
- Baseline of 044b96f (desktop 1280 × 720, preset mid, the view after the start): 東京 110 calls / 248,034 triangles, 秋葉原 114 / 322,957, 日本橋 84 / 333,409, 渋谷 123 / 401,564, 箱崎 73 / 163,667 (`ss/out/base_mid.ndjson`).
- First version of `js/spans.js`, `js/structures.js`, three texture layers, hooks in cellbuilder / cellmesh / cellworker / main. First pictures at 有楽町: brick arches with fronts, Shinkansen rigid frame from below.
- 03:10–03:50 UTC decisions after the first numbers: (1) no draw call of its own for what is seen from near by only and for the roofs over platforms: both are ranges of the index buffer of the mesh `elevated` (roofs at its head, details at its tail), `js/structures.js` sets the draw range; (2) a landmark casts a shadow only when it is the nearest and within 150 m, landmarks beyond the fog are shown only when no house hides them and at most two at a time; (3) columns of the data that are only assumed (`src: 'assumed'`) and stand in a carriageway or on a track of the map are left out, measured piers stay where the data has them; assumed frame columns are kept inside the width of their own deck and out of the room under a brick arch of the neighbouring deck (有楽町); (4) platforms are built for raised stations only (`js/platforms.js`); a platform on the ground keeps the flat walkable area of the map until roadmap 12–13 builds the way up; (5) the averages of the three new texture layers in `GROUND_AVG` are the ones measured in the page (the warning of js/meshers.js about the colours is gone).
- 03:50 UTC what looks down was nearly black and brown (the hemisphere light from below is 0x8f8676 × 1.55, a tenth of the light on top): `Pen.face` in js/spans.js lifts and un-browns the colour of faces that look down (× 1.6 / 1.85 / 2.4). Not a change of the light.
- 03:56 UTC first milestone committed (0aa0f60), merged with the shared branch; the push was refused (struct-levels had pushed stairs, footbridges, low ways): merged again (706c7c0), conflicts in js/cellworker.js (both import lists kept) and js/surfaces.js (`surfaceTint` of this work and `paint` of struct-levels both kept). `buildSpans` is still the last writer into the mesh `elevated`.
- Numbers of the first version against 044b96f (desktop, preset mid, the largest of eight directions; draw calls / triangles): 東京 119 / 295,313 → 116 / 328,926; 秋葉原 127 / 349,383 → 123 / 350,324; 日本橋 101 / 414,991 → 110 / 427,134; 渋谷 121 / 433,308 → 122 / 440,940; 箱崎 97 / 235,298 → 97 / 241,956. To be measured again on the merged tree against the shared head without this work (`ss/base2` = 17b06ee).

## Tools (scratch, `ss/tools/`)

- `probe.mjs x z [r]`: what the shipped files hold around a place. `ll.mjs lat lon` / `-w x z`. `mk.mjs out.json tag name:lat:lon[:cls[:nameRegexp]] …`: a job with four views (eye level 35 m beside, from below, 60 m beside, from above) of the nearest support of that class.
- `look.js job.json` (ROOT = checkout): boots at each place, waits until settled, writes draw calls, triangles, triangles of the meshes `elevated` and `spandetail`, errors, and a picture for each view to `ss/out/<tag>_<place>_<k>.png`, one line of JSON per place in `ss/out/<tag>.ndjson`. Uses the harness of the gate (`scratchpad/gate/tools/g.js`, cached real responses).
