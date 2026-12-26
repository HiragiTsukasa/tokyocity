# struct-walls: retaining walls, level lots, the ground beside them

Hand-over log (roadmap 5). Checkout `/tmp/claude-0/s/543019230490/scratchpad/wt/struct-walls` (branch wt-struct-walls, never pushed under that name). Started 2026-12-26 02:43 UTC on 044b96f.

## Log
- 03:40 UTC DECISIONS. (A) `js/wallfit.js` (tile worker): walls that lie up to 2.5 m inside the drawn footprint of a street are moved to its edge, deeper pieces are cut out; pure per map tile. Ten places: about 1.2 km of 42 km of walls lay inside before, 60 m after. (B) `js/cellwalls.js` (cell worker): field of walldata.js + marks; the block division gets the 7.75 m squares with walls as smallest blocks that are never divided; Streets does not reach through a wall (`_behind`), raw ground = `TWWallGround.level`. (C) `js/wallsquares.js` (both threads): the triangles of those squares hang on the Lattice (`wz wn wf wc wt`); heightAt, normalAt, rangeUnder, drape, footLine, drapePolygon, emitGround use them. (J27) drape(): pieces get the corners of finer neighbours on their edges (`seamed`), the T-junctions were what let the light base through.
- Tools (scratch ws/tools): h.mjs (Node harness, `NOWALLS=1` = without walls), acc.mjs (surface against the 0.5 m grid, borders), streets.mjs (walls inside of footprints).

## 03:30 UTC (26 Dec): wall faces
- `js/wallfaces.js` (faces, copings, what stands on top, hanging plants) + `js/walltextures.js` (five ground layers: KENCHI, OYA, RUBBLE, BLOCK, FRAME; averages in `GROUND_AVG`). Written into the elevated mesh of the cell (no new draw call); strips are simplified by 5 cm (`plain`). Pictures: `node pics.js denen1,… ` with `views.json` in ws/tools.
- hash2 of meshwriter.js returns a 32-bit integer, not 0 … 1.
- Next: collision, buildings, open points.
