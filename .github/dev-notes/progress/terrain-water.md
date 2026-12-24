# terrain-water — progress log (roadmap item 4: rivers, canals, moats, ponds, lakes, the sea lie below the ground)

Status: built and checked; section 7 lists the known limits. The release gate (merge to main) is the coordinator's.

## 0. Go-ahead (CLAUDE.md asks for one before any work)

Given for the whole roadmap: `.github/dev-notes/decisions.md`, checked in the coordinator session's own transcript.

## 1. State of the previous stage (terrain-buildings)

Its closing checks are partly open: `terrain-buildings.md` section 7. Not part of this task; the release gate has to cover it.
Found and corrected on the way: all trees stood 3–5 m above the ground (js/props.js built the tree templates while the lift of the first
cell was active, so they contained the height of the ground at the origin).

## 2. Decision: how the ground opens (mask per cell; the recommended depth lid was tried and left)

First version (commit 4fd6d66): the recommended lid, prototyped at 御茶ノ水 and 千鳥ヶ淵. It has a flaw that cannot be repaired: a view ray
that enters the lid over a higher near bank and leaves it over a LOWER far bank finds the far ground hidden by the depth of the lid.
At 二重橋 16,248 of 11 M pixels were holes (pictures `…/tw/shots/h2_niju_h0.png`, `h2_niju_h1.png`).
Now: **opening mask** (`js/opening.js`). Per water cell one 513 × 513 R8 texture (0.48 m grid) holds the signed distance to the real
shores (±1 m, + = land); the material of the ground and of the roads (`patchCut` in js/meshers.js) looks it up at the fragment's OWN x, z
and discards what lies in the opening (alpha to coverage: smooth edge). Exact from every viewpoint, no lid draw call, and lattice
blocks that lie wholly in water are not built (`skip` of js/drape.js). At 二重橋 11 pixels are left (single ones along edges).
General: `cutMask(o, rect)` with `o = { rings, quads: [{ p }], edges: [{ p, n }], also(put) }`: any item that opens the ground (stairs,
underpasses, cuttings) adds its polygons and draws its own faces. `cell.opening` is the water, `cell.beds.cut` the opening along the
tracks; `groundCut(cell)` (js/meshers.js) joins both and adds the ground under the ends of bridge decks (`underDecks`).
Consequence as before: ways that reach over the water are narrowed at the shore in the tile worker, ways across water are decks.

## 3. Design

- Tile worker (`js/tileworker.js`): decodes `water` first; one BODY per outer ring (class, moat flag from `water_name` … 濠/堀/淵, map id joins
  the pieces of a moat); islands are joined to their outer ring by a seam, so every ring is self-contained; SHORE EDGES = ring edges
  with land on the other side (never tile-buffer cuts, seams, or edges shared with another water polygon); ways that cross water are
  cut there and marked as DECK pieces, as are all bridges; carriageways and pavements keep clear of shore edges like of house fronts.
- `js/water.js` (new, main thread, needs the elevation data): water levels, bank-top ("cooked") elevation, deck profiles.
- `js/world.js`: feeds the cooked elevation to the height surface, holds the deck heights for the player, cars, trains.
- `js/opening.js` (new): polygons of a cell → signed-distance mask and the lattice blocks that need no ground.
- `js/meshers.js`: cut material, water surface, bank faces, railings, decks.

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
- **Meshers**: `groundCut` / `patchCut` (mask material), `buildWater`, `buildShore` (faces: concrete, stone masonry, earth, gravel, sand,
  pool, weir, rock; `bankTop` = flat top under the edge of the ground; `buildStep` = face between two waters of different level),
  `bankRailing`, `buildSpan` (deck with slab sides, underside, railings: THE HOOK for real bridge structures), `buildPlate` (paved areas
  that are bridges or piers), `buildFenceUp`, `place` (small flat things on a deck).
- **Textures**: ground layers REVET 9 (concrete revetment) and MASONRY 10 (石垣), `buildRipples` (seamless slope map of the water).
- **Player / camera / traffic / props / plateau**: all of them ask for the floor with their own height, so people, cars and trains are on
  the deck when they are on it and under it when they are under it; nobody and nothing is placed in water.

## 5. Railways, bridge ends, details (after the first version)

