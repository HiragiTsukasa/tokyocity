# DESIGN: dense facades (final, merged from A and B)

2026-12-29 UTC. For the builder. Read with CODEMAP.md. Line numbers are those of `rally/ref` (published, `?v=9`).
Marks: **[code]** seen in the code today · **[data]** read today from `dense/inv` · **[calc]** calculated · **[guess]** assumption, to be replaced by a prototype figure. Nothing of this design has run yet.

## 0. The decision

**A's run time with B's offline decisions.** The browser keeps the city data's own wall triangles and gives them new coordinates (no new walls are shipped). Every *decision* (counts, colours, positions, what a missing value becomes) is made offline by a baker that can stop with an error.

| Point | Taken | Why |
|---|---|---|
| Wall shape | A: re-dress the model's own triangles | No gap at the roof edge is possible; works for both editions; B's clean-face step was its own first worry |
| Face frames | B: found offline, shipped as a line on the plan | Already produced by the inventory: planes of 8 m² and more hold 93 to 98 % of the wall area of the five large uncut buildings [data] |
| Decisions | B: baker, hard rules, no guessing on the phone | Errors are found before publishing |
| Windows, joints, rooms | A: one shader, averaged by calculation | Sharp near, calm far away, no image, nothing can stretch |
| Wall finishes | A: from numbers, no texture layers | Saves 7 MB and a painting step; add layers only if the pictures look too plain |
| Hiding walls | A: a new index without them | `_compileDone` (plateau.js:2639) copies the draw range onto a *new* index [code]: B's "hidden at the end" would break there |
| Unseen sides of a chosen building | A: same material, windows by rule | A building half photo, half clean looks broken; data-saver phones have no photo at all |
| Worker | B: an own one, only with the switch | Published worker files stay untouched; the helper is busy at the start |
| Small parts | A: one instanced box mesh | One draw call for the block |
| Letters | A now (painted on the phone, one channel), B later (baked glyphs) | Needs no download or permission; the record stores text, so the change does not touch the data |
| Data file | JSON now, binary later, same fields | Readable while building |
| Walk-in rooms | Neither, not now | Needs world, camera and collision work |

**Scope, by how much of the view from the crossing each building fills** (inventory weight `solid`) [data]:

| Round | Buildings (label, tile/number) | Weight | Note |
|---|---|---|---|
| 1 | B27 MAGNET (503/18), B23 Q-FRONT (518/63), B10 駅前ビル (518/26), B18 (518/57) | 0.72, 0.61, 0.42, 0.20 | together about 80 % of the summed weight; not cut |
| 2 | B24 (518/62), B04 (503/6), B03 (503/22), B26 (503/11), B17, B06 | 0.05 or less each | simple sheets |
| 3, only if time is left | B07 (518/65), B01 station (503/2) | 0.15, 0.14 | **cut open over streets** (`t.cut` holds 518/65 and 503/2, 5, 8 [data]); stay published at first (`"skip": true`) |

Labels come from the sorting of the inventory and can change if it is run again: freeze the inventory before the first bake; the pack uses box and building number, never a label.

Two facts from the data that both designs missed or only touched:
- **The model floor is not the pavement.** At B27 the floor lies at 14.6 m, the ground at 14.9 to 16.4 m; at B24 15.6 against 15.7 to 17.8 m [data]. Doors and shop fronts must be placed from the ground at that spot (`foot`), or up to 2 m of them are buried.
- **Four map houses with generic shop fronts** stand on the squares in every comparison picture (`inv/looks.jpg`). OSM: ways 142438895, 142438894, 155807211, 155807210, one storey, no use. See step 5.

## 1. Data

### 1.1 Sheet (what the reader writes; never published)

The draft format of the brief stays valid. x from the face's left edge, y from the ground. Additions, all optional:
- `"face"` may be a list (`["F1","F3"]`) for a front made of several flat pieces (curved or folded): x runs on across them.
- zones: `x0_m`, `x1_m` (default: whole face); `to_m: null` = up to the roof edge; later zones cover earlier ones.
- `window`: `depth_m`, `panes: [across, up]`, `spandrel: {h_m, color}`, `blinds` 0..1.
- signs: `lines: ["…","…"]`, `dir: "h|v"`, `depth_m`, `text_ok: false` = board without letters (**never invented words**).
- `rooms: [{x0_m, x1_m, storey, template, sign}]`: one building has many tenants; replaces the single `interior_template` where known.
- `src` per zone, sign and entrance: `photo | model_texture | map | rule | person`, and `date` of the photo.
Width and height always come from the model. If a photo disagrees, the reader says so in `unknown`.

