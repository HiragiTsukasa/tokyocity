// boots the PUBLISHED game at the scramble crossing with the switch ?dense=1 on a phone viewport: are the dense files served, do the dressed buildings stand, any error?  node livedense.js [extra query]
const { chromium, devices } = require('playwright');
(async () => {
  const out = '/tmp/claude-0/s/543019230490/scratchpad/rel/v12/shots/', extra = process.argv[2] || '&dense=1';
  const b = await chromium.launch({ proxy: { server: process.env.HTTPS_PROXY }, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1 }); const pg = await ctx.newPage();
  let errs = 0, http = 0; const seen = new Set(), dense = [];
  pg.on('console', (m) => { if (m.type() == 'error') { errs++; console.log('[err]', m.text().slice(0, 300)); } });
  pg.on('pageerror', (e) => { errs++; console.log('[pageerror]', e.message); });
  pg.on('response', (r) => { const u = r.url(); if (/laxiel\.com/.test(u)) { const m = u.match(/\?v=(\d+)/); if (m) seen.add(m[1]); if (/dense/.test(u.replace(/\?.*/, ''))) dense.push(r.status() + ' ' + u.replace(/^.*tokyo-walk\//, '')); } if (r.status() >= 400) { http++; console.log('[http]', r.status(), u.slice(0, 140)); } });
  await pg.goto('https://laxiel.com/tokyo-walk/?nosave=1&autostart=1&q=mid&lat=35.6595&lon=139.7005' + extra);
  await pg.waitForFunction(() => { const G = window.__tw; return G && G.world && G.player && G.ui && !G.ui.busy && G.world.isReadyAt(G.player.pos.x, G.player.pos.z) && !G.paused; }, null, { timeout: 150000 });
  let st = null; for (let i = 0; i < 60; i++) { await pg.waitForTimeout(2000); st = await pg.evaluate(() => { const G = window.__tw, h = G.scene.getObjectByName('dense'); return { holder: !!h, kids: h ? h.children.length : 0, programs: G.renderer.info.programs.length, calls: G.renderer.info.render.calls, tris: G.renderer.info.render.triangles, x: +G.player.pos.x.toFixed(1), z: +G.player.pos.z.toFixed(1) }; }); if (st.kids > 0 || extra.indexOf('dense') < 0) { if (i >= 3) break; } }
  console.log('state', JSON.stringify(st)); console.log('dense files', dense.length, dense.join(' | '));
  await pg.waitForTimeout(1500); await pg.screenshot({ path: out + 'live_dense' + (extra.indexOf('dense') < 0 ? '_off' : '_on') + '.jpg', type: 'jpeg', quality: 72 });
  console.log('errors', errs, 'http>=400', http, 'versions seen', [...seen].join(','));
  await b.close();
})();
