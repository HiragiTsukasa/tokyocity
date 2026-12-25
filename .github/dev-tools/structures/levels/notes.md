# Level model of Tokyo: heights of all ways that are not simply on the ground

## 0. Read this first: what changed when the data sets were joined
This text describes the files **between** the stages (`data/levels/`). The game ships them inside `data/struct/*.bin`, read by `js/structdata.js` and `js/structlevels.js` (the reader called `js/levels.js` further down reads the files between the stages; the game has another module of that name); how to load them, and everything that differs, is in `.github/dev-notes/structures-data.md`. Kinds, fields, rules and accuracy are the same. After this text was written:
- New step `fix.py` (after `cuts.py`): (1) seven ways of the Rainbow Bridge, 荒川湾岸橋 and 竹芝デッキ got their real course or height (`shapes/line_fixes.json`); (2) ways whose assumed height lay more than 1.5 m off the 0.5 m ground survey (`join/survey.mjs`): height from the survey on 0.75 km of ground and 12.4 km of track (JR青梅線 west of 御嶽), other kind on 91 pieces now open to the sky (3.6 km), 164 raised (7.3 km), 37 tunnels the map does not mark (5.0 km); (3) platforms: floor and track beds brought onto one line (68 floors moved by more than 0.1 m, 231 edges with a corrected bed, 14.4 km; 28 tracks the map calls a tunnel are open); (4) footways that lie on a platform have kind 10 (767 pieces, 36.1 km): nothing to draw or to build, the platform is there.
- New step `descend.py` (before `fix.py`): plain ways that go on from a raised end were followed with the scan until they lie on the ground or meet another line (16 km of roads, footways and stairs that were missing, two thirds of it measured: approaches of 長原陸橋, 環八, 蔵前橋通り, 平和橋通り ...); where the scan shows nothing they go down with the gradient of their class (source assumed); ends the scan contradicts were bent to it; the ends of small bridges in the hills lie on the ground of their approaches instead of 10 to 20 m above it (where nothing measured is near); eight roads in front of a tunnel, and the tunnel with them, came down to the height of the road there; ten ramps of the expressway go down to the street (`ramps.json`); single lines `linefix.json`. `joints.py` in the same step: footbridges and stairs that lay on the tracks although the pieces beside them are 2 to 10 m higher (京成高砂, 西武立川, 四ツ谷, 日暮里, 下神明 ...) were raised, and every road has one height at every node of the map; about 290 nodes of footways keep two heights (lifts, paths below a deck, winding stairs). A line that still ends above the ground is an end: a door, a deck into a building, a place where neither map nor scan shows how it goes on.
- The kilometres by kind and source in `structures-data.md`, section 10, are the final ones; those further down here are from before `fix.py`.
- The reader of the game is newer than the one described here: ends of map lines find their height, `edges: true` also gives `bare` and `down`, one block of a tile is handed over by `structdata.js` (no `Store`, no index).
- In the shipped files the edges of raised ways are cut (`join/edges.mjs`): between two ways of different height that run side by side, and at the outline of the slab or landmark that carries them.

Files `data/levels/*.bin` and `index.json`, reader `js/levels.js`. Frame: metres, +x east, -z north, y = elevation T.P., origin Tokyo Station.

## 1. What is in it
For every line of the map (railways, expressways, roads, footways, stairs) that is raised, lowered, covered, or meets such a way: the height along the line, what it is, where that changes, the edges of its deck, its walls, how good the data is. A line that is not in it lies on the ground: take the ground of the game.

Heights: the surface you walk or drive on; for railways the top of the ballast or slab (rail top = y + 0.17 m, platform = y + 1.26 m, AGT 1.08, monorail 1.23, Shinkansen 1.42 assumed); for monorails the top of the beam.

| code | kind | meaning |
|---|---|---|
| 0 | ground | on the ground, within 0.6 m of it. The height in the file is the ground of the game there: use your own |
| 1 | viaduct | long raised structure |
| 2 | bridge | bridge of a road, railway or path |
| 3 | ramp | way up or down between ground and deck, on a structure or stairs without a bridge mark |
| 4 | embankment | raised on earth |
| 5 | cutting | below the ground beside it, open to the sky |
| 6 | underpass | open ramp between the ground and a tunnel mouth |
| 7 | tunnel | covered. Heights: floor, measured at the mouths, between them interpolated, for long tunnels assumed |
| 8 | footbridge | raised footway or stairs |
| 9 | deck | wide raised footway (pedestrian deck) |
| 10 | indoor | passage inside a building or station |

Source of every stretch (`src`): 0 measured (laser scan on that very place), 1 interpolated (the next measured place on the network is less than 90 m away for roads, 40 m for footways and stairs), 2 model (PLATEAU model, station platform beside a measured track, road deck beside a footway), 3 assumed (rule, floor number or long gap: may be wrong by metres).
Confidence (`conf`): 3 measured, 2 model or close to a measured place, 1 interpolated further away, 0 assumed.

## 2. Using the reader
`js/levels.js` is a plain script that puts `TWLevels` on `globalThis`: `import './levels.js?v=N'` in a module, `importScripts('levels.js?v=N')` in a classic worker, `import`/`require` in Node. It can also be inlined as text.

```js
const L = globalThis.TWLevels;
const store = new L.Store({ base: new URL('../data/levels/', location.href).href, query: '?v=' + N });   // keeps the last 40 tiles; own fetch: { fetch: url => ... }
const t = await store.load(14552, 6451);       // zoom 14 tile -> Tile, or null: no file, damaged, offline = nothing known. store.peek(x, y): the tile if it is there, null, or undefined
```

**Lines.** One call for all lines of the tile (parallel lines are told apart only when they are asked for together):

```js
const list = [{ pts: [x0, z0, x1, z1, ...], class: 'primary', subclass: undefined, ramp: 0, brunnel: 'bridge', layer: 1, oneway: 1 }, ...];   // attributes of the map tile as they are, pts in world metres
const R = t.matchAll(list, { edges: true });   // t.match(pts, attributes, options) for one line
```

