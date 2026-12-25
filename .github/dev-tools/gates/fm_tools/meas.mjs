// before / after measures of opened models in Node:  ROOT=<checkout> node meas.mjs place,place [--dump]
//  through   places where a drawn wall stands 1.2 m above a street centre line (as rw/tools/s_cv.js): walkable / blocked
//  rail      the same for the open tracks (1.2 m and 3 m)
//  hang      share of the opened cells with something drawn between 0.3 m and 2.2 m above the ground
//  slant     m² of sloped faces of opened models that were not in the model as it came
//  wall      metres of wall lines: drawn (ray through the wall 1.2 m above the ground) but not blocking / blocking but nothing drawn / solid behind and not blocking
//  lines     metres of street centre line inside a blocked place (radius 0.35)
import { bench, triIndex, ROOT } from './pbench.mjs';
import { PL } from './places.mjs';
import fs from 'fs';
const names = (process.argv[2] || 'shibuya').split(','), dump = process.argv.includes('--dump');
const { Plateau } = await import(ROOT + '/js/plateau.js?' + (globalThis.VQ || 'v=4'));
const P = Plateau.prototype, T = {}, cnt = {};
const wrap = (n) => { const f = P[n]; if (!f) return; T[n] = 0; cnt[n] = 0; T[n + 'Max'] = 0; P[n] = function (...a) { const t0 = performance.now(), r = f.apply(this, a), d = performance.now() - t0; T[n] += d; cnt[n]++; if (d > T[n + 'Max']) T[n + 'Max'] = d; return r; }; };
for (const n of ['_refreshWalls', '_survey', '_ways', '_cutWalls', '_raise', '_line', '_passages', '_cut', '_compile', '_standsOn', '_levels', '_skirt', '_openAgain', '_housekeeping']) wrap(n);
const b0 = P._build;   // the sloped area of every building as it came
P._build = function (t, m) {
  const r = b0.call(this, t, m), A = new Float64Array(t.bld ? t.bld.length : m.bld.length / 12);
  r.meshes.forEach((mesh, k) => { const g = mesh.geometry, pos = g.attributes.position.array, ix = g.index ? g.index.array : null, bid = r.bids[k], n = ix ? ix.length : bid.length; for (let f = 0; f + 2 < n; f += 3) { const a = ix ? ix[f] : f, b = ix ? ix[f + 1] : f + 1, c = ix ? ix[f + 2] : f + 2; const s = slope(pos, a, b, c); if (s && bid[a] < A.length) A[bid[a]] += s; } });
  t._slope0 = A; return r;
};
function slope(p, a, b, c) { const ux = p[b * 3] - p[a * 3], uy = p[b * 3 + 1] - p[a * 3 + 1], uz = p[b * 3 + 2] - p[a * 3 + 2], vx = p[c * 3] - p[a * 3], vy = p[c * 3 + 1] - p[a * 3 + 1], vz = p[c * 3 + 2] - p[a * 3 + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.sqrt(x * x + y * y + z * z), q = Math.abs(y) / l; return l > 1e-6 && q > 0.08 && q < 0.985 ? l / 2 : 0; }
const rows = [];
for (const name of names) {
  const [lat, lon] = PL[name];
  for (const k in T) T[k] = 0; for (const k in cnt) cnt[k] = 0;
  const B = await bench({ lat, lon }), { pl, W, X, Z } = B, R = 330, H = triIndex(pl, X, Z, R + 40), ready = (x, z) => !!W.cellAt(x, z);
  const O = { place: name, cv: {}, through: 0, closed: 0, km: 0, railThrough: 0, hang: 0, open: 0, slant: 0, nSlant: 0, drawnNotBlocking: 0, blockingNotDrawn: 0, solidNotBlocking: 0, wallM: 0, lineBlocked: 0, lineM: 0, liner: 0, extra: 0 };
  for (const t of pl._shown) if (t.cv) for (const v of t.cv) O.cv[v] = (O.cv[v] || 0) + 1;
  // street centre lines
  const M = [], MR = [], seen = new Set();
  for (const c of W.cells.values()) for (const rd of c.roads) {
    if (rd.tunnel || rd.elev || ['path', 'service', 'motorway'].includes(rd.cls)) continue;
    const rail = rd.cls === 'rail' || rd.cls === 'transit', p = rd.pts;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i], az = p[i + 1], ex = p[i + 2] - ax, ez = p[i + 3] - az, l = Math.hypot(ex, ez), key = [ax, az, ex, ez].map((v) => v.toFixed(1)).join();
      if (l < 0.5 || seen.has(key) || Math.hypot(ax + ex / 2 - X, az + ez / 2 - Z) > R) continue; seen.add(key);
      const m = Math.max(1, Math.ceil(l / 4));
      for (let q = 0; q < m; q++) {
        const x0 = ax + ex * q / m, z0 = az + ez * q / m, x1 = ax + ex * (q + 1) / m, z1 = az + ez * (q + 1) / m; if (!ready(x0, z0) || !ready(x1, z1)) continue;
        const y0 = W.terrainY(x0, z0), y1 = W.terrainY(x1, z1);
        if (rail) { for (const up of [1.2, 3]) { const h = H.hits([x0, y0 + up, z0], [x1, y1 + up, z1]); if (h && !MR.some((r) => Math.hypot(r.x - h.at[0], r.z - h.at[2]) < 12)) MR.push({ x: +h.at[0].toFixed(1), z: +h.at[2].toFixed(1), up, b: h.t.key + '#' + h.i, cv: h.t.cv ? h.t.cv[h.i] : -1 }); } continue; }
        O.km += l / m / 1000; O.lineM += l / m; if (W.isBlocked((x0 + x1) / 2, (z0 + z1) / 2, 0.35, false)) O.lineBlocked += l / m;
        const h = H.hits([x0, y0 + 1.2, z0], [x1, y1 + 1.2, z1]); if (!h) continue;
        const blocked = W.isBlocked(h.at[0], h.at[2], 0.35, true, W.terrainY(h.at[0], h.at[2]));
        if (!M.some((r) => Math.hypot(r.x - h.at[0], r.z - h.at[2]) < 12)) M.push({ x: +h.at[0].toFixed(1), z: +h.at[2].toFixed(1), blocked, name: rd.name || rd.cls, b: h.i >= 0 ? h.t.key + '#' + h.i : 'liner', cv: h.i >= 0 && h.t.cv ? h.t.cv[h.i] : -1 });
      }
    }
  }
  O.through = M.filter((m) => !m.blocked).length; O.closed = M.filter((m) => m.blocked).length; O.railThrough = MR.length; O.km = +O.km.toFixed(2);
  const bad = [];
  for (const t of pl._shown) {
    if (t.liner) O.liner += t.liner.geometry.attributes.position.count / 3;
    if (!t.cv) continue;
    for (let k = 0; k < t.meshes.length; k++) { const g = t.meshes[k].geometry, n = (g.index ? g.index.count : g.attributes.position.count) / 3; O.extra += n; }
    O.extra -= t.meshes.reduce((s, m) => s + (m.userData.n0 || 0), 0);
    // slanted faces that were not there
    const S1 = new Float64Array(t.cv.length);
    t.meshes.forEach((mesh, k) => { const g = mesh.geometry, pos = g.attributes.position.array, ix = g.index ? g.index.array : null, bid = t.bids[k], n = ix ? ix.length : bid.length; for (let f = 0; f + 2 < n; f += 3) { const a = ix ? ix[f] : f; if (!(t.cv[bid[a]] >= 3)) continue; S1[bid[a]] += slope(pos, a, ix ? ix[f + 1] : f + 1, ix ? ix[f + 2] : f + 2); } });
    for (let i = 0; i < t.cv.length; i++) if (t.cv[i] >= 3 && S1[i] - t._slope0[i] > 5) { O.slant += S1[i] - t._slope0[i]; O.nSlant++; if (dump) bad.push(['slant', t.key + '#' + i, (S1[i] - t._slope0[i]).toFixed(0)]); }
    // opened cells with something in them
    if (t.open) { const h = t.hm; for (let q = 0; q < t.open.length; q += 1) if (t.open[q]) { const c = q % h.nx, x = h.x0 + (c + 0.5) * h.res, z = h.z0 + ((q - c) / h.nx + 0.5) * h.res; if (Math.hypot(x - X, z - Z) > R || !ready(x, z)) continue; const y = W.terrainY(x, z); O.open += h.res * h.res; const u = H.hits([x, y + 0.3, z], [x, y + 2.2, z]); if (u) { O.hang += h.res * h.res; if (dump) bad.push(['hang', x.toFixed(1), z.toFixed(1), u.i >= 0 ? u.t.key + '#' + u.i : 'liner', 'cv', u.i >= 0 && u.t.cv ? u.t.cv[u.i] : '']); } } }
    // the wall lines
    for (let i = 0; i < t.cv.length; i++) { const o = i * 12, B = t.bld; if (B[o + 4] - (t.dip ? t.dip[i] : 0) < 2.2 || t.cv[i] === 2) continue;
      for (let k = B[o + 8], e = k + B[o + 9]; k < e; k++) { const ax = t.segs[k * 4] + t.ox, az = t.segs[k * 4 + 1] + t.oz, dx = t.segs[k * 4 + 2] + t.ox - ax, dz = t.segs[k * 4 + 3] + t.oz - az, l = Math.hypot(dx, dz), nx = dz / l, nz = -dx / l, m = Math.max(1, Math.round(l));
        for (let q = 0; q < m; q++) { const x = ax + dx * (q + 0.5) / m, z = az + dz * (q + 0.5) / m; if (Math.hypot(x - X, z - Z) > R || !ready(x, z)) continue; O.wallM += l / m; const y = W.terrainY(x, z) + 1.2, blk = W._wallPush ? !!(W._walls.size && !(W._open && W._open(x, z)) && W._wallPush(x, z, 0.05, true)) : false;
          const near = t.open ? pl.openAt(x + 0.8, z) || pl.openAt(x - 0.8, z) || pl.openAt(x, z + 0.8) || pl.openAt(x, z - 0.8) || pl.openAt(x, z) : false; if (!near && blk) continue;
          const dr = !!H.hits([x + nx * 0.25, y, z + nz * 0.25], [x - nx * 0.25, y, z - nz * 0.25]);
          if (dr && !blk) { O.drawnNotBlocking += l / m; if (dump) bad.push(['drawnNotBlocking', x.toFixed(1), z.toFixed(1), t.key + '#' + i, 'cv', t.cv[i]]); }
          if (!dr && blk) { O.blockingNotDrawn += l / m; if (dump) bad.push(['blockingNotDrawn', x.toFixed(1), z.toFixed(1), t.key + '#' + i, 'cv', t.cv[i]]); }
          if (!blk && pl.footAt(x - nx * 0.8, z - nz * 0.8)) O.solidNotBlocking += l / m; } } }
  }
  O.ms = {}; for (const k in cnt) if (cnt[k]) O.ms[k] = cnt[k] + '/' + T[k].toFixed(0) + '/' + T[k + 'Max'].toFixed(1);
  O.net = B.net.miss; O.settle = B.ms; O.frames = B.frames;
  for (const k of ['hang', 'open', 'slant', 'drawnNotBlocking', 'blockingNotDrawn', 'solidNotBlocking', 'wallM', 'lineBlocked', 'lineM', 'liner', 'extra']) O[k] = Math.round(O[k]);
  console.log(JSON.stringify(O));
  if (dump) { for (const m of M) console.log('   line', JSON.stringify(m)); for (const m of MR) console.log('   rail', JSON.stringify(m)); const K = {}; for (const b of bad) { const k = b[0] + ' ' + b.filter((v) => String(v).includes('#')).join(); K[k] = K[k] || { n: 0, at: b.slice(1).join(' ') }; K[k].n++; } for (const [k, v] of Object.entries(K).sort((a, b) => b[1].n - a[1].n).slice(0, 30)) console.log('   ', k, v.n, v.at); }
  rows.push(O);
}
fs.writeFileSync('../out/meas_' + (process.env.TAG || 'x') + '_' + names[0] + '.json', JSON.stringify(rows, null, 1));
process.exit(0);
