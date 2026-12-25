// main-thread tasks by their own CPU time (robust against a busy machine): node trace.js --place tokyo --path marunouchi --dev iphone --q mid --dist 300
const G = require('./h.js'), { PAGE_HELP, PATHS } = require('./page.js'), PL = require('./places.js'), fs = require('fs');
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
const analyse = (file, label) => {
  const ev = JSON.parse(fs.readFileSync(file)).traceEvents, nm = {}; for (const e of ev) if (e.ph === 'M' && e.name === 'thread_name') nm[e.pid + '/' + e.tid] = e.args.name;
  // the renderer main thread with the most script
  const cnt = {}; for (const e of ev) if (e.name === 'FireAnimationFrame' || e.name === 'FunctionCall') { const k = e.pid + '/' + e.tid; if (nm[k] === 'CrRendererMain') cnt[k] = (cnt[k] || 0) + 1; }
  const main = Object.keys(cnt).sort((x, y) => cnt[y] - cnt[x])[0]; if (!main) { console.log(label, 'no main thread', Object.values(nm).slice(0, 10)); return; }
  const E = ev.filter((e) => e.pid + '/' + e.tid === main && e.ph === 'X');
  let tasks = E.filter((e) => /RunTask$/.test(e.name)); const has = tasks.filter((t) => t.tdur !== undefined).length;
  tasks.sort((x, y) => (y.tdur || 0) - (x.tdur || 0));
  const T = tasks.map((t) => (t.tdur || 0) / 1000), W = tasks.map((t) => t.dur / 1000);
  const n = (l) => T.filter((x) => x > l).length;
  const gc = E.filter((e) => /^(MajorGC|MinorGC|V8\.GC)/.test(e.name));
  const g = {}; for (const e of gc) { const o = g[e.name] || (g[e.name] = [0, 0, 0]); o[0]++; o[1] += (e.tdur || e.dur) / 1000; o[2] = Math.max(o[2], (e.tdur || e.dur) / 1000); }
  console.log(JSON.stringify({ label, tasks: tasks.length, withCpu: has, cpuTotal: Math.round(T.reduce((x, y) => x + y, 0)), wallTotal: Math.round(W.reduce((x, y) => x + y, 0)), over16: n(16), over33: n(33), over50: n(50), over100: n(100), over200: n(200), top: T.slice(0, 12).map((x) => +x.toFixed(1)), topWall: W.slice().sort((x, y) => y - x).slice(0, 5).map(Math.round), gc: Object.fromEntries(Object.entries(g).sort((x, y) => y[1][1] - x[1][1]).slice(0, 5).map(([k, v]) => [k, [v[0], +v[1].toFixed(1), +v[2].toFixed(1)]])) }));
  for (const t of tasks.slice(0, +opt('n', 8))) {
    const kids = E.filter((e) => e !== t && e.ts >= t.ts && e.ts + e.dur <= t.ts + t.dur + 1 && (e.tdur || 0) > 2000).sort((x, y) => y.tdur - x.tdur).slice(0, 5).map((e) => { const d = (e.args && (e.args.data || e.args)) || {}; return e.name + (d.functionName ? ' ' + d.functionName + '@' + String(d.url || '').replace(/^.*\//, '').replace(/\?.*/, '') + ':' + d.lineNumber : d.url ? ' ' + String(d.url).replace(/^.*\//, '') : '') + ' ' + (e.tdur / 1000).toFixed(0); });
    console.log('   ', (t.tdur / 1000).toFixed(1) + ' ms cpu', (t.dur / 1000).toFixed(0) + ' ms wall', '|', kids.join(' | '));
  }
};
(async () => {
  const place = opt('place', 'tokyo'), dev = opt('dev', 'iphone'), q = opt('q', 'mid'), cats = ['toplevel', 'devtools.timeline', 'disabled-by-default-devtools.timeline', 'v8', 'devtools.timeline.v8'];
  const H = await G.start({ mobile: dev !== 'desktop', dpr: 1 }), pg = H.page, S = '/tmp/claude-0/s/543019230490/scratchpad/fl/out/', tag = place + '_' + dev + '_' + q + '_' + (process.env.ROOT || '').replace(/^.*\//, '');
  try {
    const [la, lo] = PL[place];
    await H.browser.startTracing(pg, { path: S + 'trace_boot_' + tag + '.json', categories: cats });
    await H.boot(`autostart=1&nosave=1&q=${q}&plateau=${opt('plateau', '1')}&lat=${la}&lon=${lo}${dev === 'saveroff' ? '&lite=0' : ''}`, 300000); await H.settle(240000, 4);
    await H.browser.stopTracing(); analyse(S + 'trace_boot_' + tag + '.json', 'boot ' + tag); fs.unlinkSync(S + 'trace_boot_' + tag + '.json');
    const dist = +opt('dist', 0);
    if (dist > 0) {
      await pg.evaluate(PAGE_HELP); await pg.evaluate(() => { window.__rp.watch(); window.__rp.modReset(); window.__rp.keepFr = true; });
      await H.browser.startTracing(pg, { path: S + 'trace_run_' + tag + '.json', categories: cats });
      await pg.evaluate(async ([P, dist]) => { const g = await import('./js/geo.js?' + (globalThis.VQ || 'v=4')); const pts = P.map((p) => { const w = g.lonLatToWorld(p[1], p[0]); return { x: w.x, z: w.z }; }); const a = pts[0], b = pts[1], l = Math.hypot(b.x - a.x, b.z - a.z), f = dist / l; window.__rp.go([a, { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f }], 4.2, 'forced'); }, [PATHS[opt('path', 'marunouchi')], dist]);
      await pg.waitForFunction(() => window.__rp.run.done, null, { timeout: 560000, polling: 500 });
      await H.browser.stopTracing(); analyse(S + 'trace_run_' + tag + '.json', 'run ' + dist + ' m ' + tag); fs.unlinkSync(S + 'trace_run_' + tag + '.json');
      console.log(JSON.stringify(await pg.evaluate(() => { const s = window.__rp.sum(), w = window.__tw.world; return { mod: s.mod, frames: s.frames, run: { notReady: window.__rp.run.notReady, lowQ: window.__rp.run.lowQ, jumps: window.__rp.run.jumps, below: window.__rp.run.below }, build: w.stats, ts: w.terrainStats }; })));
    }
  } catch (e) { console.log('FAILED', e.message.slice(0, 400), H.errs().slice(0, 3)); }
  await H.close(); process.exit(0);
})();
