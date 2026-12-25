# terrain-verify — release gate of roadmap items 3-4 (hand-over log)

Scratch: `/tmp/claude-0/s/543019230490/scratchpad/tv/` (tools, out), pictures in `scratchpad/shots/final-b/`.

- [x] A1 (2026-12-25 08:40): branch = 1bf1f7c, all four wt-fix-* branches contained and clean, 0 conflict markers, node --check ok on 35 files.
- [x] A2: ?v=4 -> ?v=5, 85 references in 23 files, 0 left in shipped files, no other version form.
- [x] A3 (08:47): 17 boots (iPhone mid and desktop high at 6 places, iPhone low at 3, data saver at 2): 0 errors, 0 warnings, 0 failed requests; every module, worker and style sheet asked for under one address, ?v=5. Logs `tv/out/tv_*.log`, `gate/out/tv_*.json`, pictures `gate/shots/tv_*.png`.
- [x] A4 (08:52) street bot, stalled streets counted from the raw lists: 丸の内 0, 銀座 0, 西新宿 0, 歌舞伎町 0, 渋谷 2 (allowed 3), 世田谷 0, 八王子 0, 奥多摩 1 (allowed 1); 0 without a way round within 12 m; 0 page errors.
- [x] A5 (09:47) all 18 critical / major findings of review-3-4.md: 18 of 18 ok, four of them with a remark; table in `../verify-b.md`. Browser part: slow link 300 kbit/s 68 s, no dialog, 0 cells on coarse ground (`fl/tools/trip.js tv300 --kbps 300 --to shibuya`);
  map taps on 夢の大橋 / 和田倉橋: feet 7.6-9.6 m / 2.8 m, lowest while running over the edges 7.3 / 2.6 m (`tv/tools/t_yume.js`); 永代橋 out of the water after 1.5 s of walking; walks through openings at 宮下公園, 渋谷, 有楽町: 0 walls crossed (`fm/tools/rw`).
- [x] A6 (09:47): controls touch 19/0, keys 23/0; ten buildings rammed 歌舞伎町 12/0, 道玄坂 12/0; list 23/0, map 81/0, ride 24/0, save 24/0 (old format included); walk with slope, kerb, 2 rows of piers, 3 banks by touch all pass, keys the same (banks queued);
  elevation host down 渋谷 (refused) / 奥多摩 (500): walkable after 11 / 12 s, all 16 cells final 36 / 46 s after the host is back, 0 errors; failures 88 PASS + 1 false alarm (place name read in the very frame of the start; `_acc = 1` in js/ui.js writes it with the first frame; test now waits 0.4 s);
  licences and 出典 ok (`fl/tools/credits.js`).
- [x] A7 (09:47) 21 pictures in shots/final-b, all looked at. One defect found there and FIXED (js/plateau.js `_shift`, js/world.js `waterAt`): a real model whose walls stand in the water was seated on the ground of the bank, which the lattice carries on across the river.
  The working platform beside 聖橋 (tile 13101:407, building 0) stood 10.6 m too high, as a tower above the bridge; 16 more models at お台場, 勝どき, 品川浦, 天王洲, 中目黒 were 0.4 to 2.4 m off. Points of the outline in the water now count as fitting and the foundation wall goes down to the water:
  moved by more than 0.3 m at 8 river places 17 of 46 → 1 of 46 (`tv/tools/wetseat.js`; the one left, 中目黒, 0.46 m, has its dry side at a levelled street). Pictures retaken.
- [ ] B: memory 31 PASS / 0 FAIL (`tv/out/b_mem.log`: 東京駅 41.5 -> 41.1 MB after the second round, 10 map cycles 41.2 -> 41.7 MB, 1 WebGL context, 3 workers), load numbers of 30 boots done (table: `python3 tv/tools/load_table.py`; 0 errors, warnings, failed requests), heights / waters done (Notes);
  open: README numbers (lanes 3 and 4, crossings `xp_tv_*.log`), quiet machine: `fl/tools/startcost.js`, `fl/prof/costs8.sh`
