# Shapes of structures: landmark bridges, piers and spans, stairs, lifts, names

## 0. Read this first: what changed when the data sets were joined
This text describes the files **between** the stages (`data/struct/shapes/`). The game ships them inside `data/struct/*.bin` (landmarks: `data/struct/landmarks/`), read by `js/structdata.js` and `js/structshapes.js`; how to load them, and everything that differs, is in `.github/dev-notes/structures-data.md`. Tables, flags and rules are the same. After this text was written:
- Expressway decks wider than 21 m got two columns instead of one (1,140 places); columns more than 4 m (footways) or 16 m beside a deck do not belong to it; railway bridges over a dry river bed get the spans of a bridge.
- Feet of columns stand on the lower of the elevation tiles and the 0.5 m survey at the outline of the column (`work/feet.json` keeps the readings: delete it when the ground grids change).
- Footways that lie on station platforms have no body of their own any more (13 km).
- In the shipped files (`join/slabs.mjs`, `join/tops.mjs`): slabs lie under all ways they carry, with the measured cross slope on expressways; new columns `ul`, `ur` in the table `bent` (how far the way at the left and right edge lies above the slab; railings stand on it); upper faces of landmarks and survey models lie under the ways. Top of every slab drawn 5 cm below its plane.
- `T.deckAt` answers with the slab as it is drawn, also in curves, and gives `beside`, the metres outside its outline; `P.deckAt` asks all tiles.
- The mesh builder of the game's `js/structshapes.js` can put in the colours and surface codes of the game (`paint`), gives a sphere for culling and, with `split()`, the railings as a mesh of their own.

Files made by the scripts in `dev-tools` (README there), read by `js/structshapes.js`. Frame of the game: metres, +x east, −z north,
y up = elevation T.P., origin Tokyo Station. Heights are tied to the merged level lines (`lines.ndjson` of the level stage); the shapes
carry what cannot be derived from a line: supports, depth of the body, edges, flights, names.

## 1. Files

| Files | Content |
|---|---|
| `data/struct/landmarks/index.json` | list of the landmark bridges and single truss/arch bridges: place, radius, distance from which they matter |
| `data/struct/landmarks/<key>.bin` | one bridge, all solid parts with material and colour |
| `data/struct/shapes/index.json` | which map tiles exist: `[x, y, bytes]` or `[x, y, bytes, group file]` |
| `data/struct/shapes/<x>_<y>.bin` | one z14 map tile |
| `data/struct/shapes/g_<x>_<y>.bin` | several small tiles (4 × 4 z14 tiles share one file) |
| `js/structshapes.js` | reader and mesh builder, plain script, no dependencies |

Every `.bin` is gzip (own small inflate for browsers without `DecompressionStream`). Inside: 4 bytes magic (`TWL1` landmark, `TWS1` tile,
`TWSG` group), u32 version (1), u32 length of everything, u32 length of the head, head as JSON, then binary blocks. Integers are
zigzag numbers, stored as planes of low and high bytes, some as differences to the row before (that is what makes them pack well).
gzip checks the content (CRC), magic + version + length recognise a foreign or cut file. Every failure gives `null`.

`index.json` of the shapes carries `lines: "final"` or `"preliminary"` and `ways` (number of level lines): with which state of the lines the heights were tied.

## 2. Reader

```js
import './structshapes.js';                    // or <script>, importScripts(...), or inline the text in a worker
const TW = globalThis.TWShapes;

// ---- landmarks: shown far beyond the loaded cells
const L = TW.landmarks({ base: 'data/struct/landmarks/', query: '?v=123', max: 12 });
await L.ready;                                 // list of items, empty = nothing known
for (const { item, dist } of L.near(px, pz)) { // sorted by distance to the edge; item.show = distance from which the bridge matters
  const it = await L.load(item.key);           // null = nothing known; result is shared and cached (max)
  for (const p of it.parts) {                  // role top | deck | pier | superstructure | roof | cable | railing
    // p.position Float32Array: x, z relative to it.x, it.z; y = T.P.   p.index Uint16Array   p.color '#rrggbb'   p.material
  }
}

// ---- shapes of a map tile
const S = TW.create({ base: 'data/struct/shapes/', query: '?v=123', max: 9 });
await S.ready;                                 // true, or false = no index: nothing known
const T = await S.tile(tx, ty);                // z14 tile numbers; null = nothing known
const items = T.inBox(x0, z0, x1, z1);         // what belongs to a cell: {bents, stairs, lifts, names, meshes}
const B = TW.builder(T, items, { x: cx, z: cz }); // positions relative to (cx, cz)
while (!B.step(3)) await nextFrame();          // at most about 3 ms a call
const m = B.result();                          // {position Float32Array, normal Int8Array (normalised), color Uint8Array (sRGB), index, groups: [{material, start, count}]}
```

Item of the landmark list: `{key, name, x, z, y, h, r, show, deck, piers, tri, bytes}`: middle, lowest and highest point (T.P.), radius, distance from which the bridge matters.
`deck: 1` = the file draws the deck body, its parapets and piers. `deck: 0` = only what a deck line cannot give: ribs, trusses, towers, cables; slab, railings and the supports at the ends of the spans
are in the tile files (flag `sup`). `deck: 0, piers: 1` = the file also has supports: 荒川湾岸橋, 圏央道多摩川橋 and the mast of テレポートブリッジ (in the tile files their decks have only bents without columns there), 小松橋 (supports of the pipe truss beside it).

Single records: `T.deck(i)`, `T.bent(i)`, `T.next(i)`, `T.stair(i)`, `T.lift(i)`, `T.name(i)`, `T.meshes[i]`; `T.count` = numbers of all.
Questions about a place: `T.deckAt(x, z, y)` → `{y, tilt, depth, slab, steel, color, rail, parLeft, parRight, name}` of the span there, `y` = height of its slab at this very point;
`T.owner(x, z, y)` → key of the landmark file (or `#id` of a survey model in this tile) whose deck body covers this very point (cells of 1 m, height within 1.3 m), or `null`;
`T.ownerAcross(x, z, y, dx, dz, left, right)` → the same for a whole deck: direction `dx, dz`, reach to the left and right of the line; a key when at least 2 of 7 points across the width are covered,
for decks narrower than 5 m when more than half of them are (that is how the spans of the tile files were cut); `T.floors(x, z)` → `[{y, key}]`, heights of such decks at this point; `T.meshesNear(x, z, d)` → survey models that reach closer than `d`. Single bodies: `TW.mesh.bent / span / slab / stair / lift (mesh, record, …)` with `new TW.Mesh(x, z)`.
Colours are sRGB bytes: convert them (or mark the attribute) like any texture colour. Normals are per face (flat shading).

Times (Node on the busy build machine, second pass; median / 90 % / 99 % / largest of the 791 filled cells in the 25 heaviest tiles, slabs included): a cell 0.3 / 4.2 / 13.2 / 28.6 ms in steps of 0.3 / 3.0 / 5.7 / 7.8 ms (one body is never divided),
`result()` 0 / 0.5 / 3.2 / 5.8 ms; 804 / 5,910 / 20,440 / 52,456 triangles (largest cell: south side of 新宿駅, corner at (−6128, −1061)). Decoding a tile: median 0.9 ms, 90 % below 4.5 ms, largest 51 ms (inflate included); memory of a decoded tile 13 KB in the median, 427 KB at most.
A phone is slower by a factor of 4 to 6 (assumption).

## 3. Records

**deck** `{cls: rail | road | motorway | foot | monorail, name, slab, steel, rail, roof, color, first, count}` — bents `first … first + count − 1` in a row.
`slab` = thickness of the plate at the edge, `rail` = railing height of a footbridge from the scan (0 = not seen), `color` = paint of steel parts (assumed).

**bent** (a support, or only the end of a span): `x, z` = middle of the deck, `y` = height of the deck there, `dx, dz` = direction, offsets `o`
count to the RIGHT of it; `tilt` = metres up per metre to the right (superelevation, from the heights of all lines on the deck; 0 where only one line lies on it), the deck at offset `o` lies at `y + tilt * o`; `width` of the deck; between two bents `width`, `tilt` and `y` (plus `sag`) run linearly and the middle line is a cubic through both directions (`TW.mesh.between(a, b, u)`), so edges have no steps; `kind` column | portal | frame | wall | arch | abutment | post; `depth` = deck to the underside
of the body over the span that follows (= head of the support); cap (hammerhead, crossbeam) from `capLeft` to `capRight`, `capRoot` thick at the
column, `capTip` at the ends, 0 = no cap; `sag` = height of the middle of the span above the straight line between both ends; `parLeft`, `parRight` = height
of parapet or noise wall over the line along the span (0 = not seen); `material` concrete | steel | brick | stone | wood; `src` model (survey) |
scan | map | assumed; `cols` `{o, a (along), b (across), shape rect | round | pill (straight sides, round ends), foot (ground height), flags}`.
`openLeft`, `openRight` = bits 0–7 for the eighths of the span that follows, counted from this bent: 1 = no railing or parapet there, because another deck, a stair, an escalator or a lift
joins at the same height. `T.next(i)` = bent at the other end of the span or −1. A deck that leaves a tile ends there with a bent of flag `end`: it only closes the span; the
neighbouring tile holds the support itself.

Flags (`TW.FLAG`): `road` stands in a carriageway of the map, `median` in the middle of a street between the two directions, `track`, `building`
(touches an outline), `water`, `moved` (shifted by up to 2 m off a kerb or a track), `steel` girder over the span, `through` (side girders above
the deck, no room below), `sup` (a landmark file carries this span: its truss or arch, or the deck beside which a walkway hangs: no supports of its own), `beam` (only the crossbeam: the columns belong to the portal of
the deck above), `capAssumed`, `shut` (the footbridge ends here in the air, without a stair, a building or another deck: railing across).

**stair** `{kind: steps | escalator | walkway, build: ground | open | under, width, left, right, center (handrails), ramp, covered, widthMapped,
stepsMapped, railMapped, landingsSeen, dir (escalator: 1 along the path, −1 against, 0 unknown), problem, name, path}`; `path` = points `{x, z, y, steps}`
from one end to the other: `steps > 0` = a flight with that many steps ends here, `0` = level piece (landing) or a ramp of less than 10 %, `−1` = bend inside a flight. A path may rise and fall (stairs over a levee:
up, landing on the crown, down); every flight has its own slope. `landingsSeen` = flights and landings are read from scan points or from the 0.5 m ground grid (also when that shows no landing), else they follow the building rule.
`problem` bits (`TW.PROBLEM`): footInAir, headInAir, carriageway, building, steep, noHeight (rise only from the number of steps or the slope), incline
(the map says up, the heights say down), count (mapped number does not fit the rise and is not used).

**lift** `{x, z, y0, y1, w, l, ang, mapped}`; y0 = y1: only the street level is known.
**name** `{kind: bridge | footbridge | deck | expressway | exit | entrance | junction | tunnel | crossing, text, ref, x, z, y (null = unknown), ang, len, src}`.
`crossing` = name of the signals below or beside a footbridge: what its plate shows. Line names of viaducts are `deck.name`.
**meshes** = survey models of bridges the map has no way for; whole bodies, `T.meshes[i].parts` like a landmark (position relative to `x, z` of the mesh, y = T.P.).

## 4. Rules for the implementers

1. **Deck line = level line.** All `y` of bents, stairs, lifts and names are heights of the level lines (rails: track bed, rail top = y + 0.17 m; monorail:
   top of the beam). Draw road surface, tracks and walkways from the level lines, everything below and beside from here. Do not add the old
   deck height of the game to anything. On a deck with cross slope (`tilt`, expressway curves up to 12 %) the surface gets the same slope: middle of the carriageway on its own line,
   edges at ± half width × `tilt` (or `T.deckAt(x, z, y).y` for each point); a flat ribbon would cut through the slab.
2. **Who draws the deck body.** For a piece of road, track or walkway ask `T.ownerAcross(x, z, y, dx, dz, left, right)`, for a single point `T.owner(x, z, y)`. Not null = a landmark or a survey model has the body there:
   the game draws the surface only (no slab, no parapet, no pier). Null = slab and edges are needed, also a few centimetres beside a landmark (some walkways hang outside the body of a bridge and have spans of their own). The `top` of a landmark lies 5 cm below the deck line on purpose, so that carriageway, markings and tracks can lie on it. Everywhere else slab and
   parapets belong to the level stage (`width` of the bents and `parLeft`/`parRight` carry the measured edge) or are made here with `slab: true`. Railings and parapets only where the bits of
   `openLeft`/`openRight` are 0; else walkers stand in front of a fence at the head of a stair.
3. **Foundation in water and in the ground.** Columns reach 0.6 m below their `foot`; in water (`FLAG.water`) `foot` is the ground of the elevation tiles, which is the water
   level: let the column go down to the bed. Never move a column to fit the terrain: raise or lower the ground.
4. **Piers in the carriageway.** `FLAG.median`: put an island with kerb around the foot. `FLAG.road` without `median`: a measured pier where the map draws a carriageway: the drawn road
   is too wide or its middle line is off: narrow the road there or draw an island, cars keep 0.6 m distance. Assumed piers never have `road` without `median`.
5. **Collision**: a column is a box `a × b` (or an ellipse) from `foot` to `y − depth − capRoot`; caps and girders count only where the headroom is below 2.2 m. A stair is walkable along its `path`:
   height between two points linear (slope), side limits ± width/2, foot and head are joined to the level line or the ground.
6. **Stairs and ground**: in the footprint of a stair the ground is brought to the stair, cut or raised (`build: ground` → 5 cm below the lower edge of the steps, `under` → opening with
   walls). Stairs on the ground follow the 0.5 m ground grid of the wall stage; the coarser elevation tiles can lie a metre and more beside it on steep slopes: about 140 stairs lie more than 1 m below the elevation of the game over a third of their length (the ground has to be cut there), 17 stone stairs run 1.5 to 3 m above both grounds over a hollow of the slope (a bank below them). `build: open` stands free: nothing to cut, people walk below where there are more than 2.2 m.
