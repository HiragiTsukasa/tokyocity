# Review of roadmap items 3-4 (one independent round, 2026-12-25, commit 0973e26)

Four reviewers: fidelity, walk, perf, robust. 37 findings: 1 critical, 17 major, 19 minor. Who fixes what: `workflows/terrain-b4.js` (AREAS).
Pictures and programs named below are in the scratch folder of the session, not in the repo.

## [critical] Railway fences stand on the streets below JR bridges and close main roads (new since the previous stage)
(review:walk)

Passability bot, real buildings on, same bot as the baseline, stalled streets baseline -> now: 丸の内 0->0, 銀座 0->0, 西新宿 0->4, 歌舞伎町 0->7, 渋谷 3->9, 世田谷 0->0, 八王子 0->2 (both かえで通り, false alarms: passable with real steps), 奥多摩 1->1. The water stage's own logs (scratchpad/gate/out/pass_tbw9_*.log, 24 Dec) already show 4/7/9/2, although terrain-water.md line 123 says '7 areas, 14 PASS'. Of the 6 extra stalls at 渋谷, 旧大山街道 and 2x 明治通り (139.70267,35.65915) are passable with real steps.
Main cause: fence pieces at street height while the track is 4-6 m above (x,z: street y / track y):
- 靖国通り 新宿大ガード (-6068.8,-1394.4), (-6065.7,-1377.7), (-6064.1,-1369.0): 31.2 / 37.3
- 目白通り 飯田橋, both carriageways (-1943.9,-2309.8), (-1951.5,-2305.6) and both pavements (-1936.9,-2313.9), (-1956.8,-2302.5): 4.6 / 9.6. In the pictures it is closed from abutment to abutment (not walked).
- 職安通り (-6054.4,-1876.8), (-6079.1,-1861.1), (-6087.4,-1867.2); 大久保通り (-6377.1,-2278); 白山通り 水道橋 (-1061.6,-2299.3); 三崎神社通り (-1175.8,-2291.1); 神宮通り 渋谷 (-5924.4,1966.2); 宮下公園 street (-5937,2124.5); 明治通り 王子 (-2699.2,-7967.9): 6.1 / 10.9
Real keyboard: at 大ガード 7 side-step attempts in 44 s fail at (-6065.5,-1373.7), only the south pavement passes. Also stuck at (-6086.7,-1874.3), (-5937.4,2121.8), (-5925.2,1969.2), (-1060.0,-2299.3); these four passed after side steps.
Code: js/beds.js:703 `if (y !== y) y = lat.heightAt(x, z);` puts the fence on the terrain (= the street) when neither deck nor bed gives a height. way() in line 704 is only asked when `top` is set. js/world.js:1619-1629 closes these gaps because the crossing is 'apart'.
Pictures in /tmp/claude-0/s/543019230490/scratchpad/rw/shots/: cross_iida_0.png, cross_iida_1.png, cross_shokuan_0.png, s_ogado-l_2_stuck.png, pass_nishishinjuku_3.png, s3_miyashita_1_stuck.png, a_sotobori_1_stuck.png, c_asukayama_0_camlow.png

**Suggestion:** In fenceOn (js/beds.js), where neither deck nor bed gives a height and the track is in the air there (L.air / S.air, or the crossing is 'apart'), interrupt the fence or stand it at the height of its own track line instead of dropping it to the ground, and ask way() in that case too. Make t_pass.js FAIL when an area has more stalled streets than the baseline, then repeat the 8 areas. fenceCross() in /tmp/claude-0/s/543019230490/scratchpad/rw/tools/page.js lists every fence standing across a street; survey.js there runs it over 48 places (written, not run yet).

## [major] Two real bridges mapped as paved areas (夢の大橋, 和田倉橋) sink under water: the player walks and lands in the water. Regression against the published version, happens in normal play
(review:robust)

CAUSE: js/world.js:1446-1463 (_openWater) decides per CELL how a paved area over water is built. More than 80 % over water: a level plate at bank height. 5-80 %: ar.over, drawn and walked at the height of the elevation data, which dips below the water surface.

夢の大橋 (青海-有明, 35.6286,139.7845; 17,575 m², 10,660 m² of it over water) is cut into three cells. The middle one is a plate at y 1.34. Both outer ones run down to -0.50 / -0.59 with the water at 0.00 (about 4,460 m² under water). The map also has a 3 m footway deck above it at 8-10 m.
- Browser, fast travel to a point on the bridge: x 1620 z 5801 feet -0.43; x 1520 z 5878 feet -0.49; x 1600 z 5815 feet -0.45. The player stands in the water.
- Same trips in an export of origin/main: he stands dry on the bridge, or on the bank.
- Pictures: /tmp/claude-0/s/543019230490/scratchpad/rr/shots/sheet_yume_old_new.jpg (left two published, right two new), and yume_above_s.png, yume_above_e.png, yume_sw_1.png in the same folder.

和田倉橋 (皇居外苑, 35.6835,139.7620; 720 m², 319 over water, water level 1.73): with the keys only, feet go from 2.64 to -0.25, so only the hair shows above the water: rr/shots/wada2_under.png, rr/shots/wada_south_1.png.

