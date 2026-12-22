// Cell geometry builders: turns one cell of decoded map data into a handful of merged meshes.
//   ground (+ land-use tints, green areas)      1 draw call   (stencil-cut where there is water)
//   roads / markings / sidewalks / rails / paving 1 draw call
//   buildings (walls with facade atlas + roofs)   1 draw call
//   water surface (+ stencil mask)                0–3 draw calls
//   elevated expressway decks                     0–1 draw call
// All vertex data is local to the cell centre (cell.group sits at the centre).
import * as THREE from '../lib/three.module.min.js';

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
class GB {
  constructor(withFuv, cap = 2048) {
    this.cap = cap; this.nv = 0; this.ni = 0; this.icap = cap * 2;
    this.p = new Float32Array(cap * 3); this.n = new Int8Array(cap * 3); this.c = new Uint8Array(cap * 3);
    this.f = withFuv ? new Float32Array(cap * 3) : null;
    this.i = new Uint32Array(this.icap);
  }
  _growV() {
    const cap = this.cap * 2;
    let a = new Float32Array(cap * 3); a.set(this.p); this.p = a;
    a = new Int8Array(cap * 3); a.set(this.n); this.n = a;
    a = new Uint8Array(cap * 3); a.set(this.c); this.c = a;
    if (this.f) { a = new Float32Array(cap * 3); a.set(this.f); this.f = a; }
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
    this.c[k] = r; this.c[k + 1] = g; this.c[k + 2] = b;
    return this.nv++;
  }
  vf(x, y, z, nx, ny, nz, r, g, b, u, w, s) {
    const i = this.v(x, y, z, nx, ny, nz, r, g, b), k = i * 3;
    this.f[k] = u; this.f[k + 1] = w; this.f[k + 2] = s;
    return i;
  }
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
  geometry() {
    if (!this.ni) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p.slice(0, this.nv * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.n.slice(0, this.nv * 3), 3, true));
    g.setAttribute('color', new THREE.BufferAttribute(this.c.slice(0, this.nv * 3), 3, true));
    if (this.f) g.setAttribute('fuv', new THREE.BufferAttribute(this.f.slice(0, this.nv * 3), 3));
    g.setIndex(new THREE.BufferAttribute(this.nv < 65536 ? new Uint16Array(this.i.subarray(0, this.ni)) : this.i.slice(0, this.ni), 1));
    g.computeBoundingSphere();
    this.p = this.n = this.c = this.f = this.i = null;
    return g;
  }
}

// ---------------------------------------------------------------------------------------------
// Colours (stored as linear-space bytes for normalised Uint8 vertex colours)
// ---------------------------------------------------------------------------------------------
const _c = new THREE.Color();
function col(hex) { _c.set(hex); return [Math.round(_c.r * 255), Math.round(_c.g * 255), Math.round(_c.b * 255)]; }
const C = {
  ground: col(0xb0aca2), asphalt: col(0x54565a), asphaltMinor: col(0x5d5f62), service: col(0x6a6b6c),
  white: col(0xe9e9e4), yellow: col(0xe3b72a),
  path: col(0xc3bcae), pedestrian: col(0xcbc4b5), steps: col(0xa9a297), stepLine: col(0x7f7a72), pier: col(0x9c8669), track: col(0xa89a80),
  sidewalk: col(0xbdbab3), kerb: col(0xd0cec8), kerbFace: col(0x9c9a94),
  ballast: col(0x7a7166), rail: col(0x3c3e42), railTop: col(0x9a9da2), fence: col(0x8e9a94), fenceTop: col(0xa7b1ab), crossing: col(0x5a5c5f),
  platform: col(0xb4b3ae), bridgeArea: col(0x8f9194), bank: col(0x8b8c8a),
  deck: col(0x9a9c9e), deckSide: col(0x8a8c8f), deckUnder: col(0x6f7174), pillar: col(0x9d9e9f), deckRoad: col(0x4c4e52),
  roofBottom: col(0x77797c),
  park: col(0x86b765), wood: col(0x5b9450), grass: col(0x97c070), farm: col(0xaeb06f), sand: col(0xd8cb9f),
  luRail: col(0x8a8277), luSchool: col(0xd0c29c), luCemetery: col(0xa3ab99), luPitch: col(0x7cb262), luPlay: col(0xcfc39d),
  luCommercial: col(0xb9b4ab), luIndustrial: col(0xa9aaab), luHospital: col(0xbab6ad), luParking: col(0x7f8183),
};
const LU_COL = [null, C.luRail, C.luSchool, C.luCemetery, C.luPitch, C.luPlay, C.luCommercial, C.luIndustrial, C.luHospital, C.luParking];
const GREEN_COL = { park: C.park, wood: C.wood, grass: C.grass, farm: C.farm, sand: C.sand };

// facade styles: [bay width m, floor height m]
const STYLE_DIM = [[3.6, 2.8], [4.2, 2.8], [5.4, 3.0], [3.2, 3.6], [1.6, 3.8], [4.0, 3.4], [3.4, 3.3], [2.6, 3.1]];
const TINT_HOUSE = [0xf1ece1, 0xe6dccb, 0xd9cdb8, 0xf5f3ee, 0xcfc8bd, 0xbfae98, 0xdfe3e2, 0xc9b9a6, 0xe9e1d1, 0xb8b2aa, 0xa58f7c, 0xd8d2c6].map(col);
const TINT_MANSION = [0xeeeae2, 0xe0d8cc, 0xd3c2ad, 0xf2f0ec, 0xc8b8a4, 0xbfc5c7, 0xb49a84, 0xdcd6ca].map(col);
const TINT_OFFICE = [0xe6e4df, 0xd0cfcb, 0xbdbbb6, 0xcfc4b2, 0xa9aaab, 0xf0eee9, 0x9a958d, 0xb7a892, 0x8f9498].map(col);
const TINT_GLASS = [0xdfe6ea, 0xc5ced3, 0xeef1f2, 0xb6c0c6, 0xd9d6cf].map(col);
const TINT_TILE = [0xb98f73, 0xa9785f, 0xc9b79f, 0x8e6f5c, 0xd6cbbb, 0x9f958a, 0xbda58d].map(col);
const ROOF_FLAT = [0x9b9c98, 0x8c8e8b, 0xa8a8a2, 0x86938b, 0xb3b1aa, 0x7e8286].map(col);
const ROOF_TILE = [0x4d525a, 0x5f4b41, 0x435769, 0x6c7074, 0x7b4c3e, 0x3f4347, 0x58604f].map(col);

