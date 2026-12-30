# Join A: the independent check of the merge of the roads work onto the published v=11 (written out by the coordinator from the checker's answer; merged tree at 60f995e when checked)

## Summary (with the section NEXT STAGE: what to change in js/props.js)

VERDICT: no blocker and no major fault found. The merge lost nothing from either side, and the merger's main claims hold on places he did not look at. I found eight small points. V1 is new and worth one line of code before or in the next stage. V2 is known and belongs to the next stage. The published version sometimes shows the same kind of dependence on building order (V8).

The merged tree was not changed. My worktree is removed. My tools, outputs and pictures are in /tmp/claude-0/s/543019230490/scratchpad/rally/join12/verify/ (neigh.mjs, border.mjs, border2.mjs, pick.mjs, out/, pic/, p1.jpg to p5.jpg). They name the removed worktree in their paths; set ROOT and the import path to the tree to be tested.

NEXT STAGE: what to change in js/props.js (merged tree, line numbers of 60f995e)

1. `*_gen(cell, job)`, block "crosswalks, stop lines, signals", lines 1244-1343: take the crossing from the arm.
   - `nd.arms[i]` has `x0` and `x1`: metres from the junction, 0 and 0 = no crossing.
   - Replace the loop that reckons `sb` (lines 1247-1255), `want` and `depth` by `sb = a.x0`, `depth = a.x1 - a.x0`.
   - The stop line lies at `a.x1 + 1.3`, as `stopD` does now. The arm record has no field for the stop line.
   - On a one-way street that only leads out there is no stop line. The arm does not say so; `cell.halts` does (7 numbers: junction x, z, way out x, z, metres = stop line + 0.6 or 0, junction with the signals x, z).
   - Then `bx0/bz0` (vehicle signal, `stopD + 0.4`) and `cbx/cbz` (pedestrian signals, `sb + depth + 0.5`) follow by themselves. Move the pedestrian post beside the blocks: they are as wide as the crossing, from x0 to x1, so 0.5 m beyond x1 is clear of them only if the post is not pushed back by `postSpot`.

2. Arms with `x1 === 0` at a junction with signals are the short pieces between the halves of a divided road, and arms without room. Put no pedestrian signal there. Decide on purpose whether a vehicle signal stands there; today one does.
   - The other junctions of a divided crossroads now have crossings (`x1 > 0`) but no `nd.signal`, because `_markSignals` allows one per 30 m. They get no posts unless `*_gen` gives them the signal of their twin. `cell.halts` names that twin.

3. Change js/tileworker.js together with this. `postStays` tests the old place (`setBack` + `depthOf`) and one for sharp corners, but not a crossing moved back by the next street.
   - Mind the order: `postStays` runs while the corners are rounded, but `x0/x1` are set later, in `crossings`. Either split the reckoning of x0 and depth out of `crossings` so that `postStays` can ask it, or test the posts after `crossings` and make those corners less round then. The new place needs `sharpR/sharpL`, which are known before the radius.

4. Ground paint that nobody draws: in `stripe` (inside `*_gen`, lines 1216-1225) return unless the piece lies on a bridge (`on`). Then `paintIn/paintOut` hold bridge pieces only.
   - After that these can go: the branch `else w.drape(q, PAINT_Y, t)` in `_lay` (line 970), and `World.drape` in js/world.js, whose only caller this is.
   - Keep `_lay` for bridges, `_repaint`, `rec.paint` with `far`, `mats.paint` and `_bridgeY`: paint on bridges is still laid here.

5. `_recheckNeighbours` (line 1041): add `cornerOpen(cell.patches, x, z, 0.1)` (V1).

6. Any new code that puts something beside a street asks `clear`. Every new caller of `makeQueries` must fill `RD.corners`, as `_gather` does.

7. Proof afterwards: underfoot.mjs must show signal posts with road, stripes and tactile 0; neigh.mjs 0 things left; the inspector no more than 23 sharp corners on my 13 tiles.

## Findings

### V1 (minor) — js/props.js `_recheckNeighbours` (line 1041), together with `clear` in `makeQueries` (line 461)

