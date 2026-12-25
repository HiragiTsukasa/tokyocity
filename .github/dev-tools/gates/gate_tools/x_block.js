// what blocks a street: node x_block.js lat lon [q]   → buildings that cover the centre line of streets near the point
const fs = require('fs'), path = require('path');
const { start, GATE } = require('./g.js');
(async () => {
  const H = await start({ viewport: { width: 960, height: 540 }, init: fs.readFileSync(path.join(__dirname, 'page_helpers.js'), 'utf8') });
  const pg = H.page, lat = process.argv[2], lon = process.argv[3], q = process.argv[4] || 'mid', name = process.argv[5] || 'block';
  await H.boot(`autostart=1&nosave=1&q=${q}&lat=${lat}&lon=${lon}&lite=0`); await H.settle(240000, 6);
  const info = await pg.evaluate(async ([lon, lat]) => { const G = window.__tw, w = G.world, geo = await window.__gate.geo(), c0 = geo.lonLatToWorld(lon, lat), out = { at: [c0.x, c0.z], hits: [] };
    const inB = (b, x, z) => { if (x < b._x0 || x > b._x1 || z < b._z0 || z > b._z1) return false; let ins = false; for (const r of [b.ring, ...b.holes]) { const n = r.length >> 1; for (let i = 0, j = n - 1; i < n; j = i++) { const ax = r[j * 2], az = r[j * 2 + 1], bx = r[i * 2], bz = r[i * 2 + 1]; if ((bz > z) !== (az > z) && x < (ax - bx) * (z - bz) / (az - bz) + bx) ins = !ins; } } return ins; };
    const seen = new Map();
    for (const c of w.cells.values()) for (const r of c.roads) {
      if (r.tunnel || r.elev || r.bridge || !['minor', 'tertiary', 'secondary', 'primary', 'trunk'].includes(r.cls)) continue;
      const p = r.pts;
      for (let i = 0; i + 3 < p.length; i += 2) { const L = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]); for (let t = 0; t <= L; t += 1) { const x = p[i] + (p[i + 2] - p[i]) * t / (L || 1), z = p[i + 1] + (p[i + 3] - p[i + 1]) * t / (L || 1); if (Math.hypot(x - c0.x, z - c0.z) > 160) continue;
        for (const c2 of w.cells.values()) for (const b of c2.buildings) { if (b.pass || b.minH >= 2.4 || !inB(b, x, z)) continue; const k = Math.round(b.cx) + ',' + Math.round(b.cz) + ',' + Math.round(b.area); let e = seen.get(k); if (!e) { const ll = geo.worldToLonLat(b.cx, b.cz); seen.set(k, e = { lon: +ll.lon.toFixed(5), lat: +ll.lat.toFixed(5), area: Math.round(b.area), h: +b.h.toFixed(1), minH: b.minH, hidden: !!b.hidden, pass: !!b.pass, kind: b.kind, name: b.name, w: +(b._x1 - b._x0).toFixed(0), d: +(b._z1 - b._z0).toFixed(0), n: b.ring.length >> 1, keys: Object.keys(b).join(','), roads: {}, m: 0 }); } e.m++; e.roads[(r.name || '?') + ' ' + r.cls + ' w' + r.width.toFixed(1) + (r.layer ? ' layer' + r.layer : '') + (r.sub ? ' ' + r.sub : '')] = 1; } } }
    }
    out.hits = [...seen.values()].sort((a, b) => b.m - a.m).slice(0, 12).map((e) => Object.assign(e, { roads: Object.keys(e.roads) }));
    const r0 = [...w.cells.values()][0].roads[0]; out.roadKeys = Object.keys(r0).join(',');
    return out; }, [+lon, +lat]);
  console.log(JSON.stringify(info, null, 1));
  // look at it from above the street
  await pg.evaluate(([x, z]) => { const G = window.__tw; G.player.teleport(x, z, 0); }, info.at);
  await pg.waitForTimeout(1500);
  for (const [i, yaw] of [0, Math.PI / 2, Math.PI, -Math.PI / 2].entries()) { await pg.evaluate((yaw) => { const G = window.__tw; G.followCam.yaw = yaw; G.followCam.pitch = 0.5; G.followCam.dist = 13; G.followCam.snap(); }, yaw); await pg.waitForTimeout(900); await H.shot(path.join(GATE, 'shots', `${name}_${i}.png`)); }
  await H.close();
})();
