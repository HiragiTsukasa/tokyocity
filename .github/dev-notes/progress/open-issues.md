# Open issues seen by the coordinator (roadmap items 3-4)

Every agent of this stage: fix what falls in your files, otherwise report it as still open. All of them must be gone, or
explained, before the release. Pictures in `/tmp/claude-0/s/543019230490/scratchpad/tw/shots/`.

**State after terrain-water (2026-12-24, 13:05 UTC): items 1, 2, 3 and 7 are fixed, 5 is reached with a remark, 6 is fixed or explained, 4 is open (release gate).**
Numbers and limits: `terrain-water.md` sections 6 and 7.

1. **Tracks wave up and down** (市ケ谷, 御茶ノ水): FIXED. Every track has a smooth level of its own (js/tracks.js) and the ground is opened where it does not fit
   (js/beds.js). Gradient over 10 m, 95 %: 市ケ谷 15.4 → 2.6 %, 御茶ノ水 11.8 → 2.9 %; cross tilt 44 % and 38 % → 0. Not elevated: railways without a bridge in
   the map (東京駅).
2. **Seam between road and bridge deck** (市ケ谷橋, 聖橋): FIXED (e20cf75).
3. **Mountain streams below the valley floor**: FIXED (a8d4acb). Level minus the lowest ground within 5 m: median −0.3 to −0.55 m.
4. The closing checks of the real buildings: `terrain-buildings.md` section 7. CLOSED by the release gate (2026-12-25, `../verify-b.md`): all of them were made on the final code and passed.
5. **Main-thread cost of a cell**: REACHED, WITH A REMARK. The total work per cell stays higher than before this stage (average 9 → 49 ms, worst cell about 0.6 s,
   desktop), but it runs in steps of about 3 ms. Longest single step on the final code, nothing else running (`steps.js`): phone profile at 4x throttle 聖橋 50.0, 中目黒
   50.7, 市ケ谷 42.6 ms (target 50); desktop 中目黒 one step of 59.7 ms and all others below 16, 市ケ谷 17.6 ms (target 16). The one long desktop step sits at a different place of
   the code in every run, which looks like garbage collection but is not proven. The worker was not needed; js/water.js still has no three.js in it if it should move there later.
6. Known flaws: お茶の水橋 south end: closed, seen from five cameras. お台場: the green patches come from the software GPU of the test machine (4 subpixel bits; none left at
   three times the resolution); not checked on a real phone. 両国 and 中目黒 (−6000.6, 3949.1): the player was really stuck in both (0 to 0.02 m in 16 directions); there was no
   rescue. FIXED: he now frees himself after 0.8 s (js/player.js `_free`).
7. **Look of the small mountain streams**: FIXED. Sloping banks, grass above and stones at the water; walls higher than 3 m only at dams.
8. (found and fixed at the end) **Water level steps between map tiles**: wide tidal rivers read 1 to 2.7 m near their mouth where the nearest shore is a high quay, with steps up to
   1.8 m at tile borders. FIXED: 19,136 border points of 110 tiles, largest step 4 cm (a pool in 小金井).
9. (fix-models, 2026-12-25) **A few walls of real buildings are drawn but do not stop the player**: 32 of 14,500 rams from random places. Two kinds, both from the wall
   lines js/plateauworker.js makes: a) pieces shorter than 0.2 m get no line, so a round corner or column (a quarter circle of 0.6 m in 0.08 m pieces) is open:
   宮下公園 (−5986.9, 2128.9). Needed: chain the short pieces of one building into lines before the length is judged. b) only walls whose foot is within 1 m of the
   building's LOWEST floor get a line; on a slope a part of the building that stands 1.5 m higher has none: 宮下公園 (−6084.1, 2067.9), (−6060.6, 2037.1). The worker does not know the
   ground; it would have to send those walls as a second list with the height of their foot, joined per height (not with what is below, or a passage through a
   building would be closed), and js/plateau.js takes those whose foot is not higher than 1 m above the ground there.
