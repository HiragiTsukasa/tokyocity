// xpass.mjs [names|lat,lon …] [--list]: does somebody who follows a street or a path come across every railway, under every
// bridge, over every bridge and over the water? The real World.collide() (no buildings), 0.2 m steps, 14 m before to 14 m after.
import { makeWorld, WT } from './wnc.mjs';
const args = process.argv.slice(2), list = args.includes('--list'), names = args.filter((a) => !a.startsWith('--')), use = names.length ? names : WT.list.map((p) => p.name);
const PL = { ueno: [35.7138, 139.7773], shinagawa: [35.6285, 139.7387], meguro: [35.6338, 139.7155], hachioji: [35.6553, 139.3386], nerima: [35.7365, 139.6528], oji: [35.7526, 139.738], shinjuku: [35.6896, 139.7006], shibuya: [35.6595, 139.7005], tokyo: [35.6812, 139.7671], suido: [35.702, 139.753], ryogoku: [35.6965, 139.7935], kamata: [35.5625, 139.716], tachikawa: [35.698, 139.413] };
// is there any way at all from a to b, not further than 6 m from the line? (somebody looks where he goes)
function flood(W, at, a, b, s0, yb) {
  const H = 0.25, line = []; for (let s = a; s <= b + 0.01; s += 1) line.push(at(s)); const e = at(b); line.push(e);
  const near = (x, z) => line.some((p) => Math.abs(p[0] - x) < 6 && Math.abs(p[1] - z) < 6), seen = new Set(), Q = [s0], key = (x, z, y) => Math.round(x / H) + ',' + Math.round(z / H) + ',' + Math.round(y * 1.5);
  for (let i = 0; i < Q.length && i < 60000; i++) { const [x, z, y] = Q[i]; if (Math.hypot(x - e[0], z - e[1]) < 1.5 && !(Math.abs(y - yb) > 1)) return true;
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { if (!dx && !dz) continue; const nx = Math.round(x / H + dx) * H, nz = Math.round(z / H + dz) * H; const r = W.collide(nx, nz, 0.3, y); if (r.stop || Math.hypot(r.x - nx, r.z - nz) > 0.12) continue; const y1 = W.floorY(r.x, r.z, y); if (y1 - y > 0.66 || y - y1 > 0.75) continue; const k = key(nx, nz, y1); if (seen.has(k)) continue; seen.add(k); if (near(nx, nz)) Q.push([r.x, r.z, y1]); } }
  return false; }
