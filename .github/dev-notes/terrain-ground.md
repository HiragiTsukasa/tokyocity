REPORT — terrain-ground (roadmap item 3, ground part)

STATE
- Branch claude/dazzling-albattani-mkq9ta, HEAD 5ca11c2, pushed. Nine commits on top of 8a3aff3: e6aca2e, b1c4c3b, 6d75098, 9b210a9, 8dc1ca3, 1e0b0d6, b975f57, 09dd75c, 5ca11c2. Every push was a fast-forward; no fetch/merge was needed. Nothing was pushed to main; .github/workflows and CLAUDE.md were not touched. (CLAUDE.md asks for an explicit go signal before work starts; I treated the workflow-assigned step as the assigned work and kept it on the work branch only.)
- The game boots with real relief, 0 console/page errors (48-boot matrix on the last code commit, see 4.9).
- NOT RELEASABLE YET, by the task split: PLATEAU models are not seated. With plateau=1 (the default) the real models still stand with their lowest point at y = 0 and are buried by the terrain height (渋谷 15-35 m, 多摩 80 m and more), while the generated buildings they replace are hidden. plateau=1 runs with 0 errors (東京駅, 渋谷, 道玄坂).
- Hand-over log (current): /home/user/tokyocity/.github/dev-notes/progress/terrain-ground.md
- Test environment: headless Chromium with software GL, iPhone-13 emulation unless said, plateau=0. Frame times are not representative; counts, bytes, heap and main-thread durations are.

1. WHAT WAS BUILT (design as implemented, deviations with the measured reason)

1.1 One height surface per cell — /home/user/tokyocity/js/lattice.js (new)
DEVIATION from "uniform n x n, n in {8,16,32,64}, tolerance 0.12-0.15 m". Measured P95 error of a uniform lattice at n 8/16/32/64: 東京駅 0.48/0.36/0.20/0.14 m, 渋谷 1.88/1.17/0.67/0.45, 奥多摩 7.9/3.3/1.66/1.03 — so 0.15 m needs n = 64 everywhere (laser noise, building edges), and a uniform n cost +45 % (東京駅) / +65 % (渋谷) / +60 % (奥多摩) triangles because every road quad is cut by every lattice line.
Implemented instead: a per-cell quadtree of flat BLOCKS of 64/32/16/8/4/2 px (248 m ... 7.75 m), each two triangles on one fixed NW-SE diagonal. A block stays whole when at most 3-8 % of its pixels lie more than 0.6 m (blocks >= 8 px) / 1.0 m (4 px blocks) from its two triangles. Node height = median of the 4x4 px around the pixel corner, Math.fround. Hanging nodes sit on the larger edge and larger blocks are drawn as fans: no cracks, no T-junctions. Border nodes are functions of the same pixels for both cells (also across z14 tile borders); the subdivision of a shared edge is taken from both cells' quadtrees. Deterministic from elevation data alone, plus road beds (1.3) which both cells compute from the same road set with a fixed tie-break. Stored as a regular lattice n x n with n = 32 / smallest block, n in {1,2,4,8,16,32}.
This lattice IS the ground: rendering, world.terrainY/groundY, camera, shadows, cars, pedestrians, props all evaluate it.

1.2 Flat layers as parallel copies — /home/user/tokyocity/js/drape.js (new)
Layers are built as on a level plain, then cut only where a primitive straddles a block edge or diagonal, and each vertex gets surface height + its own offset. Kerb steps and all layer offsets are kept (fills 0.004/0.008/0.012, water 0.014, areas 0.016, paths 0.02, carriageways 0.024-0.036, paint 0.04-0.062, ballast 0.07, pavement 0.15, platform 0.156, rail 0.17). No extra draw calls.
DEVIATION: lattice and clipping run on the MAIN thread inside the existing time-sliced cell generator (8 ms budget per frame), not in the tile worker. Reason: a z14 tile with a one-cell margin needs 4x4 elevation tiles (about 1.1 MB) before its first cell could be built; per cell only the tiles around the player are needed.
ADDITION (measured need): layers 4-62 mm apart z-fought on distant slopes (seen at 高尾山口). Each draped vertex carries a layer rank (attribute lr, 0-24) and the ground/water vertex shaders subtract lr * 2.4e-7 * w from clip z.

