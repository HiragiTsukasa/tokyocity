# terrain-ground — progress log (roadmap item 3, ground part)

Status: GROUND PART DONE on branch `claude/dazzling-albattani-mkq9ta` (not on main). The game boots with real relief with 0
console/page errors (boot matrix below). PLATEAU models are NOT seated yet (next agent): with plateau=1 they stand buried by the
terrain height, so the branch is not releasable before that. Bridges still lie on the ground.

## 1. What exists

Data flow, per cell (a cell = 64 × 64 px of the zoom-15 elevation raster ≈ 248 m):

```
G.terrain (js/terrain.js, worker js/terrainworker.js)      elevation tiles → pixels, quality, 'update' events
   │ windowPx(cell ± 70 px)            world._surface()   js/world.js
   ▼
quadtree(win) → block map              js/lattice.js      (own cell + 4 edge neighbours, cached in world._nCache)
buildLattice(win, …, adjust=_bedOf)    js/lattice.js      node heights, hanging nodes, road beds → cell.lat (Lattice)
   ▼
buildCellMeshes(cell)                  js/meshers.js      flat layers are built as before (y = layer offset) …
drape(src, dst, lat)                   js/drape.js        … then cut where the surface bends and lifted; emitGround()
   ▼
cell.group (same meshes / draw calls as before), world.terrainY / groundY / surfaceRange / surfaceNormal / drape
```

- `js/lattice.js` (new). Surface of one cell = quadtree of flat BLOCKS of 64/32/16/8/4/2 px (248 m … 7.75 m); every block is two
  triangles split along the NW→SE diagonal. A block stays whole when at most `OUT(S)` (3–8 %) of its ground pixels lie more than
  `TOL_COARSE` 0.6 m (blocks ≥ 8 px) / `TOL_FINE` 1.0 m (4 px blocks) from its two triangles. Node height = median of the 4 × 4
  pixels around the pixel corner (`nodeHeight`, `NODE_WINDOW`), `Math.fround`. Hanging nodes are put on the larger edge
  (`edgePoint`), larger blocks next to smaller ones are drawn as fans → no cracks, no T-junctions. Stored as a regular lattice
  n × n (n = 32 / smallest block of the cell, n ∈ {1,2,4,8,16,32}); `lat.h` heights, `lat.lv` block of a quad, `lat.free`
  independent nodes, `lat.eb / ebn` edge blocks of the neighbours. `Lattice.heightAt / normalAt / rangeUnder`, `forEachTriangle`,
  `flatLattice` (level fallback).
- `js/drape.js` (new). `drape(src, dst, lat, ox, oz, opt)` (generator): every triangle of a flat layer is cut hierarchically
  (`cutBlock`) only where it straddles a block edge or a block diagonal, its vertices get surface height + their own y.
  "Cover": a fill piece that equals a whole block triangle is not emitted; `emitGround` then draws the base triangle in the fill's
  colour. `drapePolygon(lat, ring, y, out)` for the main thread. `layerRank(dy)` → per-vertex attribute `lr`.
- `js/world.js`. Surface API (below); `_surface` (elevation window → lattice, time-sliced), `_bedOf` (road beds), `_deckY`
  (viaduct decks relative to the ground), `_overhang` (a cell lays the parts of its eight neighbours' roads / pavements / paint
  that reach into it on its own surface, cut at its border), elevation wait / fallback / rebuild (`_ensureDem`, `_demState`,
  `_onTerrain`, `_startRebuild`, atomic swap in `_finishBuild`), footings across cell borders (`_beyond`, `_checkFootings`).
- `js/meshers.js`. `buildCellMeshes` drapes ground, fills, water sheet, carriageways, pavements, kerbs, paint, rail beds; generated
  buildings stand on the lowest surface height under their footprint (`buildingBase`), walls continue `FOOTING` 1.5 m (more where
  the ground under the walls is lower) below the floor; shop fronts, signs, roofs, collision follow `b.baseY`; elevated decks use
  absolute profiles (`rd.elev`, relative profile kept in `rd.elevRel`). Layer depth bias (`LAYER_BIAS`, attribute `lr`).
