// Main-thread CPU time of the start (thread clock, so other programs on the machine count less). usage: node startcost.js <name> [--place tokyo] [--runs 2] [--cpu 1] [--kbps 200000] [--plateau 1]   env ROOT
const { startNet } = require('./slownet.js'), { chromium, devices } = require('playwright'), PL = Object.assign({}, require('/tmp/claude-0/s/543019230490/scratchpad/tw/tools/places.js'), require('/tmp/claude-0/s/543019230490/scratchpad/rp/tools/places.js'));
const a = process.argv.slice(2), name = a[0], opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
(async () => {
  const [lat, lon] = PL[opt('place', 'tokyo')];
  for (let run = 0; run < +opt('runs', 2); run++) {
    const N = await startNet({ root: process.env.ROOT, kbps: +opt('kbps', 200000), rtt: 40 });
    const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-proxy-server'] });
    const ctx = await br.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1, viewport: { width: 195, height: 422 } }), pg = await ctx.newPage(), errs = [];
    pg.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message)); pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
    const cdp = await ctx.newCDPSession(pg); if (+opt('cpu', 1) > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: +opt('cpu', 1) });
    await cdp.send('Performance.enable', { timeDomain: 'threadTicks' });
    if (opt('prof')) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 500 }); await cdp.send('Profiler.start'); }
    const M = async () => { const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((q) => [q.name, q.value])); return { task: m.TaskDuration, script: m.ScriptDuration, thread: m.ThreadTime }; };
    const T0 = Date.now(), el = () => +((Date.now() - T0) / 1000).toFixed(1), out = {};
    const st = () => pg.evaluate(() => { const G = window.__tw; if (!G || !G.world) return null; return { cells: G.world.cells.size, on: !!(G.ui && G.ui.started && !G.paused), ld: G.world.status.loading, pl: G.plateau ? G.plateau.tiles.size : 0 }; }).catch(() => null);
    pg.goto(N.base + `?autostart=1&nosave=1&q=${opt('q', 'mid')}&plateau=${opt('plateau', '1')}&lat=${lat}&lon=${lon}`, { timeout: 600000 }).catch((e) => errs.push('goto ' + e.message));
    const mark = async (k, s) => { const m = await M(); out[k] = [el(), Math.round(m.task * 1000), Math.round(m.script * 1000), s && s.cells, s && s.pl]; };
    while (el() < +opt('secs', 150)) {
      await pg.waitForTimeout(150); const s = await st(); if (!s) continue;
      if (s.cells && !out.first) await mark('first', s);
      if (s.on && !out.play) { await mark('play', s); if (opt('prof')) { require('fs').writeFileSync(opt('prof') + '_' + run + '.cpuprofile', JSON.stringify((await cdp.send('Profiler.stop')).profile)); break; } }
      if (out.play && !out.cells && !s.ld) { await mark('cells', s); break; }
    }
    console.log(name, 'run', run, JSON.stringify(out), 'errors', errs.length, errs.slice(0, 2).join(' | '));
    await br.close(); N.close();
  }
  process.exit(0);
})();
