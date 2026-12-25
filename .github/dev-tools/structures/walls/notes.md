# Retaining walls and stations open to the sky: files, readers, rules

## 0. Read this first: what changed when the data sets were joined
This text describes the files **between** the stages (`data/walls/`, `data/stations/`). The game ships them inside `data/struct/*.bin`, read by `js/structdata.js`, `js/walldata.js` and `js/stationdata.js`; how to load them, and everything that differs, is in `.github/dev-notes/structures-data.md`. Fields, marks, openings and rules are the same. After this text was written:
- Walls end 0.10 m below every way that meets them well above their foot and are open where one goes through near the foot, also at flat angles (tracks, expressways, stairs as they are drawn, river walls); both sides of a tile border are cut alike. No wall stands up in the middle of a platform.
- Final counts: 393 files, 285,692 chains, 694,902 parts, 26,757 openings; 11,221 places where a way of the level model meets a wall, 93 of them contradict each other; 191 ways run under a street bridge the survey took for solid ground.
- Platforms: floors of `floor_fixes.json` (levels), corners that stood more than 0.25 m wrong from the drawn track moved.
- Reader: `strip()` begins a leaning wall after a bank with the last cross-section of the bank (before, a wedge under its face stayed open at about 25,000 places); `wallground.js`: no division by zero where a wall lies exactly on a line of the lattice, no missing triangles where a crease runs back over itself. `join/groundtest.mjs` checks every cell of Tokyo that has a wall.

For the agents who wire this into the game. World frame of the game everywhere: metres, +x east, -z north, y = elevation T.P., origin Tokyo Station. "Left" is always seen from above, walking along the line. *Measured* and *assumed* are told apart throughout.

| What | Where | Size |
|---|---|---|
| walls, one file per map tile of zoom 14 | `data/walls/<x>_<y>.json` | 393 files, 16.0 MB of text, 9.2 MB with brotli; median 15 KB, 90 % below 58 KB, largest 110 KB |
| platforms and their roofs, one file per map tile of zoom 12 | `data/stations/<x>_<y>.json` | 33 files, 147 KB with brotli; median 2.4 KB, largest 18 KB |
| reader of the walls, ground beside them, room of a street, assumed look | `js/walldata.js` (`TWWalls`) | 43 KB, 15 KB with brotli |
| the ground mesh with walls as steps (optional, tested) | `js/wallground.js` (`TWWallGround`) | 42 KB, 14 KB with brotli |
| reader of the stations | `js/stationdata.js` (`TWStations`) | 17 KB, 6 KB with brotli |
| build scripts, tests, checks | `.github/dev-tools/structures/walls/` | |

The three modules are plain scripts without imports: `import './walldata.js?v=1'` in the page, `importScripts` in a classic worker, `import` in Node; each puts one object on `globalThis`. No dependencies, no three.js. A missing, cut, foreign or changed file gives `null` ("nothing known"), never an exception (magic word, version, tile number, counts and a checksum are tested).

## 1. Walls

### 1.1 What is in the files

Every step of the ground of 0.8 m or more over at least 5 m that the 0.5 m ground grid of the survey shows (st-levels, 12,262 km of raw lines), kept where a walker can meet it (within 40 m of a mapped way, a building or a public place), traced again as straight pieces with crisp corners, joined over short gaps, opened where streets, stairs and paths go through, and measured again on both sides. A step counts when three quarters of its height, or 1.2 m, lie within one metre of distance (steeper than about 50 degrees).

**Banks** are in the files too (1,496 km of raw lines more): steps of 1.5 m or more with a slope of at least 0.6 (31 degrees), of 1.2 m with at least 0.8, 6 m long or more, within 12 m of a street or 8 m of a building or in a temple, cemetery, school, park or another public place. Some are built slopes, some are walls that the survey shows smeared because it only interpolates the ground between houses; from above the two cannot be told apart. `run` is what was measured. `t.bank(p)` is true for everything 2 m or more wide from foot to head and gentler than about 53 degrees: that is a slope of the ground, not a wall (1.3). What is gentler or lower stays ground of the elevation tiles, so do banks gentler than 45 degrees all along that are lower than 1.8 m, or lower than 2.5 m and shorter than 16 m.

A **chain** is a line without gaps. It consists of **parts**, each of one kind with its own heights. Arrays of a decoded tile `t` (`p` = part, `k` = vertex, `first[p] <= k < first[p] + count[p]`):

| Field | Meaning |
|---|---|
| `P[2k], P[2k+1]` | x, z of the middle of the wall's face. **The high side is on the left** (direction (dx, dz): the unit vector (dz, -dx) points to it) |
| `F[k]`, `H[k]` | level of the ground at the foot and at the head, steps of 0.1 m. The last vertex of a part and the first of the next one in its chain are one place, but may differ in height: the terrace behind or in front is stepped there |
| `run[p]` | how far the face leans back from foot to head, metres, steps of 0.25 (0 = upright). Banks have a `run` of 0.7 to 1.7 times their height |
| `kind[p]` | `KIND`: lot, street below (the wall stands at a street and holds the ground above it), street above (the street runs on top), temple or shrine, cemetery, castle, park, school or hospital, public, sport, farm, works, open (between lots without a mapped building near), wood, water, stairs |
| `mark[p]` | `MARK`: 0 none; 1 bank of a river, canal or moat, quay of the harbour, 2 side of a railway, 3 side of an expressway: **these belong to js/water.js, js/beds.js and the level model, do not draw them twice**; 4 bridge abutment: here a railway, street or footway passes over the upper edge on a bridge that begins there (as wide as the way; draw it unless the bridge draws its own; nothing stands on top); 5 inside a building, or the edge of a pit a building stands in today: the building covers it. Use it for the levels of floors, leave it in `F`, and draw its plain face with nothing on top: mapped outlines of houses are some decimetres off, without the face one looks through the slit between house and wall under the high ground; 6 is not used |
| `top[p]`, `ev[p]` | what the map shows at the upper edge: 1 a house stands on it, 2 a small street, 3 a main street; barrier of the map: 1 wall 2 fence 3 hedge 4 guard rail 5 retaining wall, + 8 x its material (1 concrete 2 stone 3 blocks) |
| `end0[p]`, `end1[p]` | `END`: free, at another wall, opening, west / east / north / south border of the map tile, goes on (next part of the chain) |
| `open[8j...]` | **openings**: x, z, type (`OPEN`: 1 street, 2 stairs of the map, 3 path, 4 notch, 5 level, 6 ramp, 7 steep like stairs, 9 track), width, dx, dz (unit vector up across the wall), level at the foot and at the head. **Type 8 is a hole, not a gap: the mouth of a tunnel, an underpass or a track under a bridge.** The wall goes on above it; level at the foot = floor of the tunnel |

### 1.2 Reading

