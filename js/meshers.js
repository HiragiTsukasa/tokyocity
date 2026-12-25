// Cell geometry builders: turns one cell of decoded map data into a handful of merged meshes.
//   ground (the cell's height surface + land-use surfaces, green areas)   1 draw call
//   roads / markings / sidewalks / rails / paving                         1 draw call
//   buildings (walls + roofs)                                             1 draw call
//   water surface                                                         0–1 draw call
//   bank walls and slopes, railings, bridges, elevated expressway decks   0–1 draw call
// Surfaces are textured from two procedural layer stacks (js/textures.js): every ground vertex carries a surface code
// (`mt`) and every building vertex a facade code; the vertex colour is a tint on top of the texture.
// Relief: cell.lat (js/lattice.js) is the ground. Every flat layer is built as on a level plain and then laid on that
// surface by js/drape.js; buildings and viaducts are rigid and stand on it.
// All vertex data is local to the cell centre in x / z (cell.group sits at the centre, at y = 0) and absolute in y.
//
// Openings. Water lies below the ground, so the ground is open above it; it is open along railway tracks, too, wherever it
// does not fit them. cell.opening (js/water.js: fill) and cell.beds.cut (js/beds.js) list the outlines; js/opening.js makes
// a mask of them (groundCut), and the ground and all flat layers on it are drawn with a material that leaves out what lies
// inside (patchCut). Bank walls, track beds and their slopes go into the 'elevated' mesh, in absolute heights. Any other
// opening of the ground (stairs, an underpass) works the same way: outlines into the mask, walls and floor into that mesh.
import * as THREE from '../lib/three.module.min.js';
import { CONFIG } from './config.js?v=5';
import { drape, emitGround, makeCover, footLine, layerRank } from './drape.js?v=5';
import { maskSteps, openBlocks, CUT_SIZE, CUT_RANGE } from './opening.js?v=5';
import { due } from './step.js?v=5';
import { FACE, TAPER, deckAt, STILL, SEA, POOL } from './water.js?v=5';
import { isTrack, SLAB } from './tracks.js?v=5';
import { BED, GRASS, PORTAL, outsideBeds } from './beds.js?v=5';
import { GROUND, GROUND_PERIOD, TRACK_ACROSS, BAND, TACTILE_PERIOD, STYLE, STYLE_DIM, STYLE_FX, FACADE, PLAIN_PERIOD, ROOF_FLAT_PERIOD, ROOF_TILE_PERIOD, buildGroundTextures, buildFacadeTextures, buildRipples } from './textures.js?v=5';

// The world is at true scale (CONFIG.WORLD_SCALE = 1), so these factors are 1. They are kept so that the heuristics
// below, which reason about real buildings and real lane widths, stay right if the layout is ever compressed.
const AREAL = 1 / (CONFIG.WORLD_SCALE * CONFIG.WORLD_SCALE), HREAL = 1 / CONFIG.HEIGHT_SCALE, WF = CONFIG.WIDTH_SCALE;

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
  // withFuv: building buffer (facade uv + code per vertex); otherwise a ground buffer (surface code + along-way uv)
  constructor(withFuv, cap = 2048) {
    this.cap = cap; this.nv = 0; this.ni = 0; this.icap = cap * 2;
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
  geometry() {
    if (!this.ni) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p.slice(0, this.nv * 3), 3));
    g.setAttribute('normal', new THREE.BufferAttribute(this.n.slice(0, this.nv * 3), 3, true));
    g.setAttribute('color', new THREE.BufferAttribute(this.c.slice(0, this.nv * 3), 3, true));
    if (this.f) g.setAttribute('fuv', new THREE.BufferAttribute(this.f.slice(0, this.nv * 3), 3));
    if (this.m && TEXTURED) {
      g.setAttribute('mt', new THREE.BufferAttribute(this.m.slice(0, this.nv), 1));
      g.setAttribute('tuv', new THREE.BufferAttribute(this.t.slice(0, this.nv * 2), 2));
    }
    if (this.r) {
      let any = false;
      for (let k = 0; k < this.nv; k++) if (this.r[k]) { any = true; break; }
      if (any) g.setAttribute('lr', new THREE.BufferAttribute(this.r.slice(0, this.nv), 1));
    }
    g.setIndex(new THREE.BufferAttribute(this.nv < 65536 ? new Uint16Array(this.i.subarray(0, this.ni)) : this.i.slice(0, this.ni), 1));
    g.computeBoundingSphere();
    this.p = this.n = this.c = this.f = this.i = this.m = this.t = this.r = null;
    return g;
  }
}

// ---------------------------------------------------------------------------------------------
// Surfaces and colours. Colours are linear-space bytes for normalised Uint8 vertex colours.
// A ground surface is an [r, g, b] tint with two extra fields: .mt = surface code for the shader, .av = layer average
// (only without textures). The tint is wanted colour ÷ texture average, so the textured result averages to the wanted
// colour; codes < 32 are world-anchored layers, 64 + layer are laid along the way, 40 = pavers with a tactile strip,
// 41 = the ground the map says nothing about: paved where it is level, grass where it is steep.
// ---------------------------------------------------------------------------------------------
const _c = new THREE.Color();
function col(hex) { _c.set(hex); return [Math.round(_c.r * 255), Math.round(_c.g * 255), Math.round(_c.b * 255)]; }
let TEXTURED = false;
const ALIGNED = 64, MT_TACTILE = 40, MT_BASE = 41;
const C = {};
let LU_COL = [], GREEN_COL = {}, RAIL_COL = [];
function setupSurfaces(avg, bandAvg) {
  const S = (mt, hex, av) => {
    _c.set(hex);
    const c = [Math.min(255, Math.round(_c.r / av[0] * 255)), Math.min(255, Math.round(_c.g / av[1] * 255)), Math.min(255, Math.round(_c.b / av[2] * 255))];
    c.mt = mt; c.av = TEXTURED ? null : av;
    return c;
  };
  const W = (layer, hex) => S(layer, hex, avg[layer]);                       // world-anchored
  const A = (layer, hex) => S(ALIGNED + layer, hex, avg[layer]);             // laid along the way
  const B = (band, hex) => S(ALIGNED + GROUND.STRIP, hex, bandAvg[band]);    // band of the strip layer
  const G = GROUND;
  Object.assign(C, {
    ground: W(G.CONCRETE, 0xb0aca2), base: S(MT_BASE, 0xb0aca2, avg[G.CONCRETE]), meadow: W(G.GRASS, 0x8fac68), lawn: W(G.GRASS, 0x8db764),
    asphalt: W(G.ASPHALT, 0x54565a), asphaltMinor: W(G.ASPHALT, 0x5d5f62), service: W(G.ASPHALT, 0x696a6c), cycle: W(G.ASPHALT, 0x74685f),
    white: W(G.PAINT, 0xe9e9e4), yellow: W(G.PAINT, 0xe3b72a),
    path: W(G.PAVER, 0xb9b4a9), pathSoil: W(G.SOIL, 0xb9a98b), pathGravel: W(G.SOIL, 0xc2b79f), pedestrian: W(G.STONE, 0xcbc4b5),
    steps: B(BAND.STEPS, 0xa9a297), pier: B(BAND.PLANKS, 0x9c8669), track: W(G.SOIL, 0xa89a80),
    sidewalk: A(G.PAVER, 0xbdbab3), sidewalkT: S(MT_TACTILE, 0xbdbab3, avg[G.PAVER]), patch: W(G.PAVER, 0xbdbab3),
    kerb: B(BAND.KERB, 0xd0cec8), kerbFace: W(G.CONCRETE, 0x9c9a94), portal: W(G.CONCRETE, 0x17181a),
    ballast: A(G.TRACK, 0x7f766b), rail: W(G.PAINT, 0x3c3e42), railTop: W(G.PAINT, 0x9a9da2),
    fence: W(G.CONCRETE, 0x8e9a94), fenceTop: W(G.CONCRETE, 0xa7b1ab), crossing: W(G.ASPHALT, 0x5a5c5f), crossingPath: W(G.PAVER, 0xb9b4a9),
    platform: W(G.CONCRETE, 0xb4b3ae), bridgeArea: W(G.CONCRETE, 0x8f9194), pierArea: W(G.CONCRETE, 0x9c8669), bank: W(G.CONCRETE, 0x8b8c8a),
    deck: W(G.CONCRETE, 0x9a9c9e), deckSide: W(G.CONCRETE, 0x8a8c8f), deckUnder: W(G.CONCRETE, 0x6f7174), pillar: W(G.CONCRETE, 0x9d9e9f), deckRoad: W(G.ASPHALT, 0x4c4e52),
    park: W(G.GRASS, 0x86b765), wood: W(G.GRASS, 0x4b603a), grass: W(G.GRASS, 0x97c070), farm: W(G.SOIL, 0xa9a56f), sand: W(G.SOIL, 0xd8cb9f),
    revet: A(G.REVET, 0x9a988f), masonry: A(G.MASONRY, 0x8d877a), poolWall: W(G.PAVER, 0xcfe0e4), coping: W(G.CONCRETE, 0xb7b5ac),
    bankEarth: W(G.SOIL, 0x857d5c), bankGravel: W(G.SOIL, 0xada591), bankSand: W(G.SOIL, 0xd2c39a),
    luRail: W(G.SOIL, 0x8a8277), luSchool: W(G.SOIL, 0xd0c29c), luCemetery: W(G.STONE, 0xa3ab99), luPitch: W(G.GRASS, 0x7cb262), luPlay: W(G.SOIL, 0xcfc39d),
    luCommercial: W(G.CONCRETE, 0xb9b4ab), luIndustrial: W(G.CONCRETE, 0xa9aaab), luHospital: W(G.CONCRETE, 0xbab6ad), luParking: W(G.ASPHALT, 0x7f8183), luDam: W(G.CONCRETE, 0x9a988f),
  });
  LU_COL = [null, C.luRail, C.luSchool, C.luCemetery, C.luPitch, C.luPlay, C.luCommercial, C.luIndustrial, C.luHospital, C.luParking, C.luDam];
  GREEN_COL = { park: C.park, wood: C.wood, grass: C.grass, farm: C.farm, sand: C.sand };
  RAIL_COL = [0x9fa8a4, 0xd9dbd6, 0x7e9186, 0x6d5c4b, 0x8c9498, 0xb9bdb6, 0x5e6f69].map((h) => W(G.CONCRETE, h));
}
const ROOF_BOTTOM = col(0x8a8c8f);

// wall tints per family (the facade textures are near-white where the wall takes the building's colour)
const TINT_HOUSE = [0xf1ece1, 0xe6dccb, 0xd9cdb8, 0xf5f3ee, 0xcfc8bd, 0xbfae98, 0xdfe3e2, 0xc9b9a6, 0xe9e1d1, 0xb8b2aa, 0xa58f7c, 0xd8d2c6, 0x8d8a86, 0x6b6660].map(col);
const TINT_MANSION = [0xeeeae2, 0xe0d8cc, 0xd3c2ad, 0xf2f0ec, 0xc8b8a4, 0xbfc5c7, 0xb49a84, 0xdcd6ca, 0xa9a39b].map(col);
const TINT_OFFICE = [0xe6e4df, 0xd0cfcb, 0xbdbbb6, 0xcfc4b2, 0xa9aaab, 0xf0eee9, 0x9a958d, 0xb7a892, 0x8f9498, 0x6f7377].map(col);
const TINT_GLASS = [0xe4eef5, 0xc9dceb, 0xf3f6f7, 0xbfd3de, 0xd6e6e0, 0xb4c6dc, 0xe9e4d8].map(col);
const TINT_TILE = [0xb98f73, 0xa9785f, 0xc9b79f, 0x8e6f5c, 0xd6cbbb, 0x9f958a, 0xbda58d, 0x7d5446, 0xa4683f].map(col);
const TINT_CONCRETE = [0xc9c7c1, 0xb9b8b3, 0xd6d3cb, 0xa9a8a4, 0xcfc8b8, 0xdedcd6].map(col);
const TINT_METAL = [0xd9dcdd, 0xbfc7c9, 0xa9b9c4, 0xc8c2b4, 0x9aa7a0, 0xe6e4dd, 0x8d9aa8].map(col);
const ROOF_FLAT = [0x9b9c98, 0x8c8e8b, 0xa8a8a2, 0x7f9484, 0xb3b1aa, 0x7e8286, 0x6f8f7c, 0xa39f94].map(col);
const ROOF_TILE = [0x4d525a, 0x5f4b41, 0x435769, 0x6c7074, 0x7b4c3e, 0x3f4347, 0x58604f, 0x2f3338].map(col);
const STYLE_TINTS = [TINT_HOUSE, TINT_HOUSE, TINT_MANSION, TINT_OFFICE, TINT_GLASS, TINT_OFFICE, TINT_OFFICE, TINT_TILE, TINT_CONCRETE, TINT_METAL, TINT_MANSION, TINT_OFFICE];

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

function arrayTexture(tx, renderer) {
  const t = new THREE.DataArrayTexture(tx.data, tx.size, tx.size, tx.layers);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true;
  let aniso = 1;
  try { aniso = renderer.capabilities.getMaxAnisotropy(); } catch (e) { /* keep 1 */ }
  t.anisotropy = Math.max(1, Math.min(4, aniso));
  t.needsUpdate = true;
  return t;
}

// The ground layers lie a few millimetres apart (fills 4 / 8 / 12 mm, water 14, paved areas 16, roads 24 … 36, paint
// 40 … 62). Close by that is plenty, but on a slope that faces the camera a few hundred metres away the depth buffer
// cannot tell them apart any more (one step of a 24-bit buffer is 4 mm at about 140 m with the near plane at 0.3 m), and
// they would flicker through each other. So every vertex of a draped layer carries the rank of its layer (attribute lr,
// from its height above the surface: drape() in js/drape.js), and the vertex shader moves it towards the camera by two
// depth-buffer steps per rank — a constant amount in the depth buffer, whatever the distance; on the screen nothing moves.
const LAYER_BIAS = '#include <project_vertex>\n        gl_Position.z -= lr * 2.4e-7 * gl_Position.w;';
function patchLayers(mat, key) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float lr;').replace('#include <project_vertex>', LAYER_BIAS);
  };
  mat.customProgramCacheKey = () => key;
}

// Ground family (ground, roads, elevated decks): surface layer picked per vertex, uv in metres anchored to the world
// (cell origin folded to 64 m so neighbouring cells line up) or laid along the way; vertical faces are mapped along
// their own direction; a low-frequency map breaks up the repetition.
function patchGround(mat, tex) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.twGround = { value: tex };
    sh.uniforms.twScale = { value: GROUND_PERIOD.map((p) => 1 / p) };
    // (steep ground: the grass layer in its own colour instead of the tinted concrete)
    sh.uniforms.twSteep = { value: new THREE.Vector3(...[0, 1, 2].map((i) => C.lawn[i] / Math.max(1, C.base[i]))) };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float mt;
        attribute vec2 tuv;
        attribute float lr;
        uniform float twScale[${GROUND.COUNT}];
        varying vec2 vTuv;
        varying vec2 vTwp;
        varying float vMt;
        varying float vNy;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vNy = normal.y;
        vec2 twp = position.xz + mod(vec2(modelMatrix[3].x, modelMatrix[3].z), 64.0);
        vMt = mt;
        vTwp = twp * 0.015625;
        if (mt > 31.5 && abs(mt - ${MT_BASE}.0) > 0.5) vTuv = tuv * 0.00390625;
        // (the ground itself and what lies on it have normals that turn from corner to corner: no wall, however steep)
        else vTuv = (abs(normal.y) < (abs(mt - ${MT_BASE}.0) < 0.5 || lr > 0.5 ? 0.05 : 0.5) ? vec2(dot(twp, vec2(-normal.z, normal.x)), position.y) : twp) * twScale[mt > 31.5 ? ${GROUND.CONCRETE} : int(mt + 0.5)];`)
      .replace('#include <project_vertex>', LAYER_BIAS);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform highp sampler2DArray twGround;
        varying vec2 vTuv;
        varying vec2 vTwp;
        varying float vMt;
        varying float vNy;
        uniform vec3 twSteep;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          float tm = floor(vMt + 0.5);
          bool tb = abs(tm - ${MT_BASE}.0) < 0.5;
          float tl = tm < 31.5 ? tm : (tb ? ${GROUND.CONCRETE}.0 : (tm < 63.5 ? ${GROUND.PAVER}.0 : tm - ${ALIGNED}.0));
          vec2 tdx = dFdx(vTuv), tdy = dFdy(vTuv);
          // the strip layer holds four bands: keep its mip level low enough that they do not bleed into each other
          float tlim = abs(tl - ${GROUND.STRIP}.0) < 0.5 ? 0.012 : 1000.0;
          vec4 tx = textureGrad(twGround, vec3(vTuv, tl), clamp(tdx, -tlim, tlim), clamp(tdy, -tlim, tlim));
          if (tb) {                                 // (21° … 27°)
            float ts = 1.0 - smoothstep(0.891, 0.934, vNy);
            if (ts > 0.0) tx.rgb = mix(tx.rgb, textureGrad(twGround, vec3(vTuv, ${GROUND.GRASS}.0), tdx, tdy).rgb * twSteep, ts);
          }
          if (tm > 39.5 && tm < 40.5) {
            // tactile paving strip (30 cm) along the pavement; vTuv.y = distance from the strip centre in paver repeats
            float td = vTuv.y * ${GROUND_PERIOD[GROUND.PAVER].toFixed(2)};
            float ta = max(fwidth(td), 0.0005);
            float tk = clamp((0.15 - abs(td)) / ta + 0.5, 0.0, 1.0) * min(1.0, 0.3 / ta);
            float tf = ${(GROUND_PERIOD[GROUND.PAVER] / TACTILE_PERIOD).toFixed(5)};
            vec2 tu = vec2(vTuv.x * tf, ${(BAND.TACTILE * 0.25 + 0.125).toFixed(3)} + clamp(td, -0.15, 0.15) * 0.78);
            vec4 tt = textureGrad(twGround, vec3(tu, ${GROUND.STRIP}.0), clamp(tdx * tf, -0.012, 0.012), clamp(tdy * tf, -0.012, 0.012));
            tx.rgb = mix(tx.rgb, tt.rgb, tk);
          }
          #ifndef TW_LOW
            tx.rgb *= 0.83 + 0.34 * texture(twGround, vec3(vTwp, 0.0)).a;
          #endif
          diffuseColor.rgb *= tx.rgb;
        }`);
  };
  mat.customProgramCacheKey = () => 'tw-ground';
}

