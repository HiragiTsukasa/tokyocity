# Gate, function in the browser: joined 7736756 (me = wt/rally-13) against published 0de9849 (ref = rally/ref12)
Scratch rally/gate13/func: drive.sh follows jobs.txt (every command), logs b/<name>.log, ends in b.log. Begun 2026-12-30 20:29:11 UTC
(packs of runs: pack.sh, all.txt = every single command, packs.log = exits)
- (b) controls 19/19 (b/ctl.log).
- (a) 東京駅 mid: ways 98, there 90, sum -9327 in both; camera sum 8942.57 (published 8766.14, camera changed on purpose); errors 0/0.
- (c) 東京駅 me: standing 3 of 432 not shown ("not drawn", all at -34.0,-39.8 yaw -2.75), thin 14, middle 0, corner 2; walking 0 of 480, thin 35, 0, 2.
- (b) travel list 23/23.
- (a) PASS all four pairs: ways 98/90/-9327 (東京駅) and 266/246/-883825 (渋谷) equal me=ref on low and mid; camera in wall 0 (ref 2) / 3 (ref 4); errors 0; mean car speed 渋谷 mid 6.5 -> 5.4, low 6.8 -> 5.34 m/s; cars on a fence 渋谷 low 2 of 14246 samples (ref 0), in a column 1 (ref 0)
- (c) me, not shown standing/432 and walking/480, translucent, middle, corner (b/cam_me_*.log): 恵比寿 0/0, 7/26, 0/0, 0/0 | 有楽町 1/1, 17/36, 1/1, 0/2 | 上野 0/11, 7/17, 0/4, 0/5 | 桜丘 0/0, 8/0, 0/0, 0/0 | スクランブル 1/0, 4/13, 1/0, 2/1 | 祖師ヶ谷 0/0, 7/32, 0/0, 0/0 | 日本橋 0/2, 12/?, 0/1, 6/1. errors 0. Same as the candidate's table.
- (f) walkin.js walk, all 15 rooms/18 doors: 108 of 108 in and 108 back on mid and on low, 0 fail, 0 height/under/solid/wall/street, errors 0 (b/walkin_*_a.log).
- (d) first 7 places: he stands free (rule and drawn, 0.6 m), 0 pop-ups; TOOL STILL TO BE CHECKED AGAINST ITSELF (control run).
- (d) kind of ground at the first 7 arrivals (ground.mjs, node, drawn surface): foot, pavement, pavement, bare, bare, pavement, foot: none on carriageway or tactile.
- (e) walk_ring at スクランブル, 157 m in 120 s (b/walk_ring.log): no jump over 12 cm; feet: at the ground rule on pavement/kerb/bare, 4 cm under the drawn carriageway, 2 cm under drawn squares, 6 cm under the drawn stripes: the SAME 4/2 cm in ref (layers), where he moreover floats 12 cm over 28 of 229 road points: not new. Worst single: +0.15 (kerb).
  people 7899 samples: 35 on the carriageway away from a crossing (0.44 %, 5 persons). Cars: 30 waits, 26 of them 0.6 m before the line; 12 times over the line on red at speed in 120 s (154 lines within the loaded area).
