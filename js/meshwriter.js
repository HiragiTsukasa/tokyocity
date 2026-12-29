// Writers for the meshes of a map cell: what every builder of geometry in the cell worker works with (js/cellmesh.js and the modules it
// calls). No three.js, no DOM.
//   GB           a growing buffer of vertices and triangles; what is written into one becomes one mesh
//   emit         hands a full one over as a mesh of the cell
//   fillPoly     an outline (with holes) as a level surface; triangulate: the same as indices only
//   hash2        a number that belongs to a place (for whatever is to look different from place to place, but always the same)
// Colours come from js/surfaces.js (C, col): a colour there carries the code of its surface texture along, GB.use(c) switches to it.
import { TEXTURED } from './surfaces.js?v=10';

// ---------------------------------------------------------------------------------------------
// Ear-clipping triangulator with hole bridging (earcut-style, linked list, no spatial index)
// ---------------------------------------------------------------------------------------------
function ENode(i, x, y) { this.i = i; this.x = x; this.y = y; this.prev = null; this.next = null; this.steiner = false; }
function ecInsert(i, x, y, last) {
  const p = new ENode(i, x, y);
  if (!last) { p.prev = p; p.next = p; } else { p.next = last.next; p.prev = last; last.next.prev = p; last.next = p; }
  return p;
}
function ecRemove(p) { p.next.prev = p.prev; p.prev.next = p.next; }
function ecSignedArea(d, s, e) { let sum = 0; for (let i = s, j = e - 2; i < e; i += 2) { sum += (d[j] - d[i]) * (d[i + 1] + d[j + 1]); j = i; } return sum; }
function ecList(d, s, e, cw) {
  let last = null;
  if (cw === (ecSignedArea(d, s, e) > 0)) for (let i = s; i < e; i += 2) last = ecInsert(i >> 1, d[i], d[i + 1], last);
  else for (let i = e - 2; i >= s; i -= 2) last = ecInsert(i >> 1, d[i], d[i + 1], last);
  if (last && ecEq(last, last.next)) { ecRemove(last); last = last.next; }
  return last;
}
function ecEq(a, b) { return a.x === b.x && a.y === b.y; }
function ecArea(p, q, r) { return (q.y - p.y) * (r.x - q.x) - (q.x - p.x) * (r.y - q.y); }
function ecFilter(start, end) {
  if (!start) return start;
  if (!end) end = start;
  let p = start, again;
  do {
    again = false;
    if (!p.steiner && (ecEq(p, p.next) || ecArea(p.prev, p, p.next) === 0)) {
      ecRemove(p); p = end = p.prev;
      if (p === p.next) break;
      again = true;
    } else p = p.next;
  } while (again || p !== end);
  return end;
}
function ecPIT(ax, ay, bx, by, cx, cy, px, py) {
  return (cx - px) * (ay - py) >= (ax - px) * (cy - py) && (ax - px) * (by - py) >= (bx - px) * (ay - py) && (bx - px) * (cy - py) >= (cx - px) * (by - py);
}
function ecIsEar(ear) {
  const a = ear.prev, b = ear, c = ear.next;
  if (ecArea(a, b, c) >= 0) return false;
  const x0 = Math.min(a.x, b.x, c.x), x1 = Math.max(a.x, b.x, c.x), y0 = Math.min(a.y, b.y, c.y), y1 = Math.max(a.y, b.y, c.y);
  let p = c.next;
  while (p !== a) {
    if (p.x >= x0 && p.x <= x1 && p.y >= y0 && p.y <= y1 && ecPIT(a.x, a.y, b.x, b.y, c.x, c.y, p.x, p.y) && ecArea(p.prev, p, p.next) >= 0) return false;
    p = p.next;
  }
  return true;
}
function ecSign(v) { return v > 0 ? 1 : v < 0 ? -1 : 0; }
function ecOnSeg(p, q, r) { return q.x <= Math.max(p.x, r.x) && q.x >= Math.min(p.x, r.x) && q.y <= Math.max(p.y, r.y) && q.y >= Math.min(p.y, r.y); }
function ecIntersects(p1, q1, p2, q2) {
  const o1 = ecSign(ecArea(p1, q1, p2)), o2 = ecSign(ecArea(p1, q1, q2)), o3 = ecSign(ecArea(p2, q2, p1)), o4 = ecSign(ecArea(p2, q2, q1));
  if (o1 !== o2 && o3 !== o4) return true;
  if (o1 === 0 && ecOnSeg(p1, p2, q1)) return true;
  if (o2 === 0 && ecOnSeg(p1, q2, q1)) return true;
  if (o3 === 0 && ecOnSeg(p2, p1, q2)) return true;
  if (o4 === 0 && ecOnSeg(p2, q1, q2)) return true;
  return false;
}
function ecLocallyInside(a, b) {
  return ecArea(a.prev, a, a.next) < 0 ? ecArea(a, b, a.next) >= 0 && ecArea(a, a.prev, b) >= 0 : ecArea(a, b, a.prev) < 0 || ecArea(a, a.next, b) < 0;
}
function ecMiddleInside(a, b) {
  let p = a, inside = false;
  const px = (a.x + b.x) / 2, py = (a.y + b.y) / 2;
  do {
    if (((p.y > py) !== (p.next.y > py)) && p.next.y !== p.y && (px < (p.next.x - p.x) * (py - p.y) / (p.next.y - p.y) + p.x)) inside = !inside;
    p = p.next;
  } while (p !== a);
  return inside;
}
function ecIntersectsPolygon(a, b) {
  let p = a;
  do {
    if (p.i !== a.i && p.next.i !== a.i && p.i !== b.i && p.next.i !== b.i && ecIntersects(p, p.next, a, b)) return true;
    p = p.next;
  } while (p !== a);
  return false;
}
function ecValidDiagonal(a, b) {
  return a.next.i !== b.i && a.prev.i !== b.i && !ecIntersectsPolygon(a, b) &&
    (ecLocallyInside(a, b) && ecLocallyInside(b, a) && ecMiddleInside(a, b) && (ecArea(a.prev, a, b.prev) || ecArea(a, b.prev, b)) ||
      ecEq(a, b) && ecArea(a.prev, a, a.next) > 0 && ecArea(b.prev, b, b.next) > 0);
}
function ecSplit(a, b) {
  const a2 = new ENode(a.i, a.x, a.y), b2 = new ENode(b.i, b.x, b.y), an = a.next, bp = b.prev;
  a.next = b; b.prev = a; a2.next = an; an.prev = a2; b2.next = a2; a2.prev = b2; bp.next = b2; b2.prev = bp;
  return b2;
}
function ecCure(start, tris) {
  let p = start;
  do {
    const a = p.prev, b = p.next.next;
    if (!ecEq(a, b) && ecIntersects(a, p, p.next, b) && ecLocallyInside(a, b) && ecLocallyInside(b, a)) {
      tris.push(a.i, p.i, b.i);
      ecRemove(p); ecRemove(p.next);
      p = start = b;
    }
    p = p.next;
  } while (p !== start);
  return ecFilter(p);
}
function ecSplitEarcut(start, tris) {
  let a = start;
  do {
    let b = a.next.next;
    while (b !== a.prev) {
      if (a.i !== b.i && ecValidDiagonal(a, b)) {
        let c = ecSplit(a, b);
        a = ecFilter(a, a.next); c = ecFilter(c, c.next);
        ecLinked(a, tris, 0); ecLinked(c, tris, 0);
        return;
      }
      b = b.next;
    }
    a = a.next;
  } while (a !== start);
}
function ecLinked(ear, tris, pass) {
  if (!ear) return;
  let stop = ear;
  while (ear.prev !== ear.next) {
    const prev = ear.prev, next = ear.next;
    if (ecIsEar(ear)) {
      tris.push(prev.i, ear.i, next.i);
      ecRemove(ear);
      ear = next.next; stop = next.next;
      continue;
    }
    ear = next;
    if (ear === stop) {
      if (!pass) ecLinked(ecFilter(ear), tris, 1);
      else if (pass === 1) { ear = ecCure(ecFilter(ear), tris); ecLinked(ear, tris, 2); }
      else if (pass === 2) ecSplitEarcut(ear, tris);
      break;
    }
  }
}
function ecLeftmost(start) {
  let p = start, l = start;
  do { if (p.x < l.x || (p.x === l.x && p.y < l.y)) l = p; p = p.next; } while (p !== start);
  return l;
}
function ecSectorContains(m, p) { return ecArea(m.prev, m, p.prev) < 0 && ecArea(p.next, m, m.next) < 0; }
function ecFindBridge(hole, outer) {
  let p = outer, qx = -Infinity, m = null;
  const hx = hole.x, hy = hole.y;
  do {
    if (hy <= p.y && hy >= p.next.y && p.next.y !== p.y) {
      const x = p.x + (hy - p.y) * (p.next.x - p.x) / (p.next.y - p.y);
      if (x <= hx && x > qx) { qx = x; m = p.x < p.next.x ? p : p.next; if (x === hx) return m; }
    }
    p = p.next;
  } while (p !== outer);
  if (!m) return null;
  const stop = m, mx = m.x, my = m.y;
  let tanMin = Infinity;
  p = m;
  do {
    if (hx >= p.x && p.x >= mx && hx !== p.x && ecPIT(hy < my ? hx : qx, hy, mx, my, hy < my ? qx : hx, hy, p.x, p.y)) {
      const tan = Math.abs(hy - p.y) / (hx - p.x);
      if (ecLocallyInside(p, hole) && (tan < tanMin || (tan === tanMin && (p.x > m.x || (p.x === m.x && ecSectorContains(m, p)))))) { m = p; tanMin = tan; }
    }
    p = p.next;
  } while (p !== stop);
  return m;
}
function ecEliminateHoles(d, holeIdx, outer) {
  const queue = [];
  for (let i = 0; i < holeIdx.length; i++) {
    const s = holeIdx[i] * 2, e = i < holeIdx.length - 1 ? holeIdx[i + 1] * 2 : d.length;
    const list = ecList(d, s, e, false);
    if (!list) continue;
    if (list === list.next) list.steiner = true;
    queue.push(ecLeftmost(list));
  }
  queue.sort((a, b) => a.x - b.x);
  for (let i = 0; i < queue.length; i++) {
    const bridge = ecFindBridge(queue[i], outer);
    if (!bridge) continue;
    const br = ecSplit(bridge, queue[i]);
    ecFilter(br, br.next);
    outer = ecFilter(bridge, bridge.next);
  }
  return outer;
}
/** Triangulate a polygon. data: flat [x,y,...]; holeIdx: start vertex index of each hole (or null). Returns vertex indices. */
export function triangulate(data, holeIdx) {
  const tris = [];
  const hasHoles = holeIdx && holeIdx.length;
  const outerLen = hasHoles ? holeIdx[0] * 2 : data.length;
  if (outerLen === 6 && !hasHoles) { tris.push(0, 1, 2); return tris; }
  let outer = ecList(data, 0, outerLen, true);
  if (!outer || outer.next === outer.prev) return tris;
  if (hasHoles) outer = ecEliminateHoles(data, holeIdx, outer);
  ecLinked(outer, tris, 0);
  return tris;
}