7. **Problem bits are honest marks, not reasons to hide**: `footInAir`/`headInAir` = the map ends the stair without a way; `carriageway`/`building` = could not be cut back; draw the stair, do not let
   walkers be led onto it (`problem & (1|2|4|8)`).
8. **Tile borders and outline points.** A bent belongs to the tile and cell of its middle; the span belongs to the bent it starts from. A bent with `FLAG.end` and no columns is no
   support: it closes a span at the border of a tile or marks a place where width or direction of the deck change (the edge between two bents is a cubic through both ends;
   where the measured edge leaves it, a point more is set). Never draw or look for a support there.
9. **Far view.** Landmarks: use `L.near()` with `item.show` (distance from which the bridge matters), outside the fog keep only `superstructure`, `pier`, `deck`; drop `top` and `railing`, `cable` last. They need a longer fog
   range than the cells: rendered with their own fog factor or as a layer in the sky colour. Piers and girders of the tiles belong to the normal cells.
10. **Paint.** `deck.color` of steel girders and footbridges is an assumption out of a palette (deterministic, same colour for the same name). Landmark colours are read from photographs or public
   descriptions where the part says `from: 'photo'`/`'known'`, else assumed.
11. **Names**: `footbridge` and `bridge` names are the plate at both ends; `crossing` is the plate of the crossing on the footbridge; `expressway` (name and `ref` = route number) every 400 m; `exit`, `entrance`
   and `junction` for signs; `deck.name` = name of the line on a viaduct. `y = null` lies outside the level data: take the ground.
12. **Double-decked viaducts**: a bent of flag `beam` has no columns of its own: its crossbeam is held by the portal of the deck above (箱崎, 熊野町, 都心環状線). Draw the beam, no columns.
13. **Survey models without a way** (`T.meshes`, up to 280 m in radius) reach over the borders of cells and tiles: choose them by distance (`T.meshesNear`), not by the cell of their middle; `T.owner` = `#id`
   may name a model that is stored in the neighbouring tile.
14. **After new level lines** run `all.sh` (README of the scripts); a small shift of heights alone needs only `ctx`, `land`, `own`, `names`, `stairs`, `shapes`: heights are tied to the lines at the end.
    Then `inside.mjs` (lines that run inside solid bodies) and `floors.mjs` (lines on structures without a floor below them) show what the change has broken.
15. **Passages.** Where a path or a stair goes through an abutment, a pier or a stair housing, the body has a corridor 3.2 m wide and 2.6 m high with a floor of its own 6 cm below the line: collision with these
    bodies has to be tested against the triangles (or left out within 1.6 m of a path line), not against the outline of the body.
16. **Seven level lines are corrected here**, `line_fixes.json` beside the scripts (`linefix.mjs` makes it, `fixer()` in `lib/lines.mjs` applies it; two kinds: `course` = new points `[x, y, z]` for a stretch, `height` = new heights at the
    same places). The shipped shapes follow the corrected lines, so the level data of the game needs the same corrections (feed them into its build, or replace the lines of these ways when they are read), else
    walkers and cars leave the decks there:

    | Way | Where | What was wrong |
    |---|---|---|
    | 508040811 サウスルート, 508040812 ノースルート | レインボーブリッジ between the anchorages | 0.4–1 m too far south, straight through the legs of the towers; the south route 2 m too low west of the tower. Now 12.75 m from the axis, around the legs on their platforms |
    | 4848879 | レインボーブリッジ, northern carriageway of the lower deck | up to 0.7 m lower than the slab it shares with the tracks and the other carriageway |
    | 383231013, 888066403, 44129866 | outer ramps on 荒川湾岸橋 (x 6904 … 7418, z 3753 … 3821) | filled in as a dip to 16 m over the river; now the height of the main carriageway of the same truss bridge, 27.4–30.9 m |
    | 1460917621 竹芝デッキ | (−601, 2832) … (−834, 2781) | along the northern edge of the deck, up to 4.5 m beside its middle |
17. **Promenades of the Rainbow Bridge**: people walk between the barrier (11.86 m from the axis) and the outer railing (13.65 m), inside the trusses; at each tower leg the way leads out through an opening of the railing onto a platform around the
    leg and back (points in `line_fixes.json`). The truss members, the platform railings and the open stair towers beside the ends of the side spans (no public way) are part of the landmark file. The promenades end at the anchorages: lifts and
    doors there are not in the map.
18. **Railings are half of the triangles** (group `rail`: 53 % of all, with slabs 16.8 million triangles in 518 tiles; `concrete` 25 %, `steel` 14 %, `stone` = stairs on the ground 8 %). `result().groups` keeps them apart: give the group `rail` a mesh of its own on the same buffers and draw it only
    within about 100 m, the other groups as far as the cell is seen. Cells with more than 20,000 triangles (1 of 100) are better split into two meshes, because `result()` cannot be interrupted.

## 5. What is measured, what is assumed

| Element | Measured / from the map | Assumed |
|---|---|---|
| Landmark bridges | survey meshes (bodies, towers, cables), heights tied to the level lines; ribs, chords, towers, stays and struts of trusses and arches from laser scans (error of the rib lines 1–5 cm, of truss nodes 0.1–0.4 m); published dimensions; 18 bridges from the air photos of the national survey (looked at only: positions about 0.5–1 m, heights from shadows about 10–15 %); forms from photographs that were only looked at | listed per file in section 9 and in the head of each file (`assumed`) |
| Position of supports | survey models of the prefecture and the wards (feature type of single parts: columns, caps), measured monorail piers, `bridge:support` of the raw map; ends of the spans of trusses, arches and stays (`scan`: read from the scan points, a published span or an air photo) and of 荒川河口橋 (published) | all with `src: assumed`: usual spacing of the line, moved to the nearest place where nothing stands in the way |
| Shape and size of supports | with `src: model` | with `scan` and `map`: usual size; with `assumed`: rule table in section 6 |
| Foot of a support | elevation model of the game (0.5 m ground grid agrees within a few centimetres), foot of the survey model if lower | river bed: unknown, `water` |
| Head of a support, depth of the deck | survey model below the deck (`depth` from the model where it exists) | else usual depth for the span, never more than the free height leaves |
| Edge of a deck, parapets | laser scan (edges of the level stage and of the viaduct stage), twelve decks in the west from air photos | width of the road class or number of tracks where the edge is not seen |
| Cross slope of a deck | heights of two or more level lines on it (carriageways, tracks) | 0 where only one line lies on the deck |
| Steel or concrete | — | spans over 20 m of expressways, 22 m of railways, 24 m of roads, 40 m of monorails and all footbridges: steel; the rest concrete |
| Brick arches | known stretches 新橋–東京–神田 (1910) and 神田–万世橋 (1919) | position of each arch (11 m), openings, thickness |
| Colours | landmarks: photographs, scan colours | all other paint: palette, same colour for the same name |
| Stairs: path, head, foot | raw map; heights from level lines and ground grid; ends that lie in a carriageway, a building or on the deck are cut back | — |
| Flights and landings | scan points over open stairs; on the ground the 0.5 m ground grid along the path, up and down again over embankments: flights of one slope and landings stay within about 0.25 m of it (`landingsSeen`) | else (stairs under 2.4 m length, no grid, a wall in the profile, underground) one slope, landings at bends and after 3.2 m of rise (building rule) |
| Stair on the ground, free-standing or below (`build`) | tag `bridge` or `layer` of the map; heights of the ends against both grounds (0.5 m grid, elevation of the game) | `open`: stairs of footbridges, stairs more than 2 m above the ground in their middle part and stairs between terraces or decks that stand more than 1 m above both grounds over a quarter of the way (141 of these); `under`: ends more than 2.2 m below the ground |
| Number of steps | `step_count` of the map if it fits the rise; four well-known stairs from guide books (日枝神社 山王男坂 53, 湯島天神 女坂 33, 駿河台 女坂 82, 夕焼けだんだん 36) | rise of each flight ÷ riser: 16.6 cm on footbridges; on the ground 15.5 cm up to a slope of 0.5, then up to 22 cm on steeper stairs (medians of 946 mapped stairs with measured heights) |
| Width of stairs | `width` of the map | 2.0 m (median of the 716 mapped ones), 1.9 m on footbridges, 2.2 m to the underground, less between buildings. Tested and rejected: reading the width from the 0.5 m ground grid (error 1.8 m in the median) |
| Handrails | tags of the map | both sides on footbridges and escalators; else none below 8 steps, one side below 2.5 m width, both sides below 4.5 m, middle as well above |
| Railing height, roof, width of footbridges | scan points; a roof only where the points above the walkway form a level surface | 1.15 m, no roof |
| Type and paint of railings | cannot be seen in the scan | bars, paint of the bridge |
| Names | raw map (`name`, `bridge:name`, `tunnel:name`, `ref`, names of signals), names of the survey models; shown without translation, reading, floor or platform; interchanges that are not built yet (仮称) and bridges officially without a name are left out | — |

## 6. Usual shapes where no model exists

| Line | Support | Spacing | Depth |
|---|---|---|---|
| railway viaduct, two and more tracks | rigid frame, rows of columns 0.9–1.0 m, longitudinal beams | 10 m (総武線, 東横線, 銀座線, 井の頭線 8 m) | 1.45 m |
| brick viaducts of 1910 and 1919 | walls between arches | 11 m | 1.4 m at the crown |
| single track | T, column 1.4 × 1.6 m | 14 m | 1.5 m |
| 中央線 東京–神田 upper level | T, column 2.6 × 3.0 m | 45 m | 2.8 m |
| 中央本線 多摩川 bridge 立川–日野 | pier 1.8 × 3.6 m | 22.3 m (20 spans on the 446 m of the deck, plate girders of 70 feet) | 1.3 m |
| railways and roads in rivers, long trusses | solid pier with round ends | as the line, trusses at their ends | — |
| monorail | T, column 1.6 × 1.8 m, two beams 3.7 m apart | 20 m, 多摩モノレール 22 m, never more than 46 m | 1.5 m |
| ゆりかもめ, 日暮里・舎人ライナー | T, column 1.9 × 2.2 m | 30 m | 1.9 m |
| expressway | T or portal, column 2.0–2.3 × 2.2–2.8 m; portal where the middle is not free | 42 m, lines of 1962–1971 34 m, ramps 28 m | 1.8–2.3 m |
| road bridge | T below 9 m width, else portal | 28 m | by span |
| footbridge | steel posts 0.5 m, pairs beside the path or single | 22 m | 0.5 m |

Longer spans (assumed, no support of a model there): over open water (90 m and more, water on both sides) railways 48 m, roads 55 m, expressways 65 m, ramps 55 m, footbridges 42 m, over the bay
(400 m and more) 60, 70, 80 m; railways cross small rivers (14 to 120 m) with girders of 28 m, water up to 40 m in one span where nothing stands in the way; above valleys deeper than 18 m the span is
1.4 × the height (railways 25–45 m, roads 40–70 m). A second bridge beside stands on the same lines. Floating bridges (ways 146043417, 314216786) have no supports.

Assumed supports never stand in a carriageway (exception: the middle of a street that the deck follows, flag `median`), on a track, in a stair, in front of a mapped
door, on a footway narrower than 2 m or on a lower deck; upper decks of double-decked viaducts may stand on the edges of the deck right below them. Where nothing fits the span gets longer.
`columns.mjs` tests this in the shipped files, column by column: of 80,732 assumed columns none stands in the way; 669 stand in the middle of a street, 77 above a carriageway on a lower deck, 5 walls of the brick viaducts touch a narrow footway (item 31 of section 8).

## 7. Numbers (counted in the shipped files)

Decks and supports (final level lines)

| class | decks | km | supports | survey model | scan | map | assumed | span p10/50/90 m | depth p10/50/90 m | width p10/50/90 m | steel spans | kinds |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| road | 4919 | 238 | 12850 | 370 | 99 | 11 | 12370 | 8.4/28/39 | 0.6/0.8/1.8 | 5.1/12.3/26.8 | 73 % | abutment 8436, portal 2700, column 1196, wall 518 |
| foot | 6241 | 194 | 10369 | 289 | 32 | 6 | 10042 | 7.7/22/28.1 | 0.4/0.6/0.9 | 2.6/4.2/11.6 | 92 % | post 6472, abutment 3570, column 191, wall 75, portal 61 |
| rail | 1424 | 348 | 28406 | 370 | 210 | 8 | 27818 | 9.9/10/15 | 0.7/1.5/1.5 | 5.2/10/20.2 | 7 % | frame 20405, column 4981, abutment 1498, portal 721, arch 449, wall 352 |
| monorail | 77 | 35 | 1548 | 73 | 319 | 2 | 1154 | 19/21/28 | 1.5/1.5/1.5 | 3.9/7.7/8.3 | 1 % | column 1465, portal 78, wall 5 |
| motorway | 915 | 344 | 8833 | 658 | 4 | 11 | 8160 | 28/36.3/49 | 1.1/1.8/2.5 | 8.6/14.9/27.5 | 95 % | column 7016, portal 1073, abutment 595, wall 149 |

Where the supports stand

| class | median of a street | carriageway (measured ones) | water | touches a building outline | moved up to 2 m |
| --- | --- | --- | --- | --- | --- |
| road | 26 | 29 | 868 | 56 | 48 |
| foot | 7 | 8 | 344 | 231 | 26 |
| rail | 142 | 48 | 332 | 2495 | 25 |
| monorail | 271 | 27 | 198 | 29 | 1 |
| motorway | 348 | 211 | 692 | 48 | 52 |

Stairs

