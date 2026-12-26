# Checks of the ways on several levels in the game

For `js/stairs.js`, `js/entrances.js`, `js/footways.js`, `js/lowways.js`, `js/plates.js` and the edge rules of `js/world.js`. Nothing here is deployed.
The paths inside point to the scratch folder they were written in (harness `gate/tools/g.js`, test places `st/st-levels/places.json`, map tiles
of `h.mjs`, results in `slv/out/`): set them to yours. `ROOT=<checkout>` chooses the tree. One browser at a time.

## In Node, without a browser
- `xpall.sh <prefix>`, `xpass.mjs`, `sumx.py <logs>`: a walker with the rules of js/world.js follows every mapped way of 110 map tiles, looks for a way round
  when he is stopped, and notes steps higher than 0.7 m. 13 minutes with three processes. `refail.mjs`: only the failed places again.
- `stw.mjs <place> …`: every stair up and down. `ends.mjs <place> …`: raised ends that meet nothing. `lowend.mjs`, `lw.mjs`: ways below the ground.
- `stnear.mjs`, `rds.mjs`, `bar.mjs`, `two.mjs <x,z>`: stairs, decks, columns; ways; barriers; the versions of a stair in two map tiles. `R=` is the radius.
- `jw.mjs <x,z,y,x2,z2>`: one step, what holds it. `entr.mjs`, `j09.mjs`: entrances of stations, and guessed towers beside them (audit case J09).
- `drawn.mjs <place> …`: triangles that would be drawn from there. `pl.mjs`: name plates. `gaps.mjs`: openings of the ground without a floor.

## In the browser
- `real.js <out.jsonl> [ids | from-to]`: the REAL player over all stairs, decks and low ways around the 79 test places, both directions, walking and running.
  A walk that ends at a lift shaft or a column is counted apart. It must wait until the start is loaded, else it reports blocks that do not exist.
- `probe.js <x,z,y> …`: what stops him in 16 directions (fence, column, wall of a real model, house, edge). `arr.js`: arrivals by a tap on the map, the camera in
  tunnels. `sav.js`: storing and resuming inside a tunnel. `pics.js` + `views.js`: pictures. `boots.sh <tag> name:lat:lon …`: boots.

## Added in run 2
- `h.mjs`, `wnc.mjs`: the harness that the others load; both must load `js/wallfit.js` and hand on the retaining walls, else every number is that of a game without them. One process per map tile (`humpall.sh`).
- `humps.mjs <tile>`, `humplist.sh <prefix> <root> <file>`, `hcmp.py <a> <b>`: dips and humps along the finished streets (open point 16), and two runs compared.
- `fine.mjs <x,z>`: ground, deck and elevation data every metre along the nearest street; `cross.mjs`: the ground across it; `wallsat.mjs`: fitted walls; `near2.mjs`, `nodes.mjs`, `prof.mjs`: ways, bridge ends, height profiles near a place.
- `houses.mjs`: raised ways that pass through houses. `why.js`, `whyall.sh`: what stopped the real player in the failures of a result file; `fl.py` lists those. `mksnap.sh`, `run_real.sh`: a copy of the tree, and the real player on it, so that editing does not disturb a long run.
- `hnear.mjs <x,z>`: houses of the map near a place as the cell worker leaves them; `shel.mjs`: roofs on posts and stand-in houses that let through who is on a raised floor (`js/clearhouses.js`).
