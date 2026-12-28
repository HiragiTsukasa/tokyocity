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
   After a look at the pictures this was widened: walls and openings are waited for within 130 m (`WALLS_R`), and models within 250 m for at most 2 s more (`SEE_R`, `SEE_MS`). With
   80 m only, 新宿西口 began with the map's plain houses across the square, and they turned into the real ones before the eyes of the player.
3. **Main thread, start**: js/step.js `spread` (a generator in pieces of 12 ms; 40 ms while the screen is dark); ui.js `_placeSteps`, `arriveNear` (placePlayerNear stays for tools), `_settle`; traffic.js `resetSteps`;
   main.js: `breath` between the parts of boot(), traffic set up once instead of twice, programs asked for their variables bit by bit (`prepared(G, ms, age)` in js/programs.js);
   props.js 40 ms a frame once the arrival waits for them only.
4. **Loading**: index.html has a hint (modulepreload) for every module of the page, written and checked by `.github/dev-tools/perf/hints.mjs`; js/onward.js (split from js/leads.js): the page
   no longer loads 25 files of the cell builder (68 files / 2610 KB → 44 files / 1798 KB of text on the page; they are loaded by the cell worker only).
5. **Walking**: main.js `G.workT`: map, models, props and far skyline take turns, at most two frames of waiting; plateau.js `_seat`: when the ground is replaced what stands within 40 m follows in
   the same picture, the rest in slices (it was one task of 244 ms at 渋谷); `_refreshCell` in slices; `_shift` passes over stretches of ways that lie elsewhere (`wayBoxes`).
6. Hot loops out of generators (they are never compiled there): `roofTris` (plateau.js), `gapTo`, `lowest`, `topped` (deckcut.js), `_plain` (plateau.js). Same results: 160 000 places, 400 random stations.

A mistake on the way, repaired in 97b016f: the flag `_close` had the name of a function of the class. Whoever adds a field to Plateau: grep the name first.

## Numbers after (harness: iPhone emulation, main thread 4x slowed, each worker a quarter core; published version and this one in the same queue, 28 Dec, 02:28 – 04:23 UTC)

Median [range], n = runs. ms. "main" = main thread until walkable, "task" = longest task until walkable. This version = state of 78c974f (the runs of older states are left out).

| place | | n | walkable | main | task | first cell | last cell | settled |
|---|---|---|---|---|---|---|---|---|
| 東京駅 中 | published | 4 | 9567 [8091–11769] | 2910 [2255–4047] | 304 | 3638 | 9603 | 17947 |
| | new | 4 | 9100 [8952–9208] | 3404 [3360–3436] | 172 | 3350 | 9185 | 11890 |
| 渋谷 中 | published | 3 | 10462 [10165–12151] | 2822 [2784–3677] | 284 | 3226 | 10848 | 24892 |
| | new | 4 | 10625 [10119–11538] | 4391 [4070–4569] | 181 | 3661 | 11102 | 16828 |
| 新宿西口 中 | published | 3 | 9320 [9133–9432] | 2508 [2407–2603] | 299 | 3230 | 9258 | 17962 |
| | new | 3 | 11831 [11343–12058] | 4624 [4254–4801] | 177 | 4183 | 12231 | 13065 |
| 奥多摩 中 | published | 3 | 4614 [4583–4734] | 2196 [2116–2221] | 268 | 2082 | 5575 | 5219 |
| | new | 3 | 7769 [7600–7913] | 3180 [3048–3265] | 128 | 2695 | 7772 | 8454 |
| 東京駅 低 | published | 3 | 8595 [8199–9196] | 2382 [2246–2587] | 263 | 3225 | 8547 | 12379 |
| | new | 3 | 9218 [8845–9328] | 3314 [3136–3455] | 188 | 3423 | 8208 | 9761 |
| 秋葉原 中 | published / new | 1 / 1 | 11774 / 10161 | 3064 / 4176 | 308 / 158 | 8084 / 5036 | 12041 / 10678 | 23832 / 15006 |
| 世田谷 中 | published / new | 1 / 1 | 6451 / 5912 | 1999 / 2729 | 267 / 130 | 3125 / 2678 | 6451 / 5969 | 13609 / 9545 |

秋葉原 and 世田谷: one run each, at different load of the machine; they show no more than that nothing is wrong there.
Main thread until SETTLED (all models up), published → new: 東京駅 11.4 → 8.2 s, 渋谷 14.8 → 12.9, 新宿西口 10.4 → 9.2, 奥多摩 4.8 → 6.2, 東京駅 低 6.2 → 6.5. (Frames are drawn meanwhile, so a shorter
wait also counts fewer frames.)

