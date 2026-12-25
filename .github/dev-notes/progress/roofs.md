# Hand-over log: roofs over tracks and streets (branch wt-roofs)

Task: nothing of a real model hangs in the air; platform sheds, station buildings over the tracks, arcades and other
roofs over streets and tracks get the form of the real thing. Owner's report: 久我山駅 "a table top" over the forecourt.

Checkout: /tmp/claude-0/s/543019230490/scratchpad/wt/roofs (branch wt-roofs, from origin/main 29bf321). Never pushed.
Scratch: /tmp/claude-0/s/543019230490/scratchpad/roofs/{out,shots,dl,tmp}.

## State (newest first)

### 13:50 UTC — constructions in code (commit 3afb0b1 + later), survey running
- NEW js/roofs.js (pure: no three, DOM, window; imports js/cutout.js): `roofKind` (the rule), `roofPlan` (where posts / columns
  stand), `roofFrame` (their triangles), `railZone` (tracks + what lies between them + mapped platforms), `platforms`,
  `overTracks` (floor of a storey over tracks: 5.8 m where the model leaves 2.6 m for the storey).
- js/plateau.js (all edits beside the old canopy code): `_ways` also gathers the platforms of the map (.plats); `_survey`:
  a "whole" model is 1 roof on posts over tracks / 2 arcade / 3 storey over tracks; 1 and 2 stay kind 2 and get `C.roof`
  (plan); 3 goes through the cut (kind 3) with the whole railway zone opened and columns (`C.roof`, mode 3); every model in
  the cut path that lies ≥ 25 % over tracks is opened over the railway zone too. `_raise`: roofs keep their form (only walls
  and undersides are lifted, to 0.45 m under the eaves at that corner), the eaves board is drawn as a plain wall (C.plain).
  `_foot(x, z)`: THE one function for the height of a foot. `_frame`: posts from foot to roof → `C.roof.geo`; `_line` puts
  them into the liner mesh of the tile. Collision: post lines are in `C.lines`.
- Kugayama after: station building = kind 3, 873 m² opened over the railway, floor 5.8 m over the rails, 7 columns; shed =
  12 posts + 9 beams; depot shed 27 posts. Detector (see below): roofs without a support of their own 4 → 0.
- Tools (.github/dev-tools/roofs/): rig.mjs, survey.mjs (+ run in parts: scratch roofs/tmp/run_survey.sh), osmx/ (Go: OSM
  objects around the places), label.py (OSM under every model), sheets.py (top views on the GSI air photo, for labelling by
  eye), detect.mjs (roofs nobody carries), cost.mjs (times, triangles), pics.js (browser pictures; VIEWS=<file>).
- Data in scratch roofs/out/: places.json (203 places: every 5th station of data/rail.json + named ones), survey.ndjson
  (first run; NOTE: places after about the 70th ran on the new code, so `kind` is mixed there: features are valid, the
  final table needs a re-run), osm.ndjson, osmlab.json. Sheets: roofs/shots/label/.
- Sources read: MLIT 解釈基準 (posts ≥ 1.0 m from the platform edge; contact wire 5 m standard), アーケードの設置基準
  1955 (columns at the road edge / kerb side of the pavement; nothing but columns below 4.5 m, 6 m for full arcades).
- Cost at Kugayama (Node, machine under load 17): triangles 109,936 → 109,958 + 671 in liners (+0.6 %), liners 1 → 3.
  Times are not reliable under this load; `_cut` + `_compile` of the station building are the long steps (to measure alone).
- Open: labels by eye (24 of ≥ 100 done: sheet 0), rule accuracy, before/after detector over the sample, pictures of 20
  places, train ride, walk, boots, costs at five stations, notes, README, merge of origin/main.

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

### 14:30 UTC — rule and constructions final, proof runs under way
- Code (commit b663a90 and later): js/roofs.js (rule `roofKind`, plans `roofPlan` + street-following arcades, frame
  `roofFrame`), js/plateau.js (`_survey` calls the rule, `_raise` keeps the roof's form, `_frame`/`_foot`/`_railY`,
  `_line` draws the frames in the tile's liner mesh, `_refreshWalls` pads boxes for posts beside a roof).
- Rule changes since 13:50: what a model over tracks is depends on its height over the RAILS under it (`_railY`: a
  station on an embankment), a high shed (8.3–11.6 m, long, along the tracks) stays a roof on posts; arcades up to 15 m
  (`ARCADE_MAX_H`) when a street runs under them from end to end; posts of bent or branching arcades follow the streets.
- Labelled sample: 182 models at 41 places (`.github/dev-tools/roofs/sample.json`, labels by eye from GSI air photos +
  map + OSM tags; sheets in scratch `roofs/shots/label*`). Score with `.github/dev-tools/roofs/score.py`.
- Detector + fit + model table in one run: `detect.mjs` (rows: roofs, `model`, `fit`). Scratch runners:
  `roofs/tmp/run_det2.sh <ROOT> <places.json> <out.ndjson>` (3 places per process, skips places already done in the out file).
  Running now: after (my checkout, `roofs/out/after_places.json` = 41 sample places + 15 worst of the audit agent's
  `audit/air/plates.json`) → `roofs/out/det_after.ndjson`; then before (published tree `audit/v5`) for the places that
  lack model rows → `det_before.ndjson`, `det_before2.ndjson`.
- Pictures: `roofs/tmp/run_pics_all.sh` (27 models, two views each, after then before; `roofs/shots/{after,before}`).
- PLATEAU has NO model for most Tokyo arcades (武蔵小山パルム, 十条銀座, 阿佐谷パールセンター: nothing on the street);
  models exist at 大森 (ミルパ, 13111:263#395), 新御徒町 (佐竹, 13106:315#66), 蒲田 (13111:64#344).

## Remaining (in order)
1. finish the proof runs (detector after/before, pictures before/after), read the sheets, score the rule
2. fit in the browser: lite=0/1, q low/mid/high, boots at six places (tv/tools/a3.sh with ROOT = this checkout)
3. costs at five stations (cost.mjs alone on a quiet machine + browser triangles and draw calls)
4. notes .github/dev-notes/roofs.md, README paragraph, merge origin/main if it moved
