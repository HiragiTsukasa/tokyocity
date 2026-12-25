// dem1a (z15) vs dem5a (z15) vs dem 10 m (z14, upsampled) over all surveyed tiles: bias, spread, seams.
const fs = require('fs'), L = require('./lib.cjs');
const T = JSON.parse(fs.readFileSync(L.ROOT + '/out/tokyo_z15.json', 'utf8'));
(async () => {
  const H = new Float64Array(2001); // histogram of 1a-5a, bins of 0.01 m, range ±10 m
  let n = 0, s = 0, s2 = 0, sa = 0, only1 = 0, only5 = 0, none = 0;
  const perTile = [];
  const H10 = new Float64Array(2001); let n10 = 0, s10 = 0, s210 = 0, sa10 = 0;   // 5a − 10 m (bins 0.05 m, ±50 m)
  for (const [x, y] of T.tiles) {
    const [a1, a5, d10] = await Promise.all([L.demTile('dem1a_png', 15, x, y), L.demTile('dem5a_png', 15, x, y), L.demTile('dem_png', 14, x >> 1, y >> 1)]);
    if (!a1 && !a5) continue;
    let tn = 0, ts = 0, ts2 = 0, tmax = 0;
    const qx = (x & 1) * 128, qy = (y & 1) * 128;
    for (let i = 0; i < 65536; i++) {
      const v1 = a1 ? a1[i] : NaN, v5 = a5 ? a5[i] : NaN, ok1 = !Number.isNaN(v1), ok5 = !Number.isNaN(v5);
      if (ok1 && ok5) { const d = v1 - v5; n++; s += d; s2 += d * d; sa += Math.abs(d); tn++; ts += d; ts2 += d * d; if (Math.abs(d) > tmax) tmax = Math.abs(d); const b = Math.round(d * 100) + 1000; H[b < 0 ? 0 : b > 2000 ? 2000 : b]++; }
      else if (ok1) only1++; else if (ok5) only5++; else none++;
      if (ok5 && d10) { const px = i & 255, py = i >> 8, v = d10[(qy + (py >> 1)) * 256 + qx + (px >> 1)]; if (!Number.isNaN(v)) { const d = v5 - v; n10++; s10 += d; s210 += d * d; sa10 += Math.abs(d); const b = Math.round(d * 20) + 1000; H10[b < 0 ? 0 : b > 2000 ? 2000 : b]++; } }
    }
    if (tn > 1000) perTile.push({ x, y, n: tn, mean: ts / tn, sd: Math.sqrt(Math.max(0, ts2 / tn - (ts / tn) ** 2)), max: tmax });
  }
  const q = (H, N, p, scale) => { let c = 0; for (let i = 0; i < H.length; i++) { c += H[i]; if (c >= p * N) return (i - 1000) / scale; } return NaN; };
  console.log('pixels both valid', n, 'only 1a', only1, 'only 5a', only5, 'neither', none);
  console.log('1a − 5a : mean', (s / n).toFixed(3), 'sd', Math.sqrt(s2 / n - (s / n) ** 2).toFixed(3), 'mean|d|', (sa / n).toFixed(3), 'quantiles p01,p05,p25,p50,p75,p95,p99:', [0.01, 0.05, 0.25, 0.5, 0.75, 0.95, 0.99].map(p => q(H, n, p, 100).toFixed(2)).join(' '));
  let within = [0.1, 0.2, 0.5, 1, 2, 5].map(t => { let c = 0; for (let i = 0; i < H.length; i++) if (Math.abs((i - 1000) / 100) <= t + 1e-9) c += H[i]; return '|d|<=' + t + ': ' + (100 * c / n).toFixed(1) + '%'; });
  console.log('   ', within.join('  '));
  perTile.sort((a, b) => a.mean - b.mean);
  const tm = L.stats(perTile.map(t => t.mean)), tsd = L.stats(perTile.map(t => t.sd));
  console.log('per-tile mean(1a−5a): p05', tm.p05.toFixed(3), 'med', tm.med.toFixed(3), 'p95', tm.p95.toFixed(3), 'min', tm.min.toFixed(3), 'max', tm.max.toFixed(3), '| per-tile sd: med', tsd.med.toFixed(3), 'p95', tsd.p95.toFixed(3), 'max', tsd.max.toFixed(3));
  console.log('most negative tiles', perTile.slice(0, 5).map(t => `${t.x}/${t.y}:${t.mean.toFixed(2)}±${t.sd.toFixed(2)}`).join(' '), '| most positive', perTile.slice(-5).map(t => `${t.x}/${t.y}:${t.mean.toFixed(2)}±${t.sd.toFixed(2)}`).join(' '));
  perTile.sort((a, b) => b.sd - a.sd); console.log('largest sd tiles', perTile.slice(0, 8).map(t => `${t.x}/${t.y}:sd ${t.sd.toFixed(2)} max ${t.max.toFixed(1)} (lat ${L.yToLat(t.y + 0.5, 15).toFixed(3)} lon ${L.xToLon(t.x + 0.5, 15).toFixed(3)})`).join('\n   '));
  console.log('5a − 10m : n', n10, 'mean', (s10 / n10).toFixed(3), 'sd', Math.sqrt(s210 / n10 - (s10 / n10) ** 2).toFixed(3), 'mean|d|', (sa10 / n10).toFixed(3), 'quantiles p01,p05,p25,p50,p75,p95,p99:', [0.01, 0.05, 0.25, 0.5, 0.75, 0.95, 0.99].map(p => q(H10, n10, p, 20).toFixed(2)).join(' '));
  fs.writeFileSync(L.ROOT + '/out/cmp_sources.json', JSON.stringify({ perTile }));
})();