JUMPS: the edge of such a surface stops nobody (js/world.js:2246), and the next step puts the player on the nearest real shore (js/world.js:2261). Simulated walkers (the game's own classes in Node): 夢の大橋 4 jumps of 14-20 m and 2 falls of 1.7 m (80 walkers x 60 s); 和田倉橋 9 jumps of 8-21 m (120 x 60 s).

README lines 11 and 114 say that one walks over the bridges and cannot get into the water.

SCOPE: I searched the 464 cached map tiles (rr/out/areas_all.txt). Inside Tokyo only these two were found going under water. Not mentioned in the dev notes.

**Suggestion:** Decide once for the whole area, not per cell.

Tried in a scratch copy (/tmp/claude-0/s/543019230490/scratchpad/rr/fixver): in js/world.js:1456 add `|| (wet > all * 0.05 && ar.lx === ar.lx)` to the plate condition. Result: 0 jumps and 0 falls at both bridges, and 夢の大橋 is drawn whole from bank to bank with railings (rr/shots/yumefix_above_s.png).

Still needed for a real fix:
1. Limit it by the share over water of the WHOLE area: 夢の大橋 61 %, 和田倉橋 44 %. The square around the pond at 妙正寺公園 (35.71725,139.61804) has 18 % and must stay on the ground. The map's own `bridge` polygon exists at 夢の大橋 but not at 和田倉橋, so it is not enough alone.
2. Keep drawing the paving on the land part; in the trial it disappears under the lawn (rr/shots/yumefix_from_ne.png).

## [major] Player falls through a bridge into the river when the ground is rebuilt on better elevation data (after an outage or elevation data more than 7 s late)
(review:robust)

CAUSE: js/main.js:129-132 calls player.reseat() after a rebuild. js/player.js:280 seats him with floorY(x, z, OLD height of the feet), and a deck carries only if it lies at most 0.65 m above the feet (STEP_UP). The rebuilt deck lies several metres higher than the one on the stand-in ground, so he ends below it.

BROWSER: saved game on 永代橋 (35.67640,139.78760), elevation host down at boot, back 4 s after the start. y goes from 0 on the bridge to -0.35 on the water in mid-river; the deck is now at 3.85 above him and the shore 77 m away. On the next steps he is moved 77 m to the bank. Pictures: /tmp/claude-0/s/543019230490/scratchpad/rr/shots/bs_eitai_before.png, bs_eitai_after.png, bs_eitai_walked.png. 両国橋: he ends on the bank at 1.84 under the deck at 5.23 (reseat_ryogoku.png).

SIMULATION over places on bridges, built on the coarse stand-in and then on final data: tile 14554/6451 (隅田川) 496 of 1,301 end below the deck, 431 of them in the water; tile 14552/6450 (御茶ノ水) 191 of 545.

LIMITS: not a permanent trap, because the self-rescue works. In the normal loading order there were 0 falls at 5,148 places on 6 tiles, so it needs an outage or very late data.

**Suggestion:** Before world.update() note whether a deck carries the player. After the swap, seat somebody who stood on a deck with no other deck above him with floorY(x, z) WITHOUT a height (the highest deck), and somebody who stood on the ground on the new terrainY.

I tested this rule in the simulation (rr/tools/bridgefall_fix.mjs, rr/out/bridgefall_fix.txt): 0 falls at all 3,516 places, and nobody under a bridge is lifted onto it (42 places). None of these places had a second deck above; where one exists, keep the rank counted from the top.

## [major] Release condition: the branch uses the same ?v=4 as the published version, and the server lets browsers keep the js files for 7 days
(review:robust)

origin/main and this branch both use ?v=4 on every module, worker and style sheet. The public server sends cache-control: max-age=604800 for the js files. Whoever visited in the last week would get the new index.html with old cached modules, that is a mix of two versions.

Inside the branch the query is consistent (see checked_ok). The bump is already planned as release step 1 in .github/dev-notes/workflows/terrain-b.js and terrain-b3.js, but it is not done at HEAD 0973e26.

**Suggestion:** Raise it to ?v=5 in every import, Worker URL, importScripts, injected tag and in index.html in one step before the merge, then check with a grep that no ?v=4 is left. data/landmarks.json, data/rail.json, data/wards.json and lib/three.module.min.js carry no query but are identical to origin/main, so they need none.

## [major] Main streets break into craters and 3–4 m teeth where a ramp or underpass runs beside or between the carriageways
(review:fidelity)

Digging out underpasses is roadmap item 5. This is about the surface street until then, and it is worse than the note in terrain-dependents.md:107, which only lists tilt above underpass ramps. README does not mention it.
Pictures: /tmp/claude-0/s/543019230490/scratchpad/rf/shots/nakameguro_yamate_wave.png (山手通り 中目黒, 35.64236,139.70107: the player stands in a crater, the zebra crossing and pavements hang on its wall, and the road ends at a mound). /tmp/claude-0/s/543019230490/scratchpad/rf/shots/tamacenter_wave.png (多摩モノレール通り, 35.62939,139.42345: pavement, tactile strip and lane lines run as sawteeth on 45–60 degree slopes).
Measured on 13 z14 tiles, about 400 km of trunk to tertiary streets, one station every 4 m: cross slope over 10 % on 6,850 m (1.7 %), over 20 % on 2,830 m, over 30 % on 1,350 m. Humps or dips over 0.8 m within 24 m that the elevation data does not have: 1,870 m.
Worst places: 多摩モノレール通り 35.62941,139.42333 87 %; 青梅街道 at 奥多摩湖 35.79342,139.05878 66 %; 山手通り 中目黒 35.64235,139.70108 60 %; 代々木 35.67955,139.69439 57 %; 山手通り 35.67392,139.68766 54 %; 昭和通り 35.68981,139.77559 51 %; 目白通り 35.70800,139.74206 48 %.
It also happens at ramps of map layer 0: at 35.67392,139.68766 an expressway ramp in an open cutting at 17.4 m pulls the carriageway beside it from 24.9 m down to 19.0 m. Tiles without ramps have only 0–44 m of such street.
Related code: js/world.js:60 (BED_FLAT 8, BED_BLEND 8).

**Suggestion:** Keep every carriageway level out to its own edge. Where the neighbouring way lies more than 0.5 m lower, put a vertical wall there, as js/beds.js already does for tracks. Until item 5: leave ways with layer < 0 and motorway/trunk ramps out of the road beds (fill the cutting) where a street with a pavement lies in their blending zone, and name the limit in README.

## [major] Sawtooth ground along scarps that run north-east to south-west (moat banks, 上野の山, 国会/山王)
(review:fidelity)

terrain-ground.md section 5 says details narrower than a block are 'smoothed'. In fact false mounds and pits appear that the data does not have. Cause: every block is split along the same NW–SE diagonal, with nodes 7.75 m apart (header of js/lattice.js).
1) 牛込濠 bank near 飯田橋: crest, railway fence and foot run in a zigzag. Foot of the bank from (-2147,-2038) to (-2238,-1907): laser flat (rms 0.02 m), game rms 0.40 m with a swing of 2.12 m within 11 m. The same nodes with the other diagonal give 0.08 m and 0.47 m. Pictures: /tmp/claude-0/s/543019230490/scratchpad/rf/shots/kagurazaka_ushigome_moat.png, /tmp/claude-0/s/543019230490/scratchpad/rf/shots/ichigaya_shinmitsuke.png.
2) 上野, 中央通り below the 西郷像, 35.7117,139.7744: grass and paving pyramids 3–4 m high stand on the pavement (game 8.9 m where the data has 5.8 m). Pictures: /tmp/claude-0/s/543019230490/scratchpad/rf/shots/ueno2_spikes_player.png, /tmp/claude-0/s/543019230490/scratchpad/rf/shots/ueno2_spikes_oblique.png.
3) 山王/国会 scarp 35.67462,139.74304: the game goes 28.0, 15.5, 19.2, 9.8 m where the data falls smoothly.
How often: 394,188 stations beside streets in 7 tiles, false mounds over 1 m at 0.44 % and over 2 m at 291 stations, false pits over 1 m at 0.47 %.

**Suggestion:** Store one bit per block for the diagonal that fits the elevation pixels better, and use it in lattice.heightAt, the quadtree test and js/drape.js. In my test this removes most of the regular teeth on banks but only 12 % of the mounds beside streets. For those, snap nodes to the scarp or put a wall where a scarp meets a pavement (上野 中央通り first).

## [major] Moat-side pavement of 外堀通り (市ヶ谷 to 飯田橋) goes up and down 1–2 m every 11 m or so
(review:fidelity)

Pictures: /tmp/claude-0/s/543019230490/scratchpad/rf/shots/ichi2_pave_side.png (row of teeth along the whole pavement edge, seen from the moat), /tmp/claude-0/s/543019230490/scratchpad/rf/shots/ichi2_pave_walk.png and /tmp/claude-0/s/543019230490/scratchpad/rf/shots/ichigaya_sotobori_dori.png (what the walker sees).
At 35.69624,139.73935, from (-2483,-1721), 6 m from the centre line, the pavement height runs 8.5, 9.7, 9.6, 8.2, 9.9, 8.5, 8.9, 10.1, 7.9, 10.2, 8.1, 10.3 m. The carriageway beside it is smooth at 9.7–10.7 m and the data is 7.8–8.2 m.
In ten tiles with 502 km of pavement, 4,740 m bend more than 0.35 m within 12 m where the data does not, and 2,506 m bend more than 0.6 m. The 市ヶ谷 tile has 662 m of 42.2 km, up to 2.15 m. Other places: 山手通り 35.65269,139.68945 2.58 m; 多摩センター 35.63384,139.42130 2.57 m; 赤坂見附 35.67539,139.73171 1.58 m; 35.68925,139.75061 1.42 m over 228 m.
Likely cause: beside water the level strip is only 4.5 m wide (js/world.js:65 SHOULDER, used at line 1318), which is less than the 3 m pavement plus one lattice diagonal, so the pavement hangs between level and sloping nodes.

**Suggestion:** Make the level strip as wide as the pavement plus one lattice diagonal (3 m + 8 to 11 m) wherever the shore leaves room. Where it does not, end the level strip at the outer edge of the pavement with a cut and a wall.

## [major] Station and mall models opened for a street or track leave huge slanted plates hanging down to the ground
(review:fidelity)

Of about 22 partly opened models at six stops, 12 have slanted plates, 10,804 m2 in total (each model counted once).
多摩センター駅 35.624944,139.424544 2,638 m2 and 35.625054,139.424479 2,573 m2 (one plate alone 1,390 m2); 高尾山口駅 35.632488,139.269902 1,234 m2; 飯田橋駅 35.700387,139.743879 1,178 m2 and 35.701441,139.744839 599 m2; デックス東京ビーチ 35.629331,139.775896 533 m2; 35.6971,139.742144 511 m2; 35.625621,139.775187 412 m2; 奥多摩駅 35.809515,139.096737 384 m2.
Pictures: /tmp/claude-0/s/543019230490/scratchpad/rf/shots/tama2_plate_c.png (player between two black slanted planes in 多摩センター駅), /tmp/claude-0/s/543019230490/scratchpad/rf/shots/odaiba2_plate_b.png (デックス), /tmp/claude-0/s/543019230490/scratchpad/rf/shots/ocha3_kawa_n.png and /tmp/claude-0/s/543019230490/scratchpad/rf/shots/ocha3_from_ochabashi.png (御茶ノ水駅: dark upside-down pyramids down to the tracks), /tmp/claude-0/s/543019230490/scratchpad/rf/shots/koto_levee_top.png (東大島駅).
Cause: _raise in js/plateau.js:1600–1628 lifts only the corners that lie over the opening, so every triangle between a lifted and an unlifted corner becomes a slanted sheet. The notes mention only the hole in the roof of 御茶ノ水駅. README says low parts are lifted, not that plates hang into the way.

