# struct-fix-other: loading, cost, people, credits, texts (fix round)
Checkout `wt/struct-fix-other`, branch wt-struct-fix-other, from 1dd8440 (2026-12-27 14:40 UTC). Scratch `/tmp/claude-0/s/543019230490/scratchpad/fo` (base = 1dd8440, old = published main 74a3aff, tools = copy of rperf/tools).
struct-fix-levels is still at work (run 3) and will push once more: merge it before the end, then raise ?v=7 to ?v=8 everywhere.
## Log
- 14:55 js/structdata.js: requests end only after 20 s without a byte, `within` waits as long as the file arrives (at most 15 s), `drop` stops a request nobody wants. js/tileworker.js: grid instead of n x n in guessHeights. js/skyline.js: asks again after 30 s.
- 15:10 `join/test.mjs` has cases for slow, dead and unwanted requests (10,287 of 10,287). Tile worker: grid in guessHeights, both sides of a street in one pass (`reach2`), js/skirts.js scans rows outside its generator; checksums of 9 tiles and 4 places of cells
  equal to 1dd8440 (`fo/tools/sums.mjs`). Best of 4 to 6 on a quiet machine, ms, old / before / now: Tokyo 307/423/433, Shibuya 362/594/433, Koenji 488/2141/566, Nakameguro 429/981/506, Setagaya 411/730/466.
- 15:12 js/meshers.js lets go of the painted texture sets once they are on the graphics card (22 + 7 MB). Credits and texts in index.html and README done.
- Two other agents (levels, stations) work at the same time, load 20: browser runs take several times as long. People on decks: `fo/tools/rw/traf2.js` (names what is drawn under each case) → `fo/out/tr2.log`.
- 15:15 Trip Tokyo -> Shinjuku at 400 kbit/s (fo/out/slow1.log): data/struct/14_14549_6451.bin (124,723 bytes) arrives whole, no request cut off, the tile is built with its data at the first try (before: cut off after 22 s in 2 of 2 runs).
- 15:20 People (js/traffic.js): `_void` (the way is said to be in the air, but no deck carries it: stairs of the map that were not built), `_sunk` with `wades()` of js/plateau.js (the lid of a real model 0.35 to 1.8 m above a deck), the opening of a stair
  under a way on the ground, 0.35 m from the edge of a deck (railing). Nobody starts there, whoever comes there turns.
