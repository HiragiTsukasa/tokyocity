# struct-fix-walls: fix round, retaining walls and the ground
Checkout `wt/struct-fix-walls`, branch wt-struct-fix-walls, start 1286ce8 (2026-12-27 09:30 UTC). Scratch: `/tmp/claude-0/s/543019230490/scratchpad/fw`.
Findings: (1) street bot 西新宿 3 / 歌舞伎町 2 against 0; (2) small closed pockets; (3) cost of js/wallground.js (奥多摩) and js/lowways.js (渋谷) in the cell worker.
## Log
- 09:50 Causes of the stalls at 新宿 and what was changed (Node checks pass, browser bot running):
  - (-5838,-944): a dune of 1 m in the street at the corner of a wall. The survey's chain ran back over itself for 0.2 m; in js/wallground.js such a loop put the high ground on the low side. `unloop()`: loops shorter than 3 m, spikes, double pieces and end pieces under 0.2 m go. Street level there 36.9 as measured, the parapet of the passage is gone with it.
  - (-5934,-1165) and (-5930,-1180): the ramp in the street was invented: a mapped tunnel (parking loop, layer -1) whose "measured" floor is the street above. js/lowways.js `THIN`: a tunnel whose floor lies at street level where two pieces of it meet is shut like those with unknown ends.
  - (-6209,-994): a stair without measured height (problem bit 32) was built 6.4 m upwards over the street and down again on the other side; it is the way down to the station. js/stairs.js `wayDown()`: with the map's subway entrance within 3 m of one end it goes down from there. Also 3 of 西新宿, 2 around 東京.
  - (-6063,-1370) 新宿大ガード: wall pier 48 m long square to the tracks, across the side street. js/spans.js `alongStreet()`: a wall pier crossed at a narrow angle is turned into the direction of the street.
  - 中央通り (35.69086,139.69466): not a fault of the game: the way is an underpass (rd.low 2), bot A asks without a height, bot B walks it.
- 10:10 Browser bots on this: 歌舞伎町 A 0 / B 0 (before 2 / 5), 西新宿 A 1 / B 0 (before 3 / 5); the one left is 中央通り, an underpass that bot A walks without a height.
- 10:20 Cost: js/lowways.js looks ways up by the place of their ends (`byEnds`), js/wallground.js `square()` rejects by box and stops when all is triangles. Same output (checksums of 67 tiles and cells at 5 places). Own CPU time of 9 cells: 渋谷 851 -> 678 ms, 奥多摩 about 820 -> 700 ms (noisy, machine busy).
