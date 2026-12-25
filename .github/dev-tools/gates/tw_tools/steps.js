// steps.js <place,…> [desktop|mobile] [throttle] [extra query]: the longest steps of the cell builds in the browser, labelled (needs tw/instcopy: inst.py; run with ROOT=tw/instcopy)
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = Object.assign({}, require('/tmp/claude-0/s/543019230490/scratchpad/tg/tools/places.js'), require('./places.js'));
const [places, dev = 'desktop', thr = '1', extra = '&plateau=0'] = process.argv.slice(2);
(async () => {
  for (const place of places.split(',')) {
    const [lat, lon] = P[place], H = await G.start({ mobile: dev === 'mobile' });
    try {
      if (+thr > 1) { const c = await H.page.context().newCDPSession(H.page); await c.send('Emulation.setCPUThrottlingRate', { rate: +thr }); }
      await H.boot(`autostart=1&nosave=1&q=mid&lat=${lat}&lon=${lon}${extra}`, 240000);
      const settle = await H.settle(240000, 6);
      const r = await H.page.evaluate(() => { const a = self.__st || [], m = {}; let sum = 0; for (const [q, ph] of a) { const e = m[ph] || (m[ph] = { n: 0, sum: 0, max: 0, o8: 0 }); e.n++; e.sum += q; sum += q; if (q > e.max) e.max = q; if (q > 8) e.o8++; }
        const per = {}; for (const [q, ph, x, y] of a) per[x + '/' + y] = (per[x + '/' + y] || 0) + q; const c = Object.values(per).sort((p, q) => q - p);
        return { steps: a.length, sum: Math.round(sum), over8: a.filter((s) => s[0] > 8).length, over16: a.filter((s) => s[0] > 16).length, cells: c.length, worstCells: c.slice(0, 4).map(Math.round), top: a.slice().sort((p, q) => q[0] - p[0]).slice(0, 14).map((s) => s[0] + ' ' + s[1]).join(', '), lab: Object.entries(m).sort((p, q) => q[1].sum - p[1].sum).slice(0, 12).map(([k, v]) => `${k} n${v.n} sum${Math.round(v.sum)} max${v.max} >8:${v.o8}`).join(' | ') }; });
      console.log(place, dev, 'x' + thr, 'settle', settle, 'errors', H.errs().length, JSON.stringify({ steps: r.steps, sum: r.sum, over8: r.over8, over16: r.over16, cells: r.cells, worstCells: r.worstCells })); console.log('   top:', r.top); console.log('   by label:', r.lab);
    } catch (e) { console.log(place, 'FAILED', String(e.message).slice(0, 200)); }
    await H.close();
  }
  process.exit(0);
})();
