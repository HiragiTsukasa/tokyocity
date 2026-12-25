// new waterAt against the old one (before2): same answers? and the time of both. usage: node watercmp.mjs lat,lon …
import { rig, tileOf } from './nodeworld.mjs';
const R = await rig(), { tw, KEYM } = R, { makeTerrain, load } = await import('./rig/tnode.mjs'), Old = await import('/tmp/claude-0/s/543019230490/scratchpad/fl/before2/js/terrain.js?' + (globalThis.VQ || 'v=4'));
let rnd = 12345; const rand = () => (rnd = (rnd * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
for (const a of process.argv.slice(2)) {
  const [la, lo] = a.split(',').map(Number), c = tileOf(la, lo), t = await makeTerrain(), d = tw.tile(c.tx, c.ty), K = 8;
  await load(t, d.xb[0] - 300, d.zb[0] - 300, d.xb[K] + 300, d.zb[K] + 300);                       // (the border of what is loaded lies inside the reach of some)
  const old = Object.create(t); old.windowPx = Old.Terrain.prototype.windowPx; const f0 = Old.Terrain.prototype.waterAt;
  const Q = [], w = d.water.key; for (let k = 0; k < w.length; k += 3) Q.push([w[k], w[k + 1]]);
  for (let k = 0; k < 3000; k++) Q.push([d.xb[0] - 400 + rand() * (d.xb[K] - d.xb[0] + 800), d.zb[0] - 400 + rand() * (d.zb[K] - d.zb[0] + 800)]);
  let n = 0, bad = 0, M = {}, t0 = 0, t1 = 0;
  for (const [x, z] of Q) for (const r of [100, 300, 900]) {
    if (r === 900 && rand() < 0.8) continue;
    let s = performance.now(); const p = f0.call(old, x, z, { radius: r }); t0 += performance.now() - s; s = performance.now(); const q = t.waterAt(x, z, { radius: r }); t1 += performance.now() - s;
    n++; M[p.method] = (M[p.method] || 0) + 1;
    if (p.method !== q.method || p.n !== q.n || p.tidal !== q.tidal || !(Object.is(p.level, q.level)) || !Object.is(p.spread, q.spread)) { bad++; if (bad < 5) console.log('DIFFERENT', x, z, r, JSON.stringify(p), JSON.stringify(q)); }
  }
  console.log(a, 'asked', n, JSON.stringify(M), 'different', bad, 'old ms', t0.toFixed(0), 'new ms', t1.toFixed(0));
}
process.exit(0);