`pts` must run in the direction of the map tile (a line with oneway = -1 may be turned round, then say oneway 1). The answer for a line is null (the whole line lies on the ground) or

| field | meaning |
|---|---|
| n, q, x, z | points on the line of the map; q = metres along it. All vertices of the map line are among them, more where the height or the deck bends |
| y | height (T.P.); **NaN: nothing known, the ground of the game** |
| line, kind, src, conf | of the piece from point k to k + 1; line = -1: nothing known about the piece |
| parts | pieces of one kind in order: { q0, q1, a, b (first and last point), kind, src, conf, line }. The borders are the exact places of the change: abutment, tunnel mouth, begin of a ramp or cutting |
| mouths | tunnel mouths on the line: { q, x, z, floor, top }: top = height of the edge of the ceiling or parapet above the mouth |
| l, r | metres from the line to the left and right edge of the deck, seen in the direction of `pts`; NaN: not measured, use `L.halfWidth(code)` |
| wl, wr | height of the parapet or noise barrier above the surface, left and right; NaN: not measured, `L.wallHeight(code)` |
| share | bit 0 / 1: on the left / right there is no edge, the deck goes on to the next line (pavement beside the carriageway, second carriageway): l / r reach to the middle between the two |
| cs | cross slope, per cent, positive: falls to the right |
| cover | metres of the line that were found |

Between two points the height is a straight line (never more than 0.03 m off the smooth curve; `tol` changes that). `t.height(line, s)` gives the smooth value itself.

```js
const t = await store.load(14551, 6452);      // Minami-Aoyama bridge
const r = t.match([-3861.8, 1744.5, -3846.6, 1738.2, -3831.7, 1731.3, -3817.2, 1723.6, -3803, 1715.4, -3789.2, 1706.5, -3775.8, 1697, -3762.8, 1686.9], { class: 'secondary', brunnel: 'bridge', layer: 1 }, { edges: true });
// r.y 29.40 ... 27.70, parts: 0 to 93.1 m bridge, 93.1 to 115 m on the ground (the mark of the map is 22 m too long), l 10.3, r 7.2 on the first 22 m
for (const p of r.parts) if (p.kind !== 0) build(L.KIND[p.kind], r.x.subarray(p.a, p.b + 1), r.z.subarray(p.a, p.b + 1), r.y.subarray(p.a, p.b + 1), r.l, r.r, r.wl, r.wr);
```

**Areas.** `t.area(ring, { class: 'path', subclass: 'pedestrian', brunnel, layer })` -> null (on the ground) or { kind, src, conf, y(x, z) }: the surface of a pedestrian deck. `t.over(ring, layer)` -> function (x, z) or null: the surface under an outline of the map without a record of its own (`class` bridge / man_made = bridge), from the lines of that layer inside it.

**Places.** `t.at(x, z, r)` -> what is known within r metres, highest first: { line, s, d, kind, y, src, conf, code, layer }. For "what is above me", labels, cameras; not for building.

**What the tile does not know** (`null`, y = NaN, kind 0): the way lies on the ground. Never set such a way to 0 or to a neighbour's height.

**Numbers for what is not measured:** `L.halfWidth(code)`, `L.wallHeight(code)`, `L.depth(code, kind, span)` (structure depth below the surface).

## 3. Rules for all implementers
1. **What the reader does not know lies on the ground.** `null`, `line` = -1 and `y` = NaN mean: use the ground of the game. For roads and paths this also holds for kind 0 inside an answer. For railways and expressways the height of kind 0 is measured: use it (the ground follows the track, not the other way round).
2. **Never mix the two sources in one piece.** A piece has either the heights of the answer or the old way (string from bank to bank, 9 m motorway). No averaging, no HEADROOM rule on top of data: the data has been checked for headroom.
3. **Cut where the parts end** (`parts[].q0 / q1`): these are abutments, tunnel mouths, feet of ramps. Do not cut at the vertices of the map line or at `brunnel`: the marks of the map are off by up to 60 m, and long viaducts (Tokyo Station and its neighbours, the C1 in its cuttings) carry no mark at all.
4. **At a border to the ground the height of the data equals the ground of the game (z15 grid) to about 0.1 m**: roads run into it over 6 to 23 m, paths over 2 to 11 m after the last structure. What is left (the surface of the cell is coarser than the grid) is taken up by the existing `seatDeck` over the last 12 m. Do not lift or lower the middle of a piece to make its end fit.
5. **Kinds.** 1 viaduct, 2 bridge, 8 footbridge, 9 deck: a body of its own with an underside (`depth`). 3 ramp: a body of its own; closed sides (retaining wall) as long as it stands less than about 2 m above the ground, a slab above that; stairs: flights from the stairs data, the line only gives foot and head. 4 embankment: the way lies on earth; its height is that of the data, the ground beside it is the game's; where the two differ by more than 0.3 m use the slopes of `js/beds.js`. 5 cutting, 6 underpass: the ground is opened along the way, floor = y, walls beside it. Kind 5 also marks streets below a deck where the ground of the game holds the deck itself as a hump, 4 to 12 m high (256 places, 5.6 km: Chuo expressway, railway embankments, quays; `falseground.json` beside the build scripts): there the ground has to be lowered to the street, not only cut open. 7 tunnel: nothing to be seen from above; see 6. 10 indoor: not drawn in this stage, and it carries nobody.
6. **Tunnels.** The open part ends at `mouths[]` (floor, top = lower edge of what closes it above, both measured where src = 0). Behind the mouth the floor goes on in the data; clear height 4.7 m for roads, 2.5 m for footways, 5.5 m for railways. Short ones (up to about 150 m between two mouths) can be walked through; long ones and those with src 3 get a closed portal: their depth is assumed. Lines the map marks as tunnel that the data calls ground (kind 0: 29 km of roads and paths) or does not know (13 km, all without a layer) run at street level. Below a viaduct they are ordinary streets and have to be drawn (today they are missing). Where such a line lies inside a building outline it is a passage through the building (`tunnel=building_passage` in the raw map: the 13 km and 3 km of the others): leave it out as today, without cars and walkers, as long as the building has no opening there.
7. **Several ways over each other.** Stand on the highest surface that is not higher than the feet + one step. `at()` lists them. Order and distance have been checked: section 9 lists the places where the data itself is too low.
8. **src = 3 (assumed)** is drawn like the rest, but it gives way: when it cuts a building, a track or the ground, the other thing is right.
9. **Decks of several lines.** `share` says on which side the deck goes on. There is no edge, no wall and no fence there; l / r then reach the middle between the two lines, so the surfaces meet without a gap. Both lines have the same height at the seam to within 0.1 m where both are measured; a pavement usually lies 0.10 to 0.25 m higher (kerb): keep that step.
10. **Speed.** One `matchAll` per tile (all lines together) takes 7.0 ms in the median of all tiles, about 50 ms in the inner city (49 tiles, 90 % below 130 ms) and up to 130 to 210 ms in the densest tiles (Shinjuku, Nihombashi) on this machine under load: it belongs into the worker, once per tile, never on the main thread. Unpacking and decoding takes 0.5 ms per tile, 29 KB of memory.