**Suggestion:** Cut the triangles at the border of the opening, as _cutWalls (js/plateau.js:1667) already does for models of kind 4, lift only the part inside, and close the cut edges with a vertical face. Test first with 多摩センター駅, 飯田橋駅, 御茶ノ水駅 and デックス.

## [major] Invented tower blocks stand inside the Imperial Palace and 赤坂御用地, in the 二重橋 view among others
(review:fidelity)

Counted in the running page within 330 m of 35.6815,139.7520: 145 generated buildings, only 3 real models, and 28 guessed heights over 20 m.
宮内庁庁舎 35.683739,139.75399 (5,224 m2) is drawn 59 m high; 伏見櫓 35.679101,139.75238 43 m; 坂下門 35.68278,139.75563 36 m; 35.68257,139.755251 46 m; 35.680587,139.752927 46 m. From my own knowledge, not from a data set: 宮内庁庁舎 has three storeys, 伏見櫓 is a two-storey turret and 坂下門 is a gate.
赤坂御用地 (35.6790,139.7265): 218 real models, but 9 guessed ones over 20 m remain, for example 39 m at 35.677703,139.727031.
Pictures: /tmp/claude-0/s/543019230490/scratchpad/rf/shots/kokyo3_kunaicho.png, /tmp/claude-0/s/543019230490/scratchpad/rf/shots/kokyo2_nijubashi_view.png, /tmp/claude-0/s/543019230490/scratchpad/rf/shots/kokyo2_sakashitamon.png, /tmp/claude-0/s/543019230490/scratchpad/rf/shots/akasaka_ob.png.
Cause: estimateHeight (js/tileworker.js:759) scales by the median height of the whole z14 tile, so 丸の内's towers set the height for the palace.

**Suggestion:** Take the context from buildings within about 150 m instead of the whole tile. Limit buildings of unknown height inside palace, park, temple, shrine and forest land to 1–2 storeys. Add a small table of published heights for the well-known palace buildings. First check whether OpenStreetMap has height or building:levels for these outlines; I did not check that.

## [major] False hump of about 4 m on 山手通り below 大坂橋 (国道246)
(review:fidelity)

35.65251,139.68953, world (-7022,3183). Within about 40 m the carriageway rises from 16.7 to 20.9 m and falls to 17.4 m, the second carriageway reaches 19.2 m and the pavement 24.5 m. The laser data is flat there at 16.7–17.4 m. 玉川通り crosses as a bridge (map layer 2), so the street below should stay level.
Measured on the height lattice that is drawn; I did not photograph it. The cause (road beds of the ways that end at the bridge lifting the street below) is my inference, not proven.

**Suggestion:** Do not let the bed of a way that ends at a bridge or ramp raise nodes that lie under a street passing below it; give the lower street priority inside its own width plus pavement. Take a picture at this spot first to confirm.

## [major] On a slow link (300 kbit/s) every elevation download is cut off after 15 s and starts again from zero: a trip takes twice as long, ends on coarse ground and shows untrue error dialogs
(review:perf)

Trip 東京駅 → 渋谷 (35.6595, 139.7005), iPhone emulation, mid, real buildings on, data saver on, CPU unthrottled, simulated 300 kbit/s link, one run each. Previous stage (8a3aff3): 78.9 s, no dialog. Now (0973e26): 168.4 s, with the dialog 「地図データの取得に失敗しました / timeout」 at 76 s and again at 153 s, although data was arriving the whole time (my test pressed 再試行 each time).
Carried before arrival: map 1.38 MB, elevation 3.45 MB of which 2.53 MB was thrown away (0.84 MB is needed), real buildings 1.29 MB. 38 fallback builds and 21 rebuilds for 17 cells; all 17 cells stood at quality 2 on arrival, not 3.
Cause: in js/terrainworker.js:62-76 the timer of fetchOnce() covers the whole body, and js/terrain.js:71 allows 15 s with 4 tiles at once, each with several layers. Every stream then gets only 3-4 kB/s, too slow for a 65 kB tile.
Counter-check in a scratch copy with only this limit taken out: 104.2 s, 1 dialog, 0 fallback builds, 0 rebuilds, 0.84 MB elevation, nothing thrown away. At 500 kbit/s and faster no elevation request was cut off.
Logs: /tmp/claude-0/s/543019230490/scratchpad/rp/out/s300_cur.txt, s300_fix.txt, s300_base.txt.

**Suggestion:** Give up only when nothing arrives any more: read the body with getReader() and restart the timer at every chunk, as js/plateauworker.js:92-117 already does. In addition, load 2 instead of 4 elevation tiles at once while the measured rate is low. The remaining dialog needs the fix of the 75 s finding below.

## [major] Starting the game costs about 2.6 times the main-thread work of the previous stage; on a slow phone the wait doubles
(review:perf)

東京駅, iPhone emulation, mid, real buildings on, saver on. CPU time of the main thread for the whole start (trace, thread clock): 1.73 s before, 4.5 s now.
With a CPU about 4 times slower (2x throttle on a machine shared about 2:1) and a fast link, the game was playable after 55.9 and 55.8 s; previous stage 25.6 and 26.3 s. Trip to 渋谷 on that CPU at 1.5 Mbit/s: 69.9 s of black screen against 34.6 s (one run each).
The absolute times are too pessimistic, because the software GPU made a frame last 120-350 ms. The ratio is what counts.
CPU profile of the start, script time 3.4 → 8.0 s: js/plateau.js 0.47 → 1.26 s, js/tracks.js 0 → 0.77, garbage collection 0.15 → 0.55, js/world.js 0.10 → 0.49; new are js/water.js 0.38, js/terrain.js 0.35, js/beds.js 0.26.
Logs: /tmp/claude-0/s/543019230490/scratchpad/rp/out/trace_tokyo.txt, trace_tokyo_base.txt, prof_tokyo.txt, prof_tokyo_base.txt, slowtravel.txt, slowdialog.txt, slowtravel_base.txt, slowtravel_base_1.txt.

**Suggestion:** First remove the repeated examination of real buildings (see that finding; about 1 s wall time at 東京駅). Then let the arrival wait for fewer cells on slow devices: it now waits for 12-15 of the 16-17 cells (js/world.js:95, view radius minus GATE_SLACK). A smaller radius when the first cell took long to build would let the outer cells follow while the player already stands there. Raising the build budget did not help: 30 ms instead of 8 ms per frame, both without drawing the scene behind the black screen, gave a mean arrival of 10.1 s against 9.7 s.

## [major] Real buildings are drawn right across opened streets: the player walks through a facade and vanishes (渋谷駅前, 有楽町, 新橋, 秋葉原)
(review:walk)

