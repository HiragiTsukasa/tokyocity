# struct-walls: retaining walls, level lots, the ground beside them

Hand-over log (roadmap 5). Checkout `/tmp/claude-0/s/543019230490/scratchpad/wt/struct-walls` (branch wt-struct-walls, never pushed under that name). Started 2026-12-26 02:43 UTC on 044b96f.

## Log
- 03:40 UTC DECISIONS. (A) `js/wallfit.js` (tile worker): walls that lie up to 2.5 m inside the drawn footprint of a street are moved to its edge, deeper pieces are cut out; pure per map tile. Ten places: about 1.2 km of 42 km of walls lay inside before, 60 m after. (B) `js/cellwalls.js` (cell worker): field of walldata.js + marks; the block division gets the 7.75 m squares with walls as smallest blocks that are never divided; Streets does not reach through a wall (`_behind`), raw ground = `TWWallGround.level`. (C) `js/wallsquares.js` (both threads): the triangles of those squares hang on the Lattice (`wz wn wf wc wt`); heightAt, normalAt, rangeUnder, drape, footLine, drapePolygon, emitGround use them. (J27) drape(): pieces get the corners of finer neighbours on their edges (`seamed`), the T-junctions were what let the light base through.
- Tools (scratch ws/tools): h.mjs (Node harness, `NOWALLS=1` = without walls), acc.mjs (surface against the 0.5 m grid, borders), streets.mjs (walls inside of footprints).

## 03:30 UTC (26 Dec): wall faces
- `js/wallfaces.js` (faces, copings, what stands on top, hanging plants) + `js/walltextures.js` (five ground layers: KENCHI, OYA, RUBBLE, BLOCK, FRAME; averages in `GROUND_AVG`). Written into the elevated mesh of the cell (no new draw call); strips are simplified by 5 cm (`plain`). Pictures: `node pics.js denen1,… ` with `views.json` in ws/tools.
- hash2 of meshwriter.js returns a 32-bit integer, not 0 … 1.
- Next: collision, buildings, open points.

## 04:05 UTC: walking and buildings
- Barriers with `top` and `run` = retaining walls (made in js/wallfaces.js `stop`, read in js/world.js `_fencePush`).
- `TWWallFit.gaps`: walls are opened where a mapped way crosses them.
- `siteLevel` (js/cellmesh.js): floor of generated buildings from the ground 0.9 m before the walls; plain foundation where it shows; door on a wall with level ground.
- ws/tools/cross.js walks against every wall, ALWAYS with its control (barriers off). The first version probed places outside the ready radius: `_hop` returns null there and "0 crossings" meant nothing. Now: on 35 of 9,104 walks cross, off 5,211 of 9,474 (five places).
- ws/tools/base.mjs: ground > 0.85 m above the floor: 3,883 of 12,765 generated buildings before, 0 after (measured with the same sample points as the rule, so it proves the rule, not the real floor heights); foundation > 1.5 m: 0 → 1,128.
- ws/tools/seat.js (real models, seven places): moved from true height 1,801 of 4,752 → 1,507 of 4,742; floor > 0.5 m above the low ground 0.9 m before the wall: 114 → 227.

## 04:19 (clock of the machine): woods (J27, J28), joined walls
- J27, three causes, all measured: (1) corners of finer squares missing on the edges of coarser ones (js/drape.js `seamed`); (2) squares filled by a layer lay 4–12 mm below the pieces of the same layer beside them (now `cover.up`); (3) the main one: the map has lawn below the wood; two layers with 2 ranks between them are not told apart by the renderer from about 100 m on, and the lawn came through in streaks. js/fill.js draws each square of the ground only in the top-most area; two layers are left on the rim only. (Slivers were my first guess for (3): cutting into good shapes alone only moved the streaks.)
- J28, two causes: a wood is missing in the next map tile (`softenGreen`: 新宿御苑 S border 96 m, 代々木公園 77 m), and outlines that are simplified in the source (the square end in 新宿御苑 is a 10-point polygon: `roughGreen`, ±2.2 m). Where the real edge is, no source says.
- `TWWallFit.join`: walls of the same height with a gap < 3.5 m and no known opening are one wall. Accuracy against the 0.5 m grid unchanged (ws/out/acc2.txt).
- Faces stand 8 cm before the edge of the ground, never without a rim of 3 cm.
- Measured (ws/tools/wood20.js, only the ground drawn, 20 cameras, 12 of them see wood): streak pixels 1,168 before, 458 now, of 1.17 million wood pixels. The rest is on the narrow lawn between wood and path in the four pictures looked at (六義園, 清滝, 上野, 井の頭). A first version of the count without hiding trees was worthless (it counted tree crowns).
- Merged with struct-levels and struct-shapes (dd6e391): conflicts in js/surfaces.js (their layers BRICK, STEEL, FORM keep 11-13, mine are now KENCHI 14 ... FRAME 18, painted after theirs, averages measured again) and js/cellbuilder.js (both lists of fields). Boots 渋谷 (phone), 多摩センター, 東京 (phone): 0 errors, 0 warnings; draw calls at most 99, 96, 96.