// Buildings: fuv = (u, v, code). code ≥ 0: facade style, u in bays, v in storeys (storey 0 = ground-floor layer);
// code −1 / −2 / −3: plain wall / flat roof / tiled roof with uv in repeats. Texture alpha: 0 wall (tinted), 0.5 fixed
// detail, 1 glass. Glass gets per-pane variation, blinds / curtains and a cheap sky reflection (not on low quality).
function patchBuilding(mat, tex) {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.twFacade = { value: tex };
    sh.uniforms.twFx = { value: STYLE_FX.map((f) => new THREE.Vector4(f[0], f[1], f[2], f[3])) };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 fuv;\nvarying vec3 vFuv;\nvarying float vTwy;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFuv = fuv;\nvTwy = fuv.z > -0.5 ? fuv.y * 3.2 : 0.0;\nif (normal.y < -0.9) vColor *= 2.6;');   // height above the building's own floor (m); undersides get the light that the sunlit ground throws up, or a roof one walks under is a black plate
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform highp sampler2DArray twFacade;
        uniform vec4 twFx[${STYLE.COUNT}];
        varying vec3 vFuv;
        varying float vTwy;
        float twGlass = 0.0;
        float twPane = 0.5;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        {
          float code = floor(vFuv.z + 0.5);
          vec2 uv = vFuv.xy;
          float isSt = step(-0.5, code);
          float st = max(code, 0.0);
          float layer = mix(${FACADE.PLAIN - 1}.0 - code, st * 2.0 + step(uv.y, 0.9999), isSt);
          vec2 guv = vec2(uv.x, -uv.y);
          vec4 ft = textureGrad(twFacade, vec3(uv.x, 1.0 - fract(uv.y), layer), dFdx(guv), dFdy(guv));
          vec4 fx = twFx[int(st)];
          float gk = clamp(ft.a * 2.0 - 1.0, 0.0, 1.0) * isSt;
          vec3 tint = diffuseColor.rgb;
          vec3 wall = ft.rgb * mix(vec3(1.0), tint, clamp(1.0 - ft.a * 2.0, 0.0, 1.0));
          vec3 gl = ft.rgb * mix(vec3(1.0), tint, fx.w);
          #ifndef TW_LOW
            vec2 cell = floor(vec2(uv.x * fx.x, uv.y));
            float fh = fract(sin(dot(cell + st * 7.31, vec2(12.9898, 78.233))) * 43758.5453);
            float fh2 = fract(fh * 91.37);
            gl *= 0.88 + 0.24 * fh;
            float lvl = fx.z > 0.5 ? 0.0 : 0.3 + 0.55 * fract(fh2 * 13.7);
            float bl = step(fh2, fx.y) * step(lvl, fract(uv.y)) * step(1.0, uv.y);
            gl = mix(gl, vec3(0.62, 0.60, 0.54) * (0.8 + 0.35 * fh), bl * 0.85);
            twGlass = gk * (1.0 - 0.6 * bl);
            twPane = fh;
          #else
            gl = mix(gl, vec3(0.34, 0.5, 0.68), 0.38);
          #endif
          diffuseColor.rgb = mix(wall, gl, gk);
        }`)
      .replace('#include <opaque_fragment>', `
        #ifndef TW_LOW
        {
          vec3 twV = normalize(vViewPosition);
          vec3 twR = inverseTransformDirection(reflect(-twV, normal), viewMatrix);
          float twF = pow(1.0 - clamp(dot(twV, normal), 0.0, 1.0), 4.0);
          float twUp = twR.y + (twPane - 0.5) * 0.10;
          vec3 twSky = mix(vec3(0.60, 0.74, 0.86), vec3(0.17, 0.42, 0.80), clamp(twUp * 1.3, 0.0, 1.0));
          vec3 twEnv = mix(vec3(0.17, 0.18, 0.20), twSky, smoothstep(-0.03, 0.3, twUp + vTwy * 0.006));
          outgoingLight = mix(outgoingLight, twEnv * (0.93 + 0.14 * twPane), twGlass * (0.26 + 0.56 * twF));
        }
        #endif
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'tw-building';
}
// WebGL1 (no array textures): flat tinted walls with a simple window grid
function patchBuildingBasic(mat) {
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 fuv;\nvarying vec3 vFuv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvFuv = fuv;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFuv;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (vFuv.z > -0.5) {
          vec2 ff = fract(vFuv.xy);
          float w = step(0.18, ff.x) * step(ff.x, 0.82) * step(0.3, ff.y) * step(ff.y, 0.76);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.10, 0.15, 0.20), w);
        }`);
  };
  mat.customProgramCacheKey = () => 'tw-building-basic';
}

// Water: murky green to blue by kind (vertex colours), a sky reflection that grows towards the horizon and, below the angle
// at which the opposite bank stands (attribute lr: 50 × its tangent), the dark image of that bank instead of the sky.
function patchWater(mat) {
  const R = buildRipples(), tex = new THREE.DataTexture(R.data, R.size, R.size);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.needsUpdate = true;
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = waterTime; sh.uniforms.uRip = { value: tex };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float lr;\nvarying vec2 vWp;\nvarying float vHz;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = position.xz + mod(vec2(modelMatrix[3].x, modelMatrix[3].z), 64.0);\nvHz = lr * 0.02;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform sampler2D uRip;\nvarying vec2 vWp;\nvarying float vHz;')
      .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        vec2 rp = vWp * 0.015625;
        vec2 rip = texture2D(uRip, rp * 9.0 + uTime * vec2(0.019, 0.012)).xy + texture2D(uRip, vec2(rp.x * 7.0 + rp.y * 16.0, rp.y * 7.0 - rp.x * 16.0) - uTime * vec2(0.031, -0.017)).xy - 1.0039;
        normal = normalize(normal + (viewMatrix * vec4(rip.x, 0.0, rip.y, 0.0)).xyz * 0.11);`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        diffuseColor.rgb *= 0.93 + 0.28 * (texture2D(uRip, vWp * 0.03125 + uTime * 0.002).x - 0.5);`)
      .replace('#include <opaque_fragment>', `
        {
          vec3 wv = normalize(vViewPosition);
          vec3 wr = inverseTransformDirection(reflect(-wv, normal), viewMatrix);
          float wf = 0.03 + 0.9 * pow(1.0 - clamp(dot(wv, normal), 0.0, 1.0), 4.0);
          float wu = max(wr.y, 0.0), wt = wu / max(length(wr.xz), 0.001);
          vec3 ws = mix(mix(vec3(0.60, 0.73, 0.83), vec3(0.16, 0.43, 0.82), smoothstep(0.0, 0.4, wu)), vec3(0.03, 0.19, 0.62), smoothstep(0.4, 1.0, wu));
          vec3 wb = vec3(0.085, 0.095, 0.075);
          outgoingLight = mix(outgoingLight, mix(wb, ws, smoothstep(vHz * 0.75, vHz * 1.25 + 0.015, wt)), wf);
        }
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'tw-water';
}
// The ground of a cell that is open somewhere: the same material with the cell's mask (js/opening.js). What lies inside an
// opening is left out; on an antialiased screen its edge is as smooth as any other (the share of the pixel that belongs to
// the ground decides how many of its samples are drawn).
function patchCut(mat, soft) {
  const cut = mat.cut = { tex: { value: null }, map: { value: new THREE.Vector4() } }, base = mat.onBeforeCompile, key = mat.customProgramCacheKey() + '-cut';
  mat.onBeforeCompile = (sh, r) => {
    base(sh, r);
    sh.uniforms.twCut = cut.tex; sh.uniforms.twCutMap = cut.map;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform vec4 twCutMap;\nvarying vec2 vCut;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCut = position.xz * twCutMap.xy + twCutMap.zw;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D twCut;\nvarying vec2 vCut;')
      .replace('#include <color_fragment>', `{                                       // (2 cm over the edge)
          float cd = (texture2D(twCut, vCut).r * 255.0 - 128.0) * ${(CUT_RANGE / 127).toFixed(7)} + 0.02;
          ${soft ? 'diffuseColor.a = clamp(cd / max(fwidth(cd), 0.0005) + 0.5, 0.0, 1.0);\n          if (diffuseColor.a < 0.02) discard;' : 'if (cd < 0.0) discard;'}
        }
        #include <color_fragment>`);
  };
  mat.customProgramCacheKey = () => key;
  mat.alphaToCoverage = soft;
}
// The mask of a cell as { mat, skip }: the material for its ground and roads, and the blocks that are open altogether.
// Materials of cells that are gone are used again, so the shader is compiled once.
// The ground under a bridge deck where it comes up to the surface of the deck: near its ends, for a deck is level across and
// the ground is not. put(i, j): called for such points of the mask (without it: is there one?)
const UNDER = 0.3;               // … this far inside the outline of the deck (m)
function* underDecks(cell, put) {
  const n = CUT_SIZE - 1, hx = (cell.x1 - cell.x0) / n, hz = (cell.z1 - cell.z0) / n, lat = cell.lat;
  for (const d of cell.decks) {
    if (d.ring || d.rail) continue;
    const p = d.pts, m = p.length >> 1, w = Math.max(d.l, d.r);
    let tot = 0, at = 0;
    for (let i = 0; i + 1 < m; i++) tot += Math.sqrt((p[i * 2 + 2] - p[i * 2]) ** 2 + (p[i * 2 + 3] - p[i * 2 + 1]) ** 2);
    for (let i = 0; i + 1 < m; i++) {
      const ax = p[i * 2], az = p[i * 2 + 1], ex = p[i * 2 + 2] - ax, ez = p[i * 2 + 3] - az, l = Math.sqrt(ex * ex + ez * ez), y0 = d.ey[i], y1 = d.ey[i + 1];
      if (l < 1e-3) continue;
      const ux = ex / l, uz = ez / l, sx = Math.abs(uz) * w, sz = Math.abs(ux) * w;
      const i0 = Math.max(0, Math.ceil((Math.min(ax, ax + ex) - sx - cell.x0) / hx)), i1 = Math.min(n, Math.floor((Math.max(ax, ax + ex) + sx - cell.x0) / hx));
      const j0 = Math.max(0, Math.ceil((Math.min(az, az + ez) - sz - cell.z0) / hz)), j1 = Math.min(n, Math.floor((Math.max(az, az + ez) + sz - cell.z0) / hz));
      for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) {
        const x = cell.x0 + k * hx, z = cell.z0 + j * hz, t = (x - ax) * ux + (z - az) * uz, o = (x - ax) * uz - (z - az) * ux;
        if (t < 0 || t > l || at + t < UNDER || at + t > tot - UNDER || o > d.l - UNDER || o < UNDER - d.r) continue;
        const y = y0 + (y1 - y0) * t / l, g = lat.heightAt(x, z);
        if (g < y - 0.06 || g > y + 0.5) continue;
        if (!put) { yield true; return; }
        put(k, j);
      }
      at += l;
      if (put && due()) yield;
    }
  }
}
const anyUnder = (cell) => underDecks(cell, null).next().value === true;
const NOCUT = { rings: [], quads: [], edges: [] };
function* groundCut(cell) {
  const O = cell.opening, B = cell.beds && cell.beds.cut;       // (open water, and what lies along tracks)
  const o = Object.assign({}, !B ? O || NOCUT : !O ? B : { rings: O.rings.concat(B.rings), quads: O.quads.concat(B.quads), edges: outsideBeds(cell.beds, O.edges).concat(B.edges) });
  if (cell.decks.length) o.also = (put) => underDecks(cell, put);
  const m = yield* maskSteps(o, cell), sx = (CUT_SIZE - 1) / CUT_SIZE / (cell.x1 - cell.x0), sz = (CUT_SIZE - 1) / CUT_SIZE / (cell.z1 - cell.z0);
  let mat = M.spare.pop();
  if (!mat) {
    mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    if (TEXTURED) patchGround(mat, M.groundTex); else patchLayers(mat, 'tw-layers');
    patchCut(mat, M.soft);
    if (M.low) mat.defines = { TW_LOW: '' };
    M.cuts.push(mat);
  }
  const tex = new THREE.DataTexture(m.data, CUT_SIZE, CUT_SIZE, TEXTURED ? THREE.RedFormat : THREE.LuminanceFormat, THREE.UnsignedByteType);
  tex.magFilter = THREE.LinearFilter; tex.minFilter = TEXTURED ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; tex.generateMipmaps = TEXTURED;
  tex.anisotropy = M.groundTex ? M.groundTex.anisotropy : 1; tex.needsUpdate = true;
  mat.cut.tex.value = tex;
  mat.cut.map.value.set(sx, sz, (cell.ox - cell.x0) * sx + 0.5 / CUT_SIZE, (cell.oz - cell.z0) * sz + 0.5 / CUT_SIZE);
  cell.cutMat = mat;
  return { mat, skip: openBlocks(cell.lat, m.open) };
}

/** Create the shared textures and materials once. `renderer` is used to detect WebGL2 support. */
export function initMeshers(renderer) {
  if (M) return M;
  let webgl2 = true;
  try { webgl2 = !!renderer.capabilities.isWebGL2; } catch (e) { /* keep */ }
  TEXTURED = webgl2;
  const gt = buildGroundTextures();
  setupSurfaces(gt.avg, gt.bandAvg);
  const flat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const elevated = new THREE.MeshLambertMaterial({ vertexColors: true });
  const ground = new THREE.MeshLambertMaterial({ vertexColors: true });
  const building = new THREE.MeshLambertMaterial({ vertexColors: true });
  let groundTex = null, facadeTex = null;
  if (TEXTURED) {
    groundTex = arrayTexture(gt, renderer);
    facadeTex = arrayTexture(buildFacadeTextures(), renderer);
    facadeTex.wrapT = THREE.ClampToEdgeWrapping; // storeys are stacked in the shader: no bleeding between a tile's top and bottom
    patchGround(flat, groundTex); patchGround(elevated, groundTex); patchGround(ground, groundTex);
    patchBuilding(building, facadeTex);
  } else { patchBuildingBasic(building); patchLayers(flat, 'tw-layers'); patchLayers(ground, 'tw-layers'); patchLayers(elevated, 'tw-layers'); }
  const water = new THREE.MeshPhongMaterial({ vertexColors: true, specular: 0x30363c, shininess: 120 });
  patchWater(water);
  let soft = false;
  try { soft = TEXTURED && !!renderer.getContext().getContextAttributes().antialias; } catch (e) { /* hard edges */ }

  // (cuts: the materials of cells with an opening, spare: those of them that no cell uses at the moment)
  M = { flat, elevated, ground, water, building, groundTex, facadeTex, low: null, textured: TEXTURED, soft, cuts: [], spare: [] };
  applyQuality();
  return M;
}
// low quality drops the per-pane glass work, the sky reflection and the large-scale ground variation
function applyQuality() {
  const low = CONFIG.quality === 'low';
  if (!M || M.low === low) return;
  M.low = low;
  for (const mat of [M.flat, M.elevated, M.ground, M.building, ...M.cuts]) {
    mat.defines = mat.defines || {};
    if (low) mat.defines.TW_LOW = ''; else delete mat.defines.TW_LOW;
    mat.needsUpdate = true;
  }
}
/** Per-frame material upkeep (water ripples, quality switch). */
export function updateMaterials(timeSec) { waterTime.value = timeSec % 3600; applyQuality(); }

// ---------------------------------------------------------------------------------------------
// Polyline helpers (local coordinates)
// ---------------------------------------------------------------------------------------------
let LP = new Float64Array(512), MXS = new Float64Array(256), MZS = new Float64Array(256), CUM = new Float64Array(256);
let UBASE = 0; // along-way phase of the first vertex: its world position projected on the first segment, so pieces of one
               // straight way cut by cell borders continue each other's pattern
