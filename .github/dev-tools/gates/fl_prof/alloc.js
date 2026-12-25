// garbage per frame in steady state: sampling heap profiler with collected objects included
// node alloc.js --place shibuya --dev iphone --q mid --secs 20
const G = require('./h.js'), { PAGE_HELP } = require('./page.js'), PL = require('./places.js');
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
(async () => {
  const place = opt('place', 'shibuya'), dev = opt('dev', 'iphone'), q = opt('q', 'mid'), secs = +opt('secs', 20);
  const H = await G.start({ mobile: dev !== 'desktop', dpr: 1, viewport: { width: 390, height: 664 } }), pg = H.page, cdp = H.cdp, [la, lo] = PL[place];
  try {
    await H.boot(`autostart=1&nosave=1&q=${q}&lat=${la}&lon=${lo}`, 300000); await H.settle(240000, 4);
    await pg.evaluate(PAGE_HELP); await pg.evaluate(() => { const R = window.__rp; R.keepFr = true; R.fr.length = 0; });
    for (const mode of ['stand', 'walk']) {
      if (mode === 'walk') await pg.evaluate(() => { const P = window.__tw.player.pos, h = window.__tw.followCam.yaw; window.__rp.go([{ x: P.x, z: P.z }, { x: P.x + Math.sin(h) * 40, z: P.z - Math.cos(h) * 40 }, { x: P.x, z: P.z }, { x: P.x + Math.sin(h) * 40, z: P.z - Math.cos(h) * 40 }], 2, 'forced'); });
      const f0 = await pg.evaluate(() => { window.__rp.fr.length = 0; return performance.now(); });
      await cdp.send('HeapProfiler.startSampling', { samplingInterval: 2048, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true });
      await pg.waitForTimeout(secs * 1000);
      const { profile } = await cdp.send('HeapProfiler.stopSampling');
      const fr = await pg.evaluate(() => window.__rp.fr.length);
      const self = new Map(); let tot = 0; const walk = (n) => { const f = n.callFrame, k = (f.functionName || '(anon)') + '@' + f.url.replace(/^.*\//, '').replace(/\?.*/, '') + ':' + (f.lineNumber + 1); if (n.selfSize) { self.set(k, (self.get(k) || 0) + n.selfSize); tot += n.selfSize; } for (const c of n.children) walk(c); }; walk(profile.head);
      console.log(JSON.stringify({ mode, place, dev, q, secs, frames: fr, totalKB: Math.round(tot / 1024), perFrameKB: +(tot / 1024 / fr).toFixed(1), MBperMinAt60fps: +(tot / 1048576 / fr * 3600).toFixed(1), top: [...self.entries()].sort((x, y) => y[1] - x[1]).slice(0, 22).map(([k, v]) => k + ' ' + (v / 1024 / fr).toFixed(2) + 'KB/f') }));
    }
  } catch (e) { console.log('FAILED', e.message.slice(0, 400), H.errs().slice(0, 3)); }
  await H.close(); process.exit(0);
})();