### 1.2 Pack (published): `data/dense/16_<x>_<y>.json` and `data/dense/index.json`

Map tiles of zoom 16 (about 500 m). A building belongs to the tile of its inner point. `index.json` lists the tiles that exist, so no missing file is asked for. No source, photo name or reader note goes in.
Example (format only, values are made up):

```json
{ "v": 1, "set": "13113", "edition": "2025",
  "mats": [ { "m":"metal_panel", "c":"#9aa0a8", "j":"#7d838b", "mod":[1.2,0.9], "jw":0.02 } ],
  "wins": [ { "w":[0.72,0.55], "sill":0.24, "deep":0.18, "frame":"#40444a", "fw":0.05, "panes":[2,1], "tint":"#31485a", "blinds":0.3, "sp":null } ],
  "buildings": [ {
    "id": "13113-bldg-0000", "at": [-6040.0, 2380.0], "box": [-6055.0,2362.0,-6020.0,2391.0], "h": 34.2,
    "base": "#8d929a", "seed": 17, "rest": { "mat":0, "win":0, "cell":[3.2,3.9] },
    "faces": [ { "path": [[-14.1,9.8],[14.2,8.9]], "foot": [0.3,0.9],
      "zones": [ { "x":[0,28.3], "v":[0.3,4.9], "k":"shop", "mat":0, "win":0, "cols":5, "rows":1, "room":2, "src":0 },
                 { "x":[0,28.3], "v":[4.9,31.2], "k":"grid", "mat":0, "win":0, "cols":9, "rows":7, "room":0, "src":0 },
                 { "x":[0,28.3], "v":[31.2,34.2], "k":"blank", "mat":0, "src":3 } ],
      "doors": [ { "x":12.0, "w":3.0, "h":2.8, "k":"glass_auto" } ],
      "signs": [ { "t":["…"], "d":"h", "r":[3.0,5.3,8.0,1.2], "k":"fascia", "fg":"#ffffff", "bg":"#c22222", "lit":1, "z":0.2 } ],
      "screens": [ { "r":[2.0,9.0,20.0,12.0], "p":1 } ],
      "parts": [ { "k":"canopy", "r":[0,4.5,28,0.4], "z":1.5, "c":"#777777" },
                 { "k":"ac_unit", "zone":1, "every":[1,1], "at":[0.5,0.05], "c":"#d8d8d4" } ] } ],
    "roof": [ { "k":"billboard_frame", "at":[3,-2], "turn":90, "s":[12,5,0.6], "c":"#666a70" } ] } ] }
```

- `at` = world position; `path`, `roof.at` = metres from it. The path runs left to right as seen from outside, so the outside is on the right hand when walking it (outward normal (nx, nz) → "right as seen from outside" = (nz, -nx)). Two points = flat; more = folded or curved.
- `v` and all heights in the pack = metres above the **model's floor**. The baker has converted: v = foot at that x + sheet y. `foot` = ground at both ends above that floor.
- `src`: 0 photo, 1 model texture, 2 map, 3 rule. Used only by the debug tint.
- `room`: 0 office, 1 shop, 2 cafe/restaurant, 3 convenience/drugstore, 4 books/media, 5 fashion, 6 electronics/games, 7 lobby/bank, 8 hotel/home (curtains only), 9 store/closed.
- A record with only `id, at, box, h, base, rest` is complete. That is how the other 2.8 million buildings use the same code.
- Size: 1.5 to 2.5 KB compressed for a fully read building [guess]; prototype pack 15 to 30 KB.
- **Later binary form**: gzip of small tables in the style of `data/struct`: head (magic, version, lengths), string table, `mats` and `wins` shared per file, fixed-size records for zone (24 B), sign (24 B + text), part (16 B), building (18 B minimum). Same fields. Not in the prototype.

### 1.3 Which building is meant

- Offline: `uro:buildingID` from the batch tables (`inv/bt_*.json`), checked by box and height. Whether it survives a new data year is **not verified**.
- In the browser there is no number that lasts (CODEMAP 1). Take the `t.bld` record with the smallest sum of |box side differences| + |height difference|; accept if each side ≤ 1.5 m, height ≤ 2 m and the second best is ≥ 1.5 m worse. Otherwise: leave the published building alone.
- New edition of the city data: a later `refit` tool pairs by number, then by outline; changed by over 5 % = read again. Until then the rule above keeps the game safe.

