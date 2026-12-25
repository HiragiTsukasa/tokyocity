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

## 15:10 UTC

Done since 14:30 (commits 4bbbcf5 and the one that carries this entry):
- `_raise`: nothing of a roof on posts stays lower than rails + 4.6 m (trains touched low roofs: 東京 655 samples, 鶯谷 289 before).
- `roofPlan`: keep-out margins exact for the raster (0.71 × cell), streets keep-out for all modes, ways around the model as far
  as a post may stand (`around()` in `_survey`), unknown ground forbids posts, fallback tiers (gantry posts between tracks
  outside the structure gauge, portal up to 9 m, last resort between the two tracks farthest apart, never on a street),
  posts keep out of other buildings (`block`), arcade posts stand in front of a building that reaches under the roof.
- `_survey`: track-bed cells sampled evenly over the model (small models had none by a sampling fault: no clearance floor);
  hut rule (`roofKind` → 0: lower than 4.0 m over the rails, shorter than 11 m, no track bed of the map under it: stays a building).
- Tools: `rig.mjs` sets `pass` on the houses of the map as `_refreshCell` does (nothing is drawn in the rig); `fit.mjs` counts
  posts inside the structure gauge, on a carriageway and walled in; `cost.mjs` measures CPU time.
- Notes `.github/dev-notes/roofs.md` and the README paragraph are written (numbers still to be filled in / checked).
- Browser results so far (code of 14:45): six mobile mid boots (久我山, 中野, 大森, 八王子, 浅草, 東京) 0 errors, 0 warnings.
  `late.js` at 中野 ran while the code was being changed: to be repeated.
- The audit list `/tmp/claude-0/s/543019230490/scratchpad/audit/air/plates.json` is complete: 438 places; 49 of my 56 are in it.

Found, being worked on now: real buildings higher than 32 m over ground-level tracks stay closed (恵比寿 70 m and 53 m, 立川 47 m,
大井町 39 m, 大森 40 m): trains run through them. The audit counts 34 places, 4,126 m². They are "other buildings over a
railway" of the task: to be opened as storeys (cut over the railway zone, floor at 5.8 m) when a track bed of the map passes
under at least 60 m² of the model itself.

Remaining after that:
1. Detector AFTER on the final code: `rm roofs/out/det_after3.ndjson; roofs/tmp/run_det2.sh <checkout> roofs/out/after_places.json roofs/out/det_after3.ndjson`
   (56 places, 25 min), then `python3 -I roofs/tmp/dtab.py after_places.json det_before.ndjson,det_before2.ndjson det_after3.ndjson`
   and `python3 -I .github/dev-tools/roofs/score.py sample.json det_after3.ndjson` (rule score); the top of the audit list as "after only".
2. Pictures: before pictures are being taken (`roofs/shots/before`, task of 15:05); after pictures must be taken again on the final
   code (`roofs/tmp/run_pics20.sh <checkout> roofs/shots/after2 1`); sheets with `sheet.py`, looked at.
3. Boots on phone and desktop at six places, `late.js` at 中野 and 久我山, a walk in the browser under ten roofs, the ride (rig).
4. Costs: `roofs/tmp/run_cost.sh roofs/out/cost.ndjson` (done once on the code of 14:47; repeat one round at the end).
5. Numbers into the notes, fetch/merge of origin/main, report.

## 15:40 UTC

Done since 15:10 (commit 89efcf4 and the one that carries this entry):
- High buildings (32 m and more) over ground-level tracks are opened as storeys when a track bed of the map passes under
  at least 60 m² of the model itself (`tall` in `_survey`); over streets they are opened as before (only where a street
  passes through). 18 big stations checked in the rig (`roofs/tmp/run_tall.sh`): 恵比寿 2 models, 立川 4, 大井町, 大森, 池袋 2,
  品川, 新宿, 国分寺, 北千住, 渋谷 2, 町田.
- The level of the rails is no longer the lattice ground under cells of the model: `_railsAt(t, bed)` reads it on the lines of
  the tracks (every 2 m, where the model itself, footprint or roofs, is within 2 m of the line): `world.terrainY` (with the
  bed the game builds under a track), or `world.floorY` for a track on the deck of a bridge (`ways.decks`). `_railY` = the
  highest of them. Reasons: 秋葉原 (lattice 2.6 m, bed 6.8 m), 上野 (a roof under a higher model: the height map holds the
  higher one only), 錦糸町 (ramp).
- `overTracks`: where a model is too low for a floor at 5.8 m and a storey of 2.6 m, the opening still goes up to 4.6 m over
  the rails as far as the roof allows (上野 13106:420: trains touched the ceiling).
- Every cut model with rails under it keeps `C.bed` (before: only those over a railway by a quarter of their cells).
- `roofPlan`: raster capped at 30,000 cells, `block` asked only where a post might go (the survey of the big shed at 中野
  took 11 ms warm, now 2 ms).
