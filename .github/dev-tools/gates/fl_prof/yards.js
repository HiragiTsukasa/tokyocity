// cell build cost at places nobody measured (rail yards, junctions, big water): one browser, travel from place to place, no real buildings
// node yards.js [--dev desktop] [--q mid] [--cpu 1] [--places name:lat:lon,...]
const G = require('./h.js'), { PAGE_HELP } = require('./page.js');
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
const DEF = [['tokyo', 35.6814, 139.76555], ['oku_yard', 35.7465, 139.7560], ['oimachi_works', 35.6130, 139.7335], ['oi_shinkansen_depot', 35.5990, 139.7520], ['tokyo_freight', 35.5935, 139.7560], ['shinagawa', 35.6330, 139.7420], ['shinjuku_s', 35.6870, 139.7000], ['mitaka_depot', 35.7010, 139.5490], ['musashikoganei_depot', 35.7010, 139.5180], ['sumidagawa_freight', 35.7325, 139.8010], ['ayase_depot', 35.7790, 139.8330], ['tachikawa', 35.6980, 139.4135], ['akabane', 35.7780, 139.7208], ['ueno', 35.7138, 139.7770], ['omiya_hachiman', 35.6840, 139.6400], ['hamarikyu', 35.6597, 139.7634], ['nakameguro', 35.6442, 139.6991], ['shinobazu', 35.7122, 139.7707], ['ariake', 35.6340, 139.7930], ['ogouchi', 35.7870, 139.0490]];
(async () => {
  const dev = opt('dev', 'desktop'), q = opt('q', 'mid'), cpu = +opt('cpu', 1);
  const L = opt('places') ? opt('places').split(',').map((s) => { const [n, la, lo] = s.split(':'); return [n, +la, +lo]; }) : DEF;
  const H = await G.start({ mobile: dev !== 'desktop', dpr: 1, viewport: { width: 480, height: 270 } }), pg = H.page;
  try {
    await H.boot(`autostart=1&nosave=1&q=${q}&plateau=0&lat=${L[0][1]}&lon=${L[0][2]}`, 300000); await H.settle(120000, 2);
    await pg.evaluate(PAGE_HELP);
    if (cpu > 1) await H.cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
    for (let i = 0; i < L.length; i++) {
      const [n, la, lo] = L[i]; let ms = 0, ok = true;
      if (i) { await pg.evaluate(() => { const s = window.__tw.world.stats; s.cellsBuilt = 0; s.buildMsTotal = 0; s.buildMsMax = 0; s.stepMsMax = 0; window.__rp.modReset(); const t = window.__tw.world.terrainStats; window.__ts = Object.assign({}, t); });
        const t0 = Date.now(); ok = await pg.evaluate(async ([lat, lon]) => { const g = await import('./js/geo.js?' + (globalThis.VQ || 'v=4')), w = g.lonLatToWorld(lon, lat); return window.__tw.ui.travelToPoint({ x: w.x, z: w.z }); }, [la, lo]); ms = Date.now() - t0; await H.settle(120000, 2); }
      const r = await pg.evaluate(() => { const w = window.__tw.world, s = w.stats, c = [...w.cells.values()].map((c) => ({ g: c.gx + ',' + c.gy, ms: Math.round(c.buildMs), tr: c.tracks ? c.tracks.length : 0, rd: c.roads.length, b: c.buildings.length, bed: !!(c.beds && c.beds.cut), open: !!c.opening, nb: c.lat.blocks, lon: +((c.x0 + c.x1) / 2).toFixed(0), z: +((c.z0 + c.z1) / 2).toFixed(0) })).sort((a, b) => b.ms - a.ms), R = window.__rp; const o = R.sum();
        return { n: s.cellsBuilt, avg: Math.round(s.buildMsTotal / Math.max(1, s.cellsBuilt)), max: Math.round(s.buildMsMax), step: +s.stepMsMax.toFixed(1), top: c.slice(0, 3), lt: o.lt, ts: w.terrainStats, props: window.__tw.props.stats, tris: window.__tw.renderer.info.render.triangles, calls: window.__tw.renderer.info.render.calls, geos: window.__tw.renderer.info.memory.geometries }; });
      console.log(JSON.stringify(Object.assign({ place: n, ok, travelMs: ms }, r)));
    }
    console.log(JSON.stringify({ label: 'end', errors: H.errs().slice(0, 5), nerr: H.errs().length, warns: H.log.warns.slice(0, 4), miss: H.netMB().miss, failed: H.log.failed.slice(0, 3) }));
  } catch (e) { console.log(JSON.stringify({ label: 'FAILED', m: e.message.slice(0, 400), errors: H.errs().slice(0, 4) })); }
  await H.close(); process.exit(0);
})();
