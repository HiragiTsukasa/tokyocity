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
   Then the model alone is looked at (the cells above count every lower roof in its box): when tracks run along it, under it or no farther
   than 4.5 m beside it, and it has no more than 10 m² of roof to a metre of track (`waysAlong()`), it is the **shed of a platform** (1),
   however it bends (東京 13101:137#6 and #7, 飯田橋 13101:271#0, 恵比寿 13113:82#51, 船堀 13123:131#121: they had an arcade's posts, or
   posts at one end only). When it is larger than 600 m² and has more than 14 m² of roof to a metre of street or footway under it, it is a
   broad block that a path leads through (高尾 13201:146#114, 四ツ谷 13104:147#7) and no arcade.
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
board, drawn as a plain wall instead of a squeezed facade photo; at least 0.15 m stay (`CANOPY_THIN`) also where the highest ground
beside a station in a cutting (仙川) asks for more room, and posts and beams end under the roof there too. A post at the very edge of
the roof, over a cell of the height map with no roof in it, takes the height of the roof beside it. Nothing of it stays lower than 4.6 m over the highest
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

**Low shelter beside a track (mode 1, `slid`).** Tram stops and small platforms: a roof narrower than 6 m, shorter than 60 m and lower than
5.05 m over the rails that reaches into the way of a train. Model and map do not fit there by 0.5 to 3 m: a shelter 3 m high never stands
over the rails. It keeps its real height and is moved square to the track until its eaves are 1.75 m from the middle of every track
(`besideTrack()` in `js/roofs.js`, 3.2 m at most; `_slide` in `js/plateau.js` moves the corners and `_lower` moves them back); one row of
posts about 4 m apart under its own roof, as far from the tracks as it reaches. Where the street of the map reaches under it (tram stops
in the middle of a street) the posts stand there all the same: that is the platform, which the map does not know; a street that runs ACROSS
the shelter (蒲田) gets no post. The true position of the
shelter is the model's, not the drawn one: the notes of item 5 should put it back when the tracks lie where they really are. If there is
no such place within 3.2 m, the roof is raised as before.

**Arcade and any other roof along a street (mode 2).** As above (roof kept, underside raised), posts (0.20 m) at both
edges of the roof at a pitch of about 6 m with a beam across; a roof narrower than 3.2 m along one side of a street
(pavement arcade) gets one row on the side of the carriageway (the kerb). A portal across the whole way is built only where the
roof itself reaches over at least half of it: a pavement arcade with no room for a post at the kerb (小岩) rests on the houses beside it and has
no beam over the carriageway; only if no house stands there either it gets the portal (`across`), so that nothing hangs in the air. An arcade over more than one street, or over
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
strip beside one track (none where the model itself stands behind it), never within 2.7 m of a track centre. A strip
counts as beside a track when the band of the track begins within 4 m (`TRACK_NEAR`), also when the mapped line of the
platform's edge or a path along it lies between them (東京: 102 posts and columns before this, 354 after).

A model with less than a quarter of its cells on tracks is treated the same when at least 400 m² of track bed run under it
(`STATION_M2`: 上野, 町田): the whole railway zone is one open hall with columns, not one tunnel per track.

Where a street, or a street with a viaduct in it, lies under more than a quarter of its length and no column finds a place (stations of the
monorail and of the new transit lines: 万願寺, 舎人, 汐留, 台場), it stands on portals: a column on either side of the way, 14 m beside the
model at most (`PORTAL_REACH`), and a girder across (0.8 m wide, up to 1.0 m deep) every 9 m. That is a second pass of `roofPlan` (`far`).
Where neither side has a place, one pier stands between the two nearest tracks with a girder out to the storey. A girder stays 4.3 m over the
rails (`GIRDER_CLEAR`; where there is less room it lies inside the storey), and none is built over a track that does not count for the model
but passes close under its ceiling (`low`: 駒場東大前).
The real lines have such portals or T-shaped piers in the median; which of them stands where is not in the data used here. The piers of
roadmap item 5 (`t.shapes`) should replace them.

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
stands on a track. These posts are drawn only, they do not block. A narrow footprint of the same kind (8 to 60 m², longer than twice its
width) with its centre or a corner on the pedestrian area of a square is the shelter of a bus stop, 2.9 to 3.2 m high (`busStop`, 赤羽).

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

### On viaducts and in halls (struct-fix-stations, 2026-12-27)

- A post stands on the platform or railway deck that lies more than 2 m over the ground at its place (js/plateau.js `_frame`, `POST_UP`), a column of
  a storey as well. One that would stand on the street beside a viaduct and rise over it is moved up to 4 m on to the edge of the deck, if the roof
  reaches there, at least 1.9 m from the middle of every track (`_besideDeck`). Else it stays on the ground.
- A platform on the ground that comes to a street below it goes on over the street as a slab (js/platforms.js `gapsUnder`, `platformBridges`, `bridges`).
- A storey over tracks begins below the walkways measured in it (`_underFloor`), not over the highest ground under the building: one corner on a
  hillside does not count (`BANK`). At 日暮里 that had left only the roof, 9 m over the rails.
- A storey with walkways in it is a hall (`W.hall`, `C.flat`): floor 0.3 m over its underside, ceiling 4 m over the highest walkway or under the
  roof, the inside of its walls, a door of 2.5 m where a walkway meets its outer wall (js/deckcut.js `doorsAt`), an opening where stairs come up
  (`stepsOut`). The height of the ceiling is an assumption. Interiors proper are roadmap items 11 to 16.
- js/deckcut.js `bandsStep`: where only a part of a piece of a way is a walkway of its own (`walkwayPiece`), the rest of the piece is looked at like
  any other. It was left out before (新宿大ガード: 72 m of lid at the height of the hips; 両国).
- A roof on posts (kind 2) through which a walkway or a stair runs lower than 1.6 m over its floor is cut there, too (js/plateau.js `_lidsOut`, js/deckcut.js
  `lidsOf`): after it has been raised, with the same steps as a model that ways are cut through. Its posts end under the walkway.
- Checks: `.github/dev-tools/structures/stations/`.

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

## How often it is right, and what it costs

Measured 2026-12-25 on the code of this release.

Rule: 182 models labelled by eye from the air photo, the map and OSM (`sample.json`); 119 of them have a kind that can be
judged; 111 get the right construction (93.3 %). The rule was tuned while looking at the same sample: on new models expect a
little less. Wrong: 恵比寿 13113:76#78, 西国分寺 13214:18#576, 八王子 13201:703#135, 中野 13114:29#338 and
13114:91#321, 武蔵小山 13109:97#812, 浅草 13106:76#162, 亀有 13122:102#788.

| Detector of this work (`detect.mjs`, `fit.mjs`), 56 places of the sample | v5 | now |
|---|---|---|
| roof parts over ways | 308 | 319 |
| without posts, columns or walls of their own | 208 (80,452 m²) | 7 (320 m²) |
| carried by nothing at all | 117 | 0 |
| points where a train touches a model | 621 of 108,615 | 65 of 142,621, all in closed buildings (J05) |
| posts / inside the structure gauge / on a carriageway / not stopping a walker | 0 | 4,277 / 1 (八王子, a pier 1.83 m from the track centre: clear of the cars) / 0 / 0 |

The audit's own detector (`audit/air`, 438 places that had a finding; `measure.js` changed so that posts, beams and raised slabs
count as parts of their model):