| kind | number | km | width mapped | steps mapped | handrail mapped | with a landing | profile seen (scan or ground grid) | width p10/50/90 | rise p10/50/90 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| steps ground | 11815 | 166.7 | 4 % | 10 % | 16 % | 74 % | 88 % | 2/2/2 | 0.2/2.2/7.2 |
| steps open | 3773 | 47.5 | 3 % | 11 % | 21 % | 61 % | 16 % | 1.9/1.9/2 | 1.5/4.5/6.6 |
| steps under | 1574 | 15.6 | 6 % | 20 % | 30 % | 25 % | 0 % | 2.2/2.2/2.2 | 0.5/2/5.5 |
| escalator open | 219 | 3.1 | 5 % | 0 % | 9 % | 93 % | 9 % | 1.2/1.2/1.2 | 0.2/5.4/8.7 |
| escalator under | 204 | 3.4 | 4 % | 0 % | 27 % | 91 % | 0 % | 1.2/1.2/1.2 | 1.1/3.2/7 |
| escalator ground | 112 | 1.7 | 0 % | 0 % | 11 % | 95 % | 13 % | 1.2/1.2/1.2 | 0/0.1/2.9 |
| walkway ground | 8 | 0.4 | 0 % | 0 % | 0 % | 100 % | 0 % | 1.2/1.2/1.2 | 0/0.1/0.5 |
| walkway under | 3 | 0.3 | 0 % | 0 % | 0 % | 100 % | 0 % | 1.2/1.2/1.2 | 0/0.4/0.4 |
| walkway open | 1 | 0.0 | 0 % | 0 % | 0 % | 100 % | 0 % | 1.2/1.2/1.2 | 10.3/10.3/10.3 |

Marks on stairs: headInAir 162, count 737, incline 271, noHeight 687, building 385, footInAir 181, carriageway 321, steep 188.

Lifts: 480, of them 348 to a deck, 28 with a mapped outline. Footbridge pieces: 6241, railing height seen on 2247 (p10/50/90 1.1/1.5/1.9 m), roofed 481.

Names: bridge 2887, tunnel 199, footbridge 870, crossing 701, expressway 575, exit 246, junction 74, deck 24, entrance 38.

Files: 205 landmark files with 1533470 bytes and 535138 triangles; 232 shape files for 518 tiles with 2230330 bytes; own files of 183 tiles p50/90/max 7093/17003/77406 bytes; 94878 records of bents, 99613 columns.

### Check against the level lines (`check_lines.mjs`, final lines, 83,874)

Compared with `lines.ndjson` **after the seven corrections of rule 16**: at those seven ways the raw file still differs, by up to 14 m on the ramps of 荒川湾岸橋.
A line on a deck is compared with the slab at this very point (cross slope included).

| What | Places | within 0.15 m | median | 90 % below | 99 % below | largest | without anything to compare |
|---|---|---|---|---|---|---|---|
| top of a landmark deck against the lines on it | 16,458 | 98 % | 0.01 m | 0.05 m | 0.22 m | 4 m | 0 |
| lines on the slab, road | 30,779 | 99.2 % | 0 m | 0.01 m | 0.12 m | 1.21 m | 0 |
| head of the supports, road | 19,636 | 99.7 % | 0 m | 0.01 m | 0.04 m | 1.54 m | 0 |
| lines on the slab, foot | 24,024 | 99.3 % | 0 m | 0.01 m | 0.12 m | 1.55 m | 0 |
| head of the supports, foot | 22,099 | 99.2 % | 0 m | 0.01 m | 0.12 m | 1.6 m | 0 |
| foot of a stair | 16,980 | 99.9 % | 0 m | 0.01 m | 0.02 m | 7.88 m | 42 |
| head of a stair | 16,973 | 99.9 % | 0 m | 0.01 m | 0.02 m | 6.85 m | 49 |
| lines on the slab, rail | 72,329 | 97.6 % | 0 m | 0.05 m | 0.29 m | 1.57 m | 0 |
| head of the supports, rail | 30,476 | 98.8 % | 0 m | 0.02 m | 0.17 m | 1.56 m | 0 |
| stair on the ground, every metre, against the 0.5 m ground grid | 163,697 | 90 % | 0.04 m | 0.15 m | 0.85 m | 5.72 m | 0 |
| lines on the slab, monorail | 3,276 | 98.7 % | 0 m | 0.01 m | 0.2 m | 1.23 m | 0 |
| head of the supports, monorail | 1,775 | 100 % | 0 m | 0.01 m | 0.01 m | 0.12 m | 0 |
| lines on the slab, motorway | 27,279 | 97.2 % | 0 m | 0.04 m | 0.39 m | 1.13 m | 0 |
| head of the supports, motorway | 16,277 | 98.3 % | 0 m | 0.01 m | 0.26 m | 1.53 m | 0 |

Largest differences by kind (x, z, difference in metres, name):

- top of a landmark deck against the lines on it: (3388, -3577) 4 kototoi; (372, -455) 3.88 tokiwa; (799, -3543) 3.51 panda; (-352, 15187) -3.29 tama-skybridge
- stair on the ground, every metre, against the 0.5 m ground grid: (391, 5952) 5.72; (-1722, 1866) -4.42; (-29057, 15400) 3.47; (-4722, -6107) 3.46
- foot of a stair: (-1850, -10753) -7.88 steps under; (-4423, -3164) -4.09 steps under; (-45033, 5428) -2.86 steps under; (-31630, -5633) 1.48 steps open
- head of a stair: (-24494, 2359) 6.85 steps under; (998, 5707) 4.07 escalator open; (-29247, 15267) 0.7 steps open; (-29119, 15464) -0.51 steps open
- line on a deck: motorway: (852, -344) -1.13 首都高速中央環状線; (-2561, 1756) 1.12 首都高速都心環状線; (-5795, -6240) 1.09 首都高速中央環状線; (1963, -188) -1.08 箱崎ロータリー
- support of motorway: (-7730, -10444) 1.53 首都高速5号池袋線; (1535, 60) 1.53 首都高速9号深川線; (-10543, -11528) 1.52 首都高速5号池袋線; (-13265, 792) 1.45 中央自動車道
- support of road: (-11130, 1443) -1.54 永福PA (上り); (-11192, 1440) 1.48 永福PA (上り); (-6322, 2595) -1.02; (-22656, 10770) -0.97
- line on a deck: foot: (376, -3973) 1.55; (-3043, -8683) 1.43; (2349, 5651) 1.4; (-25530, 13717) 1.39
- support of foot: (-6778, 15244) -1.6; (-37324, 412) 1.53; (7924, -4058) -1.51; (-28196, 15064) -1.48 デッキスロープ
- line on a deck: road: (408, 2539) 1.21 環二通り; (1710, 1994) 1.14 佃大橋通り; (1396, 1644) 1.04 佃大橋通り; (9419, -5067) 1.03 環七通り
- line on a deck: rail: (-12805, -11227) 1.57 東京メトロ有楽町線; (4475, -3811) 1.53 東武伊勢崎線; (6225, -13415) 1.52 つくばエクスプレス; (-19365, -2348) 1.27 中央本線
- support of rail: (2479, 5335) -1.56 ゆりかもめ; (3707, -8050) -1.3 東武伊勢崎線; (2222, -12814) -1.2 東武伊勢崎線; (-193, -5971) -1.17
- line on a deck: monorail: (-1563, 12145) 1.23; (-1612, 12396) 1.06; (-32387, -3703) 0.79 多摩都市モノレール; (-32549, 4303) 0.42 多摩都市モノレール

### Floor under every line (`floors.mjs`)

Metres of the level lines on structures and what carries them. "beside the height" = the line lies 0.6 to 1.3 m above or below the slab of its deck.

| Lines | deck of a tile | landmark | survey model | beside the height | nothing below | with a floor |
|---|---|---|---|---|---|---|
| road | 291,163 | 20,394 | 16 | 438 | 59 | 99.98 % |
| foot | 312,885 | 19,076 | 20 | 869 | 379 | 99.89 % |
| rail | 824,304 | 6,909 | 4 | 1,418 | 188 | 99.98 % |
| motorway | 534,411 | 5,993 | 4 | 1,223 | 226 | 99.96 % |

Longest pieces without a slab below: way 44351425 首都高速川口線 95 m at (-636, -15156); way 201771585 東京外環自動車道 30 m at (-13427, -13178); way 144655466 中央本線 28 m at (-5511, -30); way 32405459 保土ヶ谷バイパス 22 m at (-24679, 20497); way 1199150818 首都高速6号三郷線 20 m at (7347, -15155); way 46876342 首都高速湾岸線 19 m at (11120, 4633). Lines outside the 576 tiles: 71 km, not carried by these files.

### Lines inside solid bodies (`inside.mjs`)

points 1666216 runs of 4 m and more inside a body 11 metres 213

- rainbow light_rail ゆりかもめ 275936305 L3 | -300, 4973 y 59.1 | 122 m | body reaches 5.2..6.8 above, next surface below -0.1..-0.0
- ##7fc69890 東京高速道路（KK線） path 銀座 669790922 L-1 | -342, 906 y 1.9 | 14 m | body reaches 6.5..8.2 above, next surface below -0.4..1.1
- ##7fc69890 東京高速道路（KK線） path 銀座 669791876 L-1 | -286, 878 y 1.8 | 12 m | body reaches 6.6..8.3 above, next surface below -0.2..1.2
- rainbow-daiba-2 tertiary 810758264 L0 | 1213, 5519 y 4.5 | 11 m | body reaches 1.9..2.8 above, next surface below -5.5..-4.4
- ##7fc69890 東京高速道路（KK線） path 銀座 669791879 L-1 | -230, 777 y 2.1 | 11 m | body reaches 7.0..8.7 above, next surface below -0.3..0.9
- nihonbashi path 666706652 L-1 | 687, -361 y 2.0 | 10 m | body reaches 1.4..2.4 above, next surface below -3.1..-2.0
- ##7fc69890 東京高速道路（KK線） path 1086348677 L0 | -297, 869 y 3.5 | 7 m | body reaches 7.7..7.8 above, next surface below -0.5..-0.4
- rainbow-daiba-2 tertiary 4848887 L2 | 551, 5037 y 22.0 | 7 m | body reaches 1.3..2.1 above, next surface below -0.1..1.2
- ##7fc69890 東京高速道路（KK線） path 1086348677 L0 | -347, 890 y 3.6 | 7 m | body reaches 7.5..7.6 above, next surface below -0.7..-0.6
- ##d916c798 path 1127507757 L2 | 2384, 5796 y 17.4 | 7 m | body reaches 5.0..5.0 above, next surface below -0.8..-0.8
- ##7fc69890 東京高速道路（KK線） path 銀座一丁目 676259338 L-1 | -159, 678 y 2.6 | 5 m | body reaches 5.7..6.1 above, next surface below 0.4..1.0

The run on the Rainbow Bridge is a false alarm: the barrier box of the upper deck has no bottom face, the undersides of both decks were checked by hand. The passages under the KK線 are the lower floor of the survey body (shops of Ginza station), closed on purpose.

## 8. Known errors and contradictions

What a walker may notice, in the order of importance:

1. **Assumed supports are assumed.** Of the 62,006 supports in the tile files 2,462 (4 %) are real in position (`src` model 1,760, scan 664, map 38). 59,544 are set by rule; 14,099 of all are abutments, whose place follows from the end of the deck. Spacing, type and
   size of the others follow the usual design of the line (section 6); a real viaduct may have its columns a few metres beside.
2. **Survey model and level line disagree** (kind "model against line" below, up to 10 m): the line counts, the model is not used for heights, its columns are. Scan points confirm the
   line at the places tested (久安橋歩道橋, 万年橋歩道橋, 祝橋, 新場橋).
3. **Survey columns under no deck** ("supports without a deck"): the model has columns where the level lines hold no raised deck (stairs, ramps, approaches drawn as embankment): not drawn.
4. **Columns of survey models in carriageways** are kept and flagged (`road`): the drawn road is too wide or its middle line is off by 1–3 m, not the column.
5. **Stairs with a mark** (`problem`): the map ends them in the air, in a carriageway or in a building and neither scan nor map says how they go on.
6. **Numbers of steps**: 89 % (15,212 of 17,162 stairs) are counted from the rise with the usual riser and may be off by some steps, more on old steep stairs (real risers there up to 22 cm).
7. **Widths of landmark decks** come from the survey bodies and are up to 4.5 m over the published width of the carriageway and footways, because they include the outer girders:
   蔵前橋 23.6 (22), 聖橋 23.6 (22), 中央大橋 27.0 (25), 清洲橋 26.5 (22), 新大橋 25.6 (24), ガス橋 14.3 (12).
8. **皇居正門石橋 and 正門鉄橋** have no survey model: built from published dimensions and general knowledge of their form.
9. **KK線** (former 東京高速道路, 新橋–京橋, closed to cars in 2025): no way in the map any more; the structure is shipped as survey models (`T.meshes`), without lanes, supports as in the model.
10. **パンダ橋**: the block at its east end belongs to the survey model (stairs and parking) and may overlap a building of the city model there.
11. **Paint** of girders and railings of ordinary bridges is not known: palette.
12. **荒川湾岸橋**: the level lines of the outer ramps (ways 383231013, 888066403, 44129866) are corrected here (rule 16). Their new height is that of the main carriageway beside them, not a measurement of the ramps.
13. **What stands above a deck is only known where a scan, a list, the map or a photo tells it.** The scan points of the preparation reach 64 % of the length of the road and foot decks. The 766 stretches of 36 m and
   more without points (82.7 km) and the 116 railway bridges over water that have no landmark file were looked at on the air photos of the national survey; the 18 bridges with arches, trusses or towers found there are built (17).
   Seen or known, not built: white truss girder beside 鴨沢橋 (−70636, −11079; no way in the map), gate towers of 岩淵水門 (−2160, −11256), 早瀬人道橋, 羽田可動橋 (−1210, 13250, swing bridge, stands open), 閘門橋 (8390, −12642),
   竪川橋梁, pipe arch beside 東深川橋, small suspension footbridges in the west (はるか橋, 西青木平橋, しだくら橋, 道所橋, 出会い橋, 石舟橋). Outside Tokyo but inside the tiles: 桂橋 (−49886, 7837), 名手橋 (−47490, 9193), 新境橋
   (−46910, 9990), truss at (−45196, 10244), truss bridge at (−71338, −10914), 戸田公園大橋 (−9638, −13613).
   Arches that are seen only from the water or from below and whose form was not found published: 錦橋 (−555, −1083), 一ツ橋 (−728, −1088), 雉子橋, 美倉橋 (1167, −1699), 目黒新橋 (−5090, 5260), 神代橋, 八潮橋 (−1364, 8381), 石田大橋 (−30775, 851).
   All these are drawn as girders of the usual depth.
