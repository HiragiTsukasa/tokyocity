// Does a trip end where it would with everything around loaded? node spots.js [ids of stations …]   (env ROOT)
const { startNet } = require('./slownet.js'), { chromium, devices } = require('playwright');
(async () => {
  const N = await startNet({ root: process.env.ROOT, kbps: 200000, rtt: 20 }), br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-proxy-server'] });
  const ctx = await br.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1, viewport: { width: 195, height: 422 } }), pg = await ctx.newPage(), errs = [];
  pg.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message)); pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
  pg.goto(N.base + '?autostart=1&nosave=1&q=low&plateau=' + (process.env.PL || '0') + '&lat=35.6812&lon=139.7671').catch(() => {});
  await pg.waitForFunction(() => window.__tw && window.__tw.ui && window.__tw.ui.started && !window.__tw.paused, null, { timeout: 120000 });
  for (const id of process.argv.slice(2)) {
    const t0 = Date.now(), r = await pg.evaluate(async (id) => {
      const G = window.__tw, ui = G.ui, w = G.world, isPt = id.includes(','); let s;
      if (isPt) { const g = await import('./js/geo.js?' + (globalThis.VQ || 'v=4')), [la, lo] = id.split(',').map(Number), p = g.lonLatToWorld(lo, la); s = { x: p.x, z: p.z }; } else s = G.rail.byId(id);
      if (!s) return null;
      const look = isPt ? ui._pointSpot : ui._streetSpot; let sure = null, first = 0, cells0 = 0; const orig = ui._streetSpot.bind(ui);
      ui._streetSpot = (...a) => { const o = orig(...a); if (!first++) { sure = o && o.sure; cells0 = w.cells.size; } return o; };
      const t = performance.now(), ok = isPt ? await ui.travelToPoint(s) : await ui.travelToStation(s); const ms = performance.now() - t, cells = w.cells.size; delete ui._streetSpot;
      const a = { x: G.player.pos.x, z: G.player.pos.z }, c0 = w.collide(a.x, a.z, 0.35), pushed = +Math.hypot(c0.x - a.x, c0.z - a.z).toFixed(2), real = G.plateau ? G.plateau.stats.shown : 0;
      const e = performance.now(); while (performance.now() - e < 60000 && (w.status.loading || !w._arrived(s.x, s.z) || (G.plateau && G.plateau.enabled && !G.plateau._settledAt(a.x, a.z)))) { await new Promise((q) => setTimeout(q, 200)); }
      const c1 = w.collide(a.x, a.z, 0.35), pushedLater = +Math.hypot(c1.x - a.x, c1.z - a.z).toFixed(2), f = isPt ? ui._pointSpot(s.x, s.z) : ui._streetSpot(s.x, s.z);
      return { li: w._linger.map((l) => [Math.round(l.x - a.x), Math.round(l.z - a.z), Math.round((l.until - performance.now()) / 1000)].join('/')), wa: w._waiters.map((l) => [Math.round(l.x - a.x), Math.round(l.z - a.z), l.reach].join('/')), end: w.cells.size, ok, pushed, pushedLater, sure, cells0, cells, ms: Math.round(ms), dist: +Math.hypot(a.x - s.x, a.z - s.z).toFixed(1), off: f ? +Math.hypot(a.x - f.x, a.z - f.z).toFixed(2) : null };
    }, id).catch((e) => ({ err: e.message.slice(0, 200) }));
    console.log(id, JSON.stringify(r), ((Date.now() - t0) / 1000).toFixed(0) + ' s');
  }
  console.log('errors', JSON.stringify(errs.slice(0, 4))); await br.close(); N.close(); process.exit(0);
})();
