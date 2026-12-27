# struct-fix-other: loading, cost, people, credits, texts (fix round)
Checkout `wt/struct-fix-other`, branch wt-struct-fix-other, from 1dd8440 (2026-12-27 14:40 UTC). Scratch `/tmp/claude-0/s/543019230490/scratchpad/fo` (base = 1dd8440, old = published main 74a3aff, tools = copy of rperf/tools).
struct-fix-levels is still at work (run 3) and will push once more: merge it before the end, then raise ?v=7 to ?v=8 everywhere.
## Log
- 14:55 js/structdata.js: requests end only after 20 s without a byte, `within` waits as long as the file arrives (at most 15 s), `drop` stops a request nobody wants. js/tileworker.js: grid instead of n x n in guessHeights. js/skyline.js: asks again after 30 s.
- 15:10 `join/test.mjs` has cases for slow, dead and unwanted requests (10,287 of 10,287). Tile worker: grid in guessHeights, both sides of a street in one pass (`reach2`), js/skirts.js scans rows outside its generator; checksums of 9 tiles and 4 places of cells
  equal to 1dd8440 (`fo/tools/sums.mjs`). Best of 4 to 6 on a quiet machine, ms, old / before / now: Tokyo 307/423/433, Shibuya 362/594/433, Koenji 488/2141/566, Nakameguro 429/981/506, Setagaya 411/730/466.
- 15:12 js/meshers.js lets go of the painted texture sets once they are on the graphics card (22 + 7 MB). Credits and texts in index.html and README done.
- Two other agents (levels, stations) work at the same time, load 20: browser runs take several times as long. People on decks: `fo/tools/rw/traf2.js` (names what is drawn under each case) → `fo/out/tr2.log`.
- 15:15 Trip Tokyo -> Shinjuku at 400 kbit/s (fo/out/slow1.log): data/struct/14_14549_6451.bin (124,723 bytes) arrives whole, no request cut off, the tile is built with its data at the first try (before: cut off after 22 s in 2 of 2 runs).
- 15:20 People (js/traffic.js): `_void` (the way is said to be in the air, but no deck carries it: stairs of the map that were not built), `_sunk` with `wades()` of js/plateau.js (the lid of a real model 0.35 to 1.8 m above a deck), the opening of a stair
  under a way on the ground, 0.35 m from the edge of a deck (railing). Nobody starts there, whoever comes there turns.
- 16:20 Merged levels and the removal of the station name signs. All files at ?v=8 (300), tools too; `vercheck.js` passes (EXPECT=v=8). **Whoever merges after this: new lines must say ?v=8.**
- People, 60 s at each place, looks at a walker with 0.3 m or more between feet and what is drawn / all looks: 上野 1/1,580 (review 206; this evening before the fix 104 to 236), 新宿 3/1,581 (83 before), 立川 3/1,584, 代田橋 2/1,583, お台場 0/1,584, 秋葉原 19/1,583, 渋谷 and 多摩センター 0.
  What is left are mostly shoulders at a railing (1.1 m), see also the roof at 上野 (open-issues). Tool: fo/tools/rw/traf2.js.
- Skyline: first request made to fail -> asked again after 31 s, there at once (fo/out/sky.log). Memory, 2 rounds over 新宿, 渋谷, 世田谷, 東京 (long.js), page + workers in round 2: published 252, 1dd8440 301, now 272 MB.
- 17:00 CPU of the workers, 4 tiles cold / 9 cells, best of 3 in turn, ms, published / 1dd8440 / now. Tiles: 東京 1604/3054/2365, 渋谷 1771/3706/2697, 高円寺 2304/6286/2992, 中目黒 2160/5273/3003, 奥多摩 295/514/525. Cells: 東京 2263/2199/2035, 渋谷 1303/2278/2057, 高円寺 792/929/994, 中目黒 1405/2091/1872,
  奥多摩 822/1874/1860. What is left over is work that the published version does not do: heights matched to ways, more stairs, walls and decks.
- Last people check on the final rules: 上野 1, 代田橋 0, お台場 0, 多摩センター 3, 渋谷 0 of about 1,580 each. Street bot: 渋谷 1 (allowed 3), 西新宿 1 = 中央通り, the known underpass (rule A; rule B 0), no page errors.
- Boots with 0 errors: 東京 and 上野 (phone), 八王子 (phone, low), 新宿 (desktop, high). Credit line looked at on phone (two lines, clear of the buttons) and desktop. 新宿 desktop high settles in 355 s with the software renderer, 323 s before: not new.
- 17:20 The push met the station fixes; merged, no conflict, 301 x ?v=8. On the merged tree: boots 東京, 上野, 八王子 (phone), 渋谷 (desktop) 0 errors; people 上野 20/1,583, 新宿 0/1,580, 立川 3/1,584, 秋葉原 21/1,584, all at railings, none in a roof any more.
  渋谷 on the desktop was not settled after 300 s: about 200 frames of time-boxed work at one frame a second with the software renderer; the queues empty at the same pace without the station fixes (quiet.js).
- DONE. Deferred, see open-issues "From struct-fix-other": start download, one frame budget for js/plateau.js, smaller wall layers, people at railings.
- Tools: .github/dev-tools/structures/people (traf2.js with pT.json: people and cars against what is drawn; shot.js: stills with decks and models; cpu3.mjs, sums.mjs, mem.py, quiet.js, sky.js).
