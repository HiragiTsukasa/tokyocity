# Rooms and frame: what the long comments of js/dense.js, js/denseplan.js and js/denseroom.js said

(The files of the game carry the first words only, because every visitor with ?dense=1 loads them. The insides of the outsides: CODE-NOTES.md.)

## js/dense.js

- `import * as THREE from '../lib/three.module.min.js';`: Dressed buildings: the walls of some real models drawn anew from materials and parts instead of their photographs, for looking at the difference. Only with ?dense=1 in the address; js/main.js loads this file then, and js/plateau.js and js/props.js ask it at the places where they hold G.dense or this.dense. Without the switch none of this is there. Whatever goes wrong here (no data, no worker, a building that is not the one described) leaves the published building as it is.  The way of a tile: when its meshes have been built (take), the buildings that data/dense/ describes are found by their box and height, and a copy of their walls goes to js/denseworker.js (js/densemake.js: make). The tile waits for the answer (ready), at most WAIT_MS. Then the walls are taken out of its meshes (a new index without them) before anything else looks at these, and the new ones come on screen together with the tile (placed). Collision, roofs, foundations, openings: all as published. For comparing, the walls taken out are kept as an index into the same corners: see _look.  ?densesrc=1 tints the walls by where their look comes from, ?densefps=1 shows the time per frame with either look.
- `function lift(P, own, by, v, lo, hi) {`: corners from the v-th on, up by what their building moves; their box grows with them
- `_quiet()`: asking the driver about a program (LINK_STATUS, the info log three.js reads at the first use) stopped the page for 300 to 430 ms while the card was still at work on what had been drawn before it: a mark (fenceSync) is set and only when it has been passed the next program is asked for or drawn with. After 60 looks it goes on in any case.
- `takes(R, tex)`: does the graphics card take this picture? (what was refused would be drawn black). `_made` sends table and letters one in a step and asks for errors only when `_quiet()`: asking at once waits for the card. An error found there may be somebody else's, so the pictures are then sent once more, alone; refused again = the published look for the rest of the visit.
- `class Guarded {`: What the camera asks while he is in a room: js/denseroom.js Eyes. When that throws, the rooms are given up and the published game answers.
- `function fewer(off, gone, bid) {`: The table of a mesh that says which triangles belong to which building (js/plateau.js _tris), when the triangles `gone` have been taken out of it
- `function wallsFor(t, F, x, y, z, R) {`: The published walls of its dressed buildings for the camera (js/camera.js Faces), whichever look is shown, and what the dressed look puts before them: outside it keeps clear of them as ever. While the rooms answer for it, it may look through an open door: then they are left out.
- `for (const m of [this.body, this.boards]) {`: (and of what is drawn: awnings, blinds and signs that stand out from the walls)
- `get eyes() { return this.rooms && this.rooms.eyes ? this.saf`: What the camera asks instead of G.world while he is in a room or before its door, else undefined.
- `floor(x, z, y) { if (!this.rooms) return undefined; try { re`: What js/player.js and js/camera.js ask in every frame. An error in here must not stop the picture: the rooms are shut and the published game goes on.
- `_broken(e) {`: the rooms have failed: every wall is closed again, and he is put in front of the door in the next frame
- `_dead(what) {`: the graphics card has refused something the dressed look cannot be drawn without: the published buildings, for good
- `_accepted(m) {`: a program that was refused draws nothing, and one would look through the building → false: not known yet, or refused
- `seen(cam) { const e = (this.eyes ? 1 : 0) + (this.shown ? 2 `: Before the camera gathers what stands around: when the rooms begin or cease to answer for it, or the look is changed, it gathers anew (see wallsFor).
- `const P = this.G.plateau;`: (tiles that are on screen already, and hold one of these buildings: once more)
- `_recs(box) {`: The records for a rectangle of the world; null while some are on their way.
- `take(t, p) {`: The meshes of a tile have been built (p.built), in memory only: note its buildings that are described, send their walls off.
- `if (this.index.state < 2 && performance.now() - this.begun >`: (the list of what there is does not come: no tile waits for it any more; once it is there, this one is looked at again)
- `_note(p, since) { p.dress = { todo: true, since, frame: this`: its walls are gathered from the next frame on, in pieces (update): building the meshes was enough work for this one
- `*_gather(t, p, since) {`: → the state of this build with its question to the worker, { wait } while records are on their way, or null: nothing of it is described
- `ready(p) {`: May this tile go on? false: its answer is still to come, ask again in the next frame. true: its walls are out and the new ones made, or it stays as published.
- `_made(p, D, t0) {`: the answer is there: letters, meshes, and the walls out, a step per call → true when all is done
- `if (!this.lifted) {`: (moving the corners to the height of the ground takes several times as long the first time it is done: once for nothing here, in pieces, so that it is quick in the frame that puts the tile on screen)
- `D.sent = D.sent || 0;`: (its pictures go to the graphics card now, one in a step, not with the first frame that shows them)
- `placed(t, p) {`: The tile p has been put on screen: its new meshes go into t.group, at the heights of t.seat.
- `for (const m of D.pub) if (m) { if (m.parent) m.parent.remov`: (they share their corners with the meshes of the tile, which are released in the same moment)
- `_again(t) { const n = this.redone.get(t) | 0; if (n < 2) { t`: this tile once more, when everything it needs is there (from the memory of the worker of js/plateau.js: no download)
- `_alone() { this.noWorker = true; if (this.worker) { try { th`: there is no worker, or it does not work: the page does what has been asked for, one after the other (see update)
- `_look(t, D) {`: Which of the two looks: the dressed walls, or the published ones again. Those are meshes of their own with the corners and the material of the tile's meshes as they are at the moment, and the walls that were taken out as index. A geometry of theirs is released only after the one it shares its corners with: releasing it takes the corners of both from the graphics card.
- `show(on) {`: Shows the dressed buildings or the published ones: in the next frame, whatever stands there.
- `_signs(t) {`: the shop signs of the cells its dressed buildings stand in are chosen again
- `_warm() {`: A driver finishes a program only when something is drawn with it, and these are long ones: together with the first picture of the game that would hold it up. So in the dark, as soon as there is something to draw, one point is drawn with each of them, into a target of its own.
- `*_choose(c) {`: those within the reach of the quality, and if they are too many the nearest: counted by distance first
- `owns(x, z) {`: Does a dressed building stand at this place of a wall (world)? → its record, or false. Then it has its own signs.
- `bare(x, z)`: is a tree that js/props.js plants by rule left out here? Yes within `TREES` m of a dressed building, no within `trees` m of a record that has it (photographs show some there).
- `hides(b) {`: Is this house of the map to be left out, because something else stands there?
- `export function start(G) {`: Starts it: sends off the request for the data and does not wait for it. → what js/main.js keeps as G.dense, or null

