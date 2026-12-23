# terrain-ground — progress log (roadmap item 3, ground part)

Status: IN PROGRESS. The game boots with real relief (0 console/page errors at 東京駅 / 渋谷 / 奥多摩, iPhone emulation, plateau=0).

## Done so far
- `js/lattice.js` (new): one height surface per cell, built from the DEM (`buildLattice`, `Lattice.heightAt / normalAt / rangeUnder`).
- `js/drape.js` (new): cuts every flat ground layer along the surface's triangles and lifts it (`drape`, `emitGround`, `drapePolygon`).
- `js/terrain.js`: `windowPx`, `statePx`, `pixelsPerCell`, `pixelRectToWorld` (pixel-exact windows per cell).
- `js/world.js`: surface API (`terrainY`, `groundY`, `kerbAt`, `surfaceQuality`, `surfaceRange`, `surfaceNormal`, `drape`), DEM wait /
  fallback / rebuild logic, neighbour overhang (a cell drapes the parts of its neighbours' roads that reach into it).
- `js/meshers.js`: `buildCellMeshes` drapes ground, fills, water sheet, roads, walks, paint; buildings stand on the lowest surface
  height under the footprint with the wall continued 1.5 m below the floor line; elevated decks use absolute heights.
- `js/main.js` creates `G.terrain` before the world; `js/player.js` follows `terrainY` exactly + eased kerb; `js/camera.js` keeps the
  boom above the terrain; `js/sky.js` places the shadow box at the player's ground height.

## Decisions (with the measured reason)
- The lattice is built on the MAIN thread per cell from a local DEM window (cell ± 70 px), not in the tile worker: a z14 tile window
  with a one-cell margin needs 4×4 DEM tiles (≈1.1 MB) per vector tile; per cell only the 4–9 tiles around the player are needed.
- Tolerance 0.12–0.15 m is not usable: with "max error ≤ 0.15 m" every cell everywhere needs n = 64 (laser noise + building edges);
  measured P95 errors at n 8/16/32/64: 東京駅 0.48/0.36/0.20/0.14 m, 渋谷 1.88/1.17/0.67/0.45, 奥多摩 7.9/3.3/1.66/1.03.
- First boot with a uniform n per cell (8…64): 東京駅 124k triangles (baseline 85k, +45 %), 渋谷 169k (baseline 102k, +65 %),
  奥多摩 123k (baseline 77k, +60 %): the road layer triples because every quad is cut by every lattice line.
  → NEXT: make the surface adaptive inside the cell (quadtree of planar block pairs) and cut layers only at real creases.

## Baseline before any change (iPhone 13 emulation, q=mid, plateau=0)
tokyo 59 calls / 85,329 tris; ginza 45 / 69,405; shibuya 69 / 102,072; setagaya 43 / 65,630; hachioji 49 / 71,733; okutama 45 / 76,810.
Cell build (main thread): tokyo avg 1.8 ms max 9; shibuya 2.8 / 16; okutama 1.3 / 7.

## Remaining
quadtree surface + crease-only cutting, road-bed flattening, verification list of the task, attribution (index.html, 出典, README),
README terrain section and roadmap, final measurements.

## Scratch tools (not in the repo): /tmp/claude-0/s/543019230490/scratchpad/tg/tools
run.js (boot at a place, stats, screenshot), base.js (triangles per mesh kind), buildms.js (build slices), t_lattice.mjs (unit tests
of js/lattice.js in Node through the shipped Terrain class), nexp.mjs (tolerance experiments). Outputs in ../out.
