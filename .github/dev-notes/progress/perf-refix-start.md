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
  and 50 m more are waited for (from the same point, not around the place: every nearer place that was turned down counts as well), then it is looked for again. Skipped when nothing changed.
- doubted answer (a): js/ui.js _still(), js/main.js frame(): while a place or a direction is looked for in pieces, no cell and no model comes or goes (G.still). As if in one go.
- START-A6: js/plateau.js _seat(), _sight(), _inSight(), _turnedTo(): on replaced ground every building in the picture (and 20° beside it, and 40 m around, 100 m with shadows) gets its exact seat in the same
  frame; the others follow in slices, or at once when they come into view. No estimate is needed that way.
- START-A7: js/plateau.js _settledAt(): with SEE_R the walls and openings of the tiles within 250 m count as well, for at most 2 s (SEE_MS); more time a frame for them while somebody waits.
- START-A8: js/player.js _pennedSteps(): the memory of open ground is void when any cell or wall comes or goes.

## Proofs in Node
- `timing.cjs` (8 cases of requests that cross or fail): 246ce21 5 wrong (3 x A2, second and first worker without scripts), 99ce5d6 7 wrong, now 0 wrong.
- `open.mjs` (12 open places, then a yard round them): still called open 0 / 12 / 0 (246ce21 / 99ce5d6 / now).
- `insight.mjs`: 200 000 random houses, 22 559 in the picture, 0 of them missed; 36 % are seated at once.
