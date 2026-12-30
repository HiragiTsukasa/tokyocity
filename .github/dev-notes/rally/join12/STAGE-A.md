# Stage A: published v=11 (c0641a2) and roads (b599ee4) in one tree, branch wt-rally-12

Log with all figures: `.github/dev-notes/progress/rally1-join.md` in the tree. Pictures: `S/rally/join12/pic/sheet_*.png` (published left, merged right).

## Conflicts
js/cellbuilder.js (3 places), js/cellmesh.js, js/footways.js, js/platforms.js, js/spans.js, js/stairs.js, js/meshers.js, js/world.js: import lines or lines added beside each other. Both sides kept everywhere; one import without a user (drapePolygon in js/world.js) dropped.

## Repairs of this stage (rules, no place is named)
1. js/world.js `_onSidewalk`: a bend of a pavement is the wedge between its two pieces, not a quarter ring that also lies on the carriageway (walkers were 11 to 15 cm in the air; also in the published version).
2. js/streetplan.js `strips`, `plan.wedges`: corners of a mitre between two records are given to the walker (`cell.steps`).
3. js/streetplan.js `inward`: corner pavements beside a street without pavement were left out at about every second such corner (a sign decided by rounding).
4. js/levels.js `cornerOpen` (new): is a place carriageway because a corner is rounded or cut off. Asked by js/props.js (`clear`) and by `World.cornerRoad` (new, js/world.js), which js/ui.js asks for arrivals.
5. js/tileworker.js `cutArm` (new): pavements reach the corner they go on from; slits 77 to 8 of 645 (published 74 of 689).

## Every line of my own in js/props.js
- import line of './levels.js': `deckAt, cornerOpen`
- `makeQueries`, `clear`: `&& !RD.corners.some((T) => cornerOpen(T, x, z, m))` and the comment line above it
- `_gather`: `RD.corners = [];` before `add`, and `RD.corners.push(c.patches);` in its first line
## js/camera.js
None. It is the published file, byte for byte.

## What the next stage must watch
- Whatever new code of js/props.js puts something beside a street must ask `clear` (or `G.world.cornerRoad(x, z, m)`), not only the distance from the lines of the streets: at a rounded corner the carriageway reaches up to 6 m farther than those lines tell.
  A new caller of `makeQueries` needs `RD.corners` (an array, may be empty), or `clear` throws.
- Signal posts: `nd.arms[i].x0 / .x1` hold the true place of the crossing (0, 0: none). js/props.js still reckons it from the widths (`sb`, `depth`, `stopD`). 11 of 323 posts stand on the tactile blocks because of that. After moving them run `rally/roads/underfoot.mjs`: road, stripes and tactile must be 0. js/tileworker.js (`postStays`) keeps corners less round where a post stands by the OLD rule: change both together.
- The stripes and stop lines js/props.js reckons on the ground are never drawn any more (`World.drape` gives nothing back); that code can go. Those on bridges (`_lay`) are still needed.
- Tree beds: 0.22 to 0.78 m from the kerb, the yellow line at 0.80 to 1.10 m. Wider beds must stay under 0.78.
- Garden walls and hedges against the stone edgings of lawns: `rally/roads/cnt.mjs` (walled, crossed, doubled) before and after.
- Walkers: they keep to the pavement record of a street. Whether they cut across a rounded corner has not been looked at here.
- Near view of the camera: kerbs, edgings and slopes lie in the meshes `roads` and `ground`, never in `cell.faces`. Keep it so, or every kerb becomes an obstacle. `cam.mjs` and `boom.mjs` figures to hold are in the log.
- Poles: the same rule is asked in `okAt` through `clear`, with the cells that are loaded at that moment. Work on "no pole without a wire while a neighbour loads" must keep `_gather` filling `RD.corners` for neighbours as well.
- Every changed js file keeps `?v=11`; a new one needs its preload hint (`hints.mjs`).

## Checks not run
- calm.mjs: js/camera.js is unchanged and the tool reads nothing else.
- Time of the worker and of a frame (alternating pairs): not this stage.
- Pictures after the last repair (5., slits): all four browser runs were used; the place was measured without a browser.
- `seat.mjs` and `spots.mjs` ran before repair 5; it only makes strips of pavement longer by some decimetres at corners.
- Walkers and cars of the game at rounded corners: not looked at.
