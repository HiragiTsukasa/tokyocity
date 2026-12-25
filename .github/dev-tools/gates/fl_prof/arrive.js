// how long an arrival takes, and what limits it: node arrive.js --dev iphone --q mid --cpu 1 --plateau 1 --places setagaya,ginza,shibuya,tokyo --variants A,B,C --rounds 1
// D = 8 ms and nothing rendered (nearest to a phone whose GPU keeps up), A = as shipped, B = build budget 30 ms per frame during the trip, C = B and nothing is rendered behind the black screen
const G = require('./h.js'), PL = require('./places.js');
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
(async () => {
  const dev = opt('dev', 'iphone'), q = opt('q', 'mid'), cpu = +opt('cpu', 1), V = opt('variants', 'A,B,C').split(','), P = opt('places', 'setagaya,ginza,shibuya,tokyo').split(',');
  const vp = opt('vp', '195x332').split('x').map(Number), H = await G.start({ mobile: dev !== 'desktop', dpr: 1, viewport: { width: vp[0], height: vp[1] } }), pg = H.page;
  try {
    const [la, lo] = PL[P[P.length - 1]];
    const tb = Date.now(); await H.boot(`autostart=1&nosave=1&q=${q}&plateau=${opt('plateau', '1')}&lat=${la}&lon=${lo}`, 300000); console.log(JSON.stringify({ label: 'boot', ms: Date.now() - tb, proc: await H.procs() })); await H.settle(120000, 3);
    if (cpu > 1) await H.cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
    let k = 0; const sum = {};
    for (let r = 0; r < +opt('rounds', 1); r++) for (const v of V) for (const p of P) {
      const [lat, lon] = PL[p], c0 = (await H.procs()).cpu;
      const res = await pg.evaluate(async ([lat, lon, v, bud]) => {
        const G = window.__tw, W = G.world, g = await import('./js/geo.js?' + (globalThis.VQ || 'v=4')), w = g.lonLatToWorld(lon, lat), t0 = performance.now(), s = W.stats, b0 = s.cellsBuilt, m0 = s.buildMsTotal, keep = W.buildBudgetMs;
        if (v !== 'A' && v !== 'D') W.buildBudgetMs = +bud;
        let on = true, ready = 0, frames = 0, first = 0;
        const f = () => { if (!on) return; frames++; if ((v === 'C' || v === 'D') && G.ui.busy) G.noRender = true; if (!first && G.focus && W.stats.cellsBuilt > b0) first = performance.now() - t0; if (!ready && G.focus && W._ready(G.focus.x, G.focus.z, W._viewRadius())) ready = performance.now() - t0; requestAnimationFrame(f); };
        requestAnimationFrame(f);
        const ok = await G.ui.travelToPoint({ x: w.x, z: w.z }); on = false; W.buildBudgetMs = keep; G.noRender = false;
        return { ok, ms: Math.round(performance.now() - t0), first: Math.round(first), ready: Math.round(ready), frames, cells: s.cellsBuilt - b0, build: Math.round(s.buildMsTotal - m0) };
      }, [lat, lon, v, opt('budget', '30')]);
      const c1 = (await H.procs()).cpu; await H.settle(120000, 3);
      res.cpu = +(c1 - c0).toFixed(1); (sum[v] || (sum[v] = [])).push(res.ms); console.log(JSON.stringify(Object.assign({ v, place: p, round: r }, res)));
    }
    for (const v in sum) console.log(v, 'mean arrival ms', Math.round(sum[v].reduce((x, y) => x + y, 0) / sum[v].length), sum[v].join(' '));
    console.log('errors', H.errs().length, H.errs().slice(0, 2));
  } catch (e) { console.log('FAILED', e.message.slice(0, 400), H.errs().slice(0, 3)); }
  await H.close(); process.exit(0);
})();
