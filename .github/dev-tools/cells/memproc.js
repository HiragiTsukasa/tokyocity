// Memory of the whole page, workers included: private memory of the renderer process, and of every JS heap in it (page and workers) after a garbage collection,
// at the start and after each of 8 fast travels (the same as gate/tools/t_mem.js). usage: node memproc.js <name> [--travels 8] [--q mid] [--dev mobile]   env ROOT
const { start } = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), { flows, HELPERS } = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/flows.js'), fs = require('fs');
const a = process.argv.slice(2), name = a[0], opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
const MB = (b) => +(b / 1048576).toFixed(1);
(async () => {
  const mobile = opt('dev', 'mobile') === 'mobile', H = await start({ mobile, init: HELPERS, viewport: mobile ? undefined : { width: 960, height: 540 } }), pg = H.page, F = flows(H, mobile), rows = [];
  const br = H.browser || pg.context().browser(), bs = await br.newBrowserCDPSession(), W = new Map(); let seq = 0; const waits = new Map();
  H.cdp.on('Target.attachedToTarget', (e) => { if (e.targetInfo.type === 'worker') W.set(e.sessionId, e.targetInfo.url.replace(/^.*\//, '').replace(/\?.*/, '') || 'blob'); });
  H.cdp.on('Target.detachedFromTarget', (e) => W.delete(e.sessionId));
  H.cdp.on('Target.receivedMessageFromTarget', (e) => { const m = JSON.parse(e.message); if (waits.has(m.id)) { waits.get(m.id)(m.result || {}); waits.delete(m.id); } });
  await H.cdp.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: false });
  const ask = (s, method) => new Promise((r) => { const id = ++seq; waits.set(id, r); H.cdp.send('Target.sendMessageToTarget', { sessionId: s, message: JSON.stringify({ id, method }) }).catch(() => r({})); setTimeout(() => { if (waits.has(id)) { waits.delete(id); r({}); } }, 60000); });
  const priv = (pid) => { try { const t = fs.readFileSync('/proc/' + pid + '/smaps_rollup', 'utf8'), g = (k) => +(new RegExp('^' + k + ':\\s+(\\d+)', 'm').exec(t) || [0, 0])[1]; return Math.round((g('Private_Dirty') + g('Private_Clean')) / 1024); } catch (e) { return 0; } };
  const measure = async (label) => {
    await pg.waitForTimeout(800);
    await H.cdp.send('HeapProfiler.collectGarbage'); for (const s of W.keys()) await ask(s, 'HeapProfiler.collectGarbage');
    await pg.waitForTimeout(500);
    const h = await H.cdp.send('Runtime.getHeapUsage'), r = { label, page: [MB(h.usedSize), MB(h.backingStorageSize || 0)] }; let sum = h.usedSize + (h.backingStorageSize || 0);
    for (const [s, n] of W) { const u = await ask(s, 'Runtime.getHeapUsage'); r[n.replace('.js', '')] = [MB(u.usedSize || 0), MB(u.backingStorageSize || 0)]; sum += (u.usedSize || 0) + (u.backingStorageSize || 0); }
    r.sum = MB(sum);
    const P = (await bs.send('SystemInfo.getProcessInfo')).processInfo; r.renderer = Math.max(...P.filter((p) => p.type === 'renderer').map((p) => priv(p.id))); r.gpu = Math.max(...P.filter((p) => p.type === 'GPU').map((p) => priv(p.id)));
    r.cells = await pg.evaluate(() => window.__tw.world.cells.size);
    rows.push(r); console.log(name, JSON.stringify(r));
  };
  try {
    await H.boot(`autostart=1&nosave=1&q=${opt('q', 'mid')}&lite=0`); await H.settle(240000, 5); await measure('start');
    const places = ['shinjuku', 'shibuya', 'setagaya', 'tokyo'];
    for (let i = 0; i < +opt('travels', 8); i++) {
      const id = places[i % 4];
      await F.openMenu('travel'); await pg.fill('#travel-filter', id === 'tokyo' ? 'toukyou' : id); await pg.waitForTimeout(400); await F.press(`#travel-list [data-st="${id}"]`);
      await F.tripDone(); await H.settle(240000, 5); await measure(i + 1 + ' ' + id);
    }
    const last = rows.slice(-4), mean = (f) => +(last.reduce((s, r) => s + f(r), 0) / last.length).toFixed(1);
    console.log(name, 'mean of the last four:', JSON.stringify({ heaps: mean((r) => r.sum), page: mean((r) => r.page[0] + r.page[1]), renderer: mean((r) => r.renderer), gpu: mean((r) => r.gpu) }), 'errors', H.log.errors.length, H.log.errors.slice(0, 2));
  } catch (e) { console.log(name, 'FAILED', e.message.slice(0, 300), H.log.errors.slice(0, 3)); }
  await H.close(); process.exit(0);
})();
