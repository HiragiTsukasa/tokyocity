// boots the PUBLISHED game on a phone viewport and travels to stations by the travel list's own call; prints where he stands. node livearrive.js <id,id,…>
const { chromium, devices } = require('playwright');
(async () => {
  const ids = process.argv[2].split(','), out = '/tmp/claude-0/s/543019230490/scratchpad/rel/v11/shots/';
  const b = await chromium.launch({ proxy: { server: process.env.HTTPS_PROXY }, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1 }); const pg = await ctx.newPage();
  let errs = 0, http = 0; const seen = new Set();
  pg.on('console', (m) => { if (m.type() == 'error') { errs++; console.log('[err]', m.text().slice(0, 300)); } });
  pg.on('pageerror', (e) => { errs++; console.log('[pageerror]', e.message); });
  pg.on('response', (r) => { const u = r.url(); if (/laxiel\.com/.test(u)) { const m = u.match(/\?v=(\d+)/); if (m) seen.add(m[1]); } if (r.status() >= 400) { http++; console.log('[http]', r.status(), u.slice(0, 140)); } });
  await pg.goto('https://laxiel.com/tokyo-walk/?nosave=1&autostart=1&q=low');
  const ready = () => pg.waitForFunction(() => { const G = window.__tw; return G && G.world && G.player && G.ui && !G.ui.busy && G.world.isReadyAt(G.player.pos.x, G.player.pos.z) && !G.paused; }, null, { timeout: 150000 });
  await ready(); await pg.waitForTimeout(3000);
  console.log('start', JSON.stringify(await pg.evaluate(() => ({ x: +window.__tw.player.pos.x.toFixed(2), z: +window.__tw.player.pos.z.toFixed(2) }))));
  for (const id of ids) {
    const t0 = Date.now();
    await pg.evaluate(async (id) => { const G = window.__tw; await G.ui.travelToStation(G.rail.byId(id)); }, id);
    await ready(); await pg.waitForTimeout(2500);
    const p = await pg.evaluate(() => { const G = window.__tw; return { x: +G.player.pos.x.toFixed(2), z: +G.player.pos.z.toFixed(2), yaw: +G.followCam.yaw.toFixed(3), blocked: G.world.isBlocked(G.player.pos.x, G.player.pos.z, 0.3, true, G.player.groundY) }; });
    console.log(id, JSON.stringify(p), 'seconds', ((Date.now() - t0) / 1000).toFixed(1));
    await pg.screenshot({ path: out + 'live_' + id + '.jpg', type: 'jpeg', quality: 70 });
    await pg.evaluate(() => { window.__tw.followCam.pitch = 0.95; }); await pg.waitForTimeout(700);
    await pg.screenshot({ path: out + 'live_' + id + '_down.jpg', type: 'jpeg', quality: 70 });
  }
  console.log('errors', errs, 'http>=400', http, 'versions seen', [...seen].join(','));
  await b.close();
})();