Scan of 89 km of streets around 8 stations (±380 m each, scratchpad/rw/out/cv.log): at 14 places the street's centre line passes a DRAWN wall 1.2 m above the road while nothing blocks. 渋谷: 神宮通り (-6020.8,2534), (-6018.3,2558.5), (-6030.6,2585.1), (-6037.9,2475.7), (-6053.4,2502.4); 明治通り (-5823,2474.4), (-5829.1,2488.1); 玉川通り (-5873.1,2609.4); minor (-6199.7,2524.7), (-5765,2432.9). 有楽町 (-283.2,625.8). 新橋 (-724,1699.2). 秋葉原 (629.3,-1877.5), (633.8,-1899.6).
Walked with real keys and normal rendering at three of them. 渋谷駅前: walls crossed at (-6017.7,2561.5) and near (-6020.5,2534), avatar hidden by a wall 2.7 m from the camera. 有楽町: crossed at (-287.7,628.6), avatar hidden for about 4 m. 明治通り: wall crossed at (-5823.0,2474.4). The boom stays 5.4 m, the wall fills the picture, and from the front the street looks like a dead end.
Cause checked at two places: _raise (js/plateau.js:1600-1626) for partly opened models (t.cv = 3) lifts only VERTICES on or beside open cells. The wall over 明治通り is one quad 52.5 m long from (-5855,2489.8) to (-5807.7,2467) with its lower corners 1.65 m below the street and no corner near an open cell, so nothing is lifted. At 有楽町 only one lower corner is lifted, which gives a slanted wall. The collision is switched off there by openNear.
Pictures in /tmp/claude-0/s/543019230490/scratchpad/rw/shots/: shibu_0_0.png, shibu_0_4.png, shibu_1_2.png, yura_0_4.png, yura_1_1.png (overview sheet_sb.jpg, sheet_y1.jpg)

**Suggestion:** Cut the walls of cv 3 models along the opened stretch as _cutWalls already does for cv 4, or insert vertices at the borders of the opening before lifting. Use 'no drawn wall 1.2 m above a street centre line' as a test: /tmp/claude-0/s/543019230490/scratchpad/rw/tools/s_cv.js.

## [major] Beside openings in real buildings, solid walls do not stop the player: he walks into the building and the camera stays outside
(review:walk)

宮下公園, walking the street's centre line with real keys, reproduced in two separate runs (scratchpad/rw/out/miya.log, route_s3.log): the player passes the facade at (-5928.47,2123.4), y 15.8, then goes on inside via (-5925.8,2123.9), (-5920.3,2124.9), (-5917.6,2125.4), hidden behind walls 1.5-4.4 m from the camera while the boom stays 5.4 m. Starting 3.6 m further right, the passage is fine. A wall was also crossed at (-5814.6,2470.3) beside 渋谷ヒカリエ in one run; two later starts nearby did not repeat it.
Count in the 渋谷 area (rw/out/scan_miya.log): 224 m of wall line at 34 places do not block although the solid building is right behind, e.g. (-6169.6,2550) 28 m, (-5914.7,2500.2) 24 m, (-6187,2557.3) 20 m, (-5915.6,2573.5) 16 m; another 846 m are real mouths.
Code: openNear (js/plateau.js:721-725, OPEN_PAD 0.8 at line 76) is true near any open cell, and js/world.js:285 and :322 then skip ALL wall lines at that spot. The camera probe uses the same isBlocked.
Pictures: /tmp/claude-0/s/543019230490/scratchpad/rw/shots/miya_0_3.png, miya_0_5.png, sheet_miya.jpg

**Suggestion:** Decide per wall line, not per place: skip a line only if the cells 0.6 m to both sides of it are open or empty, and keep blocking where one side is solid. Give the camera probe the same rule so the boom shortens at the walls of opened models.

## [major] Camera leaps up to 7 m, into or above the railway bridge, when the player's back is at an abutment
(review:walk)

Real-key walk at 宮下公園: at (-5936.8,2116.5) the camera goes from y 17.64 to 24.54 in ONE frame (boom 5.4 -> 0.6 m, _lift 0 -> 7.53) while the player stands at 14.95. The same 6.9 m leap appeared at the same spot in two runs (scratchpad/rw/out/route_s3.log).
Systematic check within ±260 m of 宮下公園 (rw/out/scan_miya.log): of 47 tested spots with a ground wall higher than 1.8 m at the back, 37 lift the camera 1.5-3.6 m with a boom of about 0.6 m. Worst: (-5943.18,2131.35) yaw 1.571, camera y 20.52 over feet y 14.86; (-5926.68,1975.35) yaw 2.356, camera 21.71 over 16.16. The avatar is invisible and the picture shows only close-up deck and wall surfaces: /tmp/claude-0/s/543019230490/scratchpad/rw/shots/scmiya_lift_0.png, scmiya_lift_1.png.
Code: js/camera.js:142-152. When no boom length keeps the lift under LIFT_MAX (2.2 m) the search ends at 0.6 m, but the full lift is then applied without a cap, and the deck overhead is not checked after lifting. Only the 渋谷 area was scanned.

**Suggestion:** Treat a ground step higher than LIFT_MAX behind the player as a wall in _limit so the boom ends in front of it. Cap _lift at LIFT_MAX and go to first person instead of lifting further. After lifting, keep the camera below roofY - ROOF_CLEAR.

## [major] Expressway piers are not solid, and one stands in the middle of a pavement: the player walks straight through and disappears
(review:walk)

浅草通り, east end of 吾妻橋, (2941.0,-3158.9): a pier of the elevated expressway stands on the pavement with the yellow tactile paving running into it. With real keys the player walks through it and is hidden for about 4 m (scratchpad/rw/out/route_b.log). Same on 玉川通り at 渋谷 at (-5912.5,2618.2) and (-5899.1,2614.1), each hidden for about 4-5 m, reproduced in two runs (route_s2.log, route_s3.log).
Code: pier() in js/meshers.js:2051 only draws; no barrier is registered. By its comment the placement rule keeps carriageways and tracks free; pavements are not mentioned.
Pictures: /tmp/claude-0/s/543019230490/scratchpad/rw/shots/b_azuma_1_wall.png, b_azuma_2_hidden.png, s2_tamagawadori_1_wall.png

**Suggestion:** Hand the column rectangles from the mesher to the collision (barriers or setWalls) so the player and the camera respect them. When placing a column, keep a walkable strip of about 1.5 m of pavement free, or move the column to the kerb line.

## [major] JR bridge at chest height across 玉川通り (国道246) at 渋谷
(review:walk)

(-5873.7,2609.6): street y 12.10, underside of the slab 12.70, top 13.47, so only 0.6 m of room (scratchpad/rw/out/layers_shibuya.log). The avatar walks with his torso in the slab: /tmp/claude-0/s/543019230490/scratchpad/rw/shots/pass_shibuya_3.png. He gets stuck at (-5878.7,2607.3) for about 10 s (all side steps failed) and jumps -0.58 / +0.56 m at (-5888.5,2610.9) / (-5887.7,2610.6); reproduced in two runs (route_s2.log, route_s3.log). This spot is not in the known list, which has (-6010,2638) and (-5985,2666).
Other low spots found by calculation only (track height minus street height): minor (719.7,-3073.7) 0.6 m, minor (-5765.1,2432.6) 1.5 m, tertiary (1172.5,5503.7) 1.9 m, 明治通り (-5837.3,2466.4) 2.1 m, 中央通り 上野 (692.7,-3369.6) 2.1 m.

**Suggestion:** Apply a minimum clearance under railway bridges here too (lower the street or raise the deck until at least 3.5 m is free). If the real heights only come with item 5, add these spots to the known limits. lowTracks() in /tmp/claude-0/s/543019230490/scratchpad/rw/tools/page.js lists tracks with less than 2.75 m over a street.

## [major] 職安通り below the JR tracks is a trench: lanes and pavements tilted 60-80 % across
(review:walk)

Cross-section at (-6080,-1867.2): only about 7.5 m are flat (30.4-30.6); on one side the ground climbs to 33.4 at 6 m and 35.5 at 10.5 m, on the other to 35.2 at 12 m. Largest cross-fall inside a lane 80 %. The other carriageway at (-6080,-1861.1) lies completely on the slope (74 %), its centre line 3 m higher than the first one. 大久保通り (-6377,-2278): 35 % inside a lane. Walking straight on, the player climbs to y 33.9 at (-6080.9,-1877.5).
Measurements: /tmp/claude-0/s/543019230490/scratchpad/rw/out/cross_shokuan.log. Pictures: /tmp/claude-0/s/543019230490/scratchpad/rw/shots/cross_shokuan_0.png, cross_shokuan_1.png

**Suggestion:** Where a street passes under a track, level the ground over the full street (all carriageways plus pavements plus about 1 m) and let an abutment wall take the height difference to the embankment.

## [minor] After an elevation outage the real ground can take 1-1.5 minutes to come back instead of the 5-10 s given in the README
(review:robust)