### js/tileworker.js
- Load the script beside `mvt.js`; the worker keeps one `Store`. `store.load(x, y)` may run while the tile is parsed; without an answer after an error the tile is built as today.
- Ask for all lines of `transportation` at once, right after the loop over the features (before `clipLine`): the raw line in world metres, attributes unchanged. Leave out only polygons. The one-way lines may be asked after they have been turned (then `oneway: 1`).
- Decide by the answer, not by the marks: a piece of kind 7 is a tunnel, everything else is not (one exception: a tunnel mark at street level inside a building outline, rule 6). Today `path` with layer < 0 and rails with layer < 0 are treated as tunnels: this hides open cuttings, underpasses and the tracks of Tokyo's depots.
- Cut the line at `parts`, give every piece `ys` (absolute, T.P.), `kind`, `l`, `r`, `wl`, `wr`, `share`, `cs`, `src`. `ELEV_Y` and the height profile of elevated motorways (section "elevated motorway height profile") are then only the way out for a missing file.
- Crossings, junction areas, stop lines, crosswalks, street furniture only on pieces of the same level: compare `ys` before two lines are joined at a crossing (they cross on one level when their heights differ by less than 1.5 m; the map has 15,880 crossings of lines of different height inside Tokyo).
- Polygons: `area(ring, attributes)` for class path; elevated platforms (`layer` > 0, today left out) lie 1.10 m above the rail top of the track beside them = y + 1.26 m (AGT y + 1.08, monorail y + 1.23, Shinkansen y + 1.42).

### js/water.js
- A deck whose way has an answer takes its profile from it: the points (q, y) become `P.s`, `P.y`, the parts of kind 1, 2, 3, 8, 9 become `spans`; `_solve` leaves it alone, `clearance`, `lifted`, `crossing`, `cut` and `seatDeck` work as before.
- The string from bank to bank stays for ways without an answer that cross water, HEADROOM / ROOM only there. A chain that joins a measured deck starts at its height (`done`).
- `_beside` / MATE (footway takes the height of the street beside it) is not needed where both have an answer: `share` tells it.
- Data heights never move a water level or a bank.

### js/tracks.js, js/beds.js
- Every track of the map inside Tokyo is in the data, those on the ground included, with the height of the track bed (error p95 0.03 m against the measured profile, which is good to 0.05 m). `level(x, z, tx, tz)` can take it from the answer of the line; the fit over the ground stays for a missing file.
- `isTrack` has to follow the kind: kind 7 is no track of the surface, viaducts and bridges are decks (no bed, no ground opening), cuttings and embankments get their bed from `trackBeds` with that level; EDGE 2.55 m to the side.
- Rail top = y + 0.17 m (as drawn today). Tracks beside each other keep their own heights: in curves the outer one of two tracks can lie 0.1 to 0.3 m higher.
- Gradients up to 4 % are real (STEEP 0.04); steeper and real: Nippori-Toneri Liner 50, Yurikamome depot 60, Toden Arakawa line at Asukayama 67, Hibiya Line Minami-Senju 39, Tozai Line depot 40, Ueno-Tokyo Line at Kanda 35 per mille. Do not limit data heights.
- Monorails: y is the top of the beam. No ballast, no bed; the beam is 1.4 m high.

### js/traffic.js, js/trainride.js
- `DECK_Y` is no longer needed. The way of a car carries `ys` per point; cars change from one way to another only when the heights at the joint differ by less than 0.5 m (the end points of ramps and main lines agree to 0.02 m in the data).
- Trains follow the height of the line; tilt over 20 m. In a tunnel they vanish behind the mouth (place and floor from `mouths`).
- Walkers: pieces of kind 10 and steps with src 3 are not for them. A footway that ends in the air (missing lift or stairs: section 9) has to end their walk.

### Sizes for what is not measured
Edge of the deck `halfWidth`, wall `wallHeight`, structure depth `depth`. Free height between the levels, measured at crossings (5 % / median, surface to surface): over a street 4.6 to 5.1 / 6.2 to 9.6 m, over a track 5.7 to 7.0 / 6.9 to 9.8 m, over a footway 3.1 to 4.6 / 5.4 to 10.6 m (whole table in section 7).
Crown (road surface convex across a span): k · L · 4t(1 - t) with k = 0.012 up to 30 m, 0.022 up to 60, 0.024 up to 90, 0.016 beyond; footbridges 0.016 to 0.027, railways 0.002. It is contained in the heights already.

