# Notes on the code of the dressed buildings

The files in js/ are sent to every phone that switches the prototype on, so they carry one line per step only. The full descriptions stand here, in the order of the code.

## js/densemake.js

**`export const VERSION = 1;             // of the records (data/dense/*.json: v)`**

Dressed buildings (?dense=1): the calculation. From the walls of the city model and a record of data/dense/ it makes what is drawn instead of  
them: the walls again with metres on them, a table that says what is where on them, boards, large and small parts. Nothing is drawn or  
loaded here: plain numbers in, plain arrays out, the same in a worker (js/denseworker.js), on the page and in node.  
  
Frames: x and z in metres of the world, less the origin of the tile (t.ox, t.oz). y in metres above the lowest point of the building's own model:  
js/dense.js adds the height it stands at. A face of a building is walked from left to right as seen from outside: with the outward normal  
(nx, nz), right is (nz, -nx). On a face u runs to the right in metres from its left edge, v up from the lowest point of the model.  
All colours in the arrays are linear.

**`export const ZONE = { blank: 0, grid: 1, shop: 2, open: 3, soffit: 4, stair_down: 5, bars:`**

the words of a record → the numbers in the table. js/densemat.js draws by these numbers: new ones go at the end

**`export function open(pack) {`**

The buildings of a pack that can be used, each by itself from then on: the numbers of its materials and windows (mat, win) are replaced by what  
they stand for. A record that does not hold together, or with skip, is left out; a pack of another version gives none.

**`export function match(bld, recs) {`**

Which building of a tile is meant by each record: bld = t.bld (world metres). → Int32Array: number of the building, or -1.  
Every side of the box within 1.5 m, the height within 2 m, and the next best 1.5 m worse; otherwise none.

**`export function collect(parts, want) {`**

The walls of the buildings that are dressed. parts: the meshes of a tile, [{ pos, index (or null: three corners after each other), bid, skip }], skip: so many  
corners at the start are no building; want: Int16Array per building of the tile, its place in the job or -1.  
→ { n, pos, own, keep, gone }: n triangles, pos 9 numbers each (as they come, the outside counter-clockwise), own the place in the job of each;  
  per mesh: keep = its index without them (null: nothing to change), gone = the index of what was taken out (null: nothing).

**`export function facesOf(rec, ox, oz) {`**

The faces of a record ready to be compared with walls: per face its pieces with normal, distance and the u they start at, tile frame.

**`export function found(tris, faces) {`**

How much of the wall that the faces of a record describe is there (tris: its triangles): 1 all, 0 nothing.

**`export function faceOf(P, faces) {`**

The face a wall triangle lies on: P its 9 numbers → { face, seg } (numbers), or null. Normal within 12 degrees, all corners within 0.6 m of the plane, the  
middle within the piece (and, if the record says from where to where the face goes up, within that) with 0.5 m to spare; the nearest plane wins.

**`export function cut(tri, zones, up = [true, true, true]) {`**

A triangle cut at the borders of the zones of its face. tri = [u, v]×3, up[e]: is the end of side e (corner e → e + 1) the higher one of the two in the order  
everybody uses (js: `less`), zones [{ x: [u0, u1], v: [v0, v1] }], later ones lie over earlier ones.  
→ [{ zone (-1: none), p: [{ u, v, on, t }] }], convex pieces in the order of the triangle; on = bits of the sides of the triangle the point lies on, t = [t0, t1, t2]  
how far along each of these sides, always counted from its lower end, so that the triangle on the other side gets the same numbers.

**`const meet = (p, q, k, x) => {`**

where the side p → q meets u = x (k 'u') or v = x: on a side of the triangle calculated from that side's own ends

**`export function table(recs) {`**

The rows of the table for the records of a job. Row 0: plain grey. → { w, h, data, base: [row per record], zone: [per record, per face: [row per zone]],  
colour(hex, kind, cell) → the row of a part of one colour, add(row) → its number, done() → { w, h, data } as the program takes it, with the doors at its end }

**`function walls(rec, k, tris, faces, T, out) {`**

The walls of record k: tris = its triangles, [9 numbers, …]; T from table(). Calls out(pos ×3, n, u, v, row) for every corner.  
All cut points of a side are written down with the side first and then used by every piece that touches it.

**`const ends = new Map();`**

