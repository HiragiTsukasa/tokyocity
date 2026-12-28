# perf-tiles: tile worker and what comes before the first cell

Task: less computing in the tile worker (js/tileworker.js and what runs in it), same output. Target: CPU per arrival at most +15 % over v=7.

## Tools (.github/dev-tools/perf/tiles)
- w.cjs <root> <place> [hash|cpu]: the real worker in Node, driven by its messages, from cached map tiles (TILES=directory) and data/struct. MOD=1: CPU per function. STRUCT=late|fail|gone: structure files 4 s late, failing once, never. MAP=ms: map tiles that much later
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

## Second run (2026-12-28, later)
TILES of the tools has to be a folder with ALL map tiles (scratch: ts/tiles, 859 files); a missing one makes other checksums and other times.

New: the worker unpacks the structure data (and makes the search grid of the ways) while the map tile is still on its way (js/structdata.js worker().begin; stops as soon as a
map tile waits to be worked out). Same output: 31 of 31 tiles, also with map tiles 300 ms later than the structure files (MAP=300) and with STRUCT=late|fail|gone; all cells.
Node, CPU from the map tile's arrival to its message (first tile, median of 5): 東京駅 436 -> 394 ms, 渋谷 498 -> 476, 新宿西口 636 -> 584, 奥多摩 255 -> 233.

Tried and dropped, no difference beyond the noise: calling processTile with an empty tile while waiting (compiling costs 8 ms in all, though profiles show 33 at that line);
looking up 60 or 200 of the tile's own ways beforehand; depth() of wallfit without captured numbers; larger young heap.

