// p.js <script.js> <lat,lon | x:z> [args…] [--mobile] [--q mid] [--plateau 1] [--w 860 --h 520]: boots at a place, installs page.js, runs module.exports = async (H, page, u, args)
const fs = require('fs'), path = require('path');
const S = '/tmp/claude-0/s/543019230490/scratchpad', { start } = require(S + '/gate/tools/g.js');
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; }, flag = (k) => a.includes('--' + k);
const toLL = (x, z) => { return [35.6812 - z / 110953.1, 139.7671 + x / 90525.2]; };
(async () => {
  let pl = a[1]; pl = pl.includes(':') ? toLL(...pl.split(':').map(Number)) : pl.split(',').map(Number);
  const mobile = flag('mobile');
  const H = await start({ root: opt('root', undefined), mobile, dpr: +opt('dpr', 1), viewport: mobile ? undefined : { width: +opt('w', 860), height: +opt('h', 520) }, init: fs.readFileSync(S + '/gate/tools/page_helpers.js', 'utf8') + fs.readFileSync(S + '/rw/tools/page.js', 'utf8') });
  try {
    await H.boot(`autostart=1&nosave=1&q=${opt('q', 'mid')}&plateau=${opt('plateau', '1')}&lite=${opt('lite', '1')}&lat=${pl[0]}&lon=${pl[1]}`, 300000);
    await H.page.evaluate(() => { const R = window.__tw.renderer, r0 = R.render.bind(R); window.__noR = true; R.render = (s, c) => { if (window.__noR) { s.updateMatrixWorld(); c.updateMatrixWorld(); } else r0(s, c); }; });
    const settled = await H.settle(180000, 3); await H.page.evaluate(() => { window.__noR = false; }); await H.page.waitForTimeout(1500);
    const u = { S, opt, flag, toLL, settled, shots: S + '/sfl/shots/',
      /** the ordinary third-person view: player at x, z with feet near y, heading yaw */
      view: async (file, x, z, yaw, y, pitch = 0.2, dist = 5.4, wait = 3) => { const r = await H.page.evaluate(([x, z, yaw, y, pitch, dist]) => { const G = window.__tw; G.player.teleport(x, z, yaw, y === null ? undefined : y); G.followCam.pitch = pitch; G.followCam.dist = dist; G.followCam.yaw = yaw; G.followCam.snap(); if (!window.__cnt) { window.__cnt = 1; const R = G.renderer, r0 = R.render.bind(R); R.render = (s, c) => { r0(s, c); window.__frames = (window.__frames || 0) + 1; }; } window.__frames = 0; return [G.player.pos.x, G.player.groundY, G.player.pos.z].map((v) => +v.toFixed(2)); }, [x, z, yaw, y === undefined ? null : y, pitch, dist]);
        for (let w = 0; w < 80; w++) { await H.page.waitForTimeout(120); if ((await H.page.evaluate(() => window.__frames)) >= wait) break; } await H.shot(S + '/sfl/shots/' + file); return r; },
      /** a free camera */
      cam: async (file, ex, ey, ez, tx, ty, tz) => { await H.page.evaluate(([ex, ey, ez, tx, ty, tz]) => { const G = window.__tw; if (!window.__cu) window.__cu = G.followCam.update.bind(G.followCam); G.followCam.update = () => { G.camera.position.set(ex, ey, ez); G.camera.up.set(0, 1, 0); G.camera.lookAt(tx, ty, tz); }; if (!window.__cnt) { window.__cnt = 1; const R = G.renderer, r0 = R.render.bind(R); R.render = (s, c) => { r0(s, c); window.__frames = (window.__frames || 0) + 1; }; } window.__frames = 0; }, [ex, ey, ez, tx, ty, tz]); for (let w = 0; w < 80; w++) { await H.page.waitForTimeout(120); if ((await H.page.evaluate(() => window.__frames)) >= 3) break; } await H.shot(S + '/sfl/shots/' + file); await H.page.evaluate(() => { window.__tw.followCam.update = window.__cu; }); },
    };
    await require(path.resolve(a[0]))(H, H.page, u, a.slice(2));
  } catch (e) { console.log('EXC', e.stack ? e.stack.slice(0, 900) : e); }
  console.log('errors', H.errs().length, H.errs().slice(0, 4).join(' | '));
  await H.close(); process.exit(0);
})();
