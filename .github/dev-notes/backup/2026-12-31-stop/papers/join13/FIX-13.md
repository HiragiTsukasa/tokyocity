# Repairs of the joined tree (started 22:36 from 7736756)
- BLOCKER done, commit e879cbf: js/traffic.js _bulge has local variables; _bx/_bz are written by update() only now (grep). Proof in the browser: fix/base_me.log (base.js, eight places): 8 of 8 places shift 0,0 for 90 s, 0 errors (before: 6 of 8 shifted up to 146 m). Node, walkers.mjs (new count "shifted"), スクランブル 4 min: rally-12 7192 of 7200 frames, now 0, every other count identical (wk_new, wk_old). 東京駅, 銀座, 下北沢 2 min: 0 (wk_more).
- Arrival (gate d; 8f1f60b): js/ui.js new _aside(), called in _placeSteps: only where a post stands within 0.75 m or on the blocks at a crossing, at most 4 m, same height, off the carriageway, free 0.6 m. Node, 109 stations (fix/aside109.txt): 4 moved by 0.4-0.8 m, post < 0.75 m 1 -> 0; blocks 3 -> 1 (青山一丁目: stays, to look: guide line along the pavement?). fix/two.txt: 池袋 post 0.53 -> 0.82 m, 銀座 off the blocks by 1.2 m. 
- Arrival, second set of 109 stations (fix/aside_p1.txt): 5 moved (0.4 m, one 2.4 m), post nearer than 0.75 m 3 -> 0, on blocks 1 -> 0, none onto a carriageway. The four that "STAY" with cross:true stand on the pavement beside the blocks. Search at most 4 ms.
- parse 98/98; hints.mjs ok 42 v=12; vercheck PASS (v=12).
- R13-1 LEFT: the reviewer asks for nothing in this release, published does the same; a second job works on the camera now.
- Cars over the line on red LEFT: joined 18, published 58 in 240 s at スクランブル (gate), so better than published; the job rally-r2-cars works on it.
- The first browser run (b/places.log) showed nobody moved: every station place carries low:true and my rule left those alone. Corrected in the next commit (also: roof more than 2.5 m over the new place). Node tests repeated with low:true: the same 9 of 218 move.
- Final tree 116e3dd: parse 98/98, hints ok, vercheck PASS v=12. t_ctl mobile 19/19, t_list mobile 23/23 (both on the final code).
- Size: js/ui.js +2,470 bytes (+724 gzip), js/traffic.js -60 (-16).
- FILES CHANGED: js/traffic.js (_bulge), js/ui.js (_aside, one call in _placeSteps), .github/dev-tools/perf/walkers.mjs (count "shifted").
- t_map mobile (road, building, rail, station, landmark, water): 53 pass, 1 fail = the suite's own line 135 (it has v=9 fixed in it; all four files came with v=12), as at the gate.
- places.js on the final code (fix/b/places2.log, pic/s3.jpg): 池袋, 銀座, 参宮橋, 下井草, 下高井戸, 南砂町, 荒川車庫前, スクランブル: 8 of 8 free within 0.6 m by picture depth and by rule (池袋 0.45 m, 下井草 0.47 m before), no pop-ups, errors 0. Seen: 銀座 stands beside the blocks; 下高井戸 stands on the narrow tip of the pavement near the kerb, off the blocks. スクランブル same place as before.
- NOT RUN after the repairs: save, ride, failing data, cam.js, walkin.js with ?dense=1, behave.js, start time and hitches; boot suite.
FINISHED 23:16