```js
import './walldata.js?v=1';
const W = globalThis.TWWalls, store = new W.Store({ base: 'data/walls/', query: '?v=1', max: 12 });
const t = await store.get(tx, ty);              // zoom 14; W.has(tx, ty) says without loading whether there is a file
while (!t.prepare(2)) await nextFrame();        // spatial index in slices of 2 ms (otherwise the first question builds it at once)
t.each(x0, z0, x1, z1, (p) => {                 // the parts near a cell
  if (t.mark[p] >= 1 && t.mark[p] <= 3) return;   // rivers, railways, expressways: other modules
  t.clip(p, x0, z0, x1, z1, (line, from, to) => { /* x, z, foot, head, x, z, foot, head ... ; neighbouring cells get the same end points */ });
});
t.nearest(x, z, 3)            // { part, k, t, d, side (1 above, -1 below), across, x, z, foot, head } or null
t.cross(ax, az, bx, bz)       // first wall on the way from a to b: { part, t, up, foot, head ... } or null
t.cross(ax, az, bx, bz, ok, y) // the same for somebody whose feet are at level y: a mouth (type 8) at that level is no obstacle
t.mouth(x, z, y)              // number j of the mouth at this place for feet at level y (data in open[8j...]), or -1
t.offset(p, d)                // the line moved by d metres towards the high side, corners mitred, parts of a chain meet
t.strip(p, x0, z0, x1, z1, (S, from, to) => ...)   // face and coping of the wall inside a cell, ready for triangles (1.5)
t.bank(p)                     // true: a slope of the ground (1.3), no face to draw
t.slope(p); t.height(p)       // height / run (Infinity: upright), mean height of a part
t.look(p)                     // ASSUMED material, what stands on top, age, batter (1.6)
```

Times on a desktop computer. Decoding: median 0.4 ms, 95 % below 8 ms, the very first one about 20 to 30 ms (code still cold). Index: 1 to 11 ms, in slices with `prepare(ms)`. Memory: median 87 KB a file, largest 686 KB, index about as much again. A question to the index takes 1 to 2 microseconds. Tried in Chromium too: page, classic worker, and a page with the processor slowed down six times (first file 200 ms with cold code, then 60 ms; index in slices). On a phone (4 to 6 times slower) decode in the tile worker:

```js
importScripts('walldata.js?v=1');  const t = TWWalls.decode(text, tx, ty);  if (t) t.prepare(0);  postMessage({ t }, TWWalls.buffers(t));     // worker
const t = TWWalls.revive(event.data.t);                                                                                                    // page: methods are back
```

### 1.3 The ground at a wall

**Why the game's ground is wrong there today.** A pixel of the elevation tiles (zoom 15, 3.9 m) holds the *mean* of the survey over its area (checked: rms 0.02 to 0.04 m on level ground), the lattice of js/lattice.js takes the median of 4 x 4 pixels at nodes 7.75 m apart. A wall 3 m high becomes a sawtooth slope 8 to 12 m wide.

**The way out, measured.** Because a pixel is an exact mean, a wall whose line, foot and head are known can be taken out of it again. `W.field(tiles, window)` does that:

```js
const F = W.field([t, ...neighbours], { i0, j0, w, h, data });    // window of the RAW raster (Terrain.windowPx), before anything is levelled
F.at(x, z)        // the ground: level terraces that end at the wall, its foot height below, its head height above
F.terrace(x, z)   // the same without the last 3 m being drawn to the foot or head: THE LEVEL OF THE LOT the place belongs to
F.pixel(i, j)     // terrace height of one pixel;   F.cook() all of them at once
F.wall(x, z, r)   // nearest wall over all tiles;   F.room(line, half) free width of a street (1.4)
```

Against the 0.5 m grid of the survey, outdoors, all tiles with walls:

| Distance from a wall | places | elevation tiles alone: rms, more than 0.5 m off | `F.at` | 
|---|---|---|---|
| under 2 m | 120,000 | 0.63 m, 31 % | 0.19 m, 2.2 % |
| 2 to 4 m | 227,000 | 0.34 m, 9.1 % | 0.24 m, 3.2 % |
| 4 to 12 m | 747,000 | 0.19 m, 1.8 % | 0.19 m, 2.0 % |
| farther | 4.8 million | 0.12 m, 0.8 % | the same |

(Two tiles with quarries left out of the last row, see 5.1.)

**The mesh.** `js/wallground.js` turns this into triangles for the lattice squares a wall runs through, and `beds()` makes the streets level across their width without lifting or lowering what lies behind a wall. Tests with the game's own js/lattice.js (`patch.mjs`, `streets.mjs`), errors against the 0.5 m grid of the survey, outdoors:

| 36 cells each of six tiles (Waseda, Machida, Seta, Shibuya, Oizumi, Ueno) | lattice as today | walls as steps |
|---|---|---|
| *without streets:* under 2 m from a wall | 1.07 m, 61 % more than 0.5 m off | 0.23 m, 3.9 % |
| 2 to 4 m | 0.84 m, 50 % | 0.27 m, 6.0 % |
| 4 to 12 m | 0.45 m, 21 % | 0.28 m, 7.6 % |
| farther | 0.27 m, 6.8 % | 0.26 m, 6.0 % |
| *with streets made level:* on a street | 0.26 m, 4.7 % | 0.20 m, 2.4 % |
| beside a street, under 2 m from a wall | 1.56 m, 61 % | 0.36 m, 7.1 % |
| 2 to 4 m | 1.62 m, 57 % | 0.44 m, 12 % |
| 4 to 12 m | 1.20 m, 37 % | 0.50 m, 16 % |
| farther | 0.38 m, 12 % | 0.33 m, 9.4 % |

No gaps, no holes; neighbouring cells agree along their common edges to 0.004 m, with and without streets. Cost per cell on a desktop computer (median of a tile; the largest cell): lattice with walls and streets 1.6 to 13.0 ms (114), today 0.9 to 2.8 (70); `surface` 0.5 to 29.7 ms (178). 200 to 3,050 triangles per cell in the marked squares, blocks of the lattice + 44 to + 141 %. The machine was busy with other work (load 9 on 4 cores); a quieter run took half as long. All of it can run in slices (`nodeSteps`, `steps`). `sub = 2` divides each square once more: 5 to 10 % less error within 2 m of a wall for 2.3 times the triangles, hardly worth it.

**Banks** (`t.bank(p)`: 2 m or more from foot to head, height below 1.35 times that) are no steps in the mesh. The ground bends along their foot line `offset(p, -run / 2)` and their head line `offset(p, run / 2)` and climbs evenly in between; levelled streets never reach into the slope. So there is no face to draw and nothing hangs in the air where the ground in front falls away. A wall that goes over into a bank, or ends at one, closes there at the height of the slope.

**Free ends.** In the survey the ground stays level at the foot and at the head up to the very end of a wall; beyond it the step goes on as a slope (middle of 3,660 ends in four tiles, 0 = foot, 1 = head: 1 m before the end 0.0 and 1.0, at the end 0.04 and 0.91, beyond it 0.6). The mesh does the same: foot and head meet only in the last 0.3 m of the wall and along a line square to its end, a slope as wide as the wall leans, at least 1.4 m. Where a street, a path or stairs go through a wall (openings 1 to 3) those points take the height of `bed`. Around the free ends of three hilly tiles, against the 0.5 m grid (rms, more than 0.5 m off): foot side, last 3 m 0.41 m, 10 % (lattice of today 0.95 m, 61 %); head side 0.38 m, 11 % (0.87 m, 59 %); beyond the end, within 2.5 m, 0.60 m, 26 % (0.75 m, 46 %).