## 4. Coverage, accuracy, sizes, times
### 4.1 Kilometres by kind (inside Tokyo, border waters and 1 km around left out)
| km inside Tokyo | ground | viaduct | bridge | ramp | embankment | cutting | underpass | tunnel | footbridge | deck | indoor | all |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| railway | 1164.0 | 693.9 | 45.8 | 0.0 | 196.5 | 207.5 | 1.1 | 86.1 | 0.0 | 0.0 | 0.0 | 2394.9 |
| expressway | 78.2 | 470.8 | 9.8 | 0.0 | 44.3 | 48.1 | 0.4 | 53.3 | 0.0 | 0.0 | 0.0 | 704.9 |
| road | 245.9 | 0.0 | 276.7 | 23.3 | 18.6 | 3.8 | 19.1 | 103.7 | 0.0 | 0.0 | 1.2 | 692.2 |
| footway | 200.1 | 0.0 | 124.8 | 38.9 | 12.5 | 1.5 | 6.1 | 122.0 | 145.6 | 27.9 | 56.2 | 735.5 |
| stairs | 11.6 | 0.0 | 0.0 | 57.8 | 0.0 | 0.0 | 3.0 | 13.7 | 0.0 | 0.0 | 11.6 | 97.7 |

### 4.2 Where the heights come from
| Where | Class | km | measured | interpolated | model / neighbour | assumed |
|---|---|---|---|---|---|---|
| off the ground, open air | railway | 1144.8 | 91 % | 8 % | 0 % | 1 % |
| off the ground, open air | expressway | 573.4 | 92 % | 6 % | 2 % | 1 % |
| off the ground, open air | road | 341.5 | 75 % | 21 % | 3 % | 1 % |
| off the ground, open air | footway | 357.3 | 64 % | 18 % | 15 % | 2 % |
| off the ground, open air | stairs | 60.8 | 58 % | 39 % | 1 % | 3 % |
| tunnels | railway | 86.1 | 0 % | 15 % | 0 % | 85 % |
| tunnels | expressway | 53.3 | 0 % | 13 % | 0 % | 87 % |
| tunnels | road | 103.7 | 1 % | 46 % | 1 % | 51 % |
| tunnels | footway | 122.0 | 2 % | 45 % | 1 % | 52 % |
| tunnels | stairs | 13.7 | 8 % | 46 % | 0 % | 47 % |
| indoor | road | 1.2 | 0 % | 0 % | 0 % | 100 % |
| indoor | footway | 56.2 | 0 % | 1 % | 16 % | 83 % |
| indoor | stairs | 11.6 | 0 % | 1 % | 1 % | 98 % |
| on the ground | railway | 1164.0 | 96 % | 3 % | 0 % | 2 % |
| on the ground | expressway | 78.2 | 96 % | 3 % | 0 % | 1 % |
| on the ground | road | 245.9 | 96 % | 3 % | 0 % | 1 % |
| on the ground | footway | 200.1 | 87 % | 4 % | 1 % | 8 % |
| on the ground | stairs | 11.6 | 61 % | 7 % | 0 % | 32 % |

Heights on the ground are the ground of the game for roads and paths; for railways and expressways they are measured.

Pedestrian decks drawn as areas: 233 with 0.44 km2 (all of them now have a surface; 36 % of the area had a height before). Surface from the ways on them 72 % (measured 22 %, interpolated 49 %), from the scan points 21 % (clear 11 %, weak and marked as assumed 10 %), from the layer of the map only 7 % (assumed).

### 4.3 Accuracy
- Against the readings of the other stages on the same places (30,000 road and 28,000 footway places, scan points): roads 96.0 % within 0.3 m, 97.0 % within 1 m. Footways 79.3 % within 0.3 m: the rest are roofs and other decks that the first reading had taken for the way (section 6), looked at in 150 places.
- Every raised station of railways and expressways against the scan again (`railcheck.py`): 650,107 of 745,712 open stations (one every 2 m) are measured; the points kept from the scan show a surface at 329,066 of them, 90.2 % within 0.35 m of our height. Where the scan has another surface over 16 m and more (148 km), 63 km of it belong to another known way above or below, 82 km lie more than 3.4 m above (roofs, upper structures), and 82 runs, 2.7 km, are left (list read, single ones drawn): a third of them on monorails (foot of the beam, street below), the others short pieces of 16 to 80 m with trains, or streets and lower tracks beside a bridge.
- 200 random stretches (8 pages of section plots with the scan points, the last 50 with the final data) were drawn and looked at.
- Known places: 101 places (footbridges, decks, underpasses, tunnel mouths, stairs, stations, expressways): 79 within 0.3 m, 86 within 1 m, 12 stairs on natural slopes (they lie on the ground: not in the data). The other three are the reference: at Higashi-Jujo and at the Shinkansen portal of Akabane-dai the point lies on another structure, Munatsuki-zaka is measured at its foot.
- Between readings: readings were taken away over 10 to 160 m and what the solver put there was compared:

| Class | gap up to, m | places | median | half within | 90 % within |
|---|---|---|---|---|---|
| road | 20 | 68 | -0.01 | 0.12 | 0.39 |
| road | 40 | 426 | -0.02 | 0.07 | 0.22 |
| road | 80 | 3167 | -0.02 | 0.08 | 0.46 |
| road | 160 | 5134 | -0.10 | 0.22 | 1.07 |
| footway | 10 | 594 | -0.01 | 0.03 | 0.26 |
| footway | 20 | 992 | -0.02 | 0.07 | 0.43 |
| footway | 40 | 1970 | -0.08 | 0.13 | 1.00 |
| footway | 80 | 3296 | -0.15 | 0.24 | 1.13 |
| footway | 160 | 6537 | -0.33 | 0.41 | 1.62 |
| stairs | 10 | 81 | -0.35 | 0.45 | 1.76 |
| stairs | 20 | 205 | -0.32 | 0.76 | 2.95 |
| stairs | 40 | 307 | -0.75 | 0.90 | 2.38 |
| stairs | 80 | 579 | -1.03 | 1.24 | 3.73 |
| stairs | 160 | 1024 | -1.18 | 1.32 | 2.95 |

