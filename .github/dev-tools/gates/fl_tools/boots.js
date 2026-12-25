// boots.js <mobile|desktop> <place,place…> [q] [extra query]: boots the game, waits until everything is there, one line per boot
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = Object.assign({}, require('/tmp/claude-0/s/543019230490/scratchpad/tg/tools/places.js'), require('/tmp/claude-0/s/543019230490/scratchpad/tw/tools/places.js'));
const [dev, places, q = 'mid', extra = ''] = process.argv.slice(2);
(async () => {
  for (const place of places.split(',')) {
    const [lat, lon] = P[place], H = await G.start({ mobile: dev === 'mobile' }), row = { place, dev, q };
    try {
      await H.boot(`autostart=1&nosave=1&q=${q}&lat=${lat}&lon=${lon}${extra}`, 240000);
      row.settle = await H.settle(240000, 6); await H.page.waitForTimeout(1500);
      const st = await H.stat(), hp = await H.heap();
      Object.assign(row, { calls: st.calls, tris: st.tris, cells: st.cells, heapMB: hp.heapMB }, await H.page.evaluate(() => { const w = window.__tw.world, s = w.stats || {}, o = [...w.cells.values()], r = { y: +(window.__tw.player.groundY || 0).toFixed(2), water: o.filter((c) => c.water && c.water.length).length, decks: o.reduce((v, c) => v + (c.decks ? c.decks.length : 0), 0), openings: o.filter((c) => c.opening || (c.beds && c.beds.cut)).length, unsettled: o.filter((c) => c.settled === false).length }; if (s.cellsBuilt) r.build = [s.cellsBuilt, +(s.buildMsTotal / s.cellsBuilt).toFixed(1), +s.buildMsMax.toFixed(1), s.stepMsMax !== undefined ? +s.stepMsMax.toFixed(1) : null]; return r; }));
      row.errors = H.errs().length; row.warns = H.log.warns.length; if (row.errors) row.err = H.errs().slice(0, 3);
    } catch (e) { row.FAILED = String(e.message).slice(0, 200); row.err = H.errs().slice(0, 3); }
    console.log(JSON.stringify(row)); await H.close();
  }
  process.exit(0);
})();