js/terrain.js:398: the waiting time of a degraded tile uses r.tries, which also counts earlier failed requests. A tile that failed once and then arrives degraded waits 60 s instead of the documented 20 s. _hostAnswers() (js/terrain.js:446) only shortens the wait of tiles that were already failed or degraded when the first full tile arrives.

Measured with a 95 s outage, a trip to 新宿駅東口 and the host back 3 s after arrival: first cell on final data after 74.9 s, all after 96.1 s (rr/out/retry_70.txt). With a short outage: 21.3 s and 47.6 s (rr/out/retry_2.txt). README line 93 gives 5-10 s for its three test places. The game stays playable meanwhile.

**Suggestion:** Count failures and degraded answers separately (or reset tries when a failed tile turns degraded), and ask again at once for a degraded tile that arrives after the host has answered in full. Otherwise correct README line 93.

## [minor] README costs contradict each other, and the note on the start page contradicts the README
(review:robust)

README lines 96-99 against line 116:
- Draw calls: 「描画命令の数は変わりません」 against 61 → 65.
- Building a cell: 4-15 ms against 49 ms on average.
- Longest step: about 18 ms against about 50 ms.
- JavaScript memory: 10.3 → 12.4 MB against 12 → 20 MB.
The lap figures in line 99 (17.6 → 18.0 → 18.0 MB at 東京駅) are also out of date: in my phone run it was 26.9 MB at the start and 34.4 / 34.3 MB after lap 1 / 2.

index.html (fine print, line 144) says that water level and banks differ from reality, while README lines 109-111 say that both are read from the elevation data and give measured agreement.

**Suggestion:** Keep one list of costs with current numbers. Change the fine print to what is still not real: bridge shapes and heights, elevated roads, tunnels and underground.

## [minor] Every still water under 6 ha in town gets castle-style stone walls, also treatment basins
(review:robust)

js/water.js, _faceOf (line 1851): still water below 60,000 m² in town returns FACE.STONE whatever it is. Example: the rectangular basins of the treatment plant near 海の森 (35.603,139.808) have 石垣. Pictures: /tmp/claude-0/s/543019230490/scratchpad/rr/shots/t1_chubo.png, t1_chubo_a.jpg, t1_chubo_b.jpg. README line 111 names only waters ending in 濠・堀・淵 for stone walls.

**Suggestion:** Use stone only for the moats, concrete for other still water with a steep edge and earth for the rest. Or describe the assumption in the README.

## [minor] The level of a pond depends on the order of visits; its two halves can differ at a map tile border
(review:robust)

js/water.js, still() and _adopt(): the second half of a pond takes over the level of the first only while the first map tile is still loaded, and the rule for two touching waters takes the level of whichever was worked out first.

Simulation: 千鳥ヶ淵 comes out at 16.30 or 16.55 m depending on the order. 半蔵濠, each half worked out while the other tile is not loaded: 16.66 against 16.74 at the tile border x -1901.6, a step of 8 cm in the water that stays (rr/tools/halfpond.mjs). When both tiles are loaded from the start the halves agree. Not seen in the browser.

**Suggestion:** Let _adopt() look in hydro.levels, which outlives the map tile (store the id and the border range with the level), and work out touching waters in a fixed order.

## [minor] No licence text for three.js
(review:robust)

lib/three.module.min.js has only the short SPDX MIT header, and there is no licence file beside it. The MIT licence asks for its text to go with copies. Already so in the published version.

**Suggestion:** Add lib/three.LICENSE.txt with the MIT text and mention it in the README list.

## [minor] Test tool, not the game: the shared gate scripts report false failures on this version
(review:robust)

/tmp/claude-0/s/543019230490/scratchpad/gate/tools/page_helpers.js:76 calls world._inOpenWater, which no longer exists. t_fail.js therefore reports FAIL with an exception; t_save.js and t_map.js load the same helper. t_map.js also expects two workers, but there are now three (the elevation worker is new). With a corrected copy: t_fail 24 PASS / 0 FAIL, t_save 24 / 0, t_map 78 / 3. Of those 3, two are the worker count. The third is the double tap, delayed by the loaded machine; with taps timed inside the page it works 4 out of 4 times.

**Suggestion:** For the release gate use the corrected copy in /tmp/claude-0/s/543019230490/scratchpad/rr/gt/tools (isWater instead of _inOpenWater) and change the expected number of workers in t_map.js to three.

## [minor] 上野駅公園口: the plaza and loop road sink 1.0–3.15 m below the real ground and tilt into the station
(review:fidelity)

35.7141–35.7144,139.7761–139.7763. Difference to the data: -1.43 m at (815,-3647), -1.48 m at (831,-3676), -1.79 m at (836,-3683), up to -3.15 m. It appears to come from the bed of the track 13.5 m away.
Pictures: /tmp/claude-0/s/543019230490/scratchpad/rf/shots/ueno2_koen_road.png, /tmp/claude-0/s/543019230490/scratchpad/rf/shots/ueno2_koen_road2.png.

**Suggestion:** End the influence of the track bed with a wall at the edge of the plaza (js/beds.js), so that nodes under a street or pedestrian area keep their own height.

## [minor] Some mountain brooks at 奥多摩 lie on the hillside beside their valley
(review:fidelity)

80 of 260 outline points lie more than 0.5 m above the lowest ground within 6 m, up to +11.6 m at (-61286,-15129), +9.0 m at (-60974,-14955) and +8.4 m at (-61055,-14772). At z -14955 the valley floor is drawn 4.5 m above the laser (332.99 against 328.49 m).
open-issues.md item 3 reports the median as fixed; these are the outliers. Measured only, not photographed.

**Suggestion:** Move the centre line of narrow streams to the lowest laser cell within about 10 m across the stream before cutting the bed, and let the bed cut use the 1 m data there.

## [minor] Mountain forest is drawn as a lawn with single trees, and the face of 小河内ダム is a grass slope
(review:fidelity)

奥多摩駅: 2,440 trees on about 178 ha of loaded cells, roughly 14 per hectare. 奥多摩湖 2,063 and 高尾山口 2,433 trees. From the valley the mountains look like mown hills.
Pictures: /tmp/claude-0/s/543019230490/scratchpad/rf/shots/okutama_ob_station.png, /tmp/claude-0/s/543019230490/scratchpad/rf/shots/okutama_gorge.png, /tmp/claude-0/s/543019230490/scratchpad/rf/shots/takaosanguchi_ob.png, /tmp/claude-0/s/543019230490/scratchpad/rf/shots/okutamako_ob_dam.png, /tmp/claude-0/s/543019230490/scratchpad/rf/shots/okutamako_dam_down.png.

**Suggestion:** On wood land cover use a dark forest-floor colour and dense, cheap instanced crowns, with single trees only near the player. Give the dam polygon a concrete surface. Until then, say in README that forest density is not real.

## [minor] Black pane plugs the outer 中央線 track under 新見附橋
(review:fidelity)

World (-2494,-1539), 35.69508,139.73956. A 'tunnel' only 4 m long, with black faces about 4.5 m wide from 7.4 to 15.5 m height, stands on a track that is open on both sides. These are the PORTAL faces of js/beds.js, apparently because the bridge deck ends a few metres short of the bank.
Pictures: /tmp/claude-0/s/543019230490/scratchpad/rf/shots/ichi2_slab_b.png, /tmp/claude-0/s/543019230490/scratchpad/rf/shots/ichi3_slab.png.
How often this happens elsewhere is not known: my count over other places was not valid.

**Suggestion:** Do not build portal faces for a covered stretch shorter than about 15 m when the track is open on both sides. Keep the cutting open there and extend the deck to the bank.

## [minor] Open slit in the west pavement of 日本橋 shows the river below
(review:fidelity)

World (656.6,-319.3), 35.68408,139.77440. Two pieces of the bridge pavement at the same height (4.67 m) leave a wedge-shaped gap, about 8 cm wide at the parapet and about 2 m long. A ray through it hits the water 21 m away, while rays on both sides hit the deck 3 m away.
Picture: /tmp/claude-0/s/543019230490/scratchpad/rf/shots/nihonbashi_river_w.png.