- The file against the solved line: 0.01 to 0.02 m in the middle, 95 % within 0.03 (railways) to 0.11 m (footways), stairs 0.35 m (single flights are not in this data).
- The scan itself: 0.05 to 0.1 m on hard surfaces (compared by the measuring stages with levels of benchmarks and drawings).

### 4.4 Sizes and times
| | |
|---|---|
| files | 263 with `index.json`, 2.30 MB together (gzip, made with zopfli; the server has nothing left to compress) |
| one file | median 7.2 KB, largest 38.5 KB |
| one map tile by itself, plain gzip | median 2.7 KB, 90 % below 10.1 KB, largest 41.0 KB (14549/6451, Shinjuku; 38.5 KB as shipped) |
| tiles without anything off the ground | 52 of 576 |
| unpack + decode | 0.17 + 0.35 ms on average on the build machine, worst 5.1 ms |
| memory | 29 KB a tile on average; the store keeps 40 tiles |

## 5. Finding a way of the map in the data
The tiles carry no usable numbers and change every week, so a line is found by where it runs. Every 5 m along the line of the map the reader looks for lines of the data within reach (roads and railways 4 m, footways 3 m, in a second, looser round up to 9 m) and takes the path with the least cost over the whole line (distance, direction, class, bridge / tunnel mark, layer, one-way, changes from one line to another). Marks count little: they may be missing or new on the map. Lines asked together (`matchAll`) are told apart from their neighbours: two parallel tracks do not take the same line of the data while a free one lies beside it.

Proof with all lines of `transportation` of the 576 tiles (compared with the raw ways: which way is it really, which height does it have there):

| Lines | km in the data | found | height error 50 / 95 / 99 % | off by more than 0.5 m | false answers | found, moved by up to 1.5 m | found, other edition |
|---|---|---|---|---|---|---|---|
| railway, marked | 1834.8 | 100.00 % | 0.010 / 0.030 / 0.041 m | 0.008 % | 0.00 km | 99.92 % | 100.00 % |
| railway, plain | 1604.2 | 100.00 % | 0.009 / 0.029 / 0.039 m | 0.003 % | 0.00 km | 99.94 % | 99.98 % |
| expressway, marked | 701.2 | 100.00 % | 0.011 / 0.037 / 0.057 m | 0.009 % | 0.00 km | 99.95 % | 100.00 % |
| expressway, plain | 195.6 | 100.00 % | 0.011 / 0.035 / 0.052 m | 0.000 % | 0.00 km | 99.97 % | 100.00 % |
| road, marked | 548.9 | 100.00 % | 0.016 / 0.069 / 0.110 m | 0.001 % | 0.11 km | 99.87 % | 99.94 % |
| road, plain | 288.8 | 88.83 % | 0.018 / 0.091 / 0.150 m | 0.000 % | 0.14 km | 87.94 % | 87.93 % |
| footway, marked | 611.2 | 99.99 % | 0.017 / 0.071 / 0.112 m | 0.021 % | 1.31 km | 99.79 % | 99.97 % |
| footway, plain | 201.4 | 90.51 % | 0.020 / 0.106 / 0.191 m | 0.066 % | 0.44 km | 88.14 % | 93.12 % |
| stairs, marked | 64.6 | 100.00 % | 0.068 / 0.281 / 0.398 m | 0.198 % | 0.02 km | 99.44 % | 100.00 % |
| stairs, plain | 42.3 | 97.33 % | 0.068 / 0.358 / 1.179 m | 1.513 % | 0.05 km | 96.54 % | 98.24 % |

"Marked" = bridge, tunnel or a layer on the map. False answer = a line that lies on the ground gets the height of another way, more than 0.3 m above or below the ground.
"Moved" = every line shifted by a random vector of up to 1.5 m. "Other edition" = 20 tiles of an edition of the map several weeks apart.
Plain ways that are not found lie on the ground; only 1.5 km of roads and 1.1 km of footways of them lie more than 0.3 m above or below it.

Lines that are easily taken for each other (parallel = another line of the same kind of way with the same marks runs 1 to 8 m beside it; above or below = another line passes within 3 m of the place, more than 3 m higher or lower; stacked expressways: within 6 m):

| Lines | km | height error 50 / 99 % | off by more than 1 m | the neighbour's height taken | the same, moved by up to 1.5 m |
|---|---|---|---|---|---|
| parallel railways | 2223.6 | 0.009 / 0.040 m | 0.0014 % | 0.0014 % | 0.0114 % |
| parallel expressway | 179.7 | 0.011 / 0.057 m | 0.0000 % | 0.0089 % | 0.0318 % |
| parallel roads | 107.8 | 0.019 / 0.110 m | 0.0000 % | 0.0000 % | 0.0000 % |
| parallel footways | 86.0 | 0.015 / 0.120 m | 0.1209 % | 0.0651 % | 0.3088 % |
| railway above or below another line | 104.2 | 0.010 / 0.038 m | 0.0384 % | 0.0154 % | 0.1391 % |
| expressway above or below another line | 61.1 | 0.011 / 0.058 m | 0.0786 % | 0.0000 % | 0.0267 % |
| road above or below another line | 50.5 | 0.016 / 0.137 m | 0.0158 % | 0.0000 % | 0.0000 % |
| footway above or below another line | 100.9 | 0.017 / 0.117 m | 0.1348 % | 0.0396 % | 0.1240 % |
| stairs above or below another line | 16.8 | 0.066 / 5.857 m | 2.4727 % | 0.9035 % | 3.1641 % |
| of these stacked expressways | 77.5 | 0.011 / 0.059 m | 0.0619 % | 0.0000 % | 0.0315 % |

Time of `matchAll` for a whole tile on this machine: median 7.0 ms, mean 11.4 ms, worst 133 ms (Shinjuku 14549/6451). With the edges, in the 49 tiles of the inner city: median 50 ms, 90 % below 130 ms, worst 165 to 210 ms (Nihombashi 14553/6451, 14555/6451), measured while other programs used the machine. On a phone four to six times as much (assumption, not measured): worker only.

