# fix-loading: hand-over log (findings of the review of items 3–4: loading, start cost, player, water, README)

Checkout: scratchpad/wt/fix-loading (branch wt-fix-loading, never pushed itself). Scratch tools, logs, pictures: scratchpad/fl/{tools,out,shots}.
Started 04:24 UTC 2026-12-25 on c2b7037.

## State

| # | Finding | State |
|---|---|---|
| 8 | 夢の大橋 / 和田倉橋 under water | done (05:10) |
| 9 | fall through a bridge after a rebuild | done (05:00) |
| 3 | elevation cut off after 15 s on a slow link | done (05:50) |
| 5 | arrival gives up after 75 s | done (05:50) |
| 7 | stalled map tile never given up | done (05:50) |
| 6 | real buildings take bandwidth from the first ground | done (05:50) |
| 4 | cost of the start | done as far as it goes (07:10), see below |
| 10 | real ground late after an outage | done (05:55) |
| 12 | stone walls at every small still water | done (06:05) |
| 13 | level of a pond depends on the order of visits | done (07:20) |
| 14 | licence text of three.js | done (07:35) |
| 15 | shared gate scripts | done (07:23) |
| 11 | README costs, fine print | done (07:50); the release gate measures the numbers again |
| 2 | mountain forest, dam face (simple half) | done (07:45); tree density: open-issues.md item 12 |
| 1 | mountain brooks beside their valley | left: open-issues.md item 11 |

## Finding 8: bridges mapped as a paved area (done)

- js/tileworker.js decides once for the whole outline (areaBridge): at least 30 % over water and most of the over-water length of a way deck runs
  inside it → flag −2 − d (d = that deck; lx, lz are then the arc lengths along it between which the area is over water). −1 = a pier, or more than
  80 % over water: level plate as before, now in all its cells. 1 = a small part over water: follows the ground beside it, as before.
- js/water.js: carried() gives the part of the area in a cell that the bridge carries, at the height of deck d (level across, cut into plane pieces),
  plateAt() its height at a place; beside() knows it, so no railing is drawn between the footway and the area.
- js/world.js: such plates are ring decks with a height function (d.at); _decksAt, _deckNear, bridgeOver use it; the deck is among the cell's
  probes, so better elevation data moves the plate with it. js/meshers.js: buildPlate draws it with sides, underside and railings, the part on land is
  also paving on the ground; the footway on it has no slab of its own (onPlate).
- Found by the same rule and right now: the footways of two high bridges over the 多摩川 in 青梅 (they lay 17–22 m below the bridge, in the river),
  辰巳桜橋, a square on a street bridge at 戸田.
- Numbers: 和田倉橋 8 jumps in 98,054 steps → 0 in 207,927; 夢の大橋 4 jumps + 2 falls → 0 in 144,000 + 108,000 steps; tap on the map: feet
  −0.43 / −0.49 / −0.45 → 7.56 / 9.60 / 7.95 (deck). 9 tiles searched again: no paved area below the water level any more.
- Pictures: fl/shots/wadaOld_*.png, yumeOld_*.png (before), wadaN_*.png, yumeN_*.png (after).
- Not real yet: the height of the bridge is the string between the ground at the ends of its footway (5.6 m at the 有明 end; the abutment of the
  real one stands 20 m further back at about 9.5 m). Roadmap item 5 brings the measured heights.

## Finding 9: through the bridge into the river when the ground is rebuilt (done)

- Cause as the review says: player.reseat() asked for the floor with the OLD height of the feet, a deck carries only up to 0.65 m above them.
- js/world.js: _deckLevels(x, z) (heights of all decks that can carry somebody, highest first), standing(x, z, y) → { ground, above: decks above
  him }, floorOf(x, z, on) → the same again in the new world. _finishBuild calls world.beforeSwap (js/main.js → player.hold()) before the old cell
  goes; player.reseat() afterwards uses floorOf(). Open sky above him → the highest deck; on the ground under a deck → the ground; on a lower one of
  several → the deck of the same rank from the top.
- Numbers (fl/tools/bridgefall_fix.mjs, RULE=0 old, RULE=2 new; tiles 14554/6451, 14552/6450): coarse → final 687 of 1,846 places below the deck
  (491 in water) → 0; level → final 547 of 1,670 (499 in water) → 0; nobody under a bridge is lifted (42 places). fl/tools/standrank.mjs tests every
  level of stacked decks (14552/6451, 14549/6453, 14553/6454): 0 wrong except points exactly on an outline.
- Browser: 永代橋 saved game with the elevation host down at boot: y 0 → 3.85 = deck (before: −0.35 in mid-river); 両国橋 0.17 → 5.29 = deck (before
  1.91 under the bridge). Pictures fl/shots/eitai_sheet.jpg (left: before).

## Findings 3, 5, 6, 7: slow and stalled links (done)

One rule for downloads: a request is given up when NOTHING has arrived for N seconds, not N seconds after it was sent.