**Suggestion:** Overlap neighbouring deck pieces by about 10 cm at bends, or fill the wedge between the end edges of two connected footway decks.

## [minor] A few cars stand off the road at kinks in the height profile
(review:fidelity)

奥多摩湖, 国道411: 3 of 26 cars, wheels up to 0.76 m above and 0.44 m below the road near (-65378.5,-12206.8). 高尾山口: 2 cars up to 0.43 m below near (-44959,5306). お台場: 1 car with corners from +0.63 to -0.87 m at (822.6,5996.8). At all other stops cars stay within 0.07 m, except one at 0.21 m in the 中目黒 crater.

**Suggestion:** Set the car's pitch from the road height under both axles and clamp each wheel to the drawn road. Most cases should also disappear once the kinks of the first finding are gone.

## [minor] An arrival gives up after a fixed 75 s even while data keeps arriving, and reports that the map data could not be fetched
(review:perf)

js/ui.js:247. The limit is unchanged, but the arrival area at 渋谷 now needs 2.2 MB (map 1.38 + elevation 0.84) instead of 1.38 MB, plus the longer build. The same trip 東京駅 → 渋谷:
- 300 kbit/s, 15 s elevation limit already removed: dialog at 75.6 s, arrival at 104.2 s.
- 500 kbit/s, fast CPU: area ready after about 68 s, no dialog. This includes about 0.7 MB fetched twice because of a flaw in my link model at that time.
- 1.5 Mbit/s, slow CPU: about 64 s, no dialog.
The dialog did not appear in any run at 500 kbit/s or faster.

**Suggestion:** Restart the 75 s clock whenever a map or elevation tile arrives or a cell is finished. While data is still arriving, show that loading continues, with やめる as an option, instead of an error.

## [minor] Real buildings are examined again and again while the map cells come in, mostly without a result
(review:perf)

js/plateau.js:1329 (_refreshWalls) calls _survey() (js/plateau.js:1369) again for every undecided building of a tile whenever its walls are refreshed, which happens as neighbouring cells get built. Counted during the start, iPhone, mid, wall time on a shared machine:
- 東京駅 now: 1395 examinations of 528 buildings, 1039 of them without a decision, 992 ms spent on those; _refreshWalls 131 calls, 1.62 s.
- 東京駅 previous stage: 693 examinations, 349 undecided, 4 ms; 44 calls, 0.35 s.
- 渋谷: 49 ms on undecided ones, as before (51 ms).
over() inside it (js/plateau.js:1381) is the most expensive single function of the whole start at 東京駅 (658 ms self time, 203 ms before). The rule is old; it became expensive because cells now take longer to appear than the building tiles.
Logs: /tmp/claude-0/s/543019230490/scratchpad/rp/out/survey_cur.txt, survey_base.txt.

**Suggestion:** Remember for each building which of the cells under it were standing at the last examination, and examine it again only when that has changed. Alternatively do the wall work of a tile only once the cells under it (within the view radius) are built.

## [minor] Downloads of real buildings take bandwidth from the map and elevation data that the first ground needs
(review:perf)

js/plateau.js update() (line 315) starts its downloads as soon as a trip begins, whatever the state of the world.
- Trip 東京駅 → 渋谷, slow CPU, 1.5 Mbit/s: first cell after 27.7 s, without real buildings 18.4 s; arrival 69.9 s against 51.4 s. One run each. Part of the difference is main-thread work, and in these runs aborted building downloads still occupied my simulated link, so the 69.9 s is somewhat too high.
- At 300 kbit/s (corrected link model) 1.29-1.61 MB of building data were carried before the arrival, 21-42 % of all traffic, and not one model was on screen when the player arrived.
The previous stage behaved the same way, but it needed no elevation data.

**Suggestion:** While ui.waitWorld() is waiting, hold PLATEAU downloads back until the map tiles and elevation tiles of the arrival area are in, then start with the nearest buildings. On a fast link this makes no noticeable difference.

## [minor] A map tile download that stalls after the headers is never given up, and 再試行 cannot restart it
(review:perf)

js/tileworker.js:2466 stops its 25 s timer as soon as the headers arrive; the body has no limit. Tested with a local server that sends the headers and 100 kB and then nothing: the tile worker made one request and gave no answer within the 100 s of the test. The elevation worker in the same test gave up and reported a timeout after 46.9 s.
From reading the code, not reproduced in the browser: the tile stays in state 'loading' and holds one of the two download slots (js/world.js:1883). World.retry() (js/world.js:237) only clears tiles in state 'failed', so the dialog would come back every 75 s until the page is reloaded.
The code is the same in the previous stage, and I did not see such a stall with the real server.
Test: /tmp/claude-0/s/543019230490/scratchpad/rp/tools/stall.js, log rp/out/stall_cur.txt.

**Suggestion:** Use one download helper with a 'nothing arrived for 25 s' limit in all three workers (same change as in the first finding), and let retry() also request tiles again that have been loading longer than that.

## [minor] 王子 / 飛鳥山: pieces of tram ballast and sleepers come through the asphalt of 明治通り
(review:walk)

Around (-2700,-7959) and (-2762,-7930.6) patches of ballast with sleepers stick out of the road and the median. The feet are 0.07-0.16 m below the drawn surface on this stretch (scratchpad/rw/out/route_c.log, 'off' events). Pictures: /tmp/claude-0/s/543019230490/scratchpad/rw/shots/c_asukayama_0_camlow.png, c_asukayama_2_off.png

**Suggestion:** Draw no ballast bed where a tram runs in a street, or keep the bed below the road surface there.

## [minor] One of 17 rammings of real buildings on slopes goes through a wall by 0.75 m
(review:walk)

t_slope.js at 道玄坂 (scratchpad/rw/out/slope_dogenzaka.log): #9 from the downhill side crosses a rendered wall at (-6290.63,2396.04), 0.5 m above the feet, gets 0.75 m into the footprint and is then stopped. The ground rises 5.1 m along this outline. The spot is not near an opening; wall lines exist there. The other 16 rammings stopped 0.45-0.8 m before the wall.

**Suggestion:** Replay this ram and check the corner next to the wall line (-6293.6,2396.2)-(-6280.4,2395.5). If two lines push against each other there, refuse the step when it is still blocked after the last push.

## [minor] Small ones: abrupt steps at low decks; a sign hides the avatar on arrival at 奥多摩湖
(review:walk)

お台場 wooden deck: feet 0.31 m inside it for a moment at (770.4,5707.4), then a 0.36 m drop within one frame at (772.0,5705.3) (/tmp/claude-0/s/543019230490/scratchpad/rw/shots/b_odaiba_0_off.png, b_odaiba_1_jump.png). 玉川通り (-6014.9,2635.2): +0.35 m in one frame. Fast travel to 奥多摩湖 lands at (-65065,-12349.8) with the stop sign exactly between camera and player, avatar completely covered (arr_m_11.png in the same folder).

**Suggestion:** Ease height steps over 0.2 m over about 0.15 s, or give the ends of low decks a short ramp. On arrival, turn the start direction or shift the spot when a prop stands between camera and player.

# Checked and found fine

