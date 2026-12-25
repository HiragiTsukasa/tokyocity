# terrain-verify — release gate of roadmap items 3-4 (hand-over log)

Scratch: `/tmp/claude-0/s/543019230490/scratchpad/tv/` (tools, out), pictures in `scratchpad/shots/final-b/`.

- [x] A1 (2026-12-25 08:40): branch = 1bf1f7c, all four wt-fix-* branches contained and clean, 0 conflict markers, node --check ok on 35 files.
- [x] A2: ?v=4 -> ?v=5, 85 references in 23 files, 0 left in shipped files, no other version form.
- [x] A3 (08:47): 17 boots (iPhone mid and desktop high at 6 places, iPhone low at 3, data saver at 2): 0 errors, 0 warnings, 0 failed requests; every module, worker and style sheet asked for under one address, ?v=5. Logs `tv/out/tv_*.log`, `gate/out/tv_*.json`, pictures `gate/shots/tv_*.png`.
- [x] A4 (08:52) street bot, stalled streets counted from the raw lists: 丸の内 0, 銀座 0, 西新宿 0, 歌舞伎町 0, 渋谷 2 (allowed 3), 世田谷 0, 八王子 0, 奥多摩 1 (allowed 1); 0 without a way round within 12 m; 0 page errors.
- [ ] A5 critical/major findings: Node part done (Notes), browser part open: slow link (fl/tools/trip.js), start cost (fl/tools/startcost.js), keyboard walks at openings (fm/tools/rw/s_steps.js), map taps on 夢の大橋 / 和田倉橋 (tv/tools/t_yume.js), 永代橋 (fl/tools/bridge_save.js)
- [ ] A6 (gate/tools, `tv/tools/a6.sh`, `a6b.sh`, logs `tv/out/a6_*.log`): controls touch 19/0, keys 23/0; ten buildings rammed 歌舞伎町 12/0, 道玄坂 12/0; list 23/0, map 81/0, ride 24/0, save 24/0 (old format included); failures 1 FAIL to repeat (place name read too early on the loaded machine?); walk with slope, kerb, piers, banks: `tv/tools/t_walk3.js touch|keys`
- [ ] A7 pictures (`tv/tools/pics.js`, `views.js`, into shots/final-b): all 12 places taken and looked at; retake 千鳥ヶ淵 and 聖橋
- [ ] B memory, load numbers, heights and water levels, README
- [ ] README roadmap items 3-4 ☑, verify-b.md, final push

## Notes
- The scratch tools of the gate and of the fixers read the version now (`globalThis.VQ` / `window.VQ`, from index.html of ROOT): Node programs need `NODE_OPTIONS="--require <scratch>/tv/ver.cjs"`; env in `tv/tools/env.sh`.
- A5, Node part (`tv/tools/a5node.sh`, logs `tv/out/n_*.log`), before -> now on b37f250: cross slope > 10/20/30 % 6,852/2,832/1,348 -> 904/324/172 m, humps 1,872 -> 60 m; pavement bends > 0.35 m
  5,592 -> 1,084 m; false pits > 1 m 1,933 -> 392, mounds > 1 m 1,479 -> 607 (> 2 m 250 -> 250); 大坂橋 carriageway 16.9-17.0 m; 職安通り 30.4-30.9 m over 32 m; free height of the six JR spots 3.45-5.68 m;
  piers: 0 in a carriageway, 0 on a track, 0 close a pavement (3 of 469 leave less than 0.5 m); through a bridge after a rebuild 0 of 1,842 / 0 of 1,666.
- A5, more: fences on streets that pass above or below a track 0, walks on streets stopped by a fence 1 of 2,687 (王子); opened models at 16 places: slanted plates 0, drawn walls across a street 0, drawn walls that do not block 63 m;
  invented heights above 20 m: palace 0, 赤坂御用地 0. 新橋: 523 m2 of the closing walls hang low over the TRACKS (not reachable), seen in meas.mjs.
- pics.js: a view with `at` + `street` far from the place before it needs the second look (it finds the street only when its cells are there): the tool waits now until no cell is missing.
