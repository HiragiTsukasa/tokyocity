# fix-models — hand-over log

Task: findings of the independent review of roadmap items 3-4 in the area "real buildings (PLATEAU), invented heights,
camera at walls" (`review-3-4.md`). Checkout: `…/scratchpad/wt/fix-models` (branch `wt-fix-models`, never pushed itself;
pushed as `HEAD:claude/dazzling-albattani-mkq9ta`). Scratch: `…/scratchpad/fm/{tools,out,shots}`, frozen baseline
(`c2b7037`) in `…/scratchpad/fm/base`.

Files: `js/plateau.js`, `js/plateauworker.js`, `js/camera.js`, `estimateHeight` in `js/tileworker.js`, arrival direction in
`js/ui.js`.

## State

| # | finding | severity | state |
|---|---|---|---|
| 1 | slanted plates under opened station / mall models | major | fixed |
| 2 | real walls drawn across opened streets | major | fixed |
| 3 | invented towers in the palace and 赤坂御用地 | major | fixed |
| 4 | solid walls beside openings do not block | major | fixed |
| 5 | camera leaps up to 7 m at abutments | major | fixed |
| 6 | real buildings examined again and again | minor (half of a major) | fixed |
| 7 | one ramming of 17 goes 0.75 m through a wall | minor | fixed |
| 8 | bus stop sign hides the avatar on arrival at 奥多摩湖 | minor | fixed |

## Log

### 1, 2, 4 — opened models are cut, no longer bent (`js/cutout.js` new, `js/plateau.js`)
Cause of all three: a model over a street or track was opened by raising those of its corners that lay near the opening.
Faces with one corner outside became slanted plates; faces whose corners all lay outside kept standing across the street;
and because the wall lines no longer fitted what was drawn, `world._open` switched off *every* wall within a cell or two of an
opening, solid ones too.
Now: the cells of the model that belong to the street / track (`planOpening`) get a straightened outline, the triangles are cut
along it (`_cut`: walls at the outline, flat faces split, everything inside and below the clearance height goes), and the hollow
model is closed again with a ceiling and walls (`_line`, plain wall material, colour of the foundation wall). The wall lines
are cut at the same places (`_stand`, `_wallAt`), the closing walls block too: what is drawn blocks, and nothing else.
Low sheds over tracks and arcades (kind 2) are still raised as a whole.
- decisions: a public street under a model < 48 m is opened whatever share of it the map has as a building (a footprint a
  little off used to close it); a street of two lanes or more whose middle runs ≥ 6 m lengthwise under a model *and* a building
  of the map is opened (monorail stations over 多摩モノレール通り); an underside lower than one can walk under counts as standing
  on the ground (skybridge in the court of 宮下公園).
- each building is examined again only when more of the map under it has come in (`t.seen`), in slices (`_refreshWalls(t, until)`).
- removed: `Plateau.openNear`, `t.undo`, `t.y0`, `t.yg`, `t.mouths`, the third argument of `world.setSolid`. Reviewers' tools
  that use them have to be adapted (`rw/tools/s_cv.js`, `s_pt.js`, `s_scan.js`, `s_tri.js`, `gate/tools/x_probe.js`: `openNear` → `openAt`;
  `rf/tools/seat.js`, `slant.js`: `t.undo`).
- **new file `js/cutout.js`: the release gate has to raise its `?v=` with the others.**