- Tried and dropped: a clearance floor that follows the rails along a long roof (`floorAt`): it bent flat roofs; one floor
  per model over its highest rail is what is in the code.
- Rig results on the final code: touches of a train 0 at 久我山, 中野, 八王子, 東京, 恵比寿, 錦糸町, 秋葉原, 上野 (大森: 1 sample in
  an ordinary closed building beside the track, not opened by anything here); mixed arrival (`t7.mjs`) 0 differences at
  久我山 and 恵比寿.
- Tools: `steps.mjs` (warm time per model for survey and open), `walk.js` (browser: runs under a roof along its posts and
  walks at a post).

Running now (started 15:27; results under `/tmp/claude-0/s/543019230490/scratchpad/roofs/out/`):
- `roofs/tmp/run_final.sh` (ONE browser at a time): after pictures of the 20 models → `roofs/shots/after2`; walks at six
  places → `out/final/walk.ndjson`; boots phone mid + desktop high at six places and two low lite boots →
  `out/final/roofsF_*.log`; `late.js` at 中野 and 久我山 → `out/final/late.ndjson`; textured pictures → `shots/after2_tex_*`.
  Progress in `out/final/queue.log`.
- detector on the final code: `out/det_after3.ndjson` (56 places of the sample), then `out/det_audit.ndjson` (80 more
  places from the top 110 of the audit list `audit/air/plates.json`, after only).

Remaining:
1. tables: `python3 -I roofs/tmp/dtab.py roofs/out/after_places.json roofs/out/det_before.ndjson,roofs/out/det_before2.ndjson roofs/out/det_after3.ndjson`,
   `python3 -I .github/dev-tools/roofs/score.py .github/dev-tools/roofs/sample.json roofs/out/det_after3.ndjson`
2. sheets before|after from `roofs/shots/before` and `roofs/shots/after2` (`sheet.py`), look at them
3. costs on the final code: `roofs/tmp/run_cost.sh`, `steps.mjs` old against new at five stations
4. numbers and limits into `.github/dev-notes/roofs.md`; fetch origin/main and merge if it moved; report

## 18:55 UTC (second agent, took over at 17:41)

Code is final in commit 3789f29 (after it only notes, README and tools). Done since 15:40:
- Tracks on decks: `railDeck()`, `UNDER_DECK`; low roof parts over a track become slabs (`C.lids`, `lidSlab`); columns at the
  edges of a big opening over a street (`SPAN`, `block`); corners of walls that do not lie exactly under the roof's
  corner are raised too (浅草 13106:74#13 hung to the ground); undersides lighter; shelters of the map on posts
  (`js/tileworker.js`, `js/meshers.js`).
- 東京 had only 3 columns under each 200 m shed: the mapped line of the platform's edge lay between strip and track.
  `TRACK_NEAR` (`js/roofs.js`): 102 → 354 posts there. 上野, 町田: `STATION_M2`.
- The audit's detector counted posts as nobody's; the patched copy is `roofs/air/measure.js` (triangles of `C.roof.geo` and
  `C.lid` belong to their model). `roofs/air/cmp.py` compares two sweeps on the places both have.
- Pitfall: `gate/tools/g.js` never starts when ROOT holds `..` (every file outside "ROOT" is refused): give a clean path.

## 22:00 UTC (third run; the machine restarted at 20:46 in between, nothing was lost)

Code is final in commit 920e43f (after it only notes and README). main has not moved since 29bf321: nothing to merge. Not pushed.
- 7d08db1, 01acbf4: low shelters are moved beside the track instead of raised; sheds told from arcades by the model alone; portals and T-shaped
  piers under storeys over a whole street; planning of the posts in a slice of its own; bus shelters on squares; no hairlines in ceilings.
- ed01c25: the last-resort post keeps clear of every track, also one that branches off (玉川上水: a post stood 0.7 m from a track); no post in a
  street that crosses a shelter (蒲田). 920e43f: girders stay 4.3 m over the rails (東十条, 駒場東大前: trains touched them).
- Results (scratch roofs/): sample `out/det_f10.ndjson`, 80 audit places `out/det_f10b.ndjson`, air sweep of all 438 places on 01acbf4
  `air/res/final8.ndjson`, 66 of them again on the final code `air/res/tree10.ndjson` (same numbers), step times `out/st10.ndjson`,
  `out/st10t.ndjson`, boots `out/final10/`, pictures `shots/v7`, `shots/v8`, `shots/v9`.
- Tools of this run (roofs/tmp): t60.mjs = dev-tools posts.mjs (posts in the gauge or on a street), t63.mjs = plan.mjs (a model from above with posts and ways), t64.mjs, t65.mjs.

Remaining: nothing of this small release. Known limits and the next pieces of work: `.github/dev-notes/roofs.md` ("The audit list", "What comes next").
