// In-game distances against the real ones: the game's own projection (js/geo.js) versus geodesics on GRS80 (Vincenty).
import fs from 'fs';
const ROOT = '/home/user/tokyocity';
const geo = await import(ROOT + '/js/geo.js');
const cfg = await import(ROOT + '/js/config.js');
const rail = JSON.parse(fs.readFileSync(ROOT + '/data/rail.json', 'utf8'));
const a = 6378137, f = 1 / 298.257222101, b = a * (1 - f);
function vincenty(lon1, lat1, lon2, lat2) {
  const rad = Math.PI / 180, L = (lon2 - lon1) * rad, U1 = Math.atan((1 - f) * Math.tan(lat1 * rad)), U2 = Math.atan((1 - f) * Math.tan(lat2 * rad));
  const sU1 = Math.sin(U1), cU1 = Math.cos(U1), sU2 = Math.sin(U2), cU2 = Math.cos(U2);
  let lam = L, sS, cS, sig, sA, c2A, c2M;
  for (let i = 0; i < 200; i++) {
    const sl = Math.sin(lam), cl = Math.cos(lam);
    sS = Math.sqrt((cU2 * sl) ** 2 + (cU1 * sU2 - sU1 * cU2 * cl) ** 2);
    if (sS === 0) return 0;
    cS = sU1 * sU2 + cU1 * cU2 * cl; sig = Math.atan2(sS, cS); sA = cU1 * cU2 * sl / sS; c2A = 1 - sA * sA; c2M = c2A ? cS - 2 * sU1 * sU2 / c2A : 0;
    const C = f / 16 * c2A * (4 + f * (4 - 3 * c2A)), l2 = L + (1 - C) * f * sA * (sig + C * sS * (c2M + C * cS * (-1 + 2 * c2M * c2M)));
    if (Math.abs(l2 - lam) < 1e-13) { lam = l2; break; }
    lam = l2;
  }
  const u2 = c2A * (a * a - b * b) / (b * b), A = 1 + u2 / 16384 * (4096 + u2 * (-768 + u2 * (320 - 175 * u2))), B = u2 / 1024 * (256 + u2 * (-128 + u2 * (74 - 47 * u2)));
  const dS = B * sS * (c2M + B / 4 * (cS * (-1 + 2 * c2M * c2M) - B / 6 * c2M * (-3 + 4 * sS * sS) * (-3 + 4 * c2M * c2M)));
  return b * A * (sig - dS);
}
const st = new Map(rail.stations.map((s) => [s.id, s]));
const W = (s) => geo.lonLatToWorld(s.lon, s.lat);
const game = (p, q) => { const A = W(p), B = W(q); return Math.hypot(A.x - B.x, A.z - B.z); };
const out = { WORLD_SCALE: cfg.CONFIG.WORLD_SCALE, origin: geo.worldToLonLat(0, 0), pairs: [] };
let fail = 0;
const ok = (c, msg, x) => { console.log((c ? 'PASS ' : 'FAIL ') + msg + (x ? '  ' + JSON.stringify(x) : '')); if (!c) fail++; };
ok(cfg.CONFIG.WORLD_SCALE === 1, 'CONFIG.WORLD_SCALE is 1', { WORLD_SCALE: cfg.CONFIG.WORLD_SCALE });
const o = st.get('tokyo'), wo = W(o);
ok(Math.hypot(wo.x, wo.z) < 400, `the origin of the world is at 東京駅 (station node ${Math.hypot(wo.x, wo.z).toFixed(0)} m from 0,0)`, out.origin);
for (const [p, q, lim] of [['tokyo', 'yurakucho', 1], ['tokyo', 'kanda', 1], ['tokyo', 'shinjuku', 1], ['tokyo', 'shibuya', 1], ['tokyo', 'ikebukuro', 1.5], ['ikebukuro', 'yahiro', 8], ['minami-machida-grandberry-park', 'shin-seibijo', 60], ['akabane', 'kita-senju', 8], ['tokyo', 'ueno', 1], ['shinjuku', 'shibuya', 1], ['shinjuku', 'hachioji', 10], ['tokyo', 'hachioji', 30], ['tokyo', 'oku-tama', 60], ['tokyo', 'kamata', 5], ['tokyo', 'kita-senju', 5], ['tokyo', 'machida', 30]]) {
  const A = st.get(p), B = st.get(q);
  if (!A || !B) { console.log('NOTE no such station', p, q); continue; }
  const g = game(A, B), r = vincenty(A.lon, A.lat, B.lon, B.lat), d = g - r;
  out.pairs.push({ a: A.name, b: B.name, game: +g.toFixed(1), real: +r.toFixed(1), diff: +d.toFixed(1), pct: +(d / r * 100).toFixed(3) });
  ok(Math.abs(d) < lim, `${A.name}〜${B.name}: in the game ${g.toFixed(1)} m, on the GRS80 ellipsoid ${r.toFixed(1)} m (difference ${d >= 0 ? '+' : ''}${d.toFixed(1)} m, ${(d / r * 100).toFixed(3)} %)`);
}
// every pair of stations: worst error overall and inside the centre (both within 8 km of 東京駅)
const S = rail.stations.filter((s) => Number.isFinite(s.lon) && Number.isFinite(s.lat));
let worst = { pct: 0 }, worstC = { abs: 0 }, n = 0, nC = 0;
for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) {
  const r = vincenty(S[i].lon, S[i].lat, S[j].lon, S[j].lat); if (r < 200) continue;
  const g = game(S[i], S[j]), d = g - r, pct = Math.abs(d / r * 100); n++;
  if (pct > worst.pct) worst = { pct, a: S[i].name, b: S[j].name, game: +g.toFixed(1), real: +r.toFixed(1), diff: +d.toFixed(1) };
  if (vincenty(o.lon, o.lat, S[i].lon, S[i].lat) < 8000 && vincenty(o.lon, o.lat, S[j].lon, S[j].lat) < 8000) { nC++; if (Math.abs(d) > worstC.abs) worstC = { abs: Math.abs(d), a: S[i].name, b: S[j].name, game: +g.toFixed(1), real: +r.toFixed(1), diff: +d.toFixed(2) }; }
}
out.worst = worst; out.worstCentre = worstC;
ok(worst.pct < 0.2, `all ${n} pairs of the ${S.length} stations: the largest error is ${worst.pct.toFixed(3)} % (${worst.a}〜${worst.b}: ${worst.game} m in the game, ${worst.real} m real)`);
ok(worstC.abs < 7, `the ${nC} pairs within 8 km of 東京駅: the largest error is ${worstC.abs.toFixed(2)} m (${worstC.a}〜${worstC.b}, ${worstC.real} m)`);
// round trip and local scale of the projection
let rt = 0; for (const s of S) { const w = W(s), ll = geo.worldToLonLat(w.x, w.z); rt = Math.max(rt, vincenty(s.lon, s.lat, ll.lon, ll.lat)); }
ok(rt < 0.01, `lon/lat → world → lon/lat returns to the same point for every station (worst ${(rt * 1000).toFixed(2)} mm)`);
for (const [name, lon, lat] of [['東京駅', 139.7671, 35.6812], ['新宿', 139.7005, 35.6896], ['八王子', 139.3389, 35.6556], ['奥多摩', 139.0966, 35.8094], ['町田 (south)', 139.4455, 35.5420], ['赤羽 (north)', 139.7209, 35.7780]]) {
  const p = geo.lonLatToWorld(lon, lat), e = geo.lonLatToWorld(lon + 0.001, lat), nn = geo.lonLatToWorld(lon, lat + 0.001);
  const ew = Math.hypot(e.x - p.x, e.z - p.z) / vincenty(lon, lat, lon + 0.001, lat), ns = Math.hypot(nn.x - p.x, nn.z - p.z) / vincenty(lon, lat, lon, lat + 0.001);
  out['scale ' + name] = { ew: +ew.toFixed(5), ns: +ns.toFixed(5) };
  ok(Math.abs(ew - 1) < 0.003 && Math.abs(ns - 1) < 0.001, `local scale at ${name}: east–west ${ew.toFixed(5)}, north–south ${ns.toFixed(5)} (1 = true to life)`);
}
fs.writeFileSync('/tmp/claude-0/s/543019230490/scratchpad/gate/out/dist.json', JSON.stringify(out, null, 1));
console.log(`== distances: ${fail} FAIL`);
process.exit(fail ? 1 : 0);