// copies absolute pts into local scratch LP and computes per-vertex mitre vectors (left normal, scaled)
function prep(pts, n, ox, oz) {
  if (LP.length < n * 2) { LP = new Float64Array(n * 2 + 64); MXS = new Float64Array(n + 32); MZS = new Float64Array(n + 32); CUM = new Float64Array(n + 32); }
  for (let i = 0; i < n; i++) { LP[i * 2] = pts[i * 2] - ox; LP[i * 2 + 1] = pts[i * 2 + 1] - oz; }
  CUM[0] = 0; UBASE = 0;
  for (let i = 1; i < n; i++) { const dx = LP[i * 2] - LP[i * 2 - 2], dz = LP[i * 2 + 1] - LP[i * 2 - 1]; CUM[i] = CUM[i - 1] + Math.sqrt(dx * dx + dz * dz); }
  for (let i = 1; i < n; i++) {
    const dx = pts[i * 2] - pts[0], dz = pts[i * 2 + 1] - pts[1], l = Math.sqrt(dx * dx + dz * dz);
    if (l > 0.05) { UBASE = (pts[0] * dx + pts[1] * dz) / l; break; }
  }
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
// Heights of the deck the way being built lies on, one per vertex (null: the level plain that drape() lays on the ground):
// every height below is then measured from it, and layers get their rank here.
let DECK = null;
// up-facing mitred ribbon between lateral offsets o0 < o1 (positive = left of travel direction)
// For surfaces laid along the way: per = metres per repeat, v0 / v1 = texture v at o0 / o1.
function ribbon(g, n, o0, o1, y, c, ys, yoff, per, v0, v1) {
  const base = g.nv, r = c[0], gg = c[1], b = c[2];
  g.use(c);
  if (DECK) { ys = DECK; yoff = y; }
  g.rk = ys ? layerRank(yoff) : 0;
  let u0 = 0;
  if (per) { u0 = (UBASE / per) % 1; if (u0 < 0) u0 += 1; }
  for (let i = 0; i < n; i++) {
    const x = LP[i * 2], z = LP[i * 2 + 1], yy = ys ? ys[i] + yoff : y;
    const a = g.v(x + MXS[i] * o0, yy, z + MZS[i] * o0, 0, 1, 0, r, gg, b);
    const a1 = g.v(x + MXS[i] * o1, yy, z + MZS[i] * o1, 0, 1, 0, r, gg, b);
    if (per) { const u = u0 + CUM[i] / per; g.uv(a, u, v0); g.uv(a1, u, v1); }
  }
  for (let i = 0; i < n - 1; i++) { const k = base + i * 2; g.tri(k + 1, k, k + 2); g.tri(k + 1, k + 2, k + 3); }
  g.rk = 0;
}
function ribbonDown(g, n, o0, o1, c, ys, yoff) {
  const base = g.nv, r = c[0], gg = c[1], b = c[2];
  g.use(c);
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
  g.use(c);
  if (DECK && !ys) { ys = DECK; yo0 = y0; yo1 = y1; }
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
  g.use(c);
  if (DECK) { ys = DECK; yoff = y; }
  g.rk = ys ? layerRank(yoff) : 0;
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
  g.rk = 0;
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
  g.use(c);
  for (let i = 0; i < TS.length; i += 2) g.v(TS[i], y, TS[i + 1], 0, ny, 0, r, gg, b);
  for (let i = 0; i < tris.length; i += 3) {
    const a = tris[i], bb = tris[i + 1], cc = tris[i + 2];
    const s = (TS[bb * 2] - TS[a * 2]) * (TS[cc * 2 + 1] - TS[a * 2 + 1]) - (TS[cc * 2] - TS[a * 2]) * (TS[bb * 2 + 1] - TS[a * 2 + 1]);
    if ((s < 0) !== !!down) g.tri(base + a, base + bb, base + cc); else g.tri(base + a, base + cc, base + bb);
  }
  return tris.length;
}

// Outline of a sheet of water or of a pier: ear clipping, and where the result does not cover the outline's area
// (islands joined to it by seams can leave it touching itself) trapezoids between its corners' levels instead. Water must
// have no holes: there is nothing underneath. put(x, z, y) writes a vertex; ys = height at every corner (null: 0).
function fillOutline(g, ring, ys, ox, oz, put) {
  const n = ring.length >> 1;
  TS.length = 0;
  let area = 0;
  for (let i = 0; i < n; i++) TS.push(ring[i * 2] - ox, ring[i * 2 + 1] - oz);
  for (let i = 0, j = n - 1; i < n; j = i++) area += TS[j * 2] * TS[i * 2 + 1] - TS[i * 2] * TS[j * 2 + 1];
  const tris = triangulate(TS, null);
  let sum = 0;
  for (let i = 0; i < tris.length; i += 3) {
    const a = tris[i] * 2, b = tris[i + 1] * 2, c = tris[i + 2] * 2;
    sum += Math.abs((TS[b] - TS[a]) * (TS[c + 1] - TS[a + 1]) - (TS[c] - TS[a]) * (TS[b + 1] - TS[a + 1]));
  }
  area = Math.abs(area);
  if (Math.abs(sum - area) <= 0.01 + 1e-6 * area) {
    const base = g.nv;
    for (let i = 0; i < n; i++) put(TS[i * 2], TS[i * 2 + 1], ys ? ys[i] : 0);
    for (let i = 0; i < tris.length; i += 3) {
      const a = tris[i], b = tris[i + 1], c = tris[i + 2];
      const s = (TS[b * 2] - TS[a * 2]) * (TS[c * 2 + 1] - TS[a * 2 + 1]) - (TS[c * 2] - TS[a * 2]) * (TS[b * 2 + 1] - TS[a * 2 + 1]);
      if (s < 0) g.tri(base + a, base + b, base + c); else g.tri(base + a, base + c, base + b);
    }
    return;
  }
  const P = TS.slice(), zs = [];
  for (let i = 0; i < n; i++) zs.push(P[i * 2 + 1]);
  zs.sort((a, b) => a - b);
  for (let q = 0; q + 1 < n; q++) {
    const z0 = zs[q], z1 = zs[q + 1];
    if (z1 - z0 < 1e-4) continue;
    const zm = (z0 + z1) / 2, X = [], pad = 0.005;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const za = P[j * 2 + 1], zb = P[i * 2 + 1];
      if ((za > zm) === (zb > zm)) continue;
      const at = (z) => (z - za) / (zb - za), xa = P[j * 2], xb = P[i * 2], ya = ys ? ys[j] : 0, yb = ys ? ys[i] : 0;
      X.push([xa + (xb - xa) * at(zm), xa + (xb - xa) * at(z0), xa + (xb - xa) * at(z1), ya + (yb - ya) * at(z0), ya + (yb - ya) * at(z1)]);
    }
    X.sort((a, b) => a[0] - b[0]);
    for (let k = 0; k + 1 < X.length; k += 2) {
      const a = X[k], b = X[k + 1], v0 = put(a[1], z0 - pad, a[3]), v1 = put(a[2], z1 + pad, a[4]), v2 = put(b[2], z1 + pad, b[4]), v3 = put(b[1], z0 - pad, b[3]);
      g.quad(v0, v1, v2, v3);
    }
  }
}
// A narrow strip all around a sheet of water, under the banks. The outlines of two bodies, and those of one body in two map
// tiles, meet only to about half a metre, and at a corner the opening in the ground can be a little wider than the water.
const HEM = 0.45;
function waterHem(g, ring, ys, ox, oz, put) {
  const n = ring.length >> 1, E = [], V = [];
  let area = 0;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = ring[j * 2], az = ring[j * 2 + 1], dx = ring[i * 2] - ax, dz = ring[i * 2 + 1] - az, l = Math.sqrt(dx * dx + dz * dz);
    area += ax * ring[i * 2 + 1] - ring[i * 2] * az;
    if (l > 1e-4) E.push([j, dz / l, -dx / l]);
  }
  if (E.length < 3) return;
  const s = area > 0 ? HEM : -HEM;
  for (let k = 0, m = E.length; k < m; k++) {
    const [i, bx, bz] = E[k], [, ax, az] = E[(k + m - 1) % m];
    let mx = ax + bx, mz = az + bz;
    const l = Math.sqrt(mx * mx + mz * mz);
    if (l > 0.02) { const f = 1 / l / Math.max(0.5, l / 2); mx *= f; mz *= f; } else { mx = bx; mz = bz; }
    const x = ring[i * 2] - ox, z = ring[i * 2 + 1] - oz, y = ys[i];
    V.push(put(x, z, y), put(x + mx * s, z + mz * s, y));
  }
  for (let k = 0, m = E.length; k < m; k++) {
    const q = (k + 1) % m, a = V[k * 2], a1 = V[k * 2 + 1], b = V[q * 2], b1 = V[q * 2 + 1];
    if (s > 0) { g.tri(a, b, b1); g.tri(a, b1, a1); } else { g.tri(b, a, a1); g.tri(b, a1, b1); }
  }
}
// convex outline [x, z, …] with a height at every corner, kept to a rectangle
function clipRect(ring, ys, x0, z0, x1, z1) {
  let P = [];
  for (let i = 0; i < ring.length >> 1; i++) P.push([ring[i * 2], ring[i * 2 + 1], ys[i]]);
  for (let e = 0; e < 4 && P.length; e++) {
    const ax = e & 1, lim = [x0, z0, x1, z1][e], sg = e < 2 ? 1 : -1, Q = [];
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
      const a = (P[j][ax] - lim) * sg, b = (P[i][ax] - lim) * sg;
      if ((a >= 0) !== (b >= 0)) { const f = a / (a - b), v = [0, 1, 2].map((k) => P[j][k] + (P[i][k] - P[j][k]) * f); v[ax] = lim; Q.push(v); }
      if (b >= 0) Q.push(P[i]);
    }
    P = Q;
  }
  return P.length > 2 ? P : null;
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
    if (b.h * HREAL > 20) tall += b.area;
    if (b.h * HREAL > 11) mid += b.area;
  }
  return total > 0 && (tall > total * 0.3 || mid > total * 0.6);
}
// The map does not say what a dam is made of, its face does: earth and rock do not stand steeper than about 30 degrees (and are
// grown over, like the ground around them), concrete does. ring: the part of the dam in this cell.
const DAM = 10;
function steepDam(lat, ring) {
  const G = [], S = 6;
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (let i = 0; i < ring.length; i += 2) { x0 = Math.min(x0, ring[i]); x1 = Math.max(x1, ring[i]); z0 = Math.min(z0, ring[i + 1]); z1 = Math.max(z1, ring[i + 1]); }
  for (let z = z0 + S / 2; z < z1; z += S) for (let x = x0 + S / 2; x < x1; x += S) {
    if (!pointInRingAbs(ring, x, z)) continue;
    const a = Math.max(lat.x0, x - S), b = Math.min(lat.x1, x + S), c = Math.max(lat.z0, z - S), d = Math.min(lat.z1, z + S);
    G.push(((lat.heightAt(b, z) - lat.heightAt(a, z)) / (b - a)) ** 2 + ((lat.heightAt(x, d) - lat.heightAt(x, c)) / (d - c)) ** 2);
  }
  G.sort((p, q) => p - q);
  return G.length > 0 && G[Math.floor(G.length * 0.7)] > 0.65 * 0.65;
}
// land-use class (commercial / industrial / school / hospital …) of the map area a point lies in, 0 if none
function landuseAt(cell, x, z) {
  const lu = cell.landuse;
  for (let i = 0; i < lu.length; i++) { const k = lu[i].kind; if ((k === 2 || k === 6 || k === 7 || k === 8) && pointInRingAbs(lu[i].ring, x, z)) return k; }
  return 0;
}
// Real facade colour (0xRRGGBB from the map) → wall tint. Mapped colours are often pure CSS names: pull them slightly
// towards grey and keep them inside the range of real finishes. Also returns hue / saturation / value for the style choice.
const _rc = { tint: null, h: 0, s: 0, v: 0 };
function realColour(rgb) {
  let r = ((rgb >> 16) & 255) / 255, g = ((rgb >> 8) & 255) / 255, b = (rgb & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  let h = 0;
  if (d > 1e-4) { h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; }
  _rc.h = h; _rc.s = mx > 0 ? d / mx : 0; _rc.v = mx;
  const l = 0.3 * r + 0.59 * g + 0.11 * b, k = 0.22;
  r += (l - r) * k; g += (l - g) * k; b += (l - b) * k;
  const sc = mx > 0.93 ? 0.93 / mx : 1, lift = 0.13;
  r = Math.max(lift, r * sc); g = Math.max(lift, g * sc); b = Math.max(lift, b * sc);
  _c.setRGB(r, g, b, THREE.SRGBColorSpace);
  _rc.tint = [Math.round(_c.r * 255), Math.round(_c.g * 255), Math.round(_c.b * 255)];
  return _rc;
}
// Facade type from real data: height, footprint, land use of the block, built-up context, and the mapped facade colour.
const _ps = { style: 0, tint: null };
function pickStyle(b, hv, urban, lu) {
  const h = (b.h - b.minH) * HREAL, area = b.area * AREAL, r = (hv & 1023) / 1024, r2 = ((hv >>> 10) & 1023) / 1024;
  const S = STYLE, com = lu === 6 || urban;
  let style;
  if (lu === 7) style = h <= 14 ? (r < 0.7 ? S.INDUSTRIAL : S.CONCRETE) : (r < 0.5 ? S.CONCRETE : S.STRIP);
  else if (lu === 2 || lu === 8) style = h <= 7 && area < 200 ? S.CONCRETE : r < 0.6 ? S.CONCRETE : r < 0.85 ? S.STRIP : S.PUNCHED;
  else if (h <= 9) {
    if (area < 320) style = !com ? (r < 0.55 ? S.STUCCO : S.SIDING) : (r < 0.5 ? S.ZAKKYO : r < 0.75 ? S.BRICK : r < 0.9 ? S.RETAIL : S.CONCRETE);
    else if (com) style = r < 0.45 ? S.RETAIL : r < 0.7 ? S.STRIP : r < 0.85 ? S.ZAKKYO : S.CONCRETE;
    else style = r < 0.4 ? S.APARTMENT : r < 0.6 ? S.CONCRETE : r < 0.75 ? S.INDUSTRIAL : r < 0.9 ? S.RETAIL : S.BRICK;
  } else if (h <= 22) {
    if (com) style = area < 220 ? (r < 0.55 ? S.ZAKKYO : r < 0.75 ? S.BRICK : r < 0.9 ? S.PUNCHED : S.MANSION) : (r < 0.28 ? S.PUNCHED : r < 0.5 ? S.STRIP : r < 0.68 ? S.RETAIL : r < 0.8 ? S.BRICK : r < 0.9 ? S.ZAKKYO : S.MANSION);
    else style = area < 220 ? (r < 0.3 ? S.ZAKKYO : r < 0.55 ? S.BRICK : r < 0.85 ? S.MANSION : S.APARTMENT) : (r < 0.52 ? S.MANSION : r < 0.67 ? S.BRICK : r < 0.8 ? (h <= 14 ? S.APARTMENT : S.MANSION) : r < 0.9 ? S.PUNCHED : S.CONCRETE);
  } else if (h <= 60) {
    if (com) style = r < 0.28 ? S.PUNCHED : r < 0.5 ? S.STRIP : r < 0.72 ? S.GLASS : r < 0.82 ? (h < 45 ? S.RETAIL : S.GLASS) : r < 0.9 ? S.BRICK : S.MANSION;
    else style = r < 0.58 ? S.MANSION : r < 0.72 ? S.BRICK : r < 0.86 ? S.PUNCHED : r < 0.94 ? S.STRIP : S.GLASS;
  } else style = r < 0.55 ? S.GLASS : r < 0.78 ? S.PUNCHED : r < 0.9 ? S.STRIP : S.MANSION;
  if (style === S.GLASS && b.estimated) style = r2 < 0.5 ? S.PUNCHED : S.STRIP; // curtain walls only where the height is really mapped
  let tint = null;
  if (b.colour >= 0) {
    const rc = realColour(b.colour);
    const house = style === S.STUCCO || style === S.SIDING;
    if (!house && lu !== 7) {
      // blue / green-grey glassy colours on taller buildings are curtain walls; red-brown mid tones are brick tile
      if (h > 22 && rc.s > 0.16 && rc.h > 150 && rc.h < 260 && rc.v > 0.3) style = S.GLASS;
      else if (h > 9 && h <= 50 && rc.s > 0.3 && (rc.h < 38 || rc.h > 345) && rc.v > 0.3 && rc.v < 0.82) style = S.BRICK;
      else if (style === S.GLASS && (rc.s < 0.1 || rc.h < 150 || rc.h > 260)) style = rc.v > 0.6 ? S.PUNCHED : S.STRIP;
      else if (style === S.BRICK && rc.s < 0.12 && rc.v > 0.75) style = h > 22 ? S.MANSION : S.ZAKKYO;
    }
    tint = rc.tint;
    if (style === S.GLASS) { // glass keeps its depth: the mapped colour only tints it
      const t = rc.tint, mx = Math.max(t[0], t[1], t[2], 1), k = 235 / mx;
      tint = [Math.min(255, (t[0] * k + 255) / 2), Math.min(255, (t[1] * k + 255) / 2), Math.min(255, (t[2] * k + 255) / 2)];
    }
  }
  if (!tint) { const tints = STYLE_TINTS[style]; tint = tints[(r2 * tints.length) | 0]; }
  _ps.style = style; _ps.tint = tint;
  return _ps;
}
// The roof of a platform that the map has as a footprint only (js/tileworker.js, "shelters"): a thin plate on steel posts, one row
// down the middle, two on a wide one, about 5 m apart, none on a track (the posts are an estimate: the map has only the outline).
function buildShelter(g, b, ox, oz, tb, cell) {
  const ring = b.ring, n = ring.length >> 1, y0 = b.minH, y1 = b.h, P = PLAIN_PERIOD, c = [214, 216, 214], post = [205, 208, 206];
  let ux = 1, uz = 0, best = 0;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = ring[j * 2], az = ring[j * 2 + 1], dx = ring[i * 2] - ax, dz = ring[i * 2 + 1] - az, l = Math.hypot(dx, dz);
    if (l < 0.05) continue;
    if (l > best) { best = l; ux = dx / l; uz = dz / l; }
    const nx = dz / l, nz = -dx / l, V = (e, y) => g.vf(ax + dx * e - ox, y, az + dz * e - oz, nx, 0, nz, c[0], c[1], c[2], e * l / P, y / P, -1);
    const b0 = V(0, y0), b1 = V(1, y0), t1 = V(1, y1), t0 = V(0, y1);
    g.tri(b1, b0, t0); g.tri(b1, t0, t1);
  }
  roofPoly(g, ring, b.holes, ox, oz, y1, ROOF_FLAT[0], false, -2);
  roofPoly(g, ring, b.holes, ox, oz, y0, ROOF_BOTTOM, true, -1);
  let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
  for (let i = 0; i < n; i++) { const x = ring[i * 2] - b.cx, z = ring[i * 2 + 1] - b.cz, u = x * ux + z * uz, v = z * ux - x * uz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
  const L = u1 - u0, W = v1 - v0, end = Math.min(0.8, L / 4), k = Math.max(1, Math.round((L - 2 * end) / 5)), row = W > 5 ? [v0 + W * 0.25, v1 - W * 0.25] : [(v0 + v1) / 2];
  const toTrack = (x, z) => {   // m to the middle of the nearest track
    let d = 99;
    for (const rd of cell.roads) if ((rd.cls === 'rail' || rd.cls === 'transit') && !rd.tunnel) for (let i = 0, p = rd.pts; i + 3 < p.length; i += 2) {
      const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], t = Math.max(0, Math.min(1, ((x - p[i]) * dx + (z - p[i + 1]) * dz) / (dx * dx + dz * dz || 1)));
      d = Math.min(d, Math.hypot(x - p[i] - dx * t, z - p[i + 1] - dz * t));
    }
    return d;
  };
  for (let i = 0; i <= k; i++) {
    const u = u0 + end + (L - 2 * end) * i / k, X = (v) => b.cx + u * ux - v * uz, Z = (v) => b.cz + u * uz + v * ux;
    let any = false;
    const put = (v, inside) => {
      const x = X(v), z = Z(v);
      if (inside && !pointInRingAbs(ring, x, z)) return;
      any = true;
      if (x > tb.x0 && x < tb.x1 && z > tb.z0 && z < tb.z1) box(g, x - ox - 0.08, z - oz - 0.08, x - ox + 0.08, z - oz + 0.08, -0.6, y0, post, post);
    };
    for (const v of row) if (toTrack(X(v), Z(v)) >= 2.2) put(v, true);
    if (any) continue;
    // too near to a track: where the roof is farthest from it, or, with tracks under all of it, beside it on both sides
    let bv = 0, bd = 1.7;
    for (let v = v0 + 0.15; v <= v1 - 0.1; v += 0.4) { const d = toTrack(X(v), Z(v)); if (d > bd && pointInRingAbs(ring, X(v), Z(v))) { bd = d; bv = v; } }
    if (bd > 1.7) { put(bv, true); continue; }
    for (const sg of [-1, 1]) for (let o = 0.1; o < 2.6; o += 0.4) { const v = sg < 0 ? v0 - o : v1 + o; if (toTrack(X(v), Z(v)) > 1.9) { put(v, false); break; } }
  }
}
// sk: how far the walls of a building that stands on the ground reach below its floor level (its footing in the slope)
function buildBuilding(g, b, ox, oz, tb, urban, cell, sk) {
  if (b.estimated && b.minH > 2.4 && b.h - b.minH < 0.5) { buildShelter(g, b, ox, oz, tb, cell); return; }
  const ring = b.ring, n = ring.length >> 1, hv = hash2(b.cx, b.cz);
  const ps = pickStyle(b, hv, urban, cell.landuse.length ? landuseAt(cell, b.cx, b.cz) : 0), style = ps.style, tint = ps.tint;
  const shade = b.colour >= 0 ? 0.95 + ((hv >>> 20) & 255) / 255 * 0.05 : 0.9 + ((hv >>> 20) & 255) / 255 * 0.14;
  const tr = Math.min(255, tint[0] * shade), tg = Math.min(255, tint[1] * shade), tbl = Math.min(255, tint[2] * shade);
  const y0 = b.minH, h = b.h, bayW = STYLE_DIM[style][0], floorH = STYLE_DIM[style][1];
  const house = style === STYLE.STUCCO || style === STYLE.SIDING;
  // gable roof for simple detached houses
  let gable = false, eave = h, e0x = 0, e0z = 0, e1x = 0, e1z = 0, l0 = 0, l1 = 0;
  if (house && n === 4 && !b.holes.length && y0 === 0 && h * HREAL <= 9.5 && b.area * AREAL < 260 && b.area * AREAL > 25) {
    e0x = ring[2] - ring[0]; e0z = ring[3] - ring[1]; e1x = ring[4] - ring[2]; e1z = ring[5] - ring[3];
    const e2x = ring[6] - ring[4], e2z = ring[7] - ring[5];
    l0 = Math.sqrt(e0x * e0x + e0z * e0z); l1 = Math.sqrt(e1x * e1x + e1z * e1z);
    const l2 = Math.sqrt(e2x * e2x + e2z * e2z);
    if (l0 > 1.5 && l1 > 1.5 && Math.abs(e0x * e1x + e0z * e1z) < 0.12 * l0 * l1 && Math.abs(l2 - l0) < 0.15 * l0 && Math.abs(e0x * e2x + e0z * e2z + l0 * l2) < 0.1 * l0 * l2) {
      gable = (hv >>> 28) < 13;
    }
  }
  if (gable) eave = Math.max(2.6, h - Math.min(2.4, Math.max(0.9, Math.min(l0, l1) * 0.24)));
  const wallTop = gable ? eave : h;
  const floors = Math.max(1, Math.round((wallTop - y0) / floorH)), v0 = y0 > 0.5 ? 1 : 0;
  const slab = y0 > 0.5 && wallTop - y0 < floorH * 0.6;   // a deck, beam or gantry thinner than a storey has no row of windows
  const rings = b.holes.length ? [ring].concat(b.holes) : null;
  const nr = rings ? rings.length : 1;
  // a detached house has one front door: only its longest wall gets the ground-floor (door) layer
  let doorEdge = -1;
  if (house) {
    let best = 0;
    for (let i = 0, j = n - 1; i < n; j = i++) { const dx = ring[i * 2] - ring[j * 2], dz = ring[i * 2 + 1] - ring[j * 2 + 1], l2 = dx * dx + dz * dz; if (l2 > best * 1.02) { best = l2; doorEdge = i; } }
  }
  for (let ri = 0; ri < nr; ri++) {
    const rg = rings ? rings[ri] : ring, m = rg.length >> 1;
    for (let i = 0, j = m - 1; i < m; j = i++) {
      const ax = rg[j * 2], az = rg[j * 2 + 1], bx = rg[i * 2], bz = rg[i * 2 + 1];
      // skip seam edges created by tile clipping (the neighbour tile carries the other half)
      if ((ax === bx && (Math.abs(ax - tb.x0) < 1e-6 || Math.abs(ax - tb.x1) < 1e-6)) || (az === bz && (Math.abs(az - tb.z0) < 1e-6 || Math.abs(az - tb.z1) < 1e-6))) continue;
      const dx = bx - ax, dz = bz - az, len = Math.sqrt(dx * dx + dz * dz);
      if (len < 0.05) continue;
      const nx = dz / len, nz = -dx / len; // outward for MVT ring orientation (outer cw / holes ccw in x-east z-south)
      const lax = ax - ox, laz = az - oz, lbx = bx - ox, lbz = bz - oz;
      let st = style, u1 = Math.max(1, Math.round(len / bayW)), va = v0, vb = v0 + floors;
      if (slab || len < bayW * 0.55) { st = -1; u1 = len / PLAIN_PERIOD; va = y0 / PLAIN_PERIOD; vb = wallTop / PLAIN_PERIOD; } // short return: plain wall
      else if (house && (ri > 0 || i !== doorEdge)) { va = 1; vb = 1 + floors; }
      // the footing continues the wall below the floor line (same facade, so nothing shows where the ground is cut)
      const yb = y0 > 0.5 ? y0 : y0 - sk, vs = y0 > 0.5 ? va : va - sk / (st === -1 ? PLAIN_PERIOD : floorH);
      const b0 = g.vf(lax, yb, laz, nx, 0, nz, tr, tg, tbl, 0, vs, st), b1 = g.vf(lbx, yb, lbz, nx, 0, nz, tr, tg, tbl, u1, vs, st);
      const t1 = g.vf(lbx, wallTop, lbz, nx, 0, nz, tr, tg, tbl, u1, vb, st), t0 = g.vf(lax, wallTop, laz, nx, 0, nz, tr, tg, tbl, 0, vb, st);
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
      // quad pa → pb (eave) → ridge(mb) → ridge(ma); tile courses run along the eave
      const ux = pb[0] - pa[0], uz = pb[1] - pa[1], vx = max - pa[0], vy = h - eave, vz = maz - pa[1];
      let nx = -uz * vy, ny = uz * vx - ux * vz, nz = ux * vy; // u × v with u.y = 0
      let flip = false;
      if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; flip = true; }
      const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= l; ny /= l; nz /= l;
      const ul = Math.sqrt(ux * ux + uz * uz) / ROOF_TILE_PERIOD, vl = Math.sqrt(vx * vx + vy * vy + vz * vz) / ROOF_TILE_PERIOD;
      const a = g.vf(pa[0], eave, pa[1], nx, ny, nz, rc[0], rc[1], rc[2], 0, 0, -3), b2 = g.vf(pb[0], eave, pb[1], nx, ny, nz, rc[0], rc[1], rc[2], ul, 0, -3);
      const c = g.vf(mbx, h, mbz, nx, ny, nz, rc[0], rc[1], rc[2], ul, vl, -3), d = g.vf(max, h, maz, nx, ny, nz, rc[0], rc[1], rc[2], 0, vl, -3);
      if (flip) g.quad(a, d, c, b2); else g.quad(a, b2, c, d);
    };
    slope(p0, p1, m1x, m1z, m0x, m0z);
    slope(p2, p3, m0x, m0z, m1x, m1z);
    const gab = (pa, pb, mx, mz) => { // vertical gable triangle above the short wall pa → pb
      const dx = pb[0] - pa[0], dz = pb[1] - pa[1], l = Math.sqrt(dx * dx + dz * dz) || 1, nx = dz / l, nz = -dx / l, e = eave / PLAIN_PERIOD;
      const a = g.vf(pa[0], eave, pa[1], nx, 0, nz, tr, tg, tbl, 0, e, -1), b2 = g.vf(pb[0], eave, pb[1], nx, 0, nz, tr, tg, tbl, l / PLAIN_PERIOD, e, -1), c = g.vf(mx, h, mz, nx, 0, nz, tr, tg, tbl, l / PLAIN_PERIOD / 2, h / PLAIN_PERIOD, -1);
      g.tri(b2, a, c);
    };
    gab(p1, p2, m1x, m1z); gab(p3, p0, m0x, m0z);
  } else {
    // flat roofs: waterproofing sheet; low sheds and houses that did not get a gable keep the darker sheet-metal tones
    const rc = house ? ROOF_TILE[(hv >>> 12) % ROOF_TILE.length] : ROOF_FLAT[(hv >>> 12) % ROOF_FLAT.length];
    roofPoly(g, ring, b.holes, ox, oz, h, rc, false, -2);
    // roof-top plant room on larger flat roofs
    if (h * HREAL > 14 && b.area * AREAL > 260 && !b.holes.length && ((hv >>> 5) & 3) !== 0) {
      const s = Math.min(7, Math.sqrt(b.area) * 0.22), ph = 2.2 + ((hv >>> 8) & 3) * 0.5;
      const px = b.cx - ox, pz = b.cz - oz;
      if (pointInRingAbs(ring, b.cx - s, b.cz - s) && pointInRingAbs(ring, b.cx + s, b.cz + s) && pointInRingAbs(ring, b.cx - s, b.cz + s) && pointInRingAbs(ring, b.cx + s, b.cz - s)) {
        const wc = style === STYLE.GLASS ? TINT_OFFICE[(hv >>> 8) % TINT_OFFICE.length] : [Math.min(255, tr * 0.9), Math.min(255, tg * 0.9), Math.min(255, tbl * 0.9)];
        box(g, px - s, pz - s, px + s, pz + s, h, h + ph, wc, rc);
      }
    }
  }
  if (y0 > 0.5) roofPoly(g, ring, b.holes, ox, oz, y0, ROOF_BOTTOM, true, -1);
}
// horizontal cap; code −2 = flat-roof layer, −1 = plain (soffits). uv anchored to the world so it does not depend on the cell
function roofPoly(g, ring, holes, ox, oz, y, c, down, code) {
  const n = ring.length >> 1;
  TS.length = 0;
  for (let i = 0; i < n; i++) TS.push(ring[i * 2] - ox, ring[i * 2 + 1] - oz);
  let hi = null;
  if (holes.length) { hi = []; for (let h = 0; h < holes.length; h++) { hi.push(TS.length >> 1); const hr = holes[h]; for (let i = 0; i < hr.length; i++) TS.push(hr[i] - (i & 1 ? oz : ox)); } }
  const tris = triangulate(TS, hi), base = g.nv, ny = down ? -1 : 1, per = code === -2 ? ROOF_FLAT_PERIOD : PLAIN_PERIOD;
  const uo = ((ox % per) + per) % per, wo = ((oz % per) + per) % per;
  for (let i = 0; i < TS.length; i += 2) g.vf(TS[i], y, TS[i + 1], 0, ny, 0, c[0], c[1], c[2], (TS[i] + uo) / per, (TS[i + 1] + wo) / per, code);
  for (let i = 0; i < tris.length; i += 3) {
    const a = tris[i], bb = tris[i + 1], cc = tris[i + 2];
    const s = (TS[bb * 2] - TS[a * 2]) * (TS[cc * 2 + 1] - TS[a * 2 + 1]) - (TS[cc * 2] - TS[a * 2]) * (TS[bb * 2 + 1] - TS[a * 2 + 1]);
    if ((s < 0) !== down) g.tri(base + a, base + bb, base + cc); else g.tri(base + a, base + cc, base + bb);
  }
}
// axis-aligned plant-room box on a roof (plain walls + flat-roof top)
function box(g, x0, z0, x1, z1, y0, y1, cs, ct) {
  const P = PLAIN_PERIOD, vh = (y1 - y0) / P;
  const side = (ax, az, bx, bz, nx, nz) => { // outward normal (nx,nz); a→b such that outside is on the left
    const ul = (Math.abs(bx - ax) + Math.abs(bz - az)) / P;
    const b0 = g.vf(ax, y0, az, nx, 0, nz, cs[0], cs[1], cs[2], 0, 0, -1), b1 = g.vf(bx, y0, bz, nx, 0, nz, cs[0], cs[1], cs[2], ul, 0, -1);
    const t1 = g.vf(bx, y1, bz, nx, 0, nz, cs[0], cs[1], cs[2], ul, vh, -1), t0 = g.vf(ax, y1, az, nx, 0, nz, cs[0], cs[1], cs[2], 0, vh, -1);
    g.tri(b1, b0, t0); g.tri(b1, t0, t1);
  };
  side(x0, z0, x1, z0, 0, -1); side(x1, z0, x1, z1, 1, 0); side(x1, z1, x0, z1, 0, 1); side(x0, z1, x0, z0, -1, 0);
  const R = ROOF_FLAT_PERIOD, V = (x, z) => g.vf(x, y1, z, 0, 1, 0, ct[0], ct[1], ct[2], x / R, z / R, -2);
  const a = V(x0, z0), b = V(x0, z1), c = V(x1, z1), d = V(x1, z0);
  g.quad(a, b, c, d);
}

