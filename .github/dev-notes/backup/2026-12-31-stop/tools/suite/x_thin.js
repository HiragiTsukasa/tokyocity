// survey: generated buildings that are thin strips, and whether a street centre line crosses them
// node x_thin.js "name:lat,lon" ...
const fs = require('fs'), path = require('path');
const { start, GATE } = require('./g.js');
(async () => {
  const H = await start({ viewport: { width: 640, height: 360 }, init: fs.readFileSync(path.join(__dirname, 'page_helpers.js'), 'utf8') });
  const pg = H.page, all = {};
  for (const a of process.argv.slice(2)) {
    const [name, ll] = a.split(':'), [lat, lon] = ll.split(',');
    await H.boot(`autostart=1&nosave=1&q=high&lat=${lat}&lon=${lon}&plateau=0`); await H.settle(240000, 4);
    const r = await pg.evaluate(async () => { const G = window.__tw, w = G.world, geo = await window.__gate.geo(), out = { bld: 0, thin: [], crossedAny: 0 };
      const per = (r) => { let p = 0; const n = r.length >> 1; for (let i = 0, j = n - 1; i < n; j = i++) p += Math.hypot(r[i * 2] - r[j * 2], r[i * 2 + 1] - r[j * 2 + 1]); return p; };
      const X = (ax, az, bx, bz, cx, cz, dx, dz) => { const d1 = (bx - ax) * (cz - az) - (bz - az) * (cx - ax), d2 = (bx - ax) * (dz - az) - (bz - az) * (dx - ax), d3 = (dx - cx) * (az - cz) - (dz - cz) * (ax - cx), d4 = (dx - cx) * (bz - cz) - (dz - cz) * (bx - cx); return (d1 > 0) !== (d2 > 0) && (d3 > 0) !== (d4 > 0); };
      const roads = []; for (const c of w.cells.values()) for (const r of c.roads) { if (r.tunnel || r.elev || r.bridge || r.layer > 0) continue; if (!['minor', 'tertiary', 'secondary', 'primary', 'trunk', 'service'].includes(r.cls)) continue; roads.push(r); }
      for (const c of w.cells.values()) for (const b of c.buildings) { out.bld++;
        if (b.minH >= 2.4) continue;
        let P = per(b.ring); for (const h of b.holes) P += per(h);
        const mw = 2 * b.area / P;
        // roads crossing the outline
        const hit = {}; let crosses = 0;
        for (const r of roads) { const p = r.pts; let n = 0; for (let i = 0; i + 3 < p.length; i += 2) { if (Math.max(p[i], p[i + 2]) < b._x0 || Math.min(p[i], p[i + 2]) > b._x1 || Math.max(p[i + 1], p[i + 3]) < b._z0 || Math.min(p[i + 1], p[i + 3]) > b._z1) continue; for (const rg of [b.ring, ...b.holes]) { const m = rg.length >> 1; for (let k = 0, j = m - 1; k < m; j = k++) if (X(p[i], p[i + 1], p[i + 2], p[i + 3], rg[j * 2], rg[j * 2 + 1], rg[k * 2], rg[k * 2 + 1])) n++; } } if (n) { crosses += n; hit[(r.name || '?') + ' ' + r.cls + (r.sub ? '/' + r.sub : '') + ' w' + r.width.toFixed(1)] = n; } }
        if (crosses) out.crossedAny++;
        if (mw < 2.0 || (crosses && mw < 3)) { const ll = geo.worldToLonLat(b.cx, b.cz); out.thin.push({ lon: +ll.lon.toFixed(5), lat: +ll.lat.toFixed(5), area: Math.round(b.area), n: b.ring.length >> 1, holes: b.holes.length, mw: +mw.toFixed(2), h: +b.h.toFixed(1), est: b.estimated, bb: Math.round(b._x1 - b._x0) + 'x' + Math.round(b._z1 - b._z0), crosses, hit }); } }
      return out; });
    all[name] = r;
    const thinX = r.thin.filter((t) => t.crosses);
    console.log(`== ${name}: buildings ${r.bld}, any street centre line crossing the outline ${r.crossedAny}, thin (<2 m) ${r.thin.filter((t) => t.mw < 2).length}, thin and crossed ${thinX.filter((t) => t.mw < 2).length}`);
    for (const t of thinX) console.log('   ' + JSON.stringify(t));
  }
  fs.writeFileSync(path.join(GATE, 'out', 'thin.json'), JSON.stringify(all, null, 1));
  await H.close();
})();
