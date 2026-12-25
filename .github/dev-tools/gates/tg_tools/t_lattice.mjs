// Unit tests of js/lattice.js against the real elevation data (disk cache), through the shipped Terrain class.
//   node t_lattice.mjs [place]      (NODE_USE_ENV_PROXY=1)
import { makeTerrain, load, geo, M } from '/tmp/claude-0/s/543019230490/scratchpad/terrain/tools/tnode.mjs';
const LAT = await import('/home/user/tokyocity/js/lattice.js');
const PLACES = { tokyo: [35.68140, 139.76555], shibuya: [35.6595, 139.7005], ochanomizu: [35.70030, 139.76530], okutama: [35.8093, 139.0967], takao: [35.63230, 139.26990], tama: [35.62470, 139.42350],
  ginza: [35.6717, 139.7650], setagaya: [35.6465, 139.6530], kagurazaka: [35.70130, 139.74080], kudan: [35.69520, 139.74770], mejirodai: [35.71330, 139.72330] };
const names = process.argv[2] ? process.argv[2].split(',') : Object.keys(PLACES);
const K = 8, HALF = +(process.argv[3] || 3);
const t = await makeTerrain();
const PXC = t.pixelsPerCell(K), MG = PXC + PXC / 16 + 2;
let fails = 0; const ok = (c, msg) => { if (!c) { fails++; console.log('FAIL', msg); } };
for (const name of names) {
  const [lat, lon] = PLACES[name];
  const c = geo.lonLatToWorld(lon, lat);
  const gx0 = Math.floor(geo.lonToTileX(lon) * K) - HALF, gy0 = Math.floor(geo.latToTileY(lat) * K) - HALF, NC = HALF * 2 + 1;
  await load(t, c.x - 2200, c.z - 2200, c.x + 2200, c.z + 2200);
  const rect = (gx, gy) => { const a = geo.lonLatToWorld(geo.tileXToLon(gx / K), geo.tileYToLat(gy / K)), b = geo.lonLatToWorld(geo.tileXToLon((gx + 1) / K), geo.tileYToLat((gy + 1) / K)); return { x0: a.x, z0: a.z, x1: b.x, z1: b.z }; };
  const nCache = new Map();
  let tN = 0, cN = 0;
  const nOf = (gx, gy) => { const k = gx + ':' + gy; let n = nCache.get(k); if (n === undefined) { const w = t.windowPx(gx * PXC - 6, gy * PXC - 6, PXC + 12, PXC + 12); const t0 = performance.now(); n = LAT.chooseN(w, gx * PXC, gy * PXC, PXC); tN += performance.now() - t0; cN++; nCache.set(k, n); } return n; };
  const lats = new Map(); let tB = 0;
  const hist = { 8: 0, 16: 0, 32: 0, 64: 0 };
  for (let gy = gy0; gy < gy0 + NC; gy++) for (let gx = gx0; gx < gx0 + NC; gx++) {
    const w = t.windowPx(gx * PXC - MG, gy * PXC - MG, PXC + 2 * MG, PXC + 2 * MG);
    const t0 = performance.now();
    const L = LAT.buildLattice(w, gx, gy, PXC, nOf, rect(gx, gy));
    tB += performance.now() - t0;
    lats.set(gx + ':' + gy, L); hist[L.n]++;
  }
  // 1. border nodes: bit-identical between neighbours (sampled on the finer lattice of the two)
  let borderPts = 0, maxDiff = 0;
  for (let gy = gy0; gy < gy0 + NC; gy++) for (let gx = gx0; gx < gx0 + NC; gx++) {
    const A = lats.get(gx + ':' + gy), E = lats.get((gx + 1) + ':' + gy), S = lats.get(gx + ':' + (gy + 1));
    if (E) { ok(A.x1 === E.x0 && A.z0 === E.z0 && A.z1 === E.z1, 'rect E ' + gx + ',' + gy); const n = Math.max(A.n, E.n);
      for (let k = 0; k <= n; k++) { const z = A.z0 + (A.z1 - A.z0) * (k / n); const ha = sampleEdge(A, A.n, 'E', k, n), hb = sampleEdge(E, E.n, 'W', k, n); borderPts++; const d = Math.abs(ha - hb); if (d > maxDiff) maxDiff = d; if (d !== 0) ok(false, `border E ${gx},${gy} k=${k} ${ha} vs ${hb} (n ${A.n}/${E.n})`); void z; } }
    if (S) { ok(A.z1 === S.z0 && A.x0 === S.x0 && A.x1 === S.x1, 'rect S ' + gx + ',' + gy); const n = Math.max(A.n, S.n);
      for (let k = 0; k <= n; k++) { const ha = sampleEdge(A, A.n, 'S', k, n), hb = sampleEdge(S, S.n, 'N', k, n); borderPts++; const d = Math.abs(ha - hb); if (d > maxDiff) maxDiff = d; if (d !== 0) ok(false, `border S ${gx},${gy} k=${k} ${ha} vs ${hb} (n ${A.n}/${S.n})`); } }
  }
  // 2. drawn triangles: winding, area, coplanar with heightAt, border vertices match across cells (no T-junction)
  let tris = 0, maxPlane = 0; const borderSets = new Map();
  for (const [key, L] of lats) {
    let area = 0;
    LAT.forEachTriangle(L, (V) => {
      tris++;
      const ax = V[0], az = V[1], bx = V[6], bz = V[7], cx = V[12], cz = V[13];
      const a2 = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);          // > 0 … wait: (b-a)x(c-a) y-component = (bz-az)*(cx-ax) - (bx-ax)*(cz-az)
      const up = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
      ok(up > 0, 'winding ' + key); area += up / 2; void a2;
      for (let q = 0; q < 3; q++) {
        const x = V[q * 6], z = V[q * 6 + 1], y = V[q * 6 + 2], d = Math.abs(L.heightAt(x, z) - y); if (d > maxPlane) maxPlane = d;
        const onW = x === L.x0, onE = x === L.x1, onN = z === L.z0, onS = z === L.z1;
        if (onW || onE) add(borderSets, 'x' + x + '|' + L.z0, key, z, y);
        if (onN || onS) add(borderSets, 'z' + z + '|' + L.x0, key, x, y);
      }
      const mx = (ax + bx + cx) / 3, mz = (az + bz + cz) / 3, my = (V[2] + V[8] + V[14]) / 3, d = Math.abs(L.heightAt(mx, mz) - my); if (d > maxPlane) maxPlane = d;
    });
    ok(Math.abs(area - (L.x1 - L.x0) * (L.z1 - L.z0)) < 1e-6 * area, 'area ' + key + ' ' + area);
  }
  let tj = 0, shared = 0;
  for (const [edge, cells] of borderSets) { if (cells.size < 2) continue; shared++; const [a, b] = [...cells.values()]; const sa = [...a].sort().join(';'), sb = [...b].sort().join(';'); if (sa !== sb) { tj++; if (tj < 4) console.log('  T-junction on', edge, '\n   ', sa.slice(0, 300), '\n   ', sb.slice(0, 300)); } }
  ok(tj === 0, 'T-junctions ' + tj);
  // 3. surface against the data: |heightAt − DEM bilinear| at random points (non-void)
  let e = [], seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let q = 0; q < 20000; q++) { const gx = gx0 + Math.floor(rnd() * NC), gy = gy0 + Math.floor(rnd() * NC), L = lats.get(gx + ':' + gy); const x = L.x0 + rnd() * (L.x1 - L.x0), z = L.z0 + rnd() * (L.z1 - L.z0); if (t.isVoid(x, z)) continue; e.push(Math.abs(L.heightAt(x, z) - t.heightAt(x, z))); }
  e.sort((a, b) => a - b);
  console.log(`${name.padEnd(11)} cells ${NC * NC}  n8 ${hist[8]} n16 ${hist[16]} n32 ${hist[32]} n64 ${hist[64]}  tris ${tris} (${(tris / NC / NC).toFixed(0)}/cell)  border pts ${borderPts} maxDiff ${maxDiff}  shared edges ${shared} T-junc ${tj}  plane ${maxPlane.toExponential(1)}  |S-DEM| med ${e[e.length >> 1].toFixed(2)} p90 ${e[Math.floor(e.length * 0.9)].toFixed(2)} p99 ${e[Math.floor(e.length * 0.99)].toFixed(2)}  chooseN ${(tN / cN).toFixed(2)} ms  build ${(tB / NC / NC).toFixed(2)} ms`);
}
function add(map, edge, cell, pos, y) { let m = map.get(edge); if (!m) map.set(edge, m = new Map()); let s = m.get(cell); if (!s) m.set(cell, s = new Set()); s.add(pos + ',' + y); }
// height of border point k of `res` on a side of lattice L (n quads): node value, or the interpolated fan point
function sampleEdge(L, n, side, k, res) {
  const N1 = n + 1, q = res / n, k0 = Math.floor(k / q), r = k - k0 * q;
  const at = (kk) => side === 'E' ? L.h[kk * N1 + n] : side === 'W' ? L.h[kk * N1] : side === 'S' ? L.h[n * N1 + kk] : L.h[kk];
  if (r === 0) return at(k0);
  return Math.fround(LAT.edgePoint(at(k0), at(k0 + 1), r, q));
}
console.log(fails ? `${fails} FAILED` : 'ALL OK');