function hash2(x, z) {
  const a = Math.round(x * 10) | 0, b = Math.round(z * 10) | 0;
  let h = (Math.imul(a, 374761393) + Math.imul(b, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return h >>> 0;
}

// ---------------------------------------------------------------------------------------------
// Shared materials
// ---------------------------------------------------------------------------------------------
let M = null;
const waterTime = { value: 0 };

function paintFacadeAtlas() {
  const CW = 256, PAD = 16, IN = CW - PAD * 2, COLS = 8, ROWS = 2, W = CW * COLS, H = CW * ROWS;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const mk = document.createElement('canvas'); mk.width = W; mk.height = H;
  const c = cv.getContext('2d', { willReadFrequently: true }), m = mk.getContext('2d', { willReadFrequently: true });
  m.fillStyle = '#000'; m.fillRect(0, 0, W, H);
  const R = (x, y, w, h, color) => { c.fillStyle = color; c.fillRect(x, y, w, h); m.fillStyle = '#000'; m.fillRect(x, y, w, h); };
  const G = (x, y, w, h, top = '#6c8ca3', bot = '#3f586b') => {
    const g = c.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, top); g.addColorStop(1, bot);
    c.fillStyle = g; c.fillRect(x, y, w, h); m.fillStyle = '#fff'; m.fillRect(x, y, w, h);
  };
  const lines = (y0, y1, step, th, color) => { for (let y = y0; y < y1; y += step) R(0, y, 1, th, color); };
  const styles = [
    // 0 plaster house
    (gr) => {
      R(0, 0, 1, 1, '#f3f1ed');
      if (!gr) { R(0.27, 0.24, 0.46, 0.46, '#dadad6'); G(0.29, 0.27, 0.42, 0.4); R(0.493, 0.27, 0.014, 0.4, '#d5d5d0'); R(0.25, 0.7, 0.5, 0.03, '#cfcdc8'); }
      else { R(0, 0.88, 1, 0.12, '#b9b6b0'); R(0.1, 0.26, 0.27, 0.74, '#d6d3cd'); R(0.12, 0.29, 0.23, 0.71, '#6d5646'); R(0.3, 0.6, 0.02, 0.06, '#c9c2a8'); R(0.52, 0.28, 0.36, 0.4, '#dadad6'); G(0.54, 0.31, 0.32, 0.34); }
    },
    // 1 siding house with balcony
    (gr) => {
      R(0, 0, 1, 1, '#efefec'); lines(0.05, 1, 0.1, 0.012, '#dddcd8');
      if (!gr) { R(0.18, 0.2, 0.64, 0.5, '#d3d3cf'); G(0.2, 0.23, 0.6, 0.45); R(0.493, 0.23, 0.014, 0.45, '#cfcfca'); R(0.1, 0.66, 0.8, 0.3, '#e7e6e2'); R(0.1, 0.66, 0.8, 0.025, '#bdbcb7'); R(0.1, 0.94, 0.8, 0.02, '#c9c8c3'); }
      else { R(0, 0.9, 1, 0.1, '#b5b3ad'); R(0.12, 0.18, 0.5, 0.72, '#d3d3cf'); G(0.14, 0.21, 0.46, 0.69); R(0.363, 0.21, 0.014, 0.69, '#cfcfca'); R(0.72, 0.3, 0.2, 0.7, '#75604f'); }
    },
    // 2 apartment block with balconies
    (gr) => {
      if (!gr) {
        R(0, 0, 1, 1, '#8d9299'); R(0.62, 0.07, 0.38, 0.52, '#d2d1cc'); G(0.08, 0.1, 0.5, 0.5, '#5a7386', '#33485a'); R(0.325, 0.1, 0.012, 0.5, '#b9bcbf');
        R(0.74, 0.2, 0.14, 0.2, '#b7b9ba'); R(0, 0, 1, 0.07, '#ebeae6'); R(0, 0.07, 0.025, 0.52, '#eeede9');
        R(0, 0.58, 1, 0.42, '#f2f1ed'); R(0, 0.58, 1, 0.022, '#c2c1bc'); R(0, 0.975, 1, 0.025, '#d4d3ce');
      } else {
        R(0, 0, 1, 1, '#e3e1dc'); R(0, 0, 1, 0.07, '#cfcdc8'); G(0.3, 0.2, 0.4, 0.8, '#58707f', '#2f4350'); R(0.493, 0.2, 0.014, 0.8, '#a8acae'); R(0.27, 0.16, 0.46, 0.04, '#9a9c9d');
        R(0, 0.86, 0.27, 0.14, '#a7a49e'); R(0.73, 0.86, 0.27, 0.14, '#a7a49e'); R(0.06, 0.34, 0.14, 0.24, '#c4c2bd');
      }
    },
    // 3 office grid
    (gr) => {
      R(0, 0, 1, 1, '#f0efec');
      if (!gr) { R(0.07, 0.15, 0.86, 0.58, '#c9c9c6'); G(0.09, 0.17, 0.82, 0.54); R(0.492, 0.17, 0.016, 0.54, '#b6b9bc'); R(0.05, 0.73, 0.9, 0.03, '#d2d1cd'); R(0, 0, 0.025, 1, '#e3e2de'); R(0.975, 0, 0.025, 1, '#e3e2de'); }
      else { R(0, 0, 1, 0.1, '#dddcd8'); G(0.05, 0.12, 0.9, 0.78, '#5d7887', '#2c3f4b'); R(0.49, 0.12, 0.02, 0.78, '#8f9497'); R(0.05, 0.3, 0.9, 0.015, '#8f9497'); R(0, 0.9, 1, 0.1, '#8d8c89'); R(0, 0.1, 0.05, 0.9, '#d0cfcb'); R(0.95, 0.1, 0.05, 0.9, '#d0cfcb'); }
    },
    // 4 glass curtain wall
    (gr) => {
      if (!gr) { G(0, 0, 1, 0.72, '#7ea2bb', '#4d6f88'); G(0, 0.72, 1, 0.28, '#456176', '#3c566a'); R(0, 0.71, 1, 0.02, '#b3bbc1'); R(0, 0, 1, 0.012, '#b3bbc1'); }
      else { G(0, 0, 1, 0.9, '#62808f', '#2e424e'); R(0, 0.9, 1, 0.1, '#7c7e80'); R(0, 0, 1, 0.06, '#a3a9ad'); }
      R(0, 0, 0.03, 1, '#b3bbc1'); R(0.97, 0, 0.03, 1, '#b3bbc1');
    },
    // 5 strip windows
    (gr) => {
      R(0, 0, 1, 1, '#f1f0ed');
      if (!gr) { G(0, 0.2, 1, 0.42, '#5f7c90', '#3a5162'); for (let x = 0; x < 1; x += 0.25) R(x - 0.006, 0.2, 0.012, 0.42, '#9ba3a9'); R(0.994, 0.2, 0.006, 0.42, '#9ba3a9'); R(0, 0.62, 1, 0.018, '#cfcecb'); R(0, 0.185, 1, 0.015, '#d9d8d4'); }
      else { R(0, 0, 1, 0.12, '#dcdbd7'); G(0.04, 0.14, 0.92, 0.76, '#5d7887', '#2c3f4b'); R(0.32, 0.14, 0.015, 0.76, '#8f9497'); R(0.66, 0.14, 0.015, 0.76, '#8f9497'); R(0, 0.9, 1, 0.1, '#8d8c89'); }
    },
    // 6 small commercial building
    (gr) => {
      R(0, 0, 1, 1, '#eeedea');
      if (!gr) { R(0.06, 0.1, 0.88, 0.54, '#c4c4c1'); G(0.08, 0.12, 0.84, 0.5); R(0.36, 0.12, 0.012, 0.5, '#b3b6b9'); R(0.64, 0.12, 0.012, 0.5, '#b3b6b9'); R(0.05, 0.69, 0.9, 0.22, '#fbfaf7'); R(0.05, 0.69, 0.9, 0.012, '#c6c5c1'); R(0.05, 0.9, 0.9, 0.012, '#c6c5c1'); }
      else { R(0, 0.04, 1, 0.16, '#70767d'); R(0, 0.2, 1, 0.02, '#575c62'); G(0.05, 0.25, 0.58, 0.63, '#5b7584', '#2d404c'); R(0.68, 0.25, 0.27, 0.75, '#5e6368'); G(0.71, 0.29, 0.21, 0.45, '#566f7d', '#33464f'); R(0, 0.88, 0.66, 0.12, '#9a9893'); }
    },
    // 7 tiled mid-rise
    (gr) => {
      R(0, 0, 1, 1, '#eceae5'); lines(0.03, 1, 0.065, 0.008, '#dbd8d1');
      for (let x = 0.125; x < 1; x += 0.25) R(x, 0, 0.006, 1, '#e0ddd6');
      if (!gr) { R(0.27, 0.17, 0.46, 0.6, '#cfcdc8'); G(0.3, 0.2, 0.4, 0.54); R(0.3, 0.46, 0.4, 0.014, '#c2c0bb'); R(0.25, 0.77, 0.5, 0.03, '#c5c2bc'); }
      else { R(0, 0.9, 1, 0.1, '#a19d96'); R(0.2, 0.16, 0.6, 0.84, '#c9c7c2'); G(0.24, 0.2, 0.52, 0.8, '#58707f', '#2f4350'); R(0.493, 0.2, 0.014, 0.8, '#a8acae'); }
    },
  ];
  for (let s = 0; s < COLS; s++) for (let row = 0; row < ROWS; row++) {
    for (const ctx of [c, m]) { ctx.save(); ctx.beginPath(); ctx.rect(s * CW, row * CW, CW, CW); ctx.clip(); }
    for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
      for (const ctx of [c, m]) { ctx.save(); ctx.translate(s * CW + PAD + ox * IN, row * CW + PAD + oy * IN); ctx.scale(IN, IN); }
      styles[s](row === 1 && oy !== -1); // the storey above a ground floor is an upper floor: keep the gutter consistent
      c.restore(); m.restore();
    }
    c.restore(); m.restore();
  }
  const img = c.getImageData(0, 0, W, H).data, msk = m.getImageData(0, 0, W, H).data;
  const data = new Uint8Array(W * H * 4);
  const lin = new Float32Array(256);
  for (let i = 0; i < 256; i++) { const v = i / 255; lin[i] = v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
  const avgWall = [], avgGlass = [];
  for (let s = 0; s < COLS; s++) { avgWall.push(new THREE.Vector3()); avgGlass.push(new THREE.Vector3()); }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const k = (y * W + x) * 4, a = msk[k];
    data[k] = img[k]; data[k + 1] = img[k + 1]; data[k + 2] = img[k + 2]; data[k + 3] = a;
    if (y >= PAD && y < PAD + IN) { // upper-floor row, inner area → far-distance average
      const s = (x / CW) | 0, lx = x - s * CW;
      if (lx >= PAD && lx < PAD + IN) {
        const g = a / 255, t = g > 0.5 ? avgGlass[s] : avgWall[s];
        t.x += lin[img[k]]; t.y += lin[img[k + 1]]; t.z += lin[img[k + 2]];
      }
    }
  }
  for (let s = 0; s < COLS; s++) { avgWall[s].multiplyScalar(1 / (IN * IN)); avgGlass[s].multiplyScalar(1 / (IN * IN)); }
  const tex = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  cv.width = cv.height = mk.width = mk.height = 1;
  return { tex, avgWall, avgGlass, COLS, ROWS, PADF: PAD / CW };
}