10. (fix-ground, 2026-12-25) **Streets that are still tilted or stepped** after js/streets.js (`fix-ground.md`): 0.9 km of 400 km of main streets lean by more than 10 %, 0.17 km by
   more than 30 %. The reasons (e: beside the street, not in it), all of which need the real shapes of item 5, not another rule for the ground:
   a) two carriageways of different height whose drawn widths (estimates) overlap, so that there is no place for a bank between them: 多摩センター 35.63891,139.43815 (168 m, up to 26 %)
   and 35.63765,139.43844 (56 m, 48 %), 青山通り at 赤坂見附 35.67833,139.73707 (100 m, 42 %), the ramp to the bridge at 上野 35.72265,139.77913 (76 m, 43 %); (目黒 35.63264,139.70827: FIXED by the release gate, js/streets.js `_above`);
   the two side carriageways of 職安通り west of the JR tracks (−6108.7, −1862.5) and (−6085.8, −1884.2), 66 and 64 m: a truck there leans by up to 28° (the main carriageway is level, and the
   step lies where the 1 m data has the retaining wall). In all, a truck leans by more than 20 % on 0.6 of 311 km of lanes of main streets (before: 3.6 km).
   Needs the real widths. They exist: the survey's vector tiles (https://cyberjapandata.gsi.go.jp/xyz/optimal_bvmap-v1/{z}/{x}/{y}.pbf, looked at in z16) hold the road edges (layer `RdEdg`) and a width per
   centre line (`RdCL`, `vt_width`, in cm it seems, and a class `vt_rnkwidth`); at 職安通り the edges are 30.4 m apart. They would replace the guessed widths of all streets (WIDTH0, ONEW0 in js/tileworker.js);
   b) elevation data that does not know the street as the map has it (probably older): 目白通り near 飯田橋 35.70799,139.74215 (140 m, up to 51 %; new carriageways where the data has the old slope);
   c) an expressway deck that runs along the street, not across it, and that the data holds as ground: 目黒 35.63862,139.71687 (6 m too high). `_under` only finds decks that cross;
   d) ways narrower than 2.5 m have no level of their own: 奥多摩駅, 17 % of the stations lean by more than 8 %.
   e) a scarp at the back of a pavement or behind a building's front: the elevation tiles of zoom 15 (3.9 m) smear it, so a grass bank 2 to 3 m high stands before the ground floor of
   UENO3153 (上野 中央通り, (645, −3375)), where the 1 m data goes from 5.8 to 18 m in one step at the front. Needs the retaining walls of item 5 (or the 1 m data at such places).
   Also until item 5: ramps to an underpass that run within 6 m beside a street are filled up to it (中目黒の山手通り, 昭和通り, 多摩モノレール通り); other ramps end at the closed mouth of the
   tunnel; the foot of a bank beside a street is a grass slope of 3 m, not a retaining wall.
   (struct-heights, 2026-12-25) a, c: the street below or beside a viaduct keeps its own level where the data knows it (錦糸町 四ツ目通り 53 → 8 %, 代田橋 甲州街道 44 → 7 %). Still open: 目黒 (−4528, 4631), 43 % over 10 m where the 2号線 comes down between the carriageways.
   (struct-levels, run 2) 目黒 (−4528, 4631) FIXED (js/water.js `near`, js/streets.js `high`), 昭和通り (850, −194) FIXED; 代田橋 (−9667, 984) and 道玄坂 (−6250, 2604) are level with a wall beside them; 職安通り (−6109, −1862) level; 中目黒の山手通り (−6040, 4215) has a hump of
   1.3 m; d) the ground round 奥多摩駅 is level across (below 3 %). 多摩モノレール通り was not looked at. a) needs the real widths, as before.
11. (fix-loading, 2026-12-25, from review:fidelity) **Some mountain brooks lie on the hillside beside their valley** (奥多摩): the line in the map is up to about 10 m off. 80 of 260 points of
   the outlines lie more than 0.5 m above the lowest ground within 6 m, at most +11.6 m at (−61286, −15129), +9.0 m at (−60974, −14955), +8.4 m at (−61055, −14772). The median
   (item 3) is right, these are the outliers. Needed, in js/water.js before `_channel` / `_bed` cut the bed: move the middle line of a narrow stream (class LINEW) across its direction to the
   lowest elevation pixel within about 10 m, smooth the shift along the line (no jumps between neighbouring points), let it fall to 0 where the stream meets another water, a bridge deck or the
   border of the map tile (both sides must work out the same line), and use the moved line for the bed, the banks, the collision and the minimap alike.
   For roadmap item 8 at the latest.
12. (fix-loading, 2026-12-25, from review:fidelity) **Mountain forest has far too few trees**: about 14 per hectare around 奥多摩駅 (2,440 on about 178 ha), a real plantation has several hundred to more
   than a thousand. The ground of woods is now dark (no more mown hills), but the trees stand alone. For roadmap items 8 and 10: crowns as one closed instanced or impostor layer from about 40 m on,
   single trees (cedar and cypress, not only round crowns) near the player, density by land cover, and the same budget of triangles as now (js/props.js, `step` 8 m in woods).
13. (fix-tracks, 2026-12-25, from review:fidelity) **The edge of the embankment at 上野駅公園口 is drawn about 1 m too low over 3 to 4 m** ((831,−3676) −0.98 m, (836,−3683) −1.12 m, end of the loop road
   (813,−3639.6) −1.2 m). The track no longer pulls the plaza down; the data falls from 17.4 to 11.5 m within 5 m there and the ground has blocks of 7.8 m, so the edge becomes a slope that starts too early.
   Needs a retaining wall at the edge (item 5). The end of the loop road also drops because the service bridge that starts there (815.4,−3638.3) begins at the foot of that slope:
   js/water.js `abut` puts the end of a bridge back to the level of the street only if that street is at least 12 m long up to the next junction. 37 of 6,434 ends of bridges in 39 map tiles
   have a shorter one and drop by 0.8 to 5 m, for example 目白通り (−4842,−4182) by 1.6 m and (−3936,−5750) by 2 m. Tried: level from the junction on. Right for the streets, but footbridges
   then rise by a step of 2 m at their end, because only streets raise the ground with them; it needs the kind of the way in `abut`. Diff: scratchpad `fxt/out/abut_short_lead.diff`.
   (struct-heights) 上野駅公園口 (813, −3639.6): step on a way 1.46 → 0.40 m; (−3936, −5750): 1.37 → 0.17 m. (−4842, −4182) is OPEN and larger: a footpath meets the abutment of a bridge, 4.6 → 6.0 m within 2 m.
