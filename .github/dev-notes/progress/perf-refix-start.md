# perf-refix-start: the start, the arrivals and the tile worker give again what 246ce21 gave

Base: 99ce5d6. Rule: the behaviour of 246ce21 wins, the speed-up stays where the two agree. Trees compared: 246ce21, 99ce5d6, this one.
Tools: `.github/dev-tools/perf/arrive.js` (browser: an arrival from inside, with late / failing data), `tiles/timing.cjs`, `open.mjs`, `insight.mjs` (Node).

## Findings: what was changed
- TILE-A1 (roof over a stair beside a lift): js/tileworker.js wayIn(): the way down to the underground wins over a lift.
  Tile 14549/6448: data 246ce21 a28eb1b36f12, 99ce5d6 168ce09362a8, now a28eb1b36f12. Added to the reference tiles (now 32, all the same).
- TILE-A2 (old fault, also in 246ce21): js/tileworker.js load(): a request that was cancelled while only its structure data was missing stops there; it used to empty the data that the next request shares.
- TILE-A3 = START-A2: js/celllink.js _more() tells the second worker that it is one ('spare'); without all of its scripts it fails (and answers nothing), is ended, and its tiles go back to the first worker.
  Also the other way round: a FIRST worker without scripts says 'lame', and there is no second one beside it (all tiles from the map alone, as in 246ce21).
- TILE-A4: js/cellbuilder.js _pumpTiles(): the first worker is told its settings before the second one is asked for.
- START-A5: js/tileworker.js 'load': an early request that has failed is not handed over; one that fails within 2.5 s after it was handed over is made anew (the finding named only the first).
- START-A1: js/plateau.js onCellBuilt: while nobody sees anything, a cell that comes under models that are there is waited for (_cellSoon); update(): the rest after a wait does not hold it up.
- START-A3: js/plateau.js whenSettled(): the rest ends when somebody waits again.
- START-A4: js/ui.js _firm(), startSpot(), _settle(); js/main.js boot(); js/plateau.js whenSettled(…, far): where the place lies more than 80 m from what was waited for, all models as far as the place
  and 50 m more are waited for (from the same point, not around the place: every nearer place that was turned down counts as well), then it is looked for again. Skipped when nothing changed. This second wait only has what the first left of settleMs.
- doubted answer (a): js/ui.js _still(), js/main.js frame(): while a place or a direction is looked for in pieces, no cell and no model comes or goes (G.still). As if in one go.
- START-A6: js/plateau.js _seat(), _sight(), _inSight(), _turnedTo(): on replaced ground every building in the picture (and 20° beside it, and 40 m around, 100 m with shadows) gets its exact seat in the same
  frame; the others follow in slices, or at once when they come into view. No estimate is needed that way.
- START-A7: js/plateau.js _settledAt(): with SEE_R the walls and openings of the tiles within 250 m count as well, for at most 2 s (SEE_MS); more time a frame for them while somebody waits.
- START-A8: js/player.js _pennedSteps(): the memory of open ground is void when any cell or wall comes or goes.

## Proofs in Node
- `timing.cjs` (8 cases of requests that cross or fail): 246ce21 5 wrong (3 x A2, second and first worker without scripts), 99ce5d6 7 wrong, now 0 wrong.
- `open.mjs` (12 open places, then a yard round them): still called open 0 / 12 / 0 (246ce21 / 99ce5d6 / now).
- `insight.mjs`: 200 000 random houses, 22 559 in the picture, 0 of them missed; 36 % are seated at once.
- Tile messages, 246ce21 against now: all 832 cached z14 tiles the same (data and structure). `w.cjs` now compares walls._bank (what bank() has already been asked: a memo) by its answers; before, 6 tiles
  differed in nothing but which questions had been asked. The reference was therefore written anew from 246ce21 (data column unchanged). `chk.sh` refuses to run without the map tiles (it said "same" for any tree then).
- Structure files late / failing once / missing: 4 tiles, all messages as in 246ce21. `queries.mjs` (4 places) same. `meshsame.mjs` (4 places) same. Cell checksums at 11 places same as 99ce5d6. Join test 10,287 of 10,287.