- **js/tracks.js** (new): every track has a level of its own, a pure function of the place: samples every 6 m of the flattest ground across the
  line, a gradient fitted through the samples up to 60 m either way (parallel tracks included, outliers such as bridges in the data
  dropped), at most 4 % along the connected line, a second fit of 27 m. Rails, ballast, platforms and the ground beside them follow it.
- **js/beds.js** (new): where the ground does not fit that level it is opened along the track: bed, slope (GRASS), retaining wall where there is no
  room (WALL), tunnel portal (PORTAL). `trackBeds(cell, o)` returns `{ quads, walls, lines, plates, cut, grid, onWay }`; `bedAt(B, x, z)` is the
  ground that is walked on there. Sections on a cell border are shared point for point by both cells.
- Level crossings and trams: rails are let into the road (`buildPaved`), the bed comes to the level of the street over 24 m.
- **Bridge ends**: `abut` (the street further back tells the height of the bank where the data shows the edge as a ramp), `seatDeck` (the deck
  starts at the drawn surface), `underDecks` (no ground above the deck end), ways that go on beyond a bridge end which lies before
  the bank belong to the deck (tile worker: `ends`), the channel of a mapped line ends before such ways (tile worker: `lim`).
- **Footways of a street bridge** (`_beside`, `_row`): deck of their own, level with the pavement and moved to its edge; left out where they lie on
  the pavement itself.
- **Banks**: wall tops are evened out (`evenLine`, `rimLine`), wall ends turn 0.4 m into the land, a strip (`waterHem`, 0.45 m; `HEM` 0.35 m at the
  tracks) goes on under the edge of the ground so that nothing shines through; pools and fountains have a low kerb (`poolRim`).
- **Railings**: along channels < 40 m wide in the city, across the open end of a stream, not on railway bridges, not in rural areas, not on moats.
- **Walking rules** (js/world.js `_decksAt`, `_keep`, `collide`; js/player.js): nobody stands on the deck of a railway; below a bridge 1.9 m of room are
  needed, but on a mapped street or path that lies on the ground the way is never blocked by a deck (the DEM does not know
  underpasses); no push into another water; who stands where nobody can come (`isAstray`) can always leave. The slab of a deck is made
  thinner where a way passes below (`TileWater.clearance`).
- **Rescue** (js/player.js `_free`): who pushes on for 0.8 s without getting 0.15 m further, and gets less than 0.8 m away in all of 16
  directions (walked with real step lengths, `_canLeave`), is put on the nearest place within 40 m from which a walk of 3 m is possible.
- **Tidal rivers** (`_read`): the shore within 100 m of a level point may be nothing but the top of a quay (readings of 1–2.7 m at 羽田, 城南島, 中川). A
  river reading between −1.3 and 4 m is therefore checked against the connected shore within 300 m; on a tile border up to 900 m. `this.reach`
  tells how far the data was used, and the level is final only when all of it is there.
- **Banks in the hills** (`hillBank` in js/meshers.js; `_channel`, `_ramp`, `_spring` in js/water.js): the opening is as wide as a bank of 45° needs (at most
  5 m more on either side), the slope is grass above and stones at the water, no wall is higher than 3 m (`HILLW`, dams excepted), a stream that begins in
  the open widens over 20 m (`SPRING`).
- **Step clock** (js/step.js): `begin()` before every step of the cell builder, `due()` is true after 3 ms, `run(g)` runs a generator to its end. Rule for all
  who add work to a cell: a longer loop is a generator that yields on `due()`, and state shared with synchronous callers (`this.open`) is put back
  before the yield. The heights of the tracks no longer depend on the order in which cells are built (`level()` picks the neighbouring
  samples before it works any out); sliced and unsliced builds give the same checksums (`hash.mjs`).
- **Elevation windows** (js/terrain.js): `windowPx(…, out, bare)` leaves out the coarse heights of pixels that are not loaded; water readings use it. Without it one
  reading at the rim of the loaded area took up to 230 ms.

## 6. Measured (Node tools, 110 map tiles across Tokyo unless a place is named)

Measured again on the last version: levels, cells built, water at tile borders, crossings, boots, the elevation host failing, cost, and walks at four places. All other rows are
from commit eee41a6, before the check of the tidal rivers, the sloped banks in the hills and the rescue.