- `js/terrain.js`: added `windowPx`, `pixelsPerCell`, `statePx`, `pixelRectToWorld` (pixel-exact windows and load state per cell).
- `js/main.js` creates `G.terrain` (`new Terrain(); init()` — never rejects) before the world, and calls `player.reseat()` in
  the frame in which a rebuilt cell replaced its ground. `js/player.js`: feet on `terrainY` exactly + eased kerb; `reseat()`.
  `js/camera.js`: boom lifted / shortened so the line camera → player clears the terrain (sampled every 0.33 m). `js/sky.js`:
  shadow box at the player's ground height.
- Minimal hooks only (to keep the game error-free and things on the ground): `js/props.js` `LIFT` (every vertex lifted by the
  surface under it, templates by the surface under their foot), `js/traffic.js` `_gy` (cars at terrain + their road offset, pitch
  from the slope under the wheels, decks relative to the ground, pedestrians on `groundY`).
- Attribution: `index.html` (#attrib line 「地理院タイルを加工して作成」 with link, 出典 list entry, note about what differs from
  reality), `css/style.css` (#attrib may wrap), README (地形 section, 出典, ロードマップ 3 ◐).

## 2. Surface API (js/world.js — line numbers at the time of writing)

| call | meaning |
|---|---|
| `world.terrainY(x, z)` :396 | ground surface (the drawn lattice triangles); raw elevation data where no cell is built |
| `world.groundY(x, z)` :403 | walking surface = `terrainY + kerbAt` |
| `world.kerbAt(x, z)` :405 | 0, 0.15 (pavement / kerb corner), 0.156 (platform) |
| `world.surfaceQuality(x, z)` :422 | 3 final, 2 partly a stand-in model (final on its way), 1 coarse stand-in, 0 level fallback |
| `world.surfaceRange(ring, out)` :432 | `{min, max}` under a polygon `[x, z, …]`; exact where cells are built |
| `world.surfaceNormal(x, z, out)` :453 | `{x, y, z, slope}` of the triangle under the point |
| `world.drape(ring, y, out)` :466 | flat convex polygon → triangles `[x, y, z] × 3` lying on the surface at offset y (parts over unbuilt cells are left out) |
| `world.onCellBuilt(fn)` :135 / `onCellDisposed(fn)` :136 | a cell whose surface changed is disposed and built again in the same step; the new cell has `cell.rebuilt === true` |
| `world.whenReadyAt(x, z)` :170 | resolves when every cell in the view radius is built — cells wait for elevation data, so travel waits for terrain |
| `cell.lat` | the `Lattice` (js/lattice.js :100): `heightAt` :118, `normalAt` :130, `rangeUnder` :153 (sets `out.outside` when the polygon leaves the cell), `ymin`, `ymax`, `quality`, `n` |
| `cell.terrainQuality`, `cell.demY(x, z)`, `cell.deckY(x, z, rel)`, `cell.beyond(ring, out)` | quality the cell was built with; raw elevation; absolute deck height for a height above ground; lowest surface under a footprint on the built neighbours |
| `b.baseY`, `b.footY` (cell.buildings) | floor level of a generated building; how deep the walls of a border-straddling building reach (NaN otherwise) |
| `world.terrainStats` | `{ fallbackBuilds, rebuilds, latticeMs, lattices }` |
| `player.reseat()` js/player.js :276 | stand on the surface at once (called by main.js :132 when a rebuilt cell replaced the ground) |

Internals: `_finishBuild` :793, `_ensureDem` :839, `_demState` :856, `_onTerrain` :888, `_startRebuild` :901, `_standIn` :933,
`_bedOf` :946, `_surface` :1012, `_beyond` :1054, `_checkFootings` :1073, `_deckY` :1094, `_overhang` :1111; js/meshers.js
`LAYER_BIAS` :396, `buildDeck` :1123, `buildingBase` :1309, `buildCellMeshes` :1362; js/drape.js `layerRank` :159, `drape` :178,
`emitGround` :369, `drapePolygon` :413; js/lattice.js `quadtree` :67, `buildLattice` :206, `forEachTriangle` :312, `flatLattice`
:394; js/terrain.js `_hostAnswers` :446, `windowPx` :572, `pixelsPerCell` :598, `statePx` :605, `pixelRectToWorld` :617
(`waterAt` :640 and `isVoid` :259 are not used by the world so far); js/camera.js `_over` :91; js/player.js `reseat` :276.

Layer offsets above the surface (m): fills 0.004 / 0.008 / 0.012, water sheet 0.014, areas 0.016, paths 0.02, carriageways
0.024–0.036, paint 0.04–0.062, ballast 0.07, pavement top 0.15, platform 0.156, rail 0.17; traffic ROAD_Y 0.05.

## 3. Decisions (each with the measured reason)

1. QUADTREE OF FLAT BLOCKS instead of a uniform n × n lattice with n ∈ {8,16,32,64} at 0.12–0.15 m. "max error ≤ 0.15 m" needs
   n = 64 everywhere (laser noise, building edges: P95 error at n 8/16/32/64 — 東京駅 0.48/0.36/0.20/0.14 m, 渋谷
   1.88/1.17/0.67/0.45, 奥多摩 7.9/3.3/1.66/1.03), and a uniform n per cell cost +45 % (東京駅) / +65 % (渋谷) / +60 % (奥多摩)
   triangles because every road quad is cut by every lattice line. With blocks, a layer is cut only where the ground bends.
   Result |surface − elevation data| med / p90 / p99: 東京駅 0.13 / 0.38 / 1.07 m, 渋谷 0.15 / 0.54 / 1.19, 多摩センター
   0.18 / 0.66 / 1.61, 高尾山口 0.35 / 1.01 / 1.99, 奥多摩 0.39 / 1.24 / 2.73 (before road beds).
2. LATTICE ON THE MAIN THREAD per cell (time-sliced), not in the tile worker: a z14 tile with a one-cell margin needs 4 × 4
   elevation tiles (≈ 1.1 MB) before its first cell can be built; per cell only the tiles around the player are needed. Cost:
   surface 2–6 ms per cell in steps ≤ 6 ms.
3. CLIPPING ON THE MAIN THREAD inside the existing cell generator (budget `world.buildBudgetMs` 8 ms per frame), because the
   surface is only known there. Longest uninterrupted step 4–15 ms (1× CPU).
4. (REPLACED on 2026-12-25 by js/streets.js, see `fix-ground.md`: the zones below made craters, teeth and tilted pavements wherever something
   of another height lay within 16 m.) ROAD BEDS through the `adjust` hook of `buildLattice`: free nodes within `BED_FLAT` 8 m beyond the edge of a road / track at
   ground level take the centre-line elevation averaged over ±8 m (5 samples), blended back over `BED_BLEND` 8 m. 8 m because the
   smallest block is 7.75 m: narrower zones leave the carriageway on un-levelled nodes (measured variants, 奥多摩 cross-fall
   median / share over 8 %: 8+8 m 1.7 % / 20.6 %; 6+4 m 2.5 % / 26.4 %; 5+6 m 2.8 % / 27.4 %; 3+6 m 4.4 % / 36.4 %). Price: the
   surface next to roads leaves the elevation data — |surface − data| p99 / max at 奥多摩 5.8 / 16.5 m (8+8) vs 3.9 / 8.9 m (5+6);
   渋谷 2.7 / 5.3 m. Bridges, tunnels, viaduct decks, paths and ways narrower than 2.5 m make no bed.
5. BUILDINGS RIGID on the lowest ground under the footprint, facade continued below the floor (no separate skirt mesh): no extra
   draw call, textures continue. A footprint reaching into a neighbour cell is measured on that cell's own surface where it is
   built (`cell.beyond` → `world._beyond`, exact) and on the elevation data (+0.75 m deeper walls) where it is not; when the
   neighbour arrives, `world._checkFootings` compares its surface with `b.footY` and rebuilds the first cell if a wall would hang
   (found once: a 5 cm gap at 多摩センター, the neighbour's road bed lay 2.3 m under the data). A stand-in surface (lower
   terrain quality than the cell's own) is never used as a measure.
6. LAYER DEPTH BIAS. Layers lie 4–62 mm apart; on slopes facing the camera beyond ≈ 100–140 m they z-fought (seen at 高尾山口).
   Each draped vertex carries its layer rank (`lr`, 0–24); the ground / water vertex shaders subtract `lr · 2.4e-7 · w` from clip z
   (two 24-bit depth steps per rank, nothing moves on screen).
7. ELEVATION AREA = built cells + one cell + 6 px on every side (a cell needs its 4 neighbours' block maps and the 4 × 4 median
   window) → usually 9 zoom-15 tiles at start-up: 0.5–1.5 MB, above the 200–350 KB the data notes predicted.
8. REBUILD POLICY (`_startRebuild`; js/terrain.js `_hostAnswers` shortens the tiles' back-off when the host is back). A cell
   on a fallback surface is rebuilt when better data for its window (cell ± 70 px) is in: after `REDO_SETTLE` 1.5 s without further news (tiles arrive in bursts), after `DEM_WAIT` 7 s for tiles still loading,
   after `REDO_HOLD` 6 s for tiles that failed. A cell on the LEVEL fallback (quality 0) is never rebuilt on a patchwork (real
   heights where tiles have arrived, level where not — measured at 奥多摩: surfaces spanning 0…403 m and the player lifted to
   69 m on a cliff face): it waits until its whole window is loaded, or until the coarse stand-in covers it (`_standIn`, once per
   arrival of stand-in data: `cell.baseSerial`). The swap is atomic in `_finishBuild`; main.js reseats the player in the same
   frame (before: one frame with the player at the old height).
9. NOT DONE BY DESIGN: per-prop anchors, bridge decks, water levels / banks, PLATEAU seating (see 6).

## 4. Measured (headless Chromium, software GL; iPhone-13 emulation unless said; plateau=0)

Correctness
- `world.terrainY` vs the drawn ground mesh (ray cast), 渋谷 tile corner, 29 cells / 4 map tiles / 12,000 points: max 2.8e-6 m,
  0 over 1 cm. 奥多摩 32 cells: max 5.4e-5 m. 高尾山口 29 cells: 2.4e-5 m.
- Cell / tile borders: both cells' surfaces at 2,160 border points agree to 6e-13 m; 662 border vertices, 0 unmatched (渋谷);
  奥多摩 1,043 / 0; 高尾山口 1,062 / 0. From below against a magenta clear colour: 渋谷 54 views (27 on tile borders) 0 clear
  pixels; 奥多摩 25 views 0; 高尾山口 32 views 0.
- Node unit tests: `t_lat2.mjs` 12 places × 49 cells ALL OK (every mesh edge shared by exactly two triangles), `t_drape.mjs`
  ALL OK (worst height error 5.1e-5 m).
- Known heights (terrainY; expectation): 東京駅丸の内 3.11 (3.0), 新宿東口 38.34 (38.5), 渋谷ハチ公 15.39 (15.4), 道玄坂上
  35.40 (35.7), 高尾山口駅 190.43 (190.6), 奥多摩駅 342.10 at the given point (339.5; raw data there 339.36 — the point lies in
  the bed of the track, which is level with the rails at ≈ 342; the forecourt where the player arrives is 339.26).
- Generated buildings vs ground (plateau=0, mid), final code: 渋谷 1,668, 神楽坂 2,731, 世田谷 3,336, 多摩センター 532, 奥多摩
  943 → 9,210 buildings (955 straddle a cell border), 0 floating, 0 with a gap under a wall — at the wall corners and along the
  whole outline every metre; 0 rebuilds needed. (The run before the last edits: 9,362 buildings / 969 straddling, same result;
  the totals differ by one cell at the edge of the view radius that was or was not loaded yet when the test looked —
  `t_cells.js` shows the loaded set itself is the same in every boot: 渋谷 17 cells, 1,835 buildings.) Around the cell that
  had the 5 cm gap (多摩センター 116297,51639), approached from 5 sides: 0 gaps.
  Rebuild path exercised in a scratch copy with the estimate weakened to 0.3 m: 5 rebuilds, then 0 gaps, 0 errors.
  Uphill side in the ground (ground at the wall corners above the floor; median / p90 / p99 / max): 世田谷 0.13 / 0.63 / 2.36 /
  6.89 m; 神楽坂 0.54 / 2.18 / 5.55 / 21.96; 渋谷 0.73 / 3.07 / 6.03 / 9.73; 多摩センター 1.25 / 3.78 / 10.11 / 13.53; 奥多摩
  2.15 / 6.40 / 14.10 / 26.06 (334 of 943 buildings more than 3 m).
- Cross-fall of carriageways before → after road beds (median / p90 / share over 8 %): 奥多摩 18.4 / 57.8 / 65.7 % →
  1.7 / 15.1 / 20.6 %; 高尾山口 7.8 / 32.2 / 49.4 % → 0.9 / 7.0 / 8.2 %; 多摩センター 2.1 / 17.6 / 22.9 % → 0.8 / 6.0 / 7.8 %;
  道玄坂 1.7 / 9.1 / 12 % → 1.0 / 4.4 / 3.1 %; 神楽坂 1.5 / 9.4 → 0.9 / 4.2 (3.3 %); 九段 1.1 / 6.2 → 0.8 / 3.0 (0.9 %);
  東京駅 0.2 / 0.9 → 0.2 / 0.8.
- Arrivals: saved position restored (`t_save.js`: 高尾山口 190.29 m, 奥多摩駅 339.26 m, 道玄坂 31.17 m — on the final surface
  in the first walkable frame, 0 rebuilds); train rides (`t_train.js`: 京王高尾線 狭間 → 高尾山口 189.99 m, 青梅線 鳩ノ巣 → 奥多摩
  339.26 m, quality 3, 0 cells not final); both use the same gate as fast travel (`ui.travel` → `waitWorld` →
  `world.whenReadyAt`). 0 errors.
- Elevation layer cannot start (`t_noworker.js`): index `data/dem.json` unavailable → normal start, all cells quality 3 (the
  layer works without its index); worker script unavailable → walkable after 3.0–3.2 s on the level surface, no error dialog.
- Motorway viaducts (`t_deck.js`, 渋谷, 九段, 東京駅, 銀座, q=high): 67 deck roads, 910 profile points: height above the ground
  median 9.1–10.7 m (map profile 9 m), no point with a profile ≥ 4 m closer than 2 m to the ground (the profile is carried over
  ground averaged over 32–64 m, so the girder does not follow every bump: up to 4.75 m from "ground + profile"). Pier columns:
  1,240, every foot ≥ 0.58 m in the ground. Before the last edit 1 column at 九段 had a corner 3 cm above a bank and 4 columns
  beyond their cell's edge stood only 0.04–0.17 m deep on the neighbour's lower ground → feet now take the lowest ground within
  a metre, and beyond the cell edge the elevation data − 2.5 m (js/meshers.js `buildDeck`).
- Water (`t_water.js`, 御茶ノ水, 九段, 奥多摩駅, 高尾山口, 東京駅): 1,031 points in open water, all closed to walking and pushed
  out by `world.collide` (63 more points lie under road corridors = bridges, walkable as before). The draped water surface is not
  level: height span inside one water piece of a cell, median 0.6–1.5 m, max 10.5 m (神田川 at 御茶ノ水, where the area reaches
  up the banks). 31–84 % of the water points lie where the elevation model has no data of its own (`terrain.isVoid`).
- Camera (`t_cam.js`): 29,160 poses (25 spots × 2 zooms × 5 pitches × 36 yaws at 奥多摩, 高尾山口, 道玄坂, 御茶ノ水; slopes up to
  170 %): camera ≥ 0.35 m above the ground in all, line of sight to the player ≥ 0.21 m above the ground in all (with 6 samples
  along the boom, 3 poses at 御茶ノ水 had the line 12 cm under a crest → `_over` now samples every 0.33 m).
- Walking: 道玄坂 keyboard 627.5 m, +20.12 m (15.67 → 35.80), player off the surface ≤ 1.2 cm (eased kerb), camera clearance
  ≥ 2.74 m; 神楽坂 CDP touch joystick 443.8 m, +6.48 m, off ≤ 0.7 cm, clearance ≥ 2.55 m. 0 errors.
- Elevation host (final code; `t_dem.js`, `t_swap.js`, `t_propsredo.js`): the game is walkable 8.1–9.8 s after start on the
  level fallback, `world.status.failed` stays false, no map-data error is shown.
  - 渋谷, requests aborted, host back at 35.8 s: all 9 tiles in at 41 s, 16 rebuilds for 16 cells, all quality 3 at 46.1 s.
  - 神楽坂, HTTP 500, back at 32.2 s: 18 rebuilds for 18 cells, all quality 3 at 42.4 s.
  - 奥多摩, hanging host, back at 36.6 s: 16 rebuilds for 16 cells, all quality 3 at 41.7 s.
  - host back 5–6 s after the fallback build: 奥多摩 17 rebuilds / 17 cells, 渋谷 16 / 16; in every rendered frame (140 / 94) the
    player was exactly on the surface and the camera above it; one height step (0 → 338.57 m, 0.15 → 15.29 m).
  - After the rebuilds: geometries 77, textures 13, draw calls 69 — the numbers of a normal boot at the same place (渋谷). The
    props of a rebuilt cell are disposed and generated again through the props queue: for 4–8 s (in this slow headless
    browser) trees / poles / signs of rebuilt cells are missing (seen as geometries 77 → 61 → 77).
  - Travel with the host down: arrival after 8.3 s on the level fallback, 17 rebuilds after recovery.
  Before `_hostAnswers` (js/terrain.js: failed and stand-in tiles are asked for again as soon as the host delivers any tile in
  full, instead of after their own back-off of up to 2 / 5 min) the same runs took 36–41 s after the host was back and left
  cells on stand-in data for a second round (21 rebuilds for 16 cells; 30–32 with a stand-in layer first); before the
  no-patchwork rule 46–49 rebuilds with cliffs in between. Requests after an outage are unchanged (165 → 169 for 9 tiles), and
  a normal boot makes exactly the same requests as before (16 boots compared).
- Travel: 24 fast travels over 8 places (3 laps): every arrival quality 3 with 0 cells not final; heap after GC at 東京駅
  12.4 (start) → 17.6 → 18.0 → 18.0 MB, geometries 65 each time; elevation cache capped at 45 tiles / 15.9 MB (phone).
  Repeated on the final code (8 travels): same, 0 rebuilds, 0 errors.
- Boot matrix on the final code: 東京駅, 銀座, 渋谷, 神楽坂, 世田谷, 多摩センター, 高尾山口, 奥多摩 × low / mid / high ×
  iPhone emulation / desktop = 48 boots: 0 console errors, 0 page errors, 0 warnings, every cell quality 3, 0 fallback builds,
  0 rebuilds (three full runs: `out/matrix_final.log`, `matrix_final2.log`, and `matrix_final6.log` on the last code commit;
  baseline `out/matrix_base.log`).
- Pictures of the final code: `…/tg/shots/final_<place>_{up,down,oblique,side}.png`, montages `fm_<place>.jpg`, sheets
  `fsheet_a.jpg` (九段坂, 神楽坂, 宮益坂), `fsheet_b.jpg` (東京駅, 世田谷). Slope ends (surface / elevation data, m): 宮益坂
  17.1 / 17.3 → 33.6 / 33.8; 九段下 6.2 / 6.5 → 靖国神社前 26.2 / 25.8; 神楽坂 8.6 → 神楽坂上 22.3 / 22.4; 聖橋北詰 18.2 / 18.5,
  神田川 under 聖橋 0.45 / 0.18; 目白台 28.6 / 28.5, 江戸川橋 4.9 / 4.3; 多摩センター駅南口 87.1 / 87.0; 世田谷区役所 37.6 / 37.5.
- plateau=1 boots at 東京駅, 渋谷 and 道玄坂 with 0 errors (models not seated: see 6; pictures `out/pl1_dogen_0.png`, `_1.png`).

Cost (baseline 8a3aff3 → now)
- Triangles, low / mid / high, iPhone emulation (`out/matrix_final2.log`; ±0.2 points between runs): 東京駅 +11.4 / +11.5 /
  +15.3 %; 銀座 +8.9 / +7.7 / +10.1; 世田谷 +15.2 / +13.1 / +15.7; 神楽坂 +26.9 / +23.6 / +21.5; 渋谷 +39.5 / +32.6 / +30.1;
  高尾山口 +40.2 / +40.8 / +34.7; 奥多摩 +40.3 / +30.7 / +26.3; 多摩センター +63.6 / +56.6 / +50.1 (mid absolute: 85,401 →
  95,193; 69,525 → 74,911; 65,618 → 74,212; 75,065 → 92,799; 102,084 → 135,321; 58,356 → 82,138; 76,894 → 100,497; 98,972 →
  154,942). Draw calls unchanged (mid 59 → 59, 47 → 46, 43 → 43, 53 → 53, 70 → 69, 35 → 35, 46 → 47, 59 → 57).
- Blocks per cell (mid): 東京駅 69, 銀座 55, 世田谷 102, 渋谷 277, 神楽坂 299, 多摩センター 458, 高尾山口 706, 奥多摩 747.
  n histogram (n = 32 / smallest block of the cell): 東京駅 {1:2, 2:2, 4:1, 8:1, 32:10}; 銀座 {1:5, 2:4, 4:1, 8:2, 32:5}; 世田谷
  {2:1, 4:1, 32:14}; 渋谷 / 神楽坂 / 多摩センター / 高尾山口 / 奥多摩: all 32.
- Cell build on the main thread, mid, per cell avg (max): 東京駅 2.1 (12.1) → 7.6 (28.2) ms; 渋谷 4.4 (34.5) → 12.5 (54.5);
  多摩センター 1.9 (8.1) → 10.7 (49.5); 奥多摩 1.2 (5.4) → 6.3 (31.9); all places and presets, three runs: avg 0.8–4.6 →
  4.3–14.5 (iPhone emulation). Longest uninterrupted step 3.3–15.8 ms in the undisturbed run, up to 18.3 ms in the others
  (27.9 and 24.3 ms once each while other tests shared the machine). At 4× CPU throttle:
  渋谷 avg 39 / max 123 ms per cell (baseline 9.8 / 44), 多摩センター 32.5 / 123 (7.2 / 41), 奥多摩 27.8 / 145 (5.2 / 27),
  spread over frames by the 8 ms budget.
- JS heap after GC, mid: +1.0 … +2.4 MB (東京駅 10.3 → 12.4, 渋谷 11.8 → 13.8, 奥多摩 8.0 → 9.0).
- Elevation bytes: start-up low 532–963 KB, mid 727–993 KB, high 788–1,454 KB (5–19 requests). Moving 1 km (9 runs: 東京駅,
  渋谷, 奥多摩 × east / north / south-west): 0–430 KB, mean 264 KB.

## 5. Known defects / limits

- BRIDGES lie on the ground: every OSM bridge that is not a motorway viaduct (roads, paths, rails) follows the surface under it.
  Pieces dipping > 3 m below their end-to-end line (q=high): 御茶ノ水 15 of 117 (max 15.8 m, 聖橋 / お茶の水橋), 奥多摩駅 10 of 20
  (max 26.9 m, 国道 411), 渋谷 5 of 128 (3.7 m), 東京駅 2 of 91 (3.3 m). Needs whole-bridge data from the tile worker and a
  second walking level.
- 多摩センター exceeds the triangle aim (+50 … +64 %; aim ≈ +35 % flat / +60 % hilly); cell build main-thread time is ×3–5.
- Elevation bytes at start-up are 2–4 × the prediction (decision 7).
- Residual cross-fall on narrow mountain roads (奥多摩: 20.6 % of samples over 8 %): non-free nodes and blocks larger than the bed.
- Road beds flatten up to 8 m beside every road: the ground right next to roads is flatter than reality and on steep valley
  sides the surface leaves the data by up to 16.5 m.
- Kerb: `kerbAt` says pavement at points where no pavement is drawn (junction mouths) — 9.7 % of pavement points at 渋谷
  (baseline 12.7 %, not a regression).
- Props: templates are rigid at their foot, everything else is lifted per vertex → on steep ground parts sink (奥多摩駅: 1,900 of
  84,555 prop vertices more than 5 cm below the ground, 37 more than 50 cm; 道玄坂 19 / 0). Pedestrians' eased height lags by
  up to 8 cm on slopes.
- PLATEAU models are not seated (next agent): with plateau=1 — the default — they stand with their lowest point at y = 0 and
  are buried by the terrain height, while the generated buildings they replace are hidden. Not releasable in this state.
- Generated buildings are rigid: on slopes the uphill side stands in the ground (numbers in 4), the wall under the floor on the
  downhill side shows as a plain continuation of the facade (windows continue; no base course).
- Water follows the ground instead of lying level (numbers in 4); no banks.
- The surface is faceted: flat blocks of 7.75 m and more, so slopes change in steps of gradient (vertical speed changes of up
  to ≈ 1 m/s at 3.8 m/s on 神楽坂) and anything narrower than a block (stairs, retaining walls, embankment edges) is not smoothed but sampled: a scarp
  that crosses the blocks obliquely became teeth and pyramids of up to 4 m. Since 2026-12-25 every block has the diagonal that
  fits and streets have blocks down to 1.9 m at their edges; away from streets steps of up to about 1 m are left (`fix-ground.md`).
- During a rebuild after an elevation outage the props of a rebuilt cell disappear until the props queue has made them again.
- A cell built while only part of its elevation window is loaded AND the stand-in raster is in (quality 1–2) can contain a step
  where the two data sources meet, until it is rebuilt.
- `M.mask` / `M.maskHole` and the stencil test on the ground material in js/meshers.js are leftovers no mesh uses any more.
- An earlier `git add -A` also committed `.github/dev-notes/workflows/terrain-b.js`, an untracked file that was already in the
  working tree (not created by this agent).

## 6. Left for the next agents

Buildings (PLATEAU seating — js/plateau.js, js/plateauworker.js untouched): models still stand with their lowest point at y = 0,
so they are buried by the terrain height (渋谷 ≈ 15–35 m, 多摩 80 m and more). Seat each model with `world.surfaceRange(ring)`
(or `terrainY`), re-seat on `onCellBuilt` when `cell.rebuilt` (a cell built on a fallback surface is rebuilt once the data is in;
`cell.terrainQuality` / `world.surfaceQuality` tell), and update README line "実物のモデルは、まだ地形の上に載せていません".

Water (and structures): water is the fill layer draped at +0.014 (rank 7), so it follows the filled surface (voids are filled
from the lowest shore; rivers slope with the valley floor). `G.terrain.waterAt()`, `isVoid()` are there and unused. Banks, water
level, and bridges / decks over valleys and rivers are open (see 5). `quadtree()` ignores void pixels. The water sheet keeps
level normals (`drape(…, { level: true })`). Seen from the sun's mirror direction, narrow streams show the shader's glitter as a
blue / white check pattern (高尾山口 案内川, 九段 牛ヶ淵): it is the same in the baseline before the terrain work (compared with
`ROOT=…/tg/base0`, pictures `out/glintb_crop0.png` vs `out/glintbase_crop.png`), i.e. the ripple function, not a depth fight.

Dependents (js/props.js, js/traffic.js, js/trainride.js): replace the `LIFT` hook by per-prop anchors (`world.terrainY`,
`surfaceNormal`) and `world.drape` for flat decals; crosswalk / stop-line paint made in props; fences and walls along slopes;
traffic: ramps between ground and deck, pedestrians' height easing; js/trainride.js draws its own view and was not touched.
Props of a rebuilt cell: keep the old record until the new one is ready (`_onDisposed` / `_onBuilt` in js/props.js run in the
same step when `cell.rebuilt`).

## 7. Scratch tools (not in the repo): /tmp/claude-0/s/543019230490/scratchpad/tg/tools

Run with `NODE_USE_ENV_PROXY=1 NODE_PATH=$(npm root -g) node <tool>`; harness `/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js`
(`ROOT=<dir>` serves another checkout, e.g. the baseline in `…/tg/base0`). Outputs `…/tg/out`, pictures `…/tg/shots`.

- `t_lat2.mjs`, `t_drape.mjs` — Node unit tests of js/lattice.js / js/drape.js on real elevation data.
- `t_ground.js <place> --corner --q high --pts 500` — terrainY vs drawn meshes, border lattices / vertices, from-below views.
- `t_misc.js heights|buildings`, `t_cross.js <places>` (cross-fall, surface vs data), `t_kerb.js`, `t_bridge.js`, `t_seat.js`.
- `t_walk.js <from> <to> <seconds> [--mobile]` — walks along major roads (keyboard or CDP touch joystick).
- `t_matrix.js --dev mobile,desktop --q low,mid,high --places … --plateau 0` — boot matrix, one JSON line per boot.
- `t_save.js`, `t_train.js`, `t_noworker.js`, `t_propsredo.js <place> [ms]` (see section 4).
- `t_deck.js <places> [--q high]` (viaduct clearance, pier feet; `t_deck2.js <place>` lists the shallowest feet).
- `t_water.js <places>` (water closed to walking, span of the draped water surface), `t_cells.js <place> [runs]` (loaded cells and
  building meshes after boot).
- `t_cam.js <places>` (camera and line of sight against the terrain at every yaw / pitch / zoom).
- `t_foot.js <place> <gx,gy>` (footings around one cell from five sides), `t_swap.js <place> abort|500` (player / camera in every
  frame while cells are rebuilt), `t_storm.js <place> <mode> <ms>` (log of every rebuild and tile arrival).
- `t_travel.js [--mobile] [--laps n] [--demdown n]`, `t_dem.js <place> abort|500|hang [recoverMs]`, `t_demkm.js <places>`.
- `shots.js <places> [--prefix p] [--q high]` — four slope-aware pictures per place; `run.js`, `view.js`, `buildms.js`, `t_steps.js`.
