// thread time (CPU, not wall clock) of the real-building code during a start in the browser, from a trace: ROOT=… node thr.js --places tokyo[,shibuya]
const G = require('/tmp/claude-0/s/543019230490/scratchpad/rp/tools/h.js'), PL = require('/tmp/claude-0/s/543019230490/scratchpad/rp/tools/places.js');
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
(async () => {
  for (const p of opt('places', 'tokyo').split(',')) {
    const H = await G.start({ mobile: true, dpr: 1, viewport: { width: 195, height: 332 } }), pg = H.page, cdp = H.cdp;
    try {
      await H.ctx.addInitScript(() => {
        const iv = setInterval(() => {
          const P = window.__tw && window.__tw.plateau; if (!P || !P._refreshWalls || P.__w) return; P.__w = 1; clearInterval(iv);
          for (const f of ['update', '_refreshWalls', '_survey', '_seat', '_applyStep']) { const g = P[f]; if (!g) continue; P[f] = function (...v) { performance.mark('A:' + f); const r = g.apply(this, v); performance.mark('B:' + f); return r; }; }
          window.__long = [];
        }, 5);
      });
      const ev = []; cdp.on('Tracing.dataCollected', (d) => { for (const e of d.value) if (e.cat && e.cat.includes('blink.user_timing') && /^[AB]:/.test(e.name) || e.name === 'RunTask' || e.name === 'ThreadControllerImpl::RunTask') ev.push(e); });
      await cdp.send('Tracing.start', { traceConfig: { includedCategories: ['blink.user_timing'], recordMode: 'recordContinuously' }, transferMode: 'ReportEvents' });
      const [la, lo] = PL[p]; await H.boot(`autostart=1&nosave=1&q=${opt('q', 'mid')}&plateau=1&lat=${la}&lon=${lo}`, 300000); await H.settle(240000, 4);
      const done = new Promise((r) => cdp.once('Tracing.tracingComplete', r)); await cdp.send('Tracing.end'); await done;
      const R = {}, S = {}; ev.sort((x, y) => x.ts - y.ts); let tts = 0;
      for (const e of ev) { const m = /^([AB]):(.*)$/.exec(e.name); if (!m) continue; if (e.tts) tts++; const t = e.tts || e.ts; if (m[1] === 'A') (S[m[2]] || (S[m[2]] = [])).push(t); else { const s = S[m[2]].pop(), q = R[m[2]] || (R[m[2]] = { n: 0, ms: 0, max: 0 }); q.n++; q.ms += (t - s) / 1000; q.max = Math.max(q.max, (t - s) / 1000); } }
      console.log(p, 'marks', ev.length, 'with thread time', tts, '|', Object.entries(R).map(([k, v]) => `${k} ${v.n}× ${v.ms.toFixed(0)} ms, longest ${v.max.toFixed(0)}`).join(' | '), '| errors', H.errs().length);
    } catch (e) { console.log('FAILED', p, e.message.slice(0, 300)); }
    await H.close();
  }
  process.exit(0);
})();
