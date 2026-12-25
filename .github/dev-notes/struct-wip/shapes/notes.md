# Shapes of structures: landmark bridges, piers and spans, stairs, lifts, names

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

`index.json` of the shapes carries `lines: "final"` or `"preliminary"`: with which level lines the heights were tied.

## 2. Reader

```js
import './structshapes.js';                    // or <script>, importScripts(...), or inline the text in a worker
const TW = globalThis.TWShapes;

// ---- landmarks: shown far beyond the loaded cells
const L = TW.landmarks({ base: 'data/struct/landmarks/', query: '?v=123', max: 12 });
await L.ready;
for (const { item, dist } of L.near(px, pz)) { // sorted by distance to the edge; item.show = distance from which the bridge matters
  const it = await L.load(item.key);           // null = nothing known; result is shared and cached (max)
  for (const p of it.parts) {                  // role top | deck | pier | superstructure | roof | cable
    // p.position Float32Array: x, z relative to it.x, it.z; y = T.P.   p.index Uint16Array   p.color '#rrggbb'   p.material
  }
}

// ---- shapes of a map tile
const S = TW.create({ base: 'data/struct/shapes/', query: '?v=123', max: 9 });
await S.ready;
const T = await S.tile(tx, ty);                // z14 tile numbers; null = nothing known
const items = T.inBox(x0, z0, x1, z1);         // what belongs to a cell: {bents, stairs, lifts, names, meshes}
const B = TW.builder(T, items, { x: cx, z: cz }); // positions relative to (cx, cz)
while (!B.step(3)) await nextFrame();          // at most about 3 ms a call
const m = B.result();                          // {position Float32Array, normal Int8Array (normalised), color Uint8Array (sRGB), index, groups: [{material, start, count}]}
```

Single records: `T.deck(i)`, `T.bent(i)`, `T.next(i)`, `T.stair(i)`, `T.lift(i)`, `T.name(i)`, `T.meshes[i]`; `T.count` = numbers of all.
Questions about a place: `T.deckAt(x, z, y)` → `{depth, slab, steel, color, rail, parLeft, parRight, name}` of the span there;
`T.owner(x, z, y)` → key of the landmark file (or `#id` of a survey model in this tile) that draws the deck there, or `null`;
`T.floors(x, z)` → heights of such decks. Single bodies: `TW.mesh.bent / span / slab / stair / lift (mesh, record, …)` with `new TW.Mesh(x, z)`.
Colours are sRGB bytes: convert them (or mark the attribute) like any texture colour. Normals are per face (flat shading).

## 3. Records

**deck** `{cls: rail | road | motorway | foot | monorail, name, slab, steel, rail, roof, color, first, count}` — bents `first … first + count − 1` in a row.
`slab` = thickness of the plate at the edge, `rail` = railing height of a footbridge from the scan (0 = not seen), `color` = paint of steel parts (assumed).

**bent** (a support, or only the end of a span): `x, z` = middle of the deck, `y` = height of the level line there, `dx, dz` = direction, offsets `o`
count to the RIGHT of it; `width` of the deck; `kind` column | portal | frame | wall | arch | abutment | post; `depth` = level line to the underside
of the body over the span that follows (= head of the support); cap (hammerhead, crossbeam) from `capLeft` to `capRight`, `capRoot` thick at the
column, `capTip` at the ends, 0 = no cap; `sag` = height of the middle of the span above the straight line between both ends; `parLeft`, `parRight` = height
of parapet or noise wall over the line along the span (0 = not seen); `material` concrete | steel | brick | stone | wood; `src` model (survey) |
scan | map | assumed; `cols` `{o, a (along), b (across), shape rect | round | pill (straight sides, round ends), foot (ground height), flags}`.
`T.next(i)` = bent at the other end of the span or −1. A deck that leaves a tile ends there with a bent of flag `end`: it only closes the span; the
neighbouring tile holds the support itself.

Flags (`TW.FLAG`): `road` stands in a carriageway of the map, `median` in the middle of a street between the two directions, `track`, `building`
(touches an outline), `water`, `moved` (shifted by up to 2 m off a kerb or a track), `steel` girder over the span, `through` (side girders above
the deck, no room below), `sup` (truss or arch of a landmark file carries this span), `beam` (only the crossbeam: the columns belong to the portal of
the deck above), `capAssumed`.

**stair** `{kind: steps | escalator | walkway, build: ground | open | under, width, left, right, center (handrails), ramp, covered, widthMapped,
stepsMapped, railMapped, landingsSeen, dir (escalator: 1 along the path, −1 against, 0 unknown), problem, name, path}`; `path` = points `{x, z, y, steps}`
from one end to the other: `steps > 0` = a flight with that many steps ends here, `0` = level piece (landing), `−1` = bend inside a flight.
`problem` bits (`TW.PROBLEM`): footInAir, headInAir, carriageway, building, steep, noHeight (rise only from the number of steps or the slope), incline
(the map says up, the heights say down), count (mapped number does not fit the rise and is not used).

**lift** `{x, z, y0, y1, w, l, ang, mapped}`; y0 = y1: only the street level is known.
**name** `{kind: bridge | footbridge | deck | expressway | exit | entrance | junction | tunnel | crossing, text, ref, x, z, y (null = unknown), ang, len, src}`.
`crossing` = name of the signals below or beside a footbridge: what its plate shows. Line names of viaducts are `deck.name`.
**meshes** = survey models of bridges the map has no way for; whole bodies, `T.meshes[i].parts` like a landmark (position relative to `x, z` of the mesh, y = T.P.).