/** Create the shared materials once. `renderer` is used to detect WebGL2 / stencil support. */
export function initMeshers(renderer) {
  if (M) return M;
  let webgl2 = true, stencil = true;
  try {
    webgl2 = !!renderer.capabilities.isWebGL2;
    const attrs = renderer.getContext().getContextAttributes();
    stencil = !!(attrs && attrs.stencil);
  } catch (e) { stencil = false; }
  const atlas = paintFacadeAtlas();
  const flat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const elevated = new THREE.MeshLambertMaterial({ vertexColors: true });
  const ground = new THREE.MeshLambertMaterial({ vertexColors: true });
  if (stencil) {
    ground.stencilWrite = true; ground.stencilFunc = THREE.NotEqualStencilFunc; ground.stencilRef = 1;
    ground.stencilFail = ground.stencilZFail = ground.stencilZPass = THREE.KeepStencilOp;
  }
  const mkMask = (ref) => {
    const mm = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, depthTest: false, side: THREE.DoubleSide, fog: false });
    mm.stencilWrite = true; mm.stencilFunc = THREE.AlwaysStencilFunc; mm.stencilRef = ref;
    mm.stencilFail = mm.stencilZFail = mm.stencilZPass = THREE.ReplaceStencilOp;
    return mm;
  };
  const water = new THREE.MeshPhongMaterial({ color: 0x3f7f9f, specular: 0x9fb6c4, shininess: 90 });
  water.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = waterTime;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vWp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = position.xz + mod(vec2(modelMatrix[3].x, modelMatrix[3].z), 64.0);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nvarying vec2 vWp;')
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        vec2 wq = vWp * 0.09817477;
        vec2 rip = vec2(
          sin(wq.x * 9.0 + uTime * 1.3) + 0.7 * sin(wq.y * 14.0 - uTime * 0.9 + wq.x * 5.0) + 0.45 * sin((wq.x + wq.y) * 31.0 + uTime * 2.1),
          cos(wq.y * 11.0 + uTime * 1.1) + 0.7 * sin(wq.x * 12.0 + uTime * 0.7 - wq.y * 7.0) + 0.45 * cos((wq.x - wq.y) * 27.0 - uTime * 1.7));
        normal = normalize(normal + (viewMatrix * vec4(rip.x, 0.0, rip.y, 0.0)).xyz * 0.045);`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb *= 0.9 + 0.1 * sin(vWp.x * 0.19634954 + uTime * 0.25) * cos(vWp.y * 0.29452431 - uTime * 0.2);`);
  };
  water.customProgramCacheKey = () => 'tw-water';

  const building = new THREE.MeshLambertMaterial({ vertexColors: true });
  building.onBeforeCompile = (sh) => {
    sh.uniforms.facadeMap = { value: atlas.tex };
    sh.uniforms.fAvgWall = { value: atlas.avgWall };
    sh.uniforms.fAvgGlass = { value: atlas.avgGlass };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 fuv;\nvarying vec3 vFuv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFuv = fuv;');
    const sample = webgl2
      ? 'vec4 ft = textureGrad(facadeMap, auv, clamp(dFdx(fp) * fsc, -fmx, fmx), clamp(dFdy(fp) * fsc, -fmx, fmx));'
      : 'vec4 ft = texture2D(facadeMap, auv);';
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D facadeMap;
        uniform vec3 fAvgWall[${atlas.COLS}];
        uniform vec3 fAvgGlass[${atlas.COLS}];
        varying vec3 vFuv;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (vFuv.z > -0.5) {
          vec2 fp = vFuv.xy;
          vec2 fi = floor(fp);
          vec2 ff = fp - fi;
          float st = floor(vFuv.z + 0.5);
          float frow = fi.y < 0.5 ? 1.0 : 0.0;
          const float PADF = ${atlas.PADF.toFixed(6)};
          vec2 fsc = vec2(${(1 / atlas.COLS).toFixed(6)}, ${(1 / atlas.ROWS).toFixed(6)}) * (1.0 - 2.0 * PADF);
          vec2 fmx = vec2(${(10 / (256 * atlas.COLS)).toFixed(6)}, ${(10 / (256 * atlas.ROWS)).toFixed(6)});
          vec2 auv = (vec2(st, frow) + PADF + vec2(ff.x, 1.0 - ff.y) * (1.0 - 2.0 * PADF)) * vec2(${(1 / atlas.COLS).toFixed(6)}, ${(1 / atlas.ROWS).toFixed(6)});
          ${sample}
          float fh = fract(sin(dot(fi + st * 7.31, vec2(12.9898, 78.233))) * 43758.5453);
          vec3 fnear = mix(diffuseColor.rgb * ft.rgb, ft.rgb * (0.74 + 0.44 * fh), ft.a);
          int si = int(st);
          vec3 ffar = diffuseColor.rgb * fAvgWall[si] + fAvgGlass[si];
          float fl = max(length(fwidth(fp)), 0.0001);
          diffuseColor.rgb = mix(fnear, ffar, smoothstep(0.22, 0.6, fl));
        }`);
  };
  building.customProgramCacheKey = () => 'tw-building-' + (webgl2 ? 2 : 1);

  M = { flat, elevated, ground, mask: mkMask(1), maskHole: mkMask(0), water, building, atlas, stencil };
  return M;
}
/** Per-frame material animation (water ripples). */
export function updateMaterials(timeSec) { waterTime.value = timeSec % 3600; }

// ---------------------------------------------------------------------------------------------
// Polyline helpers (local coordinates)
// ---------------------------------------------------------------------------------------------
let LP = new Float64Array(512), MXS = new Float64Array(256), MZS = new Float64Array(256);
// copies absolute pts into local scratch LP and computes per-vertex mitre vectors (left normal, scaled)
function prep(pts, n, ox, oz) {
  if (LP.length < n * 2) { LP = new Float64Array(n * 2 + 64); MXS = new Float64Array(n + 32); MZS = new Float64Array(n + 32); }
  for (let i = 0; i < n; i++) { LP[i * 2] = pts[i * 2] - ox; LP[i * 2 + 1] = pts[i * 2 + 1] - oz; }
  let pnx = 0, pnz = 0;
  for (let i = 0; i < n; i++) {
    let nx = 0, nz = 0, has = false;
    if (i < n - 1) {
      const dx = LP[i * 2 + 2] - LP[i * 2], dz = LP[i * 2 + 3] - LP[i * 2 + 1], l = Math.sqrt(dx * dx + dz * dz);
      if (l > 1e-6) { nx = dz / l; nz = -dx / l; has = true; }
    }
    if (!has) { nx = pnx; nz = pnz; }
    if (i === 0 || (pnx === 0 && pnz === 0)) { MXS[i] = nx; MZS[i] = nz; }
    else {
      let mx = nx + pnx, mz = nz + pnz;
      const ml = Math.sqrt(mx * mx + mz * mz);
      if (ml < 1e-4) { MXS[i] = nx; MZS[i] = nz; }
      else { mx /= ml; mz /= ml; const d = Math.max(0.4, mx * nx + mz * nz); MXS[i] = mx / d; MZS[i] = mz / d; }
    }
    pnx = nx; pnz = nz;
  }
}
// up-facing mitred ribbon between lateral offsets o0 < o1 (positive = left of travel direction)
function ribbon(g, n, o0, o1, y, c, ys, yoff) {
  const base = g.nv, r = c[0], gg = c[1], b = c[2];
  for (let i = 0; i < n; i++) {
    const x = LP[i * 2], z = LP[i * 2 + 1], yy = ys ? ys[i] + yoff : y;
    g.v(x + MXS[i] * o0, yy, z + MZS[i] * o0, 0, 1, 0, r, gg, b);
    g.v(x + MXS[i] * o1, yy, z + MZS[i] * o1, 0, 1, 0, r, gg, b);
  }
  for (let i = 0; i < n - 1; i++) { const k = base + i * 2; g.tri(k + 1, k, k + 2); g.tri(k + 1, k + 2, k + 3); }
}
function ribbonDown(g, n, o0, o1, c, ys, yoff) {
  const base = g.nv, r = c[0], gg = c[1], b = c[2];
  for (let i = 0; i < n; i++) {
    const x = LP[i * 2], z = LP[i * 2 + 1], yy = ys[i] + yoff;
    g.v(x + MXS[i] * o0, yy, z + MZS[i] * o0, 0, -1, 0, r, gg, b);
    g.v(x + MXS[i] * o1, yy, z + MZS[i] * o1, 0, -1, 0, r, gg, b);
  }
  for (let i = 0; i < n - 1; i++) { const k = base + i * 2; g.tri(k, k + 1, k + 2); g.tri(k + 2, k + 1, k + 3); }
}
// vertical strip at lateral offset o from y0 to y1, facing s (+1 = towards the left of travel direction)
function wallStrip(g, n, o, y0, y1, s, c, ys, yo0, yo1) {
  const base = g.nv, r = c[0], gg = c[1], b = c[2];
  for (let i = 0; i < n; i++) {
    const x = LP[i * 2] + MXS[i] * o, z = LP[i * 2 + 1] + MZS[i] * o;
    const ml = Math.sqrt(MXS[i] * MXS[i] + MZS[i] * MZS[i]) || 1, nx = s * MXS[i] / ml, nz = s * MZS[i] / ml;
    g.v(x, ys ? ys[i] + yo0 : y0, z, nx, 0, nz, r, gg, b);
    g.v(x, ys ? ys[i] + yo1 : y1, z, nx, 0, nz, r, gg, b);
  }
  for (let i = 0; i < n - 1; i++) {
    const b0 = base + i * 2, t0 = b0 + 1, b1 = b0 + 2, t1 = b0 + 3;
    if (s > 0) { g.tri(b1, b0, t0); g.tri(b1, t0, t1); } else { g.tri(b0, b1, t1); g.tri(b0, t1, t0); }
  }
}
// painted line pieces (dash/gap in metres; gap 0 = solid, emitted in ≤6 m pieces) skipping junction boxes
function paint(g, n, off, width, dash, gap, y, c, jx, ox, oz, ys, yoff) {
  const r = c[0], gg = c[1], b = c[2], period = dash + gap, hwid = width / 2;
  let s = gap > 0 ? period * 0.25 : 0; // arc position of the next dash start, relative to current segment start
  for (let i = 0; i < n - 1; i++) {
    const ax = LP[i * 2], az = LP[i * 2 + 1], dx = LP[i * 2 + 2] - ax, dz = LP[i * 2 + 3] - az, L = Math.sqrt(dx * dx + dz * dz);
    if (L < 1e-4) continue;
    const ux = dx / L, uz = dz / L, nx = uz, nz = -ux;
    const y0 = ys ? ys[i] + yoff : y, y1 = ys ? ys[i + 1] + yoff : y;
    while (s < L) {
      const a = Math.max(0, s), e = Math.min(L, s + dash);
      if (e - a > 0.15) {
        const mx = ax + ux * (a + e) * 0.5 + nx * off, mz = az + uz * (a + e) * 0.5 + nz * off;
        let skip = false;
        if (jx) for (let q = 0; q < jx.length; q += 3) { const ex = mx + ox - jx[q], ez = mz + oz - jx[q + 1]; if (ex * ex + ez * ez < jx[q + 2] * jx[q + 2]) { skip = true; break; } }
        if (!skip) {
          const sx = ax + ux * a + nx * off, sz = az + uz * a + nz * off, tx = ax + ux * e + nx * off, tz = az + uz * e + nz * off;
          const ya = y0 + (y1 - y0) * (a / L), yb = y0 + (y1 - y0) * (e / L);
          const i0 = g.v(sx - nx * hwid, ya, sz - nz * hwid, 0, 1, 0, r, gg, b), i1 = g.v(sx + nx * hwid, ya, sz + nz * hwid, 0, 1, 0, r, gg, b);
          const i2 = g.v(tx - nx * hwid, yb, tz - nz * hwid, 0, 1, 0, r, gg, b), i3 = g.v(tx + nx * hwid, yb, tz + nz * hwid, 0, 1, 0, r, gg, b);
          g.tri(i1, i0, i2); g.tri(i1, i2, i3);
        }
      }
      if (s + dash > L) break;
      s += period;
    }
    s -= L;
  }
}
function pointInRingAbs(r, x, z) {
  let inside = false;
  const n = r.length >> 1;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const zi = r[i * 2 + 1], zj = r[j * 2 + 1];
    if ((zi > z) !== (zj > z) && x < (r[j * 2] - r[i * 2]) * (z - zi) / (zj - zi) + r[i * 2]) inside = !inside;
  }
  return inside;
}
function inAnyRing(rings, x, z) { for (let i = 0; i < rings.length; i++) if (pointInRingAbs(rings[i], x, z)) return true; return false; }

let TS = [];
// triangulated up-facing polygon at height y
function fillPoly(g, ring, holes, ox, oz, y, c, down) {
  const n = ring.length >> 1;
  TS.length = 0;
  for (let i = 0; i < n; i++) TS.push(ring[i * 2] - ox, ring[i * 2 + 1] - oz);
  let hi = null;
  if (holes && holes.length) {
    hi = [];
    for (let h = 0; h < holes.length; h++) { hi.push(TS.length >> 1); const hr = holes[h]; for (let i = 0; i < hr.length; i++) TS.push(hr[i] - (i & 1 ? oz : ox)); }
  }
  const tris = triangulate(TS, hi), base = g.nv, r = c[0], gg = c[1], b = c[2], ny = down ? -1 : 1;
  for (let i = 0; i < TS.length; i += 2) g.v(TS[i], y, TS[i + 1], 0, ny, 0, r, gg, b);
  for (let i = 0; i < tris.length; i += 3) {
    const a = tris[i], bb = tris[i + 1], cc = tris[i + 2];
    const s = (TS[bb * 2] - TS[a * 2]) * (TS[cc * 2 + 1] - TS[a * 2 + 1]) - (TS[cc * 2] - TS[a * 2]) * (TS[bb * 2 + 1] - TS[a * 2 + 1]);
    if ((s < 0) !== !!down) g.tri(base + a, base + bb, base + cc); else g.tri(base + a, base + cc, base + bb);
  }
  return tris.length;
}

// ---------------------------------------------------------------------------------------------
// Buildings
// ---------------------------------------------------------------------------------------------
// True for cells in a built-up commercial core: there, small low footprints are kiosks, police boxes, subway entrances
// and shops rather than detached houses.
function isUrbanCore(cell) {
  const bs = cell.buildings;
  if (bs.length < 3) return false;
  let total = 0, tall = 0, mid = 0;
  for (let i = 0; i < bs.length; i++) {
    const b = bs[i];
    if (b.minH > 0.5) continue;
    total += b.area;
    if (b.h > 20) tall += b.area;
    if (b.h > 11) mid += b.area;
  }
  return total > 0 && (tall > total * 0.3 || mid > total * 0.6);
}
function pickStyle(b, hv, urban) {
  const h = b.h - b.minH, r = (hv & 1023) / 1024, r2 = ((hv >>> 10) & 1023) / 1024;
  let style, tints;
  if (h <= 9 && b.area < 320 && urban) { style = r < 0.5 ? 6 : 7; tints = r < 0.5 ? TINT_OFFICE : TINT_TILE; }
  else if (h <= 9 && b.area < 320) { style = r < 0.58 ? 0 : 1; tints = TINT_HOUSE; }
  else if (h <= 9) { style = r < 0.4 ? 6 : r < 0.7 ? 5 : 7; tints = r < 0.4 ? TINT_OFFICE : r < 0.7 ? TINT_OFFICE : TINT_TILE; }
  else if (h <= 22) {
    if (b.area < 220) { style = r < 0.45 ? 6 : r < 0.75 ? 7 : 2; }
    else style = r < 0.4 ? 2 : r < 0.62 ? 3 : r < 0.8 ? 7 : 5;
    tints = style === 2 ? TINT_MANSION : style === 7 ? TINT_TILE : TINT_OFFICE;
  } else if (h <= 60) {
    style = r < 0.3 ? 2 : r < 0.55 ? 3 : r < 0.75 ? 5 : r < 0.9 ? 4 : 7;
    tints = style === 2 ? TINT_MANSION : style === 4 ? TINT_GLASS : style === 7 ? TINT_TILE : TINT_OFFICE;
  } else {
    style = r < 0.5 ? 4 : r < 0.8 ? 3 : 5;
    tints = style === 4 ? TINT_GLASS : TINT_OFFICE;
  }
  return { style, tint: tints[(r2 * tints.length) | 0] };
}
function buildBuilding(g, b, ox, oz, tb, urban) {
  const ring = b.ring, n = ring.length >> 1, hv = hash2(b.cx, b.cz);
  const { style, tint } = pickStyle(b, hv, urban);
  const shade = 0.9 + ((hv >>> 20) & 255) / 255 * 0.14;
  const tr = Math.min(255, tint[0] * shade), tg = Math.min(255, tint[1] * shade), tbl = Math.min(255, tint[2] * shade);
  const y0 = b.minH, h = b.h, bayW = STYLE_DIM[style][0], floorH = STYLE_DIM[style][1];
  // gable roof for simple detached houses
  let gable = false, eave = h, e0x = 0, e0z = 0, e1x = 0, e1z = 0, l0 = 0, l1 = 0;
  if (!urban && n === 4 && !b.holes.length && y0 === 0 && h <= 9.5 && b.area < 260 && b.area > 25) {
    e0x = ring[2] - ring[0]; e0z = ring[3] - ring[1]; e1x = ring[4] - ring[2]; e1z = ring[5] - ring[3];
    const e2x = ring[6] - ring[4], e2z = ring[7] - ring[5];
    l0 = Math.sqrt(e0x * e0x + e0z * e0z); l1 = Math.sqrt(e1x * e1x + e1z * e1z);
    const l2 = Math.sqrt(e2x * e2x + e2z * e2z);
    if (l0 > 2 && l1 > 2 && Math.abs(e0x * e1x + e0z * e1z) < 0.12 * l0 * l1 && Math.abs(l2 - l0) < 0.15 * l0 && Math.abs(e0x * e2x + e0z * e2z + l0 * l2) < 0.1 * l0 * l2) {
      gable = (hv >>> 28) < 13;
    }
  }
  if (gable) eave = Math.max(2.6, h - Math.min(2.4, Math.max(0.9, Math.min(l0, l1) * 0.24)));
  const wallTop = gable ? eave : h;
  const floors = Math.max(1, Math.round((wallTop - y0) / floorH)), v0 = y0 > 0.5 ? 1 : 0;
  const rings = b.holes.length ? [ring].concat(b.holes) : null;
  const nr = rings ? rings.length : 1;
  for (let ri = 0; ri < nr; ri++) {
    const rg = rings ? rings[ri] : ring, m = rg.length >> 1;
    for (let i = 0, j = m - 1; i < m; j = i++) {
      const ax = rg[j * 2], az = rg[j * 2 + 1], bx = rg[i * 2], bz = rg[i * 2 + 1];
      // skip seam edges created by tile clipping (the neighbour tile carries the other half)
      if ((ax === bx && (Math.abs(ax - tb.x0) < 1e-6 || Math.abs(ax - tb.x1) < 1e-6)) || (az === bz && (Math.abs(az - tb.z0) < 1e-6 || Math.abs(az - tb.z1) < 1e-6))) continue;
      const dx = bx - ax, dz = bz - az, len = Math.sqrt(dx * dx + dz * dz);
      if (len < 0.05) continue;
      const nx = dz / len, nz = -dx / len; // outward for MVT ring orientation (outer cw / holes ccw in x-east z-south)
      let st = style, nb = Math.max(1, Math.round(len / bayW));
      if (len < bayW * 0.55) { st = -1; nb = 0; }
      const lax = ax - ox, laz = az - oz, lbx = bx - ox, lbz = bz - oz;
      const b0 = g.vf(lax, y0, laz, nx, 0, nz, tr, tg, tbl, 0, v0, st), b1 = g.vf(lbx, y0, lbz, nx, 0, nz, tr, tg, tbl, nb, v0, st);
      const t1 = g.vf(lbx, wallTop, lbz, nx, 0, nz, tr, tg, tbl, nb, v0 + floors, st), t0 = g.vf(lax, wallTop, laz, nx, 0, nz, tr, tg, tbl, 0, v0 + floors, st);
      g.tri(b1, b0, t0); g.tri(b1, t0, t1);
    }
  }
  if (gable) {
    const rc = ROOF_TILE[(hv >>> 12) % ROOF_TILE.length];
    // ridge runs along the longer side, between the midpoints of the two shorter edges
    const k = l0 >= l1 ? 0 : 1; // index of first vertex of a long edge
    const P = (q) => [ring[((q + k) % 4) * 2] - ox, ring[((q + k) % 4) * 2 + 1] - oz];
    const p0 = P(0), p1 = P(1), p2 = P(2), p3 = P(3);
    const m0x = (p3[0] + p0[0]) / 2, m0z = (p3[1] + p0[1]) / 2, m1x = (p1[0] + p2[0]) / 2, m1z = (p1[1] + p2[1]) / 2;
    const slope = (pa, pb, mbx, mbz, max, maz) => {
      // quad pa → pb (eave) → ridge(mb) → ridge(ma)
      const ux = pb[0] - pa[0], uz = pb[1] - pa[1], vx = max - pa[0], vy = h - eave, vz = maz - pa[1];
      let nx = -uz * vy, ny = uz * vx - ux * vz, nz = ux * vy; // u × v with u.y = 0
      let flip = false;
      if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; flip = true; }
      const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= l; ny /= l; nz /= l;
      const a = g.vf(pa[0], eave, pa[1], nx, ny, nz, rc[0], rc[1], rc[2], 0, 0, -1), b2 = g.vf(pb[0], eave, pb[1], nx, ny, nz, rc[0], rc[1], rc[2], 0, 0, -1);
      const c = g.vf(mbx, h, mbz, nx, ny, nz, rc[0], rc[1], rc[2], 0, 0, -1), d = g.vf(max, h, maz, nx, ny, nz, rc[0], rc[1], rc[2], 0, 0, -1);
      if (flip) g.quad(a, d, c, b2); else g.quad(a, b2, c, d);
    };
    slope(p0, p1, m1x, m1z, m0x, m0z);
    slope(p2, p3, m0x, m0z, m1x, m1z);
    const gab = (pa, pb, mx, mz) => { // vertical gable triangle above the short wall pa → pb
      const dx = pb[0] - pa[0], dz = pb[1] - pa[1], l = Math.sqrt(dx * dx + dz * dz) || 1, nx = dz / l, nz = -dx / l;
      const a = g.vf(pa[0], eave, pa[1], nx, 0, nz, tr, tg, tbl, 0, 0, -1), b2 = g.vf(pb[0], eave, pb[1], nx, 0, nz, tr, tg, tbl, 0, 0, -1), c = g.vf(mx, h, mz, nx, 0, nz, tr, tg, tbl, 0, 0, -1);
      g.tri(b2, a, c);
    };
    gab(p1, p2, m1x, m1z); gab(p3, p0, m0x, m0z);
  } else {
    const rc = ROOF_FLAT[(hv >>> 12) % ROOF_FLAT.length];
    roofPoly(g, ring, b.holes, ox, oz, h, rc, false);
    // roof-top plant room on larger flat roofs
    if (h > 14 && b.area > 260 && !b.holes.length && ((hv >>> 5) & 3) !== 0) {
      const s = Math.min(7, Math.sqrt(b.area) * 0.22), ph = 2.2 + ((hv >>> 8) & 3) * 0.5;
      const px = b.cx - ox, pz = b.cz - oz;
      if (pointInRingAbs(ring, b.cx - s, b.cz - s) && pointInRingAbs(ring, b.cx + s, b.cz + s) && pointInRingAbs(ring, b.cx - s, b.cz + s) && pointInRingAbs(ring, b.cx + s, b.cz - s)) {
        box(g, px - s, pz - s, px + s, pz + s, h, h + ph, [Math.min(255, tr * 0.9), Math.min(255, tg * 0.9), Math.min(255, tbl * 0.9)], rc);
      }
    }
  }
  if (y0 > 0.5) roofPoly(g, ring, b.holes, ox, oz, y0, C.roofBottom, true);
}
function roofPoly(g, ring, holes, ox, oz, y, c, down) {
  const n = ring.length >> 1;
  TS.length = 0;
  for (let i = 0; i < n; i++) TS.push(ring[i * 2] - ox, ring[i * 2 + 1] - oz);
  let hi = null;
  if (holes.length) { hi = []; for (let h = 0; h < holes.length; h++) { hi.push(TS.length >> 1); const hr = holes[h]; for (let i = 0; i < hr.length; i++) TS.push(hr[i] - (i & 1 ? oz : ox)); } }
  const tris = triangulate(TS, hi), base = g.nv, ny = down ? -1 : 1;
  for (let i = 0; i < TS.length; i += 2) g.vf(TS[i], y, TS[i + 1], 0, ny, 0, c[0], c[1], c[2], 0, 0, -1);
  for (let i = 0; i < tris.length; i += 3) {
    const a = tris[i], bb = tris[i + 1], cc = tris[i + 2];
    const s = (TS[bb * 2] - TS[a * 2]) * (TS[cc * 2 + 1] - TS[a * 2 + 1]) - (TS[cc * 2] - TS[a * 2]) * (TS[bb * 2 + 1] - TS[a * 2 + 1]);
    if ((s < 0) !== down) g.tri(base + a, base + bb, base + cc); else g.tri(base + a, base + cc, base + bb);
  }
}
// axis-aligned box (sides + top); works for GB with or without fuv
function box(g, x0, z0, x1, z1, y0, y1, cs, ct) {
  const V = g.f ? (x, y, z, nx, ny, nz, c) => g.vf(x, y, z, nx, ny, nz, c[0], c[1], c[2], 0, 0, -1) : (x, y, z, nx, ny, nz, c) => g.v(x, y, z, nx, ny, nz, c[0], c[1], c[2]);
  const side = (ax, az, bx, bz, nx, nz) => { // outward normal (nx,nz); a→b such that outside is on the left
    const b0 = V(ax, y0, az, nx, 0, nz, cs), b1 = V(bx, y0, bz, nx, 0, nz, cs), t1 = V(bx, y1, bz, nx, 0, nz, cs), t0 = V(ax, y1, az, nx, 0, nz, cs);
    g.tri(b1, b0, t0); g.tri(b1, t0, t1);
  };
  side(x0, z0, x1, z0, 0, -1); side(x1, z0, x1, z1, 1, 0); side(x1, z1, x0, z1, 0, 1); side(x0, z1, x0, z0, -1, 0);
  const a = V(x0, y1, z0, 0, 1, 0, ct), b = V(x0, y1, z1, 0, 1, 0, ct), c = V(x1, y1, z1, 0, 1, 0, ct), d = V(x1, y1, z0, 0, 1, 0, ct);
  g.quad(a, b, c, d);
}

// ---------------------------------------------------------------------------------------------
// Roads
// ---------------------------------------------------------------------------------------------
const ROAD_Y = { motorway: 0.05, trunk: 0.05, primary: 0.045, secondary: 0.04, tertiary: 0.035, minor: 0.03, service: 0.025 };
const Y_MARK = 0.062, Y_PATH = 0.02, Y_AREA = 0.016, Y_BALLAST = 0.07, Y_RAIL = 0.17, Y_SW = 0.15, FENCE_H = 1.25;

function buildRoad(g, ge, rd, cell) {
  if (rd.tunnel) return;
  const n = rd.pts.length >> 1, ox = cell.ox, oz = cell.oz, hw = rd.width / 2, jx = cell.junctionBoxes;
  if (n < 2) return;
  prep(rd.pts, n, ox, oz);
  const cls = rd.cls;
  if (rd.elev) { buildDeck(ge, rd, n, hw, cell); return; }
  if (cls === 'rail' || cls === 'transit') {
    ribbon(g, n, -1.75, 1.75, Y_BALLAST, C.ballast);
    for (let s = -1; s <= 1; s += 2) {
      const o = s * 0.72;
      ribbon(g, n, o - 0.05, o + 0.05, Y_RAIL, C.railTop);
      wallStrip(g, n, o + 0.05, Y_BALLAST, Y_RAIL, 1, C.rail);
      wallStrip(g, n, o - 0.05, Y_BALLAST, Y_RAIL, -1, C.rail);
    }
    return;
  }
  if (cls === 'path') {
    const sub = rd.sub;
    if (sub === 'steps') { ribbon(g, n, -hw, hw, Y_PATH, C.steps); paint(g, n, 0, rd.width, 0.14, 0.36, Y_PATH + 0.012, C.stepLine, null, ox, oz); }
    else ribbon(g, n, -hw, hw, Y_PATH + (sub === 'pedestrian' ? 0.004 : 0), sub === 'pedestrian' ? C.pedestrian : sub === 'pier' ? C.pier : C.path);
    if (rd.bridge && cell.water.length && sub !== 'platform' && sub !== 'pier') buildParapets(g, rd, cell, n, hw);
    return;
  }
  const y = ROAD_Y[cls] || 0.03;
  ribbon(g, n, -hw, hw, y, cls === 'service' ? (rd.sub === 'track' ? C.track : C.service) : cls === 'minor' ? C.asphaltMinor : C.asphalt);
  if (cls === 'service' || rd.len < 3) return;
  if (cls === 'minor') {
    if (rd.width >= 4.4 && rd.sub !== 'alley') { paint(g, n, hw - 0.5, 0.13, 6, 0, Y_MARK, C.white, jx, ox, oz); paint(g, n, -(hw - 0.5), 0.13, 6, 0, Y_MARK, C.white, jx, ox, oz); }
    return;
  }
  // edge lines
  paint(g, n, hw - 0.35, 0.15, 6, 0, Y_MARK, C.white, jx, ox, oz);
  paint(g, n, -(hw - 0.35), 0.15, 6, 0, Y_MARK, C.white, jx, ox, oz);
  if (rd.oneway) {
    if (rd.width >= 6.4) {
      const lanes = rd.width >= 9 ? 3 : 2, lw = (rd.width - 0.7) / lanes;
      for (let l = 1; l < lanes; l++) paint(g, n, -rd.width / 2 + 0.35 + lw * l, 0.14, 5, 5, Y_MARK, C.white, jx, ox, oz);
    }
  } else if (cls === 'tertiary') {
    paint(g, n, 0, 0.14, 5, 5, Y_MARK, C.white, jx, ox, oz);
  } else if (cls === 'secondary') {
    paint(g, n, 0, 0.16, 6, 0, Y_MARK, C.yellow, jx, ox, oz);
  } else {
    paint(g, n, 0, 0.18, 6, 0, Y_MARK, C.yellow, jx, ox, oz);
    paint(g, n, hw * 0.5, 0.14, 5, 5, Y_MARK, C.white, jx, ox, oz);
    paint(g, n, -hw * 0.5, 0.14, 5, 5, Y_MARK, C.white, jx, ox, oz);
  }
  if (rd.bridge && cell.water.length) buildParapets(g, rd, cell, n, hw);
}
// distance from an absolute point to the nearest ground-level way of the cell other than `self`, measured to the outer
// edge of its corridor (≤ 0 = on it). Only the straight flanks count (no end caps), so ways joined end to end do not see
// each other. `vehOnly` restricts the test to carriageways and tracks, and leaves the 1 m median strip on the right-hand
// edge of each half of a divided road free.
function wayClearance(cell, self, x, z, vehOnly, pad) {
  const roads = cell.roads;
  let best = Infinity;
  for (let ri = 0; ri < roads.length; ri++) {
    const rd = roads[ri];
    if (rd === self || rd.tunnel || rd.elev) continue;
    const rail = rd.cls === 'rail' || rd.cls === 'transit';
    if (vehOnly && (rd.cls === 'path' || rd.cls === 'service')) continue;
    const half = rail ? 1.75 : rd.width / 2 + (vehOnly ? 0 : rd.sidewalk || 0), p = rd.pts, n = p.length >> 1;
    for (let i = 0; i < n - 1; i++) {
      const ax = p[i * 2], az = p[i * 2 + 1], ex = p[i * 2 + 2] - ax, ez = p[i * 2 + 3] - az, l2 = ex * ex + ez * ez;
      if (l2 < 1e-6) continue;
      const l = Math.sqrt(l2), t = ((x - ax) * ex + (z - az) * ez) / l2, over = t < 0 ? -t * l : t > 1 ? (t - 1) * l : 0;
      if (over > pad) continue;
      const lat = ((x - ax) * ez - (z - az) * ex) / l; // > 0 on the left of the way's direction
      const d = lat >= 0 ? lat - half : -lat - (vehOnly && rd.swSide === 1 ? half - 1 : half);
      if (d < best) best = d;
    }
  }
  return best;
}
// parapets where a bridge crosses open water: only on sides that really are the outer edge of the crossing
// (not towards the median of a divided road, a parallel carriageway or a footway carried by the same bridge)
function buildParapets(g, rd, cell, n, hw) {
  const ox = cell.ox, oz = cell.oz, edge = hw + (rd.sidewalk || 0) + 0.1, c = C.deckSide, ct = C.deck;
  for (let s = 1; s >= -1; s -= 2) {
    if (rd.swSide === 1 && s < 0) continue; // half of a divided road: its right-hand side is the median
    const e = rd.swSide === 1 || rd.cls === 'path' ? hw + (s > 0 ? (rd.sidewalk || 0) : 0) + 0.1 : edge;
    for (let i = 0; i < n - 1; i++) {
      const ax = LP[i * 2], az = LP[i * 2 + 1], dx = LP[i * 2 + 2] - ax, dz = LP[i * 2 + 3] - az, L = Math.sqrt(dx * dx + dz * dz);
      if (L < 0.5) continue;
      const nx = dz / L * s, nz = -dx / L * s, parts = Math.max(1, Math.ceil(L / 6));
      for (let q = 0; q < parts; q++) {
        const t0 = q / parts, t1 = (q + 1) / parts, tm = (t0 + t1) / 2;
        const mx = ax + dx * tm + nx * e + ox, mz = az + dz * tm + nz * e + oz;
        if (!inAnyRing(cell.water, mx, mz)) continue;
        // something else continues outside this edge (twin carriageway, side footway): the parapet belongs to its far side
        if (wayClearance(cell, rd, mx, mz, false, 0) < 0.4 || wayClearance(cell, rd, mx + nx * 3, mz + nz * 3, false, 0) < 0.4 || wayClearance(cell, rd, mx + nx * 6, mz + nz * 6, false, 0) < 0.4) continue;
        const x0 = ax + dx * t0 + nx * e, z0 = az + dz * t0 + nz * e, x1 = ax + dx * t1 + nx * e, z1 = az + dz * t1 + nz * e, tx = nx * 0.22, tz = nz * 0.22;
        // inner face (towards the road), outer face, top
        let a = g.v(x0, 0, z0, -nx, 0, -nz, c[0], c[1], c[2]), b = g.v(x1, 0, z1, -nx, 0, -nz, c[0], c[1], c[2]);
        let d = g.v(x0, 1.0, z0, -nx, 0, -nz, c[0], c[1], c[2]), f = g.v(x1, 1.0, z1, -nx, 0, -nz, c[0], c[1], c[2]);
        if (s > 0) { g.tri(a, b, f); g.tri(a, f, d); } else { g.tri(b, a, d); g.tri(b, d, f); }
        a = g.v(x0 + tx, -0.7, z0 + tz, nx, 0, nz, c[0], c[1], c[2]); b = g.v(x1 + tx, -0.7, z1 + tz, nx, 0, nz, c[0], c[1], c[2]);
        d = g.v(x0 + tx, 1.0, z0 + tz, nx, 0, nz, c[0], c[1], c[2]); f = g.v(x1 + tx, 1.0, z1 + tz, nx, 0, nz, c[0], c[1], c[2]);
        if (s > 0) { g.tri(b, a, d); g.tri(b, d, f); } else { g.tri(a, b, f); g.tri(a, f, d); }
        g.flatQuad(x0, z0, x1, z1, x1 + tx, z1 + tz, x0 + tx, z0 + tz, 1.0, ct[0], ct[1], ct[2]);
      }
    }
  }
}
function buildDeck(g, rd, n, hw, cell) {
  const ys = rd.elev, ox = cell.ox, oz = cell.oz;
  const TH = 1.1, PW = 0.28, PH = 0.95, ow = hw + PW;
  ribbon(g, n, -hw, hw, 0, C.deckRoad, ys, 0);
  ribbonDown(g, n, -ow, ow, C.deckUnder, ys, -TH);
  for (let s = -1; s <= 1; s += 2) {
    wallStrip(g, n, s * ow, 0, 0, s, C.deckSide, ys, -TH, PH);        // outer face
    wallStrip(g, n, s * hw, 0, 0, -s, C.deckSide, ys, 0, PH);          // inner parapet face
    if (s > 0) ribbon(g, n, hw, ow, 0, C.deck, ys, PH); else ribbon(g, n, -ow, -hw, 0, C.deck, ys, PH);
  }
  paint(g, n, hw - 0.4, 0.15, 6, 0, 0, C.white, null, 0, 0, ys, 0.03);
  paint(g, n, -(hw - 0.4), 0.15, 6, 0, 0, C.white, null, 0, 0, ys, 0.03);
  if (rd.width >= 6.4) paint(g, n, 0, 0.14, 6, 9, 0, C.white, null, 0, 0, ys, 0.03);
  // end faces: closes the girder where the viaduct stops (hidden inside the next piece where it continues)
  for (let e = 0; e < 2; e++) {
    const i = e ? n - 1 : 0, k = e ? n - 2 : 0, y = ys[i];
    if (y - TH < 1.5) continue;
    const dx = LP[k * 2 + 2] - LP[k * 2], dz = LP[k * 2 + 3] - LP[k * 2 + 1], L = Math.sqrt(dx * dx + dz * dz);
    if (L < 1e-3) continue;
    const f = e ? 1 : -1, ux = dx / L * f, uz = dz / L * f, lx = dz / L, lz = -dx / L, x = LP[i * 2], z = LP[i * 2 + 1], c = C.deckSide;
    const a = g.v(x - lx * ow, y - TH, z - lz * ow, ux, 0, uz, c[0], c[1], c[2]), b = g.v(x + lx * ow, y - TH, z + lz * ow, ux, 0, uz, c[0], c[1], c[2]);
    const t1 = g.v(x + lx * ow, y + PH, z + lz * ow, ux, 0, uz, c[0], c[1], c[2]), t0 = g.v(x - lx * ow, y + PH, z - lz * ow, ux, 0, uz, c[0], c[1], c[2]);
    if (e) { g.tri(a, b, t1); g.tri(a, t1, t0); } else { g.tri(b, a, t0); g.tri(b, t0, t1); }
  }
  // piers every 28 m. A pier never stands in a carriageway or on a track: it is moved along the deck, and where the
  // viaduct follows a street it becomes a portal frame (or a cantilever) with its columns beside the lanes.
  const free = (lx, lz) => wayClearance(cell, rd, lx + ox, lz + oz, true, 1.2) > 0.75;
  const ALONG = [0, 5, -5, 9, -9];
  let acc = 14 - ((Math.abs(rd.pts[0] + rd.pts[1]) % 28));
  for (let i = 0; i < n - 1; i++) {
    const ax = LP[i * 2], az = LP[i * 2 + 1], dx = LP[i * 2 + 2] - ax, dz = LP[i * 2 + 3] - az, L = Math.sqrt(dx * dx + dz * dz);
    if (L < 1e-3) continue;
    const ux = dx / L, uz = dz / L, nx = uz, nz = -ux;
    while (acc < L) {
      const y = ys[i] + (ys[i + 1] - ys[i]) * (acc / L) - TH;
      if (y > 2.2) {
        const a = 0.8, w = Math.min(2.4, hw * 0.55), cap = Math.min(hw * 0.95, w + 2.2);
        let done = false;
        for (let q = 0; q < ALONG.length && !done; q++) {
          const px = ax + ux * (acc + ALONG[q]), pz = az + uz * (acc + ALONG[q]);
          if (!free(px, pz) || !free(px + nx * w, pz + nz * w) || !free(px - nx * w, pz - nz * w)) continue;
          pier(g, px, pz, ux, uz, nx, nz, a, w, 0, y - 0.9);
          pier(g, px, pz, ux, uz, nx, nz, a + 0.15, cap, y - 0.9, y); // cap beam
          done = true;
        }
        if (!done) {
          const px = ax + ux * acc, pz = az + uz * acc;
          let l = 0, r = 0;
          for (let o = 1.5; o <= 20 && !l; o += 0.75) if (free(px + nx * o, pz + nz * o)) l = o;
          for (let o = 1.5; o <= 20 && !r; o += 0.75) if (free(px - nx * o, pz - nz * o)) r = o;
          const near = l && r ? Math.min(l, r) : l || r, reach = Math.min(hw * 0.9, 3);
          let o0 = 0, o1 = 0;
          if (near && near <= 6.5) { if (near === l) { l = near; r = 0; } else { r = near; l = 0; } }   // column in a median / beside the lane
          else if (l && r && l + r <= 30) { /* portal frame over the street */ }
          else if (near && near <= 13) { if (near === l) r = 0; else l = 0; }                           // cantilever
          else l = r = 0;
          if (l || r) {
            o0 = r ? -r - 0.7 : -reach; o1 = l ? l + 0.7 : reach;
            if (l) pier(g, px + nx * l, pz + nz * l, ux, uz, nx, nz, 0.75, 0.7, 0, y - 1.3);
            if (r) pier(g, px - nx * r, pz - nz * r, ux, uz, nx, nz, 0.75, 0.7, 0, y - 1.3);
            pier(g, px + nx * (o0 + o1) / 2, pz + nz * (o0 + o1) / 2, ux, uz, nx, nz, 0.9, (o1 - o0) / 2, y - 1.3, y); // cross beam
          }
        }
      }
      acc += 28;
    }
    acc -= L;
  }
}
function pier(g, px, pz, ux, uz, nx, nz, a, w, y0, y1) {
  const c = C.pillar, cx = [px - ux * a - nx * w, px + ux * a - nx * w, px + ux * a + nx * w, px - ux * a + nx * w], cz = [pz - uz * a - nz * w, pz + uz * a - nz * w, pz + uz * a + nz * w, pz - uz * a + nz * w];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4, ex = cx[j] - cx[i], ez = cz[j] - cz[i], l = Math.sqrt(ex * ex + ez * ez) || 1;
    let fx = ez / l, fz = -ex / l;
    const mx = (cx[i] + cx[j]) / 2 - px, mz = (cz[i] + cz[j]) / 2 - pz, out = fx * mx + fz * mz > 0;
    if (!out) { fx = -fx; fz = -fz; }
    const b0 = g.v(cx[i], y0, cz[i], fx, 0, fz, c[0], c[1], c[2]), b1 = g.v(cx[j], y0, cz[j], fx, 0, fz, c[0], c[1], c[2]);
    const t1 = g.v(cx[j], y1, cz[j], fx, 0, fz, c[0], c[1], c[2]), t0 = g.v(cx[i], y1, cz[i], fx, 0, fz, c[0], c[1], c[2]);
    if (out) { g.tri(b1, b0, t0); g.tri(b1, t0, t1); } else { g.tri(b0, b1, t1); g.tri(b0, t1, t0); }
  }
  if (y0 > 0.5) { // beams: soffit
    const u = C.deckUnder, i0 = g.v(cx[0], y0, cz[0], 0, -1, 0, u[0], u[1], u[2]), i1 = g.v(cx[1], y0, cz[1], 0, -1, 0, u[0], u[1], u[2]);
    const i2 = g.v(cx[2], y0, cz[2], 0, -1, 0, u[0], u[1], u[2]), i3 = g.v(cx[3], y0, cz[3], 0, -1, 0, u[0], u[1], u[2]);
    g.quad(i0, i1, i2, i3); g.quad(i0, i3, i2, i1);
    g.flatQuad(cx[0], cz[0], cx[1], cz[1], cx[2], cz[2], cx[3], cz[3], y1, c[0], c[1], c[2]);
  }
}

// track-side fence: a thin 1.25 m panel wall along an absolute polyline
function buildFence(g, pts, cell) {
  const n = pts.length >> 1;
  if (n < 2) return;
  prep(pts, n, cell.ox, cell.oz);
  wallStrip(g, n, 0.04, 0, FENCE_H, 1, C.fence);
  wallStrip(g, n, -0.04, 0, FENCE_H, -1, C.fence);
  ribbon(g, n, -0.04, 0.04, FENCE_H, C.fenceTop);
}
// paved plate where a street or path crosses a track at grade (the rail heads stay visible above it)
function buildCrossing(g, xr, o, cell) {
  const x = xr[o] - cell.ox, z = xr[o + 1] - cell.oz, ux = xr[o + 2], uz = xr[o + 3], hw = xr[o + 4], hl = xr[o + 5], path = xr[o + 6] === 1;
  const nx = uz, nz = -ux, c = path ? C.path : C.crossing, y = Y_RAIL - 0.012;
  g.flatQuad(x - ux * hl - nx * hw, z - uz * hl - nz * hw, x + ux * hl - nx * hw, z + uz * hl - nz * hw, x + ux * hl + nx * hw, z + uz * hl + nz * hw, x - ux * hl + nx * hw, z - uz * hl + nz * hw, y, c[0], c[1], c[2]);
  if (path) return;
  const w = C.white;
  for (let s = -1; s <= 1; s += 2) { // edge lines of the crossing
    const ex = x + nx * (hw - 0.25) * s, ez = z + nz * (hw - 0.25) * s, wx = nx * 0.09, wz = nz * 0.09;
    g.flatQuad(ex - ux * hl - wx, ez - uz * hl - wz, ex + ux * hl - wx, ez + uz * hl - wz, ex + ux * hl + wx, ez + uz * hl + wz, ex - ux * hl + wx, ez - uz * hl + wz, y + 0.004, w[0], w[1], w[2]);
  }
}

function buildWalk(g, wk, cell) {
  const n = wk.pts.length >> 1;
  if (n < 2) return;
  prep(wk.pts, n, cell.ox, cell.oz);
  const s = wk.side, hw = wk.hw, sw = wk.sw, K = 0.2;
  if (s > 0) { ribbon(g, n, hw, hw + K, Y_SW, C.kerb); ribbon(g, n, hw + K, hw + sw, Y_SW, C.sidewalk); }
  else { ribbon(g, n, -hw - K, -hw, Y_SW, C.kerb); ribbon(g, n, -hw - sw, -hw - K, Y_SW, C.sidewalk); }
  wallStrip(g, n, s * hw, 0, Y_SW, -s, C.kerbFace);
  wallStrip(g, n, s * (hw + sw), 0, Y_SW, s, C.kerbFace);
}
function buildPatch(g, pt, o, cell) {
  const ox = cell.ox, oz = cell.oz, c = C.sidewalk, base = g.nv;
  for (let i = 0; i < 6; i++) g.v(pt[o + i * 2] - ox, Y_SW, pt[o + i * 2 + 1] - oz, 0, 1, 0, c[0], c[1], c[2]);
  for (let i = 1; i < 5; i++) {
    const ax = pt[o], az = pt[o + 1], bx = pt[o + i * 2], bz = pt[o + i * 2 + 1], cx = pt[o + i * 2 + 2], cz = pt[o + i * 2 + 3];
    const s = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (Math.abs(s) < 1e-4) continue;
    if (s < 0) g.tri(base, base + i, base + i + 1); else g.tri(base, base + i + 1, base + i);
  }
  // kerb faces along the two carriageway edges (K_B → corner, corner → K_A), double-wound so either side shows
  const kf = C.kerbFace;
  for (let e = 0; e < 2; e++) {
    const a = e === 0 ? 5 : 0, b = e === 0 ? 0 : 1;
    const ax = pt[o + a * 2] - ox, az = pt[o + a * 2 + 1] - oz, bx = pt[o + b * 2] - ox, bz = pt[o + b * 2 + 1] - oz;
    const dx = bx - ax, dz = bz - az, l = Math.sqrt(dx * dx + dz * dz);
    if (l < 0.05) continue;
    // face towards the carriageway = away from the patch interior (outer corner point 3)
    let nx = dz / l, nz = -dx / l;
    const tx = pt[o + 6] - ox - ax, tz = pt[o + 7] - oz - az;
    const flip = nx * tx + nz * tz > 0;
    if (flip) { nx = -nx; nz = -nz; }
    const b0 = g.v(ax, 0, az, nx, 0, nz, kf[0], kf[1], kf[2]), b1 = g.v(bx, 0, bz, nx, 0, nz, kf[0], kf[1], kf[2]);
    const t1 = g.v(bx, Y_SW, bz, nx, 0, nz, kf[0], kf[1], kf[2]), t0 = g.v(ax, Y_SW, az, nx, 0, nz, kf[0], kf[1], kf[2]);
    if (!flip) { g.tri(b1, b0, t0); g.tri(b1, t0, t1); } else { g.tri(b0, b1, t1); g.tri(b0, t1, t0); }
  }
}

// ---------------------------------------------------------------------------------------------
// Cell build (generator: yields between work chunks so the caller can spread it over frames)
// ---------------------------------------------------------------------------------------------
function onCellEdge(cell, ax, az, bx, bz) {
  const e = 1e-6;
  return (Math.abs(ax - bx) < e && (Math.abs(ax - cell.x0) < e || Math.abs(ax - cell.x1) < e)) || (Math.abs(az - bz) < e && (Math.abs(az - cell.z0) < e || Math.abs(az - cell.z1) < e));
}

/** Generator that fills cell.group with meshes. cell.tileRect = world rect of the parent tile. */
export function* buildCellMeshes(cell) {
  const ox = cell.ox, oz = cell.oz, group = cell.group, stencil = M.stencil;
  const meshes = [];
  const add = (geo, mat, opt) => {
    if (!geo) return null;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.matrixAutoUpdate = false;
    if (opt.y) mesh.position.y = opt.y;
    mesh.updateMatrix();
    mesh.receiveShadow = !!opt.receive; mesh.castShadow = !!opt.cast;
    if (opt.order !== undefined) mesh.renderOrder = opt.order;
    mesh.name = opt.name;
    group.add(mesh); meshes.push(mesh);
    return mesh;
  };

  // ---- ground
  const gg = new GB(false, 256);
  {
    const c = C.ground;
    gg.flatQuad(cell.x0 - ox, cell.z0 - oz, cell.x1 - ox, cell.z0 - oz, cell.x1 - ox, cell.z1 - oz, cell.x0 - ox, cell.z1 - oz, 0, c[0], c[1], c[2]);
    for (let i = 0; i < cell.landuse.length; i++) { const lu = cell.landuse[i]; fillPoly(gg, lu.ring, null, ox, oz, 0.004, LU_COL[lu.kind] || C.ground, false); }
    for (let i = 0; i < cell.green.length; i++) { const gr = cell.green[i]; fillPoly(gg, gr.ring, null, ox, oz, gr.kind === 'wood' ? 0.012 : 0.008, GREEN_COL[gr.tone] || C.grass, false); }
  }
  yield;

  // ---- water (+ banks into the flat mesh)
  const gf = new GB(false, 4096);
  if (cell.water.length) {
    const gw = new GB(false, 512);
    for (let i = 0; i < cell.water.length; i++) fillPoly(gw, cell.water[i], null, ox, oz, 0, C.ground, false);
    const wgeo = gw.geometry();
    if (wgeo) {
      wgeo.deleteAttribute('color');
      if (stencil) {
        add(wgeo, M.mask, { order: -30, name: 'waterMask' });
        if (cell.waterHoles.length) {
          const gh = new GB(false, 256);
          for (let i = 0; i < cell.waterHoles.length; i++) fillPoly(gh, cell.waterHoles[i], null, ox, oz, 0, C.ground, false);
          const hgeo = gh.geometry();
          if (hgeo) { hgeo.deleteAttribute('color'); add(hgeo, M.maskHole, { order: -29, name: 'waterIslandMask' }); }
        }
        const surf = add(wgeo, M.water, { y: -0.55, receive: true, name: 'water' });
        surf.userData.sharedGeometry = true;
        const bank = C.bank;
        const banks = (ring, sign) => {
          const n = ring.length >> 1;
          for (let i = 0, j = n - 1; i < n; j = i++) {
            const ax = ring[j * 2], az = ring[j * 2 + 1], bx = ring[i * 2], bz = ring[i * 2 + 1];
            if (onCellEdge(cell, ax, az, bx, bz)) continue;
            const dx = bx - ax, dz = bz - az, l = Math.sqrt(dx * dx + dz * dz);
            if (l < 0.05) continue;
            const nx = -dz / l * sign, nz = dx / l * sign; // towards the water
            const b0 = gf.v(ax - ox, -0.6, az - oz, nx, 0, nz, bank[0], bank[1], bank[2]), b1 = gf.v(bx - ox, -0.6, bz - oz, nx, 0, nz, bank[0], bank[1], bank[2]);
            const t1 = gf.v(bx - ox, 0, bz - oz, nx, 0, nz, bank[0], bank[1], bank[2]), t0 = gf.v(ax - ox, 0, az - oz, nx, 0, nz, bank[0], bank[1], bank[2]);
            if (sign > 0) { gf.tri(b0, b1, t1); gf.tri(b0, t1, t0); } else { gf.tri(b1, b0, t0); gf.tri(b1, t0, t1); }
          }
        };
        for (let i = 0; i < cell.water.length; i++) banks(cell.water[i], 1);
        for (let i = 0; i < cell.waterHoles.length; i++) banks(cell.waterHoles[i], 1);
      } else {
        // no stencil buffer: draw the water as a thin sheet over the ground, islands painted back on top
        add(wgeo, M.water, { y: 0.014, receive: true, name: 'water' });
        for (let i = 0; i < cell.waterHoles.length; i++) fillPoly(gf, cell.waterHoles[i], null, ox, oz, 0.016, C.ground, false);
      }
    }
  }
  add(gg.geometry(), M.ground, { receive: true, order: -20, name: 'ground' });
  yield;

  // ---- paved areas, roads, rails
  for (let i = 0; i < cell.areas.length; i++) {
    const ar = cell.areas[i];
    fillPoly(gf, ar.ring, null, ox, oz, Y_AREA + (ar.kind === 'platform' ? 0.14 : 0), ar.kind === 'platform' ? C.platform : ar.kind === 'bridge' ? C.bridgeArea : ar.kind === 'pier' ? C.pier : C.pedestrian, false);
  }
  const ge = new GB(false, 512);
  let t = 0;
  for (let i = 0; i < cell.roads.length; i++) {
    buildRoad(gf, ge, cell.roads[i], cell);
    if ((++t & 31) === 0) yield;
  }
  yield;
  for (let i = 0; i < cell.walks.length; i++) { buildWalk(gf, cell.walks[i], cell); if ((++t & 63) === 0) yield; }
  for (let i = 0; i < cell.patches.length; i += 12) buildPatch(gf, cell.patches, i, cell);
  if (cell.railCrossings) for (let i = 0; i + 6 < cell.railCrossings.length; i += 7) buildCrossing(gf, cell.railCrossings, i, cell);
  if (cell.fences) for (let i = 0; i < cell.fences.length; i++) buildFence(gf, cell.fences[i], cell);
  {
    const st = cell.stopLines, c = C.white;
    for (let i = 0; i < st.length; i += 4) {
      const ax = st[i] - ox, az = st[i + 1] - oz, bx = st[i + 2] - ox, bz = st[i + 3] - oz, dx = bx - ax, dz = bz - az, l = Math.sqrt(dx * dx + dz * dz) || 1;
      const px = -dz / l * 0.22, pz = dx / l * 0.22;
      gf.flatQuad(ax - px, az - pz, bx - px, bz - pz, bx + px, bz + pz, ax + px, az + pz, Y_MARK, c[0], c[1], c[2]);
    }
  }
  add(gf.geometry(), M.flat, { receive: true, name: 'roads' });
  add(ge.geometry(), M.elevated, { receive: true, cast: true, name: 'elevated' });
  yield;

  // ---- buildings
  const gb = new GB(true, 8192), tb = cell.tileRect, urban = isUrbanCore(cell);
  for (let i = 0; i < cell.buildings.length; i++) {
    buildBuilding(gb, cell.buildings[i], ox, oz, tb, urban);
    if ((i & 15) === 15) yield;
  }
  add(gb.geometry(), M.building, { receive: true, cast: true, name: 'buildings' });
  cell.meshes = meshes;
}

/** Dispose every geometry created by buildCellMeshes for this cell (materials/textures are shared). */
export function disposeCellMeshes(cell) {
  const meshes = cell.meshes;
  if (!meshes) return;
  for (let i = 0; i < meshes.length; i++) {
    const m = meshes[i];
    if (m.parent) m.parent.remove(m);
    m.geometry.dispose();
  }
  cell.meshes = null;
}