## js/denseplan.js

- `import { chance } from './densemake.js?v=11';`: The rooms on the ground floor of the dressed buildings (?dense=1): floor, walls, ceiling, furniture, panes and door leaves, and where one can stand. Pure calculation, the same in the worker (js/denseworker.js) and in node. Contract: .github/dev-notes/dense/INTERIORS.md A room is given in metres from `at` of its building (x east, z south) and above the lowest point of its model (y).  Doors and glass are never decided here: they are read from the faces of the record, so the inside agrees with the wall outside by itself. What stands inside is a pattern by trade, laid out by rule: first what belongs to a wall, then what stands free. A piece is only put down where it leaves 1.2 m to everything it does not touch, no slope and no way in under it, and nothing high behind glass (Plan.fits); else it is left out.
- `export const DOOR_N = 12;`: Numbers of one door: x z (middle, on the front) · nx nz (outwards) · width height (clear) · ground (y of the pavement there) · run (length of the slope) · thick (front to polygon) · leaf (0 none, 1 slides, 2 drawn open) · from · 0
- `export const SOLID_N = 8;`: Numbers of one solid thing: x z (middle) · ux uz (direction of its length) · half length, half width · top (y) · 0
- `const off = (r, x, z) => { const a = Math.abs((x - r.x) * r.`: Rectangles standing at an angle: { x, z, ux, uz, hl, hw }. Distance of a point from one, and between two (0: they overlap or touch).
- `function gap(r, s, enough = 1e9) {`: Distance of two (-1: they overlap); one that is surely at least `enough` need not be exact.
- `add(P, n, c, a = 128, pat = 0, S = null, by = 0) {`: A flat convex piece: P [[x, y, z], …] in order round it, n where it is seen from, c '#rrggbb', a brightness (opacity in the pane mesh), pat number, S [[s, t], …], a chance number (leaf in the pane mesh).
- `wall(p, q, y0, y1, n, c, a, pat, by) {`: An upright rectangle over the line p → q (each [x, z]), from y0 to y1, seen from n [x, z]; s and t in metres from its lower left.
- `function holes(z) {`: The openings of a zone in its wall: metres along the face and above the model's floor, the glass with its frame (as the wall program draws them).
- `const slope = (start, floor, run, n, s) => start + (floor - `: Height of the slope of a door at depth n behind its front and s metres beside its opening; the floor beyond it.
- `const cut = doors.map((d) => {`: the floor: flat pieces of the slopes (the lowest one counts), then what is left of the polygon
- `function front(P, F, M, G, least, low) {`: The inner side of a front: wall with the openings of the outside, their sides, posts, glass, leaves.
- `for (const [x0, x1, y0, y1] of F.over) for (const g of bands`: what hangs before the glass outside (boards, screens, closed fields) hides the street from inside as well: its back
- `fits(r, high, edge = -1) {`: May a rectangle stand here? edge: the wall it stands against, -1: free.
- `along(e, depth, high, least = 1) {`: Parts of a wall where something of this depth and height can stand → [[a, b], …], metres along the edge.
- `nook(r, e) {`: Beside a thing at a wall: a gap somebody could get into but not walk through? → 0 none, else at which end (1, -1).
- `line(what, e, depth, high, draw, { least = 1, most = 1e3, co`: Fills a wall with one kind of thing: draw(rectangle, length); most: metres of one piece.
- `one(what, list, len, depth, high, draw, away = 1) {`: One thing of a given length at the first place of a wall that is free, from the end that is nearer to a door (away = -1: farther).
- `rows(what, w, high, most, draw, least = 1.25) {`: Rows into the depth of the room: as many side by side as give the most length.
- `grid(what, l, w, high, most, draw, { turn = false, air = 0, `: Things of one size on a regular grid, as many as go in (at most `most`), nearest to the middle of the room first.
- `part(r, s, t, l, w) { return { x: r.x + r.ux * s - r.uz * t,`: A smaller rectangle in one: from its middle, metres along and across (to the front).
- `till(list = [...this.side, this.back].filter(Boolean), len =`: Till: counter with a staff side and shelves behind it where there is room, else a counter at the wall.
- `const bar = (list) => p.one('bar', list, big ? 4.5 : 3, 2.4,`: the bar: work top with a machine at the wall, 1.2 m for the staff, counter with a glass case; open at one end
- `const booth = (r, l) => { const n = Math.max(1, Math.floor((`: tables end on to the wall, plate let in, two stools on each side: one closed row
- `const e = p.side.find((q) => q.mx * F.dx + q.mz * F.dz > 0.9`: the glass case: from one side wall across the room, a way round it at the other
- `p.grid('partition', 3.2, 0.14, 2.4, 3, (r) => p.box(r, 0, 2.`: partition walls with fields of colour, plinths between them, the middle free
- `export function rooms(recs, low = false, names = false) {`: The rooms of these records (js/densemake.js: open) → [room, …], see the contract; a room that cannot be made is left out and named in `out.errors`. names: with what each solid is, for the pictures.
- `const SOFT = 0.32, STANDS = new Set(['set', 'high table', 'b`: Soft shadows where something stands on the floor, and along the walls: dark pieces in the pane mesh that fade out (js/denseroom.js knows them by looking up or down).
- `export function floorAt(R, x, z) {`: Height of the floor at x, z, slopes at the doors included; NaN outside the polygon and the openings of the doors.
- `const before = (D, o, x, z) => { const dx = x - D[o], dz = z`: How far a point is behind the front of a door, and beside its clear opening (below 0: in it).
- `export function free(R, x, z, r = 0.35, way = 0.9) {`: Can somebody of radius r stand at x, z? (`way` metres in front of each door belong to it)
- `export function lay(R, grounds, lift = 0) {`: The ground is not as the pack says (terrain of another edition): grounds = height of the pavement at each door, lift = metres the floor goes up (the ceiling stays). Changes floor, slopes, furniture and solids of the room in place; the length of the slopes stays.

