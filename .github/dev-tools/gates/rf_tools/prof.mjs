// Height profile along real streets: the drawn carriageway centre line of the game (World in Node; route A → B over the street
// network, big streets preferred) against the 1 m laser model at the same points. prof.mjs [label]
import { createRequire } from 'module';
import { makeWorld, geo } from '/tmp/claude-0/s/543019230490/scratchpad/tw/tools/wn.mjs';
const require = createRequire(import.meta.url), L = require('/tmp/claude-0/s/543019230490/scratchpad/terrain/tools/lib.cjs');
const ST = [
  ['道玄坂 (109下→道玄坂上)', [35.65945, 139.69985], [35.65640, 139.69480]],
  ['宮益坂 (下→上)', [35.65960, 139.70230], [35.66085, 139.70690]],
  ['九段坂 (九段下→靖国神社前)', [35.69555, 139.75120], [35.69420, 139.74600]],
  ['神楽坂 (外堀通り→神楽坂上)', [35.70090, 139.74320], [35.70230, 139.73650]],
  ['本郷通り (駿河台→湯島)', [35.69720, 139.76610], [35.70290, 139.76290]],
  ['目白坂 (江戸川橋→目白台)', [35.70950, 139.73230], [35.71350, 139.72540]],
  ['外苑東通り (六本木→飯倉片町)', [35.66280, 139.73130], [35.65990, 139.73840]],
  ['鳥居坂 (外苑東通り→麻布十番)', [35.66100, 139.73530], [35.65650, 139.73560]],
  ['芋洗坂 (六本木→けやき坂下)', [35.66270, 139.73130], [35.65870, 139.73200]],
  ['内堀通り (桜田門→半蔵門)', [35.67770, 139.75190], [35.68530, 139.74180]],
  ['仙台坂 (二の橋→元麻布)', [35.65200, 139.73550], [35.65200, 139.72900]],
  ['不忍通り→上野公園', [35.70940, 139.77080], [35.71660, 139.77520]],
  ['国道20号 高尾山口', [35.63450, 139.27300], [35.62900, 139.26500]],
  ['権之助坂 (目黒駅→目黒川)', [35.63390, 139.71500], [35.63420, 139.70900]],
];
const only = process.argv[2], W0 = { motorway: 9, trunk: 1, primary: 1, secondary: 1.1, tertiary: 1.25, minor: 1.7, service: 3, path: 6 };
for (const [label, A, B] of ST) {
  if (only && !label.includes(only)) continue;
  const M = await makeWorld(), a = geo.lonLatToWorld(A[1], A[0]), b = geo.lonLatToWorld(B[1], B[0]);
  await M.at((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, 1);
  const cells = [], c0 = { ...M.W._cellCoord(Math.min(a.x, b.x) - 120, Math.min(a.z, b.z) - 120) }, c1 = { ...M.W._cellCoord(Math.max(a.x, b.x) + 120, Math.max(a.z, b.z) + 120) };
  let nd = 0;
  for (let gy = Math.min(c0.gy, c1.gy); gy <= Math.max(c0.gy, c1.gy); gy++) for (let gx = c0.gx; gx <= c1.gx; gx++) { try { const c = M.cell(gx, gy); cells.push(c); M.W.cells.set(gx * 1048576 + gy, c); nd += c.decks.length; } catch (e) { console.log('cell', gx, gy, e.message); } }
  M.W._nDecks = nd;
  const N = new Map(), P = [], node = (x, z) => { const k = Math.round(x * 2) + ',' + Math.round(z * 2); let i = N.get(k); if (i === undefined) { i = P.length; N.set(k, i); P.push({ x, z, e: [] }); } return i; };
  const dens = [];
  for (const c of cells) for (const r of c.roads) { if (r.tunnel || r.elev || !(r.cls in W0) || r.cls === 'motorway') continue; const q = r.pts; for (let i = 0; i + 3 < q.length; i += 2) { const u = node(q[i], q[i + 1]), v = node(q[i + 2], q[i + 3]), l = Math.hypot(q[i + 2] - q[i], q[i + 3] - q[i + 1]) * (W0[r.cls] || 2); if (u !== v) { P[u].e.push([v, l, r.cls]); P[v].e.push([u, l, r.cls]); } } }
  // join ends that lie close together (cell borders)
  const grid = new Map(); P.forEach((p, i) => { const k = Math.floor(p.x / 3) + ',' + Math.floor(p.z / 3); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); });
  P.forEach((p, i) => { for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (const j of grid.get((Math.floor(p.x / 3) + dx) + ',' + (Math.floor(p.z / 3) + dz)) || []) if (j !== i) { const d = Math.hypot(P[j].x - p.x, P[j].z - p.z); if (d < 3) p.e.push([j, d * 3, 'join']); } });
  // an end that lies on the middle of another street: joined to both ends of that piece there
  const segs = []; for (const c of cells) for (const r of c.roads) { if (r.tunnel || r.elev || !(r.cls in W0) || r.cls === 'motorway') continue; const q = r.pts; for (let i = 0; i + 3 < q.length; i += 2) segs.push([q[i], q[i + 1], q[i + 2], q[i + 3], W0[r.cls] || 2, r.cls]); }
  const ends = []; for (const c of cells) for (const r of c.roads) { if (r.tunnel || r.elev || !(r.cls in W0) || r.cls === 'motorway') continue; const q = r.pts, n = q.length; ends.push([q[0], q[1]], [q[n - 2], q[n - 1]]); }
  for (const [x, z] of ends) { const i = node(x, z); for (const g of segs) { const [ax, az, bx, bz, w, cl] = g; if (x < Math.min(ax, bx) - 5 || x > Math.max(ax, bx) + 5 || z < Math.min(az, bz) - 5 || z > Math.max(az, bz) + 5) continue; const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez; if (l2 < 1) continue; const t = ((x - ax) * ex + (z - az) * ez) / l2; if (t <= 0.001 || t >= 0.999) continue; const px = ax + ex * t, pz = az + ez * t, d = Math.hypot(px - x, pz - z); if (d > 5) continue; const k = node(px, pz), l = Math.sqrt(l2), u = node(ax, az), v = node(bx, bz); if (k !== i) { P[i].e.push([k, d * 2 + 0.01, 'join']); P[k].e.push([i, d * 2 + 0.01, 'join']); } P[k].e.push([u, l * t * w, cl], [v, l * (1 - t) * w, cl]); P[u].e.push([k, l * t * w, cl]); P[v].e.push([k, l * (1 - t) * w, cl]); } }
  const near = (q) => { let bd = 1e9, bi = -1; P.forEach((p, i) => { if (!p.e.some((e) => ['trunk', 'primary', 'secondary', 'tertiary', 'minor'].includes(e[2]))) return; const d = Math.hypot(p.x - q.x, p.z - q.z); if (d < bd) { bd = d; bi = i; } }); return bi; };
  const s = near(a), g = near(b), dist = new Float64Array(P.length).fill(Infinity), prev = new Int32Array(P.length).fill(-1), done = new Uint8Array(P.length); dist[s] = 0;
  const heap = [[0, s]];
  while (heap.length) { let m = 0; for (let i = 1; i < heap.length; i++) if (heap[i][0] < heap[m][0]) m = i; const [d, u] = heap.splice(m, 1)[0]; if (done[u]) continue; done[u] = 1; if (u === g) break; for (const [v, l] of P[u].e) if (d + l < dist[v]) { dist[v] = d + l; prev[v] = u; heap.push([d + l, v]); } }
  if (dist[g] === Infinity) { console.log(label, 'no route', P.length, 'nodes'); continue; }
  const path = []; for (let u = g; u >= 0; u = prev[u]) path.unshift(P[u]);
  if (path.length < 2) { console.log(label, 'route too short'); continue; }
  const rows = []; let S0 = 0;
  for (let i = 0; i + 1 < path.length; i++) { const p = path[i], q = path[i + 1], l = Math.hypot(q.x - p.x, q.z - p.z), n = Math.max(1, Math.round(l / 4)); for (let k = 0; k < n; k++) { const x = p.x + (q.x - p.x) * k / n, z = p.z + (q.z - p.z) * k / n, ll = geo.worldToLonLat(x, z), m = L.metresPerDeg(ll.lat), v = [];
    for (const o of [-1.5, 0, 1.5]) for (const w of [-1.5, 0, 1.5]) { const h = await L.sampleLayer('dem1a_png', 17, ll.lon + o / m.mLon, ll.lat + w / m.mLat, true); if (Number.isFinite(h)) v.push(h); } v.sort((e, f) => e - f);
    let t = v.length ? v[v.length >> 1] : NaN; if (t !== t) t = await L.sampleLayer('dem5a_png', 15, ll.lon, ll.lat);
    rows.push([S0 + l * k / n, M.W.floorY(x, z), t, x, z, M.W.terrainY(x, z)]); } S0 += l; }
  const E = rows.filter((r) => r[2] === r[2]).map((r) => r[1] - r[2]).sort((e, f) => e - f), pc = (p) => E[Math.min(E.length - 1, Math.floor(p * E.length))];
  const T = []; for (let k = 0; k <= 12; k++) { const x = S0 * k / 12; let bi = 0; rows.forEach((r, i) => { if (Math.abs(r[0] - x) < Math.abs(rows[bi][0] - x)) bi = i; }); T.push(`${x.toFixed(0)}m ${rows[bi][1].toFixed(1)}/${rows[bi][2].toFixed(1)}`); }
  const at = (x, j) => { let i = 0; while (i < rows.length - 2 && rows[i + 1][0] < x) i++; const f = (x - rows[i][0]) / (rows[i + 1][0] - rows[i][0] || 1); return rows[i][j] + (rows[i + 1][j] - rows[i][j]) * f; };
  const G1 = [], G2 = [], GD = []; for (let x = 0; x + 30 <= S0; x += 5) { const u = (at(x + 30, 1) - at(x, 1)) / 30, v = (at(x + 30, 2) - at(x, 2)) / 30; if (v === v) { G1.push(Math.abs(u)); G2.push(Math.abs(v)); GD.push(Math.abs(u - v)); } }
  for (const q of [G1, G2, GD]) q.sort((e, f) => e - f); const gg = (G, p) => G.length ? (G[Math.min(G.length - 1, Math.floor(p * G.length))] * 100).toFixed(1) + '%' : '--';
  console.log(`${label}: route ${S0.toFixed(0)} m, game−data median ${pc(0.5).toFixed(2)} p5 ${pc(0.05).toFixed(2)} p95 ${pc(0.95).toFixed(2)} min ${E[0].toFixed(2)} max ${E[E.length - 1].toFixed(2)} | grade over 30 m: median game ${gg(G1, 0.5)} data ${gg(G2, 0.5)}, max game ${gg(G1, 1)} data ${gg(G2, 1)}, difference p95 ${gg(GD, 0.95)}`);
  console.log(`   from (${path[0].x.toFixed(0)}, ${path[0].z.toFixed(0)}) [asked ${a.x.toFixed(0)}, ${a.z.toFixed(0)}] to (${path[path.length - 1].x.toFixed(0)}, ${path[path.length - 1].z.toFixed(0)}) [asked ${b.x.toFixed(0)}, ${b.z.toFixed(0)}]`);
  console.log('   game/data: ' + T.join(' · '));
  const bad = rows.filter((r) => r[2] === r[2] && Math.abs(r[1] - r[2]) > 0.8); for (const r of bad.filter((_, i) => i % Math.max(1, Math.ceil(bad.length / 6)) === 0).slice(0, 6)) { const ll = geo.worldToLonLat(r[3], r[4]); console.log(`     off ${(r[1] - r[2]).toFixed(2)} at (${r[3].toFixed(0)}, ${r[4].toFixed(0)}) ${ll.lat.toFixed(5)},${ll.lon.toFixed(5)} game ${r[1].toFixed(2)} (ground ${r[5].toFixed(2)}) data ${r[2].toFixed(2)}`); }
}
process.exit(0);
