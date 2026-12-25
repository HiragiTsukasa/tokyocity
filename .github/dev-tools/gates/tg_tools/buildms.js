// cell build times (main thread) and long tasks while the first view loads. usage: node buildms.js place[,place] q [cpuThrottle]
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js');
(async () => {
  const [places, q, thr] = process.argv.slice(2);
  for (const name of places.split(',')) {
    const [lat, lon] = P[name];
    const H = await G.start({ mobile: true, init: `window.__lt = []; try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push(Math.round(e.duration)); }).observe({ entryTypes: ['longtask'] }); } catch (e) {}` });
    if (thr) await H.cdp.send('Emulation.setCPUThrottlingRate', { rate: +thr });
    try {
      await H.boot(`autostart=1&nosave=1&q=${q}&plateau=0&lat=${lat}&lon=${lon}`);
      await H.settle(180000, 4);
      const r = await H.page.evaluate(() => { const w = window.__tw.world, s = w.stats; const ms = []; for (const c of w.cells.values()) ms.push(Math.round(c.buildMs)); ms.sort((a, b) => a - b);
        return { cells: s.cellsBuilt, avg: +(s.buildMsTotal / s.cellsBuilt).toFixed(1), max: Math.round(s.buildMsMax), med: ms[ms.length >> 1], long: window.__lt.slice().sort((a, b) => b - a).slice(0, 8), nLong: window.__lt.length }; });
      console.log(name, q, 'throttle', thr || 1, JSON.stringify(r), 'errs', H.errs().length);
    } catch (e) { console.log(name, 'FAILED', e.message); }
    await H.close();
  }
})();