Today's levelling of streets (8 m beyond the edge, 8 m back to the terrain) reaches through every wall beside a street: that is why the ground beside walls is worst exactly there.

```js
const G = globalThis.TWWallGround;
const fine = G.touch(F, rect, 32);                              // Uint8Array 32 x 32: squares of 7.75 m a wall runs through
const bed = G.beds(F, streets, { along, flat, blend });         // (x, z, y) => height with the streets made level: _streetBeds of js/world.js as a function of the place, with walls
// lattice: quadtree(..., fine); in the adjust step: G.nodes(F, lat, bed)  (or yield* G.nodeSteps(...))
const S = G.surface(F, lat, G.touch(F, rect, lat.n), bed);      // or r = yield* G.steps(...) in slices
S.quad[j * n + i] >= 0                                          // this square is drawn by S, not by the lattice
S.each((t) => { /* S.tri[9 t ...]: three corners x, y, z; x, z from the north-west corner of the cell, y elevation */ });
S.heightAt(x, z)                                                // height one walks on, NaN where the lattice is the ground
```

Wiring (nothing of this is in the game yet):

1. In `world._surface()` make `F` from the window and the wall files that touch the nine cells. If a file is not there yet, build the cell without walls and mark it unsettled, as for the water levels.
2. `fine` of `quadtree()`: OR in `G.touch(F, rect, 32)`, for the cell and for its four neighbours (`_mapOf`), so that both sides of a border divide alike.
3. Instead of `_streetBeds`: `G.nodes(F, lat, bed)` with `bed = G.beds(F, ways, ...)`. `ways[i].pts` = middle line, best moved by `F.room()` (1.4); `width`, `cap` as in the game's records; `along` = the function of the same name in `_bedOf` with `F.at` in place of `demY`; `flat` and `blend` as functions of the place near water. Hand over every street whose box comes within 36 m of the cell (half the width + 16 m of reach + what a cap adds): with fewer, two cells may disagree about their common edge. Tracks (`_trackBeds`) afterwards as today, but not through a wall either (`t.cross`).
4. Leave the marked squares out of `emitGround` and draw `S.tri` instead. The points on walls keep foot and head. Colour the triangles that lie on a bank by its look (1.5).
5. Every layer that `drape()` lays on the ground (land use, carriageways, pavements, paint) has to be cut by the triangles of `S` in the marked squares instead of by the block and its diagonal: `S.first[j * n + i]`, `S.cnt[j * n + i]` give the triangles of a square (sub = 1); clip the convex piece against the three sides of each and lift it to the plane of the triangle.
6. `groundY()`: `S.heightAt(x, z)`, and where that is NaN the lattice.
7. Water: js/water.js "cooks" the pixels beside banks. Parts marked 1 are not in `F` (the default test of `field()` leaves out marks 1 to 3), so the two do not meet twice. Where a marked bank and a wall of another kind stand less than 8 m apart, take the walls out of the pixels first (`F.cook()`), then cook the banks.

If this is too much for one step: `F.at` and `F.terrace` alone already give right levels for buildings, stairs, trees and people; a wall drawn on the old slope with foot and head in absolute heights looks right from below and shows a gutter up to its own height behind the upper edge.

### 1.4 Rules for what meets a wall

- **Streets.** The map's middle line is often 1 to 3 m off, the walls are not. Ask `F.room(line, half)`: `null` = draw the street as always, else places at most 4 m apart with the free width to the left and right. The street keeps its full width where there is room and moves by up to about 1.5 m; otherwise it is as narrow as it really is. On 1,119 km of streets in eight hilly tiles a wall stands inside the street's width along 34 km when the map's line is used, along 1.4 km after `room()`; 90 % of the streets that move do so by less than 0.7 m, 97 % by less than 1.5 m; 0.04 ms a street. Streets never climb a wall: where a way of the map crosses one, the file has an opening of type 1 to 3 with the width of the way and the levels at foot and head. If the two levels differ by more than about 0.5 m, make the way a ramp over the opening (type 1) or steps (type 2, or 3 and 7 for footways).
- **Openings.** Type 4 (notch), 5 (level) and 6 (ramp) are gaps the ground itself shows: garages cut into the wall, drives, forecourts. The low ground reaches in. Type 7: the gap rises as steeply as stairs (0.35 or more) and the map has no stairs there: draw steps, they are nearly always there. Type 9: a track runs through a low step. Openings are measured; what fills them (shutter, gate) is not.
- **Lots.** Between two walls a lot is level: take `F.terrace` at the middle of the lot. A house stands on the level around it: take the median of `F.at` one metre outside its outline, never a value from under it (some 80 houses of today were open pits when the survey flew; outside their walls the level is then right to about 0.5 m at five of six, the elevation tiles alone are 0.5 to 1.5 m too low). If a wall marked 5 or 0 runs through the outline, the house has a basement or garage storey on the low side: each door on the terrace it faces.
- **Buildings beside a wall.** `top = 1`: the house stands directly on the edge; no fence there. PLATEAU models carry their own base walls sometimes; they reach down to the lowest ground, so nothing gapes.
- **Stairs.** Stairs of the map that go through a wall start at the opening's foot level and end at its head level (`open`: levels and direction). Stairs beside a wall run along it: use `F.at` on the side of the wall the stairs are on.
- **Tunnels, underpasses, tracks under a street bridge** (openings of type 8). The wall is the portal. Cut a hole as wide as the opening from its foot level up to the inner height of the tunnel (level model; without it 2.5 m for footways, 4.5 to 5 m for streets and tracks). They come from the level lines, as often in pairs as a way goes in and out. Where the way is a *track or street in a cutting* that runs under a street bridge, the survey counted the bridge as ground: between the two mouths the terrain is solid at the level of the street above, and the way has to be treated as a tunnel there even if the level model calls it a cutting.
- **Tracks and expressways** (marks 2, 3): sides of cuttings and embankments that are vertical. Give them to the level model: foot, head and `run` are measured. If js/beds.js draws the side of the bed, leave the wall out within 14 m of the track.
- **Rivers, moats, harbour** (mark 1): js/water.js draws the bank from water level to the edge. The marked walls hold the true level of the edge (`H`) and are better than the pixels for it.
- **Walking.** A wall is a line one cannot cross when `head - foot > 0.45`; `t.cross(from, to)` with `up` tells climbing from falling. Collision line: the foot line (`offset(p, -run / 2)`), 0.25 m in front. With a fence on top also from above. A bank gentler than 42 degrees (`t.slope(p) < 0.9`) can be walked up: leave it out (`t.cross(ax, az, bx, bz, (p) => t.slope(p) >= 0.9)`) and walk on the slope: on a bank `S.heightAt` is its level, on a narrower one take `F.at(x, z)` between foot line and head line (`S.heightAt` gives the ground under the face there).
- **What the walls do not know.** Garden walls, fences and hedges standing on level ground are not in the files (they are not steps of the ground), nor are walls lower than 0.8 m or shorter than 5 m, nor anything under bridges and inside buildings except where the scan saw the ground.

### 1.5 Drawing a wall

