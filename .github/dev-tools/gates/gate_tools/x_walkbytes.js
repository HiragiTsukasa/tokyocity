// download volume of arriving and then moving 600 m along a street (PLATEAU wire bytes): node x_walkbytes.js name lat0 lon0 lat1 lon1 [q]
const fs = require('fs'), path = require('path');
const { start, GATE } = require('./g.js');
const { HELPERS } = require('./flows.js');
(async () => {
  const [name, lat0, lon0, lat1, lon1, q = 'mid', dev = 'desktop'] = process.argv.slice(2);
  const STEP_M = +(process.env.STEP_M || 2.1), STEP_MS = +(process.env.STEP_MS || 500), ONLY = process.env.ONLY || '';
  const out = { name, q, dev, STEP_M, STEP_MS };
  for (const lite of [0, 1]) {
    if (ONLY && ONLY !== String(lite)) continue;
    const H = await start(dev === 'mobile' ? { mobile: true, init: HELPERS } : { viewport: { width: 640, height: 360 }, init: HELPERS }), pg = H.page;
    const pl = () => { const o = H.netMB().hosts['assets.cms.plateau.reearth.io'] || { n: 0, wireMB: 0 }; return o.wireMB; };
    await H.boot(`autostart=1&nosave=1&q=${q}&lat=${lat0}&lon=${lon0}&lite=${lite}`); await H.settle(300000, 6);
    const arrive = pl(), gArrive = await pg.evaluate(() => window.__tw.plateau.stats.netBytes / 1048576);
    // 600 m at running pace (4.2 m/s), in steps of 2.1 m twice a second
    const info = await pg.evaluate(async ([lat0, lon0, lat1, lon1]) => { const g = await window.__gate.geo(), a = g.lonLatToWorld(+lon0, +lat0), b = g.lonLatToWorld(+lon1, +lat1), L = Math.hypot(b.x - a.x, b.z - a.z); window.__walk = { a, ux: (b.x - a.x) / L, uz: (b.z - a.z) / L, L }; return { L }; }, [lat0, lon0, lat1, lon1]);
    const dist = Math.min(600, info.L);
    for (let d = STEP_M; d <= dist + 0.01; d += STEP_M) { await pg.evaluate((d) => { const G = window.__tw, w = window.__walk; G.player.teleport(w.a.x + w.ux * d, w.a.z + w.uz * d, Math.atan2(w.ux, -w.uz)); }, d); await pg.waitForTimeout(STEP_MS); }
    await H.settle(300000, 6);
    const total = pl(), gTotal = await pg.evaluate(() => window.__tw.plateau.stats.netBytes / 1048576);
    const st = await pg.evaluate(() => { const p = window.__tw.plateau; return { loaded: p.stats.loaded, rebuilt: p.stats.rebuilt, shown: p._shown.length, texMB: +p.stats.texMB.toFixed(1), cancelled: p.stats.cancelled }; });
    out[lite ? 'saver' : 'normal'] = { arriveMB: +arrive.toFixed(1), totalMB: +total.toFixed(1), walkMB: +(total - arrive).toFixed(1), perKm: +((total - arrive) / dist * 1000).toFixed(1), dist: Math.round(dist), gameArrive: +gArrive.toFixed(1), gameTotal: +gTotal.toFixed(1), st, n: (H.netMB().hosts['assets.cms.plateau.reearth.io'] || {}).n, errors: H.log.errors.length };
    console.log(JSON.stringify(out));
    await H.close();
  }
  fs.writeFileSync(path.join(GATE, 'out', `walkbytes_${name}_${dev}.json`), JSON.stringify(out, null, 1));
})();
