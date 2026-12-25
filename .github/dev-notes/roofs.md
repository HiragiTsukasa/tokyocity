# Roofs over streets and tracks (platform sheds, station buildings over the tracks, arcades)

What the game makes of a real model (PLATEAU) that lies over a street or over a railway, why, how sure the rule is,
what it costs, and what is not as in reality. Code: `js/roofs.js` (calculation only: no three.js, no DOM, no window) and
the canopy part of `js/plateau.js` (`_survey`, `_levels`, `_raise`, `_frame`, `_foot`, `_railY`, `_line`). Tools:
`.github/dev-tools/roofs/`. Log of the work: `.github/dev-notes/progress/roofs.md`.

## What was wrong

PLATEAU delivers a platform shed, an arcade, a footbridge or a station building over the tracks as a solid block from the
ground to the roof. The published game (v5) opened such a block "as a whole" when it was low and lay over tracks, or long
and low along a street: every corner below the roof was lifted to 0.45 m under the top. What was left was a bare plate in
the air: no posts, no walls, no floor, no collision, the photo of the facade squeezed onto its rim (the "table top" at
久我山: the station building over the tracks, 1,284 m², 24 m from the nearest thing that could carry it).

## The rule (what a model is)

All from data the game already has when the tile is on screen: the model (outline, heights, roof triangles), the ways of
the map around it (tracks, streets, footways, platforms, houses), the ground.

A model is looked at only if it lies on a way of the map (`_survey`). Then, with `top` = its height over the ground,
`above` = its height over the highest rail under it (`_railY`; equal to `top` on level ground), `len`, `wid` =
the principal axes of its cells:

1. Over a railway (a quarter of its cells or more on the bands of tracks), lower than 32 m, and either `above` < 11.6 m
   or the map has no house under 70 % of it: `roofKind()` in `js/roofs.js` decides
   - **a hut** (0: not opened at all, it stays the building it is) if `above` < 4.0 m, `len` < 11 m and no track bed of
     the map lies under it: lower than a train and shorter than a car, beside the track: a waiting room, a kiosk, a
     relay hut. (Where the map draws a track through such a model, it is a roof on posts all the same and is raised
     over the train: a train never runs through a building that the game could have opened.)
   - **storey over the tracks** (3) if it is a bridge: `above` ≥ 5.5 m, `len` ≥ 2.2 × `wid`, and its long axis lies
     ACROSS the tracks (|sin| of the angle > 0.7): a footbridge or a passage, whatever its height;
   - **roof on posts** (1) if `above` < 8.3 m: too low to hold a floor above the overhead line (5.8 m) and a storey (2.6 m);
   - **roof on posts** (1) if `above` < 11.6 m and it is long and narrow along the tracks (`len` ≥ 4 × `wid`, |sin| < 0.35):
     a high platform shed;
   - **storey over the tracks** (3) otherwise.
2. Along a street: **arcade** (2) if it is long and narrow (`len` ≥ 10 m, `len` ≥ 2.5 × `wid`) and
   - lower than 8.4 m with at least 55 % of its cells on streets or footways and no house of the map under 70 % of it
     (the published rule), or
   - lower than 15 m (`ARCADE_MAX_H`), not over a carriageway (at most 30 % of its cells), with at least 55 % on streets
     and no house under 70 %, or with streets or footways running under it for at least 0.8 × `len` of centre line (a
     street runs under it from end to end: 蒲田, 大森, 佐竹).
3. Anything else lower than 32 m that crosses a carriageway or tracks is **cut** where they pass (kinds 3 and 4, as before:
   decks, bridges between buildings, buildings a street passes through). A model that rule 1 calls a storey goes this way
   too, but is opened over the whole railway zone (below).