**Water levels** (m T.P., built / truth from the 1 m DEM): 御茶ノ水 0.00 / −0.40, 日本橋川 0.00 / −0.46, 隅田川 吾妻橋 0.00 / 0.17 (tidal: mean sea level is
used, the truth is the tide of the survey day), 牛ヶ淵 3.80 / 3.8, 千鳥ヶ淵 16.31 / 16.3, 桜田濠 4.18 / 4.0, 日比谷濠 1.72 / 1.8, 市ヶ谷濠 11.23 / 11.2,
不忍池 4.22 / 4.28, 奥多摩湖 520.84 / 520.8, 多摩湖 98.59 / 97.4 (a dam lake, its level changes), 小名木川 east 1.64 / 1.83 below zero, お台場 0 / 0, 道灌濠 7.6–8.0 / 7.85.
Without a truth value: 弁慶濠 9.90, 二子玉川 6.23, 井の頭池 45.79, 洗足池 19.38, 高田馬場 5.82, 飯田橋 0.00.

| Check | Result |
|---|---|
| every cell of 110 tiles built (`fill.mjs`) | 7,040 cells, 3,495 with water: 0 exceptions, 0 NaN, no missing face; 135 of 44,437 strips of the mapped lines fold over in tight bends (82 before the stream banks became wider) |
| outlines triangulated (`tri2.mjs`) | 3,857, 0 failures |
| water level across map tile borders, as drawn (`seam2.mjs`) | 19,136 points on the borders of 110 tiles: largest step 0.044 m (a pool in 小金井), none other above 0.02 m. Before the check of the tidal rivers: 7 borders of 14 tiles with 0.25–1.80 m |
| touching still waters (`touch.mjs`) | largest step 0.00 m |
| decks (`decks.mjs`) | 8,150, 0 invalid; grade 95 % 7.3 %, 99 % 34.9 % (footbridges ending at a wall) |
| decks at tile borders (`cuts.mjs`) | 754 border points: 0 uneven, 1 differs (tennozu, 0.03 m), 9 without a partner on the other side |
| ground beside water (`ditch.mjs`, land within 5 m of a shore) | 7,149 points: 83.1 % within 0.3 m of the bank height, 95.2 % within 0.6 m; weakest: steep valleys (okutama 9 % of 11 points, yoyogi 50 %, ukima 52 %, ichigaya 60 %) |
| every mapped way across tracks, bridges, water (`xpass`) | 14,812 crossings, 239 blocked (1.6 %), 11 with a step of 0.7–2.5 m (final code) |
| walks of the real player (`roam`, 160 each) | 8 places, about 1,000 walks: 0 into water, 2 falls and 4 climbs of about 1 m (中目黒, 王子), 2 places without exit (両国, 中目黒: since then the player frees himself); camera never below ground or water. Final code, 40 walks each at 聖橋, 中目黒, 吾妻橋, 奥多摩湖: 0 of everything |
| holes (`holes`, sky pixels of about 10 M per place) | 22 places: 0–151 pixels (edge pixels of thin things) |
| surface drawn against height walked on (`floor`) | median 0–0.07 m, decks ≤ 0.2 m (王子 0.72, 不忍池 0.50), banks ≤ 0.12 m (聖橋 one point 0.78) |
| ground checks of the previous stage (`t_ground.js`, 御茶ノ水, 渋谷, 奥多摩, 8,000 points each) | walking height = ground mesh everywhere outside openings; the 95 / 92 / 24 points that differ lie on track beds (209) or in water (2), points without a mesh only in water, on track beds or under a deck; cell borders ≤ 2e-11 m; seen from below no gap except 28 pixels in one of 27 views at 御茶ノ水 |
| street passability bot | 7 areas, 14 PASS, 0 FAIL |
| boots, phone and desktop, 8 places each | 0 errors, 0 warnings |