| Kind, cases / places / sum | v5 | now |
|---|---|---|
| model opened as a whole, nobody carries it | 484 / 269 / 217,929 m² | 8 / 8 / 1,236 m² |
| … hardly carried | 31 / 28 / 19,466 m² | 5 / 4 / 2,272 m² |
| part of a cut model, nobody carries it (tracks, streets) | 47 / 54 / 10,289 m² | 37 / 41 / 5,624 m² |
| … hardly carried | 19 / 20 / 4,342 m² | 16 / 17 / 7,565 m² |
| ceiling too low over a track | 87 / 81 / 7,512 m of track | 2 / 2 / 20 m (a generated building at 中板橋; 東十条, 4 m, corrected after this run) |
| elevated track into a closed real building | 111 / 89 / 14,587 m | 2 / 2 / 42 m |
| track on the ground into a closed real building | 33 / 33 / 4,014 m | 15 / 15 / 142 m |
| public street into a closed real building | 32 / 32 / 330 m | 26 / 26 / 220 m |
| elevated track into a generated building | 51 / 28 / 4,778 m | 49 / 25 / 4,504 m |
| track on the ground into a generated building | 21 / 23 / 3,082 m | 15 / 18 / 2,963 m |
| generated building in the air | 6 / 7 / 2,032 m² | 9 / 10 / 2,815 m² (see below) |
| viaduct or bridge of the game, nobody carries it | 208 / 110 / 121,649 m² | 261 / 126 / 184,971 m² (see below) |