### Browser: all branches together (中, 4x, --start 1; median and range of 3 runs in turn; before = 5275413, now = with the above; 秋葉原 and 世田谷 one run)
CPU = BOTH tile workers added up (the harness's own wcpu knows only the one that still lives).
| place | first cell v=7 | before | now | now - v=7 | walkable v=7 | now | CPU v=7 | before | now |
|---|---|---|---|---|---|---|---|---|---|
| 東京駅 | 3.32 (3.28-3.39) | 3.58 (3.48-3.63) | 3.53 (3.04-3.58) | +0.21 | 9.2 | 9.5 | 679 (661-686) | 938 (929-947) | 942 (878-986), +39 % |
| 渋谷 | 2.98 (2.93-3.34) | 3.76 (3.59-3.84) | 3.64 (3.48-3.83) | +0.65 | 9.9 | 10.5 | 1202 (1178-1323) | 1816 (1763-1877) | 1770 (1760-1835), +47 % |
| 新宿西口 | 3.48 (3.22-3.53) | 4.29 (4.17-4.39) | 4.30 (4.19-4.33) | +0.82 | 9.6 | 12.2 | 1303 (1197-1344) | 1791 (1752-1804) | 1798 (1775-1816), +38 % |
| 奥多摩 | 2.23 (2.08-2.23) | 2.74 (2.54-3.00) | 2.68 (2.63-2.95) | +0.45 | 4.7 | 7.7 | 123 (113-124) | 230 (215-242) | 216 (211-224), +76 % |
| 秋葉原 | 7.79 | - | 5.03 | -2.8 | 10.8 | 9.8 | 1366 | - | 1743, +28 % |
| 世田谷 | 3.28 | - | 2.89 | -0.4 | 6.6 | 6.4 | 810 | - | 860, +6 % |

- The gain of the early unpacking (0 to 0.12 s) is smaller than the spread of the runs.
- Two workers cost more CPU than one: both begin with cold code. Node, the four tiles of 新宿西口: one process 1693 ms, two 1938 (+15 %, 3 rounds). They work at the same time, so the
  wait is shorter; the sum is what the battery pays. One worker alone stays within +15 % in Node everywhere but at 奥多摩 (above).
- 0 console and page errors at the six places with these very files (js/ of 83cbca7). Structure files late / failing once / never (東京駅): walkable, no error of the game (a 503 is
  reported by the browser itself), late and failing once end with the ground, roads, structures, houses and water of a normal start.

## What is left
- CPU: added up over both workers the target (+15 %) is met only at 世田谷. In one worker (Node) it is missed only at 奥多摩 (+89 %): 10,000 pieces of walls that v=7 does not have.
- First cell not later than v=7 + 0.3 s: kept at 東京駅, 秋葉原, 世田谷; missed at 奥多摩 (+0.45), 渋谷 (+0.65), 新宿西口 (+0.82). At 新宿西口 the first tile alone is about 125 ms of CPU
  above v=7 (four times that = 0.5 s): heights of the ways 110, walls 110, less what became cheaper.
- What would really help is another order of the work, not faster code: only the walls near the player before the first message, the others with a second one. That changes what
  the cell worker is told (cells must not be built without their walls) and saves nothing in sum. Not begun.

## The merged state (931ef2c, with the memory branch), one run per place
0 console and page errors at all six places. First cell / walkable (s) / CPU of both tile workers (ms): 東京駅 3.71 / 9.8 / 957, 新宿西口 4.59 / 13.6 / 1918, 奥多摩 2.78 / 7.6 / 226,
渋谷 3.48 / 10.2 / 1662, 秋葉原 5.23 / 10.4 / 1883, 世田谷 2.90 / 6.4 / 906. Tile messages: 31 of 31 as 246ce21. Cells: as 246ce21 but for the order of the triangles that the memory branch
changed (perf/meshsame.mjs, 4 places). Join test 10,287 of 10,287.

ATTENTION for the release: origin/main (631be4d) already serves ?v=8, the heavy version. The files of this round have the same query with other content: a browser that has kept the
old ones would mix the two. The version has to be raised (?v=9 everywhere) when this round goes to main.

## Third run (2026-12-28, 05:00-05:35): is another ORDER of the work worth it? No.
Idea left open above: send the tile with only the walls around the player, all others with a second message. Looked at before building it:
- Node, first tile, cold code: fitting the walls (standWalls) 76 ms of 548 at 新宿西口, 87 of 204 at 奥多摩, 32 of 364 at 東京駅 (about two thirds of it only because the code is cold: the third
  time over the same walls takes 20-30). Of the walls of the tile 7 % stand within 430 m of the player at 新宿西口, 6 % at 東京駅, 3 % at 渋谷, but 41 % at 奥多摩.
- Upper limit, measured in the browser with a throwaway copy that leaves the fitting out altogether (中, 4x, 4 pairs in turn, medians):
  | | first cell | without fitting | walkable | without fitting |
  |---|---|---|---|---|
  | 新宿西口 | 4.00 s (3.95-4.04) | 3.89 (3.83-4.01) | 11.33 (11.29-11.51) | 11.34 (11.20-11.48) |
  | 奥多摩 | 2.56 (2.53-2.59) | 2.38 (2.33-2.43) | 7.33 (7.14-7.43) | 7.09 (7.01-7.30) |
  So the best that the new order could ever bring is 0.11 / 0.18 s for the first cell and 0.0 / 0.24 s until walkable, and a real one brings only a part of it.
- Its price: a third state of a tile (cells that wait for walls), and js/water.js (_sampled) reads the walls too and keeps what it found for the whole tile. Not built. No game file changed in this run.

Next to v=7 once more (3 pairs in turn): first cell 新宿西口 3.29 (3.08-3.48) -> 4.23 (4.18-4.34), +0.95 s; 奥多摩 2.13 (2.13-2.23) -> 2.63 (2.58-2.70), +0.50 s.
Walkable 新宿西口 9.47 (8.97-9.95) -> 11.95 (11.93-12.04), +2.5 s; 奥多摩 4.60 (4.48-4.82) -> 7.74 (7.65-7.78), +3.1 s. Settled 新宿西口 18.3 -> 13.0, 奥多摩 5.1 -> 8.3.
**The larger part of what is missing until walkable is lost AFTER the first cell** (新宿西口 about 1.5 of 2.5 s, 奥多摩 2.6 of 3.1 s): building the cells, not the tile stage. Whoever goes on should look there.
