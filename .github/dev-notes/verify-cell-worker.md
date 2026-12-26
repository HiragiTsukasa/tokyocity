# Release gate: map cells built away from the main thread (`wt-cell-worker`)

One independent gate, 2026-12-25 / 26. What was built: progress/cell-worker.md. Log of the gate: progress/cell-worker-gate.md. Tools: `.github/dev-tools/cells/gate/` (paths of the scratch folder in them).

## 1. Review of the code

Read: every changed line of js/ and index.html, and every moved function beside its old form (`mdiff.py`). Order of messages, cells dropped or replaced while the worker builds them, restart and
fallback, disposal: no fault found. Fixed:

- js/props.js: name signs of stations came only after the street furniture of every cell in sight, at 4 ms a frame (the published version makes that behind the loading screen). Now a station whose surroundings
  (110 m) are complete gets its sign first (`_signFirst`): 東京 by picture 29 instead of 86; same places in the end.
- js/helper.js: the helper worker was given up for good when its 30 s timer came late, e.g. after the phone had been in a pocket. A timer that comes late now asks again.

Accepted, as before: heights beyond the standing cells are those of the nearest known pixel (hidden by the fog); a lost WebGL context reloads the page.

## 2. The roofs release in the worker code (merge)

- `Plateau._survey` of the roofs release is `survey()` in js/openings.js (helper worker). It asks back twice where it has to: `{ need: 'model' }` (the triangles) and `{ need: 'rails', bed }` (the height of the
  rails under the model, which only the page knows).
- What stands under a roof is worked out by `posts()` in js/openings.js, in the helper worker too (`postsJob`, `postsAll`). On the main thread, as in the roofs release, it took 0.63 to 1.12 s in all at 東京 and
  0.13 to 0.23 s at 八王子 on the busy test machine, single steps up to 0.2 s; now 30 and 22 ms. The posts of a storey over a street with tracks beside it stay on the main thread.
- A tile whose meshes are replaced takes posts, lids and moved shelters along (`_preopen`); the frames are made anew for the new meshes.
- A model that has to be judged again because the ground under its tracks has changed is asked for again also when an answer about it is under way (`look.skip`).

Same openings as the roofs branch (`cuts.js`, `cutcmp.py`: kind, cells, heights, seats, rails, wall lines, posts, beams, frames, lids, moved shelters): 10 stations (久我山, 中野, 大森, 八王子,
三鷹, 東京, 渋谷, 浅草, 北千住, 赤羽), 160 openings, 1,605 posts: 0 different, decided anew once all of the map is there (`RE=1`). Without that, the posts of one model each at 3 stations were a few cm off (order in which the
map comes in). Without a helper worker (`NOHELP=1`; 大森, 東京, 渋谷): 0 different.
Replaced meshes (`cells/reopen.txt`, 60 s wait): on the final code 八王子 24 openings with 18 roofs on posts and 3 moved shelters, 東京 24 with 20: 0 different.

## 3. Same map as the published state

12 places (東京, 渋谷, 道玄坂, 御茶ノ水, 歌舞伎町, 中目黒, 隅田川, お台場, 上野, 市ヶ谷, 八王子, 奥多摩), in the browser (`dumps.sh`, `cmp.py`), against the roofs release (v6): 208 cells, 44.8 million mesh values,
1.18 million samples of height and collision. The published code itself gives results that depend on the order in which the cells are built (footings at cell borders, order in `collide`), so the order of the new code was
played back in the published code (`mkorder.py`). Then: 11 places identical in heights and collision; at 市ヶ谷 321 of 14,641 heights differ by 0.02 mm at most, collision identical. Drawn meshes differ in 8 cells:
`elevated` by 3.4 mm at most (`elev.py`), at 市ヶ谷 also `ground`, at 隅田川 also `roads` (size of these two not measured apart). The game itself allows 5 cm before it builds a cell again.
Whole scene at 東京, quality high (`scenecmp.js`, `scdiff.py`): same objects, 165 / 164 draw calls.

## 4. Regression

| Check | Result |
|---|---|
| Boots, phone and desktop at 6 places, plus low and lite | 16 complete, 0 errors, 0 warnings, pictures looked at (a 17th, 渋谷 low, was cut off by the gate itself; it passed on the state before the posts moved); 6 again on the final code: 0 |
| Controls phone / desktop | 19/19, 23/23 |
| Street bot, stalled streets (丸の内, 銀座, 西新宿, 歌舞伎町, 渋谷, 世田谷, 八王子, 奥多摩) | 0, 0, 0, 0, 2, 0, 0, 1: as published |
| Ramming 歌舞伎町, 道玄坂 | 12/12, 12/12 |
| Travel by list / by map | 23/23, 81/81 (*) |
| Train ride, saving, outages | 24/24, 24/24, 89/89 |
| Memory | 31/31 (**) |
| Workers, order of messages, thrown from place to place (`stress.js`) | 34/34, 16/16, 10/10 |
| Air sweep, 438 places | 0 errors, nothing hangs in the air that did not before |

List, map, ride, saving, outages, memory, workers, `stress.js`, air sweep: on the final code. Controls, bot, ramming: on the state just before the station signs were moved forward (that change is in js/props.js alone).

(*) "a double tap zooms in" failed in 2 of the 5 map runs of this gate while other checks ran. js/mapview.js is the same as published; 66 double taps on each version side by side: 0 missed on both. The taps of the tool arrive
about 0.3 s apart, close to the limit of the map library on a slow machine.
(**) one run of the state before counted 3 scene objects more (328, 331) after the map; not on the final code.

The air sweep (`gates/air-sweep`) reads the state of the map from the page; it had to learn the names of the new code, and that street furniture now follows in steps (it finishes it before it measures).

## 5. Costs (both versions one after the other on the same busy test machine; time of the main thread itself)

| Main thread | v6 | v7 |
|---|---|---|
| Start until one can walk, 東京, phone, mean of 3 | 2.41 s | 0.69 s |
| the same, 八王子 | 1.96 s | 0.64 s |
| Walk of 300 m in 渋谷, CPU 4 x slower, two runs each, map (`_tick`), ms per cell | 141, 119 | 17, 18 |
| the same walk, all scripts, s | 8.0, 7.6 | 6.2, 7.2 |
| the same walk, upkeep of the real models, ms per cell | 171, 156 | 122, 200 (no gain shown) |
| the same walk, longest single step of map / models / street furniture (one run each), ms | 17 / 35 / 30 | 18 / 33 / 36 |

The machine was never quiet (load 4 to 13 on 4 cores, other work on it): the two versions ran in turn, and the figures are the time of the main thread itself, but they move by 10 to 20 %. Nothing was measured on a real phone.
Measured before the station signs were moved forward (which changes the order of the work, not its amount).

## 6. Version

Published: 1f52d84, `?v=6`. This release: `?v=7`, 161 times in index.html, js/ and css/, no other number (`grep -rhoE '\?v=[0-9]+' index.html js css | sort | uniq -c`); the map check also reads it from the requests.