- (e) residential street 35.6446,139.6083: 168 m in 120 s, 0 waypoints missed, 0 jumps, feet -4 cm on the road (layer, as in ref) and 0 beside it, people 1762 samples never off > 6 cm, 7858 samples: 0 on a carriageway of a street with pavement (7715 on streets without one), no line within reach was used, over red 0
- (f) button by a finger 4 times: 15 rooms open / 0 open / 15 / 0 / 15, he does not move, label right; to 新宿 (0 tiles, 0 rooms) and back to 渋谷 and the crossing: 2 tiles, 15 rooms, 15 open; button works again; errors 0. Without the switch: requests with dense: none, G.dense null, 24 programs, errors 0 (b/button_mid.log, nodense.log)
- (d) tool against itself (b/control.log): hiding street and buildings for 2 s is seen as a pop-up of 15 % of the picture; 8 of 8 places 0.3-0.5 m from a thing are told by the rule. So the empty pop-up lists are real. 有楽町 free, 0 pop-ups.
- (e) ring run 2 with people's feet: me 1929 samples within 110 m, 0 over nothing, 15 (one waiting person at -6017.5,2417.1, 13 cm high) off by > 6 cm; ref 30. Over the line on red 22 in 120 s (run 1: 12); 3 of 26 waiting cars beyond the line by 1.5-2.6 m (run 1: 2 of 30).
- (e) cars at スクランブル in node, 240 s, the joined tree's lines used for both (cars2.mjs): over the line on red at speed ref 58, me 18; into the junction (3 m past the line) faster than 3 m/s on red: ref 32 of 158, me 14 of 148; within 60 m of the crossing 8 and 4. So better than published, not zero.
- (d) places_me_2: 9 stations free, 0 pop-ups, except 池袋: rule free, but something DRAWN 0.45 m from him at 60 deg (height 0.4-1.6 m), x -4967.5 z -5397.42. To be traced.
- (d) 池袋 = a street pole (lamp/signal pole, drawn) 0.45 m from him, picture pic/ike.jpg: FAIL "nothing within 0.6 m".
- (d) 銀座: node says he stands on tactile blocks (-281.15,1001.61): to be confirmed by a picture from above. The other 14: foot/pavement/square/bare.
- 下北沢: a black box with an orange top stands on the square in front of him (pic/shimo.jpg): what is it? (look.js)
- (d) spots.mjs DRAWN=1 PART=0/6, 109 stations: 0 arrive on a carriageway, 2 on tactile blocks (菊川, 参宮橋) as 銀座 (b: spots_me.txt)
- (b) map1: 53 pass, 1 FAIL by the suite itself (t_map.js line 135 has /\?v=9$/ fixed; all four files came with v=12). (d) 池袋: a street lamp (P_LAMP), axis 0.53 m from him.
- (d) near.mjs, the same 109 arrivals: 1 with a post nearer than 0.75 m (下井草, utility pole, axis 0.62 m)
- (b) map2 44 pass + the same suite line; ride 24/24. near.mjs on ref: the same 下井草 pole (0.68).
- (b) save 24/24.
- (d) 銀座 confirmed from above (pic/look_me_sheet.jpg): one half of him stands on the yellow blocks at the crossing: FAIL. 下北沢: the box was not there in a second visit: something moving, sunk in the ground? -> sink.js
- 下北沢 pic/shimo0.jpg: a white car drives sunk to its windows through the paved square 1.5 m beside him; 5 s later an orange one. ref? -> sink_ref
- (b) fail1 (boot, travel, play) 24/24. fail4 (maptile, mapgl): 10 pass, then cut off by MY time limit of 233 s inside mapgl ("browser has been closed"): mapgl is run again alone (fail5).
- (e) street ref: feet 3 cm under the drawn road, joined 4 cm (1 cm more; a shoe is about 7 cm); at the crossing 4 cm in both. Published floats 11-12 cm over 26 of 900 samples at the crossing, joined 0. Jumps 0 in all four walks. People: joined never more than 4 cm off in the street.
- 下北沢 sink.js (180 s of traffic, hand clock, settled): 0 of 2490 car samples sunk (me), 0 of 969 (ref). So only right after an arrival? -> sink2.js (three arrivals, live, 9 s each)
- (b) fail2 (plateau) 17/17
- **BLOCKER found by reading, cause of the sunk cars at 下北沢 (pic/shimo0.jpg, shimo5.jpg)**: js/traffic.js line 1335, _bulge(): the helper `at` uses this._bx / this._bz as scratch. These two are the base of the group that everything moving is drawn in (line 934-936, _write line 1964). As soon as a walker asks for the row of a crossing (_row -> _bulge) the base is the crossing's edge while group.position stays the old one: all cars, people and trains are DRAWN shifted by the difference (up to 200 m each way) until the player is > 200 m from that crossing. The records (c.x, c.z) stay right, so every count without pictures passes. Came with 389764f; also in rally-12 362b16f; not in published. To be measured: base.js.
(the pack P21 runs base.js for me and ref under the log names sink2_me.log, sink2_ref.log)
- **MEASURED (base.js, b/sink2_me.log, sink2_ref.log; 90 s of traffic per place, player standing)**: shift between where things are and where they are drawn, metres (x,z): スクランブル from 0.8 s on, up to 132,-19; 東京駅 from 7.8 s, 113,49 .. 127,-4; 下北沢 2.3 s, -88,46; 銀座 65 s, -88,-99; 池袋 1.0 s, -98,-40, 5,-124; 桜丘 5.1 s, up to 74,146. 恵比寿, 祖師ヶ谷大蔵: 0 in 90 s. 6 of 8 places. Published: 0 at both places tried. Pictures pic/base_me_*.jpg.
- (b) fail3 (maplib) 35/35, fail5 (mapgl) 4/4: failing data all pass.
- turn_me / turn_ref: see b/turn_*.log
NOT RUN: cam.js on the published tree at the 8 places (figures of the published version: STAGE-B.md, same tool); walkin.js look and front on low; arrivals on low and on the published tree.
## Verdict: NOT ok. Blocker = traffic.js _bulge uses the base of the moving group as scratch. Lesser: 銀座 arrival on tactile blocks, 池袋 arrival 0.45 m from a lamp, cars over the line on red.
