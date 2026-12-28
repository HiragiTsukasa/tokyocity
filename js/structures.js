// What of the raised structures is the affair of the main thread:
//  - the landmark bridges (data/struct/landmarks: 永代橋, 清洲橋, レインボーブリッジ …; arches, trusses, towers, cables in their true colours),
//    loaded by distance and drawn far beyond the cells that are built: with a haze of their own instead of the fog of the cells, and
//    drawn nearer and smaller in the same direction when they stand beyond the far plane of the camera (which looks the same)
//  - the parts of the bodies in the cells that are only seen from near by (js/spans.js writes them last into the mesh 'elevated' of
//    a cell): drawn for the cells around the camera only, with no draw call of their own
//  - the roofs over the platforms of raised stations, which have two sources: the real models (js/plateau.js with js/roofs.js) and the
//    station data (js/platforms.js). modelRoof() decides, here and nowhere else
//  - what stops a walker at the piers of the landmarks (their boxes are added to the columns of the cells they stand in)
import * as THREE from '../lib/three.module.min.js';
import './structdata.js?v=8';
import './structshapes.js?v=8';
import { pointInRing, rectDist } from './grid.js?v=8';
import { piece } from './meshers.js?v=8';

const STRUCT = new URL('../data/struct/', import.meta.url).href;
const LAY_UNDER = 0.05, LAY_OVER = 0.3;         // m: how far the slab of a bridge goes below the ground at its ends, and where it lies no higher than this above it
const LOADS = 2;                               // landmark files on their way at a time
const FAR_ROLES = { superstructure: 1, pier: 1, deck: 1, cable: 1, roof: 1 }, FULL_NEAR = 150;        // from farther away only these parts
const SEEN_FAR = 3500, FAR_MAX = 2;            // beyond the fog: up to this distance (m), in a haze that is full there; so many bridges at a time, those that stand highest in the view (the files of one bridge count as one: 'rainbow', 'rainbow-shibaura', 'rainbow-daiba-1' …)
const SHADOW_NEAR = 150;                       // the nearest bridge casts a shadow within this distance
const UNSEEN_MS = 60000;                       // a far bridge that the houses have hidden for so long is given back
const ROLE_ORDER = ['superstructure', 'pier', 'deck', 'roof', 'cable', 'top', 'railing'];
const BUILD_MS = 5, SLICE = 4096;              // a bridge that has come is made in slices: so much of a frame (ms), so many corners between two looks at the clock

// What a landmark is made of, seen from near by: the files hold one colour for each part, the joints of the stone, the plates and rivets
// of the steel and the formwork of the concrete are drawn here, by the place on the part (metres) and its material (lmMat: 1 painted
// steel, 2 concrete, 3 stone). Lines are spread over the pixel they fall into, and all of it fades between 35 and 110 m
const SURFACE = `varying vec3 vLmP;
varying float vLmM;
float lmHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float lmNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(lmHash(i), lmHash(i + vec2(1.0, 0.0)), f.x), mix(lmHash(i + vec2(0.0, 1.0)), lmHash(i + vec2(1.0, 1.0)), f.x), f.y); }
float lmLine(float x, float hw) { float fw = max(fwidth(x), 1e-5), d = abs(fract(x + 0.5) - 0.5); return clamp((min(d + 0.5 * fw, hw) - max(d - 0.5 * fw, -hw)) / fw, 0.0, 1.0); }
vec3 lmSurface(vec3 col, vec3 p, float m, float dist) {
  float k = 1.0 - smoothstep(35.0, 110.0, dist);
  if (m < 0.5 || k <= 0.0) return col;
  vec3 n = normalize(cross(dFdx(p), dFdy(p)));
  vec2 q = abs(n.y) > 0.7 ? p.xz : vec2(dot(p.xz, normalize(vec2(-n.z, n.x) + vec2(1e-6, 0.0))), p.y);
  float f = 1.0;
  if (m < 1.5) {                                             // painted steel: plates between stiffeners, a row of rivets beside each, dust that ran down
    float u = q.x / 1.6;
    f *= 1.0 - 0.26 * lmLine(u, 0.004) + 0.10 * lmLine(u - 0.012, 0.004);
    float near = 1.0 - smoothstep(7.0, 16.0, dist);
    if (near > 0.0) { vec2 r = vec2((fract(u + 0.5) - 0.5) * 1.6 - 0.05, fract(q.y / 0.14) * 0.14 - 0.07); f *= 1.0 - 0.30 * near * (1.0 - smoothstep(0.011, 0.016, length(r))); }
    f *= 0.92 + 0.13 * lmNoise(vec2(q.x * 2.6, q.y * 0.22)) ;
  } else if (m < 2.5) {                                      // concrete: the lines of the formwork, rain marks
    float row = floor(q.y / 0.9);
    f *= 1.0 - 0.15 * max(lmLine(q.y / 0.9, 0.006), lmLine(q.x / 1.8 + 0.5 * mod(row, 2.0), 0.003));
    f *= 0.90 + 0.17 * lmNoise(vec2(q.x * 1.7, q.y * 0.16));
  } else {                                                   // stone: courses of ashlar, every block of its own tone
    float row = floor(q.y / 0.45), x = q.x / 0.95 + lmHash(vec2(row, 7.0));
    f *= 0.90 + 0.17 * lmHash(vec2(row, floor(x)));
    f *= 1.0 - 0.36 * max(lmLine(q.y / 0.45, 0.014), lmLine(x, 0.007));
    f *= 0.94 + 0.10 * lmNoise(q * 3.1);
  }
  return col * mix(1.0, f, k);
}
`;
const LM_MAT = { steel: 1, concrete: 2, stone: 3, brick: 3 };

