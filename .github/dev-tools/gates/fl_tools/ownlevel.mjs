// How far is the level of a pond from the readings along its own shore? (is a part given the level of another basin?)  node ownlevel.mjs tx0/ty0-tx1/ty1 …
import { rig } from './nodeworld.mjs';
const R = await rig(), { makeTerrain, load } = await import('./rig/tnode.mjs'), { K, KEYM } = R, B = 12;
for (const spec of process.argv.slice(2)) {
  const [[ax, ay], [bx, by]] = spec.split('-').map((s) => s.split('/').map(Number)), T = [];
  for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) { let d; try { d = R.tw.tile(x, y); } catch (e) { d = null; } if (d) T.push({ key: x * KEYM + y, tx: x, ty: y, state: 'ready', data: d, used: 0 }); }
  const terrain = await makeTerrain(), G = { terrain, config: { q: { viewRadius: 280 }, quality: 'mid', WALK: 1.4, RUN: 4.2 }, renderer: { capabilities: { isWebGL2: true, getMaxAnisotropy: () => 4, maxTextureSize: 4096 }, getContext: () => ({ getContextAttributes: () => ({ antialias: true }) }), initTexture() {}, extensions: { has: () => true, get: () => null } }, scene: { add() {} } }, W = new R.World(G);
  for (const t of T) { await load(terrain, t.data.xb[0] - 700, t.data.zb[0] - 700, t.data.xb[K] + 700, t.data.zb[K] + 700); W._tiles.set(t.key, t); }
  let n = 0, out = [];
  for (const t of T) { const H = W.hydro.of(t), w = t.data.water, nb = w.body.length / B;
    for (let b = 0; b < nb; b++) { const o = b * B; if (w.body[o] !== 1 || !w.body[o + 11]) continue; n++;
      const v = []; for (let k = w.body[o + 3]; k < w.body[o + 3] + w.body[o + 4]; k++) { const l = H._key(k, b), y = H.level(b, w.key[k * 3], w.key[k * 3 + 1]); if (l === l) v.push(y - l); }
      if (!v.length) continue; v.sort((p, q) => p - q); const med = v[v.length >> 1], hi = v[v.length - 1], lo = v[0]; const c = R.geo.worldToLonLat((w.body[o + 5] + w.body[o + 7]) / 2, (w.body[o + 6] + w.body[o + 8]) / 2);
      out.push([Math.abs(med), `${t.tx}/${t.ty} body ${b} ${Math.round(w.body[o + 10])} m2 keys ${v.length} level-own: median ${med.toFixed(2)} from ${lo.toFixed(2)} to ${hi.toFixed(2)} at ${c.lat.toFixed(5)},${c.lon.toFixed(5)}`]); } }
  out.sort((a, b) => b[0] - a[0]); console.log(spec, 'ponds', n, 'median off by more than 0.5 m:', out.filter((o) => o[0] > 0.5).length, '\n   ' + out.slice(0, 5).map((o) => o[1]).join('\n   '));
}
process.exit(0);
