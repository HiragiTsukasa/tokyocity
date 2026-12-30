// Dressed buildings: the walls of some real models drawn anew from materials and parts instead of their photographs, for looking at the
// difference. Only with ?dense=1 in the address; js/main.js loads this file then, and js/plateau.js and js/props.js ask it at the places where
// they hold G.dense or this.dense. Without the switch none of this is there.
// Whatever goes wrong here (no data, no worker, a building that is not the one described) leaves the published building as it is.
//
// The way of a tile: when its meshes have been built (take), the buildings that data/dense/ describes are found by their box and height, and a copy of
// their walls goes to js/denseworker.js (js/densemake.js: make). The tile waits for the answer (ready), at most WAIT_MS. Then the walls are taken out of its
// meshes (a new index without them) before anything else looks at these, and the new ones come on screen together with the tile (placed). Collision, roofs,
// foundations, openings: all as published. For comparing, the walls taken out are kept as an index into the same corners: see _look.
//
// ?densesrc=1 tints the walls by where their look comes from, ?densefps=1 shows the time per frame with either look.
import * as THREE from '../lib/three.module.min.js';
import { CONFIG } from './config.js?v=11';
import { worldToLonLat } from './geo.js?v=11';
import { open, match, collect, make, rgb, BST, SMALL, SMALL_N } from './densemake.js?v=11';
import { shared, bodyMesh, boardMesh, smallMesh, smallFilled, dispose, setQuality, coming } from './densemat.js?v=11';
import { lettersHere } from './densetext.js?v=11';
import { rooms } from './denseplan.js?v=11';
import { Rooms, roomMaterials } from './denseroom.js?v=11';

const VER = '?v=11', DATA = new URL('../data/dense/', import.meta.url);
const SHOWN = 3;               // t.state of a tile on screen (js/plateau.js)
const PACK_R = 900;            // m: the records of a map tile are fetched when it is so near
const WAIT_MS = 4000;          // so long a tile waits for its records and the worker; then it comes as published, and once more when they are there
const REST_MS = 20000;         // the worker ends after so long without work
const AGAIN_MS = 30000;        // a file that failed is asked for again after this, TRIES times
const TRIES = 3;
const PIECE_MS = 2;            // what the page does itself, it does in pieces of about this length
const PIECE_N = [900, 9000];   // corners looked at in one of them: few at first (a program that has just been loaded is slow), more when that went fast
// small parts: how many are drawn, how far (m)
const PARTS = { low: [300, 20], mid: [1200, 45], high: [4000, 80] };
const LAMP_FAR = 3;            // times as far: floodlights, few and high up on the fronts
const SMALL_STEP = 12;         // m walked: chosen again
const SMALL_MS = 0.8;          // of a frame for choosing them
const CLEAR = 1;               // m around the camera without small parts (it does not know them, and nobody wants to look through one)

const meets = (a, b, p = 0) => a[0] - p < b[2] && a[2] + p > b[0] && a[1] - p < b[3] && a[3] + p > b[1];
const four = (a) => Array.isArray(a) && a.length === 4 && a.every(Number.isFinite);
const joined = (L) => { let n = 0; for (const a of L) n += a.length; const out = new L[0].constructor(n); n = 0; for (const a of L) { out.set(a, n); n += a.length; } return out; };
const hmBox = (h) => [h.x0, h.z0, h.x1, h.z1];

const LIFT_N = 1024;             // corners at a time
// corners from the v-th on, up by what their building moves; their box grows with them
function lift(P, own, by, v, lo, hi) {
  for (const e = Math.min(own.length, v + LIFT_N); v < e; v++) {
    const o = v * 3, x = P[o], y = P[o + 1] += by[own[v]], z = P[o + 2];
    if (x < lo[0]) lo[0] = x; if (x > hi[0]) hi[0] = x; if (y < lo[1]) lo[1] = y; if (y > hi[1]) hi[1] = y; if (z < lo[2]) lo[2] = z; if (z > hi[2]) hi[2] = z;
  }
}

// Does the graphics card take what it is given? (asked after each picture sent ahead: what was refused would be drawn black)
const calm = (gl) => { for (let i = 0; i < 9 && gl.getError(); i++); };
function takes(R, tex) { const gl = R.getContext(); calm(gl); R.initTexture(tex); return !gl.getError(); }

/** What the camera asks while he is in a room: js/denseroom.js Eyes. When that throws, the rooms are given up and the published game answers. */
class Guarded {
  constructor(D) { this.D = D; }
  get e() { return this.D.rooms._eyes; }
  get w() { return this.D.G.world; }
  limit(cam, want) { try { return this.e.limit(cam, want); } catch (e) { this.D._broken(e); return cam._limit(want); } }
  isBlocked(x, z, r, water, y) { try { return this.e.isBlocked(x, z, r, water, y); } catch (e) { this.D._broken(e); return this.w.isBlocked(x, z, r, water, y); } }
  roofY(x, z, y) { try { return this.e.roofY(x, z, y); } catch (e) { this.D._broken(e); return this.w.roofY(x, z, y); } }
  wallAt(x, z, r, y) { try { return this.e.wallAt(x, z, r, y); } catch (e) { this.D._broken(e); return this.w.wallAt(x, z, r, y); } }
  floorY(x, z, y) { try { return this.e.floorY(x, z, y); } catch (e) { this.D._broken(e); return this.w.floorY(x, z, y); } }
  under(x, z, y) { try { return this.e.under(x, z, y); } catch (e) { this.D._broken(e); return y; } }
  draw(cur, lim, dt) { try { return this.e.draw(cur, lim, dt); } catch (e) { this.D._broken(e); return lim; } }
}

// The table of a mesh that says which triangles belong to which building (js/plateau.js _tris), when the triangles `gone` have been taken out of it
function fewer(off, gone, bid) {
  const n = new Uint32Array(off.length), out = off.slice();
  for (let f = 0; f < gone.length; f += 3) n[bid[gone[f]] + 1]++;
  for (let b = 1, sum = 0; b < out.length; b++) { sum += n[b]; out[b] -= sum; }
  return out;
}

