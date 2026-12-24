# terrain-water — progress log (roadmap item 4: rivers, canals, moats, ponds, lakes, the sea lie below the ground)

Status: IN PROGRESS. Everything of section 4 is in the code and the game boots without errors; section 6 lists what remains.

## 0. Go-ahead (CLAUDE.md asks for one before any work)

Given for the whole roadmap: `.github/dev-notes/decisions.md`, checked in the coordinator session's own transcript.

## 1. State of the previous stage (terrain-buildings)

Its closing checks are partly open: `terrain-buildings.md` section 7. Not part of this task; the release gate has to cover it.

## 2. Decision: how the ground opens (depth lid, as recommended)

Prototyped at 御茶ノ水 and 千鳥ヶ淵 (scratch `…/tw/proto`, pictures `…/tw/shots/pro_*`, before: `base_ocha_*`), looked at from 1.7 m
and obliquely. Everything that is not a flat ground layer is drawn first (render order 0: bank faces, water, buildings, props,
vehicles, player), then the LID (water polygons laid on the surface, colour off, depth on, order 10), then the ground (20), the roads (21).
The lid is moved towards the camera only in depth: to the point where the same view ray is 0.07 m above the surface, plus 30 ranks
of the layer bias. No visible flaw at low or high angles; the ground is cut exactly at the polygon edge. Cost at 御茶ノ水: 97 → 106
draw calls, 230.1 k → 230.6 k triangles. So no polygon clipping library.
Consequence: a layer that rises more than 0.07 m above the surface (pavement 0.15, ballast 0.07, rail 0.17) is not hidden where it
reaches over the water → such ways are narrowed at the shore in the tile worker, and ways that cross water become decks.

## 3. Design

- Tile worker (`js/tileworker.js`): decodes `water` first; one BODY per outer ring (class, moat flag from `water_name` … 濠/堀/淵, map id joins
  the pieces of a moat); islands are joined to their outer ring by a seam, so every ring is self-contained; SHORE EDGES = ring edges
  with land on the other side (never tile-buffer cuts, seams, or edges shared with another water polygon); ways that cross water are
  cut there and marked as DECK pieces, as are all bridges; carriageways and pavements keep clear of shore edges like of house fronts.
- `js/water.js` (new, main thread, needs the elevation data): water levels, bank-top ("cooked") elevation, deck profiles.
- `js/world.js`: feeds the cooked elevation to the height surface, holds the deck heights for the player, cars, trains.
- `js/meshers.js`: lid, water surface, bank faces, railings, decks.

## 4. What is in the code

- **Tile worker**: record kinds as before plus `sh` (shore pieces) and the tables `data.water` (`js/water.js`, head comment). Every way
  record carries `di, s0`: number of its deck (−1: none) and where on it the piece starts. Fences and barriers `[off, n, di, co, cn]` and
  crossing plates `[x, z, ux, uz, hw, hl, path, c]` name the places (`water.cross`) on which they depend: a level crossing exists
  only where track and street are at the same height (`TileWater.crossing`, `World._levels`, `World._flat`).
- **js/water.js** `Hydro` / `TileWater` (no three.js, runs in Node): `level(b, x, z)`, `cook(cx, cy)` (elevation of a cell with the bank tops
  continued across the water), `prepare(decks)` / `deck(d)` (heights of the decks), `cut(rec)` (a way record cut into ground and deck
  pieces), `fill(cell, …)` (water surface, channels, shore faces, railings).
- **Deck rule** (`_chain`): bridges of one tile that share an end are one chain; a piece is off the ground if it contains water, or arrives
  off the ground at an end by the layer order, or (dry) its gap is ≥ 1 m and every way crossing below has ≥ 2.2 m of headroom; heights =
  taut string over the ground samples. Deck ends on a tile border use the cooked surface height there, so both halves meet.
- **World**: `terrainY` (ground only), `floorY(x, z, y)` (deck or ground under somebody at height y), `roofY`, `groundY`, `kerbAt`,
  `collide(x, z, r, y)`, `isBlocked(x, z, r, water, y)`, `isWater`, `bridgeOver`. Build steps `_heights → _surface → _openWater → _decks →
  _levels → _overhang → buildCellMeshes`.
- **Meshers**: `buildWater`, `buildLid` (order 10), `buildShore` (faces: concrete, stone masonry, earth, gravel, sand, pool, weir),
  `bankRailing`, `buildSpan` (deck with slab sides, underside, railings: THE HOOK for real bridge structures), `buildPlate` (paved areas
  that are bridges or piers), `buildFenceUp`, `place` (small flat things on a deck).
- **Textures**: ground layers REVET 9 (concrete revetment) and MASONRY 10 (石垣), `buildRipples` (seamless slope map of the water).
- **Player / camera / traffic / props / plateau**: all of them ask for the floor with their own height, so people, cars and trains are on
  the deck when they are on it and under it when they are under it; nobody and nothing is placed in water.

## 5. Measured so far (Node, `…/tw/tools`; q mid)

- Levels, got / truth: 御茶ノ水 0.00 / −0.40, 日本橋川 0.00 / −0.46, 牛ヶ淵 3.80 / 3.8, 千鳥ヶ淵 16.31 / 16.3, 桜田濠 4.18 / 4.0, 日比谷濠 1.72 / 1.8,
  不忍池 4.22 / 4.28, 奥多摩湖 520.84 / 520.8, 多摩湖 98.59 / 97.4, 隅田川 0.00 / 0.17, 市ヶ谷 11.23 / 11.2, 小名木川 (東) −1.65 / −1.83.
- 94 map tiles with water (6,016 cells, 3,002 with water): 0 exceptions, 0 NaN.
- Decks: 7,133 in those tiles, 0 invalid; 89 cuts at tile borders: both halves at the same height.
- Worker 227.5 → 252.6 ms per tile (+11 %), 2,008 → 2,085 KB.
- 御茶ノ水 97 → 106 draw calls, 230.1 k → 230.6 k triangles (prototype).

## 6. Remaining

1. Look at every place of the task's list on foot and from above, with and without the real buildings; correct what looks wrong.
2. Slice the steps of 30–40 ms at the first water cell of a map tile.
3. The checks of the task: ditch test, riverside bot, 20 bridges, 100 tiles, boot matrix, the previous agent's ground checks.
4. README (water paragraph, ロードマップ item 4).

## 7. Scratch tools (`/tmp/claude-0/s/543019230490/scratchpad/tw/tools/`, run with NODE_USE_ENV_PROXY=1 NODE_PATH=$(npm root -g))

`fill.mjs` (all water cells of the test tiles), `decks.mjs`, `cuts.mjs` (tile borders), `levels.mjs`, `ditch.mjs`, `xing.mjs` (level crossings),
`time.js` (worker), `view.js` (free camera), `walk.js` (from bridge and bank, in the game), `near.js` (ways and decks near a point).