How to read it: the detector looks for something that carries within a few metres of every piece. The eight cases left are ends and
wings of roofs that do stand on posts: 高島平 (100 posts; its ends lie over the tracks), 浮間舟渡 (55), 東村山 (98), 玉川上水 (35), 緑が丘 (19), and 両国
17 m², 秋葉原 twice 6 m². The last two rows got worse: a deck of the game used to touch a closed building that has now been opened (the
piers of the real viaducts come with item 5), and generated buildings with a mapped height over the ground (立川) stand free for the same reason.
The run was made on commit 01acbf4; the two later commits move or take away single posts and girders (蒲田, 玉川上水, 東十条, 駒場東大前) and were
measured again at the places given below.

Train rides at the 95 places where the audit found a ceiling too low (250,131 points on the tracks): 287 touches, 279 of them
in closed buildings beside or around the track (J05), 8 in opened models (日暮里 13118:3 5, 羽田空港第3 13111:96 3). At
葛西臨海公園, 新高島平 and 旗の台: none.

Rides at 80 of the audit's worst places (241,684 points on the tracks) on the final code: 292 touches, 265 of them in closed buildings (J05);
27 in opened models: 大崎 21 (13109:115#248), 日暮里 5, 池袋 1. Posts there: 5,865; on a carriageway of the map 4 (西永福, a shelter under which a
narrow road of the map runs all along), 2 at 立川南口 1.80 m from a track centre (clear of the cars, 1.45 m), none lets a walker through.

Browser: walks under 29 roofs at 10 places (久我山, 中野, 大森, 八王子, 恵比寿, 浅草, 東京, 町田, 駒込, 巣鴨; phone; 16 of them on commit
e3c056f, 13 on 01acbf4): all arrived, all were stopped by a post (in the second round one walk at 大森 ran beside the roof, not under it).
Boots on the final code: 6 places (久我山, 東京, 蒲田, 万願寺, 上野, 八王子), phone mid and desktop high: 0 errors, 0 warnings, 1 request that failed
(八王子, phone). 久我山 low with `lite=1`: 0 errors (01acbf4). Late elevation: 久我山 the same as with elevation from the start; 駒込 the same but for
one post more (35 instead of 34) under its long shed.

| Costs, v5 → now | 久我山 | 中野 | 大森 | 八王子 | 三鷹 |
|---|---|---|---|---|---|
| triangles of real buildings | 109,936 → 109,958 | 121,989 → 121,850 | 106,609 → 106,552 | 110,961 → 110,997 | 151,225 → 151,152 |
| meshes (draw calls) | 5 → 5 | 8 → 8 | 12 → 12 | 12 → 12 | 10 → 10 |
| posts and beams, KB | 57 | 179 | 169 | 185 | 70 |
| longest step for one model, warm, ms | 0.5 → 1.72 | 2.6 → 2.67 | 3.93 → 5.08 | 2.02 → 3.06 | 2.73 → 2.72 |
| longest slice, cold, busy test machine, best of two, ms | 17 → 35 | 37 → 70 | 37 → 83 | 51 → 67 | 37 → 48 |

What a model is and how it is opened is one step; what stands under it (`C.late`, `_late` in `js/plateau.js`) is a step of its own, so that the
two never add up. The sheds of 東京 (200 m × 47 m) are the most expensive: 6.5 ms in v5, 8.2 to 8.6 ms now, and 5.2 ms for their posts in
the next slice; once per model when its tile arrives. That is a little over the 8 ms aimed at, at this one station. Cold (first models after the
start, code not compiled) the longest slice is longer than before by a half to twice; it was measured on a test machine that other programs kept busy,
and not on a real phone. `js/roofs.js`: 42 KB, 14 KB compressed.

## The audit list (11 kinds of errors)