// The published walls of its dressed buildings for the camera (js/camera.js Faces), whichever look is shown, and what the dressed look puts before them: outside it keeps clear of them as ever.
// While the rooms answer for it, it may look through an open door: then they are left out.
function wallsFor(t, F, x, y, z, R) {
  if (this.eyes()) return;
  const h = t.hm;
  if (x + R < h.x0 || x - R > h.x1 || z + R < h.z0 || z - R > h.z1) return;
  for (let k = 0; k < this.gone.length; k++) {
    const I = this.gone[k], P = I && t.meshes[k] && t.meshes[k].geometry.attributes.position.array;
    if (P) for (let f = 0; f < I.length; f += 3) F._put(P, I[f], I[f + 1], I[f + 2], x - t.ox, y, z - t.oz, R);
  }
  // (and of what is drawn: awnings, blinds and signs that stand out from the walls)
  for (const m of [this.body, this.boards]) {
    if (!m || !m.visible) continue;
    const P = m.geometry.attributes.position.array, I = m.geometry.index && m.geometry.index.array;
    for (let f = 0, e = I ? I.length : P.length / 3; f < e; f += 3) if (I) F._put(P, I[f], I[f + 1], I[f + 2], x - t.ox, y, z - t.oz, R); else F._put(P, f, f + 1, f + 2, x - t.ox, y, z - t.oz, R);
  }
}

class Dense {
  constructor(G) {
    this.G = G; this.shown = true;
    this.index = { state: 0, at: 0, tries: 0 }; this.packs = [];         // state: 0 not asked for, 1 on its way, 2 there, 3 failed
    this.rev = 0;                    // counts what has arrived
    this.unfit = new Set();          // records whose walls are not those of the model
    this.good = new WeakSet(); this.dead = false;      // programs the driver has accepted; it has refused one: published from then on
    this.begun = performance.now(); this.nearWalls = (t, F, x, y, z, R) => this.faces(t, F, x, y, z, R);
    this.live = new Set();           // tiles on screen that have dressed buildings (t.dress)
    this.redo = new Set();           // tiles that came without them although there may be some: asked for once more
    this.redone = new WeakMap();
    this.hide = [];                  // [x, z, id]: map houses to leave out while this building (or any, without id) is dressed
    this.worker = null; this.noWorker = false; this.asked = new Map(); this.seq = 0; this.used = 0;
    this.todo = []; this.frame = 0; this.pieceN = PIECE_N[0];   // builds whose walls are still to be gathered
    this.quality = CONFIG.quality; this.tick = 0; this.said = new Set();
    this.warm = ['body', 'boards', 'small', 'room', 'pane']; this.dot = null;     // what has not been drawn with yet
    this.still = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
    this.stats = { wakeMs: 0, takeMs: 0, readyMs: 0, placedMs: 0, updateMs: 0, matched: 0, walls: 0, late: 0, page: 0 };      // (the longest of each)
    const qs = new URLSearchParams(location.search);
    if (qs.get('densesrc') === '1') shared.src.value = 1;
    setQuality(this.quality);
    // the small parts of all tiles: one mesh
    this.holder = new THREE.Group(); this.holder.name = 'dense'; G.scene.add(this.holder);
    this.rooms = null; this.noRooms = false; this.out = null; this.safe = new Guarded(this);      // the ground floors one can walk into (js/denseroom.js); null: none yet
    this.small = null; this.smallN = 0; this.smallRev = 0; this.job = null; this.from = new THREE.Vector3(Infinity, 0, 0); this.gone = new Map();
    this._controls(qs.get('densefps') === '1');
    this._loadIndex();
  }
  /** What the camera asks instead of G.world while he is in a room or before its door, else undefined. */
  get eyes() { return this.rooms && this.rooms.eyes ? this.safe : undefined; }
  // What js/player.js and js/camera.js ask in every frame. An error in here must not stop the picture: the rooms are shut and the published game goes on.
  floor(x, z, y) { if (!this.rooms) return undefined; try { return this.rooms.floor(x, z, y); } catch (e) { return this._broken(e); } }
  hop(x, z, sx, sz, r, y) { if (!this.rooms) return undefined; try { return this.rooms.hop(x, z, sx, sz, r, y); } catch (e) { return this._broken(e); } }
  loose(p, r, y) { if (!this.rooms) return false; try { return this.rooms.loose(p, r, y); } catch (e) { this._broken(e); return false; } }
  faces(t, F, x, y, z, R) { if (this.blind) return; try { t.dress.faces(t, F, x, y, z, R); } catch (e) { this.blind = true; this._say('faces', 'the camera does without the dressed walls:', e); } }
  // the rooms have failed: every wall is closed again, and he is put in front of the door in the next frame
  _broken(e) {
    const R = this.rooms;
    if (!R) return undefined;
    this._say('rooms', 'the shops stay closed:', e);
    let o = null;
    try { o = R.outside(); } catch (x) { const E = R.at, d = E && R.inner && E.doors[0]; if (d) { const x1 = E.ax + d.x + d.nx * 1.5, z1 = E.az + d.z + d.nz * 1.5; o = { x: x1, z: z1, y: this.G.world.terrainY(x1, z1), heading: Math.atan2(d.nx, -d.nz) }; } }
    this.rooms = null; this.noRooms = true; this.out = o;
    for (const S of [R.walls, R.panes]) this.holder.remove(S.mesh);
    for (const t of this.live) t.dress.body.material.userData.open.value = 0;
    return undefined;
  }
  // the graphics card has refused something the dressed look cannot be drawn without: the published buildings, for good
  _dead(what) {
    if (this.dead) return;
    this.dead = true; this._say('dead', 'as published, because ' + what);
    this.show(false);
    const b = document.getElementById('dense-look'); if (b) b.style.display = 'none';
  }
  // a program that was refused draws nothing, and one would look through the building → false: not known yet, or refused
  _accepted(m) {
    const p = this.G.renderer.properties.get(m.material).currentProgram;
    if (!p) return false;
    if (this.good.has(p)) return true;
    if (!p.isReady()) return false;
    const gl = this.G.renderer.getContext();
    if (gl.getProgramParameter(p.program, gl.LINK_STATUS) || gl.isContextLost()) { this.good.add(p); return true; }
    this._dead('the graphics driver has refused a program');
    return false;
  }
  _programs() {
    for (const t of this.live) for (const m of this._own(t.dress)) this._accepted(m);
    if (this.small) this._accepted(this.small);
    if (this.rooms && !this.dead) for (const S of [this.rooms.walls, this.rooms.panes]) this._accepted(S.mesh);
  }
  /** Before the camera gathers what stands around: when the rooms begin or cease to answer for it, or the look is changed, it gathers anew (see wallsFor). */
  seen(cam) { const e = (this.eyes ? 1 : 0) + (this.shown ? 2 : 0); if (e !== this.eyed) { this.eyed = e; cam._faces.clear(); } }
  _say(key, ...what) { if (!this.said.has(key)) { this.said.add(key); console.info('[dense]', ...what); } }
  _time(key, t0) { const ms = performance.now() - t0; if (ms > this.stats[key]) this.stats[key] = ms; }

