# struct-levels: walking on several levels (footbridges, decks, stairs, underpasses, tunnels)

Hand-over log of this step (roadmap 5). Go-ahead of the owner: `../decisions.md` (26 Dec 01:16 JST), checked in the transcript.
Checkout: `/tmp/claude-0/s/543019230490/scratchpad/wt/struct-levels`, branch wt-struct-levels, from 044b96f. Scratch: `/tmp/claude-0/s/543019230490/scratchpad/slv/`.

## Log
- 2026-12-26 02:50 UTC started; notes read, no code yet.
- 03:10 design decided (below).

## Design
- ONE floor system stays: `cell.decks`. New kinds of entry: stairs (line = path of the stair in the data, `stair: 1`) and LOW floors (`low: 1`: ramps of underpasses, tunnels,
  stairs that go down). `World.floorY` takes a low floor when the ground lies more than a step above the feet; sides of a low floor are walls by themselves (`_keep`).
- The ground opens (mask: js/opening.js) over open ramps and over stairs; walls from the floor up to the ground. Where a tunnel is covered the ground stays; where the smeared
  elevation dips into the tunnel it is cut and a lid is laid.
- Which tunnels are open: kind 7 with `src` below 3 (both mouths known, floor interpolated); it is a rule of the place, so both map tiles decide the same. Others: a dark closed portal.
- Bodies of footbridges, stairs, lifts: a writer of my own into the mesh `elevated` (no draw call more), from `t.shapes`. js/cellmesh.js `buildSpan` stays the affair of struct-shapes for everything but paths.
- 04:00 stairs (js/stairs.js), girders and columns of footbridges (js/footways.js), ways below the ground (js/lowways.js: ramps, tunnels with both mouths known, portals) work in Node and in the browser; first commit.
  Crossing test with a search for a way round (slv/tools/xpass.mjs), 上野: 762 walks, 6 blocked.
- 09:10 finished as far as it goes (below); every number is from the code of the last commit unless it says otherwise.

## What was built
- `js/stairs.js` stairs, escalators, lift shafts (real steps, landings, turns, stringers, handrails; feet led to the ground; flights that meet are joined). `js/entrances.js` entrances of underground
  stations from the map's points where no stair was measured (**assumed**: direction along the street, width, 23 steps, a closed gate at the foot; real: place and name). `js/footways.js` girders and columns of footbridges.
  `js/lowways.js` ramps, tunnels, portals. `js/plates.js` name plates. `js/waysteps.js` one line per stair where map and survey both have it.
- `js/world.js`: who is on a level stays on it (`_keep`, DROP); retaining walls of the survey do not hold who is on a stair, a bridge or below the ground (`_fencePush`), and the railing of an opening does not bar a bridge over it (`_carried`).
- `js/ui.js`: a tap on a deck arrives on it. `js/save.js`, `js/main.js`: the height of the feet is stored. `js/props.js`: nothing stands on steps or in openings. `js/tileworker.js`: small guessed towers at entrances are gone (J09).
- The parts of stairs that one sees only near by are in the near-only tail of the mesh `elevated` (70 m). No draw call more.

## Checks
- Real player, 79 test places, both directions, walk and run (4,646 walks): 93.1 % arrive, 2.4 % end at a lift shaft or a column, 4.4 % (206, 96 spots) fail; 0 page errors. A later fix (walls below bridges) brought eight of the worst places
  from 101 to 83 failures; the other 71 were not walked again after it.
- The real models matter: at 上野 パンダ橋 the walks fail while the model of the station is not loaded, because the guessed house (10.9 + 15 m) stands across the deck.
- Touch (finger on the joystick): 中十条, 愛宕 男坂, 上野, 乃木坂トンネル, there and back, all arrive.

## Causes of what still fails
- Decks and stairs that end at or in a building: 立川 (−32035.6,−1957.6), (−32026.7,−1953.2), (−31981.1,−1779.7); 上野駅前 (852.3,−3426.1), (831.2,−3412.7); 大崎 (−3490.8,7024.6), (−3582.5,6779.2); 汐留 (−474.6,1915.4), (−530.3,1928.1);
  多摩センター (−31011,6284.2); 四ツ谷 (−3274.5,−521.4); 王子 (−2614,−8001). They open with the interiors (item 11).
