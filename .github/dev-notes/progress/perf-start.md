# perf-start: hand-over log (the way to the first step: order, gate, main thread, loading)

Started 2026-12-28 00:43 UTC on 246ce21. Checkout scratchpad/wt/perf-start (branch wt-perf-start). Scratch tools: scratchpad/perffix/perf-start/.

## Timeline of one arrival, before anything was changed (harness settings, 中; seconds)

Tool: `mk.py <checkout> <copy>` makes a copy with time marks, `tl.js` = the harness run.js that also stores them, `tl.py` prints them, `q.sh` runs a list of
lines, each under the lock.

| | published 東京駅 | 246ce21 東京駅 | 246ce21 渋谷 |
|---|---|---|---|
| map tiles of the gate ready | 2.4, 4.1 | 3.1, 6.0 | 3.6, 5.4, 7.6, 9.3 |
| first cell built | 2.4 – 3.7 | 3.1 – 4.6 | 3.6 – 4.8 |
| gate (9 cells) open | 6.9 | 10.3 | 12.0 |
| last cell of the range (16 – 18) | 8.0 | 11.5 | 13.6 (17.1 the 18th) |
| real models "settled" (js/plateau.js whenSettled) | 9.5 | 14.0 | 15.0 |
| props around the place | 9.7 | 14.4 | 15.8 |
| player placed | 9.8 | 14.6 | 16.5 |
| programs, two frames → walkable | 10.2 | 15.2 | 17.1 |

Answers:
- The gate is NOT what the arrival waits for at the end. After it, ui.waitWorld waits for plateau.whenSettled: 2.7 s (published), 3.6 s (new).
  It is meant to wait for the models within 80 m, but _settledAt also asks that NO map cell and NO tile anywhere waits for its walls or its seat; tiles keep
  arriving (up to 435 m away), so in effect it waits for nearly all of them. The last cell falls into the same seconds by chance.
- Order of the cells: the gate's cells come first wherever their map tile is there; others are built only while the tile worker is still busy with the next tile
  (nothing else could be done then). Not a loss.
- The tiles are worked out one after the other by one worker: 1.9 + 2.8 s at 東京駅, 4 × 1.9 s at 渋谷. The downloads take 0.2 s. The cell worker waits for them.
- The models are not even asked for until the last tile has been WORKED OUT (world.groundFirst holds them back while a tile is "pending"): 渋谷 9.5 s, although the
  map data had arrived at 7.6 s and the link was idle.
- After the models: props 0.2 – 0.8 s, placing the player 0.05 – 0.7 s, programs + 2 frames 0.45 – 0.6 s.

## What was changed (in the order of the work)

1. **Tile workers** (js/tileworker.js: end of the file; js/celllink.js `_more`, `ahead`; js/cellbuilder.js `_pumpTiles`, `_spareHere`, `_idler`; js/early.js; js/grid.js `STRUCT`,
   `tilesInit`): the page asks for the first map tile itself before the cell worker is loaded; a tile that is down is reported at once ('here'), so the models' files are asked for as
   soon as the map data is down and not after it has been worked out; while somebody waits for more than one tile a SECOND tile worker is started, and ended when it is idle. The files of
   the tile worker are fetched all at once.
2. **What an arrival waits for of the models** (js/plateau.js `_settledAt`, `_nearWalls`, `_cellSoon`, `_byNear`, `_rest`): the gate itself (own cell and its neighbours, whenReadyAt / _arrived)
   is as it was. whenSettled now really waits for the models within 80 m only (as its comment always said): shown, seated, opened, their walls found, the footprints under all models on
   screen compared. Nearest first; everything else rests from then until the first picture. Farther tiles go on being opened afterwards as they are while one walks.
3. **Main thread, start**: js/step.js `spread` (a generator in pieces of 12 ms); ui.js `_placeSteps`, `arriveNear` (placePlayerNear stays for tools), `_settle`; traffic.js `resetSteps`;
   main.js: `breath` between the parts of boot(), traffic set up once instead of twice, programs asked for their variables bit by bit (`prepared(G, ms, age)` in js/programs.js);
   props.js 16 ms a frame once the arrival waits for them only.
4. **Loading**: index.html has a hint (modulepreload) for every module of the page, written and checked by `.github/dev-tools/perf/hints.mjs`; js/onward.js (split from js/leads.js): the page
   no longer loads 25 files of the cell builder (68 files / 2610 KB → 44 files / 1798 KB of text on the page; they are loaded by the cell worker only).
5. **Walking**: main.js `G.workT`: map, models, props and far skyline take turns, at most two frames of waiting; plateau.js `_seat`: when the ground is replaced what stands within 40 m follows in
   the same picture, the rest in slices (it was one task of 244 ms at 渋谷); `_refreshCell` in slices; `_shift` passes over stretches of ways that lie elsewhere (`wayBoxes`).
6. Hot loops out of generators (they are never compiled there): `roofTris` (plateau.js), `gapTo`, `lowest`, `topped` (deckcut.js), `_plain` (plateau.js). Same results: 160 000 places, 400 random stations.

A mistake on the way, repaired in 97b016f: the flag `_close` had the name of a function of the class. Whoever adds a field to Plateau: grep the name first.

渋谷 loads 13113:159 (450 KB) more than the published version: see below under "network".
