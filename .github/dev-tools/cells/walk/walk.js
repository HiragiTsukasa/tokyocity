// 600 m run with frame / long task / module log and bytes per host
// node walk.js --path ginza --dev iphone|saveroff|desktop --q mid --cpu 1 --kbps 0 --dist 600 --speed 4.2 --mode forced|steer [--trace 1] [--shot f]
const G = require('./h.js'), { PAGE_HELP, PATHS } = require('./page.js'), fs = require('fs'), path = require('path');
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
const NM = (h) => /127\.0/.test(h) ? 'site' : /openfree/.test(h) ? 'map' : /gsi/.test(h) ? 'gsi' : /plateau/.test(h) ? 'plateau' : h;
(async () => {
  for (const name of opt('path', 'ginza').split(',')) for (const dev of opt('dev', 'iphone').split(',')) {
    const q = opt('q', 'mid'), cpu = +opt('cpu', 1), kbps = +opt('kbps', 0), dist = +opt('dist', 600), speed = +opt('speed', 4.2), mode = opt('mode', 'forced'), mobile = dev !== 'desktop';
    const row = { name, dev, q, cpu, kbps, dist, speed, mode, plateau: opt('plateau', '1') };
    const H = await G.start({ mobile, dpr: 1, viewport: opt('vp') ? { width: +opt('vp').split('x')[0], height: +opt('vp').split('x')[1] } : undefined }); const pg = H.page;
    try {
      const P = PATHS[name];
      await H.boot(`autostart=1&nosave=1&q=${q}&plateau=${row.plateau}&lat=${P[0][0]}&lon=${P[0][1]}${dev === 'saveroff' ? '&lite=0' : ''}`, 240000);
      row.settle = await H.settle(240000, 4);
      await pg.evaluate(PAGE_HELP);
      const L = await pg.evaluate(async ([P, dist]) => { const g = await import('./js/geo.js?' + (globalThis.VQ || 'v=4')); let pts = P.map((p) => { const w = g.lonLatToWorld(p[1], p[0]); return { x: w.x, z: w.z }; });
        // cut (or extend) to the wished length
        const out = [pts[0]]; let left = dist; for (let i = 1; i < pts.length && left > 0; i++) { const a = out[out.length - 1], b = pts[i], l = Math.hypot(b.x - a.x, b.z - a.z); if (l >= left || i === pts.length - 1) { const f = left / l; out.push({ x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f }); left = 0; } else { out.push(b); left -= l; } }
        window.__pts = out; return out; }, [P, dist]);
      row.before = await pg.evaluate(() => { const R = window.__rp; R.watch(); R.modReset(); R.keepFr = true; return R.snap(); });
      const n0 = H.netMB().hosts;
      if (kbps) { /* the shared link applies from the start (h.js); here only when given to start() */ }
      if (cpu > 1) await H.cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
      const m0 = Object.fromEntries((await H.cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
      const t0 = Date.now();
      await pg.evaluate(([speed, mode]) => { window.__rp.go(window.__pts, speed, mode); }, [speed, mode]);
      await pg.waitForFunction(() => window.__rp.run.done, null, { timeout: 560000, polling: 500 });
      row.secs = +((Date.now() - t0) / 1000).toFixed(1);
      Object.assign(row, await pg.evaluate(() => { const R = window.__rp, o = R.sum(); o.run = R.run; return o; }));
      const m1 = Object.fromEntries((await H.cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
      row.task = { task: +(m1.TaskDuration - m0.TaskDuration).toFixed(2), script: +(m1.ScriptDuration - m0.ScriptDuration).toFixed(2) };
      if (cpu > 1) await H.cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      row.settle2 = await H.settle(240000, 4);
      row.after = await pg.evaluate(() => window.__rp.snap());
      const n1 = H.netMB().hosts; row.net = {}; for (const h in n1) { const d = n1[h].wireMB - (n0[h] ? n0[h].wireMB : 0); if (d > 0.001) row.net[NM(h)] = [n1[h].n - (n0[h] ? n0[h].n : 0), +d.toFixed(2), +(d / row.run.L * 1000).toFixed(1) + '/km']; }
      row.errors = H.errs().slice(0, 4); row.warns = H.log.warns.slice(0, 3); row.failed = H.log.failed.slice(0, 3); row.miss = H.netMB().miss;
      if (opt('shot')) await H.shot(opt('shot'));
    } catch (e) { row.FAILED = e.message.slice(0, 400); row.errors = H.errs().slice(0, 3); }
    console.log(JSON.stringify(row));
    await H.close();
  }
  process.exit(0);
})();