// ---------------------------------------------------------------------------------------------
// Roads
// ---------------------------------------------------------------------------------------------
export const ROAD_Y = { motorway: 0.05, trunk: 0.05, primary: 0.045, secondary: 0.04, tertiary: 0.035, minor: 0.03, service: 0.025 };
const Y_MARK = 0.062, Y_AREA = 0.016, Y_BALLAST = 0.07, Y_SW = 0.15, FENCE_H = 1.25;
export const Y_PATH = 0.02, Y_RAIL = 0.17;

// true when the middle of a path lies in a wooded / park area of the cell
function inGreen(cell, pts, n) {
  const k = (n >> 1) * 2, x = n > 2 ? pts[k] : (pts[0] + pts[2]) / 2, z = n > 2 ? pts[k + 1] : (pts[1] + pts[3]) / 2, gr = cell.green;
  for (let i = 0; i < gr.length; i++) if ((gr[i].kind === 'park' || gr[i].kind === 'wood') && pointInRingAbs(gr[i].ring, x, z)) return true;
  return false;
}
function inArea(cell, pts, n) {
  const k = (n >> 1) * 2, x = n > 2 ? pts[k] : (pts[0] + pts[2]) / 2, z = n > 2 ? pts[k + 1] : (pts[1] + pts[3]) / 2, ar = cell.areas;
  for (let i = 0; i < ar.length; i++) if (ar[i].kind === 'pedestrian' && pointInRingAbs(ar[i].ring, x, z)) return true;
  return false;
}
const roadColour = (rd) => (rd.surface === 'unpaved' || (rd.cls === 'service' && rd.sub === 'track' && rd.surface !== 'paved') ? C.track : rd.cls === 'service' ? C.service : rd.cls === 'minor' ? C.asphaltMinor : C.asphalt);
// ballast with sleepers and rails along the prepared line
function layTrack(g, n, hw) {
  layBallast(g, n, hw);
  layRails(g, n);
}
function layBallast(g, n, hw) { ribbon(g, n, -hw, hw, Y_BALLAST, C.ballast, null, 0, GROUND_PERIOD[GROUND.TRACK], 0.5 - hw / TRACK_ACROSS, 0.5 + hw / TRACK_ACROSS); }
function layRails(g, n) {
  for (let s = -1; s <= 1; s += 2) {
    const o = s * 0.72;
    ribbon(g, n, o - 0.05, o + 0.05, Y_RAIL, C.railTop);
    wallStrip(g, n, o + 0.05, Y_BALLAST, Y_RAIL, 1, C.rail);
    wallStrip(g, n, o - 0.05, Y_BALLAST, Y_RAIL, -1, C.rail);
  }
}
// the line of a piece of track whose ends follow the edge of a carriageway (k0, k1: how much further along the track that
// comes per metre to the left; NaN: a plain end), prepared for the ribbons. Returns its heights
function prepTrack(L, cell, hw, dip) {
  let p = L.pts, y = L.y;
  const m = y.length, s = [0];
  for (let i = 1; i < m; i++) s.push(s[i - 1] + Math.hypot(p[i * 2] - p[i * 2 - 2], p[i * 2 + 1] - p[i * 2 - 1]));
  const len = s[m - 1], a = L.k0 === L.k0, b = L.k1 === L.k1, ra = a ? Math.abs(L.k0) * hw + 0.6 : 0, rb = b ? Math.abs(L.k1) * hw + 0.6 : 0;
  if (a || b) {                                            // (a point where the slanting end begins, none within it)
    const P = [], Y = [], put = (t) => { let k = 0; while (k < m - 2 && s[k + 1] < t) k++; const f = s[k + 1] > s[k] ? (t - s[k]) / (s[k + 1] - s[k]) : 0; P.push(p[k * 2] + (p[k * 2 + 2] - p[k * 2]) * f, p[k * 2 + 1] + (p[k * 2 + 3] - p[k * 2 + 1]) * f); Y.push(y[k] + (y[k + 1] - y[k]) * f); };
    put(0);
    if (ra + rb < len - 0.2) {
      if (a) put(ra);
      for (let i = 1; i < m - 1; i++) if (s[i] > ra + 0.1 && s[i] < len - rb - 0.1) { P.push(p[i * 2], p[i * 2 + 1]); Y.push(y[i]); }
      if (b) put(len - rb);
    } else if (dip) put(len / 2);
    put(len);
    p = P; y = Y;
  }
  const n = y.length;
  prep(p, n, cell.ox, cell.oz);
  for (const [i, j, k] of [[0, 1, L.k0], [n - 1, n - 2, L.k1]]) {
    if (!k) continue;                                      // (0 or none)
    const g = i ? 1 : -1, dx = (p[i * 2] - p[j * 2]) * g, dz = (p[i * 2 + 1] - p[j * 2 + 1]) * g, l = Math.sqrt(dx * dx + dz * dz) || 1;
    MXS[i] += dx / l * k; MZS[i] += dz / l * k;
  }
  if (dip) { y = Array.from(y); if (a) y[0] -= dip; if (b) y[n - 1] -= dip; }
  return y;
}
// Rails let into a carriageway (a level crossing, a tram in its street): panels, grooves and rail heads, level with the road
const Y_PANEL = 0.066;
export const Y_FLUSH = 0.0725;
function buildPaved(g, L, cell) {
  const n = prepTrack(L, cell, L.rd.width / 2, 0).length;
  if (n < 2) return;
  ribbon(g, n, -1.15, 1.15, Y_PANEL, C.crossing);
  for (let s = -1; s <= 1; s += 2) {
    const o = s * 0.72, i = s * 0.635;
    ribbon(g, n, o - 0.05, o + 0.05, Y_FLUSH, C.railTop);
    ribbon(g, n, i - 0.035, i + 0.035, Y_FLUSH, C.rail);
  }
}
// One track on the ground at its own level (cell.tracks: js/beds.js), a body of ballast whose shoulders reach down into the ground
const SHOULDER = 0.55, RAIL_LIP = 0.4;       // (RAIL_LIP: the edge of a railway bridge beside the ballast, where its fence stands)
function buildTrack(g, L, cell) {
  const hw = L.rd.width / 2;
  if (L.y.length < 2) return;
  let ys = L.y;
  if (L.kind === 'air') {                                  // a street passes below: a plain slab under the ballast, as wide as a bridge (buildSpan)
    const n = ys.length, w = hw + RAIL_LIP;
    prep(L.pts, n, cell.ox, cell.oz);
    ribbonDown(g, n, -w, w, C.deckUnder, ys, -SLAB);
    for (let s = -1; s <= 1; s += 2) wallStrip(g, n, s * w, 0, 0, s, C.deckSide, ys, -SLAB, 0);
    ribbon(g, n, hw, w, 0, C.deck, ys, 0);
    ribbon(g, n, -w, -hw, 0, C.deck, ys, 0);
    return;
  }
  if (L.kind === 'flat') { prep(L.pts, ys.length, cell.ox, cell.oz); DECK = ys; layTrack(g, ys.length, hw); DECK = null; return; }      // … the ballast on it
  if (L.k0 === L.k0 || L.k1 === L.k1) { DECK = prepTrack(L, cell, hw, Y_RAIL - Y_FLUSH); layRails(g, DECK.length); }      // (the rails go down to the road)
  else { prep(L.pts, ys.length, cell.ox, cell.oz); DECK = ys; layRails(g, ys.length); }
  if (L.k0 === L.k0 || L.k1 === L.k1) ys = prepTrack(L, cell, hw, 0);
  const n = ys.length;
  DECK = ys;
  layBallast(g, n, hw);
  DECK = null;
  const c = C.luRail, b0 = g.nv, w = SHOULDER * 1.1, nl = 1 / Math.sqrt(1 + 1.21), nu = 1.1 * nl;
  g.use(c);
  for (let s = -1; s <= 1; s += 2) for (let i = 0; i < n; i++) {
    const x = LP[i * 2], z = LP[i * 2 + 1], mx = MXS[i] * s, mz = MZS[i] * s, ml = Math.sqrt(mx * mx + mz * mz) || 1;
    g.v(x + mx * hw, ys[i] + Y_BALLAST, z + mz * hw, mx / ml * nl, nu, mz / ml * nl, c[0], c[1], c[2]);
    g.v(x + mx * (hw + w), ys[i] + Y_BALLAST - SHOULDER, z + mz * (hw + w), mx / ml * nl, nu, mz / ml * nl, c[0], c[1], c[2]);
  }
  for (let q = 0; q < 2; q++) for (let i = 0; i < n - 1; i++) { const k = b0 + (q * n + i) * 2; if (q) { g.tri(k + 1, k, k + 2); g.tri(k + 1, k + 2, k + 3); } else { g.tri(k, k + 1, k + 2); g.tri(k + 2, k + 1, k + 3); } }
}
// What lies in the openings along the tracks (cell.beds: js/beds.js): gravel beds, slopes, retaining walls, tunnel mouths
const PORTAL_H = 5.3;
function buildBeds(g, cell) {
  const B = cell.beds, ox = cell.ox, oz = cell.oz, grass = cell.tw.rural ? C.meadow : C.lawn;
  for (const q of B.quads) {
    if (!q.own) continue;
    const c = q.k === BED ? C.luRail : q.k === GRASS ? grass : C.coping, p = q.p, y = q.y, ax = p[4] - p[0], ay = y[2] - y[0], az = p[5] - p[1], bx = p[6] - p[2], by = y[3] - y[1], bz = p[7] - p[3];
    let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    const l = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (l < 1e-4) continue;
    const up = ny > 0, f = (up ? 1 : -1) / l;
    nx *= f; ny *= f; nz *= f;
    g.use(c);
    const k = g.nv;
    for (let i = 0; i < 4; i++) g.v(p[i * 2] - ox, y[i], p[i * 2 + 1] - oz, nx, ny, nz, c[0], c[1], c[2]);
    if (up) g.quad(k, k + 1, k + 2, k + 3); else g.quad(k, k + 3, k + 2, k + 1);
  }
  const face = (w, a0, a1, b0, b1, c, laid) => {
    if (a1 - a0 < 1e-3 && b1 - b0 < 1e-3) return;
    const a = w.a, b = w.b, k = g.nv, u0 = Math.floor(w.s0 / WALLP), v0 = Math.ceil(a1 / WALLP);
    g.use(c);
    for (let e = 0; e < 2; e++) for (let q = 0; q < 2; q++) {
      const p = e ? b : a, y = e ? (q ? b1 : b0) : q ? a1 : a0, f = q ? 1 : 0.9, i = g.v(p[0] - ox, y, p[1] - oz, w.nx, 0, w.nz, c[0] * f, c[1] * f, c[2] * f);
      if (laid) g.uv(i, (e ? w.s1 : w.s0) / WALLP - u0, v0 - y / WALLP);
    }
    if ((b[0] - a[0]) * w.nz - (b[1] - a[1]) * w.nx > 0) { g.tri(k, k + 2, k + 3); g.tri(k, k + 3, k + 1); } else { g.tri(k, k + 3, k + 2); g.tri(k, k + 1, k + 3); }
  };
  for (const w of B.walls) {
    const a = w.a, b = w.b;
    if (w.k !== PORTAL) { face(w, a[2], a[3], b[2], b[3], C.revet, true); continue; }
    const ma = Math.min(a[3] - 0.5, a[2] + PORTAL_H), mb = Math.min(b[3] - 0.5, b[2] + PORTAL_H);
    face(w, a[2], ma, b[2], mb, C.portal, false);
    face(w, ma, a[3], mb, b[3], C.revet, true);
  }
}
// Where a bridge ends and the way goes on in a slightly other direction a wedge stays open between the two on the outer side
// of the bend: it is filled here, on the ground, or on the bridge where that goes on as another way. p: the deck part, e: which
// of its ends.
function buildBend(g, p, e, cell) {
  const n = p.pts.length >> 1, i = e ? n - 1 : 0, k = e ? n - 2 : 1, x = p.pts[i * 2], z = p.pts[i * 2 + 1], path = p.cls === 'path', up = !p.touch[e];
  let next = null, f = 1, vx = 0, vz = 0;
  for (const rd of cell.roads) for (const q of rd.parts || [rd]) {
    if (q === p || !q.ey === up || q.tunnel || q.elev || q.skip || (q.cls === 'path') !== path || q.cls === 'rail' || q.cls === 'transit') continue;
    const m = q.pts.length >> 1;
    for (let s = 1; s >= -1; s -= 2) {
      const a = s > 0 ? 0 : m - 1, b = s > 0 ? 1 : m - 2;
      if (m < 2 || Math.abs(q.pts[a * 2] - x) > 0.12 || Math.abs(q.pts[a * 2 + 1] - z) > 0.12) continue;
      if (next) return;                                    // (a junction)
      next = q; f = s; vx = q.pts[b * 2] - x; vz = q.pts[b * 2 + 1] - z;
    }
  }
  if (!next || (up && (next.di < p.di || (next.di === p.di && next.s0 < p.s0)))) return;      // (on the bridge: once for the two of them)
  let ux = x - p.pts[k * 2], uz = z - p.pts[k * 2 + 1];
  const lu = Math.sqrt(ux * ux + uz * uz), lv = Math.sqrt(vx * vx + vz * vz);
  if (lu < 1e-3 || lv < 1e-3) return;
  ux /= lu; uz /= lu; vx /= lv; vz /= lv;
  const turn = vx * uz - vz * ux;                          // > 0: to the left
  if (Math.abs(turn) < (up ? 0.01 / (p.width / 2 + p.sidewalk) : 0.01) || ux * vx + uz * vz < 0.5) return;      // (a bridge: no slit of 1 cm)
  const s = turn > 0 ? -1 : 1, own = e ? s : -s, side = s * f, hu = p.width / 2, hv = next.width / 2;
  const su = p.sidewalk && (p.swSide !== 1 || own > 0) ? p.sidewalk : 0, sv = next.sidewalk && (next.swSide !== 1 || side > 0) ? next.sidewalk : 0;
  const at = (dx, dz, w) => [x + dz * s * w - cell.ox, z - dx * s * w - cell.oz], y0 = up ? p.ey[i] : 0;
  const fill = (c, y, P, down) => {
    const base = g.nv;
    g.use(c);
    for (const q of P) g.v(q[0], y + y0, q[1], 0, down ? -1 : 1, 0, c[0], c[1], c[2]);
    for (let q = 1; q + 1 < P.length; q++) {
      const a = (P[q][0] - P[0][0]) * (P[q + 1][1] - P[0][1]) - (P[q + 1][0] - P[0][0]) * (P[q][1] - P[0][1]);
      if (Math.abs(a) < 1e-4) continue;
      if (a < 0 !== !!down) g.tri(base, base + q, base + q + 1); else g.tri(base, base + q + 1, base + q);
    }
  };
  const a0 = at(ux, uz, hu), a1 = at(vx, vz, hv);
  fill(path ? pathColour(next, cell) : roadColour(next), path ? Y_PATH : ROAD_Y[next.cls] || 0.03, [[x - cell.ox, z - cell.oz], a0, a1]);
  if (su || sv) fill(C.sidewalk, Y_SW, [a0, at(ux, uz, hu + su), at(vx, vz, hv + sv), a1]);
  if (!up) return;
  const lip = path ? 0.1 : 0.24, b0 = at(ux, uz, hu + su), b1 = at(vx, vz, hv + sv), c0 = at(ux, uz, hu + su + lip), c1 = at(vx, vz, hv + sv + lip);      // the edge and the underside of the slab
  const top = su || sv ? Y_SW : path ? Y_PATH : ROAD_Y[next.cls] || 0.03, c = C.deckSide, mx = (c0[0] + c1[0]) / 2 + cell.ox - x, mz = (c0[1] + c1[1]) / 2 + cell.oz - z, m = Math.sqrt(mx * mx + mz * mz) || 1;
  fill(C.deck, top, [b0, c0, c1, b1]);
  fill(C.deckUnder, -p.th, [[x - cell.ox, z - cell.oz], c0, c1], true);
  g.use(c);
  const v = (q, h) => g.v(q[0], y0 + h, q[1], mx / m, 0, mz / m, c[0], c[1], c[2]), i0 = v(c0, -p.th), i1 = v(c1, -p.th), i2 = v(c1, top), i3 = v(c0, top);
  if ((c1[0] - c0[0]) * mz - (c1[1] - c0[1]) * mx > 0) { g.tri(i0, i2, i1); g.tri(i0, i3, i2); } else { g.tri(i0, i1, i2); g.tri(i0, i2, i3); }
}
// real surface tag first; untagged hiking paths are earth, untagged footways through woods and parks fine gravel
function pathColour(rd, cell) {
  const n = rd.pts.length >> 1, sub = rd.sub;
  if (cell.areas.length && inArea(cell, rd.pts, n)) return C.pedestrian;    // crossing a paved square: same stone as the square
  if (rd.surface === 'unpaved') return C.pathSoil;
  if (rd.surface !== 'paved') {
    if (sub === 'path' || sub === 'bridleway') return C.pathSoil;
    if (sub === 'cycleway') return C.cycle;
    return cell.green.length && inGreen(cell, rd.pts, n) ? C.pathGravel : C.path;
  }
  return sub === 'cycleway' ? C.cycle : C.path;
}
function buildRoad(g, ge, rd, cell) {
  if (rd.tunnel) return;
  if (rd.parts) {                                          // partly a bridge: each part where it lies
    for (const p of rd.parts) {
      if (!p.ey) { p.len = rd.len; buildRoad(g, ge, p, cell); continue; }
      if (!ge || p.skip) continue;
      const whole = Object.assign({}, p, { parts: null, len: rd.len });
      DECK = p.ey;
      buildRoad(ge, null, whole, cell);
      DECK = null;
      buildSpan(ge, p, cell);
      if (rd.cls !== 'rail' && rd.cls !== 'transit') for (let e = 0; e < 2; e++) buildBend(p.touch[e] ? g : ge, p, e, cell);
    }
    return;
  }
  const n = rd.pts.length >> 1, ox = cell.ox, oz = cell.oz, hw = rd.width / 2, jx = cell.junctionBoxes;
  if (n < 2) return;
  prep(rd.pts, n, ox, oz);
  const cls = rd.cls;
  if (rd.elev) { if (ge) buildDeck(ge, rd, n, hw, cell); return; }
  if (cls === 'rail' || cls === 'transit') { layTrack(g, n, hw); return; }
  if (cls === 'path') {
    const sub = rd.sub;
    const SP = GROUND_PERIOD[GROUND.STRIP];
    if (sub === 'steps') ribbon(g, n, -hw, hw, Y_PATH, C.steps, null, 0, SP, BAND.STEPS * 0.25 + 0.04, BAND.STEPS * 0.25 + 0.21);
    else if (sub === 'pier') ribbon(g, n, -hw, hw, Y_PATH, C.pier, null, 0, SP, BAND.PLANKS * 0.25 + 0.04, BAND.PLANKS * 0.25 + 0.21);
    else if (sub === 'pedestrian') ribbon(g, n, -hw, hw, Y_PATH + 0.004, rd.surface === 'unpaved' ? C.pathGravel : C.pedestrian);
    else ribbon(g, n, -hw, hw, Y_PATH, pathColour(rd, cell));
    return;
  }
  const y = ROAD_Y[cls] || 0.03;
  ribbon(g, n, -hw, hw, y, roadColour(rd));
  if (cls === 'service' || rd.len < 3) return;
  if (cls === 'minor') {
    if (rd.width >= 4.4 * WF && rd.sub !== 'alley') { paint(g, n, hw - 0.5, 0.13, 6, 0, Y_MARK, C.white, jx, ox, oz); paint(g, n, -(hw - 0.5), 0.13, 6, 0, Y_MARK, C.white, jx, ox, oz); }
    return;
  }
  // The markings follow the carriageway this block really has (the tile worker fits it between the frontages), not
  // the class: one lane per ≈ 3 m of width, as on real Japanese streets (lanes are 3.0–3.25 m, 2.75 m at the least).
  if (rd.width < 4.4 * WF) return;                       // a single-track lane carries no lines
  paint(g, n, hw - 0.35, 0.15, 6, 0, Y_MARK, C.white, jx, ox, oz);
  paint(g, n, -(hw - 0.35), 0.15, 6, 0, Y_MARK, C.white, jx, ox, oz);
  if (rd.oneway) {
    const lanes = Math.min(6, Math.max(1, Math.floor((rd.width - 0.45 * WF) / (3 * WF)))), lw = (rd.width - 0.7) / lanes;
    for (let l = 1; l < lanes; l++) paint(g, n, -hw + 0.35 + lw * l, 0.14, 5, 5, Y_MARK, C.white, jx, ox, oz);
  } else if (rd.width >= 5.5 * WF) {                     // two lanes of 2.75 m: room for a centre line
    const per = Math.min(4, Math.max(1, Math.floor((hw - 0.2 * WF) / (2.9 * WF))));   // lanes per direction
    if (per > 1) paint(g, n, 0, 0.18, 6, 0, Y_MARK, C.yellow, jx, ox, oz);
    else if (cls === 'tertiary') paint(g, n, 0, 0.14, 5, 5, Y_MARK, C.white, jx, ox, oz);
    else paint(g, n, 0, 0.16, 6, 0, Y_MARK, C.yellow, jx, ox, oz);
    for (let l = 1; l < per; l++) {
      const o = (hw - 0.35) * l / per;
      paint(g, n, o, 0.14, 5, 5, Y_MARK, C.white, jx, ox, oz);
      paint(g, n, -o, 0.14, 5, 5, Y_MARK, C.white, jx, ox, oz);
    }
  }
}
// The ways on the ground under a viaduct around an absolute point: straight pieces [x, z, ux, uz, length, way]. Only their
// flanks count (no end caps), so ways joined end to end do not see each other.
function waysUnder(ways, x, z, R) {
  const out = [];
  for (const rd of ways) {
    const p = rd.pts, m = R + rd.width / 2 + (rd.sidewalk || 0);
    if (x < rd.x0 - m || x > rd.x1 + m || z < rd.z0 - m || z > rd.z1 + m) continue;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i], az = p[i + 1], ex = p[i + 2] - ax, ez = p[i + 3] - az, l = Math.sqrt(ex * ex + ez * ez);
      if (l < 1e-3) continue;
      const ux = ex / l, uz = ez / l, rx = x - ax, rz = z - az, t = rx * ux + rz * uz, d = rx * uz - rz * ux;
      if (t > -R && t < l + R && d < m && d > -m) out.push(ax, az, ux, uz, l, rd);
    }
  }
  return out;
}
// the buildings of the cell around an absolute point that reach down to the ground
function buildingsUnder(cell, x, z, R) {
  const out = [];
  for (const b of cell.buildings) {
    if (b.minH >= 2.4) continue;
    const r = b.ring;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < r.length; i += 2) { if (r[i] < x0) x0 = r[i]; if (r[i] > x1) x1 = r[i]; if (r[i + 1] < z0) z0 = r[i + 1]; if (r[i + 1] > z1) z1 = r[i + 1]; }
    if (x > x0 - R && x < x1 + R && z > z0 - R && z < z1 + R) out.push(r);
  }
  return out;
}
// Room beside a column that stands at an absolute place, a along (ux, uz) and w across it: −1 when it would stand in a
// carriageway or on a track, 0 in a building, else the widest strip it leaves free of the narrowest pavement or path it
// stands on (99: on none). The 1 m median strip on the right-hand edge of each half of a divided road is free for it.
function columnRoom(S, B, x, z, ux, uz, a, w) {
  let room = 99;
  for (let i = 0; i < S.length; i += 6) {
    const rx = x - S[i], rz = z - S[i + 1], sx = S[i + 2], sz = S[i + 3], l = S[i + 4], rd = S[i + 5];
    const c = Math.abs(ux * sx + uz * sz), q = Math.abs(ux * sz - uz * sx), t = rx * sx + rz * sz, over = t < 0 ? -t : t > l ? t - l : 0;
    if (over > c * a + q * w + 0.4) continue;
    const d = rx * sz - rz * sx, e = q * a + c * w, half = rd.width / 2, cls = rd.cls;      // d > 0 on the left of the way
    if (cls === 'path' || cls === 'service') {
      if ((d > 0 ? d : -d) - e < half - 0.05) room = Math.min(room, Math.max(half - d - e, half + d - e));
      continue;
    }
    const m = d >= 0 ? d : -d, one = d < 0 && rd.swSide === 1;
    if (m - (one ? half - 1 : half) - e < 0.05) return -1;
    const sw = one ? 0 : rd.sidewalk || 0;
    if (sw > 0 && m - e < half + sw - 0.05) room = Math.min(room, Math.max(m - half - e, half + sw - m - e));
  }
  for (let i = 0; i < B.length && room > 0; i++) {
    for (let k = 0; k < 5; k++) { const p = k ? (k & 1 ? a : -a) : 0, q = k ? (k > 2 ? w : -w) : 0; if (pointInRingAbs(B[i], x + ux * p + uz * q, z + uz * p - ux * q)) { room = 0; break; } }
  }
  return room < 0 ? 0 : room;
}
// ---------------------------------------------------------------------------------------------
// Open water: the sheet itself, its banks, railings
// ---------------------------------------------------------------------------------------------
// water level at an absolute position of the cell (NaN: no water there)
function levelUnder(cell, x, z) {
  const W = cell.water;
  for (let i = 0; i < W.length; i++) if (pointInRingAbs(W[i], x, z)) return cell.tw.level(cell.waterBody[i], x, z);
  return NaN;
}
// colour of a body of water: the murky olive of a city river, the algae green of a moat, the grey-blue of the bay, the clear
// green of a reservoir and of a mountain stream
const WATER_COL = {};
function waterColour(k) {
  const c = k.cls === POOL ? 0x58b4cf : k.moat ? 0x47583f : k.cls === SEA ? 0x35505a : k.cls === STILL ? (k.rural && k.area > 60000 ? 0x246254 : 0x465a44)
    : k.rural ? 0x4f7a76 : k.width > 60 ? 0x445a5c : 0x434f3f;
  return WATER_COL[c] || (WATER_COL[c] = col(c));
}
function buildWater(g, cell) {
  const O = cell.opening, ox = cell.ox, oz = cell.oz, lat = cell.lat, looks = new Map();
  const look = (b) => { let k = looks.get(b); if (!k) { k = cell.tw.look(b); k.c = waterColour(k); looks.set(b, k); } return k; };
  // (kept in lr: 50 × the tangent of the angle at which the far bank is seen from the middle of the water)
  const put = (k) => (x, z, y) => { g.rk = Math.max(0, Math.min(255, Math.round(50 * (lat.heightAt(x + ox, z + oz) - y) / Math.max(4, k.width * 0.6)))); const i = g.v(x, y, z, 0, 1, 0, k.c[0], k.c[1], k.c[2]); g.rk = 0; return i; };
  g.use(C.ground); g.av = null;
  for (const s of O.surf) { const f = put(look(s.b)); fillOutline(g, s.ring, s.y, ox, oz, f); waterHem(g, s.ring, s.y, ox, oz, f); }
  for (const q of O.quads) {
    const P = clipRect(q.p, q.y, cell.x0, cell.z0, cell.x1, cell.z1), f = put(look(q.b));
    if (!P) continue;
    let a2 = 0;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) a2 += P[j][0] * P[i][1] - P[i][0] * P[j][1];
    const v = P.map((p) => f(p[0] - ox, p[1] - oz, p[2]));
    for (let i = 1; i + 1 < v.length; i++) if (a2 < 0) g.tri(v[0], v[i], v[i + 1]); else g.tri(v[0], v[i + 1], v[i]);
  }
}
// grass on the banks that the map leaves blank (js/water.js: lawns)
function fillLawns(g, cell) {
  const L = cell.lawns, c = C.lawn, ox = cell.ox, oz = cell.oz;
  g.use(c);
  for (let o = 0; o < L.length; o += 8) for (const T of [[0, 2, 4], [0, 4, 6]]) {
    const P = clipRect([L[o + T[0]], L[o + T[0] + 1], L[o + T[1]], L[o + T[1] + 1], L[o + T[2]], L[o + T[2] + 1]], LAWN_Y, cell.x0, cell.z0, cell.x1, cell.z1);
    if (!P) continue;
    let a2 = 0;
    for (let i = 0, j = P.length - 1; i < P.length; j = i++) a2 += P[j][0] * P[i][1] - P[i][0] * P[j][1];
    if (Math.abs(a2) < 0.02) continue;
    const v = P.map((p) => g.v(p[0] - ox, 0.002, p[1] - oz, 0, 1, 0, c[0], c[1], c[2]));
    for (let i = 1; i + 1 < v.length; i++) if (a2 < 0) g.tri(v[0], v[i], v[i + 1]); else g.tri(v[0], v[i + 1], v[i]);
  }
}
const LAWN_Y = [0, 0, 0];

