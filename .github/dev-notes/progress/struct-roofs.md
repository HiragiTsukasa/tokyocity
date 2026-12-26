# struct-roofs: log (roofs release, cell worker and roadmap item 5 joined; what the roofs release left)

- 2026-12-26 17:35 UTC start. No earlier run. Fast-forward to 37233a9; struct-shapes, struct-levels, struct-walls contained (merge-base).
  origin/main 74a3aff holds BOTH releases (roofs + cell worker, gate PASS). 57ec4d5 was in already (struct-merge); the merge brought
  only notes, gate tools and one line of the README. No conflict, no js change, one query version ?v=7 (259).
- 17:55 UTC the detector of the audit (gates/air-sweep/measure.js) read `rd.elev`, a field that has not existed since struct-heights (now `rd.on`, `rd.ey`): raised tracks were judged at the ground or at the highest deck
  over the place. Mended (measured height of every piece), landmark bridges count as decks, and a new part `ride.js`: a train 2.9 m wide, 0.4 to 4.0 m over the rail, every 2 m along every track against all triangles of
  real models, liners and generated houses; every post against tracks and carriageways at its height. js/plateau.js keeps `C.roof.foot`, `.top` for it. All "before" numbers are measured with the mended detector on 8c11e93.
  Scratch: `/tmp/claude-0/s/543019230490/scratchpad/sr` (snap/base = tree after the merge; air/two.sh <root> <name> = sweep in two browsers; res/).
- 17:47 UTC built (not yet seen in the browser), decisions:
  - **J05**: `cell.halls` (js/platforms.js `hallsOf`): the raised platforms as straight pieces, sent to the main thread. js/deckcut.js `hallBands`: a platform inside a model is a band like that of a track; tracks, platforms and
    gaps up to 4.5 m between them get ONE ceiling (the lower roofs of the model less 0.4 m, 2.9 m over the platform to 5.8 m over the bed). Below the deck the rooms and the walls stay as they are. Posts stand on platforms (`Plateau._platformY`).
  - `Structures.modelRoof(x, z, y)` asks `Plateau.roofOver`: a model roof counts only if it is still there (not taken out with a band) and 2 m above the platform; the map's own thin roof is asked on the main thread, too (`_mapRoof`).
  - **J06/J26**: new js/railhouses.js in the cell builder after clearHouses.  **J30**: `_shift` takes the bed of a cutting for the foot of the foundation walls only; the seat of the building does not change.
- 18:08 UTC seen in pictures (21 stations): halls right at 葛西, 高島平, 石神井公園, 青砥, 亀有, 自由が丘, 浮間舟渡, 山下; mended after them: double posts (two records of one platform), ceilings in strips, posts that went from a viaduct roof
  down to the street, doubled linings of two models that overlap, a ground track that passes below a viaduct and through the model under it (`js/openings.js`: `carried`).
  Built, being measured: **J17** `ways.piers` (cell.columns higher than 3.5 m) count as supports in `roofPlan` mode 3 (`borne`: within 12 m along, head no more than 12 m below the roof). **J24** `_ways`: pieces of a street more than
  3 m over the ground are raised, more than 3 m below it they do not count, expressways on the ground are streets; a public street that goes on on both sides of a model runs through it whatever its height (`through`).
  First full sweep of the new tree (snapshot sr/snap/n1, without J17/J24) is running → res/n1.ndjson. J15 and J31 are in open-issues.md (28, 29).
- 18:55 UTC three sweeps done (n1, n3 all 438 places; n6 the 117 with cases left). Found and mended with them: platforms on the ground were taken for halls (walls beside ground tracks); ceilings missing where the model ends within
  a strip (deckcut `liningOf`: four samples across); walls of an opening at street level went up through the raised track (`wallBeside`); no wall nearer than 1.6 m to a track (`CAR_SIDE`); main streets run through a model lengthwise
  whatever their width (`street` 2 in `ways.lines`); only real piers count as supports (`pier: 1` in cell.columns); parts of a split house are hidden together (`b.src`); low map roofs over tracks lifted (`over`), storeys end below
  a viaduct that runs through them (`lower`); the wall at the edge of a deck between platform and train left out (js/spans.js `platformGap`: 武蔵境, 阿佐ケ谷, 亀有).
  The detector counted supports only from the ground: what stands on a deck or a raised platform is now carried by it; `C.nv` tells it whose lining it reads.
  Known, not mended: 小川 (-27526,-6264): the tower of the map stands on a podium that is hidden, because the real models there are older than it (1,061 m² in the air at 17.8 m).
