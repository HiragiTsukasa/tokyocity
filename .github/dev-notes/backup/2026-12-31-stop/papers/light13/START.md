# START (light13) begun Thu Dec 31 01:38:31 UTC 2026
## Notes
Tools in rally/light13/start/: d1.sh (pairs+attr, log runs.log), cells.mjs + ab.sh (node, CPU of cell building), cmp.py (two profiles by function), attr.js (saves worker profiles too with SAVE)
Node, unslowed CPU ms, medians of 5 alternating (01:40-01:55):
- cell worker, all cells of a start: setagaya 1010 -> 1094 (+8 %, 16 cells), shinjuku 2725 -> 2969 (+9 %, 17 cells)   [bash ab.sh 5 "setagaya shinjuku" rally/ref12 wt/rally-13]
- tile worker (w.cjs, TILES=perffix/refix/all): setagaya 938 -> 1018 (+8 %, 2 tiles), shinjuku 1698 -> 1887 (+11 %, 4 tiles)
Reading of the code: ui.waitWorld -> props.whenSettled now also waits (_due) until the small things (smallThings, _dress) of all cells within NEXT m are placed AND drawn: new page work inside the wait.
Driver from 01:53: blk.sh = four starts in one turn of the queue; run.js/marks.js = the harness run with marks of the start (row.marks)
### First block of real starts (02:00-02:02, load 6-7; show.py l13s_r,l13s_j setagaya/mid) — THE CAUSE
setagaya mid, slowed 4x, ms: published 8809/8621 walkable, main 4183/4110; joined 8578/10047, main 4636/5337.
Timeline: 9 cells there 5500/5447 -> 5495/5760; models settled 7561/7664 -> 6605/7599; **props settled after that +212/+251 -> +1319/+1516 ms**.
props._small (js/props.js smallThings + _dress: garden walls, hedges, bicycles, benches...) = 802/982 ms of main thread, ALL inside the wait, 0 in the published. The rest of the page equal; resetSteps 60 -> 75/134.
node bench: ROOT=<tree> OUT=out node small.mjs setagaya [prof|hash]  (small things in game order: ms per cell, checksums). First cell 240 ms, second 11.5, draw 18, two farther cells 157 + 98 (contended machine). Hot: smallThings body and flood test (shut/fill), world.isBlocked 100 of 357 ms, linear searches over all houses (nearestWall, atDoor, facesDoor, bldNear).
Waited for = cells within 20 m + drawing; cells farther (<115 m) are made during the wait for the models and take main thread from them.
Plan 1: same results from faster code (grid of houses, plain functions for floods, cheap test first).
### TABLE OF CAUSES (02:12; attr of 02:08-02:10, unslowed; marks slowed 4x)
| cause | where | page main (4x) 世田谷 / 新宿 | workers (CPU, unslowed) 世田谷 / 新宿 | what removes it |
|---|---|---|---|---|
| garden walls, hedges, bicycles... worked out on the page while he waits | js/props.js smallThings, _small, with js/world.js isBlocked | +800..980 ms (whole of the rise at 世田谷) / see marks | - | faster code, same answers; order |
| streets as one plan | js/streetplan.js layStreets (cell worker) | - | +84 (all 16 cells) / +244 (17 cells) in node; 151 / 458 in the browser profile | faster code |
| junctions, corners, crossings, wall fit | js/tileworker.js | - | +80 / +150..190 per start | faster code |
| walkers, signals at the start | js/traffic.js resetSteps etc. | +15..75 ms | - | small |
| text of the scripts (importScripts of the tile worker, streetplan.js) | load | small | +0..140 (one run) | cannot be cut |
R1 commit: blockedIn + houses by squares: setagaya all lots 171 -> 117 ms node, near cell 79 -> 58; checksums of 9 places same (small.mjs ... hash, base_hash.txt)