## 2. Offline steps

Folder `.github/dev-tools/dense/` (not deployed). Steps 1 and 2 exist as the inventory job (`dense/inv`, `dense/faces/*.jpg`).

| # | Step | Result |
|---|---|---|
| 1 | Shape: walls → planes, visible or not from the crossing, storeys, use, ground line | F list per building with frame (u0, u1, y0, y1, normal, offset) |
| 2 | Straightened cut-out of the model's own photo; measured colour and rhythm; names from OSM and map tiles | working pictures and hints, never published |
| 3 | Free photographs (Commons), slowly, licence and author noted; none enters the game | photo list per face |
| 4 | AI reader fills the sheet | `dense/sheets/<label>.json` |
| 5 | `bake.mjs`: sheets + inventory → pack | pack + `bake.log` with every rule-made value |
| 6 | `look.mjs`: each baked face drawn straight on beside cut-out and photo; a second reader lists the differences | one or two correction rounds |

Baker rules. **Fill:** no window data → measured rhythm if its strength is "high" or "medium", else storeys × 3.2 m bays; no colour → measured colour, else OSM `building:colour`, else grey by material; no trade → `usage` of the city data.
**Colours** are wall colours in even daylight: median of two photos or more, corrected on white road paint, limited to 4 to 85 % reflectance.
**Stop with building and face named if:** a zone or board leaves the face (projecting signs excepted); a zone overlap is not intended; a window crosses a storey floor; a door is not on the ground line, narrower than 0.8 m or in a hidden face; a canopy underside is below 2.8 m or a projecting sign below 3.0 m over the ground; a sign's trade and its room disagree; `rows` × storey height differs from the zone height by over 12 %; a triangle or picture limit (5.2) is passed.

## 3. Run time

### 3.1 Files

| File | Task |
|---|---|
| `js/dense.js` | started by the switch: pack, matching, taking walls out, meshes, distance, compare button |
| `js/densemake.js` | pure calculation, no three.js, no page: walls + record → arrays, table, part list, sign layout. Used by the worker **and** by node (tests, `look`) |
| `js/densetext.js` | paints boards on a canvas; own copy of the font list and the turned characters of `signs.js` (not exported there) |
| `js/denseworker.js` | runs the two above away from the page thread; ends itself after 20 s without work |
| `js/densemat.js` | the three materials |

`densemake.js` functions: `match(bld, B)`, `collect(...)`, `faceOf(tri, faces)`, `cut(tri, zones)`, `table(record)`, `boxes(parts)`, `small(parts)`, `boards(signs, pxPerM)`. Without a worker or OffscreenCanvas the same functions run on the page in 3 ms pieces (`js/step.js`).

### 3.2 Hooks in published files (all are one test of an undefined field without the switch)

| Place | Line | What |
|---|---|---|
| `js/main.js` | between 275 and 276 | `if (qs.get('dense') === '1') { try { G.dense = await (await import('./dense.js?v=9')).start(G); G.plateau.dense = G.dense; } catch (e) { G.dense = null; } }`; `start` only sends off the request for the pack and does not wait (the wait is in `ready`) |
| | 96 | `if (G.save && !G.dense)`: the automatic step-down **saves** the lower quality [code]; a slow preview must not change the normal game |
| | after 145 | `if (G.dense) guard('dense', () => G.dense.update(dt))` |
| | 161 | `coming()` also returns `G.dense.materials()` |
| `js/plateau.js` `_applyStep` | 694 | inside the braces, between `p.built = this._build(t, p.m);` and `return true;`: `if (this.dense) this.dense.take(t, p);` (match, copy walls, send to the worker; if the pack is still on its way, the first `ready(p)` after its arrival does this) |
| | before 703 (`_groundToCome`) | `if (this.dense && !this.dense.ready(p)) return false;` The queue goes on with the next tile. When the answer is there: walls out, meshes ready. **Must be before `_preseat` and `_preopen`**: the latter caches the triangle lists |
| | after `this._seat(t, true)` (727) | `if (this.dense) this.dense.placed(t, p)`: meshes into `t.group`, heights from `t.seat` |
| `_clearMeshes` | 835 | `if (this.dense) this.dense.cleared(t)` |
| `_discard` | 818 | `if (this.dense) this.dense.dropped(p)` |
| `js/props.js` | after 1551 | `if (wl && wl.b && this.G.dense && this.G.dense.owns(wl.x, wl.z)) continue;`: no second shop sign on a dressed building |