- js/terrainworker.js (15 s), js/tileworker.js (25 s): the answer is read piece by piece; a request ends when neither it nor any other request of
  the same worker has received data for N s, or when it alone got nothing for 3 N s. (Requests share the link: one that waits its turn is no dead
  one.) Works without a readable stream too (old browsers: the clock then runs until the whole answer is there). js/plateauworker.js keeps its own
  25 s per file (file of fix-models; its data is not needed to stand somewhere).
- Both workers post { type: 'net', bytes } (at most twice a second): world.netAt / netBytes, terrain.newsAt / netBytes.
- js/ui.js waitWorld: the 75 s start again with every piece of data and every finished cell. After 10 s a line under the spinner says what is
  being waited for (地図データを受信しています（1.4 MB） / サーバーの応答を待っています / 街を組み立てています（4 / 9）), with a button やめる that goes back to
  where the player was (world.forget: the downloads of the abandoned place are cancelled too). New element #wait in index.html and css/style.css.
- js/world.js: a map tile keeps the id of its request; nobody needs it any more → cancelled (_drop); 再試行 drops loads that have been silent for
  5 s and asks again. World._demState counts its 20 s of patience from the last elevation news, so no cell is built on flat ground while the data
  is on its way.
- js/plateau.js (file of fix-models, 4 lines in update/_select): no real-building download starts while world.groundFirst() says that somebody waits
  for ground or that map or elevation data for the place is still loading.
- Numbers (fl/tools/trip.js over fl/tools/slownet.js: a link that delivers the bytes one after the other at the given speed, unlike rp/tools/h.js,
  which delivers a whole answer at its end; iPhone, mid, buildings on, 東京駅 → 渋谷):
  300 kbit/s: 192.4 s with 2 error dialogs, 3.88 MB of elevation of which 2.67 MB thrown away, 34 cells on flat ground, 17 rebuilds, ground at half
  resolution → 78.4 s, no dialog, 0.83 MB, nothing thrown away, 0 / 0, full resolution. 20 Mbit/s: 23.7 → 18.3 s. 1.5 Mbit/s and a CPU 4 times
  slower: 47.9 → 29.8 s (first ground 18.4 → 14.4 s). One map tile stalled after 20 kB: never arrives, dialogs at 77 and 154 s → 47.8 s, no dialog.
  All map tiles stalled for a minute: dialog at 81 s, 再試行 → there after 19 s. やめる after 20 s at 300 kbit/s: back at the old place.
- Fewer elevation requests at a time (the review suggested 2) made no difference once nothing is cut off; left at 4.
- On 1.5 Mbit/s and less no real building stands yet when the trip ends (they follow within the next seconds): the ground comes first now.
- Test tools that deliver an answer in one piece at its end (rp/tools/h.js) look like a silent server to the new rule when one answer takes longer
  than 15 s: use trip.js for slow links.

## Finding 10: real ground after an outage of the elevation server (done)

- js/terrain.js: a retry whose neighbours have already come back at full quality is repeated after 0.5 s instead of 20 s × 3^n; the timer for the next
  retry is always set again (it kept an old, later one).
- Numbers (fl/tools/retry_travel.js, outage of 70 s): first cell on real ground 74.9 → 4.7 s after the server is back, all cells 96.1 → 22.3 s (the
  rest is the time this machine needs to build them again).

## Finding 12: castle walls around every small still water (done)

- js/tileworker.js builtOutline(): no more than five sides, or at least 80 % of the outline in two directions at right angles, or a circle → a basin or a
  tank (water.body[…, 1] = 2). js/water.js _faceOf: basins get concrete; moats keep their stone wall; ponds in town keep the laid stones (assumed,
  the data does not say); hills and lakes as before.
- 海の森 (map tile 14554/6456): 2,303 m of stone wall around the basins → concrete; the ponds of 小石川後楽園, 日比谷公園, 不忍池 unchanged (fl/tools/faces.mjs, geom.mjs).
  Pictures fl/shots/basin_sheet.jpg.

## Finding 4: cost of the start (partly done)

- A trip waits for fewer cells (js/ui.js _settle): as soon as the ground 160 m around the destination stands, the place to stand is looked for; if
  nothing farther away could beat it (`sure`), only the block of cells around that place is waited for. Before, a whole block around the
  destination and then another around the place were built. js/world.js: the cells somebody waits for come before all others. 12 – 15 → 9 – 10
  cells. fl/tools/spots.js: 11 trips (stations and points) end to the centimetre where they would with everything loaded.
  The place is looked for once more when the block around it and the real buildings stand (gate/tools/t_ride.js had caught an arrival inside a real building at
  新宿駅; now 24 PASS, 0 FAIL, and spots.js with PL=1: nobody has to be pushed out of anything at 8 stations). The first look leaves nothing behind (no
  half minute of keeping its cells: 9 – 14 cells after an arrival, as before).
- Behind the dark screen of a trip nothing is drawn any more (js/ui.js travel: G.noRender, as during a train ride; drawing took 18 of 45 ms per frame
  on the slow device), and cells are built in larger portions while nobody sees the 3D view (World.hurry: title, dark screen; 24 instead of 8 ms).
