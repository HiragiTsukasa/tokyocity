# struct-shapes: the bodies of viaducts, expressways, bridges and raised stations

Hand-over log of this step (roadmap 5). Go-ahead of the owner: `../decisions.md` (23 Dec 07:18, 26 Dec 01:16 「順次5番を進めて」), checked in the coordinator's transcript at the start of this run.
Checkout: `/tmp/claude-0/s/543019230490/scratchpad/wt/struct-shapes` (branch `wt-struct-shapes`, never pushed itself; milestones go to `claude/dazzling-albattani-mkq9ta`), from 044b96f (`?v=7`).
Scratch: `/tmp/claude-0/s/543019230490/scratchpad/ss/` (`tools/`, `out/` = pictures and results, `base/` = snapshot of 044b96f for comparisons).

## Who draws what (for struct-levels and struct-walls, who work beside this)

| Thing | Who | Where |
|---|---|---|
| Bodies of decks of the classes rail, road, motorway, monorail in the tile files (slab, side walls, noise barriers, girders, arches, frames, piers, abutments), the survey models of `T.meshes` | struct-shapes | `js/spans.js`, into the mesh `elevated` of the cell; what is seen from near by only is the tail of the same mesh |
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

`Structures.modelRoof(x, z)` in js/structures.js is THE one function that decides. Today: `plateau.enabled && (plateau.openAt(x, z) || plateau.heightAt(x, z) >= 0)`, asked four times a second for a place under every piece of roof that js/platforms.js made from `p.roofs` (the middle of the platform at the middle of the piece, a piece every 14 m at most). The pieces lie at the head of the index buffer of the mesh `elevated` (`mesh.userData.roofs` = `[x, z, from, to]` for each piece, `roofEnd`). Those a model holds are moved to the very front and the draw range starts behind them: they are not drawn and cost nothing; when a model comes or goes the order is made again. Between the arrival of a real model and the next look (a quarter of a second) both can be seen; never longer. js/platforms.js builds no roof either where a thin roof of the map (`estimated`, `minH > 2.4`, thinner than 0.5 m: `buildShelter` of js/cellmesh.js) covers that place. To switch the rule over, change `modelRoof` only: nothing else asks.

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
- 04:20 UTC merged tree against the shared head without this work (`ss/base2` = 17b06ee), desktop, preset mid, largest of eight directions, draw calls / triangles: 東京 120 / 323,676 → 124 / 380,259; 秋葉原 128 / 364,178 → 132 / 377,810; 日本橋 109 / 430,848 → 119 / 443,545 (**+10, over the limit of 8**: not the landmarks, they are 1 to 2 calls; looked for in the bounding spheres of the meshes `elevated`); 渋谷 125 / 464,714 → 124 / 470,418. Roof pieces that a model holds were still counted (their indices folded): now they lie at the head of the roof block and the draw range starts behind them.
- Piers against the data in the running game (`ss/tools/pier.js`, every column of the shipped files in the loaded cells against the nearest collision box): 有楽町 644 columns, 595 exactly at the place of the data (0.00 m), 49 assumed frame columns moved by up to 2.5 m or left out by the two rules above; none in a carriageway, none on a track. 日本橋 497 columns, 462 exact, 35 moved; 14 assumed columns stood up to 0.5 m inside the edge of a carriageway as the game draws it (the data had not marked them): `settle()` now moves such a column under its deck by up to 2.5 m or leaves it out.
- Ramming with the real keyboard (`ss/tools/ram.js`; known answer first: with the boxes taken away all 4 of 4 are found inside): 有楽町 10 of 10 stopped at 0.35 m (the radius of the walker), free to walk back; 日本橋 10 of 10.
- 04:35 UTC passability bot (`fxt/tools/pass_all.sh`, old = `ss/base2`, new = this tree): 有楽町 A 4 of 416 streets stalled / B 12 of 330 in both; 秋葉原 A 2 of 917 / B 2 of 732 in both; 中目黒 A 0 of 482 / B 0 of 428 in both. On the way there: the first new run had 8 more stalled streets at 中目黒 and 1 at 秋葉原 in bot A, the one that asks without a height: all of them street bridges over 目黒川 and 神田川, whose abutment boxes stand under the roadway. Two changes: an abutment whose top the ground behind it reaches and that has water or ground as high in front gets no box (`buried()` in js/spans.js); and `World._columnPush` gives whoever asks without a height the floor of `floorY` there, so that a pier under the bridge he stands on does not stop him (js/world.js, one line; a walker with a height is treated as before).
- 05:05 UTC pictures at 21 places (`ss/out/f20_<place>_sheet.png`, views: eye level, beside, from below, 60 m beside, from above; 0 errors, 0 warnings in all 21 boots). What is seen, and what differs from the real place:

| Place | Seen | Differs from the real place |
|---|---|---|
| 有楽町 | red brick arches along the west side, vault laid in brick, platforms with roofs from above | the fronts in the arches are blind walls (restaurants: roadmap 7); eye-level view hits a house |
| 新橋 | brick arches with blind fronts beside a concrete T pier and the later viaduct | the same; the station hall is the blurred real model |
| 神田 | brick walls with arches, concrete piers, the second deck of the 上野東京ライン above the Shinkansen | brick only on the piers the data marks; steel girder over the street is a plain plate girder |
| 秋葉原 | high rigid frame of the 総武線 with rows of columns and beams | hidden between the real models of the station; soffit was darker than the beams (colour changed afterwards) |
| 中目黒 | RC viaduct on T piers with hammerheads, side walls with panels | nothing below it (shops: roadmap 7) |
| 渋谷 | 山手線 viaduct on wall piers, wide slab | undersides looked like plywood (tan): the lift clipped, fixed afterwards (汐留 shows the result) |
| 赤羽 | tall Shinkansen rigid frame, two rows of columns, beams, walls | drain pipes read as hanging rods from far |
| 日本橋 | the C1 on its piers in the river, steel girders, the stone bridge with pillars and lamp posts below | stone has no joints (one colour per part); statues are simple blocks |
| 箱崎 | stacked decks on tall piers with two hammerheads | the automatic view from beside lies under the ground |
| 天王洲アイル | two slim monorail beams on T piers, open between; expressway beside | the station is the real model |
| 有明 | elevated road on portal frames | a grass bank of a ramp with a saw-tooth edge (terrain, not this work) |
| 多摩センター | station box on columns, monorail beams on T piers leaving it | undersides of the foot decks (struct-levels) are brown |
| 汐留 | ゆりかもめ: smooth concrete guideway, no ballast, single columns; undersides neutral grey | – |
| 永代橋 | blue tied arch over the 隅田川, seen from the bank | the real rib is a solid plate, here a lattice between two chords |
| 清洲橋 | blue suspension bridge, two towers, chains with hangers | piers are plain boxes; chains are thin lines |
| 勝鬨橋 | two tied arches, flat bascule span between, four houses on the piers | plain forms at the piers |
| 吾妻橋 | three red deck arches, the 6号 expressway on piers behind | – |
| 聖橋 | concrete arch over the valley with 神田川 and the tracks | the side view of the tool lies inside the wall |
| レインボーブリッジ | from お台場, 1.5 km away and beyond the loaded cells: approach viaduct and deck in the haze; from above: towers, cables, hangers | no eye-level picture from the beach (the view hit a wall) |
- 05:10 UTC merged the work of struct-walls (db667bd: retaining walls, five more texture layers behind BRICK / STEEL / FORM, changes in js/world.js and js/meshers.js) without conflicts: 4e75330, `?v=7` everywhere, boots at 東京, 有楽町, 日本橋 with 0 errors, pushed. The shared head now holds this work, so the cost pair is taken from two commits on the same base: `ss/pre` = 30814c3 (this work before that merge) against `ss/base2` = 17b06ee (the same without it).
- Piers again after the rules for carriageways (`ss/tools/pier.js` counts a column only when a box still stands at the place of the data): 日本橋 497 columns, 435 exact, 62 assumed moved or left out, in a carriageway 0 (14 cleared), on a track 0; 東京 1,213 columns, 1,111 exact, 102 moved or left out, in a carriageway 0 (11 cleared), on a track 0; 秋葉原 931 columns, 925 exact, 42 measured piers of the 首都高速1号上野線 in the band of 昭和通り (real places, kept: open issue 20).
- 05:50 UTC **cost, final pair** (`ss/pre` = 30814c3 against `ss/base2` = 17b06ee; desktop 1280 × 720, preset mid, cars, people and trains hidden so that two runs can be compared: with them one sample differs by ± 5 calls, which is what the «+10 at 日本橋» of 04:20 was):

