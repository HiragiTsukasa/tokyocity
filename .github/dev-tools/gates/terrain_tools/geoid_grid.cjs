// GSIGEO2011 on a regular grid over mainland Tokyo for data/dem.json (bilinear lookup at runtime).
const fs = require('fs'), L = require('./lib.cjs');
const F = L.CACHE + '/geoid.json';
async function q(lat, lon) {
  const cache = fs.existsSync(F) ? JSON.parse(fs.readFileSync(F, 'utf8')) : {};
  const k = '2011:' + lat.toFixed(4) + ':' + lon.toFixed(4);
  if (cache[k] != null) return cache[k];
  let v = NaN;
  for (let a = 0; a < 6 && !Number.isFinite(v); a++) {
    const r = await L.fetchRaw('https://vldb.gsi.go.jp/sokuchi/surveycalc/geoid/calcgh2011/cgi/geoidcalc.pl?outputType=json&latitude=' + lat.toFixed(4) + '&longitude=' + lon.toFixed(4));
    let j = null; try { j = JSON.parse(r.buf.toString('utf8')); } catch (e) {}
    v = j && j.OutputData ? parseFloat(j.OutputData.geoidHeight) : NaN;
    await new Promise(r => setTimeout(r, Number.isFinite(v) ? 1250 : 12000));
  }
  if (!Number.isFinite(v)) throw new Error('geoid api ' + k);
  const cur = fs.existsSync(F) ? JSON.parse(fs.readFileSync(F, 'utf8')) : {}; cur[k] = v; fs.writeFileSync(F, JSON.stringify(cur));
  return v;
}
(async () => {
  const lon0 = 138.9375, dlon = 0.0625, nx = 17, lat0 = 35.48, dlat = 0.04, ny = 12, v = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) v.push(await q(lat0 + j * dlat, lon0 + i * dlon));
  fs.writeFileSync(L.ROOT + '/out/geoid2011_grid.json', JSON.stringify({ model: 'GSIGEO2011', lon0, lat0, dlon, dlat, nx, ny, v }));
  console.log('grid done', v.length, 'min', Math.min(...v), 'max', Math.max(...v));
})().catch(e => { console.error(e); process.exit(1); });