Walking, 60 s, 中: tasks over 50 ms 渋谷 1 (52 ms) → 1 and 1 (52, 55 ms); 東京駅 0 → 0. Frame time median / p95 16.7 / 16.8 ms everywhere, 0 frames with a cell missing.
One run published and two new at 渋谷, one and one at 東京駅.

### network (cold start, KB)

東京駅 20755 → 21386 (+0.63 MB), 渋谷 30912 → 32198 (+1.29), 新宿西口 12921 → 13715 (+0.79), 奥多摩 4268 → 4808 (+0.54), 秋葉原 29760 → 30560 (+0.80), 世田谷 14230 → 14770 (+0.54).
Everywhere: scripts +361, tables +79, structure files +79 … +365, the second tile worker +19 (it asks for the TileJSON again).
渋谷 loads 461 KB of models more. This is not a fault of the loading: since the structures are there the player starts 11 m farther east (x −5938 instead of −5948), and the building tile
13113:159 is now 426 m away, inside the radius of 435 m. It comes from the place of the start, which was not to be changed.

## Checks

- Checksums of the built cells: the same as 246ce21 (last after 0e20ee1 was merged). Openings of decks: 400 random cases, 0 different.
- Pictures at the moment of the first step and 5 s later, 246ce21 against this: 東京駅, 新宿西口, 日本橋 0.00 – 0.07 % of the pixels differ, all of them in the figure of the player (it breathes);
  渋谷 0.0 / 0.08 % (taken with an earlier state). Place and direction of the arrow at 東京駅 are the same as in 246ce21.
- Trips: travel list (渋谷, 立川, 奥多摩, 日本橋), map (渋谷歩道橋, 立川デッキ, 新宿西口, 世田谷), a ride 銀座 → 表参道, saved place
  restored (all repeated with the final state, 04:30 UTC). With 78c974f: a tap on a footbridge at 渋谷 (stands on the deck, 5.2 m above the street).
- Map host 25 s late: begins when it answers. Structure files late or failing, models failing: begins after 5 – 8 s, nothing hangs.
- Six places on 低 and on 中: no error in the console.

## What is left, and why

- **Walkable: 新宿西口 +2.5 s (+27 %), 奥多摩 +3.2 s (+68 %).** The gate (own cell and its eight neighbours) opens later because the first tile and the nine cells are more work than they were: at 新宿西口 the first
  tile takes 1.95 s of the tile worker and the nine cells 6.7 s of the cell worker, one after the other. At 奥多摩 walkable follows the last cell. The gate was left as it is, as told. To come under
  the bar without touching it: less work in js/cellbuilder.js and what it calls, or a second cell worker (cells ask their neighbours for surfaces and depend on the order they are built in; memory).
- **Main thread until walkable: 渋谷 +56 %, 新宿西口 +84 %, 奥多摩 +45 %, 東京駅 低 +39 %** (東京駅 中 +17 %). It is spread: opening the models under decks and streets and finding their walls (js/plateau.js `_look`,
  `_openStep`, `_shift`, about a quarter in a profile of 新宿西口), more geometry handed to the graphics card, props. Part of it is work the published version did after the first step (see "until SETTLED" above): what stands
  within 250 m is ready at the first picture. With 80 m only it was less (渋谷 3978, one run), and houses change in front of the player at 新宿西口. That is a choice between the bar and "no visible jump"; the task said no jump.
- **Network 渋谷 +1.29 MB**: see above.
- Memory from the same runs (published → new, MB): 東京駅 157.5 → 171.4 (+9 %), 渋谷 201.4 → 225.8 (+12 %), 新宿西口 185.9 → 227.3 (+22 %), 奥多摩 86.5 → 95.2 (+10 %), 東京駅 低 124.2 → 133.0 (+7 %).

After the last merge (726451d, with the page memory work b8b7670), one run each, 中: 東京駅 walkable 9969, main 3624, task 177, 164 MB; 新宿西口 11980, 4521, 200, 211.7 MB (+14 %); no errors.
The checksums of the cells' meshes differ from 246ce21 since that merge, by the order of the triangles only (`meshsame.mjs`, 東京駅 and 渋谷: same lines before and after); the part for the cut low ways is unchanged.