1.3 Road beds — world._bedOf (js/world.js:946), the adjust hook of buildLattice
Free nodes within 8 m beyond the edge of a road/track at ground level take the centre-line elevation averaged over +-8 m (5 samples; within the +-12 m limit), blended back over 8 m. Bridges, tunnels, viaduct decks, paths and ways narrower than 2.5 m make no bed. 8 + 8 m was chosen by measurement (奥多摩 cross-fall median / share over 8 %: 8+8 m 1.7 % / 20.6 %; 6+4 m 2.5 / 26.4; 5+6 m 2.8 / 27.4; 3+6 m 4.4 / 36.4). Price: beside roads the surface leaves the data (see defects).

1.4 Buildings and structures — js/meshers.js
Generated buildings are rigid and stand on the lowest surface height under their footprint (buildingBase :1309); the facade continues 1.5 m below the floor, further where the ground under the walls is lower (no separate skirt mesh, no extra draw call). Collision, shop fronts, signs, roofs follow b.baseY. A footprint that straddles a cell border is measured on the neighbour's own surface where it is built (cell.beyond -> world._beyond :1054) and on the elevation data (+0.75 m) where not; when the neighbour arrives, world._checkFootings (:1073) rebuilds the first cell if a wall would hang (b.footY). Motorway decks keep their profile relative to ground averaged over 32-64 m (world._deckY :1094); pier feet take the lowest ground within a metre, and beyond the cell edge the elevation data minus 2.5 m (buildDeck :1123).

1.5 Wiring and loading
js/main.js creates G.terrain (new Terrain(); init() never rejects, :205) before the world. Cells wait for their elevation window (cell +-70 px) up to 7 s, then build on the coarse stand-in raster or level, and are rebuilt when better data is in. Rules (world._startRebuild :901): 1.5 s without further tile news before any rebuild (bursts make one rebuild); a cell on the LEVEL fallback is never rebuilt on a patchwork of arrived and missing tiles (measured before: surfaces spanning 0-403 m, the player lifted to 69 m on a cliff). The swap is atomic in _finishBuild (:793) and main.js reseats the player in the same frame (:132). js/terrain.js _hostAnswers (:446): tiles that failed or came from a stand-in layer are asked for again as soon as the host delivers any tile in full, instead of after their own back-off of up to 2 / 5 min. Travel (fast-travel list and map, train arrival, save restore, URL lat/lon) all go through ui.travel -> waitWorld -> world.whenReadyAt, and cells wait for elevation, so travel waits for terrain. A failing elevation host never sets world.status.failed and shows no map-data error.

1.6 Player, camera, sky: feet on terrainY exactly plus eased kerb (js/player.js); the camera boom is lifted/shortened so the line camera -> player clears the terrain, sampled every 0.33 m (js/camera.js _over :91); shadow box at the player's ground height (js/sky.js). Minimap and map picker unchanged.
1.7 Water: the fill is draped at +0.014 with level normals; closed to walking as before; no banks.
1.8 Attribution: on-screen line 「地理院タイルを加工して作成」 with link, 出典 menu entry and note, README (地形 section, 出典, ロードマップ 1-2 done, 3 in progress).

2. DATA FLOW (per cell = 64 x 64 px of the zoom-15 elevation raster, about 248 m)
G.terrain (js/terrain.js + js/terrainworker.js: tiles -> pixels, quality, 'update' events)
 -> world._surface (js/world.js:1012): terrain.windowPx(cell +-70 px)
 -> quadtree(win) block map (own cell + 4 edge neighbours) -> buildLattice(win, ..., adjust = _bedOf) -> cell.lat
 -> buildCellMeshes(cell) (js/meshers.js:1362): flat layers as before -> drape(src, dst, lat) -> emitGround
 -> cell.group (same meshes and draw calls as before); world.terrainY / groundY / surfaceRange / surfaceNormal / drape read cell.lat.

