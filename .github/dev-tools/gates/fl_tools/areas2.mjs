// All paved areas of the map that reach over water, whole (before they are cut into cells): how large, how much over water, does the 80 % rule split them?  usage: node areas2.mjs tx/ty …
import { rig } from './nodeworld.mjs';
const R = await rig(), K = 8, KEYM = 1048576, inRing = (r, x, z) => { let q = false; for (let i = 0, n = r.length >> 1, j = n - 1; i < n; j = i++) if ((r[i * 2 + 1] > z) !== (r[j * 2 + 1] > z) && x < (r[j * 2] - r[i * 2]) * (z - r[i * 2 + 1]) / (r[j * 2 + 1] - r[i * 2 + 1]) + r[i * 2]) q = !q; return q; };
const big = []; let nT = 0, nA = 0;
for (const a of process.argv.slice(2)) {
  const [tx, ty] = a.split('/').map(Number); let d; try { d = R.tw.tile(tx, ty); } catch (e) { continue; } nT++;
  const G = { config: { q: { viewRadius: 280 }, quality: 'mid' }, renderer: { capabilities: { isWebGL2: true, getMaxAnisotropy: () => 4, maxTextureSize: 4096 }, getContext: () => ({ getContextAttributes: () => ({}) }), initTexture() {}, extensions: { has: () => true, get: () => null } }, scene: { add() {} } };
  const W = new R.World(G); G.world = W; const own = { key: tx * KEYM + ty, tx, ty, state: 'ready', data: d, used: 0, cells: new Set() }; W._tiles.set(own.key, own); const parts = [];
  const ring = (o, n) => d.coords ? d.coords.subarray(o, o + n * 2) : null;
  for (let cy = 0; cy < K; cy++) for (let cx = 0; cx < K; cx++) { const c = W._makeCell(own, tx * K + cx, ty * K + cy);
    const wat = []; { const ib = (cy * K + cx) * d.kinds * 2 + 6, s = d.nums.subarray(d.idx[ib], d.idx[ib] + d.idx[ib + 1]); c.__w = s; }
    // the rings of open water of the cell, as js/water.js fills them: [offset, points, body …]
    const st = 3; for (let i = 0; i + st <= c.__w.length; i += st) wat.push(d.coords.subarray(c.__w[i], c.__w[i] + c.__w[i + 1] * 2));
    for (const ar of c.areas) { if (ar.flag !== 1 || ar.skip) continue; const r = ar.ring; let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]); }
      let all = 0, wet = 0; for (let j = 0; j < 24; j++) for (let i = 0; i < 24; i++) { const x = x0 + (x1 - x0) * (i + 0.5) / 24, z = z0 + (z1 - z0) * (j + 0.5) / 24; if (!inRing(r, x, z)) continue; all++; if (wat.some((w) => inRing(w, x, z))) wet++; } nA++;
      parts.push({ kind: ar.kind, x0, x1, z0, z1, m2: all / 576 * (x1 - x0) * (z1 - z0), f: all ? wet / all : 0, cell: cx + ',' + cy }); } }
  // join parts that touch across a cell border
  const g = parts.map((_, i) => i), find = (i) => { while (g[i] !== i) i = g[i]; return i; }; for (let i = 0; i < parts.length; i++) for (let j = 0; j < i; j++) { const p = parts[i], q = parts[j]; if (p.kind === q.kind && p.cell !== q.cell && p.x0 <= q.x1 + 0.1 && q.x0 <= p.x1 + 0.1 && p.z0 <= q.z1 + 0.1 && q.z0 <= p.z1 + 0.1) g[find(i)] = find(j); }
  const S = {}; parts.forEach((p, i) => (S[find(i)] = S[find(i)] || []).push(p));
  for (const k in S) { const l = S[k], m2 = l.reduce((s, p) => s + p.m2, 0), w2 = l.reduce((s, p) => s + p.m2 * p.f, 0), over = l.filter((p) => p.kind !== 'pier' && p.f > 0.05 && p.f <= 0.8), plate = l.filter((p) => p.kind === 'pier' || p.f > 0.8); if (!over.length) continue; const x = Math.min(...l.map((p) => p.x0)), X = Math.max(...l.map((p) => p.x1)), z = Math.min(...l.map((p) => p.z0)), Z = Math.max(...l.map((p) => p.z1)), ll = R.geo.worldToLonLat((x + X) / 2, (z + Z) / 2);
    big.push({ a, at: ll.lat.toFixed(5) + ',' + ll.lon.toFixed(5), kind: l[0].kind, m2: Math.round(m2), water: Math.round(w2), overWaterOnTerrain: Math.round(over.reduce((s, p) => s + p.m2 * p.f, 0)), parts: l.length, plates: plate.length }); }
}
big.sort((p, q) => q.overWaterOnTerrain - p.overWaterOnTerrain); console.log('tiles', nT, 'parts over water', nA, 'areas with a part that follows the terrain over water', big.length, 'of these also with a level plate in another cell', big.filter((b) => b.plates).length); for (const b of big.slice(0, 45)) console.log('  ', JSON.stringify(b));
