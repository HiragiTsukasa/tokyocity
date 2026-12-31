# GATE-COST, cost of the joined tree (wt/rally-13 at 116e3dd). Begun 00:25 UTC 12/31
Driver: cost/drive.sh (log cost/cost.log): sanity g13_*, g13d_*, then repeats g12*_r, cost/c_land_*_r<k>.log. Table: cost/tab.py
First look at existing g12 rows: 世田谷 start slower in EVERY reading (ref 7.0-8.1 s, me 8.7-10.2 s); shinjuku about +5 %.
Many g12 readings had load over 2 -> repeats.
g12 without repeats (cost/t0.txt), medians published -> candidate:
- memory js total UP everywhere and steady: +5.6 tokyo, +7.2 shinjuku, +5.2 tokyo low, +4.8 setagaya low, +8 shibuya MB (page +2 to +3, page buffers +1.2 to 1.6, workers +2 to +2.7): over the 3 MB line => "clearly worse" by the brief
- network +83.8 kB, +1 request everywhere (one run 275: chance)
- setagaya start: low 8.08 -> 9.12 s, mid 7.55 -> 9.59 s, no overlap; shinjuku mid 15.99 -> 16.88; tokyo +0.4 s
- walks: draw calls -5 to -7.5, hitches no worse at tokyo/shibuya; setagaya 0/157 -> 605/160 ms
- arrivals low: shibuya 6.80 -> 7.61 s, soshigaya 3.89 -> 4.57, tokyo second task 73 -> 120 ms
driver restarted as cost/drive2.sh (waits only for load < 1.9; skips what is logged)
sanity pairs done (cost/t13.txt): joined costs what the candidate costs: tokyo js total +5.9 MB, shibuya +6.6 MB, network +84.6 kB, +1 request, start +0.43 / +1.08 s; dense: +5.1 MB
repeat starts done: setagaya low 8.08 -> 8.48 (repeat pairs 7.2/8.3 -> 8.3/8.0: first pairs overstated it); shinjuku +0.89 s; tokyo low +0.62; memory +4.8..7.2 confirmed. Now repeat walks/arrivals.
all runs finished 01:29; final table cost/table.txt
## Result (medians; every reading in cost/table.txt; * = load over 2, r = repeat)
- CLEARLY WORSE: memory js+geometry +4.8 to +7.2 MB at start in all 9 comparisons, no overlap (page +1.8..3.0, page buffers +1.0..1.6, workers +2.0..2.7); after 60 s walk +5.7/+6.7/+6.4 MB. Joined tree the same (+6.0 tokyo, +6.7 shibuya), dense=1 +4.9.
- CLEARLY WORSE: start 世田谷 mid (start part of the walk runs, 4 pairs) 7.93 -> 9.48 s; all candidate readings but one over the highest published; low +0.40 s. shinjuku +0.89, tokyo low +0.62, tokyo mid +0.47.
- Network +83.8 kB (joined +84.6), +1 request. Arrivals +0.16..+0.58 s, inside published spread. Hitches in walks: no new one over 100 ms.
- Frame (4x slowed, ms per frame): camera +0.2..0.6, props +0.2..0.5, traffic +0.1..0.3
- Cause of the memory and of the 世田谷 start NOT traced (attr.js in perfab/tools gives a start CPU profile by file).
FINISHED