- What: The new rule "nothing stands on the carriageway of a rounded corner" is asked only when the things of a cell are made. A junction corner belongs to one cell and may reach over its border. If the things of cell A are made before its neighbour B is loaded, A does not know B's corner. When B arrives, `_recheckNeighbours` asks only for the straight streets (`segHit`), water and houses, never for `cornerOpen`, so the pole stays in the carriageway. In the game this is a pole on the asphalt at a corner beside a cell border, depending on the order in which the cells arrived.
- Evidence: My tool S/rally/join12/verify/neigh.mjs takes each cell out of the world, makes its neighbours' things again, puts the cell back, then calls `_recheckNeighbours`. `node neigh.mjs 35.6330 139.6290 420` (環八): with all cells there, 1,477 things and none in an open corner; after 17 cells were taken away and put back, 1 pole left at (-12594.2, 5312.2), with the queue length 0, so it is not made again. The other five places with the same tool: 0 left (about 80 cells). Static count over 4 map tiles (border.mjs): 54 of 4,657 corners have an open part that reaches over the border of their cell.
- Repair proposed: In `_recheckNeighbours` add the corner to the test: `let bad = segHit(rd, x, z, 0.1, 7) || cornerOpen(cell.patches, x, z, 0.1) || (cell.water || []).some(...)`. `cornerOpen` is already imported. It is one line, but the next stage works on the same function (no pole without a wire while a neighbour loads), so carry it over there. Run neigh.mjs again; it should give 0 at 35.6330 139.6290.

### V2 (minor) — js/props.js `*_gen`, block "crosswalks, stop lines, signals" (lines 1244-1343); js/tileworker.js `postStays` and `crossings`

- What: Signal posts still stand at the old, reckoned place of the crossing. Some therefore stand on the tactile blocks at the end of a crossing, or on the yellow guide line. The merger lists this as open for the next stage. On my own places it is somewhat more frequent than on his.
- Evidence: underfoot.mjs at 14 places of my choice (八王子, 町田, 多摩センター, 青梅, お台場, 豊洲, 葛西, 勝どき, 国立, 梅島, 大山, 聖橋, 木場, 環八; radius 260 m). Signal posts: published 420, guide line 27; merged 415, blocks 15, guide line 20. Road and stripes: 0 in both. Output in verify/out/uf_ref.txt and uf_me.txt.
- Repair proposed: Next stage; the exact changes are in the summary, section NEXT STAGE.

### V3 (minor) — js/tileworker.js `cutArm` / the corner patches

- What: A few corners still have a gap in the pavement, up to 1.48 m wide: a notch as deep as the kerb between the corner and the pavement that goes on from it.
- Evidence: insp.mjs on 13 map tiles of my choice, 12 cells each: merged 15 of 1,266 ends of corners, 16.4 m2, widest 1.48 m; the roads branch had 132 of 1,262, 68.8 m2. The two wide ones lie at (-28980, 15739) near 町田 and (1110, 5664) near お台場. The merger's place at 皇居外苑, which he could not photograph after his last repair, is closed in my picture verify/pic/me_garden_corner.jpg.
- Repair proposed: Not needed for the release. If it is done: where a street piece between two junctions is so short that its pavement was dropped, let the corner patch run on to the next corner.

### V4 (minor) — js/streetplan.js `lineSpans` / `paint`, junctions of two divided or wide streets; example 豊洲 (2651, 2956)

- What: Between the two halves of a crossroads three lane dashes stay in the middle of the junction area, and one of them runs along the rounded kerb. It looks like a lane line that leads into the pavement corner. The published version had a whole crossing and a stop line at this spot, which were wrong in another way.
- Evidence: Pictures verify/pic/m2/ref_toyosu_corner.jpg and me_toyosu_corner.jpg, side by side in verify/p5.jpg, lower left. Inspector on my 13 tiles: paint inside junctions 201 m2 in 156 cells, the same in the roads branch (201), so the merge did not cause it.
- Repair proposed: In `lineSpans`, leave out lane and middle lines on a piece of street shorter than about 34 m that has a junction with signals, or the twin of one, at both ends and no crossing of its own (`ar.on` in js/tileworker.js marks these arms).

### V5 (minor) — js/streetplan.js `paint`, crossings at the border of a cell; example (4010.0 to 4011.6, 3147.4)

- What: Where a crossing lies exactly on a cell border, the two cells rarely disagree about where its painted piece ends. On one side the stripes go on for up to 1.6 m while the other side shows plain asphalt.
- Evidence: verify/border2.mjs compares the topmost surface 1.2 cm to either side of all cell borders. On tiles 14538/6450 and 14554/6453 (136,561 points, 2,079 on stripes) two places differ over more than 0.3 m: 0.4 m at (-29472.6, -2793.5) and 1.6 m at (4010.0, 3147.4). Side lines and gutters agree but for two single points.
- Repair proposed: Leave for a later round. If it is done: in `paint`, take the list of other crossings (`others`) from the same radius in both cells, not from those that touch the own cell.

### V6 (minor) — js/meshers.js `patchGround`, fragment shader line 124 (the grass line)