| Kind | State | Proof, and what is left |
|---|---|---|
| J01 roof plate in the air | gone, but for ends of roofs | audit's detector 484 → 8 cases, 217,929 → 1,236 m²; each of the 8 is the end or a wing of a roof that stands on posts (see above). After item 5 with the present detector: 11 cases, 651 m² (before it 10, 720). The low tram shelters (熊野前, 小台, 宮ノ前, 滝野川一丁目, 西永福, 両国) keep their real height and stand beside the track. Looked at: 久我山, 東村山, 上中里 and more than 25 other models |
| J05 track into a closed real building | done with item 5, see "Tracks through real buildings" | elevated 73 cases / 1,811 m² → 4 / 52 (高島平 38, 高松 6, 葛西 4, 祖師ヶ谷大蔵 4); on the ground 17 / 181 → 1 / 32 (バスタ新宿); a train on raised or ground tracks touches a model, a lining or a house of the map at 10 of 237,539 points (before: 1,144 on raised tracks, 656 on the ground) |
| J06 track or street into a block invented from the map | done | elevated 37 / 4,537 → 0; on the ground 11 / 2,693 → 0; public streets 9 / 156 → 5 / 32, service roads 6 / 366 → 6 / 144 (`railHouses`, `streetHouses` in js/railhouses.js) |
| J14 opened station is a tunnel between blank walls | gone at all seven | pictures from the platform or the track: 東京, 上野, 下高井戸, 国分寺, 町田, 駒込, 三鷹: neighbouring platforms visible between columns or posts. The bright hairlines in the ceiling of 上野 came from gaps between neighbouring ceiling pieces: the pieces overlap by 12 mm now (`grown`), none seen in three new pictures. Other stations of this kind (the audit expects 50 to 100) go through the same code but were not looked at one by one |
| J17 part of a building hangs over the way | done but for 汐留 (117 m²), 汐留デッキ (119), 水道橋 (93), 万願寺 (49), 浮間舟渡 (end of the roof, 146) and smaller ones: 11 cases, 651 m²; cut along tracks 5 cases, 368 m² (立川北口デッキ 157, 日野 124, 分倍河原 43, 品川 34, 御茶ノ水 10) | the piers of the line carry (`piersOf`, js/openings.js; `borne`, js/roofs.js) |
| J15 covered shopping streets | not in this release | not in the data the game has, see "What comes next" |
| J23 shelter as a block of flats | gone at 福生, 町屋駅前 and 赤羽 | pictures: thin roof on posts. 赤羽: the audit names no coordinates; the bus shelters of the station square (mapped as footprints without a height) are roofs on posts now. Not checked against `t.stations` (not in the game yet). Eight small footprints with a mapped height (5 to 9 m) at 立川 stay buildings |
| J24 public street into a closed real building | done | 30 / 338 → 0. The street gets a room 4.6 m high through the model (`_lowRails`, js/plateau.js) |
| J22 ceiling too low over the rails | gone | audit's detector 87 → 1 case that is left (a generated building at 中板橋); no train touches an opened model at 葛西臨海公園, 新高島平, 旗の台; at the 95 places of the audit only at 日暮里 (5 points) and 羽田空港第3 (3) |
| J26 generated building hangs low | done | 梅屋敷 and 片倉 measured from the rail (`over`, js/railhouses.js); 梅屋敷 is gone from the list of low parts over a street |
| J30 real building ends in the air over a railway cutting | done | 日暮里 13118:3#261, 川井: lowered to the ground of the cutting (`_shift`, js/plateau.js); real buildings that end in the air 60 cases / 18,408 m² → 20 / 1,459 (most of the area: overhangs of the real thing, 新宿西口, 国立競技場, 東京タワー) |
| J31 building that has been pulled down | not in this release | 東村山 13213:28#1469 stands, now as a roof on posts: needs a list of model ids |

## Tracks through real buildings (item 5, struct-roofs)

What a real model or a house of the map becomes where the map's tracks and streets run through it, now that every track, street and platform has its real height.

