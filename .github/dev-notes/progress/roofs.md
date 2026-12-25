# Hand-over log: roofs over tracks and streets (branch wt-roofs)

Task: nothing of a real model hangs in the air; platform sheds, station buildings over the tracks, arcades and other
roofs over streets and tracks get the form of the real thing. Owner's report: 久我山駅 "a table top" over the forecourt.

Checkout: /tmp/claude-0/s/543019230490/scratchpad/wt/roofs (branch wt-roofs, from origin/main 29bf321). Never pushed.
Scratch: /tmp/claude-0/s/543019230490/scratchpad/roofs/{out,shots,dl,tmp}.

## State (newest first)

### 13:15 UTC — orientation done, rig proven
- Cause of the table top: js/plateau.js `_survey` decides "whole" (t.cv[i] = 2) for low models over tracks and for long low
  models along a street; `_raise` then lifts every vertex below `C.y0` (roof − 0.45 m) to `C.y0`. The result is a bare plate
  at roof height: no posts, no walls, no underside of its own, no collision (C.lines is empty for kind 2).
- 久我山 (35.68800, 139.59900), published v5, Node rig: four models decided whole:
  13115:21 #358 56×52 m top 10.3 m (station building over the tracks), 13115:21 #470 52×43 m top 6.4 m (platform shed),
  13115:22 #386 105×56 m top 7.3 m (340 m ENE: shed over the tracks of 富士見ヶ丘検車区), 13115:22 #526 7×5 m top 2.7 m (hut).
- Tools: `.github/dev-tools/roofs/rig.mjs` runs the shipped world.js + plateau.js + plateauworker.js in Node on the cached
  answers of the gate (no browser): `bench({lat, lon, R, pr})`, `triIndex(pl, X, Z, R)`.
  Run: `NODE_USE_ENV_PROXY=1 NODE_NO_WARNINGS=1 NODE_PATH=$(npm root -g) GATE_CONC=2 nice -n 15 node <tool>`.
- Heights that matter for trains (js/traffic.js geoTrain): car body to 3.75 m, air conditioner to 3.98 m above the rail.
  No overhead line is drawn by the game on ordinary tracks (only js/trainride.js draws poles and wires in the ride view).
- Map data for labelling: /tmp/claude-0/s/543019230490/scratchpad/st/st-viaducts/data/osm/{platform,struct,station}.ndjson
  and st-levels/data/osm/struct.ndjson (extracts of the OSM file made by the structures agents; read only).
  GSI air photos (seamlessphoto z18) can be fetched for labelling; Wikipedia's API answers 429 from here.

## Remaining (in order)
1. survey tool + labelled sample (≥120 stations, arcades, ≥100 models)
2. rule + constructions (new module js/roofs.js, small edits in js/plateau.js)
3. fit: trains, collision, both modes, three qualities, re-seating, replaced tiles
4. costs at five stations
5. proof: detector before/after, picture sheets, train ride, walk, boots
6. notes .github/dev-notes/roofs.md, README paragraph, merge origin/main if it moved
