// the PUBLISHED game without the test's automatic start: does the start button come, and does a click start the game? (desktop and phone)
const { chromium, devices } = require('playwright');
(async () => {
  const out = '/tmp/claude-0/s/543019230490/scratchpad/rally/r2/shots/';
  const b = await chromium.launch({ proxy: { server: process.env.HTTPS_PROXY }, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  for (const kind of ['desktop', 'phone']) {
    const ctx = await b.newContext(kind === 'phone' ? { ...devices['iPhone 13'], deviceScaleFactor: 1 } : { viewport: { width: 960, height: 600 } });
    const pg = await ctx.newPage(); const t0 = Date.now(); let seen = null, s = '';
    pg.on('pageerror', (e) => console.log(kind, '[pageerror]', e.message.slice(0, 160)));
    await pg.goto('https://laxiel.com/tokyo-walk/?dense=1&lat=35.6595&lon=139.7005');
    for (let i = 0; i < 40; i++) { await pg.waitForTimeout(2000); s = await pg.evaluate(() => [...document.querySelectorAll('#start-btns button')].map((b) => b.id + ':' + b.className.replace(/\s+/g, '.') + ':' + (b.offsetParent ? 'shown' : 'not') + ':' + b.textContent.trim().slice(0, 14)).join(' | ')); if (s !== seen) { console.log(kind, ((Date.now() - t0) / 1000).toFixed(0) + 's', s); seen = s; } if (/:shown:/.test(s)) break; }
    const ok = await pg.evaluate(() => { const b = [...document.querySelectorAll('#start-btns button')].find((b) => b.offsetParent); if (b) { b.click(); return b.id; } return null; });
    console.log(kind, 'clicked', ok);
    if (ok) await pg.waitForFunction(() => { const G = window.__tw; return G && G.world && G.player && G.world.isReadyAt(G.player.pos.x, G.player.pos.z) && !G.paused; }, null, { timeout: 60000 }).then(() => console.log(kind, 'game running after', ((Date.now() - t0) / 1000).toFixed(0), 's'), () => console.log(kind, 'game did NOT start'));
    await pg.screenshot({ path: out + 'title_' + kind + '.jpg', type: 'jpeg', quality: 60 }); await ctx.close();
  }
  await b.close();
})();