- Two measured decks or flights that cross or lie side by side: 東十条 (−3769.5,−9533.5), 品川神社 (−2405.4,6968.7), 愛宕 (−1654.4,1916.6), 多摩センター (−30981.2,6376.1), 王子 (−2711.9,−8055.4).
- 渋谷 銀座線 (−5680.6,2400.7) is the track itself: closed on purpose.
- The stair at 愛宕 that starts inside the lift tower (−1657.9,1916.1) shows a jump of 18 m in the run: the test starts inside the shaft.
- Narrow ways without a level at 奥多摩駅 (open point 10d) and the ground at two-level places (16) are as before.
- Crossing test, 110 map tiles, final code: 33,577 walks, 100 blocked (0.30 %), 34 at lifts, 681 found a way round, 30 steps of 0.7 to 1.2 m, the largest at (−9.8,−384.6) and (10842.9,−996).
- Seen in pictures: at 高尾山 near (−46815,6080) a flight stands free of the slope with a bare block at its top (the ground of 10 m data does not follow the hillside).
- NOT checked: `holes.js` finds no water cell in this tree (0 views at 上野, 台場, 隅田川), so it says nothing; `gaps.mjs` (openings without a floor) was last run before the last changes: 144 of 195,094 samples.

## Run 2 (from 2026-12-26 09:17 UTC)
- 09:50 FOUND: the Node harness (`h.mjs`, `wnc.mjs`) loaded neither js/wallfit.js nor the retaining walls (it took `sh/tools/tw.cjs`; right: `ws/tools/tw.cjs` and `walls` on the tile record).
  Every number of run 1 that came from Node (crossing test 33,577 / 100, ends 26 of 163, gaps, step at 16) was measured WITHOUT the walls that the game has. Repaired in both; to be measured again.
- `slv/run_real.sh <root> <out> <ids>` runs the real player on a snapshot (`slv/snap0` = 7f323b2), so that editing does not disturb it. Baseline of the whole list: `slv/out/r2base.jsonl`; `fl.py` lists the failures, `why.js` says what stops him.
- `humps.mjs` (new): dips and humps along the finished streets of the 110 tiles, the general form of open point 16; `houses.mjs`: raised ways through houses; `prof.mjs`, `near2.mjs`, `nodes.mjs`: profile, data, bridge ends near a point.
- 10:22 Real player on the state before today's work (79 places): 4,536 walks, 183 failures (4.0 %). Fixed since: retaining walls at bridge heads (js/water.js, js/wallfit.js), walls beside flights (js/tileworker.js),
  guessed houses across decks (js/clearhouses.js, new), fences and walls below crossing decks (js/world.js), flights that begin in the middle of a deck (js/stairs.js fromEdge).
- 10:22 FOUND, the cause of most pits before bridges (open point 16): js/wallground.js let the slope at the free end of a wall run across a street whose way the wall had been opened for. The ends now take the level of the street there.
  js/streets.js: of two streets that compete for a place the one with no wall in between wins; the last metres before a bridge keep to the elevation data (HEAD); an expressway's ramp high above the ground does not lift the street it comes down in (`high`).
  js/water.js: a viaduct piece whose ends are joints with other bridge pieces no longer takes the filled ground for a bank (目黒, open point 10).
- A filter for short dips (`_spikes`) was tried and taken out again: no effect.
- 11:40 Real player, all 79 places on the merged state (snap6): 4,462 walks, 155 failures; 36 of them at 上野 (deck-06) only while the real model of the station is not loaded, 34 at flights that run into real models.
  Both fixed after it: js/clearhouses.js `thru` + js/world.js (a map house with a measured raised floor through it lets pass who is on that floor), js/world.js `climbs` (the foot of a flight counts as raised, so the model around it does not stop him).
  The same 14 worst places again: 94 → 60 failures; 立川駅北口 20 → 0. The whole list on this code is running (`slv/out/r8all.jsonl`).
- Crossing test with the walls that the game has, 110 tiles, snap6: 33,415 walks, 107 blocked (0.32 %), 52 at lifts, 826 found a way round, 81 steps higher than 0.7 m (the run-1 number of 30 was measured without walls). `xp0` = the same for the state before run 2.
- Dips and humps over 1.2 m on main streets, the same 14 tiles: 40 before the change of js/wallground.js, 28 after it.
- 10d (奥多摩駅): the ground round the station is level across now (below 3 %), nothing to do.
- Build time of a cell: unchanged (user time of the same 2 places 24.0 / 22.8 s before, 22.1 s after).
- 12:12 FINAL real player, all 79 places, code of commit "the foot of a flight counts as raised" (snap8, `slv/out/r8all.jsonl`): 4,646 walks, 4,453 arrive (95.8 %), 107 end at a lift shaft or a column, 86 fail (1.85 %, 46 spots; before run 2: 183 = 4.0 %), 0 page errors. Causes: `why.js`, tables in the report below.
- Crossing test before run 2 with the repaired harness (snap0): 33,326 walks, 140 blocked, 105 steps over 0.7 m, 1,046 detours; now 107 / 81 / 826.
- `gaps.mjs` at 12 places: 69 of 1.29 million samples of open ground have nothing below, at (-6090,4092), (834,-3504), (-606,1662). `ends.mjs`: 26 of 209 raised ends meet a closed railing (nearly all lead into a building).
- 12:22 pushed b99298f (merged with struct-shapes run 2). Boots 東京, 目黒 (desktop), 上野: 0 errors. Dips on main streets of 26 tiles: 79 → 53.
- Triangles drawn (`drawn.mjs`): 上野 167,333 before run 2, 168,161 now; 多摩センター 251,363 → 251,140 by this step alone (265,889 with the merged shapes). No draw call more.
- Pictures `slv/shots/r2/` (22 views). Good: 夕やけだんだん, パルテノン大階段, 高尾山 (the flight lies on the slope now, between its walls), roofs on posts at 多摩センター, 目黒, 蔵前橋通り, 湾岸道路, 昭和通り, 中十条, 乃木坂.
  Seen and left: 上野 (828,−3521): the roof of the real station model lies about 1 m above the measured deck, so he stands in it to the chest; 立川: the real model is the walkway itself pulled to the ground, stairs come out of a dark block (open point 19);
  乃木坂 (−3762,1688): a wedge of ground of about 0.7 m at the side of the mouth; 中目黒 山手通り: the carriageway is wavy.
