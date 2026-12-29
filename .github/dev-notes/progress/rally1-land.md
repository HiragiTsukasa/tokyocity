# Rally, round 1, number 3: arriving at a station off the carriageway (branch wt-rally-land)

Game files of this branch = commit b2682d9: only js/ui.js and one line of README.md differ from the published version (33ae870). Tools: `.github/dev-tools/rally/spots.mjs` (all stations, no browser), `land.js` (in the browser).

## Cause
`_streetSpotSteps` (js/ui.js) offers, beside a street without a pavement, a place 0.9 m INSIDE the edge of the carriageway. 139 of 650 stations arrived like that, 恵比寿 and 祖師ヶ谷大蔵 among them.

## The rule as built (js/ui.js)
- `_settle` asks `_stationSteps` when the trip goes to a station (travel list, station on the map, getting off a train). Map points, landmarks, saved places, ?lat=&lon= and the first start keep the published rule. js/main.js is unchanged.
- `_stationSteps` takes the published place (`_streetSpotSteps`, unchanged for everybody else) and asks `_groundSteps(…, 40, 0)` whether walkers may stand there. If so it is kept exactly.
- `_groundSteps` refuses a carriageway, tracks (6 m, or tracks on both sides), stairs, platforms, water, houses and walls, ground under or on a bridge, a strip between two carriageways, a traffic island. If the published place is refused it takes the nearest good one within 40 m: pavement (its middle) or square; a footway if it is 8 m nearer; the ground 0.9 m outside the edge of a street without pavement if it is 30 m nearer. Never across a track on the ground, never shut in.
- Nothing within 40 m: around the station's point, 100 m, then 280 m (squares first; far from a street or behind the tracks last); then the street rule with places outside the edge (`beside`); then any open ground. No station needs this today.
- A moved arrival waits once more for its surroundings only if they are not loaded yet.

## All 650 stations, without a browser (real map and heights, without the real building models)
Run again on b2682d9 on 12/29; identical line by line to the run of 12/28 19:31. The published ui.js gives the same place as the "before" column at all 650.

| | published | repair |
|---|---|---|
| on a carriageway | 139 | 0 |
| pavement | 315 | 327 |
| footway | 134 | 183 |
| square | 35 | 41 |
| beside a street, outside its edge | 27 | 99 |

- 501 keep exactly the published place, 149 move: 139 off a carriageway, 7 from a pavement, 2 from a footway, 1 from beside a street. The last ten: strip or corner between two carriageways (品川, 北府中, 青山一丁目, 駒場東大前, 千川, 大門, 本所吾妻橋, 唐木田), on or right beside a stair (桜街道, テレコムセンター).
- New places of the 149: 73 beside a street, 51 footway, 19 pavement, 6 square. All found within 40 m; wider search 0, last fallback 0. Track between old and new place: 0.
- Moved by: median 3.6 m, 90 % within 22.8 m, farthest 36.1 m.
- More than 30 m (5): 高田馬場 36.1, 堀切菖蒲園 32.8, 松原 32.3, 阿佐ケ谷 32.0, 府中競馬正門前 30.4. Same reason: only the edge of a street without a pavement is nearer (about 2 m away), and a real pavement or square within reach is preferred to that. At 高田馬場 and 松原 the near edge is poor ground as well (slope or little room).
- Closer than 0.8 m to a carriageway edge afterwards: 52, nearest 0.3 m, none on it. 47 are published places that are kept (39 pavements, 5 footways, 2 squares, 1 beside a street); 5 are moved ones in the middle of a pavement narrower than 1.6 m (北府中, 沼部, 堀切菖蒲園, 下高井戸, 面影橋: 0.6-0.7 m).
- Search time, whole rule: 12/28 median 3.5 ms, 90 % 11-14 ms, longest 54 ms. 12/29 on a crowded machine (load 8-12): median 3.0, 90 % 13, longest 214 ms (大師前, where the published rule alone took 900 ms just before in the same run: the machine, not the search).
- The fallbacks, forced at all 650 stations: never a carriageway, track, stair, wall or water. Around the station's point within 100 m: nothing at 2, within 280 m: always a place. Any ground: nothing at 1.