// Profile of a shore piece: its points and every place where the ground beside it bends — position (absolute), height of the
// ground, water level, length along the shore, and the offset vector towards the land (mitred at corners); BK 1 = a new
// stretch starts there.
let BN = 0, BX = new Float64Array(256), BZ = new Float64Array(256), BY = new Float64Array(256), BW = new Float64Array(256), BS = new Float64Array(256), BMX = new Float64Array(256), BMZ = new Float64Array(256), BK = new Uint8Array(256);
function shoreLine(S, cell) {
  const lat = cell.lat, P = S.P, N = P.length >> 1, i0 = S.i0;
  BN = 0;
  const push = (x, z, w, s, mx, mz, k) => {
    if (BN === BX.length) {
      const up = (a) => { const b = new a.constructor(a.length * 2); b.set(a); return b; };
      BX = up(BX); BZ = up(BZ); BY = up(BY); BW = up(BW); BS = up(BS); BMX = up(BMX); BMZ = up(BMZ); BK = up(BK);
    }
    BX[BN] = x; BZ[BN] = z; BY[BN] = lat.heightAt(x, z); BW[BN] = w; BS[BN] = s; BMX[BN] = mx; BMZ[BN] = mz; BK[BN++] = k;
  };
  // land normal of the piece k → k + 1
  const nx = [0, 0, 0], nz = [0, 0, 0];
  const norm = (k, q) => {
    nx[q] = nz[q] = 0;
    if (k < 0 || k + 1 >= N) return 0;
    const ex = P[k * 2 + 2] - P[k * 2], ez = P[k * 2 + 3] - P[k * 2 + 1], l = Math.sqrt(ex * ex + ez * ez);
    if (l > 1e-6) { nx[q] = ez / l; nz[q] = -ex / l; }
    return l;
  };
  const mitre = (a, b) => {
    let mx = nx[a] + nx[b], mz = nz[a] + nz[b];
    const l = Math.sqrt(mx * mx + mz * mz);
    if (l < 1e-3) return [nx[b], nz[b]];
    mx /= l; mz /= l;
    const f = 1 / Math.max(0.5, mx * nx[b] + mz * nz[b]);
    return [mx * f, mz * f];
  };
  let s = S.s0, joined = false;
  for (let k = 0; k < i0; k++) s += norm(k, 0);
  for (let k = i0; k + 1 < i0 + S.n; k++) {
    norm(k - 1, 0); norm(k + 1, 2);
    const l = norm(k, 1);
    if (l < 1e-6) continue;
    const ax = P[k * 2], az = P[k * 2 + 1], ex = P[k * 2 + 2] - ax, ez = P[k * 2 + 3] - az, T = footLine(lat, ax, az, ax + ex, az + ez);
    if (!T) { joined = false; s += l; continue; }
    const wa = S.lv[k - i0], wb = S.lv[k - i0 + 1], ma = mitre(0, 1), mb = mitre(2, 1);
    for (let q = 0; q < T.length; q++) {
      const t = T[q];
      if (q === 0 && joined && t === 0) continue;
      const m = t <= 0 ? ma : t >= 1 ? mb : null;
      push(ax + ex * t, az + ez * t, wa + (wb - wa) * t, s + l * t, m ? m[0] : nx[1], m ? m[1] : nz[1], q === 0 ? 1 : 0);
    }
    joined = T[T.length - 1] >= 1;
    s += l;
  }
}
// The flat top of a bank, a little below the ground that lies on it: it shows where the edge of the ground is rounded at a corner
// (js/opening.js), and where two waters come so close together that no ground is left between them. On a slope it falls off
// towards the land, or it would come through the ground between two of its points.
// (rim: the wall stands up to BT there, with a flat coping)
const TOPW = 0.5;
function bankTop(g, cell, c, laid, rim, tone) {
  const ox = cell.ox, oz = cell.oz, lat = cell.lat;
  g.use(c);
  for (let i = 1; i < BN; i++) {
    if (BK[i]) continue;
    if (tone) g.use(c = tone[i]);
    const base = g.nv, u0 = Math.floor(BS[i - 1] / WALLP);
    for (let k = i - 1; k <= i; k++) for (let e = 0; e < 2; e++) {
      const o = e ? TOPW : rim ? -FRONT : 0, x = BX[k] + BMX[k] * o, z = BZ[k] + BMZ[k] * o, h = e ? lat.heightAt(x, z) : 0, y = rim && BT[k] - BY[k] > 0.02 ? BT[k] : e ? Math.min(h, BY[k]) - 0.04 - Math.min(0.4, 0.7 * Math.abs(h - BY[k])) : BY[k] - 0.01;
      const v = g.v(x - ox, y, z - oz, 0, 1, 0, c[0], c[1], c[2]);
      if (laid) g.uv(v, BS[k] / WALLP - u0, TOPW * e / WALLP);
    }
    g.tri(base, base + 2, base + 3); g.tri(base, base + 3, base + 1);
    if (!rim || (BT[i - 1] - BY[i - 1] <= 0.02 && BT[i] - BY[i] <= 0.02)) continue;
    const b = g.nv;                                        // (its face towards the land)
    for (let k = i - 1; k <= i; k++) for (let e = 0; e < 2; e++) {
      const x = BX[k] + BMX[k] * TOPW, z = BZ[k] + BMZ[k] * TOPW, l = Math.sqrt(BMX[k] * BMX[k] + BMZ[k] * BMZ[k]) || 1, h = lat.heightAt(x, z), t = BT[k] - BY[k] > 0.02 ? BT[k] : h - 0.05, y = e ? Math.min(h, t) - 0.12 : t;
      const v = g.v(x - ox, y, z - oz, BMX[k] / l, 0, BMZ[k] / l, c[0], c[1], c[2]);
      if (laid) g.uv(v, BS[k] / WALLP - u0, 1 - (y - BY[k]) / WALLP);
    }
    g.tri(b, b + 2, b + 3); g.tri(b, b + 3, b + 1);
  }
}
// The upper edge of a stone wall. Where a slope comes down to it, the ground beside it rises and falls a little from one square
// of the surface to the next; the wall stands up to an even line above that, at most RIM higher than the ground.
const RIM = 0.6, FRONT = 0.08, RIMS = new WeakMap();      // (FRONT: how far it stands out in front of the edge of the ground, or that would show on it as a line)
let BT = new Float64Array(256);
function rimLine(S, cell) {
  if (BT.length < BX.length) BT = new Float64Array(BX.length);
  let T = RIMS.get(S.P);
  if (!T) RIMS.set(S.P, T = evenLine(S.P, cell.lat));
  const m = T.length;
  for (let i = 0; i < BN; i++) {
    const t = Math.max(0, Math.min(m - 1.001, BS[i] - S.s0)), q = Math.floor(t), y = m > 1 ? T[q] + (T[q + 1] - T[q]) * (t - q) : BY[i];
    BT[i] = BY[i] + Math.max(0, Math.min(RIM, y - BY[i])) * Math.min(1, t / 4, (m - 1.001 - t) / 4);        // (nothing at the ends: the next cell knows only its own part)
  }
}
// an even line over the heights along P, one value per metre
function evenLine(P, lat) {
  const N = P.length >> 1, c = new Float64Array(N);
  for (let i = 1; i < N; i++) c[i] = c[i - 1] + Math.sqrt((P[i * 2] - P[i * 2 - 2]) ** 2 + (P[i * 2 + 1] - P[i * 2 - 1]) ** 2);
  const L = c[N - 1], m = Math.floor(L) + 1, h = new Float64Array(m), B = new Float64Array(m), r = new Float64Array(m), d = new Float64Array(m);
  for (let q = 0, k = 0; q < m; q++) {
    while (k < N - 2 && c[k + 1] < q) k++;
    const f = c[k + 1] > c[k] ? Math.min(1, (q - c[k]) / (c[k + 1] - c[k])) : 0;
    h[q] = lat.heightAt(Math.max(lat.x0, Math.min(lat.x1, P[k * 2] + (P[k * 2 + 2] - P[k * 2]) * f)), Math.max(lat.z0, Math.min(lat.z1, P[k * 2 + 1] + (P[k * 2 + 3] - P[k * 2 + 1]) * f)));
  }
  // what stands out of the mean over 10 m to either side: its hollows up to 16 m long are filled
  const mean = (a, q, w) => { const n = Math.min(w, q, m - 1 - q); let s = 0, t = 0; for (let i = -n; i <= n; i++) { const v = n + 1 - Math.abs(i); s += v * a[q + i]; t += v; } return s / t; };
  const over = (a, q, w, f) => { let v = a[q]; for (let i = Math.max(0, q - w); i <= Math.min(m - 1, q + w); i++) v = f(v, a[i]); return v; };
  for (let q = 0; q < m; q++) { B[q] = mean(h, q, 10); r[q] = h[q] - B[q]; }
  for (let q = 0; q < m; q++) d[q] = over(r, q, 8, Math.max);
  for (let q = 0; q < m; q++) r[q] = over(d, q, 8, Math.min);
  for (let q = 0; q < m; q++) h[q] = B[q] + mean(r, q, 3);
  return h;
}
const ROWY = new Float64Array(4), ROWF = [[1, 1, 1], [0.93, 0.93, 0.92], [0.56, 0.61, 0.47], [0.5, 0.56, 0.42]];
const WALLP = 6;   // metres per repeat of the wall textures
// the step between two waters (S.top, S.lv: the level of the higher and of the lower one)
function buildStep(g, S, cell) {
  const p = S.p, c = cell.tw.rural ? C.bankGravel : C.revet;
  g.use(c);
  let s = 0;
  for (let k = 0; k + 1 < S.n; k++) {
    const ax = p[k * 2], az = p[k * 2 + 1], ex = p[k * 2 + 2] - ax, ez = p[k * 2 + 3] - az, l = Math.sqrt(ex * ex + ez * ez), T = l > 1e-5 ? footLine(cell.lat, ax, az, ax + ex, az + ez) : null;
    if (T) {
      const base = g.nv, u0 = Math.floor(s / WALLP), v0 = Math.ceil(S.top[k] / WALLP);
      for (const t of [T[0], T[T.length - 1]]) {
        const w = S.lv[k] + (S.lv[k + 1] - S.lv[k]) * t, top = Math.max(S.top[k] + (S.top[k + 1] - S.top[k]) * t, w - 0.5);
        for (let q = 0; q < 2; q++) {
          const y = q ? Math.min(w, top) - 0.6 : top, f = ROWF[q ? 2 : 1], v = g.v(ax + ex * t - cell.ox, y, az + ez * t - cell.oz, -ez / l, 0, ex / l, c[0] * f[0], c[1] * f[1], c[2] * f[2]);
          g.uv(v, (s + l * t) / WALLP - u0, v0 - y / WALLP);
        }
      }
      g.tri(base + 1, base + 3, base + 2); g.tri(base + 1, base + 2, base);
    }
    s += l;
  }
}
// The rim of a pool or a fountain basin (profile from shoreLine): a low kerb all around, higher where the ground lies below the water
const KERB_W = 0.3;
function poolRim(g, cell) {
  const ox = cell.ox, oz = cell.oz, c = C.poolWall, k = C.coping, top = (i) => Math.max(BY[i] + 0.1, BW[i] + 0.12);
  for (let i = 1; i < BN; i++) {
    if (BK[i]) continue;
    const a = i - 1, ex = BX[i] - BX[a], ez = BZ[i] - BZ[a], l = Math.sqrt(ex * ex + ez * ez);
    if (l < 1e-5) continue;
    const nx = -ez / l, nz = ex / l, ya = top(a), yb = top(i);
    const quad = (col, f, o0, h0, h1, o1, h2, h3, mx, my, mz) => {
      const b = g.nv;
      g.use(col);
      for (const [q, o, y] of [[a, o0, h0], [i, o0, h1], [i, o1, h2], [a, o1, h3]]) g.v(BX[q] + BMX[q] * o - ox, y, BZ[q] + BMZ[q] * o - oz, mx, my, mz, col[0] * f, col[1] * f, col[2] * f);
      g.tri(b, b + 1, b + 2); g.tri(b, b + 2, b + 3);
    };
    quad(c, 1, 0, BW[a] - 0.6, BW[i] - 0.6, 0, yb, ya, nx, 0, nz);                        // towards the water
    quad(k, 1, 0, ya, yb, KERB_W, yb, ya, 0, 1, 0);                                        // its top
    quad(k, 0.85, KERB_W, ya, yb, KERB_W, BY[i] - 0.5, BY[a] - 0.5, -nx, 0, -nz);          // towards the land
  }
}
const TURN = 0.4;
function buildShore(g, S, cell) {
  if (S.face === FACE.WEIR) { buildStep(g, S, cell); return; }
  shoreLine(S, cell);
  const ox = cell.ox, oz = cell.oz, F = S.face;
  if (S.rail) { bankRailing(g, cell); return; }
  if (F === FACE.CONCRETE || F === FACE.STONE || F === FACE.POOL) {
    const c = F === FACE.STONE ? C.masonry : F === FACE.POOL ? C.poolWall : C.revet, laid = c.mt >= ALIGNED || F !== FACE.POOL;
    const rim = F === FACE.STONE, out = rim ? FRONT : 0;
    if (rim) rimLine(S, cell);
    if (F === FACE.POOL) { poolRim(g, cell); return; }
    bankTop(g, cell, c, laid, rim);
    g.use(c);
    for (let i = 1; i < BN; i++) {
      if (BK[i]) continue;
      const a = i - 1, ex = BX[i] - BX[a], ez = BZ[i] - BZ[a], l = Math.sqrt(ex * ex + ez * ez);
      if (l < 1e-5) continue;
      const nx = -ez / l, nz = ex / l, base = g.nv, u0 = Math.floor(BS[a] / WALLP), v0 = Math.ceil(BY[a] / WALLP);
      for (let e = 0; e < 2; e++) {
        const k = e ? i : a, w = BW[k], top = Math.max(rim ? BT[k] : BY[k], w + 0.05), h = top - w;
        ROWY[0] = top; ROWY[1] = w + Math.min(1, h * 0.5); ROWY[2] = w + Math.min(0.3, h * 0.25); ROWY[3] = w - 0.6;
        for (let q = 0; q < 4; q++) {
          const f = ROWF[q], v = g.v(BX[k] - BMX[k] * out - ox, ROWY[q], BZ[k] - BMZ[k] * out - oz, nx, 0, nz, c[0] * f[0], c[1] * f[1], c[2] * f[2]);
          if (laid) g.uv(v, BS[k] / WALLP - u0, v0 - ROWY[q] / WALLP);
        }
      }
      for (let q = 0; q < 3; q++) { const t0 = base + q, b0 = t0 + 1, t1 = t0 + 4, b1 = t0 + 5; g.tri(b0, b1, t1); g.tri(b0, t1, t0); }
    }
    // At its ends it turns into the land: the same shore in the next map tile, or the wall of another body of water, begins
    // up to a hand's breadth to the side of it.
    if (BN > 1 && Math.abs(BX[0] - BX[BN - 1]) + Math.abs(BZ[0] - BZ[BN - 1]) > 0.02) for (let k = 0; k < BN; k++) {
      const first = !k || BK[k] === 1, last = k + 1 === BN || BK[k + 1] === 1;
      if (first === last) continue;
      const w = BW[k], top = Math.max(rim ? BT[k] : BY[k], w + 0.05) - 0.02, ax = BX[k] - BMX[k] * out - ox, az = BZ[k] - BMZ[k] * out - oz, bx = BX[k] + BMX[k] * TURN - ox, bz = BZ[k] + BMZ[k] * TURN - oz;
      for (let e = 0; e < 2; e++) {
        const s = e ? 1 : -1, nx = BMZ[k] * s, nz = -BMX[k] * s, base = g.nv, u = Math.floor(BS[k] / WALLP), v0 = Math.ceil(top / WALLP);
        for (const [x, z, y, f, a] of [[ax, az, top, 0, 0], [bx, bz, top, 0, TURN], [bx, bz, w - 0.6, 3, TURN], [ax, az, w - 0.6, 3, 0]]) {
          const v = g.v(x, y, z, nx, 0, nz, c[0] * ROWF[f][0], c[1] * ROWF[f][1], c[2] * ROWF[f][2]);
          if (laid) g.uv(v, (BS[k] + a) / WALLP - u, v0 - y / WALLP);
        }
        if (e) { g.tri(base, base + 2, base + 1); g.tri(base, base + 3, base + 2); } else { g.tri(base, base + 1, base + 2); g.tri(base, base + 2, base + 3); }
      }
    }
    return;
  }
  // a natural shore: the ground goes on down into the water
  const wide = cell.tw.width(S.b), c = F === FACE.SAND ? C.bankSand : F === FACE.GRAVEL || F === FACE.ROCK ? C.bankGravel : C.bankEarth, room = Math.max(0.5, wide * 0.22);
  // (where a wall takes over it draws in to a vertical face, so that nothing gapes between the two)
  const end = (s) => Math.max(0, Math.min(1, (s - S.t0) / TAPER, (S.t1 - s) / TAPER));
  const reach = (h) => Math.min(room, F === FACE.SAND ? Math.min(9, 7 * h + 1) : F === FACE.GRAVEL ? Math.min(4, 2.2 * h + 0.8) : Math.min(2.5, 1.4 * h + 0.6));
  if (cell.tw.rural && F !== FACE.SAND) {
    // (where another water cuts it off, the foot of the slope runs back to the corner)
    hillBank(g, S, cell, c, (k, h) => {
      const d = S.room ? Math.min(S.room(BX[k], BZ[k]), h + 0.3) : F === FACE.ROCK ? Math.min(room, 0.6 * h + 0.3) : Math.max(reach(h), Math.min(room, h + 0.3)), s = BS[k], l = Math.max(TAPER, d);
      return d * Math.max(0, Math.min(1, (s - S.t0) / l, (S.t1 - s) / l));
    });
    return;
  }
  bankTop(g, cell, c, false);
  g.use(c);
  for (let i = 1; i < BN; i++) {
    if (BK[i]) continue;
    const a = i - 1, ex = BX[i] - BX[a], ez = BZ[i] - BZ[a], l = Math.sqrt(ex * ex + ez * ez);
    if (l < 1e-5) continue;
    const base = g.nv, wx = -ez / l, wz = ex / l;
    for (let e = 0; e < 2; e++) {
      const k = e ? i : a, w = BW[k], h = Math.max(0.1, BY[k] - w), d = reach(h) * end(BS[k]), q = Math.sqrt(d * d + h * h), ny = d / q, nh = h / q, x = BX[k] - ox, z = BZ[k] - oz;
      g.v(x, w + h, z, wx * nh, ny, wz * nh, c[0], c[1], c[2]);
      g.v(x - BMX[k] * d * 0.85, w + h * 0.15, z - BMZ[k] * d * 0.85, wx * nh, ny, wz * nh, c[0] * 0.72, c[1] * 0.72, c[2] * 0.7);
      g.v(x - BMX[k] * d * 1.25, w - 0.35, z - BMZ[k] * d * 1.25, wx * nh, ny, wz * nh, c[0] * 0.5, c[1] * 0.52, c[2] * 0.46);
    }
    for (let q = 0; q < 2; q++) { const t0 = base + q, b0 = t0 + 1, t1 = t0 + 3, b1 = t0 + 4; g.tri(b0, b1, t1); g.tri(b0, t1, t0); }
  }
}
// what grows on the ground at a place in the hills: the colour of the topmost green there
function groundTone(cell, x, z) {
  let c = C.meadow;
  for (const gr of cell.green) { if (gr.kind !== 'wood' && c !== C.meadow) continue; if (pointInRingAbs(gr.ring, x, z)) { c = GREEN_COL[gr.tone] || C.grass; if (gr.kind === 'wood') break; } }
  return c;
}
// A bank in the hills: a slope, overgrown above, stones at the water. reach(k, h): how far it comes forward at point k, h its height.
function hillBank(g, S, cell, c, reach) {
  const ox = cell.ox, oz = cell.oz, tone = [];
  for (let k = 0, s = -Infinity; k < BN; k++) {        // (looked up every few metres)
    if (BK[k] || BS[k] - s > 6) { s = BS[k]; tone[k] = groundTone(cell, BX[k] + BMX[k], BZ[k] + BMZ[k]); } else tone[k] = tone[k - 1];
  }
  bankTop(g, cell, C.meadow, false, false, tone);
  for (let i = 1; i < BN; i++) {
    if (BK[i]) continue;
    const a = i - 1, ex = BX[i] - BX[a], ez = BZ[i] - BZ[a], l = Math.sqrt(ex * ex + ez * ez);
    if (l < 1e-5) continue;
    const wx = -ez / l, wz = ex / l;
    for (let part = 0; part < 2; part++) {
      const m = part ? c : tone[i], base = g.nv;
      g.use(m);
      for (let e = 0; e < 2; e++) {
        const k = e ? i : a, w = BW[k], h = Math.max(0.1, BY[k] - w), d = reach(k, h), q = Math.sqrt(d * d + h * h), ny = d / q, nh = h / q, x = BX[k] - ox, z = BZ[k] - oz;
        const row = (f, y, s) => g.v(x - BMX[k] * d * f, y, z - BMZ[k] * d * f, wx * nh, ny, wz * nh, m[0] * s, m[1] * s, m[2] * s);
        if (part) { row(0.5, w + h * 0.52, 0.9); row(0.85, w + h * 0.15, 0.78); row(1.25, w - 0.35, 0.55); } else { row(0, w + h, 1); row(0.5, w + h * 0.52, 0.86); }
      }
      const n = part ? 3 : 2;
      for (let q = 0; q + 1 < n; q++) { const t0 = base + q, b0 = t0 + 1, t1 = t0 + n, b1 = t1 + 1; g.tri(b0, b1, t1); g.tri(b0, t1, t0); }
    }
  }
}
// A straight piece of steel railing between two foot points (local x / z, absolute y); sa, sb: its place along the whole
// railing, which puts the posts (every 2 m) of successive pieces in one rhythm.
const POST = 2;
function railPiece(g, ax, ay, az, bx, by, bz, sa, sb, H, c) {
  const dx = bx - ax, dz = bz - az, l = Math.sqrt(dx * dx + dz * dz);
  if (l < 0.02) return;
  const ux = dx / l, uz = dz / l, nx = uz, nz = -ux, r = c[0], gg = c[1], b = c[2], dy = (by - ay) / l;
  g.use(c);
  const strip = (o, h0, h1, s) => {               // vertical strip at side offset o, seen from side s
    const x0 = ax + nx * o, z0 = az + nz * o, x1 = bx + nx * o, z1 = bz + nz * o;
    const p = g.v(x0, ay + h0, z0, nx * s, 0, nz * s, r, gg, b), q = g.v(x1, by + h0, z1, nx * s, 0, nz * s, r, gg, b), u = g.v(x1, by + h1, z1, nx * s, 0, nz * s, r, gg, b), v = g.v(x0, ay + h1, z0, nx * s, 0, nz * s, r, gg, b);
    if (s > 0) { g.tri(q, p, v); g.tri(q, v, u); } else { g.tri(p, q, u); g.tri(p, u, v); }
  };
  for (let q = 1; q <= 3; q++) { const h = H * (0.06 + q * 0.22); strip(0, h, h + 0.03, 1); strip(0, h, h + 0.03, -1); }
  strip(0.035, H - 0.06, H, 1); strip(-0.035, H - 0.06, H, -1);
  const t0 = g.v(ax - nx * 0.035, ay + H, az - nz * 0.035, 0, 1, 0, r, gg, b), t1 = g.v(ax + nx * 0.035, ay + H, az + nz * 0.035, 0, 1, 0, r, gg, b);
  const t2 = g.v(bx - nx * 0.035, by + H, bz - nz * 0.035, 0, 1, 0, r, gg, b), t3 = g.v(bx + nx * 0.035, by + H, bz + nz * 0.035, 0, 1, 0, r, gg, b);
  g.tri(t1, t0, t2); g.tri(t1, t2, t3);
  const w = 0.028;
  for (let k = Math.ceil(sa / POST - 1e-6); k * POST < sb - 1e-6; k++) {
    const t = (k * POST - sa) / (sb - sa) * l, x = ax + ux * t, z = az + uz * t, y = ay + dy * t;
    for (let q = 0; q < 4; q++) {
      const fx = q === 0 ? nx : q === 1 ? ux : q === 2 ? -nx : -ux, fz = q === 0 ? nz : q === 1 ? uz : q === 2 ? -nz : -uz, sx = fz, sz = -fx;   // face normal, and its left
      const p0 = g.v(x + (fx + sx) * w, y - 0.05, z + (fz + sz) * w, fx, 0, fz, r, gg, b), p1 = g.v(x + (fx - sx) * w, y - 0.05, z + (fz - sz) * w, fx, 0, fz, r, gg, b);
      const p2 = g.v(x + (fx - sx) * w, y + H - 0.03, z + (fz - sz) * w, fx, 0, fz, r, gg, b), p3 = g.v(x + (fx + sx) * w, y + H - 0.03, z + (fz + sz) * w, fx, 0, fz, r, gg, b);
      g.tri(p0, p1, p2); g.tri(p0, p2, p3);
    }
  }
}
// the railing's paint changes from district to district
function railColour(x, z) { return RAIL_COL[hash2(Math.floor(x / 900) * 7.3, Math.floor(z / 900) * 3.1) % RAIL_COL.length]; }
const RAIL_DROP = 1.2, RAIL_H = 1.05, COPE_H = 0.1, COPE_W = 0.3;
// does the land behind the edge of a wall rise steeply at point i of the profile?
function steep(cell, i) {
  const x = BX[i] + BMX[i] * 3, z = BZ[i] + BMZ[i] * 3;
  return x >= cell.x0 && x <= cell.x1 && z >= cell.z0 && z <= cell.z1 && cell.lat.heightAt(x, z) - BY[i] > 1.2;
}
// along the edge of a river wall (profile from shoreLine): a concrete coping with a railing on it, where the drop is deep
function bankRailing(g, cell) {
  const ox = cell.ox, oz = cell.oz;
  for (let i = 1; i < BN; i++) {
    const a = i - 1;
    if (BK[i] || BY[a] - BW[a] < RAIL_DROP || BY[i] - BW[i] < RAIL_DROP) continue;
    if (steep(cell, a) && steep(cell, i)) continue;        // (nobody walks along the foot of a slope)
    const ex = BX[i] - BX[a], ez = BZ[i] - BZ[a], l = Math.sqrt(ex * ex + ez * ez);
    if (l < 1e-4) continue;
    const c = C.coping, nx = ez / l, nz = -ex / l, at = (k, o, y) => [BX[k] - ox + BMX[k] * o, y, BZ[k] - oz + BMZ[k] * o];
    g.use(c);
    const quad = (p, q, u, v, x, y, z) => { const i0 = g.v(p[0], p[1], p[2], x, y, z, c[0], c[1], c[2]), i1 = g.v(q[0], q[1], q[2], x, y, z, c[0], c[1], c[2]), i2 = g.v(u[0], u[1], u[2], x, y, z, c[0], c[1], c[2]), i3 = g.v(v[0], v[1], v[2], x, y, z, c[0], c[1], c[2]); g.quad(i0, i1, i2, i3); };
    const ya = BY[a], yb = BY[i], o0 = -0.03, o1 = COPE_W;
    quad(at(a, o0, ya - 0.08), at(i, o0, yb - 0.08), at(i, o0, yb + COPE_H), at(a, o0, ya + COPE_H), -nx, 0, -nz);       // towards the water
    quad(at(i, o1, yb - 0.1), at(a, o1, ya - 0.1), at(a, o1, ya + COPE_H), at(i, o1, yb + COPE_H), nx, 0, nz);           // towards the land
    quad(at(a, o1, ya + COPE_H), at(a, o0, ya + COPE_H), at(i, o0, yb + COPE_H), at(i, o1, yb + COPE_H), 0, 1, 0);       // top
    const p = at(a, 0.13, ya + COPE_H), q = at(i, 0.13, yb + COPE_H);
    railPiece(g, p[0], p[1], p[2], q[0], q[1], q[2], BS[a], BS[i], RAIL_H, railColour(BX[a], BZ[a]));
  }
}