Measured with `fm/tools/meas.mjs` (Node, no browser; reproduces the reviewer's points) over 32 places, before → after:
drawn walls across a street that do not block 54 → 0; the same over tracks 168 → 56 (what is left: buildings the map has over the
tracks, higher than 32 m); slanted plates 127,006 m² in 105 models → 0; drawn walls that do not block 7,465 m → 75 m; solid
behind and not blocking 5,587 → 1,151 m (roofs raised as a whole in front of a neighbour that blocks itself); street centre lines
inside a wall 228 → 212 m; triangles +0.14 %. Pictures: `fm/shots/n3_*.jpg` (after), `rf/shots`, `rw/shots` (before).

### 5 — camera (`js/camera.js`)
`_reach` replaces `_over` and the search in `_apply`: one pass over the ground behind the player gives the longest boom whose lift
stays under 2.2 m *and* under 0.9 m per metre of boom; a steeper step of the ground (abutment, retaining wall) ends the boom in
front of it, down to first person; a lifted camera stays below a bridge overhead; higher ground right beside the camera pulls in
the near plane instead of lifting the camera over it.
`fm/tools/cam.mjs` (back to a ground wall, ±260 m): 宮下公園 height over the eyes median 2.82 → 0.61 m, over the cap 16 → 0,
above the bridge 9 → 0; 御茶ノ水 median 2.93 → 0.48, largest 7.78 → 3.22 m, over the cap 92 → 0, above the bridge 16 → 2.

### 3 — heights the map does not know (`guessHeights` in `js/tileworker.js`)
What the data has: OSM gives heights only for the parts of the 宮殿 (7–17 m, used as before); 宮内庁庁舎, 伏見櫓, 坂下門, 桜田門 have
neither height nor storeys. The laser scan of the metropolis (CC BY) is published for the city around, but the sheets over the
palace grounds and most of 赤坂御用地 are withheld (0 MB, or no points inside the grounds). So there is no public height to follow
and no table of heights was written: these buildings stay guesses, but low ones.
- the guess no longer scales with the median height of the whole 2 km tile (Marunouchi's towers) but with the mapped heights and
  the built share within 150 m and the footprint; one or two storeys in palace grounds, parks, gardens, woods, cemeteries and for
  the hall that holds the point of a temple or shrine; never above 31 m.
- fitted and checked against the real models that stand on 7,000 footprints of unknown height at 19 places (each place predicted
  from the others): typical error a factor of 1.65 → 1.4, wrong by more than a factor of two 34 % → 20 %; on green land the real median
  is 5.7 m (guess before 10.6 m).
- guessed buildings above 20 m left on screen: palace 28 → 0, 赤坂御用地 9 → 0, 町田 9 → 0, 銀座 6 → 4.
- tools: `fm/tools/est.mjs` (list), `estcmp.py` (against the real heights), `estfit2.py` (fit); pictures `fm/shots/{b,a}_kokyo.jpg`,
  `ba_akasaka.jpg`.
- not touched (roadmap 6): the facades of these guessed buildings are still those of the city (galleries of flats at 伏見櫓).

Checks of 1, 2, 4, 5 in the browser with the reviewer's own programs (copies in `fm/tools/rw/`, `openNear` → `openAt`):
- his walks at 宮下公園, 神宮通り, 明治通り, ヒカリエ and 有楽町 (`s_steps.js`, 56 steps with the real keyboard): steps through a
  drawn wall 26 → 0, steps with the player hidden 8 → 0 (his logs `rw/out/{miya,shibu,hika,yura}.log`, mine `fm/out/n_*.log`; sheet `fm/shots/walks_after.jpg`).
- `s_scan.js` 宮下公園, back to a ground wall: lifted by more than 1.5 m 37 of 47 → 10 of 45 (all with a boom of 2.5–4.3 m, at steps lower
  than 2.2 m), median height over the eyes 2.84 → 0.48 m; hidden by something drawn 10 → 3 (`s_occl.js`; the three stand below a railway wall
  1.9 m high that carries a parapet: the camera looks over the ground, not over the parapet). Part B of that program asks where the old
  "ignore all walls" rule would have applied and no longer measures anything.

### 7 — walls that push to and fro (`js/player.js` `_hop`, `World.wallDist`)
Where the reviewer's ram went through (−6290.63, 2396.04) two models stand 0.9 m apart at one end and 0.55 m at the other: the player (0.9 m with
the walls' thickness) just gets in, is pushed from one wall to the other and got a little deeper with every step until he was through.
Now no step that touches a wall of a real building brings him closer to one than he was. His own ram #9 does not start in front of the
building but inside it (0.7 m behind its north wall: `solidAt` leaves a strip of about 1.2 m inside the walls); from there the game leads the player out, through
the wall, on purpose (`collide` → `_escape`). That is unchanged.
- `fm/tools/wedge.mjs` (the real player in Node, 400 runs each with small differences, 4 step lengths): into the gap from its open end, through a
  wall 300 → 0; started in the middle of the gap 400 → 7.
- `fm/tools/ram.mjs` (thousands of rams from random places and angles, one drawn wall crossed at 0.5 or 1.2 m = 1): 道玄坂 on slopes 60 → 4 of 2,500; 渋谷,
  宮下公園, 新宿, 秋葉原, 銀座, 中野, 多摩センター, 飯田橋 349 → 28 of 12,000 (this holds finding 4 too).
- What is left are walls that are drawn but have no wall line; see `open-issues.md` 9.

### 8 — arrival behind a stop sign (`js/ui.js` `placePlayerNear`, `js/props.js` `standing`)
The props of the arrival cell were often made only after the view had been chosen. `Props.standing(x, z, r)` makes those of the cells at the
spot at once (the screen is dark then; 0 ms at most places, up to 0.29 s on the loaded test machine) and returns what stands there; a direction with a post, sign or tree between camera
and player loses against any free one.
`fm/tools/rw/s_arr.js`, 24 arrivals (list and stations): player covered by a prop 1 (奥多摩湖, 12 of 12 rays) → 0; no other arrival got worse.

### 6 — examining the buildings while the map comes in (`js/plateau.js` `_refreshWalls`, `_standing`; `js/cutout.js`)
A building is looked at only when more of the map under it has come in, in slices of the frame's budget, and the work on one building is
smaller: the outline of a way walks over the cells of that way only, a footprint is filled along its edges. Both give the same result to the
last bit (`fm/tools/same8.mjs`, `same9.mjs`: 400 windows, 6,000 polygons, 0 different).
東京駅, start in the browser (iphone, mid), old → new, run in turn:
- thread time from a trace, two runs each (`fm/tools/thr.js`; not disturbed by the other programs of the machine): `_refreshWalls` 721 / 630 →
  552 / 497 ms, longest single call 164 / 121 → 37 / 28 ms; `_survey` 1,473 / 1,558 calls → 786 / 766; js/plateau.js as a whole (`update`) without
  `_applyStep` 976 / 876 → 798 / 721 ms. (`_applyStep` itself went from 659 / 609 to 73 / 72 ms, but that is no saving: the shared facade textures, 0.55–0.6 s, used to be
  made with the first real building; now that the ground is downloaded first they are made with the first map cell.)
- the reviewer's `survey.js` (wall clock, loaded machine): examinations without a decision 950 (1,856 ms) → 566 (302 ms); 渋谷 1,160 (132 ms) → 773 (32 ms),
  `_refreshWalls` there 1,894 → 1,243 ms.
- the reviewer's `prof.js` (wall clock, two runs each on a machine with a load of 20): js/plateau.js + js/cutout.js 1,776 / 1,674 → 1,526 / 1,945 ms of
  11.7 / 12.8 → 12.7 / 15.2 s script; the second run stood under more load as a whole. Before the terrain stage it was about 0.47 s: what is left is the one
  honest look at some twelve station models of 100 × 400 m (15–50 ms each) and the seats on the ground.

### Outside my files
`js/world.js` (`wallDist`; the unused `_open` hook and the third argument of `setSolid` are gone), `js/player.js` (`_hop`), `js/props.js` (`standing`),
`README.md` (the sentence on opened real buildings).

### For the others
- 宮下公園 (−5943.18, 2131.35): between the abutment of the street bridge and the railway embankment the ground is a steep wedge (14.9–20.2 m) with a
  view under the deck (`fm/shots/hole_a.png`, `hole_b.png`); not reachable on foot. (streets / tracks)
- Drawn parapets and piers of retaining walls can stand between camera and player (the camera follows the ground only): (−5973.18, 2368.35),
  (−5972.18, 2342.85) yaw 5.01, (−5949.18, 2043.85). 6 of 608 ordinary spots there, as before.

### End (07:40 UTC)
All eight findings are fixed and pushed. Checked last on the state merged with the ground, track and loading work up to `5d7c7f0`: boots at 東京駅, 渋谷 and 多摩センター without
errors or warnings; openings measured again at 6 places (street spots closed 4 → 1 and hanging parts 113 → 40 m² better with the covered streets of fix-tracks, all else
unchanged); rams at 4 places 17 of 6,000 (before 349 of 12,000), all of the two kinds of `open-issues.md` 9. Final pictures: `fm/shots/fin_{tama,shibuya,miya}.jpg` (one merge earlier).