| Case | What is built | Where |
|---|---|---|
| raised track through a real model | the room of the trains is cut out at the height of the deck; the rooms below it stand, closed; one ceiling over tracks and platforms, walls beside them | js/deckcut.js (`bands`, `hallBands`, `liningOf`), js/plateau.js `_ways`, `_line` |
| platform inside it | open from track to track: a platform is part of the room (`cell.halls`, js/platforms.js `hallsOf`) | js/deckcut.js |
| roof over raised platforms | the roof of the real model, on posts that stand on the platform: a row down the middle, two on platforms wider than 8.5 m, near the back of a side platform; every 7.5 m | js/plateau.js `_postsUp`, `_frame`, `_platformY` |
| the same platform has a roof in the map data | drawn only where no real model stands over it (`roofOver`): never two, never none | js/structures.js `modelRoof` |
| track or street under a part of a real model, with a pier of the line near | the pier is the support; no column of its own within 12 m of it | js/openings.js `piersOf`, js/roofs.js `borne` |
| street that goes on at both ends | runs through at street level whatever its share of the model | js/openings.js `passages` |
| house of the map with tracks through it | split along the tracks: a storey on columns over tracks on the ground, rooms under a viaduct, a shelter over a platform; the rest stays. Works without real models too (`plateau=0`) | js/railhouses.js |
| whose roof is it: the height map has one height per place, large stations lie askew in each other's boxes | a model is cut and lined only where its own triangles are, with its own roof heights there (`_ownStep`: one height per cell), and its bands are kept while decks and platforms stay (`t.bandsOf`) | js/plateau.js `_bandsStep` |
| track on the ground whose train would touch a closed model (the wall is nearer to the track of the map than a train is wide) | a room 3.3 m wide and 4.4 m high along the track, lined; the building stands, its blocking lines follow the new wall (`_kerb`). A model that nothing had to be taken from (a roof edge over the train) stays whole. Also models lower than 2.2 m | js/deckcut.js `lowBands`, js/plateau.js `_lowRails` |
| public street on the ground whose middle runs through a closed model | the same, as wide as the carriageway and 4.6 m high. Not for a street that ends in the model | the same |
| public street on the ground through a house of the map | a house of known height that stands on both sides bridges it at 4.8 m if it is high enough; otherwise what stands in the street is left out. What the real model there becomes still goes by the house as it was (`cell.laned`) | js/railhouses.js `streetHouses` |
| roof or upper part of the map that hangs into the trains | lifted to 4.6 m over the rail | js/railhouses.js `over` |
| wall at the edge of the deck between platform and train | left out | js/spans.js `platformGap` |

Rules, not data: the spacing and the thickness of posts, the clearance (4.05 m for the train, 4.6 m under roofs), 1.6 m from a track to a wall, all materials. Data: the height and the place of tracks,
platforms and piers, the outline and the roof of the models.
Heights of tracks and streets on the ground are taken along the way every 6 m. A piece steeper than a train or a car climbs is the wall of an underpass (野方, 環七): what crosses it has its own deck.

**Two editions of a tile.** The edition with photos and the one without hold the same buildings in another order. Openings were carried from one to the other by number, so they could land on another building, and what was open depended
on how one had arrived (open issue 32). Since 2026-12-26 the worker numbers a tile that comes again like the one on screen (`like`, js/plateauworker.js), and `_alike` (js/plateau.js) has everything decided anew if they do not match. Rule:
**the number of a building is only good within one tile object**; `13106:76#148` can be another building after a different arrival. Compare by outline (tool: `arr.sh` with `kinds.js` in `.github/dev-tools/gates/air-sweep/`).