- [ ] README roadmap items 3-4 ☑, verify-b.md, final push

## Notes
- The scratch tools of the gate and of the fixers read the version now (`globalThis.VQ` / `window.VQ`, from index.html of ROOT): Node programs need `NODE_OPTIONS="--require <scratch>/tv/ver.cjs"`; env in `tv/tools/env.sh`.
- A5, Node part (`tv/tools/a5node.sh`, logs `tv/out/n_*.log`), before -> now on b37f250: cross slope > 10/20/30 % 6,852/2,832/1,348 -> 904/324/172 m, humps 1,872 -> 60 m; pavement bends > 0.35 m
  5,592 -> 1,084 m; false pits > 1 m 1,933 -> 392, mounds > 1 m 1,479 -> 607 (> 2 m 250 -> 250); 大坂橋 carriageway 16.9-17.0 m; 職安通り 30.4-30.9 m over 32 m; free height of the six JR spots 3.45-5.68 m;
  piers: 0 in a carriageway, 0 on a track, 0 close a pavement (3 of 469 leave less than 0.5 m); through a bridge after a rebuild 0 of 1,842 / 0 of 1,666.
- A5, more: fences on streets that pass above or below a track 0, walks on streets stopped by a fence 1 of 2,687 (王子); opened models at 16 places: slanted plates 0, drawn walls across a street 0, drawn walls that do not block 63 m;
  invented heights above 20 m: palace 0, 赤坂御用地 0. 新橋: 523 m2 of the closing walls hang low over the TRACKS (not reachable), seen in meas.mjs.
- pics.js: a view with `at` + `street` far from the place before it needs the second look (it finds the street only when its cells are there): the tool waits now until no cell is missing.
- Heights at 50 known points (`rf/tools/pts.mjs`): game minus 1 m laser median 0.00 m, 80 % within -0.33 / +0.20, largest 1.27 m (椿山荘前). 14 street profiles (`prof.mjs`): median difference 0.04 m or less, steepest 30 m within 1.1 % of the data except below bridges.
- Water levels at 31 waters (`rf/tools/wl.mjs`, `fl/tools/levels.mjs`): README values hold, 多摩湖 is now 97.3 (data 97.4; README said 98.6), 奥多摩湖 520.9. Decks above the water: 聖橋 16.7 m (README said 14), 日本橋 4.5 m, 国道411 at 奥多摩 29-34 m.
- 奥多摩駅: ground within 8 m of a track against the data: median 0.14 m, 90 % below 0.51, largest 2.2 m (README still said 2.7 m at the station's point, that is gone).
- 御茶ノ水 #3 (terrain-buildings.md section 7, open): 2,000 rams on 1,883 wall lines there, 0 drawn walls crossed, 0 inside a model.
- Lanes: `tv/tools/lane1.sh` (banks, memory), `lane2.sh` (slow link, load), `lane3.sh` (pictures, start after failure, README numbers), `lane4.sh` (seats), `xp.sh` (crossings); each writes `tv/out/lane*.log`.

11:36 UTC. Two more defects found with the README's crossing test and fixed (js/streets.js `_above` and `RING`, js/world.js `_bedOf`): streets fell into the cutting at the mouth of a tunnel (目黒通り at 大鳥神社前 3.8 m,
鍛冶橋通り 4.8 m, 方南町 3.6 m) and behind the end of a flyover (環八通り 4.2 m). Everything that depends on the ground was repeated on the final code: street bot at all eight areas, slopes, waves, borders of cells,
crossings of ways, generated buildings, 12 boots. Numbers in ../verify-b.md. Scratch programs: tv/tools/{dips2,miss,lev,along,who,grid,xtrace}.mjs, menu.js, fin_boots.sh, lane_end.sh.
README roadmap items 3 and 4 set to done. Remaining for the coordinator: publish.