## 6. Where the sources disagreed, and what was taken
Order of trust: scan points on the very place > 0.5 m ground grid of the scan (where the way lies on the ground or in an open cutting) > PLATEAU bridge models and LOD3 roads > platform beside a measured track, road deck beside a footway > floor numbers of the map > rules.

| Subject | Finding | Settled |
|---|---|---|
| Roofs and shelters taken for decks | readings of the first stages on footways lay on roofs, eaves and passing expressways in about 20 % of the cases (stairs 40 %) | every way was given its level by a search over the whole network (all points of the column above a place are candidates; slope limits, joints, headroom, order of the layers, floors decide), not place by place |
| Road model below a deck | samples of the LOD3 road and of the ground grid under a bridge are the street below | used only where the way itself lies on the ground |
| Stacked footways | 42 % of the crossing pairs were on one level | 5,568 pairs of the layers now: 93.3 % at least 2 m apart in the right order, 204 closer, 101 on one level (most of them share a node: stairs, ramps, wrong layer marks), 67 the other way round. Road over footway or the reverse 94.6 %, road over road 96.1 % |
| Railways and expressways | profile of st-viaducts taken unchanged where measured; at tunnel mouths it was wrong by up to 17 m (interpolated between two measured places across the mouth) | from every mouth outwards along the 0.5 m ground grid until the measured track is met (4.3 km of track); gaps followed in the scan where it holds the track |
| Tracks beside each other | compared over 1,700 km (both measured: half within 0.02 to 0.03 m, 95 % within 0.16 m). Five places were wrong: Koishikawa depot (-2500 -3600: roof of a parked train, 3.6 m), Toden Arakawa line (-4730 -4335: pit of road works, 2 m), Yurikamome at Shibaura-futo (-844 4300: gap below the expressway filled differently, 0.9 m), Seibu Yurakucho line at Nerima (-9860 -6338: ramp into the tunnel, 1.9 m), Ginza line sidings in Mark City (-6195 2570, 3.6 m) | height of the track beside it (`twintracks.py`); differences that are left are real: other lines, flyovers, cant of 0.1 to 0.3 m |
| Tunnels "on the ground" (verdict `ground` of st-levels, 30 km) | true for passages below a viaduct; not for passages of underground stations and underpasses below tracks, whose street is simply flat; a road tunnel (ring road 8 at Iogi) surfaced because a footway tunnel lies above it | 8.5 of 30 km put below the street or track they cross; only ways of the same class and layer take the verdict |
| Tunnel marks of the map | open ramps inside a line marked as tunnel (0.8 km), covered ends of plain lines | mouths measured by st-levels, 2,289 cuts moved there |
| Bridge marks of the map | too short or too long by up to 60 m; long viaducts without a mark | kind from the heights: 0.8 m above the 0.5 m ground grid is the abutment (3,678 abutments put at the place where the fine ground ends, moved by 1.2 m in the median, 90 % less than 2.2 m) |
| Lines of the map beside their structure | up to 10 m off at ramps | a way that runs beside a deck of its own class within its width takes that deck |
| Streets below a deck where the ground grid holds the deck | the ground filter of the scan kept the deck of the Chuo expressway, of railways on embankments and of quays at 256 places (list `falseground.json` beside the build scripts); in 80 % of them the zoom 15 ground of the game has the same hump, 4 to 12 m high | the street takes the ground at the free ends of the hump; kind 5 there: the ground of the game has to be opened (better: lowered) |
| Station platforms | walkways on platforms took the roof or the station deck above (Ueno, Kameido, Kichijoji, Yotsuya) or the track bed | platform = bed of the track beside it + 1.26 m, floors of the station stage first |
| Plain ways next to a bridge | the map ends the bridge too early, the ground beside it is the valley | they may leave the deck with a possible slope only; ground lower than that is not used |
| Floors of the map | about 100 footways count the floors from 1 (layer 1 = level 2) | one storey up, as the measured ones of both kinds are |
| Covered bridges, corridors between buildings | the scan shows only the roof | about 90 ways by hand from section pictures (`hand.json`; 62 of them in the Shinjuku bus terminal), the others from their ends |
| Newer than the scan | see below | raised, source 3 |

Newer than the scan, height is an assumption: Keio Line Chitose-Karasuyama to Sengawa and Seibu Shinjuku Line at Higashi-Murayama (map: raised, scan: old line on the ground), THE LINKPILLAR at Takanawa Gateway, temporary Hino bridge 1252186557.

## 7. What is possible, and where the data breaks it
### 7.1 Free height between two levels, measured (both ways measured at the crossing, surface to surface, metres)
| Above | Below | Crossings | 1 % | 5 % | 25 % | median | 75 % |
|---|---|---|---|---|---|---|---|
| expressway | expressway | 223 | 5.9 | 6.6 | 8.1 | 9.7 | 13.5 |
| expressway | footway | 190 | 3.0 | 4.6 | 7.3 | 10.6 | 14.1 |
| expressway | railway | 179 | 6.3 | 7.0 | 8.4 | 9.8 | 13.2 |
| expressway | road | 230 | 5.2 | 6.4 | 8.1 | 9.8 | 12.3 |
| footway | expressway | 162 | 5.1 | 5.4 | 6.5 | 7.4 | 8.0 |
| footway | footway | 267 | 2.8 | 3.3 | 4.7 | 5.6 | 7.0 |
| footway | railway | 1170 | 5.6 | 6.0 | 6.6 | 7.5 | 8.8 |
| footway | road | 146 | 4.1 | 4.5 | 5.6 | 6.2 | 6.9 |
| footway | stairs | 33 | 3.4 | 3.4 | 4.8 | 5.3 | 6.6 |
| railway | expressway | 58 | 6.5 | 6.7 | 8.1 | 8.8 | 10.4 |
| railway | footway | 457 | 2.9 | 3.7 | 5.2 | 6.3 | 8.1 |
| railway | railway | 510 | 5.3 | 5.7 | 6.4 | 6.9 | 10.3 |
| railway | road | 390 | 3.0 | 3.9 | 5.5 | 6.6 | 8.3 |
| road | expressway | 213 | 5.5 | 6.1 | 6.8 | 7.5 | 8.3 |
| road | footway | 90 | 2.7 | 3.1 | 4.5 | 5.4 | 8.3 |
| road | railway | 950 | 5.1 | 6.0 | 6.7 | 7.8 | 8.6 |
| road | road | 73 | 4.4 | 4.7 | 5.7 | 7.8 | 11.1 |