14. **Position across the deck**: ribs measured in the scan and the line of the map lie up to 3 m beside each other; ribs with one deck between them are centred on the line where the difference was larger than 1 m
   (多摩湖自転車歩行者道: 2.7 m), else they stand where the scan has them.
15. **Large bridges with assumed parts**: 荒川湾岸橋 (position along the river ± 8 m, colour), 圏央道多摩川橋 (truss 14.8 m instead of 13.0 m wide because the two map lines lie 4 m apart), spans beyond the border of the prefecture
   (旧江戸川, 江戸川, 多摩川 on the far bank), 葛飾橋 (5 × 80.3 m), 木根川橋 (5 × 86 m), 本奥戸橋 (33 + 65 + 33 m), TX 荒川橋梁 (127.6 + 191.7 + 128.5 m), supports of 晴海大橋, 清砂大橋 approaches and 多摩川スカイブリッジ by rule,
   テレポートブリッジ (stays, supports), 奥多摩大橋 and 三頭橋 (no scan: height of the tower and of the arch).
16. **Arches below the deck built from published dimensions, not from a measurement**: 千登世橋 (length, width, span, type of arch published), 四谷見附橋 (length, width, span), 長池見附橋, 鎌倉橋, 音無橋 (length, width), 江戸橋, 浅草橋
   (length and width from the survey model), 湊橋, 枕橋 (length from the level line), 八幡橋 (length and type). Rise, number and depth of the ribs, posts and colour are assumed there; each file says so.
17. **Bridges read from air photos** (position of ribs, struts and supports about 0.5–1 m, heights from shadows or from the shift between top and deck 10–15 %, depth of the members, hangers and girders assumed): 多摩水道橋 (length and main span
   published; the deck height in the middle of the river is interpolated in the level lines, probably about 1 m too low), 深山橋, 峰谷橋, 麦山橋, 鴨沢橋, 将門大橋, the arch of 上野原あきる野線 in 檜原村 (−55941, −3605; name not known, height by the usual 1/6.5 of the span), 笹久保大橋 (built as an arch; from above it could also be a truss), 南小宮橋, 平高橋,
   あゆみ橋 (−48893, −5119), footbridge at 新木場 (5232, 3424), 京葉線荒川橋梁, 京成本線綾瀬川橋梁, 葛飾大橋 (two trusses, 5 × 80 m), the two railway trusses beside 若潮橋 (−1205, 6976; the freight line is closed and has no level line:
   its file brings floor, rails and piers), 幸魂大橋 (spans, width and height of the towers published; the motorway in its middle has no level line).
18. **レインボーブリッジ**: cross-section, nodes of the trusses, promenades, platforms and stair towers are read from the published scan of the western part (up to 232 m west of the middle); main span and eastern part are its continuation and mirror
   image, with the hangers of the survey model. The deck lines east of the western tower come from a survey model tied to its ends: the two decks are 7.85 m apart there in the middle and 9.1 m in the eastern side span instead of the
   measured 8.2 m, so up to 0.5 m of error in the heights of the lower deck are likely; the shapes follow the lines. Roads and tracks of the map lie about 0.7 m too far south on the whole bridge (true position: shift by (+0.25, −0.65)).
19. **Closed boxes of the survey were opened.** The survey models draw some roofed or caged ways as one solid block, with the level line inside. Opened: the steel grid over ゆりかもめ on both approaches of the Rainbow Bridge
   (x 488 … 915 on the Daiba side, 415 m, and 460 m on the Shibaura side; seen on the air photo, bars and posts every 5 m assumed), six roofs over walkways (models 2880366c at 市場前駅 (1589, 4015), 4b353466 at 東京テレポート駅 (1074, 5874), 415567da at お台場海浜公園駅 (1025, 5721), 20fcc03b at 青海駅 (1309, 6246),
   eca132af south of 浜松町駅 (−884, 3093), 33a4d46c east of 渋谷駅 (−5646, 2489): roof from the survey, posts every 4 m on the edges assumed) and the hall of 葛西臨海公園駅 (floor and roof from the survey, posts and parapets assumed).
   Left closed on purpose: KK線 (7fc69890, 17e411a9, 956de577: shops and passages under the deck), service road below the deck at (2363, 5773) (d916c798), roof promenade of the market (9d004b4c); Haneda (268bdd15), the plaza of 東京体育館 (269cd22d),
   the ring pergola (d25c68db) and 7fcf1256 are closed except for the passages of item 20.
20. **Passages** through abutments, piers and stair housings (list `CARVE` in `lib/carve.mjs`) are cut along the line of the map with a usual size, not measured. Landmarks: 吾妻橋, 言問橋, 常盤橋, 清砂大橋, 葛西橋, 平成橋, テレポートブリッジ, 新宿の歩道橋, パンダ橋, 葛西臨海公園駅, 南大沢, レインボーブリッジ台場側;
   survey models in the tiles: 268bdd15 (羽田), 269cd22d (東京体育館), d25c68db, 7fcf1256, 33a4d46c (渋谷), 4b353466 (東京テレポート), 415567da (お台場海浜公園).
21. **Decks that were merged**: tracks, carriageways and footways that share one body are one deck with one height in the middle and one cross slope, fitted through all lines on it (at most 12 % on expressways, 8 % on roads,
   5 % on railways, changing by at most 0.25 % per metre). Where two levels meet (noses of ramps, raised footways, stations) a line can still lie up to 1.1 m above or below the slab (shares in the check of section 7): draw its surface on
   its own line and close the gap at the edge (kerb, ballast, side wall). Where only one line lies on a deck (single ramps) its cross slope is not known: 0, also in curves.
22. **Walkways beside the body of a landmark**: 13 walkways of the map (224 m in all) lie up to 1.5 m outside the body measured by the survey. They have narrow slabs of their own (at most 2.6 m) that hang on the bridge (flag `sup`, no supports).
23. **Short slabs without supports** (887 pieces, 8.3 km, flag `sup`): where two decks part or meet, the measured outline is narrower than the lines that lie on it; these stretches got a slab of the usual width along the line. Their edges are not measured.
24. **Stairs with the largest differences**: an end without a level line is compared with the elevation of the game. The escalator at (998, 5707) ends 4.1 m above the ground: it leads into a building whose floor is not in the map. The ends at (−24494, 2359),
   (−1850, −10753), (−4423, −3164) and (−45033, 5428) have their height from the 0.5 m ground grid, the elevation of the game lies 3 to 8 m beside it there (steep bank or wall): the ground has to be brought to the stair.
25. **Gaps**: 152 ways have pieces on a structure without a floor below the line, 852 m in all, 17 of them longer than 8 m (list: `floors.mjs`; the longest are named in section 7). They lie where a line leaves the structure sideways or where the survey body of a landmark ends before the line does.
26. **Columns through a landmark**: 2 of 99,613 columns stand in the deck of a landmark: the pier of the map at (−746, 4800) under the loop of 芝浦 and a pier of the survey at (330, −471) beside 常盤橋. Both are measured; the deck above them is the landmark's.
27. **Where decks merge**: short slabs of a ramp can overlap the merged deck by some decimetres, so that two edges are visible from below (seen above 日本橋川 at (776, −317)).
28. **Landmark decks in the check**: 335 of 16,458 points differ by more than 0.15 m, 62 by more than 0.5 m. The largest ones are lines of another level, not a wrong deck: paths under the end of the bridge (言問橋, 常盤橋, 日本橋), a deck of its own above it (パンダ橋, 多摩川スカイブリッジ),
   the street through the abutment at (1213, 5519) on the Daiba side of the Rainbow Bridge. At (10713, −690) 新中川, (−35164, 7634) 南大沢 and (234, 2335) 築地大橋 a path beside the end of the bridge lies 1.1 to 1.8 m above or below its deck: a step remains there.
29. **Bodies in the way** (list in section 7): a path at (687, −361) runs 10 m through the abutment of 日本橋 (level −1 in the map), the lower carriageway of the Rainbow Bridge approach at (551, 5037) 7 m through a wall 1.3 to 2.1 m high, the street at (1213, 5519) 11 m through a pier foot, a walkway at (2384, 5796) 7 m through a
   survey body: collision has to let walkers and cars pass there (rule 15).
30. **Railway bridges over dry river beds: supports too close (open, the most visible point of this list).** Over open water the spans are 48 or 60 m, but the flood plain beside it (grass, gravel, sports grounds) is treated like a street in town: frames every 10 m or columns every 14 m, where real bridges stand on
    piers every 20 to 60 m. 36 places, 642 supports (`beds.mjs` lists them; a few are canals in town, e.g. at (184, −682); name, a point over the water, length of the bed / close supports): 東北新幹線 (-7568, -13521) 583 m / 49; つくばエクスプレス (6589, -13655) 487 m / 49; 東武伊勢崎線 (2499, -13753) 441 m / 45; 京浜東北線 (-5812, 16027) 449 m / 34; 東海道本線 (-5789, 16035) 442 m / 33; 京成電鉄押上線 (11128, -8262) 321 m / 33; 京王電鉄京王線 (-28666, 2969) 343 m / 28; 東急大井町線 (-12873, 7938) 268 m / 23; 小田急小田原線 (-17790, 6461) 351 m / 21; 小田急小田原線 (-17705, 6332) 349 m / 21; 京成本線 (4623, -7153) 423 m / 21; JR東北本線 (-4495, -12241) 563 m / 19; 京浜東北線 (-4476, -12239) 558 m / 18; 東北新幹線 (-7420, -13233) 302 m / 17; 常磐線 (10254, -9760) 347 m / 16; 八高線 (-36570, -1352) 280 m / 15; 中央本線 (184, -682) 171 m / 15; 常磐線 (10252, -9742) 340 m / 15; 山手貨物線 (-4501, -12369) 521 m / 14; 八高線 (-37405, 2586) 168 m / 13; ? (-1752, 5083) 202 m / 13; 中央本線 (-36857, 3364) 116 m / 12; 京王電鉄相模原線 (-21014, 4570) 286 m / 11; 東海道新幹線 (-8727, 11097) 184 m / 11; 東海道本線 (201, -667) 195 m / 11; JR京葉線 (4765, 3417) 774 m / 11; JR京葉線 (4922, 3818) 536 m / 11; 都営地下鉄新宿線 (7292, -958) 116 m / 10; JR武蔵野線 (-25672, 3232) 125 m / 8; 山手貨物線 (-7572, -13541) 141 m / 8; 京成電鉄押上線 (10843, -8123) 385 m / 8; 東急東横線 (-8983, 10420) 125 m / 7; 五日市線 (-39885, -5110) 85 m / 6; 京成電鉄押上線 (6039, -5523) 81 m / 6; JR武蔵野線 (-21127, -13098) 41 m / 5; 東海道本線（品鶴線） (9766, -5259) 127 m / 5.
    Remedy: in `wide()` of `bents.mjs` extend every stretch of open water to both sides as long as the ground lies less than 3.5 m above the water, no building stands within 34 m and no carriageway crosses (the first two tests are in `beds.mjs`), give it the same span as over the water and mark it `open` (solid piers instead of frames);
    then `bents.mjs rail '<boxes>'` around these places (about 5 minutes), take these decks over, `all.sh shapes` (about 12 minutes). Better still: measured pier positions in `known_spans.json` (`airgrid.py` shows the air photo with a grid in metres).
31. **Passages through the brick viaducts**: the walls stand every 9 to 12 m by rule and are moved off a passage when the neighbours leave room. Two still stand in a passage of the map: (401, −1597) between 神田 and 万世橋 and (−524, 844) southwest of 有楽町;
    three more touch the edge of a footway (306, −1041), (203, −1835), (195, −1843).

Complete lists with places: `contradictions.json` beside the scripts.