`t.strip(p, x0, z0, x1, z1, f, deep, cap = 0.25)` gives what there is to draw of a wall in a cell: 9 numbers per point, foot of the face `ax, ay, az` (carried on `deep` metres into the ground along its own slope; if left out 0.5 m, 1 m for walls that lean 0.5 m or more; in ten hilly places the lower edge then still hangs above the ground at 0.2 % of the upright and 1.1 % of the leaning walls), its upper edge `bx, by, bz`, back of the coping `cx, cz`, metres along the chain `s` for a texture that goes on:

```js
const pos = [], uv = [], idx = [];
t.each(x0, z0, x1, z1, (p) => { if ((t.mark[p] >= 1 && t.mark[p] <= 3) || t.bank(p)) return; t.strip(p, x0, z0, x1, z1, (S) => {
  const n = S.length / 9, o = pos.length / 3;
  for (let i = 0; i < n; i++) { const q = i * 9, h = Math.hypot(S[q + 3] - S[q], S[q + 4] - S[q + 1], S[q + 5] - S[q + 2]);
    pos.push(S[q] - x0, S[q + 1], S[q + 2] - z0, S[q + 3] - x0, S[q + 4], S[q + 5] - z0, S[q + 6] - x0, S[q + 4], S[q + 7] - z0);      // foot, upper edge, back of the coping
    uv.push(S[q + 8], 0, S[q + 8], h, S[q + 8], h + 0.25); }                                                                       // metres
  for (let i = 0; i + 1 < n; i++) { const a = o + i * 3, b = a + 3; idx.push(a, b, b + 1, a, b + 1, a + 1, a + 1, b + 1, b + 2, a + 1, b + 2, a + 2); }
}); });
```

**Banks have no face**: the ground mesh is the slope. Colour its triangles between foot line and head line by `look(p).material`: grass, earth and rock like the ground; for a slope frame (concrete beams about 0.3 to 0.5 m wide in squares of 1.5 to 2 m, assumed) or sprayed concrete lay the face of `strip()` 3 to 6 cm above the ground. Only where `wallground.js` is not used a bank needs its face, with `deep` = 1.5.

Neighbouring cells get the same points on their common edge (1,665 of 1,665 cut ends checked), a jump of foot or head between two parts of a chain is closed by an upright triangle or quad. The upper edge is where `wallground.js` ends the high ground. A coping stands 0.02 to 0.15 m above `H`, a block wall on top 0.8 to 1.2 m: raise `by` for it. At the free end of a leaning wall the face turns back to its upper edge, so that nobody looks under it. All corners are sharp: normals per face (`flatShading`, or points not shared), not smoothed. Joints: concrete about every 5 to 10 m, weep holes (75 mm pipes) every 2 to 3 square metres: usual practice, assumed.

### 1.6 Assumed look

`t.look(p)` -> `{ material, onTop, topH, age, given, height, batter }`. No source says what a wall is made of or when it was built, except `given` (bit 1: material, bit 2: what is on top, both from barriers of the map; rare). The rest is drawn by lot, seeded with the place, from what is usual for the kind, height, batter and quarter: natural stone and tuff mostly inside the Yamanote line, diagonal concrete blocks on leaning walls, plain or patterned concrete on upright ones, hollow blocks on low ones, slope frames and grass on high leaning ones, earth and rock in woods. The same place always gives the same answer, also across files.

Share of the length of the unmarked walls:

| | concrete | diagonal concrete blocks | natural stone, diagonal | hollow blocks | tuff (Oya) | patterned concrete | grass, earth, rock | cobbles, rough stone |
|---|---|---|---|---|---|---|---|---|
| around the Yamanote line (1,073 km) | 32 % | 14 % | 25 % | 5 % | 10 % | 4 % | 6 % | 2 % |
| other wards (2,548 km) | 36 % | 19 % | 14 % | 9 % | 10 % | 5 % | 5 % | 2 % |
| Tama (6,013 km) | 32 % | 30 % | 5 % | 8 % | 2 % | 4 % | 18 % | 2 % |

On top: fence 36 %, block wall 25 %, nothing 15 %, hedge 9 %, curb 5 %, pipe rail 4 %, guard rail 3 %, high net 2 %. From the map (`given`): 55 km.

### 1.7 Numbers

Raw lines in the 393 tiles 13,635 km (st-levels, 135 tiles drawn again, see 5.1; 1,496 km of them the banks and smeared walls added here, see 1.1). Left out: farther than 40 m from every way, building and public place 1,396 km; natural scarps 930 km (by rule, assumption 2); remainders under 5 m, low gentle banks and low steps wholly inside buildings 245 km. Closed gaps and corners drawn to their point add 5 %. In the files: 11,954 km, of them 9,634 km without a mark; 285,691 chains, 687,399 parts, 2.28 million vertices, 26,751 openings.

| Kind | km | | Height (unmarked) | km | | Mark | km | | Openings | number |
|---|---|---|---|---|---|---|---|---|---|---|
| lot | 3,213 | | under 1 m | 1,672 | | none | 9,634 | | street | 6,630 |
| street below | 3,084 | | 1 to 2 m | 3,851 | | bank, moat, quay | 1,440 | | path | 5,720 |
| open | 2,937 | | 2 to 3 m | 1,940 | | inside a building | 469 | | ramp | 5,205 |
| street above | 1,064 | | 3 to 5 m | 1,607 | | side of a railway | 329 | | steep, like stairs | 3,843 |
| park | 506 | | 5 to 8 m | 470 | | side of an expressway | 44 | | stairs of the map | 2,906 |
| wood | 366 | | over 8 m | 94 | | bridge abutment | 38 | | mouth of a tunnel (hole) | 1,567 |
| school, hospital | 369 | |  | | | |  | | level | 777 |
| cemetery | 127 | |  | | | |  | | notch | 72 |
| works 80, farm 78, temple 67, sport 63, castle 1 | 289 | |  | | | |  | | track | 31 |

The two halves of a wall at the border of two files end in the same point with the same heights: 6,424 of 6,426. `run` is calibrated with made-up walls and with the upright concrete banks of the Kanda river (`leancal.mjs`): a lean under 0.5 m cannot be seen in the 0.5 m grid and is stored as 0; from 0.75 m on it is right to about 0.25 m. Unmarked walls: upright 5,124 km; leaning, steeper than 1:0.5, 1,531 km; 1:0.5 to 1:1 2,044 km; gentler 936 km. Slopes of the ground (`t.bank`): 1,410 km, 1,143 km of them without a mark.

## 2. Stations

### 2.1 What is in the files

All platforms in Tokyo that are open to the sky: on the ground, on viaducts and embankments, in cuttings, and the few in or under a building whose tracks come in from outside (Odakyu ground level and Tobu Tojo line at their termini, Keio Inokashira and Ginza Line at Shibuya, Ueno low level, Hamamatsucho monorail). Underground stations (388 platforms) are not here by design.

| Platforms | | | Tracks served (`tracks`, one entry per platform and track) | |
|---|---|---|---|---|
| all | 937, 153.3 km (386 islands, 551 with trains on one side) | | all | 1,347 (their edges are 1,351 pieces) |
| outline from the map | 807 (67 of all are drawn as a line there) | | ordinary railway | 1,131 |
| not on the map: from the scan | 64 | | Shinkansen | 14 |
| side from the scan, usual length | 48 | | trams (Arakawa and Setagaya lines) | 83 |
| side and length as usual on the line | 18 | | Yurikamome, Nippori-Toneri Liner | 63 |
| floor itself seen in the scan | 554 | | Tokyo monorail 16, Tama monorail 38 | 54 |
| not public (`closed`): 15 in the depots of 尾久 and 新木場, 5 private | 20 | | cable car | 2 |

