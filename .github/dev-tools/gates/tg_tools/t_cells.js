// which cells are loaded after boot, and do all cells with buildings have their building mesh? usage: node t_cells.js place [runs]
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js');
(async () => {
  const place = process.argv[2], runs = +(process.argv[3] || 2);
  for (let k = 0; k < runs; k++) {
    const [lat, lon] = P[place]; const H = await G.start({ mobile: true });
    try {
      await H.boot(`autostart=1&nosave=1&q=mid&plateau=0&lat=${lat}&lon=${lon}`, 240000); await H.settle(180000, 4);
      for (let i = 0; i < 20; i++) { await H.page.waitForTimeout(1500); if (await H.page.evaluate(() => { const w = window.__tw.world; return !w._builder && !w._redo.size; })) break; }
      const r = await H.page.evaluate(() => {
        const G = window.__tw, w = G.world, p = G.player.pos; const cells = [];
        let bl = 0, noMesh = 0, counted = 0;
        for (const c of w.cells.values()) {
          const n = c.buildings.length, vis = c.buildings.filter((b) => !(b._i0 === undefined || b._i1 <= b._i0 || b.hidden || b.minH > 0.5)).length;
          bl += n; if (n && !c.bldMesh) noMesh++; if (c.bldMesh) counted += vis;
          cells.push(c.key + ':' + n + '/' + vis + (c.bldMesh ? '' : '!') + '@' + Math.round(Math.hypot((c.x0 + c.x1) / 2 - p.x, (c.z0 + c.z1) / 2 - p.z)));
        }
        return { player: [+p.x.toFixed(1), +p.z.toFixed(1)], cells: w.cells.size, buildings: bl, counted, cellsWithBuildingsButNoMesh: noMesh, list: cells.sort().join(' ') };
      });
      console.log(place, JSON.stringify(r), 'errors', H.errs().length);
    } catch (e) { console.log(place, 'FAILED', e.message); }
    await H.close();
  }
})();
