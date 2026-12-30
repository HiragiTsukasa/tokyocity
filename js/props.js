// Street furniture generated from the real map data of each cell (time-sliced, a few ms per frame):
// crosswalks, stop lines, traffic signals, street trees, park trees, utility poles + wires,
// street lamps, vending machines, shop signs (real POI names), guard rails / hedges,
// bus stops and post boxes.
//
// On the terrain:
//  - what stands is a rigid, upright body on ONE height, that of the walking surface at its foot (world.groundY: ground or
//    bridge, pavement included). It goes some way into the ground, so on a slope no edge of it hangs in the air
//  - what lies is laid on the surface: paint is cut along the lattice of the ground (js/drape.js), guard rails and hedges
//    are bent where the ground under them bends
//  - what hangs has the heights of what it hangs on: wires run from pole top to pole top, boards sit between the ground in
//    front of a wall and the top of that wall, wherever the building has its floor
//  - every prop is listed in rec.items with its foot. When the ground there changes afterwards (a neighbouring cell arrives,
//    a cell is built again on better elevation data) it is moved up or down by the difference
import * as THREE from '../lib/three.module.min.js';
import { CONFIG } from './config.js?v=11';
import { footLine } from './drape.js?v=11';
import { deckAt } from './levels.js?v=11';
import { SLOT_W, SLOT_H, setName, setDown, paintBoards } from './signs.js?v=11';
import { ask } from './helper.js?v=11';
import { layerBias } from './meshers.js?v=11';
const WS = CONFIG.WIDTH_SCALE || 1;   // road widths are scaled by this (see CONFIG.WORLD_SCALE): width thresholds follow

const MAJOR = new Set(['trunk', 'primary', 'secondary', 'tertiary']);
const CYCLE = 60, T_GREEN = 24, T_YELLOW = 27, T_HALF = 30, T_PED = 18, T_PEDBLINK = 22;
const TRI_SOFT_CAP = 34000;
const ORDER_PAINT = 22;               // crosswalks and stop lines are drawn right after the roads they lie on (js/meshers.js)

// ---------------------------------------------------------------- utilities
function hash(x, z, s) {
  let h = (Math.imul(Math.round(x * 4) | 0, 374761393) + Math.imul(Math.round(z * 4) | 0, 668265263) + Math.imul(s | 0, 2246822519)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function strHash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
const LIN = new Map();
function lin(hex) {
  let c = LIN.get(hex);
  if (!c) {
    c = [0, 0, 0];
    for (let i = 0; i < 3; i++) {
      const v = ((hex >> (16 - 8 * i)) & 255) / 255;
      c[i] = Math.round((v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)) * 255);
    }
    LIN.set(hex, c);
  }
  return c;
}
function pointInRing(r, x, z) {
  let inside = false;
  for (let i = 0, n = r.length, j = n - 2; i < n; j = i, i += 2) {
    const zi = r[i + 1], zj = r[j + 1];
    if ((zi > z) !== (zj > z) && x < (r[j] - r[i]) * (z - zi) / (zj - zi) + r[i]) inside = !inside;
  }
  return inside;
}

// Things at a junction that lies on a bridge stand on its deck: BASE is its height there (NaN: on the ground).
let BASE = NaN;
const FOOT = 0.4;                     // posts go this deep into the ground
const KERB_REACH = 16;                // a pavement of the next cell counts this far beyond its border (js/world.js: kerbAt)
const EPS_Y = 0.004;                  // a prop is moved when the ground at its foot has changed by more than this (m)
const PAINT_Y = 0.075;                // crosswalks and stop lines above the ground
const WAIT = 1;                       // the generator yields this while it waits for js/helper.js
const NEAR = 130;                     // m around the place of an arrival within which the props stand before anything is shown (see work)
const ITEM = 11;                      // numbers per prop in rec.items: kind, x, z, height of its foot, the same again when that is on
                                      // a bridge (else NaN), and its vertices [from, to) in the solid, the lamp and the board mesh
// Utility poles stand along the smaller streets of the map (minor and tertiary); in the built-up centre only along those without a pavement and not within
// 15 m of a main road nor 50 m of a station platform, not at all where most of what is built is higher than 20 m, and nowhere on a paved square: there the
// lines lie in the ground.
const POLE_STEP = 31.6, REACH = 38, SPAN = 48;       // m from pole to pole in a row, from the end of a row to the next pole, and at most
function besideRing(r, x, z, d) {
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const ex = r[j] - r[i], ez = r[j + 1] - r[i + 1], t = Math.max(0, Math.min(1, ((x - r[i]) * ex + (z - r[i + 1]) * ez) / (ex * ex + ez * ez || 1))); if (Math.hypot(r[i] + ex * t - x, r[i + 1] + ez * t - z) < d) return true; }
  return false;
}
function streetLines(cell) {         // 0: every smaller street has them; 1: only the narrow ones; 2: none
  let all = 0, tall = 0, mid = 0, n = 0;
  for (const b of cell.buildings || []) if (!(b.minH > 0.5)) { const h = b.h / (CONFIG.HEIGHT_SCALE || 1); n++; all += b.area; if (h > 20) tall += b.area; if (h > 11) mid += b.area; }
  return n < 3 || !(tall > all * 0.3 || mid > all * 0.6) ? 0 : tall > all * 0.7 ? 2 : 1;
}
const RING = 9;                       // numbers per piece of paint: x, z of its corners, height of the bridge it lies on (NaN: the ground)
// kinds of props (rec.occ, rec.items)
const P_SIGNAL = 1, P_LAMP = 2, P_POLE = 3, P_VENDING = 4, P_SIGN = 5, P_TREE = 6, P_RAIL = 8, P_HEDGE = 9, P_WALL = 10;

// ---------------------------------------------------------------- mesh builder
// Heights are given above the base of what is being built: at(y) sets its height in the world (0: they are absolute).
class MB {
  constructor() {
    this.cap = 4096; this.icap = 8192;
    this.pos = new Float32Array(this.cap * 3); this.nor = new Int8Array(this.cap * 3);
    this.col = new Uint8Array(this.cap * 3); this.uv = new Float32Array(this.cap * 2);
    this.idx = new Uint32Array(this.icap);
    this.reset(0, 0);
  }
  reset(ox, oz) { this.n = 0; this.ni = 0; this.ox = ox; this.oz = oz; this.y0 = 0; this.r = this.g = this.b = 255; this.u = 0.5; this.w = 0.25; return this; }
  at(y) { this.y0 = y; return this; }
  c(hex) { const c = lin(hex); this.r = c[0]; this.g = c[1]; this.b = c[2]; return this; }
  v(x, y, z, nx, ny, nz, u, w) {
    if (this.n >= this.cap) {
      this.cap *= 2;
      let a = new Float32Array(this.cap * 3); a.set(this.pos); this.pos = a;
      a = new Int8Array(this.cap * 3); a.set(this.nor); this.nor = a;
      a = new Uint8Array(this.cap * 3); a.set(this.col); this.col = a;
      a = new Float32Array(this.cap * 2); a.set(this.uv); this.uv = a;
    }
    const i = this.n++, j = i * 3;
    this.pos[j] = x - this.ox; this.pos[j + 1] = y + this.y0; this.pos[j + 2] = z - this.oz;
    this.nor[j] = nx * 127; this.nor[j + 1] = ny * 127; this.nor[j + 2] = nz * 127;
    this.col[j] = this.r; this.col[j + 1] = this.g; this.col[j + 2] = this.b;
    this.uv[i * 2] = u === undefined ? this.u : u; this.uv[i * 2 + 1] = w === undefined ? this.w : w;
    return i;
  }
  _front(a, b, c) {
    const p = this.pos, n = this.nor, A = a * 3, B = b * 3, C = c * 3;
    const ux = p[B] - p[A], uy = p[B + 1] - p[A + 1], uz = p[B + 2] - p[A + 2];
    const vx = p[C] - p[A], vy = p[C + 1] - p[A + 1], vz = p[C + 2] - p[A + 2];
    return (uy * vz - uz * vy) * (n[A] + n[B] + n[C]) + (uz * vx - ux * vz) * (n[A + 1] + n[B + 1] + n[C + 1]) + (ux * vy - uy * vx) * (n[A + 2] + n[B + 2] + n[C + 2]) >= 0;
  }
  _i(a, b, c) {
    if (this.ni + 3 > this.icap) { this.icap *= 2; const t = new Uint32Array(this.icap); t.set(this.idx); this.idx = t; }
    this.idx[this.ni++] = a; this.idx[this.ni++] = b; this.idx[this.ni++] = c;
  }
  tri(a, b, c) { if (this._front(a, b, c)) this._i(a, b, c); else this._i(a, c, b); }
  quad(a, b, c, d) {
    if (this._front(a, b, c)) { this._i(a, b, c); this._i(a, c, d); } else { this._i(a, c, b); this._i(a, d, c); }
  }
  // rectangle centred at p spanned by half vectors u, v with normal n (unit)
  face(px, py, pz, ux, uy, uz, vx, vy, vz, nx, ny, nz) {
    const a = this.v(px - ux - vx, py - uy - vy, pz - uz - vz, nx, ny, nz);
    const b = this.v(px + ux - vx, py + uy - vy, pz + uz - vz, nx, ny, nz);
    const c = this.v(px + ux + vx, py + uy + vy, pz + uz + vz, nx, ny, nz);
    const d = this.v(px - ux + vx, py - uy + vy, pz - uz + vz, nx, ny, nz);
    this.quad(a, b, c, d);
  }
  // general box from three half vectors
  box(cx, cy, cz, ax, ay, az, bx, by, bz, ex, ey, ez, noBottom) {
    const la = Math.hypot(ax, ay, az) || 1, lb = Math.hypot(bx, by, bz) || 1, le = Math.hypot(ex, ey, ez) || 1;
    this.face(cx + ax, cy + ay, cz + az, bx, by, bz, ex, ey, ez, ax / la, ay / la, az / la);
    this.face(cx - ax, cy - ay, cz - az, bx, by, bz, ex, ey, ez, -ax / la, -ay / la, -az / la);
    this.face(cx + bx, cy + by, cz + bz, ax, ay, az, ex, ey, ez, bx / lb, by / lb, bz / lb);
    if (!noBottom) this.face(cx - bx, cy - by, cz - bz, ax, ay, az, ex, ey, ez, -bx / lb, -by / lb, -bz / lb);
    this.face(cx + ex, cy + ey, cz + ez, ax, ay, az, bx, by, bz, ex / le, ey / le, ez / le);
    this.face(cx - ex, cy - ey, cz - ez, ax, ay, az, bx, by, bz, -ex / le, -ey / le, -ez / le);
  }
  // upright box: base y0, half width hw along (tx,tz), height h, half depth hd across
  hbox(x, y0, z, tx, tz, hw, h, hd) { this.box(x, y0 + h / 2, z, tx * hw, 0, tz * hw, 0, h / 2, 0, -tz * hd, 0, tx * hd, y0 <= 0.01); }
  // the same along a line that rises or falls: underside at height b0 at its beginning and b1 at its end, h high
  bar(x0, b0, z0, x1, b1, z1, h, hd) {
    const ax = (x1 - x0) / 2, ay = (b1 - b0) / 2, az = (z1 - z0) / 2, l = Math.hypot(ax, az) || 1;
    this.box(x0 + ax, b0 + ay + h / 2, z0 + az, ax, ay, az, 0, h / 2, 0, -az / l * hd, 0, ax / l * hd, true);
  }
  // something flat, given as triangles [x, y, z] × 3 that face up (js/drape.js); corners they share are written once
  lay(t) {
    const s = this.n;
    let nx = 0, ny = 0, nz = 0;
    for (let k = 0; k < t.length; k += 9) {
      const ux = t[k + 3] - t[k], uy = t[k + 4] - t[k + 1], uz = t[k + 5] - t[k + 2], vx = t[k + 6] - t[k], vy = t[k + 7] - t[k + 1], vz = t[k + 8] - t[k + 2];
      nx += uy * vz - uz * vy; ny += uz * vx - ux * vz; nz += ux * vy - uy * vx;
    }
    const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    const at = (k) => {
      const x = t[k] - this.ox, y = t[k + 1], z = t[k + 2] - this.oz, q = this.pos;
      for (let i = s; i < this.n; i++) if (Math.abs(q[i * 3] - x) < 1e-3 && Math.abs(q[i * 3 + 2] - z) < 1e-3 && Math.abs(q[i * 3 + 1] - y) < 2e-3) return i;
      return this.v(t[k], t[k + 1], t[k + 2], nx, ny, nz);
    };
    for (let k = 0; k < t.length; k += 9) { const a = at(k), b = at(k + 3), c = at(k + 6); if (a !== b && b !== c && a !== c) this._i(a, b, c); }
  }
  // starts from the first n vertices and ni indices of a geometry made earlier
  load(geo, n, ni) {
    while (this.cap < n) this.cap *= 2;
    if (this.pos.length < this.cap * 3) { this.pos = new Float32Array(this.cap * 3); this.nor = new Int8Array(this.cap * 3); this.col = new Uint8Array(this.cap * 3); this.uv = new Float32Array(this.cap * 2); }
    while (this.icap < ni) this.icap *= 2;
    if (this.idx.length < this.icap) this.idx = new Uint32Array(this.icap);
    const a = geo.attributes;
    this.pos.set(a.position.array.subarray(0, n * 3)); this.nor.set(a.normal.array.subarray(0, n * 3)); this.col.set(a.color.array.subarray(0, n * 3));
    this.idx.set(geo.index.array.subarray(0, ni));
    this.n = n; this.ni = ni;
    return this;
  }
  beam(x0, y0, z0, x1, y1, z1, th) {
    const ax = (x1 - x0) / 2, ay = (y1 - y0) / 2, az = (z1 - z0) / 2, hl = Math.hypot(ax, az);
    if (hl < 1e-4) { this.box(x0 + ax, y0 + ay, z0 + az, th, 0, 0, 0, ay, 0, 0, 0, th); return; }
    const ex = -az / hl * th, ez = ax / hl * th;
    let bx = ay * ez, by = az * ex - ax * ez, bz = -ay * ex;
    const l = Math.hypot(bx, by, bz) || 1; bx = bx / l * th; by = by / l * th; bz = bz / l * th;
    this.box(x0 + ax, y0 + ay, z0 + az, ax, ay, az, bx, by, bz, ex, 0, ez);
  }
  cyl(x, y0, z, r0, r1, h, sides) {
    const s = this.n;
    for (let i = 0; i < sides; i++) {
      const a = i / sides * Math.PI * 2, cx = Math.cos(a), sz = Math.sin(a);
      this.v(x + cx * r0, y0, z + sz * r0, cx, 0, sz);
      this.v(x + cx * r1, y0 + h, z + sz * r1, cx, 0, sz);
    }
    for (let i = 0; i < sides; i++) { const a = s + i * 2, b = s + ((i + 1) % sides) * 2; this.quad(a, b, b + 1, a + 1); }
  }
  // textured rectangle facing horizontal normal (nx,nz); uv = [TLu,TLv,TRu,TRv,BLu,BLv,BRu,BRv]
  panel(cx, cy, cz, nx, nz, w, h, uv) {
    const rx = nz * w / 2, rz = -nx * w / 2, hh = h / 2;
    const a = this.v(cx - rx, cy + hh, cz - rz, nx, 0, nz, uv[0], uv[1]);
    const b = this.v(cx + rx, cy + hh, cz + rz, nx, 0, nz, uv[2], uv[3]);
    const c = this.v(cx + rx, cy - hh, cz + rz, nx, 0, nz, uv[6], uv[7]);
    const d = this.v(cx - rx, cy - hh, cz - rz, nx, 0, nz, uv[4], uv[5]);
    this.quad(a, b, c, d);
  }
  // append a template (built around the origin) rotated about Y, scaled and tinted
  tpl(T, x, y, z, s, sy, rot, tint) {
    const base = this.n, cs = Math.cos(rot), sn = Math.sin(rot), P = T.pos, N = T.nor, Cc = T.col;
    for (let i = 0, j = 0; i < T.n; i++, j += 3) {
      const px = P[j], pz = P[j + 2], nx = N[j] / 127, nz = N[j + 2] / 127;
      this.r = Math.min(255, Cc[j] * tint); this.g = Math.min(255, Cc[j + 1] * tint); this.b = Math.min(255, Cc[j + 2] * tint);
      this.v(x + (px * cs + pz * sn) * s, y + P[j + 1] * sy, z + (-px * sn + pz * cs) * s, nx * cs + nz * sn, N[j + 1] / 127, -nx * sn + nz * cs);
    }
    for (let i = 0; i < T.ni; i += 3) this._i(base + T.idx[i], base + T.idx[i + 1], base + T.idx[i + 2]);
  }
  snapshot() { return { n: this.n, ni: this.ni, pos: this.pos.slice(0, this.n * 3), nor: this.nor.slice(0, this.n * 3), col: this.col.slice(0, this.n * 3), idx: this.idx.slice(0, this.ni) }; }
  geometry(withUV) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(0, this.n * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nor.slice(0, this.n * 3), 3, true));
    g.setAttribute('color', new THREE.BufferAttribute(this.col.slice(0, this.n * 3), 3, true));
    if (withUV) g.setAttribute('uv', new THREE.BufferAttribute(this.uv.slice(0, this.n * 2), 2));
    g.setIndex(new THREE.BufferAttribute(this.n < 65536 ? new Uint16Array(this.idx.subarray(0, this.ni)) : this.idx.slice(0, this.ni), 1));
    g.computeBoundingSphere();
    return g;
  }
}