// ---------------------------------------------------------------------------------------------
// Bridges: what carries a way over water or over a dip (js/water.js: decks; js/world.js: _decks)
// ---------------------------------------------------------------------------------------------
const PARA_H = 1.05;
function strHash(t) { let h = 2166136261; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); h ^= h >>> 13; return h >>> 0; }
// open air or water below a point beside a deck of height y
function dropBeside(cell, x, z, y) {
  if (inAnyRing(cell.water, x, z)) return true;
  if ((x < cell.x0 || x > cell.x1 || z < cell.z0 || z > cell.z1) && cell.tw.inWater(x, z)) return true;
  return y - cell.lat.heightAt(x, z) > 0.6;
}
// does deck part p lie on a bridge that is mapped as an area, over its full width? (That one has the slab and the railings.)
function onPlate(cell, p, hw) {
  const q = p.pts, y = p.ey;
  for (let i = 0; i + 1 < y.length; i++) {
    const dx = q[i * 2 + 2] - q[i * 2], dz = q[i * 2 + 3] - q[i * 2 + 1], l = Math.sqrt(dx * dx + dz * dz), x = (q[i * 2] + q[i * 2 + 2]) / 2, z = (q[i * 2 + 1] + q[i * 2 + 3]) / 2;
    if (l > 0.02) for (let s = -1; s <= 1; s += 2) if (!(Math.abs(cell.tw.plateAt(x + dz / l * hw * s, z - dx / l * hw * s) - (y[i] + y[i + 1]) / 2) < 0.4)) return false;
  }
  return true;
}
/**
 * The structure of one deck part p (its surface is drawn by buildRoad / buildWalk): slab with sides, underside and ends, and
 * along its open edges a parapet or a railing — none where another deck goes on beside it (a median, a footway). Here is
 * where the real structure of a bridge belongs once it is known: girders, arches, piers under p.pts at the heights p.ey.
 */
