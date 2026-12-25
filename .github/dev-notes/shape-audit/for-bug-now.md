# Audit: what belongs to bug-now

From the audit of shapes; whole list in /tmp/claude-0/s/543019230490/scratchpad/audit/REPORT.md. The number is the place in the list over all kinds. Class: A = something stands there that does not exist; B = something real is missing; C = real thing in a wrong form; D = technical fault. Coordinates: lat, lon. Structure data: /tmp/claude-0/s/543019230490/scratchpad/st/struct-data/out/.github/dev-notes/structures-data.md

## 25. J27 Straight bright hairlines in dark ground (class D, 6 points)

**Wrong:** Lines one pixel wide, up to 20 m long, bright green or white, visible from 40 m.

**How often:** 江戸川公園, 明治神宮, 砧公園, 芝公園, 御岳 and 清滝. All Tokyo: most woods and hillsides.

**Where:**
- 江戸川公園 35.71265, 139.72314 — /tmp/claude-0/s/543019230490/scratchpad/audit/city/sheets/_line.jpg
- 滝本 35.79608, 139.16125 — /tmp/claude-0/s/543019230490/scratchpad/audit/rail/p/mitake_5.png
- 江戸川公園 (second view) 35.71260, 139.72320 — /tmp/claude-0/s/543019230490/scratchpad/audit/city/deep/bunkyo_r4.png

**Cause:** Ground mesh of js/meshers.js: the light base surface shows between two pieces of the wood surface. Probably edges that do not share their vertices (T-junctions); not proved. Where the pieces meet at a cell border it is the same.

**Data:** None needed.

**In reality:** No line.

**Gone when:** Same camera (sheet _line) at 江戸川公園 and 滝本; then 20 random wood cameras: none.

**Note:** Quick help: colour the base surface like the wood on it.

## 29. J28 Wood ends along a dead straight edge (class D, 4 points)

**Wrong:** Dark wood ground stops like the edge of a sheet, light lawn beside it.

**How often:** 2 places: 新宿御苑 (about 100 m), 代々木公園. All Tokyo: not estimated.

**Where:**
- 新宿御苑 35.68530, 139.71225 — /tmp/claude-0/s/543019230490/scratchpad/audit/city/deep/gyoen_dark.png
- 代々木公園 35.66900, 139.70050 — /tmp/claude-0/s/543019230490/scratchpad/audit/city/deep/yoyogi_out.png
- 新宿御苑 (sheet) 35.68530, 139.71000 — /tmp/claude-0/s/543019230490/scratchpad/audit/city/sheets/gyoen.jpg

**Cause:** Not traced. js/tileworker.js takes `landcover` class wood as polygons; the outline there has only 30 points and ends at the border of the map tile, so either the generalised outline or the neighbouring tile without its part is the reason.

**Data:** Map tile of the neighbour; OSM extract has the finer outline.

**In reality:** Trees and undergrowth end in an irregular line along paths.

**Gone when:** Print the landcover rings of both tiles at 35.6853,139.71225 (city/tools/wood.mjs), then the two cameras.

## 30. J30 Real building ends in the air above a railway cutting (class D, 3 points)

**Wrong:** A shaft of 8 x 9 m stands 4 m above the bank.

**How often:** 日暮里 clearly, 川井 partly; the detector number (120) is an upper bound and mostly not an error. All Tokyo: a few dozen along cuttings (guess).

**Where:**
- 日暮里 35.72868, 139.76936 — /tmp/claude-0/s/543019230490/scratchpad/audit/air/pics/y/y_nip.png
- 川井 35.81328, 139.16307 — /tmp/claude-0/s/543019230490/scratchpad/audit/air/pics/y/y_kawai.png
- 日暮里 (from the street side) 35.72868, 139.76936 — /tmp/claude-0/s/543019230490/scratchpad/audit/join/p_nippori_float.png

**Cause:** Found: js/plateau.js line 895 `_ground()` reads the lattice of the cell (`c.lat.heightAt`), not `world.terrainY`, which also knows the cut beds of the tracks (`c.beds`). At 日暮里 13118:3#261 the skirt was measured on 15.6 to 16.4 m, the drawn bank lies at 10.3 to 15.6 m.

**Data:** None needed.

**In reality:** The shaft stands in the bank, its wall goes down into the ground.

**Gone when:** Use `world.terrainY` for the lowest ground (runLo) and seat again when a bed changes; then camera y_nip: no air under it. Check that street fronts keep their seat.

**Note:** The same reading was corrected by wt-roofs for the rails (`_railsAt`); take care to merge.
