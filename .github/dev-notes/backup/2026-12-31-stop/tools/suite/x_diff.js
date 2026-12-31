// differential check of the tile worker: world data with the old and the new worker at the same places
// node x_diff.js "name:lat,lon" ...
const fs = require('fs'), path = require('path');
const { start, GATE } = require('./g.js');
const OLD = fs.readFileSync(path.join(GATE, 'out', 'tileworker.before-gatefix.js'));
const dump = async (pg) => pg.evaluate(async () => { const G = window.__tw, w = G.world, geo = await window.__gate.geo(), out = { roads: {}, bld: {} };
  const h = (a) => { let s = 0; for (let i = 0; i < a.length; i++) s = (s * 31 + Math.round(a[i] * 100)) | 0; return s; };
  for (const [key, c] of w.cells) {
    for (const r of c.roads) { const k = key + '|' + r.cls + '|' + (r.sub || '') + '|' + h(r.pts); out.roads[k] = [r.name || '', +r.width.toFixed(2), +(r.sidewalk || 0).toFixed(2), r.swSide || 0, +r.pts[0].toFixed(1), +r.pts[1].toFixed(1)]; }
    for (const b of c.buildings) { const ll = geo.worldToLonLat(b.cx, b.cz); out.bld[key + '|' + h(b.ring) + '|' + b.holes.length] = [+b.h.toFixed(2), +b.minH.toFixed(2), Math.round(b.area), +ll.lon.toFixed(5), +ll.lat.toFixed(5)]; }
  }
  out.cells = w.cells.size; return out; });
(async () => {
  const res = {};
  for (const mode of ['old', 'new']) {
    const H = await start({ viewport: { width: 640, height: 360 }, init: fs.readFileSync(path.join(__dirname, 'page_helpers.js'), 'utf8') });
    if (mode === 'old') await H.ctx.route(/\/js\/tileworker\.js/, (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: OLD }));
    for (const a of process.argv.slice(2)) {
      const [name, ll] = a.split(':'), [lat, lon] = ll.split(',');
      await H.boot(`autostart=1&nosave=1&q=high&lat=${lat}&lon=${lon}&plateau=0`); await H.settle(240000, 4);
      (res[name] = res[name] || {})[mode] = await dump(H.page);
    }
    if (H.log.errors.length) console.log(mode, 'errors', H.log.errors.slice(0, 3));
    await H.close();
  }
  for (const name of Object.keys(res)) {
    const o = res[name].old, n = res[name].new;
    const rk = new Set([...Object.keys(o.roads), ...Object.keys(n.roads)]), bk = new Set([...Object.keys(o.bld), ...Object.keys(n.bld)]);
    let rsame = 0, bsame = 0; const rd = [], bd = [];
    for (const k of rk) { const a = o.roads[k], b = n.roads[k]; if (a && b && JSON.stringify(a) === JSON.stringify(b)) rsame++; else rd.push({ k: k.split('|').slice(1, 3).join('/'), old: a || null, new: b || null }); }
    for (const k of bk) { const a = o.bld[k], b = n.bld[k]; if (a && b && JSON.stringify(a) === JSON.stringify(b)) bsame++; else bd.push({ old: a || null, new: b || null }); }
    console.log(`== ${name}: cells ${o.cells}/${n.cells}; roads identical ${rsame} of ${rk.size}; buildings identical ${bsame} of ${bk.size}`);
    for (const d of rd.slice(0, 30)) console.log('   road ' + JSON.stringify(d));
    for (const d of bd.slice(0, 12)) console.log('   bld  ' + JSON.stringify(d));
  }
})();