Re-check the line of each statement in the builder's checkout; the statement text decides, not the number.
`update()` also compares `t.rev` (raised by `_seat`, 1312) and shifts the dense corners by the change of `t.seat[i]`; it copies `t.fade` to the dense materials while the tile dissolves in.

### 3.3 One tile, step by step

1. **take**: match boxes; for matched, unskipped buildings that are not in `t.cut` gather wall triangles (|normal y| < 0.35) from the photo groups and the plain mesh. Positions are still relative to the building's own floor here [code]. Copy to the worker (100 to 300 KB).
2. **worker**: triangle → face: normal within 12°, plane within 0.6 m, middle within the path ± 0.5 m; nearest plane wins. u along the path, v = height. Cut at zone borders, each cut point calculated from the edge's lower-coordinate end so that neighbours agree. Triangles on no face → `rest` (small returns under 1 m wide → plain wall, no windows).
3. **walls out** (page, one step): photo mesh: new index without them. Plain mesh (no index): new index = 0,1,2… for the reserved foundation part (`skirt × 6`), then the kept triangles, so the draw range of `_skirt` (1392) stays right; `_compileStep` handles an indexed plain mesh [code]. Keep the removed list `W_k`. Set `m.skc[i]` to `base`.
4. `_preseat`, openings and swap run as published. `placed` adds `t.seat[i]` to the dense corners **once**; `_preseat` only moves `B.meshes`.
5. No answer after 4 s (pack and worker together): tile appears as published, one line in the console; tried again at its next build.

Dense meshes stay out of `t.meshes`, `t.bids`, `t.texs` (parallel arrays). They are children of `t.group`, so "models off" hides them too.

**Compare without rebuild:** extra meshes with the tile's *current* attributes and material and `W_k` as index (old corners keep their numbers after `_compileStep` [code]). Made at the first press. Trap [code, three.js r160]: `geometry.dispose()` also deletes the shared corner buffers. So these geometries are only hidden, never disposed alone; dispose them together with the tile's meshes, and make them again when `mesh.geometry` has changed.

### 3.4 Body mesh and table

One mesh and one material per tile (own table and own fade, same program through `customProgramCacheKey`). Corner = 28 bytes: position 3 × float, normal 3 × int8, u and v 2 × float, zone uint16, building uint16.
Table = RGBA32F texture without filtering, 8 texels per zone, WebGL2 only (otherwise the switch does nothing):

| Texel | Content | Read in |
|---|---|---|
| 0 | kind, material, origin u, origin v | corner |
| 1 | cell width, cell height, window share w, h | corner |
| 2 | sill, depth, frame width, panes across + up / 16 | corner |
| 3 | joint module w, h, joint width, seed | corner |
| 4 | wall colour, room kind | pixel |
| 5 | joint or second colour, blinds | pixel |
| 6 | frame colour, share of lit rooms | pixel |
| 7 | glass colour, room depth | pixel |

Doors: rows after the zones; a shop zone names its first door row and count (up to 4); the pixel program looks at them only in shop zones. `foot` stands in the same extra row (plinth along sloping ground).

### 3.5 Wall program (patched `MeshLambertMaterial`, so sun, shadow, fog and title act alike)

- **Averaged pattern**, for windows, joints, tiles, fins, bands: `I(x,w) = floor(x)*w + min(fract(x),w)`; `cover = (I(x+f/2,w) - I(x-f/2,w)) / f` with `f = max(fwidth(x), 1e-4)`, x unbroken (never `fwidth(fract())`). Far away it becomes the mean colour by itself: this **is** the distant level of detail.
- **Depth**: the view ray is moved on by `deep`; outside the opening = reveal in shade, inside = frame, bars, glass. Off when `deep` is under a pixel.
- **Glass**: the published sky reflection and blinds (meshers.js:114-173, few lines copied; do not patch `buildingMaterial()`, the whole city shares it).
- **Room**: section 4.
- `twFade` dissolve as in `photoMaterial` (205).
- `TW_LOW`: no depth, no room, flat glass.

### 3.6 Materials, first version