## In the browser, phone size, published and repair (x, z in m; "road": m to the carriageway edge, below 0 = on it)
| station | published | repair |
|---|---|---|
| 恵比寿 (list, and off the 日比谷線) | -5173.78 3863.99 road -0.9 | -5171.93 3870.42 road 0.9, beside the street |
| 祖師ヶ谷大蔵 | -14258.05 4190.07 road -0.9 | -14257.01 4187.98 road 0.9, beside the street |
| 吉祥寺 | -16926.85 -2463.08 road -0.9 | -16926.85 -2473.08 road 6.4, square |
| 神田 | 306.89 -1169.61 road -0.9 | 286.64 -1165.90 road 2.5, paved footway |
| 新宿 | -5965.26 -1053.98 road -0.9 | -5949.25 -1059.70 road 3.6, footway |
| 上野 | 786.93 -3601.86 road -0.9 | 779.29 -3604.16 road 3.9, footway in the park |
| 高田馬場 | -5706.94 -3452.99 road -0.9 | -5671.63 -3445.29 road 1.0, pavement |
| 阿佐ケ谷 | -11930.45 -2655.56 road -0.9 | -11928.71 -2656.12 road 0.9, beside the street |
- Same coordinates and same heading in both trees: 千駄ケ谷, 浜松町, 東京, 渋谷, 池袋 (low and mid), 浅草, 秋葉原 (low). 新宿 was on the brief's list of stations that do not move; it did stand on a carriageway and moves 17 m. The first start at 東京駅 is the same.
- Low and mid give the same place and heading for the eleven stations run in both (恵比寿, 祖師ヶ谷大蔵, 吉祥寺, 神田, 新宿, 上野 and the first five that stay) and for the train. 0 page errors.
- Two pictures of each arrival in both trees (ahead, and down at his feet) were looked at: in the repair no foot is on a carriageway.
- 阿佐ケ谷 differs from the list above: with the real building models the published rule itself chooses another street there.

## The game's suites on this code
Controls 19 of 19, travel list 23 of 23, train 24 of 24, save 24 of 24. Failing data: boot, travel and play 24, real buildings 17 (together the 41), and the map sections, 13 and 35. No failure in the game.
- Map travel: all 81 different checks pass, run in two parts (54 and 45, the opening and closing are in both).
- The one FAIL of 12/28 ("Target page, context or browser has been closed", after 77 passes) was no check of the game: the run was cut off by the machine rule of 235 s per run before its last four checks. The published tree passes in two parts as well; its first part ended in a FAIL of my own making: I let it end on a refused point, so the map was still open when the script looked for the menu. The map library section was cut off by the same limit once; the missing part passed alone (7).
- behave.js: 東京駅 (mid) walking sum -9327, 90 of 98 ways, camera sum 9106.62; 渋谷 (low) -883825, 246 of 266, 10774.86: equal in both trees.
- All js files parse; hints.mjs ok (42 hints); ?v=9 everywhere.

## Cost (CPU 4 times slower, choice in the travel list until he can walk, three alternating pairs of 12/28 19:31-19:34)
| | published | repair |
|---|---|---|
| 恵比寿, s | 3.98 3.63 3.78 | 3.70 3.94 4.11 |
| 祖師ヶ谷大蔵, s | 3.53 3.76 3.64 | 3.78 3.69 3.77 |
| longest task 恵比寿, ms | 129 105 125 | 132 114 149 |
| longest task 祖師ヶ谷大蔵, ms | 54 56 74 | 60 86 66 |
- The ranges overlap; the middle values of the repair are 0.16 s and 0.13 s higher. Measured inside the arrival (CPU 4 times slower), the new search itself takes 15 ms at 恵比寿, 1 ms at 祖師ヶ谷大蔵, 11 ms at 神田, 25 ms at 高田馬場, in pieces under the dark screen. That does not explain more than a small part of the difference; three pairs on a shared machine cannot settle it.

## Open
- The decisive timing on a quiet machine (the coordinator's): more pairs were queued on 12/29 but did not get the browser.
- The list of 650 is without the real building models; with them a place can differ (阿佐ケ谷). 15 stations and one train arrival were seen in the browser, not all 650.
- 恵比寿, 祖師ヶ谷大蔵 and 71 others stand beside the street on plain ground, because no fit pavement or square lies near enough there (it would have to be less than about 30 m further away).
