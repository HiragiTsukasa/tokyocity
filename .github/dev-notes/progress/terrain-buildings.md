# terrain-buildings — progress log (roadmap item 3, second half: real PLATEAU models at their true elevation)

Status: STARTED. Nothing changed yet besides this file.

## 0. Task (short)

1. True elevation: PLATEAU mesh heights are ellipsoidal → y = (h − GSIGEO2011 geoid) × vscale; the per-building drop to y = 0 goes.
   Measure base − ground for ≥ 200 buildings in 東京駅, 銀座, 新宿, 渋谷, 御茶ノ水, 世田谷, 多摩センター, 八王子.
2. No gap, nothing buried: skirt below every real building; ground must not cover doors where the model is cut into a slope.
3. Everything in js/plateau.js that assumed y = 0 works ground-relative (canopies, gates, wall lines, minimap raster, fade,
   culling boxes, hiding of generated buildings, LOD1, no-texture edition).
4. Fallback terrain (coarse / level): models stand on the ground that is shown; re-seated without a storm / leak / re-download.
5. Streets vs entrances on sloping streets: measure sill heights, fix systematic errors at the root.
6. Budgets: no extra draw calls beyond the skirt (merged), tables against verify-a.md.

## 1. Plan

(filled in as the work proceeds)

## 2. Done

- read README, terrain-data.md, progress/terrain-ground.md, verify-a.md, js/plateau.js, js/plateauworker.js, js/world.js

## 3. Decisions

## 4. Measured

## 5. Remaining

## 6. Scratch tools (not in the repo)

Directory: /tmp/claude-0/s/543019230490/scratchpad/tb/tools (outputs …/tb/out, pictures …/tb/shots)