a zone that ends within 2 cm of the end of its face covers the wall to the end: no slivers from rounded numbers

**`const spot = (s, u, z) => [s.ax + s.dx * (u - s.u0) + s.nx * z, s.az + s.dz * (u - s.u0) +`**

A place on a face: u along it, z metres in front of it → [x, z] of the tile; s: the piece of the face.

**`function strips(F, u0, u1, z) {`**

From u0 to u1 in front of a face, cut at its folds: [{ s, u0, u1, a, b }], a and b lengthened or shortened so that two pieces z in front of the wall meet.

**`function quad(out, c, n, w, h, row) { for (const i of [0, 1, 2, 0, 2, 3]) out(c[i], n, i =`**

The four corners of a side, counter-clockwise from outside, its normal and its size → two triangles.

**`function block(out, F, [u, v, w, h], z0, z1, row, no = 'k', under = row) {`**

A box in front of a face: [u, v, w, h], from z0 to z1. no: letters of the sides to leave out (f front, l left, r right, t top, b bottom, k back); under: the row of its underside.

**`function beam(out, F, [u, v, du, dv], w, z, row) {`**

A square bar between two places of a face, r = [u, v, along u, up], w thick, its middle z in front of the wall: a brace, a piece of a lattice. Four sides, no ends.

**`export function boxes(rec, k, faces, T, out, low) {`**

Large parts of record k and the boxes behind its boards; out as for walls. low: nothing under 2 m.

**`function ring(out, p, faces, T) {`**

A glazed ring in front of the walls: path = [[x, z], …] its lower outer edge from `at`, left to right; h high, leaning out by `lean`, floor and roof as deep as `deep`.

**`const SHED = { edge: 0.65, over: 0.32, foot: 0.45 };`**

A glass house over the stairs of the underground, on the square in front of a building: at = its middle, s = [across, height, along], turn = where its open end  
looks. A flat roof that stands out, glass on a tiled foot, the stair down at the open end, a tower for the air on the roof over the closed one.

**`function pack(items, [W, H]) {`**

Places for the items (w, h in pixels) in a picture of at most px: shelves, highest first. → { w, h } or null if they do not fit; writes x and y.

**`export function boards(recs, faces, px) {`**

Boards and screens of the records (faces: facesOf of each). px: the picture may be so large, [width, height]. → { boards, plan } (see make)

**`export function make(job) {`**

All that is drawn for the dressed buildings of a tile.  
job: { ox, oz, n, pos, own (from collect), recs (from open, in the order of own), low, px: [width, height] of the letter picture at most }  
→ { bad: [places in recs] } when the walls of these buildings are not where the record says: the caller asks again without them and they stay published; else  
  { body: { n corners, pos ×3, nrm Int8 ×3, uv ×2, zone Uint16, own Uint16 }, table: { w, h, data Float32 ×4 }, small, boards, plan }

## js/densemat.js

**`import * as THREE from '../lib/three.module.min.js';`**

Dressed buildings (?dense=1): what they are drawn with. Three materials: the body (walls and large parts), the boards and screens, the small parts.  
Everything about the graphics card is here: which array becomes which attribute, the textures, the uniforms. js/dense.js only holds the results.  
  
The body reads what is where on a wall from a table (js/densemake.js: table; one row per zone) and draws it by calculation. No picture is involved,  
so nothing can stretch, and there is nothing to load. Every repeating thing (windows, bars, joints, slats) goes through twCov(): the share of the  
pixel that it covers. Close by that is a sharp edge, far away it is the mean colour by itself: no steps between levels, and no flicker.  
  window   sill, sides and head of a recess, seen under the angle of the eye; frame and bars; glass with blinds, the sky and a room behind it  
  room     one box behind the glass, hit by calculation: floor, ceiling with lamps, walls with shelves or pictures, one piece of furniture  
  door     leaves, shutter, stair down or an open front, on the sloping ground; drawn in the wall, not built  
Low quality (TW_LOW): no recess, no rooms, plain glass.

**`const ROOM = [`**