| Place | view after the start, calls / triangles | largest of 8 directions, calls / triangles | change of the largest | largest change in one direction |
|---|---|---|---|---|
| 東京 | 105 / 293,123 → 101 / 326,117 | 115 / 319,706 → 115 / 364,049 | +0 / +44,343 | +1 / +57 k |
| 秋葉原 | 123 / 346,230 → 124 / 361,205 | 122 / 347,917 → 123 / 356,325 | +1 / +8,408 | +3 / +14 k |
| 日本橋 | 82 / 332,882 → 83 / 335,329 | 108 / 415,388 → 110 / 418,555 | +2 / +3,167 | +2 / +6 k |
| 渋谷 | 115 / 399,650 → 115 / 405,785 | 116 / 445,716 → 116 / 451,945 | +0 / +6,229 | +1 / +10 k |
| 箱崎 | 67 / 154,284 → 73 / 186,750 | 92 / 222,234 → 92 / 229,462 | +0 / +7,228 | +8 / +32 k |

  Limits: 8 calls and 60,000 triangles: kept at all five (箱崎 reaches +8 calls in one direction, towards the landmark bridges of the 隅田川). At 日本橋 the meshes `elevated` cost the same calls old and new in every direction (8, 3, 7, 7, 6, 8, 8, 8), the landmarks 1 to 2.

## Tools (scratch, `ss/tools/`)

Environment: `export NODE_PATH=$(npm root -g) NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1`; `ROOT` = the checkout that is served. All of them use the harness of the gate (`scratchpad/gate/tools/g.js`, cached real responses) and write one line of JSON per place.

- `probe.mjs x z [r]`: what the shipped files hold around a place. `ll.mjs lat lon` / `-w x z`. `flags.mjs`: census of the columns of all 311 tiles by kind, source and flag. `plat.mjs`: the raised platforms of a station.
- `mk.mjs out.json tag name:lat:lon[:cls[:nameRegexp]] …`: a job with views (eye level 35 m beside, from below, 60 m beside, from above) of the nearest support of that class.
- `look.js job.json`: boots at each place, waits until settled, writes draw calls, triangles, triangles of the meshes `elevated` (and of their part for near by), errors, a picture for each view to `ss/out/<tag>_<place>_<k>.png`, a line in `ss/out/<tag>.ndjson`. Options of a job: `turn` (eight directions), `still` (cars, people and trains hidden before counting: without it two runs differ by ± 5 calls), `share` (calls without the landmarks, without the meshes `elevated`), `eval`. `sheet.py <tag>`: contact sheets.
- `ram.js <name> <lat> <lon> [count]`: runs with the real keyboard into boxes of `cell.columns` from a free side, looks after every frame (never deeper than 5 cm inside, free to walk back). `BREAK=1`: the known answer (boxes taken away: everybody is found inside). `LM=1`: the piers of landmark bridges only.
- `pier.js <name> <lat> <lon>`: every column of the shipped files in the loaded cells against the nearest collision box (distance), against the carriageways and tracks of `cell.roads` (`cleared` = the data has the column in a carriageway and its box has been moved away or left out).
- `steps.js <tag> <lat> <lon>`: phone profile, CPU 4 times slower: the longest calls on the main thread of `world._take`, `world._tick`, `plateau.update`, `structures.update`, `render`, during the start and during six jumps of 120 m.
- Passability: `scratchpad/fxt/tools/pass_all.sh <tag> area:lat:lon …` (bot A asks without a height, bot B walks real steps with the height of the feet). Start cost: `scratchpad/cw/tools/startcost.js <name> --place tokyo --runs 1 --cpu 4 [--plateau 0]` (main-thread CPU time up to the first cell, to walking, to all cells).
- J07: `scratchpad/audit/air/sweep.js` (the detector of the audit) on `ss/audit/points_j07_60.json`, counted by `ss/audit/j07.py <sweep.ndjson> [ids.json]` (the rule of `agg.py` for plates under decks of the game, without overwriting the audit's own results).
- Trees for comparisons: `ss/base2` = 17b06ee (the shared head before this work arrived), `ss/pre` = 30814c3 (this work on the same base, before the merge with the walls), `ss/pre3` = the same with the js/structures.js of the end.
