// eight fast travels in a row: does each arrival stand on final terrain, and does memory stay level?
// usage: node t_travel.js [--mobile] [--q mid] [--demdown N]   (--demdown N: the elevation host is down during travel N)
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js');
const a = process.argv.slice(2);
const opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
const ROUTE = ['shibuya', 'okutamaeki', 'tamacenter', 'ochanomizu', 'takaosanguchi', 'kagurazaka', 'setagaya', 'tokyo'];
(async () => {
  const H = await G.start({ mobile: a.includes('--mobile') });
  const down = +opt('demdown', -1);
  try {
    const [lat, lon] = P.tokyo;
    await H.boot(`autostart=1&nosave=1&q=${opt('q', 'mid')}&plateau=0&lat=${lat}&lon=${lon}`, 240000); await H.settle(180000, 4);
    const snap = async (label) => { const hp = await H.heap(); const s = await H.page.evaluate(() => { const G = window.__tw, w = G.world, t = G.terrain.stats(), i = G.renderer.info.memory, p = G.player.pos; let lowq = 0; for (const c of w.cells.values()) if (c.terrainQuality < 3) lowq++;
        return { y: +G.player.groundY.toFixed(2), q: w.surfaceQuality(p.x, p.z), cells: w.cells.size, cellsNotFinal: lowq, geos: i.geometries, tex: i.textures, demTiles: t.tiles, demMB: +(t.memoryBytes !== undefined ? t.memoryBytes / 1048576 : 0).toFixed(1), redo: w._redo.size, rebuilds: w.terrainStats.rebuilds, fallback: w.terrainStats.fallbackBuilds, nCache: w._nCache.size, failed: !!w.status.failed }; });
      console.log(label.padEnd(16), JSON.stringify(Object.assign({ heapMB: hp.heapMB }, s))); return hp.heapMB; };
    const h0 = await snap('start tokyo');
    let k = 0;
    const laps = +opt('laps', 1); let route = []; for (let l = 0; l < laps; l++) route.push(...ROUTE); if (opt('stops', '')) route = route.slice(0, +opt('stops'));
    for (const place of route) {
      k++;
      if (k === down) H.fail(/cyberjapandata\.gsi\.go\.jp/, 'abort');
      const [la, lo] = P[place];
      const r = await H.page.evaluate(async ([la, lo]) => { const G = window.__tw, geo = await import('./js/geo.js?' + (globalThis.VQ || 'v=4')), p = geo.lonLatToWorld(lo, la), t0 = performance.now();
        const ok = await G.ui.travelToPoint({ x: p.x, z: p.z }); const w = G.world, q = G.player.pos; let lowq = 0, n = 0; const R = G.config.q.viewRadius;
        for (const c of w.cells.values()) { const dx = Math.max(c.x0 - q.x, 0, q.x - c.x1), dz = Math.max(c.z0 - q.z, 0, q.z - c.z1); if (Math.hypot(dx, dz) <= R) { n++; if (c.terrainQuality < 3) lowq++; } }
        return { ok, ms: Math.round(performance.now() - t0), atArrival: { y: +G.player.groundY.toFixed(2), terrainY: +w.terrainY(q.x, q.z).toFixed(2), q: w.surfaceQuality(q.x, q.z), cellsInView: n, notFinal: lowq } }; }, [la, lo]);
      console.log('  travel', k, place, JSON.stringify(r));
      if (k === down) { await H.page.waitForTimeout(3000); H.clearFails(); for (let j = 0; j < 40; j++) { await H.page.waitForTimeout(3000); if (await H.page.evaluate(() => { const w = window.__tw.world; let low = 0; for (const c of w.cells.values()) if (c.terrainQuality < 3) low++; return !low && !w._builder && !w._redo.size; })) break; } }
      await H.settle(180000, 4);
      await snap('after ' + place);
    }
    const net = H.netMB().hosts['cyberjapandata.gsi.go.jp'];
    console.log('GSI total', JSON.stringify(net), 'errors', H.errs().length, H.errs().slice(0, 3).join(' | '), 'warns', H.log.warns.length, H.log.warns.slice(0, 2).join(' | '));
  } catch (e) { console.log('FAILED', e.message, H.errs().slice(0, 4).join('\n')); }
  await H.close();
})();
