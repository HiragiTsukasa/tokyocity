# Rooms one can walk into (`?dense=1`): contract

For the two who build at the same time (PLAN: calculation and data; RUN: drawing and walking) and for the one who joins (JOIN).
State: written before anything was built. What is said to be measured was measured on the published game (v=11, low, data saver edition) and on
the models' own walls; the rest is design. A change of meaning is written into section i first, then into the code.

Order of the owner: ground-floor rooms by trade that one walks into from the start, not something seen through the window; they must agree with doors and
windows, storey height and the trade of the sign; no floor plans of homes. Signs and screens stay as they are.

Words: *face* F0, F1 … = number in `faces` of the pack (NOT the number on the facade sheet); *x* = metres from its left end seen from outside; *v*, *y* =
metres above the lowest point of the building's model; world height = `t.seat[i] + y`. x east, z south. *Front* = the line of the face. Outward normal n.

## a. The units

15 can be walked into. The table as data: `.github/dev-tools/dense/units-shibuya.json` (PLAN owns it). Sources: s sign, p photograph, l photograph with low confidence, m map, r rule.

| id | unit | kind (kind/name from) | fronts, m | m² | ground inside, highest | floor y | clear h | ceiling y | doors: face, middle, clear w × h, kind (source) |
|---|---|---|---|---|---|---|---|---|---|
| 1695-1 | B18 マツモトキヨシ | drugstore (s/s) | F0 0.35–5 | 41 | 0.24 | 0.30 | 3.05 | 3.35 | F0 2.6, 3.6×2.5 open (r) |
| 1695-2 | B18 西村フルーツパーラー | cafe (s/s) | F0 5.2–15.1 | 116 | 0.22 | 0.28 | 3.05 | 3.33 | F0 10.15, 1.8×2.4 glass_auto (r) |
| 1695-3 | B18 もんじゃ | restaurant (s/s) | F0 20.1–23.1 | 35 | 0.21 | 0.27 | 3.05 | 3.32 | F0 21.6, 1.4×2.2 glass_swing (r) |
| 1695-4 | B18 三千里薬品 | drugstore (s/s) | F0 23.3–26.8 | 41 | 0.21 | 0.27 | 3.05 | 3.32 | F0 25.05, 2.7×2.5 open (r) |
| 1695-5 | B18 大盛堂書店 (corner) | books (p/s) | F0 27–31.44, F1 0–5.83 | 48 | 0.22 | 0.28 | 3.05 | 3.33 | F1 3.2, 2.4×2.3 open (p) |
| 2102-1 | B10 サンドラッグ, 大外ビル | drugstore (s/s) | F0 0.2–14.5 | 183 | 0.44 | 0.50 | 3.25 | 3.75 | F0 3.65, 3.0×2.5 open (r) |
| 2102-2 | B10 サンドラッグ, north front | drugstore (s/s) | F2 1.3–6 | 32 | 0.16 | 0.22 | 3.25 | 3.47 | F2 3.7, 3.0×2.5 open (r) |
| 2102-3 | B10 LUSH | cosmetics (s/s) | F2 6.25–15.3 | 102 | 0.32 | 0.38 | 3.25 | 3.63 | F2 10.9, 1.8×2.4 glass_auto (r) |
| 2102-4 | B10 L'OCCITANE (corner) | cosmetics (p/s) | F0 24.6–34.45, F1 0–8.55 | 156 | 0.24 | 0.30 | 3.25 | 3.55 | F1 2.55, 2.1×2.3 and F1 5.9, 2.6×2.2 open (p) |
| 223-1 | B23 TSUTAYA (three fronts) | event (p/s) | F0 all, F1 0–4.85, F2 all | 261 | 0.44 | 0.50 | 5.40 | 5.90 | F0 15.65, 2.6×4.0 open (p); F1 3.3, 3.0×2.6 open (l); F2 2.5, 4.0×3.0 glass_swing (l) |
| 223-2 | B23 STARBUCKS | cafe (p/s) | F1 4.95–12.95 | 96 | 0.42 | 0.48 | 4.60 | 5.08 | F1 7.5, 5.0×2.6 open (p) |
| 1314-1 | B27 Lululemon | fashion (m/m) | F0 8.7–29.7 | 162 | 1.51 | 1.57 | 3.75 | 5.32 | F0 11.0, 2.4×2.6 glass_auto (r) |
| 1314-2 | B27 MAGNET, hall | lobby (p/s) | F0 31.4–50.3 | 221 | 1.07 | 1.13 | 5.50 | 6.63 | F0 38.5, 2.0×2.6 glass_auto (l) |
| 1314-3 | B27 Pop Mart (corner) | toys (p/m) | F3 5.45–9.16, F4 0–2.45 | 24 | 0.60 | 0.66 | 3.00 | 3.66 | F3 7.28, 1.6×2.4 open (r) |
| 1314-4 | B27 銀座コージーコーナー | cake (p/s) | F4 4.3–9.9 | 32 | 0.54 | 0.61 | 2.80 | 3.41 | F4 7.2, 5.0×2.6 open (p) |
| (1964-1) | B24 西武渋谷店A館 | department (p/s) | F0 0.3–44.5 | 351 | 1.05 | 1.10 | 5.00 | 6.10 | F0 24, 3.0×2.6 glass_auto (r) |

