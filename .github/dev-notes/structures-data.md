# Structures: the data, how to load it, rules for everybody who builds on it

Real heights and shapes of what stands above, on or below the ground of Tokyo: railway viaducts, expressways, bridges, footbridges, pedestrian decks, stairs, underpasses, tunnel mouths, retaining walls, open-air platforms.
Frame of the game everywhere: metres, +x east, −z north, y = elevation T.P., origin Tokyo Station. "Measured", "interpolated" and "assumed" are told apart throughout; what is assumed is said to be so.

Contents: 1 what is where · 2 loading · 3 who draws what · 4 heights of ways (`levels`) · 5 bodies, piers, stairs, landmarks (`shapes`) · 6 walls and the ground beside them (`walls`) · 7 platforms (`stations`) · 8 rules by subject · 9 load, sizes, times · 10 coverage and accuracy · 11 checks and known errors · 12 sources, licences, credit lines · 13 building the data again

## 1. What is where

| | |
|---|---|
| `data/struct/<zoom>_<x>_<y>.bin` | everything about a map tile of zoom 14 in one file (382 files, 14.3 MB); small neighbours share a file of zoom 13 or 12 |
| `data/struct/landmarks/<key>.bin`, `index.json` | 205 big bridges and single truss or arch bridges, one file each (1.8 MB), seen from far beyond the loaded cells |
| `js/structdata.js` → `TWStruct` | the only loader: finds, fetches, checks, unpacks, keeps; one entry for the tile worker, one for whoever builds and asks (cell worker or page) |
| `js/structlevels.js` → `TWLevels` | height, kind, deck edges, walls and tunnel mouths of every way that is not simply on the ground |
| `js/structshapes.js` → `TWShapes` | piers, spans, parapets, stairs, lifts, names, survey models, landmark bridges; builds their meshes in steps |
| `js/walldata.js` → `TWWalls` | retaining walls, banks, openings; level of the ground beside them |
| `js/wallground.js` → `TWWallGround` | the ground mesh with walls as steps (no page needed: runs in a worker too) |
| `js/stationdata.js` → `TWStations` | platforms open to the sky, with level, edges, roofs |
| `.github/dev-tools/structures/` | build scripts, tests, checks, the simple 3D page; not deployed. The long notes of the three stages are there too (`levels/notes.md`, `shapes/notes.md`, `walls/notes.md`): every field, every rule, every known place |

Together 588 files, 16.1 MB for all of Tokyo. The scripts are plain (no import, no export, no three.js): `import './x.js?v=N'` in the page and in a module worker, `importScripts` in the classic worker, `import` in Node, or inlined as text. `structdata.js` first, then the readers in any order.
The branch `wt-cell-worker` brings a game module `js/levels.js` (helpers of the cells). That is another file: the reader here is called `js/structlevels.js`, none of the six files replaces one of the game.
They never throw because of data: a missing, cut, foreign or damaged file is recognised (magic, version, lengths, gzip checksum, every number read exactly once).

File: gzip of `TWST`, format 1, number of tiles n, 0, 0; n × { u16 x, u16 y, 5 × u32 length }; then for each tile the parts `levels`, `shapes`, `walls`, `stations`, `course`. gzip and not JSON text because the public server is known to compress only .json and .js, and a packed binary is as small as brotli on text. Old browsers without `DecompressionStream` use the small inflate inside `structdata.js`.

## 2. Loading