| What is over the platforms | km |
|---|---|
| canopy, cross-section measured | 72.4 |
| canopy between two measured ones | 6.1 |
| canopy of the map, height assumed | 8.8 |
| inside a building of the map | 11.4 |
| below a structure (viaduct, bridge, building over the tracks) | 14.1 |
| open sky, seen | 15.2 |
| unknown (3.4 of them in depots) | 25.3 |

**Completeness.** 463 station names; at 457 of them every platform has its name, level and served edges, at 299 also the roof is known on 80 % of the length. By platform: level certain 930 of 937, edges 937, name 920 (the others lie in depots or are private), outline on the map 807, roof known on 80 % of the length 672. The map has 705 station names in the covered area: 457 have platforms here, 170 are only underground, 78 are neither (over the border, cable cars and ropeways, park railways, and Tobu Asakusa inside its department store, which is a gap).

**The outlines of the map were mended** (`st2d.py`; its log names every platform). 71 kept 3.4 to 7 m away from a track they serve for a part of their length and now reach the edge (品川, 東京, 赤羽, 田端, 錦糸町, ...). 21 had a track of their own storey running through them and were cut back to it (都立大学 and 庚申塚 hung on the wrong track because of that). 3 stood on the wrong storey, 4 were drawn twice, 5 belong to underground lines and are out. The tracks inside the buildings of 西武池袋, 東武池袋 and 新小平 were added. **86 outlines ended before the platform does and were lengthened along the track (`longer`)**: 67 where the scan shows floor or canopy going on, 19 by hand (list in 5.2). The limit was the length of the trains of the line.

**Platforms the map does not draw** (`made`, ids below 0; 130 of them): their side comes from the scan. The ends of 74 were read off top views of the scan together with the roofs and station outlines of the map (`MOVE` in `st2d.py`); the others are as long as their trains. Width of side platforms: `back.py`, from roofs of the map that begin at the platform, floor and canopy in the scan; tried on 26,000 places beside platforms the map does draw it is 1.3 m off on average (0.7 m where the map has a roof, 1.7 m where nothing is seen and 4.5 m are taken). 13 platforms the map has under another tag got its outline and its id, five false ones went out.

**Sides closed by a fence** (`door` 5): 原宿 1 towards track 2, 千駄ケ谷 2 towards track 1, 水道橋 1 and 代々木 4 towards the rapid line behind them. `edges()` still gives the edge there: draw a fence along it and no tactile strip; the trains pass.

**`chain`** above 0 is the chain of st-viaducts and of the level lines. Below 0 it is minus the id of a way of the map: a track the level model does not have. Lay it from the platform (list in 4.1).

Outline from the map, moved so that every edge at which trains stop lies at the right distance from its track. Level = level of the track bed + height by kind, corrected by the scan where the floor is visible. All fields are described at the head of `js/stationdata.js`; the most used:

```js
import './stationdata.js?v=1';
const S = globalThis.TWStations, store = new S.Store({ base: 'data/stations/', query: '?v=1' });
const t = await store.get(tx, ty);              // asked with the zoom 14 tile, reads the zoom 12 file that contains it (S.has(tx, ty): is there one?)
t.each(x0, z0, x1, z1, (p) => {                 // a platform that reaches over a file border is in both files: tell them apart by p.id
  p.name; p.ref; S.KIND[p.kind]; p.tracks;      // station, track numbers, kind of railway, tracks served (line, chain of st-viaducts, side)
  p.rings;                                      // outline with levels; edge[i] >= 0: at this piece trains of tracks[edge[i]] stop
  p.edges(0.9);                                 // the edges moved 0.9 m inwards: middle line of the tactile strip
  p.level(x, z);                                // floor level, NaN beside the platform
  p.roofs; p.roofAt(r, v); p.state(v);          // canopies: cross-section at v metres along the platform; what is over a place
  p.back;                                       // height of the wall behind a side platform where the scan shows it
});
```

### 2.2 Heights and distances

| Kind | platform above bed | edge from the track's middle | source |
|---|---|---|---|
| ordinary railway | 1.26 m | 1.56 m | height measured: median of 524 platforms, 80 % within -0.11 to +0.08 m; distance assumed (half a car and 0.08 m) |
| Shinkansen | 1.42 m | 1.76 m | assumed: 1.25 m above the rail |
| Tokyo monorail | 1.55 m | 1.58 m | measured at 3 platforms, 80 % within 0.06 m; above the running surface of the beam |
| Tama monorail | 1.14 m | 1.58 m | st-viaducts; above the running surface of the beam |
| Yurikamome, Nippori-Toneri Liner | 1.08 m | 1.32 m | measured at 23 platforms, 80 % within -0.03 to +0.10 m |
| Arakawa line (tram) | 0.86 m | 1.20 m | measured at 14 platforms, 80 % within -0.15 to +0.09 m |
| Setagaya line | 0.86 m | 1.35 m | height measured at 4 platforms, 0.77 to 0.92 m |
| cable car | 0.90 m | 1.40 m | assumed |

The bed is the level st-viaducts calls the track level (top of ballast or slab at the sleepers). **In stations lay the track at platform level - `HEIGHT[kind]`**: then the gap to the train is right even where bed and floor were measured from different scans.

### 2.3 Roofs, walls, doors

- `roofs[]`: stretches with one cross-section measured in the scan (height of the upper skin above the floor at points across). `canopy of the map, height assumed` (8.8 km): there is no cross-section in the file; draw a flat one over the width of the platform, 4.2 m above the floor (medians of the seen canopies: over an island 4.2 m in the middle, 4.5 m at the lower edge, 10.4 m wide; over a side platform 4.3, 4.0 and 7.9 m). Posts are not measured: assume a row in the middle of an island platform, along the back of a side platform, 5 to 8 m apart.
- `back`: wall, fence or building behind a side platform, height above the floor, `backShare` = part of the length where it was seen.
- Platform doors: `tracks[i].door`: 1 half height, seen in the scan; 2 looked for, none; 3 and 4 a rule by line, assumed; 5 a fence, no train stops at this side (2.1); 0 unknown.
- Tactile paving is not in any source for whole platforms: the strip along every used edge (`p.edges(0.9)`, 0.3 m wide, 0.8 to 1.0 m from the edge) is an assumption that holds for practically every Japanese platform.

### 2.4 Rules

- Replace the map tiles' own platform areas (kind `platform`) by these. js/tileworker.js drops the elevated ones; drop all of those that overlap a platform here.
- **PLATEAU sheds and map roofs over tracks.** js/plateau.js opens large sheds from below (`CANOPY_*`), js/tileworker.js gives long thin footprints 5.2 m. Hide such a solid where at least 30 % of its outline lies over platforms whose `state` is a seen canopy here, and draw `roofs` instead; keep it where the state is `inside a building of the map`.
- Viaduct decks: js/beds.js re-levels platforms (`plats`); with these files it should take level and outline from here and only draw what carries them.
- Side walls of platforms on viaducts: down to the deck, with a parapet or screen of `back` where measured, else 1.3 m (assumed).
- Stairs, lifts and concourses are not in these files (st-levels has the stairs of the map).
- Names: `name` is the station, `ref` the track numbers as signed (`3;4`), `line` in tracks the name of the line in the map.

