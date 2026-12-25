// elevation bytes per km: move the player 1 km in a straight line (20 m/s, position set directly) and count the wire
// bytes from the elevation host. usage: node t_demkm.js place,place… [q]
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js');
(async () => {
  const q = process.argv[3] || 'mid';
  for (const place of process.argv[2].split(',')) for (const [dn, dx, dz] of [['east', 1, 0], ['north', 0, -1], ['south-west', -0.7071, 0.7071]]) {
    const [lat, lon] = P[place]; const H = await G.start({ mobile: true });
    try {
      await H.boot(`autostart=1&nosave=1&q=${q}&plateau=0&lat=${lat}&lon=${lon}`, 240000); await H.settle(180000, 4);
      const gsi = () => { const h = H.netMB().hosts['cyberjapandata.gsi.go.jp']; return h ? { kb: Math.round(h.wireMB * 1024), n: h.n } : { kb: 0, n: 0 }; };
      const a = gsi();
      await H.page.evaluate(async ([dx, dz]) => { const G = window.__tw, p = G.player; const x0 = p.pos.x, z0 = p.pos.z;
        for (let s = 0; s <= 1000; s += 2) { p.pos.x = x0 + dx * s; p.pos.z = z0 + dz * s; await new Promise((r) => setTimeout(r, 100)); } }, [dx, dz]);
      await H.settle(120000, 4);
      const b = gsi(), st = await H.page.evaluate(() => { const w = window.__tw.world; let low = 0; for (const c of w.cells.values()) if (c.terrainQuality < 3) low++; return { cells: w.cells.size, notFinal: low, rebuilds: w.terrainStats.rebuilds, fallback: w.terrainStats.fallbackBuilds }; });
      console.log(place.padEnd(10), dn.padEnd(10), 'start', a.kb, 'KB /', a.n, 'req; +1 km:', b.kb - a.kb, 'KB /', b.n - a.n, 'req', JSON.stringify(st), 'errors', H.errs().length);
    } catch (e) { console.log(place, dn, 'FAILED', e.message, H.errs().slice(0, 3).join('\n')); }
    await H.close();
  }
})();
