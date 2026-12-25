// WATER vs DEM: OpenFreeMap z14 'water' polygons (what the game draws) against the GSI DEMs at named sites.
// usage: node water.cjs [siteIndex...]   -> out/water_<i>.json + console table
const fs = require('fs'), L = require('./lib.cjs'), O = require('./ofm.cjs'), { Frame, signedDist } = require('./raster.cjs');
const SITES = [
  // name, lat, lon, half window (m)
  ['神田川 御茶ノ水・聖橋', 35.70030, 139.76500, 150],
  ['神田川 高田馬場', 35.71300, 139.70300, 150],
  ['日本橋川 日本橋', 35.68410, 139.77450, 150],
  ['隅田川 吾妻橋', 35.71000, 139.79850, 250],
  ['皇居 千鳥ヶ淵', 35.69000, 139.74580, 220],
  ['皇居 牛ヶ淵', 35.69380, 139.75150, 150],
  ['皇居 桜田濠', 35.67900, 139.75050, 220],
  ['皇居 日比谷濠', 35.67650, 139.75950, 180],
  ['外濠 市ヶ谷', 35.69200, 139.73550, 200],
  ['目黒川 中目黒', 35.64400, 139.69900, 150],
  ['多摩川 二子玉川', 35.60850, 139.62600, 350],
  ['石神井川 王子', 35.75270, 139.73300, 150],
  ['東京湾 お台場', 35.62980, 139.77450, 300],
  ['不忍池', 35.71200, 139.77050, 250],
  ['奥多摩湖 (小河内ダム)', 35.78950, 139.04700, 350],
  ['多摩湖 (村山貯水池)', 35.76300, 139.42000, 350],
  ['小名木川 (江東内部河川・東側)', 35.68450, 139.82700, 150],
  ['荒川 平井大橋', 35.70500, 139.85100, 400],
];
const BANDS = [[-1e9, -20], [-20, -10], [-10, -5], [-5, -2], [-2, 0], [0, 2], [2, 5], [5, 10], [10, 20], [20, 40]];
const bl = b => (b[0] < -1e8 ? '<-20' : b[0] + '..' + b[1]);
async function site(si) {
  const [name, lat, lon, half] = SITES[si], F = new Frame(lon, lat, half, 1), n = F.n;
  const pad = (half + 30) / F.mLon, padLat = (half + 30) / F.mLat;
  const feats = await O.layerFeatures('water', lon - pad, lat - padLat, lon + pad, lat + padLat);
  const mask = new Uint8Array(n * n); const classes = {};
  for (const f of feats) {
    if (f.type !== 3 || f.props.brunnel === 'tunnel') continue;
    const rings = f.geom.filter(g => g.length >= 6).map(g => O.ringLL(g, f.tx, f.ty, f.ext).map(p => F.toXY(p[0], p[1])));
    // each exterior ring starts a new polygon: fill exterior + its holes together (even-odd)
    let cur = [];
    const flush = () => { if (cur.length) { const tmp = new Uint8Array(n * n); F.fill(tmp, cur, 1); let c = 0; for (let i = 0; i < tmp.length; i++) if (tmp[i]) { mask[i] |= 1; c++; } if (c) classes[f.props.class || '?'] = (classes[f.props.class || '?'] || 0) + c; } cur = []; };
    for (let k = 0; k < rings.length; k++) { const g = f.geom.filter(g => g.length >= 6)[k]; let a = 0; for (let i = 0, j = g.length - 2; i < g.length; j = i, i += 2) a += g[j] * g[i + 1] - g[i] * g[j + 1]; if (a > 0) flush(); cur.push(rings[k]); }
    flush();
  }
  let wn = 0; for (let i = 0; i < n * n; i++) wn += mask[i];
  const sd = signedDist(mask, n, 1, 1);
  // DEM rasters on the frame
  const SRC = [['1a17', 'dem1a_png', 17, true], ['1a15', 'dem1a_png', 15, false], ['5a15', 'dem5a_png', 15, false], ['10m', 'dem_png', 14, false]];
  const R = {};
  for (const [key, layer, z, nearest] of SRC) {
    const a = new Float32Array(n * n);
    for (let j = 0; j < n; j++) { const row = []; for (let i = 0; i < n; i++) { const [lo, la] = F.toLL(F.cx(i), F.cx(j)); row.push(L.sampleLayer(layer, z, lo, la, nearest)); } const v = await Promise.all(row); for (let i = 0; i < n; i++) a[j * n + i] = v[i]; }
    R[key] = a;
  }
  // nearest-pixel z15 rasters (raw nodata masks at z15)
  for (const [key, layer, z] of [['1a15n', 'dem1a_png', 15], ['5a15n', 'dem5a_png', 15]]) {
    const a = new Float32Array(n * n);
    for (let j = 0; j < n; j++) { const row = []; for (let i = 0; i < n; i++) { const [lo, la] = F.toLL(F.cx(i), F.cx(j)); row.push(L.sampleLayer(layer, z, lo, la, true)); } const v = await Promise.all(row); for (let i = 0; i < n; i++) a[j * n + i] = v[i]; }
    R[key] = a;
  }
  const out = { name, lat, lon, half, waterShare: wn / (n * n), classes, bands: {} };
  console.log(`\n=== [${si}] ${name}  window ±${half} m, OSM water ${(100 * wn / n / n).toFixed(1)}% classes ${JSON.stringify(classes)}`);
  if (!wn) { console.log('   no water polygon in the window'); return out; }
  console.log('   band(m; <0 inside water) | cells | ' + ['1a17', '1a15n', '5a15n', '10m'].map(k => (k + ' valid%  p10   med   p90').padEnd(34)).join('| '));
  for (const b of BANDS) {
    const sel = []; for (let i = 0; i < n * n; i++) if (sd[i] >= b[0] && sd[i] < b[1]) sel.push(i);
    if (sel.length < 20) continue;
    const row = { cells: sel.length };
    let line = '   ' + bl(b).padEnd(24) + ' | ' + String(sel.length).padStart(6) + ' | ';
    for (const k of ['1a17', '1a15n', '5a15n', '10m']) { const v = sel.map(i => R[k][i]).filter(Number.isFinite), s = L.stats(v); row[k] = { valid: v.length / sel.length, p10: s.p10, med: s.med, p90: s.p90 }; line += ((100 * v.length / sel.length).toFixed(0).padStart(5) + '% ' + (s.n ? [s.p10, s.med, s.p90].map(q => q.toFixed(2).padStart(7)).join(' ') : '      -       -       -')).padEnd(34) + '| '; }
    out.bands[bl(b)] = row; console.log(line);
  }
  // LiDAR water mask (nodata of dem1a z17) vs the OSM polygon
  const nod = new Uint8Array(n * n); let nn = 0, both = 0;
  for (let i = 0; i < n * n; i++) if (!Number.isFinite(R['1a17'][i])) { nod[i] = 1; nn++; if (mask[i]) both++; }
  out.nodata = { share: nn / (n * n), insideOSM: nn ? both / nn : 0, osmCovered: wn ? both / wn : 0 };
  console.log(`   DEM1A(z17) nodata: ${(100 * nn / n / n).toFixed(1)}% of window; ${(nn ? 100 * both / nn : 0).toFixed(0)}% of it lies inside the OSM polygon; ${(100 * both / wn).toFixed(0)}% of the OSM water is nodata`);
  if (nn > 50) {
    const sdn = signedDist(nod, n, 1, 1);   // distance to the nodata region boundary
    // OSM signed distance at the nodata boundary = offset of the real (laser) shoreline from the polygon edge (+ = polygon is narrower than the water)
    const off = []; for (let i = 0; i < n * n; i++) if (Math.abs(sdn[i]) <= 0.5 && Math.abs(sd[i]) < 25) off.push(sd[i]);
    const so = L.stats(off); out.shoreOffset = so;
    if (so.n) console.log(`   laser shoreline position relative to the OSM edge (m, + = outside polygon): p10 ${so.p10.toFixed(1)} med ${so.med.toFixed(1)} p90 ${so.p90.toFixed(1)} (n=${so.n})`);
    // shore ring: valid cells within 0..3 m of the nodata region = candidates for the water surface level
    const est = {};
    for (const [key, lo, hi] of [['ring0-1', 0, 1.5], ['ring0-3', 0, 3], ['ring3-6', 3, 6]]) { const v = []; for (let i = 0; i < n * n; i++) if (sdn[i] > lo && sdn[i] <= hi && Number.isFinite(R['1a17'][i])) v.push(R['1a17'][i]); est[key] = L.stats(v); }
    out.shoreRing = est;
    console.log('   DEM1A z17 values next to the nodata region: ' + Object.entries(est).map(([k, s]) => s.n ? `${k}: min ${s.min.toFixed(2)} p05 ${s.p05.toFixed(2)} p10 ${s.p10.toFixed(2)} p25 ${s.p25.toFixed(2)} med ${s.med.toFixed(2)}` : k + ': -').join(' | '));
    // the same from the z15 products (what a z15-only runtime sees): valid z15 pixels adjacent to z15 nodata
    for (const k of ['1a15n', '5a15n']) {
      const nz = new Uint8Array(n * n); let c = 0; for (let i = 0; i < n * n; i++) if (!Number.isFinite(R[k][i])) { nz[i] = 1; c++; }
      if (c < 50) { console.log(`   ${k}: almost no nodata (${c} cells)`); continue; }
      const sdz = signedDist(nz, n, 1, 1), v = []; for (let i = 0; i < n * n; i++) if (sdz[i] > 0 && sdz[i] <= 4 && Number.isFinite(R[k][i])) v.push(R[k][i]);
      const s = L.stats(v); out['shore_' + k] = s; console.log(`   ${k} valid pixels within 4 m of its nodata: ` + (s.n ? `min ${s.min.toFixed(2)} p05 ${s.p05.toFixed(2)} p10 ${s.p10.toFixed(2)} p25 ${s.p25.toFixed(2)} med ${s.med.toFixed(2)}` : '-') + `  (nodata ${(100 * c / n / n).toFixed(1)}% of window)`);
    }
  }
  // bank profiles: along the outward normal of the OSM edge, DEM1A z17, t = -12..+30 m
  const prof = [], T0 = -12, T1 = 30;
  for (let j = 14; j < n - 14; j += 3) for (let i = 14; i < n - 14; i += 3) {
    const k = j * n + i; if (Math.abs(sd[k]) > 0.75) continue;
    let gx = sd[k + 1] - sd[k - 1], gy = sd[k + n] - sd[k - n]; const gl = Math.hypot(gx, gy); if (gl < 0.5) continue; gx /= gl; gy /= gl;
    const p = new Float32Array(T1 - T0 + 1); let ok = true;
    for (let t = T0; t <= T1; t++) { const x = Math.round(i + gx * (t - sd[k])), y = Math.round(j + gy * (t - sd[k])); if (x < 0 || y < 0 || x >= n || y >= n) { ok = false; break; } p[t - T0] = R['1a17'][y * n + x]; }
    if (ok) prof.push(p);
  }
  if (prof.length > 10) {
    // median profile
    const medp = []; for (let t = T0; t <= T1; t++) { const v = prof.map(p => p[t - T0]).filter(Number.isFinite); medp.push({ t, valid: v.length / prof.length, med: v.length ? L.stats(v).med : NaN, p10: v.length ? L.stats(v).p10 : NaN, p90: v.length ? L.stats(v).p90 : NaN }); }
    out.profile = medp;
    console.log(`   median cross-section over ${prof.length} bank profiles (t = metres from the OSM edge, + outwards):`);
    console.log('     t      : ' + medp.filter(m => m.t % 2 === 0).map(m => String(m.t).padStart(6)).join(''));
    console.log('     valid% : ' + medp.filter(m => m.t % 2 === 0).map(m => (100 * m.valid).toFixed(0).padStart(6)).join(''));
    console.log('     p10    : ' + medp.filter(m => m.t % 2 === 0).map(m => L.f2(m.p10).padStart(6)).join(''));
    console.log('     median : ' + medp.filter(m => m.t % 2 === 0).map(m => L.f2(m.med).padStart(6)).join(''));
    console.log('     p90    : ' + medp.filter(m => m.t % 2 === 0).map(m => L.f2(m.p90).padStart(6)).join(''));
    // per profile: bank-top level = median of t=+8..+20; bank edge = first t (from the first valid sample outward) where h >= top − 0.5; water-side level = min of valid t<=+3
    const edgePos = [], rise = [], firstValid = [], lowv = [], topv = [];
    for (const p of prof) {
      const tv = []; for (let t = 8; t <= 20; t++) if (Number.isFinite(p[t - T0])) tv.push(p[t - T0]); if (tv.length < 6) continue; const top = L.stats(tv).med;
      let fv = null, lo = Infinity; for (let t = T0; t <= T1; t++) { const h = p[t - T0]; if (!Number.isFinite(h)) continue; if (fv === null) fv = t; if (t <= 4 && h < lo) lo = h; }
      if (fv === null || !Number.isFinite(lo)) continue;
      let e = null; for (let t = fv; t <= T1; t++) { const h = p[t - T0]; if (Number.isFinite(h) && h >= top - 0.5) { e = t; break; } }
      if (e === null) continue;
      edgePos.push(e); firstValid.push(fv); rise.push(top - lo); lowv.push(lo); topv.push(top);
    }
    const S = a => { const s = L.stats(a); return s.n ? `p10 ${s.p10.toFixed(1)} med ${s.med.toFixed(1)} p90 ${s.p90.toFixed(1)}` : '-'; };
    out.bank = { edgePos: L.stats(edgePos), firstValid: L.stats(firstValid), rise: L.stats(rise), low: L.stats(lowv), top: L.stats(topv) };
    console.log(`   per-profile (n=${edgePos.length}): bank-top level (med of +8..+20 m) ${S(topv)} | lowest valid at t<=+4 ${S(lowv)} | bank height ${S(rise)}`);
    console.log(`      first valid DEM1A sample at t = ${S(firstValid)} | bank edge (first h >= top−0.5 m) at t = ${S(edgePos)}`);
  }
  fs.writeFileSync(L.ROOT + '/out/water_' + si + '.json', JSON.stringify(out));
  // keep rasters for pictures
  fs.writeFileSync(L.ROOT + '/out/water_' + si + '.bin', Buffer.concat([Buffer.from(new Float32Array(sd).buffer), Buffer.from(R['1a17'].buffer), Buffer.from(R['5a15'].buffer), Buffer.from(R['10m'].buffer)]));
  return out;
}
(async () => {
  const ids = process.argv.slice(2).map(Number); const list = ids.length ? ids : SITES.map((_, i) => i);
  for (const i of list) await site(i);
  console.log(JSON.stringify(L.net()));
})().catch(e => { console.error(e); process.exit(1); });