A deck is 0.6 to 2.5 m thick: free height = distance - `depth`. The rule for places without data: 4.5 m clear above a street, 5 m above a track, 2.5 m above a footway. Low railway bridges over narrow streets and passages are real: 3 to 4 m from surface to surface at one crossing in twenty; lorries and buses have to look at the free height, not at the rule.

### 7.2 Gradients
Railways up to 3.5 %, steeper and real: Nippori-Toneri Liner 5.0, Yurikamome depot 6.0, Toden Arakawa line at Asukayama 6.7, Hibiya Line Minami-Senju 3.9, Tozai Line depot 4.0, Ueno-Tokyo Line at Kanda 3.5, monorails 6.0 %. Roads up to 12 %, ramps of the expressway up to 10 %, ramps for walkers up to 12 %, mountain roads as the ground.

### 7.3 Places that break a rule
| Rule | Places |
|---|---|
| crossings of two lines, all | 25221 |
| order against the layers of the map | 186 |
| less free height than the wanted value (above / below: number) | footway / footway 217, footway / railway 205, railway / road 154, road / railway 89, railway / railway 65, footway / road 64, road / road 59, railway / footway 53, road / footway 39, expressway / road 16, road / expressway 13, expressway / expressway 11, expressway / footway 9, expressway / railway 6, footway / expressway 5 |
| step of more than 0.5 m where two lines meet | 134 |
| steeper than the limit: expressway, railway, road, footway | 219 5.41 km; 88 1.39 km; 171 1.00 km; 261 0.98 km |
| kink in the gradient: expressway, railway, road | 238, 596, 405 |

Every place is a line of `physics.ndjson` beside the build scripts: rule, class, x, z, value, way. The headroom entries are mostly crossings where one of the two is not measured, or where the map draws a line through a structure. Rule for the implementers: the deck stays, the thing below it gives way (no car, no walker, no wire there); do not lift the deck.

## 8. File format (version 1)
`index.json`: `{ "format": 1, "files": ["12_3637_1612", "13_…", "14_14552_6451", …], "credit": "…" }`. The name is zoom, x and y of a map tile. A tile of zoom 14 is looked for as `14_x_y`, then `13_(x>>1)_(y>>1)`, then `12_(x>>2)_(y>>2)`; when none of the three is in the list, nothing is known there. Large tiles have a file of their own, small ones share one.

A `.bin` file is gzip (the reader brings its own inflate, about 60 lines, no DecompressionStream needed; the CRC-32 and the length at the end of the gzip data are checked). Unpacked, little endian:

| bytes | content |
|---|---|
| 4 | `TWLV` |
| 1 | version = 1 |
| 1 | n = number of tiles |
| n x 8 | x (u16), y (u16), length of the block (u32) |
| … | the blocks |

A block has nine byte streams, so that gzip finds equal things beside each other. It starts with nine varints (their lengths, 7 bits a byte, low part first, high bit = goes on); a block that is not used up exactly is refused. `u` = unsigned varint, `z` = signed (0 -1 1 -2 2 …). Positions count from the north-west corner of the tile (`TWLevels.origin(x, y)`, decimetres), chainages from the first point of the line in the tile.

| stream | content |
|---|---|
| 0 head | per line 3 bytes: class code; flags (bits 0-1 bridge 1 / tunnel 2, 2-3 one-way 1 / against 3, 4 ramp, 5 heights, 6 edges, 7 mouths); layer + 16. Then per deck 3 bytes: class code; bits 0-1 grid 0 / 32 / 16 / 8 m, bit 2 bridge; layer + 16 |
| 1 counts | u number of lines; per line u points, [heights] u runs, per run u knots; u stretches; [edges] three times u sections, per section u knots; [mouths] u mouths. Then u decks, per deck u area in m2, [grid] u columns, u rows |
| 2 x z | z: first point against the first point of the line before, then differences, 0.1 m. Decks: box (z z u u), corner of the plane (z z) |
| 3 height knots | chainage, z first against the end of the run before, then u; 0.25 m |
| 4 heights | z: first against the first of the run before, then differences; 0.02 m. Decks: height at the corner (0.02 m), slopes along x and z (1/1000), grid of what is left (0.02 m) |
| 5 bytes | per line its stretches: kind + 16 x source + 64 x confidence; per section of edges and walls its flags (1 left known, 2 right known, 4 / 8 the deck goes on to the neighbour on the left / right). Decks: kind, source, confidence |
| 6 ends | u: end of every stretch but the last, differences, 0.1 m |
| 7 places | knots of edges, walls, cross slope: z first, then u, 0.5 m; mouths z 0.1 m |
| 8 values | edges and walls z differences 0.1 m, cross slope z 0.25 %; mouths: floor z (0.1 m), height of the wall above the floor u (0.1 m) |

Heights between knots: monotone cubic after Fritsch and Butland (`Tile.tangents`, the packer uses the same formula: a knot only where the curve would be off by more than 0.03 m on railways and expressways, 0.04 roads, 0.05 footways, 0.08 stairs). Edges, walls and cross slope: straight lines between knots.
A line is cut 36 m outside the tile, so that both neighbours answer for the strip along the border with the same numbers.

Class codes: rail 0, subway 1, light_rail 2, monorail 3, tram 4, funicular 5, motorway 10 (+1 ramp), trunk 20, primary 22, secondary 24, tertiary 26 (+1 ramp each), minor 28, service 29, track 30, raceway / busway 31, footway 40, path 41, pedestrian 42, cycleway 43, corridor 44, bridleway 45, platform 46, steps 48.

