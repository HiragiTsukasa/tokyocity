// When does what happen during the start (or a trip)? usage: node timeline.js <name> [--place tokyo] [--kbps 200000] [--cpu 1] [--plateau 1] [--secs 60]   env ROOT
const { startNet } = require('/tmp/claude-0/s/543019230490/scratchpad/cw/tools/slownet.js'), { chromium, devices } = require('playwright'), PL = Object.assign({}, require('/tmp/claude-0/s/543019230490/scratchpad/tw/tools/places.js'), require('/tmp/claude-0/s/543019230490/scratchpad/rp/tools/places.js'));
const a = process.argv.slice(2), name = a[0], opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
(async () => {
  const [lat, lon] = PL[opt('place', 'tokyo')], N = await startNet({ root: process.env.ROOT, kbps: +opt('kbps', 200000), rtt: 40 });
  const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-proxy-server'] });
  const ctx = await br.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1, viewport: { width: 195, height: 422 } }), pg = await ctx.newPage(), errs = [];
  pg.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message)); pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
  const cdp = await ctx.newCDPSession(pg); if (+opt('cpu', 1) > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: +opt('cpu', 1) });
  await pg.addInitScript(() => {
    const L = window.__log = [], t = () => Math.round(performance.now()), say = (k, v) => L.push([t(), k, v]);
    let had = null; const wait = setInterval(() => {
      const G = window.__tw; if (!G || !G.world) return;
      if (!had) { had = {}; say('world', ''); const w = G.world;
        w.onCellBuilt((c) => say('cell', w.cells.size + ' (' + Math.round(c.buildMs) + ' ms)'));
        if (w._onBuilder) { const f = w._onBuilder.bind(w); w.link.say = (m) => { if (m.type === 'cell') say('arrives', Math.round(m.cell.buildMs)); else if (m.type === 'places') say('map tile', ''); else if (m.type === 'ground') say('geoid', ''); f(m); }; }
        const ui = G.ui, sb = ui.setBoot.bind(ui); ui.setBoot = (s, p) => { say('boot', s); sb(s, p); }; const bp = ui.beginPlay.bind(ui); ui.beginPlay = () => { say('PLAY', w.cells.size); bp(); }; }
      const st = { ld: G.world.status.loading, dem: G.terrain ? (G.terrain.busy ? 'busy' : 'idle') : '', pl: G.plateau && G.plateau.status ? JSON.stringify([G.plateau.status.loading, G.plateau._shown && G.plateau._shown.size]) : '' };
      const s = JSON.stringify(st); if (s !== had.s) { had.s = s; say('state', s); }
    }, 30);
  });
  await pg.goto(N.base + `?autostart=1&nosave=1&q=${opt('q', 'mid')}&plateau=${opt('plateau', '1')}&lat=${lat}&lon=${lon}`, { timeout: 600000 });
  const T0 = Date.now(); let L = [];
  while (Date.now() - T0 < +opt('secs', 60) * 1000) { await pg.waitForTimeout(300); L = await pg.evaluate(() => window.__log); if (L.some((e) => e[1] === 'PLAY')) { await pg.waitForTimeout(1500); L = await pg.evaluate(() => window.__log); break; } }
  const res = await pg.evaluate(() => performance.getEntriesByType('resource').filter((r) => /\.js|dem\.json/.test(r.name)).map((r) => [r.name.replace(/^.*\//, '').replace(/\?.*/, ''), Math.round(r.startTime), Math.round(r.responseEnd)]));
  console.log(name); for (const e of L) console.log(String(e[0]).padStart(7), e[1].padEnd(9), e[2]);
  console.log('scripts', res.map((r) => r.join(' ')).join('; '));
  console.log('errors', errs.length, errs.slice(0, 3).join(' | '));
  await br.close(); N.close(); process.exit(0);
})();
