// PLATEAU building bases vs the GSI DEM.
// For each site: leaf 3D Tiles around the point -> per building lowest vertex (ellipsoidal height) and its ground ring;
// base_TP = h_ellipsoidal − N(GSIGEO2011); compare with the DEM under / around the footprint.
const fs = require('fs'), path = require('path'), L = require('./lib.cjs');
const P = '/tmp/claude-0/s/543019230490/scratchpad/plateau';
const { decode, ecef2lla, toEcef } = require(P + '/tools/decode.js');
const cat = JSON.parse(fs.readFileSync('/home/user/tokyocity/data/plateau.json', 'utf8'));
const GEO = fs.existsSync(L.CACHE + '/geoid.json') ? JSON.parse(fs.readFileSync(L.CACHE + '/geoid.json', 'utf8')) : {};
async function geoid(model, lat, lon) {
  const k = model + ':' + lat.toFixed(4) + ':' + lon.toFixed(4);
  if (GEO[k] != null) return GEO[k];
  const base = model === '2011' ? 'https://vldb.gsi.go.jp/sokuchi/surveycalc/geoid/calcgh2011/cgi/geoidcalc.pl' : 'https://vldb.gsi.go.jp/sokuchi/surveycalc/geoid/calcgh/cgi/geoidcalc.pl';
  let v = NaN;
  for (let a = 0; a < 6 && !Number.isFinite(v); a++) {
    const r = await L.fetchRaw(base + '?outputType=json&latitude=' + lat.toFixed(4) + '&longitude=' + lon.toFixed(4));
    let j = null; try { j = JSON.parse(r.buf.toString('utf8')); } catch (e) {}
    v = j && j.OutputData ? parseFloat(j.OutputData.geoidHeight) : NaN;
    await new Promise(r => setTimeout(r, Number.isFinite(v) ? 1300 : 12000));
  }
  if (!Number.isFinite(v)) throw new Error('geoid api');
  GEO[k] = v; const cur = fs.existsSync(L.CACHE + '/geoid.json') ? JSON.parse(fs.readFileSync(L.CACHE + '/geoid.json', 'utf8')) : {}; cur[k] = v; fs.writeFileSync(L.CACHE + '/geoid.json', JSON.stringify(cur));
  return v;
}
const planeN = (lon, lat) => 36.65 - 6.67 * (lon - 139.767) + 7.44 * (lat - 35.681);
const SITES = [
  // area, name, municipality code, lon, lat, radius (m)
  ['flat',   '丸の内 (東京駅前)',        '13101', 139.76400, 35.68150, 150],
  ['flat',   '銀座四丁目',               '13102', 139.76500, 35.67150, 130],
  ['flat',   '浅草 (台東区・低地)',       '13106', 139.79670, 35.71180, 150],
  ['slope',  '道玄坂 (渋谷)',            '13113', 139.69750, 35.65800, 130],
  ['slope',  '神楽坂',                   '13104', 139.73900, 35.70180, 130],
  ['slope',  '九段坂',                   '13101', 139.74900, 35.69480, 130],
  ['valley', '渋谷駅 (谷底)',            '13113', 139.70120, 35.65900, 130],
  ['valley', '御茶ノ水 (神田川の谷)',     '13101', 139.76480, 35.69950, 150],
  ['hill',   '六本木ヒルズ〜麻布台',      '13103', 139.73200, 35.66050, 150],
  ['hill',   '目白台 (文京区)',           '13105', 139.72400, 35.71350, 150],
  ['tama',   '八王子駅北口',             '13201', 139.33890, 35.65700, 150],
  ['tama',   '高尾山口',                 '13201', 139.26990, 35.63230, 200],
  ['tama',   '奥多摩駅 (LOD1)',          '13308', 139.09680, 35.80920, 200],
  ['tama',   '東大和市駅 (LOD1)',         '13220', 139.43450, 35.73250, 150],
];
const R2D = 180 / Math.PI;
async function tilesFor(code, lon, lat, rad) {
  const set = cat.sets.find(s => s.c === code); if (!set) throw new Error('no set ' + code);
  const tsf = fs.readdirSync(P + '/dl/ts').find(f => f.startsWith(code + '_')); let ts;
  if (tsf) ts = JSON.parse(fs.readFileSync(P + '/dl/ts/' + tsf, 'utf8'));
  else { const b = await L.fetchCached(cat.base + set.u, L.CACHE + '/plateau/' + code + '/tileset.json'); ts = JSON.parse(b.toString('utf8')); }
  const { mLat, mLon } = L.metresPerDeg(lat), base = (cat.base + set.u).replace(/[^/]*$/, ''), list = [];
  (function walk(n) {
    const b = n.boundingVolume.region; if (!b) return;
    const dx = Math.max(b[0] * R2D - lon, 0, lon - b[2] * R2D) * mLon, dz = Math.max(b[1] * R2D - lat, 0, lat - b[3] * R2D) * mLat, dist = Math.hypot(dx, dz);
    if (dist > rad) return;
    const leaf = !(n.children && n.children.length);
    if (n.content && leaf) list.push({ uri: n.content.uri, dist });
    (n.children || []).forEach(walk);
  })(ts.root);
  list.sort((a, b) => a.dist - b.dist);
  const out = [];
  for (const o of list.slice(0, 4)) {
    const f = path.join(L.CACHE, 'plateau', code, o.uri.replace(/\//g, '_'));
    const buf = await L.fetchCached(base + o.uri, f);
    if (buf) out.push(f);
  }
  return { files: out, set };
}
(async () => {
  const all = [];
  for (const [area, name, code, lon, lat, rad] of SITES) {
    let t; try { t = await tilesFor(code, lon, lat, rad); } catch (e) { console.log('SKIP', name, e.message); continue; }
    const N11 = await geoid('2011', lat, lon), N24 = await geoid('2024', lat, lon);
    const { mLat, mLon } = L.metresPerDeg(lat);
    const rows = []; let napplied = [];
    for (const f of t.files) {
      let d; try { d = await decode(f); } catch (e) { console.log('  decode fail', path.basename(f), e.message); continue; }
      const bt = d.r.bt || {}; let n = d.r.ft && d.r.ft.BATCH_LENGTH;
      if (n == null) { n = 0; for (const p of d.prims) { const B = (p.attrs._BATCHID || p.attrs._FEATURE_ID_0).a; for (let i = 0; i < B.length; i++) if (B[i] + 1 > n) n = B[i] + 1; } }
      const rd = (k) => { const v = bt[k]; if (Array.isArray(v)) return v; if (!v || !d.r.btbin) return null; const T = { DOUBLE: [Float64Array, 8], FLOAT: [Float32Array, 4] }[v.componentType]; if (!T) return null; const b = d.r.btbin.subarray(v.byteOffset, v.byteOffset + n * T[1]); return Array.from(new T[0](new Uint8Array(b).buffer)); };
      const zmin = rd('_zmin');
      const per = Array.from({ length: n }, () => ({ hmin: 1e9, hmax: -1e9, pts: [] }));
      const cache = [];
      for (const p of d.prims) {
        const Pp = p.attrs.POSITION.a, B = (p.attrs._BATCHID || p.attrs._FEATURE_ID_0).a, ll = new Float64Array(p.nv * 3);
        for (let i = 0; i < p.nv; i++) { const l = ecef2lla(...toEcef(d.rtc, Pp[i * 3], Pp[i * 3 + 1], Pp[i * 3 + 2])); ll[i * 3] = l[0]; ll[i * 3 + 1] = l[1]; ll[i * 3 + 2] = l[2]; const s = per[B[i] | 0]; if (!s) continue; if (l[2] < s.hmin) s.hmin = l[2]; if (l[2] > s.hmax) s.hmax = l[2]; }
        cache.push({ ll, B, nv: p.nv });
      }
      for (const c of cache) for (let i = 0; i < c.nv; i++) { const s = per[c.B[i] | 0]; if (s && c.ll[i * 3 + 2] < s.hmin + 0.3) s.pts.push(c.ll[i * 3], c.ll[i * 3 + 1]); }
      for (let b = 0; b < n; b++) {
        const s = per[b]; if (s.pts.length < 6) continue;
        let cx = 0, cy = 0, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; const m = s.pts.length / 2;
        for (let i = 0; i < m; i++) { const x = s.pts[i * 2], y = s.pts[i * 2 + 1]; cx += x; cy += y; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
        cx /= m; cy /= m;
        const dist = Math.hypot((cx - lon) * mLon, (cy - lat) * mLat); if (dist > rad) continue;
        const w = (x1 - x0) * mLon, h = (y1 - y0) * mLat; if (w < 4 || h < 4 || s.hmax - s.hmin < 3) continue;   // skip sheds / fragments
        if (zmin && Number.isFinite(zmin[b])) napplied.push(s.hmin - zmin[b]);
        // DEM at the ground-ring vertices (deduplicated) and the centre
        const seen = new Set(), dv5 = [], dv1 = [];
        for (let i = 0; i < m; i++) { const k = s.pts[i * 2].toFixed(6) + ',' + s.pts[i * 2 + 1].toFixed(6); if (seen.has(k)) continue; seen.add(k); dv5.push(await L.sampleLayer('dem5a_png', 15, s.pts[i * 2], s.pts[i * 2 + 1])); dv1.push(await L.sampleLayer('dem1a_png', 15, s.pts[i * 2], s.pts[i * 2 + 1])); }
        const s5 = L.stats(dv5), s1 = L.stats(dv1); if (!s5.n) continue;
        const Nloc = N11 + (planeN(cx, cy) - planeN(lon, lat));   // exact GSIGEO2011 at the site + the plane's local gradient
        rows.push({ b, file: path.basename(f), lon: cx, lat: cy, w, h, baseTP: s.hmin - Nloc, top: s.hmax - Nloc, d5min: s5.min, d5med: s5.med, d5max: s5.max, d1min: s1.n ? s1.min : NaN, d1med: s1.n ? s1.med : NaN, zmin: zmin ? zmin[b] : NaN, basePlane: s.hmin - planeN(cx, cy) });
      }
    }
    const rmin = rows.map(r => r.baseTP - r.d5min), rmed = rows.map(r => r.baseTP - r.d5med), r1min = rows.map(r => r.baseTP - r.d1min), slope = rows.map(r => r.d5max - r.d5min), rplane = rows.map(r => r.basePlane - r.baseTP);
    const S = a => { const s = L.stats(a); return s.n ? `n=${s.n} med ${s.med.toFixed(2)} mean ${s.mean.toFixed(2)} sd ${s.sd.toFixed(2)} p10 ${s.p10.toFixed(2)} p90 ${s.p90.toFixed(2)} min ${s.min.toFixed(2)} max ${s.max.toFixed(2)}` : 'n=0'; };
    console.log(`\n[${area}] ${name}  (${code} ${t.set.n} LOD${t.set.lod} y${t.set.y}, tiles ${t.files.length})  N2011=${N11.toFixed(3)} N2024=${N24.toFixed(3)} plane=${planeN(lon, lat).toFixed(3)}  DEM5A@site=${L.f2(await L.sampleLayer('dem5a_png', 15, lon, lat))}`);
    if (napplied.length) console.log('   geoid applied by the converter (mesh hmin − batch-table _zmin): ' + S(napplied));
    console.log('   base − DEM5A(min of ring)   : ' + S(rmin));
    console.log('   base − DEM5A(median of ring): ' + S(rmed));
    console.log('   base − DEM1A(min of ring)   : ' + S(r1min));
    console.log('   DEM5A relief under footprint (max−min): ' + S(slope));
    console.log('   plane-fit geoid error (plane − exact) : ' + S(rplane));
    rows.sort((a, b) => (b.w * b.h) - (a.w * a.h));
    for (const r of rows.slice(0, 6)) console.log(`     bld ${r.b} ${r.lat.toFixed(5)},${r.lon.toFixed(5)} ${r.w.toFixed(0)}x${r.h.toFixed(0)}m base ${r.baseTP.toFixed(2)} top ${r.top.toFixed(1)} | DEM5A ring min/med/max ${L.f2(r.d5min)}/${L.f2(r.d5med)}/${L.f2(r.d5max)} | DEM1A min ${L.f2(r.d1min)} | citygml zmin ${L.f2(r.zmin)}`);
    all.push({ area, name, code, n: rows.length, rmin: L.stats(rmin), rmed: L.stats(rmed), r1min: L.stats(r1min), slope: L.stats(slope), napplied: L.stats(napplied), N11, N24, rows });
  }
  fs.writeFileSync(L.ROOT + '/out/pbase.json', JSON.stringify(all));
  console.log(JSON.stringify(L.net()));
})().catch(e => { console.error(e); process.exit(1); });
