// What the start on a slow link waits for. usage: SLOWCELL=4 node bootline.js [--kbps 1500] [--cpu 4] env ROOT
const { startNet } = require('./slownet.js'), { chromium, devices } = require('playwright'), a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
(async () => {
  const N = await startNet({ root: process.env.ROOT, kbps: +opt('kbps', 1500), rtt: 40 }), br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-proxy-server'] });
  const ctx = await br.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1, viewport: { width: 195, height: 422 } }), pg = await ctx.newPage(), cdp = await ctx.newCDPSession(pg);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: +opt('cpu', 4) });
  await pg.addInitScript(() => {
    const L = window.__L = [], s = () => +(performance.now() / 1000).toFixed(2); let seen = {};
    const wrap = (o, k, n) => { if (!o || !o[k]) return; const f = o[k]; o[k] = function (...x) { const t = s(), r = f.apply(this, x); if (r && r.then) r.then(() => L.push([s(), n + ' done, began ' + t])); else { const d = s() - t; if (d > 0.1) L.push([s(), n + ' took ' + d.toFixed(2)]); } return r; }; };
    const iv = setInterval(() => { const G = window.__tw; if (!G) return; const once = (k, f) => { if (!seen[k]) { seen[k] = 1; f(); } };
      if (G.world && G.world.onCellBuilt) once('w', () => { L.push([s(), 'world']); G.world.onCellBuilt((c) => L.push([s(), 'cell', c.gx + ',' + c.gy, Math.round(c.buildMs || 0)])); wrap(G.world, 'whenReadyAt', 'whenReadyAt'); });
      if (G.plateau) once('p', () => { L.push([s(), 'plateau']); wrap(G.plateau, 'whenSettled', 'plateau.settled'); }); if (G.props) once('r', () => { wrap(G.props, 'whenSettled', 'props.settled'); wrap(G.props, 'standing', 'props.standing'); });
      if (G.ui) once('u', () => { L.push([s(), 'ui']); wrap(G.ui, 'placePlayerNear', 'place'); wrap(G.ui, 'waitWorld', 'waitWorld'); });
      const lk = G.world && G.world._look; if (lk && lk.groundTex && lk.groundTex.image.width > 1) once('gt', () => L.push([s(), 'ground textures'])); if (lk && lk.facadeTex && lk.facadeTex.image.width > 1) once('ft', () => L.push([s(), 'facade textures']));
      if (G.renderer) { const P = G.renderer.info.programs, n = P.filter((p) => p.isReady && p.isReady()).length + '/' + P.length; if (n !== seen.pr) { seen.pr = n; L.push([s(), 'programs ' + n]); } }
      if (G.renderer) once('rr', () => { const f = G.renderer.render; let k = 0; G.renderer.render = function (...x) { const t = s(); f.apply(this, x); if (k++ < 4) L.push([s(), 'picture ' + k + ' began ' + t]); }; });
      if (G.ui && G.ui.started) once('s', () => L.push([s(), 'STARTED']));
      if (G.ui && G.ui.started && !G.paused) { clearInterval(iv); L.push([s(), 'PLAY']); } }, 20);
  });
  pg.goto(N.base + '?autostart=1&nosave=1&q=mid&plateau=1&lat=35.6814&lon=139.7656', { timeout: 200000 }).catch(() => {});
  await pg.waitForFunction(() => (window.__L || []).some((l) => l[1] === 'PLAY'), null, { timeout: 150000, polling: 500 });
  for (const l of await pg.evaluate(() => window.__L)) console.log(l.join('  ')); console.log(JSON.stringify(Object.fromEntries(Object.entries(N.by).map(([h, o]) => [h, [+(o.sent / 1048576).toFixed(2), o.req]])))); await br.close(); N.close(); process.exit(0);
})().catch((e) => { console.log('FAILED', e.message.slice(0, 300)); process.exit(1); });