function buildSpan(g, p, cell) {
  const n = p.pts.length >> 1, ox = cell.ox, oz = cell.oz, hw = p.width / 2, ys = p.ey, th = p.th;
  const rail = p.cls === 'rail' || p.cls === 'transit', path = p.cls === 'path', l = hw + p.sidewalk, r = p.swSide === 1 ? hw : l;
  const lip = path ? 0.1 : rail ? RAIL_LIP : 0.24, road = path ? Y_PATH : rail ? 0 : ROAD_Y[p.cls] || 0.03, tl = p.sidewalk > 0 ? Y_SW : road, tr = p.swSide === 1 ? road : tl;
  if (n < 2 || (path && onPlate(cell, p, hw))) return;
  prep(p.pts, n, ox, oz);
  ribbonDown(g, n, -r - lip, l + lip, C.deckUnder, ys, -th);
  wallStrip(g, n, l + lip, 0, 0, 1, C.deckSide, ys, -th, tl);
  wallStrip(g, n, -r - lip, 0, 0, -1, C.deckSide, ys, -th, tr);
  ribbon(g, n, l, l + lip, 0, C.deck, ys, tl);
  ribbon(g, n, -r - lip, -r, 0, C.deck, ys, tr);
  const c = C.deckSide, ct = C.deck;
  for (let e = 0; e < 2; e++) {                    // the ends of the slab
    const i = e ? n - 1 : 0, k = e ? n - 2 : 0, dx = LP[k * 2 + 2] - LP[k * 2], dz = LP[k * 2 + 3] - LP[k * 2 + 1], L = Math.sqrt(dx * dx + dz * dz);
    if (L < 1e-3) continue;
    const f = e ? 1 : -1, ux = dx / L * f, uz = dz / L * f, lx = dz / L, lz = -dx / L, x = LP[i * 2], z = LP[i * 2 + 1], y = ys[i], a = -r - lip, b = l + lip;
    const face = (a, b, y0, ya, yb, nx, ny, nz, c) => {
      if (b - a < 0.01) return;
      g.use(c);
      const p0 = g.v(x + lx * a, y - y0, z + lz * a, nx, ny, nz, c[0], c[1], c[2]), p1 = g.v(x + lx * b, y - y0, z + lz * b, nx, ny, nz, c[0], c[1], c[2]);
      const p2 = g.v(x + lx * b, y + yb, z + lz * b, nx, ny, nz, c[0], c[1], c[2]), p3 = g.v(x + lx * a, y + ya, z + lz * a, nx, ny, nz, c[0], c[1], c[2]);
      if (e) { g.tri(p0, p1, p2); g.tri(p0, p2, p3); } else { g.tri(p1, p0, p3); g.tri(p1, p3, p2); }
    };
    if (!p.touch[e]) { face(a, b, th, tr, tl, ux, 0, uz, c); continue; }
    if (rail) continue;
    // where it runs into the ground: the ground may be a little lower at some place across the road. Its edge there looks like the road.
    const T = 0.3, w = path ? C.path : C.sidewalk;
    face(-hw, hw, T, road, road, 0, 1, 0, path ? w : roadColour(p));
    face(hw, b, T, tl, tl, 0, 1, 0, w);
    face(a, -hw, T, tr, tr, 0, 1, 0, w);
  }
  if (rail || p.sub === 'pier' || p.sub === 'platform') return;
  const h = strHash((p.name || '') + '|' + p.cls + '|' + (p.name ? '' : p.sub)), big = p.cls === 'motorway' || p.cls === 'trunk' || p.cls === 'primary' || p.cls === 'secondary';
  const solid = !path && h % 100 < (big ? 55 : 30), rc = RAIL_COL[(h >>> 8) % RAIL_COL.length];
  let arc = p.s0;
  for (let i = 0; i < n - 1; i++) {
    const L = CUM[i + 1] - CUM[i];
    if (L < 0.02) { arc += L; continue; }
    const dx = (LP[i * 2 + 2] - LP[i * 2]) / L, dz = (LP[i * 2 + 3] - LP[i * 2 + 1]) / L, m = Math.max(1, Math.ceil(L / 5));
    for (let s = 1; s >= -1; s -= 2) {
      const e = s > 0 ? l : r, nx = dz * s, nz = -dx * s, top = s > 0 ? tl : tr;
      let from = -1;
      for (let q = 0; q <= m; q++) {
        let open = false;
        if (q < m) {
          const t = (q + 0.5) / m, x = LP[i * 2] + dx * L * t + ox, z = LP[i * 2 + 1] + dz * L * t + oz, y = ys[i] + (ys[i + 1] - ys[i]) * t;
          open = dropBeside(cell, x + nx * (e + 0.5), z + nz * (e + 0.5), y);
          for (const o of p.swSide === 1 && s < 0 ? [0.4, 2.5, 5, 8] : [0.4, 2.5]) open = open && !cell.tw.beside(p.di, x + nx * (e + o), z + nz * (e + o), y, 0.1);
        }
        if (open) { if (from < 0) from = q; continue; }
        if (from < 0) continue;
        const t0 = from / m, t1 = q / m;
        from = -1;
        // the edge from t0 to t1 (offset vectors run from mitre to mitre)
        const at = (t, o, y) => { const mx = MXS[i] + (MXS[i + 1] - MXS[i]) * t, mz = MZS[i] + (MZS[i + 1] - MZS[i]) * t; return [LP[i * 2] + dx * L * t + mx * s * o, ys[i] + (ys[i + 1] - ys[i]) * t + y, LP[i * 2 + 1] + dz * L * t + mz * s * o]; };
        if (path) {
          const a = at(t0, e + 0.04, top), b = at(t1, e + 0.04, top);
          railPiece(g, a[0], a[1], a[2], b[0], b[1], b[2], arc + L * t0, arc + L * t1, 1.1, rc);
          continue;
        }
        const H = top + (solid ? PARA_H : 0.2);
        const quad = (a, b, d, f, x, y, z, k) => { const i0 = g.v(a[0], a[1], a[2], x, y, z, k[0], k[1], k[2]), i1 = g.v(b[0], b[1], b[2], x, y, z, k[0], k[1], k[2]), i2 = g.v(d[0], d[1], d[2], x, y, z, k[0], k[1], k[2]), i3 = g.v(f[0], f[1], f[2], x, y, z, k[0], k[1], k[2]); if (s > 0) g.quad(i0, i1, i2, i3); else g.quad(i3, i2, i1, i0); };
        g.use(c);
        quad(at(t0, e, top), at(t1, e, top), at(t1, e, H), at(t0, e, H), -nx, 0, -nz, c);                                   // towards the way
        quad(at(t1, e + lip, top - 0.02), at(t0, e + lip, top - 0.02), at(t0, e + lip, H), at(t1, e + lip, H), nx, 0, nz, c);     // outside
        g.use(ct);
        quad(at(t0, e, H), at(t1, e, H), at(t1, e + lip, H), at(t0, e + lip, H), 0, 1, 0, ct);
        g.use(c);
        if (t0 > 0 || i === 0) quad(at(t0, e + lip, top), at(t0, e, top), at(t0, e, H), at(t0, e + lip, H), -dx, 0, -dz, c);
        if (t1 < 1 || i === n - 2) quad(at(t1, e, top), at(t1, e + lip, top), at(t1, e + lip, H), at(t1, e, H), dx, 0, dz, c);
        if (!solid) {
          const a = at(t0, e + lip / 2, H), b = at(t1, e + lip / 2, H);
          railPiece(g, a[0], a[1], a[2], b[0], b[1], b[2], arc + L * t0, arc + L * t1, PARA_H - 0.2, rc);
        }
      }
    }
    arc += L;
  }
}
// a pier or terrace over water: a level plate with its sides, and a railing along the water unless boats moor there. Or a bridge
// that is mapped as an area (ar.carried): pieces that are plane, at the height of the way along it, with an underside
function buildPlate(g, ar, cell) {
  const Q = ar.carried;
  if (!Q) { platePiece(g, ar, cell, ar.ring, () => ar.y, null, 0); return; }
  for (const p of Q.parts) platePiece(g, ar, cell, p.ring, Q.at, (x, z) => { const s = Q.arc(x, z); return Math.abs(s - p.a) < 0.02 ? 1 : Math.abs(s - p.b) < 0.02 ? 2 : 0; }, Q.th);
}
// at(x, z): its height; cutAt(x, z): 1, 2 on the line where the piece was cut from the one before or after it, else 0; th: thickness (0: what there is room for)
function platePiece(g, ar, cell, ring, at, cutAt, th) {
  const n = ring.length >> 1, ox = cell.ox, oz = cell.oz, c = ar.kind === 'pier' ? C.pierArea : C.pedestrian, cs = C.deckSide, cu = C.deckUnder, E = 1e-3;
  const own = th ? 0 : levelUnder(cell, ring[0], ring[1]), t = th || Math.max(DECK_MIN, own === own ? Math.min(0.5, ar.y - own - 0.3) : 0.5);
  g.use(c); g.rk = layerRank(Y_AREA);
  fillOutline(g, ring, null, ox, oz, (x, z) => g.v(x, at(x + ox, z + oz) + Y_AREA, z, 0, 1, 0, c[0], c[1], c[2]));
  g.rk = 0;
  if (th) {
    const i0 = g.ni;
    g.use(cu);
    fillOutline(g, ring, null, ox, oz, (x, z) => g.v(x, at(x + ox, z + oz) - t, z, 0, -1, 0, cu[0], cu[1], cu[2]));
    for (let i = i0; i + 2 < g.ni; i += 3) { const v = g.i[i + 1]; g.i[i + 1] = g.i[i + 2]; g.i[i + 2] = v; }        // (seen from below)
  }
  let area = 0, arc = 0;
  for (let i = 0, j = n - 1; i < n; j = i++) area += ring[j * 2] * ring[i * 2 + 1] - ring[i * 2] * ring[j * 2 + 1];
  const s = area > 0 ? 1 : -1;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = ring[j * 2], az = ring[j * 2 + 1], bx = ring[i * 2], bz = ring[i * 2 + 1], ex = bx - ax, ez = bz - az, l = Math.sqrt(ex * ex + ez * ez);
    if (l < 1e-4) continue;
    const border = (Math.abs(ax - bx) < E && (Math.abs(ax - cell.x0) < E || Math.abs(ax - cell.x1) < E)) || (Math.abs(az - bz) < E && (Math.abs(az - cell.z0) < E || Math.abs(az - cell.z1) < E));
    arc += l;
    if (border) continue;                          // (cut there: the plate goes on in the next cell)
    if (cutAt) { const k = cutAt(ax, az); if (k && k === cutAt(bx, bz)) continue; }        // (… or in the next piece)
    const nx = ez / l * s, nz = -ex / l * s, ya = at(ax, az), yb = at(bx, bz);
    g.use(cs);
    const b0 = g.v(ax - ox, ya - t, az - oz, nx, 0, nz, cs[0], cs[1], cs[2]), b1 = g.v(bx - ox, yb - t, bz - oz, nx, 0, nz, cs[0], cs[1], cs[2]);
    const t1 = g.v(bx - ox, yb + Y_AREA, bz - oz, nx, 0, nz, cs[0], cs[1], cs[2]), t0 = g.v(ax - ox, ya + Y_AREA, az - oz, nx, 0, nz, cs[0], cs[1], cs[2]);
    if (s > 0) { g.tri(b1, b0, t0); g.tri(b1, t0, t1); } else { g.tri(b0, b1, t1); g.tri(b0, t1, t0); }
    if (ar.kind === 'pier') continue;
    const mx = (ax + bx) / 2 + nx * 0.5, mz = (az + bz) / 2 + nz * 0.5, y = (ya + yb) / 2;
    if (dropBeside(cell, mx, mz, y) && !cell.tw.beside(-1, mx, mz, y, 0.5)) railPiece(g, ax - ox - nx * 0.08, ya + Y_AREA, az - oz - nz * 0.08, bx - ox - nx * 0.08, yb + Y_AREA, bz - oz - nz * 0.08, arc - l, arc, 1.1, railColour(ax, az));
  }
}
const DECK_MIN = 0.25;
const DO = { d: 0, e: 0, over: 0, end: 0, i: 0, t: 0 };
// builds a small flat thing (corner patch, stop line, crossing plate) on the deck it belongs to: the nearest one (rail: of a railway)
function place(g, cell, x, z, rail, build) {
  let best = 6, D = null;
  for (const d of cell.decks) {
    if (d.ring || !!d.rail !== rail || x < d.x0 - 6 || x > d.x1 + 6 || z < d.z0 - 6 || z > d.z1 + 6) continue;
    deckAt(d.pts, d.ey, x, z, DO);
    const e = DO.e - (DO.d >= 0 ? d.l : d.r);
    if (e < best) { best = e; D = d; }
  }
  if (!D) return;
  const v0 = g.nv;
  build(g);
  for (let k = v0; k < g.nv; k++) { const y = g.p[k * 3 + 1]; g.r[k] = layerRank(y); g.p[k * 3 + 1] = y + deckAt(D.pts, D.ey, g.p[k * 3] + cell.ox, g.p[k * 3 + 2] + cell.oz, null); }
}
// Elevated deck. rd.elev holds the absolute height of the road surface at every vertex and rd.elevRel its height above
// the ground (js/world.js makes both from the map data's relative profile and the terrain). Between two vertices the
// deck is a straight girder: where the ground under a long piece rises or falls, the piece is cut so that the girder
// keeps its clearance.
let DP = new Float64Array(256), DY = new Float64Array(128);
function deckLine(rd, n, cell) {
  const p = rd.pts, ya = rd.elev, yr = rd.elevRel, f = cell.deckY;
  let m = 0;
  const put = (x, z, y) => {
    if (m * 2 + 2 > DP.length) { const a = new Float64Array(DP.length * 2); a.set(DP); DP = a; const c = new Float64Array(DY.length * 2); c.set(DY); DY = c; }
    DP[m * 2] = x; DP[m * 2 + 1] = z; DY[m++] = y;
  };
  const cut = (ax, az, ay, ar, bx, bz, by, br, depth) => {
    const dx = bx - ax, dz = bz - az;
    if (depth < 5 && dx * dx + dz * dz > 144) {
      const mx = (ax + bx) / 2, mz = (az + bz) / 2, mr = (ar + br) / 2, my = f(mx, mz, mr);
      if (Math.abs(my - (ay + by) / 2) > 0.3) { cut(ax, az, ay, ar, mx, mz, my, mr, depth + 1); put(mx, mz, my); cut(mx, mz, my, mr, bx, bz, by, br, depth + 1); }
    }
  };
  put(p[0], p[1], ya[0]);
  for (let i = 1; i < n; i++) {
    if (f && yr) cut(p[i * 2 - 2], p[i * 2 - 1], ya[i - 1], yr[i - 1], p[i * 2], p[i * 2 + 1], ya[i], yr[i], 0);
    put(p[i * 2], p[i * 2 + 1], ya[i]);
  }
  return m;
}
function buildDeck(g, rd, n0, hw, cell) {
  const ox = cell.ox, oz = cell.oz, lat = cell.lat;
  const n = deckLine(rd, n0, cell), ys = DY;
  rd.deckLine = { pts: DP.slice(0, n * 2), y: DY.slice(0, n) };       // (the road surface as it is drawn, for what drives on it)
  prep(DP, n, ox, oz);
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
  if (rd.width >= 6.4 * WF) paint(g, n, 0, 0.14, 6, 9, 0, C.white, null, 0, 0, ys, 0.03);
  const gy = (lx, lz) => lat.heightAt(lx + ox, lz + oz);
  // end faces: closes the girder where the viaduct stops (hidden inside the next piece where it continues)
  for (let e = 0; e < 2; e++) {
    const i = e ? n - 1 : 0, k = e ? n - 2 : 0, y = ys[i];
    if (y - TH - gy(LP[i * 2], LP[i * 2 + 1]) < 1.5) continue;
    const dx = LP[k * 2 + 2] - LP[k * 2], dz = LP[k * 2 + 3] - LP[k * 2 + 1], L = Math.sqrt(dx * dx + dz * dz);
    if (L < 1e-3) continue;
    const f = e ? 1 : -1, ux = dx / L * f, uz = dz / L * f, lx = dz / L, lz = -dx / L, x = LP[i * 2], z = LP[i * 2 + 1], c = C.deckSide;
    g.use(c);
    const a = g.v(x - lx * ow, y - TH, z - lz * ow, ux, 0, uz, c[0], c[1], c[2]), b = g.v(x + lx * ow, y - TH, z + lz * ow, ux, 0, uz, c[0], c[1], c[2]);
    const t1 = g.v(x + lx * ow, y + PH, z + lz * ow, ux, 0, uz, c[0], c[1], c[2]), t0 = g.v(x - lx * ow, y + PH, z - lz * ow, ux, 0, uz, c[0], c[1], c[2]);
    if (e) { g.tri(a, b, t1); g.tri(a, t1, t0); } else { g.tri(b, a, t0); g.tri(b, t0, t1); }
  }
  // piers every 28 m. A pier never stands in a carriageway or on a track: it is moved along the deck, and where the
  // viaduct follows a street it becomes a portal frame (or a cantilever) with its columns beside the lanes. Of a pavement
  // or path it leaves a strip to walk on where that can be had by moving it (WALK: the first width that some place
  // offers); if not, it stands at the kerb. Every column goes 0.6 m into the ground it stands on.
  // (the lowest ground within a metre: on a bank, the downhill corner of a column must not hang in the air. Beyond the
  // cell's edge the ground is the neighbour's: taken from the elevation data and 2.5 m deeper, because that surface
  // lies below the data where a road bed was levelled)
  const fy = (lx, lz) => {
    const x = lx + ox, z = lz + oz, wy = levelUnder(cell, x, z), s = wy === wy ? wy - 1 : lat.heightAt(x, z);   // (in a river: below its water)
    if (wy === wy) return s;
    if ((x >= cell.x0 && x <= cell.x1 && z >= cell.z0 && z <= cell.z1) || !cell.demY) return s;
    const d = cell.demY(x, z);
    return (d < s ? d : s) - 2.5;
  };
  const foot = (lx, lz) => Math.min(fy(lx, lz), fy(lx + 1, lz), fy(lx - 1, lz), fy(lx, lz + 1), fy(lx, lz - 1),
    fy(lx + 0.8, lz + 0.8), fy(lx - 0.8, lz + 0.8), fy(lx + 0.8, lz - 0.8), fy(lx - 0.8, lz - 0.8)) - 0.6;
  const ALONG = [0, 5, -5, 9, -9], WALK = [1.5, 0.9, 0], ways = cell.waysBy ? cell.waysBy() : cell.roads.filter((r) => !r.tunnel && !r.elev);
  let acc = 14 - ((Math.abs(rd.pts[0] + rd.pts[1]) % 28));
  for (let i = 0; i < n - 1; i++) {
    const ax = LP[i * 2], az = LP[i * 2 + 1], dx = LP[i * 2 + 2] - ax, dz = LP[i * 2 + 3] - az, L = Math.sqrt(dx * dx + dz * dz);
    if (L < 1e-3) continue;
    const ux = dx / L, uz = dz / L, nx = uz, nz = -ux;
    // (cell.columns: what nobody walks through, see js/world.js _columnAt)
    const column = (px, pz, a, w, y0, y1) => { pier(g, px, pz, ux, uz, nx, nz, a, w, y0, y1, false); cell.columns.push({ x: px + ox, z: pz + oz, ux, uz, a, w, y1 }); };
    while (acc < L) {
      const y = ys[i] + (ys[i + 1] - ys[i]) * (acc / L) - TH;
      if (y - gy(ax + ux * acc, az + uz * acc) > 2.2) {
        const a = 0.8, w = Math.min(2.4, hw * 0.55), cap = Math.min(hw * 0.95, w + 2.2), reach = Math.min(hw * 0.9, 3);
        const cx = ax + ux * acc + ox, cz = az + uz * acc + oz, S = waysUnder(ways, cx, cz, 34), B = buildingsUnder(cell, cx, cz, 34);
        for (let k = 0, done = false; k < WALK.length && !done; k++) {
          for (let q = 0; q < ALONG.length && !done; q++) {
            const px = ax + ux * (acc + ALONG[q]), pz = az + uz * (acc + ALONG[q]);
            if (columnRoom(S, B, px + ox, pz + oz, ux, uz, a, w) < WALK[k]) continue;
            column(px, pz, a, w, Math.min(foot(px + nx * w, pz + nz * w), foot(px - nx * w, pz - nz * w)), y - 0.9);
            pier(g, px, pz, ux, uz, nx, nz, a + 0.15, cap, y - 0.9, y, true); // cap beam
            done = true;
          }
          for (let q = 0; q < ALONG.length && !done; q++) {
            const px = ax + ux * (acc + ALONG[q]), pz = az + uz * (acc + ALONG[q]);
            const beside = (s) => { for (let o = 1.5; o <= 20; o += 0.75) if (columnRoom(S, B, px + nx * o * s + ox, pz + nz * o * s + oz, ux, uz, 0.75, 0.7) >= WALK[k]) return o; return 0; };
            let l = beside(1), r = beside(-1);
            const near = l && r ? Math.min(l, r) : l || r;
            if (near && near <= 6.5) { if (near === l) { l = near; r = 0; } else { r = near; l = 0; } }   // column in a median / beside the lane
            else if (l && r && l + r <= 30) { /* portal frame over the street */ }
            else if (near && near <= 13) { if (near === l) r = 0; else l = 0; }                           // cantilever
            else l = r = 0;
            if (!l && !r) continue;
            const o0 = r ? -r - 0.7 : -reach, o1 = l ? l + 0.7 : reach;
            if (l) column(px + nx * l, pz + nz * l, 0.75, 0.7, foot(px + nx * l, pz + nz * l), y - 1.3);
            if (r) column(px - nx * r, pz - nz * r, 0.75, 0.7, foot(px - nx * r, pz - nz * r), y - 1.3);
            pier(g, px + nx * (o0 + o1) / 2, pz + nz * (o0 + o1) / 2, ux, uz, nx, nz, 0.9, (o1 - o0) / 2, y - 1.3, y, true); // cross beam
            done = true;
          }
        }
      }
      acc += 28;
    }
    acc -= L;
  }
}
// column (beam = false: stands in the ground) or beam (closed underneath and on top) of a viaduct
function pier(g, px, pz, ux, uz, nx, nz, a, w, y0, y1, beam) {
  const c = C.pillar, cx = [px - ux * a - nx * w, px + ux * a - nx * w, px + ux * a + nx * w, px - ux * a + nx * w], cz = [pz - uz * a - nz * w, pz + uz * a - nz * w, pz + uz * a + nz * w, pz - uz * a + nz * w];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4, ex = cx[j] - cx[i], ez = cz[j] - cz[i], l = Math.sqrt(ex * ex + ez * ez) || 1;
    let fx = ez / l, fz = -ex / l;
    const mx = (cx[i] + cx[j]) / 2 - px, mz = (cz[i] + cz[j]) / 2 - pz, out = fx * mx + fz * mz > 0;
    if (!out) { fx = -fx; fz = -fz; }
    g.use(c);
    const b0 = g.v(cx[i], y0, cz[i], fx, 0, fz, c[0], c[1], c[2]), b1 = g.v(cx[j], y0, cz[j], fx, 0, fz, c[0], c[1], c[2]);
    const t1 = g.v(cx[j], y1, cz[j], fx, 0, fz, c[0], c[1], c[2]), t0 = g.v(cx[i], y1, cz[i], fx, 0, fz, c[0], c[1], c[2]);
    if (out) { g.tri(b1, b0, t0); g.tri(b1, t0, t1); } else { g.tri(b0, b1, t1); g.tri(b0, t1, t0); }
  }
  if (beam) { // soffit and top
    const u = C.deckUnder;
    g.use(u);
    const i0 = g.v(cx[0], y0, cz[0], 0, -1, 0, u[0], u[1], u[2]), i1 = g.v(cx[1], y0, cz[1], 0, -1, 0, u[0], u[1], u[2]);
    const i2 = g.v(cx[2], y0, cz[2], 0, -1, 0, u[0], u[1], u[2]), i3 = g.v(cx[3], y0, cz[3], 0, -1, 0, u[0], u[1], u[2]);
    g.quad(i0, i1, i2, i3); g.quad(i0, i3, i2, i1);
    g.use(c);
    g.flatQuad(cx[0], cz[0], cx[1], cz[1], cx[2], cz[2], cx[3], cz[3], y1, c[0], c[1], c[2]);
  }
}