| Name | Drawn as | Parameters |
|---|---|---|
| `glass_curtain` | windows 0.95 of the cell, thin bars, spandrel band | module, bar colour, glass colour, spandrel |
| `metal_panel` | wide joints, slight tone change per panel, brighter at a flat angle | module, joint |
| `tile`, `brick`, `stone` | joints, tone change per piece | module, joint colour and width, offset rows |
| `concrete`, `stucco` | faint noise, panel joints if given | grain |
| `louver`, `fins`, `mesh` | bands with angle-dependent dark | spacing, share, direction |
| `shutter` | fine horizontal bands | spacing |
| `plain` | one colour (parts, soffits) | - |

### 3.7 Parts, first version

Large (in the body mesh, cast shadow), all boxes of 4 to 6 sides:

| Part | Parameters |
|---|---|
| `canopy` | r (x, v, w, h), depth, colour, soffit lamps yes/no |
| `sign_box` | r, depth, side colour (made from the sign) |
| `slab` / `balcony` | r, depth, front `solid | bars | glass`, height of the rail |
| `column`, `arcade` | x, width, depth, height, spacing |
| `parapet` | height, thickness, colour |
| `billboard_frame` | place, turn, size, legs |
| `plant_room`, `water_tank` | place, size, colour |

Small (ONE instanced box mesh for the block, no shadow, nearest first, refilled after 12 m of walking in 1 ms pieces): `ac_unit` (size, fan drawn by the program), `frame` (standing-out window frame), `rail` (posts and bar), `pipe`, `lamp`, `handle`, `fin`, `antenna`, `fire_stair` (storeys; landings and flights as boxes).
Drawn, not built: door leaves, handles' gap, shutters, `stair_down` as a dark sloping recess, `open` as a recess of 1 m. Nothing below 2.8 m over the ground stands out more than 0.3 m, and parts within 1 m of the camera are left out: the camera does not know them (CODEMAP 7). Collision stays as published.

### 3.8 Signs and screens

- One mesh and one material per tile. Letter picture with **one** channel, painted in the worker; colours are in the corners: colour = mix(board, letters, mask). Lit boards: self-light 0.22 as on the published ones, up to 0.6 for `lit`.
- Each board gets a rectangle by its real size: letters 32 to 128 px high, more for those near the pavement; if the sum does not fit, all shrink alike. The text is always fitted to the board on the device (width squeezed to 0.72 at most, then smaller letters), because letter shapes differ between phones. Vertical text turns long marks and brackets (`ROT_CH`).
- Fonts: device fonts (`FONT` of signs.js); kinds: bold (default), regular. No round or brush style yet.
- Several colours in a sign = one quad per line. Logos: only the board in its colours, no artwork.
- **Screens**: same program, kind 1: slow fields and bands of colour from formulas and time, 4 patterns, dark frame, no picture, no advertisement. With `prefers-reduced-motion`: standing still.
- Later: baked glyph shapes, one quad per letter, one font for all devices (needs one permitted font download).

### 3.9 Distance and quality

| | low | mid | high |
|---|---|---|---|
| Depth and rooms | none | to 60 m | to 100 m |
| Large parts | 2 m and more | all | all |
| Small parts | 300, to 20 m | 1,200, to 45 m | 4,000, to 80 m |
| Letter picture | 1024² | 2048² | 2048² |
| Dense shadow | none (as published) | body | body |

Body and signs come and go with their tile (335 / 435 / 575 m).

## 4. Rooms behind glass

- Drawn by the wall program: the ray behind the glass runs into a box. Width = the window cell or the span of the `room`; height = storey minus 0.4 m; depth 4 to 8 m, at most half the building. First hit = floor, ceiling with lamps, side or back wall; beyond the distance limit one mean colour.
- **It cannot contradict the outside**: windows, storeys and doors are the same numbers. The kind comes from the sign's trade (checked by the baker).
- One kind = colours of floor, wall, ceiling, lamp pattern, a shelf or picture band on the back wall, and **one** box in the room (counter, rack row, table row) hit by calculation, placed away from the door. That gives real parallax at no triangle cost.
- Homes and hotel rooms: curtains only. No plans.
- Later: real boxes for the nearest shops, then walk-in (gap in `segs`, cleared footprint, floor, ceiling, camera). Same `room` record.
- Say in the report: rooms are plausible, not the real shops.

## 5. Switch, compare button, limits

