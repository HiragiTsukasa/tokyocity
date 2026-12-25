// DEM host down / slow / recovering. usage: node t_dem.js <place> <mode: abort|500|hang> [recoverAfterMs]
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js');
const [place, mode, rec] = process.argv.slice(2);
const SNAP = `(() => { const G = window.__tw, w = G.world, t = G.terrain, q = {}; let cells = 0; for (const c of w.cells.values()) { cells++; q[c.terrainQuality] = (q[c.terrainQuality] || 0) + 1; }
  const s = t.stats(); const p = G.player;
  return { cells, q, ts: w.terrainStats, failed: !!w.status.failed, loading: w.status.loading, y: +p.groundY.toFixed(2), ty: +w.terrainY(p.pos.x, p.pos.z).toFixed(2), dem: { tiles: s.tiles, failed: s.failedTiles, degraded: s.degradedTiles, req: s.requests, kb: Math.round(s.bytes / 1024) }, online: t.online, ready: t.ready, geos: G.renderer.info.memory.geometries, banner: (document.querySelector('#net-banner, .net-banner, #toast') || {}).textContent || '' }; })()`;
(async () => {
  const [lat, lon] = P[place];
  const H = await G.start({ mobile: true });
  const rule = H.fail(/cyberjapandata\.gsi\.go\.jp/, mode);
  const t0 = Date.now(), T = () => ((Date.now() - t0) / 1000).toFixed(1) + 's';
  try {
    await H.boot(`autostart=1&nosave=1&q=mid&plateau=0&lat=${lat}&lon=${lon}`, 120000);
    console.log(place, mode, 'walkable after', T());
    await H.page.waitForTimeout(6000);
    console.log(' ', T(), 'while failing:', JSON.stringify(await H.page.evaluate(SNAP)), 'rule hits', rule.hits);
    await H.shot('/tmp/claude-0/s/543019230490/scratchpad/tg/out/dem_' + place + '_' + mode + '_fail.png');
    if (rec) {
      await H.page.waitForTimeout(+rec);
      H.clearFails('answer');
      console.log(' ', T(), 'host back');
      let last = '';
      for (let k = 0; k < 16; k++) {
        await H.page.waitForTimeout(5000);
        const s = await H.page.evaluate(SNAP), key = JSON.stringify([s.q, s.ts.rebuilds]);
        if (key !== last) { console.log(' ', T(), JSON.stringify(s)); last = key; }
        if (Object.keys(s.q).length === 1 && s.q['3'] && s.loading === 0) { if (k > 2) break; }
      }
      await H.shot('/tmp/claude-0/s/543019230490/scratchpad/tg/out/dem_' + place + '_' + mode + '_back.png');
    }
    const er = H.errs(); console.log(place, mode, 'console/page errors', er.length, [...new Set(er.map((e) => e.slice(0, 110)))].slice(0, 4).join(' | '));
    console.log('  warnings', H.log.warns.length, [...new Set(H.log.warns.map((e) => e.slice(0, 110)))].slice(0, 4).join(' | '));
  } catch (e) { console.log(place, mode, 'FAILED', e.message, H.errs().slice(0, 4).join('\n')); }
  await H.close();
})();
