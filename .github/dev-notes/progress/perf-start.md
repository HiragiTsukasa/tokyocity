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
