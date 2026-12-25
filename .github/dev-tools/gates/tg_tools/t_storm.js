// log of every cell (re)build while the elevation host fails and recovers. usage: node t_storm.js <place> <mode> <recoverAfterMs>
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js');
(async () => {
  const [place, mode = '500', rec = '6000'] = process.argv.slice(2), [lat, lon] = P[place];
  const H = await G.start({ mobile: true });
  H.fail(/cyberjapandata\.gsi\.go\.jp/, mode);
  const t0 = Date.now();
  try {
    await H.boot(`autostart=1&nosave=1&q=mid&plateau=0&lat=${lat}&lon=${lon}`, 120000);
    await H.page.evaluate(() => {
      const w = window.__tw.world, L = window.__log = [], T0 = performance.now();
      const fin = w._finishBuild.bind(w);
      w._finishBuild = (b) => { const old = w.cells.get(b.cell.key); const why = old ? (old.overRedo ? 'over' : 'dem') : 'new'; fin(b); L.push([Math.round(performance.now() - T0), b.cell.gx % 100 + ',' + b.cell.gy % 100, why, old ? old.terrainQuality : -1, b.cell.terrainQuality, Math.round(b.cell.demScore * 100) / 100, Math.round(b.cell.lat.ymin) + '..' + Math.round(b.cell.lat.ymax)]); };
      const t = window.__tw.terrain; t.on('update', (e) => L.push([Math.round(performance.now() - T0), 'TILE', e.base ? 'base' : e.tx + ',' + e.ty + ' z' + e.z, e.previous, e.quality]));
    });
    console.log('walkable at', ((Date.now() - t0) / 1000).toFixed(1));
    await H.page.waitForTimeout(+rec);
    H.clearFails('answer'); console.log('host back at', ((Date.now() - t0) / 1000).toFixed(1));
    for (let k = 0; k < 30; k++) {
      await H.page.waitForTimeout(4000);
      const s = await H.page.evaluate(() => { const w = window.__tw.world; let low = 0; for (const c of w.cells.values()) if (c.terrainQuality < 3) low++; return { low, busy: !!w._builder || w._redo.size > 0 }; });
      if (!s.low && !s.busy && k > 2) break;
    }
    const r = await H.page.evaluate(() => ({ log: window.__log, rebuilds: window.__tw.world.terrainStats.rebuilds, cells: window.__tw.world.cells.size }));
    console.log('rebuilds', r.rebuilds, 'cells', r.cells, 'errors', H.errs().length);
    for (const l of r.log) console.log(' ', JSON.stringify(l));
  } catch (e) { console.log(place, 'FAILED', e.message, H.errs().slice(0, 3).join('\n')); }
  await H.close();
})();
