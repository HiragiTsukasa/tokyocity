// Main-thread cost of the cells that arrive on a forced run along a street, by function (CPU profile). usage: node walkprof.js --path ginza --dist 600 --speed 6 [--cpu 1] [--q mid] [--plateau 1] [--dev iphone] [--out prefix]   env ROOT
const G = require('/tmp/claude-0/s/543019230490/scratchpad/fl/prof/h.js'), { PAGE_HELP, PATHS } = require('/tmp/claude-0/s/543019230490/scratchpad/fl/prof/page.js'), fs = require('fs');
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
const KEYS = ['_tick@world.js', '_take@world.js', '_buildGen@world.js', 'w.onmessage@celllink.js', 'unpack@cellpack.js', 'mountCell@meshers.js', '_disposeCell@world.js', '_onBuilt@props.js', '_gen@props.js', '_step@props.js', '_seatSome@props.js', '_reseat@props.js', '_groundChanged@props.js', 'measureBold@props.js', 'drawV@props.js', 'drawH@props.js', '_onCell@traffic.js', 'update@plateau.js', '_refreshWalls@plateau.js', '_survey@plateau.js', '_decide@plateau.js', '_cut@plateau.js', '_compile@plateau.js', '_onCell@minimap.js', 'Jl.render@three.module.min.js', '(garbage collector)@'];
(async () => {
  for (const name of opt('path', 'ginza').split(',')) {
    const q = opt('q', 'mid'), dist = +opt('dist', 600), speed = +opt('speed', 6), H = await G.start({ mobile: opt('dev', 'iphone') !== 'desktop', dpr: 1, viewport: { width: 195, height: 422 } }), pg = H.page;
    try {
      const P = PATHS[name];
      await H.boot(`autostart=1&nosave=1&q=${q}&plateau=${opt('plateau', '1')}&lat=${P[0][0]}&lon=${P[0][1]}`, 240000);
      await H.settle(240000, 4); await pg.evaluate(PAGE_HELP);
      await pg.evaluate(async ([P, dist]) => { const g = await import('./js/geo.js?' + (globalThis.VQ || 'v=5')), pts = P.map((p) => { const w = g.lonLatToWorld(p[1], p[0]); return { x: w.x, z: w.z }; }), out = [pts[0]]; let left = dist;
        for (let i = 1; i < pts.length && left > 0; i++) { const a = out[out.length - 1], b = pts[i], l = Math.hypot(b.x - a.x, b.z - a.z); if (l >= left || i === pts.length - 1) { const f = left / l; out.push({ x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f }); left = 0; } else { out.push(b); left -= l; } } window.__pts = out; }, [P, dist]);
      if (+opt('cpu', 1) > 1) await H.cdp.send('Emulation.setCPUThrottlingRate', { rate: +opt('cpu', 1) });
      const c0 = await pg.evaluate(() => { const w = window.__tw.world; window.__lt = []; new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ entryTypes: ['longtask'] }); return w.stats.cellsBuilt; });
      const met = async () => Object.fromEntries((await H.cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
      await H.cdp.send('Profiler.enable'); await H.cdp.send('Profiler.setSamplingInterval', { interval: 250 }); await H.cdp.send('Profiler.start');
      const m0 = await met(); await pg.evaluate((s) => { window.__rp.go(window.__pts, s, 'forced'); }, speed);
      await pg.waitForFunction(() => window.__rp.run.done, null, { timeout: 560000, polling: 500 });
      const m1 = await met(), prof = (await H.cdp.send('Profiler.stop')).profile, r = await pg.evaluate(() => ({ cells: window.__tw.world.stats.cellsBuilt, run: { L: window.__rp.run.L, frames: window.__rp.run.frames, notReadyMs: Math.round(window.__rp.run.notReadyMs), jumps: window.__rp.run.jumps, below: window.__rp.run.below }, lt: window.__lt }));
      if (opt('out')) fs.writeFileSync(opt('out') + '_' + name + '.cpuprofile', JSON.stringify(prof));
      const N = new Map(prof.nodes.map((n) => [n.id, n])), self = new Map(), par = new Map(); for (const n of prof.nodes) for (const c of n.children || []) par.set(c, n.id);
      for (let i = 0; i < prof.samples.length; i++) self.set(prof.samples[i], (self.get(prof.samples[i]) || 0) + prof.timeDeltas[i] / 1000);
      const lab = (n) => n.callFrame.functionName + '@' + n.callFrame.url.replace(/^.*\//, '').replace(/\?.*/, ''), inc = {}, file = {}; let total = 0;
      for (const [id, ms] of self) { const n = N.get(id), l = lab(n); if (l.startsWith('(idle)') || l.startsWith('(program)')) continue; total += ms; const f = l.split('@')[1] || l; file[f] = (file[f] || 0) + ms; const seen = new Set(); for (let q = id; q !== undefined; q = par.get(q)) { const k = lab(N.get(q)); if (!seen.has(k)) { seen.add(k); inc[k] = (inc[k] || 0) + ms; } } }
      const cells = r.cells - c0, per = (ms) => +(ms / Math.max(1, cells)).toFixed(1);
      console.log(name, 'cells', cells, 'frames', r.run.frames, 'task ms', Math.round((m1.TaskDuration - m0.TaskDuration) * 1000), 'script', Math.round((m1.ScriptDuration - m0.ScriptDuration) * 1000), 'sampled', Math.round(total), 'run', JSON.stringify(r.run), 'long tasks', r.lt.length, 'max', Math.max(0, ...r.lt.map((x) => x[1])));
      console.log('  ms per cell by file', Object.entries(file).sort((x, y) => y[1] - x[1]).slice(0, 12).map(([k, v]) => k + ' ' + per(v)).join(', '));
      console.log('  ms per cell inclusive', KEYS.filter((k) => inc[k]).map((k) => k.replace('.js', '') + ' ' + per(inc[k])).join(', '));
      console.log('  errors', H.errs().length, H.errs().slice(0, 2).join(' | '));
    } catch (e) { console.log(name, 'FAILED', e.message.slice(0, 300), H.errs().slice(0, 3)); }
    await H.close();
  }
  process.exit(0);
})();