**Tracks** (gradient over 10 m, 95 % / max, before → after; cross tilt 95 % before → after): 市ヶ谷 15.4 / 38.0 → 2.6 / 9.1 %, tilt 43.7 % → 0; 御茶ノ水 11.8 / 49.4 → 2.9 / 6.1,
37.7 → 0; 上野 6.0 / 58.3 → 1.9 / 8.9, 18.9 → 0; 品川 3.4 / 60.0 → 1.0 / 11.6, 7.8 → 0; 渋谷 8.6 / 51.6 → 3.3 / 10.0, 28.8 → 0; 目黒 11.3 / 35.4 → 2.7 / 9.9; 八王子 7.6 / 51.9 → 2.3 / 7.8;
練馬 0.9 / 5.5 → 0.7 / 2.3. The maxima are at street crossings and at bridges lifted for the room below.

**Railings** (m per map tile, before → after): 日本橋 1,938 → 4,012, 御茶ノ水 1,227 → 5,990, 吾妻橋 5,779 → 6,500, 高田馬場 2,698 → 3,214, 渋谷 626 → 717, 中目黒 31 → 79.

**Cost** (desktop, preset mid, PLATEAU off, one boot at a time; before this stage → now):

| Place | draw calls | triangles | JS heap MB | build of a cell, ms: average / worst |
|---|---|---|---|---|
| 世田谷 | 53 → 54 | 82,950 → 81,745 | 11.5 → 17.1 | 8.2 / 30 → 25 / 83 |
| 東京駅 | 64 → 68 | 94,779 → 134,527 | 12.3 → 24.5 | 7.9 / 26 → 71 / 482 |
| 聖橋 | 60 → 63 | 121,228 → 143,882 | 14.1 → 24.2 | 11.2 / 61 → 55 / 383 |
| 市ヶ谷 | 67 → 71 | 130,809 → 127,121 | 11.3 → 20.9 | 7.9 / 34 → 44 / 201 |
| 中目黒 | 55 → 60 | 113,720 → 136,999 | 12.4 → 20.4 | 12.6 / 62 → 65 / 598 |
| 不忍池 | 67 → 76 | 128,723 → 169,574 | 14.8 → 24.4 | 10.3 / 36 → 60 / 440 |
| お台場 | 77 → 80 | 154,762 → 175,553 | 10.5 → 17.5 | 8.6 / 39 → 45 / 296 |
| 奥多摩湖 | 45 → 48 | 78,824 → 81,992 | 8.3 → 11.4 | 5.7 / 12 → 23 / 133 |

The build runs in steps of about 3 ms between the frames. Phone profile at 4x CPU throttle (`steps.js`): longest single step 聖橋 50.0, 中目黒 50.7, 市ヶ谷 42.6 ms; desktop
中目黒 one step of 59.7 ms (all others below 16), 市ヶ谷 17.6 ms.
GPU memory: about 350 KB for each cell with an opening. Tile worker: 227.5 → 252.6 ms per tile, 2,008 → 2,085 KB (measured before the last changes, which do not touch it).

## 7. Known limits, for the next items

- Bridges are slabs with railings: no piers, arches, trusses or ornaments (next item; hook in section 8). Railings and their height are assumed.
- Railways are elevated only where the map has a bridge, and only as high as the headroom below asks for (中目黒, 上野: 2.6–3 m above the street). Around
  東京駅 and at 練馬 they run at grade. One street at 中目黒 (−6239, 4183) meets a railway bridge 1.1 m above it. Platforms lie 0.16 m above the track.
- Underpasses are not dug and footbridges and stairs are not multi-level (next item). Of the 239 crossings that cannot be walked, 89 stop at a step beside a
  railway (elevated footways, stairs, underpasses the map gives no bridge or tunnel for), 67 meet the side of a deck that lies within a step of the ground, 26
  stop below a low deck, 53 end at a shore, 4 others. Steps of more than 0.7 m on a way (x, z): 勝どき (268.5, 2325.8) 1.81 m, 中川
  (7775.8, −2096.7) 0.77, 葛西 (7804.2, 1818.9) 0.78, 落合 (−7205.9, −3846.6) 0.89, 千住 (2757.5, −6387.9) 2.46, 王子 (−2802.4, −7931.5) 0.78, 環八 (−13668.0, −742.6) 1.09, 鶴見川
  (−29053.5, 9548.6) 1.50, 古川 (−2072.2, 3544.9) 1.04, 高田 (−5221.8, −5096.6) 1.11 and (−5216.6, −5107.7) 1.89, 呑川 (−3929.3, 11172.1) 1.27.