## js/denseroom.js

- `import * as THREE from '../lib/three.module.min.js';`: Walking into the dressed buildings (?dense=1): draws the rooms of js/denseplan.js and answers where the player and his camera may be in them. Made and called by js/dense.js only; js/player.js and js/camera.js ask through G.dense. Contract: .github/dev-notes/dense/INTERIORS.md  A room is OPEN when it has been copied into the two meshes, the ground under it fits, and the player is near (REACH). Then, and only then, all of it is there at once: it is drawn, the wall of its building has holes (twOpen, js/densemat.js), and one can go in. In every other case the building is what it was: glass with a calculated room behind it, and solid. Where one can stand is the polygon of the room, R smaller, and a strip through each door to WAY in front of it, without the furniture. In front of the door the rules of js/world.js hold as well: what is free there is free.
- `const roomMaterial = () => paint('room', {}, ['attribute vec`: Light from the ceiling: things are as bright as they lie open to it, darker towards the floor. No sun and no shadow in here.
- `const paneMaterial = () => paint('pane', { transparent: true`: glass and door leaves: one layer, whatever is behind it shows through; more sky in it the flatter one looks
- `function entry(t, D, R) {`: The room as it stands in the world: E. All its lengths and places are measured from the building's `at` (x, z) and from the foot of its model (y).
- `function doorAt(E, x, z, by = 0, back = 0) { for (const d of`: the door in whose strip x, z lies, `by` metres from its sides, from `back` behind the wall to WAY in front of the building
- `const Q = { x: 0, z: 0 };`: the nearest point where the walls let somebody of radius r be → distance to it, the point in Q
- `function inThings(E, x, z, r) {`: how deep somebody of radius r at x, z is in a piece of furniture; the push out of it in Q
- `class Eyes {`: What the camera asks instead of js/world.js while he is in a room or before its door: may the lens be there?
- `limit(cam, want) {`: The longest boom ≤ want of the camera cam (js/camera.js _limit): it ends at walls, glass, tall furniture and shut doors, passes an open door, and outside it keeps to the published rules.
- `if (this.isBlocked(cam._px, cam._pz, PROBE_R, false, floor))`: (the pivot trails him a little: if that put it against a wall, his own place)
- `under(x, z, y) { const E = this.E, lx = x - E.ax, lz = z - E`: The highest place for a lens that wants to be at height y: a hand below the ceiling, or below the head of a door.
- `draw(cur, lim, dt) {`: The boom has to get shorter, from cur to lim. When he has gone through a door and the camera has not, it follows him through the door in a moment; else at once.
- `placed(t, D) {`: The rooms of a tile have come on screen. They are copied and opened by update(), a few in a frame; the one he stands in at once.
- `for (const [S, n] of [[this.walls, (R) => R.pos.length / 3],`: (room for all of them at once: making the meshes larger for each would copy them again and again)
- `_front(E, lx, lz, look) {`: A free place in front of the nearest door of a room (world). look: 4 m away if there is room, and facing the door
- `outside(look) { const E = this.at, p = this.G.player.pos; re`: Where he would stand without these rooms: { x, z } in front of the door while he is in one, else null.
- `show(on) {`: The compare button: false puts the player in front of the nearest door first, looking at it: that is what he wants to compare.
- `const start = (P, i) => P.doors[i * DOOR_N + 6] + 0.01, top `: the height of a corner, a top: as far up between floor and ceiling as before
- `_land(E) {`: Is the ground under it there, and before its doors? (Not world.isReadyAt: a "no" of that one makes the game load the map around the place.)
- `_doors(dt, p) {`: the leaves slide away when he comes near, and back when he has been gone for a while
- `_look(p) {`: does the camera ask here? (while he is in a room or in its door, and when he has walked out, until the lens has come out after him; elsewhere outside it is the published camera)
- `hop(x, z, sx, sz, r, y) {`: One step of the player → undefined (not the business of a room), { x, z } or null (no way).
- `if (was > 1e-4 && deep(E, gx, gz, r) <= was + 1e-6) return {`: (he is where he cannot be, because floor or furniture changed: any step that does not lead deeper)
- `floor(x, z, y) {`: The floor under x, z for somebody who comes from height y → a number, or undefined.
- `if (f !== f) { const lx = x - E.ax, lz = z - E.az, d = doorA`: (a hair beside the opening, or between it and a wall that is not quite parallel to it: the floor next to it, not the ground below)
- `const lx = x - E.ax, lz = z - E.az;`: (the slope behind a door begins level, the pavement along it is not: the first WEAVE metres lead from the one to the other)
- `loose(p, r, y) {`: The player is in a room and wedged: puts him on the nearest free place → true when it was the business of a room.