// ---------------------------------------------------------------------------------------------
// Growable vertex buffer writer
// ---------------------------------------------------------------------------------------------
const POOL = typeof document === 'undefined' ? [[], []] : null;      // room of finished writers: of the ground, of buildings (in a worker)
export class GB {
  // withFuv: building buffer (facade uv + code per vertex); otherwise a ground buffer (surface code + along-way uv)
  constructor(withFuv, cap = 2048) {
    this.nv = 0; this.ni = 0; this.rk = 0; this.mt = 0; this.av = null;
    const S = POOL && POOL[withFuv ? 1 : 0].pop();
    if (S) { this.cap = S.cap; this.icap = S.icap; this.p = S.p; this.n = S.n; this.c = S.c; this.f = S.f; this.m = S.m; this.t = S.t; this.r = S.r; this.i = S.i; return; }
    this.cap = cap; this.icap = cap * 2;
    this.p = new Float32Array(cap * 3); this.n = new Int8Array(cap * 3); this.c = new Uint8Array(cap * 3);
    this.f = withFuv ? new Float32Array(cap * 3) : null;
    this.m = withFuv ? null : new Uint8Array(cap);
    this.t = withFuv ? null : new Int16Array(cap * 2);
    this.r = withFuv ? null : new Uint8Array(cap);   // layer rank (written by drape(), see LAYER_BIAS) …
    this.rk = 0;      // … or by v() for layers that lie on a bridge deck
    this.mt = 0;      // current surface code, written by v()
    this.av = null;   // untextured fallback: average colour of the current surface (linear 0..1)
    this.i = new Uint32Array(this.icap);
  }
  _growV() {
    const cap = this.cap * 2;
    let a = new Float32Array(cap * 3); a.set(this.p); this.p = a;
    a = new Int8Array(cap * 3); a.set(this.n); this.n = a;
    a = new Uint8Array(cap * 3); a.set(this.c); this.c = a;
    if (this.f) { a = new Float32Array(cap * 3); a.set(this.f); this.f = a; }
    if (this.m) { a = new Uint8Array(cap); a.set(this.m); this.m = a; a = new Int16Array(cap * 2); a.set(this.t); this.t = a; }
    if (this.r) { a = new Uint8Array(cap); a.set(this.r); this.r = a; }
    this.cap = cap;
  }
  _growI(need) {
    let cap = this.icap * 2; while (cap < need) cap *= 2;
    const a = new Uint32Array(cap); a.set(this.i); this.i = a; this.icap = cap;
  }
  v(x, y, z, nx, ny, nz, r, g, b) {
    if (this.nv >= this.cap) this._growV();
    const k = this.nv * 3;
    this.p[k] = x; this.p[k + 1] = y; this.p[k + 2] = z;
    this.n[k] = nx * 127; this.n[k + 1] = ny * 127; this.n[k + 2] = nz * 127;
    const av = this.av;
    if (av) { r *= av[0]; g *= av[1]; b *= av[2]; }
    this.c[k] = r; this.c[k + 1] = g; this.c[k + 2] = b;
    if (this.m) { this.m[this.nv] = this.mt; this.r[this.nv] = this.rk; }
    return this.nv++;
  }
  // along-way texture coordinates (in repeats) of vertex i
  uv(i, u, w) { this.t[i * 2] = Math.max(-32767, Math.min(32767, u * 256)); this.t[i * 2 + 1] = Math.max(-32767, Math.min(32767, w * 256)); }
  vf(x, y, z, nx, ny, nz, r, g, b, u, w, s) {
    const i = this.v(x, y, z, nx, ny, nz, r, g, b), k = i * 3;
    this.f[k] = u; this.f[k + 1] = w; this.f[k + 2] = s;
    return i;
  }
  use(c) { this.mt = c.mt | 0; this.av = c.av || null; }
  tri(a, b, c) {
    if (this.ni + 3 > this.icap) this._growI(this.ni + 3);
    this.i[this.ni++] = a; this.i[this.ni++] = b; this.i[this.ni++] = c;
  }
  quad(a, b, c, d) { // two triangles a-b-c, a-c-d
    if (this.ni + 6 > this.icap) this._growI(this.ni + 6);
    const I = this.i; let k = this.ni;
    I[k++] = a; I[k++] = b; I[k++] = c; I[k++] = a; I[k++] = c; I[k++] = d;
    this.ni = k;
  }
  // horizontal up-facing quad given 4 corners in any consistent order
  flatQuad(x0, z0, x1, z1, x2, z2, x3, z3, y, r, g, b) {
    const a = this.v(x0, y, z0, 0, 1, 0, r, g, b), b1 = this.v(x1, y, z1, 0, 1, 0, r, g, b), c = this.v(x2, y, z2, 0, 1, 0, r, g, b), d = this.v(x3, y, z3, 0, 1, 0, r, g, b);
    const s = (x1 - x0) * (z2 - z0) - (x2 - x0) * (z1 - z0);
    if (s < 0) this.quad(a, b1, c, d); else this.quad(a, d, c, b1);
  }
  // The finished arrays, each in a buffer of its own (they are handed over to the main thread, not copied), and the sphere around
  // them [x, y, z, radius]. Nothing is written after that.
  arrays() {
    if (!this.ni) return null;
    const n = this.nv, a = { position: this.p.slice(0, n * 3), normal: this.n.slice(0, n * 3), color: this.c.slice(0, n * 3) };
    if (this.f) a.fuv = this.f.slice(0, n * 3);
    if (this.m && TEXTURED) { a.mt = this.m.slice(0, n); a.tuv = this.t.slice(0, n * 2); }
    if (this.r) {
      let any = false;
      for (let k = 0; k < n; k++) if (this.r[k]) { any = true; break; }
      if (any) a.lr = this.r.slice(0, n);
    }
    a.index = n < 65536 ? new Uint16Array(this.i.subarray(0, this.ni)) : this.i.slice(0, this.ni);
    a.sphere = sphereOf(a.position);
    this.free();
    return a;
  }
  /** The writer is done with: in a worker the next one gets its room (a cell takes a dozen writers, which would grow from small every time). */
  free() {
    if (!this.p) return;
    if (POOL && POOL[this.f ? 1 : 0].length < 6 && this.cap <= 65536) {      // (what not every vertex writes begins as 0)
      if (this.f) this.f.fill(0, 0, this.nv * 3);
      if (this.t) this.t.fill(0, 0, this.nv * 2);
      POOL[this.f ? 1 : 0].push({ cap: this.cap, icap: this.icap, p: this.p, n: this.n, c: this.c, f: this.f, m: this.m, t: this.t, r: this.r, i: this.i });
    }
    this.p = this.n = this.c = this.f = this.i = this.m = this.t = this.r = null;
  }
}
function sphereOf(p) {
  let x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity, r = 0;
  for (let i = 0; i < p.length; i += 3) {
    const x = p[i], y = p[i + 1], z = p[i + 2];
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
  }
  const cx = (x0 + x1) * 0.5, cy = (y0 + y1) * 0.5, cz = (z0 + z1) * 0.5;
  for (let i = 0; i < p.length; i += 3) { const x = cx - p[i], y = cy - p[i + 1], z = cz - p[i + 2], d = x * x + y * y + z * z; if (d > r) r = d; }
  return [cx, cy, cz, Math.sqrt(r)];
}