Limits (coordinates are world metres x, z):
- 小川 (-27526, -6264): a tower of the map stands on a podium that is hidden for a real model: 1,061 m² without support, as before.
- 六本木ヒルズ (-3448, 2262): a service way 2.2 m wide ends at a wall under the building, as before. Service roads are not led through anything: 127 cases, 2,280 m (they often end in a building on purpose).
- 高島平 (-9571, -11950), 37.8 m²: the last strip without a ceiling. バスタ新宿 (-6104, -900): 32 m of track under a storey 50 m high; the train does not touch it.
- Trains still touch single points at バスタ新宿 / 新宿 (-6044, -840; -6056, -897), 日野 (-33822, 264), 多摩動物公園 (-32812, 3546), 高尾山口 (-45050, 5463), 新橋 (-791, 1770, raised), 蒲田 (-4635, 13200, a house of the map).
- 府中 (-25942, 1006), 南千住, 台場, 阿佐ケ谷: the ceiling under a curved roof ends in steps of up to 0.6 m (the grid of the height map). An edge that follows the roof obliquely was tried: it leaves gaps under the roof at 葛西. Not taken.
- 高円寺 (-10690, -2778), 昭和島 (-1508, 12167), 上野 (819, -3636): 6 m of a small street under a part lower than 1.8 m.
- 高円寺 (-10691, -2577), 東京スカイツリー (3792, -3255), 荒川一中前 (2015, -5854), 高輪ゲートウェイ (-2396, 4996), 大塚駅前 (-3427, -5617): a public street touches the edge of a house of the map over 4 to 10 m.
- Posts between two tracks where there is no other place stand closer to the middle of a track than 1.9 m, clear of the cars (秋葉原 529, -1952 and, measured with `posts.mjs`, 663, -1892; 浮間舟渡 -6739, -12190). 45 posts stand on a road, as before.
- Pieces of real models that nobody carries (sweep): 立川北口デッキ (-32026, -1882) 157 m², 日野 (-33774, 165) 124, 分倍河原 (-27038, 1453) 43, 品川 (-2640, 5863) 34, 御茶ノ水 (-158, -2044) 10. 日野 and 分倍河原 look the same in pictures before and after this run.
- Real models whose walls end above the ground: 10 cases → 20 (1,304 → 1,459 m²) during the second run: small models that a street now leads through, so that much of their wall is the passage. They do not hang.
- 錦糸町 (4246, -1739), 2,689 m² "hardly carried" is the detector: the roof stands on 39 posts in one row down the platform.

## Forty stations looked at (2026-12-26, end of struct-roofs)

Four pictures each: from the track, from the platform (or beside the track), from the street at eye level, from above; beside the photographs of the station that the photo survey had collected (`stations/`). `look.js pts40.json <folder>`.
In none of the 40 does a roof hang without posts or a track lead into a wall. The verdicts are about roofs, tracks and buildings over them, not about signs, colours or shop fronts.

| Station | Beside the photographs |
|---|---|
| 新小岩, 水道橋, 南千住, 梅屋敷, 綾瀬, 王子 | platforms under roofs on posts, on a viaduct or a bank: right in kind. Roof edge of 南千住 in steps; glazed or closed sides (南千住, 梅屋敷) are open here |
| 錦糸町 | platforms and roofs right; the storey over the tracks is a brick block of the map, the real station building is plain |
| 西荻窪 | red roofs on single and double rows of posts: right |
| 国立 | platforms, viaduct and the old station house with its red roof: right |
| 両国 | platforms with their roofs: right in kind |
| 高井戸 | one roof over an island on two rows of posts: right. The real ground floor under it is closed, here open |
| 立川南 | the monorail runs through a hall over the street: right; the real hall is glazed and bright, here grey walls |
| 西台, 葛西 | platforms with screens and a wall behind them, the arch in front of 葛西: right. The houses around 西台 are blocks of the map |
| 経堂, 豪徳寺, 祖師ヶ谷大蔵 | side platforms with walls behind them on both sides of three or four tracks: right. The real roofs are vaults, here flat underneath |
| 秋葉原 | platforms with roofs beside one another: right in kind; the photographed platform has two rows of steel posts, here one row and a wall |
| 日暮里, 東京 | many platforms each under its own roof, at 東京 the brick arcade and the raised platform above: right in kind |
| 北千住 | tracks and platforms inside a building with columns: right; the long walls beside them are darker and barer than in reality |
| 武蔵境 | two halls over the platforms: right; the side wall is dark and closed, the real one glazed |
| 小川 | island platforms with roofs and a storey across the tracks: right; the storey looks like a block of flats |
| 新井薬師前, 中板橋, 尾山台, 戸越銀座, 武蔵新田, 井の頭公園, 下井草, 久我山 | low roofs on one row of posts along the platforms, at 久我山 the building over the tracks: right in kind. The platforms are level with the ground (about 1.1 m high in reality), as at every station on the ground: not part of this work |
| 穴守稲荷 | as above; at its end a house of the map on columns over the tracks that no photograph shows |
| 高輪ゲートウェイ | a wide roof on columns over platforms and tracks; the real one is a light folded roof with glass walls. The large houses beside it are blocks of the map |
| 西武新宿 | platforms with roofs on two rows of posts and room for the trains; in the photograph the platform lies in a closed hall |
| 台場 | island platform with screens under a roof on one row of posts: right; the real roof is round and wide, here a narrow one whose edge ends in steps |
| 大久保, 高円寺, 阿佐ケ谷, 野方, 沼袋 | the photographs show only entrances and fronts, not the platforms: nothing to compare the roofs with. Viaduct and piers fit at 高円寺 and 阿佐ケ谷; 野方 has a brick block of the map over the tracks where the real station is a low grey one; 沼袋 is being rebuilt |