**Three answers, everywhere.** A tile; `null` = nothing is known there, for certain (no request is made); `undefined` = there is a file, but it is not here: still on its way, too slow, damaged, no network. A request ends only when nothing has arrived for 20 s; `ready` waits for a file that is arriving (at most 15 s). After `undefined` build as today and go on; the tile worker sends the tile a second time when the data come (`owe` in js/tileworker.js); the next request after 30 s tries once more (a damaged file past the browser's cache).

```js
// ---- js/tileworker.js (classic worker). In the fallback without a worker there is no importScripts: the scripts are already on globalThis
if (!self.TWStruct && typeof importScripts === 'function') try { importScripts('structdata.js?v=N', 'structlevels.js?v=N', 'structshapes.js?v=N', 'walldata.js?v=N', 'stationdata.js?v=N'); } catch (e) { /* the game goes on without */ }
// on 'init': structBase, an absolute address, comes with the message: new URL('../data/struct/', import.meta.url).href in the module that sends it
const R = self.TWStruct && TWStruct.worker({ base: structBase, query: '?v=N' });
R.begin(tx, ty);                                  // on 'load', beside the request for the map tile: both run at the same time
const t = await R.ready(tx, ty, 2500);            // after the map tile is decoded: tile | null | undefined (not here within 2.5 s: build as today)
const list = lines.map(l => ({ pts, class, subclass, brunnel, layer, oneway, ramp }));       // ALL lines of `transportation` of the tile, attributes as the map tile has them, pts in world metres
const rs = t ? t.ways(list, { edges: true }) : list.map(() => null);                          // heights, kinds, edges: section 4
const g = R.give(tx, ty);                         // everything unpacked, ready to be handed over (null: nothing)
postMessage({ type: 'tile', ..., struct: g && g.data }, [...buffers, ...(g ? g.buffers : [])]);          // g.buffers belong into the transfer list, else 1 MB is copied
R.drop(tx, ty);                                   // on 'cancel': stops the request too, when no other tile waits for the same file

// ---- whoever builds the cells: js/cellbuilder.js in the cell worker, js/world.js on the page before that. Needs no page, no DOM
import './structdata.js?v=N'; import './structlevels.js?v=N'; import './structshapes.js?v=N'; import './walldata.js?v=N'; import './wallground.js?v=N'; import './stationdata.js?v=N';
const P = TWStruct.page({ base: new URL('../data/struct/', import.meta.url).href, query: '?v=N', marks: 12 });     // keeps 12 tiles (the game 8); marks: landmarks kept
P.take(m.struct);                                 // from the tile worker -> tile, or null
P.tile(tx, ty); P.near(x, z, r);                  // what is here; asks nobody
await P.load(tx, ty);                             // loads and unpacks right here: only where no tile worker does it (tests, the fallback)
const t = P.tile(tx, ty); t.levels, t.shapes, t.walls, t.stations;                             // each one or null
```

- One request per map tile, 29 KB (median), 75 KB (90 %), never more than 122 KB. Nothing else is asked while walking, only landmarks (`P.landmarks`, section 5).
- Order in the worker: `begin` beside the map tile, `ready` after decoding it, `ways` once for all lines, `give` last. Unpacking and matching belong into the worker (section 9), never on the main thread.
- A tile that came late (the map tile was built without it): its cells are built anew, as after better elevation data (`_onLate` in js/cellbuilder.js).
- `t.ways(list, opt)` = `t.levels.matchAll` + the course of three ways the map draws in a wrong place (promenades of the Rainbow Bridge 508040811 and 508040812, 竹芝デッキ 1460917621, up to 7.7 m off): `r.pts` then holds the measured course; use it for everything that follows from this line.
- Tiles overlap: a line of the map is cut 36 m outside its tile and platforms, spans and survey models reach over borders. Both neighbours give the same numbers there. The cell of the game that contains the middle (bent, stair, lift, name, platform) builds it.

### With the cell worker

The branch `wt-cell-worker` (its notes: `progress/cell-worker.md`) lets a module worker build the cells; map tiles go there from the tile worker through a MessagePort and the page only gets finished cells. The lines above stay the same, only the places change:
- `g.data` goes into the `data` of the tile message, `g.buffers` to the end of `transferList(data)`; `P` lives in `js/cellbuilder.js` (`_onTile`: `P.take(m.data.struct)`), the six scripts are imported there and in `js/cellworker.js`. Without a cell worker the same builder runs on the page, with the same lines.
- Everything drawn from the data is a step of `_buildGen` or a writer in `buildCellMeshes`: generators that `yield`. Bodies:

```js
const T = S && S.shapes; if (!T) return;                                               // S = P.tile(cell.tx, cell.ty)
const LAYER = { concrete: GROUND.CONCRETE, brick: GROUND.MASONRY, stone: GROUND.MASONRY };     // steel, rail, glass, wood: GROUND.PAINT, a nearly white texture
const B = TWShapes.builder(T, T.inBox(cell.x0, cell.z0, cell.x1, cell.z1), { x: cell.ox, z: cell.oz, slab: true, paint: (hex, material) => (TEXTURED ? W(LAYER[material] ?? GROUND.PAINT, hex) : col(hex)) });
while (!B.step(3)) yield;                                                               // js/surfaces.js; W stands inside setupSurfaces (colour divided by the average of its texture, .mt = its code): export it
const { body, rail } = B.split();                                                      // railings apart, so that they can be hidden beyond 100 m; one mesh = one draw call
for (const [name, a] of [['struct', body], ['structrail', rail]]) if (a) { a.tuv = new Int16Array(a.position.length / 3 * 2); delete a.groups; cell.meshes.push({ name, mat: 'elevated', receive: true, cast: true, order: 0, a }); }
```
  The two meshes must not share a buffer (`js/cellpack.js` hands every buffer over once): that is what `split()` is for.
- What the page is asked later (where somebody stands, what stops him, what is above him) it answers from the lists of the cell: ways of kinds 1, 2, 3, 8, 9 and stairs with `build` 'open' → `cell.decks`, columns → `cell.columns`, walls, railings, closed ends → `cell.barriers`. `P.deckAt` is there for the builder.
- Landmarks are seen from far beyond the cells and belong to none: load them on the page with a `TWStruct.page()` of its own that never gets a tile (`P.landmarks`; needs `structdata.js` and `structshapes.js`, 22 KB with brotli). The survey models of a tile (`T.meshes`, 81 in all, some 280 m in radius) belong to no cell either: the builder sends each one to the page once when its tile has come in, the page shows it by distance and drops it with the tile. Edges of platforms for the trains and names for the small map go with the cell (`KEEP`).
- Tried so in Node and in Chromium: tile worker, port, module worker, bodies of all 64 cells of a map tile, page (`join/test.mjs`, `join/load.mjs --browser`).

## 3. Who draws what

One rule for the whole stage. It was tried in the 3D page beside the scripts (`join/view/`), 38 places.

| What | From | How |
|---|---|---|
| Surface of a way: carriageway, ballast and rails, paving | `t.ways()` | along the line at `y`, from `−l` to `+r` (NaN: `TWLevels.halfWidth(code)`); expressways with their cross slope: height at o metres to the right = `y − cs / 100 · o`. Raised pieces (kinds 1, 2, 3, 8, 9) on the line itself; kinds 0, 4, 5, 6 lie on the ground, and the ground follows them (section 8) |
| Side faces of a raised surface | `down` | from the edge `down[k]` metres down: 0.35 as a rule (closes the gap to the slab), 0.8, 1.4 or 2.3 where the body lies lower (`bare` 2: two ways of different height share one deck, the slab lies under the lower one). A body of its own where `bare` is 1 (next row but one) |
| Slab, girders, parapets, railings, piers, abutments, stairs, lifts | `t.shapes` | `TWShapes.builder(T, T.inBox(cell), { x, z, slab: true })`, `split()` for the railings (sections 2 and 5). The top of a slab lies 5 cm or more below every way on it: put carriageway and paving on the line itself, nothing flickers and nothing is hidden. Railings and parapets stand on the height of the way at their edge (`upLeft`, `upRight`) |
| Body where a landmark or a survey model stands | landmark file, `T.meshes` | the spans there are left out of `t.shapes` already. `T.ownerAcross(x, z, y, dx, dz, left, right)` or `T.owner(x, z, y)` tell who has it: draw the surface only, no slab, no parapet, no pier. The tops of these models lie 3 cm or more below the ways on them (median 7 cm, footways 13 cm); only over the outer 1 m of a way a kerb or parapet of the model may stand higher |
| Pedestrian deck drawn as an area on the map (kind 9) | `t.levels.area(ring, attributes)` | surface = `y(x, z)` inside the outline; body = the outline 0.7 m thick (assumed) with a railing 1.15 m high along edges where no stair, way or building joins. Supports: `t.shapes` has them where a way of the map runs over the deck |
| Raised way without any body below it: `bare` = 1 | `TWLevels.depth(code, kind, span)`, `halfWidth`, `wallHeight` | close sides, underside and ends: down to the ground where that is less than 2.5 m (low ramps on earth, the first metres of a bridge), else a plain slab as thick as `depth`. Rare: roads 19.9 km, footways 19.7, expressways 3.4, railways 13.4, of 2,361 km that are raised |
| Platforms, their roofs | `t.stations` | section 7. Ways of the map on a platform have kind 10 in the data: neither surface nor body (`t.stations.at(x, z, y)` is where people stand) |
| Tunnel mouth | `r.mouths` | dark opening from `floor` to `top`, as wide as the way; walls beside it from `t.walls` |
| Retaining walls, banks, ground beside them | `t.walls`, `TWWalls.field`, `TWWallGround` | section 6 |
| Indoor passages (kind 10) | nobody | not drawn in this stage, and they carry nobody |

Surfaces never reach beyond their body, and no body hides a surface. When the files were made, the edges `l`, `r` were cut back to the outline of the slab or of the landmark's deck; where two ways of different height run side by side, each ends between the two; the slabs were laid under all ways on them (expressways with the measured cross slope), and so were the tops of the landmarks and survey models.

## 4. Heights of ways: `t.levels`

Kinds (`TWLevels.KIND`): 0 ground · 1 viaduct · 2 bridge · 3 ramp (a way up or down on a structure, or stairs) · 4 embankment · 5 cutting, open to the sky · 6 underpass (open ramp down to a mouth) · 7 tunnel · 8 footbridge · 9 deck · 10 indoor.
Source (`src`): 0 measured (laser scan at that very place) · 1 interpolated · 2 model or neighbour · 3 assumed. Class codes (`TWLevels.classCode(class, subclass, ramp)`): below 10 railways (0 rail, 1 subway, 2 light rail, 3 monorail, 4 tram, 5 funicular), 10–19 expressways, 20–39 roads, 40 and more footways, 48 stairs.

Height = the surface one walks or drives on; railways: top of the ballast or slab at the sleepers (rail top = y + 0.17 m); monorails: top of the beam.

`t.ways(list, { edges: true })` → for every line `null` (all of it lies on the ground, nothing is known: use the ground of the game) or

| Field | Meaning |
|---|---|
| `n, q, x, z, y` | points along the line, q = metres; all vertices of the map line are among them, more where height or deck bend. **y NaN: nothing known, the ground of the game** |
| `line, kind, src, conf` | of the piece from point k to k + 1; `line` −1: nothing known about it |
| `parts` | pieces of one kind: `{ q0, q1, a, b, kind, src, conf, line }`; q0 and q1 are the real abutments, mouths, feet of ramps |
| `mouths` | tunnel mouths on the line: `{ q, x, z, floor, top }` |
| `l, r` | metres to the left and right edge, seen along `pts`; NaN: `TWLevels.halfWidth(code)` |
| `wl, wr` | height of parapet or noise wall over the surface; NaN: `TWLevels.wallHeight(code)` |
| `share` | bit 0 / 1: no edge on the left / right, the deck goes on to the next line (second carriageway, pavement); l / r reach the middle between both: no parapet, no fence there |
| `cs` | cross slope of expressways in per cent, positive: the left side is higher |
| `bare`, `down` | body below the piece from point k to k + 1 (only with `edges: true`): `bare` 0 slab, landmark or area right below · 1 none in any file · 2 body more than 0.3 m lower; `down` metres the side faces go down to end inside it (0 where `bare` is 1) |

Two points with the same `q`: the way has two heights there. Up to 0.3 m: a joint of the data, take the mean. More (1 m and more at 291 nodes, nearly all footways): a lift, a path that passes below a deck, a spiral stair or a helical ramp the map draws as one point: end the surface on both sides, do not join them by a wall or a ramp.

Also: `t.levels.match(pts, attributes, opt)` one line; `area(ring, a)` → `{ kind, src, conf, y(x, z) }` or null; `over(ring, layer)` → function or null, surface under an outline from the lines on it; `at(x, z, r)` → everything known within r metres, highest first: `{ line, s, d, kind, y, src, conf, code, layer }` (for "what is above me", not for building).

Rules
1. **What is not known lies on the ground.** Never 0, never a neighbour's height.
2. **One source per piece.** A piece has the heights of the data or the old way of the game (string from bank to bank, 9 m expressway), no mixture, no HEADROOM rule on top of data.
3. **Cut where the parts end**, not at the vertices of the map line and not at `brunnel`: the marks of the map are off by up to 60 m, long viaducts carry none, open tracks are marked as tunnels. A way of kind other than 7 and 10 is open: draw it, whatever the map says (新宿 小田急 ground level, 池袋 東上線, 上野 13 to 17, 渋谷 井の頭線, 仙川, 新小平 …).
4. Roads and paths of kind 0 take the ground of the game; railways and expressways of kind 0 are measured: the ground follows them.
5. At a border to the ground the data equals the elevation tiles (z15) to about 0.1 m; what is left is taken up over the last 12 m, never by moving the middle of a piece.
6. Tracks beside each other keep their own heights (cant of curves 0.1 to 0.3 m), a pavement beside a carriageway lies 0.10 to 0.25 m higher (kerb): keep these steps.
7. `src` 3 is drawn like the rest but gives way where it cuts a building, a track or the ground.
8. Steeper than 4 % and real: 日暮里・舎人ライナー 50 ‰, ゆりかもめ depot 60, 荒川線 飛鳥山 67, 日比谷線 南千住 39, 東西線 depot 40, 上野東京ライン 神田 35. Do not limit data heights.
9. Agricultural monorails (小林家住宅, 中組線, 日向平線: class 3 of kind 0 in the far west) are thin rack rails on posts half a metre high, not beam tracks.
10. **Ends above the ground.** Unmarked ways beside a bridge were followed until they lie on the ground or meet another line. About 1,387 ends of roads, footways and stairs still lie more than 0.6 m above the ground with nothing at their height: doors on upper floors, decks into buildings, places where the map or the survey ends. Such an end is **closed**: a railing across a footway, walkers turn round, cars do not use it; never join it to the ground by a wall or a jump. The simplest rule that covers all of them and the sides of every deck: for a walker a step down of more than 0.6 m is a wall. `known.tsv` lists them ("something goes on at its raised end").
11. **Ways without data on a slab.** A footway or service road that gets `null` and starts at the end of a raised way: draw it at the height of the slab as far as `P.deckAt(x, z, y)` finds that slab, else it is inside a building or below the deck: leave it out or on the ground, but do not connect it to the raised way.
12. **Tunnels of unknown depth**: kind 7 with `src` 3 and `conf` below 0.15. The map puts the way under another one, nothing shows how deep. Keep them shut (dark portal, or nothing at all).

## 5. Bodies, piers, stairs, landmarks: `t.shapes`

```js
const T = t.shapes, items = T.inBox(x0, z0, x1, z1);                                  // { bents, stairs, lifts, names, meshes }: what belongs to a cell
const B = TWShapes.builder(T, items, { x: cx, z: cz, slab: true });                   // positions relative to (cx, cz), y absolute
while (!B.step(3)) await nextFrame();                                                  // about 3 ms a call; one body is never divided
const m = B.result();                                                                  // { position, normal (Int8, flat), color (sRGB bytes), index, groups: [{ material, start, count }], sphere: [x, y, z, radius] }
const { body, rail } = B.split();                                                      // or the same as two meshes, railings apart (null where there is nothing)
```

- The colours are sRGB bytes; the vertices of the game carry bytes of linear light: option `paint: (hex, material) => [r, g, b]` (e.g. `col` of the game) puts its own in; with `.mt` on the answer the result has `mt`, one code of a surface per point (example in section 2).

- `T.deck(i)` `{ cls: rail | road | motorway | foot | monorail, name, slab, steel, rail, roof, color, first, count }`; `T.bent(i)` a support or only the end of a span: `x, z, y` middle of the deck, `dx, dz` along it, `width`, `tilt` (metres up per metre to the right), `kind` column | portal | frame | wall | arch | abutment | post, `depth` (deck to underside of the span that follows), cap, `sag`, `parLeft`, `parRight` (measured height of the parapet, 0 = unknown), `upLeft`, `upRight` (metres the way at this edge lies above the slab), `openLeft`, `openRight` (bits 0 to 7, eighths of the span that follows: 1 = no railing there, a stair, a lift or another deck joins), `src` model | scan | map | assumed, `cols [{ o, a, b, shape, foot, flags }]`; `T.next(i)` the other end of its span or −1. Between two bents the middle runs as a cubic through both directions (`TWShapes.mesh.between(a, b, u)`).
- `T.stair(i)` `{ kind: steps | escalator | walkway, build: 'ground' | 'open' | 'concrete' | 'under', width, left, right, center, ramp, covered, problem, name, path: [{ x, z, y, steps }] }`: `steps` > 0 = a flight with that many steps ends here, 0 = landing or ramp, −1 = bend inside a flight. `T.lift(i)`, `T.name(i)` (`y` null: take the ground).
- `P.deckAt(x, z, y, tol = 3)` → `{ tile, deck, bent, y (height of the slab at this very place, with cross slope; its top is drawn 5 cm lower), beside (metres outside the drawn slab, 0 = on it, at most 3), tilt, depth, slab, steel, name, color, rail, parLeft, parRight }` or null: the answer for "is there a deck above or below me, how high, how thick" for people, cars, collision, cameras. Underside = `y − depth`. It asks all tiles that are here: a span belongs to the tile of its first support and reaches up to 130 m over the border; `T.deckAt` knows only the spans of its own tile. **The surface itself is the way** (section 4): the slab may lie lower (median 6 cm, 0.3 to 1.4 m where a ramp leaves or a second track lies lower).
- `T.owner(x, z, y)`, `T.ownerAcross(…)`, `T.floors(x, z)` → `[{ y, key }]`: decks of landmarks and survey models at a place.
- `T.meshes[i]` survey models the map has no way for (KK線, Haneda, 東京体育館 …), up to 280 m in radius: `{ id, name, x, y, z, r, parts }`, parts as for the landmarks (positions relative to `m.x`, `m.z`, y absolute). Choose them by distance with `T.meshesNear(x, z, d)`, not by cell.
- Landmarks: `P.landmarks` → `await L.ready; for (const { item, dist } of L.near(x, z)) { const it = await L.load(item.key); … }` nearest first, `item.show` = distance from which it matters; `it.parts [{ role: top | deck | pier | superstructure | roof | cable | railing, position (x, z relative to it.x, it.z; y absolute), index, color, material }]`. Out in the fog keep `superstructure, pier, deck`, drop `top` and `railing`, `cable` last.

Rules
1. **Flags** (`TWShapes.FLAG`): `end` = no support, only closes a span; `beam` = only the crossbeam, the columns belong to the deck above; `sup` = a landmark carries this span; `median` = in the middle of a street: draw an island with a kerb; `road` = a measured pier where the map draws a carriageway: the drawn road is too wide, narrow it or draw an island, cars keep 0.6 m; `water` = foot is the water level: let the column go down to the bed; `shut` = the footbridge ends in the air: railing across.
2. **Collision**: a column is a box a × b (or ellipse) from `foot` to `y − depth − capRoot`; caps and girders only where less than 2.2 m is free. A stair is walkable along its `path` within ± width / 2, linear between two points.
3. **Never move a column or a stair to fit the terrain**: the ground is raised or cut (`build` 'ground': 5 cm below the lower edge of the steps; 'under': an opening with walls; 'open' stands free, people walk below where 2.2 m are free).
4. `problem` bits (`TWShapes.PROBLEM`: footInAir, headInAir, carriageway, building, steep, noHeight, incline, count) are honest marks, not reasons to hide a stair: draw it, but do not lead walkers onto it when `problem & (1 | 2 | 4 | 8)`.
5. A stair whose foot lies in a drawn carriageway (336 places): the stair is real, the width of the drawn road is estimated. Put a piece of pavement with a kerb under the foot; cars keep out.
6. Railings are 44 % of all triangles (material `rail`): a mesh of its own (`B.split()`), drawn within about 100 m only.
7. Passages through abutments and piers are cut into the bodies (3.2 m wide, 2.6 m high): collision with survey bodies against their triangles, or none within 1.6 m of the line of a path.
8. Colours of girders and railings are a palette (same name, same colour), not a measurement; those of landmarks come from photographs where the part says so.

## 6. Walls and the ground beside them: `t.walls`

A wall is a step of the ground of 0.8 m or more. Its high side is on the **left** of the line. `mark` (`TWWalls.MARK`): 0 none · 1 bank of a river, moat, quay (js/water.js draws it) · 2 side of a railway · 3 side of an expressway (js/beds.js and the way draw them) · 4 abutment (draw it unless the bridge has one there) · 5 inside a building (keep for the levels, draw a plain face). `end0/end1` (`END`): 0 free, 1 at another wall, 2 opening, 3–6 border of the tile, 7 goes on. Openings `open[8j …]` = x, z, type, width, dx, dz, level at the foot, level at the head; types (`OPEN`): 1 street · 2 stairs · 3 path · 4 notch · 5 level · 6 ramp · 7 steep like stairs · 8 mouth of a tunnel (a hole, the wall goes on above it) · 9 track.

```js
t.walls.each(x0, z0, x1, z1, p => { const m = t.walls.mark[p]; if (m >= 1 && m <= 3 || t.walls.bank(p)) return; t.walls.strip(p, x0, z0, x1, z1, S => { /* 9 numbers a point: foot x y z, upper edge x y z, back of the coping x z, metres along */ }); });
t.walls.nearest(x, z, r); t.walls.cross(ax, az, bx, bz, ok, y);                        // walking: a wall one cannot cross where head − foot > 0.45
const F = TWWalls.field(P.near(cx, cz, 200).map(t => t.walls), window);                // the RAW z15 pixels around the cell -> level terraces: F.at(x, z), F.terrace(x, z), F.room(line, half)
```

**The recommended way** (measured against the 0.5 m survey: within 2 m of a wall 31 % of the places are more than 0.5 m off with the elevation tiles alone, 2 % with `F.at`; the mesh 61 % → 4 %):
1. `F` from the nine files around the cell; `F.at` for buildings, trees, people; `F.terrace` for the level of a lot.
2. `TWWallGround.touch(F, rect, 32)` marks the squares of the lattice a wall runs through; `beds(F, streets, …)` levels the streets without reaching through a wall; `nodes(F, lat, bed)` sets the other nodes; `surface(F, lat, marks, bed)` gives the triangles of the marked squares (`S.tri`, `S.quad`, `S.heightAt`). Generators `nodeSteps`, `steps` for slices.
3. Streets: `F.room(line, half)` first: the middle line of the map is often 1 to 3 m off, the walls are not. This also settles ways that slip through a wall at a flat angle.
4. If that is too much for one step: `F.at` alone gives right levels, a wall drawn with `strip()` on the old slope looks right from below and shows a gutter behind its upper edge.

Rules: walls end 0.10 m below a way that crosses them and are open where a way, a stair or a track goes through (done in the files). `t.walls.bank(p)` = a slope of the ground, no face to draw. Type 1 openings with different levels: ramp; 2, 3 and 7: steps. Between two mouths (type 8) of a track or street under a street bridge the ground is solid at the level of the street above. Material, age and what stands on top (`t.walls.look(p)`) are drawn by lot from what is usual in the quarter: assumed, always the same at one place.

## 7. Platforms: `t.stations`

937 platforms open to the sky, 153 km, at 463 stations (the 388 underground platforms are not here by design). `t.stations.each(x0, z0, x1, z1, p => …)`, `home(…)` the same but only platforms whose middle lies in the box (that cell builds it), `at(x, z, y)`.
`p.name, ref ('3;4'), kind, closed; tracks [{ line, door, … }]; rings [{ hole, x, y, z, edge }]` (edge ≥ 0: trains of `tracks[edge]` stop here); `p.edges(0.9)` = the tactile strip; `p.levelAt(x, z)`; `p.at(v)` cross-section at v metres; `p.roofs`, `p.roofAt(r, v)`, `p.state(v)`, `p.back`.

| Kind | platform above the bed (`HEIGHT`) | edge from the middle of the track (`EDGE`) |
|---|---|---|
| railway | 1.26 (measured, 524 platforms) | 1.56 |
| Shinkansen | 1.42 (assumed) | 1.76 |
| 東京モノレール / 多摩モノレール | 1.55 / 1.14 | 1.58 |
| ゆりかもめ, 日暮里・舎人ライナー | 1.08 | 1.32 |
| 荒川線 / 世田谷線 | 0.86 | 1.20 / 1.35 |
| cable car | 0.90 (assumed) | 1.40 |

In stations lay the track at the level of the platform − `HEIGHT[kind]`. Replace the platform areas of the map by these. `tracks[i].door` 5 = a fence, no train stops at this side; 1 = platform doors seen, 3, 4 = by the rule of the line. Roofs, of 153 km of platform: cross-section measured 72.4 km, between two measured ones 6.1, canopy of the map with assumed height (flat, 4.2 m above the floor) 8.8, inside a building of the map 11.4, below a viaduct, bridge or building over the tracks 14.1, open sky seen 15.2, unknown 25.3 (draw none).

## 8. Rules by subject

**Ground under and beside ways.** The ground gives way to every way of kind 4, 5, 6 within its width, to railways and expressways of kind 0, and to stairs with `build` 'ground' and 'under'. Kind 5 also marks streets below a deck where the elevation tiles hold the deck itself as a hump 4 to 12 m high (256 places, 5.6 km, e.g. below the 中央自動車道, railway embankments and quays): lower the ground to the street there. The largest hump in the middle of the city: 四ツ目通り under the 総武線 at 錦糸町 (4342, −1773 to −1716), where the street lies at −0.3 and the tiles say 5.4. Below a viaduct (kinds 1, 2, 8, 9) the ground is ordinary ground: no ballast, no cutting, no fence, no level crossing.
**Where a way leaves the ground for a structure** the ground of the survey often lies lower than the way in the last metres before the abutment (more than 0.3 m lower: roads 27 % of the joints 0.5 m in front of it, 11 % at 2 m, 5 % at 7 m; footways 36, 14, 3 %; railways 29, 18, 14 %). Keep the way at the height of its line there and close its sides down to the ground for the last 4 m (railways 7 m).
**Joints.** Ways that meet have the same height to within 0.02 m; two points with the same `q` see section 4. Where ways of different height share one deck (noses of ramps, a track that goes down, raised pavements), the slab lies under the lowest of them and each surface runs on its own line: side faces close the gap (`down`).
**Free height**, clear, as wanted by the rules used here: road 4.7 m, footway 2.5 m, railway 5.5 m. Measured surface to surface at crossings (5 % / median): over a street 4.6 to 5.1 / 6.2 to 9.6 m, over a track 5.7 to 7.0 / 6.9 to 9.8 m, over a footway 3.1 to 4.6 / 5.4 to 10.6 m. The data was checked for it; do not lift anything.
**Several levels.** Somebody stands on the highest surface that is not higher than his feet + one step (0.45 m). Candidates: ground (`S.heightAt`, lattice), the surfaces of the ways (kinds 1, 2, 3, 8, 9 within `l`, `r`, with `cs`), stairs along their path, platforms, areas of kind 9; and only where none of these is within a step: the slab (`P.deckAt(…).y`) and `T.floors` (decks of landmarks and survey models without a way of the map; mean of a cell of 4 m in steps of 0.1 m: good for standing there, not for building). A roof over somebody = `deckAt(...).y − depth`. Two lines join at a crossing only when their heights differ by less than 1.5 m (16,031 crossings of different levels inside Tokyo); a car changes to another way only below 0.5 m.
**Tunnels.** Open part up to `mouths[]`. Covered pieces with a mouth at both ends up to 150 m long: 205 footways (8.2 km) and 390 roads (19.1 km): walk and drive through, clear height 2.5 and 4.7 m, floor from the data (measured at the mouths, a straight line between them). Longer than 300 m, only one mouth, or `src` 3: a dark closed portal; trains and cars vanish behind it. Verdicts of the measuring stage for the 3,339 tunnels of the map: roads 398 to be opened (25.5 km), 55 for cars only, 57 long, 648 lie on the ground (something crosses above), 108 closed or with one mouth; paths 243 to be opened (14.3 km), 13 long, 872 on the ground, 68 reached by stairs only, 475 closed or with one mouth; 74 expressway tunnels cars only; 172 railway portals dark.
A tunnel mark at street level inside a building outline is a passage through the building: as today.
**Footbridges, where nothing is measured** (medians of the measured ones): deck 5.57 m above the street, 2.1 m wide, railing 1.21 m, riser 16.6 cm, tread 34 cm, flight of 18 steps.
**Decks without a stair of the map**: 164 stairs end in the air at their head, 182 at their foot; the end of such a footway stops walkers (`FLAG.shut`).
**PLATEAU models that already contain a deck or a roof.** The branch `wt-roofs` (notes: `roofs.md`) decides what a model over tracks or a street is: shed on posts, storey over the tracks, arcade, hut. It has one place each where heights come in: the rail under a model (`railDeck()`, `_railsAt`: the `y` of `t.ways()` + 0.17 m, whatever the kind) and what a post stands on (`_foot`: `p.levelAt(x, z)` on a platform); a cut through a model over a viaduct starts at the underside of the deck (`y − depth`). Answer these from the data; then:
1. A model whose top lies within 1.5 m of a deck above it and whose outline lies below that deck is a building under the tracks: keep it, but end it 0.3 m below the underside (`y − depth`).
2. A raised way (kinds 1, 2, 8, 9) that runs through the upper part of a model: where `src` is 0 the way is right. Hide the part of the model above the deck only when it is a shed (no walls below); a station building that the tracks really pass through stays, with an opening as wide as the deck.
3. Roofs over platforms: one per platform, never two. A model with a real roof form (LOD2) stays and goes through `js/roofs.js`; a plain box (LOD1) of which at least 30 % lies over platforms whose `p.state(v)` is a seen canopy gives way to `p.roofs` (measured cross-section), and so does the bare platform without a model; its posts by `roofPlan` with the platform as floor. Where the state is "inside a building of the map" the model stays.
4. Bridge models of PLATEAU are not loaded by the game; the landmarks here were made from the same survey.
**Trees, lamps, signals, street furniture** stand on the way they belong to: compare heights before joining them to a crossing, and none under a deck with less than their own height + 0.5 m free.
**Fallback.** No file, no network, too slow, old browser: today's behaviour (flat bridges by the string from bank to bank, expressways at `ELEV_Y`, ground of the elevation tiles). Mixed neighbours are possible; a way that leaves a known tile into an unknown one ends at the height of the data at the border and comes down over its next 60 m.

### By game module

| Module | What changes | What stays |
|---|---|---|
| `js/tileworker.js` | loads the data beside the map tile (section 2); asks `t.ways()` once with all lines of `transportation`, raw attributes, before `clipLine`; cuts every line at `parts`; gives each piece `ys` (absolute), `kind`, `src`, `l`, `r`, `wl`, `wr`, `share`, `cs`; `mouths` go to whoever builds the cells; what is a tunnel is decided by kind 7, not by `brunnel` or `layer`; crossings, stop lines, junction areas, signals only between pieces of one level (difference below 1.5 m); polygons of class path ask `area()` | `ELEV_Y` and its profile, layer rules: only for a line that got `null` because the file is missing |
| `js/cellbuilder.js`, `js/cellmesh.js` (cell worker; before it `js/world.js`, `js/meshers.js`) | keeps `P`; new steps after `_decks`: surfaces of the ways, bodies, walls, platforms (section 2); fills `cell.decks`, `cell.columns`, `cell.barriers` for the page; opens the ground (`cell.mask`) for kind 6, for stairs with `build` 'under' and in front of mouths | order of the steps, one record of a cell for the page |
| `js/lattice.js`, `js/streets.js` | ground with walls as steps (section 6); gives way to kinds 0 (tracks, expressways), 4, 5, 6 and to stairs on the ground; streets of kind 0 keep their levelling, limited by `F.room()` | lattice of the game where no file is |
| `js/water.js` | (q, y) of a way become the profile `P.s`, `P.y` of its deck, parts of kind 1, 2, 3, 8, 9 its spans; the solver leaves it alone; the height of a deck never moves water or bank | string from bank to bank for ways without an answer |
| `js/tracks.js`, `js/beds.js` | bed level of every track from the data (kind 0 too); kind 7 is no track of the surface; viaducts and bridges have no bed and no ground opening; monorail beam 1.4 m high, top at `y`; EDGE 2.55 m; no limit of the gradient | fit over the ground without a file |
| traffic | height, pitch and roll from the way, `DECK_Y` goes; change of way only below 0.5 m difference; collision against columns, `median` islands, walls (`strip`, `cross`) | |
| trains | height from the line, cant from the two rails (tracks of a pair have their own heights); vanish behind mouths; stop at `t.stations` edges | |
| walkers | stand on the highest surface not above the feet + 0.45 m; may use footways and stairs of `src` 0 to 2 without problem bits 1, 2, 4, 8; not kind 10 | |
| `js/plateau.js`, `js/roofs.js` | see "PLATEAU models" above | |
| minimap, labels | names from `T.name(i)` (bridges, footbridges, exits, junctions with route numbers); `y` tells which level a label belongs to | |

## 9. Load, sizes, times

| Place | files here, KB | landmarks near, KB | its own map tile, KB | memory of the tiles held | Node, full speed: unpack, decode, heights of all ways | 4 times slower: unpack, decode, index | heights of all ways, first / later | the whole work of the tile worker, first / later | `P.take` | one cell of bodies: half of the cells below / 90 % below / largest |
|---|---|---|---|---|---|---|---|---|---|---|
| 東京駅 (14552_6451) | 4, 307 | 3, 75 | 79 | 3.4 MB (4) | 2, 2, 50 ms | 5, 32, 11 ms | 461 / 174 ms | 611 / 225 ms | 5 ms | 0 / 8 / 49 ms |
| 有楽町 (14552_6452) | 4, 307 | 3, 113 | 94 | 3.4 MB (4) | 2, 2, 35 ms | 6, 36, 17 ms | 408 / 140 ms | 557 / 201 ms | 2 ms | 1 / 12 / 22 ms |
| 秋葉原 (14553_6450) | 4, 294 | 6, 20 | 55 | 3.4 MB (4) | 2, 2, 26 ms | 4, 24, 10 ms | 326 / 85 ms | 405 / 124 ms | 3 ms | 0 / 9 / 32 ms |
| 渋谷 (14549_6452) | 4, 344 | 1, 4.1 | 89 | 4.1 MB (4) | 2, 2, 19 ms | 5, 22, 20 ms | 301 / 92 ms | 436 / 141 ms | 0 ms | 0 / 6 / 44 ms |
| 新宿 (14549_6451) | 4, 302 | 2, 18 | 122 | 3.6 MB (4) | 4, 4, 62 ms | 10, 33, 24 ms | 615 / 147 ms | 797 / 218 ms | 2 ms | 1 / 11 / 55 ms |
| 日本橋 (14553_6451) | 2, 158 | 5, 84 | 79 | 1.8 MB (2) | 2, 6, 50 ms | 5, 25, 11 ms | 317 / 132 ms | 468 / 174 ms | 1 ms | 1 / 13 / 38 ms |
| 中目黒 (14549_6453) | 4, 271 | 0, 0.0 | 88 | 3.4 MB (4) | 2, 2, 24 ms | 6, 17, 12 ms | 205 / 47 ms | 277 / 82 ms | 2 ms | 0 / 6 / 19 ms |
| 目白台 (14550_6449) | 4, 252 | 0, 0.0 | 71 | 3.2 MB (4) | 4, 2, 23 ms | 5, 18, 10 ms | 205 / 90 ms | 307 / 124 ms | 2 ms | 0 / 5 / 18 ms |
| 世田谷 (14547_6453) | 2, 82 | 0, 0.0 | 29 | 1.1 MB (2) | 1, 1, 7 ms | 3, 9, 15 ms | 146 / 34 ms | 249 / 62 ms | 1 ms | 0 / 3 / 15 ms |
| 立川 (14536_6450) | 4, 105 | 0, 0.0 | 44 | 1.6 MB (4) | 1, 1, 18 ms | 1, 13, 7 ms | 159 / 61 ms | 257 / 84 ms | 0 ms | 0 / 8 / 47 ms |
| 多摩センター (14537_6454) | 4, 272 | 0, 0.0 | 97 | 3.4 MB (4) | 6, 2, 19 ms | 7, 24, 22 ms | 210 / 67 ms | 354 / 124 ms | 2 ms | 1 / 8 / 30 ms |
| 奥多摩 (14522_6444) | 1, 88 | 0, 0.0 | 88 | 1.1 MB (1) | 2, 2, 2 ms | 5, 9, 11 ms | 118 / 15 ms | 216 / 40 ms | 0 ms | 0 / 3 / 16 ms |

Real workers, at the full speed of this machine (the browser slows down the page only): request to `P.take` 東京駅 546, 有楽町 571, 秋葉原 598, 渋谷 376, 新宿 580, 日本橋 544, 中目黒 284, 目白台 401, 世田谷 229, 立川 208, 多摩センター 359, 奥多摩 217 ms. Through a cell worker, with the bodies of all 64 cells of the map tile: 718, 646, 577, 510, 744, 501, 248, 395, 187, 364, 378, 234 ms, of it the bodies 192, 212, 191, 147, 251, 193, 86, 140, 104, 160, 176, 70 ms; the largest cell 37, 26, 36, 31, 39, 28, 21, 41, 25, 29, 21, 17 ms; triangles of the 64 cells 139,498, 181,080, 134,784, 111,532, 193,418, 177,132, 82,394, 70,016, 27,536, 146,280, 144,024, 28,820, 44 % of them railings.

The table is for quality "mid" (phones: view radius 380 m). "low" needs less at 東京駅 2, 158, 秋葉原 2, 136, 日本橋 1, 79, 多摩センター 2, 156 KB; "high" (computers, 520 m) needs the same files at all twelve.

Walks of 1 km: 東京駅 to 日本橋 and 神田: 4 files, 307 KB at the start, 4 files, 307 KB in all, landmarks 5, 84 KB; 渋谷 to 神泉 and 池尻大橋: 4 files, 344 KB at the start, 4 files, 344 KB in all, landmarks 1, 4.1 KB; 立川 along the monorail: 4 files, 105 KB at the start, 5 files, 132 KB in all, landmarks 0, 0.0 KB.

All of Tokyo: 382 files with 14.32 MB for the map tiles (median 29 KB, 90 % below 75 KB, largest 122 KB), 206 landmark files with 1.80 MB. Readers (bytes, with brotli): stationdata.js 14.2 KB / 4.7 KB, structdata.js 28.3 KB / 8.7 KB, structlevels.js 37.7 KB / 11.7 KB, structshapes.js 41.0 KB / 13.2 KB, walldata.js 37.8 KB / 11.9 KB, wallground.js 41.9 KB / 12.4 KB.

How to read the table: "files here" = the files of all map tiles the game asks for at the start (its own rule: every cell within view radius + 220 m, for phones 600 m), one file each; "memory" = typed arrays held for them; Node = this machine, second time in the same process; "4 times slower" = headless Chromium with the page slowed down 4 times ("first" = before the engine has compiled the code, "later" = the median of four more times; everything in three new pages, the smallest value of each number); "heights of all ways" = one `t.ways()` for every line of `transportation` of a whole map tile; "the whole work of the tile worker" = unpacking, decoding, search grid, heights and hand-over, measured in the slowed page because the browser cannot slow down a worker; "one cell of bodies" = `TWShapes.builder` with slabs, parapets and railings for a cell, all its steps and `split()` together (later value). The machine (4 cores) was shared with other heavy work while this was measured (load average 10 to 14): the times are upper values. Not measured on a real phone.

What follows from it:
- **Download**: a player needs 1 to 4 files at the start and nothing or one more while walking 1 km (a map tile is 2 km wide). Before the merge it was up to 4 requests for each map tile and 1,128 files for all of Tokyo.
- **Tile worker**: 0.2 to 0.8 s for the first map tile on a slow phone, 0.04 to 0.23 s for the next ones, most of it the heights of the ways. That comes on top of decoding the map tile, off the main thread, once per tile; the download runs beside it. Give up waiting after 2.5 s (`ready(tx, ty, 2500)`): the tile is then built as today.
- **`P.take`** (cell worker, or page): at most 5 ms, once per tile; it cannot be divided. Bodies are built in slices with `B.step(3)`: half of the cells take less than 1 ms, 90 % less than 13, the largest at the big junctions 55 ms, all steps together; the longest single step (one long body, or `result()` / `split()` at the end) was 16 ms.
- **Never on the main thread**: `TWStruct.gunzipSync`, `decode`, `matchAll`. The fallback without a worker does it there and takes the tile in one piece: allowed only while the start screen is up.
- Limits of the next stage, for the whole picture at 東京駅, 渋谷, 新宿: bodies at most 8 draw calls and 60,000 triangles more, levels 4 and 25,000, walls 3 and 20,000; no single build step above 50 ms at 4 times throttle. The bodies of a whole map tile (64 cells) have 28,000 to 193,000 triangles, 44 % of them railings: draw those within 100 m only, and leave out in the distance what the fog hides.

## 10. Coverage and accuracy

Kilometres inside Tokyo, all ways with a height in the data (what `levels` does not hold lies on the ground of the game):

| km | ground | viaduct | bridge | ramp | embankment | cutting | underpass | tunnel | footbridge | deck | indoor | all |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| railway | 1159.1 | 698.2 | 45.6 | – | 194.7 | 208.2 | 1.1 | 89.6 | – | – | – | 2396.5 |
| expressway | 77.2 | 471.3 | 9.8 | – | 44.2 | 48.0 | 0.4 | 54.0 | – | – | – | 704.9 |
| road | 244.5 | 1.0 | 276.7 | 30.5 | 18.6 | 4.1 | 18.9 | 104.2 | – | – | 1.2 | 699.6 |
| footway | 197.6 | – | 125.3 | 29.9 | 12.4 | 1.9 | 6.1 | 122.2 | 134.4 | 27.9 | 84.0 | 741.8 |
| stairs | 11.3 | – | – | 58.4 | – | – | 3.0 | 13.7 | 0.1 | – | 11.5 | 98.1 |

Where the heights come from (`src`), share of the kilometres, measured / interpolated / model or neighbour / assumed:

| | off the ground, open air | tunnels | on the ground |
|---|---|---|---|
| railway | 91 / 8 / 1 / 1 % | 0 / 17 / 4 / 79 % | 96 / 3 / 1 / 1 % |
| expressway | 92 / 6 / 2 / 1 % | 0 / 14 / 0 / 86 % | 97 / 2 / 0 / 0 % |
| road | 75 / 21 / 3 / 1 % | 1 / 46 / 1 / 52 % | 96 / 3 / 0 / 1 % |
| footway | 69 / 20 / 9 / 2 % | 2 / 45 / 1 / 52 % | 88 / 4 / 0 / 8 % |
| stairs | 58 / 39 / 1 / 3 % | 8 / 46 / 0 / 47 % | 62 / 8 / 0 / 31 % |

The survey (laser scan of Tokyo, 23 wards 2024 and Tama 2023) does not cover everything: the neighbouring prefectures along the borders, the grounds listed below, and what was built later. Raised ways inside the map tiles, measured / interpolated / model or neighbour / assumed:

| raised ways (kinds 1, 2, 3, 8, 9) | with a survey, km | | without a survey, km | |
|---|---|---|---|---|
| railway | 728.0 | 89 / 9 / 0 / 1 % | 110.2 | 3 / 11 / 4 / 81 % |
| expressway | 460.5 | 94 / 5 / 0 / 0 % | 82.4 | 3 / 11 / 12 / 74 % |
| road | 269.5 | 80 / 19 / 0 / 1 % | 92.2 | 30 / 53 / 0 / 17 % |
| footway | 301.0 | 72 / 20 / 5 / 2 % | 61.3 | 8 / 25 / 58 / 9 % |
| stairs | 57.9 | 59 / 37 / 1 / 3 % | 8.5 | 34 / 61 / 0 / 4 % |

Bodies: 13,485 decks with 61,512 supports (frame 19,981, column 13,828, portal 5,776, post 6,146, wall 1,231, arch 445, abutment 14,105) and 99,773 columns; 32,960 more ends of spans without a support. A real pier was measured for 4.0 % of the supports, the rest is set by rule: usual spans, a joint where the class or the height changes, no foot in a carriageway, on a track, in a doorway or in a stair.

| supports | all | measured: survey model | scan | map | set by rule |
|---|---|---|---|---|---|
| railway | 28,223 | 371 | 210 | 8 | 27,634 |
| expressway | 8,787 | 660 | 4 | 11 | 8,112 |
| road | 12,958 | 373 | 99 | 11 | 12,475 |
| footbridge, deck | 9,997 | 288 | 32 | 6 | 9,671 |
| monorail | 1,547 | 73 | 318 | 2 | 1,154 |

17,709 stairs and slopes (17,162 with steps, 535 escalators, 12 moving walkways; 11,920 on the ground, 4,008 free, 1,781 below the ground), 479 lifts, 5,614 names, 81 survey models. Marked stairs: noHeight 684, count 738, building 385, carriageway 321, incline 270, steep 187, footInAir 182, headInAir 164.


How good the heights are:
- Laser scan itself 0.05 to 0.1 m on hard surfaces. Against the independent readings of the measuring stages: roads 96.0 % within 0.3 m, footways 79.3 % (the rest are roofs the first reading had taken for the way); railways and expressways every 2 m against the scan points 90.2 % within 0.35 m.
- 101 places with a height known from elsewhere: 79 within 0.3 m, 86 within 1 m; 12 are stairs on natural slopes, which `shapes` holds, not `levels`; the three others are wrong in the reference (東十条, 赤羽台 portal of the Shinkansen, 胸突坂).
- Interpolated: half of the places are within 0.08 m over gaps of 80 m on roads, 0.24 m on footways, 1.2 m on stairs.
- A way of the map finds its line: marked lines (bridge, tunnel, layer) 99.98 to 100 % of 3,760 km, unmarked railways and expressways 100 %; unmarked roads 89.1 % and footways 90.7 % of what the data holds, and what is missed lies on the ground but for 2.4 km. Height error 50 / 99 %: railway 0.010 / 0.041 m, expressway 0.011 / 0.057, road 0.016 / 0.11, footway 0.017 / 0.11, stairs 0.07 / 0.4. Height of a neighbour taken: 0.002 % of parallel railways, 0.009 % of expressway lines, 0.06 % of footways, 1.1 % of stairs above others. With lines moved by up to 1.5 m (a new edition of the map) still 99.8 to 99.9 % of the marked ones (stairs 99.4 %). The map of today against the data: 98 % of the samples have the same way.
- Places without a survey (heights from elevation tiles and neighbours): 皇居, 赤坂御用地, the parliament quarter, 防衛省, 横田基地, the barracks of 立川, 練馬, 十条 and 三宿, 米軍多摩サービス補助施設.

## 11. Checks and known errors

| Check, limit | places checked | beyond | |
|---|---|---|---|
| Every number finite and in a sane range | 99,630 | 4 | all finite; the four are decks only 0.5 m wide |
| Deck line and wall line equal on both sides of a border between map tiles | 13,523 | 78 | the rest are ends of walls that differ by a corner, and decks that end at the border |
| Head of a support not above the way it carries, 0.15 m | 62,085 | 22 + 5 without a value | (99 %: 0.03, largest 1.10 m) |
| Head of a support more than 0.35 m below the way, with no lower way on the deck | 1,571 | 183 | closed by the side faces (`down`) (99 %: 2.35, largest 2.68 m) |
| Crossbeam not in the ground, at least as deep as the slab | 193,374 | 0 |  |
| Column not farther beside its deck than 4 m (footbridges), 16 m (others) | 61,512 | 156 | supports in the shape of an L, their cap reaches over a street: real |
| Foot of a column on the ground of the laser scan: at most 0.6 m above, 1.4 m below | 81,355 | 1,959 | all of them below it: foundations in the survey models, piers in cuttings (99 %: 1.75, largest 10.14 m) |
| Foot of a column on the ground of the elevation tiles where there is no scan, 1.5 m | 14,388 | 28 | (99 %: 0.04, largest 13.74 m) |
| Column that ends above the ground stands on a lower deck | 387 | 11 |  |
| No single column under a deck wider than 24 m | 12,687 | 131 | assumed positions where carriageways merge |
| Assumed column not in a carriageway, on a track, in a stair | 81,081 | 18 | and on a track 0, in a stair 2 |
| Measured column (scan, survey model, map) not in a carriageway | 3,387 | 464 | real: the width of the drawn carriageway is wrong there, flag `road` |
| Measured column not on a track | 3,387 | 8 |  |
| Measured column not in a stair | 3,387 | 113 |  |
| Top of a landmark or survey model not above the way, 0.02 m | 10,791 | 17 + 23 without a value | (99 %: 0.00, largest 0.70 m) |
| Top of a landmark or survey model not more than 0.6 m below the way | 10,791 | 0 + 22 without a value | (99 %: 0.35, largest 0.58 m) |
| Side faces of a raised surface end inside a body, 0.1 m | 1,115,343 | 305 | (99 %: 0.00, largest 2.08 m) |
| Way not below the top of its slab, middle and edges, 0.03 m | 1,088,459 | 1,707 | (99 %: 0.00, largest 0.55 m) |
| Way not under the surface of another way beside it, 0.06 m | 403,189 | 1,240 | footways that lead under a neighbour at a flat angle, noses of ramps (99 %: 0.07, largest 1.58 m) |
| Raised end of a road, expressway, footway or stair: another way, stair, lift, platform or deck goes on there, 1.2 m | 36,438 | 1,387 | doors on upper floors, ends of the map or of the survey: closed ends, section 4, rule 10 (99 %: 8.08, largest 43.82 m) |
| The same, railways | 5,049 | 153 | most are real: buffer stops of terminal tracks (99 %: 7.71, largest 18.76 m) |
| Two ways that cross, one above the other on the map, differ by more than 0.6 m | 10,230 | 369 | nearly all really meet on one level (pavements, switches, marks of the map that reach too far); the real errors are listed below |
| Clear height under a span that crosses another way: road 3.3, track 4.4, footway 1.9 m | 4,618 | 164 | mostly ways that run in or beside the deck itself; underpasses with a real low ceiling |
| A level that exists at the foot of a stair, 0.3 m | 17,025 | 4 + 5 without a value | (99 %: 0.03, largest 1.48 m) |
| A level that exists at the head of a stair, 0.3 m | 17,025 | 10 + 6 without a value | (99 %: 0.04, largest 0.83 m) |
| Foot of a stair not in a drawn carriageway | 14,878 | 336 | the drawn width is an estimate |
| Stair not steeper than 45 degrees | 17,025 | 88 |  |
| Edge of a platform at its distance from the track, 0.35 m | 39,801 | 17 + 1 without a value | (99 %: 0.16, largest 0.58 m) |
| Floor of a platform at its height above the bed, 0.25 m | 39,800 | 58 | (99 %: 0.14, largest 1.63 m) |
| Wall beside a railway: track bed at its head or foot, 2.5 m | 12,364 | 57 | (99 %: 2.19, largest 4.96 m) |
| Wall not across a stair, track, street or raised way | 208 | 175 | of the places where a line meets a wall at all; every other crossing has its opening |
| No wall through a platform | 18,720 | 0 |  |
| No wall through a column | 3,560 | 857 | the wall touches or enters the column: harmless |

Also run on the final data, all passed:
- `join/test.mjs`, 10,282 checks: every file and reader, both ways to unpack, cut, foreign and damaged files, borders of the map tiles, worker and page with a slow, missing and broken network, memory.
- `join/groundtest.mjs`: the ground beside walls in all 18,462 cells of the game that have one: every number finite, no hole, no overlap.
- Levels: 25,415 crossings of two ways, 16,031 of them 1.5 m and more apart in height, 189 in another order than the `layer` of the map says. Pairs with such an order that are clearly apart and in that order: road over road 96 %, road and footway 95 %, two footways 93 % (the rest mostly on one level or less than 2 m apart).
- Walls: a street of the map meets a drawn wall without an opening at 479 places (of 26,481 km), service roads and tracks at 728 (9,591 km), footways at 1,815 (12,336 km). These are ways drawn a few metres off that slip through at a flat angle (`F.room()` settles the streets), paths in parks and woods, and passages the map does not mark: a footway that meets such a wall stops or is led along it (`walls/crossings.mjs --list`).
- Platforms: 936 of 937 with all edges on the right side of their track, none with a track of its storey through the floor.

**Every place beyond a limit, with coordinates:** `.github/dev-tools/structures/join/known.tsv` (5,589 spots, neighbours within 20 m in one line; the key in the third column is explained at the head of the file). When something looks wrong at a place, look there first: `awk -F'\t' -v x=-6100 -v z=-900 '!/^#/ && ($1-x)^2+($2-z)^2 < 40000' known.tsv`. The long lists of the stages are in `levels/notes.md`, `shapes/notes.md` and `walls/notes.md`.

What to know beyond the table:

**Heights**
- Newer than the scan, so assumed: 京王線 千歳烏山 to 仙川 under construction, 西武新宿線 near 東村山, THE LINKPILLAR at 高輪, the temporary bridge at 日野 (1252186557), the cruise terminal, three sidings of 東武 (1390657543, …44, …46).
- Four tracks at 代々木 (−5482, −33) to (−5485, −28) are called viaduct although they lie at street level: harmless, their height is right.
- お伝い橋 (−440, 2575) lies over water below 1.0 m T.P.
- At 291 nodes of the map two ways keep heights that differ by 1 m or more (`levels/joints_left.json`: x, z, metres, ways, lift of the map there). Nearly all are real: lifts, a path that passes below a deck, winding stairs, car parks and helical ramps the map draws as one point, e.g. the ends of the promenades of the Rainbow Bridge (−727, 4805) 42.9 m and of the 東京ゲートブリッジ (4810, 8296) 32.6, a car park (−43550, −11580) 31.6, 白丸ダム (−58236, −14421) 19.0, 渋谷 (−5922, 2129) 17.8. Not real and left as they are: (−44101, −17828) 4.3 m (too steep to join), hill roads (−54864, −12721) 3.6 and (−52410, −14115) 3.1, footways (2845, 1468), (4837, −8269), (2856, −260), (4797, −8856), (−1658, 9495), (−797, 2170), (−4132, −7750) 2.4 to 3.1; short flights of which the map holds only the first metres (−5865, 2499), (−2289, 5901), (−12245, 1532).
- Ends above the ground (section 4, rule 10): most are doors and decks into buildings. Where the way certainly goes on in reality but nothing shows how: (−28168, 12640) street, 91 against 80 m; (3078, −6055) street on a deck at 南千住, 11 against 2 m; (8593, 1391) two ramps, 9.4 and 12.8 against −0.9; (3384, 8900) ramp, 9.3 against 2.1; footbridges and decks (2247, 5644), (2227, 5614) 豊洲, (184, −771) 竜閑さくら橋, (−2946, 8319).
- Crossings where the map puts one way over the other and the data have one level, although it is not so in reality (no scan there): footbridges (−9034, 9001) over 環八, (−14414, −369), (−30248, −411), (−51870, −13827), (−22640, 521) 多磨; overpass (−780, 8266) 東京貨物ターミナル; paths under tracks (−38013, 3076), (−4074, 11589); end of 上原水道通り (−7182, 1312) on the deck of 山手通り; terrace (3698, −4016) beside 墨堤通り. All others of the list (check "over or under the one it crosses") were looked at or are pavements, crossings and switches on one level.
- Gradients that look wrong and are not certain: 首都高2号 (−4542, 6856) 13 %, 甲州街道 (−9630, 951) 19 % over 18 m, 葛西橋通り (10798, 1734) 12 % over 39 m, depot track of the 舎人ライナー (279, −13079) 7 %, 東京モノレール (−380, 15082) 9 %; steps of 3 m in 常磐快速線 at 上野 (865, −3536) and of 2.4 m in the covered loop of 大橋JCT (−7142, 3323).
- Elevation tiles z15 14521/6444 and 14523/6447 of the quarries near 八王子 are up to 198 m too high: today's ground of the game is wrong there, not the data.

**Bodies**
- Only about 4 % of the columns stand where a real one was measured (`src` model, scan, map). The others stand where the usual spans and the free ground allow: right in kind and number, not in position.
- Bodies in the way of a path of the map: passages under the KK線 at 銀座 (−342, 906), (−286, 878), (−230, 777), (−297, 869), (−347, 890), (−159, 678); 日本橋 (687, −361); 台場 (1213, 5519), (551, 5037); (2384, 5796). Leave these triangles out of the collision within 1.6 m of the path.
- Columns through a lower landmark deck: (−746, 4800), (330, −471). Measured piers on drawn tracks: 池袋大橋, 言問通り (828, −4710), 多摩モノレール (−32057, −1830).
- One assumed column alone under a deck 32 to 37 m wide where carriageways merge, e.g. (−759, −14143), (−7318, 2), (−10880, 1404), (−757, 3477).
- Longest raised pieces without any body below their middle line (as a rule the way lies just beside the slab of its neighbour; close them by `bare`): tracks at 東京駅 (52, −204) 50 m, (−183, −5974), (619, −2331) 40, (−4379, −11047) 35; expressways (−636, −15155) 100 (beyond the border), (−13426, −13180) 35, (7346, −15154), (11121, 4632) 25; footway (−2838, 3846) 110 and road (−2811, 3840) 60 at 高輪 (perhaps still being built); roads (13762, −5331) 60, (−328, −2250) 40; footways (−4635, −5939) 40, (−12983, 7580) 35; beyond the border (−24242, 15683) 160, (−21892, 12391) 95.
- Landmarks: parapets and kerbs of the model may stand above the outer 1 m of a way. No upper face below a way: Rainbow Bridge at 台場 (65, 5101) to (145, 5149) and (394, 5115) to (525, 5049), 両国橋 (1894, −1480), 勝鬨橋 (730, 2152), (676, 2043), 築地大橋 (343, 2409), (252, 2344), 清砂大橋 (6688, 1712), 葛西 (7711, 1148), (9637, 1972), (−3421, 6614), 南大沢 (−35142, 7672), (−35222, 7684): the outermost metre of a footway or the joint at the end of the bridge.
- Lanes of car parks on roofs and upper floors, e.g. 南大沢 (−33490, 7590), have a slab of their own, as wide as the lane, with gaps between them: where the model of the building has its roof there, draw the surface only and leave the slab and its columns out.
- Two abutments may stand in one place where a wall has the mark 4 and the bridge has its own.

**Stairs**
- Foot or head without a level (more than 0.5 m): feet (−31630, −5633), (386, 2542), (−2661, −8586); heads (−29247, 15267), (−38095, −9771), (−27232, 14786), (−28793, 15572), (−11682, −6104), (8337, −4099).
- About 140 stairs on the ground lie more than 1 m below the elevation tiles, 17 up to 2.9 m above: the ground is to follow the stair (`build`), not the other way round.
- 684 of the 17,709 stairs have no measured end: their rise comes from the number of steps or from the usual slope (`noHeight`).

**Platforms**
- Next to a level that does not fit: 上野 11;12 (865, −3533), 9;10 and 16;17, 渋谷 1;2 (−6184, 2524) 0.9 m, 代々木 2;3 (−5852, −196), (−1488, −7394). Without a track in the data: 新宿 2;3 (−6102, −1042). Trains stop along less than 90 % of the edge: 武蔵五日市, 新宿 6, 日暮里 (777104563).
- Missing: 東武 浅草 (inside the department store), upper end of 高尾山, 滝本 and 御岳山 of the cable cars.

**Walls**
- At 93 of 11,221 places where a raised or sunken way meets a wall the two contradict each other (the way ends half-way up, or at the foot without a mouth); the way is right.
- 191 ways (tracks, expressways and paths in cuttings) run under a street bridge the survey and the elevation tiles took for solid ground: cut a passage between the two mouths, as for a tunnel (`mouths`, type 8 openings).
- Numbers of one wall differ at a border: (−43218, −11203) 0.5 m, (−11847, −12095) 1.9; gaps of 1.5 m (−45661, −12052), (1984, −7247).

**Places without a survey** (elevation tiles and neighbours only): see section 10. Outside Tokyo, on the far banks of 多摩川, 境川 and 江戸川 and north of the border to 埼玉, there is mostly no scan either: heights and columns there come from the model or from neighbours, else they are assumed (`src` 3), and serve that nothing ends in the air at the border.

## 12. Sources, licences, credit lines

| Source | Used for | Licence | Credit |
|---|---|---|---|
| Laser scan of Tokyo and its 0.5 m ground grid, wards 2024, Tama 2023 (東京都デジタルツイン実現プロジェクト, downloaded from the G空間情報センター) | heights of all ways, edges of decks, piers of monorails, trusses and arches, platforms, canopies, walls | CC BY 4.0 | 「東京都デジタルツイン実現プロジェクト 区部点群データ・多摩地域点群データ」（東京都）を加工して作成 |
| Bridge models of Project PLATEAU (2025 edition) | bodies of 124 big bridges, 48 single models, columns under 1,700 ordinary bridges | PDL 1.0 (compatible with CC BY 4.0) | 出典：国土交通省 Project PLATEAU「3D都市モデル（橋梁モデル）」を加工して作成 |
| OpenStreetMap, raw extract | courses, names, stairs, lifts, platforms, tunnel marks, kinds of openings in walls | ODbL 1.0 | © OpenStreetMap contributors |
| OpenStreetMap, points `railway=signal` and the railway lines within 13 m of each, asked from Postpass on 26 Dec 2026 (`.github/dev-tools/structures/shapes/signals/`) | place, heading, side and lamps of 99 railway signals: the table in `js/signals.js` (not in `data/struct`) | ODbL 1.0 | © OpenStreetMap contributors |
| Elevation tiles of the GSI | ground where the survey has none, comparison | terms of the GSI | 国土地理院「地理院タイル」を加工して作成 |
| Air photos of the national survey (GSI tiles 全国最新写真) | looked at; read off, about 0.5–1 m: edges of twelve decks in the west, ribs, struts and supports of 18 bridges | terms of the GSI | the same line as above |
| Published descriptions of bridges, photographs, a guide book | lengths, spans, numbers of steps, forms and colours; only looked at, no picture and no text in the files | – | – |

`data/struct/*.bin` is a derived database of OpenStreetMap in part (courses, names, kinds): offer it under the ODbL 1.0 as the other map-based files in `data/`; the credit of the laser scan and of PLATEAU stays with it. No wording is prescribed by the Tokyo Metropolitan Government; the one above is ours.

Line on the screen (one source more than today, `index.html` `#attrib`):
`© OpenStreetMap contributors / OpenFreeMap ・ 国土交通省 PLATEAU ・ 地理院タイル ・ 東京都 点群データを加工して作成`

Entry for the list of sources in the menu:
`東京都デジタルツイン実現プロジェクト（区部・多摩地域点群データ）` — 高架・橋・歩道橋・階段・擁壁・駅のホームの高さと形。東京都の点群データ（CC BY 4.0）を加工して作成しました。https://www.geospatial.jp/ckan/dataset/tokyopc-23ku-2024 ・ https://www.geospatial.jp/ckan/dataset/tokyopc-tama-2023

Lines for the README (section データ出典・ライセンス):
- 高架・橋・歩道橋・階段・擁壁・ホームの高さと形（`data/struct/`）: 「東京都デジタルツイン実現プロジェクト 区部点群データ・多摩地域点群データ」（東京都、[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.ja)）、国土交通省 [Project PLATEAU](https://www.mlit.go.jp/plateau/)「3D都市モデル（橋梁モデル）」、国土地理院「地理院タイル」を加工して作成。経路・名称は © OpenStreetMap contributors（ODbL 1.0）。`data/struct/` は OpenStreetMap の派生データベースを含み、ODbL 1.0 で提供します
- 実測でないもの（公開データに無いため推定した柱の位置、桁の高さ、階段の幅、擁壁の表面、屋根の高さなど）は `.github/dev-notes/structures-data.md` に区別して記しています

## 13. Building the data again

Inputs, order, run times, tests: `.github/dev-tools/structures/README.md`. The site needs none of it: the files in `data/struct/` are ready.

- After every change of a reader in `js/` or of a file in `data/struct/`: `node .github/dev-tools/structures/join/test.mjs` (6 s, no packages, no network; exit code 1 = failed), and raise the cache version (`?v=`), because the files keep their names.
- The readers are ordinary scripts that hang their name on `globalThis`. Do not turn them into modules: the classic worker loads the same files.
- `join/view/` is the quickest way to look at the data of a place without the game.
- One more reading of a single height goes into `levels/linefix.json` (this line only) or `levels/hand.json` (the neighbours follow), a wrong course into `shapes/line_fixes.json`, a measured pier position into `shapes/known_spans.json`; then the steps named in the README. Never edit a `.bin`.
