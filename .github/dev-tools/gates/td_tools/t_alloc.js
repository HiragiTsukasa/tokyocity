// what traffic.update() allocates: sampling heap profile over 6000 steps. usage: node t_alloc.js <place>
const { args, boot } = require('./lib.js'); const o = args(process.argv);
(async () => {
  for (const place of o.pos[0].split(',')) {
    const H = await boot(place, o);
    try {
      await H.page.evaluate(async () => { const G = window.__tw, T = G.traffic, P = G.props; window.__up = T.update.bind(T); T.update = () => {}; while (P.queue.length || P._job) await new Promise((r) => setTimeout(r, 100)); G.noRender = true; T.reset(); for (let f = 0; f < 1800; f++) window.__up(1 / 60); });
      await H.cdp.send('HeapProfiler.enable'); await H.cdp.send('HeapProfiler.collectGarbage');
      await H.cdp.send('HeapProfiler.startSampling', { samplingInterval: 4096, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
      await H.page.evaluate(() => { for (let f = 0; f < 6000; f++) window.__up(1 / 60); });
      const { profile } = await H.cdp.send('HeapProfiler.stopSampling');
      const by = new Map(); let sum = 0; const inUp = [];
      (function walk(n, path) { const nm = n.callFrame.functionName || '(anon)', p = path.concat(nm); if (path.includes('update') || path.includes('__up') || nm === 'update') { const k = nm + ' ' + n.callFrame.url.split('/').pop().split('?')[0] + ':' + (n.callFrame.lineNumber + 1); by.set(k, (by.get(k) || 0) + n.selfSize); sum += n.selfSize; } for (const c of n.children || []) walk(c, p); })(profile.head, []);
      console.log(place, 'bytes per step', (sum / 6000).toFixed(0)); for (const [k, v] of [...by].sort((a, b) => b[1] - a[1]).slice(0, 8)) console.log('   ', (v / 6000).toFixed(0), k);
    } catch (e) { console.log('FAILED', e.stack); }
    await H.close();
  }
})();
