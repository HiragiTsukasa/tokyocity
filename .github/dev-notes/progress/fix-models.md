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
| 6 | real buildings examined again and again | minor (half of a major) | in work (new code examines only when more map has come in) |
| 7 | one ramming of 17 goes 0.75 m through a wall | minor | open |
| 8 | bus stop sign hides the avatar on arrival at 奥多摩湖 | minor | open |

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
