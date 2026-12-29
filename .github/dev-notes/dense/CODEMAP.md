# CODE MAP for the dense Shibuya prototype

Source read: `/tmp/claude-0/s/543019230490/scratchpad/rally/ref` (published tree, `?v=9`). Paths below are relative to it. Line numbers are of that tree.
Made by reading only: nothing was run in a browser. Statements marked [infer] are conclusions, not read directly from the code or measured.
World frame: metres, +x east, +z south, y up, origin Tokyo Station. The crossing is about x -6022, z 2408 (lat 35.6595, lon 139.7005).

## 0. The short answer

- Models live in `js/plateau.js` (main thread) and `js/plateauworker.js`. One tile = about 200 m square with many buildings merged into a few meshes. A building is a number per vertex, not an object.
- Hide only the WALL triangles of chosen buildings, right after `_build`, every time a tile is built. Keep everything else (`bld`, `segs`, `hm`, roofs): collision, seating, minimap, hidden map houses and wall queries then keep working.
- Find a chosen building by its box and height, never by its number.
- Switch: `?dense=1` in `js/main.js` just before `G.plateau.init()`, dynamic import of a new `js/dense.js`.
- The crossing lies on the border of two tiles of set 13113: `data/data518.b3dm` (x -6215..-6008, z 2300..2504) and `data/data503.b3dm` (x -6016..-5800, z 2307..2500). Both must be handled.

## 1. How a PLATEAU building gets on the screen

**Index.** `data/plateau.json` lists the sets. Shibuya = 13113, LOD2 with photos, 2025, address `u`; the edition without photos is `nu`. `init` plateau.js:322 loads it. `_onSet` :428 makes one leaf per tile, key `13113:<index in the tileset>`. If the address fails, `_resolve` :446 asks the catalogue and may get a newer edition.

