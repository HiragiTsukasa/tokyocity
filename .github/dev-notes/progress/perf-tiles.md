# perf-tiles: tile worker and what comes before the first cell

Task: less computing in the tile worker (js/tileworker.js and what runs in it), same output. Target: CPU per arrival at most +15 % over v=7.

## Tools (.github/dev-tools/perf/tiles)
- w.cjs <root> <place> [hash|cpu]: the real worker in Node, driven by its messages, from cached map tiles (TILES=directory) and data/struct. MOD=1: CPU per function. STRUCT=late|fail|gone: structure files 4 s late, failing once, never
- cpu.sh n root…: CPU at the six places, alternating, a fresh process per run; chk.sh / allhash.sh: checksums of all tile messages at 11 places (31 tiles) against reference-246ce21.txt
- pf.py, lines.py: CPU profile by function / by line
The checksum leaves out levels.grid.now and .mark: counters of the search, without meaning for the reader.

## CPU of the tile worker in Node (ms of its thread, median of 3 alternating runs, range)
| place | v=7 | 246ce21 | now | now against v=7 |
|---|---|---|---|---|
| 東京駅 | 852 (825-867) | +75 % | 947 (938-967) | +11 % |
| 渋谷 | 1641 (1626-1655) | +50 % | 1667 (1638-1696) | +2 % |
| 新宿西口 | 1704 (1652-1780) | +41 % | 1709 (1621-1732) | 0 % |
| 秋葉原 | 1843 (1837-1886) | +43 % | 1741 (1705-1846) | -6 % |
| 世田谷 | 1009 (998-1091) | +31 % | 936 (919-965) | -7 % |
| 奥多摩 | 143 (138-144) | +124 % | 264 (258-267) | +85 % |

The column 246ce21 comes from an earlier series against v=7 on the same machine (東京駅 831 -> 1452, 奥多摩 152 -> 341).
奥多摩 stays above the target. v=7 has nothing there but one nearly empty map tile. The difference of 120 ms is work v=7 does not do:
the tile has about 10,000 pieces of measured walls. Unpacking them 11 ms, fitting them to the streets 49, joining and fronts 16, heads of bridges 10, openings 14,
the ways' heights about 20, handing over 10-20. It is once per arrival, and there is no second tile to wait for.

## What was slow
- A tile runs once per arrival in a fresh worker: COLD code. The search for ways (matchAll) needs 140 ms the first time and 20 ms warm. Layout, small functions and few deoptimisations count more than the algorithm.
- Road records had 28 different layouts per tile (7 in v=7): every loop over roads became slow. Now one constructor (Road).
- Lists of numbers per square of a grid were arrays in Maps: now one typed linked list (Squares).
- Work for walls and decks was asked of ALL roads: now only of those that can matter (boxes first).
- structlevels: an object per place and candidate: now typed work space, objects only for the parts that are the answer.
- Taking pieces out of walls copied all of them number by number up to four times: now in runs.
Quirk kept on purpose: free-standing small structures are only looked at in squares that hold another wall (the corridors depend on it).

## Questions of the task
- Is anything unpacked or computed twice in an arrival? No (counted: every part of every tile once, one index, one search per tile).
- Copies between threads: none, all arrays are handed over. Only `course` and parts nobody read are copied (a few hundred bytes).
- The scripts of the worker: importScripts loads its 7 files one AFTER the other (measured 280-370 ms at 40 ms round trip). js/celllink.js (perf-start) now asks for all of them at once.
- Another layout of data/struct: not worth it. Unpacking all four parts takes about 15 ms per arrival at 東京駅 (of 950) and at 奥多摩 (of 260); an index in the file would save at most the 8 ms of the squares and would make the download larger. The files stay as they are.

## Timeline of the tile stage (harness, 中, 4x, one run each with time marks; ms since the page opened; before the second tile worker of perf-start)
| | 東京駅 | 渋谷 |
|---|---|---|
| structure files of the first tiles asked for / here (ms of the worker's own clock) | 624 / 707 | 537 / 620 |
| first map tile asked for / here (same clock) | 680 / 913 | 597 / 795 |
| first tile worked out | 1428 - 3029 | 1156 - 2893 |
| second tile | 3071 - 4888 | 2952 - 4355 |
| third and fourth | - | 4582 - 5854, 5867 - 6832 |
| first cell built | 3075 - 4512 | 2959 - 4153 |
| gate open | 9637 | 10243 |
- A structure file never holds up the first cell: it is asked for before its map tile and is here 90-200 ms earlier.
- One worker did the tiles one after the other. perf-start's second worker (js/celllink.js, tiles2) now takes every other one.
- The first cell waits for the FIRST tile only, and that one is all cold code. Node, first tile of 東京駅: v=7 320-330 ms, 246ce21 630-700, now 455-510. The rest over v=7 is the
  heights of the ways (about 140 ms, thereof matchAll 110-115) and the walls (40), less what became cheaper. Tried and dropped: compiling everything beforehand (slower),
  warming up with another tile (saves 50 ms, costs 280).

## Structure files late, failing once, never there
- Node (STRUCT=late|fail|gone, 東京駅 and 奥多摩): the same messages as 246ce21, the late second one included.
- Browser (東京駅, 中; 9 s late / 503 once / 503 always): walkable each time, no error of the game (the browser itself reports the 503). In the first two cases ground,
  roads, structures, houses and water end with exactly the numbers of vertices of a normal start; in the third the city stands there as the map alone gives it.