**B24 is not in the first version** (`later: true`): no entrance is legible, the map has it closed since 2026-09-30, and the way in would have to rise 0.46 m. It is added last, if
its outside is dressed as in summer 2026.

**Polygon.** Made once, off line, and shipped as numbers; the page never derives it. Rule: the convex piece that is left of the plane when cut by every outer wall of
the model that is near (0.3 m inside of it), by the party lines at right angles to the front (0.1 m on each side), and by a line parallel to the front at the depth. The depth is 12–14 m, less
where the ground rises or a neighbour lies behind (LUSH 10, 2102-2 7, Lululemon 8, Pop Mart 8, Cozy 6), never over 18. Always convex, corners in order, none in the way of another. Checked on the 16: inside
the footprint, no model wall crosses an edge, no model wall inside below the ceiling, no two overlap.

**Floor.** One level y per unit = highest ground in the polygon + 0.06. Clear height = ground storey of the sheet − 0.35 (B18 3.4, B10 3.6, B23 5.85, B27 4.1). Reasons where it is less: STARBUCKS just under the top of
its open front (5.1); Pop Mart and Cozy the top of their front (3.65, 3.45); MAGNET is a double height, limited to 5.5.

**Ground inside against the floor.** Measured in the page on a 0.5 m grid: no kerb plate and no deck reaches into any polygon, and in front of every door the ground
carries no kerb. So "highest ground" is terrain only, and the pavement outside a door is the terrain there.

| unit | ground at the door | rise to the floor | slope, m | | unit | ground at the door | rise | slope, m |
|---|---|---|---|---|---|---|---|---|
| 1695-1 | 0.13–0.17 | 0.13 | 1.2 | | 2102-4 (both) | 0.02–0.03 | 0.28 | 2.3 |
| 1695-2 | 0.05–0.06 | 0.22 | 1.8 | | 223-1 F0 / F1 / F2 | 0.18 / 0.22–0.26 / 0.35–0.39 | 0.32 / 0.24 / 0.11 | 2.6 / 2.0 / 1.2 |
| 1695-3, -4 | 0.04 | 0.23 | 1.9 | | 223-2 | 0.27–0.34 | 0.14 | 1.2 |
| 1695-5 | 0.07–0.10 | 0.18 | 1.5 | | 1314-1 | 1.34–1.36 | 0.21 | 1.8 |
| 2102-1 | 0.29–0.32 | 0.18 | 1.5 | | 1314-2 | 0.87–0.91 | 0.22 | 1.8 |
| 2102-2 | 0.06–0.09 | 0.13 | 1.2 | | 1314-3 | 0.51–0.53 | 0.13 | 1.2 |
| 2102-3 | 0.17–0.19 | 0.19 | 1.6 | | 1314-4 | 0.33–0.38 | 0.23 | 2.0 |

*Slope*: length = max(1.2, rise / 0.12) m, inside, beginning at the front with the highest ground across the door + 0.01. It falls away to the sides as well, so there is no edge to
step off: with n = depth behind the front and s = distance beside the clear opening (0 within it), e = max(n, s, 0), `y = start + (floor − start) · min(1, e / length)`. Several doors: the lowest value.
Three flat pieces per door. The pavement differs by up to 0.07 m across a wide door, so the highest step anybody meets is 0.08 m (Cozy, STARBUCKS).

*Heights at run time*: the terrain can come in a coarser edition first. When a tile is placed RUN asks `world.terrainY` on a 1 m grid of the polygon: ground above `floor − 0.02` lifts the floor of the
whole unit by the difference, up to 0.20 m (the ceiling stays; at least 2.6 m clear). More, or a pavement at a door over the floor or over 0.18 m under the start of the slope: the unit stays shut (`stats.shut`, named once in the console).
Asked again when `world.terrainStats.rebuilds` changes. `start` of a slope is always taken from that question, not from the pack.

**Not walk-in, and how their fronts look** (glass with the calculated room behind it, as now, no door of kind `open`):

