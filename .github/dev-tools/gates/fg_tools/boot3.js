// boot3.js [lat,lon …]: boots the game at some places (ROOT=<checkout>) and reports errors
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
const P = process.argv.slice(2).filter((v) => /^[\d.]+,[\d.]+/.test(v)), L = P.length ? P : ['35.681236,139.767125', '35.64236,139.70107', '35.70020,139.74320'];
(async () => {
  let bad = 0;
  for (const p of L) {
    const [lat, lon] = p.split(','), t0 = Date.now(), H = await G.start({ mobile: process.argv.includes('--mobile') });
    try { await H.boot(`autostart=1&nosave=1&q=mid&plateau=${process.argv.includes('--plateau') ? 1 : 0}&lat=${lat}&lon=${lon}`, 300000); const w = await H.settle(120000, 3), s = await H.stat(); console.log(p, 'started + settled', w, 's', 'cells', s.cells, 'tris', s.tris, 'calls', s.calls, 'heap', s.heapMB, 'errors', H.errs().length, H.errs().slice(0, 3).join(' | '), 'warns', H.log.warns.length, ((Date.now() - t0) / 1000).toFixed(0) + ' s'); bad += H.errs().length; } catch (e) { bad++; console.log(p, 'FAILED', e.message.slice(0, 300), H.errs().slice(0, 4).join(' | ')); }
    await H.close();
  }
  console.log(bad ? 'ERRORS ' + bad : 'ALL CLEAN');
})();
