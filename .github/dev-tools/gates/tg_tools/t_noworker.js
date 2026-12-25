// the elevation layer cannot start at all (its index or its worker script does not load): the game must still run, level.
// usage: node t_noworker.js
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js');
(async () => {
  for (const [what, re, mode] of [['index 500', /data\/dem\.json/, '500'], ['index aborted', /data\/dem\.json/, 'abort'], ['worker script aborted', /terrainworker\.js/, 'abort'], ['worker script 404', /terrainworker\.js/, '500']]) {
    const [lat, lon] = P.shibuya; const H = await G.start({ mobile: true });
    const rule = H.fail(re, mode); const t0 = Date.now();
    try {
      await H.boot(`autostart=1&nosave=1&q=mid&plateau=0&lat=${lat}&lon=${lon}`, 120000);
      const ms = Date.now() - t0;
      await H.page.waitForTimeout(12000);
      const r = await H.page.evaluate(() => { const G = window.__tw, w = G.world, t = G.terrain, q = {}; for (const c of w.cells.values()) q[c.terrainQuality] = (q[c.terrainQuality] || 0) + 1; const p = G.player; return { cells: w.cells.size, q, y: +p.groundY.toFixed(2), failed: !!w.status.failed, online: t.online, ready: t.ready, rebuilds: w.terrainStats.rebuilds, fallback: w.terrainStats.fallbackBuilds, errorDialog: !document.querySelector('#error').classList.contains('hidden'), failPill: (() => { const e = document.querySelector('#fail'); return e ? !e.classList.contains('hidden') : null; })() }; });
      // walk a little: the player must move on the level surface
      await H.page.keyboard.down('KeyW'); await H.page.waitForTimeout(3000); await H.page.keyboard.up('KeyW');
      const y2 = await H.page.evaluate(() => +window.__tw.player.groundY.toFixed(2));
      console.log(what.padEnd(22), 'walkable after', ms, 'ms', JSON.stringify(r), 'after walking y', y2, 'rule hits', rule.hits, 'page/console errors', H.errs().length, [...new Set(H.errs().map((e) => e.slice(0, 140)))].slice(0, 3).join(' | '));
    } catch (e) { console.log(what, 'FAILED', e.message, H.errs().slice(0, 4).join('\n')); }
    await H.close();
  }
})();
