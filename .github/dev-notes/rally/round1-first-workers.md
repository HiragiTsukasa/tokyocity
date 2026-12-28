# Rally, round 1: what the first two workers reported (2026-12-28, about 17:40 UTC)

## seat (finding 1): commit ec7c9ad648d1c2f76d0dd7f5966ce7e376f6576b, finished: False

### Report

Finding 1 (接地の吸着). Checkout: /tmp/claude-0/s/543019230490/scratchpad/wt/rally-seat, branch wt-rally-seat, not pushed. Pictures: /tmp/claude-0/s/543019230490/scratchpad/rally/seat/pic/, names end in _ref (before) and _wt (after). Log: .github/dev-notes/progress/rally1-seat.md. Everything named by her is repaired at the places I looked at. finished=false because of the leftovers listed under "open".

INSPECTOR
- .github/dev-tools/perf/seat.mjs, seatcore.mjs and seatpage.js look for lower edges that end 6 cm to 2.5 m over whatever is below, for loose bodies and for stair ends without a floor.
- Run over the same 112 map tiles before and after. Eight findings appear in both Node and the browser list; the pier and the wall below were confirmed in pictures. That run was made before the last changes to js/props.js and js/meshers.js, which it does not measure.

| Open lower edges | Before (bodies / m) | After (bodies / m) |
|---|---|---|
| walls, hedges, fences | 17,324 / 51,400 | 5,412 / 20,580 |
| railway viaducts | 442 / 6,186 | 174 / 3,046 |
| stairs | 1,509 / 4,847 | 522 / 538 |
| lifts | 122 / 1,053 | 2 / 2 |
| expressway, near part | 327 / 1,121 | 265 / 759 |
| footbridges | 1,206 / 7,749 | 1,029 / 7,350 |
| road bridges | 968 / 8,216 | 909 / 7,963 |
| houses | 61 / 78 | 61 / 78 |

CAUSES AND REPAIRS (rules for all of Tokyo, no place written into the code)
1. Piers. The data gives the measured ground, but the game's ground is levelled lower for streets; at 渋谷 a pier hung 1.4 m in the air. js/waysteps.js seatOf now takes the lowest drawn ground under all corners and side middles. js/spans.js (piers, plinths, arch fronts), js/footways.js and the lifts go 0.4 to 0.6 m below it. Pictures v_c5, f1_1a.
2. Low decks and platforms. Sides of decks with less than 1.7 m of air below, and of platforms with less than 2.3 m, now go into the ground (spans.js sole, platforms.js footOf). No close-up picture of this one, only counts.
3. Retaining walls, hedges, block walls and fences beside tracks go down to the ground (js/wallfaces.js rooted and behind, js/cellmesh.js buildFence). Picture v_w5: one wall had hung 1.05 m over 26 m.
4. Stairs (js/stairs.js). The side beams were open from below and are now closed underneath and at both ends (v_b7, v_b8). Ends that hung 0.3 to 2.3 m up before or inside a house get a 1.2 m landing on a solid base, for example the platform stairs at 新宿 (x_s1, x_s2).
5. Box shop at the scramble. Its wall did reach the ground, but the shop picture started again below the floor, so a strip of signboard showed under it and it looked afloat. Fixed in the facade shader, js/meshers.js. Pictures k_2a, k_2c.
6. Rooms under viaducts now close up to the real slab (js/railhouses.js closeUp). Slits over 0.5 m in five tiles: 28 before, 7 after. My two street views of this (x_x1, x_x2) show no visible difference.
7. Street trees had no bed at all. They now get earth level with the pavement in a stone frame, fitted to the room there and never on a carriageway (js/props.js bed). Pictures t_t1 to t_t4.
8. Poles without wires were a fault, not a rule: wires were made per street record, and the map cuts streets at junctions and cell borders. Row ends are now joined up to 36 m, not over houses or main roads (js/props.js join).
   - Poles without a line to another pole: 渋谷 180 to 44 of 606, 恵比寿 141 to 30 of 567, 祖師ヶ谷大蔵 157 to 23 of 716. Pictures t_p1, t_p3, t_p4.
   - Kinds of posts in the game: utility poles (the only ones with wires), street lamps, signal posts, bus-stop and sign posts. All already stood 0.3 to 0.6 m deep.