| front | why | shown as |
|---|---|---|
| B18 F0 15.2–20 うなぎ 松川 | floor of the restaurant unknown | glass, faked room, no door |
| B10 F0 15.6–17.7 | way to the upper floors | glass door, shut |
| B10 F0 18.1–20.6 | trade unknown | glass, faked room, shut |
| B23 F1 13–19.19 | passage and stairs upwards | recess with a shut glass door |
| B27 F1 and F3 0–5.4 | former drugstore, trade today unknown | the door at F3 1.75 is `open` in the pack → `glass_swing`, shut |
| B27 F4 2.6–4.2 | side entrance | the door at F4 3.4 is `open` in the pack → `solid`, shut |
| B27 F4 11.75–15.73, F0 50.7–52.5 | trade unknown; stall at the street | glass or shutter; stall as it is |
| B24 until it is decided; B01, B07, B04, B03 | see above; decision D1 | as they are |

Eight fronts and five buildings stay closed. Rule for the baker: **a door of kind `open` may only be on a front with a unit.** No second room exists behind a shut door.

**Truth and conflicts for the owner's table**: the map puts 西村フルーツパーラー on level 1 (= 2F), only its sign says that the front is theirs; on the map older entries (a phone shop, a bank machine)
lie where the sign says サンドラッグ; Lululemon and Pop Mart are named by the map only and that map is of 2026-07; the letters STARBUCKS over F0 of B23 belong to the cafe upstairs. The arrangement inside is a pattern by trade for every unit: nothing inside is known.

## b. In the pack (`data/dense/…json`, `v` stays 1; JOIN adds the line to bake.mjs)

Building: `units: [{ id, n, k, poly, v, h, seed, kf, nf }]`
- `id` text; `n` name or null; `k` kind (section c); `poly` [[x, z], …] metres from `at`, two decimals; `v` floor; `h` clear height; `seed` whole number; `kf`, `nf` source letters. All 15 together about 2.4 KB.

Zone: `u: i` = this front is really open and belongs to unit i of its building. Door: `s` = source letter. **Doors are only in `faces[].doors`**: those whose x lies in a zone with `u` are the doors of that unit.
Not in the pack, only in units-shibuya.json: `key`, `label`, `fronts`, `ground`, `later`, reasons.