The train ride of the game (js/trainride.js) is a drawn scene and does not pass through the city, so nothing can be seen from it here. What a train would touch is measured instead, at all 438 places (`ride.js`).

## What comes next

Each entry: what data there is, where in the code, what to build, how to check. "Air sweep" = the detector of the audit
(`audit/air/sweep.js`, `agg.py` in the working folder of the audit; 438 places). Structure data: `structures-data.md` of
roadmap item 5 (`t.ways()`, `t.shapes`, `t.stations`).

**J15 Covered shopping streets are open to the sky (a few dozen).** Not in PLATEAU, not in the map tile.
- Data: OSM extract `covered=yes`, `arcade=*`, `building=roof` along a street; where these are missing a list of names with
  start and end point (中野サンモール, ハッピーロード大山, 吉祥寺サンロード, 阿佐ヶ谷パールセンター, 武蔵小山パルム). Width: the
  frontages (`fronts` in the tile worker). Height: assumption 8 to 10 m.
- Code: a small data file under `data/` and a builder in `js/roofs.js` beside `alongStreets` (which already places a pair of
  posts every 6 m along a street and leaves out junctions); new: the roof surface itself (vault or gable, translucent
  material) and the name board. It belongs to the cell (`js/meshers.js`), not to a PLATEAU tile, and has to give way to a
  real model where there is one (大森, 蒲田, 佐竹).
- Check: share of the street under a roof at the five arcades (today 0 m of 1,790 to 2,810 m); eye.

**J31 Building that has been pulled down (東村山; more after every rebuilt station).**
- Data: none automatic. A list of model ids checked by eye against the newest air photo (地理院 seamlessphoto, date per
  place), e.g. `data/gone.json` { "13213:28": [1469] }.
- Code: `js/plateau.js` where a tile gets its list of buildings (the worker returns `bld`): a listed building is taken out
  there (no triangles, no wall lines, no height map), so that nothing later has to know it.
- Until then the old station building of 東村山 (13213:28#1469) stands as a roof on posts.

## For the release gate

- Since the cell worker (v7) `_survey` and the planning of the posts are no longer in `js/plateau.js` but in `js/openings.js` (`survey`, `posts`, `setPosts`), and run in the
  helper worker (`js/helperworker.js`: `surveyAll`, `postsAll`), or on the main thread where there is no such worker. `survey` asks back for the
  model and for the height of the rails under it (`{ need }`). On the main thread remain `_railsAt`, `_foot`, `_levels`, `_raise`, `_cut` and `_frame`
  (it stands the planned posts on the ground of the moment), and the posts of the rare storey over a street that has tracks beside it
  (`postsAll`: its girders depend on the height of those tracks). `js/roofs.js` stays free of three.js, DOM and window.
  A tile whose meshes are replaced takes `C.roof`, `C.lids`, `C.slid` along in `_preopen` (there is no `_openAgain` any more).

- `js/roofs.js` is a new file: it is imported as `./roofs.js?v=6` from `js/plateau.js` and imports `./cutout.js?v=6`.
  When the query version is raised, raise both.
- Edits outside the new file: `js/plateau.js` (import line, constants, `railDeck`, `_ways` (`.plats`, `.decks`), `_survey`,
  `_cut` (`C.lids`), `_levels`, `_raise`/`_lower`, `_railY`, `_foot`, `_frame`, `_decide`/`_openAgain`/`_seat` calls,
  `_line`, `_refreshWalls` box, the grey of undersides in the photo material); `js/tileworker.js` (one block,
  "shelters"); `js/meshers.js` (`buildShelter`, one line in `buildBuilding`, one in the shader of generated buildings).
  `js/cutout.js` and `js/plateauworker.js` are untouched: the work added here runs on the main thread inside the existing
  slices (`_refreshWalls` is time-boxed per frame, one model at a time).