- Bank tops along short concrete shores jump at 二子玉川 ((−12070.7, 7698.7), (−12484.2, 7378.6), (−12143.0, 7628.2)): the data has slopes there that the map calls a wall.
- 高尾山's cable car is up to 76 % steep in the data. Beside very steep slopes in the hills (白丸) the grass texture of the ground is stretched into
  stripes (ground shader of the previous stage, seen from above it by projection).
- Slopes beside a track stop at the border of a cell; the wall there is closed, but the slope looks cut off.
- At the 葛西 pier path railings run across the platform. お茶の水橋, south end (−318, −2083): looked at from five cameras, nothing open is left; what looks like
  a notch is the dark side of the 0.3 m step between the deck and the footway beside it.
- Test pictures at pixel ratio 1 can show green patches in the sand of お台場 at 40 m and more. That is the software GPU of the test machine: it snaps corners to 1/16
  pixel (SUBPIXEL_BITS 4), which moves the depth of a flat surface by up to about 39 steps, and sand and grass are 23 steps apart there. At three times the
  resolution the 1,403 green pixels are 0. GPUs with 8 bits have 1/16 of that error. Not checked on a real phone.
- 両国 (2343.9, −1538.4), 中目黒 (−6000.6, 3949.1): one can still be pushed into such wedges; since the last version the player frees himself (section 5, rescue).
  A closed yard that is wider than 0.8 m does not count as a wedge: there only the map and the trains lead out.
- One view at 吾妻橋 needs 215 draw calls. A cell with an opening keeps a mask of about 350 KB on the GPU.
- Water does not flow, there are no tides and no river bed. Stone walls have one pattern whatever the real masonry is.
- Not this work, seen on the way: base ground colour changes at the borders between urban and rural tiles; the PLATEAU model of 御茶ノ水駅 has a hole in its roof.

## 8. Hooks

- Real bridge structures: `buildSpan` (js/meshers.js) draws one deck from its line `{ pts, ey, l, r, th }`; heights come from `TileWater.deck/cut`
  (js/water.js; supports of the string in `_under` / `_chain`: a measured deck height goes in there as `h[i]`), the ends from `abut`, footways
  from `_beside` / `_row`; `World._decks` fills `cell.decks` (what carries people, cars and trains, and what is a roof for those below).
- Openings for stairs, underpasses, tunnels: `cutMask` / `groundCut` for the ground, js/beds.js as the pattern for an opening with a floor of its own
  (`bedAt` is asked by `terrainY`).

## 9. Scratch tools (`/tmp/claude-0/s/543019230490/scratchpad/tw/tools/`, run with NODE_USE_ENV_PROXY=1 NODE_PATH=$(npm root -g))

All tiles: `fill.mjs` (every water cell), `decks.mjs`, `cuts.mjs` (decks at tile borders), `tileseam.mjs` (water level at tile borders), `touch.mjs`, `tri2.mjs`
(outlines filled), `xpass.mjs` / `xpass_all.sh` + `xsum.py` (follows every way across tracks, bridges and water with the real collision
code), `under.mjs` (room below decks), `finals.sh` (the final runs). Places: `levels.mjs`, `ditch.mjs`, `rails2.mjs` (gradient, waves, tilt of the
tracks), `teeth.mjs`, `mates.mjs`, `poke.mjs`, `crossings.mjs`, `xplate.mjs`, `beds.mjs`, `bedhole.mjs`, `waysat.mjs`, `shores.mjs`. Browser: `roam.js` /
`roam_all.sh` (the real player along edges, ways and bridges, camera checks), `holes.js` / `holes_all.sh` (pixels where the sky shows through),
`floor.js` (drawn surface against walking height), `boots.js` (boots), `pair.sh`, `vw.sh` (pictures), `sheet.py` (contact sheet), `time.js` (worker).
Added last: `seam2.mjs` (drawn water level on tile borders, with the class of the water), `keysat.mjs` (level points around a place), `jam.js` (does the real player get out
of a place?), `hash.mjs` (checksum of all surfaces of a tile), `inst.py` + `steps.js` (labelled steps of the cell build in the browser, also throttled), `sandray.js` (depth of all
layers at a pixel), `last2.sh` (the last run of all checks).