# Stage 2: the comments that stood behind the lines
(Taken out of the files for the size of the download; the code each one belongs to stands before it.)

## js/dense.js

- `const PACK_R = 900;`: m: the records of a map tile are fetched when it is so near
- `const WAIT_MS = 4000;`: so long a tile waits for its records and the worker; then it comes as published, and once more when they are there
- `const AGAIN_MS = 30000;`: a file that failed is asked for again after this, TRIES times
- `const PIECE_MS = 2;`: what the page does itself, it does in pieces of about this length
- `const PIECE_N = [900, 9000];`: corners looked at in one of them: few at first (a program that has just been loaded is slow), more when that went fast
- `const LAMP_FAR = 3;`: times as far: floodlights, few and high up on the fronts
- `const CLEAR = 1;`: m around the camera without small parts (it does not know them, and nobody wants to look through one)
- `function lift(P, own, by, v, lo, hi) {`: corners from the v-th on, up by what their building moves
- `const calm = (gl) => { for (let i = 0; i < 9 && gl.getError(); i++); }`: Does the graphics card take what it is given? (asked after each picture sent ahead
- `this.index = { state: 0, at: 0, tries: 0 }; this.packs = [];`: state: 0 not asked for, 1 on its way, 2 there, 3 failed
- `this.unfit = new Set();`: records whose walls are not those of the model
- `this.good = new WeakSet(); this.dead = false;`: programs the driver has accepted; it has refused one: published from then on
- `this.live = new Set();`: tiles on screen that have dressed buildings (t.dress)
- `this.redo = new Set();`: tiles that came without them although there may be some: asked for once more
- `this.hide = [];`: [x, z, id]: map houses to leave out while this building (or any, without id) is dressed
- `this.rooms = null; this.noRooms = false; this.out = null; this.safe = `: the ground floors one can walk into (js/denseroom.js); null: none yet
- `floor(x, z, y) { if (!this.rooms) return undefined; try { return this.`: What js/player.js and js/camera.js ask in every frame.
- `_dead(what) {`: the graphics card has refused something the dressed look cannot be drawn without
- `_accepted(m) {`: a program that was refused draws nothing, and one would look through the building → false
- `_quiet() {`: Has the graphics card done all it was given until now? Asking it anything before that stops the page until it has: so a mark first, looked at in a later step
- `_given() { if (this.sync) this.G.renderer.getContext().deleteSync(this`: (more to do for it: a mark set before this says nothing)
- `_pictures() {`: Has it taken the pictures of the tiles that stand? An error may be somebody else's: then once more, alone
- `const P = this.G.plateau;`: (tiles that are on screen already, and hold one of these buildings
- `_near() {`: what is near enough is fetched; what failed, again
- `take(t, p) {`: The meshes of a tile have been built (p.built), in memory only
- `_note(p, since) { p.dress = { todo: true, since, frame: this.frame, g:`: its walls are gathered from the next frame on, in pieces (update)
- `if (i < 0 || this.unfit.has(recs[j].id) || (t.cut && t.cut.has(i))) co`: (what the game has opened over a street is left to it)
- `this._wake();`: (starting a worker takes some milliseconds: a frame of its own)
- `if (D.value && D.value.bad && D.value.bad.length) {`: (walls the records do not describe: these stay published, the others once more)
- `_foot(skc, D, own) { D.foot = own; for (const s of D.skc) skc.set(own `: the colour of the foundation walls under the dressed buildings
- `if (t.state === SHOWN && !!t.dressed !== !!t.dress) this._signs(t);`: (it was on screen with the other look: its shop signs)
- `cleared(t) {`: * The meshes of a tile on screen are being released.
- `dropped(p) {`: * A tile that was built is thrown away before it came on screen.
- `if (this.worker) this.worker.postMessage({ id: D.id, job: D.job });`: (a copy: without an answer the page works it out itself)
- `_seat(t, D) {`: the heights the buildings stand at → true when one has changed
- `_look(t, D) {`: Which of the two looks: the dressed walls, or the published ones again.
- `show(on) {`: Shows the dressed buildings or the published ones
- `_houses() {`: the map houses that are left out only while the dressed look is shown
- `_warm() {`: A driver finishes a program only when something is drawn with it, and these are long ones
- `if (room && !this.noRooms && !(m && m.visible)) return;`: (they open one after the other, with the ground under them)
- `if (small) smallFilled(m, 1);`: (one part without any size: of the zeros it starts with)
- `if (!p || !p.isReady() || !this._quiet()) return;`: (asked for by js/programs.js, which looks for what is visible)
- `if (!this.dot) {`: (as smooth as the canvas, and written like it: otherwise it would be another program)
- `return;`: (making it is a step of its own: the drawing comes with the next picture)
- `*_choose(c) {`: those within the reach of the quality, and if they are too many the nearest
- `while (last < 64 && hist[last] <= room) room -= hist[last++];`: (all of these, and of the next one as many as there is room for)
- `owns(x, z) {`: Does a dressed building stand at this place of a wall (world)? → its record, or false.
- `bare(x, z) {`: * Trees that js/props.js plants by rule: none within TREES m of a dressed building, but `trees` m around some they stay (photographs show some there).
- `materials() { try { return coming().concat(roomMaterials()); } catch (`: * What will be drawn with, for the programs made behind the title.
- `const a = document.createElement('a'); a.id = 'dense-open'; a.classNam`: the same place without any of this: the exact comparison
- `const S = [[0, 0], [0, 0]];`: (published, dressed: ms and frames of the last seconds)
- `export function start(G) {`: Starts it: sends off the request for the data and does not wait for it.

## js/denseplan.js

- `export const PAT = { plain: 0, shelves: 1, books: 2, bottles: 3, pictu`: * What a corner is painted with (first number of `pat`).
- `export const FROM = { s: 0, p: 1, l: 2, m: 3, r: 4 };`: sign, photograph, photograph with low confidence, map, rule
- `export const LEAF_N = 4;`: * Numbers of one leaf: door · x z (direction it slides to) · way (m)
- `const INSIDE = 1.5, BESIDE = 0.3;`: m: kept free inside a door, and on each side of it
- `const STEP = 0.25;`: m: furniture along a wall or in a row begins and ends on this grid
- `const MOST = 720;`: triangles of the opaque mesh of one room; the low version has the same things with fewer triangles
- `constructor(pane) { this.pane = pane; this.pos = []; this.nrm = []; th`: left: triangles that only the full version has
- `let a0 = 0, a1 = 0, a2 = 0;`: the direction it really looks in, over all corners: the first three can lie on a line
- `wall(p, q, y0, y1, n, c, a, pat, by) {`: An upright rectangle over the line p → q (each [x, z]), from y0 to y1, seen from n [x, z]
- `flat(P, y, up, c, a, pat = 0, S = null, by = 0) { this.add(P.map((p) =`: * A flat piece at height y over the points P [[x, z], …].
- `function place(rec, i) {`: * Everything about where a unit stands. Throws with a reason.
- `const slope = (start, floor, run, n, s) => start + (floor - start) * M`: Height of the slope of a door at depth n behind its front and s metres beside its opening
- `const { L, v, ceil } = P, { thick } = F, inn = [-F.nx, -F.nz], hold = `: openings that reach behind the side walls get slanting sides
- `const side = (x, mine, next, dir) => { for (const [lo, hi] of mine) { `: the side of an opening, where the next piece is closed
- `const bar = (a, b, y0, y1, o0, o1, faces = 'lr') => { M.wall(F.at(a, -`: an upright bar in the plane of the glass, seen from inside
- `const outside = (a, b, y0, y1) => M.wall(F.at(a, -0.07), F.at(b, -0.07`: under and over the room: closed strips behind the glass
- `const glass = (a, b, y0, y1) => { if (b - a > 0.02 && y1 - y0 > 0.02) `: the glass: whole pieces beside and over the doors
- `const lintel = Math.min(top, d.top + (d.leaf ? 0.08 : 0.26)); if (lint`: (from the street: the posts over the opening end on it)
- `const leaf = (p, q, y0, y1, n, no) => {`: a leaf: glass in a frame of four bars, over the line p → q
- `if (d.leaf === 2) for (const s of d.n > 1 ? [-1, 1] : [-1]) {`: standing open at right angles, just beside the way in
- `this.keep = P.doors.flatMap((d) => [[d.w / 2 + d.run, d.run], [d.w / 2`: the ways in: nothing stands on a slope, nor just inside a door
- `room(tris) { return this.M.tris + this.M.left + tris <= MOST; }`: (counted as in the full version, so that the low one has the same things)
- `extent() { const F = this.main; let a = Infinity, b = -Infinity, c = I`: * Extent of the polygon along the main front (u) and behind it (n).
- `const [u0, u1] = this.extent(), slim = Math.min(u1 - u0, area2(this.P.`: a narrow room keeps its way instead of a staff side
- `const bar = (list) => p.one('bar', list, big ? 4.5 : 3, 2.4, 1.3, (r) `: the bar: work top with a machine at the wall, 1.2 m for the staff, counter with a glass case
- `{ const e = p.part(r, 0, -r.hw + 0.02, 2.4, 0.02); p.box(e, 2.15, Math`: the board over the bar: fields of colour, no letters
- `const bench = (r, l) => {`: a bench along a wall with tables and a chair to each, one closed row
- `const booth = (r, l) => { const n = Math.max(1, Math.floor((l + 0.05) `: tables end on to the wall, plate let in, two stools on each side
- `const { L } = p, [ware, C] = [['#f0d48c', ['#cfa648', '#8a7ba6', '#e9e`: (two sets of colours, so that two such shops are not the same one)
- `const island = (r) => {`: the islands: soap and jars in small heaps of one colour each
- `fruit(p) {`: fruit and presents on low tables, a cool case along a wall
- `const up = Math.min(9, Math.floor((n1 - 3.4) * 4) / 4), w = 1.5, e = p`: escalator up along a side wall, its foot closed by a belt
- `export function room(rec, k, i, low = false) { try { return make(rec, `: * One room: the unit number i of the record number k.
- `const SOFT = 0.32, STANDS = new Set(['set', 'high table', 'bench', 'bo`: Soft shadows where something stands on the floor, and along the walls
- `part: Uint16Array.from([floorEnd, shellEnd, high]),`: corners: up to the first number the floor (lay), up to the second the shell, up to the third furniture, then lamps
- `export function floorAt(R, x, z) {`: Height of the floor at x, z, slopes at the doors included
- `const before = (D, o, x, z) => { const dx = x - D[o], dz = z - D[o + 1`: How far a point is behind the front of a door, and beside its clear opening (below 0
- `export function inside(R, x, z, by = 0) {`: * Is x, z inside the polygon, at least `by` metres from its edges?
- `export function lay(R, grounds, lift = 0) {`: The ground is not as the pack says (terrain of another edition)

## js/denseroom.js

- `const LIFT = 0.2;`: m: so much a floor is raised for ground that is higher than expected; more: the room stays shut
- `const TALL = 1;`: m: somebody with his feet further from the floor is not in this room
- `const CROSS = 0.35;`: s: so long the camera takes to come after him through a door
- `const HIGH = 1.85;`: m: furniture so high stops the camera like a wall: from just above it, its top would hide him
- `const roomMaterial = () => paint('room', {}, ['attribute vec4 twPat; v`: Light from the ceiling: things are as bright as they lie open to it, darker towards the floor.
- `const paneMaterial = () => paint('pane', { transparent: true, depthWri`: glass and door leaves: one layer, whatever is behind it shows through
- `export const roomMaterials = both;`: * Their programs are prepared behind the title.
- `const src = (f) => [[13, 191, 64], [13, 191, 64], [242, 191, 13], [26,`: (the colours of ?densesrc=1 in js/densemat.js; in the order of FROM)
- `const within = (E, x, z) => { let m = Infinity; for (const e of E.edge`: how far x, z lies inside the polygon (< 0: outside)
- `function inThings(E, x, z, r) {`: how deep somebody of radius r at x, z is in a piece of furniture
- `class Eyes {`: What the camera asks instead of js/world.js while he is in a room or before its door
- `limit(cam, want) {`: The longest boom ≤ want of the camera cam (js/camera.js _limit)
- `return cam._short(free, sp, cp, 0);`: (and off the faces of the other models outside)
- `if (!k) return this.w.isBlocked(x, z, r, water, y) || !!(this.rooms.G.`: (in the building, though not near one of its walls)
- `if (E.seat + S[o + 6] < y + 0.05 && S[o + 6] - E.R.v < HIGH) continue;`: (the lens itself is a hand higher than the boom)
- `under(x, z, y) { const E = this.E, lx = x - E.ax, lz = z - E.az; retur`: The highest place for a lens that wants to be at height y
- `draw(cur, lim, dt) {`: The boom has to get shorter, from cur to lim.
- `this.at = null; this.inner = false;`: the room he is in, or in whose door he stands; and is he past its front?
- `this.lost = null;`: { id, x, z, y, heading }: his room has been taken away: a place in front of its door
- `_leave(E) { const p = this.G.player.pos, o = this._front(E, p.x - E.ax`: his room goes, though he is in it: remembered where its door leads to
- `_front(E, lx, lz, look) {`: A free place in front of the nearest door of a room (world).
- `show(on) {`: The compare button: false puts the player in front of the nearest door first, looking at it
- `_fit(E) {`: The ground that is there now against the floor: raised, or shut (E.shut: why). S: what holds for the standing room, R with the heights of now.
- `_copy(E) {`: its corners go into the meshes, at their height in the world
- `if (tint && V.pat) {`: where it is known from: floor = depth, door = door, the rest = kind
- `_land(E) {`: Is the ground under it there, and before its doors? (Not world.isReadyAt
- `if (was > 1e-4 && deep(E, gx, gz, r) <= was + 1e-6) return { x: x + sx`: (he is where he cannot be, because floor or furniture changed
- `if (f !== f) { const lx = x - E.ax, lz = z - E.az, d = doorAt(E, lx, l`: (a hair beside the opening, or between it and a wall that is not quite parallel to it
- `const lx = x - E.ax, lz = z - E.az;`: (the slope behind a door begins level, the pavement along it is not

## js/denseworker.js

- `import { make, buffers } from './densemake.js?v=11';`: value.letters: the picture of its letters, or null where a worker has no canvas (then the page paints value.plan). Or { id, error }.
- `import { make, buffers } from './densemake.js?v=11';`: js/dense.js starts it with the first job and ends it when nothing has been asked for some time.
