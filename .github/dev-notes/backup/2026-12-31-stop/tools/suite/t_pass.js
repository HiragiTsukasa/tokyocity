// Street passability: a bot follows the centreline of every street around a place with the game's own collision.
// A street on which it stalls gets a second opinion (flood fill for a body of radius 0.35 m inside a corridor of
// 3 / 6 / 12 m around the centreline). usage: node t_pass.js <name> <lat> <lon> [q]
const fs = require('fs'), path = require('path');
const { start, checker, GATE } = require('./g.js');
const name = process.argv[2], lat = process.argv[3], lon = process.argv[4], q = process.argv[5] || 'mid';
const BOT = async () => {
  const G = window.__tw, w = G.world, geo = await window.__gate.geo();
  const res = { streets: 0, km: 0, stalled: 0, blocked: 0, list: [] };
  const through = (p, Hc) => {
    const n = p.length >> 1, S = 0.25; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9;
    for (let i = 0; i < n; i++) { x0 = Math.min(x0, p[i * 2]); x1 = Math.max(x1, p[i * 2]); z0 = Math.min(z0, p[i * 2 + 1]); z1 = Math.max(z1, p[i * 2 + 1]); }
    x0 -= Hc + 1; z0 -= Hc + 1; x1 += Hc + 1; z1 += Hc + 1;
    const nx = Math.ceil((x1 - x0) / S), nz = Math.ceil((z1 - z0) / S); if (nx * nz > 4e6) return null;
    const near = (x, z) => { let b = 1e9; for (let i = 0; i + 1 < n; i++) { const ax = p[i * 2], az = p[i * 2 + 1], dx = p[i * 2 + 2] - ax, dz = p[i * 2 + 3] - az, L = dx * dx + dz * dz || 1; let t = ((x - ax) * dx + (z - az) * dz) / L; t = t < 0 ? 0 : t > 1 ? 1 : t; const d = Math.hypot(x - ax - dx * t, z - az - dz * t); if (d < b) b = d; } return b; };
    const st = new Int8Array(nx * nz);
    const ok = (i, j) => { const k = j * nx + i; if (st[k]) return st[k] > 0; const x = x0 + (i + 0.5) * S, z = z0 + (j + 0.5) * S; const v = near(x, z) <= Hc && !w.isBlocked(x, z, 0.35); st[k] = v ? 1 : -1; return v; };
    const qd = [], seen = new Uint8Array(nx * nz), sx = p[0], sz = p[1], ex = p[n * 2 - 2], ez = p[n * 2 - 1];
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const x = x0 + (i + 0.5) * S, z = z0 + (j + 0.5) * S; if (Math.hypot(x - sx, z - sz) <= 1.5 && ok(i, j)) { seen[j * nx + i] = 1; qd.push(i, j); } }
    for (let h = 0; h < qd.length; h += 2) { const i = qd[h], j = qd[h + 1], x = x0 + (i + 0.5) * S, z = z0 + (j + 0.5) * S; if (Math.hypot(x - ex, z - ez) <= 1.5) return true;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= nx || b >= nz || seen[b * nx + a]) continue; if (ok(a, b)) { seen[b * nx + a] = 1; qd.push(a, b); } } }
    return false;
  };
  for (const c of w.cells.values()) for (const r of c.roads) {
    if (r.tunnel || r.elev || r.bridge || !['minor', 'tertiary', 'secondary', 'primary', 'trunk'].includes(r.cls)) continue;
    const p = r.pts, n = p.length >> 1; if (r.len < 6) continue;
    res.streets++; res.km += r.len / 1000;
    let x = p[0], z = p[1]; const s0 = w.collide(x, z, 0.35); x = s0.x; z = s0.z; let ok = true;
    for (let i = 1; i < n && ok; i++) { const tx = p[i * 2], tz = p[i * 2 + 1]; let stall = 0, best = Math.hypot(tx - x, tz - z), guard = 0;
      while (best > 0.9 && guard++ < 4000) { const d = Math.hypot(tx - x, tz - z); const qq = w.collide(x + (tx - x) / d * 0.3, z + (tz - z) / d * 0.3, 0.35); x = qq.x; z = qq.z; const nd = Math.hypot(tx - x, tz - z); if (nd < best - 0.02) { best = nd; stall = 0; } else if (++stall > 60) { ok = false; break; } } }
    if (!ok) {
      res.stalled++;
      const t3 = through(p, 3), t6 = t3 ? true : through(p, 6), t12 = t6 ? true : through(p, 12);
      if (!t12) res.blocked++;
      if (res.list.length < 60) { const ll = geo.worldToLonLat(x, z); const gen = window.__gate.inGen(x + 0.01, z + 0.01) > 0, pl = G.plateau; res.list.push({ lon: +ll.lon.toFixed(5), lat: +ll.lat.toFixed(5), cls: r.cls, len: Math.round(r.len), w: +r.width.toFixed(1), name: r.name || '', way: t3 ? 'within 3 m' : t6 ? 'within 6 m' : t12 ? 'within 12 m' : 'NO WAY within 12 m', real: !!(pl && pl.hasTileAt && pl.hasTileAt(x, z)) }); }
    }
  }
  res.km = +res.km.toFixed(2);
  return res;
};
(async () => {
  const H = await start({ init: fs.readFileSync(path.join(__dirname, 'page_helpers.js'), 'utf8') });
  const C = checker('passability-' + name);
  try {
    await H.boot(`autostart=1&nosave=1&q=${q}&lat=${lat}&lon=${lon}&lite=0`);
    const settled = await H.settle(300000, 8);
    const st = await H.stat();
    C.note('settled', { s: settled, place: st.ward + ' ' + st.town, cells: st.cells, bld: st.bld, pl: st.pl && { shown: st.pl.shown, failed: st.pl.failed } });
    const r = await H.page.evaluate(BOT);
    C.note('result', { streets: r.streets, km: r.km, stalled: r.stalled, noWayWithin12m: r.blocked });
    for (const e of r.list) C.note(e.way === 'NO WAY within 12 m' ? 'BLOCKED' : 'stalled', e);
    C.ok(settled != null && r.streets > 20, 'bot ran over the loaded streets', { streets: r.streets });
    fs.writeFileSync(path.join(GATE, 'out', 'pass_' + name + '.json'), JSON.stringify({ name, lat, lon, q, settled, stat: st, res: r, errors: H.log.errors }, null, 1));
  } catch (e) { C.ok(false, 'exception: ' + e.message.slice(0, 300)); }
  C.ok(H.log.errors.length === 0, 'no console / page errors', H.log.errors.slice(0, 5));
  C.done();
  await H.close();
})();