## 9. Known errors and assumptions, with places (x, z)
### 9.1 Raised on the map, newer than the scan: heights assumed (src 3)
| Line or place | From x, z to x, z | Height in the data | Why |
|---|---|---|---|
| Keio Line, Chitose-Karasuyama to Sengawa (ways 93328187, 777012690) | -15675 1735 to -14165 1165 | 46.7 rising to 55.9 (track bed), about 9 m above the streets | under construction: the map shows the new viaduct, the scan the old line on the ground |
| Seibu Shinjuku Line at Higashi-Murayama (1410521784, 1410521785) | -27297 -8499 to -27033 -9504 | 84.3 in the station, falling to 69.7 | as above; piers and temporary tracks of the building site in the scan |
| Temporary Hino bridge (1252186557) | -32072 -328 to -32227 -33 | 71.6 to 73.3 | built after the scan, readings of its piers |
| THE LINKPILLAR, Takanawa Gateway | -2650 5050 | decks at floor numbers of the map | built after the scan |
| Shinjuku bus terminal, floor 3 and its ramps | -5980 -820 | floor 3 at 51.3, ramps 43.5 to 50.7 | below floor 4 |
| Cruise terminal (718029289 and piers) | 372 6924 to 550 6847 | 4.0 to 7.0 | not in the scan |

### 9.2 Never seen by the scan: floors and passages (src 1 to 3)
- Passages of underground stations and shopping streets: from the floor numbers of the map (4.7 m a floor below ground, 4.5 m above) and from their mouths; error a metre or two at each floor.
- Shinjuku bus terminal (-5980, -820): floor 4 measured (57.2), floor 3 at 51.3 and its ramps follow from the ramp between the floors; floor 2 = street bridge (44.5).
- Tunnels longer than 150 m: floor between the mouths interpolated; expressway and railway tunnels (C2 Yamate, metro lines) have no height far from the mouths (y = NaN, kind 7).
- Decks under a second deck or a roof: height from the ends and neighbours (kind 8 / 9, src 1).

### 9.3 Single places
Lines of the map that meet in one point although they lie on different levels (a lift, a missing stair, a slip of the map): the answer has a step there. The largest, inside Tokyo; all 134 are in `physics.ndjson` (`test: step`). Do not lead a car or a walker across a step.

| x, z | Step, m | What meets there |
|---|---|---|
| -43550 -11560 | 31 | parking tower, service ways 13931373xx / 13931374xx |
| -44395 -6031; -44488 -6013; -44725 -5964 | 24; 21; 17 | service ways of a factory on a slope |
| -58235 -14421 | 19 | stairs 1189487443 at a dam: head 293.5, foot 274; only the ends are seen in the scan |
| -2639 5813 | 17 | service way 33847393 / 522821290 |
| -2792 -1138 | 16 | footway 669241850 / stairs 669241849 (underground passage) |
| -5865 2499 | 13 | Shibuya: deck 261825937 at 27.1, stairs 742205312 at 14.4 |
| -25564 1610 | 12 | 172050737 / 699238172 |
| -52861 -13307 | 11 | path 153046350 / stairs 396901293 on a natural slope |
| -6106 -1216 | 10 | Shinjuku Station: passages 1417594288 / 1417594289 |
| -935 2885; -949 2883 | 9; 8 | footways 670561925, 670561921 (floor 3) / stairs to floor 4 |
| 2302 5717 | 9 | 381682017 / 1127507756 |

Wrong order, or two levels that cannot both be right (heights assumed or interpolated):

| x, z | What | In the data | Take instead |
|---|---|---|---|
| -9988 -239 | Honancho crossing: footway tunnel 982236207 under ring road 7 | 38.5 to 40.0, then 36.4, in the space of the road at 34.5 | closed portals; it belongs below 30 |
| -6568 2895 | Shinsen-cho: passage 60264924 against the tunnel of Tamagawa-dori | passage 30.3, road 28.1 | closed portals |
| -1348 -3031 | Korakuen: passages 667325075 and 667322752 | layer -2 at -11.5, layer -6 at -2.6 | underground, not drawn |
| 118 15191 | Haneda Airport Terminal 3: 677923183 (layer 2) below 678188403 (layer 0) | 13.6 and 21.7 | indoor, not drawn |
| -13337 -2634 | Ogikubo Town Seven: floors 2, 3, 4 | 55.2, 52.3, 50.7 | indoor, not drawn |
| -24138 5000 | Inagi: 1426222152 (layer 2) below the shop floor | 49.0 | indoor, not drawn |
| 2296 -3641 | Asakusa (Tsukuba Express): 1486329563 | -17.1 with layer 0 | slip of the map |
| 5975 3690 | footway 782375127 (layer 2) under the bridge 185899019 (layer 1) | 6.4 and 9.6 | as measured |
| 28 58 | Tokyo Station: 1458303022 (layer 0) | 12.65, everything beside it 5.9 | 5.9 |

Slips of the map where the data is right (the lines meet or cross there on one level by their marks, the scan shows two): 1374932400 (4810 8292), 1393137396 (-43563 -11588), 332805421 (237 -7376), 214779340 / 865972001 (-7185 1467), 653039557 / 172354493 (7702 3771), 750553949 / 6 (4898 1281), 633246923 (1974 -122).

### 9.4 Systematic
- Stairs: the line gives foot, head and landings of long flights, smooth between them: up to 0.35 m off a single step (95 %). Flights, steps and handrails come from the stairs data.
- Footways on wide decks follow the surface within 0.1 m; slopes across the deck (drainage 1.5 to 2 %) are not in the lines of footways.
- Edges: found on both sides for 86 % of the road decks and 43 % of the footbridges (roofs and trees hide the rest): `halfWidth` there.
- Parallel footways drawn on one line of the map (upper and lower deck, exactly the same course) are told apart by the layer only; without a layer the upper one is taken.
- A line of the map inside a building (indoor, corridor) has the height of its floor number: not for walking in this stage.