## 3. Assumptions

1. Walls: material, age, what stands on top (1.6). A lean below 0.5 m cannot be seen and counts as upright. Heights are those of the ground at the survey (wards 2024, Tama 2023).
2. Natural scarps were left out by a rule: ground steeper than 0.12 to 0.45 (by kind of place and batter) on *both* sides, no building within 6 m. In woods the line between "wall" and "scarp" is uncertain either way.
3. Platforms: heights by kind above the bed where the floor is not visible. 18 platforms are made with side and length as usual on the line, 48 with the side from the scan (`made`); how long the trains of a line are (`CAP`, `USUAL`, 19 platforms lengthened by hand) is general knowledge, not measured. Widths: where the map draws a platform as a line (`lineOnly`) 3 m or up to the second track, elsewhere see 2.1.
4. Bed levels taken from the neighbourhood, not measured on the spot: `byHand` (list in 5.2).
5. 千歳烏山 and 芦花公園 (Keio line): the map draws the tracks on the new viaduct, the scan still shows the old stations on the ground. The four platforms are put beside the raised tracks of the level model (8 m above the old bed, assumed) at the old place; nothing is known about their roofs and walls.

## 4. Checks

```
node test.mjs                 files, readers, broken files, store, ground mesh, stations; needs only data and js; about 10 s
node check.mjs [lines.ndjson] [--walls] [--list]     platforms and walls against the merged level lines (sd-levels)
node count.mjs --list         stations of the map with and without platforms
node ground.mjs [x_y ...]     ground beside walls against the 0.5 m grid (needs work/grid)
node patch.mjs x_y [a b]      ground mesh against the 0.5 m grid, gaps, times
node streets.mjs x_y [a b]    the same with streets made level, next to what the game does today
node leancal.mjs [x_y ...]    how wide a wall of known lean looks on the 0.5 m grid
node stairfit.mjs [stairs.ndjson]    the stairs of sd-shapes against walls and ground
node table.mjs; node sttable.mjs     the tables of this file
node crossings.mjs --list     ways of the map that run through a wall
gaps.py [m2]                  places the survey leaves out (needs work/grid and Python)
```

### 4.1 Against the level model

State of the level lines: 25 December, 00:47 UTC, the last version, 83,874 lines. An edge counts as right when its track lies on the proper side within 5 m for more than 70 % of its length, the median distance within 0.35 m and the median height within 0.25 m of the table in 2.2.

**Platforms: 911 of 937 (97.2 %) with all edges right, 1,318 of 1,351 edges (97.6 %).**

| Kind | places | distance from the track, 5 / 50 / 95 % | platform above the line, 5 / 50 / 95 % |
|---|---|---|---|
| ordinary railway | 54,884 | 1.51 / 1.56 / 1.62 m | 1.15 / 1.26 / 1.36 m |
| cable car | 10 | 1.38 / 1.40 / 1.42 m | 0.66 / 0.91 / 0.96 m |
| Yurikamome, Nippori-Toneri Liner | 824 | 1.27 / 1.31 / 1.37 m | 1.02 / 1.09 / 1.23 m |
| Tama monorail | 639 | 1.51 / 1.59 / 1.66 m | 1.11 / 1.14 / 1.17 m |
| Setagaya line | 152 | 1.28 / 1.35 / 1.43 m | 0.83 / 0.86 / 0.89 m |
| Arakawa line | 253 | 1.16 / 1.20 / 1.24 m | 0.84 / 0.86 / 0.89 m |
| Shinkansen | 1,500 | 1.70 / 1.76 / 1.82 m | 1.23 / 1.43 / 1.65 m |
| Tokyo monorail | 431 | 1.53 / 1.58 / 1.66 m | 1.42 / 1.55 / 3.30 m |

No track of its own storey runs through the floor of a platform. At 3 platforms trains stop for less than 90 % of the length: 武蔵五日市  (104 of 130 m); 新宿 6 (178 of 207 m); 日暮里  (36 of 52 m) (buffer stops, concourses).

What does not fit is nearly always the bed of the level model (the floor of these platforms was looked at in the scan; not so at 白丸, 渋谷 and the low level of 上野, whose level is set by hand, see 5.2):

- *Height of the platform above the line (expected):* 奥多摩  (139.0965,35.8097) 1.52 m (1.26); 白丸 JR青梅線 (139.1149,35.8120) -0.75 m (1.26); 鳩ノ巣 JR青梅線 (139.1291,35.8153) 1.56 m (1.26); 武蔵境 西武多摩川線 (139.5445,35.7020) 1.51 m (1.26); つつじヶ丘 京王電鉄京王線 (139.5757,35.6581) 1.68 m (1.26); 代々木 中央緩行線 (139.7025,35.6830) 0.96 m (1.26); 渋谷 東京メトロ銀座線 (139.7020,35.6588) 1.60 and 1.69 m (1.26); 大森町 京浜急行電鉄本線 (139.7323,35.5730) 1.59 m (1.26); 北綾瀬 東京メトロ千代田線 (139.8320,35.7754) 0.95 m (1.26); 京成曳舟 京成電鉄押上線 (139.8197,35.7182) 1.72 m (1.26); テレコムセンター ゆりかもめ (139.7797,35.6177) 0.82 m (1.08); 昭和島 東京モノレール (139.7498,35.5700) 1.21 and 1.86 m (1.55); 青砥 北総線・京成成田空港線 (139.8557,35.7451) 0.73 m (1.26); 青砥 京成本線 (139.8564,35.7461) 1.81 m (1.26).
- *No track beside the edge in the level lines:* 川井 JR青梅線 (139.1645,35.8136); 新宿 小田急小田原線 (139.6999,35.6888); 池袋 東武東上線 (139.7102,35.7297); 渋谷 京王電鉄井の頭線 (139.6980,35.6582); 上野 JR東北本線 (139.7766,35.7131); モノレール浜松町 東京モノレール (139.7567,35.6552).
  The level model has no line there, or only for a part. Lay the track from the platform (edge + `EDGE`, floor - `HEIGHT`) and join it to the end of the known line:

  | Track | middle of the track from | to | length | bed |
  |---|---|---|---|---|
  | 川井 JR青梅線 (platform -) | 139.16451,35.81365 | 139.16361,35.81368 | 82 m | 264.78 to 265.64 |
  | 新宿 小田急小田原線 (platform 6) | 139.69988,35.68877 | 139.69945,35.69033 | 178 m | 37.96 |
  | 新宿 小田急小田原線 (platform 4;5) | 139.69997,35.68879 | 139.69958,35.69058 | 202 m | 37.96 |
  | 新宿 小田急小田原線 (platform 2;3) | 139.70007,35.68882 | 139.69970,35.69059 | 200 m | 37.96 |
  | 池袋 東武東上線 (platform 3;4) | 139.71020,35.72970 | 139.71095,35.73108 | 166 m | 32.46 |
  | 池袋 東武東上線 (platform 3;4) | 139.71031,35.72966 | 139.71103,35.73104 | 166 m | 32.46 |
  | 渋谷 京王電鉄井の頭線 (platform 1;2) | 139.69805,35.65815 | 139.69928,35.65849 | 117 m | 28.30 |
  | 渋谷 京王電鉄井の頭線 (platform 1;2) | 139.69803,35.65820 | 139.69919,35.65866 | 118 m | 28.30 |
  | 上野 JR東北本線 (platform 13) | 139.77660,35.71307 | 139.77823,35.71545 | 303 m | 4.50 |
  | 上野 JR東北本線 (platform 14;15) | 139.77665,35.71305 | 139.77829,35.71543 | 303 m | 4.50 |
  | モノレール浜松町 東京モノレール (platform -) | 139.75671,35.65515 | 139.75691,35.65607 | 104 m | 20.51 |


