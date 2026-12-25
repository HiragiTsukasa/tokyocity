// why.mjs name:lat,lon …: every station of cross.mjs that is tilted > 10 %, with what lies around it
import { makeWorld, geo, ROOT } from './wn.mjs';
const { Streets } = await import(ROOT + '/js/streets.js?' + (globalThis.VQ || 'v=4'));
const K = 8, SUM = {};
for (const a of process.argv.slice(2)) {
  const [nm, ll] = a.split(':'), [lat, lon] = ll.split(',').map(Number), M = await makeWorld(), W = M.W, tl = await M.at(lat, lon, 1), cells = [], SS = new Map();
  let S = null; const d0 = Streets.prototype.divide; Streets.prototype.divide = function (m) { S = this; return d0.call(this, m); };
  for (let cy = 0; cy < K; cy++) for (let cx = 0; cx < K; cx++) { S = null; const c = M.cell(tl.tx * K + cx, tl.ty * K + cy); cells.push(c); W.cells.set(c.gx * 1048576 + c.gy, c); SS.set(c, S); }
  Streets.prototype.divide = d0;
  const L = {};
  for (const c of cells) for (const r of c.roads) {
    if (r.tunnel || r.elev || r.di >= 0 || !['trunk', 'primary', 'secondary', 'tertiary'].includes(r.cls)) continue;
    const q = r.pts, e = r.width / 2 - 0.4, w = 2 * e;
    for (let i = 0; i + 3 < q.length; i += 2) {
      const ex = q[i + 2] - q[i], ez = q[i + 3] - q[i + 1], l = Math.hypot(ex, ez), k1 = Math.max(1, Math.round(l / 4)); if (l < 0.5) continue;
      for (let k = 0; k < k1; k++) {
        const x = q[i] + ex * k / k1, z = q[i + 1] + ez * k / k1, nx = ez / l, nz = -ex / l, x0 = x + nx * e, z0 = z + nz * e, x1 = x - nx * e, z1 = z - nz * e, cc = W._cellAt(x, z);
        if (!cc || !cells.includes(cc) || !W._cellAt(x0, z0) || !W._cellAt(x1, z1) || W._wetAt(x0, z0) || W._wetAt(x1, z1) || W._wetAt(x, z)) continue;
        const s = Math.abs(W.terrainY(x0, z0) - W.terrainY(x1, z1)) / w; if (!(s > 0.1)) continue;
        // which ways claim the two edges, and at what level
        const st = SS.get(cc); let why = 'other', info = '';
        const lv = (V, x, z) => { let bd = 1e9, bs = 0, br = 0; for (let g = 0; g + 1 < V.n; g++) { const ax = V.p[g * 2], az = V.p[g * 2 + 1], gx = V.p[g * 2 + 2] - ax, gz = V.p[g * 2 + 3] - az, l2 = gx * gx + gz * gz || 1, t = Math.max(0, Math.min(1, ((x - ax) * gx + (z - az) * gz) / l2)), d = Math.hypot(ax + gx * t - x, az + gz * t - z), cr = (x - ax) * gz - (z - az) * gx; if (d < bd) { bd = d; bs = V.cum[g] + t * Math.sqrt(l2); br = cr > 0 ? V.l : V.r; } } return [bd - br, st.level(V, bs), bs]; };
        let me = null, md = 0.5; for (const V of st.list) { if (V.rd.cls !== r.cls || Math.abs(V.rd.width - r.width) > 0.05 || V.rd.layer !== r.layer) continue; let bd = 1e9; for (let g = 0; g + 1 < V.n; g++) { const ax = V.p[g * 2], az = V.p[g * 2 + 1], gx = V.p[g * 2 + 2] - ax, gz = V.p[g * 2 + 3] - az, l2 = gx * gx + gz * gz || 1, t = Math.max(0, Math.min(1, ((x - ax) * gx + (z - az) * gz) / l2)), d = Math.hypot(ax + gx * t - x, az + gz * t - z); if (Math.abs(gx * ex + gz * ez) / Math.sqrt(l2) / l < 0.8) continue; bd = Math.min(bd, d); } if (bd < md) { md = bd; me = V; } }
        const y = me ? lv(me, x, z)[1] : NaN, near = [];
        for (const V of st.list) { if (V === me) continue; for (const [px, pz] of [[x0, z0], [x1, z1]]) { const [d, h, s2] = lv(V, px, pz); if (d < 2.1) near.push([Math.abs(h - y), d, V, h, s2]); } }
        near.sort((p, q) => q[0] - p[0]);
        if (!me) why = 'way not found';
        else if (near.length && near[0][0] > 0.6) { const V = near[0][2]; why = (near[0][1] <= 0 ? 'overlap' : 'rim') + ' with ' + (V.cap && Math.min(near[0][4], V.len - near[0][4]) < 14 ? 'bridge end' : V.low ? 'low' : st._dive(V, near[0][4]) < 200 ? 'ramp' : 'street'); info = V.rd.cls + ' w' + V.rd.width.toFixed(1) + ' at ' + near[0][3].toFixed(1) + ' against ' + y.toFixed(1); }
        else { const grade = Math.abs(W.terrainY(x + ex / l * 4, z + ez / l * 4) - W.terrainY(x - ex / l * 4, z - ez / l * 4)) / 8, at = lv(me, x, z)[2], B = near.length; let own = 0; for (const [px, pz] of [[x0, z0], [x1, z1]]) own = Math.max(own, Math.abs(lv(me, px, pz)[1] - y)); if (own > 0.4) { why = 'own bend'; info = 'level ' + own.toFixed(2) + ' off at the edge'; } else if (me.cap && Math.min(at, me.len - at) < 14) why = 'own bridge end'; else if (grade > 0.1) { why = 'steep street'; info = (grade * 100).toFixed(0) + ' %'; } info += ' level ' + y.toFixed(1) + ' edges ' + W.terrainY(x0, z0).toFixed(1) + ' ' + W.terrainY(x1, z1).toFixed(1); }
        const g = L[why] || (L[why] = []); g.push([s, x, z, r.cls + ' w' + r.width.toFixed(1) + ' sw' + r.sidewalk + ' L' + r.layer + ' ' + (r.name || ''), info]);
      }
    }
  }
  console.log('== ' + nm);
  for (const k of Object.keys(L).sort((p, q) => L[q].length - L[p].length)) {
    SUM[k] = (SUM[k] || 0) + L[k].length * 4; L[k].sort((p, q) => q[0] - p[0]); const cl = []; for (const h of L[k]) { const g = cl.find((v) => Math.hypot(v[1] - h[1], v[2] - h[2]) < 60); if (g) g.n++; else { h.n = 1; cl.push(h); } }
    console.log('  ' + k + ': ' + L[k].length * 4 + ' m'); for (const g of cl.sort((p, q) => q.n - p.n).slice(0, 5)) { const p = geo.worldToLonLat(g[1], g[2]); console.log('     ' + g.n * 4 + ' m up to ' + (g[0] * 100).toFixed(0) + ' % ' + p.lat.toFixed(5) + ',' + p.lon.toFixed(5) + ' (' + g[1].toFixed(0) + ',' + g[2].toFixed(0) + ') ' + g[3] + ' | ' + g[4]); }
  }
}
console.log(JSON.stringify(SUM)); process.exit(0);
