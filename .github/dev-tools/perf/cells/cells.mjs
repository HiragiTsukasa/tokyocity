// The cells of an arrival, built in node: node cells.mjs <cpu|sum|prof|mem> <place,…> [rounds]   ROOT = checkout, QR = view radius (380 = 中), DROP = fields of a cell that sum leaves out (one that only one of two trees has)
import fs from 'fs'; import crypto from 'crypto'; import { createRequire } from 'module'; import inspector from 'inspector';
const require = createRequire(import.meta.url), S = '/tmp/claude-0/s/543019230490/scratchpad/', ROOT = process.env.ROOT || S + 'wt/perf-cells'; process.env.ROOT = ROOT;
const V = /\?v=(\d+)/.exec(fs.readFileSync(ROOT + '/js/cellbuilder.js', 'utf8'))[1], M0 = require(S + 'fl/tools/rig/mosaic.cjs'), T0 = require(S + 'sfl/tools/tw.cjs');
const imp = (f) => import(ROOT + '/js/' + f + '.js?v=' + V);
const { CellBuilder } = await imp('cellbuilder'), { Terrain } = await imp('terrain'), geo = await imp('geo'), { packCell } = await imp('cellpack'), step = await imp('step'); (await imp('surfaces')).setupSurfaces(true);
export const PL = { tokyo: [35.6812, 139.7671], shibuya: [35.6580, 139.7016], setagaya: [35.6460, 139.6530], shinjuku: [35.6905, 139.6985], akihabara: [35.6984, 139.7731], okutama: [35.8090, 139.0960], nihombashi: [35.6840, 139.7744], ueno: [35.7138, 139.7773], nakameguro: [35.6443, 139.6990], tachikawa: [35.6980, 139.4137], mejirodai: [35.7170, 139.7230] };
const KEYM = 1048576, K = 8, tw = T0.load(ROOT), cpu = () => +fs.readFileSync(`/proc/self/task/${process.pid}/schedstat`, 'utf8').split(' ')[0] / 1e6;
const terr = new Terrain({ memoryMB: 4096 }); await terr.init({ index: M0.D, worker: false });
const st = (u) => { u = u.replace(/\?.*/, ''); return Promise.resolve(fs.existsSync(u) ? new Uint8Array(fs.readFileSync(u)) : null); }, cache = new Map(); export { cache };
const newPage = () => (globalThis.TWStruct ? globalThis.TWStruct.page({ base: ROOT + '/data/struct/', keep: 400, marks: 12, fetch: st }) : null);
export async function setup(nm, R = +(process.env.QR || 380) + 48) {
  const w = geo.lonLatToWorld(PL[nm][1], PL[nm][0]), page = newPage(), B = new CellBuilder({ send: (m) => { if (m.type === 'cell') B.got = m.cell; }, wake: null, terrain: terr, tiles: null }); if (page) B.struct = page;
  const ll = (x, z) => { const q = geo.worldToLonLat(x, z); return T0.tiles.tileOf(q.lon !== undefined ? q.lon : q[0], q.lat !== undefined ? q.lat : q[1]); }, Q = R + 800;
  const [tx0, ty0] = ll(w.x - Q, w.z - Q), [tx1, ty1] = ll(w.x + Q, w.z + Q);
  for (let ty = Math.min(ty0, ty1); ty <= Math.max(ty0, ty1); ty++) for (let tx = Math.min(tx0, tx1); tx <= Math.max(tx0, tx1); tx++) {
    const k = tx * KEYM + ty; if (!cache.has(k)) { if (T0.tiles.need) await T0.tiles.need(tx, ty); cache.set(k, [await tw.tile(tx, ty), tw.store ? await tw.store.load(tx, ty) : null]); }
    const [d, t] = cache.get(k); if (t && page) page.store.put(t);
    B._tiles.set(k, { key: k, tx, ty, state: 'ready', data: d, used: 0, walls: t ? t.walls : null });
  }
  const r = terr._tileRange(w.x - Q, w.z - Q, w.x + Q, w.z + Q); for (let ty = r.ty0; ty <= r.ty1; ty++) for (let tx = r.tx0; tx <= r.tx1; tx++) if (!terr.tiles.has(terr._key(tx, ty))) { const d = await M0.tile(tx, ty); terr._setTile(tx, ty, d.h ? d.h : d, d.q); }
  const L = []; for (const t of B._tiles.values()) { const d = t.data; for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) { const dx = Math.max(d.xb[i] - w.x, 0, w.x - d.xb[i + 1]), dz = Math.max(d.zb[j] - w.z, 0, w.z - d.zb[j + 1]), D = Math.hypot(dx, dz); if (D <= R) L.push([D, t, t.tx * K + i, t.ty * K + j]); } }
  L.sort((a, b) => a[0] - b[0] || a[2] - b[2] || a[3] - b[3]); return { B, L };
}
export function build({ B, L }, each) { for (const [, t, gx, gy] of L) { B._begin(t, gx, gy, false); const b = B._builder; let r; do { step.begin(); r = b.gen.next(); } while (!r.done); B._finishBuild(b); each(B.got, packCell); B.got = null; if (process.env.REST && B.rest) B.rest(); } }
const hash = (o) => { const h = crypto.createHash('sha1'), seen = new Map(); (function f(o, d) { if (o === null || o === undefined) return h.update('n'); if (typeof o !== 'object') { if (typeof o !== 'function') h.update(typeof o + String(Object.is(o, -0) ? '-0' : o) + ';'); return; } if (seen.has(o)) return h.update('@' + seen.get(o)); seen.set(o, seen.size); if (d > 14) throw new Error('deep'); if (ArrayBuffer.isView(o)) { h.update(o.constructor.name + o.length); return h.update(new Uint8Array(o.buffer, o.byteOffset, o.byteLength)); } if (Array.isArray(o)) { h.update('[' + o.length); return o.forEach((v) => f(v, d + 1)); } if (o instanceof Map || o instanceof Set) return f([...o], d + 1); for (const k of Object.keys(o).sort()) if (!/^(ms|buildMs|id)$/.test(k)) { h.update(k); f(o[k], d + 1); } })(o, 0); return h.digest('hex').slice(0, 12); };
const mode = process.argv[2], names = (process.argv[3] || 'tokyo,shibuya,setagaya,shinjuku,akihabara,okutama').split(','), n = +(process.argv[4] || 1), tag = ROOT.split('/').pop();
if (mode) for (const nm of names) {
  if (mode === 'sum') { const P = await setup(nm); build(P, (c, pack) => { for (const k of (process.env.DROP || '').split(',')) if (k) delete c[k]; const p = pack(c); console.log(nm, c.gx + '/' + c.gy, hash(p.data), hash(p.lats), hash(P.B.cells.get(c.key).buildings)); }); }
  if (mode === 'cpu') { const T = []; let cells = 0; for (let i = 0; i < n; i++) { const P = await setup(nm); if (global.gc) gc(); const t = cpu(); build(P, (c, pack) => pack(c)); T.push(cpu() - t); cells = P.L.length; } console.log(tag, nm, cells, T.map((x) => x.toFixed(0)).join(' ')); }
  if (mode === 'prof') { const s = new inspector.Session(); s.connect(); const post = (m, p) => new Promise((a, b) => s.post(m, p, (e, r) => e ? b(e) : a(r))); const P = await setup(nm); await post('Profiler.enable'); await post('Profiler.setSamplingInterval', { interval: 300 }); await post('Profiler.start'); build(P, (c, pack) => pack(c)); fs.writeFileSync(`${S}perffix/perf-cells/out/${tag}_${nm}.cpuprofile`, JSON.stringify((await post('Profiler.stop')).profile)); }
  if (mode === 'mem') { const P = await setup(nm); gc(); gc(); const a = process.memoryUsage(); build(P, (c, pack) => { pack(c); c.meshes = null; }); if (P.B.rest) P.B.rest(); gc(); gc(); const b = process.memoryUsage(); console.log(tag, nm, 'heap +' + ((b.heapUsed - a.heapUsed) / 1e6).toFixed(2), 'buffers +' + ((b.arrayBuffers - a.arrayBuffers) / 1e6).toFixed(2)); }
}