## review:robust
- OPEN POINT 1, elevation host down / hanging / HTTP 500 at boot and recovering, with the real buildings on: PASS (3 runs, 10 checks each, 0 FAIL). 渋谷 blocked: walkable after 11.6 s, 1,892 buildings, none floating, all 16 cells final 38 s after the host was back, buildings seated again in the same frame, geometries 110 to 112. 奥多摩 hanging: walkable after 23.2 s, 1,475 buildings, none floating, geometries 54 to 58. 渋谷 HTTP 500: walkable after 31.3 s. No errors, no leak. The only defect found in recovery is the bridge fall in the findings.
- OPEN POINT 2, PLATEAU host blocked / hanging / HTTP 500 at 渋谷: PASS (3 runs, 8 checks each, 0 FAIL). Walkable after 20-31 s without dialog or banner, generated buildings on the terrain with none floating, a trip to 恵比寿 works while it is down, the real buildings return by themselves (complete 77-113 s after recovery).
- Elevation blocked mid-play at 九段: ground after 18.1 s on the coarse data, no cliffs, travel to 神楽坂 and walking work while it is down, all final 35.6 s after recovery. Elevation answering 4 s late at 新宿駅東口: all final 2 s after it was fast again, no jumps, no errors.
- Map-tile host down at boot (blocked, HTTP 500, tiles only), on a trip to 八王子 and in play: 24 PASS / 0 FAIL. The dialog with 再試行 (and やめる on a trip) appears after about 3 s, the banner in play, and recovery works each time.
- Saves: 24 PASS / 0 FAIL. First visit, 続きから, 東京駅から, stored settings, a save in the old format, four kinds of broken save, ?nosave=1.
- 2D map picker: road, building, rail, station, landmark, water, open bay, outside Tokyo, park, house and mountain all right (names, distances, refusals, place of arrival). After closing, the library is gone, all 11 map WebGL contexts are released and only the game's own is alive.
- Travel back and forth: 8 far places x 2 laps on the phone profile. Every arrival on final ground with the same height in both laps. 東京駅 after lap 1 / lap 2: heap 34.4 / 34.3 MB, 69 / 69 geometries, 18 / 18 textures. The elevation cache stays at 45 tiles / 15.9 MB as the README says. No errors.
- Quality low / mid / high, 実在建物 off / on, 通信量を節約 off / on and 14 quick changes at 渋谷: ground height unchanged, 1 WebGL context, 3 workers, no errors.
- Tour of 15 places in one session, pictures looked at: the four-tile corner at 新宿, the tile border through 隅田川 at 吾妻橋, 奥多摩, 町田, 葛西, 小名木 below sea level (-0.7 m), 皇居, 日比谷濠, 羽田, 中央防波堤. No cracks or cliffs at borders; points in the open sea are refused with a message.
- Simulation in Node: 40 tiles / 2,560 cells without an exception, a NaN or a stray vertex, 0 height steps in 273,280 border samples. 1,470 more cells at special places (sea only, islands, lakes, mountains) with walkers: no traps. 454 cached elevation tiles with voids: no NaN heights.
- Normal loading order: 0 falls from bridges at 5,148 places on 6 tiles.
- Cache-busting inside the branch: all 79 references carry ?v=4 and three.js has no query everywhere. At run time 44 local files are each requested once under one address, so no module is loaded twice.
- Attribution: 地理院タイルを加工して作成 with a link to the GSI tile list, OSM / ODbL, OpenFreeMap, OpenMapTiles, PLATEAU CC BY 4.0, three.js, Draco and MapLibre are named. The only gap is the three.js licence text (see findings).
- No TODO or placeholder text. ESLint and a type check over all js files: no undeclared names, no missing methods, no wrong argument counts.
- README water levels checked in the simulation: 桜田濠 4.18, 日比谷濠 1.72, 不忍池 4.22, 多摩湖 98.61, 千鳥ヶ淵 16.30 agree. 奥多摩湖, 牛ヶ淵 and 市ヶ谷濠 not checked.
- NOT FINISHED: elevation host answering HTTP 500 mid-play at 奥多摩; the separate recovery script t_restore.js; two further outage timings; loading order on tiles 14546/6455 and 14547/6457. Everything ran in an emulated phone browser with software graphics, nothing on a real phone.
- Repo untouched, no commits, all processes I started have ended. Log: /tmp/claude-0/s/543019230490/scratchpad/progress/review-robust.md

## review:fidelity
- Version tested: a frozen copy whose js files are identical to the present code (commit 0973e26). Nothing in the repo was changed, and my browser is closed.
- OPEN POINT, real buildings on slopes: all 13 second ground views (t_*_g1.png) were looked at, and 世田谷, 神楽坂 and 御茶ノ水 were photographed again on the present code. The buildings stand on the slopes without a gap or float. The dark wedge in t_tamacenter_g1.png is no longer at that standpoint, but the station's slanted plates still exist (see findings). New sheets: /tmp/claude-0/s/543019230490/scratchpad/rf/shots/_t_setagaya.jpg, /tmp/claude-0/s/543019230490/scratchpad/rf/shots/_t_kagurazaka.jpg
- Ground height at 50 known points against the 1 m laser: median -0.03 m, 80 % between -0.40 and +0.26 m. Largest difference 2.04 m at 日本水準原点 (road bed beside it).
- Street grades against the laser profile: 道玄坂 3.9 / 4.1 %, 九段坂 8.4 / 7.2 %, 神楽坂 10.3 / 10.5 %, 鳥居坂 14.9 / 14.8 % (game / data). Median height difference 0.05 m or less there and on 宮益坂, 目白坂 and 芋洗坂.
- Water levels: 39 waters checked against the truth table and my own shore readings, among them 牛ヶ淵 3.80, 千鳥ヶ淵 16.31, 桜田濠 4.18, 日比谷濠 1.72, 市ヶ谷 11.23, 牛込 3.66, 不忍池 4.22, 奥多摩湖 520.84 and 旧中川 -2.03. River steps are at most 0.7 m within 12 m.
- Seating: 6,565 real buildings at 16 places. Seat minus true elevation has median 0.00 m, mostly within 0.3 m (奥多摩 -0.47 to +1.02, 高尾山口 -0.91 to +0.38). None has its floor more than 0.8 m above all the ground around it. True elevation was confirmed with a separate decoder on 188 buildings in 神楽坂, within 2 cm.
- Building fronts and doors along streets: median -0.17 to +0.01 m. Sunk more than 0.3 m at 1–7 % of fronts in most places, and 15 % at 市ヶ谷, 14 % at 九段, 27 % at 奥多摩, as README documents.
- Layers: about 42,000 random street points at 9 places show the ground poking through nowhere, minimum clearance 8 mm, and no z-fighting seen in the pictures.
- People stand within 0.13 m and signals, lamps, poles and trees within 0.06 m of the drawn surface, apart from two or three signals at up to 0.18 m near 飯田橋. The player's feet are on the drawn road.
- Zero-metre land in 江東 (-1.3 to -2.6 m), the 荒川 levee (7.10 against 7.11 m) and the 隅田公園 levee (4.13 against 4.20 m) agree with the laser.
- Looked at in walk-level and oblique pictures: 渋谷, 九段/牛ヶ淵, 神楽坂, 御茶ノ水, 皇居の濠, 市ヶ谷 to 飯田橋, 日本橋, 浅草/吾妻橋, 勝鬨, 中目黒, 上野, 目白台, 麻布, 世田谷, 多摩センター, 高尾山口, 奥多摩駅, 奥多摩湖, お台場, 東大島. Apart from the findings, landforms, water levels and banks look plausible.
- Checked and dropped: readings that put the player up to 2.5 m below the ground beside tracks came from my probe, which hit ground hidden by the opening mask (js/meshers.js:600). They are not a defect.
- NOT FINISHED: no pictures of the 大坂橋 hump or the 奥多摩 brooks. Possible wall gaps at 市ヶ谷 (-2970.5,-1016.6), (-2913,-1056.9) and 武道館 (-1560.6,-1354.6) not examined. 10 of 5,000 points with nothing drawn at 多摩センター, near (-31092.5,6271.4) and (-30889.6,6174.8), not explained. 7 of 484 pavement points at お台場 with ground 5–13 cm above the pavement, for example (773,5882.5), not looked at. No real phone was used, only the software GPU of the test machine.