const NEAR = process.env.NEAR ? process.env.NEAR.split(' ').map((q) => q.split(',').map(Number)) : null;
const T = {}; const add = (k, n = 1) => { T[k] = (T[k] || 0) + n; };
for (const nm of use) {
  const lp = WT.list.find((q) => q.name === nm), p = PL[nm] || (lp ? [lp.lat, lp.lon] : null) || nm.split(',').map(Number), M = await makeWorld(), tl = await M.at(p[0], p[1], 1), K = 8, W = M.W, cells = [];
  for (let cy = 0; cy < K; cy++) for (let cx = 0; cx < K; cx++) { const c = M.cell(tl.tx * K + cx, tl.ty * K + cy); cells.push(c); }
  W.cells.clear(); let nd = 0; for (const c of cells) { W.cells.set(c.gx * 1048576 + c.gy, c); nd += c.decks.length; if (c.barriers && !c._fbb && W._fenceBoxes) W._fenceBoxes(c); } W._nDecks = nd;
  const S = {}, rows = [], put = (k) => { S[k] = (S[k] || 0) + 1; };
  const rails = []; for (const c of cells) for (const r of c.roads) if ((r.cls === 'rail' || r.cls === 'transit') && !r.tunnel) rails.push([c, r]);
  const D = []; for (const c of cells) for (const d of c.decks) if (!d.ring) D.push([c, d]);
  const isec = (ax, az, bx, bz, q, i) => { const cx = q[i], cz = q[i + 1], ex = q[i + 2] - cx, ez = q[i + 3] - cz, rx = bx - ax, rz = bz - az, det = rx * ez - rz * ex; if (Math.abs(det) < 1e-9) return -1; const t = ((cx - ax) * ez - (cz - az) * ex) / det, u = ((cx - ax) * rz - (cz - az) * rx) / det; return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? t : -1; };
  for (const c of cells) for (const rd of c.roads) {
    if (rd.tunnel || rd.elev || rd.cls === 'rail' || rd.cls === 'transit' || rd.cls === 'motorway' || rd.sub === 'platform') continue;
    const q = rd.pts, n = q.length >> 1, cum = [0]; for (let i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(q[i * 2] - q[i * 2 - 2], q[i * 2 + 1] - q[i * 2 - 1]));
    const hits = [];
    for (let i = 0; i + 1 < n; i++) {
      const ax = q[i * 2], az = q[i * 2 + 1], bx = q[i * 2 + 2], bz = q[i * 2 + 3], x0 = Math.min(ax, bx), x1 = Math.max(ax, bx), z0 = Math.min(az, bz), z1 = Math.max(az, bz);
      for (const [o, r] of rails) { if (Math.abs(o.gx - c.gx) > 1 || Math.abs(o.gy - c.gy) > 1) continue; for (let k = 0; k + 3 < r.pts.length; k += 2) { if (Math.max(r.pts[k], r.pts[k + 2]) < x0 || Math.min(r.pts[k], r.pts[k + 2]) > x1 || Math.max(r.pts[k + 1], r.pts[k + 3]) < z0 || Math.min(r.pts[k + 1], r.pts[k + 3]) > z1) continue; const t = isec(ax, az, bx, bz, r.pts, k); if (t >= 0) hits.push([cum[i] + (cum[i + 1] - cum[i]) * t, 'track']); } }
      for (const [o, d] of D) { if (d.rail || x1 < d.x0 || x0 > d.x1 || z1 < d.z0 || z0 > d.z1 || (d.rd && d.rd.pts === q)) continue; if (rd.on && rd.on[i]) continue; for (let k = 0; k + 3 < d.pts.length; k += 2) { const t = isec(ax, az, bx, bz, d.pts, k); if (t >= 0) hits.push([cum[i] + (cum[i + 1] - cum[i]) * t, 'under']); } }
      if (rd.on && rd.on[i]) hits.push([(cum[i] + cum[i + 1]) / 2, 'bridge']);
    }
    hits.sort((a, b) => a[0] - b[0]);
    // one walk for places close together
    const L = cum[n - 1], at = (s) => { let i = 0; while (i < n - 2 && cum[i + 1] < s) i++; const f = cum[i + 1] > cum[i] ? Math.max(0, Math.min(1, (s - cum[i]) / (cum[i + 1] - cum[i]))) : 0; return [q[i * 2] + (q[i * 2 + 2] - q[i * 2]) * f, q[i * 2 + 1] + (q[i * 2 + 3] - q[i * 2 + 1]) * f]; };
    for (let i = 0; i < hits.length;) {
      let j = i; const kinds = new Set([hits[i][1]]); while (j + 1 < hits.length && hits[j + 1][0] - hits[j][0] < 16) { j++; kinds.add(hits[j][1]); }
      const a = Math.max(0, hits[i][0] - 14), b = Math.min(L, hits[j][0] + 14), kind = [...kinds].sort().join('+'); i = j + 1;
      if (NEAR && !NEAR.some((q) => { for (let u = a; u <= b; u += 2) if (Math.hypot(at(u)[0] - q[0], at(u)[1] - q[1]) < 12) return true; return false; })) continue;
      put('walks ' + kind); add('walks'); add('walks ' + kind);
      let [x, z] = at(a), y = W.floorY(x, z), ok = true, s = a, stall = 0, jump = 0, jat = '';
      const own = (xx, zz) => xx > cells[0].x0 + 2 && xx < cells[63].x1 - 2 && zz > cells[0].z0 + 2 && zz < cells[63].z1 - 2;
      { let i = 0; while (i < n - 2 && cum[i + 1] < a) i++; const f = cum[i + 1] > cum[i] ? (a - cum[i]) / (cum[i + 1] - cum[i]) : 0; y = rd.on && rd.on[i] && rd.ey ? rd.ey[i] + (rd.ey[i + 1] - rd.ey[i]) * f : W.terrainY(x, z); }
      { const c0 = W.collide(x, z, 0.3, y); if (!c0.stop) { x = c0.x; z = c0.z; } y = W.floorY(x, z, y); }
      for (let g = 0; g < 4000; g++) {
        while (s < b && Math.hypot(at(s)[0] - x, at(s)[1] - z) < 1) s += 0.1;
        const [tx, tz] = at(Math.min(b, s)), d = Math.hypot(tx - x, tz - z); if (s >= b && d < 1.2) break; if (!own(x, z)) break;
        const sx = (tx - x) / d * 0.2, sz = (tz - z) / d * 0.2; let r = W.collide(x + sx, z + sz, 0.3, y);
        if (r.stop) { const q0 = r; r = W.collide(x + sx, z, 0.3, y); if (r.stop) r = W.collide(x, z + sz, 0.3, y); if (r.stop) r = W.isAstray(x, z, y) ? q0 : { x, z }; }
        if (W.sheer && W.sheer(x, z, sx, sz, y)) { r = !W.sheer(x, z, sx, 0, y) ? W.collide(x + sx, z, 0.3, y) : null; if ((!r || r.stop) && !W.sheer(x, z, 0, sz, y)) r = W.collide(x, z + sz, 0.3, y); if (!r || r.stop) r = { x, z }; }
        if (W.leaps && W.leaps(x, z, r.x, r.z, y)) r = { x, z };
        const y1 = W.floorY(r.x, r.z, y); if (Math.abs(y1 - y) > 0.7) { if (Math.abs(y1 - y) > jump) jat = [x, z, y, r.x, r.z, y1].map((v) => v.toFixed(2)).join(' '); jump = Math.max(jump, Math.abs(y1 - y)); }
        const m = d - Math.hypot(tx - r.x, tz - r.z); x = r.x; z = r.z; y = y1;
        if (m < 0.02) { if (++stall > 60) { ok = false; break; } } else stall = 0;
      }
      if (!ok && flood(W, at, a, b, (o => { const c0 = W.collide(o[0], o[1], 0.3, o[2]); return c0.stop ? o : [c0.x, c0.z, W.floorY(c0.x, c0.z, o[2])]; })([at(a)[0], at(a)[1], (() => { let i = 0; while (i < n - 2 && cum[i + 1] < a) i++; const f = cum[i + 1] > cum[i] ? (a - cum[i]) / (cum[i + 1] - cum[i]) : 0; return rd.on && rd.on[i] && rd.ey ? rd.ey[i] + (rd.ey[i + 1] - rd.ey[i]) * f : W.terrainY(...at(a)); })()]), (() => { let i = 0; while (i < n - 2 && cum[i + 1] < b) i++; const f = cum[i + 1] > cum[i] ? (b - cum[i]) / (cum[i + 1] - cum[i]) : 0; return rd.on && rd.on[i] && rd.ey ? rd.ey[i] + (rd.ey[i + 1] - rd.ey[i]) * f : NaN; })())) { ok = true; put('found'); add('found'); }
      if (!ok) { /*LIFTS*/ const [ex, ez] = at(Math.min(b, s)); let lift = false; for (const c of W.cells.values()) for (const l of c.columns || []) if (l.a >= 0.9 && l.w >= 0.9 && l.a < 2.5 && Math.hypot(l.x - x, l.z - z) < 2.8 || Math.hypot(l.x - ex, l.z - ez) < 2) lift = true; if (lift) { put('lift'); add('lift'); ok = true; } }
      if (!ok) { put('blocked ' + kind); add('blocked'); add('blocked ' + kind);
        const [tx, tz] = at(Math.min(b, s)), d = Math.hypot(tx - x, tz - z) || 1, nx = x + (tx - x) / d * 0.2, nz = z + (tz - z) / d * 0.2, f = W._fencePush(nx, nz, 0.3, y), kp = W._keep(nx, nz, y);
        { const sh = W._shoreNear(nx, nz, 0.5); rows.push(['layer', rd.layer, rd.cls, rd.sub || '', rd.name || '', kind, x.toFixed(1), z.toFixed(1), 'y', y.toFixed(2), '->', W.floorY(nx, nz, y).toFixed(2), f ? 'FENCE' : '', kp ? (kp.stop ? 'STOP' : 'push ' + (kp.x - nx).toFixed(2) + ' ' + (kp.z - nz).toFixed(2)) : '', sh ? 'shore ' + sh.d.toFixed(2) : '', W._wetAt(nx, nz) ? 'wet' : '', (() => { const f1 = (v) => Math.abs(v) < 1e5 ? v.toFixed(2) : v > 0 ? 'inf' : '-inf', a1 = W._decksAt(nx, nz, y, 0.3), t1 = `in ${f1(a1.top)}/${f1(a1.roof)}/${f1(a1.slab)}`, a2 = W._decksAt(nx, nz, y, 0), c1 = W._cellAt(nx, nz); return `${t1} at ${f1(a2.top)} terr ${f1(W.terrainY(nx, nz))} ${W._onWay(c1, nx, nz) ? 'onway' : ''} ${W._walled(nx, nz) ? 'walled' : ''}`; })()].join(' ')); } }
      if (jump) { put('jump ' + kind); add('jump'); rows.push(['jump', jump.toFixed(2), jat, rd.cls, rd.name || '', kind, x.toFixed(1), z.toFixed(1)].join(' ')); }
    }
  }
  console.log(nm.padEnd(18), JSON.stringify(S)); if (list) for (const r of rows.slice(0, 200)) console.log('    ', r);
}
console.log(T); process.exit(0);