---- the kinds of rooms: rows that are added below the table of every tile, by number (a record's `room`: 0 office … 9 store, 10 a hall over a stair, 11 a porch)  
light: of a lit room · back: 0 bare, 1 shelves with goods, 2 pictures and screens, 3 curtains · lamps: 0 none, 1 rows of tubes, 2 spots, 3 panels  
box: the one piece of furniture: [from, to: share of the width, turned round where the door is on that side], [front, depth: m behind the glass], height, 1: goods on its front · item: width and height of a place on the shelves

**`float twCov(float x, float w, float f) {`**

share of a pixel, f wide, around x that lies in one of the bands [n, n + w). Before the bands get as narrow as two pixels it passes over into  
the mean: from there on a sharp pixel edge would beat against them (moiré)

**`float twSee(float f) { return 1.0 - smoothstep(0.3, 0.9, f); }`**

how much of a pattern may still be seen one by one: 1 while a pixel is a small part of it, 0 when it holds several

**`vec3 twMirror(vec3 d, float high, float pane) {`**

the sky, or the houses across the street, as the wall mirrors them (as on the other buildings: js/meshers.js)

**`vec3 twRoom(int kind, vec3 o, vec3 d, vec3 size, float seed, float lit, float dist, float `**

o: where the ray enters the room (metres from its lower left front corner), d: its direction, z into the room; pix: width of a pixel at 1 m

**`float span = shop || (rk > 0 && rk < 8) ? 0.0 : rk == 0 || rk == 9 ? 3.0 : 1.0;`**

behind the front of a shop: one room as wide as the zone; in an office three windows share one; a home or hotel room has one

**`float pale = smoothstep(0.12, 0.34, dot(t7.rgb, vec3(0.3, 0.6, 0.1)));`**

the glass itself: its colour, what is behind it, and the sky in it  
(by day a room above the street is far darker than the street; milky and very pale panes let nothing through)

**`const bodyMaterial = () => { const m = material('body', { shadowSide: THREE.FrontSide }, p`**

(its front sides throw the shadow, not the backs as usual: under a canopy that is 20 cm thick the sun would shine through on the uppermost hand's breadth of the wall)

**`const boardMaterial = () => material('board', { polygonOffset: true, polygonOffsetFactor: `**

(blended, not by coverage: single letters keep smooth edges from afar, also where the canvas has none. Boards are opaque, so the order does not matter)

**`export function tableTexture(t) {`**

The table of a tile as a texture without filtering: row = zone, js/densemake.js TEXELS wide; the kinds of rooms follow below.

**`export function smallMesh(cap) {`**

One mesh with room for `cap` small parts, for all tiles together: mesh.userData.data takes SMALL_N numbers for each (at: x and z from mesh.position).

**`let made = null;`**

One material of each kind, made once: their programs are prepared behind the title (js/programs.js).

## js/densetext.js

**`const FONT = "'Hiragino Sans','Hiragino Kaku Gothic ProN','Noto Sans JP','Yu Gothic','Meir`**

Dressed buildings (?dense=1): the letters of their boards, painted with the fonts of the device into one picture with a single channel (0 board, 255 letter).  
The colours are not in it: the corners of a board carry them (js/densemat.js). Runs in js/denseworker.js, or on the page where no worker can paint.  
  
A plan (js/densemake.js: boards) is { w, h, items: [{ x, y, w, h, lines: [text], dir: 'h' | 'v', f: 'b' | 'r' }] }: rectangles in pixels from the upper left  
corner of the picture, the text to be fitted into each. Every text comes from a record; nothing is added to it and nothing left out.  
Letters differ from device to device, so every text is measured here: too long for its board, it is squeezed to 0.72 of its width at most, then set smaller.

**`function along(g, it, text, w, h, high) {`**

One line along a strip of w × h with its middle at 0, 0 (the context is moved there). high: share of the strip's height that the letters fill.

**`let px = h * high / Math.max(m.up + m.down, 62) * PROBE, sx = 1;`**

(kanji and kana fill their square, capitals only two thirds of it: both may fill the board alike, but a line of small letters keeps to its size)

**`let y = -many * step * sy / 2;`**

(a word in Latin letters stands on one line with the rest: every letter by its own middle, the height by the capitals)

**`const lies = (it, text) => (typeof it.turn === 'boolean' ? it.turn : !JA.test(text) && (/[`**

Down a board, but in Latin letters that nobody would set one under the other: the whole line lies on its side.

**`export function* lettersHere(plan) {`**

The same on the page, a generator that yields after every item (js/step.js); its value is the picture, or null.