- 19:10 UTC posts of roofs over raised platforms are planned from the platforms themselves (js/plateau.js `_postsUp`: a row down the middle, two rows on platforms wider than 8.5 m, nearer to the back of a side platform), no longer
  from the street below. Pictures of 30 stations judged; walls between platform and train gone at 武蔵境, 阿佐ケ谷, 府中. Test server: ROOT has to be an absolute path without `..` (else 403 on everything, no boot).
- 19:38 UTC sweep n11 (all 438, 0 errors) and the starting state again with the same detector (base2). Heights at 62 places 28,310 of 29,272 and the 11 lines: word for word those of the state this stage started from (the 28,791 of
  struct-merge had already changed before; the tools under `structures/heights` now import `?v=7`). Found with it: 片倉 (house on a slope: `over` looks at the lowest and highest ground), 南町田 13209:5#309 (floor of the model 1.1 m over
  the lower tracks: `_levels` takes the rail as the lower end). Final sweep n13 is running.
- about 20:25 UTC costs at five stations (cost5.js, before / after in turns, 3 runs) showed 東京 at 730 to 800 ms for cutting the sheds instead of 90 to 140, single steps of 75 to 128 ms. Cause: the height map holds one height per place, not whose it is; each
  of the eight long sheds was cut and lined for all tracks and platforms of the station. Mended: `_ownOf` (js/plateau.js: a mask of the model's own cells), bands kept while decks and platforms are the same (`t.bandsOf`), bands and mask as
  steps of their own in `_look`, boxes first in js/deckcut.js. Same meshes with and without the caches (meshsum.js, 東京 39 tiles, 北千住 14). The mask itself changes what is built (fewer walls inside other models): sweep again.
- 21:16 UTC final state n20 (= commit 5b70b02 js). Full sweep and ride (438 places, 0 errors): README of the air sweep has the table, `baseline.ndjson.gz` is this run. Real buildings that end in the air 60 → 10 (the mask), a train on raised tracks
  touches a model at 2 points of 237,539 (1,144 before). Boots 12 of 12 (東京, 渋谷, 葛西, 久我山, 八王子, 奥多摩, phone and desktop) without error. Walks under opened buildings: under.js (its columns `under` and `jump` measured nothing at first,
  mended, run again). Tried and dropped: a ceiling whose edge follows an askew roof (n21, n22): gaps at 葛西. Notes: roofs.md, air-sweep/README.md, open-issues.md 30 and 31.
- 21:33 UTC final state n24: triangle index, mask, bands and lining of a large model are steps of their own (`_look`, `_ownOf`, `_bands`, `_lining`, js/plateau.js); meshes identical to n20 (meshsum.js, 東京 and 北千住); confirmed with the 117 places of
  pts_bad.json: every kind of plate and every train ride the same, streets differ at four places for a reason that was there before (open-issues.md 32). Costs: open-issues.md 31. Walks under 15 opened buildings (汐留, 新橋, 台場, 立川北, 荒川遊園地前, 武蔵引田, 八王子,
  多摩センター, 浜松町, 渋谷, 東京, 新宿, 上野, 品川, 大崎): all arrived, largest step of the floor 0.19 m. 六本木ヒルズ (way of 2.2 m) and two paths at 中野 that bend do not arrive, the same as before.
- **Run 2**, 2026-12-26 21:45 UTC start. Tree clean at be70a2a, nothing new on origin/main. Plan, in this order: (1) steps of the main thread: `_bands`, `_ownOf`, `_lining`, `_cut`, `_compile`, `_line` become generators that yield on due()
  (js/step.js), results swapped in at once at the end, meshes must stay identical (meshsum.js against snapshot sr/snap/m0 = be70a2a); (2) trains beside closed models on the ground: a narrow band along the track is taken out of the model (`low`
  bands in js/deckcut.js); (3) J05 strips, J24, J06, J26; (4) open-issues 32: `_standing` looks only at the corners of a model, the survey at the ways 18 m around it; (5) sweep, ride, rides on the real train, pictures 20/10/10 with a verdict each.
- 22:10 UTC (1) done: `_openStep`, `_bandsStep`, `_ownStep`, `_liningStep`, `_cutStep`, `_compileStep`, `_lineStep`, `_finish` in js/plateau.js, `bandsStep`, `liningStep` in js/deckcut.js. What is on screen changes in one go when all is ready; `t.rev`, `C.rev` say that
  something changed meanwhile. Meshes identical to be70a2a at 東京 (39 tiles), 北千住, 葛西. Single steps (tool `cost7.js`: every call one step, prints those over 7 ms): `_bands` 46 and `_cut` 15 ms gone, 東京 now up to 9 to 13 ms by jitter, 59.8 before.
