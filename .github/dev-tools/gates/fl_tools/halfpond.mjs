// One pond on two map tiles, each half seen first without the other tile: do the halves end at one level?  usage: node halfpond.mjs
import { createRequire } from 'module';
import { rig } from './nodeworld.mjs';
const S = '/tmp/claude-0/s/543019230490/scratchpad/', R = await rig(), { makeTerrain, load } = await import('./rig/tnode.mjs'), { K, KEYM } = R, B = 12;
const inR = (r, x, z) => { let q = false; for (let i = 0, n = r.length >> 1, j = n - 1; i < n; j = i++) if ((r[i * 2 + 1] > z) !== (r[j * 2 + 1] > z) && x < (r[j * 2] - r[i * 2]) * (z - r[i * 2 + 1]) / (r[j * 2 + 1] - r[i * 2 + 1]) + r[i * 2]) q = !q; return q; };
async function pair(t1, t2) {
  const terrain = await makeTerrain(), G = { terrain, config: { q: { viewRadius: 280 }, quality: 'mid', WALK: 1.4, RUN: 4.2 }, renderer: { capabilities: { isWebGL2: true, getMaxAnisotropy: () => 4, maxTextureSize: 4096 }, getContext: () => ({ getContextAttributes: () => ({ antialias: true }) }), initTexture() {}, extensions: { has: () => true, get: () => null } }, scene: { add() {} } }, W = new R.World(G);
  const T = [t1, t2].map(([x, y]) => ({ key: x * KEYM + y, tx: x, ty: y, state: 'ready', data: R.tw.tile(x, y), used: 0 }));
  for (const t of T) await load(terrain, t.data.xb[0] - 700, t.data.zb[0] - 700, t.data.xb[K] + 700, t.data.zb[K] + 700);
  // pairs of still bodies with one id that touch at the common border
  const P = [], o = (t, b) => t.data.water.body.subarray(b * B, b * B + B), n = (t) => t.data.water.body.length / B;
  for (let a = 0; a < n(T[0]); a++) for (let b = 0; b < n(T[1]); b++) { const p = o(T[0], a), q = o(T[1], b); if (p[0] === 1 && q[0] === 1 && p[11] && p[11] === q[11]) P.push([a, b]); }
  const lv = (t, b) => { const k0 = o(t, b)[3]; return W.hydro.of(t).still(b, t.data.water.key[k0 * 3], t.data.water.key[k0 * 3 + 1]); };
  const only = (...l) => { W._tiles.clear(); for (const t of l) W._tiles.set(t.key, t); };
  for (const [a, b] of P) {
    W.hydro.levels.clear(); W.hydro.tiles && W.hydro.tiles.clear && W.hydro.tiles.clear();
    only(T[0]); const y1 = lv(T[0], a); only(T[1]); const y2 = lv(T[1], b); only(T[0], T[1]); const z1 = lv(T[0], a), z2 = lv(T[1], b);
    const p = o(T[0], a), ll = R.geo.worldToLonLat((p[5] + p[7]) / 2, (p[6] + p[8]) / 2);
    if (Math.abs(z1 - z2) > 0.005) console.log(t1.join('/'), t2.join('/'), 'bodies', a, b, 'm2', Math.round(p[10]), Math.round(o(T[1], b)[10]), 'near', ll.lat.toFixed(5) + ',' + ll.lon.toFixed(5), 'seen apart', y1.toFixed(2), y2.toFixed(2), '→ both loaded', z1.toFixed(2), z2.toFixed(2), 'STEP', (z2 - z1).toFixed(2));
  }
  console.log(t1.join('/'), t2.join('/'), 'ponds on both tiles', P.length);
}
for (const p of process.argv.slice(2)) { const [a, b] = p.split('+').map((s) => s.split('/').map(Number)); try { await pair(a, b); } catch (e) { console.log(p, 'EXC', e.message.slice(0, 200)); } }