14. (fix-tracks, 2026-12-25, from review:walk) **お台場 (770.4, 5707.4)**: steps that the map has as a bridge cross a footway on the ground, 0.7 m above it with a slab of 0.5 m; whoever walks there goes through
   the slab with his legs. The real heights of the steps (item 5) decide whether one passes below or over them. The jump at the edge is eased.
   (struct-heights) the largest step within 2 m on a way there is 0.09 m now (0.15 before).
   (struct-levels) SOLVED: the stair stands at its measured height (12 m), about 7 m above the footway; one walks below it.
15. (fix-tracks, 2026-12-25) **Railways until item 5**: tracks on banks without a bridge in the map are lifted over a street by the rule of 3.5 m and may be up to 3.3 m too high there (`fix-tracks.md`, 05:34); short humps
   of up to 18 % at 秋葉原 (636…658, −2567…−2450); railway bridges have no piers; real underpasses that the map has as tunnels (浜松町, 大崎, 蒲田 環八通り and 多摩堤通り, 両国, 吉祥寺, 北野街道) are not dug out;
   the ground has spikes at the abutments of 駒込 (−1054.7,−6572.8) and 池袋 (−4455.9,−5915.7). Of 2,687 walks across a railway 12 on footways and service roads still end at a fence; 22 footways have less than 2.6 m below a track.
   A passage that runs lengthwise below a railway without a bridge in the map lies on the level of the track until that is about 0.8 m higher, then on its own: at 有楽町高架下センター商店街
   (−220.7, 573.9) that leaves a step of 0.6 m where the track begins to rise for the next street (new with the rule of 3.5 m; one gets round it within 3 m, the street bot counts it in its second mode only).
   The pedestrians of js/traffic.js walk through the piers of the expressways (js/world.js `cell.columns` has them).
   (struct-heights) measured heights now: 秋葉原 humps gone (steepest rail of 山手線・京浜東北線 14.8 → 5.6 %, at 上野), 有楽町 (−220.7, 573.9) 0.01 m; step on a way at 駒込 4.3 → 1.6 m, at 池袋 3.8 → 1.0 m: smaller, not gone. Underpasses mapped as tunnels: still not dug (struct-levels).
   (struct-dependents, 2026-12-27) people keep off piers (js/traffic.js, `World.barred`): they go round one inside the width of their pavement, else turn back. 40 s at okachimachi: 0 of the samples in a pier; 新宿大ガード 12 of 14,391 (the wall pier of 48 m at (-6084.6,-1364.7)), 有楽町 2.
16. (release gate, 2026-12-25) **Places where the ground is not at the level of the street** (two levels in one place, which a surface of one height per place cannot hold): 432 m of 6,000 km of streets in 110
   map tiles are off by more than 2 m, 1.6 km by more than 1 m. Ground too low (a dip in the street): 台場 (736, 6131) 3.0 m, (−11267, −12313) 2.7 m, 江戸川区 (10500, −214) 2.5 m, 柴又 (11998, −9097)
   2.4 m, 中川 (9037, −5788) 2.2 m, 隼町 (−2244, −64) 2.0 m; beside the underpass at 四面道 (−13777, −3025) 1.9 m. Ground too high (a lower street that is covered by the one above it): 汐留 (−786, 2159),
   環七 (−9616, 4292), 平和島 (−2097, 11125), 新河岸 (−10993, −12747), 中川 (9284, −5282). Item 5: the upper street becomes a deck, the lower one is dug. Program: scratchpad `tv/tools/miss.mjs`, `dips2.mjs`.
   (struct-heights) better: 新河岸 4.5 → 0.2 m, 台場 1.6 → 0.15, 江戸川区 1.4 → 0.3, 汐留 5.6 → 2.6, 環七 4.3 → 2.2. Unchanged: 柴又 5.5, 隼町 1.3. Worse: 中川 (9284, −5282) 2.3 → 3.9, (9037, −5788) 0.9 → 1.1 (the bank of a flyover beside a side street whose drawn width overlaps it: retaining wall). (Largest step on a way within 2 m; the total over 110 tiles was NOT measured again: `miss.mjs` does not run with the cell worker.)
   (struct-levels) unchanged at all the coordinates listed: none of them is a way that the structure data has below or above the ground, so nothing opens or lifts it there.
   (struct-levels, run 2, measured with the retaining walls that the game has) the main cause was the slope at the free end of a wall that ran across the street: fixed (js/wallground.js `own`). Dips and humps over 1.2 m on main streets of 26 map tiles
   79 → 53, counted by `humps.mjs`; about a third of the rest is the counting walker changing to another deck. Level now: 台場, 江戸川区, 高島通り, 四面道, (9037, −5788), 東京湾岸道路 (417, 6409), 蔵前橋通り (6246, −2434). Left: 汐留 (−786, 2159) 0.8 m dip,
   新河岸 (−10993, −12747) 1.2 m hump, 環七 (−9616, 4292) 1 m kink, 中川 (9284, −5282) 4 m hump below a flyover, 柴又 国道298号 (11998, −9097) 2 m step, 隼町 (−2244, −64) 4 m step among the tunnels of 三宅坂, 新大橋通り (704, 1240) 5 m dip where the dry canal
   has a bridge that the map does not have, 目黒通り (−5308, 5373) 4 m notch at the bridge over 目黒川, 青海 (834, 6067), 目白通り (−2254, −2982), and a hole beside the tunnel mouth at 王子 (5, −8316), where a street passes over the last metres of the tunnel.