3. API (file:line in /home/user/tokyocity)
- world.terrainY(x, z) -> y of the drawn ground; raw elevation data where no cell is built. js/world.js:396
- world.groundY(x, z) -> terrainY + kerbAt. js/world.js:403
- world.kerbAt(x, z) -> 0 | 0.15 (pavement, kerb corner) | 0.156 (platform). js/world.js:405
- world.surfaceQuality(x, z) -> 3 final, 2 partly stand-in model (final on its way), 1 coarse stand-in raster, 0 level fallback. js/world.js:422
- world.surfaceRange(ring, out = {}) -> { min, max } under a polygon [x, z, ...]; exact where cells are built, vertex samples of the data elsewhere. js/world.js:432
- world.surfaceNormal(x, z, out = {}) -> { x, y, z, slope } of the triangle under the point (slope = rise / run). js/world.js:453
- world.drape(ring, y = 0, out = []) -> appends triangles [x, y, z] x 3 for a flat convex polygon laid on the surface at offset y (main thread; parts over unbuilt cells are left out). js/world.js:466
- Learning that a cell was rebuilt: world.onCellDisposed(fn) (js/world.js:136) fires for the old cell and world.onCellBuilt(fn) (:135) for the new one in the same world.update() step; the new cell has cell.rebuilt === true; world.terrainStats = { fallbackBuilds, rebuilds, latticeMs, lattices }.
- world.whenReadyAt(x, z) js/world.js:170, world.isReadyAt(x, z) :150.
- Per cell: cell.lat (class Lattice js/lattice.js:100: heightAt :118, normalAt :130, rangeUnder :153, ymin, ymax, quality, n), cell.terrainQuality, cell.demY(x, z), cell.deckY(x, z, rel), cell.beyond(ring, out); per building b.baseY, b.footY.
- player.reseat() js/player.js:276.
- js/drape.js: makeCover(lat) :149, layerRank(dy) :159, drape(src, dst, lat, ox, oz, opt) :178 (generator), emitGround(dst, lat, ox, oz, cover, ground) :369, drapePolygon(lat, ring, y, out) :413.
- js/lattice.js: quadtree(win, I0, J0, PX) :67, buildLattice(win, gx, gy, PX, mapOf, rect, adjust) :206, forEachTriangle(lat, fn) :312, flatLattice(rect, y = 0) :394.
- js/terrain.js additions: windowPx(i0, j0, w, h, out) :572, pixelsPerCell(cells) :598, statePx(i0, j0, w, h, out) :605, pixelRectToWorld(i0, j0, w, h) :617, _hostAnswers(now) :446. (waterAt :640 and isVoid :259 exist and are not used by the world.)

4. MEASURED

4.1 Subdivision and accuracy (49 cells per place, Node unit test on real data; all places: every mesh edge shared by exactly two triangles)
place | blocks per cell | |surface - data| median / p90 / p99 (m, before road beds)
東京駅 | 96 | 0.13 / 0.38 / 1.07
銀座 | 84 | 0.14 / 0.39 / 1.03
世田谷 | 93 | 0.15 / 0.42 / 0.78
渋谷 | 314 | 0.15 / 0.54 / 1.19
御茶ノ水 | 165 | 0.14 / 0.43 / 1.12
多摩センター | 465 | 0.18 / 0.66 / 1.61
高尾山口 | 706 | 0.35 / 1.01 / 1.99
奥多摩 | 762 | 0.39 / 1.24 / 2.73
Histogram of n (= 32 / smallest block of the cell): 東京駅 {1:4, 2:7, 4:3, 8:2, 16:2, 32:31}; 御茶ノ水 {1:4, 2:1, 4:2, 8:2, 16:3, 32:37}; 渋谷, 多摩センター, 高尾山口, 奥多摩: all 32. From the boot at preset mid (cells in view): 東京駅 {1:2, 2:2, 4:1, 8:1, 32:10}; 銀座 {1:5, 2:4, 4:1, 8:2, 32:5}; 世田谷 {2:1, 4:1, 32:14}.

4.2 Surface = rendered mesh, borders
- world.terrainY against the drawn ground (ray cast), 12,000 random points each, at a z14 tile corner: 渋谷 29 cells / 4 tiles max 2.8e-6 m; 奥多摩 32 cells / 4 tiles max 5.4e-5 m (re-run on the final code); 高尾山口 29 cells max 2.4e-5 m. 0 points over 1 cm, 0 without a hit.
- Borders: both cells' surfaces at 2,160 border points agree to 6e-13 m (渋谷) / 2e-11 m (奥多摩); border vertices 662 / 1,043 / 1,062, 0 unmatched. From below against a magenta clear colour: 渋谷 54 views (27 on tile borders), 奥多摩 25 (20), 高尾山口 32: 0 clear pixels.