**Request.** `update` :458 → `_select` :496 (distance to the tile's box, presets :47-51) → `_pump` :550 (tile record created :574) → `_post` :618 → worker. Applying is sliced to 4 ms per frame.

| Quality | model radius | photo radius | texture budget, usual / near | tiles | texture MB | triangles |
|---|---|---|---|---|---|---|
| low | 335 m | 285 m | 512² / 1024² | 44 | 70 | 600k |
| mid | 435 m | 375 m | 724² / 1448² | 66 | 180 | 1M |
| high | 575 m | 575 m | 1024² / 2048² | 110 | 600 | 2M |

These are upper limits. "Save data" (lite, :55) = photos only within 60 m; the shapes then come from the edition without photos (`_shapeUrl` :630). Phones start in lite unless the browser reports a non-mobile connection (`meteredConnection` :68). So on most phones the crossing is a mixture of photo tiles and generated facades on real shapes.

**Worker** (format plateauworker.js:10-36, `load` :368-840). Per tile:
- `groups[]`: one per photo image: `pos`, `nrm` Int8, `uv`, `index`, optional `gain`, `bid` (building number per vertex), `image` or `strips`.
- `plain`: NON-indexed triangles for walls without photo: `pos`, `nrm`, `col`, `fuv`, `bid`, and `skirt` = reserved room at the front for foundation walls.
- `bld`: 12 numbers per building: x0, z0, x1, z1, top, px, pz (a point inside), area, first wall segment, number of segments, base (ellipsoid height), 0.
- `segs`/`segb`: ground wall lines (collision). `hm`: height map, 0.6 m or coarser, bit 15 = footprint. `skc`: foundation colours.

**Main thread.** `_onTile` :641 → `_applyStep` :691 → `_build` :762 → texture upload → `_preseat` :1191 → openings → swap (:708-728) → fade (:738) → `_show` :756.
- Mesh = `THREE.Mesh` in `t.group` at (t.ox, 0, t.oz). Vertices are local to the tile.
- Materials: `photoMaterial(map)` :205 (Lambert, patched: fade, lift, flattening of the photo) one per image; shared `buildingMaterial()` (js/meshers.js:440) for the plain mesh.
- Exposure gain per tile in `material.color`.
- Cost: `G.plateau.stats` (:296): `tris`, `texMB`, `drawCalls`, `walls`. One draw call per photo image plus one plain mesh per tile, frustum-culled per tile.

**What identifies one building at run time**
- `t.bids[k][vertex]` = building number (65535 = foundation wall), index into `t.bld` and `t.seat`.
- On the first load the number IS the batch id of the file (worker :401, :411-445, no reordering). When the tile comes again in the other edition it is renumbered to match the one on screen (:447-466). So the number depends on which edition came first (lite or not). NOT stable between sessions. Not stable between data versions.
- The worker skips the batch table (`fetchTileNet`, `fetchGeomNet` read past it; `splitB3dm` :238 drops it). There is NO gml_id at run time.
- Checked offline: the Shibuya files do carry `gml_id` in the batch table (`bldg_…`), also storeys, use, fire-proof type, mostly without names. Local copies: `/tmp/claude-0/s/543019230490/scratchpad/survey/plateau/13113_bldg_lod2_no_texture/data_data518.b3dm` and `data_data503.b3dm`.

**Recommended key.** Offline: gml_id → batch id → box, height, inner point. Ship the box (x0, z0, x1, z1), the height (top - base) and the gml_id as a comment for the pipeline. At run time take the `bld` record with the smallest summed difference, limit about 1.5 m (same rule as the worker :454-459 and `_alike` plateau.js:2072). No match → leave the building alone and build nothing. That makes a changed edition harmless.
Caution: `gml_id` was not compared between data years; do not assume it is permanent.

## 2. Buildings drawn from the map footprint

- Path: tileworker (vector tile) → `js/cellbuilder.js` → `js/cellmesh.js`, all in the cell worker → `mountCell` js/meshers.js:386.
- `buildBuilding` cellmesh.js:457-560: every edge of the outline is ONE quad with a facade shader; flat or pitched roof, sometimes a plant room. No window, balcony or entrance geometry.
- Loop over buildings :1964-1976. Fields per building: `ring, holes, cx, cz, rad, area, h, minH, colour, estimated`, plus `_i0/_i1` (index range in the 'buildings' mesh) and `baseY`.
- `pickStyle` :364-402 chooses one of 12 styles by height, area, land use, OSM colour and a hash. `realColour` :349 uses the OSM colour.
- Vertex attribute `fuv` = (u in bays, v in storeys, code). Code ≥0 facade layer, -1 plain, -2 flat roof, -3 tiles. Bay and floor sizes: `STYLE_DIM` js/surfaces.js:14.
- Building records hold NO name and NO use. Shops and names arrive separately as `cell.pois` {cls, sub, name, x, z, rank} (tileworker.js:2823) and are used only by the signs in `js/props.js`.
- At the crossing these houses are normally hidden under the models (see 3). They show if a tile failed or models are off.

## 3. Existing ways to hide, open, cut or replace

| Mechanism | Where | Hides walls of chosen buildings? |
|---|---|---|
| Map house hidden under a model | `_refreshCell` plateau.js:1510, `_covers` :1532 → `applyHiddenBuildings` meshers.js:424 (collapses the index range, keeps a copy) | Map houses only. Best pattern to copy |
| Roofs and openings over streets and tracks | `_cut` plateau.js:2497, `_compile` :2640: drops all triangles of building i (`gone[i]`) and puts in new ones | Could, but do not use: `t.cut`/`t.cv` also change collision, the footprint bits and foundations, and belong to the survey |
| Raising a roof on posts | `_raise` :2249, `_lower` :2328, `_slide` :2345 | No |
| Liner (inside faces of ways through models) | `_line` :2700 | Adds, does not hide |
| Fade in | `twFade` :205, `_fade` | Whole tile only |
| Models off / lite | `setEnabled` :374, `setLite` :382 | Whole layer only |
| Ground openings | `js/opening.js`, `js/cutout.js`, `js/deckcut.js` | Ground and decks |
| Cleared houses | `js/clearhouses.js` | Map houses only |
| Structures by distance | `js/structures.js` | Its own parts |

**Way to do it: a new small step.** After `_build` returns, for each matched building:
1. Photo groups (indexed): remove triangles from `geo.index` where `bid` = the building and the face normal has |y| < about 0.35 [infer: check the limit on slanted facades and parapets]. Fewer indices also means less to draw.
2. Plain mesh (non-indexed): make those triangles degenerate (three equal points). Skip the first `skirt * 6` vertices.
3. Keep roofs, so nothing opens from above. Foundation walls (number 65535) also stay.
4. If a per-building option is wanted, drop the roof too and build a new one.

It must run on EVERY build: a tile is built again when photos get sharper as the player approaches, on quality change and on a change of lite (`_applyStep` :708 `_clearMeshes`). Best place: in `_applyStep` between `_build` and `_preseat`, while the arrays are fresh. If it runs before the openings step, `_tris` :2144 sees the changed index; `_tris` caches the triangle list per building in `t.tix`, so never change an index later without clearing `t.tix`, or `_compile` brings the walls back.
Buildings opened over a street (`t.cut.get(i)` with `res`) get fresh triangles from `_compile`. Around the station (bridges, station hall) this is likely; leave those buildings out of the first prototype or test each.

**Holes in the wall.** The collision wall and the visible wall are separate. An entrance drawn as a recess up to about the thickness the player keeps is safe; a real way in needs section 7.

## 4. Text and signs

- `js/props.js`: `signStyle` :370, `cleanName` :394, palettes FOOD/SHOP :365-369. Shop signs :1458-1617: from `cell.pois`, at most 24 × density per cell, fascia or vertical boards, on the nearest wall. `_realWall` :997 moves the board to the model's wall through `plateau.wallNear` (:979, returns point, normal, extent, top, base).
- Drawing: `js/signs.js`: `FONT` :4 = device system fonts, `setName` :43, `setDown` :62 (vertical text), `paintBoards` :69. Runs in the helper worker (`js/helper.js`, `js/helperworker.js`, message 'boards') with OffscreenCanvas, else on the main thread.
- Atlas: slots 256 × 64 px, 2 or 4 columns; ONE texture, ONE Lambert material (emissive 0.22), ONE draw call per map cell (props.js:1705-1721).
- `js/plates.js`: name plates of footbridges and station exits. Street and station signs share the same painter.
- Fonts: no font file is shipped. Letters differ between iPhone, Android and PC. A width measured in the pipeline is wrong on another device; always fit the text at run time (as `setName` does).
- Clash: these boards also hang on real models. On a dense building they would double the new signs. Skip them there (hook in 6).
- For the dense part: one extra atlas for the block, painted through `helper.ask` ('boards' if the layout fits, else a new message type). 64 px per slot is too coarse for large signs read from the crossing; allow slots of several sizes. [infer] 2048 × 2048 RGBA with mipmaps = about 22 MB on the GPU, 1024 × 2048 = 11 MB.

## 5. Generated material textures (no image files)

- `js/textures.js`, painted with canvas 2D and noise at the start in the helper worker:
  - ground: `groundSteps` :62, 19 layers of 512² (asphalt, concrete, paver, stone, brick, steel, masonry …; names in surfaces.js:5-7).
  - facades: `facadeSteps` :411-720, 27 layers of 256²: 12 styles × (upper storey, ground floor), plain wall, flat roof, tiled roof. Colour + mask in alpha: 0 = wall that takes the tint, 0.5 = fixed detail, 1 = glass.
  - water ripples: `buildRipples` :390.
  - base noise `fbmMap`/`whiteMap` :25-51.
- `js/walltextures.js`: retaining-wall patterns. `js/props.js:329`: one canvas for street furniture. Sky and sun: shader.
- Kept as `sampler2DArray` (`js/meshers.js` `stack` :249, `hang` :261, `paint` :270). The CPU copy is released after upload.
- The facade shader (`patchBuilding` meshers.js:114-173) already gives per-pane variation, blinds and a false sky reflection on glass; left out on low quality (`TW_LOW`).
- **Reuse for the dense part:** plain wall layer (4 m period), concrete, brick, steel, stone, and the glass logic. `buildingMaterial()` can be used with a new geometry carrying `position, normal, color, fuv`: no new shader program, no new texture. `facadeSpec()` :442 gives the layer numbers.
- **Missing:** small ceramic tile, metal panels, curtain-wall mullions, louvres, shutters, screens. Either geometry or a small second array (8 × 256² = about 2.8 MB with mipmaps [infer]). Three's array textures and WebGL2 are already required.

## 6. The switch `?dense=1` and the hooks

**Place:** `js/main.js`:275-276. `qs` exists (:25).

```js
G.plateau = new Plateau(G, …);
if (qs.get('dense') === '1') { try { const m = await import('./dense.js?v=9'); G.dense = m.start(G); G.plateau.dense = G.dense; } catch (e) { /* normal game */ } }
G.plateau.init()…
```

Without the parameter nothing is fetched and every hook is one test on an undefined field. A failed import leaves the normal game. The precedent for on-demand code is meshers.js:275. Rules: same `?v=` as the rest; a file used only by dynamic import needs no preload line in index.html (`.github/dev-tools/perf/hints.mjs`).

| Hook | Place | What for |
|---|---|---|
| `built(t, B)` | plateau.js `_applyStep` :691, right after the line `p.built = this._build(t, p.m)` | match boxes, remove wall triangles |
| `shown(t)` | end of `_applyStep` for a rebuild, `_show` :756 for the first time | add the dense group, y from `t.seat[i]`; the first time with the fade |
| `gone(t)` | `_disposeTile` :844 only; not `_clearMeshes` (it also runs on a rebuild) | remove the group |
| `seated(t)` | end of `_seat` :1245, or compare `t.rev` (:1312) per frame | the floor may move when the ground is rebuilt |
| `applyQuality()` | main.js:64-69 | shadows, near/far parts |
| `update(dt, x, z)` | frame loop next to structures, main.js:145, inside `guard` | moving colour on the screens, distance levels |
| `owns(x, z)` | props.js, POI signs before a board is placed (:1546 ff. and :1458 ff.) | no double signs |
| programs | main.js:161 `coming()` | only if new materials are used: compile behind the title |

"Cell built" exists too: `world.onCellBuilt` / `onCellDisposed` js/world.js:198-199. The dense walls should follow the TILE, not the cell; the cell is needed only for signs (`props.regenerate` props.js:989) and pavement contact.

**Data:** a JSON under `data/dense/`. Everything outside `.git*`, node_modules, CLAUDE.md and README.md is deployed and public: no photo, no photo address with personal data, no path of the work machine in it.

**Compare button:** in `#topright-row` or near `#attrib` (index.html), created by dense.js itself so index.html stays unchanged. Two ways:
- Reload with and without `?dense=1` at the same place (`lat`, `lon` exist as parameters; the heading is only in the save). Simplest and certainly correct.
- Live: switch the hook, then ask for the tile again; the worker cache answers without download. Takes a moment while Draco runs again. Do not keep old index copies: `_compile` replaces geometries.

## 7. Interiors, camera and collision

- Interiors: none. Exceptions: ways through models with floor, ceiling and plain liner walls; station platforms and underground passages. Models are hollow shells, windows are photo or shader.
- Player against a model: 2-D wall lines `world.setWalls` world.js:503 (from `segs` through `_refreshWalls` plateau.js:1575), pushed in `_wallHit`/`_wallPush` :523-577; plus `solidAt` plateau.js:909 through `world.setSolid` :497: the inside of a footprint is blocked. Independent of what is drawn. Removing drawn walls changes nothing in walking.
- To enter a room later: a gap in `segs`, the footprint bit cleared for the room, a floor (`floorY` world.js:696) and a ceiling for the camera. The openings code does the same (`t.open`, `_decide` :1788), so a clean way exists but is not a one-day add-on. For the prototype: rooms behind glass, seen from outside.
- Camera: `_limit` js/camera.js:64-94 marches the boom in 0.5 m steps with `isBlocked`, `roofY`, `wallAt`, shortens it, goes to first person in tight places; near plane 0.3 or 0.14 m (:162-166). It does NOT know anything drawn by dense.js: canopies, projecting signs and balconies can cover the view. Keep added parts above about 2.8 m over the pavement, or thin and close to the wall; fade or skip parts closer than 1 m [infer].
- Rooms behind a flat wall start at the wall line inwards: the model's roof and other walls hide them from other sides. The removed wall leaves the inside of back walls visible only through holes, so every opening needs its own back.

## 8. Measuring and test tools

Under `.github/dev-tools/perf/`. They answer PLATEAU, map and elevation requests from the local cache through `/tmp/claude-0/s/543019230490/scratchpad/perfab/tools/net.js` (`startNet`).
- `lib.js` `open(root, [lat, lon], q, {scale, extra, most, quiet})` → `{pg, errs, end}`. `extra` takes `dense=1`. `PL.shibuya` = 35.6580, 139.7016 (the station side, about 200 m from the crossing); for the crossing use 35.6595, 139.7005.
- `still.js`: pictures at a place and heading (`__still.shot`), inventory of the scene (`__still.inv`).
- `pix.js`: fixed views, `cmp` of two folders. Use it to show that the game WITHOUT the parameter is unchanged.
- `account.js`: memory by owner, triangles by mesh. `run.js`: one line with start time, memory, triangles, calls.
- `meshsame.mjs`, `hints.mjs`: same meshes, preload and version rules.
- In the page: `window.__tw` = G; `G.renderer.info.render.calls` / `.triangles`; `G.renderer.info.memory`; `G.plateau.stats`.
- Parameters: `lat, lon, q=low|mid|high, autostart, nosave=1, plateau=0, lite=0|1, pldebug=1`.
- Avoid the older `shot.js` and `stat.js`: they go through the outside proxy.
- Missing in the cache → the tool cannot show the block. The two tiles of the crossing were requested before (ranges of data518 are in the cache; a complete set of ranges for data503 was not verified).
- One browser at a time; first read the last lines of `perffix/COORD.md`.

Reference figures (README, phone picture, mid, models on, Shibuya): 85 draw calls, about 277,000 triangles.

## 9. Risks when replacing facades

1. **Wrong building.** Numbers change with the edition loaded first. Match by box and height; no match → do nothing.
2. **Walls come back** after sharpening, a quality or lite change, or `_compile`. The hook belongs in the apply step; test: walk from 400 m to 5 m, change quality, switch lite, switch models off and on.
3. **Floor height moves** when better elevation arrives. Take y from `t.seat[i]` and follow `t.rev`.
4. **Slivers.** The dense wall must stand on the model's wall plane (from the triangles, not from the simplified `segs`), or gaps show at the roof edge and corners. LOD2 walls may be split and uneven; merge coplanar faces first.
5. **Photo roofs beside clean walls.** Roof photos keep their exposure and shadows; the colour difference shows from above, little from the street.
6. **Neighbours.** Buildings in the second row stay photo or generated; the change of style is visible at the edge of the block. An honest limit of a one-block trial.
7. **Lite.** On phones the photo walls are absent and the plain mesh is used. Both branches of the wall removal must be tested.
8. **Draw calls and memory.** One mesh per part would multiply the 85 calls. Merge per building or per tile: target one opaque mesh, one sign mesh, one glass or screen mesh, per tile. Repeat small parts by instancing. Fine parts (balcony bars, frames) only near, with drawRange as in structures.js.
9. **Shadows.** Mid and high draw a shadow map ±70 m around the player (js/sky.js:5). Only the large parts should cast; the pane frames should not.
10. **Program compilation.** A new material that appears first in play causes a hitch. Reuse `buildingMaterial()` or register in `coming()`.
11. **First picture.** `whenSettled` plateau.js:1023 (used at arrival) does not know dense.js. If its data come late, chosen buildings must keep their walls until the replacement is ready: load the JSON before `plateau.init()`, or remove walls only when the new mesh exists.
12. **Far view.** Beyond the model radius nothing dense is needed. `js/skyline.js` (≥60 m, only in the haze) does not use the models: unaffected. The dense mesh leaves with its tile.
13. **Fog and tone.** Use standard Lambert materials so fog, sun and the title fade act alike. Dense walls need `twFade` or appear at once at the end of the fade.
14. **Save format.** `js/save.js` stores places, position, quality, plateau, lite. Nothing to add. Do not store the dense setting, otherwise the normal address would change.
15. **What assumes a model's own texture:** `_shrink` :595 (maps with `userData.w`), the strips upload, `_freeMeshes`, `stats.texMB`. Keep dense meshes OUT of `t.meshes`, `t.bids`, `t.texs`; those arrays run in parallel.
16. **Text on devices.** System fonts, see 4.
17. **Data edition.** Pin the edition used for the boxes in the JSON and print a warning in debug mode when fewer buildings match than expected.
18. **Scaling to all Tokyo [infer].** Hand-made records per building do not scale; the format should let every field be missing (then derived from use, storeys, width). Load records per tile next to the tile, not one file for the city. An offline table from the batch tables gives use and storeys for about 85 % of buildings in Shibuya (`.github/dev-notes/data-survey.md`, part B).

## Not verified

- No run was made: the wall limit (|normal y| < 0.35), the effect on `_tris`, and the memory figures marked [infer] need a test.
- Which buildings at the crossing are opened over streets (`t.cut`) was not listed; print `G.plateau.tiles.get('13113:…').cut` in a page.
- Whether gml_id stays the same between data years.