// Wires (absolute heights)
const WIRE_T = [0, 0.25, 0.25, 0.5, 0.5, 0.75, 0.75, 1];       // where the eight vertices of a wire lie along it
class LineB {
  constructor() { this.cap = 4096; this.pos = new Float32Array(this.cap * 3); this.n = 0; this.ox = 0; this.oz = 0; }
  reset(ox, oz) { this.n = 0; this.ox = ox; this.oz = oz; }
  seg(x0, y0, z0, x1, y1, z1) {
    if (this.n + 2 > this.cap) { this.cap *= 2; const a = new Float32Array(this.cap * 3); a.set(this.pos); this.pos = a; }
    const p = this.pos; let j = this.n * 3;
    p[j++] = x0 - this.ox; p[j++] = y0; p[j++] = z0 - this.oz; p[j++] = x1 - this.ox; p[j++] = y1; p[j++] = z1 - this.oz;
    this.n += 2;
  }
  // sagging wire from one end to the other
  wire(x0, y0, z0, x1, y1, z1, sag) {
    const N = 4; let px = x0, py = y0, pz = z0;
    for (let i = 1; i <= N; i++) {
      const t = i / N, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, y = y0 + (y1 - y0) * t - sag * 4 * t * (1 - t);
      this.seg(px, py, pz, x, y, z); px = x; py = y; pz = z;
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(0, this.n * 3), 3));
    g.computeBoundingSphere();
    return g;
  }
}

// ---------------------------------------------------------------- tree templates
const ICO = (() => {
  const t = (1 + Math.sqrt(5)) / 2, l = Math.hypot(1, t);
  const v = [-1, t, 0, 1, t, 0, -1, -t, 0, 1, -t, 0, 0, -1, t, 0, 1, t, 0, -1, -t, 0, 1, -t, t, 0, -1, t, 0, 1, -t, 0, -1, -t, 0, 1].map(a => a / l);
  const f = [0, 11, 5, 0, 5, 1, 0, 1, 7, 0, 7, 10, 0, 10, 11, 1, 5, 9, 5, 11, 4, 11, 10, 2, 10, 7, 6, 7, 1, 8, 3, 9, 4, 3, 4, 2, 3, 2, 6, 3, 6, 8, 3, 8, 9, 4, 9, 5, 2, 4, 11, 6, 2, 10, 8, 6, 7, 9, 8, 1];
  return { v, f };
})();
function mixCol(mb, a, b, t) { const A = lin(a), B = lin(b); mb.r = A[0] + (B[0] - A[0]) * t; mb.g = A[1] + (B[1] - A[1]) * t; mb.b = A[2] + (B[2] - A[2]) * t; }
function blob(mb, cx, cy, cz, rx, ry, cBot, cTop, seed) {
  const s = mb.n;
  for (let i = 0; i < 12; i++) {
    const x = ICO.v[i * 3], y = ICO.v[i * 3 + 1], z = ICO.v[i * 3 + 2], j = 0.86 + 0.28 * hash(i * 7.3 + seed, seed * 3.1, 5);
    mixCol(mb, cBot, cTop, Math.min(1, Math.max(0, y * 0.6 + 0.5)));
    mb.v(cx + x * rx * j, cy + y * ry * j, cz + z * rx * j, x, y, z);
  }
  for (let i = 0; i < 60; i += 3) mb.tri(s + ICO.f[i], s + ICO.f[i + 1], s + ICO.f[i + 2]);
}
function cone(mb, y0, r, h, sides, cBot, cTop, rot) {
  const s = mb.n;
  for (let i = 0; i < sides; i++) {
    const a = i / sides * Math.PI * 2 + rot, cx = Math.cos(a), sz = Math.sin(a), rr = r * (i % 2 ? 0.86 : 1);
    mixCol(mb, cBot, cTop, i % 2 ? 0.35 : 0); mb.v(cx * rr, y0, sz * rr, cx * 0.8, 0.6, sz * 0.8);
  }
  mixCol(mb, cBot, cTop, 1); const ap = mb.v(0, y0 + h, 0, 0, 1, 0);
  for (let i = 0; i < sides; i++) mb.tri(s + i, s + (i + 1) % sides, ap);
}
let TREES = null;
function treeTemplates() {
  if (TREES) return TREES;
  const mb = new MB(); TREES = [];
  // (the trunks begin half a metre below the ground)
  // ginkgo: slender cone of stacked tiers
  mb.reset(0, 0); mb.c(0x6b5a48); mb.cyl(0, -0.5, 0, 0.18, 0.1, 3.9, 5);
  blob(mb, 0, 3.7, 0, 1.75, 1.5, 0x4f8a2c, 0x8fbc44, 7); blob(mb, 0.1, 5.6, -0.1, 1.5, 2.0, 0x5a9430, 0xa3cb4e, 8); blob(mb, 0, 7.6, 0.1, 0.95, 1.5, 0x6aa236, 0xb6d85c, 9);
  TREES.push(mb.snapshot());
  // zelkova: tall trunk, wide vase-shaped crown
  mb.reset(0, 0); mb.c(0x5d5148); mb.cyl(0, -0.5, 0, 0.22, 0.13, 4.7, 5);
  blob(mb, 0, 6.4, 0, 2.5, 1.9, 0x356b2e, 0x6fae4c, 1); blob(mb, 1.5, 5.4, 0.5, 1.7, 1.3, 0x2f6229, 0x62a044, 2);
  blob(mb, -1.4, 5.6, -0.5, 1.8, 1.4, 0x316528, 0x68a848, 3); blob(mb, 0.1, 5.3, -1.6, 1.5, 1.2, 0x2d5f27, 0x5c9a40, 4);
  TREES.push(mb.snapshot());
  // camphor-like round evergreen
  mb.reset(0, 0); mb.c(0x54483c); mb.cyl(0, -0.5, 0, 0.16, 0.1, 3.1, 5);
  blob(mb, 0, 4.0, 0, 1.9, 1.7, 0x265a32, 0x4f9450, 5); blob(mb, 0.8, 3.3, 0.6, 1.2, 1.0, 0x235430, 0x478a4a, 6);
  TREES.push(mb.snapshot());
  return TREES;
}

// ---------------------------------------------------------------- shared textures / materials
const VEND_BODY = [0xf2f2ee, 0xc8242c, 0x2258b4, 0x23272e];
function vendingAtlas() {
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 512;
  const g = cv.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 512);
  const body = ['#f2f2ee', '#c8242c', '#2258b4', '#23272e'], trim = ['#d8242c', '#ffffff', '#ffffff', '#f2b616'];
  const drinks = ['#e23b2e', '#f2a516', '#2f8f4a', '#2a6fd0', '#f4f1e4', '#7a4a2a', '#1d1d1d', '#e86aa0', '#39b5c8', '#c9d22e'];
  for (let k = 0; k < 4; k++) {
    const x = k * 128;
    g.fillStyle = body[k]; g.fillRect(x, 0, 128, 256);
    g.fillStyle = trim[k]; g.fillRect(x, 0, 128, 9);
    g.fillStyle = '#eef6fb'; g.fillRect(x + 7, 14, 114, 118);           // lit showcase
    for (let r = 0; r < 3; r++) {
      g.fillStyle = '#cfdbe2'; g.fillRect(x + 7, 14 + r * 39 + 31, 114, 8);
      for (let c = 0; c < 7; c++) {
        g.fillStyle = drinks[(k * 3 + r * 5 + c * 7) % drinks.length];
        const bx = x + 11 + c * 15.6, bh = (r + c + k) % 3 === 0 ? 27 : 23;
        g.fillRect(bx, 14 + r * 39 + 31 - bh, 11, bh);
        g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(bx + 2, 14 + r * 39 + 31 - bh + 5, 7, 6);
        g.fillStyle = (r === 2 && c > 3) ? '#e2382c' : '#2a6fd0'; g.fillRect(bx + 1, 14 + r * 39 + 33, 9, 4);
      }
    }
    g.fillStyle = trim[k]; g.fillRect(x + 7, 138, 82, 26);              // brand band
    g.fillStyle = body[k]; g.fillRect(x + 13, 147, 46, 8);
    g.fillStyle = '#30343a'; g.fillRect(x + 94, 138, 27, 46);           // coin / note unit
    g.fillStyle = '#9aa2aa'; g.fillRect(x + 99, 144, 17, 5); g.fillRect(x + 99, 154, 10, 10);
    g.fillStyle = '#3bd16f'; g.fillRect(x + 112, 156, 5, 5);
    g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x + 7, 170, 82, 3);
    g.fillStyle = '#15171a'; g.fillRect(x + 14, 200, 100, 34);          // dispensing bay
    g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(x + 18, 204, 92, 9);
    g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x, 248, 128, 8);
    g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 2; g.strokeRect(x + 1, 1, 126, 254);
  }
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