**Walls: 11,194 places where a line of the level model meets a wall; at 103 of them (0.9 %) wall and line contradict each other.** 2,239 lines pass more than 2.5 m above the wall, 708 more than 1.5 m under its foot, 6,180 start or land at its upper edge (abutments, mark 4), 1,964 go through a mouth (type 8). The rest: 19 at the foot without a mouth, 58 half-way up, 26 at the edge without the mark; 12 of these are sides of railways and expressways (marks 2 and 3), which the level model draws itself, 91 are on other walls: `--list` prints them with coordinates.

**218 ways run under solid ground without being a tunnel in the level lines**: tracks, expressways and paths in cuttings under a street bridge. The survey counted the bridge as ground, so the terrain of the game (elevation tiles too) is closed there at the level of the street. Cut a passage between the two mouths, as for a tunnel. Most of them: 京王電鉄相模原線 14 (139.3723,35.6090); path/footway 14 (139.3938,35.7038); 中央本線 13 (139.2536,35.6402); service 10 (139.2760,35.7881); JR青梅線 9 (139.1275,35.8146); 東京外環自動車道 9 (139.6017,35.7700); JR武蔵野線 8 (139.4706,35.7310); 小田急小田原線 7 (139.4692,35.5705); 小田急電鉄多摩線 6 (139.4496,35.6295); 東急目黒線 6 (139.6675,35.5948); JR東北本線 6 (139.7409,35.7502); 山手線 5 (139.7134,35.7337); 京浜急行電鉄空港線 5 (139.7379,35.5528); motorway_link 4 (139.2640,35.6231).

### 4.2 Against the stairs of sd-shapes

11,943 stairs on the ground (`sd-shapes/work/stairs.ndjson` of 24 December, 23:04 UTC). Level of their ends against the ground the game gets from `F.at`:

| Ends of stairs | number | elevation tiles alone: middle error, more than 0.5 m, more than 1 m | with walls |
|---|---|---|---|
| within 4 m of a wall | 8,623 | 0.25 m, 24 %, 7.3 % | 0.15 m, 12 %, 3.6 % |
| farther away | 15,019 | 0.08 m, 5.3 %, 3.0 % | the same |

10 stairs run through an unmarked wall without an opening (`stairfit.mjs --list`; the largest: 139.4731,35.5114; 139.6364,35.7876; 139.2798,35.7403). At 315 ends within 4 m of a wall `F.at` is worse than the tiles alone; 193 of them lie on the face of the wall or bank itself, where 0.3 m sideways is a storey. So: a stair keeps its own level at its ends, the ground is drawn up to it, not the other way round.

## 5. Known errors and gaps

### 5.1 Walls

- **Places the survey leaves out** have no walls and no ground of their own (elevation tiles only): 横田基地 (139.348,35.742; 317 ha); 皇居 (139.752,35.685; 121 ha); 米軍多摩サービス補助施設 (139.477,35.642; 60 ha); 赤坂御用地 (139.727,35.677; 51 ha); 立川駐屯地 (139.402,35.713; 48 ha); 練馬駐屯地 (139.659,35.764; 28 ha); 防衛省 市ヶ谷 (139.729,35.693; 26 ha); 三宿駐屯地 (139.684,35.645; 16 ha); 防衛省 目黒 (139.707,35.641; 14 ha); 米軍多摩サービス補助施設 (139.469,35.636; 12 ha); 東立川駐屯地 (139.429,35.706; 12 ha); 横田基地 north (139.345,35.765; 12 ha); 十条駐屯地 (139.727,35.756; 12 ha); parliament, residence of the prime minister and ministries around 139.746,35.676 (19 pieces, 60 ha); and 18 pieces of 0.3 to 8 ha, the largest at 139.727,35.723, 139.639,35.758, 139.782,35.586, 139.790,35.604, 139.726,35.663. `gaps.py` lists them. The walls along the streets around them are there.
- **Elevation tiles that do not know the ground of the survey**: two quarries, map tiles 14521_6444 (north-west part) and 14523_6447 (north-east part), where the tiles are up to 198 m too high. Elsewhere 4.5 km of the walls disagree with the elevation tiles by more than 2 m and more than 60 % of their height (building sites; the largest: 139.7374,35.6515; 139.4732,35.5762; 139.7268,35.7172).
- **Building sites of the time of the survey.** 78 buildings of today were an open pit (deepest: 139.7394,35.6976, 23 m). Their walls were put under the house (mark 5, 6,447 m), so that the ground outside ends at the level of the street; the elevation tiles have the same pits. Where the edge of a pit lies more than 3 m in front of the house (1.3 km in all) it stays a wall: it may be real or gone.
- **Ways of the map that run through a wall without an opening**: streets 479 (on 26,481 km), service roads and tracks 727 (9,591 km), footways and paths 1,812 (12,336 km), steps 40. At about three quarters of them the wall is higher than 1 m (156 footways, 71 service roads and 28 streets of these meet a bank gentle enough to walk up). They are ways drawn a few metres off that slip through a wall at a flat angle, paths in parks and woods, and bridges, passages and underpasses the map does not mark. A footway that meets such a wall has to stop or be led along it. `crossings.mjs --list`; the highest in the wards: 139.7352,35.6831 (15.0 m); 139.7290,35.6611 (10.5 m); 139.7344,35.6723 (9.2 m); 139.7597,35.7374 (8.3 m); 139.7597,35.7373 (8.1 m); 139.6878,35.6739 (8.0 m); 139.6636,35.5940 (7.9 m); 139.7121,35.6990 (7.8 m).
- **Steps that are not in the files**: lower than 0.8 m or shorter than 5 m; banks lower than 1.2 m, gentler than 30 degrees (below 1.5 m of height: than 39 degrees) or farther than 12 m from a street and 8 m from a building outside parks, schools and other public places; under roofs, viaducts and trees with dense undergrowth where the laser did not reach the ground; anything built after the survey (wards 2024, Tama 2023).
- **Decks the survey took for ground.** Its ground grid holds the deck of a bridge instead of the street below at some hundred places (list of the level model: `sd-levels/work/falseground.json`, 256). Its edges are steps in the grid. Where a railway or an expressway runs on the deck they have mark 2 or 3 (613 m, `under.mjs`) and are not drawn; about 0.3 km along street bridges stay ordinary walls, for example at 139.8707,35.7276 and 139.7792,35.7228. The elevation tiles have the same humps.
- **Two slopes over each other**: where a long slope gets wider or has a berm the survey gives two banks side by side whose stripes overlap for some metres (about 2 % of the length of the banks in four hilly tiles; for example 139.4479,35.5837, 139.4488,35.5820, 139.4416,35.5782). The mesh stays closed, the slope is rougher there than it is.
- **Woods and slopes**: whether a steep step between trees is a wall or a scarp is decided by a rule (assumption 2). Expect both mistakes at the edges of woods in Hachioji, Machida, Ome and Okutama.
- **Heights**: median of the ground 0.5 to 3 m beside the face, right to about 0.1 m on level lots; where the ground beside a wall is planted, heaped up or itself steep, 0.2 to 0.5 m.
- 2 of 6,426 crossings of file borders do not meet their other half.
- **Corrected here, but still in the files of the preparation**: (1) st-levels laid cut survey sheets at the wrong place (463 of 1,686 sheets, 135 map tiles, up to 300 m off); (2) 85 sheets along the border between the wards and Tama exist in both surveys, each with its own half; `sheet()` in st-levels/tools/lib.py reads only the half of the wards, so everything measured with it lacks a strip in Musashino, Mitaka, Chofu, Komae and Nishitokyo (330 ha); (3) the sheets kept in st-viaducts/data/grd hold only the corridor of the railways; (4) `decodeWL1()` in st-levels/walls/walls.mjs starts the foot heights of every line at zero, but the writer stores the first one as a difference to the line before: the places it gives are right, the absolute heights are not (off by 17 m in the middle in map tile 14551_6454); `readWL1()` in geo.mjs reads them right. Because of (1) to (3) the raw lines were drawn again for 135 tiles. In the raw lines (st-levels/walls_all, work/wl1) there are also false lines outside the survey area; they are not in the files of the game.