4. A building of 32 m or higher is a **storey over the tracks** as well when a track bed of the map (2.1 m to each side
   of a track's line) passes under at least 60 m² of the model itself: a station building over the platforms (恵比寿 70 m
   and 53 m, 立川 58 m and 36 m, 大井町 50 m, 品川 44 m, 国分寺 55 m, 北千住 51 m, 町田 57 m, 大森 40 m). A tower beside the
   tracks that the band of a track merely touches stays as it is. Over streets such a building is opened as before, only
   where a street passes through it.

`t.cv[i]` keeps its meaning: 0 undecided, 1 building, 2 opened as a whole (now: a roof on posts), 3 cut over ways
(storeys over tracks are among them: `C.roof.mode === 3`), 4 a building that a street passes through.

What a model over tracks is depends on `above`, and the ground comes late (elevation tiles): when a tile is re-seated and
the level of the rails under an opened model has changed by 0.5 m or more, the model is decided anew (`_seat`).

The level of the rails (`_railsAt`, `_railY` in `js/plateau.js`): points every 2 m on the lines of the tracks of the map
where the model itself (what it stands on, and its roofs) is within 2 m of the line; at each the surface the track lies on
(`world.terrainY`: the ground with the bed the game builds under a track; for a track on a bridge or a viaduct
`railDeck()`: the deck the game draws under it. `world.floorY` does not know rail decks). `_railY` is the highest of them.

A model beside or under a viaduct (`UNDER_DECK`): when most of the rail points of a model lie on decks and its top is less
than 4 m over those decks, the tracks do not count for it: it is a building under or beside the viaduct, or a station the
game cannot open yet (roadmap item 5), and it is judged by the streets alone.

## The constructions