export function hash2(x, z) {
  const a = Math.round(x * 10) | 0, b = Math.round(z * 10) | 0;
  let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return h >>> 0;
}

/**
 * One more mesh of a cell (one draw call), made of what a writer holds (nothing, if that is empty). name: for the other modules,
 * mat: which material of js/meshers.js (MATS), order: when it is drawn (0: first, among whatever may hide the ground), plain: that
 * material knows no surface textures.
 */
export function emit(cell, name, g, { mat, receive = false, cast = false, order = 0, plain = false }) {
  const a = g.arrays();
  if (!a) return;
  if (plain) { delete a.mt; delete a.tuv; }
  cell.meshes.push({ name, mat, receive, cast, order, a });
}

let TS = [];
// Triangulated polygon at height y, facing up (or down). ring, holes: absolute x / z; ox, oz: centre of the cell.
export function fillPoly(g, ring, holes, ox, oz, y, c, down) {
  const n = ring.length >> 1;
  TS.length = 0;
  for (let i = 0; i < n; i++) TS.push(ring[i * 2] - ox, ring[i * 2 + 1] - oz);
  let hi = null;
  if (holes && holes.length) {
    hi = [];
    for (let h = 0; h < holes.length; h++) { hi.push(TS.length >> 1); const hr = holes[h]; for (let i = 0; i < hr.length; i++) TS.push(hr[i] - (i & 1 ? oz : ox)); }
  }
  const tris = triangulate(TS, hi), base = g.nv, r = c[0], gg = c[1], b = c[2], ny = down ? -1 : 1;
  g.use(c);
  for (let i = 0; i < TS.length; i += 2) g.v(TS[i], y, TS[i + 1], 0, ny, 0, r, gg, b);
  for (let i = 0; i < tris.length; i += 3) {
    const a = tris[i], bb = tris[i + 1], cc = tris[i + 2];
    const s = (TS[bb * 2] - TS[a * 2]) * (TS[cc * 2 + 1] - TS[a * 2 + 1]) - (TS[cc * 2] - TS[a * 2]) * (TS[bb * 2 + 1] - TS[a * 2 + 1]);
    if ((s < 0) !== !!down) g.tri(base + a, base + bb, base + cc); else g.tri(base + a, base + cc, base + bb);
  }
  return tris.length;
}
/** Nothing is being built: the room kept for the next writers is given back. */
export function restWriters() { if (POOL) POOL[0].length = POOL[1].length = 0; }