4.3 Heights (surface; expectation)
東京駅丸の内 3.11 (3.0); 新宿東口 38.34 (38.5); 渋谷ハチ公 15.39 (15.4); 道玄坂上 35.40 (35.7); 高尾山口駅 190.43 (190.6); 奥多摩駅 342.10 at the given point (339.5) — the raw data there is 339.36, the point lies in the levelled bed of the track at about 342; the forecourt where the player arrives is 339.26.
Slope ends, surface / elevation data: 宮益坂 17.1 / 17.3 -> 33.6 / 33.8; 九段下 6.2 / 6.5 -> 靖国神社前 26.2 / 25.8; 神楽坂 8.6 -> 神楽坂上 22.3 / 22.4; 聖橋北詰 18.2 / 18.5, 神田川 under 聖橋 0.45 / 0.18; 目白台 28.6 / 28.5, 江戸川橋 4.9 / 4.3; 多摩センター駅南口 87.1 / 87.0; 世田谷区役所 37.6 / 37.5.

4.4 Generated buildings vs ground (plateau=0, final code)
渋谷 1,668, 神楽坂 2,731, 世田谷 3,336, 多摩センター 532, 奥多摩 943 = 9,210 buildings (955 straddle a cell border): 0 floating, 0 with a gap under a wall — checked at the wall corners and along the whole outline every metre; 0 rebuilds needed. (A run before the last edits: 9,362 / 969, same result; the totals differ by one cell at the edge of the view radius.) One real defect was found and fixed on the way: a 5 cm gap at 多摩センター where the neighbour's road bed lay 2.3 m under the data; that cell approached from five sides afterwards: 0 gaps.
Uphill side in the ground (median / p90 / max): 世田谷 0.13 / 0.63 / 6.9 m; 神楽坂 0.54 / 2.18 / 22.0; 渋谷 0.73 / 3.07 / 9.7; 多摩センター 1.25 / 3.78 / 13.5; 奥多摩 2.15 / 6.40 / 26.1 (334 of 943 more than 3 m).
Viaducts (渋谷, 九段, 東京駅, 銀座, preset high): 67 deck roads, 910 profile points, height above ground median 9.1-10.7 m, none with a profile >= 4 m closer than 2 m to the ground; 1,240 pier columns, every foot at least 0.58 m in the ground (before the fix: one corner 3 cm above a bank at 九段).

4.5 Cross-fall of carriageways, before -> after road beds (median / p90 / share over 8 %)
奥多摩 18.4 / 57.8 / 65.7 % -> 1.7 / 15.1 / 20.6 %
高尾山口 7.8 / 32.2 / 49.4 % -> 0.9 / 7.0 / 8.2 %
多摩センター 2.1 / 17.6 / 22.9 % -> 0.8 / 6.0 / 7.8 %
道玄坂 1.7 / 9.1 / 12 % -> 1.0 / 4.4 / 3.1 %
神楽坂 1.5 / 9.4 -> 0.9 / 4.2 (3.3 %); 九段 1.1 / 6.2 -> 0.8 / 3.0 (0.9 %); 東京駅 0.2 / 0.9 -> 0.2 / 0.8.

4.6 Walking and camera
- 道玄坂, keyboard: 627.5 m, +20.12 m (15.67 -> 35.80), player off the surface at most 1.2 cm (the eased kerb step), camera clearance at least 2.74 m. 神楽坂, CDP touch joystick, final code: 494.4 m, +9.67 m, off at most 1.15 cm, clearance at least 2.55 m. Final-code keyboard run at 道玄坂 covered only 172 m in its time slot (slow machine), same 1.15 cm. 0 errors. Vertical speed changes only at block edges (up to about 1 m/s at 3.8 m/s): the surface is faceted, see defects.
- Camera: 29,160 poses (25 spots x 2 zooms x 5 pitches x 36 yaws at 奥多摩, 高尾山口, 道玄坂, 御茶ノ水, slopes up to 170 %): camera at least 0.35 m above the ground and the line of sight at least 0.21 m above it in all. (With the earlier 6 samples along the boom, 3 poses at 御茶ノ水 passed 12 cm under a crest; fixed.)
- Seating of dependents with the minimal hooks: cars exactly terrain + 0.05; pedestrians lag up to 8 cm on slopes; props: 奥多摩駅 1,900 of 84,555 vertices more than 5 cm below ground (37 more than 50 cm), 道玄坂 19 / 0. Trains were not measured separately.
- Water: 1,031 points in open water (5 places) all closed to walking and pushed out by world.collide; 63 more points under bridge corridors are walkable as before.

