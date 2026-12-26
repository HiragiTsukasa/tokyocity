// double taps on the map, many times: how often it zooms, and how far apart the taps really arrived. usage: ROOT=.. node t_dtap.js [n]
const { start } = require('./g.js'), { flows, HELPERS } = require('./flows.js');
(async () => {
  const H = await start({ mobile: true, init: HELPERS }), pg = H.page, F = flows(H, true), n = +process.argv[2] || 24, bad = [], T = [];
  await H.boot('autostart=1&nosave=1&' + (process.env.BOOT || 'q=low&plateau=0') + '&lat=35.68140&lon=139.76555', 240000);
  await F.openMenu('travel'); await F.press('#travel-map'); await F.mapReady();
  await pg.evaluate(() => { window.__t = []; for (const k of ['touchstart', 'touchend']) document.addEventListener(k, (e) => window.__t.push([k, e.timeStamp, performance.now()]), true); });
  for (let i = 0; i < n; i++) {
    await F.mapJump(139.77 + (i % 6) * 0.01, 35.67 + (i % 4) * 0.01, 13.4); await F.mapIdle();
    const z = (await F.mapState()).zoom; await pg.evaluate(() => { window.__t.length = 0; });
    await H.tap(195, 420); await pg.waitForTimeout(90); await H.tap(195, 420);
    await pg.waitForTimeout(1200); await F.mapIdle();
    const s = await F.mapState(), t = await pg.evaluate(() => window.__t), gap = t.length > 2 ? Math.round(t[2][2] - t[0][2]) : -1, hold = t.length > 3 ? Math.round(t[3][2] - t[2][2]) : -1, ok = s.zoom > z + 0.7 && !s.sel;
    T.push(gap); if (!ok) bad.push([gap, hold, +(s.zoom - z).toFixed(2), !!s.sel]);
    if (s.sel) await pg.evaluate(() => window.__tw.ui.mapView.clear && window.__tw.ui.mapView.clear());
  }
  T.sort((a, b) => a - b); console.log(process.env.ROOT.split('/').pop(), 'missed', bad.length, 'of', n, 'gap ms median', T[n >> 1], 'max', T[n - 1], 'missed [gap, hold, zoom, sel]', JSON.stringify(bad), 'errors', H.log.errors.length);
  await H.close(); process.exit(0);
})().catch((e) => { console.log('ERR', e.message); process.exit(1); });