CHECKS
- Every js file parses. hints.mjs ok. Join test 10,287 of 10,287, run before the final edits; js/struct* and data were not touched.
- behave.js at 東京駅 and 渋谷: routes 90 of 98 and 246 of 266, and the camera sums, are the same as before. Cars and walkers differ only by chance.
- near.js at 渋谷: 0 cells without their details.
- Crossing test at 7 places: 12 blocked and 8 jumps, as before.
- Stair walks at 6 places: ok 308 to 313, wrong level 13 to 8, blocked unchanged.
- Air sweep at 7 places: 1 before, 1 after (run before the low-deck and platform change).
- Cell checksums, 192 cells: ground, surface, water and houses are the same. Changed: elevated 132 cells, roads 29 (fence feet only at 渋谷, where I compared the corners), buildings 5, record 8, ground mask 2 (I put these down to the longer stair ends, not looked at one by one).

COST
- Cell worker CPU for 192 cells: 39.51 s to 39.61 s (+0.3 %).
- Raised structures: +0.09 % triangles at 東京駅, +0.08 % at 渋谷.
- In view at 中: 渋谷 between -0.8 and +1.1 %, 東京駅 +2.0 % in the last run. These differ by 1 to 2 % from run to run because the number of loaded pieces varies. No draw call is added by the code.
- Per tree 4 triangles. Wire segments in view rise by about half in residential districts (3,484 to 5,308 at 祖師ヶ谷大蔵) and double at 渋谷 (2,456 to 5,124, measured with the longer 48 m links).

WHAT ELSE CHANGES FOR THE PLAYER: more wires over side-street junctions, tree beds, solid bases under some station stairs (they also stop walkers).

### How to check

Open the published game on a phone. Each place can be reached from the travel list by the name given, or directly by adding the address ending to https://laxiel.com/tokyo-walk/

1. 渋谷 (桜丘側), ending ?lat=35.65786&lon=139.70207 : look south-west under the expressway. The concrete pier must stand on the ground with its footing. Before, it ended about 1.4 m in the air.
2. 渋谷 (桜丘側), ending ?lat=35.65786&lon=139.70008 : look at the footbridge stair from below. Its underside is closed, no sky shows between the steps and the side beams, and its foot stands on the ground.
3. 渋谷 スクランブル交差点, ending ?lat=35.65960&lon=139.70041 : the small box shop beside the crossing. A plain wall foot meets the paving. Before, a strip of its red and yellow sign showed under it.
4. 渋谷, ending ?lat=35.65684&lon=139.70129 : the street tree on the pavement stands in a square of earth with a light stone frame. Then look at the pole at the junction to the west: wires now run to it.
5. 新宿, the tracks and platforms on the south side, ending ?lat=35.68963&lon=139.70123 : the stairs coming down stand on concrete bases instead of ending above the ground.
6. 祖師ヶ谷大蔵, ending ?lat=35.6433&lon=139.60907 : look west along the street. The poles are joined by wires across the junction.
7. Ending ?lat=35.65261&lon=139.68525 (west of 渋谷): look north at the stone wall behind the grass. No sky shows under it.

### Open

- Stair ends without any floor within 3 m: 133 feet and 154 heads in the 112 tiles (131 and 153 before). Many lead into real building models or houses that the inspector does not have. Ends more than 2.3 m above the ground are not changed. Not checked one by one.
- Remaining open edges in the counts: the ones I looked at were steps in streams whose foot is under water (the tool does not count water as ground), copings and slab edges with a wall set back below, and bridge edges with more than 1.7 m of air. The rest of the 5,412 was not looked at.
- Poles still without a line to another pole: 97 of 1,889 at the three places (478 before). No other pole is within 36 m, or a house, main road or viaduct lies between. Wires still run over the open space at スクランブル交差点, because the game places utility poles there; in reality the lines there are probably underground. I did not remove poles.
- Small loose pieces of real building models in the air at 渋谷 (11 pieces, around (-6031,2760), 20 to 30 m up) were found but not looked into or changed.
- Rooms under decks: 7 slits over 0.5 m remain in five tiles, mostly houses with a measured lower roof or under a deck the data does not have.
- 東京駅 triangles in view at 中: +2.0 % in the last run, just at the limit; the figure varies by 1 to 2 % between runs. If it must be lower, the tree beds are the part to thin out (506 there).
- Not repeated on the final commit: the 112-tile count, sweep.mjs, behave.js, near.js, stair walks and the crossing test ran before the last change (tree bed from 10 to 4 triangles, js/props.js only); the join test and air sweep ran earlier still. The cell pictures of 恵比寿 and 東京駅 show no seating fault before or after.
- No measurement on a real phone; frame time was not measured, only triangles, draw calls and worker CPU.

