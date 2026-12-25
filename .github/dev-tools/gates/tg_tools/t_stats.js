const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js');
(async () => {
  for (const place of ['shibuya', 'okutama']) {
    const [lat, lon] = P[place]; const H = await G.start({ mobile: true });
    try {
      await H.boot(`autostart=1&nosave=1&q=mid&plateau=0&lat=${lat}&lon=${lon}`, 240000); await H.settle(180000, 4);
      const r = await H.page.evaluate(() => { const G = window.__tw, s = G.terrain.stats(), w = G.world; return { stats: s, ts: w.terrainStats, cells: w.cells.size }; });
      console.log(place, JSON.stringify(r).slice(0, 900));
    } catch (e) { console.log(place, 'FAILED', e.message); }
    await H.close();
  }
})();
