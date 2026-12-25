// what the longest main-thread tasks are: CPU profile of the start (and of a run), samples inside each long task grouped by function
// node prof.js --place tokyo --path marunouchi --dev iphone --q mid --cpu 1 --dist 300 [--plateau 1] [--base 1]
const G = require('/tmp/claude-0/s/543019230490/scratchpad/rp/tools/h.js'), { PAGE_HELP, PATHS } = require('/tmp/claude-0/s/543019230490/scratchpad/rp/tools/page.js'), PL = require('/tmp/claude-0/s/543019230490/scratchpad/rp/tools/places.js'), fs = require('fs');
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
const agg = (prof, off, tasks, n) => {
  const by = new Map(); for (const nd of prof.nodes) by.set(nd.id, nd); const par = new Map(); for (const nd of prof.nodes) for (const c of nd.children || []) par.set(c, nd.id);
  const T = []; let t = prof.startTime; for (let i = 0; i < prof.samples.length; i++) { t += prof.timeDeltas[i]; T.push(t); }
  const nm = (nd) => { const f = nd.callFrame; return (f.functionName || '(anon)') + '@' + f.url.replace(/^.*\//, '').replace(/\?.*/, '') + ':' + (f.lineNumber + 1); };
  const out = [];
  for (const [st, du] of tasks) {
    const s0 = (st / 1000 + off) * 1e6, s1 = s0 + du * 1000, self = new Map(), tot = new Map(); let cnt = 0;
    for (let i = 0; i < T.length; i++) { if (T[i] < s0 - 500 || T[i] > s1 + 500) continue; const dt = i + 1 < T.length ? Math.min(prof.timeDeltas[i + 1], s1 - T[i]) : 1000; if (dt <= 0) continue; cnt++; const nd = by.get(prof.samples[i]); const k = nm(nd); self.set(k, (self.get(k) || 0) + dt); const seen = new Set(); let q = nd.id; while (q !== undefined) { const kk = nm(by.get(q)); if (!seen.has(kk)) { seen.add(kk); tot.set(kk, (tot.get(kk) || 0) + dt); } q = par.get(q); } }
    const top = (m, k) => [...m.entries()].sort((x, y) => y[1] - x[1]).slice(0, k).map(([k2, v]) => k2 + ' ' + (v / 1000).toFixed(0));
    out.push({ at: st, dur: du, samples: cnt, self: top(self, n), total: top(tot, 14).filter((s) => !/^\((root|program)\)/.test(s)) });
  }
  return out;
};
(async () => {
  const place = opt('place', 'tokyo'), dev = opt('dev', 'iphone'), q = opt('q', 'mid'), cpu = +opt('cpu', 1);
  const H = await G.start({ mobile: dev !== 'desktop', dpr: 1 }), pg = H.page, cdp = H.cdp;
  try {
    await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 1000 });
    if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
    await pg.goto('about:blank');
    await cdp.send('Profiler.start');
    const [la, lo] = PL[place];
    await H.boot(`autostart=1&nosave=1&q=${q}&plateau=${opt('plateau', '1')}&lat=${la}&lon=${lo}${dev === 'saveroff' ? '&lite=0' : ''}`, 300000);
    await H.settle(240000, 4);
    let off = 0; for (let i = 0; i < 3; i++) { const p0 = await pg.evaluate(() => performance.now()); const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value])); const p1 = await pg.evaluate(() => performance.now()); off = m.Timestamp - (p0 + p1) / 2000; }
    let pr = (await cdp.send('Profiler.stop')).profile;
    const lt = await pg.evaluate(() => window.__rp.lt.slice().sort((a, b) => b[1] - a[1]));
    { // whole start: self time by file and function, inclusive time by function (idle and program left out)
      const by = new Map(); for (const nd of pr.nodes) by.set(nd.id, nd); const par = new Map(); for (const nd of pr.nodes) for (const c of nd.children || []) par.set(c, nd.id);
      const nm = (nd) => { const f = nd.callFrame; return (f.functionName || '(anon)') + '@' + f.url.replace(/^.*\//, '').replace(/\?.*/, '') + ':' + (f.lineNumber + 1); }, file = (nd) => nd.callFrame.url ? nd.callFrame.url.replace(/^.*\//, '').replace(/\?.*/, '') : nd.callFrame.functionName;
      const fs2 = new Map(), se = new Map(), to = new Map(); let sum = 0;
      for (let i = 0; i < pr.samples.length; i++) { const nd = by.get(pr.samples[i]), f0 = nd.callFrame.functionName; if (f0 === '(idle)' || f0 === '(program)' || f0 === '(root)') continue; const dt = Math.min(4000, i + 1 < pr.timeDeltas.length ? pr.timeDeltas[i + 1] : 1000) / 1000; sum += dt; fs2.set(file(nd), (fs2.get(file(nd)) || 0) + dt); se.set(nm(nd), (se.get(nm(nd)) || 0) + dt); const seen = new Set(); let q2 = nd.id; while (q2 !== undefined) { const k = nm(by.get(q2)); if (!seen.has(k)) { seen.add(k); to.set(k, (to.get(k) || 0) + dt); } q2 = par.get(q2); } }
      const top = (m, n) => [...m.entries()].sort((x, y) => y[1] - x[1]).slice(0, n).map(([k, v]) => k + ' ' + v.toFixed(0) + ' (' + (100 * v / sum).toFixed(0) + '%)');
      console.log('WHOLE START script ms', sum.toFixed(0));
      console.log('REAL BUILDINGS self:', [...se.entries()].filter(([k]) => /@(plateau|cutout)\.js/.test(k)).sort((x, y) => y[1] - x[1]).slice(0, 45).map(([k, v]) => k.replace('plateau.js', 'p').replace('cutout.js', 'c') + ' ' + v.toFixed(0)).join(' | ')); console.log('REAL BUILDINGS inclusive:', [...to.entries()].filter(([k]) => /@(plateau|cutout)\.js/.test(k)).sort((x, y) => y[1] - x[1]).slice(0, 45).map(([k, v]) => k.replace('plateau.js', 'p').replace('cutout.js', 'c') + ' ' + v.toFixed(0)).join(' | ')); console.log('by file:', top(fs2, 16).join(' | ')); console.log('self:', top(se, 40).join(' | ')); console.log('inclusive:', top(to, 60).join(' | '));
    }
    console.log('BOOT', place, dev, q, 'long tasks', lt.length, 'sum', lt.reduce((x, y) => x + y[1], 0));
    for (const r of agg(pr, off, lt.slice(0, +opt('n', 8)), 8)) console.log(JSON.stringify(r));
    const dist = +opt('dist', 0);
    if (dist > 0) {
      await pg.evaluate(PAGE_HELP); await pg.evaluate(() => { window.__rp.watch(); window.__rp.modReset(); window.__rp.keepFr = true; });
      await cdp.send('Profiler.start');
      await pg.evaluate(async ([P, dist]) => { const g = await import('./js/geo.js?' + (globalThis.VQ || 'v=4')); const pts = P.map((p) => { const w = g.lonLatToWorld(p[1], p[0]); return { x: w.x, z: w.z }; }); const a = pts[0], b = pts[1], l = Math.hypot(b.x - a.x, b.z - a.z), f = dist / l; window.__rp.go([a, { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f }], 4.2, 'forced'); }, [PATHS[opt('path', 'marunouchi')], dist]);
      await pg.waitForFunction(() => window.__rp.run.done, null, { timeout: 560000, polling: 500 });
      pr = (await cdp.send('Profiler.stop')).profile;
      const l2 = await pg.evaluate(() => window.__rp.lt.slice().sort((a, b) => b[1] - a[1]));
      const sum = await pg.evaluate(() => window.__rp.sum());
      console.log('RUN', dist, 'long tasks', l2.length, 'sum', l2.reduce((x, y) => x + y[1], 0), JSON.stringify(sum.frames), JSON.stringify(sum.mod));
      for (const r of agg(pr, off, l2.slice(0, +opt('n', 8)), 8)) console.log(JSON.stringify(r));
    }
  } catch (e) { console.log('FAILED', e.message.slice(0, 400), H.errs().slice(0, 3)); }
  await H.close(); process.exit(0);
})();