- 13:30 Street bot at 8 areas (needs 0 stalled streets, 渋谷 3, 奥多摩 1): 渋谷, 世田谷, 八王子, 奥多摩 pass; 丸の内 1 (江戸通り 35.68445,139.76835), 銀座 1 (35.6754,139.76449: railing of a subway stair at the edge of a 6 m street),
  西新宿 3 (35.68971,139.7026; 35.69183,139.70159; 中央通り 35.69086,139.69466 — only with the simple steps, not with the real ones), 歌舞伎町 2 (the first two of these). So the bot's own gate does NOT pass at four areas. They passed on 12/25, before there were structures.
- FOUND by it and repaired: (1) 甲州街道 over the tracks of 新宿 (-6080,-862): the map has no bridge there, and the platforms of the railway (5.7 m lower) cut holes into the street. js/cellbuilder.js `parts`/`withoutBands`:
  a platform ends at the edges of a street that lies more than 2.5 m above it. (2) 昭和通り (94,1148): the cover of the tunnel lay in the hollow of the elevation data, 2.4 m below the street. js/lowways.js `tops`: it takes the higher side and has no hollow. 銀座 3 → 1.
- After these two (snap9): crossing test unchanged (33,415 walks, 107 blocked), 15 places with tunnels and platforms walked again: 1,003 of 1,024 as before, 0 errors. Boots 東京, 新宿, 上野: 0 errors, at most 90 draw calls.
- Random walks (`roam.js`) at 多摩, 台場, 王子, 目黒: 1,190 walks, 391,330 steps, 0 trapped, 0 page errors, camera inside something 6 of 3,564. 44 falls and 36 climbs over 0.7 m in all; those over 1.2 m are at 22 spots, the feet pass a step in the ground where a retaining wall
  is opened for a way: 目黒 (-4696,5131) 2.9 m, (-4661,5259) 9.2, (-4632,5280) 6.7; 台場 (747,6120) 4.3; 王子 (-2776,-7970) 3.8, (-2789,-7951) 3.6; 多摩 (-30882,6291) 4.4, (-30981,6375) 3.0, (-31019,6452) 8.3. Mostly solved by the next entry.
- 14:05 New guard for bare faces in the ground (js/world.js `sheer`, `leaps`, `_led`; js/player.js `_hop`): on foot nobody goes over a face higher than 1.8 m where a retaining wall has no railing; he walks along it. Where a way of the map leads over the wall it stays open
  for who follows that way. The same random walks: falls 44 → 24, climbs 36 → 16; over 1.8 m they are at 7 spots now, the largest (-4632,5280) 6.7 m, (-2851,-7905) 5.7, (-2776,-7970) 3.8, (-2789,-7951) 3.5, (-4696,5131) 2.9, (-30981,6375) 3.0. 0 trapped.
- FINAL, on the code merged with struct-walls e6998ab (snap10): real player, all 79 places: 4,644 walks, 4,451 arrive, 107 at a lift shaft or a column, 86 fail (1.85 %), 0 page errors. Crossing test: 33,412 walks, 111 blocked (0.33 %), 52 at lifts, 78 steps over 0.7 m.
  The four more than before came with the merged walls (the same with the guard switched off; `xpass` at five tiles): 環七通り (-3849,-9493), 奥多摩あきる野線 (-60081,-13436), (579,-3993), (4219,-355), (9,1810), (-5272,-8433), (-32796,-782); three others are gone.
  Boots 東京, 新宿, 上野: 0 errors, 0 warnings, 0 failed requests, at most 91 draw calls.