## review:perf
- OPEN POINT 1 - PASS. 24 cold boots at mid with the real buildings on (東京駅, 銀座, 渋谷, 御茶ノ水, 世田谷, 八王子, 高尾山口, 奥多摩; each as iPhone with saver on, iPhone with saver off, desktop): 0 errors, 0 warnings, 0 failed requests, 0 fallback builds, at most 1 rebuild per boot. Against verify-a.md and true-scale.md: PLATEAU tile counts, texture MB and downloaded MB identical; draw calls +2 to +5; triangles +13 to +33 %. iPhone, saver on: 東京駅 80 calls / 198k triangles, 銀座 66 / 299k, 渋谷 85 / 256k, 御茶ノ水 69 / 172k, 世田谷 66 / 163k, 八王子 60 / 153k, 高尾山口 45 / 88k, 奥多摩 47 / 139k.
- OPEN POINT 2 - PASS. One session, iPhone, mid, saver on, real buildings on: 1 km walk + 10 travels + 2 train rides, 233 cells built, 0 errors, 0 fallback builds, 0 rebuilds. Second visits had the same textures and GPU memory and the same geometries within one; heap +0.8 to +2.5 MB on the second round, listeners constant at 97, always 3 workers, elevation cache 14.1 MB (limit 16).
- Leak check of that heap growth: 4 more rounds 奥多摩 / 世田谷. Heap after GC 19.9, 23.2, 23.9, 23.7 MB and 25.4, 26.0, 26.3, 27.0 MB; array buffers, GPU memory and cache sizes constant from round 2, process memory 385-577 MB without a trend. No leak found.
- Low, iPhone, saver on (now / previous stage, calls and triangles): 東京駅 66/118k (60/90k), 銀座 65/279k (61/246k), 渋谷 67/200k (64/154k), 世田谷 56/106k (55/88k; old value measured without saver). Heap 17-25 MB, textures 32-44 MB, 0 errors. Screenshots of 銀座, 渋谷 and 世田谷 looked at: fine.
- High, desktop: 東京駅 156/391k (155/326k), 銀座 147/430k (139/373k). Heap 33-34 MB, textures 340-347 MB on the GPU, PLATEAU figures unchanged, 0 errors. Screenshot of 東京駅 looked at: fine.
- Main-thread tasks while moving, 200 m run at 東京駅 (CPU time): longest 26 ms, none over 33 ms; previous stage 29 ms. 600 m run at 銀座 (wall time): script per frame median 1.8 ms, 99 % under 34 ms, longest 61.6 ms, 1 frame over 50 ms.
- Cell building: longest uninterrupted step 24 ms (js/beds.js:124, 東京駅), all others 19 ms or less, taking the faster of two builds. Second visits average 38 ms per cell, worst 273 ms (八王子 116267,51624), which fits the README (49 ms, worst about 0.6 s). First builds after loading the page are several times slower. The 400-590 ms steps I saw at first were caused by the busy machine.
- Player on the ground: 1 km, 600 m, 200 m and (slow CPU, 1.5 Mbit/s) 161 m walked: 0 frames on unbuilt ground, 0 height jumps, never below the ground, no low-quality ground.
- Slow phone (about 4x slower CPU) with 1.0 and 1.5 Mbit/s: the world always appeared, without dialog, fallback build or rebuild. Start with everything at 1.5 Mbit/s: playable after 65 s, all 38 building tiles after 134 s.
- Rebuild storms: none at 500 kbit/s or faster. At 300 kbit/s there were 21 rebuilds for 17 cells (first finding), but no frame longer than 62 ms.
- Downloads per arrival at mid: site files 0.86 MB, map 0.04-1.50 MB, elevation 0.65-0.94 MB (README 0.7-1.0). Walking 1 km from 東京駅: map 0.67, elevation 0, PLATEAU 19.7 MB. 600 m in 銀座 (35.67010, 139.76345 towards 35.67460, 139.76905) with the saver on: 35.8 MB = 59.7 MB per km, a little above the README range of 7-52.
- Tile worker, CPU per map tile, previous stage → now: mean 506 → 690 ms (+36 %, worst case +66 % at 八王子), 1.4-18 ms per cell. It runs on the worker thread only. The 227.5 → 252.6 ms in terrain-water.md covers just that one step of the work.
- Code read for dispose paths, caches and loops: every persistent cache is bounded or cleaned (cell divisions 1500 entries of 1 kB, cell rectangles 4000, water levels 400, 8 map tiles, elevation and PLATEAU caches by MB), and dispose paths are complete. Garbage collection during a run: longest pause 1.2 ms. Terrain.abortOutside() (js/terrain.js:521) has no caller; I found no measurable effect.
- Method limits: headless software GPU on a machine shared with other jobs, so wall times are inflated and I compared CPU time or both stages under the same conditions. Most slow-network results are single runs. Data was replayed from a disk cache through a simulated link, not a real mobile network. No real phone was used.
- NOT FINISHED: cell build cost in large rail yards (尾久, 大井, 東京貨物ターミナル); previous-stage numbers for 御茶ノ水 and 高尾山口; high desktop beyond 東京駅 and 銀座, high on iPhone and low on desktop; low at 御茶ノ水, 八王子, 高尾山口, 奥多摩; a 600 m run at 4x CPU throttle; a repeat of the 1.5 Mbit/s trips with the corrected link model. Repo untouched, nothing committed. Log: /tmp/claude-0/s/543019230490/scratchpad/progress/review-perf.md

## review:walk
- OPEN POINT 1 (御茶ノ水, 19.3 m building opened where the tracks cross it): harmless at this place. From the street side the real-key walk stops 0.49 m before the facade at (-298.72,-2051.87) and crosses no wall (shots/op1_up_8.png); the downhill side is now the fenced track bed. The same rule does cause visible walking into walls at 渋谷, see the finding on solid walls beside openings.
- OPEN POINT 2 (passability with real buildings on, baseline 0,0,0,0,3,0,0): 丸の内 0, 銀座 0, 西新宿 4, 歌舞伎町 7, 渋谷 9, 世田谷 0, 八王子 2 (both false alarms), 奥多摩 1 (baseline 1). 'No way within 12 m' is 0 everywhere. NOT passed: new blocked streets, see the critical finding.
- Walks with real keys on desktop, about 13 km in total: 道玄坂, 宮益坂, 九段坂, 神楽坂, お茶の水橋, 昌平坂, 淡路坂, 皀角坂, 千鳥ヶ淵, 桜田濠, 日本橋, 吾妻橋, 隅田川テラス, 中目黒, お台場, 佃, 不忍池, 有楽町, 高尾山口 (+21 m), 奥多摩 (+23 m), 鳩ノ巣 (-30 m), 等々力, 飛鳥山, 行人坂 (-26 m). Apart from the reported places: no jitter, no fall, never in water, camera never below ground; feet within 0.12 m of the drawn surface at pavement corners.
- Phone emulation with the real CDP touch stick: 453 m up 宮益坂 (+12.4 m) with no event and no camera jump.
- Water: 24 runs straight at the water with real keys at 隅田川, 千鳥ヶ淵, 御茶ノ水, お台場, 目黒川 and 奥多摩湖. Never on or under water, camera never below water; at open banks he stops 0.4-1.7 m before it. No fall off a revetment (steep banks at 奥多摩湖 are walked down with the feet on the ground).
- 22 arrivals through the real UI on the phone: 7 by station list, 4 by landmark, 8 by map picker, 3 by train (御茶ノ水→飯田橋, 青梅→奥多摩, 北野→高尾山口), on hillsides, in mountains, at the waterside and on reclaimed land. Feet within 0.03 m of the ground, not blocked, 11-16 of 16 directions free, about 12 m walked in 3 s with the stick (9-11 m in the first two). Points picked in water are moved and the player is told (80 m, 120 m). Only 奥多摩湖 has the sign in the way.
- Traffic with real buildings on, 25 s at 道玄坂 and 高尾山口: trains 0 % of contacts off by more than 5 cm; cars 1.2 % and 2.5 %; walkers 0.3 % and 4.2 % (within the known limits). Nothing in the water, no dive or mid-air case except single wheel contacts up to 0.94 m, whose place the tool does not list.
- 高尾山口: the only stop is at the corner of the cable-car station building into which the footpath leads (-45262.6,5543.3); harmless.
- 0 console or page errors in the runs I logged. The repository is unchanged (HEAD 0973e26, clean).
- NOT FINISHED: count of railway fences over streets at all 48 survey places (survey.js is written, not run), so the street list in the critical finding is not complete; 目白通り 飯田橋 seen and measured but not walked; traffic check at 御茶ノ水 and 吾妻橋; ramming test on slopes only at 道玄坂 (17 rams, cut by my time limit; 九段 gave no usable site); camera scan at ground walls only around 渋谷; my second bot with real steps covered only part of the streets at 丸の内, 銀座 and 西新宿; planned routes 高尾山 1号路, second 奥多摩 route, 成城, 目白台 and 多摩センター not walked; no long random roaming; everything ran in headless Chromium, not on a real iPhone.
