// save restore: a stored position in the hills is restored on the surface. usage: node t_save.js
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js');
(async () => {
  for (const place of ['takaosanguchi', 'okutamaeki', 'dogenzaka']) {
    const [lat, lon] = P[place]; const H = await G.start({ mobile: true });
    try {
      await H.page.addInitScript(([lat, lon]) => { try { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('tokyo-walk-v1', JSON.stringify({ v: 1, stations: [], landmarks: [], pos: { lon, lat, heading: 1.2, label: '' }, quality: 'mid', plateau: false, plateauLite: false })); } } catch (e) { } }, [lat, lon]);
      const t0 = Date.now();
      await H.boot('autostart=1', 240000);
      const first = await H.page.evaluate(() => { const G = window.__tw, w = G.world, p = G.player; return { y: +p.groundY.toFixed(2), terrainY: +w.terrainY(p.pos.x, p.pos.z).toFixed(2), q: w.surfaceQuality(p.pos.x, p.pos.z), ready: w.isReadyAt(p.pos.x, p.pos.z) }; });
      const ms = Date.now() - t0;
      await H.settle(180000, 4);
      const r = await H.page.evaluate(() => { const G = window.__tw, w = G.world, p = G.player; return import('./js/geo.js?' + (globalThis.VQ || 'v=4')).then((geo) => { const ll = geo.worldToLonLat(p.pos.x, p.pos.z); const cs = [...w.cells.values()]; return { lat: +ll.lat.toFixed(5), lon: +ll.lon.toFixed(5), y: +p.groundY.toFixed(2), terrainY: +w.terrainY(p.pos.x, p.pos.z).toFixed(2), q: w.surfaceQuality(p.pos.x, p.pos.z), cells: cs.length, notFinal: cs.filter((c) => c.terrainQuality < 3).length, rebuilds: w.terrainStats.rebuilds, fallback: w.terrainStats.fallbackBuilds, saved: JSON.parse(localStorage.getItem('tokyo-walk-v1') || '{}').pos }; }); });
      console.log(place.padEnd(14), 'wanted', lat, lon, 'walkable after', ms, 'ms', JSON.stringify(first), '→', JSON.stringify(r), 'errors', H.errs().length);
    } catch (e) { console.log(place, 'FAILED', e.message, H.errs().slice(0, 3).join('\n')); }
    await H.close();
  }
})();
