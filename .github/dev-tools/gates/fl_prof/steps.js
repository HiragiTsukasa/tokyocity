// longest single steps of the cell builder, by label (needs ROOT=…/inst): node steps.js --places hachioji,ochanomizu,ginza --rounds 3
const G = require('./h.js'), { PAGE_HELP } = require('./page.js'), PL = require('./places.js');
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
(async () => {
  const dev = opt('dev', 'desktop'), q = opt('q', 'mid'), P = opt('places', 'hachioji,ochanomizu,ginza').split(',').map((s) => { const [n, la, lo] = s.split(':'); return la ? [n, +la, +lo] : [n, ...PL[n]]; });
  const H = await G.start({ mobile: dev !== 'desktop', dpr: 1, viewport: { width: 480, height: 270 } }), pg = H.page, best = {}, cell = {};
  try {
    await H.boot(`autostart=1&nosave=1&q=${q}&plateau=0&lat=${P[0][1]}&lon=${P[0][2]}`, 300000); await H.settle(120000, 2);
    for (let r = 0; r < +opt('rounds', 3); r++) for (const [n, la, lo] of P) {
      if (r || n !== P[0][0]) { await pg.evaluate(() => { self.__st = []; }); await pg.evaluate(async ([lat, lon]) => { const g = await import('./js/geo.js?' + (globalThis.VQ || 'v=4')), w = g.lonLatToWorld(lon, lat); return window.__tw.ui.travelToPoint({ x: w.x, z: w.z }); }, [la, lo]); await H.settle(120000, 2); }
      const st = await pg.evaluate(() => { const s = self.__st || []; self.__st = []; return s; }), cs = await pg.evaluate(() => [...window.__tw.world.cells.values()].map((c) => [c.gx + ',' + c.gy, +c.buildMs.toFixed(0), +c.plateauRev || 0]));
      const seen = {}; for (const [ms, l, gx, gy] of st) { const k = n + ' ' + gx + ',' + gy + ' ' + l; seen[k] = Math.max(seen[k] || 0, ms); }
      for (const k in seen) (best[k] || (best[k] = [])).push(seen[k]);
      for (const [k, ms] of cs) (cell[n + ' ' + k] || (cell[n + ' ' + k] = [])).push(ms);
      const all = st.map((s) => s[0]).sort((x, y) => y - x);
      console.log(JSON.stringify({ round: r, place: n, steps: st.length, sum: Math.round(all.reduce((x, y) => x + y, 0)), top: all.slice(0, 8), over8: all.filter((x) => x > 8).length, over16: all.filter((x) => x > 16).length }));
    }
    const L = Object.entries(best).filter(([, v]) => v.length >= 2).map(([k, v]) => [Math.min(...v), k, v]).sort((x, y) => y[0] - x[0]);
    console.log('steps by their fastest of several builds:'); for (const [m, k, v] of L.slice(0, 30)) console.log(m, k, v.join('/'));
    const byL = {}; for (const [m, k] of L) { const l = k.split(' ').slice(2).join(' '); (byL[l] || (byL[l] = [])).push(m); }
    console.log('per label (max of the fastest):'); for (const [l, v] of Object.entries(byL).sort((x, y) => Math.max(...y[1]) - Math.max(...x[1])).slice(0, 25)) console.log(l, 'max', Math.max(...v), 'n', v.length, 'sum', v.reduce((x, y) => x + y, 0).toFixed(0));
    const C = Object.entries(cell).filter(([, v]) => v.length >= 2).map(([k, v]) => [Math.min(...v), k, v]).sort((x, y) => y[0] - x[0]);
    console.log('cells by their fastest build (wall ms incl. waiting between steps not counted):'); for (const [m, k, v] of C.slice(0, 15)) console.log(m, k, v.join('/')); console.log('mean of the fastest', (C.reduce((x, y) => x + y[0], 0) / C.length).toFixed(0), 'n', C.length);
    console.log('errors', H.errs().length, H.errs().slice(0, 2));
  } catch (e) { console.log('FAILED', e.message.slice(0, 400), H.errs().slice(0, 3)); }
  await H.close(); process.exit(0);
})();