// Puts the pieces that lie one after another in A from `from` on, in the order `was`, into the order `next` (both: their numbers; size(k): how long piece k is) → next
function reorder(A, from, was, next, size) {
  const at = []; let all = 0;
  for (const k of was) { at[k] = all; all += size(k); }
  const old = A.slice(from, from + all);
  let o = from;
  for (const k of next) { const n = size(k); A.set(old.subarray(at[k], at[k] + n), o); o += n; }
  return next;
}
export class Structures {
  constructor(G) {
    this.G = G;
    this.items = new Map();                    // key -> { item, state: 0 asked | 1 here | 2 none, mesh, far, boxes }
    this.pending = 0; this._t = 0; this._d = 0; this._dx = this._dz = NaN; this._far = [];
    this._jobs = []; this._hi = 0; this._nf = 1; this._ci = 0; this._rbb = new WeakMap();
    this.stats = { shown: 0, tris: 0, details: 0, loaded: 0 };
    this.group = new THREE.Group(); this.group.name = 'landmarks';
    G.scene.add(this.group);
    const TW = globalThis.TWStruct;
    this.P = TW && TW.page ? TW.page({ base: STRUCT, query: '?v=8', marks: 16 }) : null;
    this.L = this.P ? this.P.landmarks : null;
    if (G.world && G.world.onCellBuilt) G.world.onCellBuilt((c) => this._cellBuilt(c));
    G.scene.onBeforeRender = (r, scene, cam) => this._beyond(cam);
  }
  // painted in the colours of the files; hazed by their own distances (uLm: how much nearer it is drawn, where the haze begins, where it is full)
  _material() {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
    m.userData.uLm = { value: new THREE.Vector3(1, 200, 400) };      // (a material for each bridge: they share the program, not these numbers)
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uLm = m.userData.uLm;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float lmMat;\nvarying vec3 vLmP;\nvarying float vLmM;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vLmP = position; vLmM = lmMat;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\nuniform vec3 uLm;\n' + SURFACE)
        .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb = lmSurface(diffuseColor.rgb, vLmP, vLmM, length(vViewPosition) / uLm.x);')
        .replace('#include <fog_fragment>', `  {                                                          // what looks down gets the weak brown light from below alone (js/sky.js): lifted and un-browned, as in js/spans.js
    vec3 wn = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
    gl_FragColor.rgb *= mix(vec3(1.0), vec3(1.24, 1.36, 1.58), smoothstep(0.15, 0.6, -wn.y));
  }
#ifdef USE_FOG
  {                                                          // the haze of js/sky.js, by the true distance and up to where the bridge is seen from
    float fd = length(vFogP), ff = smoothstep(uLm.y, uLm.z, fd / uLm.x);
    if (ff > 0.0) {
      vec3 fc = twSky(vFogP / fd);
      #ifdef TONE_MAPPING
        fc = toneMapping(fc);
      #endif
      gl_FragColor.rgb = mix(gl_FragColor.rgb, linearToOutputTexel(vec4(fc, 1.0)).rgb, ff);
    }
  }
#endif`);
    };
    m.customProgramCacheKey = () => 'tw-landmark3';
    return m;
  }
  *_mesh(it, item) {
    const parts = it.parts.slice().sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role));
    let nv = 0, ni = 0, far = 0;
    for (const p of parts) { nv += p.position.length / 3; ni += p.index.length; }
    const pos = new Float32Array(nv * 3), col = new Uint8Array(nv * 3), mat = new Uint8Array(nv), idx = nv < 65536 ? new Uint16Array(ni) : new Uint32Array(ni), c = new THREE.Color();
    const stone = new Set(parts.filter((p) => p.material === 'stone').map((p) => p.color));      // (a part of another material in the colour of the stone is of that stone: the arches of 日本橋)
    const tops = [];
    let v = 0, i = 0, x0 = Infinity, y0 = Infinity, z0 = Infinity, x1 = -Infinity, y1 = -Infinity, z1 = -Infinity;
    for (const p of parts) {
      const P = p.position, I = p.index, n = P.length / 3;
      pos.set(P, v * 3);
      c.set(p.color || '#9aa0a0');                         // (sRGB text -> linear, as the vertex colours are read)
      const r = Math.round(c.r * 255), g = Math.round(c.g * 255), b = Math.round(c.b * 255), mk = p.role === 'cable' || p.role === 'top' ? 0 : stone.has(p.color) ? 3 : LM_MAT[p.material] || 0;
      for (let k = 0; k < n; k++) {
        const o = (v + k) * 3, x = P[k * 3], y = P[k * 3 + 1], z = P[k * 3 + 2];
        col[o] = r; col[o + 1] = g; col[o + 2] = b; mat[v + k] = mk;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z;
        if (k % SLICE === SLICE - 1) yield;
      }
      for (let k = 0; k < I.length; k++) { idx[i + k] = I[k] + v; if (k % SLICE === SLICE - 1) yield; }
      if (p.role === 'top') tops.push(v, v + n);
      v += n; i += I.length;
      if (FAR_ROLES[p.role]) far = i;
      yield;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3, true));
    geo.setAttribute('lmMat', new THREE.BufferAttribute(mat, 1));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2);      // (around its box: found on the way)
    const mesh = new THREE.Mesh(geo, this._material());
    mesh.name = 'landmark ' + item.key; mesh.matrixAutoUpdate = false; mesh.castShadow = false; mesh.receiveShadow = true;
    mesh.userData = { x: it.x, z: it.z, far, all: ni, tops, topY: null };
    return mesh;
  }
  // the piers of a landmark as boxes: each connected piece of a part 'pier' that stands on land
  *_boxes(it) {
    const out = [];
    for (const p of it.parts) {
      if (p.role !== 'pier') continue;
      const V = p.position, I = p.index, n = V.length / 3, par = new Int32Array(n), find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
      for (let k = 0; k < n; k++) par[k] = k;
      const seen = new Map();                              // corners at the same place are one corner
      for (let k = 0; k < n; k++) {                         // (x, z and y in steps of 5 cm as one whole number: 18 + 18 + 14 bits)
        const key = ((Math.round(V[k * 3] * 20) + 131072) * 262144 + Math.round(V[k * 3 + 2] * 20) + 131072) * 16384 + Math.round(V[k * 3 + 1] * 20) + 2000, o = seen.get(key);
        if (o === undefined) seen.set(key, k); else par[find(k)] = find(o);
        if (k % SLICE === SLICE - 1) yield;
      }
      for (let k = 0, t = 0; k + 2 < I.length; k += 3) { const a = find(I[k]), b = find(I[k + 1]), c = find(I[k + 2]); par[b] = a; par[find(c)] = a; if (++t % SLICE === 0) yield; }
      yield;
      const B = new Map();
      for (let k = 0; k < n; k++) { const r = find(k); let b = B.get(r); if (!b) B.set(r, b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]); const x = V[k * 3], y = V[k * 3 + 1], z = V[k * 3 + 2]; if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (z < b[2]) b[2] = z; if (x > b[3]) b[3] = x; if (y > b[4]) b[4] = y; if (z > b[5]) b[5] = z; }
      for (const b of B.values()) if (b[3] - b[0] > 0.3 && b[5] - b[2] > 0.3 && b[4] - b[1] > 1.2 && b[3] - b[0] < 40 && b[5] - b[2] < 40) out.push({ x: it.x + (b[0] + b[3]) / 2, z: it.z + (b[2] + b[5]) / 2, ux: 1, uz: 0, a: (b[3] - b[0]) / 2, w: (b[5] - b[2]) / 2, y1: b[4], y0: b[1], lm: 1 });
    }
    return out;
  }
  _cellBuilt(cell) {
    this._dx = NaN;                                        // (its details are looked at in this very frame: the railings beside the walker are there in its first picture)
    for (const e of this.items.values()) if (e.boxes) {
      this._collide(cell, e.boxes);
      const it = e.item; if (it.x + it.r > cell.x0 && it.x - it.r < cell.x1 && it.z + it.r > cell.z0 && it.z - it.r < cell.z1) e.lay = true;
    }
  }
  // The slab of a bridge reaches a few metres past its ends, over the street that is on the ground there: where its upper face lies up to a hand's
  // breadth or two above that ground it goes below it, so that the street is seen and not the slab
  *_lay(e) {
    const m = e.mesh, u = m.userData, a = m.geometry.attributes.position, P = a.array, W = this.G.world, T = u.tops;
    let n = 0, any = false;
    if (!u.topY) { u.topY = []; for (let k = 0; k < T.length; k += 2) for (let v = T[k]; v < T[k + 1]; v++) u.topY.push(P[v * 3 + 1]); }
    for (let k = 0; k < T.length; k += 2) for (let v = T[k]; v < T[k + 1]; v++, n++) {
      const x = u.x + P[v * 3], z = u.z + P[v * 3 + 2], g = W.cellAt(x, z) ? W.terrainY(x, z) : NaN, y = u.topY[n], to = y > g - LAY_UNDER && y < g + LAY_OVER ? g - LAY_UNDER : y;
      if (Math.abs(P[v * 3 + 1] - to) > 0.002) { P[v * 3 + 1] = to; any = true; }
      if (n % 64 === 63) yield;
    }
    if (any && e.mesh === m) a.needsUpdate = true;
  }
  _collide(cell, boxes) {
    let any = false;
    for (const b of boxes) if (b.x >= cell.x0 && b.x < cell.x1 && b.z >= cell.z0 && b.z < cell.z1 && !cell.columns.includes(b) && !this._wayThrough(cell, b)) { cell.columns.push(b); any = true; }
    if (!any) return;
    this.G.world._bars++;
    const cb = cell._cbb || (cell._cbb = [Infinity, Infinity, -Infinity, -Infinity]);
    for (const c of cell.columns) { const e = c.a + c.w; cb[0] = Math.min(cb[0], c.x - e); cb[1] = Math.min(cb[1], c.z - e); cb[2] = Math.max(cb[2], c.x + e); cb[3] = Math.max(cb[3], c.z + e); }
  }
  // does a way of the map lead through the box at a height where the box would stop whoever walks on it (a passage through an abutment,
  // a street under the bridge)? Then it stops nobody. The ways the bridge carries above the head of the pier do not count
  _wayThrough(cell, b) {
    const x0 = b.x - b.a - 0.4, x1 = b.x + b.a + 0.4, z0 = b.z - b.w - 0.4, z1 = b.z + b.w + 0.4, roads = cell.roads;
    let R = this._rbb.get(cell);
    if (!R) {                                              // (the box around each way of the cell, found once)
      R = new Float32Array(roads.length * 4);
      for (let k = 0; k < roads.length; k++) { const p = roads[k].pts; let a0 = Infinity, c0 = Infinity, a1 = -Infinity, c1 = -Infinity; for (let i = 0; i + 1 < p.length; i += 2) { if (p[i] < a0) a0 = p[i]; if (p[i] > a1) a1 = p[i]; if (p[i + 1] < c0) c0 = p[i + 1]; if (p[i + 1] > c1) c1 = p[i + 1]; } R[k * 4] = a0 - 0.02; R[k * 4 + 1] = c0 - 0.02; R[k * 4 + 2] = a1 + 0.02; R[k * 4 + 3] = c1 + 0.02; }
      this._rbb.set(cell, R);
    }
    for (let k = 0; k < roads.length; k++) {
      if (R[k * 4] > x1 || R[k * 4 + 2] < x0 || R[k * 4 + 1] > z1 || R[k * 4 + 3] < z0) continue;
      const rd = roads[k];
      if (rd.tunnel || rd.cls === 'rail' || rd.cls === 'transit' || (rd.bridge && rd.cls === 'motorway')) continue;
      const p = rd.pts;
      for (let i = 0; i + 3 < p.length; i += 2) {
        const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3];
        if ((ax < x0 && bx < x0) || (ax > x1 && bx > x1) || (az < z0 && bz < z0) || (az > z1 && bz > z1)) continue;
        const dx = bx - ax, dz = bz - az;
        let t0 = 0, t1 = 1;
        if (Math.abs(dx) > 1e-9) { const u = (x0 - ax) / dx, v = (x1 - ax) / dx; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); }
        if (Math.abs(dz) > 1e-9) { const u = (z0 - az) / dz, v = (z1 - az) / dz; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); }
        if (t0 > t1) continue;
        if (!rd.bridge) return true;
        const t = (t0 + t1) / 2;
        if (this.G.world.floorY(ax + dx * t, az + dz * t) < b.y1 - 0.3) return true;
      }
    }
    return false;
  }
  _load(item) {
    const e = { item, state: 0, mesh: null, boxes: null };
    this.items.set(item.key, e); this.pending++;
    this.L.load(item.key).then((it) => {
      this.pending--;
      if (!this.items.has(item.key)) return;
      if (!it || !it.parts || !it.parts.length) { e.state = 2; e.t = performance.now(); return; }
      this._jobs.push(this._build(e, it, item));
    }).catch(() => { this.pending--; e.state = 2; e.t = performance.now(); });
  }
  // a bridge that has come: its mesh, the boxes of its piers and whom they stop, in slices of a frame (update() runs them); shown when whole
  *_build(e, it, item) {
    let mesh, boxes;
    try { mesh = yield* this._mesh(it, item); boxes = yield* this._boxes(it); } catch (err) { e.state = 2; e.t = performance.now(); return; }
    if (this.items.get(item.key) !== e) { mesh.geometry.dispose(); mesh.material.dispose(); return; }
    e.mesh = mesh; e.state = 1; e.lay = true; e.boxes = boxes; e.shownAt = performance.now();
    this.group.add(mesh); this.stats.loaded++;
    for (const c of Array.from(this.G.world.cells.values())) { this._collide(c, boxes); yield; }
  }
  _drop(key, e) {
    if (e.mesh) { this.group.remove(e.mesh); e.mesh.geometry.dispose(); e.mesh.material.dispose(); }
    this.G.world._bars++;
    if (e.boxes) for (const c of this.G.world.cells.values()) { const n = c.columns.length; c.columns = c.columns.filter((b) => !e.boxes.includes(b)); if (c.columns.length !== n && !c.columns.length) c._cbb = null; }
    this.items.delete(key);
  }
  /** each frame: x, z of the walker (or of what the view follows) */
  update(dt, x, z) {
    const G = this.G, cam = G.camera;
    this._d += dt;
    const C = cam.position;
    if (this._d > 0.25 || !(Math.abs(C.x - this._dx) + Math.abs(C.z - this._dz) < 4)) { this._d = 0; this._dx = C.x; this._dz = C.z; this._details(cam); }      // (at once after a jump)
    if (!this.L) return;
    if (this._jobs.length) {
      const t0 = performance.now();
      do { let done = true; try { done = this._jobs[0].next().done; } catch (err) { console.error('[structures]', err); } if (done) this._jobs.shift(); } while (this._jobs.length && performance.now() - t0 < BUILD_MS);
    }
    this._t += dt;
    const tick = this._t > 0.5;
    if (tick) {
      this._t = 0;
      for (const e of this.items.values()) if (e.lay && e.state === 1) { e.lay = false; if (e.mesh.userData.tops.length) this._jobs.push(this._lay(e)); }
      // which ones are asked for: those around the walker, and of those farther away only what can be seen from here (no house in the
      // way): at 東京駅 some forty bridges lie within the distances they are seen from, and none of them is in sight from the street
      const near = this.L.near(x, z), want = new Set(), fog = G.config.q.fogFar, t = performance.now(), far = [], busy = !!(G.world.status && G.world.status.loading), c = cam.position;
      for (const { item, dist } of near) {
        want.add(item.key);
        if (this.items.has(item.key)) continue;
        if (dist <= fog * 1.2) { if (this.pending < LOADS) this._load(item); }
        else if (!busy && dist < Math.max(fog * 1.6, Math.min(item.show, SEEN_FAR))) far.push(item);
      }
      for (let j = 0, n = far.length; j < n && j < 3 && this.pending < LOADS; j++) {      // (three of them are looked at each time, in turn)
        const item = far[(this._ci + j) % n];
        if (!this._hidden(item, Math.hypot(item.x - c.x, item.z - c.z) || 1, c.x, c.y, c.z)) this._load(item);
      }
      this._ci += 3;
      for (const [key, e] of this.items) {
        if (e.state === 0) continue;
        const out = Math.hypot(e.item.x - x, e.item.z - z) - e.item.r;
        if ((!want.has(key) && out > e.item.show * 1.1) || (e.state === 1 && out > fog * 1.2 && t - e.shownAt > UNSEEN_MS)) this._drop(key, e);
      }
      for (const [key, e] of this.items) if (e.state === 2 && t - e.t > 30000 && want.has(key)) this.items.delete(key);      // (asked for once more)
    }
    // where each one is drawn: at its place, or nearer and smaller along the line of sight when it stands beyond what the camera draws
    const q = G.config.q, far = cam.far * 0.86, cx = cam.position.x, cy = cam.position.y, cz = cam.position.z, now = performance.now();
    let shown = 0, tris = 0, nearest = null, nd = SHADOW_NEAR, nf = 0;
    const F = this._far; F.length = 0;
    for (const e of this.items.values()) {
      const m = e.mesh;
      if (!m) continue;
      const it = e.item, d = Math.hypot(it.x - cx, it.z - cz), edge = Math.max(0, d - it.r), u = m.userData;
      const k = d + it.r > far ? far / (d + it.r) : 1, reach = Math.max(q.fogFar * 1.6, Math.min(it.show, SEEN_FAR));
      m.matrix.makeScale(k, k, k).setPosition(cx + (u.x - cx) * k, cy * (1 - k), cz + (u.z - cz) * k); m.matrixWorldNeedsUpdate = true;
      m.material.userData.uLm.value.set(k, q.fogNear, reach);
      const count = edge > FULL_NEAR ? u.far : u.all;
      if (m.geometry.drawRange.count !== count) m.geometry.setDrawRange(0, count);
      m.castShadow = false; m.visible = edge < reach; e.count = count;
      if (!m.visible) continue;
      if (edge < nd) { nd = edge; nearest = m; }
      if (edge > q.fogFar) {                                 // one of those seen from afar: not behind the houses, and only the few that stand out
        if (e.seen === undefined || (tick && nf === this._hi % this._nf)) e.seen = this._hidden(it, d, cx, cy, cz) ? (now - (e.seenAt || 0) < 3000) : (e.seenAt = now, true);      // (one of them at a time: the look goes through the houses of every cell)
        nf++;
        if (!e.seen) { m.visible = false; continue; }
        e.shownAt = now; e.rank = (it.h - cy) / Math.max(1, d); F.push(e);
      } else { e.shownAt = now; shown++; tris += count / 3; }
    }
    if (F.length > FAR_MAX) {
      F.sort((a, b) => b.rank - a.rank);
      const G2 = [];
      for (const e of F) { const g = this._groupOf(e.item); if (G2.indexOf(g) < 0) G2.push(g); e.far = G2.indexOf(g) < FAR_MAX; }
    } else for (const e of F) e.far = true;
    for (const e of F) { if (e.far) { shown++; tris += e.count / 3; } else e.mesh.visible = false; }
    if (nearest) nearest.castShadow = true;
    if (tick) this._hi++;
    this._nf = Math.max(1, nf);
    this.stats.shown = shown; this.stats.tris = tris;
  }
  // the files of one bridge (its main span, its anchorages, its approach viaducts: the same first word of the name, and they touch) are
  // one landmark for what is shown from afar
  _groupOf(item) {
    if (!this._grp) {
      const I = this.L.items || [], g = this._grp = new Map(), head = (it) => String(it.name || it.key).split(/[\s\u3000]/)[0];
      const find = (k) => { while (g.get(k) !== k) k = g.get(k); return k; };
      for (const a of I) g.set(a.key, a.key);
      for (let i = 0; i < I.length; i++) for (let j = i + 1; j < I.length; j++) if (head(I[i]) === head(I[j]) && Math.hypot(I[i].x - I[j].x, I[i].z - I[j].z) < I[i].r + I[j].r + 60) g.set(find(I[j].key), find(I[i].key));
      for (const a of I) g.set(a.key, find(a.key));
    }
    return this._grp.get(item.key) || item.key;
  }
  // does a house around the camera stand in the three lines of sight to a far bridge (to its middle and towards its ends)?
  _hidden(it, d, cx, cy, cz) {
    const ux = (it.x - cx) / d, uz = (it.z - cz) / d, top = it.h || 30;
    let free = 0;
    for (let s = -1; s <= 1 && !free; s++) {
      const tx = it.x - uz * it.r * 0.6 * s, tz = it.z + ux * it.r * 0.6 * s, l = Math.hypot(tx - cx, tz - cz) || 1, vx = (tx - cx) / l, vz = (tz - cz) / l, slope = (top - cy) / l;
      let blocked = false;
      for (const cell of this.G.world.cells.values()) {
        if (blocked) break;
        const mx = (cell.x0 + cell.x1) / 2 - cx, mz = (cell.z0 + cell.z1) / 2 - cz;
        if (Math.abs(mx * -vz + mz * vx) > 200 || mx * vx + mz * vz < -180) continue;
        for (const b of cell.buildings) {
          const bx = b.cx - cx, bz = b.cz - cz, al = bx * vx + bz * vz;
          if (al < 3 || al > l) continue;
          if (Math.abs(bx * -vz + bz * vx) > b.rad * 0.55) continue;
          const g = b.gy !== undefined ? b.gy : (b._gy !== undefined ? b._gy : (b._gy = cell.lat ? cell.lat.heightAt(b.cx, b.cz) : 0));
          if ((g + b.h - cy) / (al + b.rad * 0.5) > slope + 0.008) { blocked = true; break; }
        }
      }
      if (!blocked) free++;
    }
    return !free;
  }
  /**
   * Does a real model on screen hold the roof over a platform at (x, z), its floor at height y? THE one place that decides between the
   * sources of such a roof: where this says yes, the roof made from the station data (js/platforms.js) is not drawn. Never both, and never
   * none: a model whose roof was taken away there with the room of the trains, or that ends under the platform, holds nothing.
   */
  modelRoof(x, z, y) {
    const p = this.G.plateau;
    return !!(p && p.enabled && p.roofOver(x, z, y));
  }
  // … or is it the roof that the map has there, as long as that one is drawn (no real model stands for it)?
  _mapRoof(cell, x, z) {
    for (const b of cell.buildings) {
      if (b.hidden || !(b.estimated && b.minH > 2.4 && b.h - b.minH < 0.5) || x < b.cx - b.rad || x > b.cx + b.rad || z < b.cz - b.rad || z > b.cz + b.rad) continue;
      if (pointInRing(b.ring, x, z)) return true;
    }
    return false;
  }
  // what of the mesh 'elevated' of each cell is drawn: without the roofs over platforms that a real model holds, and with what is
  // seen from near by only for the cells around the camera
  _details(cam) {
    const x = cam.position.x, z = cam.position.z;
    let n = 0;
    const R = this.G.config.q.detail || 70;               // (m: how near the details are drawn, js/config.js)
    for (const cell of this.G.world.cells.values()) {
      const m = cell.elevMesh === undefined ? (cell.elevMesh = (cell.meshes && cell.meshes.find && cell.meshes.find((o) => o.isMesh && o.name === 'elevated' && (o.userData.near || o.userData.roofEnd))) || null) : cell.elevMesh;
      const w = this._wallMesh(cell);
      if (!m && !w) continue;
      const dx = Math.max(cell.x0 - x, 0, x - cell.x1), dz = Math.max(cell.z0 - z, 0, z - cell.z1), here = dx * dx + dz * dz < R * R;
      if (w) this._quads(w, cell, x, z, here ? R : 0);
      if (!m) continue;
      const u = m.userData;
      if (u.near) { this._quads(m, cell, x, z, here ? R : 0); if (here) n++; }
      if (!u.roofEnd) continue;
      this._roofs(m, cell);
      const h = u.roofMesh || m, s = u.start || 0, e = u.roofMesh ? u.roofEnd : u.near || m.geometry.index.count;      // (a small mesh draws its roofs and its body in one)
      if (h.geometry.drawRange.start !== s || h.geometry.drawRange.count !== e - s) { h.geometry.setDrawRange(s, e - s); h.visible = e > s; }
    }
    this.stats.details = n;
  }
  // Before each picture: the pieces (js/meshers.js) that lie wholly beyond the end of the haze AND below the level of the camera are left out. They have the
  // colour of the horizon there, and so has all that comes behind them on the same lines of sight, which lead down: ground, houses, towers (pale only from
  // 28 m on, js/sky.js twFar), dome. What rises above the camera's level is drawn although it is hazed: it covers clouds and towers. (0.5 m: js/meshers.js
  // lifts the layers of the ground a little.) A bridge that is seen beyond the haze has a haze of its own: as long as one is there nothing is left out
  _beyond(cam) {
    const F = this.G.scene.fog, C = cam.position, x = C.x, z = C.z; if (!F) return;
    let end = F.far + 0.5; const high = Math.min(F.color.g + 28, C.y - 0.5);
    for (const e of this.items.values()) if (e.mesh && e.mesh.visible && Math.hypot(e.item.x - x, e.item.z - z) + e.item.r > F.far) { end = Infinity; break; }
    for (const cell of this.G.world.cells.values()) if (cell.pieces) for (const p of cell.pieces) { const on = p.top > high || rectDist(p, x, z) < end; if (p.mesh.visible !== on) p.mesh.visible = on; }
  }
  // The end of a mesh holds what is seen from near by only, square by square (js/wallfaces.js: byQuads): a mesh of its own for each square that the
  // camera is nearer to than R (made when it first is)
  _quads(m, cell, x, z, R) {
    const u = m.userData, Q = u.quads; if (!Q || (!R && !u.shown)) return;
    const n = Math.round(Math.sqrt(Q.length)), sx = (cell.x1 - cell.x0) / n, sz = (cell.z1 - cell.z0) / n, S = u.squares || (u.squares = []);
    u.shown = false;
    for (let q = 0, from = u.near; q < Q.length; from += Q[q++]) {
      if (!Q[q]) continue;
      const x0 = cell.x0 + (q % n) * sx, z0 = cell.z0 + Math.floor(q / n) * sz, dx = Math.max(x0 - x, 0, x - x0 - sx), dz = Math.max(z0 - z, 0, z - z0 - sz), on = dx * dx + dz * dz < R * R;
      if (on) { if (!S[q]) S[q] = piece(m, from, Q[q], u.quadB, q * 4, ' near'); u.shown = true; }
      if (S[q]) S[q].visible = on;
    }
  }
  // rails, posts and plants of retaining walls, in a cell without any rigid thing: at the end of its mesh of the streets (js/wallfaces.js)
  _wallMesh(cell) {
    if (cell.wallMesh === undefined) cell.wallMesh = (cell.meshes && cell.meshes.find && cell.meshes.find((o) => o.isMesh && o.name === 'roads' && o.userData.near)) || null;
    return cell.wallMesh;
  }
  // the roofs over platforms at the head of a mesh: is each still held by a real model (modelRoof)? Looked at four times a second
  _roofs(m, cell) {
    // the pieces a model holds are moved to the head of the roof block and the drawing starts behind them: what is not drawn costs nothing
    const u = m.userData, R = u.roofs, ix = m.geometry.index, A = ix.array, n = R.length / 6;
    if (!u.held) { u.held = new Uint8Array(n); u.start = 0; }
    let changed = false, off = 0;
    for (let i = 0, k = 0; k < n; i += 6, k++) { const h = this.modelRoof(R[i], R[i + 1], R[i + 4]) || (R[i + 5] && this._mapRoof(cell, R[i], R[i + 1])) ? 1 : 0; if (h !== u.held[k]) { u.held[k] = h; changed = true; } if (h) off += R[i + 3] - R[i + 2]; }
    if (!changed) return;
    const next = []; for (let pass = 1; pass >= 0; pass--) for (let k = 0; k < n; k++) if (u.held[k] === pass) next.push(k);
    u.roofOrder = reorder(A, 0, u.roofOrder || Array.from(u.held, (h, k) => k), next, (k) => R[k * 6 + 3] - R[k * 6 + 2]);
    ix.addUpdateRange(0, u.roofEnd); ix.needsUpdate = true; u.start = off;
  }
}
