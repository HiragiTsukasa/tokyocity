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
| J01 roof plate in the air | gone, but for ends of roofs | audit's detector 484 → 8 cases, 217,929 → 1,236 m²; each of the 8 is the end or a wing of a roof that stands on posts (see above). The low tram shelters (熊野前, 小台, 宮ノ前, 滝野川一丁目, 西永福, 両国) keep their real height and stand beside the track. Looked at: 久我山, 東村山, 上中里 and more than 25 other models |
| J05 track into a closed real building | partly | audit's detector 18,601 m → 184 m of track: the models are opened over the tracks where the game draws them. But the game draws viaducts about 4 m high, so the opening is at the wrong height and the station rooms under the real deck are missing: item 5. Trains still touch closed buildings beside the track at 京王多摩川, 二子玉川, 亀戸, 上野, 自由が丘, 王子 and others (279 of 250,131 points) |
| J06 track or street into a block invented from the map | not in this release | 72 → 64 cases (sheds beside tracks became shelters). Needs a new construction in the tile worker, see "What comes next" |
| J14 opened station is a tunnel between blank walls | gone at all seven | pictures from the platform or the track: 東京, 上野, 下高井戸, 国分寺, 町田, 駒込, 三鷹: neighbouring platforms visible between columns or posts. The bright hairlines in the ceiling of 上野 came from gaps between neighbouring ceiling pieces: the pieces overlap by 12 mm now (`grown`), none seen in three new pictures. Other stations of this kind (the audit expects 50 to 100) go through the same code but were not looked at one by one |
| J17 part of a building hangs over the way | partly | 新橋, 立川南口, 有明, 万願寺, 舎人 stand on columns or portals (新橋 13103:487#4, 873 m², and 日暮里 13118:1#130, 1,213 m², still "hardly carried"). Left: 37 cases, 5,624 m²: 石神井公園 1,426, 経堂 969, 多摩センター 629, 北千住 219, 汐留 207, 舎人公園 200, 青海 179 m² and smaller ones: a street or a wide zone of tracks lies under all of it and no column finds a place within 14 m. The piers of the line (item 5) carry them |
| J15 covered shopping streets | not in this release | not in the data the game has, see "What comes next" |
| J23 shelter as a block of flats | gone at 福生, 町屋駅前 and 赤羽 | pictures: thin roof on posts. 赤羽: the audit names no coordinates; the bus shelters of the station square (mapped as footprints without a height) are roofs on posts now. Not checked against `t.stations` (not in the game yet). Eight small footprints with a mapped height (5 to 9 m) at 立川 stay buildings |
| J24 public street into a closed real building | partly | 330 m → 220 m; 26 cases left (大森海岸, 汐留, 葛西臨海公園 …): needs the heights of the streets |
| J22 ceiling too low over the rails | gone | audit's detector 87 → 1 case that is left (a generated building at 中板橋); no train touches an opened model at 葛西臨海公園, 新高島平, 旗の台; at the 95 places of the audit only at 日暮里 (5 points) and 羽田空港第3 (3) |
| J26 generated building hangs low | not in this release | 梅屋敷, 片倉 unchanged: needs the height of the viaduct |
| J31 building that has been pulled down | not in this release | 東村山 13213:28#1469 stands, now as a roof on posts: needs a list of model ids |

## What comes next

Each entry: what data there is, where in the code, what to build, how to check. "Air sweep" = the detector of the audit
(`audit/air/sweep.js`, `agg.py` in the working folder of the audit; 438 places). Structure data: `structures-data.md` of
roadmap item 5 (`t.ways()`, `t.shapes`, `t.stations`).

**J05 Track runs into the wall of a closed real building (viaduct stations; about 120 to 150 stations).** The models are
open where the tracks of the game pass, but at the wrong height. Needs roadmap item 5 first: today the game draws every viaduct as a simple deck about 4 m high, the model stands where the real one is.
- Data: height of every elevated track `t.ways()` (kinds 1 and 2, edges `l`, `r`), platforms and their roofs `t.stations`,
  what is drawn under the deck `t.shapes`.
- Code: `js/plateau.js`. `railDeck()` and `_railsAt` must answer the real height of the track (one place each). Then the
  `below` test in `_survey` (`UNDER_DECK`) sorts by itself: what is higher than 4 m over the rails is no longer "beside
  the viaduct". New: a cut that starts at the deck and not at the ground. `planOpening`/`closings` (`js/cutout.js`) know
  one clearance per way (`way.y0`) from the ground up; they need a lower limit too (`way.yb` = underside of the deck, from
  `t.shapes`): remove the model between `yb` and `y0` = rail + 5.8 m, close it with a floor at `yb`. The rooms under the
  deck stay standing.
- Columns: `roofPlan` mode 1 or 3 with `_foot` = the platform (`p.levelAt(x, z)`), not the ground.
- Check: air sweep, kinds "eltrack/track into real" at 葛西, 浮間舟渡, 高島平, 石神井公園, 青砥; ride one train through each
  (`fit.mjs`); look at 高尾山口 and 山下.

**J17, the rest: pieces over a street or tracks where no column finds a place.** Data: the piers of the line, `t.shapes`
(`bents`). Code: `block` and the KEEP bands of `roofPlan` (mode 3): a pier of the line counts as a support (`stLo`/`stHi`), no
column of its own there. The portals and piers built in this release (`far`) stay for what has no mapped pier. Check: air sweep, kind "plate: part of a real model" at the places in the table above.

**J06 Track or street runs into a block invented from the map (about 55 to 60 stations; also every station without
PLATEAU data).**
- Data: the tracks and platforms are in the same map tile; heights of elevated tracks `t.ways()`. `building=train_station`,
  `building=roof` and `layer` are in the OSM extract only: a small list of footprints (tile, centre, kind) has to be built
  from it. That the rule works without the list for ground tracks: a footprint with surface tracks inside its outline.
- Code: `js/tileworker.js`, right after "shelters" (it has the grid of surface tracks, `beside()` and the removal from
  `fronts`): a footprint wider than 12 m whose outline is crossed by a surface track. Build: length of track inside the
  outline (≥ 20 m), then `minH` = 5.8 m and one storey (`h` = 9.5 m) for the part over the railway zone; the rest stays on
  the ground: the footprint has to be split along the zone (`railZone` in `js/roofs.js` on a raster, or a clip by the band
  of the tracks). `js/meshers.js` `buildBuilding` draws a raised building already (underside included); columns as in
  `buildShelter`, 0.6 m square, from `roofPlan` mode 3. Blocking: `js/world.js` ignores buildings with `minH` ≥
  `WALK_UNDER`; columns need lines of their own.
- For an elevated track (亀有, 八幡山, 五反野, 小菅, 神田): after item 5, storey above the deck, rooms under it.
- Check: air sweep, kinds "into gen"; eye at 中野 (platform), 亀有 (deck), 八幡山, and 久我山 with `plateau=0`.

**J15 Covered shopping streets are open to the sky (a few dozen).** Not in PLATEAU, not in the map tile.
- Data: OSM extract `covered=yes`, `arcade=*`, `building=roof` along a street; where these are missing a list of names with
  start and end point (中野サンモール, ハッピーロード大山, 吉祥寺サンロード, 阿佐ヶ谷パールセンター, 武蔵小山パルム). Width: the
  frontages (`fronts` in the tile worker). Height: assumption 8 to 10 m.
- Code: a small data file under `data/` and a builder in `js/roofs.js` beside `alongStreets` (which already places a pair of
  posts every 6 m along a street and leaves out junctions); new: the roof surface itself (vault or gable, translucent
  material) and the name board. It belongs to the cell (`js/meshers.js`), not to a PLATEAU tile, and has to give way to a
  real model where there is one (大森, 蒲田, 佐竹).
- Check: share of the street under a roof at the five arcades (today 0 m of 1,790 to 2,810 m); eye.

**J26 Generated building hangs low over the ground (6 cases: 梅屋敷, 片倉).**
- Data: `render_min_height` of the map tile counts from the level the building belongs to; `t.ways()` gives the deck.
- Code: `js/tileworker.js`, building loop (`render_min_height`, `rmin`): where the footprint lies along an elevated track,
  base = deck height at that place + (`rmin` − the mapped height of the viaduct), or without data nothing below 4.5 m over a
  street and closed down to the ground elsewhere. Not done now: the deck of the game (about 4 m) is not the real one (梅屋敷
  about 8 m), so any number chosen today would be wrong again after item 5.
- Check: air sweep, kind "plate: generated building" = 0.

**J24 Public street runs into a closed real building (48 places).**
- Data: `t.ways()` kinds 1, 2, 6 say which street passes above or below the model; the map tile has only bridge, tunnel, layer.
- Code: `js/plateau.js` `_passages` (tests of length and share) and the street part of `_survey`. With heights: a street that
  runs above the model's roof or below its floor needs no opening; one that runs through at ground level is opened whatever
  its share. Without heights a wider test would cut holes into buildings beside ramps (tried by the first version of
  `_passages`, dropped).
- Check: air sweep, kind "street into real"; walk through 新富町, 大森海岸, 汐留, 羽田 第3.

**J31 Building that has been pulled down (東村山; more after every rebuilt station).**
- Data: none automatic. A list of model ids checked by eye against the newest air photo (地理院 seamlessphoto, date per
  place), e.g. `data/gone.json` { "13213:28": [1469] }.
- Code: `js/plateau.js` where a tile gets its list of buildings (the worker returns `bld`): a listed building is taken out
  there (no triangles, no wall lines, no height map), so that nothing later has to know it.
- Until then the old station building of 東村山 (13213:28#1469) stands as a roof on posts.

**Stations on viaducts over a wide street (日暮里・舎人ライナー: 舎人, 西新井大師西; 多摩センター monorail).** Opened at about 10 m
over the street; they stand on assumed portals where a column finds a place beside the street, else on nothing (舎人公園, 西新井大師西).
The piers of the line itself (`t.shapes`) should carry them and replace the portals.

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