17. (release gate, 2026-12-25) **Steps at the ends of footbridges**: 27 of 14,623 walks along a way over tracks, bridges and water meet a step of 0.7 to 3.5 m, nearly all of them where a footbridge or a cycle way
   ends at a bank or a quay (上野駅 (834, −3512), 築地大橋 (265, 2321), 池袋 (−5210, −5126), 有明 (1575, 6051)); 182 cannot be walked (22 streets, most of them minor ones in the mountains). Item 5 (stairs and ramps).
   (struct-heights) 71 of 26,697 now, up to 5.75 m: stairs that turn back over themselves, where the walker changes from one flight to the other (多摩センター (−30992.9, 6338.9), (−30889.6, 6567.4); 台場 (443, 6062); (3222, −6010.6)). The share rose from 0.18 to 0.27 %, and the largest ones are higher (3.5 → 5.75 m).
   (struct-levels) of 163 ends of raised footways at the eight places listed 137 meet a floor at their height; the 26 others end at a closed railing (上野 (873,−3545), (865,−3491), 築地大橋 (264.9,2321.3),
   池袋 (−5211.5,−5133.4), 有明 (1586.8,6085.6), 多摩センター (−30935,6541) …): most lead into a building, which opens with item 11 (interiors). `node .github/dev-tools/structures/levels/game/ends.mjs x,z`
   (struct-levels, run 2) 26 of 209 ends meet a closed railing. Crossing test with walls, 110 tiles: 33,415 walks, 107 blocked (0.32 %), 81 steps over 0.7 m (0.24 %; 105 before run 2).
   (struct-dependents) every flight at the four folding stairs named above is walked up and down (`structures/dependents/fold.mjs`); the largest step left is 0.64 m, at (-30889.7,6569.7).
18. (coordinator, 2026-12-25) **Humpy ground in the gaps between buildings**: behind 道玄坂 at (−6327.7, 2585.2) the paving between two houses is a dune of 1 to 2 m, where in reality there is level paving
   with a wall or steps. Item 5 (retaining walls, level lots). Picture: scratchpad `rel/shots/02_dogenzaka_down.png`.
19. (struct-shapes, 2026-12-26) **Raised walkways of the real models that still stand as walls** (audit J16). PARTLY FIXED. The pavement roofs (浅草 雷門通り) are open on frames since the work
   of struct-roofs. Raised walkways: `walkwayPiece()` of js/deckcut.js takes the model out, from the ground to above its roof, along a raised footway of the map where the model is the walkway itself (it reaches the deck or
   is a roof up to 4.6 m above it, and ends beside the way or goes on as a tower more than 5 m higher or a hut more than 2.5 m lower); the ground below is free (`Plateau._underWalk`). 品川セントラルガーデン: both bridges
   across the garden; 立川 8 runs, 八王子 4, 台場 3, 町田 2, 汐留 2, 多摩センター 2, 豊洲 1, 二子玉川 1 (16 places looked at, `struct-shapes.md` 10:00). LEFT: (a) the walk along the towers of 品川インターシティ: the
   line of the map lies 4 m beside the ledge of the model, so the game's deck stands in front of the wall of the ledge; (b) 都庁 都民広場 (35.69010, 139.69267): the curved block is the colonnade of the assembly hall,
   no way of the map; (c) 天王洲 and every walkway the map does not have as a bridge; (d) a covered walkway loses its roof with the block (八王子 south exit, the two bridges of 品川); (e) where two decks of the map meet,
   a piece of the model can stay between their runs (八王子: one upright slab of about 3 × 8 m).
