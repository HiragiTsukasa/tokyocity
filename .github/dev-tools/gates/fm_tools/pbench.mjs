// The real buildings in Node, without a browser: the world of the shipped code around a point (cells within R), the
// shipped js/plateau.js and js/plateauworker.js (run in this thread) on the real files from the gate's disk cache.
//   const B = await bench({ lat, lon, R, q:'mid', lite:true, mixed:false });   B = { G, W, pl, geo, X, Z, THREE, log }
// ROOT (environment): the checkout to test. mixed: cells arrive one after another while tiles come in.
import { createRequire } from 'module';
import fs from 'fs';
import path from 'path';
import vm from 'vm';
const require = createRequire(import.meta.url);
export const S = '/tmp/claude-0/s/543019230490/scratchpad/';
export const ROOT = process.env.ROOT || S + 'wt/fix-models';
process.env.ROOT = ROOT;
const { cachedGet } = require(S + 'gate/tools/g.js');
const net = { hit: 0, miss: 0 };
const LOCAL = 'http://local/';
async function fetchShim(url, o = {}) {
  url = String(url);
  const mk = (status, body, headers) => ({ ok: status >= 200 && status < 300, status, headers: { get: (k) => (headers && headers[k.toLowerCase()] !== undefined ? String(headers[k.toLowerCase()]) : null) }, body: null,
    arrayBuffer: async () => { const u = new Uint8Array(body.length); u.set(body); return u.buffer; }, json: async () => JSON.parse(Buffer.from(body).toString('utf8')), text: async () => Buffer.from(body).toString('utf8') });
  if (url.startsWith(LOCAL)) { const f = path.join(ROOT, url.slice(LOCAL.length).split('?')[0]); try { return mk(200, fs.readFileSync(f), {}); } catch (e) { return mk(404, Buffer.from('nf'), {}); } }
  if (o.method && o.method !== 'GET') return mk(500, Buffer.from('x'), {});
  const h = {}; for (const k in o.headers || {}) h[k.toLowerCase()] = o.headers[k];
  h.origin = 'http://localhost';
  const r = await cachedGet(url, h);
  if (r.hit) net.hit++; else net.miss++;
  return mk(r.meta.status, r.body, r.meta.headers);
}
class WorkerShim {
  constructor(url) {
    const file = path.join(ROOT, url.slice(LOCAL.length).split('?')[0]), src = fs.readFileSync(file, 'utf8');
    const self = this.self = { postMessage: (m) => { setTimeout(() => { if (this.onmessage && !this.dead) this.onmessage({ data: m }); }, 0); }, onmessage: null };
    const importScripts = (u) => { const code = fs.readFileSync(path.join(ROOT, u.slice(LOCAL.length).split('?')[0]), 'utf8'); self.DracoDecoderModule = vm.runInThisContext('(function(){ var module, exports, process, require; ' + code + '\n; return DracoDecoderModule; })')(); };
    const createImageBitmap = async (b, o = {}) => ({ width: o.resizeWidth || 512, height: o.resizeHeight || 512, close() {} });
    self.self = self;
    new Function('self', 'importScripts', 'fetch', 'createImageBitmap', 'OffscreenCanvas', src + '\n;self.__handler = typeof onmessage !== "undefined" ? onmessage : null;')(self, importScripts, fetchShim, createImageBitmap, undefined);
  }
  postMessage(m) { const s = this.self; setTimeout(() => { if (!this.dead && s.onmessage) s.onmessage({ data: m }); }, 0); }
  terminate() { this.dead = true; }
}
globalThis.Worker = WorkerShim;
globalThis.fetch = fetchShim;
if (!globalThis.location) globalThis.location = { search: '' };
let RIG = null;
export async function bench(o) {
  const { rig } = await import(S + 'rr/tools/nodeworld.mjs');
  if (!RIG) RIG = await rig();
  const { geo, World, M, tw, K, KEYM } = RIG;
  const THREE = await import(ROOT + '/lib/three.module.min.js');
  const { load, makeTerrain } = await import(S + 'terrain/tools/tnode.mjs');
  const { Plateau } = await import(ROOT + '/js/plateau.js?' + (globalThis.VQ || 'v=4'));
  const { CONFIG, setQuality } = await import(ROOT + '/js/config.js?' + (globalThis.VQ || 'v=4'));
  setQuality(o.q || 'mid');
  const c = geo.lonLatToWorld(o.lon, o.lat), X = c.x, Z = c.z, R = o.R || (CONFIG.q.viewRadius + 48);
  const terrain = await makeTerrain();
  const renderer = { capabilities: { isWebGL2: true, getMaxAnisotropy: () => 4, maxTextureSize: 4096 }, getContext: () => ({ getContextAttributes: () => ({ antialias: true }) }), initTexture() {}, extensions: { has: () => true, get: () => null }, getRenderTarget: () => null, setRenderTarget() {}, render() {} };
  const G = { terrain, config: { q: CONFIG.q, quality: CONFIG.quality, WALK: 1.4, RUN: 4.2 }, renderer, scene: { add() {} }, paused: true, noRender: true };
  const W = new World(G); G.world = W; M.initMeshers(renderer);
  // map tiles
  const tileXY = (x, z) => { const ll = geo.worldToLonLat(x, z), n = 16384, r = ll.lat * Math.PI / 180; return [Math.floor((ll.lon + 180) / 360 * n), Math.floor((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * n)]; };
  const a = tileXY(X - R - 300, Z - R - 300), b = tileXY(X + R + 300, Z + R + 300);
  for (let y = a[1]; y <= b[1]; y++) for (let x = a[0]; x <= b[0]; x++) { const k = x * KEYM + y; let d = null; try { d = tw.tile(x, y); } catch (e) { console.log('tile', x, y, e.message); } W._tiles.set(k, { key: k, tx: x, ty: y, state: d ? 'ready' : 'failed', data: d, used: 0 }); }
  await load(terrain, X - R - 700, Z - R - 700, X + R + 700, Z + R + 700);
  const jobs = [];
  for (const T of W._tiles.values()) { if (!T.data) continue; for (let cy = 0; cy < K; cy++) for (let cx = 0; cx < K; cx++) {
    const r = W._cellRect(T.tx * K + cx, T.ty * K + cy), d = Math.hypot(Math.max(r.x0 - X, 0, X - r.x1), Math.max(r.z0 - Z, 0, Z - r.z1));
    if (d <= R) jobs.push({ d, T, gx: T.tx * K + cx, gy: T.ty * K + cy }); } }
  jobs.sort((p, q) => p.d - q.d);
  const addCell = (j) => { const cell = W._makeCell(j.T, j.gx, j.gy), g = W._buildGen(cell, j.T); let r; do r = g.next(); while (!r.done); W._buildCollision(cell); W.cells.set(cell.key, cell); W._nDecks += cell.decks.length; if (W.stats) W.stats.cellsBuilt = (W.stats.cellsBuilt || 0) + 1; for (const fn of W._builtCbs) fn(cell); return cell; };
  const pl = new Plateau(G, { quality: o.q || 'mid', lite: o.lite !== false, base: LOCAL, enabled: true });
  G.plateau = pl;
  if (!o.mixed) for (const j of jobs) addCell(j);
  await pl.init();
  let ci = o.mixed ? 0 : jobs.length, quiet = 0, frames = 0, wallMax = 0;
  const t0 = Date.now(), wait = o.timeout || 240000;
  while (Date.now() - t0 < wait) {
    if (ci < jobs.length && frames % (o.every || 6) === 0) addCell(jobs[ci++]);
    pl.update(X, Z); frames++;
    await new Promise((r) => setTimeout(r, 1));
    const busy = ci < jobs.length || pl.jobs.size || pl._queue.length || pl._wallDirty.size || pl._cellDirty.size || pl._seatDirty.size || pl._fading.length || pl.status.loading || !pl._shown.length;
    if (!busy) { if (++quiet > 40) break; } else quiet = 0;
  }
  return { G, W, pl, geo, X, Z, THREE, CONFIG, net, frames, ms: Date.now() - t0, cells: jobs.length };
}
/** All triangles of the real models on screen, in world coordinates, on a grid: hit(p, q) → nearest crossing { f, tile, bld, n } of the segment p → q. */
export function triIndex(pl, X, Z, R, only) {
  const C = 4, nx = Math.ceil(2 * R / C), bins = new Array(nx * nx), T = [], B = [], KT = [];
  const x0 = X - R, z0 = Z - R;
  for (const t of pl._shown) {
    if (only && !only(t)) continue;
    const ms = t.meshes.map((m, k) => [m, t.bids[k]]); if (t.liner) ms.push([t.liner, null]);
    for (const [m, bid] of ms) {
      if (m.visible === false) continue;
      const g = m.geometry, P = g.attributes.position.array, ix = g.index ? g.index.array : null, all = ix ? ix.length : P.length / 3, s = g.drawRange.start, e = Math.min(all, s + (g.drawRange.count === Infinity ? all : g.drawRange.count));
      for (let f = s; f + 2 < e; f += 3) {
        const a = ix ? ix[f] : f, b = ix ? ix[f + 1] : f + 1, c = ix ? ix[f + 2] : f + 2;
        const ax = P[a * 3] + t.ox, ay = P[a * 3 + 1], az = P[a * 3 + 2] + t.oz, bx = P[b * 3] + t.ox, by = P[b * 3 + 1], bz = P[b * 3 + 2] + t.oz, cx = P[c * 3] + t.ox, cy = P[c * 3 + 1], cz = P[c * 3 + 2] + t.oz;
        const i0 = Math.max(0, Math.floor((Math.min(ax, bx, cx) - x0) / C)), i1 = Math.min(nx - 1, Math.floor((Math.max(ax, bx, cx) - x0) / C)), j0 = Math.max(0, Math.floor((Math.min(az, bz, cz) - z0) / C)), j1 = Math.min(nx - 1, Math.floor((Math.max(az, bz, cz) - z0) / C));
        if (i0 > i1 || j0 > j1) continue;
        const id = T.length / 9; T.push(ax, ay, az, bx, by, bz, cx, cy, cz); B.push(bid ? bid[a] : -1); KT.push(t);
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) (bins[j * nx + i] || (bins[j * nx + i] = [])).push(id);
      }
    }
  }
  const D = new Float64Array(T);
  const test = (id, p, d) => {
    const o = id * 9, e1x = D[o + 3] - D[o], e1y = D[o + 4] - D[o + 1], e1z = D[o + 5] - D[o + 2], e2x = D[o + 6] - D[o], e2y = D[o + 7] - D[o + 1], e2z = D[o + 8] - D[o + 2];
    const hx = d[1] * e2z - d[2] * e2y, hy = d[2] * e2x - d[0] * e2z, hz = d[0] * e2y - d[1] * e2x, det = e1x * hx + e1y * hy + e1z * hz;
    if (Math.abs(det) < 1e-9) return -1;
    const iv = 1 / det, sx = p[0] - D[o], sy = p[1] - D[o + 1], sz = p[2] - D[o + 2], u = iv * (sx * hx + sy * hy + sz * hz); if (u < 0 || u > 1) return -1;
    const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = iv * (d[0] * qx + d[1] * qy + d[2] * qz); if (v < 0 || u + v > 1) return -1;
    const f = iv * (e2x * qx + e2y * qy + e2z * qz); return f >= 0 && f <= 1 ? f : -1;
  };
  const hits = (p, q, all) => {
    const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], i0 = Math.max(0, Math.floor((Math.min(p[0], q[0]) - x0) / C)), i1 = Math.min(nx - 1, Math.floor((Math.max(p[0], q[0]) - x0) / C)), j0 = Math.max(0, Math.floor((Math.min(p[2], q[2]) - z0) / C)), j1 = Math.min(nx - 1, Math.floor((Math.max(p[2], q[2]) - z0) / C));
    let best = null; const seen = all ? new Set() : null, L = [];
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const b = bins[j * nx + i]; if (!b) continue; for (const id of b) { if (seen) { if (seen.has(id)) continue; seen.add(id); } const f = test(id, p, d); if (f < 0) continue; const o = id * 9, n = [(D[o + 4] - D[o + 1]) * (D[o + 8] - D[o + 2]) - (D[o + 5] - D[o + 2]) * (D[o + 7] - D[o + 1]), (D[o + 5] - D[o + 2]) * (D[o + 6] - D[o]) - (D[o + 3] - D[o]) * (D[o + 8] - D[o + 2]), (D[o + 3] - D[o]) * (D[o + 7] - D[o + 1]) - (D[o + 4] - D[o + 1]) * (D[o + 6] - D[o])], l = Math.hypot(...n) || 1; const h = { f, id, t: KT[id], i: B[id], n: n.map((v) => v / l), at: [p[0] + d[0] * f, p[1] + d[1] * f, p[2] + d[2] * f] }; if (all) L.push(h); else if (!best || f < best.f) best = h; } }
    return all ? L.sort((a, b) => a.f - b.f) : best;
  };
  return { hits, n: T.length / 9, D, own: (id) => [KT[id], B[id]] };
}