## Proofs in the browser (`arrive.js`)
- START-A1 (`--rebuild 1 --wait 6 --cpu 4`: a cell is built anew just when the wait would end): map houses standing in models within 250 m in the first picture: 渋谷 0 / 46 / 0, 新宿 0 / 119 / 0 (246ce21 / 99ce5d6 / now).
  At 99ce5d6 the 119 stay for more than 3 s. Later on, while far models open, some appear for moments in 246ce21 (up to 21) and now (up to 56) alike; not gone.
- START-A2: `--lame 3` 渋谷: tiles with known === false 99ce5d6 2 of 4, now 0 of 4. `--noworker 1`: 99ce5d6 a second worker with an undefined port and an uncaught error, now none.
- START-A3: NOT SHOWN BY A CHECK. `--trip --unsure 1 --cpu 4` (東京駅 → 渋谷, one run each) runs through, but 99ce5d6 leaves 0 houses there as well. The change follows from reading the code only.
- START-A5: `--mapdown 3000 --slowcell 5000` 東京駅: 99ce5d6 error dialog, now starts by itself (246ce21 not run in the browser here; `timing.cjs` has the case).
- START-A6: `--dem hold --frames 25`: largest |seat - exact seat| of a building in view after ground was replaced: 渋谷 0 / 6.77 m / 0, 奥多摩 0 / 9.94 m / 0. Before the first ground is replaced (elevation known,
  old ground still drawn) 奥多摩 has 0.487 m in all three. Longest seating in one frame: 渋谷 168 / 189 / 208 ms, 奥多摩 85 / 47 / 53 ms.
- START-A4: NOT REPRODUCED. Building files 0-3 s late, 5 cold starts each: 東京駅, 渋谷, 皇居, 新宿御苑 (place 12 and 52 m from the address: the far case is not reached there), 東京ドーム (110 m), 国立競技場 (132 m):
  place and heading the same in every run of every tree, 99ce5d6 included. Models within 50 m of the place not ready when one is put there (the last two, 10 runs): 246ce21 5, 99ce5d6 4, now 3 (1 before the shared limit).
  So the state the search sees is late now and then in 246ce21 as well; no run showed another place. The change is kept because it costs no more than the old limit, not because a fault was seen.
- START-A7 (`--cpu 4 --pics`): nothing within 130 m comes after the first picture in any tree. Nearest that comes later, now against 246ce21: 新宿 302 / 424 m, 渋谷 271 / 225 m, 東京駅 261 / 261 m; 99ce5d6 167 / 240 / 151 m.
  LEFT: at 新宿西口 the facade photos are missing in the first picture now and at 99ce5d6 (there at 2 s), and are there in 246ce21, which opens 2.6 s later. No tree waits for photos (at 渋谷 246ce21 lacks them too).
- START-A1 without the forced rebuild (elevation 7-8 s late, CPU 4x, trips): 0 houses left when the wait ends in every tree, 99ce5d6 included: the fault needs a cell rebuilt just then. One of the 5 cold starts at 新宿御苑 with late
  building files ended at the upper limit with 25 such houses in the first picture (246ce21 0 in 5).
- The four places of A7 and all other normal starts: place and heading at the first step the same as in 246ce21 (東京駅: x -137.72, z -31.91, heading -1.3247 in every run).

## Nothing else moved
- `pix.js` 中, 8 views each, pixels off by more than 2 of 255 against 246ce21: 東京駅 at most 495 (max 14), 渋谷 35, 新宿 797 (max 14; 99ce5d6 1164), no shape. 奥多摩 v0 / v2 12129 / 8806: water ripples; two runs of 246ce21 differ there by 4520 / 3912 too.
- `behave.js` 低 東京駅, 渋谷: camera and ways identical to 246ce21. People in houses at 東京駅 18, 15, 57 (246ce21), 32, 40, 45 (now), 45 (99ce5d6): random, no difference to be seen in so few runs.

## Cost: ms until walkable against 99ce5d6 (中, CPU 4x, 3 alternating pairs, before the merge with the page fixes)
| place | 99ce5d6 | now | pairs |
|---|---|---|---|
| 東京駅 | 9257 | 9924 | +373 -372 +800 |
| 新宿西口 | 11635 | 12328 | +746 +640 +1186 |
| 奥多摩 | 7698 | 7895 | +343 +55 +228 |
Main thread until then: 3623 → 3804, 4315 → 5093, 3190 → 3196 ms. Other jobs ran on the machine meanwhile (load about 2).