**Roof on posts over a railway (mode 1: platform shed, roof over depot tracks).** The roof triangles of the model are not
touched: where the model is LOD2 the real roof form stays (gable, monitor, butterfly). Every corner of a wall or of the
underside is raised to 0.45 m under the roof at that corner (`_raise`): what remains is the roof, as thick as an eaves
board, drawn as a plain wall instead of a squeezed facade photo. Nothing of it stays lower than 4.6 m over the highest
rail under the model: a roof corner lower than that is raised to 5.05 m over it (a roof that low lies over the track
only because map and model do not fit, or because the game's ground is not the ground it stands on). Steel posts (0.22 m square, light grey) stand at a
pitch of about 7.5 m along the tracks, a beam (0.16 × 0.30 m) across under the roof at every row:
- a strip with a track on both sides (island platform): one row down the middle, two rows (at ¼ and ¾) if the strip is
  wider than 9.5 m;
- a strip with a track on one side (side platform): one row at the back, 0.5 m inside the roof's edge;
- no track beside the strip: both edges, or the middle of a narrow one;
- where the roof lies over a track all the way (map and model do not fit, or a roof over depot tracks): posts at the
  edges of the roof moved outwards off the track (up to 3 m): a portal over the track; then slim posts between the
  tracks outside their structure gauge, as the posts of a gantry stand; then a portal with posts up to 9 m beside the
  roof; and as the last resort one post between the two tracks farthest apart, at least 1.7 m from both centre lines.

**Arcade and any other roof along a street (mode 2).** As above (roof kept, underside raised), posts (0.20 m) at both
edges of the roof at a pitch of about 6 m with a beam across; a roof narrower than 3.2 m along one side of a street
(pavement arcade) gets one row on the side of the carriageway (the kerb). An arcade over more than one street, or over
a bent one (wider than 14 m by its principal axes), is followed street by street: a pair of posts every 6 m along each
street or footway under it, none where another street joins. Where a building reaches under the edge of the roof the
post stands in front of it.

**Storey over a railway (mode 3: station building over the tracks, footbridge, free passage, any building over tracks).**
The model is cut open (the existing machinery of `js/cutout.js`) over the railway zone only: the bands of the tracks, the
strips between tracks no more than 13 m apart (`railZone`: island platforms), and the platforms of the map. What stands
beside the railway (stairs, lifts, entrances, the wings of the building) stays closed down to the ground with its real
walls. The part over the railway keeps its walls, windows and roof and gets a floor (a plain ceiling seen from below) at
5.8 m above the rails (`RAIL_CLEAR`: contact wire at 5.0 m, standard, plus its suspension), or lower where the model is
too low for that: at least 2.6 m of storey stay, and where even that leaves less than a train needs, the opening goes up
to 4.6 m over the rails as far as the roof allows (`overTracks`). Concrete columns (0.6 m square, in the colour of the
building) stand under it at about 9 m: one row in the middle of a strip between two tracks, one row at the back of a
strip beside one track (none where the model itself stands behind it), never within 2.7 m of a track centre.

Where a part of the roof of such a model is lower than its floor over the rails (a low wing over a track), that part gets
a thin slab of its own at the height of the floor (`lidSlab`, `C.lid`), so that no train runs through a roof.

**Building that a street passes through, deck, bridge between buildings (kinds 3 and 4 without tracks).** Cut where the
carriageway passes, up to 4.6 m, ceiling and walls plain, the rest stands and blocks. New: when at least 60 m² are opened
and hardly any wall is left round the opening (total length below the square root of the opened area), columns stand at the
edges of the opened area, about 9 m apart, where nothing of the model stands beside it (`roofPlan` mode 3 with `block`).

**Shed or shelter of the map (no real model).** A footprint without a mapped height, no wider than a platform (mean width
12 m or less), is a thin roof on posts and not a house if its centre lies on a mapped platform, or if at least 60 % of its
outline runs within 3.4 m of the centre of a surface track (`js/tileworker.js`, "shelters"; drawn by `buildShelter` in
`js/meshers.js`). It is 2.9 to 3.2 m over the ground, or 4.7 to 5.1 m where it comes within 1.9 m of a track. No post
stands on a track. These posts are drawn only, they do not block.

Undersides are drawn lighter (a flat grey for real models, a factor for the generated ones): they were nearly black.

Nothing changes for a model that does not lie on a street or on tracks of the map: `_survey` returns before any of this.

## Where posts and columns stand, and what that is based on

WHERE the real posts stand is in no data the game has (PLATEAU models are solid blocks or outer shells; OpenStreetMap has
no posts). The outline, the heights and the roof form are real; the posts are placed by these rules, which keep the
distances that Japanese regulations require, at pitches that are assumptions:

- Platforms. 「プラットホームにある柱類とプラットホームの縁端との距離は 1.0m 以上とする。」「プラットホームにあるこ線橋口、
  地下道口、待合所等とプラットホームの縁端との距離は、1.5m 以上とする。」(国土交通省「鉄道に関する技術上の基準を定める
  省令等の解釈基準」, https://www.mlit.go.jp/common/001968198.pdf, listed on
  https://www.mlit.go.jp/tetudo/tetudo_fr7_000036.html). The game: no post within 2.7 m of a track centre (the edge of a
  platform lies about 1.5 m from it: at least 1.2 m behind the edge) plus what a raster cell reaches.
- Structure gauge. Same document, Ⅲ－９ 第２０条（建築限界）関係: 「建築限界内には建物その他の建造物等を設けないこと。」
  with 1,900 mm from the track centre in the standard figure. The game: the gantry posts between tracks keep 2.05 m
  (1.9 m + half a post) plus what a raster cell reaches; only the last resort (one post between the two tracks farthest
  apart) may stand nearer, never nearer than 1.7 m (the cars of the game are 1.45 m to each side).
- Overhead line. Same document: 「普通鉄道（新幹線を除く。）における架空単線式の電車線のレール面上の高さは、５メートルを
  標準とし、直流にあっては４．４メートル以上…」. The game: the floor of a storey over tracks at 5.8 m; nothing of a roof
  on posts lower than 4.6 m over the rails (the trains of the game are 3.98 m high; it draws no overhead line in the
  walking view).
- Arcades. 「アーケードの取扱について」(昭和30年2月1日 国消発第72号・建設省発住第5号・警察庁発備第2号) 別紙
  アーケードの設置基準 (copy: https://www.pref.shizuoka.jp/_res/projects/default_project/_page_/001/015/984/11_akeidosettikijun.pdf):
  「地盤面からの高さ 4.5ｍ以下の部分には、柱以外の構造部分を設けないこと」, 「柱は、なるべく鉄管類を用い、安全上支障がない
  限り細いものとすること。」, 「道路に設置する場合にあっては路端寄りに設けること。但し、歩車道の区別のある道路であって歩道巾員
  3ｍ未満の場合には、歩道内の車道寄りに限り…」, and for an arcade over the whole street 「柱以外の構造部分の高さは、地盤面から
  6ｍ以上であること」. The game: posts at the edges of the roof, slim, never on a carriageway (carriageway half width +
  0.45 m), a pavement roof on the kerb side.
- Pitch. No regulation or standard with a number was found (searched 2026-12-25). 7.5 m (shed), 6 m (arcade) and 9 m
  (columns of a storey) are assumptions in the range usual for such structures. They are constants in `js/roofs.js`
  (`PITCH`); a data source with real post positions would replace `roofPlan`, nothing else.

## The feet: one function

`Plateau._foot(x, z)` in `js/plateau.js` is THE height a post, a column or anything else put under a roof stands on: the
walking surface where the map has one (`world.groundY`: a pavement, a platform, with its kerb), else the drawn ground.
`_frame` asks it for every post, at first and again whenever the tile is re-seated or opened again. When platforms are
raised to their real height (roadmap item 5), `world.groundY` answers the raised surface and the posts follow without a
change here; if the raised platforms get a surface of their own, `_foot` is the one place to ask it. The tops of posts
come from the roof itself (the height map of the tile under the roof at that post, `R.under`) or from the floor of the
storey. `_railsAt(t, bed)` (with `_railY`, its highest value) is the matching function for the height of the rails
under a model: today the ground with the track bed of the game, or the deck of a bridge; a viaduct or a cutting from
item 5 has to answer there, and stations on viaducts will then become sheds on raised platforms by the same rule.

## Fit with the rest

- Trains: nothing of a roof on posts stays lower than 4.6 m over the highest rail under it (`_raise`: what is lower is
  raised, a roof 0.45 m more); the floor of a storey is 5.8 m over the rails where the model allows it and 4.6 m where
  it is low; posts keep out of the bands above.
- Walking: every post and column is a collision line of the tile (`C.lines` → `world.setWalls`), posts as one short line
  along the row, columns as a cross; the boxes of such models are widened by what a post may stand beside its roof.
  The standing parts of a storey block as before. Under a roof on posts and under a storey the ground is walkable.
- People, cars: posts never stand on a carriageway band or in the middle of a footway of the map.
- Both modes and all qualities: the posts, beams and columns are part of the tile's liner mesh (one mesh per tile,
  material of the plain walls), so they exist with `lite=1` (shapes) and `lite=0` (photos) and in low, mid and high.
- Late elevation data, replaced tiles: `_seat` re-levels what was opened, raises again, rebuilds the frames (`_frame`)
  and decides a model anew if its height over the rails changed; `_openAgain` does the same when the meshes of a tile
  are replaced.
- Far view: a tile shown as shapes only is treated the same (the frames are small: see the costs).

## For the release gate

- `js/roofs.js` is a new file: it is imported as `./roofs.js?v=5` from `js/plateau.js` and imports `./cutout.js?v=5`.
  When the query version is raised, raise both.
- Edits outside the new file are in `js/plateau.js` only (import line, `ROOF_POST`, `_ways` (`.plats`), `_survey`,
  `_levels`, `_raise`/`_lower`, `_railY`, `_foot`, `_frame`, `_decide`/`_openAgain`/`_seat` calls, `_line`,
  `_refreshWalls` box). `js/cutout.js` and `js/plateauworker.js` are untouched: the work added here runs on the main
  thread inside the existing slices (`_refreshWalls` is time-boxed per frame, one model at a time).