4.7 Cost, baseline 8a3aff3 -> now (iPhone emulation, last full matrix)
Triangles low / mid / high:
東京駅 61,403 -> 68,593 (+11.7 %) / 85,401 -> 95,457 (+11.8) / 117,107 -> 130,975 (+11.8)
銀座 59,059 -> 64,373 (+9.0) / 69,525 -> 74,995 (+7.9) / 96,717 -> 106,458 (+10.1)
世田谷 55,750 -> 64,284 (+15.3) / 65,618 -> 74,152 (+13.0) / 102,224 -> 117,738 (+15.2)
神楽坂 59,326 -> 75,355 (+27.0) / 75,065 -> 92,799 (+23.6) / 104,249 -> 123,998 (+18.9)
渋谷 68,976 -> 96,179 (+39.4) / 102,084 -> 135,321 (+32.6) / 123,762 -> 161,246 (+30.3)
高尾山口 35,570 -> 49,808 (+40.0) / 58,356 -> 82,174 (+40.8) / 86,216 -> 115,548 (+34.0)
奥多摩 58,466 -> 81,997 (+40.2) / 76,894 -> 100,485 (+30.7) / 116,538 -> 147,262 (+26.4)
多摩センター 54,214 -> 88,807 (+63.8) / 98,972 -> 155,086 (+56.7) / 111,880 -> 167,886 (+50.1)
Against the aim (+35 % flat, +60 % hilly): flat +8 to +16 %, hilly +19 to +41 %, 多摩センター low +63.8 % is over.
Draw calls (mid): 59->58, 47->47, 70->69, 53->53, 43->43, 59->59, 35->35, 46->47 (order 東京駅, 銀座, 渋谷, 神楽坂, 世田谷, 多摩センター, 高尾山口, 奥多摩): unchanged.
JS heap after GC (mid, MB, same order): 10.3->12.4, 12.2->14.6, 11.8->13.8, 11.1->13.1, 10.0->11.6, 10.1->12.0, 7.9->9.0, 8.0->9.1.
Cell build on the main thread, per cell average (max), mid: 東京駅 2.1 (12.1) -> 7.7 (25.5) ms; 銀座 3.0 (8.4) -> 10.4 (30.3); 渋谷 4.4 (34.5) -> 14.3 (56.8); 神楽坂 2.6 (9.0) -> 9.1 (42.7); 世田谷 2.1 (4.3) -> 6.2 (24.4); 多摩センター 1.9 (8.1) -> 8.4 (40.8); 高尾山口 0.8 (6.6) -> 5.1 (31.8); 奥多摩 1.2 (5.4) -> 5.5 (28.0). All presets, three full runs: average 0.8-4.6 -> 4.3-14.5 ms. These totals are spread over frames; the longest uninterrupted step was 3.3-15.8 ms in the undisturbed run, up to 18.3 ms in the others (27.9 and 24.3 ms once each while other tests shared the machine). The surface itself takes about 2.4 ms per cell. At 4x CPU throttle: 渋谷 39 / 123 ms per cell (baseline 9.8 / 44), 多摩センター 32.5 / 123 (7.2 / 41), 奥多摩 27.8 / 145 (5.2 / 27).
Workers: the tile worker is unchanged; the elevation worker decodes a tile in 14.5-29 ms on average.
Elevation bytes: at start-up low 532-963 KB, mid 727-993 KB, high 788-1,454 KB (5-19 requests; mid per place 819, 809, 850, 993, 788, 809, 963, 727 KB). Moving 1 km (9 runs at 東京駅, 渋谷, 奥多摩): 0-430 KB, mean 264 KB. Both are above the notes' prediction (200-350 KB at start-up, 125-160 KB per km): a cell needs its neighbours' ring, which usually means 9 zoom-15 tiles.