### 5.1 Switch
`?dense=1`. Example: `?dense=1&lat=35.6595&lon=139.7005`. Not stored. Without it: no request, worker or program of the dense part.
Button `試作 ⇄ 公開版` in `#topright-row` (index.html:84), made by dense.js, its label names what is shown now. It swaps in one frame at the same place and light; published shop signs of the one to four cells follow within about a second (`props.regenerate`). Beside it `公開版で開く` = the same place without the switch: the exact comparison.
Debug: `densesrc=1` tints by origin (photo / model texture / map / rule): the honest picture of "what could be read". `densefps=1` shows ms per frame in both states, for the owner's phone.

### 5.2 Limits against the published game (Shibuya, phone picture, mid: 85 calls, 277,000 triangles)

| | Expected [guess] | Stop limit |
|---|---|---|
| Draw calls | 2 bodies + 2 signs + 1 small parts = 5, + 2 in the shadow | 8 |
| Triangles | cut walls +4,000, large parts 5,000, small parts 14,400, boards 1,000 = +24,400 | 27,700 (10 %) |
| Graphics memory | letters 5.6 MB, meshes and tables 1.5 MB | 18 MB; low 7 MB |
| Download | code about 15 KB, pack 15 to 30 KB | 100 KB |
| Page thread | match, copy, walls out 3 to 8 ms per tile build on a phone; under 0.2 ms per frame | no step over 8 ms |
| Arrival | under 0.3 s more | 10 % |

Over the limit, in this order: small parts to 800, rooms to 25 m, no depth. **The cost per pixel cannot be measured here (no graphics card): the owner's phone decides, after step 2.**

## 6. Test plan

1. **Without the switch = published**: `pix.js cmp` on its fixed views (no difference beyond that of two published runs), `meshsame.mjs`, `hints.mjs`, no request with "dense", no console error.
2. **Same views, both states** (button), 390 × 844 and 1350 × 900, mid, noon as published:
   - crossing 35.6595, 139.7005, headings 0, 45 … 315 (as `inv/looks.jpg`);
   - about 5 m and 25 m in front of the shop fronts of B27, B23, B10, B18;
   - 150 m away on the station side (35.6580, 139.7016); one steep view upwards.
3. **Against photographs**: for 4 to 6 photos stand at the photo's place and heading, picture beside picture. Count per building: right / wrong / not visible for storeys, window columns, signs (text, place within 1 m), wall colour, entrances. This table is the answer to "what could be read".
4. **Straight-on**: `look.mjs` face beside cut-out.
5. **Behaviour**: walk 200 m → 3 m → 200 m (walls never return, no flicker); lite 0 and 1; quality change; models off and on; button during loading, and after the tile was rebuilt; wrong box in the pack → published building; broken or missing pack → published game; no worker → same result.
6. **Numbers** with and without the switch: `run.js` (start, memory, triangles, calls), `account.js`, longest step. Final timing only by the coordinator on a quiet machine.
7. **Node tests** of `densemake.js`: wall area before = after cutting (0.1 %), no triangle lost, every cut point shared, u to the right as seen from outside, all four round-1 buildings from `dump.json`.

## 7. All of Tokyo (2.8 million buildings)

All rows are assumptions until the prototype has logged time, pictures and tokens per building.

| Class | Buildings | Source | AI per building | In total |
|---|---|---|---|---|
| R1 read, two readers | 2,000 to 5,000 | several free photos | 55,000 to 140,000 tokens, 3 to 8 min | 0.1 to 0.7 billion tokens |
| R2 read, one reader | 10,000 to 30,000 | at least one free photo | 20,000 to 40,000, 1 to 2 min | 0.2 to 1.2 billion |
| R3 quick look | 50,000 to 150,000 | model texture + names | 4,000 to 10,000, 20 to 60 s | 0.2 to 1.5 billion |
| R4 measured | 250,000 to 450,000 | model texture | none | - |
| R5 by rule | about 2.2 to 2.5 million | use, storeys, size | none | - |