- js/terrain.js waterAt(): reads the elevation tiles directly instead of copying a window of up to 480 × 480 pixels for every reading, and gives up at
  once where no data is loaded (1,920 of 3,142 readings around 東京駅). Same answers (fl/tools/watercmp.mjs: 38,476 readings, 0 different), 3 – 17
  times faster; at 東京駅 1.45 → 0.17 s of the cold build of 18 cells. windowWater() is gone, nothing used it any more.
- js/tracks.js: the walk along the connected tracks is done once per sample instead of twice, samples are looked through in runs of 8 (a run too far off
  is skipped as a whole). Same results: fl/tools/bench.mjs, checksum of all heights and meshes at 東京, 渋谷, 新宿, 上野, 奥多摩 unchanged.
- Numbers: trip 東京駅 → 渋谷, CPU 4 times slower, 1.5 Mbit/s, before and after one after the other: 129.2 → 38.5 s on the machine under full load (first ground
  37.1 → 16.2 s), 24.2 → 20.6 s on the calmer machine at 08:22 (playable after the start 24.7 → 17.5 s).
  Main-thread time until the game can be played at 東京駅 (fl/tools/startcost.js, thread clock): 4.35 → 3.80 s; the stage before items 3–4
  (8a3aff3) takes 1.38 s there. What is left is spread thin (shader programs 10 %, real buildings and their openings 18 %, tracks 10 %, textures 8 %,
  props 8 %, water 5 %, beds 4 %): nothing single to take away. The next real step would be to move the levels of water and tracks into a worker.
- Not done on purpose: a smaller radius of ground on slow devices. The player would stand in a void beyond 120 m for the half minute the rest takes, and
  could not walk there.

## Finding 13: level of a pond (done)

- js/water.js: a pond, lake or moat that goes on on the next map tiles has one level for all its parts. _adopt() walks from part to part (also through
  map tiles that have been dropped: hydro.levels keeps the levels and a list of the parts that reach the border, L.still) and takes the level any part
  has already, or lets the largest part at hand work it out. Of two waters that touch in one map tile the larger one decides, no longer the one asked first.
- fl/tools/setpond.mjs (all pairs of parts at the borders of 12 map tiles, asked in 6 random orders), largest difference before → after: 奥多摩湖 0.62 → 0 m,
  多摩湖 / 狭山湖 1.07 → 0 m, 皇居 0.25 → 0 m. ownlevel.mjs: no part gets the level of another basin (外濠 at 市ヶ谷 keeps its step).
- What stays: a trip to one end of a lake, then a trip to its other end with neither map tile next to the other loaded, can still give the two ends levels of
  their own; the part between then takes one of them. The level itself may differ by up to 0.25 m between two sessions that begin at different ends.

## Findings 14, 15, 11 (done)

- 14: lib/three.LICENSE.txt (from the package three@0.160.0, whose build/three.module.min.js is the file in lib/, byte for byte), linked in 出典 and README.
- 15: scratch gate/tools/page_helpers.js asks world.isWater, t_map.js expects three workers (old files kept as *.before-fix-loading).
- 11: README has one list of costs, 「処理の重さと通信量」; the contradicting lines in 「地形」 and 「川・堀・橋と線路」 are gone. The fine print on the start page no longer
  says that water levels and banks are not real. Numbers measured on the merged code of 07:15: `fl/prof/costs8.sh <out file>` (env ROOT; desktop, mid, real buildings off, 8 places:
  draw calls 47 – 81, mean 67.9; triangles 89,541 – 193,960, mean 144,217; heap mean 20.9 MB; elevation 0.49 – 1.31 MB). Time per cell: `fl/tools/warm8.sh <root> …` gives
  the same CPU time as the reviewed state (mean 67 ms in Node on the loaded machine, both), so the 49 ms measured on a quiet machine still stand.
  Start: `fl/tools/startcost.js`. For the release gate: measure the time per cell and the longest step (tw/tools/steps.js) again on a quiet machine.

## Finding 2: mountain forest and dam (simple half, done)

- js/meshers.js: ground of woods (map class wood) 0x5b9450 → 0x4b603a, a dark undergrowth instead of a lawn; also in 明治神宮 and the woods of the parks.
- Dams are now read from the map (js/tileworker.js LU_KINDS dam: 10). The map does not say what they are made of, their face does (steepDam()): 小河内ダム 1.25 – 1.4 (70 %
  value of the gradient) → concrete; the earth dams of 多摩湖 and 狭山湖 0.08 – 0.34 → grass as before (fl/tools/damslope.mjs).
- Pictures: fl/shots/forest2_sheet.jpg (left before, right after: 奥多摩, 明治神宮), dam_sheet.jpg, forestM_face.png (the dam from below).
- README says that the trees are far fewer than in a real forest.

## Finding 1: brooks beside their valley (left)

- Not started: more than 20 minutes. What it needs: open-issues.md item 11.

## Checks at the end (08:20)

- gate/tools with ROOT = this checkout: t_map mobile 81 PASS, 0 FAIL (corrected copy, finding 15); t_ride mobile 24 / 0; t_fail mobile all sections pass. (Two times t_fail said
  "browser has been closed" in the section maplib: that was the time limit of my own shell command, which closes the browser of the moment while the program goes on; the
  same case alone passes.)