4.8 Elevation host down / slow / recovering (final code)
- Walkable 8.1-9.8 s after start on the level fallback; world.status.failed stays false; no map-data error.
- 渋谷, requests aborted, host back at 35.8 s: all 9 tiles in at 41 s, 16 rebuilds for 16 cells, all final at 46.1 s. 神楽坂, HTTP 500, back at 32.2 s: 18 rebuilds for 18 cells, final at 42.4 s. 奥多摩, hanging host, back at 36.6 s: 16 rebuilds for 16 cells, final at 41.7 s. So 5-10 s after the host is back, one rebuild per cell. Before _hostAnswers the same runs took 36-41 s and rebuilt some cells twice (21 for 16); before the no-patchwork rule 46-49 rebuilds with cliffs in between.
- During recovery, in every rendered frame (140 at 奥多摩, 94 at 渋谷) the player was exactly on the surface and the camera above it; one height step (0 -> 338.57 m; 0.15 -> 15.29 m).
- After the rebuilds: geometries 77, textures 13, draw calls 69 = a normal boot at the same place. Requests in a normal boot are unchanged by the retry change (16 boots compared).
- Travel with the host down: arrival after 8.3 s on the level fallback, 17 rebuilds after recovery.
- Elevation layer cannot start: index data/dem.json unavailable -> normal start, all cells final; worker script unavailable -> walkable after 3.0-3.2 s on the level surface, no error dialog.

4.9 Boots, travel, memory
- Boot matrix 東京駅, 銀座, 渋谷, 神楽坂, 世田谷, 多摩センター, 高尾山口, 奥多摩 x low/mid/high x iPhone emulation/desktop = 48 boots: 0 console errors, 0 page errors, 0 warnings, every cell final quality, 0 fallback builds, 0 rebuilds. Three full runs, the last on the final code commit.
- 24 fast travels over 8 places (3 laps): every arrival final quality, 0 cells not final; heap after GC at 東京駅 12.4 (start) -> 17.6 -> 18.0 -> 18.0 MB, geometries 65 each time; elevation cache capped at 45 tiles / 15.9 MB on phones. Repeated on the final code (8 travels): same, 0 errors.
- Saved position restored at 高尾山口 (190.29 m), 奥多摩駅 (339.26 m), 道玄坂 (31.17 m): on the final surface in the first walkable frame. Train arrivals 京王高尾線 狭間 -> 高尾山口 (189.99 m) and 青梅線 鳩ノ巣 -> 奥多摩 (339.26 m): final quality, 0 cells not final.

4.10 Pictures (looked at, final code): /tmp/claude-0/s/543019230490/scratchpad/tg/shots/final_<place>_{up,down,oblique,side}.png for dogenzaka, miyamasu, 35.6953:139.7499 (九段坂), kagurazaka, ochanomizu, mejirodai, tokyo, setagaya, tamacenter, takaosanguchi, okutamaeki; montages /tmp/claude-0/s/543019230490/scratchpad/tg/shots/fm_<place>.jpg and sheets /tmp/claude-0/s/543019230490/scratchpad/tg/shots/fsheet_a.jpg, /tmp/claude-0/s/543019230490/scratchpad/tg/shots/fsheet_b.jpg.
What they show against reality: 道玄坂, 宮益坂, 九段坂, 神楽坂 climb as they should (heights in 4.3); 目白台 is a bluff above the pond and the 神田川; 東京駅 is flat; 世田谷 gently rolling; 多摩センター, 高尾山口 and 奥多摩 show the valleys and hillsides. No holes, no depth fighting, buildings on the ground. WRONG in the pictures: at 御茶ノ水 the gorge is recognisable but 聖橋 and お茶の水橋 run down to the river instead of spanning it; water climbs the banks. A blue/white check pattern on narrow streams seen toward the sun (高尾山口, 九段) is the existing water shader, identical in the baseline (/tmp/claude-0/s/543019230490/scratchpad/tg/out/glintb_crop0.png vs /tmp/claude-0/s/543019230490/scratchpad/tg/out/glintbase_crop.png).

