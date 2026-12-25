// train arrival at hilly stations: the ride ends on the final surface. usage: node t_train.js
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js');
(async () => {
  for (const [name, start] of [['高尾山口', [35.6422, 139.2822]], ['奥多摩', [35.8141, 139.1153]]]) {
    const [lat, lon] = start; const H = await G.start({ mobile: true });
    try {
      await H.boot(`autostart=1&nosave=1&q=mid&plateau=0&lat=${lat}&lon=${lon}`, 240000); await H.settle(180000, 4);
      const info = await H.page.evaluate((name) => {
        const G = window.__tw, rail = G.rail, ui = G.ui;
        for (const line of rail.lines || []) { const ids = line.stations || []; for (let i = 1; i < ids.length; i++) { const s = rail.byId(ids[i]); if (s && s.name === name) { const k = Math.max(0, i - 2); window.__ride = ui._ride(line, k, i).then(() => 'done', (e) => 'error ' + e); return { line: line.name, from: rail.byId(ids[k]).name, to: s.name, y0: +G.player.groundY.toFixed(2) }; } } }
        return { none: true, keys: Object.keys(rail).slice(0, 20), n: (rail.lines || []).length };
      }, name);
      if (info.none) { console.log(name, 'no line found', JSON.stringify(info)); await H.close(); continue; }
      const t0 = Date.now(); let skipped = false, r = null;
      for (let k = 0; k < 240; k++) {
        await H.page.waitForTimeout(500);
        if (!skipped && k >= 4) { skipped = await H.page.evaluate(() => { const b = document.querySelector('#ride-skip, .ride-skip, [data-act="skip"]'); const tr = window.__tw.ui && window.__tw.ui.trainRide; if (tr && typeof tr.skip === 'function' && !tr.done) { tr.skip(); return true; } if (b && !b.classList.contains('hidden')) { b.click(); return true; } return false; }); }
        r = await H.page.evaluate(() => { const G = window.__tw, w = G.world, p = G.player, ui = G.ui; const cs = [...w.cells.values()]; return { busy: !!ui.busy, y: +p.groundY.toFixed(2), terrainY: +w.terrainY(p.pos.x, p.pos.z).toFixed(2), q: w.surfaceQuality(p.pos.x, p.pos.z), ready: w.isReadyAt(p.pos.x, p.pos.z), cells: cs.length, notFinal: cs.filter((c) => c.terrainQuality < 3).length, rebuilds: w.terrainStats.rebuilds, failed: !!(w.status && w.status.failed), near: G.rail.nearestStation(p.pos.x, p.pos.z, 400) ? (G.rail.nearestStation(p.pos.x, p.pos.z, 400).name || '') : '' }; });
        if (!r.busy && r.near === name) break;
      }
      console.log(name.padEnd(6), JSON.stringify(info), 'skipped', skipped, 'after', Date.now() - t0, 'ms', JSON.stringify(r), 'errors', H.errs().length, H.errs().slice(0, 2).join(' | '));
    } catch (e) { console.log(name, 'FAILED', e.message, H.errs().slice(0, 3).join('\n')); }
    await H.close();
  }
})();
