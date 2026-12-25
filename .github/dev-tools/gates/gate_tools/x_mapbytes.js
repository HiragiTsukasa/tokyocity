// what the 全体地図 downloads on a phone screen (390×844): on opening, and after choosing a point
const fs = require('fs'), path = require('path');
const { start, GATE } = require('./g.js');
const { flows, HELPERS } = require('./flows.js');
(async () => {
  const out = {};
  for (const [name, lat, lon] of [['tokyo', 35.6812, 139.7649], ['hachioji', 35.6556, 139.3389]]) {
    const H = await start({ mobile: true, viewport: { width: 390, height: 844 }, init: HELPERS }), pg = H.page, F = flows(H, true);
    await H.boot(`autostart=1&nosave=1&q=low&plateau=0&lat=${lat}&lon=${lon}`); await H.settle(120000, 3);
    const tiles = () => { const o = H.netMB().hosts['tiles.openfreemap.org'] || { n: 0, wireMB: 0 }; return { n: o.n, MB: o.wireMB }; };
    const reqs = [];
    pg.on('request', (r) => { if (/tiles\.openfreemap\.org/.test(r.url())) reqs.push(r.url().replace(/^.*planet\/?/, '').replace(/^[^/]*\//, '')); });
    H.netReset(); reqs.length = 0;
    await F.openMapFromMenu(); await F.mapIdle(); await pg.waitForTimeout(1500);
    const a = tiles(), ra = reqs.slice();
    const lib = H.reqLog.filter((r) => /maplibre/.test(r.path)).map((r) => r.path + '?' + r.query);
    H.netReset(); reqs.length = 0;
    await F.pressXY(240, 380, 1200); await F.mapIdle(); await pg.waitForTimeout(1500);
    const b = tiles(), rb = reqs.slice(), st = await F.mapState(), sh = await F.sheet();
    out[name] = { open: a, openTiles: ra, picked: b, pickedTiles: rb, zoom: st.zoom, sheet: sh && sh.title, lib };
    console.log(name, JSON.stringify(out[name]));
    await F.closeMap(); await H.close();
  }
  fs.writeFileSync(path.join(GATE, 'out', 'mapbytes.json'), JSON.stringify(out, null, 1));
})();