What the baker has to change (units.mjs exports `apply(building, table)`, which does all of it on a baked building and throws with building and face named):
1. One zone = one unit: split B18 F0 at 15.2; B10 F2 at 6.15; B23 F1 at 4.9 and 13; B27 F4 at 2.5.
2. B23 F1 0–13 is one zone of kind `open` (a porch, depth not measurable): it becomes two `shop` zones; the openings are its doors, glass beside them. The porch is not set back; said in the owner's table.
3. A front with `u` that is over 0.3 m higher than the ceiling is split at the ceiling (B27 F0: at 5.32 and 6.63); only the lower part gets `u`, the upper one keeps the faked room.
4. Doors of the table are put on their face; `open` doors of section a's list are changed.
5. Recheck: no more than 4 doors in a zone; a sign or part does not hang into a door below its height (L'OCCITANE: fascia from 2.6).

Limit: 12 KB for everything here.

## c. `js/denseplan.js` (PLAN)

Runs in the worker and in node: no three.js, no `document`, no import but js/densemake.js. Deterministic: numbers by chance only from `chance(seed, a, b)` of densemake.js. It never throws for one unit's sake: that one is left out and named in `errors`.

```
rooms(recs, low) → [room, …] + .errors [text]      recs = open(pack).filter(those of the tile), as in job.recs
room(rec, k, i, low) → room | null
floorAt(R, x, z) → y | NaN      free(R, x, z, r = 0.35, way = 0.9) → true | false      inside(R, x, z, by = 0) → true | false
VERSION, PAT, FROM, DOOR_N, SOLID_N, LEAF_N
```
`room`: metres from `rec.at` and above the model's floor, so nothing depends on tile, seat or world.

| field | form |
|---|---|
| `rec`, `unit`, `bit` | k, i, and number of the unit in the tile (0 …, the order of `recs`, then of `units`; the same count as in table(), section e) |
| `id`, `name`, `kind`, `seed` | from the pack |
| `poly` | Float32Array 2 per corner, clockwise seen from above with north up (x east, z south) |
| `v`, `h`, `box` | numbers; box [x0, z0, x1, z1] of polygon and door openings |
| `pos` Float32Array 3, `nrm` Int8Array 4 (4th 0), `col` Uint8Array 4, `pat` Float32Array 4, `index` Uint16Array | the opaque mesh. `col` = sRGB 0–255 and in the 4th how bright (128 = 1.0; lamps 255). `pat` = [PAT number, s, t in metres along the face, chance number 0–97]. Triangles counter-clockwise from the side they are seen from |
| `pane` | the same for glass and door leaves: `pos, nrm, col` (4th = opacity: glass 40–60, frames 255), `leaf` Uint8Array (0 = fixed, j + 1 = leaf j), `index` |
| `leaves` Float32Array LEAF_N each | door number, x z unit vector it slides along, way in metres |
| `doors` Float32Array DOOR_N each | x z of the middle on the front, nx nz outwards, clear width, clear height, ground (pack value `foot`), length of slope, thickness (front to polygon there), leaf 0/1/2, FROM, 0 |
| `solids` Float32Array SOLID_N each | x z middle, ux uz along it, half length, half width, top y, 0. Everything ≥ 0.5 m high; also bigger low things nobody should walk through |
| `lamps` Float32Array 4 each | x y z, strength; at most 6, for the light on the player (section d) |
| `marks` | `{ kind, name, doors: [...], depth: 'r' }` in letters, for `densesrc=1` |

**Shell**: floor with slopes; ceiling; side and back walls; inner side of the front: solid parts from the zone's own numbers (`win.sill`, `win.w`, `cols`, the places between zones), openings where the outside has them, a bulkhead from the
lower of glass top and ceiling − 0.05 up to 0.35 above the ceiling, where the front has glass that high; jambs, head and threshold strip from the polygon to the front (0.3 m), so that nothing is seen between the two. Mullions at the limits of `cols`, 0.06 × 0.08. Behind the back wall is nothing. Upwards, a stair, escalator or
lift is only drawn (belt or shut door) and is solid; only in `lobby`, `event`, and `department`.

**Panes**: fixed glass in the plane of the front − 0.05. Doors: `open` none, but a shutter box (0.3 high, opaque mesh) over it inside; `glass_auto` two leaves (1 = slides, each half the width, way = 0.46 of the width, in front of the fixed glass beside); `glass_swing` one or two leaves drawn standing open at 90° inwards, thin solids
against the jamb outside the clear width (2). Fixed panes nowhere across a clear opening.

**Kinds** (all colours plain; no word, no logo, no brand colour copied; goods are fields of colour by formula):

| kind | light, floor | against the walls | in the room |
|---|---|---|---|
| drugstore | white rows, light tiles | shelves 2.1 m `shelves` | gondolas 0.9 × ≤ 4 × 1.5 m, bins 0.8 by the front, till by the way out |
| books | warm white, wood | shelves 2.2 m `books` | tables 0.8 high with stacks, low racks 1.4, till |
| cafe | warm spots, wood | counter with machine and glass case, bench | round and square tables 0.72 with 2 chairs, high table at the glass 0.9 |
| restaurant | warm, dark wood | bench, till | tables 0.7 × 1.2 with a dark plate let in, 4 stools; pictures, no menu |
| cosmetics | spots, light stone | shelves 1.8 `bottles`, mirrors | islands 0.9 with small goods, till |
| fashion | spots, light wood | rails with cloth `cloth`, cubicles with curtain at the back | rails 1.4, tables 0.75, 2 figures of plain boxes |
| cake | bright, light tiles | back wall, work top | glass case 1.25 high `cakes` along the front half, till; the customer's side at least 1.5 m deep |
| toys | bright | shelves 2.0 `shelves` in stronger colours | island 0.9, till |
| lobby | even panels, stone | lifts (shut), pictures | columns if the depth is over 10 m, one bench, information desk, escalator up with belt |
| event | spots, concrete | partition walls 2.4 with fields of colour | plinths 0.9, belt posts, desk; middle kept free |
| department (later) | bright, stone | shelves `bottles` | islands 1.1 with counters, columns |

Things that fade into one another in small rooms are left out in this order: extra islands, seats, benches. Till and one wall of goods always stay.

**Rules of layout** (checked on every unit, on a 0.1 m grid, by the function that the page uses: `free` with r = 0.6 for aisles):
1. Every door: a way 1.2 m wide to within 1.5 m of the back wall and to every other door.
2. No furniture on a slope, nor within 1.5 m inside a door over its width + 0.3 m each side.
3. Within 0.6 m of glass only up to 0.9 m high (also not hidden from outside: no back of a shelf at the glass).
4. Aisles ≥ 1.2 m; where the room gives less, the piece is left out. No place where a man of r = 0.35 gets in but not out: all free places (r = 0.35) are connected; other pockets are filled by a solid.
5. Solids inside the polygon; distance to a wall 0, or ≥ 1.2 m.
6. Ceiling things above 2.3 m over the floor.

**Budget** per unit: up to 560 triangles opaque + 40 panes; the total of 15 at most 9,000 and 1.0 MB of arrays. A gondola is one box with patterned sides (10 triangles), not boards. `low`: the same solids and doors, furniture under 0.5 m, chairs' legs and mullions left out (≤ 60 %).

## d. `js/denseroom.js` (RUN) and the hooks

`Rooms(G, holder)` as in the stub. **Two meshes for all tiles together**, children of `G.dense.holder`, at the first building's `at`: `rooms` (opaque) and `panes` (transparent, `depthWrite` false, both sides, drawn after). Buffers of fixed size for all units of the pack; `placed` copies a room in with its offset
(`rec.at − mesh.position`, `t.seat + y`); the index is written again only when the set of drawn units changes (units on screen, box within 80 m of the player, low 45 m; at most every 0.25 s). `frustumCulled` false. 3 draw calls at the very most, 2 planned.

**Program** (own small `MeshBasicMaterial`-like ShaderMaterial or a patched Basic one; no sun, no shadow map, no lights array; fog and colour output as in js/densemat.js): colour = col² -like to linear × bright × (0.72 + 0.28 · up-facing) × a soft darkening towards edges of floor and wall
made by height only; PAT by formula with `twCov/twBox/twHash/twHue/twSee` (exported as text from js/densemat.js: RUN may export it), so patterns fade before they flicker. Uniforms `twFade`, `tw_src`, `twSlide[32]`. Program names join `materials()` so that they are prepared behind the title.
No texture. The light on the player inside: his own lit look stays; if he is too dark behind the walls' shadow (look at a picture first), one light of the existing set may follow the nearest lamp. No new light: that would compile every program anew.

**Which room is he in**: `at` = the unit whose region holds the player and whose floor is within 1.0 m of his height `terrainY` (a passage below, or a deck above, is not the room). *Region* = polygon ∪ for each door the strip of its clear width from the polygon to 0.9 m outside. Found through the boxes; most frames cost one comparison of boxes.

**hop** (x, z → x + sx, z + sz): `undefined` unless start or goal lies in the region of an open unit. *Free* there = polygon less 0.35 m, less solids grown by 0.35 m (rounded), ∪ strips less 0.35 m on each side. In the strip beyond the front (n > 0) a place is also free when the published `world.collide` returns it unmoved.
Order: the goal; else the goal slid along the edge or solid that stops him (its direction, two at a corner); else null. A step stays ≤ its length. From a place that is not free (floor or tile changed) every step that does not go deeper is allowed. The published collide, `wallDist`, `sheer`, `leaps`, `solidAt` are not asked inside: they say "in a building" there. Outside the region
nothing changes, so the wall beside the door is the published wall. (Measured: 0.8–6 m in front of all doors nothing blocks except in front of Pop Mart and Cozy at 6 m: tree or post; one walks around.)
Shut units, units beyond 80 m, units while `shown` is false: `undefined`, so solid as today.

**Doors**: a `leaf` 1 door opens within 3.0 m of the player in front of or behind it (region or straight in front) at 1.6 m/s and closes 1.5 s after he is gone; never while he is within 0.6 m of its line. It does not block while it moves: opening starts early enough (3 m at running speed 4.2 m/s = 0.7 s). `prefers-reduced-motion`: open or shut at once. Leaves are moved in the vertex program by `twSlide[leaf]`.

**Camera**: `eyes`, `undefined` unless the player is in a region or within 12 m of an open door; otherwise an object with the five questions the camera asks: `isBlocked(x, z, r, water, y)`, `roofY(x, z, y)`, `wallAt(x, z, r, y)`, `floorY(x, z, y)`, `_aloft` if needed. For a point in the polygon less 0.2 m of **the unit he is in, or the one he stands before**, or in a door strip less 0.2 m: not blocked, roof =
ceiling (in the strip: head of the door), floor = `floorAt`, wall = a solid whose top is above that height. A shut leaf blocks. `isBlocked` with r ≥ 0.5 (near plane) is true in the room, so the near plane is drawn in. Everywhere else, the other units included: the published answer, bound to `G.world`. So the boom ends at glass and walls and passes an open door in both directions; drawing in and letting out is the camera's own easing. A furniture top can hide him: the camera is nearer than 2.6 m inside (limit `want` by the first wall; not more).

**Hooks** (line numbers of wt-dense, fc137e7). Every one tests `G.dense`, which is `undefined` without the switch; `G.dense.rooms` is null until there is a room.

| file, line | line to add or change | without the switch |
|---|---|---|
| js/player.js 275 (`_ground`, inside `try`, after ty and kerb) | `const f = this.G.dense && this.G.dense.rooms ? this.G.dense.rooms.floor(this.pos.x, this.pos.z, from) : undefined; if (f !== undefined) { ty = f; kerb = 0; }` | one test |
| js/player.js 310, after `_worldReady` | `if (this.G.dense && this.G.dense.rooms) { const q = this.G.dense.rooms.hop(x, z, sx, sz, r, y); if (q !== undefined) return q; }` | one test |
| js/player.js 399, first in `_freeSteps` after the test for w | `if (this.G.dense && this.G.dense.rooms && this.G.dense.rooms.loose(p, this.radius, y)) return;` | one test |
| js/camera.js 65, 106, 163 (`_limit`, `_reach`, `_nearFor`) and, with its `, n = …` kept, 155 (`_rise`) | `const w = (this.G.dense && this.G.dense.eyes) \|\| this.G.world;` | one test |
| js/main.js | none: `dense.update` already runs before the camera | – |
| js/world.js | none. `isBlocked` and `collide` stay for all: cars, walkers, props and arrivals do not enter | – |
| js/dense.js | `rooms = null`, `get eyes() { return this.rooms ? this.rooms.eyes : undefined; }`; created at the first tile that brings rooms; `placed` → `rooms.placed(t, D)` after `_look`; `cleared` → `rooms.cleared(t, D)` before `_forget`; `update` → `rooms.update(dt)` last; `show(on)` → `rooms.show(on)` first; quality change → `setQuality`; `materials()` joined; `_here()` calls `rooms()` as the worker does | not loaded |
| js/denseworker.js | after `letters`: `try { value.rooms = rooms(job.recs, job.low); } catch (err) { value.rooms = null; }` (buffers() finds the arrays; two rooms never share one) | not loaded |

`loose`: in a region → the free place nearest to him (0.1 m rings up to 3 m, else the middle in front of the nearest door), true. That also keeps the published "get him out of here" from throwing him over the roof.

**The other cases**
- *Tile rebuilt while he is inside* (quality, better terrain): `cleared` and `placed` come in the same call; `cleared` only marks. In `update`: his unit is there again → nothing happens; it is not → he is put 1.2 m in front of the nearest door of the marked unit (`collide` clean, else further out up to 4 m), `player.teleport(x, z, heading away from the door, y)`, `followCam.snap()`.
- *Compare button*: to the published look: first that, then `shown = false`; both meshes hidden, mask 0. Back: he stays where he is. Same before "open the published version": `aim` uses the place in front of the door.
- *Dress missing, failed, not matched*: no `t.dress` → no `placed` → nothing open. *Rooms failed*: `D.value.rooms` null or the unit in `errors` → mask bit 0: faked room, solid.
- *Saved place inside*: `js/save.js` keeps his position; the published start frees him from a building by itself. RUN tests it once in both looks.
- *Low and data saver*: rooms exist there as well (with `low` detail, 45 m); glass gets a hole in low as well. The data saver edition has other wall meshes but the same records: nothing to do.
- *Order in a frame*: player (uses the doors of the last frame) → dense.update → camera.
- Nothing over 8 ms: `placed` copies at most 2 rooms per frame, the rest through a list worked off in `update`; a unit opens (bit, collision, drawing, all together) only when it has been copied.

## e. Real holes in the wall (RUN, one small piece in js/densemake.js and js/densemat.js)

1. **densemake.js, table()**: count units while going through `recs`; a zone with `u` gets room number `room + 32 · (1 + first[k] + u)` (T4.a; float, exact). `room` missing → 9. At most 30 units per tile, others are not opened. zoneRow itself stays.
2. **densemat.js, body program**: `int rk = …; int un = rk >= 32 ? rk / 32 : 0; rk -= 32 * un;` and `uniform int twOpen;` (a bit per unit, set by RUN on the body material of the tile; 0 = published behaviour of now). With `un > 0 && ((twOpen >> (un − 1)) & 1) == 1`:
   - in a door other than `solid`, `shutter`, `stair_down` and nearer than its rectangle: `discard` for the whole rectangle (leaf and frame are in the pane mesh, jambs in the room);
   - else where `glass > 0.5`: `discard`. (Glass may reach up to 0.3 m over the ceiling: the bulkhead of the room stands behind it.) Frames and sill of the wall stay. Hard edge at half a pixel; with multisampling the frame hides it.
   Both before the faked room is calculated (cheaper than now). No varying is needed. `TW_LOW` takes the same way. `bar`/blinds are off for shops anyway.
3. **Shadow**: the body throws its shadow as before, holes are not cut: no sun inside (D10).
4. **densesrc=1**: unchanged on the wall; in the room floor = depth (rule), back wall = kind, door jambs = door, in the four colours of the wall program.
5. Beyond the drawing distance RUN clears the bit: the faked room comes back. Change of one unit at 80 m: with `tw_roomTo` 60 the glass is flat there, so the change is small. On low (45 m) likewise.
6. table() must stay byte-identical for a pack without `u` (test in stub.test.mjs).

## f. Who owns what

| | files |
|---|---|
| PLAN | js/denseplan.js; .github/dev-tools/dense/units.mjs, units-shibuya.json, units.test.mjs, plan pictures (outside the repository) |
| RUN | js/denseroom.js; the hooks in js/dense.js, js/denseworker.js, js/densemat.js, js/densemake.js (table() only), js/player.js, js/camera.js; .github/dev-tools/dense/walkin.js |
| JOIN | bake.mjs (one call of `apply` for each building + import), data/dense/, README.md of the tools, index.html if needed, notes, cost measurement, owner's table |
| both read, nobody edits | room-test.json (one real corner room: 大盛堂書店, unit, `u`, door with its photograph), this file except section i |

RUN does not wait for PLAN: until `rooms()` answers, a test double in walkin.js or behind a test address makes floor, walls and one solid from room-test.json. PLAN does not need the page.
Stubs are in the common base, nothing calls them. The wall branch goes on (wt-dense): JOIN merges it first, then PLAN, then RUN. RUN keeps its lines in dense.js, densemat.js short and together.

## g. Limits and tests

| all rooms | limit | share |
|---|---|---|
| draw calls | 3 | opaque 1, panes 1, 1 kept free |
| triangles | 9,000 | PLAN ≤ 600 per unit, low ≤ 360 |
| graphics memory | 1.5 MB | arrays 1.0, two index buffers 0.1, rest free |
| pack | 12 KB | units 2.5, zones and doors 2, rest free |
| page, one step | 8 ms | placed ≤ 3, update ≤ 0.3 on average |
| worker | – | ≤ 60 ms for a tile on this machine; reported, not a limit |
| new code | – | ≤ 25 KB unpacked, only with the switch |

**In node** (PLAN, `units.test.mjs`, with the real walls out of walls.mjs): polygon convex, in the footprint, no wall crossed, no overlap, ≥ 20 m²; ground against floor; every door on its front (≤ 2 cm), wholly within the unit's front, ≥ 0.9 × 2.0; ceiling ≤ storey; rules of layout 1–6; panes never across an opening; mesh = `floorAt` within 1 cm; no
triangle outside polygon + openings; numbers finite; index in range; same input → same bytes; budgets. `apply` on the real pack: kinds of zones, all four splits, no `open` door without unit. Each check once with an input that must fail.
A plan picture of each unit from above (outside the repository), looked at once.

**In the page** (RUN, `walkin.js <root> <unit|all> <low|mid> [lite]`, one JSON line per unit; one browser at a time, at most 235 s, so in groups of units): clock by hand as in `.github/dev-tools/perf/behave.js`.
1. Each door: from 4 m outside straight in, 5 m (or to the back), at walking and running speed, and at 30° from left and right; then out again. No height jump over 0.10 m in one step; never below `floorAt − 0.01` or the terrain.
2. 400 random directions of 1.5 s each inside: never outside the region without having passed a door, never in a solid; after each, a free direction exists.
3. Beside every door, 16 places along the front: he does not get in through wall or glass.
4. Camera at 200 places × 8 directions: inside polygon or strip or free outside; under the ceiling; over the floor; not in a solid.
5. Compare button inside each unit; tile rebuilt while inside; quality change inside; `?dense=1` with the pack refused; a unit with ground 0.3 m too high.
6. Without the switch: `behave.js` for shibuya the same as the published game, no request for a dense file.
7. Pictures per unit: from outside in front of the door, just inside, back of the room to the street. At most 900 px wide.

Times from this machine are only an indication; the phone is measured by the owner.

## h. Risks and what is open

1. **Doors by rule** in 9 of 15 units: place and width are likely, not known. Replaced when a picture shows them (`s` letter and numbers, nothing else).
2. **Ground-floor tenant uncertain**: 西村 (see a). If the owner prefers, take out `u` and the unit: the front is glass again.
3. **Depth is a pattern**: real shops are deeper or shallower; marked "rule".
4. **Two solid worlds**: `hop` and `world.collide` meet at 0.35–0.9 m in front of a door. Most likely place to get stuck; test 1 at an angle and 3 are for that. Walkers of the game can stand in a doorway but do not block him.
5. **Hole or no hole and frame**: the frame outside is a thin sheet, seen from inside it is not drawn (one-sided); the room's own mullions are there for that. Look at it from both sides at once.
6. **Glass in front of screens and boards**: panes are transparent and drawn last; boards inside of them do not exist. Rain or snow, if the game gets them, would fall inside.
7. **Lululemon** stands on a slope: at 16 m depth the ground would be higher than its floor; that is why it is 8 m deep and its door is at the upper end.
8. **B10 F2**: in front of its right part (x 0–3.2, 6 m out) is the mouth of a subway stair, up to 2.3 m deep. The door of 2102-2 (x 2.2–5.2) lies beside it. Walking out straight there is safe (at x 4.8 no drop); the published rules apply from 0.9 m on.
9. **Floors at a coarse terrain**: until the fine terrain is there units can stay shut for a moment. It must open by itself.
10. **Look inside**: 600 triangles a room is a clear, plain shop, not a photograph. If it is too poor, the free share goes to the units at the crossing (B18, B23, B27) first.
11. Not measured: cost of the holes on a phone (the wall program already has a `discard` for fading in, so nothing new in kind; what is behind a hole is drawn as well). If it costs: a body material of its own for the rows with `u`.

## i. Changes of meaning

2026-12-30, RUN (what was built differs from the text above in these points; what the rooms are and where stays the same):

- d, start: a room is OPEN (drawn, holes in the wall, walkable, all three together) only when it is copied in, its ground fits, the player is within 80 m (low 45 m), its tile does not fade and the dressed look is on. Reason: a hole without a room, or a room without a hole, can never be seen or walked into.
- d, program: a patched `MeshBasicMaterial` (one for the opaque mesh, one for the panes), no extra light. The player's own lit look is bright enough inside (pictures).
- d, ground: where the terrain inside is higher than the floor, the floor is lifted by up to 0.20 m, its furniture with it; above that, or with less than 2.6 m left under the ceiling, or a step of more than 0.18 m at a door, the room stays shut with one line in the console. It opens by itself when better terrain comes.
- d, camera: the object `eyes` has six answers: `isBlocked, roofY, wallAt, floorY, under, draw`. `under` keeps the lens below the ceiling, `draw` lets the boom change over at most 0.35 s in a doorway instead of in one frame. Hooks in js/camera.js: `_limit, _reach, _rise, _nearFor, _apply, update`.
- d, `loose` hook: it also keeps the place as the last good one (`this._open`), so that the published "get him out of here" does not start.
- d, compare button: he is put 1.2 m in front of the nearest door and stays there when the dressed look comes back.
- e: the uniform is one integer `twOpen` per tile (one bit per room, at most 30 rooms in a tile).

2026-12-30, JOIN (rooms and outsides in one tree):

- a, B23 F1 from 13 m on: no recess. The passage is a glass front with a shut glass door (`glaze` in units-shibuya.json). As an open porch it looked like a hole nobody can enter.
- c, new in the pane mesh: soft shadows (where furniture stands on the floor, along the walls, under the ceiling). They are the pieces whose normal looks up or down; the 4th number of `col` fades to 0 at their edge. They come first in `index`, glass lies over them.
- c, new in the shell: `band`, a strip of colour over the shelves; the back of every board, screen or closed field that hangs before the glass outside, so that inside and outside hide the same; a beam over a door on which the posts above it end, seen from the street.
- c, kinds: colours changed (drugstore white boards, event light walls with large pictures); PAT cakes draws pieces of cake, PAT shelves packages with labels and tags. A picture is one picture in one frame.
- d, camera: furniture of 1.85 m and higher stops the camera like a wall.
- g, limits per room: 920 triangles full, 650 low (were 800 and 500 in the test, 600 and 360 here). The total stays: 9,000, all rooms have 7,750 (low 5,832).
- b, `apply` is called by bake.mjs; `--bare` leaves the rooms out, which is the input of test-units.mjs.
- c, pane material: `forceSinglePass`: without it three.js draws a two-sided transparent mesh twice (back, then front), which made 3 draw calls and 9,573 triangles of the 7,750. Now 2 and 7,750.

## Changes after the review (2026-12-30)
- A ground-floor shop front without a room always shows the calculated room 9 (closed: dark, empty). `units.mjs` writes that at the end, for every building.
- New kind `fruit` (till, cool case, shelves, fruit on low tables). The ground floor of 西村 is made with it by rule: map and signs put the parlour on the second storey.
- `trees` in `units-shibuya.json`: so many metres around these buildings the trees of js/props.js stay, because photographs show street trees there (1132: the square before the station). Elsewhere none is planted by rule within 28 m of a dressed building.
- js/player.js and js/camera.js ask js/dense.js only (`floor`, `hop`, `loose`, `eyes`, and `t.dress.near`). An error in the rooms shuts all of them, puts him before the door and leaves the published rules; it never reaches the picture.
- A graphics card or driver that refuses the table or one of the programs: the published look for the rest of the visit, without the compare button.
- `value.bad` of js/densemake.js: records whose walls are not those of the model; they stay published, the rest of the tile is made again.
- Behind the front line of a door his height goes over from the pavement to the slope within 0.45 m.
- The lens: inside the room, or outside before an open door through which it sees him.
