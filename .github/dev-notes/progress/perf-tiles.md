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

## Browser (harness, 中, 4x, --start 1; median and range; now = 57e336b alone; v=7 = all runs of this night, also those of the other workers; the others alternate in pairs)
| place | tile worker CPU v=7 | 246ce21 | now | first cell v=7 | 246ce21 | now | all branches together (1 run) |
|---|---|---|---|---|---|---|---|
| 東京駅 | 729 (672-850) | 1168 (1042-1175) | 881 (763-1028), +21 % | 3.62 s | 4.49 | 4.11 (3.78-4.84) | 3.75 |
| 渋谷 | 1400 (1233-1573) | 2105 (1953-2456) | 1342 (1328-1384), -4 % | 3.57 | 4.79 | 3.86 (3.83-4.19) | 3.78 |
| 新宿西口 | 1412 (1322-1648) | 1878 (1833-2007) | 1544 (1465-1582), +9 % | 3.85 | 5.49 | 5.00 (4.78-5.66) | 4.76 |
| 奥多摩 | 142 (118-157) | 278 (264-313) | 217 (206-254), +53 % | 2.50 | 3.46 | 3.20 (2.98-3.48) | 3.24 |

Three pairs per place (東京駅: four runs of now), v=7: 12, 6, 4 and 3 runs. No console or page error in any run, nor in the runs of all branches together at the six places
(秋葉原 first cell 5.9 s, 世田谷 2.8 s).

## What is left
- CPU: 東京駅 is within +15 % in Node (+11 %) but not in the median of the four browser runs (+21 %). 奥多摩 is above it in both: the walls.
- First cell not later than v=7 + 0.3 s: with all branches together kept at 東京駅 (+0.13) and 渋谷 (+0.21), not at 新宿西口 (+0.9) and 奥多摩 (+0.7); one run each.
  At 新宿西口 the first tile takes 620-660 ms in Node against 477: the heights of the ways 120-130, the walls about 80, less what became cheaper. Four times that is most of the delay.
- An idea not tried: work out the walls of the first tile in the second worker while the first one does the streets. It needs the fitted streets, so it is no simple cut.