// track-side fence: a thin 1.25 m panel wall along an absolute polyline (y: heights of its foot)
function buildFence(g, pts, cell, y) {
  const n = pts.length >> 1, foot = y ? -0.15 : 0;
  if (n < 2) return;
  prep(pts, n, cell.ox, cell.oz);
  DECK = y || null;
  wallStrip(g, n, 0.04, foot, FENCE_H, 1, C.fence);
  wallStrip(g, n, -0.04, foot, FENCE_H, -1, C.fence);
  ribbon(g, n, -0.04, 0.04, FENCE_H, C.fenceTop);
  DECK = null;
}
// paved plate where a street or path crosses a track at grade (the rail heads stay visible above it)
function buildCrossing(g, xr, o, cell) {
  const x = xr[o] - cell.ox, z = xr[o + 1] - cell.oz, ux = xr[o + 2], uz = xr[o + 3], hw = xr[o + 4], hl = xr[o + 5], path = xr[o + 6] === 1;
  const nx = uz, nz = -ux, c = path ? C.crossingPath : C.crossing, y = Y_RAIL - 0.012;
  g.use(c);
  g.flatQuad(x - ux * hl - nx * hw, z - uz * hl - nz * hw, x + ux * hl - nx * hw, z + uz * hl - nz * hw, x + ux * hl + nx * hw, z + uz * hl + nz * hw, x - ux * hl + nx * hw, z - uz * hl + nz * hw, y, c[0], c[1], c[2]);
  if (path) return;
  const w = C.white;
  g.use(w);
  for (let s = -1; s <= 1; s += 2) { // edge lines of the crossing
    const ex = x + nx * (hw - 0.25) * s, ez = z + nz * (hw - 0.25) * s, wx = nx * 0.09, wz = nz * 0.09;
    g.flatQuad(ex - ux * hl - wx, ez - uz * hl - wz, ex + ux * hl - wx, ez + uz * hl - wz, ex + ux * hl + wx, ez + uz * hl + wz, ex - ux * hl + wx, ez - uz * hl + wz, y + 0.004, w[0], w[1], w[2]);
  }
}

function buildWalk(g, ge, wk, cell) {
  if (wk.parts) {
    for (const p of wk.parts) { if (p.ey) { if (!ge) continue; DECK = p.ey; buildWalk(ge, null, Object.assign({}, p, { parts: null }), cell); DECK = null; } else buildWalk(g, ge, p, cell); }
    return;
  }
  const n = wk.pts.length >> 1;
  if (n < 2) return;
  prep(wk.pts, n, cell.ox, cell.oz);
  const s = wk.side, hw = wk.hw, sw = wk.sw, K = 0.2;
  // granite kerbstones, then block paving laid parallel to the kerb; wide pavements (main streets) carry the yellow
  // tactile guide strip. Paver v is measured from the strip line (0.95 m in from the carriageway).
  const SP = GROUND_PERIOD[GROUND.STRIP], PP = GROUND_PERIOD[GROUND.PAVER], kv0 = BAND.KERB * 0.25 + 0.035, kv1 = BAND.KERB * 0.25 + 0.215;
  const tact = sw >= 2.2, tc = tact ? 0.95 : 0, pc = tact ? C.sidewalkT : C.sidewalk;
  if (s > 0) { ribbon(g, n, hw, hw + K, Y_SW, C.kerb, null, 0, SP, kv0, kv1); ribbon(g, n, hw + K, hw + sw, Y_SW, pc, null, 0, PP, (K - tc) / PP, (sw - tc) / PP); }
  else { ribbon(g, n, -hw - K, -hw, Y_SW, C.kerb, null, 0, SP, kv1, kv0); ribbon(g, n, -hw - sw, -hw - K, Y_SW, pc, null, 0, PP, (sw - tc) / PP, (K - tc) / PP); }
  wallStrip(g, n, s * hw, 0, Y_SW, -s, C.kerbFace);
  wallStrip(g, n, s * (hw + sw), 0, Y_SW, s, C.kerbFace);
}
function buildPatch(g, pt, o, cell) {
  const ox = cell.ox, oz = cell.oz, c = C.patch, base = g.nv;
  g.use(c);
  for (let i = 0; i < 6; i++) g.v(pt[o + i * 2] - ox, Y_SW, pt[o + i * 2 + 1] - oz, 0, 1, 0, c[0], c[1], c[2]);
  for (let i = 1; i < 5; i++) {
    const ax = pt[o], az = pt[o + 1], bx = pt[o + i * 2], bz = pt[o + i * 2 + 1], cx = pt[o + i * 2 + 2], cz = pt[o + i * 2 + 3];
    const s = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (Math.abs(s) < 1e-4) continue;
    if (s < 0) g.tri(base, base + i, base + i + 1); else g.tri(base, base + i + 1, base + i);
  }
  // kerb faces along the two carriageway edges (K_B → corner, corner → K_A), double-wound so either side shows
  const kf = C.kerbFace;
  g.use(kf);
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
const RNG = { min: 0, max: 0 }, RNB = { min: 0 };
const FOOTING = 1.5;
// Floor level of a generated building: the lowest ground under its footprint, so that no wall ever hangs in the air;
// on a slope the uphill side stands in the ground, as real buildings do. The two halves of a building cut by a map-tile
// border take the level from the ends of the cut (the same for both halves). Returns the level; SKIRT = how far the
// walls must reach below it to stay in the ground everywhere.
let SKIRT = FOOTING;
function buildingBase(cell, b, tb) {
  const ring = b.ring, n = ring.length >> 1;
  cell.lat.rangeUnder(ring, RNG);
  let lo = RNG.min, extra = 0;
  if (RNG.outside) {
    // the part that stands on a neighbouring cell: measured on the elevation data (that cell's surface follows it
    // within its tolerance), and the walls reach that much deeper
    const lat = cell.lat;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const ax = ring[j * 2], az = ring[j * 2 + 1], bx = ring[i * 2], bz = ring[i * 2 + 1];
      const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az) / 3));
      for (let k = 1; k <= steps; k++) {
        const x = ax + (bx - ax) * k / steps, z = az + (bz - az) * k / steps;
        if (x >= lat.x0 && x <= lat.x1 && z >= lat.z0 && z <= lat.z1) continue;
        const y = cell.demY(x, z);
        if (y < lo) lo = y;
      }
    }
    extra = 0.75;
    // where the neighbour is built already, its own surface is measured (road beds and large blocks leave the data);
    // where it is not, the world checks this footing when that cell arrives (js/world.js: _checkFootings)
    if (cell.beyond) { cell.beyond(ring, RNB); if (RNB.min < lo) lo = RNB.min; }
  }
  if (!(lo < Infinity)) lo = cell.lat.heightAt(b.cx, b.cz);
  let base = lo, seam = Infinity;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const ax = ring[j * 2], az = ring[j * 2 + 1], bx = ring[i * 2], bz = ring[i * 2 + 1];
    if ((ax === bx && (Math.abs(ax - tb.x0) < 1e-6 || Math.abs(ax - tb.x1) < 1e-6)) || (az === bz && (Math.abs(az - tb.z0) < 1e-6 || Math.abs(az - tb.z1) < 1e-6))) {
      seam = Math.min(seam, cell.demY(ax, az), cell.demY(bx, bz));
    }
  }
  if (seam < Infinity) base = Math.round(seam * 16) / 16;
  SKIRT = FOOTING + extra + Math.max(0, base - lo);
  b.footY = RNG.outside ? base - SKIRT : NaN;   // how deep the walls of a building that reaches beyond the cell go
  return base;
}
function stopLine(g, st, i, ox, oz) {
  const c = C.white;
  g.use(c);
  const ax = st[i] - ox, az = st[i + 1] - oz, bx = st[i + 2] - ox, bz = st[i + 3] - oz, dx = bx - ax, dz = bz - az, l = Math.sqrt(dx * dx + dz * dz) || 1;
  const px = -dz / l * 0.22, pz = dx / l * 0.22;
  g.flatQuad(ax - px, az - pz, bx - px, bz - pz, bx + px, bz + pz, ax + px, az + pz, Y_MARK, c[0], c[1], c[2]);
}

/**
 * Generator that fills cell.group with meshes. Needs, besides the map records of the cell:
 *   cell.tileRect  world rect of the parent map tile
 *   cell.lat       the cell's height surface (js/lattice.js)
 *   cell.demY      (x, z) => elevation data at a world position (identical for every cell that asks)
 *   cell.deckY     (x, z, rel) => height of a viaduct deck that is `rel` above the ground (roads carry .elev / .elevRel)
 *   cell.over      flat-layer records of the neighbouring cells that reach into this one:
 *                  [{ ctx, src, roads, walks, patches, crossings, stops }] (see World._overhang)
 *   cell.opening, cell.shores, cell.decks, cell.tw   open water, its banks, bridges (js/water.js, World._openWater, _decks)
 *   cell.tracks, cell.beds   tracks at their own level, and what the ground opens for along them (js/beds.js, World._tracks)
 */
const ORDER_ROADS = 20, ORDER_GROUND = 21;   // after everything that may hide them (0), the ground after the roads on it; decals on roads: 22
export function* buildCellMeshes(cell) {
  const ox = cell.ox, oz = cell.oz, group = cell.group, lat = cell.lat;
  const meshes = [];
  const add = (geo, mat, opt) => {
    if (!geo) return null;
    const mesh = new THREE.Mesh(geo, mat);
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    mesh.receiveShadow = !!opt.receive; mesh.castShadow = !!opt.cast;
    if (opt.order !== undefined) mesh.renderOrder = opt.order;
    mesh.name = opt.name;
    group.add(mesh); meshes.push(mesh);
    return mesh;
  };
  cell.meshes = meshes;   // (set at once so an abandoned build can be disposed of)
  const beds = cell.beds && cell.beds.cut ? cell.beds : null, cut = cell.opening || beds || (cell.decks.length && anyUnder(cell)) ? (yield* groundCut(cell)) : null, skip = cut && cut.skip;
  if (cut) yield;

  // ---- ground: the fills from the top-most down (woods, other green, land use), then the surface itself.
  // Where a fill covers a whole lattice triangle that triangle is drawn once, in the fill's surface.
  {
    const sf = new GB(false, 512), gg = new GB(false, 1024);
    for (let i = 0; i < cell.green.length; i++) { const gr = cell.green[i]; if (gr.kind === 'wood') fillPoly(sf, gr.ring, null, ox, oz, 0.012, GREEN_COL[gr.tone] || C.grass, false); }
    for (let i = 0; i < cell.green.length; i++) { const gr = cell.green[i]; if (gr.tone === 'sand') fillPoly(sf, gr.ring, null, ox, oz, 0.01, C.sand, false); }        // (a beach is a part of the park around it)
    for (let i = 0; i < cell.green.length; i++) { const gr = cell.green[i]; if (gr.kind !== 'wood' && gr.tone !== 'sand') fillPoly(sf, gr.ring, null, ox, oz, 0.008, GREEN_COL[gr.tone] || C.grass, false); }
    for (let i = 0; i < cell.landuse.length; i++) { const lu = cell.landuse[i]; if (lu.kind !== DAM || steepDam(lat, lu.ring)) fillPoly(sf, lu.ring, null, ox, oz, 0.004, LU_COL[lu.kind] || C.ground, false); }
    if (cell.lawns && cell.lawns.length) fillLawns(sf, cell);
    yield;
    const cover = makeCover(lat);
    if (sf.ni) yield* drape(sf, gg, lat, ox, oz, { cover, skip });
    emitGround(gg, lat, ox, oz, cover, cell.tw && cell.tw.rural ? C.meadow : C.base, skip);
    add(gg.geometry(), cut ? cut.mat : M.ground, { receive: true, order: ORDER_GROUND, name: 'ground' });
  }
  yield;

  // ---- open water: its surface, its banks
  const sf = new GB(false, 4096), ge = new GB(false, 1024);
  if (cell.opening) {
    const gw = new GB(false, 512);
    buildWater(gw, cell);
    const geo = gw.geometry();
    if (geo) for (const a of ['mt', 'tuv']) geo.deleteAttribute(a);
    add(geo, M.water, { receive: true, name: 'water' });
    yield;
    for (let i = 0; i < cell.shores.length; i++) { buildShore(ge, cell.shores[i], cell); if ((i & 7) === 7) yield; }
    yield;
  }
  if (beds) { buildBeds(ge, cell); yield; }

  // ---- paved areas, roads, rails: built as on a level plain …
  for (let i = 0; i < cell.areas.length; i++) {
    const ar = cell.areas[i];
    if (ar.skip) continue;
    if (ar.y === ar.y || ar.carried) { buildPlate(ge, ar, cell); if (ar.kind === 'pier') continue; }       // (… and its part on land is paving on the ground)
    const y = Y_AREA + (ar.kind === 'platform' ? 0.14 : 0), c = ar.kind === 'platform' ? C.platform : ar.kind === 'bridge' ? C.bridgeArea : ar.kind === 'pier' ? C.pierArea : C.pedestrian;
    if (ar.over || ar.lat) {                       // reaches over the water: carried there at the height of the ground beside it. Or a platform at the level of its tracks
      const so = new GB(false, 128);
      fillPoly(so, ar.ring, null, ox, oz, y, c, false);
      yield* drape(so, ge, ar.lat || lat, ox, oz);
      continue;
    }
    fillPoly(sf, ar.ring, null, ox, oz, y, c, false);
  }
  let t = 0;
  for (let i = 0; i < cell.roads.length; i++) {
    let rd = cell.roads[i];
    if (cell.tracks && isTrack(rd)) { if (!rd.parts) continue; rd = Object.assign({}, rd, { parts: rd.parts.filter((p) => p.ey) }); }       // (what lies on the ground: below)
    buildRoad(sf, ge, rd, cell);
    if ((++t & 31) === 0) yield;
  }
  yield;
  for (let i = 0; i < cell.walks.length; i++) { buildWalk(sf, ge, cell.walks[i], cell); if ((++t & 63) === 0) yield; }
  // corner patches, crossing plates, stop lines: on the ground, and those of the bridges on their decks
  const pt = cell.patches, xr = cell.railCrossings, sl = cell.stopLines, pu = cell.patchesUp, xu = cell.railCrossingsUp, su = cell.stopLinesUp;
  for (let i = 0; i < pt.length; i += 12) buildPatch(sf, pt, i, cell);
  for (let i = 0; i < pu.length; i += 12) place(ge, cell, pu[i], pu[i + 1], false, (g) => buildPatch(g, pu, i, cell));
  // (with tracks at a level of their own the carriageway goes through at a crossing, and the rails are let into it)
  const plates = (g, F, i, ctx) => { if (!cell.tw || F[i + 6] === 1) buildCrossing(g, F, i, ctx); };
  for (let i = 0; i < xr.length; i += 8) plates(sf, xr, i, cell);
  if (cell.tracks) for (const L of cell.tracks) if (L.kind === 'paved') buildPaved(sf, L, cell);
  for (let i = 0; i < xu.length; i += 8) place(ge, cell, xu[i], xu[i + 1], true, (g) => buildCrossing(g, xu, i, cell));
  for (const f of cell.fences) if (!f.y) buildFence(sf, f.pts, cell);
  for (let i = 0; i + 3 < sl.length; i += 4) stopLine(sf, sl, i, ox, oz);
  for (let i = 0; i + 3 < su.length; i += 4) place(ge, cell, (su[i] + su[i + 2]) / 2, (su[i + 1] + su[i + 3]) / 2, false, (g) => stopLine(g, su, i, ox, oz));
  // … together with what the neighbouring cells' ways, pavements and corners put on this cell's ground
  const over = cell.over;
  if (over) {
    for (let k = 0; k < over.length; k++) {
      const o = over[k], ctx = o.ctx, F = o.src.flat;
      for (let i = 0; i < o.roads.length; i++) { buildRoad(sf, null, o.roads[i], ctx); if ((++t & 31) === 0) yield; }
      for (let i = 0; i < o.walks.length; i++) buildWalk(sf, null, o.walks[i], ctx);
      for (let i = 0; i < o.patches.length; i++) buildPatch(sf, F.patches, o.patches[i], ctx);
      for (let i = 0; i < o.crossings.length; i++) plates(sf, F.plates, o.crossings[i], ctx);
      for (let i = 0; i < o.stops.length; i++) stopLine(sf, F.stops, o.stops[i], ox, oz);
    }
  }
  yield;
  // … and laid on the surface
  {
    const gf = new GB(false, 8192);
    yield* drape(sf, gf, lat, ox, oz, { skip });
    // tracks and their fences have heights of their own: with the roads, or outside of the mask where the ground is open for them
    const g = beds ? ge : gf;
    if (cell.tracks) for (const L of cell.tracks) if (L.kind !== 'paved') { buildTrack(L.kind === 'air' || L.kind === 'flat' ? ge : g, L, cell); if ((++t & 15) === 0) yield; }
    for (const f of cell.fences) if (f.y) { buildFence(g, f.pts, cell, f.y); if ((++t & 31) === 0) yield; }
    add(gf.geometry(), cut ? cut.mat : M.flat, { receive: true, order: ORDER_ROADS, name: 'roads' });
  }
  add(ge.geometry(), M.elevated, { receive: true, cast: true, name: 'elevated' });
  yield;

  // ---- buildings: rigid, each on its own floor level
  const gb = new GB(true, 8192), tb = cell.tileRect, urban = isUrbanCore(cell);
  for (let i = 0; i < cell.buildings.length; i++) {
    const b = cell.buildings[i], v0 = gb.nv;
    b._i0 = gb.ni;
    const base = b.baseY = buildingBase(cell, b, tb);
    buildBuilding(gb, b, ox, oz, tb, urban, cell, SKIRT);
    for (let k = v0 * 3 + 1, e = gb.nv * 3, P = gb.p; k < e; k += 3) P[k] += base;
    b._i1 = gb.ni;   // index range of this building in the cell's building mesh (see applyHiddenBuildings)
    if ((i & 15) === 15) yield;
  }
  cell.bldMesh = add(gb.geometry(), M.building, { receive: true, cast: true, name: 'buildings' });
}

/**
 * Show / hide individual buildings of a built cell according to their `hidden` flag (set where a real PLATEAU model
 * stands in for the generated one). A hidden building's triangles are collapsed in the index buffer; the footprint
 * data of the cell (collision, minimap, props) is untouched.
 */
export function applyHiddenBuildings(cell) {
  const mesh = cell.bldMesh;
  if (!mesh) return 0;
  const idx = mesh.geometry.index, arr = idx.array, bs = cell.buildings;
  let changed = 0;
  for (let i = 0; i < bs.length; i++) {
    const b = bs[i], hide = !!b.hidden;
    if (hide === !!b._hid || b._i1 === b._i0) { b._hid = hide; continue; }
    if (!cell._bIdx) cell._bIdx = arr.slice();
    if (hide) arr.fill(0, b._i0, b._i1); else arr.set(cell._bIdx.subarray(b._i0, b._i1), b._i0);
    b._hid = hide; changed++;
  }
  if (changed) idx.needsUpdate = true;
  return changed;
}
/** The shared facade material of generated buildings (attributes: position, normal, color, fuv). */
export function buildingMaterial() { return M ? M.building : null; }
/** Facade tables for js/plateauworker.js, which lays the same facades over real models that carry no photo texture. */
export function facadeSpec() {
  return { S: STYLE, dim: STYLE_DIM, tints: STYLE_TINTS, roofFlat: ROOF_FLAT, roofTile: ROOF_TILE, soffit: ROOF_BOTTOM,
    plain: PLAIN_PERIOD, roofFlatP: ROOF_FLAT_PERIOD, roofTileP: ROOF_TILE_PERIOD };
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
  cell.meshes = null; cell.bldMesh = null; cell._bIdx = null;
  if (cell.cutMat) { const t = cell.cutMat.cut.tex; if (t.value) t.value.dispose(); t.value = null; M.spare.push(cell.cutMat); cell.cutMat = null; }
}
