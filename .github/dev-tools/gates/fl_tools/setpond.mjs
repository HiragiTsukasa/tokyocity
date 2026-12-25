// Ponds and lakes over several map tiles: is the level the same on both sides of every tile border, whatever is asked first?
// usage: node setpond.mjs tx0/ty0-tx1/ty1 [orders=6]
import { rig } from './nodeworld.mjs';
const R = await rig(), { makeTerrain, load } = await import('./rig/tnode.mjs'), { K, KEYM } = R, B = 12;
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
for (const spec of process.argv.slice(2).filter((s) => s.includes('/'))) {
  const [[ax, ay], [bx, by]] = spec.split('-').map((s) => s.split('/').map(Number)), T = [];
  for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) { let d; try { d = R.tw.tile(x, y); } catch (e) { d = null; } if (d) T.push({ key: x * KEYM + y, tx: x, ty: y, state: 'ready', data: d, used: 0 }); }
  const terrain = await makeTerrain(), G = { terrain, config: { q: { viewRadius: 280 }, quality: 'mid', WALK: 1.4, RUN: 4.2 }, renderer: { capabilities: { isWebGL2: true, getMaxAnisotropy: () => 4, maxTextureSize: 4096 }, getContext: () => ({ getContextAttributes: () => ({ antialias: true }) }), initTexture() {}, extensions: { has: () => true, get: () => null } }, scene: { add() {} } }, W = new R.World(G);
  for (const t of T) await load(terrain, t.data.xb[0] - 700, t.data.zb[0] - 700, t.data.xb[K] + 700, t.data.zb[K] + 700);
  // pairs of parts that meet at a border
  const P = [], at = new Map(T.map((t) => [t.key, t])), o = (t, b) => t.data.water.body.subarray(b * B, b * B + B), n = (t) => t.data.water.body.length / B;
  for (const t of T) for (const [dx, dy] of [[1, 0], [0, 1]]) {
    const u = at.get((t.tx + dx) * KEYM + t.ty + dy); if (!u) continue;
    const line = dx ? t.data.xb[K] : t.data.zb[K];
    for (let a = 0; a < n(t); a++) for (let b = 0; b < n(u); b++) { const p = o(t, a), q = o(u, b); if (p[0] !== 1 || q[0] !== 1 || !p[11] || p[11] !== q[11]) continue; const k = dx ? 6 : 5, lo = Math.max(p[k], q[k]), hi = Math.min(p[k + 2], q[k + 2]), e = dx ? [p[7], q[5]] : [p[8], q[6]]; if (hi > lo && e[0] > line - 1 && e[1] < line + 1) P.push([t, a, u, b]); }
  }
  let worst = 0, bad = 0, badT = 0, list = new Map();
  const orders = +(process.argv.slice(2).find((s) => /^\d+$/.test(s)) || 6);
  for (let r = 0; r < orders; r++) {
    W.hydro.levels.clear(); for (const t of T) t.hydro = null; W._tiles.clear();
    // tiles come in a random order, and what is there is asked at random in between
    const Q = T.slice().sort(() => rnd() - 0.5), ask = [];
    for (const t of Q) { W._tiles.set(t.key, t); if (r % 2) { const H = W.hydro.of(t); for (let b = 0; b < n(t); b++) if (o(t, b)[0] === 1 && rnd() < 0.4) H.still(b); } }
    for (const t of T) for (let b = 0; b < n(t); b++) if (o(t, b)[0] === 1) ask.push([t, b]);
    ask.sort(() => rnd() - 0.5); for (const [t, b] of ask) W.hydro.of(t).still(b);
    for (const [t, a, u, b] of P) { const y = W.hydro.of(t).still(a), z = W.hydro.of(u).still(b), d = Math.abs(y - z); if (d > 0.005) { bad++; if (!(r % 2)) badT++; const k = t.tx + '/' + t.ty + ' ' + a + ' | ' + u.tx + '/' + u.ty + ' ' + b; list.set(k, Math.max(d, list.get(k) || 0)); if (d > worst) worst = d; } }
  }
  console.log(spec, 'tiles', T.length, 'pairs', P.length, 'orders', orders, 'different', bad, 'of these with all map tiles at hand from the start', badT, 'worst', worst.toFixed(2), [...list].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, d]) => k + ' ' + d.toFixed(2)).join('; '));
}
process.exit(0);