| Kind | Number | What it means | Examples: x, z (value, name) |
|---|---|---|---|
| check: stair on the ground, every metre | 16295 | metre of a stair more than 0.15 m from the 0.5 m ground grid (value = stair minus ground) | (391, 5952) 5.72; (-1722, 1866) -4.42; (-1721, 1865) -4.05; (391, 5951) 3.93 |
| check: line on a deck: rail | 1700 | more than 0.15 m from the level line (value = shape minus line; null = no line near) | (-12805, -11227) 1.57 東京メトロ有楽町線; (4475, -3811) 1.53 東武伊勢崎線; (6225, -13415) 1.52 つくばエクスプレス; (4479, -3811) 1.45 東武伊勢崎線 |
| check: line on a deck: motorway | 752 | more than 0.15 m from the level line (value = shape minus line; null = no line near) | (853, -344) -1.13 首都高速中央環状線; (-2561, 1756) 1.12 首都高速都心環状線; (-5795, -6240) 1.09 首都高速中央環状線; (1963, -188) -1.08 箱崎ロータリー |
| stair BUILDING | 385 | map stair with this mark (problem bit), kept | (-52883, -13343) way 903942980; (-44890, -12064) way 1023348572; (-43675, -11446) way 1427348241; (-43482, -5214) way 1088343130 |
| check: support of rail | 370 | more than 0.15 m from the level line (value = shape minus line; null = no line near) | (2479, 5335) -1.56 ゆりかもめ; (3707, -8050) -1.3 東武伊勢崎線; (2222, -12814) -1.2 東武伊勢崎線; (-193, -5971) -1.17 |
| check: deck of a landmark | 335 | more than 0.15 m from the level line (value = shape minus line; null = no line near) | (3388, -3576) 4 kototoi; (372, -455) 3.88 tokiwa; (3395, -3586) 3.81 kototoi; (369, -455) 3.73 tokiwa |
| stair ROAD | 321 | map stair with this mark (problem bit), kept | (-49063, -12708) way 396910145; (-46336, 4810) way 289426365; (-42455, -13975) way 1445732260; (-42341, -8705) way 318774767 |
| check: support of motorway | 280 | more than 0.15 m from the level line (value = shape minus line; null = no line near) | (-7730, -10444) 1.53 首都高速5号池袋線; (1535, 60) 1.53 首都高速9号深川線; (-10543, -11528) 1.52 首都高速5号池袋線; (-13265, 792) 1.45 中央自動車道 |
| stair INCLINE | 271 | map stair with this mark (problem bit), kept | (-55930, -11981) way 906934906; (-54764, -12780) way 904631316; (-52883, -13343) way 903942980; (-47449, 6265) way 1352515458 |
| check: line on a deck: road | 234 | more than 0.15 m from the level line (value = shape minus line; null = no line near) | (409, 2539) 1.21 環二通り; (1710, 1994) 1.14 佃大橋通り; (1396, 1644) 1.04 佃大橋通り; (9419, -5067) 1.03 環七通り |
| model pier in a carriageway, motorway | 210 | measured support that stands where the map draws a carriageway or a track (kept, flag road or track) | (-6832, -392) motorway_link; (-6826, -385) motorway_link; (-6821, -403) motorway_link; (-6813, -415) motorway_link |
| stair FOOT_AIR | 181 | map stair with this mark (problem bit), kept | (-49165, -11674) way 384653759; (-43461, -11084) way 283111989; (-43455, -11093) way 283111987; (-43213, -13718) way 1450042052 |
| check: line on a deck: foot | 180 | more than 0.15 m from the level line (value = shape minus line; null = no line near) | (376, -3973) 1.55; (-3043, -8683) 1.43; (2349, 5651) 1.4; (-25530, 13717) 1.39 |
| check: support of foot | 168 | more than 0.15 m from the level line (value = shape minus line; null = no line near) | (-6778, 15244) -1.6; (-37324, 412) 1.53; (7924, -4058) -1.51; (-28196, 15064) -1.48 デッキスロープ |
| stair HEAD_AIR | 162 | map stair with this mark (problem bit), kept | (-65939, -18300) way 519572611; (-49174, -11687) way 1551197315; (-49156, -11696) way 384653758; (-48009, -11783) way 916563204 |
| support left out | 149 | column of a survey model left out: footbridge column in a carriageway | (-35289, 7494) 桜歩道橋; (-35271, 7524) 桜歩道橋; (-35270, 7633) 桜歩道橋; (-6855, -905) 緑の橋 |
| no support motorway | 123 | no place for a support at the usual distance: longer span drawn, nothing invented | (-25871, 19469) motorway_link; (-25867, 19447) 保土ヶ谷バイパス; (-25840, 19474) 保土ヶ谷バイパス; (-25740, 19514) 保土ヶ谷バイパス |
| low foot | 101 | deck lies too low for the track or the deck that crosses below; value = missing metres | (-22639, 521) 4.35 foot; (-43972, 4353) 4.33 foot; (-8389, 562) 4.25 foot; (-4844, 4574) 4.05 foot |
| model without a way | 82 | survey model of a bridge the map has no way for: shipped as it is (T.meshes) | (-6961, -505) d25c68db; (-6472, -644) 95f784aa; (-6046, 2305) 74a18c48; (-6040, -455) 7a50a806 |
| check: support of road | 63 | more than 0.15 m from the level line (value = shape minus line; null = no line near) | (-11130, 1443) -1.54 永福PA (上り); (-11192, 1440) 1.48 永福PA (上り); (-6322, 2595) -1.02; (-22656, 10770) -0.97 |
| check: head of a stair | 61 | more than 0.15 m from the level line (value = shape minus line; null = no line near) | (-24494, 2359) 6.85 steps under; (998, 5707) 4.07 escalator open; (-29247, 15267) 0.7 steps open; (-29119, 15464) -0.51 steps open |
| supports without a deck | 60 | columns of a survey model (three or more) under which no deck of the map ends: supports of stairs and ramps, or an approach the level lines hold for an embankment; value = number | (-4676, -5891) 28 model ac30087f; (-1644, 4000) 15 model 7f5f4030; (-779, 2010) 12 model 6fc7e292; (-448, 2029) 10 model 25751fb0 |
| low road | 52 | deck lies too low for the track or the deck that crosses below; value = missing metres | (-28468, 553) 4.94 甲州街道; (-38200, -4492) 4.9 平和橋; (-1298, -6432) 4.71 road; (-5874, 1325) 4.69 代々木公園通り;五輪橋 |
| check: foot of a stair | 51 | more than 0.15 m from the level line (value = shape minus line; null = no line near) | (-1850, -10753) -7.88 steps under; (-4423, -3164) -4.09 steps under; (-45033, 5428) -2.86 steps under; (-31630, -5632) 1.48 steps open |
| no support rail | 46 | no place for a support at the usual distance: longer span drawn, nothing invented | (-37464, 4023) 京王電鉄京王線; (-31671, -3694) 多摩都市モノレール; (-31629, -5779) 多摩都市モノレール; (-31577, -3822) 多摩都市モノレール |
| stair COUNT | 42 | map stair with this mark beside one of the others, kept (alone it is not listed: all of them have the problem bit, numbers in section 7 of the notes) | (-43675, -11446) way 1427348241; (-41049, -14187) way 1343529576; (-21396, 3723) way 138522753; (-20805, -2308) way 321648533 |
| check: line on a deck: monorail | 42 | more than 0.15 m from the level line (value = shape minus line; null = no line near) | (-1563, 12145) 1.23; (-1612, 12396) 1.06; (-1611, 12393) 0.94; (-1563, 12151) 0.84 |
| model pier in a carriageway, rail | 40 | measured support that stands where the map draws a carriageway or a track (kept, flag road or track) | (-6085, -1365) 中央緩行線; (-846, 4113) ゆりかもめ; (-791, 2566) ゆりかもめ; (-789, 3736) ゆりかもめ |
| scan pier in a carriageway, rail | 35 | measured support that stands where the map draws a carriageway or a track (kept, flag road or track) | (-32842, 3495) 多摩都市モノレール; (-32824, 3482) 多摩都市モノレール; (-32691, 95) 多摩都市モノレール; (-32570, 3367) 多摩都市モノレール |
| model pier in a carriageway, road | 24 | measured support that stands where the map draws a carriageway or a track (kept, flag road or track) | (-27843, -8669) road; (-5584, 3078) 八幡通り; (-4721, -5871) 池袋大橋; (-4710, -5876) 池袋大橋 |
| model against line | 24 | survey model and level line lie at different heights; value = line minus model; the line counts, the model is not used | (-5926, -649) -10.4 c31d14e8; (676, 403) -7 久安橋; (-473, 2956) 6.4 67b209ad; (152, 1376) -6.2 万年橋; (1367, 2917) -5.9 d364ab3a; (626, 532) -5.5 98cae4c9; (-4201, -5329) -5.4 28ed8dba; (-430, 1664) 4.3 蓮菜橋歩道橋; (-34735, 6311) 3.4 道路橋; (-6512, 2831) 3.2 91a2c62e; (2309, 4174) 3.1 道路橋; (7213, -1507) -3.1 逆井橋; (10118, -1816) -3.1 道路橋; (-881, 3059) -3 dc36c481; (281, 1292) 3 祝橋; (1990, 14699) -2.9 495c6226; (536, -368) 2.7 西河岸橋; (1675, 4060) -2.7 2c92cc03; (9083, -1982) -2.4 道路橋; (12254, -2434) -2.3 道路橋; (775, 184) -2.2 新場橋; (11624, -2048) -2.2 道路橋; (1090, 1333) 1.9 8ea2c30b; (1708, 14602) 1.9 0648013d |
| stair STEEP | 21 | map stair with this mark beside one of the others, kept (alone it is not listed: all of them have the problem bit, numbers in section 7 of the notes) | (-48009, -11783) way 916563204; (-29247, 15267) way 1124497585; (-13908, -6360) way 194299692; (-7220, 3208) way 771056918 |
| stand-in columns | 14 | survey model whose columns are placeholders in a row (in carriageways, tracks or water): not used | (11995, -2321) 14 道路橋; (1333, -4015) 12 道路橋; (2528, 578) 12 道路橋; (12638, -2590) 12 道路橋 |
| stair NO_HEIGHT | 14 | map stair with this mark beside one of the others, kept (alone it is not listed: all of them have the problem bit, numbers in section 7 of the notes) | (-6039, -937) way 584077115; (-5974, -915) way 584077156; (-5966, -953) way 584077145; (-5958, -918) way 584077165 |
| no support road | 10 | no place for a support at the usual distance: longer span drawn, nothing invented | (-10355, 1167) 甲州街道; (-10296, 1175) 甲州街道; (-10289, 1157) 甲州街道; (-8699, 623) 甲州街道 |
| no support foot | 8 | no place for a support at the usual distance: longer span drawn, nothing invented | (-5094, 3967) 恵比寿スカイウォーク; (-1059, -7118) foot; (-1019, -7087) foot; (-980, -7056) foot |
| model pier in a carriageway, foot | 6 | measured support that stands where the map draws a carriageway or a track (kept, flag road or track) | (-3253, 7172) foot; (-288, 15199) foot; (274, 939) 銀座一歩道橋; (7589, -1089) foot |
| low motorway | 3 | deck lies too low for the track or the deck that crosses below; value = missing metres | (-23866, 2459) 5.03 中央自動車道; (-2334, 15888) 2.46 首都高速1号羽田線; (-2314, 15731) 1.97 motorway_link |
| scan pier in a carriageway, road | 3 | measured support that stands where the map draws a carriageway or a track (kept, flag road or track) | (-57399, -14434) 多摩川南岸道路; (-6375, -11276) 浮間中央通り; (7538, 3777) 東京湾岸道路 |
| low rail | 2 | deck lies too low for the track or the deck that crosses below; value = missing metres | (-13405, -11615) 2.7 東京メトロ有楽町線; (-54846, -12727) 2.51 御岳登山鉄道 |
| scan pier on a track, rail | 1 | measured support that stands where the map draws a carriageway or a track (kept, flag road or track) | (-32057, -1830) 多摩都市モノレール |
| map pier in a carriageway, motorway | 1 | measured support that stands where the map draws a carriageway or a track (kept, flag road or track) | (4177, -1307) 首都高速7号小松川線 |
| map pier in a carriageway, foot | 1 | measured support that stands where the map draws a carriageway or a track (kept, flag road or track) | (-4501, -10756) foot |
| model pier on a track, road | 1 | measured support that stands where the map draws a carriageway or a track (kept, flag road or track) | (829, -4710) 言問通り |
| map pier in a carriageway, road | 1 | measured support that stands where the map draws a carriageway or a track (kept, flag road or track) | (3805, -1190) road |
| scan pier in a carriageway, foot | 1 | measured support that stands where the map draws a carriageway or a track (kept, flag road or track) | (3950, 2172) foot |

## 9. Landmark files

