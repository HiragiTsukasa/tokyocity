// runs traffic.update in chunks and, when one does not come back, stops the script and prints where it is
const { args, boot } = require('./lib.js'); const o = args(process.argv);
(async () => {
  const H = await boot(o.pos[0], o), cdp = H.cdp; let where = null;
  cdp.on('Debugger.paused', async (e) => { where = e; });
  await cdp.send('Debugger.enable');
  await H.page.evaluate(async () => { const G = window.__tw, T = G.traffic, P = G.props; G.noRender = true; window.__up = T.update.bind(T); T.update = () => {}; for (let i = 0; i < 100 && (P.queue.length || P._job); i++) await new Promise((r) => setTimeout(r, 100)); window.__left = [P.queue.length, P._job ? 1 : 0]; T.reset(); }); console.log('left in the queue', JSON.stringify(await H.page.evaluate(() => window.__left)));
  const N = +o.opt('n', 400);
  for (let k = 0; k < N; k++) {
    let done = false; const p = H.page.evaluate(() => { const t = performance.now(); let m = 0; for (let f = 0; f < 60; f++) { const a = performance.now(); window.__up(1 / 60); m = Math.max(m, performance.now() - a); } return m; }).then((m) => { done = true; if (m > 100) console.log('chunk', k, 'longest step', m.toFixed(0), 'ms'); }, (e) => { done = true; console.log('err', e.message.slice(0, 200)); });
    for (let i = 0; i < 200 && !done; i++) await new Promise((r) => setTimeout(r, i < 20 ? 5 : 100));
    if (!done) {
      console.log('chunk', k, 'does not come back'); await cdp.send('Debugger.pause'); await new Promise((r) => setTimeout(r, 1500));
      if (where) for (const f of where.callFrames.slice(0, 8)) console.log('   ', f.functionName, f.url.split('/').pop(), f.location.lineNumber + 1, f.location.columnNumber);
      if (where) { for (const f of where.callFrames.slice(0, 3)) for (const s of f.scopeChain.slice(0, 3)) { if (s.type === 'global' || !s.object.objectId) continue; const r = await cdp.send('Runtime.getProperties', { objectId: s.object.objectId, ownProperties: true }); console.log('      ', f.functionName, s.type, r.result.slice(0, 40).map((q) => q.name + '=' + (q.value ? q.value.value !== undefined ? q.value.value : q.value.description : '?')).join(' ').slice(0, 900)); } }
      process.exit(0);
    }
  }
  console.log('no hang in', N * 60, 'steps; errors', H.errs().length); await H.close();
})();