- What: `texture()` with automatic derivatives stands inside an `if` whose condition depends on the pixel. GLSL ES 3.00 leaves the derivatives undefined there. The condition comes from the surface code, which is the same over a whole triangle, so I expect no visible fault. All other reads inside branches in this shader use textureGrad.
- Evidence: `if (abs(tl - 5.0) < 0.5) tx.rgb *= mix(..., texture(twGround, vec3(vTwp * 5.0, 0.0)).a);` The line came with ROADS (git diff b8c7422 b599ee4 -- js/meshers.js). It is off on the low setting (`#ifndef TW_LOW`). No fault seen in the pictures of the software renderer; no real phone was tried.
- Repair proposed: Take the derivatives outside the branch: `vec2 gdx = dFdx(vTwp) * 5.0, gdy = dFdy(vTwp) * 5.0;` before the `if`, then `textureGrad(twGround, vec3(vTwp * 5.0, 0.0), gdx, gdy).a` in it. No change in the look.

### V7 (minor) — js/props.js `okAt` for utility poles (`o = hw + 0.32`) and the low kerbs of js/streetplan.js (`edgeBare`)

- What: About three poles in ten stand with part of their foot in the new low kerbstone, 11 cm high. It looks like a pole standing through the kerb. It does not float, and no pole stands on a carriageway.
- Evidence: underfoot.mjs, my 14 places: 169 of 575 poles on a kerb, 172 sunk by more than 3 cm; published 0 and 6 of 592. The merger found 89 of 344 at his places. Two poles stand on tactile blocks: (-12561.8, 5436.7) and (-12667.8, 5331.2).
- Repair proposed: Optional, next stage: for streets without a pavement put the pole at `hw + 0.45` when a low kerb lies there (`stepAt` / `World.kerbAt` above 0 at the place), and refuse a place on blocks once the crossing is taken from the arms.

### V8 (minor) — .github/dev-notes/progress/rally1-join.md, point f

- What: The log says that raised ways and water are the same in every building order. That holds for the merger's three map tiles, not for others. In the game the result at some cell borders depends on the order of building, as it already does in the published version. Only the log needs correcting.
- Evidence: sweep.mjs on 14538/6450, 14554/6453 and 14533/6453, 192 cells, orders nine and back. Merged: record 57, houses 54, meshes of houses 53, water 3, raised ways 3. Published: exactly the same counts, and the same three cells for water and raised ways (14533/6453: 2,2; 6,5; 6,6). Streets, ground, height surface and mask: 0 differences.
- Repair proposed: Add one sentence to the log. No change of code for this release.

## Found right

1. NOTHING LOST. I compared all files in four versions (base b8c7422, PUBLISHED, ROADS, merged), leaving out the version query.
- The seven files changed by both sides: every added line of both sides is there and no removed line came back. There are two exceptions, both right. In js/cellbuilder.js the two record lines became one with `steps` and `faces`. In js/world.js the import line has `PATCH, cornerOpen`; `drapePolygon` is gone because ROADS made `World.drape` empty and nothing else used it.
- All other game files equal the side that changed them, except js/levels.js, js/props.js, js/streetplan.js, js/tileworker.js and js/ui.js. Those differ only by the merger's own repairs, which I read line by line.
- No file was deleted. js/camera.js is the published one.
- vercheck.js with v=11: PASS. hints.mjs: 42 hints, ok. `node --check` on every file of js/: ok.

2. MEANING, on 13 map tiles and 14 places of my own choice (4 in Tama, 5 on the waterfront, a divided avenue, bridges, level crossings).
- Roads inspector, 156 cells, roads branch / merged:
  - carriageway on pavement or square 0.6 / 0.6 m2
  - carriageway on carriageway 43.8 / 43.8 m2
  - footway on another surface 2.4 / 2.6 m2
  - same height 0.9 / 0.9 m2
  - crossings leaving the carriageway 0 / 0, blocks on a carriageway 0 / 0
  - sharp corners 23 / 23