const LAMP_VS = `
uniform float uTime;
varying vec3 vCol;
#include <fog_pars_vertex>
void main(){
  float code = floor(uv.x + 0.5);
  float grp = mod(code, 2.0);
  float kind = floor(code * 0.5 + 0.01);
  float tg = mod(uTime + uv.y + grp * ${T_HALF.toFixed(1)}, ${CYCLE.toFixed(1)});
  float on = 0.0;
  if (kind < 0.5) on = 1.0 - step(${T_GREEN.toFixed(1)}, tg);
  else if (kind < 1.5) on = step(${T_GREEN.toFixed(1)}, tg) * (1.0 - step(${T_YELLOW.toFixed(1)}, tg));
  else if (kind < 2.5) on = step(${T_YELLOW.toFixed(1)}, tg);
  else if (kind < 3.5) on = (1.0 - step(${T_PED.toFixed(1)}, tg)) + step(${T_PED.toFixed(1)}, tg) * (1.0 - step(${T_PEDBLINK.toFixed(1)}, tg)) * step(0.5, fract(tg * 2.0));
  else on = step(${T_PEDBLINK.toFixed(1)}, tg);
  vCol = color * mix(0.09, 1.0, on);
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const LAMP_FS = `
varying vec3 vCol;
#include <fog_pars_fragment>
void main(){
  gl_FragColor = vec4(vCol, 1.0);
  #include <colorspace_fragment>
  #include <fog_fragment>
}`;

// ---------------------------------------------------------------- sign styles
const SIGN_SKIP = new Set(['railway', 'bus', 'park', 'entrance', 'cemetery', 'aerialway', 'harbor', 'campsite', 'golf', 'swimming', 'stadium', 'toilets', 'drinking_water', 'parking', 'bicycle_parking', 'information', 'playground', 'pitch', 'garden', 'dog_park']);
const FOOD = new Set(['restaurant', 'fast_food', 'cafe', 'bar', 'beer', 'ice_cream', 'bakery', 'food_court', 'pub', 'biergarten']);
const SHOP = new Set(['shop', 'grocery', 'clothing_store', 'alcohol_shop', 'laundry', 'music', 'pharmacy', 'bank', 'atm', 'butcher', 'hairdresser', 'car', 'fuel', 'art_gallery']);
const CONV = [['#1f8f4e', '#e8452c', '#f39a1e'], ['#1b5fb8', '#ffffff', '#1b5fb8'], ['#2fa24a', '#1f6fc2', '#ffffff'], ['#e4572e', '#f2b01e', '#e4572e']];
const FOOD_STY = [['#b3261e', '#fff7e6'], ['#f4ead2', '#5a2a16'], ['#2b2a28', '#f3d48a'], ['#e7772b', '#ffffff'], ['#1f3a5f', '#f4efe2'], ['#7a1f2b', '#ffe9c2'], ['#fff8ea', '#b3261e']];
const SHOP_STY = [['#ffffff', '#1c1c1c'], ['#17499c', '#ffffff'], ['#f2c417', '#1c1c1c'], ['#d6336c', '#ffffff'], ['#0f7a6c', '#ffffff'], ['#f5f1e8', '#2a4d8f'], ['#222831', '#ffffff'], ['#e8f3e4', '#1f6b35'], ['#6a3fa0', '#ffffff']];
function signStyle(poi, h) {
  const cls = poi.cls, sub = poi.sub;
  if (sub === 'convenience') return { bg: '#ffffff', fg: '#1a1a1a', stripes: CONV[Math.floor(h * CONV.length)], pri: 0 };
  if (FOOD.has(cls) || FOOD.has(sub)) {
    if (cls === 'cafe' || sub === 'cafe') { const s = h < 0.5 ? ['#3b2a20', '#f1e3c8'] : ['#f3ece0', '#3b2a20']; return { bg: s[0], fg: s[1], band: s[1], pri: 1 }; }
    const s = FOOD_STY[Math.floor(h * FOOD_STY.length)]; return { bg: s[0], fg: s[1], band: s[1], pri: 1 };
  }
  if (cls === 'bank' || cls === 'atm' || sub === 'bank') { const s = [['#0d3f8f', '#ffffff'], ['#0b6b4a', '#ffffff'], ['#b0182a', '#ffffff'], ['#ffffff', '#0d3f8f']][Math.floor(h * 4)]; return { bg: s[0], fg: s[1], band: s[1], pri: 2 }; }
  if (cls === 'pharmacy' || sub === 'pharmacy' || sub === 'chemist') return { bg: '#ffffff', fg: '#11803f', band: '#11803f', pri: 2 };
  if (cls === 'hospital' || sub === 'clinic' || sub === 'doctors' || sub === 'dentist' || sub === 'hospital') return { bg: '#f4fbf6', fg: '#0d6b52', band: '#3aa88a', pri: 3 };
  if (cls === 'post' || sub === 'post_office') return { bg: '#ffffff', fg: '#c8102e', band: '#c8102e', pri: 3 };
  if (cls === 'lodging' || sub === 'hotel') return { bg: '#1b2238', fg: '#e9d49a', band: '#e9d49a', pri: 3 };
  if (cls === 'cinema' || cls === 'theatre' || sub === 'cinema') return { bg: '#16161a', fg: '#ffd23f', band: '#e63946', pri: 3 };
  if (cls === 'school' || cls === 'college' || cls === 'library' || cls === 'town_hall' || sub === 'police' || sub === 'fire_station' || cls === 'museum' || cls === 'place_of_worship')
    return { bg: '#eceae4', fg: '#22313f', band: '#5b6770', pri: 4 };
  if (SHOP.has(cls)) { const s = SHOP_STY[Math.floor(h * SHOP_STY.length)]; return { bg: s[0], fg: s[1], band: s[1], pri: 2 }; }
  const s = SHOP_STY[Math.floor(h * SHOP_STY.length)]; return { bg: s[0], fg: s[1], band: s[1], pri: 4 };
}
const TREE_R = [2.0, 3.4, 2.2];            // canopy radius of each tree template at scale 1

let CTX = null;
const context = () => CTX || (CTX = document.createElement('canvas').getContext('2d'));
const clen = (s) => Array.from(s).length;
// shop name as written on a sign board: no bracketed notes, no branch suffix ("… 銀座店")
function cleanName(raw) {
  let name = String(raw).split('\n')[0].trim();
  const bare = name.replace(/[\s\u3000]*[（(][^（()）]*[)）]$/, '').trim();
  if (clen(bare) >= 2) name = bare;
  if (clen(name) > 10) {
    const parts = name.split(/[\s\u3000]+/);
    while (parts.length > 1 && /(店|支店|出張所|営業所|[0-9０-９]+[FＦ階])$/.test(parts[parts.length - 1])) parts.pop();
    name = parts.join(' ');
    if (clen(name) > 14 && parts.length > 1 && clen(parts[0]) >= 3 && /[^\x00-\x7f]/.test(parts[0])) name = parts[0];
  }
  return name;
}

// ---------------------------------------------------------------- spatial queries
// does a way lie on a deck all along, high enough that something stands below it? (then what stands on the ground minds its columns, not its course)
const raised = (r) => r.bridge && (r.cls === 'motorway' || r.high === true);
// Clearance table of one cell's roads: ground-level ways (rd) and elevated decks (elv).
function roadTable(cell) {
  const rd = [], elv = [];
  for (const r of cell.roads || []) {
    if (!r || !r.pts || r.pts.length < 4 || r.tunnel) continue;
    const kind = (r.cls === 'rail' || r.cls === 'transit') ? 2 : r.cls === 'path' ? 1 : 0;
    const hw = kind === 2 ? 2.2 : kind === 1 ? Math.min(1.3, (r.width || 3) / 2) : (r.width || 5) / 2;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < r.pts.length; i += 2) { const x = r.pts[i], z = r.pts[i + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    (raised(r) ? elv : rd).push({ r, kind, hw, x0, z0, x1, z1 });
  }
  // (kind 3: stairs, and ramps in a cutting: nothing is put up in the opening or on the steps)
  for (const d of cell.decks || []) if (d.pts && (d.stair || d.low === 1)) rd.push({ r: d, kind: 3, hw: Math.max(d.l, d.r) + 0.45, x0: d.x0, z0: d.z0, x1: d.x1, z1: d.z1 });
  return { rd, elv };
}
function segHit(list, x, z, m, mask) {
  for (let k = 0; k < list.length; k++) {
    const e = list[k];
    if (!(mask & (1 << e.kind))) continue;
    const lim = e.hw + m;
    if (x < e.x0 - lim || x > e.x1 + lim || z < e.z0 - lim || z > e.z1 + lim) continue;
    const p = e.r.pts, l2 = lim * lim;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i], az = p[i + 1], dx = p[i + 2] - ax, dz = p[i + 3] - az, d2 = dx * dx + dz * dz;
      let t = d2 > 0 ? ((x - ax) * dx + (z - az) * dz) / d2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = ax + dx * t - x, ez = az + dz * t - z;
      if (ex * ex + ez * ez < l2) return true;
    }
  }
  return false;
}
// Query closures over road tables RD (ground) / ELV (decks), buildings and water rings (world: for the bridges).
function makeQueries(RD, ELV, blds, waters, world) {
  const wet = [];
  for (const r of waters) { let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (let i = 0; i < r.length; i += 2) { if (r[i] < x0) x0 = r[i]; if (r[i] > x1) x1 = r[i]; if (r[i + 1] < z0) z0 = r[i + 1]; if (r[i + 1] > z1) z1 = r[i + 1]; } wet.push({ r, x0, z0, x1, z1 }); }
  const inWater = (x, z) => { for (let k = 0; k < wet.length; k++) { const w = wet[k]; if (x >= w.x0 && x <= w.x1 && z >= w.z0 && z <= w.z1 && pointInRing(w.r, x, z)) return true; } return false; };
  // not on / within m of a ground-level way, nor out over the water (unless it is a bridge that carries what is placed)
  const clear = (x, z, m) => !segHit(RD, x, z, m, 15) && (BASE === BASE || !inWater(x, z));
  const deck = (x, z, m) => segHit(ELV, x, z, m, 7) || !!(world && world.bridgeOver && world.bridgeOver(x, z, m));   // under (or within m of) an elevated road or a bridge
  const NR = { x: 0, z: 0, d: 0, hw: 0, tx: 1, tz: 0 };
  const nearestRoad = (x, z, maxD, vehOnly) => {
    let best = maxD * maxD, found = false;
    for (let k = 0; k < RD.length; k++) {
      const e = RD[k];
      if (e.kind >= 2 || (vehOnly && e.kind !== 0)) continue;
      if (x < e.x0 - maxD || x > e.x1 + maxD || z < e.z0 - maxD || z > e.z1 + maxD) continue;
      const p = e.r.pts;
      for (let i = 0; i + 3 < p.length; i += 2) {
        const ax = p[i], az = p[i + 1], dx = p[i + 2] - ax, dz = p[i + 3] - az, d2 = dx * dx + dz * dz;
        if (d2 < 1e-6) continue;
        let t = ((x - ax) * dx + (z - az) * dz) / d2; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const ex = ax + dx * t - x, ez = az + dz * t - z, dd = ex * ex + ez * ez;
        if (dd < best) { best = dd; found = true; const l = Math.sqrt(d2); NR.x = ax + dx * t; NR.z = az + dz * t; NR.hw = e.hw; NR.tx = dx / l; NR.tz = dz / l; }
      }
    }
    NR.d = Math.sqrt(best);
    return found ? NR : null;
  };
  const buildingAt = (x, z) => {
    for (let k = 0; k < blds.length; k++) {
      const b = blds[k], dx = x - b.cx, dz = z - b.cz;
      if (dx * dx + dz * dz > b.rad * b.rad) continue;
      if (pointInRing(b.ring, x, z)) return b;
    }
    return null;
  };
  // inside a footprint or closer than r to one of its walls (overhanging parts included)
  const bldNear = (x, z, r) => {
    const r2 = r * r;
    for (let k = 0; k < blds.length; k++) {
      const b = blds[k], lim = b.rad + r, dx = x - b.cx, dz = z - b.cz;
      if (dx * dx + dz * dz > lim * lim) continue;
      const g = b.ring, n = g.length;
      if (pointInRing(g, x, z)) return true;
      for (let i = 0; i < n; i += 2) {
        const ax = g[i], az = g[i + 1], j = (i + 2) % n, ex = g[j] - ax, ez = g[j + 1] - az, d2 = ex * ex + ez * ez;
        let t = d2 > 0 ? ((x - ax) * ex + (z - az) * ez) / d2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
        const qx = ax + ex * t - x, qz = az + ez * t - z;
        if (qx * qx + qz * qz < r2) return true;
      }
    }
    return false;
  };
  // nearest wall point: {x,z,nx,nz (outward),ex,ez (edge dir),t0,t1 (room along the edge),b,d}
  const wallOnRing = (b, x, z, best, out) => {
    const r = b.ring, n = r.length;
    for (let i = 0; i < n; i += 2) {
      const ax = r[i], az = r[i + 1], j = (i + 2) % n, dx = r[j] - ax, dz = r[j + 1] - az, d2 = dx * dx + dz * dz;
      if (d2 < 0.01) continue;
      let t = ((x - ax) * dx + (z - az) * dz) / d2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = ax + dx * t, qz = az + dz * t, dd = (qx - x) * (qx - x) + (qz - z) * (qz - z);
      if (dd < best) { best = dd; const l = Math.sqrt(d2); out.x = qx; out.z = qz; out.ex = dx / l; out.ez = dz / l; out.t0 = t * l; out.t1 = (1 - t) * l; out.b = b; }
    }
    return best;
  };
  const orient = (w) => {
    let nx = -w.ez, nz = w.ex;
    if (pointInRing(w.b.ring, w.x + nx * 0.25, w.z + nz * 0.25)) { nx = -nx; nz = -nz; }
    w.nx = nx; w.nz = nz; return w;
  };
  const nearestWall = (x, z, maxD, solidOnly) => {
    const out = { x: 0, z: 0, nx: 0, nz: 0, ex: 1, ez: 0, t0: 0, t1: 0, b: null, d: 0 };
    let best = maxD * maxD;
    for (let k = 0; k < blds.length; k++) {
      const b = blds[k], lim = b.rad + maxD, dx = x - b.cx, dz = z - b.cz;
      if (dx * dx + dz * dz > lim * lim) continue;
      if (solidOnly && b.minH > 0.5) continue;
      best = wallOnRing(b, x, z, best, out);
    }
    if (!out.b) return null;
    out.d = Math.sqrt(best); return orient(out);
  };
  // where the segment P->R leaves building b (the wall facing R)
  const exitWall = (b, px, pz, rx, rz) => {
    const r = b.ring, n = r.length, sx = rx - px, sz = rz - pz;
    let bt = -1, out = null;
    for (let i = 0; i < n; i += 2) {
      const ax = r[i], az = r[i + 1], j = (i + 2) % n, dx = r[j] - ax, dz = r[j + 1] - az, den = sx * dz - sz * dx;
      if (Math.abs(den) < 1e-9) continue;
      const t = ((ax - px) * dz - (az - pz) * dx) / den, u = ((ax - px) * sz - (az - pz) * sx) / den;
      if (t > 0 && t <= 1 && u >= 0 && u <= 1 && t > bt) {
        const l = Math.hypot(dx, dz); if (l < 0.1) continue;
        bt = t; out = { x: px + sx * t, z: pz + sz * t, ex: dx / l, ez: dz / l, t0: u * l, t1: (1 - u) * l, b, d: 0, nx: 0, nz: 0 };
      }
    }
    if (!out) return null;
    let nx = -out.ez, nz = out.ex; if (nx * sx + nz * sz < 0) { nx = -nx; nz = -nz; }
    out.nx = nx; out.nz = nz; return out;
  };
  return { clear, deck, nearestRoad, buildingAt, bldNear, inWater, wallOnRing, orient, nearestWall, exitWall };
}

const BUSY_MS = 5;      // a frame in which the map and the models have worked for so long (G.workT) has no room for props as well
const nowMs = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

// The surface under the line a → b within one cell: [t, height, t, height, …] where it bends, no more points than are needed
// to stay within tol of it.
function footBends(lat, ax, az, bx, bz, tol) {
  const T = footLine(lat, ax, az, bx, bz), out = [];
  if (!T) return out;
  const n = T.length, H = T.map((t) => lat.heightAt(ax + (bx - ax) * t, az + (bz - az) * t));
  out.push(T[0], H[0]);
  for (let i = 0; i < n - 1;) {
    let e = n - 1;
    for (; e > i + 1; e--) {
      let ok = true;
      for (let k = i + 1; k < e && ok; k++) if (Math.abs(H[i] + (H[e] - H[i]) * (T[k] - T[i]) / (T[e] - T[i]) - H[k]) > tol) ok = false;
      if (ok) break;
    }
    out.push(T[e], H[e]); i = e;
  }
  return out;
}
// moves the vertices [from, to) of a mesh up or down
function shiftY(mesh, from, to, d) {
  if (!mesh || to <= from) return;
  const a = mesh.geometry.attributes.position, p = a.array;
  for (let i = from * 3 + 1, e = to * 3; i < e; i += 3) p[i] += d;
  a.needsUpdate = true;
}

// ================================================================== Props
export class Props {
  constructor(G) {
    this.G = G;
    this.recs = new Map();        // cell.key -> record
    this.queue = [];              // cells waiting for prop generation
    this.tabs = new Map();        // cell.key -> road clearance table
    this.sigNodes = new Map();    // signalled intersections by rounded position
    this._job = null; this._fresh = false; this._skips = 0; this._waited = false;
    this.S = new MB(); this.P = new MB(); this.L = new MB(); this.T = new MB(); this.W = new LineB();
    this.RP = new MB();
    this._seats = [];             // [record, cell]…: props of the record beside a cell that has just arrived
    this._tri = []; this._ring = new Float64Array(8); this._cor = new Float64Array(12); this._do = {}; this._wr = { lo: 0, hi: 0, min: 0, g: 0, x: 0, z: 0 };
    this.stats = { cells: 0, redone: 0, seated: 0, lastMs: 0, maxMs: 0, maxStepMs: 0, seatMs: 0, lastTris: 0 };
    this.mats = null;
  }

  init() {
    this._ensureMats();
    const w = this.G.world;
    if (w) {
      if (w.onCellBuilt) w.onCellBuilt(c => this._onBuilt(c));
      if (w.onCellDisposed) w.onCellDisposed(c => this._onDisposed(c));
      if (w.cells && w.cells.forEach) w.cells.forEach(c => this._onBuilt(c));
    }
  }

  _ensureMats() {
    if (this.mats) return;
    const atlas = vendingAtlas();
    // paint keeps in front of the road it lies on at any distance, as the layers of the ground do among themselves (js/meshers.js)
    const paint = new THREE.MeshLambertMaterial({ vertexColors: true });
    paint.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', layerBias('26.0')); };
    paint.customProgramCacheKey = () => 'tw-paint';
    this.mats = {
      solid: new THREE.MeshLambertMaterial({ vertexColors: true, map: atlas }),
      paint,
      wire: new THREE.LineBasicMaterial({ color: 0x23262b }),
      lamp: new THREE.ShaderMaterial({
        uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 } }]),
        vertexShader: LAMP_VS, fragmentShader: LAMP_FS, vertexColors: true, fog: true, side: THREE.DoubleSide,
      }),
    };
  }

  // ------------------------------------------------------------ signal API (for traffic / pedestrians)
  // Phase of the signalled intersection at (x,z) (pass the node coordinates). Axis A = the node's widest road.
  phaseAt(x, z, time) {
    const t = ((((time === undefined ? this.G.time : time) + hash(x, z, 7) * CYCLE) % CYCLE) + CYCLE) % CYCLE;
    const phase = t < T_GREEN ? 'A' : t < T_YELLOW ? 'A_YELLOW' : t < T_HALF ? 'ALL_RED' : t < T_HALF + T_GREEN ? 'B' : t < T_HALF + T_YELLOW ? 'B_YELLOW' : 'ALL_RED';
    return { phase, t, cycle: CYCLE };
  }
  // 'green' | 'yellow' | 'red' for a vehicle moving along (dx,dz) (either sign) through node; null if the node has no signal.
  signalState(node, dx, dz, time) {
    const s = node && node.signal; if (!s) return null;
    const grp = Math.abs(dx * s.ax + dz * s.az) > 0.7071 ? 0 : 1;
    const t = ((((time === undefined ? this.G.time : time) + s.off + grp * T_HALF) % CYCLE) + CYCLE) % CYCLE;
    return t < T_GREEN ? 'green' : t < T_YELLOW ? 'yellow' : 'red';
  }
  // 'walk' | 'blink' | 'stop' for a pedestrian crossing the arm whose road direction is (dx,dz); null if no signal.
  pedState(node, dx, dz, time) {
    const s = node && node.signal; if (!s) return null;
    const grp = Math.abs(dx * s.ax + dz * s.az) > 0.7071 ? 1 : 0;   // walk while the *other* axis has green
    const t = ((((time === undefined ? this.G.time : time) + s.off + grp * T_HALF) % CYCLE) + CYCLE) % CYCLE;
    return t < T_PED ? 'walk' : t < T_PEDBLINK ? 'blink' : 'stop';
  }

  // true when a vehicle heading (hx,hz) must stop at the signalled node at (x,z) (red or yellow); false if green / no signal.
  isRed(x, z, hx, hz) {
    const rx = Math.round(x), rz = Math.round(z);
    let nd = this.sigNodes.get(rx * 200003 + rz);
    if (!nd) {
      for (let i = -1; i <= 1 && !nd; i++) for (let j = -1; j <= 1; j++) { const c = this.sigNodes.get((rx + i) * 200003 + rz + j); if (c && Math.abs(c.x - x) < 1.2 && Math.abs(c.z - z) < 1.2) { nd = c; break; } }
      if (!nd) return false;
    }
    const s = nd.signal, grp = Math.abs(hx * s.ax + hz * s.az) > 0.7071 ? 0 : 1;
    const t = ((((this.G.time || 0) + s.off + grp * T_HALF) % CYCLE) + CYCLE) % CYCLE;
    return t >= T_GREEN;
  }

  // Quality preset changed: switch shadow casting on every prop mesh and regenerate cells built at another density.
  applyQuality() {
    const q = (this.G.config && this.G.config.q) || {}, sh = !!q.shadow, dens = this._density();
    const set = (grp) => { for (const m of grp.children) if (m.userData.sh) m.castShadow = sh; };
    this.recs.forEach(rec => {
      set(rec.group);
      if (rec.dens !== dens && this.queue.indexOf(rec.cell) < 0 && !(this._job && this._job.cell === rec.cell)) this.queue.push(rec.cell);
    });
    if (this._job && this._job.dens !== dens && this.queue.indexOf(this._job.cell) < 0) {   // restart the cell in progress at the new density
      const cell = this._job.cell; this._abortJob(); this.queue.push(cell);
    }
  }
  _density() { const q = (this.G.config && this.G.config.q) || {}; return q.propDensity === undefined ? 0.8 : q.propDensity; }

  // ------------------------------------------------------------ lifecycle
  update() {
    const G = this.G;
    if (this.mats) this.mats.lamp.uniforms.uTime.value = (G.time || 0) % 3600;
    const fresh = this._fresh; this._fresh = false;        // the world delivered (and uploads) a new cell this frame
    if (this._seats.length) this._seatSome(2);
    // (a frame that has already opened models or taken a map cell in gets nothing more to do; at most two in a row)
    if ((this._job || this.queue.length) && this._skips < 2 && G.workT && nowMs() - G.workT > BUSY_MS) { this._skips++; return; }
    if (this._job) { this._skips = 0; this._step(fresh ? 2 : 4); return; }
    if (this.queue.length) {
      if (fresh && this._skips < 2) { this._skips++; return; }   // never start generating in the frame of a world upload
      this._skips = 0;
      let bi = 0;
      const p = G.player && G.player.pos;
      if (p && this.queue.length > 1) {
        let bd = Infinity;
        for (let i = 0; i < this.queue.length; i++) {
          const c = this.queue[i], d = (c.ox - p.x) * (c.ox - p.x) + (c.oz - p.z) * (c.oz - p.z);
          if (d < bd) { bd = d; bi = i; }
        }
      }
      const cell = this.queue[bi];
      this.queue[bi] = this.queue[this.queue.length - 1]; this.queue.pop();
      this._start(cell);
      this._step(4);
    }
  }

  _start(cell) {
    const job = { cell, rec: null, ms: 0, dens: this._density(), gen: null, fresh: false, late: [], now: false };   // (late: cells that arrive meanwhile; now: it has to be there before this step ends)
    job.gen = this._gen(cell, job);
    this._job = job;
  }
  _step(budget) {
    const job = this._job, t0 = nowMs();
    let done = false, r = null;
    BASE = NaN;
    if (budget === Infinity) job.now = true;
    try { do { r = job.gen.next(); done = r.done; } while (!done && nowMs() - t0 < budget && (r.value !== WAIT || job.now)); }
    catch (e) { console.warn('props: build failed for cell', job.cell && job.cell.key, e); done = true; if (job.rec && this.recs.get(job.cell.key) !== job.rec) this._free(job.rec); }
    BASE = NaN;
    const ms = nowMs() - t0;
    job.ms += ms; if (budget < 1e6 && ms > this.stats.maxStepMs) this.stats.maxStepMs = ms;
    if (done) {
      if (this._job === job) this._job = null;
      this.stats.cells++; this.stats.lastMs = job.ms; if (job.ms > this.stats.maxMs) this.stats.maxMs = job.ms;
      const rec = this.recs.get(job.cell.key);
      if (rec && rec === job.rec) for (const c of job.late) if (this._beside(rec, c)) this._seats.push([rec, c]);
      if (job.fresh) { try { this._recheckNeighbours(job.cell); } catch (e) { console.warn('props: neighbour check failed', e); } }
    }
  }
  _abortJob() {
    const job = this._job; if (!job) return;
    this._job = null;
    if (job.rec && this.recs.get(job.cell.key) !== job.rec) this._free(job.rec);
  }
  /**
   * Behind a loading screen, where nobody sees a frame that takes a little longer: the props of the cells around the place (x, z)
   * where the player will find himself, once the real buildings there are up (what hangs on their walls is put up with them); those
   * of the other cells too if there is time (all). The rest follows in update().
   */
  work(x, z, all) {
    const t0 = nowMs(), pl = this.G.plateau, until = !this.G.world.hurry ? 4 : this._waited ? 40 : 8;       // (the train ride is drawn meanwhile; _waited: somebody waits for nothing else any more)
    this._fresh = false; this._skips = 0;
    if (this._seats.length) this._seatSome(until / 2);
    while (nowMs() - t0 < until) {
      if (!this._job) {
        let bi = -1, bd = Infinity;
        for (let i = 0; i < this.queue.length; i++) {
          const c = this.queue[i], d = Math.hypot(Math.max(c.x0 - x, 0, x - c.x1), Math.max(c.z0 - z, 0, z - c.z1));
          if (d < bd && (d < NEAR || all) && (this._waited || !pl || !pl.comingTo || !pl.comingTo(c))) { bd = d; bi = i; }
        }
        if (bi < 0) return;
        this._start(this.queue.splice(bi, 1)[0]);
      }
      const job = this._job;
      this._step(until - (nowMs() - t0));
      if (this._job === job) return;                   // (out of time, or it waits for the painter)
    }
  }
  /** Resolves when the props around (x, z) stand, or after `ms` at the latest. */
  whenSettled(x, z, ms) {
    const t0 = nowMs(), near = (c) => Math.hypot(Math.max(c.x0 - x, 0, x - c.x1), Math.max(c.z0 - z, 0, z - c.z1)) < NEAR;
    this._waited = true;
    return new Promise((resolve) => {
      const iv = setInterval(() => {
        if (nowMs() - t0 < (ms || 5000) && (this._job && near(this._job.cell) || this.queue.some(near))) return;
        clearInterval(iv); this._waited = false; resolve();
      }, 50);
    });
  }

  /**
   * What stands within r metres of a point: [x, z, radius, kind]×n. The cells there that still wait for their props are
   * generated at once: this is for the end of a trip, while the screen is dark.
   */
  standing(x, z, r) {
    const out = [], here = (c) => c.x1 > x - r && c.x0 < x + r && c.z1 > z - r && c.z0 < z + r;
    if (this._job && here(this._job.cell)) while (this._job) this._step(Infinity);
    for (const cell of this.queue.filter(here)) {
      const i = this.queue.indexOf(cell);
      if (i < 0) continue;
      this.queue.splice(i, 1);
      while (this._job) this._step(Infinity);
      this._start(cell);
      while (this._job) this._step(Infinity);
    }
    this.recs.forEach(rec => {
      const o = rec.occ;
      if (o && here(rec.cell)) for (let i = 0; i < o.length; i += 4) if ((o[i] - x) * (o[i] - x) + (o[i + 1] - z) * (o[i + 1] - z) < r * r) out.push(o[i], o[i + 1], o[i + 2], o[i + 3]);
    });
    return out;
  }

  _onBuilt(cell) {
    if (!cell) return;
    const kept = this.recs.get(cell.key);
    if (kept ? !kept.moved : this.queue.indexOf(cell) >= 0 || (this._job && this._job.cell === cell)) return;
    this._ensureMats();
    this._fresh = true;
    try { this._markSignals(cell); } catch (e) { console.warn('props: signal marking failed', e); }
    // the cell has been built again: its props stay, on the new ground from this frame on, until they have been made again
    if (kept) { kept.moved = false; try { this._reseat(kept, null); this._tieUp(kept); this._repaint(kept, true); } catch (e) { console.warn('props: moving to the new ground failed', e); } }
    try { this._groundChanged(cell, !!this.G.noRender || !!cell.rebuilt); } catch (e) { console.warn('props: moving to the new ground failed', e); }
    this.queue.push(cell);
  }

  _free(o) {
    if (o.group) { if (o.group.parent) o.group.parent.remove(o.group); o.group.clear(); }
    for (const g of o.geos) g.dispose();
    for (const m of o.mats) m.dispose();
    for (const t of o.texs) { t.dispose(); if (t.image && 'width' in t.image) { t.image.width = 1; t.image.height = 1; } }
    o.geos.length = 0; o.mats.length = 0; o.texs.length = 0;
  }

  _onDisposed(cell) {
    if (!cell) return;
    const qi = this.queue.indexOf(cell);
    if (qi >= 0) this.queue.splice(qi, 1);
    if (this._job && this._job.cell === cell) this._abortJob();
    this.tabs.delete(cell.key);
    if (cell.nodes) for (const nd of cell.nodes) if (nd.signal) { const k = Math.round(nd.x) * 200003 + Math.round(nd.z); if (this.sigNodes.get(k) === nd) this.sigNodes.delete(k); }
    const next = cell.next || null;       // (it is replaced in this very step by a cell with a better surface: _onBuilt goes on from here)
    const rec = this.recs.get(cell.key);
    if (!rec) return;
    if (next) { next.group.add(rec.group); rec.cell = next; rec.moved = true; return; }
    this.recs.delete(cell.key);
    this._free(rec);
  }

  // ------------------------------------------------------------ on the ground, and when the ground changes
  // Height of the walking surface at the foot of something. ref: height of the bridge it stands on (NaN: it stands on the
  // ground, whatever passes above it).
  _foot(x, z, ref) {
    const w = this.G.world, y = w.groundY(x, z, ref === ref ? ref : w.terrainY(x, z));
    return y === y ? y : 0;
  }
  // can the ground, the pavements or the bridges of a cell be under props of a record?
  _beside(rec, cell) {
    const c = rec.cell, M = KERB_REACH + 12;
    return c.key !== cell.key && c.x1 > cell.x0 - M && c.x0 < cell.x1 + M && c.z1 > cell.z0 - M && c.z0 < cell.z1 + M;
  }
  // A cell has arrived or has been built again: what the props beside it stand on may have changed (their pavement can belong
  // to a street of that cell, and some stand across the border, where only the elevation data was known so far).
  _groundChanged(cell, now) {
    if (this._job && this._job.cell !== cell) this._job.late.push(cell);
    this.recs.forEach((rec) => { if (this._beside(rec, cell)) this._seats.push([rec, cell]); });
    if (now) this._seatSome(Infinity);
  }
  _seatSome(budget) {
    const t0 = nowMs(), Q = this._seats;
    while (Q.length && nowMs() - t0 < budget) {
      const [rec, cell] = Q.pop();
      if (this.recs.get(rec.cell.key) !== rec || rec.moved) continue;
      const ok = this._reseat(rec, cell); this._tieUp(rec);
      if (!ok && this.queue.indexOf(rec.cell) < 0 && !(this._job && this._job.cell === rec.cell)) { this.queue.push(rec.cell); this.stats.redone++; }
      if (rec.paint && rec.paint.far) {
        const f = rec.paint.far;
        if (f[0] < cell.x1 && f[2] > cell.x0 && f[1] < cell.z1 && f[3] > cell.z0) this._repaint(rec, false);
      }
    }
    const ms = nowMs() - t0; if (budget < 1e6 && ms > this.stats.seatMs) this.stats.seatMs = ms;
  }
  // Moves the props of a record that stand near a cell (null: all of them) to the surface as it is now, wires included. false:
  // for something that follows the ground, hangs on a wall or stood on a bridge this is not enough, it has to be made again.
  _reseat(rec, cell) {
    const it = rec.items, wr = rec.wires;
    if (!it || !it.length) return true;
    const M = KERB_REACH, D = wr && wr.length ? new Map() : null;
    let ok = true, most = 0;
    for (let o = 0; o < it.length; o += ITEM) {
      const x = it[o + 1], z = it[o + 2];
      if (cell && (x < cell.x0 - M || x > cell.x1 + M || z < cell.z0 - M || z > cell.z1 + M)) continue;
      const y = this._foot(x, z, it[o + 4]), d = y - it[o + 3], a = Math.abs(d);
      if (a < EPS_Y) continue;
      const kind = it[o];
      if (cell && a > (kind === P_RAIL || kind === P_HEDGE ? 0.05 : kind === P_WALL || it[o + 4] === it[o + 4] ? 0.5 : Infinity)) { ok = false; continue; }
      it[o + 3] = y; if (it[o + 4] === it[o + 4]) it[o + 4] = y;
      shiftY(rec.solid, it[o + 5], it[o + 6], d); shiftY(rec.lamps, it[o + 7], it[o + 8], d); shiftY(rec.boards, it[o + 9], it[o + 10], d);
      if (D && kind === P_POLE) D.set(o, d);
      if (a > most) most = a;
      this.stats.seated++;
    }
    if (D && D.size && rec.wire) {
      const a = rec.wire.geometry.attributes.position, p = a.array;
      for (let i = 0; i < wr.length; i += 3) {
        const d0 = D.get(wr[i + 1]) || 0, d1 = D.get(wr[i + 2]) || 0;
        if (d0 || d1) for (let k = 0; k < 8; k++) p[(wr[i] + k) * 3 + 1] += d0 + (d1 - d0) * WIRE_T[k];
      }
      a.needsUpdate = true;
    }
    if (most > 0) for (const m of [rec.solid, rec.lamps, rec.boards, rec.wire]) if (m && m.geometry.boundingSphere) m.geometry.boundingSphere.radius += most;
    return ok;
  }

  // The wires between two cells belong to one of them. When the poles of a record are new or have moved, those that end on them, and its own that
  // end elsewhere, are led to where the pole over there stands now; where it is gone they go, and with them a pole that has no other line.
  _tieUp(rec, was) {
    const late = [];
    for (const e of was || []) { const r = this.recs.get(e.key), q = r && r.poles && r.poles.find((q) => Math.abs(q.x - e.x) + Math.abs(q.z - e.z) < 0.02); if (q) late.push(r, q); }      // (was: the ends of the wires that were there before)
    if (was) for (const q of rec.poles || []) if (q.held) late.push(rec, q);
    this.recs.forEach((o) => {
      if (!o.ties || !o.ties.length || (o !== rec && !o.ties.some((e) => e.key === rec.cell.key))) return;
      const p = o.wire && o.wire.geometry.attributes.position, wr = o.wires;
      let hit = false;
      o.ties = o.ties.filter((e) => {
        const r = o === rec ? this.recs.get(e.key) : e.key === rec.cell.key ? rec : null;
        if (!r || !r.poles || !p) return true;      // (that cell is not there: far away)
        const q = r.poles.find((q) => Math.abs(q.x - e.x) + Math.abs(q.z - e.z) < 0.02), d = q ? r.items[q.i + 3] - e.y : 0;
        if (q && Math.abs(d) < EPS_Y) return true;
        hit = true;
        for (let k = e.w0; k < e.w1; k += 3) for (let v = 0, a = wr[k] * 3; v < 8; v++) if (q) p.array[a + v * 3 + 1] += d * WIRE_T[v]; else p.array.copyWithin(a + v * 3, a, a + 3);
        if (q) { e.y += d; return true; }
        // (gone: the line in that direction, and the pole if it was its last one)
        const s = o.poles.find((s) => s.i === e.i); if (!s) return false;
        const l = Math.hypot(e.x - e.ax, e.z - e.az) || 1; let b = 0, bd = -2;
        for (let k = 0; k < s.to.length; k += 2) { const c = s.to[k] * (e.x - e.ax) / l + s.to[k + 1] * (e.z - e.az) / l; if (c > bd) { bd = c; b = k; } }
        s.to.splice(b, 2);
        late.push(o, s);
        return false;
      });
      if (hit) p.needsUpdate = true;
    });
    for (let k = 0; k < late.length; k += 2) if (!this._tied(late[k], late[k + 1])) this._fell(late[k], late[k + 1]);
  }
  _tied(rec, s) {
    for (let k = 0, w = rec.wires; k < w.length; k += 3) if (w[k + 2] >= 0 && (w[k + 1] === s.i || w[k + 2] === s.i)) return true;
    if (rec.ties.some((e) => e.i === s.i)) return true;
    for (const o of this.recs.values()) if (o !== rec && o.ties && o.ties.some((e) => Math.abs(e.x - s.x) + Math.abs(e.z - s.z) < 0.02)) return true;
    return false;
  }
  // takes a pole out of what is drawn, with the wire from it to a house
  _fell(rec, s) {
    if (rec.poles.indexOf(s) < 0) return;
    const p = rec.wire && rec.wire.geometry.attributes.position, it = rec.items, a = rec.solid.geometry.attributes.position, f = it[s.i + 5] * 3;
    for (let i = f + 3, e = it[s.i + 6] * 3; i < e; i += 3) a.array.copyWithin(i, f, f + 3);
    a.needsUpdate = true;
    if (p) for (let k = 0, wr = rec.wires; k < wr.length; k += 3) if (wr[k + 1] === s.i) for (let v = 1, b = wr[k] * 3; v < 8; v++) p.array.copyWithin(b + v * 3, b, b + 3);
    if (p) p.needsUpdate = true;
    for (let i = 0, o = rec.occ; i < o.length; i += 4) if (o[i] === s.x && o[i + 1] === s.z) { o.splice(i, 4); break; }
    rec.poles.splice(rec.poles.indexOf(s), 1); this.stats.felled = (this.stats.felled | 0) + 1;
  }

  // Height of the bridge on whose carriageway (x, z) lies, a road being at height y there or a little above; NaN: none.
  _bridgeY(x, z, y) {
    const w = this.G.world;
    if (!w._nDecks) return NaN;
    const D = w._decksAt(x, z, y, 0), t = D.top, d = D.deck;
    if (!d || d.path || d.ring || !(t > w.terrainY(x, z) || w._wetAt(x, z))) return NaN;
    deckAt(d.pts, d.ey, x, z, this._do);
    return this._do.e < d.rd.width / 2 + 0.3 ? t : NaN;
  }
  // Lays paint on what is there: on the ground cut along its lattice, on a bridge in short pieces along the road (one that
  // ends under the paint: each piece on the side it is on).
  _lay(mb, R, from, to) {
    const w = this.G.world, t = this._tri, q = this._ring, ox = mb.ox, oz = mb.oz, C = this._cor;
    for (let o = from; o < to; o += RING) {
      const y = R[o + 8];
      for (let k = 0; k < 8; k += 2) { q[k] = R[o + k] + ox; q[k + 1] = R[o + k + 1] + oz; }
      t.length = 0;
      if (y === y) {
        const up = (q[2] - q[0]) * (q[7] - q[1]) - (q[3] - q[1]) * (q[6] - q[0]) < 0;       // (turning from the first side to the last: which way is up)
        const n = Math.max(1, Math.ceil(Math.hypot(q[6] - q[0], q[7] - q[1]) / 0.55));
        for (let k = 0; k < n; k++) {
          for (let c = 0; c < 4; c++) { const f = (k + (c > 1 ? 1 : 0)) / n, a = c === 0 || c === 3 ? 0 : 2, b = a ? 4 : 6; C[c * 3] = q[a] + (q[b] - q[a]) * f; C[c * 3 + 2] = q[a + 1] + (q[b + 1] - q[a + 1]) * f; }
          const mx = (C[0] + C[6]) / 2, mz = (C[2] + C[8]) / 2, on = this._bridgeY(mx, mz, y);
          if (on !== on && w._wetAt(mx, mz)) continue;
          for (let c = 0; c < 12; c += 3) { let h = on; if (on === on) { const v = this._bridgeY(C[c], C[c + 2], y); if (v === v) h = v; } else h = w.terrainY(C[c], C[c + 2]); C[c + 1] = h + PAINT_Y; }
          if (up) t.push(C[0], C[1], C[2], C[3], C[4], C[5], C[6], C[7], C[8], C[0], C[1], C[2], C[6], C[7], C[8], C[9], C[10], C[11]);
          else t.push(C[0], C[1], C[2], C[6], C[7], C[8], C[3], C[4], C[5], C[0], C[1], C[2], C[9], C[10], C[11], C[6], C[7], C[8]);
        }
      } else w.drape(q, PAINT_Y, t);
      if (t.length) mb.lay(t);
    }
  }
  // The paint of a record again: all of it, or only what reaches into the neighbouring cells.
  _repaint(rec, all) {
    const p = rec.paint; if (!p) return;
    const mb = this.RP.reset(rec.cell.ox, rec.cell.oz).c(0xf1f1ec), old = p.mesh;
    if (all) {
      for (let o = 0; o < p.R.length; o += RING) if (p.R[o + 8] === p.R[o + 8]) { const h = this._bridgeY((p.R[o] + p.R[o + 4]) / 2 + mb.ox, (p.R[o + 1] + p.R[o + 5]) / 2 + mb.oz, p.R[o + 8]); if (h === h) p.R[o + 8] = h; }
      this._lay(mb, p.R, 0, p.own); p.n = mb.n; p.ni = mb.ni;
    } else if (old) mb.load(old.geometry, p.n, p.ni);
    this._lay(mb, p.R, p.own, p.R.length);
    if (!old) { if (mb.ni) { p.mesh = this._addMesh(rec, mb.geometry(false), this.mats.paint, false); p.mesh.receiveShadow = true; p.mesh.renderOrder = ORDER_PAINT; } return; }
    const geo = mb.geometry(false), i = rec.geos.indexOf(old.geometry);
    old.geometry.dispose(); old.geometry = geo;
    if (i >= 0) rec.geos[i] = geo; else rec.geos.push(geo);
  }
  // Room for a board w metres wide on a wall (as makeQueries and _realWall give it): lo = what its height is counted from (the
  // ground in front, or the floor of the building where that is higher), hi = top of the wall, min = where the wall begins above
  // lo (a part of a building that hangs over open space); g = the ground in front, at (x, z). null: the floor is far above the street.
  _wallRoom(wl, w) {
    const R = this._wr, b = wl.b, base = wl.base !== undefined ? wl.base : b.baseY === b.baseY && b.baseY !== undefined ? b.baseY : this.G.world.terrainY(b.cx, b.cz);
    R.g = -Infinity;
    for (let k = -1; k <= 1; k++) {
      const u = Math.max(-wl.t0, Math.min(wl.t1, k * w / 2)), x = wl.x + wl.ex * u + wl.nx * 0.4, z = wl.z + wl.ez * u + wl.nz * 0.4, y = this._foot(x, z, NaN);
      if (y > R.g) { R.g = y; R.x = x; R.z = z; }
    }
    if (base > R.g + 2.5) return null;
    R.lo = Math.max(R.g, base); R.hi = base + (wl.rh || b.h || 3); R.min = !wl.rh && b.minH > 0.5 ? base + b.minH - R.lo : 0;
    return R;
  }

  _markSignals(cell) {
    const nodes = cell.nodes || [], placed = [];
    for (const nd of nodes) {
      if (nd.signal !== undefined) { if (nd.signal) placed.push(nd); continue; }
      nd.signal = null;
      if (!nd.major || !nd.arms || nd.arms.length < 3) continue;
      let nMaj = 0, wmax = -1, ax = 1, az = 0;
      for (const a of nd.arms) { if (MAJOR.has(a.cls)) nMaj++; if (a.width > wmax) { wmax = a.width; ax = a.dx; az = a.dz; } }
      if (!(nMaj >= 3 || (nMaj >= 2 && hash(nd.x, nd.z, 3) < 0.4))) continue;
      let near = false;
      for (const o of placed) if ((o.x - nd.x) * (o.x - nd.x) + (o.z - nd.z) * (o.z - nd.z) < 30 * 30) { near = true; break; }
      if (near) continue;
      nd.signal = { off: hash(nd.x, nd.z, 7) * CYCLE, ax, az };
      this.sigNodes.set(Math.round(nd.x) * 200003 + Math.round(nd.z), nd);
      placed.push(nd);
    }
  }

  // shadow = whether this mesh should cast shadows when the quality preset has shadows on
  _addMesh(rec, geo, mat, shadow) {
    const m = new THREE.Mesh(geo, mat), q = this.G.config && this.G.config.q;
    m.userData.sh = !!shadow; m.castShadow = !!shadow && !!(q && q.shadow); m.receiveShadow = false;
    m.matrixAutoUpdate = false; m.updateMatrix();
    rec.geos.push(geo); rec.group.add(m);
    return m;
  }

  // A cell that has just been generated may reveal that posts of neighbours generated before it was loaded stand on
  // one of its roads or inside one of its buildings (ways are clipped at cell borders): regenerate those neighbours.
  _recheckNeighbours(cell) {
    const rd = this._tab(cell).rd, blds = cell.buildings || [], M = 40;
    this.recs.forEach(rec => {
      const c = rec.cell, o = rec.occ;
      if (c === cell || !o || !rec.seen || rec.seen.has(cell.key)) return;
      if (c.x1 < cell.x0 - 1 || c.x0 > cell.x1 + 1 || c.z1 < cell.z0 - 1 || c.z0 > cell.z1 + 1) return;
      for (let i = 0; i < o.length; i += 4) {
        const x = o[i], z = o[i + 1], kind = o[i + 3];
        if (kind === 4 || x < cell.x0 - M || x > cell.x1 + M || z < cell.z0 - M || z > cell.z1 + M) continue;
        let bad = segHit(rd, x, z, 0.1, 7) || (cell.water || []).some((r) => pointInRing(r, x, z));
        for (let k = 0; k < blds.length && !bad; k++) {
          const b = blds[k], dx = x - b.cx, dz = z - b.cz;
          if (dx * dx + dz * dz <= b.rad * b.rad && pointInRing(b.ring, x, z)) bad = true;
        }
        if (bad) { if (this.queue.indexOf(c) < 0) this.queue.push(c); this.stats.redone++; return; }
      }
    });
  }

  /** Ask for the props of a cell to be generated again (the real buildings on screen there have changed). */
  regenerate(cell) {
    if (!cell || !this.recs.has(cell.key) || this.queue.indexOf(cell) >= 0) return;
    if (this._job && this._job.cell === cell) this._abortJob();
    this.queue.push(cell);
  }
  // A wall-mounted item on a building that is drawn as a real model: move the mounting point from the map outline onto
  // the model's own wall and take the model's height there (wl.rh, above its floor wl.base). false = the model has no
  // matching wall nearby.
  _realWall(wl) {
    const pl = this.G.plateau;
    if (!pl || !pl.wallNear) return false;
    const r = pl.wallNear(wl.x, wl.z, wl.nx, wl.nz, 3);
    if (!r) return false;
    const flip = r.ex * wl.ex + r.ez * wl.ez < 0;
    wl.x = r.x; wl.z = r.z; wl.nx = r.nx; wl.nz = r.nz; wl.ex = flip ? -r.ex : r.ex; wl.ez = flip ? -r.ez : r.ez;
    if (r.t0 + r.t1 >= 2) { wl.t0 = flip ? r.t1 : r.t0; wl.t1 = flip ? r.t0 : r.t1; }
    else { wl.t0 = Math.min(wl.t0, 1.2); wl.t1 = Math.min(wl.t1, 1.2); }   // a finely divided wall: stay close to the found point
    wl.rh = r.top; wl.base = r.base;
    return true;
  }

  _tab(cell) {
    let t = this.tabs.get(cell.key);
    if (!t) { t = roadTable(cell); this.tabs.set(cell.key, t); }
    return t;
  }
  _cellAt(x, z) {
    const cells = this.G.world && this.G.world.cells;
    if (cells) for (const c of cells.values()) if (x >= c.x0 && x < c.x1 && z >= c.z0 && z < c.z1) return c;
    return null;
  }
  // roads, decks, buildings and water of every loaded cell that touch the rectangle
  _gather(x0, z0, x1, z1, own) {
    const RD = [], ELV = [], blds = [], waters = [], keys = new Set();
    let n = 0;
    const add = (c) => {
      n++; keys.add(c.key);
      const t = this._tab(c);
      for (const e of t.rd) if (e.x1 >= x0 && e.x0 <= x1 && e.z1 >= z0 && e.z0 <= z1) RD.push(e);
      for (const e of t.elv) if (e.x1 >= x0 && e.x0 <= x1 && e.z1 >= z0 && e.z0 <= z1) ELV.push(e);
      for (const b of c.buildings || []) if (b.cx + b.rad >= x0 && b.cx - b.rad <= x1 && b.cz + b.rad >= z0 && b.cz - b.rad <= z1) blds.push(b);
      for (const w of c.water || []) waters.push(w);
    };
    const cells = this.G.world && this.G.world.cells;
    let seenOwn = false;
    if (cells && cells.forEach) cells.forEach(c => { if (c.x1 < x0 || c.x0 > x1 || c.z1 < z0 || c.z0 > z1) return; if (c === own) seenOwn = true; add(c); });
    if (own && !seenOwn) add(own);
    return { RD, ELV, blds, waters, n, keys };
  }

  // ------------------------------------------------------------ the cell build (time-sliced: yields between stages)
  *_gen(cell, job) {
    if (!cell || !cell.group) return;
    const G = this.G, w0 = G.world, dens = job.dens, lat = cell.lat;
    const ox = cell.ox, oz = cell.oz;
    const S = this.S.reset(ox, oz), P = this.P.reset(ox, oz), L = this.L.reset(ox, oz), T = this.T.reset(ox, oz), W = this.W;
    W.reset(ox, oz);
    const rec = { cell, group: new THREE.Group(), geos: [], mats: [], texs: [], dens, occ: null, seen: null, moved: false,
      items: null, wires: null, paint: null, solid: null, lamps: null, boards: null, wire: null };       // (for _reseat and _repaint)
    rec.group.name = 'props';
    cell._propRev = cell.plateauRev | 0;   // which real buildings were on screen when the wall-mounted items were placed
    job.rec = rec;
    const nodes = cell.nodes || [], pois = cell.pois || [], greens = cell.green || [];

    // ---- clearance queries: this cell plus whatever is loaded within 30 m of it (roads are clipped at cell borders)
    const EDGE = 30, ownRD = this._tab(cell).rd;
    const Q = this._gather(cell.x0 - EDGE, cell.z0 - EDGE, cell.x1 + EDGE, cell.z1 + EDGE, cell);
    const { clear, deck, nearestRoad, buildingAt, bldNear, inWater, wallOnRing, orient, nearestWall, exitWall } = makeQueries(Q.RD, Q.ELV, Q.blds, Q.waters, G.world);
    // shared occupancy of everything standing on the ground: x, z, radius, kind (P_…)
    const occ = [];
    const occFree = (x, z, r) => {
      for (let i = 0; i < occ.length; i += 4) { const dx = occ[i] - x, dz = occ[i + 1] - z, rr = r + occ[i + 2]; if (dx * dx + dz * dz < rr * rr) return false; }
      return !w0.barred(x, z, Math.min(r, 0.35), w0.floorY(x, z, BASE === BASE ? BASE : w0.terrainY(x, z)));      // (nor in a pier, a wall or a railing)
    };
    this.recs.forEach(r => {                           // posts of the neighbouring cells that stand right at the shared border
      const c = r.cell, o = r.occ;
      if (c === cell || !o || c.x1 < cell.x0 - 1 || c.x0 > cell.x1 + 1 || c.z1 < cell.z0 - 1 || c.z0 > cell.z1 + 1) return;
      for (let i = 0; i < o.length; i += 4) if (o[i] > cell.x0 - 4 && o[i] < cell.x1 + 4 && o[i + 1] > cell.z0 - 4 && o[i + 1] < cell.z1 + 4) occ.push(o[i], o[i + 1], o[i + 2], o[i + 3]);
    });
    const occOwn = occ.length;
    const nodeR = nodes.map(nd => { let w = 0; if (nd.arms) for (const a of nd.arms) w = Math.max(w, (a.width || 0) + 2 * (a.sidewalk || 0)); return w / 2; });
    const nearNode = (x, z, extra) => {
      for (let k = 0; k < nodes.length; k++) { const nd = nodes[k], r = nodeR[k] + extra, dx = x - nd.x, dz = z - nd.z; if (dx * dx + dz * dz < r * r) return true; }
      return false;
    };
    // (furniture along the streets; where one crosses water it is a bridge and has none of it)
    const walk = (r, start, step, fn) => {
      const p = r.pts, on = r.on; let acc = 0, next = start, k = 0;
      for (let i = 0; i + 3 < p.length; i += 2) {
        const ax = p[i], az = p[i + 1], dx = p[i + 2] - ax, dz = p[i + 3] - az, l = Math.hypot(dx, dz);
        if (l < 1e-6) continue;
        const tx = dx / l, tz = dz / l;
        while (next <= acc + l) { const t = next - acc; if (on && on[i >> 1]) k++; else fn(ax + tx * t, az + tz * t, tx, tz, k++); next += step; }
        acc += l;
      }
    };
    // ---- standing on the ground. Everything put up between stand() and stood() is one prop: its heights count from its foot
    const items = [], wires = [];
    const stand = (kind, x, z, y) => {
      const h = y === undefined ? this._foot(x, z, BASE) : y;
      items.push(kind, x, z, h, BASE === BASE ? h : NaN, S.n, S.n, L.n, L.n, T.n, T.n);
      S.at(h); L.at(h); T.at(h);
      return h;
    };
    const stood = () => { const o = items.length - ITEM; items[o + 6] = S.n; items[o + 8] = L.n; items[o + 10] = T.n; S.at(0); L.at(0); T.at(0); };
    // a place to stand on: not on the brink of something (a retaining wall, a cutting, a shore: within r metres the ground
    // breaks off), not in the opening that was made for a railway, and no steeper than m (rise per run)
    const firm = (x, z, r, m) => {
      const y = w0.terrainY(x, z), far = m * r * 1.42, c = w0.cellAt(x, z);
      if (c && c.beds && c.beds.cut && c.lat && Math.abs(c.lat.heightAt(x, z) - y) > 0.02) return false;
      for (let k = -1; k <= 1; k += 2) {
        const a = w0.terrainY(x + r, z + r * k) - y, b = w0.terrainY(x - r, z - r * k) - y;
        if (!(Math.abs(a) <= far && Math.abs(b) <= far && Math.abs(a + b) <= 0.18 + 0.25 * r)) return false;
      }
      return !(w0.shoreDist(x, z, r) < r);
    };
    // is something h metres high free of what passes above its foot (at height y): a bridge, an elevated road?
    const headroom = (x, z, y, h) => {
      if (w0.roofY(x, z, y) < y + h) return false;
      for (let k = 0; k < 4; k++) if (w0.roofY(x + (k & 1 ? 0.6 : -0.6), z + (k & 2 ? 0.6 : -0.6), y) < y + h) return false;
      return true;
    };
    // first free kerbside spot for a post h metres high, searching outward from (bx,bz) along (ux,uz): offset in metres or -1.
    // Carriageways / tracks in the way are stepped over (divided roads, neighbouring arms); a building ends the search, and so
    // does the edge of the bridge or of the embankment that carries the road (ry: height of the road there).
    const postSpot = (bx, bz, ux, uz, s0, s1, tight, h, ry) => {
      const free = (x, z) => {
        if (!clear(x, z, 0.2) || !occFree(x, z, 0.4)) return false;
        const y = w0.floorY(x, z, BASE === BASE ? BASE : w0.terrainY(x, z));
        if (!(Math.abs(y - ry) < 0.9)) return false;
        const on = BASE === BASE && w0._decksAt(x, z, BASE, 0.2).top > -Infinity;         // (on the bridge, clear of its railing)
        return (on || (!w0._wetAt(x, z) && firm(x, z, 0.35, 0.8))) && headroom(x, z, y, h);
      };
      for (let s = s0; s <= s1 + 1e-6; s += 0.5) {
        const x = bx + ux * s, z = bz + uz * s;
        if (bldNear(x, z, 0.15)) {
          if (s === s0 && !bldNear(bx + ux * tight, bz + uz * tight, 0.12) && free(bx + ux * tight, bz + uz * tight)) return tight;
          return -1;
        }
        if (free(x, z)) return s;
        if (BASE === BASE && Math.abs(w0.floorY(x, z, BASE) - ry) > 0.9) return -1;
      }
      return -1;
    };
    yield;

    // height of the bridge a junction lies on (NaN: it is on the ground)
    const deckOf = (nd) => {
      for (const e of ownRD) {
        const r = e.r, p = r.pts;
        if (!r.on || nd.x < e.x0 - 0.5 || nd.x > e.x1 + 0.5 || nd.z < e.z0 - 0.5 || nd.z > e.z1 + 0.5) continue;
        for (let i = 0; i + 1 < p.length; i += 2) if (Math.abs(p[i] - nd.x) < 0.3 && Math.abs(p[i + 1] - nd.z) < 0.3 && (r.on[i >> 1] || (i && r.on[(i >> 1) - 1]))) return r.ey[i >> 1];
      }
      return NaN;
    };

    // may a bridge carry the road at (x, z)?
    const dks = [];
    if (w0._nDecks) w0.cells.forEach((c) => { for (const d of c.decks) if (!d.path && !d.ring && d.x1 > cell.x0 - EDGE && d.x0 < cell.x1 + EDGE && d.z1 > cell.z0 - EDGE && d.z0 < cell.z1 + EDGE) dks.push(d); });
    const bridged = (x, z) => { for (let k = 0; k < dks.length; k++) { const d = dks[k]; if (x > d.x0 && x < d.x1 && z > d.z0 && z < d.z1) return true; } return false; };

    // ================= crosswalks, stop lines, signals
    // (paint: what lies in this cell, and what reaches into another one: laid again when that arrives)
    const paintIn = [], paintOut = [];
    const stripe = (x, z, ux, uz, vx, vz, y) => {           // around (x, z), half its size across (u) and along the road (v); y: height of the road there
      const c = [x - ux - vx, z - uz - vz, x + ux - vx, z + uz - vz, x + ux + vx, z + uz + vz, x - ux + vx, z - uz + vz];
      let own = true, on = false;
      for (let k = 0; k < 8; k += 2) {
        if (!(c[k] >= cell.x0 && c[k] < cell.x1 && c[k + 1] >= cell.z0 && c[k + 1] < cell.z1)) own = false;
        if (!on && bridged(c[k], c[k + 1])) { const b = this._bridgeY(c[k], c[k + 1], y); on = b === b; }       // (a street bridge under one of its corners)
      }
      if (!on && cell.water.length && w0._wetAt(x, z)) return;       // (the street is wider here than its bridge)
      (own ? paintIn : paintOut).push(c[0] - ox, c[1] - oz, c[2] - ox, c[3] - oz, c[4] - ox, c[5] - oz, c[6] - ox, c[7] - oz, on ? y : NaN);
    };
    let nn = 0;
    for (const nd of nodes) {
      const arms = nd.arms; if (!arms || arms.length < 3) continue;
      if ((++nn & 3) === 0) { BASE = NaN; yield; }
      const nb = deckOf(nd), ny = nb === nb ? nb : w0.terrainY(nd.x, nd.z);
      // height of an arm d metres from the junction, found by going there; onBridge: the same where a bridge carries it, else NaN
      const over = dks.length && (bridged(nd.x, nd.z) || arms.some((a) => bridged(nd.x + a.dx * 12, nd.z + a.dz * 12) || bridged(nd.x + a.dx * 24, nd.z + a.dz * 24)));
      const roadY = (a, d) => {
        if (!over) return w0.terrainY(nd.x + a.dx * d, nd.z + a.dz * d);
        let y = ny; const n = Math.max(1, Math.ceil(d / 3));
        for (let k = 1; k <= n; k++) { const x = nd.x + a.dx * d * k / n, z = nd.z + a.dz * d * k / n, b = this._bridgeY(x, z, y); y = b === b ? b : w0.terrainY(x, z); }
        return y;
      };
      const onBridge = (a, d, y) => over ? this._bridgeY(nd.x + a.dx * d, nd.z + a.dz * d, y) : NaN;
      BASE = nb;
      const sig = nd.signal, hn = hash(nd.x, nd.z, 11);
      let anySide = false, firstMaj = -1;
      for (let i = 0; i < arms.length; i++) { if (arms[i].sidewalk > 0) anySide = true; if (firstMaj < 0 && MAJOR.has(arms[i].cls)) firstMaj = i; }
      for (let i = 0; i < arms.length; i++) {
        const a = arms[i];
        if (a.cls === 'service' || a.cls === 'motorway' || a.cls === 'path' || !(a.width > 0)) continue;
        let sb = 0;
        for (let j = 0; j < arms.length; j++) {
          if (j === i) continue;
          const b = arms[j], cr = Math.abs(a.dx * b.dz - a.dz * b.dx);
          if (cr > 0.35) sb = Math.max(sb, (b.width / 2) / Math.max(cr, 0.6) + 0.6);
        }
        if (!sb) continue;
        sb = Math.min(sb, 16);
        const isMaj = MAJOR.has(a.cls), w = a.width;
        const want = sig ? (isMaj || w >= 5 * WS) : isMaj ? (i === firstMaj && hn < 0.3) : (anySide && w >= 4 * WS && hash(nd.x + a.dx * 5, nd.z + a.dz * 5, 12) < 0.5);
        if (!want) continue;
        const depth = isMaj ? (w >= 12 * WS ? 4 : 3) : 2.4, lx = -a.dz, lz = a.dx;
        const mx = nd.x + a.dx * (sb + depth / 2), mz = nd.z + a.dz * (sb + depth / 2);
        const cnt = Math.max(1, Math.floor((w - 0.7 + 0.45) / 0.9)), st = -(cnt * 0.9 - 0.45) / 2 + 0.225;
        const cy = roadY(a, sb + depth / 2);
        for (let k = 0; k < cnt; k++) {
          const u = st + k * 0.9;
          stripe(mx + lx * u, mz + lz * u, lx * 0.225, lz * 0.225, a.dx * depth / 2, a.dz * depth / 2, cy);
        }
        const stopD = sb + depth + 1.3, ry = roadY(a, stopD);
        if (sig || isMaj) {
          const half = w >= 7 * WS, u0 = half ? 0.15 : -w / 2 + 0.3, u1 = w / 2 - 0.3, um = (u0 + u1) / 2;
          stripe(nd.x + a.dx * stopD + lx * um, nd.z + a.dz * stopD + lz * um, lx * (u1 - u0) / 2, lz * (u1 - u0) / 2, a.dx * 0.22, a.dz * 0.22, ry);
        }
        if (!sig) continue;
        // --- vehicle signal: pole on the kerb to the approaching driver's left (the right-hand kerb when the left is
        //     not free), arm reaching over the approach lane, lamps facing oncoming traffic
        const grp = Math.abs(a.dx * sig.ax + a.dz * sig.az) > 0.7071 ? 0 : 1, off = sig.off;
        const std = w / 2 + (a.sidewalk > 0 ? 0.7 : 0.35), tight = w / 2 + 0.24;
        const bx0 = nd.x + a.dx * (stopD + 0.4), bz0 = nd.z + a.dz * (stopD + 0.4);
        const sy = BASE = onBridge(a, stopD + 0.4, ry);
        let sgn = 1, side = postSpot(bx0, bz0, lx, lz, std, std + 8, tight, 6.8, ry);
        if (side < 0) { sgn = -1; side = postSpot(bx0, bz0, -lx, -lz, std, std + 8, tight, 6.8, ry); }
        const ux = lx * sgn, uz = lz * sgn, hasPole = side >= 0;
        const px = bx0 + ux * side, pz = bz0 + uz * side;
        if (hasPole) {
          occ.push(px, pz, 0.35, P_SIGNAL);
          stand(P_SIGNAL, px, pz);
          let armL = Math.min(Math.max(sgn > 0 ? side - w * 0.25 : side + w * 0.25, 1.4), 7.5);
          // below a viaduct the lamps hang as high as the deck leaves room, not lower than a truck needs
          const gy = sy === sy ? sy : w0.terrainY(px, pz), over = (from, to) => { let y = Infinity; for (let k = 0; k <= 4; k++) { const q = from + (to - from) * k / 4; y = Math.min(y, w0.roofY(px - ux * q, pz - uz * q, gy)); } return y; };
          let roof = over(0, armL), least = 4.75;
          if (roof - gy < least + 0.6) { armL = 0; roof = over(-0.7, 0.7); least = 3; }      // (no room for an arm over the lanes: the lamps sit on the post itself, beside them)
          const HY = Math.max(least, Math.min(6.1, roof - gy - 0.6));
          S.c(0x8d9096); S.cyl(px, -FOOT, pz, 0.12, 0.09, HY + 0.5 + FOOT, 6);
          if (armL > 0) {
            S.beam(px, HY + 0.25, pz, px - ux * (armL - 0.5), HY + 0.25, pz - uz * (armL - 0.5), 0.05);
            S.beam(px, HY - 0.9, pz, px - ux * Math.min(1.4, armL * 0.5), HY + 0.2, pz - uz * Math.min(1.4, armL * 0.5), 0.03);
          }
          const hx = px - ux * armL + (armL > 0 ? 0 : a.dx * 0.24), hz = pz - uz * armL + (armL > 0 ? 0 : a.dz * 0.24);
          S.c(0x3a3d42); S.box(hx, HY, hz, lx * 0.66, 0, lz * 0.66, 0, 0.23, 0, a.dx * 0.1, 0, a.dz * 0.1);
          S.c(0x2c2f33); S.box(hx + a.dx * 0.2, HY + 0.245, hz + a.dz * 0.2, lx * 0.68, 0, lz * 0.68, 0, 0.015, 0, a.dx * 0.12, 0, a.dz * 0.12);
          const LC = [0x18e6a2, 0xffc21a, 0xff2d1c];
          for (let k = 0; k < 3; k++) {
            const u = (1 - k) * 0.42, cx = hx + lx * u + a.dx * 0.108, cz = hz + lz * u + a.dz * 0.108;
            L.c(LC[k]);
            const code = grp + k * 2, c0 = L.v(cx, HY, cz, a.dx, 0, a.dz, code, off), s0 = L.n;
            for (let m = 0; m < 8; m++) { const an = m / 8 * Math.PI * 2, cu = Math.cos(an) * 0.15, cv = Math.sin(an) * 0.15; L.v(cx + lx * cu, HY + cv, cz + lz * cu, a.dx, 0, a.dz, code, off); }
            for (let m = 0; m < 8; m++) L.tri(c0, s0 + m, s0 + (m + 1) % 8);
          }
          stood();
        }
        // --- pedestrian signals on both sides of this arm's crosswalk
        if (w >= 6 * WS) {
          const pgrp = 1 - grp, cbx = nd.x + a.dx * (sb + depth + 0.5), cbz = nd.z + a.dz * (sb + depth + 0.5);
          const pry = roadY(a, sb + depth + 0.5), pb = onBridge(a, sb + depth + 0.5, pry);
          for (let sd = 0; sd < 2; sd++) {
            const dx = sd === 0 ? ux : -ux, dz = sd === 0 ? uz : -uz;
            let qx, qz;
            if (sd === 0 && hasPole && side <= std + 2.5) { qx = px; qz = pz; BASE = sy; stand(P_SIGNAL, qx, qz); }
            else {
              BASE = pb;
              const s2 = postSpot(cbx, cbz, dx, dz, std, std + 2.5, tight, 3.4, pry);
              if (s2 < 0) continue;
              qx = cbx + dx * s2; qz = cbz + dz * s2;
              occ.push(qx, qz, 0.3, P_SIGNAL);
              stand(P_SIGNAL, qx, qz);
              S.c(0x8d9096); S.cyl(qx, -FOOT, qz, 0.07, 0.06, 3.2 + FOOT, 5);
            }
            const fx = -dx, fz = -dz, bx = qx + fx * 0.2, bz = qz + fz * 0.2, BY = 2.75;
            S.c(0x34373c); S.box(bx, BY, bz, a.dx * 0.17, 0, a.dz * 0.17, 0, 0.33, 0, fx * 0.09, 0, fz * 0.09);
            S.c(0x2c2f33); S.box(bx + fx * 0.15, BY + 0.34, bz + fz * 0.15, a.dx * 0.19, 0, a.dz * 0.19, 0, 0.012, 0, fx * 0.08, 0, fz * 0.08);
            for (let k = 0; k < 2; k++) {       // k=0 red (top), k=1 green (bottom)
              L.c(k === 0 ? 0xff3a24 : 0x20e69a);
              const code = pgrp + (k === 0 ? 4 : 3) * 2, cy = BY + (k === 0 ? 0.155 : -0.155);
              const cx = bx + fx * 0.095, cz = bz + fz * 0.095, hu = 0.12;
              const v0 = L.v(cx - a.dx * hu, cy - 0.12, cz - a.dz * hu, fx, 0, fz, code, off), v1 = L.v(cx + a.dx * hu, cy - 0.12, cz + a.dz * hu, fx, 0, fz, code, off);
              const v2 = L.v(cx + a.dx * hu, cy + 0.12, cz + a.dz * hu, fx, 0, fz, code, off), v3 = L.v(cx - a.dx * hu, cy + 0.12, cz - a.dz * hu, fx, 0, fz, code, off);
              L.quad(v0, v1, v2, v3);
            }
            stood();
          }
        }
        BASE = nb;
      }
    }
    BASE = NaN;
    yield;

    // ================= the paint, laid on the road
    const nIn = paintIn.length, R = new Float32Array(nIn + paintOut.length);
    R.set(paintIn); R.set(paintOut, nIn);
    P.c(0xf1f1ec);
    for (let o = 0; o < nIn; o += RING * 48) { this._lay(P, R, o, Math.min(nIn, o + RING * 48)); yield; }
    const paint = R.length ? { mesh: null, R, own: nIn, n: P.n, ni: P.ni, far: null } : null;
    if (paint && paintOut.length) {
      const f = paint.far = [Infinity, Infinity, -Infinity, -Infinity];
      for (let o = nIn; o < R.length; o += RING) for (let k = 0; k < 8; k += 2) { const x = R[o + k] + ox, z = R[o + k + 1] + oz; if (x < f[0]) f[0] = x; if (z < f[1]) f[1] = z; if (x > f[2]) f[2] = x; if (z > f[3]) f[3] = z; }
      this._lay(P, R, nIn, R.length);
      yield;
    }

    // wires: from pole to pole at the height they have on each
    // … but none through a viaduct or a footbridge, nor over one
    const passes = (x0, y0, z0, x1, y1, z1, sag, drop) => {
      if (!w0._nDecks) return true;
      const n = Math.max(2, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / 2.5));
      for (let k = 1; k < n + (drop ? 1 : 0); k++) { const t = k / n, X = x0 + (x1 - x0) * t, Z = z0 + (z1 - z0) * t; const y = y0 + (y1 - y0) * t; if (w0.roofY(X, Z, Math.max(w0.terrainY(X, Z), y - 7.6)) < y - sag * 4 * t * (1 - t) + 0.5) return false;
        // (… a railway or an expressway close above the ground, too, which counts as the floor for who asks from the height of the poles)
        const D = w0._decksAt(X, Z, w0.terrainY(X, Z) + 1.2, 0); if (D.over !== null && (D.over.rail || D.over.motor) && D.roof < y + 0.5) return false; }
      return true;
    };
    // the wires between two poles (a: of this cell; b: of this one or, far, of the next): [height on the poles, place across at a and at b, sag]… Empty: none has room there
    const poles = [], links = [], ties = [];
    const join = (a, b, far) => {
      const d = Math.hypot(a.x - b.x, a.z - b.z), py = a.y, qy = b.y, V = [];
      if (d >= SPAN || d < 1) return false;
      const sag = 0.12 + d * 0.016, ux = b.x - a.x, uz = b.z - a.z, at = (t) => py + (qy - py) * t - w0.floorY(a.x + ux * t, a.z + uz * t), g1 = at(0.25), g2 = at(0.5), g3 = at(0.75);
      const room = (h, s) => h + Math.min(g1 - 0.75 * s, g2 - s, g3 - 0.75 * s) > 3.2;      // (over a rise in the ground or a bridge some would hang too low)
      const s = far !== undefined && a.nx * b.nx + a.nz * b.nz < 0 ? -1 : 1;                 // (cross arms that look the other way: the wires do not cross each other)
      const one = (h, m, sag) => { if (passes(a.x + a.nx * m, py + h, a.z + a.nz * m, b.x + b.nx * m * s, qy + h, b.z + b.nz * m * s, sag, false)) V.push(h, m, m * s, sag); };
      if (room(8.58, sag)) for (let m = -1; m <= 1; m++) one(8.58, 0.8 * m, sag);
      if (room(7.78, sag * 1.15)) for (let m = -1; m <= 1; m += 2) one(7.78, 0.55 * m, sag * 1.15);
      if (room(5.9, sag * 1.5)) one(5.9, 0, sag * 1.5);
      if (!V.length) return false;
      a.to.push(ux / d, uz / d); if (!far) b.to.push(-ux / d, -uz / d);
      links.push([a, b, far, V]);
      return true;
    };

    // ================= along-road furniture: utility poles + wires, lamps, guard rails, vending machines
    const trees = [];                                  // collected first, emitted last (lowest priority for the triangle budget)
    const vend = [], maxVend = Math.round(12 * dens);
    let guardN = 0; const maxGuard = Math.round(26 * dens);
    const lined = streetLines(cell), main = Q.RD.filter((e) => e.kind === 0 && (e.r.cls === 'trunk' || e.r.cls === 'primary' || e.r.cls === 'secondary')), squares = (cell.areas || []).filter((a) => a.kind === 'pedestrian'), halts = lined ? (cell.areas || []).filter((a) => a.kind === 'platform') : [];
    for (const e of ownRD) {
      if (e.kind !== 0) continue;
      const r = e.r, cls = r.cls, hw = e.hw, sw = r.sidewalk || 0;
      if (r.bridge || cls === 'motorway' || cls === 'service') continue;
      yield;
      const rh = hash(r.pts[0], r.pts[1], 21), len = r.len || 0;
      const big = cls === 'trunk' || cls === 'primary' || cls === 'secondary';
      if (big || (cls === 'tertiary' && sw > 0)) {
        const step = big ? 14 : 20, off = hw + (sw >= 2.2 ? 0.5 : Math.max(0.45, sw * 0.28)), keep = 0.55 + 0.45 * dens;
        walk(r, 5 + rh * 6, step, (x, z, tx, tz, k) => {
          const s = k % 2 ? -1 : 1, px = x + tz * s * off, pz = z - tx * s * off, h = hash(px, pz, 22);
          if (h > keep || nearNode(px, pz, 5) || !clear(px, pz, 0.35) || buildingAt(px, pz)) return;
          trees.push(px, pz, rh < 0.45 ? 0 : rh < 0.85 ? 1 : 2, 0.85 + h * 0.35, off - hw - 0.22, tx, tz);      // (between the kerb stone and the tactile strip, js/cellmesh.js; … and how far its bed may reach to both sides)
        });
      }
      if (big) {
        // street lamps
        walk(r, 12 + rh * 6, 42, (x, z, tx, tz, k) => {
          const s = k % 2 ? 1 : -1, o = hw + 0.5, px = x + tz * s * o, pz = z - tx * s * o;
          if (nearNode(px, pz, 2) || !clear(px, pz, 0.3) || bldNear(px, pz, 0.2) || deck(px, pz, 2.5) || !occFree(px, pz, 0.6) || !firm(px, pz, 0.35, 0.8)) return;
          occ.push(px, pz, 0.6, P_LAMP);
          stand(P_LAMP, px, pz);
          const ix = -tz * s, iz = tx * s;             // toward the carriageway
          S.c(0x7f858c); S.cyl(px, -FOOT, pz, 0.1, 0.07, 8.2 + FOOT, 6);
          S.beam(px, 8.1, pz, px + ix * 1.9, 8.45, pz + iz * 1.9, 0.045);
          S.c(0xd9dde0); S.box(px + ix * 2.15, 8.42, pz + iz * 2.15, ix * 0.42, 0, iz * 0.42, 0, 0.06, 0, tx * 0.16, 0, tz * 0.16);
          S.c(0xfff6d8); S.face(px + ix * 2.15, 8.35, pz + iz * 2.15, ix * 0.34, 0, iz * 0.34, tx * 0.11, 0, tz * 0.11, 0, -1, 0);
          stood();
        });
        // guard rails / hedges between sidewalk and carriageway
        if ((cls === 'trunk' || cls === 'primary') && sw > 0) {
          const hedge = rh > 0.62;
          walk(r, 9 + rh * 4, 11, (x, z, tx, tz, k) => {
            for (let s = -1; s <= 1; s += 2) {
              if (guardN >= maxGuard) return;
              if (s < 0 && r.swSide === 1) continue;   // (half of a divided road: pavement on the left only)
              const o = hw + 0.28, px = x + tz * s * o, pz = z - tx * s * o;
              if (hash(px, pz, 23) > 0.42 * dens + 0.1) continue;
              if (nearNode(px, pz, 8) || !clear(px + tx * 4, pz + tz * 4, 0.1) || !clear(px - tx * 4, pz - tz * 4, 0.1) || !clear(px, pz, 0.1)) continue;
              // it follows the pavement: bent where the surface under it bends (only where all of it lies in this cell)
              const u = hedge ? o + 0.25 : o, hl = hedge ? 3.9 : 4, x0 = x + tz * s * u - tx * hl, z0 = z - tx * s * u - tz * hl, x1 = x0 + tx * hl * 2, z1 = z0 + tz * hl * 2;
              if (Math.min(x0, x1) < cell.x0 || Math.max(x0, x1) >= cell.x1 || Math.min(z0, z1) < cell.z0 || Math.max(z0, z1) >= cell.z1) continue;
              const B = footBends(lat, x0, z0, x1, z1, 0.012), nB = B.length, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
              if (nB < 4) continue;
              const kerb = this._foot(mx, mz, NaN) - lat.heightAt(mx, mz);
              if (!(kerb > -0.01 && kerb < 0.2)) continue;
              { const y = w0.terrainY(mx, mz); let on = false; for (let q = -3; q <= 3 && !on; q++) on = w0.barred(mx + tx * hl * q / 3, mz + tz * hl * q / 3, 0.4, y); if (on) continue; }      // (a pier or a stair stands there)
              guardN++;
              stand(hedge ? P_HEDGE : P_RAIL, mx, mz);
              S.at(kerb);                              // (absolute heights from here on)
              const at = (t, k) => k ? z0 + (z1 - z0) * t : x0 + (x1 - x0) * t;
              if (hedge) {
                const e = 0.1 / 7.8;                   // (the shrubs begin a little inside the box they grow in)
                S.c(0x3f7038);
                for (let k = 0; k + 3 < nB; k += 2) {
                  const a = Math.max(B[k], e), b = Math.min(B[k + 2], 1 - e); if (b - a < 1e-4) continue;
                  const g = (B[k + 3] - B[k + 1]) / (B[k + 2] - B[k]);
                  S.bar(at(a, 0), B[k + 1] + g * (a - B[k]) + 0.1, at(a, 1), at(b, 0), B[k + 1] + g * (b - B[k]) + 0.1, at(b, 1), 0.62, 0.3);
                }
                S.c(0x9a9a94);
                for (let k = 0; k + 3 < nB; k += 2) S.bar(at(B[k], 0), B[k + 1] - 0.12, at(B[k], 1), at(B[k + 2], 0), B[k + 3] - 0.12, at(B[k + 2], 1), 0.34, 0.36);
              } else {
                S.c(0xe9ebec);
                for (let k = 0; k + 3 < nB; k += 2) for (const [h, th] of [[0.82, 0.035], [0.5, 0.03]]) S.beam(at(B[k], 0), B[k + 1] + h, at(B[k], 1), at(B[k + 2], 0), B[k + 3] + h, at(B[k + 2], 1), th);
                for (const t of [0.0125, 0.5, 0.9875]) { const qx = at(t, 0), qz = at(t, 1); S.hbox(qx, lat.heightAt(qx, qz) - FOOT, qz, tx, tz, 0.04, 0.86 + FOOT, 0.04); }
              }
              stood();
            }
          });
        }
      }
      if (cls === 'minor' || cls === 'tertiary') {
        // places for utility poles, on one side of the street (which of them stand: see below)
        if ((len > 10 || r.pts.length > 4) && lined < 2 && !(lined && sw > 0)) {
          const s0 = rh < 0.5 ? 1 : -1, o = hw + (sw > 0 ? 0.5 : 0.32);
          let prev = null;
          const okAt = (x, z) => clear(x, z, 0.25) && !bldNear(x, z, 0.2) && !deck(x, z, 2.5) && occFree(x, z, 0.6) && firm(x, z, 0.4, 0.9) && !(lined && segHit(main, x, z, 15, 1)) && !squares.some((a) => pointInRing(a.ring, x, z)) && !halts.some((a) => besideRing(a.ring, x, z, 50));
          walk(r, 4 + rh * 9, POLE_STEP, (x, z, tx, tz) => {
            let px = x + tz * s0 * o, pz = z - tx * s0 * o, ok = okAt(px, pz);
            if (!ok) { px = x - tz * s0 * o; pz = z + tx * s0 * o; ok = okAt(px, pz); }
            if (!ok) { prev = null; return; }
            occ.push(px, pz, 0.6, P_POLE);
            const pole = { x: px, z: pz, y: this._foot(px, pz, NaN), i: -1, nx: tz, nz: -tx, sx: x - px, sz: z - pz, to: [] };
            poles.push(pole);
            if (prev) join(pole, prev);
            prev = pole;
          });
        }
        // vending machines against walls that face this street
        walk(r, 3 + rh * 12, 16, (x, z, tx, tz) => {
          if (vend.length >= maxVend * 2) return;
          const h = hash(x, z, 31);
          if (h > 0.3 * dens) return;
          const s = hash(x, z, 32) < 0.5 ? 1 : -1, nx = tz * s, nz = -tx * s;
          const wl = nearestWall(x + nx * (hw + 2.2), z + nz * (hw + 2.2), 4.5, true);
          if (!wl || wl.t0 < 0.6 || wl.t1 < 0.6 || wl.nx * (x - wl.x) + wl.nz * (z - wl.z) <= 0.3) return;
          const cnt = (hash(x, z, 33) < 0.35 && wl.t1 > 1.7) ? 2 : 1;
          for (let m = 0; m < cnt; m++) {
            const mx = wl.x + wl.ex * 1.06 * m + wl.nx * 0.42, mz = wl.z + wl.ez * 1.06 * m + wl.nz * 0.42;
            if (!clear(mx, mz, 0.55) || buildingAt(mx, mz) || buildingAt(mx + wl.nx * 0.3, mz + wl.nz * 0.3) || !occFree(mx, mz, 0.15)) break;
            // level, on the ground its customers stand on; on a slope it needs a plinth (and it is no place for one where that gets high)
            const fx = mx + wl.nx * 0.36, fz = mz + wl.nz * 0.36, fy = this._foot(fx, fz, NaN);
            let lo = fy, hi = fy;
            for (let q = 0; q < 4; q++) { const y = this._foot(mx + wl.ex * (q & 1 ? 0.5 : -0.5) + wl.nx * (q & 2 ? 0.36 : -0.36), mz + wl.ez * (q & 1 ? 0.5 : -0.5) + wl.nz * (q & 2 ? 0.36 : -0.36), NaN); lo = Math.min(lo, y); hi = Math.max(hi, y); }
            if (hi - lo > 0.32 || w0.roofY(fx, fz, fy) < fy + 2 || w0.shoreDist(mx, mz, 1) < 1 || w0.barred(mx, mz, 0.5, fy)) break;
            let dup = false;
            for (let v = 0; v < vend.length; v += 2) if (Math.abs(vend[v] - mx) < 1 && Math.abs(vend[v + 1] - mz) < 1) { dup = true; break; }
            if (dup) break;
            vend.push(mx, mz); occ.push(mx, mz, 0.55, P_VENDING);
            const k = Math.floor(hash(mx, mz, 34) * 4);
            stand(P_VENDING, fx, fz);
            if (fy - lo > 0.01) { S.c(0x8f8f8a); S.hbox(mx, lo - fy - 0.1, mz, wl.ex, wl.ez, 0.51, fy - lo + 0.1, 0.35); }
            const dn = fy - lo > 0.01 ? 0 : 0.1;      // (its feet a little below the pavement, which is not quite level)
            S.c(VEND_BODY[k]); S.hbox(mx, -dn, mz, wl.ex, wl.ez, 0.5, 1.83 + dn, 0.36);
            S.c(0xffffff); S.panel(mx + wl.nx * 0.366, 0.915, mz + wl.nz * 0.366, wl.nx, wl.nz, 0.97, 1.8, [k / 4 + 0.002, 0.998, (k + 1) / 4 - 0.002, 0.998, k / 4 + 0.002, 0.502, (k + 1) / 4 - 0.002, 0.502]);
            stood();
          }
        });
      }
    }
    yield;

    // The row of poles of a street ends at each junction and at the border of the cell, because the map cuts the street there. The line goes on in
    // truth: every pole at the end of a row is joined to the nearest pole ahead of it that is hardly farther than two poles of a row are, over the
    // street, not over houses nor over a main road (its lines lie in the ground). (Of two cells the one that is made later draws the wires between them.)
    if (poles.length) {
      const near = [];
      this.recs.forEach((o) => {
        const c = o.cell; if (c.key === cell.key || !o.poles || c.x0 > cell.x1 + 1 || c.x1 < cell.x0 - 1 || c.z0 > cell.z1 + 1 || c.z1 < cell.z0 - 1) return;
        for (const q of o.poles) if (q.x > cell.x0 - SPAN && q.x < cell.x1 + SPAN && q.z > cell.z0 - SPAN && q.z < cell.z1 + SPAN) near.push({ x: q.x, z: q.z, y: o.items[q.i + 3], nx: q.nx, nz: q.nz, to: q.to.slice(), key: c.key });
        // (joined already from over there)
        for (const e of o.ties) if (e.key === cell.key) for (const p of poles) if (Math.abs(p.x - e.x) + Math.abs(p.z - e.z) < 0.02) { const d = Math.hypot(e.ax - p.x, e.az - p.z) || 1; p.to.push((e.ax - p.x) / d, (e.az - p.z) / d); p.held = true; }
      });
      const over = (a, b, d) => { for (let t = 2; t < d - 1; t += 2) { const x = a.x + (b.x - a.x) * t / d, z = a.z + (b.z - a.z) * t / d; if (segHit(main, x, z, 0, 1) || bldNear(x, z, 0.7)) return false; } return true; };
      const free = (p, x, z, c) => { for (let k = 0; k < p.to.length; k += 2) if (p.to[k] * x + p.to[k + 1] * z > c) return false; return true; };
      for (let e = 0; e < poles.length; e++) {
        const p = poles[e], C = [];
        if (p.to.length >= 4) continue;
        if ((e & 7) === 7) yield;
        for (const L of [poles, near]) for (const q of L) {
          const x = q.x - p.x, z = q.z - p.z, d = Math.hypot(x, z);
          if (q !== p && d < REACH && d > 5 && q.to.length < 6 && free(p, x / d, z / d, 0.35) && free(q, -x / d, -z / d, 0.7)) C.push([d, q, L === near]);
        }
        C.sort((a, b) => a[0] - b[0]);
        for (let k = 0, n = 0; k < C.length && k < 6 && n < (p.to.length ? 1 : 2); k++) {
          const [d, q, far] = C[k];
          if (k && !free(p, (q.x - p.x) / d, (q.z - p.z) / d, 0.35)) continue;
          if (!over(p, q, d) || !join(p, q, far)) continue;
          n++;
          if (p.to.length >= 4) break;
        }
      }
      // … and one that has found no other stands nowhere: a pole without a line is no pole
      for (let k = poles.length - 1; k >= 0; k--) if (!poles[k].to.length) { const p = poles[k]; for (let i = occOwn; i < occ.length; i += 4) if (occ[i] === p.x && occ[i + 1] === p.z && occ[i + 3] === P_POLE) { occ.splice(i, 4); break; } poles.splice(k, 1); }
      let n = 0;
      for (const p of poles) {
        if ((++n & 7) === 0) yield;
        const px = p.x, pz = p.z, nx = p.nx, nz = p.nz, tx = -nz, tz = nx, h = hash(px, pz, 24), me = p.i = items.length, py = p.y = stand(P_POLE, px, pz);
        S.c(0x97958e); S.cyl(px, -FOOT, pz, 0.17, 0.11, 9.2 + FOOT, 6);
        S.c(0x6f706c); S.box(px, 8.5, pz, nx * 0.95, 0, nz * 0.95, 0, 0.05, 0, tx * 0.05, 0, tz * 0.05);
        S.box(px, 7.7, pz, nx * 0.7, 0, nz * 0.7, 0, 0.05, 0, tx * 0.05, 0, tz * 0.05);
        if (h < 0.34) { S.c(0x8b9096); S.cyl(px + tx * 0.36, 6.2, pz + tz * 0.36, 0.26, 0.26, 0.85, 6); S.face(px + tx * 0.36, 7.05, pz + tz * 0.36, 0.2, 0, 0, 0, 0, 0.2, 0, 1, 0); S.box(px + tx * 0.18, 6.6, pz + tz * 0.18, tx * 0.18, 0, tz * 0.18, 0, 0.04, 0, nx * 0.04, 0, nz * 0.04); }
        if (h > 0.5) { S.c(0xe2b714); S.cyl(px, 0.7, pz, 0.185, 0.175, 0.9, 6); }
        if (h > 0.3 && h < 0.62) {                     // pole-mounted street light
          const ix = p.sx, iz = p.sz, il = Math.hypot(ix, iz) || 1;
          S.c(0x6f706c); S.beam(px, 5.2, pz, px + ix / il * 1.1, 5.45, pz + iz / il * 1.1, 0.03);
          S.c(0xf4f0dc); S.box(px + ix / il * 1.3, 5.42, pz + iz / il * 1.3, ix / il * 0.28, 0, iz / il * 0.28, 0, 0.05, 0, tx * 0.1, 0, tz * 0.1);
        }
        stood();
        if (h < 0.62) {                                 // service drop to the nearest house: under its eaves, but well above the ground there
          const wl = nearestWall(px, pz, 13);
          if (wl && wl.d > 1 && (!wl.b.hidden || this._realWall(wl))) {
            const R = this._wallRoom(wl, 0.4), y = R ? Math.min(R.hi - 0.2, Math.max(R.g + 4, Math.min(R.g, py) + 6.2)) : 0;
            if (R && y > R.g + 2.5 && y > R.lo + R.min + 0.2 && y < py + 8 && passes(px, py + 7.2, pz, wl.x, y, wl.z, 0.25, true)) { wires.push(W.n, me, -1); W.wire(px, py + 7.2, pz, wl.x, y, wl.z, 0.25); }
          }
        }
      }
      yield;
      for (const [a, b, far, V] of links) {
        if (far) ties.push({ i: a.i, ax: a.x, az: a.z, x: b.x, z: b.z, y: b.y, key: b.key, w0: wires.length, w1: wires.length + V.length / 4 * 3 });
        for (let k = 0; k < V.length; k += 4) { const [h, m, q, sag] = [V[k], V[k + 1], V[k + 2], V[k + 3]]; wires.push(W.n, a.i, far ? -1 : b.i); W.wire(a.x + a.nx * m, a.y + h, a.z + a.nz * m, b.x + b.nx * q, b.y + h, b.z + b.nz * q, sag); }
      }
    }
    rec.poles = poles; rec.ties = ties;
    yield;

    // ================= POIs: post boxes, bus stops, shop signs
    const under = (x, z) => w0.bridgeOver(x, z, 0.3);      // (none of these below a bridge)
    const cols = dens >= 0.9 ? 4 : 2, maxSigns = Math.round(24 * Math.min(1, dens * dens + 0.1));
    const cand = [], buses = [];
    for (const p of pois) {
      if (!p) continue;
      if (p.sub === 'post_box') {
        let x = p.x, z = p.z;
        if (!clear(x, z, 0.5) || buildingAt(x, z)) {
          const nr = nearestRoad(x, z, 15, false); if (!nr) continue;
          let dx = x - nr.x, dz = z - nr.z; const l = Math.hypot(dx, dz);
          if (l < 0.05) { dx = nr.tz; dz = -nr.tx; } else { dx /= l; dz /= l; }
          x = nr.x + dx * (nr.hw + 0.8); z = nr.z + dz * (nr.hw + 0.8);
          if (!clear(x, z, 0.4) || buildingAt(x, z)) continue;
        }
        if (!occFree(x, z, 0.4) || under(x, z) || !firm(x, z, 0.35, 0.5)) continue;
        occ.push(x, z, 0.4, P_SIGN);
        const nr = nearestRoad(x, z, 20, false), tx = nr ? nr.tx : 1, tz = nr ? nr.tz : 0;
        stand(P_SIGN, x, z);
        S.c(0x55585c); S.hbox(x, -FOOT, z, tx, tz, 0.14, 0.5 + FOOT, 0.14);
        S.c(0xc8171e); S.hbox(x, 0.5, z, tx, tz, 0.26, 0.78, 0.22);
        S.c(0xf4f4f0); S.hbox(x, 0.98, z, tx, tz, 0.265, 0.07, 0.225);
        S.c(0x2a1516); S.hbox(x, 1.1, z, tx, tz, 0.17, 0.035, 0.228);
        stood();
        continue;
      }
      const name = p.name ? cleanName(p.name) : '';
      if (p.cls === 'bus') { if (buses.length < 4) buses.push({ p, name }); continue; }
      if (!name || SIGN_SKIP.has(p.cls) || SIGN_SKIP.has(p.sub)) continue;
      const h = hash(p.x, p.z, 41), st = signStyle(p, strHash(name));
      cand.push({ p, name, h, st, key: st.pri + h, big: st.stripes ? 30 : 38, pxW: 0, wide: false });
    }
    cand.sort((a, b) => a.key - b.key);
    if (cand.length > maxSigns) cand.length = maxSigns;
    // names on footbridges and over the stairs of stations (js/plates.js): always
    for (const q of (cell.plates || []).slice(0, 10)) cand.push({ p: q, plate: q, name: q.text, h: 0, st: q.kind === 'exit' ? { bg: '#f4f6f7', fg: '#14284f', band: '#14284f' } : { bg: '#f2f4f2', fg: '#1b3f78', band: null }, key: 0, big: 38, pxW: 0, wide: false });
    // how the names are set on boards, and further down the picture of all boards: worked out by js/helper.js if it can, else here
    if (cand.length) {
      const s = ask({ names: cand.map((c) => [c.name, c.big]) });
      while (s && !s.done && !job.now) yield WAIT;
      for (let i = 0; i < cand.length; i++) { if (s && s.value) cand[i].set = s.value[i]; else { cand[i].set = setName(context(), cand[i].name, cand[i].big); yield; } }
    }
    // texture atlas: 256x64 slots; names too long for one slot reserve a pair (512 px) at the top of the atlas
    let nWide = 0;
    for (const c of cand) { c.pxW = c.set.w; c.wide = !!c.set.two; if (c.wide) c.slot = nWide++; }
    const nSlots = nWide * 2 + (cand.length - nWide) + buses.length, boards = [];
    let CW = cols * SLOT_W, CH = nSlots > 0 ? Math.ceil(nSlots / cols) * SLOT_H : 0, slotI = nWide * 2, sx = 0, sy = 0;
    const takeSlot = (c) => {
      const s = c && c.wide ? c.slot * 2 : slotI++;
      sx = (s % cols) * SLOT_W; sy = Math.floor(s / cols) * SLOT_H;
    };
    const UV = new Array(8);
    // horizontal board, at most maxPx wide; long names use a double-width board or two lines. Returns the used pixel width.
    const drawH = (c, maxPx) => {
      takeSlot(c);
      const st = c.st, across = maxPx > SLOT_W ? c.set.two : c.set.one, wpx = across.px;
      boards.push({ sx, sy, across, bg: st.bg, fg: st.fg, band: st.band, stripes: st.stripes || null });
      const u0 = (sx + 0.5) / CW, u1 = (sx + wpx - 0.5) / CW, v0 = 1 - (sy + 0.5) / CH, v1 = 1 - (sy + SLOT_H - 0.5) / CH;
      UV[0] = u0; UV[1] = v0; UV[2] = u1; UV[3] = v0; UV[4] = u0; UV[5] = v1; UV[6] = u1; UV[7] = v1;
      return wpx;
    };
    const drawV = (c, name, bg, fg, band) => {         // vertical board (袖看板); returns used pixel length
      takeSlot(c);
      const down = setDown(name), Lp = down.len;
      boards.push({ sx, sy, down, bg, fg, band });
      const ua = (sx + 0.5) / CW, ub = (sx + Lp - 0.5) / CW, vt = 1 - (sy + 0.5) / CH, vb = 1 - (sy + SLOT_H - 0.5) / CH;
      UV[0] = ua; UV[1] = vb; UV[2] = ua; UV[3] = vt; UV[4] = ub; UV[5] = vb; UV[6] = ub; UV[7] = vt;
      return Lp;
    };
    const placed = [];
    const overlaps = (x, y, z, rad) => {
      for (let i = 0; i < placed.length; i += 4) {
        const d = Math.hypot(placed[i] - x, placed[i + 2] - z);
        if (d < rad + placed[i + 3] && Math.abs(placed[i + 1] - y) < 1.05) return true;
      }
      return false;
    };
    let nc = 0;
    for (const c of cand) {
      if ((++nc & 3) === 0) yield;
      const p = c.p, nch = clen(c.name);
      if (c.plate) {
        const wpx = drawH(c, c.wide && p.w / p.h > 5 ? 2 * SLOT_W : SLOT_W), Hd = Math.min(p.h, p.w * SLOT_H / wpx), Wd = Hd * wpx / SLOT_H;
        stand(P_WALL, p.x, p.z, p.y - 1); S.at(0); T.at(0);
        S.c(0x565b60); S.box(p.x, p.y, p.z, -p.nz * (Wd / 2 + 0.03), 0, p.nx * (Wd / 2 + 0.03), 0, Hd / 2 + 0.03, 0, p.nx * 0.03, 0, p.nz * 0.03);
        T.panel(p.x + p.nx * 0.036, p.y, p.z + p.nz * 0.036, p.nx, p.nz, Wd, Hd, UV);
        stood(); continue;
      }
      const nr = nearestRoad(p.x, p.z, 45, false), rx = nr ? nr.x : 0, rz = nr ? nr.z : 0;
      const inB = buildingAt(p.x, p.z);
      let wl = null;
      if (inB) { if (nr) wl = exitWall(inB, p.x, p.z, rx, rz); if (!wl) { const o = { x: 0, z: 0, nx: 0, nz: 0, ex: 1, ez: 0, t0: 0, t1: 0, b: null, d: 0 }; wallOnRing(inB, p.x, p.z, Infinity, o); if (o.b) wl = orient(o); } }
      else wl = nearestWall(p.x, p.z, 12, true);
      if (wl && wl.b && wl.b.hidden && !this._realWall(wl)) continue;   // the real model has no wall there to mount on
      if (wl && wl.b && this.G.dense && this.G.dense.owns(wl.x, wl.z)) continue;   // (it has its own signs: ?dense=1)
      if (wl && wl.b) {
        // heights: above the ground in front of the wall (or the floor of the building), up to the top of the wall
        const edge = wl.t0 + wl.t1, room = this._wallRoom(wl, Math.min(edge, 4));
        if (!room) continue;
        const y0 = room.lo, bh = room.hi - y0, minY = room.min, gx = room.x, gz = room.z, gy = room.g;
        const vertical = nch <= 9 && nch >= 2 && bh >= 5.5 && (c.h < 0.3 || edge < 2.2);
        if (vertical) {
          const estH = Math.min(2.5, nch * 0.46 + 0.3);
          let yb = Math.max(3.0 + c.h * 2, minY + 0.2); if (yb + estH > bh + 0.4) yb = Math.max(2.6, bh + 0.4 - estH);
          const cx = wl.x + wl.nx * 0.5, cz = wl.z + wl.nz * 0.5;
          let tries = 0; while (overlaps(cx, y0 + yb + estH / 2, cz, 0.6) && tries < 3) { yb += 1.1; tries++; }
          if (tries === 3 || yb + estH > bh + 1.2 || yb < minY || !headroom(cx, cz, gy, y0 - gy + yb + estH + 0.3)) continue;
          const Lp = drawV(c, c.name, c.st.bg, c.st.fg, c.st.stripes ? c.st.stripes[0] : c.st.band), bw = 0.62, hgt = Lp / SLOT_H * bw, cy = yb + hgt / 2;
          placed.push(cx, y0 + cy, cz, 0.6);
          stand(P_WALL, gx, gz, gy); S.at(y0); T.at(y0);
          S.c(0x2b2d31); S.box(cx, cy, cz, wl.nx * (bw / 2 + 0.03), 0, wl.nz * (bw / 2 + 0.03), 0, hgt / 2 + 0.03, 0, wl.ex * 0.045, 0, wl.ez * 0.045);
          S.beam(wl.x, cy + hgt * 0.32, wl.z, wl.x + wl.nx * 0.2, cy + hgt * 0.32, wl.z + wl.nz * 0.2, 0.025);
          S.beam(wl.x, cy - hgt * 0.32, wl.z, wl.x + wl.nx * 0.2, cy - hgt * 0.32, wl.z + wl.nz * 0.2, 0.025);
          T.panel(cx + wl.ex * 0.05, cy, cz + wl.ez * 0.05, wl.ex, wl.ez, bw, hgt, UV);
          T.panel(cx - wl.ex * 0.05, cy, cz - wl.ez * 0.05, -wl.ex, -wl.ez, bw, hgt, UV);
          stood();
        } else {
          if (edge < 1.3) continue;
          const H = 0.95 + c.h * 0.45;
          // a long name gets a double-width board when the wall is long enough for it, otherwise two lines
          const widePx = Math.min(2 * SLOT_W, Math.ceil(c.pxW) + 30);
          const maxPx = c.wide && edge >= widePx / SLOT_H * H * 0.92 ? 2 * SLOT_W : SLOT_W;
          const estPx = maxPx > SLOT_W ? widePx : c.wide ? SLOT_W : Math.max(112, Math.ceil(c.pxW) + 30);
          const W2 = Math.min(estPx / SLOT_H * H, edge);
          let sh = 0;
          if (wl.t0 < W2 / 2) sh = W2 / 2 - wl.t0; else if (wl.t1 < W2 / 2) sh = -(W2 / 2 - wl.t1);
          const bx = wl.x + wl.ex * sh, bz = wl.z + wl.ez * sh;
          let y = Math.min(Math.max(3.0 + c.h * 1.5, minY + H / 2 + 0.1), bh - H / 2 - 0.1), tries = 0;
          while (overlaps(bx, y0 + y, bz, W2 / 2) && tries < 3) { y += 1.12; tries++; }
          if (tries === 3 || y > bh - H / 2 + 0.05 || y < 2.2 || y < minY + H / 2) continue;
          const wpx = drawH(c, maxPx), Wd = Math.min(wpx / SLOT_H * H, edge), Hd = Wd / (wpx / SLOT_H);
          placed.push(bx, y0 + y, bz, Wd / 2);
          stand(P_WALL, gx, gz, gy); S.at(y0); T.at(y0);
          S.c(0x2f3135); S.box(bx + wl.nx * 0.07, y, bz + wl.nz * 0.07, wl.ex * (Wd / 2 + 0.04), 0, wl.ez * (Wd / 2 + 0.04), 0, Hd / 2 + 0.04, 0, wl.nx * 0.06, 0, wl.nz * 0.06);
          T.panel(bx + wl.nx * 0.135, y, bz + wl.nz * 0.135, wl.nx, wl.nz, Wd, Hd, UV);
          stood();
        }
      } else {
        // free-standing sign facing the road
        let x = p.x, z = p.z, fx = 0, fz = 1;
        if (nr) {
          let dx = x - rx, dz = z - rz; const l = Math.hypot(dx, dz);
          if (l < 0.05) { dx = nr.tz; dz = -nr.tx; } else { dx /= l; dz /= l; }
          if (l < nr.hw + 1.0) { x = rx + dx * (nr.hw + 1.0); z = rz + dz * (nr.hw + 1.0); }
          fx = -dx; fz = -dz;
        }
        const fy = this._foot(x, z, NaN);
        if (!clear(x, z, 0.7) || buildingAt(x, z) || inWater(x, z) || overlaps(x, fy + 2.1, z, 1.4) || !occFree(x, z, 1.0) || under(x, z) || !firm(x, z, 1.2, 0.3)) continue;
        const wpx = drawH(c, SLOT_W), Wd = Math.min(2.4, wpx / SLOT_H * 0.7), Hd = Wd / (wpx / SLOT_H), y = 2.55 - Hd / 2;
        placed.push(x, fy + y, z, Wd / 2 + 0.3); occ.push(x, z, Wd / 2, P_SIGN);
        const tx = fz, tz = -fx;
        stand(P_SIGN, x, z);
        S.c(0x5a5e64);
        S.hbox(x + tx * (Wd / 2 - 0.05), -0.6, z + tz * (Wd / 2 - 0.05), tx, tz, 0.035, 3.2, 0.035);
        S.hbox(x - tx * (Wd / 2 - 0.05), -0.6, z - tz * (Wd / 2 - 0.05), tx, tz, 0.035, 3.2, 0.035);
        S.c(0x2f3135); S.box(x, y, z, tx * (Wd / 2 + 0.03), 0, tz * (Wd / 2 + 0.03), 0, Hd / 2 + 0.03, 0, fx * 0.04, 0, fz * 0.04);
        T.panel(x + fx * 0.045, y, z + fz * 0.045, fx, fz, Wd, Hd, UV);
        T.panel(x - fx * 0.045, y, z - fz * 0.045, -fx, -fz, Wd, Hd, UV);
        stood();
      }
    }
    // bus stops
    for (const bs of buses) {
      const p = bs.p, nr = nearestRoad(p.x, p.z, 25, true);
      let x = p.x, z = p.z, tx = 1, tz = 0;
      if (nr) {
        tx = nr.tx; tz = nr.tz;
        const s = ((p.x - nr.x) * tz + (p.z - nr.z) * -tx) >= 0 ? 1 : -1;
        x = nr.x + tz * s * (nr.hw + 0.7); z = nr.z - tx * s * (nr.hw + 0.7);
      }
      const fy = this._foot(x, z, NaN);
      if (!clear(x, z, 0.3) || buildingAt(x, z) || overlaps(x, fy + 1.5, z, 1.2) || !occFree(x, z, 0.5) || under(x, z) || !firm(x, z, 0.35, 0.5)) continue;
      placed.push(x, fy + 1.5, z, 1.2); occ.push(x, z, 0.5, P_SIGN);
      const nx = -tz, nz = tx, col = hash(x, z, 51) < 0.5 ? 0x1f66c1 : 0xe8731e;
      stand(P_SIGN, x, z);
      S.c(0x8f9296); S.hbox(x, -0.3, z, tx, tz, 0.2, 0.46, 0.2);
      S.c(0xb9bcc0); S.cyl(x, 0.16, z, 0.035, 0.035, 2.45, 5);
      S.c(col); S.box(x, 2.5, z, nx * 0.26, 0, nz * 0.26, 0, 0.26, 0, tx * 0.025, 0, tz * 0.025);
      S.c(0xf5f5f2); S.box(x, 2.5, z, nx * 0.17, 0, nz * 0.17, 0, 0.09, 0, tx * 0.03, 0, tz * 0.03);
      S.c(0xeeeeea); S.box(x, 1.45, z, nx * 0.23, 0, nz * 0.23, 0, 0.72, 0, tx * 0.03, 0, tz * 0.03);
      if (bs.name) {
        const Lp = drawV(null, bs.name, '#f7f7f2', '#1d2f55', col === 0x1f66c1 ? '#1f66c1' : '#e8731e'), bw = 0.4, hgt = Math.min(1.36, Lp / SLOT_H * bw), w2 = hgt / (Lp / SLOT_H);
        T.panel(x + tx * 0.034, 1.45, z + tz * 0.034, tx, tz, w2, hgt, UV);
        T.panel(x - tx * 0.034, 1.45, z - tz * 0.034, -tx, -tz, w2, hgt, UV);
      }
      stood();
    }
    yield;

    // ================= park / woodland trees
    const maxPark = Math.round(90 * dens);
    if (greens.length && maxPark > 0) {
      const pc = [], beach = greens.filter((gr) => gr && gr.tone === 'sand');
      for (const gr of greens) {
        const ring = gr && gr.ring; if (!ring || ring.length < 6 || gr.tone === 'sand') continue;
        let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
        for (let i = 0; i < ring.length; i += 2) { if (ring[i] < x0) x0 = ring[i]; if (ring[i] > x1) x1 = ring[i]; if (ring[i + 1] < z0) z0 = ring[i + 1]; if (ring[i + 1] > z1) z1 = ring[i + 1]; }
        x0 = Math.max(x0, cell.x0); x1 = Math.min(x1, cell.x1); z0 = Math.max(z0, cell.z0); z1 = Math.min(z1, cell.z1);
        if (x1 <= x0 || z1 <= z0) continue;
        let step = gr.kind === 'wood' ? 8 : gr.kind === 'park' ? 12 : 22;
        const est = (x1 - x0) * (z1 - z0) / (step * step); if (est > 420) step *= Math.sqrt(est / 420);
        for (let gx = Math.ceil(x0 / step) * step; gx < x1; gx += step) for (let gz = Math.ceil(z0 / step) * step; gz < z1; gz += step) {
          const x = gx + (hash(gx, gz, 61) - 0.5) * step * 0.8, z = gz + (hash(gx, gz, 62) - 0.5) * step * 0.8;
          if (x < cell.x0 || x >= cell.x1 || z < cell.z0 || z >= cell.z1) continue;
          if (!pointInRing(ring, x, z) || !clear(x, z, 1.3) || buildingAt(x, z) || inWater(x, z)) continue;
          if (beach.some((b) => pointInRing(b.ring, x, z))) continue;
          pc.push({ x, z, h: hash(x, z, 63), wood: gr.kind === 'wood' });
        }
        yield;
      }
      if (pc.length > maxPark) { pc.sort((a, b) => a.h - b.h); pc.length = maxPark; }
      for (const t of pc) trees.push(t.x, t.z, t.wood ? (t.h * 97 % 1 < 0.6 ? 2 : 1) : Math.floor(t.h * 97 % 1 * 3), 0.8 + (t.h * 31 % 1) * 0.55, squares.some((a) => pointInRing(a.ring, t.x, t.z)) ? 0.6 : 0, 1, 0);      // (on a paved square: in a bed, too)
    }

    // ================= emit trees (within the triangle budget): clear of every post, sized to the room they have
    const TT = treeTemplates();
    // The bed of a street tree: earth level with the pavement, in a frame of kerb stones that follows its slope. (a: half its width across.) It lies on one
    // surface altogether, never on a carriageway or over a kerb: smaller where there is less room, none where there is none.
    const bed = (x, z, y, a, tx, tz) => {
      const w = 0.09, up = 0.035, kerb = y - w0.terrainY(x, z), Y = [], X = [];
      let ok = false;
      for (const f of [1, 0.75, 0.55]) {
        if (a * f < 0.2) break;
        X.length = Y.length = 0; ok = true;
        for (const e of [0, w]) for (let k = 0; k < 4 && ok; k++) {
          const p = (k === 1 || k === 2 ? 1 : -1) * (0.6 * f - e), q = (k > 1 ? 1 : -1) * (a * f - e), px = x + tx * p - tz * q, pz = z + tz * p + tx * q, g = w0.terrainY(px, pz) + kerb;
          if (!e && (segHit(Q.RD, px, pz, 0.04, 13) || !(Math.abs(this._foot(px, pz, NaN) - g) < 0.03) || !(Math.abs(g - y) < 0.3))) ok = false;
          X.push(px, pz); Y.push(g - y);
        }
        if (ok) break;
      }
      if (!ok) return;
      // (four triangles: the frame, and the earth a finger's breadth over it)
      const v = (k, h) => S.v(X[k * 2], Y[k] + h, X[k * 2 + 1], 0, 1, 0);
      S.c(0xb4b2ab); S.quad(v(0, 0.015), v(1, 0.015), v(2, 0.015), v(3, 0.015));
      S.c(0x5a4a38); S.quad(v(4, up), v(5, up), v(6, up), v(7, up));
      this.stats.beds = (this.stats.beds | 0) + 1;
    };
    for (let i = 0; i < trees.length; i += 7) {
      if (S.ni / 3 > TRI_SOFT_CAP) break;
      if (i % 56 === 49) yield;
      const x = trees[i], z = trees[i + 1], sc = trees[i + 3], h = hash(x, z, 71);
      if (!occFree(x, z, 1.9) || deck(x, z, 2.5) || !firm(x, z, 0.8, 1.6)) continue;
      if (this.G.dense) { const w = nearestWall(x, z, 14); if (w && this.G.dense.bare(w.x, w.z)) continue; }      // (?dense=1: no tree by rule before a front made after photographs)
      let tp = trees[i + 2], s = sc * (0.92 + h * 0.2), sy = sc;
      const wl = nearestWall(x, z, TREE_R[tp] * s + 0.2);
      if (wl) {
        const room = wl.d + 0.5;
        if (TREE_R[tp] * s > room && tp !== 0) tp = 0;                 // narrow ginkgo where a wide crown would hit the facade
        if (TREE_R[tp] * s > room) { s = room / TREE_R[tp]; if (s < 0.5) continue; sy = Math.max(s, Math.min(sy, s * 1.5)); }
      }
      occ.push(x, z, 0.6, P_TREE);
      const ty = stand(P_TREE, x, z);
      if (trees[i + 4] > 0) bed(x, z, ty, trees[i + 4], trees[i + 5], trees[i + 6]);
      S.tpl(TT[tp], x, 0, z, s, sy, h * 6.283, 0.86 + hash(x, z, 72) * 0.26);
      stood();
    }
    yield;

    // ================= meshes
    const M = this.mats;
    rec.paint = paint;
    if (P.ni) { const m = paint.mesh = this._addMesh(rec, P.geometry(false), M.paint, false); m.renderOrder = ORDER_PAINT; m.receiveShadow = true; }
    yield;
    if (S.ni) rec.solid = this._addMesh(rec, S.geometry(true), M.solid, true);
    yield;
    if (L.ni) rec.lamps = this._addMesh(rec, L.geometry(true), M.lamp, false);
    if (W.n) {
      const geo = W.geometry(), ln = rec.wire = new THREE.LineSegments(geo, M.wire);
      ln.matrixAutoUpdate = false; ln.updateMatrix(); rec.geos.push(geo); rec.group.add(ln);
    }
    rec.items = Float64Array.from(items); rec.wires = Int32Array.from(wires);
    if (T.ni) {
      let tex = null;
      const s = ask({ boards, w: CW, h: CH });
      while (s && !s.done && !job.now) yield WAIT;
      if (s && s.value) {
        tex = new THREE.DataTexture(s.value, CW, CH); tex.flipY = true; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.needsUpdate = true;
        tex.onUpdate = () => { tex.image.data = null; };         // (once it is on the graphics card nobody needs it here)
      } else {
        const cv = document.createElement('canvas'); cv.width = CW; cv.height = CH;
        for (const q = paintBoards(cv.getContext('2d'), CW, CH, boards); !q.next().done;) yield;
        tex = new THREE.CanvasTexture(cv);
      }
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      const mat = new THREE.MeshLambertMaterial({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.22 });
      rec.texs.push(tex); rec.mats.push(mat);
      rec.boards = this._addMesh(rec, T.geometry(true), mat, false);
    }
    this.stats.lastTris = (P.ni + S.ni + L.ni + T.ni) / 3;
    rec.occ = occ.slice(occOwn); rec.seen = Q.keys;
    const old = this.recs.get(cell.key);          // regeneration (quality change / new neighbour data): swap in one step
    if (old) this._free(old);
    job.fresh = !old;
    cell.group.add(rec.group);
    this.recs.set(cell.key, rec);
    this._tieUp(rec, (old && old.ties) || []);
  }
}