20. (struct-shapes, 2026-12-26) **Measured piers in a carriageway of the map**: about 400 piers that were read from the real models or the survey (0.5 % of all columns) stand where the game draws a carriageway, because the map
   has no median there (首都高速1号上野線 over 昭和通り at 秋葉原: 41 of 66). They stay at their real place and get an island with a kerb, as the 825 columns that the data marks as standing in a median do
   (`island()` in js/spans.js); the cars of the street still pass through piers and islands (the traffic knows no piers). Columns that the data only assumes are moved under their deck or left out.
   One case is taken away: a column on the centre line of a street with traffic one way, or of a street too narrow to pass it on either side (the line the street bot walks), moves along its bent by 0.5 to 2.5 m, under the
   same cap, or is left out (`offLine` in js/spans.js; 道玄坂上: 5 measured columns of 首都高速3号渋谷線 on the lines of 玉川通り moved by 0.5 to 1.5 m, 秋葉原: 1). In the middle of a wide street with traffic both ways it
   stays: that is the median. Two more cases of the same kind: a measured wall pier that reaches beyond its deck into the street beside it ends 0.6 m before the line (新宿大ガード: 1.65 × 50.5 m under a deck of 42 m);
   an abutment is left out, drawn and as a box, where a street of the map runs through it on ground below its head (奥多摩あきる野線 35.80713,139.09835: the measured deck lies at 332.3 m, the street of the map at
   329.3 m; the step between the street and the bridge there is a matter of the levels, not of the shapes).
   (struct-dependents) FIXED for the cars: they go round piers and islands (`_dodge` in js/traffic.js). 御徒町 22 → 0 samples in a pier; 新宿大ガード keeps 22 of 11,186 (0.2 %): the wall pier leaves no room in the lane as it is drawn.
21. (struct-shapes, 2026-12-26) **Raised platforms cannot be reached, platforms on the ground are still the flat area of the map**: roadmap 12–13 (stairs, gates). From inside a station that a real model encloses the model is not
   seen (its faces are single-sided): the platform of js/platforms.js stands under the open sky there.
22. (struct-shapes, 2026-12-26) **Not built in roadmap 5**: sign gantries of the expressways (run 3 looked for data: OpenStreetMap has no gantry on an expressway in Tokyo, the national database of road facilities could not be reached; the names of exits and 425 `destination` texts exist in the map and would give the wording, not the places: roadmap 8), night lights (the game has no night). **Railway signals: built in run 3 where the map has one** (99 points in and around Tokyo, `js/signals.js`; 84 of them with three lamps by assumption; all other track has none; 8 mapped signs and 6 street signals of 都電荒川線 are not built). The rooms under the viaducts
   are closed since run 2 of struct-shapes (arches and old rigid frames: a blind wall in a paint tone of its own per bay; newer frames: a panel fence of 1.9 m; open where a street, a track, a path or water passes, across or along inside the viaduct),
   but they are fronts only: no shutters, no signs, no parked bicycles or cars, nothing inside (roadmap 7; interface `roomsBelow(cell)` of js/spans.js with `state` and `ring`; since run 3 a room with a car park, bicycle park or motorcycle park of the map in it has the state `parked` with `what` and `name` and no wall, a bicycle park in a frame behind the fence). A bay that
   reaches across the edge of a cell, and every room under a girder on single piers, stays open. Beside the tracks on a viaduct the cable troughs are drawn (their lids are the inspection walk); a walkway of its own is not.
23. (struct-shapes, 2026-12-26) **Platforms of raised stations beside a viaduct of assumed width**: FIXED in run 2 as far as the ground allows. js/platforms.js `planPlatforms()` lays a crossbeam under the floor every
   9 m and stands columns under it where the ground is free (no carriageway with its pavements, no track within 2.4 m, no path, no water, no house of the map); where no column finds a place the beam reaches out
   from the viaduct alone. The places of these columns are assumed. The detector of the audit (J07, its 60 places) after run 2: decks that nobody carries 56 plates at 17 places, 2,181 m² (the audit: 110 at 51, 69,734 m²), carried at the ends only 7
   (4,247 m²). Each case above 60 m² was looked at (`struct-shapes.md`, 14:40): plates cut by the edge of the detector's window with their piers outside it (下高井戸, 小菅, 六郷土手 …), monorail beams that its grid of 1 m breaks into pieces, footways and pedestrian decks of
   struct-levels (台場 (359, 6110) 344 m², (347, 6125) 139, 新宿 (−6116, −1081) 118, 上野 (824, −3556) 98, 渋谷 (−5862, 2591) 98 and four smaller), long real spans. None is a deck of struct-shapes without supports; the detector does not come to zero.