5. FILES TOUCHED (git diff 8a3aff3..HEAD: 16 files, +2,252 / -159)
New: js/lattice.js, js/drape.js, .github/dev-notes/progress/terrain-ground.md.
Changed: js/world.js (+547), js/meshers.js, js/terrain.js (+79), js/main.js, js/player.js, js/camera.js, js/sky.js, index.html, css/style.css (attribution line may wrap), README.md.
Minimal hooks only, as instructed: js/props.js (17 lines: LIFT, every vertex lifted by the surface under it), js/traffic.js (28 lines: _gy :477, cars at terrain + road offset, pitch from the slope, decks relative to the ground, pedestrians on groundY).
Not touched: js/plateau.js, js/plateauworker.js, js/trainride.js, js/tileworker.js, js/textures.js, js/terrainworker.js, js/ui.js, data/dem.json.
Not created by me but committed by my first git add -A: .github/dev-notes/workflows/terrain-b.js (an untracked file that was already in the working tree).
All new relative imports carry ?v=4. Scratch tools (not in the repo): /tmp/claude-0/s/543019230490/scratchpad/tg/tools (list and usage in the hand-over log, section 7); outputs in /tmp/claude-0/s/543019230490/scratchpad/tg/out.

6. LEFT FOR THE NEXT AGENTS

Buildings agent (PLATEAU)
- Seat each model: world.surfaceRange(footprintRing).min (or terrainY) as its base; give models a footing, their walls end at their own base. Re-seat on world.onCellBuilt when cell.rebuilt (a cell built on a fallback surface is rebuilt when the data arrives; world.surfaceQuality tells). Then update the README line 「実物のモデルは、まだ地形の上に載せていません」.
- Generated buildings are rigid: on slopes the uphill side is in the ground (4.4) and the wall under the floor on the downhill side is a plain continuation of the facade (windows continue, no base course).

Water agent
- Water is the fill layer draped at +0.014 with level normals: it follows the ground instead of lying level. Height span inside one water piece of a cell: median 0.6-1.5 m, max 10.5 m (神田川 at 御茶ノ水). No banks. 31-84 % of water points lie where the elevation model has no data of its own (filled from bank to bank by the data layer); terrain.waterAt() and isVoid() are there, unused; quadtree() ignores void pixels.
- Bridges: only motorway viaducts are decks. Every other bridge (roads, paths, rails) lies on the ground. Pieces dipping more than 3 m below their end-to-end line (preset high): 御茶ノ水 15 of 117 (max 15.8 m), 奥多摩駅 10 of 20 (max 26.9 m, 国道411), 渋谷 5 of 128 (3.7 m), 東京駅 2 of 91 (3.3 m). Needs whole-bridge data from the tile worker and a second walking level.

Dependents agent (js/props.js, js/traffic.js, js/trainride.js)
- Props: replace the per-vertex LIFT hook (js/props.js:54, :75, :144-151) by per-prop anchors (world.terrainY, surfaceNormal) and world.drape for flat decals; fences and walls along slopes; parts sink on steep ground (4.6).
- When a cell is rebuilt after an elevation outage its props are disposed and generated again through the props queue: trees, poles and signs of rebuilt cells are missing for 4-8 s in the slow headless browser. Keep the old record until the new one is ready (_onDisposed / _onBuilt run in the same step when cell.rebuilt).
- Traffic: pedestrians' eased height (lag up to 8 cm), ramps between ground and deck; trains not measured separately. js/trainride.js draws its own view and was not touched.

7. KNOWN DEFECTS (beyond what is handed over above)
- 多摩センター exceeds the triangle aim at preset low (+63.8 %); cell build main-thread time is 3-5 times the baseline.
- Elevation bytes at start-up are 2-4 times the prediction (0.5-1.5 MB), and 0-430 KB per km.
- The surface is faceted: flat blocks of 7.75 m and more, so gradients change in steps and anything narrower than a block (stairs, retaining walls, embankment edges) is smoothed.
- Road beds flatten up to 8 m beside every road; on steep valley sides the surface leaves the data by up to 16.5 m (奥多摩; p99 5.8 m; 渋谷 p99 2.7 m, max 5.3 m). Residual cross-fall on narrow mountain roads: 20.6 % of samples over 8 % at 奥多摩.
- A cell built while only part of its elevation window is loaded and the stand-in raster covers the rest can contain a step where the two sources meet, until it is rebuilt.
- kerbAt reports pavement at points where none is drawn (junction mouths): 9.7 % of pavement points at 渋谷; the baseline had 12.7 %, so not a regression.
- M.mask / M.maskHole and the stencil test on the ground material in js/meshers.js are leftovers no mesh uses any more.