- **AI**: 0.5 to 3.4 billion tokens; 550 to 4,200 reader hours = 1 to 9 days with 20 readers at once, usage limits not counted (they probably decide).
- **Machine** (4 cores): faces and rules 4 to 16 core hours, measuring 4 to 90 core hours: about 2 to 27 h.
- **Photographs**: 26,000 to 190,000 files at 5 to 7 s each = 1.5 to 15 days, searches not counted; the host already answered "too many requests" today.
- **City data**: 3 to 6 GB without photos, 15 to 30 GB with; ward by ward (3.5 GB of disk free here).
- **Published data**: R1+R2 12 to 52 MB, R3 12 to 60, R4 15 to 54, R5 40 to 45 = **about 80 to 210 MB**, about 7,000 files (today `data/` holds about 18 MB). One arrival: 0.2 to 1.5 MB. Finished walls for every building (B) would have been 1.3 to 2.5 GB.
- **Possible gain**: buildings no longer need their photos. README: 46 to 83 MB per arrival with photos, 13 to 44 MB without.
- **Honest summary**: about 1 % of the buildings can be rebuilt from photographs, about 10 to 20 % get measured colours and rhythms, the rest is typical, not true.
- Order: Shibuya centre → 20 to 30 station areas (R1, R2) → R5 for everywhere → R3 and R4 ward by ward.
- To change for it: binary pack, work inside `plateauworker.js` (it has the triangles already), baked glyphs, parts for the nearest 60 buildings only.

## 8. Limits, and what the owner decides

Stays inaccurate: sides without a photo (rule); lowest two storeys where no street photo exists; signs ±0.3 to 1 m; colour right in tone, not exact; depth is added, not measured; perforated, folded and free forms become similar patterns; dates are mixed (city data 2025, photos of any year, shops change monthly); small print, logos, adverts absent; the edge to the second row stays visible; station and Mark City side stay published at first; roofs keep their photo.

Decisions:
1. Real shop and building names as plain letters (now: yes), or only large buildings, or invented names?
2. Screens: moving neutral colour (now), or dark?
3. Which photo sources besides Wikimedia Commons? This decides the size of R1 and R2 more than anything else.
4. Is "typical, not true" acceptable for 80 to 90 % of the buildings?
5. Newest photo per building, or one date for the city?
6. After a roll-out: drop the photo walls ward by ward (one style, less download) or keep a mixture?
7. 80 to 210 MB through this repository and FTP, or another place?
8. One permitted download of an open-licence font (same letters on all phones)?

## 9. Build order

Elapsed time for one agent as builder. Writing the code takes minutes; browser runs (one at a time on this machine, up to 4 minutes, with a queue) and corrections fill the time [guess]. Sheets are read in parallel. The two halves of step 1 and of step 2 may go to two agents.

| Step | Hours | Content | Done when |
|---|---|---|---|
| 1 | 2 to 3 | Switch, hooks, take, walls out, compare button, with plain grey walls; `densemake.js` faces, cutting, table + node tests. **First run:** list `t.cut`, count wall triangles, check that 0.35 catches walls and no roofs | four buildings swap in lite 0 and 1 and after sharpening; test 1 passes |
| 2 | 2 to 3 | Wall program, materials, depth; low version; `bake.mjs` for zones, one hand-made sheet | B23 convincing at 5, 25 and 150 m, no shimmer. **Coordinator: preview to the owner's phone for pixel cost** |
| 3 | 2 to 3 | Boards, letters, screens, sign boxes, canopies; all four sheets in, baker rules on | names readable from the crossing; no baker stop left. **First result worth showing** |
| 4 | 2 to 3 | Shop zones, doors, rooms, small parts, roof items; round-2 buildings | ground floors convincing from 5 m; within 5.2 |
| 5 | 2 to 3 | Two correction rounds against photos; the four map houses; full test plan; pictures and tables | section 6 complete |

**Together 10 to 15 hours**, about a day.

Map houses (step 5): only if a photograph shows what stands there. Hide them by letting the push in `_refreshCell` (plateau.js:1517) give 1 when `this.dense && this.dense.hides(b)`: value 1 hides, and the footprint still blocks [code]. Then build the real thing from parts at the same outline. If unknown: leave them and say so.

Can wait: binary pack, glyphs, B01 and B07, walk-in, furniture boxes, `refit`, second-row buildings.

Fallbacks: hairlines at corners → give both neighbours the same cut heights; faces matched badly on one building → its walls go to `rest` with the base material; letters too soft → second picture for boards wider than 8 m on high.

## 10. Least sure

1. Pixel cost of the wall program on a real phone.
2. How many buildings outside the centre have a usable free photograph.
3. Whether window rows stay calm across the small steps in the model walls (60 to 250 planes per large building).