24. (struct-walls run 3, 2026-12-26) **Walls that a driven lane touches**: 23 places on 215 km of lanes in eight areas (walls/carwall.mjs; dogenzaka, kagurazaka, denenchofu, tama: 0; 等々力 around (-10770,8202): 12, most at the mouths of the 環八通り
   tunnel; 中川 5, 赤坂見附 4, 一之橋 2). A car clips the wall there. The wall stands where the survey has it, the widths of the streets are those of their class. Needs the real widths (point 10 a).
   Point 10 a itself: 赤坂見附 and the ramp at 中川 (9284,-5290) are FIXED (js/wallfit.js); 多摩センター 35.63765,139.43844 and 目黒 (-4528,4631) are not: the survey has no wall there.
   (struct-dependents) one more of the kind: 玉川通り (-6165,2700), the ramp of 首都高速3号渋谷線 comes down over the outer lane; cars run up to 0.75 m below its deck (most of the 1.8 to 2.1 % of samples more than 5 cm off at 道玄坂; before this stage's last part 4.75 %). Needs the real widths.
25. (struct-walls run 3, 2026-12-26) **Openings in the ground at stairs that are wider than the flight in them**: バスタ新宿 (-6114,-872), 代々木八幡 (-7047,1430); js/stairs.js. 387 m2 of holes in the 40 places of the J08 sweep, there before the walls too. Seen again by struct-shapes run 3 at 中目黒, as dark holes in the paving from 8 m: the ground is opened along the first steps of two stairs that go UP from the pavement, (-6176.5, 4118.5) 0.5 x 3.5 m and (-6183.5, 4126.1) 2 x 5 m; `cuts()` opens wherever the ground lies above a step minus 0.12 m, and the measured foot of these flights lies a few centimetres under the drawn pavement (tool `maskat.js` in `.github/dev-tools/structures/shapes/game/`).
   (struct-dependents) stairs measured without any rise open nothing any more, and a stair out of doors opens the ground only where it lies above the steps (js/stairs.js `dug`; 王子 72 → 7 m2, 赤坂 21 → 7.5). Scan with a control: `structures/dependents/holes.js`; numbers of 18 places in `struct-dependents.md`.
26. (struct-shapes, 2026-12-26, for struct-levels) **`World.inFootprint()` throws**: js/world.js, `inFootprint(x, z, r)` reads `y`, which it does not have (from ee2f122): a ReferenceError on every call. Nothing in the
   game calls it today. Not touched by struct-shapes.
   (struct-dependents) FIXED: `inFootprint(x, z, r, y)`.
27. (struct-shapes, 2026-12-26, for struct-levels / struct-walls) **新尾張橋 (35.66435, 139.7647)**: the street bot (bot A of `pass_all.sh shimbashi`) stalls at the west end of the bridge over 首都高速都心環状線 since the
   merge of 9724770 (not at 89cf588): heads of walls of the cutting (lines of `cell.barriers` with `run` 2 to 2.75 and tops at 3.9–4.0 m) cross the street there. No line of a room of js/spans.js is near. The same since the merge of 3edd551 at the mouth of 築地虎ノ門トンネル, 環二通り 35.66412, 139.75603 (bot A of `pass_all.sh shimbashi:35.6690:139.7600`): edges of the cutting and heads of
   walls (`bay` 0, with `y` and `top`) cross the dipping carriageway.
28. (struct-roofs, 2026-12-26, **J15, for roadmap 8**) **Covered shopping streets are open to the sky** (a few dozen: 中野サンモール, ハッピーロード大山, 吉祥寺サンロード, 阿佐ヶ谷パールセンター, 武蔵小山パルム …): their roofs are neither in
   PLATEAU nor in the map tile. Data: OSM extract `covered=yes`, `arcade=*`, `building=roof` along a street; else a list of names with start and end; width from the frontages (`fronts` in js/tileworker.js); height an
   assumption of 8 to 10 m. Code: a small file under `data/` and a builder in js/roofs.js beside `alongStreets` (it already places a pair of posts every 6 m along a street and leaves junctions free); new are the surface of the
   roof (vault or gable, translucent) and the name board. It belongs to the cell (js/cellbuilder.js / js/cellmesh.js), and gives way to a real model where there is one (大森, 蒲田, 佐竹). Check: share of the street under a roof at the
   five arcades (today 0 m of 1,790 to 2,810 m).
29. (struct-roofs, 2026-12-26, **J31, for roadmap 6**) **Buildings that have been pulled down** (東村山, the old station building 13213:28#1469; more after every rebuilt station): PLATEAU is a survey of one year. No automatic
   source. Data: a list of model ids checked by eye against the newest air photo of 国土地理院 (seamlessphoto, with its date), e.g. `data/gone.json` { "13213:28": [1469] }. Code: js/plateau.js where a tile gets its
   list of buildings (the worker returns `bld`): a listed one is taken out there (triangles, wall lines, height map), so that nothing later has to know it. Until then 13213:28#1469 stands as a roof on posts.
30. (struct-roofs, 2026-12-26) **What is left of tracks and streets through real buildings**: the list with coordinates is in `roofs.md`, "Tracks through real buildings", "Limits". The largest: 小川 (-27526, -6264), a tower
    of the map on a hidden podium; service roads that run into buildings (127 cases, left alone); ceilings under curved roofs that end in small steps.
31. (struct-roofs, 2026-12-26) **Opening the models of a large station takes more time on the main thread than before struct-roofs**, now in steps of about 3 ms: plateau update in all (ms while it loads, three runs each, before → now) 東京 440 to 456 → 619 to 680, 北千住 195 to 277 → 319 to 399, 葛西 151 to 193 → 244 to 308, 神田 168 to 225 → 226 to 287.
    Single steps over 8 ms still occur now and then (longest 18 ms; 23 before), at other places from run to run, in code that was there before (posting the survey, seating). To take the sum away, bands, cut and lining have to run in the
    helper worker: they need the triangles of the model, the height map of the tile, decks and platforms.
32. (struct-roofs, 2026-12-26) **Done.** What a model became depended on where one came from: the two editions of a tile number their buildings differently and openings were carried over by number. See `roofs.md`, "Two editions of a tile".

## From struct-dependents, run 3 (2026-12-27)
- Street bot 西新宿 3 and 歌舞伎町 2 (published release 0 and 0): ramps on the mapped middle line of a street; one can walk past at 2 to 5 m. Needs real street widths, or a decision of the release gate. Details and the rest of what is left: struct-dependents.md, the last entries.
- (struct-fix-walls, 2026-12-27) **Done.** Street bot 西新宿 and 歌舞伎町 are at 0 again. Not real street widths: four faults of the build (dunes at wall corners, a tunnel and stairs without a measured height built above the street, a bridge pier across a street). Details: struct-fix-walls.md.

## From struct-fix-shapes (2026-12-27)
- Cars jump at three joints where a way leaves a deck and goes on along the ground. お台場 (567.0,6171.8): the motorway deck ends at 4.71, the next piece lies on ground that is −0.70 there and
  rises to 4.78 at (573.6,6166.3): the slope of the quay in the height map. 東京湾岸道路 (394.9,6320.8): 1.96 m. 四面道 (-13679.3,-2579.2): 0.44 m. Needed: a way that leaves a deck keeps its
  height until the ground has come up to it (js/waysplit.js and the making of the decks in js/cellbuilder.js).
- 渋谷, 井の頭線 (-6159…-6200, 2527…2542): the platforms measured there (height 1.1 and 1.26 m above the rail) are drawn up to about 1.3 m from the middle of the track, nearer than a car body allows.
  The strips of the scan are too wide there; the edge has to be cut at the clearance of the track.
- 大橋ジャンクション: the ventilation building inside the ring (-7202,3327; top about 46.5 T.P.) keeps the guessed brick front with windows that js/plateauworker.js gives to models without photographs.
  For the exterior stage.
- Triangles at 新宿 on "low": the platforms on the ground (27,000), the bodies of the footbridges (16,000) and the stairs (25,000) are the largest shares left. Simpler bodies of bridges far away would need a second mesh
  per cell, thus more memory; not done.

## From struct-fix-walls (2026-12-27)
- **Stairs without any height in the data that still hang in the air** (about 20 of 4,616 stairs at 7 places): js/stairs.js builds the rise upwards from the lower end when the data give no level. Those with a station entrance of the map within 3 m now go down (`wayDown`). The others need their direction from the data (level of the ways they join). Finder: `.github/dev-tools/structures/walls/fix/nh.mjs`.
- **Bridge piers that stand across a street**: two at 新宿 (-6623.2, -854.9; -5835.2, -928.5) and about 9 of 60 bridges at 品川 and 大橋, mostly abutments on wide roads; people get past. js/spans.js `offLine`/`alongStreet` turns only walls that no trimming clears. Finder: `fix/piers.mjs`.
- **Walls that cross with different measured levels** leave 338 of 17,521 graph points at 4 places where the ground on the two sides of a corner differs by more than 1.5 m (366 before). Data, not the build: needs one level per crossing in the wall files. Finder: `fix/dis.mjs`.
- **Hole in the pavement over an underpass** (西新宿 中央通り × 東通り, 35.69086, 139.69466, two triangles of sky some 4 m wide beside the lid; there before this round as well): js/lowways.js opens the ground (`cut.quads`, out to `E`, up to 6 m beside the way) wider than the lid (`half + WALL`) covers, and `shoulder()` does not close the difference at the end of a lid of only 2.4 m that falls from 39.2 to 37.5 m. Look at `lid`, `shoulder` and the end faces there; then search all lids for sky from above.
- **Retaining walls are still about a quarter of the cell building in 奥多摩** (js/wallground.js `square`, `steps`, `graphSteps`): squares without walls are skipped already, faster sorting inside `square` brought nothing measurable (tried). Less work needs fewer wall pieces in the files (simpler lines on hillsides) or a kept graph per map tile instead of one per cell.

## From struct-fix-levels (2026-12-27, two rounds)
Solved: terraces (新宿サザンテラス and 117 more, js/terraces.js), steps inside carriageways at Shibuya, stairs without a body, holes at stairs and portals (js/skirts.js), ways out of stairs behind walls (js/wallways.js, js/stairfeet.js), walking
onto expressways and main lines (js/shutways.js), feet in the road at 飯田橋, `stairUp`, slopes from the end of a raised footway to the ground (js/leads.js), stairs down to a passage that were led up again (蒲田, 新宿西口), ways of the map laid over a
measured stair (秋葉原, 四ツ谷). The hole of 西新宿 中央通り × 東通り above (struct-fix-walls) is closed.
- **The camera in a wall** (audit F8): improved (js/world.js `wallAt`: sides of stairs, parapets, retaining walls), not gone: about 7 samples in 1,000 have something right before the lens (285 of 40,251; 300 before `wallAt`; player hidden 1,707 -> 1,507, view short 1,853 -> 2,382). Left: walls of real models met by a boom on a deck (国分寺, 秋葉原), the
  truss of the bus terminal at 新宿 (landmark, not in the collision), roofs over platforms. Tools: whonear.js and wkw.js name the mesh.
- **Platforms of the game have no opening for their stairs** (吉祥寺 (-16985.3,-2423.1): the last 1.2 m of the climb go through the slab): js/platforms.js `planPlatforms`. Belongs to the station interiors (roadmap 11 to 16).
- **Flat platform roofs that count as canopies are not cut over a stair** (亀戸 (5339.6,-1786.3): roof 10.2, stair 9.2): rules CANOPY_*, js/openings.js.
- **Walks that still end early** (about 13 of 752; 10 more end at the shaft of a lift, as meant): the wall of a real model stands on the walkway of the map at 豊洲 (2676.2,2884.6), a small real building of 3.8 m right before the foot of a stair at 蒲田
  (-4568.9,13123.2); two ways below the ground that overlap in a hairpin at 豊洲 (2642.8,2860.8); a deck beside the 2.6 m thick head of a retaining wall at 南大沢 (-35061.8,7469.9); a fan of 8 overlapping strips of one stair at 町田
  (-29054.9,15401.7); two decks measured apart at 昭島 (-36767.7,-3609.7), 錦糸町 (4244.6,-1778.5) and 日暮里 (330.1,-5252.1); a deck end 1 m over the ground beside a bank at 目黒 (-4638,5276.6) and 御茶ノ水 (-316.8,-2090.4).
- **新宿南口 (-5981.6,-857.9)**: a stair of the data under the terrace goes up to 38.4 m and down again to the street (36.4 m); from its street end the walk stops after 1 m of climb. 六本木 (-3319.1,2145.7): wall of a real model beside the head of a stair. 四ツ谷 (-3292.5,-468.6) is no fault: the way of the map comes along the wall, only the test comes through it.
- **Slopes and steps of 1 to 2.6 m** at the ends of retaining walls: 赤坂見附 (-2702,307), 六本木 (-3143,2055). The ground there is as the elevation data have it.
- **飯田橋: 20 of 3,910 floor samples have nothing drawn within 0.3 m**; hairlines of sky at the edges of openings: 8 rays in about 109,000.
- **Station stairs far below the street stand free in the void** (四ツ谷 (-3399.9,-471.0), 15 m under the street): they have steps and walls but no hall. Nobody gets there from the street (flood); only tests that put the player there see it.
- **The foot of the ramp at 箱崎 (1933.8,-105.6)**: one can stand under the first metres of the ramp of the expressway, not on it.

## From struct-fix-stations (2026-12-27)
Solved: posts of platform roofs through viaducts down to the street, platforms on the ground that end at a street below them (錦糸町), stations over tracks of which only the roof was left (日暮里), lids of walkways at the height of the hips at 新宿大ガード,
両国 and 上野. Rules: `../roofs.md`, "On viaducts and in halls"; checks: `.github/dev-tools/structures/stations/`.
- **108 of 469 posts at 54 stations still stand on the ground within 3.5 m of a raised deck** (高輪ゲートウェイ 37, 北千住 17 columns, 日暮里 (511,-5068) 13, 渋谷 10, 上野 5): no place on the deck within 4 m that is under the roof and 1.9 m from every track. Finder: `posts.js`. At 上野 (796,-3575) a piece of 201 m² of a roof cut for a walkway has only posts beside it.
- **Halls over tracks are empty**: floor, walls, ceiling at an assumed 4 m over the walkways, no gates, shops or lights, and sunlight falls on their floors (the ceiling throws no shadow). Roadmap items 11 to 16.
- **Single places** where a surface still lies 0.3 to 1.4 m over a walkway: 府中 3 of 960 samples, 立川 6 of 3,565, 聖蹟桜ヶ丘 4 of 306, a stair at 新宿 (-5929.3,-771.3) 12 of 2,211 (0.3 m). Finder: `wade.js`.

## From struct-fix-other (2026-12-27)
- **Roof of the real station model across a stair at 上野 (860.0,-3548.6), (863.7,-3552.7)**: it is drawn up to 1.1 m above the steps. People of the game keep away since 2026-12-27; the player can still walk into it. Read from the numbers, not proven: the stair of the map goes through a roof that belongs to a second copy of the same
  station model in the neighbouring map tile of the city model (seat 2.97 and 2.82, 0.60 m and 0.675 m cells); the height map of the copy has nothing there, so neither js/deckcut.js nor `Plateau.wades` knows of it. Needs one owner for a model that two tiles hold (js/plateau.js).
- **First start loads 0.4 to 0.7 MB and 28 scripts more than before roadmap 5** (finding of the structure review, minor). It is the code and the measured heights of the first map tiles, needed before anybody can walk; without a build step scripts cannot be joined. They are
  asked for in parallel (js/early.js, one `importScripts` in each worker).
- **js/plateau.js on the main thread per frame while tiles arrive, about twice the published figure** (finding, minor): every part is cut into steps of about 3 ms (`due()`), but one frame can hold a step of several parts. One budget for all parts together would even it out; see issue 31.
- **Wall textures in memory**: all walls share one array texture, so all layers have one size; smaller layers for the plain ones need a second array and a second material. The copies in page memory are gone since 2026-12-27 (js/meshers.js `hang`).