- seat.mjs, 13 tiles, published / merged (bodies / m): roads 203 / 1,887 to 180 / 1,848; footways 402 / 2,237 to 407 / 2,266; motorway 17 / 43 to 19 / 45; walls and fences 1,155 / 2,510 to 1,153 / 2,508; stairs, lifts, houses and railway the same. The footway growth is nearly all one bridge near 町田 with a gap of 0.19 m that crosses the limit of the tool. This agrees with the merger's explanation.
- seatprops.mjs, 14 places: 0 things hanging in both versions, about 11,000 things each. Poles 2,652 to 2,598, trees 4,212 to 4,183.
- underfoot.mjs: 0 poles, trees, posts or rails on road or stripes. Walker in the air on a carriageway: 11,438 points published, 139 merged, of 805,000. Level crossing plates: feet 6.6 cm in the plate, the same in both.
- Camera: cam.mjs (1,344 views) and boom.mjs at five new places give the same figures in both versions, digit for digit.
- cellpack: the fields left behind in the worker are only builder data (`mouths`, `spans`, `stairs`, `lawns` and so on). `steps`, `halts` and `faces` travel.
- Building order: streets and ground are the same in all three orders (192 cells).
- Arrivals: 55 stations (every twelfth): pavement 32, footway 16, bare ground 5, square 2; none on a carriageway, stripes, kerb or blocks.

3. GROUND SHADER, read line by line.
- Precision: no mediump or lowp is ever asked for, and three.js uses highp in both stages. The texture array is declared highp.
- Numbers: the pattern is computed from metres to the edge of the street, stored in steps of 1/256 m and at most about 100 m, not from world coordinates. No value was clipped in 256 cells. World texture coordinates are folded to 64 m, and all periods used divide 64, so nothing jumps at cell borders.
- Phone drivers: no loops and no new discard. New reads in branches use textureGrad, with one exception (V6).
- Distance: line, gutter and joint are widened to the size of a pixel and faded; stripes go over to half grey when a pixel covers 0.45 to 0.9 m.
- Measured in the browser, six steps of 6 cm at a flat angle, 75 m from the junction. Share of pixels that change by more than 25 of 255, published / merged: 豊洲 middle 2.0 / 1.3 %, 国立 middle 0.65 / 0.40 %, 豊洲 low 1.14 / 1.12 %, 国立 low 0.33 / 0.26 %. So it shimmers less than before, not more. On the low setting, without smoothing of edges, the published side line breaks into dots far away; the new one fades evenly.
- Shadow, fog and tone: the change ends before the lighting, so they are untouched; the pictures agree.
- Low setting: lines, gutters and stripes are drawn the same; only the slow change of hue in grass is off.

Browser: 2 runs, 15 page loads, 0 errors. Triangles in view: merged below published at both places on both settings (豊洲 185,841 against 186,697; 国立 low 100,281 against 102,253).

## Not checked

- No real phone: the shader was judged from the code and the software renderer of this machine only.
- calm.mjs: it needs recorded walks, and js/camera.js is unchanged.
- Time of the workers and of a frame (not my job), and memory in the browser.
- Walks in the browser. The merger's walk (20 ways that stop at スクランブル, jumps of the boom) was not repeated.
- Walkers and cars at rounded corners were read, not measured. js/traffic.js still leads walkers along the line of their pavement to the end of the street, as in the published version, so they cut across the carriageway there as before.
- Stone edgings against walls (point c): the merger's figures were not measured again. In my pictures I saw no doubled or crossing stone.
- The level crossing at 大山 is only partly in my picture. It was checked by the inspector and underfoot.mjs only.
- The inspector was not run on the published version, so the published ground figures come from the roads log.
- 2.7 % of the points at cell borders have different ground colours on both sides. I did not sort these into changes of street class and true faults.

## The merger's own open points (before the repairs)

1. 11 signal posts on crossing blocks and 18 on the guide line: js/props.js must take the crossing's place from arm.x0/x1 (next stage; js/tileworker.js postStays follows the old rule and must change with it).
2. js/props.js still reckons ground stripes that nobody draws.
3. 11 of 1,464 corner ends still have a slit, at very short streets.
4. 2.7 km of stone edging lies double where lawns touch; on 12 cm edgings the feet sink up to 9 cm.
5. 215 of 472,017 carriageway points still lift the walker 11 cm, at ends of low kerbs.
6. Houses at cell borders depend on building order, as published.
7. In the walk some ways were not finished. At スクランブル 22 stopped, 12 places were noted, 11 of those lie beyond the cells that were ready there. The walls near 渋谷駅 stop the same ways in the published version (node walk: 80 of 86 and 99 of 101 in both).
8. The camera boom jumped 1, 5 and 13 times in 31,000-40,000 pictures at the three walked places. That was not counted for published in this walk; boom.mjs is identical for both.

Not run by the merger: Pictures and browser walk after the last repair (slits, js/tileworker.js): all four browser runs were used, so it was checked without a browser only. seat.mjs and spots.mjs ran before that repair. calm.mjs was not run (js/camera.js is unchanged). The published slit count covers 48 of the 64 tiles. Worker and frame times were not measured. Whether the game's walkers and cars cut across rounded corners was not looked at.
