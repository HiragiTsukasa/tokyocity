# perf-cells: less computing and less memory in the cell worker, same output

Started 2026-12-28 00:40 UTC. Checkout: scratchpad/wt/perf-cells (branch wt-perf-cells). Tools: scratchpad/perffix/perf-cells
(at the end also in .github/dev-tools/perf/): cells.mjs (cpu / sum / prof / mem), chk.sh (checksums against 246ce21), ab.sh (CPU of
74a3aff, 246ce21 and this tree in turn), alloc.mjs (bytes allocated per function), agg.py and files.py (profiles).

## Rules
- Same output, bit for bit: 189 cells at eleven places against the reference of 246ce21. Visiting order and tie-breaks stay.
- A hot loop inside a generator that runs once per cell stays in the slowest tier of the engine: such loops go into plain functions.

## Done
- 01:06 js/opening.js maskSteps: loops as plain functions, only the rows that are touched are gone through (about 22 -> 5 ms a cell).
- 01:06 js/terrain.js remembers the last latitude; js/walldata.js nearest / cross / _near / terrace as loops instead of closures, the
  pieces of a pixel square are looked up once; js/cellwalls.js + js/wallground.js: a wall found once is not searched again.