  // ---- the records ------------------------------------------------------------------------------------------------
  _get(file, S, then) {
    S.state = 1;
    fetch(new URL(file + VER, DATA)).then((r) => { if (!r.ok) throw new Error('status ' + r.status); return r.json(); })
      .then((d) => { then(d); S.state = 2; this.rev++; })
      .catch((e) => { S.state = 3; S.tries++; S.at = performance.now(); this.rev++; this._say(file, file + ' cannot be used, the buildings stay as published:', e && e.message); });
  }
  _loadIndex() {
    this._get('index.json', this.index, (d) => {
      if (!d || d.v !== 1 || !Array.isArray(d.tiles)) throw new Error('unknown form');
      this.packs = d.tiles.filter((t) => t && /^\w+\.json$/.test(t.f) && four(t.box)).map((t) => ({ f: t.f, box: t.box, state: 0, at: 0, tries: 0, recs: [] }));
      this._near();
    });
  }
  _loadPack(k) {
    this._get(k.f, k, (d) => {
      k.recs = open(d);
      if (!k.recs.length) throw new Error('no usable record');
      const h = (d.hide || []).filter((p) => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]));
      // (tiles that are on screen already, and hold one of these buildings: once more)
      const P = this.G.plateau;
      for (const t of P.tiles.values()) if (t.state === SHOWN && !t.dress && k.recs.some((r) => meets(r.box, hmBox(t.hm))) && match(t.bld, k.recs).some((i) => i >= 0 && !(t.cut && t.cut.has(i)))) this._again(t);
      this.hide.push(...h); this._houseMarks(h);
    });
  }
  _houseMarks(L) { for (const p of L) this.G.plateau._markCells({ x0: p[0] - 2, z0: p[1] - 2, x1: p[0] + 2, z1: p[1] + 2 }); }
  _hidBy(D) { return this.hide.filter((p) => p[2] !== undefined && D.recs.some((r) => r.id === p[2])); }
  // what is near enough is fetched; what failed, again
  _near() {
    const p = this.G.focus || (this.G.player && this.G.player.pos), t = performance.now(), due = (S) => S.state === 0 || (S.state === 3 && S.tries < TRIES && t - S.at > AGAIN_MS);
    if (due(this.index)) this._loadIndex();
    if (p) for (const k of this.packs) if (due(k) && meets(k.box, [p.x, p.z, p.x, p.z], PACK_R)) this._loadPack(k);
  }
  /** The records for a rectangle of the world; null while some are on their way. */
  _recs(box) {
    if (this.index.state < 2) return null;
    let wait = false;
    const out = [];
    for (const k of this.packs) {
      if (!meets(k.box, box)) continue;
      if (k.state === 0) this._loadPack(k);
      if (k.state === 1) wait = true;
      for (const r of k.recs) if (meets(r.box, box)) out.push(r);
    }
    return wait ? null : out;
  }

  // ---- a tile on its way ------------------------------------------------------------------------------------------
  /** The meshes of a tile have been built (p.built), in memory only: note its buildings that are described, send their walls off. */
  take(t, p) {
    p.dress = null;
    if (this.dead) return;
    // (the list of what there is does not come: no tile waits for it any more; once it is there, this one is looked at again)
    if (this.index.state < 2 && performance.now() - this.begun > WAIT_MS) { this._again(t); return; }
    if (this.index.state > 1 && !this.packs.some((k) => meets(k.box, hmBox(p.m.hm)))) return;
    this._note(p, performance.now());
  }
  // its walls are gathered from the next frame on, in pieces (update): building the meshes was enough work for this one
  _note(p, since) { p.dress = { todo: true, since, frame: this.frame, g: this._gather(p.t, p, since) }; this.todo.push(p); }
  _gathering() {
    const G = this.G, t0 = performance.now();
    while (this.todo.length) {
      const p = this.todo[0], D = p.dress;
      if (!G.noRender && D.frame >= this.frame - 1) return;
      let r = null;
      try { r = D.g.next(); } catch (e) { r = { done: true, value: null }; this._say('take', 'as published:', e); }
      if (r.done) { this.todo.shift(); p.dress = r.value; if (r.value && r.value.job) this._ask(r.value); }
      else if (r.value === 'next' && !G.noRender) break;
      if (performance.now() - t0 > (G.noRender ? 2 * PIECE_MS : PIECE_MS)) break;
    }
    this._time('takeMs', t0);
  }
  // → the state of this build with its question to the worker, { wait } while records are on their way, or null: nothing of it is described
  *_gather(t, p, since) {
    const rev = this.rev, recs = this._recs(hmBox(p.m.hm));
    if (!recs) return { wait: true, since, rev };
    if (!recs.length) return null;
    const B = p.built, bld = p.m.bld, found = match(bld, recs), mine = [], who = [], want = new Int16Array(bld.length / BST).fill(-1);
    for (let j = 0; j < recs.length; j++) {
      const i = found[j];
      if (i < 0 || this.unfit.has(recs[j].id) || (t.cut && t.cut.has(i))) continue;      // (what the game has opened over a street is left to it)
      want[i] = who.length; mine.push(recs[j]); who.push(i);
    }
    this.stats.matched = Math.max(this.stats.matched, who.length);
    if (!who.length) return null;
    yield 'next';
    this._wake();                  // (starting a worker takes some milliseconds: a frame of its own)
    yield 'next';
    const pos = [], own = [], keep = [], gone = [];
    for (let k = 0; k < B.meshes.length; k++) {
      const geo = B.meshes[k].geometry, bid = B.bids[k], P = geo.attributes.position.array, K = [], O = [];
      let I = geo.index ? geo.index.array : null;
      if (!I) { I = new (bid.length > 65535 ? Uint32Array : Uint16Array)(bid.length); for (let v = 0; v < I.length; v++) I[v] = v; }
      for (let f = 0; f < I.length;) {
        yield;
        const n0 = this.pieceN, t0 = performance.now(), part = I.subarray(f, f + n0), C = collect([{ pos: P, index: part, bid, skip: B.skirt && B.skirt.k === k ? B.skirt.cap * 6 : 0 }], want);
        const ms = performance.now() - t0; f += n0;
        if (ms < 0.4) this.pieceN = Math.min(PIECE_N[1], n0 * 2); else if (ms > 1.2) this.pieceN = Math.max(PIECE_N[0], n0 / 2);
        K.push(C.keep[0] || part);
        if (C.n) { O.push(C.gone[0]); pos.push(C.pos); own.push(C.own); }
      }
      keep.push(O.length ? joined(K) : null); gone.push(O.length ? joined(O) : null);
    }
    if (!own.length) return null;
    const N = joined(own), low = CONFIG.quality === 'low', side = Math.min(2048, this.G.renderer.capabilities.maxTextureSize || 2048);
    this.stats.walls = Math.max(this.stats.walls, N.length);
    yield 'next';
    return { since, who, recs: mine, keep, gone, low, faces: wallsFor, near: this.nearWalls, eyes: () => !!this.eyes, value: null, error: null, id: 0, job: { ox: t.ox, oz: t.oz, n: N.length, pos: joined(pos), own: N, recs: mine, low, px: [low ? Math.min(1024, side) : side, Math.min(1024, side)] },
      ok: false, paint: null, body: null, boards: null, small: null, seat: null, lift: 0, rev: -1, skc: null, pub: [] };
  }
  /** May this tile go on? false: its answer is still to come, ask again in the next frame. true: its walls are out and the new ones made, or it stays as published. */
  ready(p) {
    const D = p.dress;
    if (!D || D.ok) return true;
    const t0 = performance.now();
    try {
      if (D.error) { this._say('make', 'as published:', D.error); this._forget(D); p.dress = null; return true; }
      if (D.value && D.value.bad && D.value.bad.length) {      // (walls the records do not describe: these stay published, the others once more)
        for (const k of D.value.bad) { this.unfit.add(D.recs[k].id); this._say('unfit' + D.recs[k].id, 'as published, its walls are not as described:', D.recs[k].id); }
        this._forget(D); this._note(p, t0); return false;
      }
      if (D.value) { const done = this._made(p, D, t0); this._time('readyMs', t0); return done; }
      if (D.wait && D.rev !== this.rev) this._note(p, D.since);
      if (t0 - D.since < WAIT_MS) return false;
      this._say('late', 'no answer after ' + WAIT_MS / 1000 + ' s, a tile stays as published for now');
      this.stats.late++; this._again(p.t);
    } catch (e) { this._say('ready', 'as published:', e); }
    this.dropped(p);
    return true;
  }
  // the answer is there: letters, meshes, and the walls out, a step per call → true when all is done
  _made(p, D, t0) {
    const V = D.value;
    if (!V.letters && V.plan && !D.painted) {       // (no canvas away from the page)
      if (!D.paint) D.paint = lettersHere(V.plan);
      try { for (;;) { const r = D.paint.next(); if (r.done) { V.letters = r.value; D.painted = true; break; } if (performance.now() - t0 > PIECE_MS) return false; } }
      catch (e) { V.letters = null; D.painted = true; this._say('letters', 'boards without letters:', e); }
      return false;
    }
    if (!D.body) {
      D.body = bodyMesh(V.body, V.table); D.body.userData.own = V.body.own;
      if (V.boards && V.boards.n) { D.boards = boardMesh(V.boards, V.letters); D.boards.userData.own = V.boards.own; }
      if (V.small && V.small.n) D.small = V.small;
      return false;
    }
    // (moving the corners to the height of the ground takes several times as long the first time it is done: once for nothing here, in pieces,
    // so that it is quick in the frame that puts the tile on screen)
    if (!this.lifted) {
      const own = D.body.userData.own, P = D.body.geometry.attributes.position.array, none = new Float32Array(D.who.length), lo = [0, 0, 0], hi = [0, 0, 0];
      while (D.lift < own.length) { lift(P, own, none, D.lift, lo, hi); D.lift += LIFT_N; if (performance.now() - t0 > PIECE_MS) return false; }
      this.lifted = true;
      return false;
    }
    // (its pictures go to the graphics card now, one in a step, not with the first frame that shows them)
    D.sent = D.sent || 0;
    while (D.sent < 2) {
      const m = [D.body, D.boards][D.sent++], tex = m && m.material.userData.map.value;
      if (!tex) continue;
      if (!takes(this.G.renderer, tex)) throw new Error('the graphics card has no room for its pictures');
      return false;
    }
    const M = p.built.meshes;
    D.keep.forEach((I, k) => { if (I) { M[k].geometry.setIndex(new THREE.BufferAttribute(I, 1)); p.built.offs[k] = fewer(p.built.offs[k], D.gone[k], p.built.bids[k]); } });
    D.skc = D.who.map((i, k) => { const c = p.m.skc, o = i * 3, was = [c[o], c[o + 1], c[o + 2]]; return { i, was, own: rgb(D.recs[k].base).map((v) => Math.round(v * 255)) }; });
    this._foot(p.m.skc, D, true);
    D.rooms = V.rooms && V.rooms.length ? V.rooms : null;
    D.keep = D.value = D.job = D.paint = null; D.ok = true;
    return true;
  }
  // the colour of the foundation walls under the dressed buildings
  _foot(skc, D, own) { D.foot = own; for (const s of D.skc) skc.set(own ? s.own : s.was, s.i * 3); }
  /** The tile p has been put on screen: its new meshes go into t.group, at the heights of t.seat. */
  placed(t, p) {
    const D = p.dress, t0 = performance.now();
    p.dress = null; t.dress = null;
    try {
      if (D && D.ok) {
        D.seat = new Float32Array(D.who.length);
        for (const m of this._own(D)) { m.matrixAutoUpdate = false; m.matrixWorldNeedsUpdate = true; t.group.add(m); }
        this._shade(D);
        t.dress = D; this.live.add(t); this.smallRev++;
        this._seat(t, D);
        this._look(t, D);
        this._houseMarks(this._hidBy(D));
        if (D.rooms && !this.noRooms) { if (!this.rooms) this.rooms = new Rooms(this.G, this.holder); this.rooms.placed(t, D); }
      }
      if (t.state === SHOWN && !!t.dressed !== !!t.dress) this._signs(t);      // (it was on screen with the other look: its shop signs)
    } catch (e) { this._say('placed', e); }
    this._time('placedMs', t0);
  }
  /** The meshes of a tile on screen are being released. */
  cleared(t) {
    t.dressed = !!t.dress;
    if (!t.dress) return;
    const D = t.dress;
    try { if (this.rooms) this.rooms.cleared(t); } catch (e) { this._say('rooms', e); }
    try { this._forget(D); } catch (e) { this._say('cleared', e); }
    t.dress = null; this.live.delete(t); this.smallRev++;
    this._houseMarks(this._hidBy(D));
  }
  /** A tile that was built is thrown away before it came on screen. */
  dropped(p) {
    if (!p.dress) return;
    if (p.dress.todo) this.todo.splice(this.todo.indexOf(p), 1);
    try { this._forget(p.dress); } catch (e) { this._say('dropped', e); }
    p.dress = null;
  }
  _forget(D) {
    if (D.id) this.asked.delete(D.id);
    D.value = D.job = D.keep = null;
    if (!D.body) return;      // (nothing has been made yet)
    for (const m of this._own(D)) { if (m.parent) m.parent.remove(m); dispose(m); }
    // (they share their corners with the meshes of the tile, which are released in the same moment)
    for (const m of D.pub) if (m) { if (m.parent) m.parent.remove(m); m.geometry.dispose(); }
    D.body = D.boards = D.small = null; D.pub = [];
  }
  _own(D) { return D.boards ? [D.body, D.boards] : D.body ? [D.body] : []; }
  // this tile once more, when everything it needs is there (from the memory of the worker of js/plateau.js: no download)
  _again(t) { const n = this.redone.get(t) | 0; if (n < 2) { this.redone.set(t, n + 1); this.redo.add(t); } }
  _repost() {
    const P = this.G.plateau;
    for (const t of this.redo) {
      if (P.tiles.get(t.key) !== t || this.dead) { this.redo.delete(t); continue; }
      const L = t.hm && this._recs(hmBox(t.hm)); if (L && !L.length) { this.redo.delete(t); continue; }      // (nothing of it is described)
      if (t.state !== SHOWN || t.job || P.jobs.size >= P.q.concurrency || !P.worker || !P._want.includes(t.leaf) || !L) continue;
      this.redo.delete(t);
      P._post(t, t.leaf, t.leaf.bud);
      return;
    }
  }

  // ---- the worker ---------------------------------------------------------------------------------------------------
  _wake() {
    this.used = performance.now();
    if (!this.worker && !this.noWorker) {
      try {
        const w = this.worker = new Worker(new URL('./denseworker.js' + VER, import.meta.url), { type: 'module' });
        w.onmessage = (e) => { const m = e.data, A = this.asked.get(m.id); this.used = performance.now(); if (!A) return; this.asked.delete(m.id); if (m.error) A.error = m.error; else A.value = m.value; };
        w.onerror = (e) => { if (e && e.preventDefault) e.preventDefault(); this._alone(); };
      } catch (e) { this.worker = null; this.noWorker = true; }
    }
    this._time('wakeMs', this.used);
  }
  _ask(D) {
    this._wake();
    D.id = ++this.seq; this.used = performance.now();
    this.asked.set(D.id, D);
    if (this.worker) this.worker.postMessage({ id: D.id, job: D.job });      // (a copy: without an answer the page works it out itself)
    else this._alone();
  }
  // there is no worker, or it does not work: the page does what has been asked for, one after the other (see update)
  _alone() { this.noWorker = true; if (this.worker) { try { this.worker.terminate(); } catch (e) { /* gone */ } this.worker = null; } }
  _here() {
    for (const [id, D] of this.asked) {
      this.asked.delete(id); this.stats.page++;
      try { D.value = make(D.job); D.value.letters = null; try { D.value.rooms = rooms(D.job.recs, D.job.low); } catch (e) { D.value.rooms = null; } } catch (e) { D.error = String(e && e.message || e); }
      return;
    }
  }

  // ---- on screen ------------------------------------------------------------------------------------------------------
  // the heights the buildings stand at → true when one has changed
  _seat(t, D) {
    D.rev = t.rev;
    let any = false;
    const by = new Float32Array(D.who.length);
    for (let k = 0; k < by.length; k++) { const y = t.seat[D.who[k]]; by[k] = y - D.seat[k]; D.seat[k] = y; if (by[k]) any = true; }
    if (!any) return false;
    for (const m of this._own(D)) {
      const a = m.geometry.attributes.position, own = m.userData.own, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (let v = 0; v < own.length; v += LIFT_N) lift(a.array, own, by, v, lo, hi);
      a.needsUpdate = true;
      const g = m.geometry; if (!g.boundingBox) { g.boundingBox = new THREE.Box3(); g.boundingSphere = new THREE.Sphere(); }
      g.boundingBox.min.fromArray(lo); g.boundingBox.max.fromArray(hi); g.boundingBox.getBoundingSphere(g.boundingSphere);
    }
    return true;
  }
  _shade(D) {
    const on = !!(CONFIG.q && CONFIG.q.shadow);
    D.body.castShadow = D.body.receiveShadow = on;
    if (D.boards) { D.boards.castShadow = false; D.boards.receiveShadow = on; }
  }
  // Which of the two looks: the dressed walls, or the published ones again. Those are meshes of their own with the corners and the material of the
  // tile's meshes as they are at the moment, and the walls that were taken out as index. A geometry of theirs is released only after the one it
  // shares its corners with: releasing it takes the corners of both from the graphics card.
  _look(t, D) {
    for (const m of this._own(D)) m.visible = this.shown;
    this._pub(t, D);
    if (D.foot !== this.shown) { this._foot(t.skc, D, this.shown); this.G.plateau._skirt(t); }
  }
  _pub(t, D) {
    for (let k = 0; k < D.gone.length; k++) {
      if (!D.gone[k]) continue;
      const from = t.meshes[k];
      let m = D.pub[k];
      if (m && m.userData.of !== from.geometry) { t.group.remove(m); m.geometry.dispose(); m = D.pub[k] = null; }      // (compiled again)
      if (!m) {
        if (this.shown) continue;
        const g = new THREE.BufferGeometry(), of = from.geometry;
        for (const name in of.attributes) g.setAttribute(name, of.attributes[name]);
        g.setIndex(new THREE.BufferAttribute(D.gone[k], 1)); g.boundingBox = of.boundingBox; g.boundingSphere = of.boundingSphere;
        m = D.pub[k] = new THREE.Mesh(g, from.material); m.userData.of = of; m.matrixAutoUpdate = false; m.matrixWorldNeedsUpdate = true;
        t.group.add(m);
      }
      m.visible = !this.shown && from.visible; m.castShadow = from.castShadow; m.receiveShadow = from.receiveShadow;
    }
  }
  /** Shows the dressed buildings or the published ones: in the next frame, whatever stands there. */
  show(on) {
    if (this.dead) on = false;
    if (this.rooms) try { this.rooms.show(!!on); } catch (e) { this._broken(e); }      // (he is put in front of the door first)
    this.shown = !!on;
    this.holder.visible = this.shown;
    for (const t of this.live) { this._look(t, t.dress); this._signs(t); }
    this._houses();
    if (this._mark) this._mark();
  }
  // the shop signs of the cells its dressed buildings stand in are chosen again
  _signs(t) {
    const G = this.G, D = t.dress, B = t.bld;
    for (const c of G.world.cells.values()) {
      const box = [c.x0, c.z0, c.x1, c.z1];
      if (D ? D.who.some((i) => meets(box, [B[i * BST], B[i * BST + 1], B[i * BST + 2], B[i * BST + 3]], 3)) : meets(box, hmBox(t.hm))) G.props.regenerate(c);
    }
  }
  // the map houses that are left out only while the dressed look is shown
  _houses() {
    const P = this.G.plateau, H = this.hide, done = new Set();
    for (const [x, z] of H) for (const c of this.G.world.cells.values()) {
      if (done.has(c) || !c.meshes || !meets([c.x0, c.z0, c.x1, c.z1], [x, z, x, z], 2)) continue;
      if (!done.size) P._coverRev = (P._coverRev | 0) + 1;
      done.add(c); P._refreshCell(c, false, Infinity); this.G.props.regenerate(c);
    }
  }
  /** Once per frame, after js/plateau.js. */
  update(dt) {
    const t0 = performance.now(), G = this.G;
    if (!this.still.matches) shared.time.value += dt;
    this.frame++;
    if (this.todo.length) this._gathering();
    if (this.noWorker && this.asked.size) this._here();
    if (t0 - this.tick > 1000) {
      this.tick = t0; this._near(); if (this.redo.size) this._repost();
      if (this.worker && !this.asked.size && t0 - this.used > REST_MS) { this.worker.terminate(); this.worker = null; }
    }
    const turned = this.quality !== CONFIG.quality;
    if (turned) { this.quality = CONFIG.quality; setQuality(this.quality); this._noSmall(); if (this.rooms) this.rooms.setQuality(this.quality); }
    for (const t of this.live) {
      const D = t.dress, f = t.fading ? t.fade : 1;
      if (turned) { this._shade(D); if (D.low !== (this.quality === 'low')) { this.redone.delete(t); this._again(t); } }
      for (const m of this._own(D)) m.material.userData.fade.value = f;
      if (t.rev !== D.rev) {
        if (this._seat(t, D)) this.smallRev++;
        if (t.cut && D.who.some((i) => t.cut.has(i))) this._say('cut', 'the game has opened a dressed building over a street', t.key, D.who.filter((i) => t.cut.has(i)).join());
      }
      if (D.pub.length || !this.shown) this._pub(t, D);
    }
    if (!this.dead) this._programs();
    if (!G.noRender) this._parts(); else if (G.world.hurry && !this.dead && this.warm.length && this.live.size) { try { this._warm(); } catch (e) { this.warm = []; this._say('warm', e); } }      // (behind the title, or in the dark of a trip)
    if (this.rooms) try { this.rooms.update(dt); } catch (e) { this._broken(e); }
    if (this.out) { const o = this.out; this.out = null; G.player.teleport(o.x, o.z, o.heading, o.y); if (G.followCam) G.followCam.snap(); }
    if (this._fps) this._fps(dt);
    this._time('updateMs', t0);
  }

  // A driver finishes a program only when something is drawn with it, and these are long ones: together with the first picture of the game that
  // would hold it up. So in the dark, as soon as there is something to draw, one point is drawn with each of them, into a target of its own.
  _warm() {
    const R = this.G.renderer, S = this.G.scene, C = this.G.camera, kind = this.warm[0], [t] = this.live, small = kind === 'small', room = kind === 'room' || kind === 'pane';
    let m = small ? this.small : room ? this.rooms && this.rooms[kind === 'room' ? 'walls' : 'panes'].mesh : t.dress[kind];
    if (room && !this.noRooms && !(m && m.visible)) return;      // (they open one after the other, with the ground under them)
    if (small && !m && t.dress.small) { this.small = m = smallMesh((PARTS[this.quality] || PARTS.mid)[0]); m.castShadow = m.receiveShadow = false; this.holder.add(m); }
    if (m) {
      const p = R.properties.get(m.material).currentProgram;
      if (small) smallFilled(m, 1);      // (one part without any size: of the zeros it starts with)
      if (!p || !p.isReady()) return;    // (asked for by js/programs.js, which looks for what is visible)
      const lamps = [], shade = R.shadowMap, was = [C.layers.mask, shade.autoUpdate, shade.needsUpdate, m.frustumCulled], at = R.getRenderTarget(), only = 1 << 30;
      if (!this.dot) {                   // (as smooth as the canvas, and written like it: otherwise it would be another program)
        this.dot = new THREE.WebGLRenderTarget(1, 1, { samples: R.getContext().getContextAttributes().antialias ? 4 : 0 }); this.dot.isXRRenderTarget = true;
        R.setRenderTarget(this.dot); this.dot.texture.colorSpace = R.outputColorSpace; R.setRenderTarget(at);
        if (small) smallFilled(m, 0);
        return;                          // (making it is a step of its own: the drawing comes with the next picture)
      }
      S.traverseVisible((o) => { if (o.isLight) lamps.push(o); });
      try {
        for (const o of [...lamps, m]) o.layers.mask |= only;
        C.layers.mask = only; shade.autoUpdate = shade.needsUpdate = m.frustumCulled = false;
        R.setRenderTarget(this.dot); R.render(S, C);
      } finally {
        for (const o of [...lamps, m]) o.layers.mask &= ~only;
        [C.layers.mask, shade.autoUpdate, shade.needsUpdate, m.frustumCulled] = was;
        R.setRenderTarget(at);
        if (small) smallFilled(m, 0);
      }
    }
    this.warm.shift();
    if (!this.warm.length && this.dot) { this.dot.dispose(); this.dot = null; }
  }

  // ---- small parts: one mesh for all tiles, with those next to the camera --------------------------------------------------
  _noSmall() {
    if (this.small) { this.holder.remove(this.small); dispose(this.small); }
    this.small = this.job = null; this.smallN = 0; this.gone.clear(); this.from.x = Infinity;
  }
  _parts() {
    const c = this.G.camera.position;
    let some = false;
    for (const t of this.live) if (t.dress.small) { some = true; break; }
    if (!some) { if (this.small) this._noSmall(); return; }
    if (this.job ? this.job.rev !== this.smallRev : this.smallRev !== this.doneRev || c.distanceToSquared(this.from) > SMALL_STEP * SMALL_STEP) { this.job = { rev: this.smallRev, g: this._choose(c.clone()) }; }
    if (this.job) {
      this.until = performance.now() + SMALL_MS;
      if (this.job.g.next().done) { this.doneRev = this.job.rev; this.job = null; }
    }
    if (this.smallN && this.shown) this._clear(c);
  }
  // those within the reach of the quality, and if they are too many the nearest: counted by distance first
  *_choose(c) {
    const [cap, reach] = PARTS[this.quality] || PARTS.mid, hist = new Uint32Array(65), from = [], at = [], step = [];
    for (const t of this.live) {
      const D = t.dress, S = D.small && D.small.data;
      if (S) for (let j = 0, o = 0; j < D.small.n; j++, o += SMALL_N) {
        if (!(j & 255) && performance.now() > this.until) yield;
        const lamp = S[o + 12] === SMALL.lamp, d = Math.hypot(S[o] + t.ox - c.x, S[o + 1] + D.seat[D.small.own[j]] - c.y, S[o + 2] + t.oz - c.z) / (lamp ? LAMP_FAR : 1);
        if (d > reach || (!lamp && d > S[o + 14])) continue;
        const q = Math.floor(d / reach * 64); hist[q]++; from.push(t); at.push(j); step.push(q);
      }
    }
    let last = 0, room = cap;
    while (last < 64 && hist[last] <= room) room -= hist[last++];      // (all of these, and of the next one as many as there is room for)
    const x0 = Math.round(c.x), z0 = Math.round(c.z), out = new Float32Array(Math.min(cap, at.length) * SMALL_N);
    let n = 0;
    for (let q = 0; q < at.length; q++) {
      if (!(q & 255) && performance.now() > this.until) yield;
      if (step[q] > last || (step[q] === last && room-- <= 0)) continue;
      const t = from[q], S = t.dress.small, o = at[q] * SMALL_N, w = n++ * SMALL_N;
      for (let j = 0; j < SMALL_N; j++) out[w + j] = S.data[o + j];
      if (out[w + 12] === SMALL.lamp) out[w + 14] = reach * LAMP_FAR;
      out[w] += t.ox - x0; out[w + 1] += t.dress.seat[S.own[at[q]]]; out[w + 2] += t.oz - z0;
    }
    if (!this.small) { this.small = smallMesh(cap); this.small.castShadow = this.small.receiveShadow = false; this.holder.add(this.small); }
    this.small.userData.data.set(out);
    this.small.position.set(x0, 0, z0);
    this.smallN = n; this.gone.clear(); this.from.copy(c);
    smallFilled(this.small, n);
  }
  // none in front of the lens
  _clear(c) {
    const S = this.small.userData.data, x = c.x - this.small.position.x, y = c.y, z = c.z - this.small.position.z;
    let any = false;
    for (let j = 0, o = 0; j < this.smallN; j++, o += SMALL_N) {
      const dx = x - S[o], dz = z - S[o + 2], dy = y - S[o + 1], was = this.gone.get(j);
      if (!was && (Math.abs(dx) > 40 || Math.abs(dz) > 40)) continue;
      const w = was ? was[0] : S[o + 6], h = was ? was[1] : S[o + 7], d = was ? was[2] : S[o + 8], nx = S[o + 3], nz = S[o + 4];
      const a = Math.max(0, Math.abs(dx * nz - dz * nx) - w / 2), b = Math.max(0, Math.abs(dy) - h / 2), e = Math.max(0, Math.abs(dx * nx + dz * nz) - d / 2), near = a * a + b * b + e * e < CLEAR * CLEAR;
      if (near === !!was) continue;
      any = true;
      if (near) { this.gone.set(j, [w, h, d]); S[o + 6] = S[o + 7] = S[o + 8] = 0; } else { S.set(was, o + 6); this.gone.delete(j); }
    }
    if (any) smallFilled(this.small, this.smallN);
  }

  // ---- questions of js/props.js, js/plateau.js and js/main.js ----------------------------------------------------------------
  /** Does a dressed building stand at this place of a wall (world)? → its record, or false. Then it has its own signs. */
  owns(x, z) {
    if (!this.shown) return false;
    for (const t of this.live) {
      const B = t.bld, L = t.segs, px = x - t.ox, pz = z - t.oz;
      for (let k0 = 0; k0 < t.dress.who.length; k0++) {
        const o = t.dress.who[k0] * BST;
        if (x < B[o] - 2 || x > B[o + 2] + 2 || z < B[o + 1] - 2 || z > B[o + 3] + 2) continue;
        for (let k = B[o + 8] * 4, e = k + B[o + 9] * 4; k < e; k += 4) {
          const dx = L[k + 2] - L[k], dz = L[k + 3] - L[k + 1], s = Math.max(0, Math.min(1, ((px - L[k]) * dx + (pz - L[k + 1]) * dz) / (dx * dx + dz * dz || 1)));
          if (Math.hypot(px - L[k] - dx * s, pz - L[k + 1] - dz * s) < 1.5) return t.dress.recs[k0];
        }
      }
    }
    return false;
  }
  /** Are the trees that js/props.js plants by rule left out before this wall? Yes, unless the photographs show some there (`trees` of the record). */
  bare(x, z) { const b = this.owns(x, z); return !!b && !b.trees; }
  /** Is this house of the map to be left out, because something else stands there? */
  hides(b) {
    if (!this.shown) return false;
    for (const [x, z, id] of this.hide) {
      if (Math.hypot(b.cx - x, b.cz - z) > 2) continue;
      if (id === undefined) return true;
      for (const t of this.live) if (t.dress.recs.some((r) => r.id === id)) return true;
    }
    return false;
  }
  /** What will be drawn with, for the programs made behind the title. */
  materials() { try { return coming().concat(roomMaterials()); } catch (e) { this._say('materials', e); return []; } }

  // ---- the two controls under the menu button ---------------------------------------------------------------------------------
  _controls(fps) {
    const at = document.getElementById('topright');
    if (!at) return;
    const css = 'min-height:40px;padding:0 12px;font-size:12.5px;white-space:nowrap;display:flex;align-items:center;justify-content:center;gap:5px;color:#fff;text-decoration:none;pointer-events:auto;box-sizing:border-box';
    const box = document.createElement('div'); box.id = 'dense-box'; box.style.cssText = 'display:flex;flex-direction:column;align-items:stretch;gap:6px';
    const b = document.createElement('button'); b.id = 'dense-look'; b.type = 'button'; b.className = 'ui btn'; b.style.cssText = css;
    const one = document.createElement('span'), two = document.createElement('span'); one.textContent = '試作'; two.textContent = '公開版';
    b.append(one, '⇄', two);
    this._mark = () => {
      for (const [e, on] of [[one, this.shown], [two, !this.shown]]) e.style.cssText = on ? 'font-weight:800;color:#ffd75e' : 'font-weight:400;opacity:.6';
      b.setAttribute('aria-label', '表示中：' + (this.shown ? '試作' : '公開版') + '（押すと切り替え）');
    };
    this._mark();
    b.addEventListener('click', () => { try { this.show(!this.shown); } catch (e) { this._say('show', e); } });
    // the same place without any of this: the exact comparison
    const a = document.createElement('a'); a.id = 'dense-open'; a.className = 'ui btn'; a.style.cssText = css; a.textContent = '公開版で開く'; a.href = './';
    const aim = () => {
      const q = new URLSearchParams(location.search), p = (this.rooms && this.rooms.outside()) || (this.G.player && this.G.player.pos);
      for (const k of [...q.keys()]) if (k.startsWith('dense')) q.delete(k);
      if (p) { const l = worldToLonLat(p.x, p.z); q.set('lat', l.lat.toFixed(6)); q.set('lon', l.lon.toFixed(6)); }
      a.href = location.pathname + '?' + q;
    };
    for (const e of ['pointerdown', 'focus', 'click']) a.addEventListener(e, aim);
    box.append(b, a);
    if (fps) {
      const o = document.createElement('div'); o.id = 'dense-fps'; o.style.cssText = 'font-size:12px;color:#fff;text-align:right;text-shadow:0 1px 3px #000;font-variant-numeric:tabular-nums';
      const S = [[0, 0], [0, 0]];                       // (published, dressed: ms and frames of the last seconds)
      let last = 0, seen = 0;
      this._fps = () => {
        const t = performance.now(), s = S[+this.shown], ms = t - last;
        last = t;
        if (this.G.paused || this.G.noRender || ms > 1000) return;
        s[0] += ms; s[1]++;
        if (s[1] > 240) { s[0] /= 2; s[1] /= 2; }
        if (t - seen < 500) return;
        seen = t;
        const f = (q) => q[1] > 10 ? (q[0] / q[1]).toFixed(1) + ' ms' : '–';
        o.textContent = '試作 ' + f(S[1]) + ' / 公開版 ' + f(S[0]);
      };
      box.append(o);
    }
    at.append(box);
  }
}

/** Starts it: sends off the request for the data and does not wait for it. → what js/main.js keeps as G.dense, or null */
export function start(G) {
  if (!G.renderer.capabilities.isWebGL2) return null;
  try {
    // (the walls are drawn from a table of numbers: a card that refuses such a picture would draw them black)
    const probe = new THREE.DataTexture(new Float32Array(16), 2, 2, THREE.RGBAFormat, THREE.FloatType); probe.needsUpdate = true;
    const ok = takes(G.renderer, probe); probe.dispose();
    if (!ok) { console.info('[dense]', 'as published: no pictures of numbers on this graphics card'); return null; }
    return new Dense(G);
  } catch (e) { console.info('[dense]', e); return null; }
}
