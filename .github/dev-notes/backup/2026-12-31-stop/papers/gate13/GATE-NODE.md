# Node checks of the gate, tree wt/rally-13 at 7736756 (started Wed Dec 30 20:29:39 UTC 2026)
Script node/run.sh (steps leave .ok; restart it to go on); log node/run.log
- parse: all 98 files in js/ parse. Of 1,269 script files incl. tools 3 do not (gates/fm_tools/new_core.js, new_cut.js, gates/rf_tools/pick.js): code fragments, byte for byte the same in ref12, not part of the game.
- hints.mjs ok 42 v=12; vercheck PASS. tree clean at 7736756.
- dense: test-make 23/23, stub ok 8 buildings, test-units 10 groups, (dense.txt)
- cam.mjs nine places (ten spots lists): SUM identical to join12/b, 4,032 views, not shown 12, mid 9, near 16, translucent 86; every line same, only ms 0.318 vs 0.224 (shared machine)
- boom.mjs (aspect 0.46 and 2): identical to join12/b (own eyes 2, turns 106, jumps 170, trembling 0). underfoot.mjs 11 places: identical file.
- things.mjs DRAWN=1: 22 stored places (tl.txt NR%5==3): every line identical to join12/b; 8 new places (tl_new.txt: Toyosu, Odaiba, Tennozu, Kamata, Kichijoji, Tachikawa, Hachioji, Kita-Senju) identical to rally-12. node cmpth.mjs, pl.mjs
- insp.mjs 16 tiles 64 cells: 10 stored tiles identical to join12/b/insp64 ; ALL carr_over_pave 0, carr_carr 7.22 m2, stripes_off 0, tactile_road 0, sharp 7 of 315, slits 0 of 334, err 0. 6 new tiles against rally-12: cmpin.mjs
- things: new place Odaiba 35.6270,139.7768: 16 of 151 bollards stand on the stone edge of a lawn, stone 6-9 cm over their foot; 2 signal posts on tactile blocks there; candidate the same (not from the join)
- insp: the 6 new tiles identical to rally-12.
- wires.mjs 13 cases: 0 faults; 12 cases identical to join12/b, sakura 772 steps = a fresh run of rally-12 (join13/n/sk_12_1). 
- sweep.mjs 6 tiles x 3 orders (384 cells each): within this tree: streets, ground, height, mask the same in all orders; houses 129/134, raised ways 2/3, water 1/2 cells differ (claimed kind, on 768: 312/320, 13/17, 4/12, height 1). BUT 72 of 192 stored cells differ from join12/b (tiles 14549/6452, 14550/6453; 14538/6445 same). No code or data of the cell build differs from 362b16f, so probably which neighbour tiles were built before in the process: being checked (steps swref, swq1, swref12 -> cmpsw.py)
- seat.mjs 20 tiles (1,280 cells), published ref12 / this: houses open 7 pieces 6.9 m both; footways 209/1,710.1 -> 216/1,738.1 (+28.0 m, all in tile 14553/6452); stairs 103/93.1 -> 105/95.9 (same tile); roads 165/1,294.0 -> 122/1,191.7; other 2,164.5 -> 2,157.8; motorway, rail, lifts, all "adrift" same. 19 of 20... rows equal the stored candidate for all stored tiles but 14549/6452 (tile order again). cmpseat.py
- sweep, solved: a fresh run of rally-12 on the same 6 tiles equals the joined tree in all 384 cells (sw_c12_nine). With the tile list begun as the stored one (14549/6453 first) the joined tree equals the stored file in all 192 cells (sw_me13q_nine). The published tree shows the same effect of the tile order (70 of 128 cells differ in height; joined 72 of 128). Not new, size in metres not measured, tool or game not separated.
- cam/boom on ref12: not shown 676, own eyes 67, turns 116, jumps 164 (= the hand-over's published figures); joined 12, 2, 106, 170.
- tree clean at the end, HEAD 7736756. FINISHED: all pass; for the record Odaiba bollards (16) on lawn edging, 2 signal posts on blocks, 4 poles on kerbs, all the candidate's own.
Wed Dec 30 21:00:02 UTC 2026
