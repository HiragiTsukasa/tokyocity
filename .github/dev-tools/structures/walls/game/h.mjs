// builds the cells around places in Node: import { place, PL } from './h.mjs'
import { createRequire } from 'module'; import { existsSync, readFileSync } from 'fs';
const require = createRequire(import.meta.url), S = '/tmp/claude-0/s/543019230490/scratchpad/', ROOT = process.env.ROOT || '/tmp/claude-0/s/543019230490/scratchpad/wt/struct-walls';
process.env.ROOT = ROOT;
const M0 = require(S + 'fl/tools/rig/mosaic.cjs'), T0 = require(S + 'ws/tools/tw.cjs');
const imp = (f) => import(ROOT + '/js/' + f + '.js?v=7');
export const { CellBuilder } = await imp('cellbuilder'), { Terrain } = await imp('terrain'), geo = await imp('geo'), levels = await imp('levels');
export const tw = T0.load(ROOT), KEYM = 1048576, K = 8, tiles = T0.tiles;
export const PL = { tokyo: [35.681236, 139.767125], yurakucho: [35.6750, 139.7630], kanda: [35.6918, 139.7709], akihabara: [35.6984, 139.7731], okachimachi: [35.7074, 139.7747], ueno: [35.7138, 139.7773], ryogoku: [35.6958, 139.7935], kinshicho: [35.6967, 139.8140], nakameguro: [35.6443, 139.6990], koenji: [35.7054, 139.6497], ogikubo: [35.7045, 139.6201], kamata: [35.5625, 139.7160], shinagawa: [35.6285, 139.7388], nippori: [35.7281, 139.7708], oji: [35.7528, 139.7380], nishikasai: [35.6647, 139.8593], shibuya: [35.6580, 139.7016], nihombashi: [35.6840, 139.7744], hakozaki: [35.6822, 139.7870], ohashi: [35.6520, 139.6880], rainbow: [35.6365, 139.7635], tachikawa: [35.6980, 139.4137], tamacenter: [35.6250, 139.4240], hachioji: [35.6556, 139.3389], daitabashi: [35.6724, 139.6600], karasuyama: [35.66801, 139.60085], tsukiji: [35.6690, 139.7690], meguro: [35.63862, 139.71687], komagome: [35.7365, 139.7470], ikebukuro: [35.7295, 139.7109], setagaya: [35.6464, 139.6533], okutama: [35.8092, 139.0962] };
(await imp('surfaces')).setupSurfaces(true);
const terr = new Terrain({ memoryMB: 4096 }); await terr.init({ index: M0.D, worker: false });
async function load(t, x0, z0, x1, z1) { const r = t._tileRange(x0, z0, x1, z1); for (let ty = r.ty0; ty <= r.ty1; ty++) for (let tx = r.tx0; tx <= r.tx1; tx++) { if (t.tiles.has(t._key(tx, ty))) continue; const d = await M0.tile(tx, ty); t._setTile(tx, ty, d.h ? d.h : d, d.q); } }
export const cache = new Map();
export async function place(nm, rad = 250, o = {}) {
  const p = PL[nm] || nm.split(',').map(Number), w = Math.abs(p[0]) < 90 && p[1] > 100 ? geo.lonLatToWorld(p[1], p[0]) : { x: p[0], z: p[1] };
  let sent = null; const B = new CellBuilder({ send: (m) => { if (m.type === 'cell') sent = m; }, wake: null, terrain: terr, tiles: null });
  if (tw.store && !globalThis.SP) { const s = tw.store, T = globalThis.TWStruct; globalThis.SP = T.page({ base: ROOT + '/data/struct/', keep: 400, fetch: (u) => { u = u.replace(/\?.*/, ''); return Promise.resolve(existsSync(u) ? new Uint8Array(readFileSync(u)) : null); } }); globalThis.SP.stub = s; } if (globalThis.SP) B.struct = globalThis.SP;
  const n = 16384, X = 20037508.342789244, R = 800;
  const ll = (x, z) => { const q = geo.worldToLonLat(x, z); return tiles.tileOf(q.lon !== undefined ? q.lon : q[0], q.lat !== undefined ? q.lat : q[1]); };
  const [tx0, ty0] = ll(w.x - rad - R, w.z - rad - R), [tx1, ty1] = ll(w.x + rad + R, w.z + rad + R);
  let ms = 0;
  for (let ty = Math.min(ty0, ty1); ty <= Math.max(ty0, ty1); ty++) for (let tx = Math.min(tx0, tx1); tx <= Math.max(tx0, tx1); tx++) {
    const k = tx * KEYM + ty; let d = cache.get(k);
    if (d === undefined) { try { if (o.fetch !== false && tiles.need) await tiles.need(tx, ty); d = await tw.tile(tx, ty); ms += d.ms; if (globalThis.SP) { const t = await tw.store.load(tx, ty); if (t) SP.store.put(t); } } catch (e) { if (process.env.LOUD) console.error('tile', tx, ty, e); d = null; } cache.set(k, d); }
    B._tiles.set(k, { key: k, tx, ty, state: d ? 'ready' : 'failed', data: d, used: 0, walls: process.env.NOWALLS ? null : d && tw.store && tw.store.peek(tx, ty) && !process.env.NOWALLS ? tw.store.peek(tx, ty).walls : null });
  }
  await load(terr, w.x - rad - 900, w.z - rad - 900, w.x + rad + 900, w.z + rad + 900);
  const list = [], cc = (x, z) => { for (const t of B._tiles.values()) { const d = t.data; if (!d) continue; if (x < d.xb[0] || x >= d.xb[K] || z < d.zb[0] || z >= d.zb[K]) continue; let i = 0, j = 0; while (x >= d.xb[i + 1]) i++; while (z >= d.zb[j + 1]) j++; return [t.tx * K + i, t.ty * K + j]; } return null; };
  const a = cc(w.x - rad, w.z - rad), b = cc(w.x + rad, w.z + rad), cells = [], steps = [];
  if (!a || !b) throw new Error('no tile there');
  for (let gy = a[1]; gy <= b[1]; gy++) for (let gx = a[0]; gx <= b[0]; gx++) {
    const t = B._tiles.get(Math.floor(gx / K) * KEYM + Math.floor(gy / K)); if (!t || t.state !== 'ready') continue;
    const c = B._makeCell(t, gx, gy), g = B._buildGen(c, t), t0 = performance.now(); let r; do r = g.next(); while (!r.done);
    c.ms = performance.now() - t0; c.tileOf = t; c.hy = B.hydro.of(t);
    const keep = { tw: c.tw, waysBy: c.waysBy };
    B._builder = { cell: c, gen: g, ms: 1, failed: false }; B._finishBuild(B._builder); Object.assign(c, keep); cells.push(c);
  }
  return { B, cells, w, ms };
}
