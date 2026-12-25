// What a trip on a slow link waits for: cells as they come in, the waits of the UI. usage: SLOWCELL=4 node tripline.js [--kbps 1500] [--cpu 4] env ROOT
const { startNet } = require('./slownet.js'), { chromium, devices } = require('playwright'), a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
(async () => {
  const N = await startNet({ root: process.env.ROOT, kbps: 200000, rtt: 120 }), br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-proxy-server'] });
  const ctx = await br.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1, viewport: { width: 195, height: 422 } }), pg = await ctx.newPage(), cdp = await ctx.newCDPSession(pg);
  await pg.goto(N.base + '?autostart=1&nosave=1&q=mid&plateau=1&lat=35.6814&lon=139.7656'); await pg.waitForFunction(() => { const G = window.__tw; return G && G.ui && G.ui.started && !G.paused && !G.world.status.loading; }, null, { timeout: 120000 }); await pg.waitForTimeout(8000);
  N.rate(+opt('kbps', 1500)); await cdp.send('Emulation.setCPUThrottlingRate', { rate: +opt('cpu', 4) });
  const out = await pg.evaluate(async () => {
    const G = window.__tw, W = G.world, L = [], t0 = performance.now(), s = () => +((performance.now() - t0) / 1000).toFixed(2);
    W.onCellBuilt((c) => L.push([s(), 'cell', c.gx + ',' + c.gy, Math.round(c.buildMs || 0)]));
    const wrap = (o, k, n) => { const f = o[k]; o[k] = function (...x) { const t = s(), r = f.apply(this, x); if (r && r.then) { r.then(() => L.push([s(), n + ' done, began ' + t])); } else { const d = s() - t; if (d > 0.05) L.push([s(), n + ' took ' + d.toFixed(2)]); } return r; }; };
    wrap(W, 'whenReadyAt', 'whenReadyAt'); wrap(G.plateau, 'whenSettled', 'plateau.settled'); wrap(G.props, 'whenSettled', 'props.settled'); wrap(G.ui, '_streetSpot', 'streetSpot'); wrap(G.ui, 'placePlayerNear', 'place'); wrap(G.props, 'standing', 'props.standing'); wrap(G.props, '_step', 'props step'); wrap(W, '_take', 'take');
    const g = await import('./js/geo.js?v=5'), w = g.lonLatToWorld(139.7005, 35.6595); await G.ui.travelToPoint({ x: w.x, z: w.z }); L.push([s(), 'arrived']); return L;
  });
  for (const l of out) console.log(l.join('  ')); await br.close(); N.close(); process.exit(0);
})().catch((e) => { console.log('FAILED', e.message.slice(0, 300)); process.exit(1); });