## arrive (findings 3 and 4): commit e96e8866148e65159c7207d94459d900630ef1f2, finished: False

### Report

Branch wt-rally-arrive, not pushed. Log: .github/dev-notes/progress/rally1-arrive.md. Game files changed: js/ui.js, js/main.js, js/world.js, js/camera.js; also README.md (two lines) and tools in .github/dev-tools/rally/. All js files pass node --check, hints.mjs passes, the address query stays ?v=9.

FINDING 3, PLACE OF ARRIVAL
Cause: js/ui.js `_streetSpotSteps` knew no squares. For a street without a pavement it offered a place 0.9 m INSIDE the carriageway edge.
Repair: new js/ui.js `_stationSpotSteps`, used for the travel list, for getting off a train, and for the very first start (js/main.js). Order: square, middle of the pavement, footway, ground beside the road (0.9 m outside it). Carriageway, tracks, stairs, platforms, water, walls and places under or on bridges are refused. If nothing is found, the old rule applies.
Direction he looks in: rule unchanged (the most open of 16 directions, with room behind him).

Counts over all 650 stations (tool without a browser), before -> after:
- on the carriageway 139 -> 0
- square 35 -> 113
- pavement 315 -> 341
- footway 134 -> 145
- beside a road 27 -> 51
Distance from the station: median 22.1 -> 21.6 m, 90 % 39.9 -> 45.1 m, farthest 109.5 -> 108.5 m. Search time: median about 17 ms, 90 % 35 -> 44 ms, worked off in pieces; one single search showed 1984 ms, which I did not look into.

In the browser:
- 恵比寿, 祖師ヶ谷大蔵, 吉祥寺 and 神田 stood on the road before (0.9 m inside the edge). 恵比寿 and 吉祥寺 are now on open paved ground, 祖師ヶ谷大蔵 and 神田 on the pavement.
- The first start, 恵比寿 and 祖師ヶ谷大蔵 gave the same place in every start, low and mid quality.

FINDING 4, CAMERA
Cause: js/camera.js `_clear` asked almost only for the outlines of houses. It never asked for:
- canopies and upper floors of the real models
- beams, arches, stairs and station roofs of viaducts
- hedges, parapets, fences and deck edges at a low angle
- map houses that begin above the ground
Repair: the camera now tests five lines against the real faces around the player (class `Faces` in js/camera.js). js/world.js keeps the low faces of viaducts for this (`_keepFaces`), plus `shuts` and `hangs`.

Browser counts, 16 places, same test spots before and after, something in the middle of the view:
- standing, right after being put there (6,912 views): 426 -> 3. At a corner of the lens: 93 -> 24.
- walking (7,680 views): 456 -> 4. At a corner: about 75 -> 10.
Standing, by place: 東京駅 148 -> 0, 恵比寿 80 -> 0, 有楽町 50 -> 0, 秋葉原 49 -> 0, 上野 40 -> 0, 渋谷 under the expressway 14 -> 0, 中目黒 14 -> 0, 渋谷 footbridge 13 -> 2, 日本橋 8 -> 1, 浅草橋 8 -> 0, 桜丘 2 -> 0. 祖師ヶ谷大蔵, 世田谷, スクランブル, 新宿西口, 奥多摩: 0 before and after.
Rests:
- 渋谷 footbridge: thin open rails; the player is seen.
- 日本橋 (1 standing, 2 walking): the landmark's own model, which the camera does not test.
- 東京駅 (2 walking): a pocket under stairs with a 3.1 m ceiling.
- Corner cases: thin rods and edges, or a rail he touches.
First 6 s after arriving at 東京駅 on a slowed line, mid quality: 23 pictures, 0 faults.

COST
- Camera per frame: about 0.03-0.08 ms before, 0.05-0.15 ms now.
- Collecting faces: 0.06-0.2 ms (most 0.64), about every 5 m of walking.
- New cell: 1-20 ms once warm (up to about 110 ms cold), split over frames; the longest single piece I measured was 13 ms.
- Memory: 0.6 MB at 東京駅, 1.1 MB at 新宿.
All on this machine, not on a phone.