### 5.2 Stations

- **Missing**: 東武浅草 (139.7981,35.7118), inside the department store, neither its tracks nor its platforms are in the data; the stops of the cable cars at 高尾山 (upper end), 滝本 and 御岳山.
- **Ends of underground platforms in the open** are not looked at: 代官山 (139.7032,35.6482), 茗荷谷 (139.7370,35.7172), 神泉 (139.6933,35.6572). They count as underground on the map.
- **Level or distance uncertain** (`unsure` or found by the check): 品川 23;24 (139.7405,35.6299, one side far from its track), 北千住 2;3 and 3;4 (139.8049,35.7494), 芝浦ふ頭 (139.7578,35.6418), 昭和島 3;4 (139.7498,35.5705), 青砥 1;2 (139.8560,35.7456).
- **Level by hand** (`byHand`, 27 platforms: the track lies in a building or outside the scan): 奥多摩, 白丸, 古里, 御嶽 (ground under the tracks from the elevation tiles, right to about 1 m; so are 鳩ノ巣 and 川井), 上北台, 武蔵境 3;4, 小田急新宿 2 to 6 (ground level), 東武池袋 3 to 5, 渋谷 (井の頭線, 銀座線), 大師前, 上野 13 to 17 (low level), 日暮里 777104563, モノレール浜松町, 千歳烏山, 芦花公園.
- **Raised since the scan**: 千歳烏山, 芦花公園 (assumption 5).
- **Roof unknown** on 25.3 km: most of it at 品川 and 上野 (0.6 km each), 青梅 (0.4 km), 三鷹, 中神, 新木場, 八王子, 鶴川, 町田 (0.3 km each) and in the depot of 尾久 (3 km). Draw a plain canopy over the middle half of such a platform or none; it is not known.
- **Lengthened by hand** (length on the map + metres added, why): 下井草 128 + 38 m (hidden by the station building for 36 m, as the platform opposite; eight cars); 平山城址公園 142 + 58 m (as the platform opposite, floor seen for 4 m); 上野 13 102 + 202 m (under the viaduct of tracks 1 to 12; as long as its track runs straight = 15 cars); 上野 14;15 102 + 202 m (the same; tracks 14 and 15 keep 12 to 15 m apart for 300 m and close up behind); 北千住 1 234 + 74 m (as platform 2;3 beside it); 北千住 2;3 126 + 182 m (its tracks keep 10.6 to 12 m apart for 310 m and close up behind); 日暮里 82 + 72, 84 + 70, 84 + 70 m (the arched roof goes on in the scan behind a gap; as long as its trains of 8 cars); 柴崎 126 + 84, 104 + 106 m (floor of the platform seen again 60 to 84 m on, nothing seen between; ten cars); 百草園 132 + 80 m (floor seen again 80 to 96 m on, nothing seen between; ten cars, as the platform opposite); めじろ台 120 + 90, 122 + 88 m (canopy seen again 84 to 90 m on behind a deck over the tracks; ten cars); 牛浜 106 + 48 m (the map draws the platform in two pieces with the station building between them); 鷹の台 82 + 42, 82 + 42 m (canopy going on, then nothing seen; six cars); 信濃町 168 + 34 m (the end under the station building, ten cars); 仙川 136 + 72 m (under a building and beyond it nothing seen; its two tracks keep more than 6 m apart; ten cars).
- **Outlines pulled to a track of the map that lies beside the real one** (the platform then stands off by the same amount, up to 2.5 m): 赤羽 1;2 (751433105), 品川 3;4 (249319589), 北府中 (1501640731), 萩山 (357094931), 京成曳舟 (155996273), 水道橋 1 (249149451), 高島平 (178606628), 戸越公園 (1.2 m). They fit the tracks one sees; both would have to move together.
- **祐天寺** (139.6909,35.6375) has a third track in the middle for passing trains; the map and the level lines know two, the platforms follow these.
- **Shorter than the trains that stop there, not to be verified** (map outline or scan ends, nothing seen beyond): 武蔵引田 (78 m), 東府中 1 (52), 下高井戸 (140 and 150), 三鷹台 (78 and 92), 都立大学 (124 and 122), 御嶽山 (62), 西日暮里 of the Nippori-Toneri Liner (42).
- **Position along the track not to be verified**: 東池袋四丁目 and 熊野前 (Arakawa line), one platform each; 京成立石 (139.8476,35.7381) is being rebuilt.
- **Left out on purpose**: 旧新橋停車場 (museum), the park railway at 飛鳥山, 若葉台 (139.4728,35.6194, over the border), 小田急新宿 1 (139.6998,35.6903, private on the map, its track is not in the data).
- **Seen in the pictures**: trains standing at the platform during the scan hide the floor (level then by rule); a canopy is a set of cross-sections, not a roof with ridges; where two canopies of different height meet, the change is a step.
- **The level model against the platforms.** Where `check.mjs` finds an edge off, it is nearly always the bed of the level model, not the platform: see the table in section 4.

## 6. Sources

- Ground and scan: 東京都デジタルツイン実現プロジェクト 区部点群データ・多摩地域点群データ（東京都）, CC BY 4.0, processed.
- Map: © OpenStreetMap contributors, ODbL.
- Elevation tiles (comparison and `field()`): 国土地理院「地理院タイル」.
- The wall files and the station files are derived from OpenStreetMap in part (kinds, openings at ways, outlines, names): they fall under ODbL as a derived database.