| key | name | x, z | radius | seen from | top T.P. | form | carries deck / piers | colours from | assumed |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| rainbow | レインボーブリッジ | -359, 4951 | 435 | 5614 | 127.9 | suspension, 2 decks | deck / piers | assumed, photo | eastern part of trusses, promenade, platforms and stair towers: mirror image of the western part (scan not published); depth of members and plates, bars of the railings, flights of the stair towers, colour of the promenade |
| rainbow-shibaura | レインボーブリッジ 芝浦アンカレイジとループ | -917, 4871 | 262 | 2941 | 56.6 | anchorage, loop viaduct | deck / piers | assumed, photo | posts, side rails and thickness of the bars of the grid over the Yurikamome |
| rainbow-daiba-1 | レインボーブリッジ 台場アンカレイジ | 159, 5118 | 167 | 2352 | 59.2 | anchorage, viaduct | deck / piers | assumed |  |
| rainbow-daiba-2 | レインボーブリッジ 台場側高架 | 745, 5242 | 560 | 4039 | 44.7 | viaduct | deck / piers | assumed, photo | posts, side rails and thickness of the bars of the grid over the Yurikamome; passage of a path or stair cut through the body (3.2 m wide, 2.6 m high) |
| kachidoki | 勝鬨橋 | 706, 2100 | 180 | 1541 | 21.4 | tied arches + bascule span | deck / piers | photo, assumed |  |
| tsukiji-ohashi | 築地大橋 | 261, 2398 | 211 | 1949 | 29.7 | arch without cross bracing | deck / piers | photo, assumed |  |
| tsukuda-ohashi | 佃大橋 | 1256, 1475 | 147 | 1032 | 11.1 | girder | deck / piers | photo, assumed | two river piers (photograph), spans 62+90+62 m, depth of the girders |
| chuo-ohashi | 中央大橋 | 1555, 1061 | 127 | 2378 | 82.6 | cable-stayed | deck / piers | photo, assumed | heights of the stays at the tower (57-71 m), diameters |
| aioi | 相生橋 | 1909, 1572 | 183 | 1482 | 19.1 | truss | deck / piers | photo, assumed |  |
| harumi-rail | 旧晴海鉄道橋 | 2020, 2522 | 31 | 600 | 14.9 | truss / arch | deck / piers | scan, assumed |  |
| eitai | 永代橋 | 1852, 544 | 109 | 1171 | 21.4 | tied arch | deck / piers | photo, assumed |  |
| kiyosu | 清洲橋 | 2243, -135 | 112 | 1207 | 22.3 | self-anchored suspension | deck / piers | photo, assumed |  |
| shin-ohashi | 新大橋 | 2258, -693 | 109 | 1633 | 44.4 | cable-stayed | deck / piers | photo, assumed |  |
| ryogoku | 両国橋 | 1966, -1454 | 93 | 682 | 7.8 | girder | deck / piers | photo, assumed | haunched plate girders 2.1-4.6 m, low piers (photograph) |
| sobu-sumida | JR総武線隅田川橋梁 | 1958, -1720 | 214 | 1708 | 21.7 | Langer arch | deck / piers | scan, assumed |  |
| kuramae | 蔵前橋 | 2388, -2191 | 101 | 762 | 9 | deck arch | deck / piers | photo | steel arches below the deck: 8 ribs, springing 1.9 m, depth 0.8-1.5 m, posts every 3.1 m; stone pylons on the piers |
| umaya | 厩橋 | 2533, -2576 | 102 | 989 | 16 | three tied arches | deck / piers | photo, assumed |  |
| komagata | 駒形橋 | 2742, -3004 | 100 | 1001 | 17 | half-through arch | deck / piers | photo | steel arches of the side spans, stone turrets on the piers, edge girders |
| azuma | 吾妻橋 | 2884, -3205 | 94 | 666 | 7.3 | deck arch | deck / piers | photo, assumed | steel arches below the deck: 8 ribs, springing 1.7 m, posts every 2.8 m; wall between the pier heads; passage of a path or stair cut through the body (3.2 m wide, 2.6 m high) |
| tobu-sumida | 東武スカイツリーライン隅田川橋梁 | 3073, -3425 | 102 | 1009 | 16.8 | through truss | deck / piers | scan, assumed |  |
| kototoi | 言問橋 | 3299, -3654 | 188 | 1080 | 8.8 | girder | deck / piers | photo, assumed | haunched plate girders 2.4-5.0 m (Gerber girder), low stone piers (photograph); passage of a path or stair cut through the body (3.2 m wide, 2.6 m high) |
| sakura | 桜橋 | 3580, -4022 | 109 | 913 | 12.4 | X-shaped footbridge | deck / piers | photo, assumed |  |
| shirahige | 白鬚橋 | 3865, -5191 | 107 | 1066 | 17.8 | braced tied arch | deck / piers | photo, assumed |  |
| yanagi | 柳橋 | 1845, -1557 | 33 | 600 | 10 | tied arch | deck / piers | scan, assumed |  |
| hijiri | 聖橋 | -143, -2061 | 53 | 707 | 19.2 | concrete arch | deck / piers | assumed, photo | ring thickness and the four openings per side as in a photograph |
| ochanomizu | お茶の水橋 | -317, -2111 | 50 | 710 | 18.2 | steel frame | deck / piers | assumed, photo | position of the frame legs (main span 30.5 m astride the river), haunches as in a photograph, 7 ribs |
| mansei | 万世橋 | 350, -1768 | 32 | 600 | 10 | stone / concrete arch with four pylons | deck / piers | photo, assumed |  |
| shohei | 昌平橋 | 160, -1905 | 23 | 600 | 4.6 | arch | deck / piers | assumed |  |
| nihonbashi | 日本橋 | 670, -315 | 63 | 660 | 11.9 | stone arches | deck / piers | photo, assumed, general knowledge | arches: span 20.9 m (published 21 m), rise 3.05 m; pillars and lamps as plain blocks, the statues (kirin, lions) are not modelled |
| tokiwa | 常盤橋 | 334, -456 | 56 | 600 | 5.9 | stone / concrete arch | deck / piers | assumed | passage of a path or stair cut through the body (3.2 m wide, 2.6 m high) |
| yume | 夢の大橋 | 1578, 5828 | 251 | 1634 | 15.8 | wide pedestrian bridge | deck / piers | assumed |  |
| teleport | テレポートブリッジ（台場側の広場と階段） | 957, 5678 | 57 | 675 | 18.9 | pedestrian deck bridge | deck / piers | scan, assumed | passage of a path or stair cut through the body (3.2 m wide, 2.6 m high) |
| toyosu-ohashi | 豊洲大橋 | 1276, 3570 | 429 | 2479 | 20.3 | girder | deck / piers | assumed |  |
| tatsumi-sakura | 辰巳桜橋 | 3628, 3863 | 123 | 1845 | 50.2 | cable-stayed | deck / piers | scan, assumed |  |
| kiyosuna | 清砂大橋 | 7203, 1740 | 618 | 5275 | 72.7 | cable-stayed | deck / piers | photo, assumed | 9 stays per side in the central plane, not visible in the scan; passage of a path or stair cut through the body (3.2 m wide, 2.6 m high) |
| kasai | 葛西橋 | 7290, 1087 | 526 | 2923 | 22.6 | girder with stay-like steel | deck / piers | photo, assumed | curved chains, hangers, portal as in a photograph; passage of a path or stair cut through the body (3.2 m wide, 2.6 m high) |
| shutoko7-arakawa | 首都高速7号小松川線 荒川渡河部 | 8140, -1930 | 224 | 2247 | 37.9 | cable-stayed | deck / piers | scan, assumed | tower section 1.8 x 1.6 m |
| kuramae-dori-nakagawa | 江東新橋 | 6205, -2406 | 181 | 1383 | 16.6 | arch | deck / piers | scan, assumed |  |
| nakagawa-foot | ふれあい橋 | 6704, -2169 | 40 | 600 | 16 | arch footbridge | deck / piers | scan, assumed |  |
| heisei | 平成橋 | 7184, -401 | 99 | 1083 | 20.4 | arch | deck / piers | scan, assumed | passage of a path or stair cut through the body (3.2 m wide, 2.6 m high) |
| tatsumi-shin | 辰巳新橋 | 9902, -5012 | 102 | 1256 | 27.1 | arch | deck / piers | scan, assumed |  |
| shinnakagawa | 明和橋 | 10778, -703 | 115 | 1307 | 25.6 | trussed arch | deck / piers | scan, assumed |  |
| osugi | 大杉橋 | 10549, -2950 | 134 | 1574 | 32 | cable-stayed | deck / piers | scan, assumed |  |
| ichikawa-1 | 市川橋 (1) | 11896, -5905 | 344 | 1948 | 16.3 | trusses | deck / piers | scan, assumed |  |
| ichikawa-2 | 市川橋 (2) | 11903, -5925 | 205 | 1447 | 16.4 | trusses | deck / piers | scan, assumed |  |
| kasai-station | 葛西駅広場連絡橋 | 9601, 1973 | 58 | 732 | 16.2 | arch footbridge | deck / piers | scan, assumed, photo | hall at the station: posts and parapets; passage of a path or stair cut through the body (3.2 m wide, 2.6 m high) |
| shin-hinode | 新日の出橋 | -790, 3897 | 114 | 1242 | 23.2 | arch | deck / piers | scan, assumed |  |
| takahama | 高浜橋 | -1874, 4961 | 47 | 727 | 21.5 | truss | deck / piers | scan, assumed |  |
| yatsuyama | 八ツ山橋 (京急線) | -2566, 6255 | 33 | 600 | 17.2 | through truss | deck / – | scan |  |
| suzukake | 鈴懸歩道橋 | -3430, 6626 | 20 | 600 | 9 | arch footbridge | deck / – | scan |  |
| takeshiba | 竹芝デッキ | -718, 2793 | 123 | 1262 | 22 | covered pedestrian deck (LOD3) | deck / piers | scan, assumed |  |
| hamamae | 浜前橋・水門 | 478, 2500 | 50 | 618 | 14.8 | bridge with water gate | deck / – | scan |  |
| haneda-sky-arch | 羽田スカイアーチ | 1400, 13964 | 210 | 2397 | 48.2 | cable-stayed | deck / piers | scan, assumed |  |
| tama-skybridge | 多摩川スカイブリッジ (都側) | -253, 15242 | 117 | 935 | 13.3 | girder | deck / piers | assumed |  |
| shinjuku-arch | タカシマヤ タイムズスクエア 本館・南館の連絡橋 | -5867, -582 | 32 | 600 | 69.6 | arch footbridge | deck / piers | scan, assumed |  |
| shinjuku-truss | 新宿駅南 歩道橋 (箱トラス) | -6080, -849 | 44 | 600 | 53.5 | truss footbridge | deck / piers | scan, assumed | passage of a path or stair cut through the body (3.2 m wide, 2.6 m high) |
| shinsen-mast | 渋谷入口の歩道橋 (主塔つき) | -6544, 2849 | 70 | 786 | 50.2 | footbridge with mast | deck / piers | scan, assumed |  |
| suido | 春日橋 | -13275, -1982 | 12 | 600 | 42.1 | small bridge with balusters (LOD3) | deck / – | assumed |  |
| minami-osawa | 南大沢大橋 | -34980, 7306 | 165 | 1601 | 136.1 | arch | deck / piers | scan, assumed |  |
| minami-osawa-rondo | 南大沢輪舞歩道橋 | -35192, 7669 | 67 | 691 | 136.8 | ring-shaped footbridge | deck / piers | scan, assumed | passage of a path or stair cut through the body (3.2 m wide, 2.6 m high) |
| panda | パンダ橋 | 852, -3525 | 91 | 1212 | 31.7 | pedestrian deck bridge | deck / piers | scan, assumed | passage of a path or stair cut through the body (3.2 m wide, 2.6 m high) |
| ryodaishi | 両大師橋 | 1087, -3864 | 157 | 1281 | 17.1 | girder | deck / piers | scan, assumed |  |
| kohoku | 江北橋 | -584, -9123 | 51 | 626 | 23.8 | arch | – / – | scan | section of the ribs, spacing of the hangers (5.5 m) and struts (9 m) |
| odai | 小台橋 | -415, -8098 | 65 | 855 | 24.2 | arch | – / – | scan | section of the ribs, spacing of the hangers (5.5 m) and struts (9 m) |
| otake | 尾竹橋 | 1853, -7967 | 44 | 619 | 22 | arch | – / – | scan | section of the ribs, spacing of the hangers (5.5 m) and struts (9 m) |
| senju | 千住大橋 | 2744, -6462 | 52 | 637 | 18.7 | arch | – / – | photo | lower chord of the braced rib (2.4 m below the crown, springing from the deck), web, hangers, sections |
| suijin | 水神大橋 | 4251, -6075 | 58 | 747 | 24.1 | arch | – / – | scan | section of the ribs, spacing of the hangers (5.5 m) and struts (9 m) |
| nanpei | 南平大橋 | -978, -13420 | 40 | 600 | 17.9 | arch | – / – | scan | feet of the arch extended by the fitted curve (18 / 6 m); section of the ribs, spacing of the hangers (5.5 m) and struts (9 m) |
| shingashi | 新河岸橋 | -6966, -11604 | 40 | 600 | 21 | arch | – / – | scan | second half mirrored at the crown (only one half scanned); section of the ribs, spacing of the hangers (5.5 m) and struts (9 m) |
| nagago-sakura | 長後さくら橋 | -7081, -11800 | 31 | 600 | 16.8 | arch | – / – | scan | feet of the arch extended by the fitted curve (7 / 13 m); section of the ribs, spacing of the hangers (5.5 m) and struts (9 m) |
| sawato | 沢戸橋 | -50648, -4862 | 31 | 600 | 199.1 | arch | – / – | scan | section of the ribs, spacing of the hangers (5.5 m) and struts (9 m) |
| nishi-fukagawa | 西深川橋 | 3050, -296 | 30 | 600 | 12.7 | truss | – / – | scan | web pattern (Warren, panel about 1.05 x height), sections of the members |
| oei | 大栄橋 | 3963, 536 | 21 | 600 | 8.2 | truss | – / – | assumed | web pattern (Warren, panel about 1.05 x height), sections of the members |
| higashitomi | 東富橋 | 3044, 1323 | 25 | 600 | 9.8 | truss | – / – | scan | web pattern (Warren, panel about 1.05 x height), sections of the members |
| minamino | みなみ野大橋 | -39390, 5352 | 40 | 600 | 139.4 | arch | – / – | scan | section of the ribs, spacing of the hangers (5.5 m) and struts (9 m) |
| maruko | 丸子橋 | -8896, 10637 | 115 | 1160 | 33 | arch | – / – | photo | feet of the arch extended by the fitted curve (8 / 4 m); section of the ribs, spacing of the hangers (5.5 m) and struts (9 m); second arch copied from the measured one (published: two equal arches), posts every 11.5 m as in a photograph |
| heisei-shingashi | 平成橋 | -7295, -12111 | 29 | 600 | 14.7 | arch | – / – | scan | section of the ribs, spacing of the hangers (5.5 m) and struts (9 m) |
| nakanohashi | 中の橋 | -4772, -11863 | 32 | 600 | 15.8 | arch | – / – | scan | feet of the arch extended by the fitted curve (8 / 6 m); section of the ribs, spacing of the hangers (5.5 m) and struts (9 m) |
| tomoda | 友田水管橋 | -42927, -10112 | 66 | 805 | 163.2 | arch | – / – | scan | section of the ribs, spacing of the hangers (5.5 m) and struts (9 m) |
| tennozu | 天王洲ふれあい橋 | -1778, 6402 | 43 | 600 | 12.8 | truss | – / – | scan | web pattern (Warren, panel about 1.05 x height), sections of the members |
| toshima | 豊島橋 | -1146, -9058 | 57 | 815 | 26.4 | arch | – / – | scan | feet of the arch extended by the fitted curve (4 / 28 m); section of the ribs, spacing of the hangers (5.5 m) and struts (9 m) |
| shinkin-nakagawa | 新金貨物線 中川橋梁 | 9524, -5674 | 34 | 600 | 14.4 | truss | – / – | assumed | web pattern (Warren, panel about 1.05 x height), sections of the members |
| minamitaka | 南高橋 | 1295, 915 | 38 | 600 | 15 | truss | – / – | photo | web pattern (Warren, panel about 1.05 x height), sections of the members; 10 panels, member sizes, portals with pinnacles as in a photograph |
| funado | 舟渡大橋 | -8523, -12227 | 28 | 600 | 24 | truss | – / – | assumed | web pattern (Warren, panel about 1.05 x height), sections of the members |
| fuchu-yotsuya | 府中四谷橋 | -29612, 2404 | 218 | 2824 | 126.6 | cable-stayed | – / – | scan | stay diameter 0.24 m |
| koremasa | 是政橋 | -25276, 2981 | 119 | 1903 | 103.8 | cable-stayed | – / – | assumed | height and size of the two cross beams (40 m, 2.6 m); stay diameter 0.2 m |
| goshiki-zakura | 五色桜大橋 | -638, -9322 | 90 | 1300 | 52.8 | arch | – / – | photo | feet on the lower deck at y 20.7 (12 m below the upper deck); inclined hangers, struts every 9 m |
| katsushika-harp | かつしかハープ橋 | 6866, -4562 | 203 | 2771 | 92.6 | cable-stayed | – / – | photo | 17 + 7 stays per side (48 in all, general knowledge) in harp form, not visible in the scan |
| uminomori | 海の森大橋 | 3486, 8992 | 104 | 1298 | 40.4 | arch | – / – | scan | rest of the arch = fitted parabola, symmetric; hangers, struts |
| tokyo-gate | 東京ゲートブリッジ | 5389, 7846 | 410 | 4551 | 86.6 | truss | deck / piers | assumed, photo | main bridge 160+440+160 m, truss top 87.8 m, clearance 54.6 m (published figures, from memory); all other dimensions of the truss: estimated from memory, replace when a better source exists; form of the trusses read from a photograph (panel count, chords, posts, diagonals); truss distance 24.4 m, member sizes, depth of the box girder, pier shafts |
| nijubashi-ishibashi | 皇居正門石橋（二重橋） | -1123, 136 | 29 | 600 | 14.9 | stone double arch | deck / piers | general knowledge | arches 14.9 m wide with 4.5 m rise, balustrade, lamps, colour |
| nijubashi-tekkyo | 皇居正門鉄橋（二重橋） | -1222, 109 | 20 | 600 | 18.6 | steel arch | deck / piers | general knowledge | two-hinged steel arch of 25.5 m, 4 ribs, railing, colour |
| tohoku-main | 京浜東北線 荒川橋梁 | -4475, -12242 | 187 | 1212 | 20.8 | steel through truss | – / – | scan | depth and width of the members, cross beams, portals; ribs centred on the deck lines of the game; spans outside the scan (beyond the prefecture border or under other bridges): the last measured span repeated to the far bank |
| tohoku-b | 東北本線（宇都宮線・高崎線） 荒川橋梁 | -4495, -12244 | 188 | 1311 | 23 | steel through truss | – / – | scan | depth and width of the members, cross beams, portals; ribs centred on the deck lines of the game; spans outside the scan (beyond the prefecture border or under other bridges): the last measured span repeated to the far bank |
| tohoku-freight | 東北貨物線（湘南新宿ライン） 荒川橋梁 | -4514, -12246 | 188 | 1315 | 23 | steel through truss | – / – | scan | depth and width of the members, cross beams, portals; ribs centred on the deck lines of the game; spans outside the scan (beyond the prefecture border or under other bridges): the last measured span repeated to the far bank |
| keihin-tohoku-shingashi | 東北本線・京浜東北線 新河岸川橋梁 | -4534, -11827 | 44 | 600 | 19.9 | steel through truss | – / – | scan | depth and width of the members, cross beams, portals; ribs centred on the deck lines of the game |
| ukima | 浮間橋 | -5538, -11749 | 52 | 600 | 16.5 | steel through truss | – / – | scan | depth and width of the members, cross beams, portals; ribs centred on the deck lines of the game |
| keikyu-rokugo | 京急本線 六郷川橋梁 | -5587, 15889 | 280 | 1505 | 18.2 | steel through truss | – / – | scan | depth and width of the members, cross beams, portals; ribs centred on the deck lines of the game |
| tokaido-rokugo | 東海道本線・京浜東北線 六郷川橋梁 | -5785, 16009 | 96 | 801 | 16.2 | steel through truss | – / – | scan | depth and width of the members, cross beams, portals; ribs centred on the deck lines of the game; spans outside the scan (beyond the prefecture border or under other bridges): the last measured span repeated to the far bank |
| joban-sumida | 常磐線 隅田川橋梁 | 3091, -6382 | 67 | 814 | 22.8 | steel through truss | – / – | scan | depth and width of the members, cross beams, portals; ribs centred on the deck lines of the game |
| tx-sumida | つくばエクスプレス 隅田川橋梁 | 3106, -6378 | 65 | 793 | 22.7 | steel through truss | – / – | scan | depth and width of the members, cross beams, portals; ribs centred on the deck lines of the game |
| hibiya-sumida | 日比谷線 隅田川橋梁 | 3125, -6374 | 67 | 623 | 15.2 | steel through truss | – / – | scan | depth and width of the members, cross beams, portals; ribs centred on the deck lines of the game |
| chiyoda-arakawa | 千代田線・常磐緩行線 荒川橋梁 | 3774, -8419 | 230 | 1184 | 16.5 | steel through truss | – / – | scan | depth and width of the members, cross beams, portals; ribs centred on the deck lines of the game |
| joban-arakawa | 常磐線 荒川橋梁 | 3785, -8411 | 231 | 1351 | 19.6 | steel through truss | – / – | scan | depth and width of the members, cross beams, portals; ribs centred on the deck lines of the game |
| tx-arakawa | つくばエクスプレス 荒川橋梁 | 3798, -8403 | 229 | 1640 | 26.5 | steel through truss | – / – | scan | depth and width of the members, cross beams, portals; ribs centred on the deck lines of the game |
| tobu-arakawa-1 | 東武伊勢崎線 荒川橋梁（曲弦） | 3909, -8321 | 225 | 1398 | 20.9 | steel through truss | – / – | scan | depth and width of the members, cross beams, portals; ribs centred on the deck lines of the game |
| tobu-arakawa-2 | 東武伊勢崎線 荒川橋梁（平行弦） | 3922, -8311 | 225 | 1297 | 18.3 | steel through truss | – / – | scan | depth and width of the members, cross beams, portals; ribs centred on the deck lines of the game |
| keisei-arakawa | 京成本線 荒川橋梁 | 4712, -7190 | 99 | 892 | 18.9 | steel through truss | – / – | scan | depth and width of the members, cross beams, portals; ribs centred on the deck lines of the game |
| oshiage-arakawa | 京成押上線 荒川橋梁 | 5839, -5355 | 236 | 1333 | 17.9 | steel through truss | – / – | scan | depth and width of the members, cross beams, portals; ribs centred on the deck lines of the game |
| sobu-arakawa-w | 総武線 荒川放水路橋梁（西側） | 7500, -3381 | 259 | 1449 | 17.9 | steel through truss | – / – | scan | depth and width of the members, cross beams, portals; ribs centred on the deck lines of the game |
| sobu-arakawa | 総武線 荒川放水路橋梁（東側・中川） | 7744, -3585 | 84 | 758 | 17.9 | steel through truss | – / – | scan | depth and width of the members, cross beams, portals; ribs centred on the deck lines of the game |
| shinjuku-arakawa | 都営新宿線 荒川・中川橋梁 | 7865, -654 | 239 | 1387 | 21 | steel through truss | – / – | scan | depth and width of the members, cross beams, portals; ribs centred on the deck lines of the game |
| sobu-nakagawa | 総武緩行線 中川橋梁 | 9785, -5258 | 28 | 600 | 13.8 | steel through truss | – / – | scan | depth and width of the members, cross beams, portals; ribs centred on the deck lines of the game |
| keiyo-kyuedogawa | 京葉線 旧江戸川橋梁 | 9698, 4592 | 253 | 1700 | 25.3 | steel through truss | – / – | scan | depth and width of the members, cross beams, portals; ribs centred on the deck lines of the game; spans outside the scan (beyond the prefecture border or under other bridges): the last measured span repeated to the far bank |
| joban-edogawa-1 | 常磐線 江戸川橋梁（快速側） | 10193, -9768 | 127 | 969 | 20.4 | steel through truss | – / – | scan | depth and width of the members, cross beams, portals; ribs centred on the deck lines of the game; spans outside the scan (beyond the prefecture border or under other bridges): the last measured span repeated to the far bank |
| joban-edogawa-2 | 常磐線 江戸川橋梁（緩行側） | 10191, -9750 | 127 | 966 | 20.4 | steel through truss | – / – | scan | depth and width of the members, cross beams, portals; ribs centred on the deck lines of the game; spans outside the scan (beyond the prefecture border or under other bridges): the last measured span repeated to the far bank |
| keisei-edogawa | 京成本線 江戸川橋梁 | 11976, -6194 | 220 | 1419 | 22 | steel through truss | – / – | scan | depth and width of the members, cross beams, portals; ribs centred on the deck lines of the game; spans outside the scan (beyond the prefecture border or under other bridges): the last measured span repeated to the far bank |
| sobu-edogawa | 総武線 江戸川橋梁 | 11839, -5756 | 223 | 1361 | 19.5 | steel through truss | – / – | scan | depth and width of the members, cross beams, portals; ribs centred on the deck lines of the game; spans outside the scan (beyond the prefecture border or under other bridges): the last measured span repeated to the far bank |
| hokuso-edogawa | 北総線 江戸川橋梁 | 10766, -8085 | 155 | 1145 | 24.7 | steel through truss | – / – | scan | depth and width of the members, cross beams, portals; ribs centred on the deck lines of the game; spans outside the scan (beyond the prefecture border or under other bridges): the last measured span repeated to the far bank |
| sagamihara-tama | 京王相模原線 多摩川橋梁 | -21014, 4571 | 83 | 677 | 46.3 | steel through truss | – / – | scan | depth and width of the members, cross beams, portals; ribs centred on the deck lines of the game; spans outside the scan (beyond the prefecture border or under other bridges): the last measured span repeated to the far bank |
| katsushika | 葛飾橋 | 11077, -10665 | 206 | 1185 | 19.8 | steel through truss | – / – | scan | depth and width of the members, cross beams, portals; ribs centred on the deck lines of the game; spans outside the scan (beyond the prefecture border or under other bridges): the last measured span repeated to the far bank |
| kinegawa | 木根川橋 | 5958, -5205 | 220 | 1332 | 19 | steel through truss | – / – | scan | depth and width of the members, cross beams, portals; ribs centred on the deck lines of the game |
| kamihirai | 上平井橋 | 6875, -4730 | 66 | 655 | 14.5 | steel through truss | – / – | scan | depth and width of the members, cross beams, portals; ribs centred on the deck lines of the game |
| hon-okudo | 本奥戸橋 | 7786, -6217 | 71 | 639 | 12.7 | steel through truss | – / – | scan | depth and width of the members, cross beams, portals; ribs centred on the deck lines of the game |
| itsukaichi-tama | 五日市線 多摩川橋梁 | -39766, -5141 | 69 | 632 | 123.1 | steel through truss | – / – | scan | depth and width of the members, cross beams, portals; ribs centred on the deck lines of the game |
| hinkaku-tama | 品鶴線（横須賀線・湘南新宿ライン） 多摩川橋梁 | -8847, 11167 | 194 | 1259 | 21.4 | steel through truss | – / – | scan | depth and width of the members, cross beams, portals; ribs centred on the deck lines of the game; spans outside the scan (beyond the prefecture border or under other bridges): the last measured span repeated to the far bank |
| onagi-rail | 越中島支線 小名木川橋梁 | 5176, -452 | 26 | 600 | 14.3 | steel through truss | – / – | assumed | depth and width of the members, cross beams, portals; ribs centred on the deck lines of the game |
| hino | 日野橋（仮橋） | -32186, -111 | 59 | 600 | 80.1 | steel through truss | – / – | scan | depth and width of the members, cross beams, portals; ribs centred on the deck lines of the game |
| tozai-arakawa | 東京メトロ東西線 荒川中川橋梁 | 7267, 1731 | 620 | 2580 | 21.8 | steel through truss | – / – | scan | depth and width of the members, cross beams, portals; ribs centred on the deck lines of the game |
| keiyo | 京葉線 夢の島橋梁 | 4969, 3826 | 137 | 1041 | 35.4 | steel through truss | – / – | scan | depth and width of the members, cross beams, portals; ribs centred on the deck lines of the game |
| keisei-sumida | 京成本線 隅田川橋梁 | 1990, -6993 | 63 | 673 | 17.1 | steel through truss | – / – | scan | depth and width of the members, cross beams, portals; ribs centred on the deck lines of the game; spans outside the scan (beyond the prefecture border or under other bridges): the last measured span repeated to the far bank |
| katsushika-ohashi | 葛飾大橋 | 10978, -10603 | 226 | 1240 | 19.4 | steel through truss | – / – | photo | height of the truss (about 1 m); depth and width of the members, cross beams, portals; ribs centred on the deck lines of the game |
| oi-shinkansen | 東海道新幹線 大井車両基地への橋（京浜運河） | -1220, 6976 | 81 | 730 | 18.6 | steel through truss | – / – | photo | height of the truss (about 1 m); depth and width of the members, cross beams, portals; ribs centred on the deck lines of the game |
| oi-kamotsu | 東海道貨物線の橋（京浜運河、休止中） | -1208, 6976 | 82 | 930 | 18.3 | steel through truss | – / piers | assumed, photo | height of the truss (about 1 m); height of the tracks (that of the bridge beside it), floor, piers; depth and width of the members, cross beams, portals; ribs centred on the deck lines of the game |
| keisei-ayase | 京成本線 綾瀬川橋梁 | 4965, -7297 | 18 | 600 | 13.1 | steel through truss | – / – | photo | height of the truss (about 1 m); depth and width of the members, cross beams, portals; ribs centred on the deck lines of the game |
| shin-ogi | 新扇橋 | 3990, -363 | 30 | 600 | 12.8 | steel tied arch | – / – | scan | hangers, depth of the ribs |
| shingashi-ohashi | 新河岸大橋 | -6382, -11220 | 53 | 725 | 22.8 | steel Nielsen arch | – / – | scan | number of the hangers, depth of the ribs |
| shintoyo | 新豊橋 | -1738, -9531 | 54 | 600 | 15.1 | steel rigid-frame arch | – / – | scan | depth of the ribs |
| yotsugi | 四ツ木橋 | 5603, -5625 | 48 | 600 | 20.2 | steel tied arch | – / – | scan | depth of the tie girders |
| higashi-yotsugi-hinan | 東四つ木避難橋 | 6373, -5159 | 36 | 600 | 17.7 | steel tied arch | – / – | scan | part of the hangers |
| horikiri-hinan | 堀切避難橋 | 5449, -6280 | 35 | 600 | 15.9 | steel tied arch | – / – | scan | hangers |
| shibahara | 芝原橋 | -9749, -12416 | 29 | 600 | 14.5 | steel basket-handle arch | – / – | scan | hangers every 2.8 m |
| isle | アイル橋 | -1601, 7001 | 52 | 790 | 26.2 | steel basket-handle arch | – / – | scan | hangers every 5.5 m |
| shinagawa-futo | 品川埠頭橋 | -1323, 6590 | 45 | 600 | 18.5 | steel tied arches (two bridges) | – / – | scan | inner struts and hangers |
| mannen | 萬年橋 | 2496, -255 | 30 | 600 | 14.1 | steel braced-rib tied arch (1930) | – / – | scan | web members, tie girders |
| matsuzumi | 松住町架道橋 | 174, -1942 | 38 | 600 | 26.8 | steel braced-rib tied arch (railway, 1932) | – / – | scan | web members |
| tozai-kyuedogawa | 東京メトロ東西線 旧江戸川橋梁 | 10846, 1927 | 71 | 917 | 28.8 | steel tied arch (railway) | – / – | scan | the half beyond the prefecture border is the mirror image; struts |
| takasago | 高砂橋 | 8623, -7499 | 97 | 1563 | 46.3 | cable-stayed bridge (2003) | – / – | scan | the other stays |
| kiba | 木場公園大橋 | 3774, 560 | 84 | 1612 | 60 | cable-stayed footbridge | – / – | scan | the stays (not in the scan): fan from both tower heads to the edges of the deck |
| daishi | 大師橋 | -2335, 15335 | 268 | 3099 | 62 | cable-stayed bridges (two, 1997 and 2006) | – / – | scan | the bridge of the up line is the mirror image; the other stays and the spans behind the towers |
| okutama-ohashi | 奥多摩大橋 | -54595, -14522 | 134 | 2378 | 309.5 | cable-stayed bridge | – / – | assumed | height and shape of the tower, stays, colour (no scan there) |
| mito | 三頭橋 | -69587, -10172 | 71 | 976 | 557.1 | steel Nielsen arch | – / – | assumed | height of the arch (1/6 of the span), hangers, colour (no scan there) |
| wangan-arakawa | 荒川湾岸橋 | 7116, 3780 | 426 | 2835 | 28.2 | steel Gerber deck truss (1978) | – / piers | assumed | position along the bridge from the river banks (+-8 m); colour; members of the hung span |
| kenou-tama | 圏央道多摩川橋 | -43018, -10382 | 185 | 2012 | 169.1 | steel double-deck truss, 4 spans, curved | – / piers | assumed, scan | panels, members, piers; the two map lines lie 4 m beside each other, the real decks above each other: the truss is 14.8 m wide so that both fit |
| kamehisa | 亀久橋 | 3239, 598 | 23 | 600 | 9.4 | steel through truss (1929) | – / – | scan | number of the panels |
| fukuju | 福寿橋 | 3940, 332 | 20 | 600 | 8.2 | steel through truss (1929) | – / – | scan | portal |
| sakigawa | 崎川橋 | 3875, 568 | 20 | 600 | 8.9 | steel through truss (1929) | – / – | assumed | colour |
| okutama-bashi | 奥多摩橋 | -49950, -13243 | 91 | 1106 | 224.4 | steel deck arch, braced rib, with three bowstring deck trusses (1939) | – / – | assumed | rise 21 m, panels, colour (no scan there) |
| chofu | 調布橋 | -45499, -11398 | 62 | 643 | 167.7 | steel deck arch, solid ribs | – / – | assumed | number and depth of the ribs, spandrel columns, colour (no scan there) |
| ikusabata | 軍畑大橋 | -50635, -13763 | 69 | 1012 | 223.2 | steel half-through Lohse arch | – / – | assumed | hangers, struts, depth of the ribs, colour (no scan there) |
| mannen-ome | 万年橋（青梅） | -46883, -11522 | 53 | 600 | 173.8 | concrete deck arch (up line) and steel deck truss (down line) | – / – | assumed | ribs, columns, depth and panels of the truss, colour (no scan there) |
| korakuen | 後楽橋 | -1379, -2370 | 17 | 600 | 4.6 | steel deck arch (1927) | – / – | photo | number, depth and rise of the ribs |
| izumi | 和泉橋 | 758, -1740 | 30 | 600 | 4.9 | steel deck arch, 2 hinges (1930) | – / – | assumed | number, depth and rise of the ribs, colour |
| teleport-mast | テレポートブリッジ | 1098, 5911 | 115 | 2353 | 94 | cable-stayed footbridge with one leaning mast (1996) | – / piers | assumed, scan | number and anchor points of the stays; supports of the deck; colour a little lighter than in the scan (it shows the shaded side) |
| ayumi | 鮎美橋 | -46156, -11497 | 49 | 973 | 185.5 | cable-stayed footbridge | – / – | scan | legs of the tower below 152 m |
| toyomi | 豊海橋 | 1767, 415 | 28 | 600 | 11.5 | Vierendeel bridge (steel, 1927) | – / – | scan | radius of the corners of the openings |
| tsubasa | つばさ橋 | 7977, 3004 | 46 | 674 | 20.2 | steel tied arch footbridge | – / – | scan | hangers every 5.1 m; tie girders |
| twin-bow | 二連アーチの歩道橋（東大和市） | -29698, -8880 | 26 | 600 | 108.8 | steel bowstring truss footbridge, 2 spans | – / – | scan | number of the panels; no name in the map |
| yaen | 野猿街道のアーチ橋 | -39103, 2776 | 19 | 600 | 122.1 | steel tied arch | – / – | scan | tie girders; name of the street instead of the bridge |
| kamata | 環八通りのアーチ橋（JR線の上、蒲田） | -4744, 13515 | 33 | 600 | 19.9 | steel tied arch | – / – | scan | depth of the ribs; name of the street instead of the bridge |
| hijirigaoka | 聖ヶ丘橋 | -27829, 5364 | 40 | 600 | 115.4 | steel tied arches, 2 spans | – / – | scan | hangers, tie girders |
| shiohama-foot | 塩浜のアーチの歩道橋 | 3943, 2194 | 25 | 600 | 17.7 | steel tied arch footbridge | – / – | scan | hangers every 3.6 m; no name in the map |
| tama-ohashi | 多摩大橋 | -35596, -1434 | 81 | 1107 | 113.1 | steel arch with one plate rib that splits into two legs | – / – | scan | hangers; depth of the plate 1.5 m |
| shirotae | 白妙橋 | 3212, 1877 | 22 | 600 | 10.8 | steel tied arch | – / – | scan | hangers every 3.75 m; tie girders |
| yamaneiri | 山根入歩道橋 | -31200, 5516 | 20 | 600 | 108.8 | steel arch footbridge with one rib in the middle | – / – | scan | hangers every 3 m; depth of the rib |
| yuminohashi | 弓の橋 | -27615, 6189 | 38 | 600 | 138.2 | steel half-through basket-handle arch footbridge | – / – | scan | hangers; struts on the side without points; feet below the deck |
| akatsuki | 暁橋 | 4215, 2432 | 36 | 600 | 16.2 | steel arch with one rib between the carriageways | – / – | scan | the other half is the mirror image; hangers in pairs every 5 m; depth of the rib |
| midori-koto | 緑橋（江東区） | 2308, 454 | 18 | 600 | 6.9 | steel pony truss | – / – | scan | number of the panels; members |
| komatsu | 小松橋 | 4219, -377 | 37 | 600 | 11.9 | steel through truss with curved upper chord | – / piers | assumed, scan | web members; members and feet of the pipe truss |
| urbangate | アーバンゲートブリッジ | 2174, 2921 | 22 | 600 | 16.9 | double-leaf drawbridge (footbridge) | – / – | scan | the bridge is shown closed, as one walks over it; ropes |
| tamako-cycle | 多摩湖自転車歩行者道の橋（村山下貯水池の下） | -31833, -8628 | 97 | 856 | 140.4 | steel arches over a curved deck, 7 spans | – / – | scan | the last two arches (trees, no scan) from the equal spans; hangers; the ribs are centred on the line of the map, which lies 2.7 m beside the scan |
| chitose | 千登世橋 | -4855, -4188 | 23 | 600 | 30.5 | steel deck arch, 2 hinges, solid ribs (1932) | – / – | assumed | rise 3.4 m, number and depth of the ribs, posts, colour |
| yotsuya | 四谷見附橋 | -3313, -499 | 35 | 600 | 31.2 | steel strutted frame in the form of an arch (1991) | – / – | assumed | rise, number and depth of the ribs, posts, colour |
| nagaike | 長池見附橋 | -33914, 7707 | 27 | 600 | 142.6 | steel deck arch of 1913 (the old 四谷見附橋, moved here in 1993) | – / – | assumed | span 31 m, rise 4 m, number and depth of the ribs, posts, colour |
| otonashi | 音無橋 | -2825, -7895 | 36 | 600 | 14.2 | concrete arch, 3 spans (1930) | – / – | assumed | clear spans 12.8 + 20.7 + 12.8 m, line of the arches, closed side walls, colour |
| kamakura | 鎌倉橋 | -35, -851 | 21 | 600 | 4.9 | concrete arch, filled (1929) | – / – | assumed | span 27 m, rise, side walls, colour |
| edobashi | 江戸橋 | 892, -342 | 41 | 600 | 5.1 | steel deck arches, 2 spans (1927) | – / – | assumed | rise, number and depth of the ribs, posts, colour |
| minato | 湊橋 | 1480, 223 | 35 | 600 | 4 | concrete arch, 3 spans, filled (1928) | – / – | assumed | width 18 m, spans, line of the arches, colour |
| asakusabashi | 浅草橋 | 1659, -1627 | 32 | 600 | 4.8 | steel deck arch (1930) | – / – | assumed | span 33 m, rise, number and depth of the ribs, posts, colour |
| makura | 枕橋 | 3175, -3337 | 18 | 600 | 3.6 | concrete arch, filled (1928) | – / – | assumed | span 22 m, rise, side walls, width, colour |
| hachiman | 八幡橋（旧弾正橋） | 3035, 1034 | 9 | 600 | 3.3 | iron bowstring bridge (1878) | – / – | known | height 1.9 m above the walkway, distance of the ribs, posts |
| suido-tama | 多摩水道橋 | -17944, 6216 | 96 | 1127 | 49.9 | steel Lohse arches over the main span (two bridges, 1995 and 2001) | – / – | photo | depth of ribs and girders; hangers at the struts and between them |
| miyama | 深山橋 | -69481, -10394 | 56 | 626 | 543.7 | steel tied arch over the main span (1957) | – / – | photo | depth of ribs and girders |
| minetani | 峰谷橋 | -67984, -10859 | 61 | 737 | 546.4 | steel braced-rib arch (1957) | – / – | photo | web members, hangers, girders; portals |
| mugiyama | 麦山橋 | -68691, -10875 | 35 | 600 | 542.5 | steel braced-rib arch (1957) | – / – | photo | web members, hangers, girders |
| kamosawa | 鴨沢橋 | -70642, -11071 | 27 | 600 | 541.4 | steel tied arch (1957) | – / – | photo | hangers, depth of ribs and girders |
| masakado | 将門大橋 | -57349, -14458 | 60 | 801 | 313.7 | steel Lohse arch | – / – | photo | height 15.5 m above the deck (shadow, 15 %); hangers at the struts and between them, depth of ribs and girders |
| hinohara-arch | 上野原あきる野線のアーチ橋（檜原村） | -55940, -3608 | 58 | 771 | 318 | steel Lohse arch, skewed | – / – | photo | height 16.3 m above the deck (1/6.5 of the span); hangers at the struts, depth of ribs and girders; name of the bridge not known |
| sasakubo | 笹久保大橋 | -60072, -5618 | 56 | 734 | 426.9 | steel tied arch | – / – | photo | arch (from above it could also be a truss), height 13.4 m above the deck from the shift of the ribs in the photo; hangers, depth of ribs and girders |
| minamikomiya | 南小宮橋 | -42064, -6085 | 31 | 600 | 142.6 | steel Langer bridge with a straight upper chord | – / – | photo | height 6.8 m above the deck; depth of the members |
| hirataka | 平高橋 | -41189, -5906 | 40 | 600 | 136.4 | steel Langer bridge, skewed | – / – | photo | height 10.2 m above the deck (from the shadow of the portals); hangers at the nodes, depth of the members |
| ayumi-akigawa | あゆみ橋 | -48894, -5119 | 42 | 600 | 177.2 | steel basket-handle arch footbridge | – / – | photo | hangers at the struts, depth of ribs and girder |
| shinkiba-foot | 新木場のアーチの歩道橋 | 5240, 3423 | 23 | 600 | 20 | steel basket-handle arch footbridge | – / – | photo | hangers, depth of ribs and girders |
| keiyo-arakawa | 京葉線 荒川橋梁 | 7112, 3838 | 76 | 895 | 43.2 | steel arch-stiffened girder (railway) | – / – | photo | hangers, depth of ribs and girders |
| sakitama | 幸魂大橋 | -12383, -14610 | 193 | 3193 | 96.9 | cable-stayed bridge with two single towers (1992) | – / – | photo | section of the towers, upper ends of the stays |
