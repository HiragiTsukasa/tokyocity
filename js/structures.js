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
import './structdata.js?v=7';
import './structshapes.js?v=7';

const STRUCT = new URL('../data/struct/', import.meta.url).href;
const DETAIL_NEAR = 70;                        // the details of a cell are drawn when the camera is in it or this near to it (m)
const LOADS = 2;                               // landmark files on their way at a time
const FAR_ROLES = { superstructure: 1, pier: 1, deck: 1, cable: 1, roof: 1 }, FULL_NEAR = 150;        // from farther away only these parts
const SEEN_FAR = 3500, FAR_MAX = 2;            // beyond the fog: up to this distance (m), in a haze that is full there; so many at a time, those that stand highest in the view
const SHADOW_NEAR = 150;                       // the nearest bridge casts a shadow within this distance
const ROLE_ORDER = ['superstructure', 'pier', 'deck', 'roof', 'cable', 'top', 'railing'];

export class Structures {
  constructor(G) {
    this.G = G;
    this.items = new Map();                    // key -> { item, state: 0 asked | 1 here | 2 none, mesh, far, boxes }
    this.pending = 0; this._t = 0; this._d = 0; this._n = 0; this._far = [];
    this.stats = { shown: 0, tris: 0, details: 0, loaded: 0 };
    this.group = new THREE.Group(); this.group.name = 'landmarks';
    G.scene.add(this.group);
    const TW = globalThis.TWStruct;
    this.P = TW && TW.page ? TW.page({ base: STRUCT, query: '?v=7', marks: 16 }) : null;
    this.L = this.P ? this.P.landmarks : null;
    if (G.world && G.world.onCellBuilt) G.world.onCellBuilt((c) => this._cellBuilt(c));
  }
  // painted in the colours of the files; hazed by their own distances (uLm: how much nearer it is drawn, where the haze begins, where it is full)
  _material() {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
    m.userData.uLm = { value: new THREE.Vector3(1, 200, 400) };      // (a material for each bridge: they share the program, not these numbers)
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uLm = m.userData.uLm;
      sh.fragmentShader = sh.fragmentShader.replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\nuniform vec3 uLm;')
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
    m.customProgramCacheKey = () => 'tw-landmark2';
    return m;
  }
  _mesh(it, item) {
    const parts = it.parts.slice().sort((a, b) => ROLE_ORDER.indexOf(a.role) - ROLE_ORDER.indexOf(b.role));
    let nv = 0, ni = 0, far = 0;
    for (const p of parts) { nv += p.position.length / 3; ni += p.index.length; }
    const pos = new Float32Array(nv * 3), col = new Uint8Array(nv * 3), idx = nv < 65536 ? new Uint16Array(ni) : new Uint32Array(ni), c = new THREE.Color();
    let v = 0, i = 0;
    for (const p of parts) {
      pos.set(p.position, v * 3);
      c.set(p.color || '#9aa0a0');                         // (sRGB text -> linear, as the vertex colours are read)
      const r = Math.round(c.r * 255), g = Math.round(c.g * 255), b = Math.round(c.b * 255);
      for (let k = 0, n = p.position.length / 3; k < n; k++) { col[(v + k) * 3] = r; col[(v + k) * 3 + 1] = g; col[(v + k) * 3 + 2] = b; }
      for (let k = 0; k < p.index.length; k++) idx[i + k] = p.index[k] + v;
      v += p.position.length / 3; i += p.index.length;
      if (FAR_ROLES[p.role]) far = i;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3, true));
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, this._material());
    mesh.name = 'landmark ' + item.key; mesh.matrixAutoUpdate = false; mesh.castShadow = false; mesh.receiveShadow = true;
    mesh.userData = { x: it.x, z: it.z, far, all: ni };
    return mesh;
  }
  // the piers of a landmark as boxes: each connected piece of a part 'pier' that stands on land
  _boxes(it) {
    const out = [];
    for (const p of it.parts) {
      if (p.role !== 'pier') continue;
      const V = p.position, I = p.index, n = V.length / 3, par = new Int32Array(n), find = (a) => { while (par[a] !== a) { par[a] = par[par[a]]; a = par[a]; } return a; };
      for (let k = 0; k < n; k++) par[k] = k;
      const seen = new Map();                              // corners at the same place are one corner
      for (let k = 0; k < n; k++) { const key = Math.round(V[k * 3] * 20) + '_' + Math.round(V[k * 3 + 1] * 20) + '_' + Math.round(V[k * 3 + 2] * 20), o = seen.get(key); if (o === undefined) seen.set(key, k); else par[find(k)] = find(o); }
      for (let k = 0; k + 2 < I.length; k += 3) { const a = find(I[k]), b = find(I[k + 1]), c = find(I[k + 2]); par[b] = a; par[find(c)] = a; }
      const B = new Map();
      for (let k = 0; k < n; k++) { const r = find(k); let b = B.get(r); if (!b) B.set(r, b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]); const x = V[k * 3], y = V[k * 3 + 1], z = V[k * 3 + 2]; if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (z < b[2]) b[2] = z; if (x > b[3]) b[3] = x; if (y > b[4]) b[4] = y; if (z > b[5]) b[5] = z; }
      for (const b of B.values()) if (b[3] - b[0] > 0.3 && b[5] - b[2] > 0.3 && b[4] - b[1] > 1.2 && b[3] - b[0] < 40 && b[5] - b[2] < 40) out.push({ x: it.x + (b[0] + b[3]) / 2, z: it.z + (b[2] + b[5]) / 2, ux: 1, uz: 0, a: (b[3] - b[0]) / 2, w: (b[5] - b[2]) / 2, y1: b[4], y0: b[1], lm: 1 });
    }
    return out;
  }
  _cellBuilt(cell) { for (const e of this.items.values()) if (e.boxes) this._collide(cell, e.boxes); }
  _collide(cell, boxes) {
    let any = false;
    for (const b of boxes) if (b.x >= cell.x0 && b.x < cell.x1 && b.z >= cell.z0 && b.z < cell.z1 && !cell.columns.includes(b) && !this._wayThrough(cell, b)) { cell.columns.push(b); any = true; }
    if (!any) return;
    const cb = cell._cbb || (cell._cbb = [Infinity, Infinity, -Infinity, -Infinity]);
    for (const c of cell.columns) { const e = c.a + c.w; cb[0] = Math.min(cb[0], c.x - e); cb[1] = Math.min(cb[1], c.z - e); cb[2] = Math.max(cb[2], c.x + e); cb[3] = Math.max(cb[3], c.z + e); }
  }
  // does a way of the map lead through the box (a passage through an abutment)? Then it must not stop anybody
  _wayThrough(cell, b) {
    const x0 = b.x - b.a - 0.4, x1 = b.x + b.a + 0.4, z0 = b.z - b.w - 0.4, z1 = b.z + b.w + 0.4;
    for (const rd of cell.roads) {
      if (rd.tunnel || rd.cls === 'rail' || rd.cls === 'transit') continue;
      const p = rd.pts;
      for (let i = 0; i + 3 < p.length; i += 2) {
        let t0 = 0, t1 = 1;
        const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1];
        for (const [d, lo, hi, o] of [[dx, x0, x1, p[i]], [dz, z0, z1, p[i + 1]]]) { if (Math.abs(d) < 1e-9) { if (o < lo || o > hi) t0 = 2; continue; } const a = (lo - o) / d, c = (hi - o) / d; t0 = Math.max(t0, Math.min(a, c)); t1 = Math.min(t1, Math.max(a, c)); }
        if (t0 <= t1) return true;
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
      e.mesh = this._mesh(it, item); e.state = 1; e.boxes = this._boxes(it);
      this.group.add(e.mesh); this.stats.loaded++;
      for (const c of this.G.world.cells.values()) this._collide(c, e.boxes);
    }).catch(() => { this.pending--; e.state = 2; e.t = performance.now(); });
  }
  _drop(key, e) {
    if (e.mesh) { this.group.remove(e.mesh); e.mesh.geometry.dispose(); e.mesh.material.dispose(); }
    if (e.boxes) for (const c of this.G.world.cells.values()) { const n = c.columns.length; c.columns = c.columns.filter((b) => !e.boxes.includes(b)); if (c.columns.length !== n && !c.columns.length) c._cbb = null; }
    this.items.delete(key);
  }
  /** each frame: x, z of the walker (or of what the view follows) */
  update(dt, x, z) {
    const G = this.G, cam = G.camera;
    this._d += dt;
    if (this._d > 0.25) { this._d = 0; this._details(cam); }
    if (!this.L) return;
    this._t += dt;
    const tick = this._t > 0.5;
    if (tick) {
      this._t = 0;
      const near = this.L.near(x, z), want = new Set();
      for (const { item } of near) { want.add(item.key); if (!this.items.has(item.key) && this.pending < LOADS) this._load(item); }
      for (const [key, e] of this.items) if (!want.has(key) && (e.state !== 0) && Math.hypot(e.item.x - x, e.item.z - z) - e.item.r > e.item.show * 1.1) this._drop(key, e);
      for (const [key, e] of this.items) if (e.state === 2 && performance.now() - e.t > 30000 && want.has(key)) this.items.delete(key);      // (asked for once more)
    }
    // where each one is drawn: at its place, or nearer and smaller along the line of sight when it stands beyond what the camera draws
    const q = G.config.q, far = cam.far * 0.86, cx = cam.position.x, cy = cam.position.y, cz = cam.position.z, now = performance.now();
    let shown = 0, tris = 0, nearest = null, nd = SHADOW_NEAR;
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
        if (tick) e.seen = this._hidden(it, d, cx, cy, cz) ? (now - (e.seenAt || 0) < 3000) : (e.seenAt = now, true);
        if (!e.seen) { m.visible = false; continue; }
        e.rank = (it.h - cy) / Math.max(1, d); F.push(e);
      } else { shown++; tris += count / 3; }
    }
    if (F.length > FAR_MAX) F.sort((a, b) => b.rank - a.rank);
    for (let i = 0; i < F.length; i++) { if (i < FAR_MAX) { shown++; tris += F[i].count / 3; } else F[i].mesh.visible = false; }
    if (nearest) nearest.castShadow = true;
    this.stats.shown = shown; this.stats.tris = tris;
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
   * Does a real model on screen hold the roof over a platform at (x, z)? THE one place that decides between the two sources of such a
   * roof: where this says yes, the roof made from the station data (js/platforms.js) is not drawn. Never both.
   */
  modelRoof(x, z) {
    const p = this.G.plateau;
    return !!(p && p.enabled && (p.openAt(x, z) || p.heightAt(x, z) >= 0));
  }
  // what of the mesh 'elevated' of each cell is drawn: without the roofs over platforms that a real model holds, and with what is
  // seen from near by only for the cells around the camera
  _details(cam) {
    const x = cam.position.x, z = cam.position.z, ask = ++this._n % 4 === 0;
    let n = 0;
    for (const cell of this.G.world.cells.values()) {
      const m = cell.elevMesh === undefined ? (cell.elevMesh = (cell.meshes && cell.meshes.find && cell.meshes.find((o) => o.isMesh && o.name === 'elevated' && (o.userData.near || o.userData.roofEnd))) || null) : cell.elevMesh;
      const w = this._wallMesh(cell);
      if (!m && !w) continue;
      const dx = Math.max(cell.x0 - x, 0, x - cell.x1), dz = Math.max(cell.z0 - z, 0, z - cell.z1), here = dx * dx + dz * dz < DETAIL_NEAR * DETAIL_NEAR;
      if (w) { const all = here ? w.geometry.index.count : w.userData.near; if (w.geometry.drawRange.count !== all) w.geometry.setDrawRange(0, all); }
      if (!m) continue;
      const u = m.userData, on = !u.near || here;
      if (u.roofEnd && (ask || u.start === undefined)) this._roofs(m);
      const start = u.start || 0, count = (on ? m.geometry.index.count : u.near) - start, r = m.geometry.drawRange;
      if (r.start !== start || r.count !== count) m.geometry.setDrawRange(start, count);
      if (on && u.near) n++;
    }
    this.stats.details = n;
  }
  // rails, posts and plants of retaining walls, in a cell without any rigid thing: at the end of its mesh of the streets (js/wallfaces.js)
  _wallMesh(cell) {
    if (cell.wallMesh === undefined) cell.wallMesh = (cell.meshes && cell.meshes.find && cell.meshes.find((o) => o.isMesh && o.name === 'roads' && o.userData.near)) || null;
    return cell.wallMesh;
  }
  // the roofs over platforms at the head of a mesh: is each still held by a real model (modelRoof)? Looked at once a second
  _roofs(m) {
    // the pieces a model holds are moved to the head of the roof block and the drawing starts behind them: what is not drawn costs nothing
    const u = m.userData, R = u.roofs, ix = m.geometry.index, A = ix.array, n = R.length / 4;
    if (!u.held) { u.held = new Uint8Array(n); u.block = A.slice(0, u.roofEnd); u.start = 0; }
    let changed = false, off = 0;
    for (let i = 0, k = 0; k < n; i += 4, k++) { const h = this.modelRoof(R[i], R[i + 1]) ? 1 : 0; if (h !== u.held[k]) { u.held[k] = h; changed = true; } if (h) off += R[i + 3] - R[i + 2]; }
    if (!changed) return;
    let a = 0, b = off;
    for (let i = 0, k = 0; k < n; i += 4, k++) { const part = u.block.subarray(R[i + 2], R[i + 3]); if (u.held[k]) { A.set(part, a); a += part.length; } else { A.set(part, b); b += part.length; } }
    ix.needsUpdate = true; u.start = off;
  }
}
