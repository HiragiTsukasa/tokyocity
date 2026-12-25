// Sample GSI geoid models over mainland Tokyo: 日本のジオイド2011 (GSIGEO2011, used when PLATEAU 3D Tiles were written) and ジオイド2024.
// Sequential, 250 ms apart, cached in cache/geoid.json.
const fs = require('fs'), L = require('./lib.cjs');
const F = L.CACHE + '/geoid.json';
const cache = fs.existsSync(F) ? JSON.parse(fs.readFileSync(F, 'utf8')) : {};
async function q(model, lat, lon) {
  const k = model + ':' + lat.toFixed(4) + ':' + lon.toFixed(4);
  if (cache[k] != null) return cache[k];
  const base = model === '2011' ? 'https://vldb.gsi.go.jp/sokuchi/surveycalc/geoid/calcgh2011/cgi/geoidcalc.pl' : 'https://vldb.gsi.go.jp/sokuchi/surveycalc/geoid/calcgh/cgi/geoidcalc.pl';
  let v = NaN;
  for (let attempt = 0; attempt < 6 && !Number.isFinite(v); attempt++) {
    const r = await L.fetchRaw(base + '?outputType=json&latitude=' + lat.toFixed(4) + '&longitude=' + lon.toFixed(4));
    let j = null; try { j = JSON.parse(r.buf.toString('utf8')); } catch (e) {}
    v = j && j.OutputData ? parseFloat(j.OutputData.geoidHeight) : NaN;
    await new Promise(r => setTimeout(r, Number.isFinite(v) ? 1250 : 12000));   // the API allows 10 requests / 10 s
  }
  if (!Number.isFinite(v)) throw new Error('geoid api ' + k);
  cache[k] = v; fs.writeFileSync(F, JSON.stringify(cache));
  return v;
}
(async () => {
  const lons = [], lats = [];
  for (let lon = 138.95; lon <= 139.951; lon += 0.125) lons.push(+lon.toFixed(4));
  for (let lat = 35.50; lat <= 35.901; lat += 0.08) lats.push(+lat.toFixed(4));
  const rows = [];
  for (const lat of lats) for (const lon of lons) { const a = await q('2011', lat, lon), b = await q('2024', lat, lon); rows.push([lon, lat, a, b]); }
  // plane fit of GSIGEO2011 used by the game: N = 36.65 − 6.67·(lon−139.767) + 7.44·(lat−35.681)
  const plane = (lon, lat) => 36.65 - 6.67 * (lon - 139.767) + 7.44 * (lat - 35.681);
  // least squares: plane and full quadratic
  function lsq(basis) {
    const n = basis(0, 0).length, A = Array.from({ length: n }, () => new Float64Array(n + 1));
    for (const [lon, lat, v] of rows) { const b = basis(lon - 139.767, lat - 35.681); for (let i = 0; i < n; i++) { for (let j = 0; j < n; j++) A[i][j] += b[i] * b[j]; A[i][n] += b[i] * v; } }
    for (let i = 0; i < n; i++) { let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r; [A[i], A[p]] = [A[p], A[i]]; for (let r = 0; r < n; r++) if (r !== i) { const f = A[r][i] / A[i][i]; for (let c = i; c <= n; c++) A[r][c] -= f * A[i][c]; } }
    return A.map((r, i) => r[n] / r[i]);
  }
  const cP = lsq((x, y) => [1, x, y]), cQ = lsq((x, y) => [1, x, y, x * x, x * y, y * y]);
  const e0 = [], eP = [], eQ = [], d = [];
  for (const [lon, lat, a, b] of rows) {
    const x = lon - 139.767, y = lat - 35.681;
    e0.push(a - plane(lon, lat)); eP.push(a - (cP[0] + cP[1] * x + cP[2] * y)); eQ.push(a - (cQ[0] + cQ[1] * x + cQ[2] * y + cQ[3] * x * x + cQ[4] * x * y + cQ[5] * y * y)); d.push(b - a);
  }
  console.log('points', rows.length);
  console.log('GSIGEO2011 range', L.stats(rows.map(r => r[2])));
  console.log('existing plane residual (2011 − plane)', L.stats(e0));
  console.log('refit plane coeffs', cP.map(v => +v.toFixed(4)), 'residual', L.stats(eP));
  console.log('quadratic coeffs', cQ.map(v => +v.toFixed(4)), 'residual', L.stats(eQ));
  console.log('ジオイド2024 − GSIGEO2011', L.stats(d));
  // table
  console.log('lat\\lon ' + lons.map(l => l.toFixed(3)).join(' '));
  for (const lat of lats) console.log(lat.toFixed(2) + ' 2011: ' + rows.filter(r => r[1] === lat).map(r => r[2].toFixed(2)).join('  ') + '\n      d24: ' + rows.filter(r => r[1] === lat).map(r => (r[3] - r[2]).toFixed(3)).join(' '));
  fs.writeFileSync(L.ROOT + '/out/geoid_grid.json', JSON.stringify({ rows, cP, cQ }));
})();