PICTURES (in /tmp/claude-0/s/543019230490/scratchpad/rally/arrive/pic/)
- sheet3.jpg: arrivals, top before, bottom after
- sheet1.jpg: first views at six places, before and after
- sheet2.jpg: camera faults before, plus the 渋谷 footbridge rest
- single files: ref_land_ebisu.jpg / me_land_ebisu.jpg, ref_land_soshigaya-okura.jpg / me_land_soshigaya-okura.jpg, ref_start.jpg / me_start.jpg

WHAT ELSE CHANGES FOR THE PLAYER
- At many stations he stands somewhere else than before, sometimes farther away (新宿 93 m, 品川 109 m).
- At 恵比寿 he now stands under a high canopy.
- Close to walls and under viaducts the view goes to his own eyes more often: 419 -> 585 of 6,912 standing views.
- The camera moves back out 0.2 s later and stays at least 0.5 m above the ground (was 0.35).
- Map taps, landmarks and restored saves keep the old rule for the place; the camera change applies there too.

GAME'S OWN TESTS (phone size)
- Travel list 23/23, map travel 81/81, train 24/24, save 24/24.
- Controls 18/19, twice; the reference has 19/19. Reason found: the test runs from the first start, which has moved about 10 m, and now ends at a house wall. The controls are not at fault and I left the test as it is.
- Failing data: 88 of 89, 40 of 41, 17 of 17 checks in three runs. In the first two the test browser was suddenly gone once each, in different parts; each part passed in another run.
- behave.js 東京駅 mid and 渋谷 low: walking sums the same as the reference (-9327, -883825). Camera sums 9106.62 -> 8791.38 and 10774.86 -> 10616.1. Camera inside a wall 7 -> 2 and 6 -> 4. 0 errors.

### How to check

After the coordinator has published it, on the phone:
1. Open the game with no saved place. You should stand on the open square at 東京駅.
2. Menu, travel list, 恵比寿駅. You should stand on paved ground, not on the road. Turn the view all round, also from low down and from high up: no roof, hedge or wall should cover the picture.
3. Travel list, 祖師ヶ谷大蔵駅. You should stand on the pavement beside the road, looking along the street.
4. Travel list, 神田駅 and 吉祥寺駅. You should stand on the pavement or open ground, not on the road.
5. Travel to 上野駅, then back to 東京駅. Look at the very first picture: you should see the player and the square.
6. At 東京駅 walk towards the tracks and under them, turning the view. The camera should come closer in front of beams and walls. In very narrow places you see through his own eyes.
7. Travel list, 有楽町駅 and 秋葉原駅. Walk under the railway and turn the view at three heights. No beam should stand between you and the player.
8. Take a train one stop. You should get off on a square or pavement.

### Open

1. Her exact 東京駅 picture (camera inside a wall right after returning) was never reproduced, neither at normal speed nor on slowed lines. I repaired the faults found there under and beside the tracks, but cannot prove that hers was one of them.
2. Not repaired: on a raised footway that runs through the outline of a map house, the camera can still go into that house. Seen in the tool without a browser near 東京駅 (-56,-68), 渋谷 (-5951,2529) and 秋葉原 (586,-1895).
3. Not repaired: the models of landmarks (seen at 日本橋) are not tested by the camera.
4. In the tool without a browser, the drawn ground is up to 0.9 m higher than the height the game uses at one spot each in 新宿, 飯田橋 and 上野; a low camera can dip into it there. The same check also showed such ground hits before my change.
5. The camera changes direction (in or out) more often while walking at 恵比寿 (26 -> 47 in 64 s of walking) and 上野 (25 -> 42), under roofs of real models. Not judged by eye in motion.
6. The last small camera change (a shortened view is checked against house corners once more) came after the game's own tests and after behave.js 東京駅. After it I ran behave.js 渋谷, the camera tool at five places in the browser, and the tool without a browser; the game's own tests were not repeated.
7. The test browser vanished once in each of two failing-data runs. Cause unknown.
8. Nothing was measured on a real phone.
9. 7 stations lie more than 80 m from the station point (浜松町, 品川, 新宿, 高田馬場, 池袋, 上野, 新整備場).
10. For the colleague who builds the meshes: the worker could deliver the low faces of viaducts ready made; js/world.js does it on the main thread now.
11. My throwaway scripts and test copies (suite/, gate/ and some .mjs/.js files) are still in my scratch folder /tmp/claude-0/s/543019230490/scratchpad/rally/arrive. The clean-up command was blocked by a safety check and I left them. Nothing of this is in the repository.
