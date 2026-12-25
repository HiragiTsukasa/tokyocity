// Ponds on two map tiles: level() on both sides of the border for every order of visits. usage: node halfpond2.mjs tx/ty+tx/ty …
import { rig } from './nodeworld.mjs';
const R = await rig(), { makeTerrain, load } = await import('./rig/tnode.mjs'), { K, KEYM } = R, B = 12;
const world = async (T, ld) => { const terrain = await makeTerrain(), G = { terrain, config: { q: { viewRadius: 280 }, quality: 'mid', WALK: 1.4, RUN: 4.2 }, renderer: { capabilities: { isWebGL2: true, getMaxAnisotropy: () => 4, maxTextureSize: 4096 }, getContext: () => ({ getContextAttributes: () => ({ antialias: true }) }), initTexture() {}, extensions: { has: () => true, get: () => null } }, scene: { add() {} } }, W = new R.World(G); for (const t of T) await load(terrain, t.data.xb[0] - 700, t.data.zb[0] - 700, t.data.xb[K] + 700, t.data.zb[K] + 700); return W; };
for (const p of process.argv.slice(2)) {
  const [t1, t2] = p.split('+').map((s) => s.split('/').map(Number)), T = [t1, t2].map(([x, y]) => ({ key: x * KEYM + y, tx: x, ty: y, state: 'ready', data: R.tw.tile(x, y), used: 0 }));
  const o = (t, b) => t.data.water.body.subarray(b * B, b * B + B), n = (t) => t.data.water.body.length / B, W = await world(T), vert = t1[0] !== t2[0], line = vert ? T[0].data.xb[K] : T[0].data.zb[K];
  const P = []; for (let a = 0; a < n(T[0]); a++) for (let b = 0; b < n(T[1]); b++) { const p = o(T[0], a), q = o(T[1], b); if (p[0] === 1 && q[0] === 1 && p[11] && p[11] === q[11]) { const k = vert ? 6 : 5, lo = Math.max(p[k], q[k]), hi = Math.min(p[k + 2], q[k + 2]), at = vert ? [p[7], q[5]] : [p[8], q[6]]; if (hi > lo && at[0] > line - 1 && at[1] < line + 1) P.push([a, b, (lo + hi) / 2]); } }
  const only = (...l) => { W._tiles.clear(); for (const t of l) W._tiles.set(t.key, t); };
  for (const [a, b, m] of P) {
    const x = vert ? line : m, z = vert ? m : line, d = 1, res = [];
    const L1 = () => W.hydro.of(T[0]).level(a, vert ? x - d : x, vert ? z : z - d), L2 = () => W.hydro.of(T[1]).level(b, vert ? x + d : x, vert ? z : z + d);
    for (const [nm, f] of [['1 then 2, together', () => { only(T[0], T[1]); const u = L1(); return [u, L2()]; }], ['2 then 1, together', () => { only(T[0], T[1]); const v = L2(); return [L1(), v]; }], ['1 alone, then 2 alone', () => { only(T[0]); const u = L1(); only(T[1]); return [u, L2()]; }], ['2 alone, then 1 alone', () => { only(T[1]); const v = L2(); only(T[0]); return [L1(), v]; }]]) {
      W.hydro.levels.clear(); for (const t of T) t.hydro = null; const [u, v] = f(); res.push(nm + ' ' + u.toFixed(2) + ' | ' + v.toFixed(2) + (Math.abs(u - v) > 0.005 ? ' STEP' : ''));
    }
    const ll = R.geo.worldToLonLat(x, z); console.log(p, 'bodies', a, b, 'm2', Math.round(o(T[0], a)[10]), Math.round(o(T[1], b)[10]), ll.lat.toFixed(5) + ',' + ll.lon.toFixed(5), '\n    ' + res.join('\n    '));
  }
  if (!P.length) console.log(p, 'no pond on both');
}
process.exit(0);
