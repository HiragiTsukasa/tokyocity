// views.js <tag> <views.json> [names, comma separated] [--root DIR] [--plateau 0|1] [--w --h]: pictures of fixed views. A view: { n, at: [lat,lon] | xz: [x,z], p: [x, z, yaw, y|null, pitch, dist] | cam: [ex,ey,ez, tx,ty,tz] (heights: absolute, or "+n" above the ground there) }
const fs = require('fs'), path = require('path');
const S = '/tmp/claude-0/s/543019230490/scratchpad', { start } = require(S + '/gate/tools/g.js');
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
const toLL = (x, z) => [35.6812 - z / 110953.1, 139.7671 + x / 90525.2];
(async () => {
  const tag = a[0]; let V = JSON.parse(fs.readFileSync(a[1], 'utf8')); if (a[2] && !a[2].startsWith('--')) { const w = a[2].split(','); V = V.filter((v) => w.some((q) => v.n.startsWith(q))); }
  const H = await start({ root: opt('root', S + '/wt/fix-tracks'), viewport: { width: +opt('w', 860), height: +opt('h', 520) } });
  let bad = 0;
  try {
    let last = null;
    for (const v of V) {
      const c = v.xz || (v.p ? [v.p[0], v.p[1]] : [v.cam[0], v.cam[2]]), pl = v.at || toLL(c[0], c[1]);
      if (!last || Math.hypot(last[0] - c[0], last[1] - c[1]) > 90) {
        await H.boot(`autostart=1&nosave=1&q=mid&plateau=${opt('plateau', '1')}&lite=1&lat=${pl[0]}&lon=${pl[1]}`, 300000);
        await H.page.evaluate(() => { const R = window.__tw.renderer, r0 = R.render.bind(R); window.__noR = true; R.render = (s, c) => { if (window.__noR) { s.updateMatrixWorld(); c.updateMatrixWorld(); } else { r0(s, c); window.__frames = (window.__frames || 0) + 1; } }; window.__cu = null; });
        const st = await H.settle(150000, 3); if (st === null) console.log(v.n, 'not settled'); await H.page.evaluate(() => { window.__noR = false; }); await H.page.waitForTimeout(800); last = c;
      }
      const r = await H.page.evaluate((v) => {
        const G = window.__tw, W = G.world, h = (q, x, z) => typeof q === 'string' ? W.terrainY(x, z) + +q : q; if (!window.__cu) window.__cu = G.followCam.update.bind(G.followCam); G.followCam.update = window.__cu; window.__frames = 0;
        if (v.p) { const [x, z, yaw, y, pitch, dist] = v.p; G.player.teleport(x, z, yaw, y === null || y === undefined ? undefined : h(y, x, z)); G.followCam.pitch = pitch ?? 0.2; G.followCam.dist = dist ?? 5.4; G.followCam.yaw = yaw; G.followCam.snap(); return [G.player.pos.x, G.player.groundY, G.player.pos.z].map((q) => +q.toFixed(2)); }
        const [ex, ey, ez, tx, ty, tz] = v.cam, e = [ex, h(ey, ex, ez), ez], t = [tx, h(ty, tx, tz), tz]; G.followCam.update = () => { G.camera.position.set(...e); G.camera.up.set(0, 1, 0); G.camera.lookAt(...t); }; return [...e, ...t].map((q) => +q.toFixed(2));
      }, v);
      for (let w = 0; w < 100; w++) { await H.page.waitForTimeout(120); if ((await H.page.evaluate(() => window.__frames)) >= 4) break; }
      await H.shot(S + '/fxt/shots/' + v.n + '_' + tag + '.png'); console.log(v.n, tag, JSON.stringify(r));
    }
  } catch (e) { console.log('EXC', e.stack ? e.stack.slice(0, 900) : e); bad = 1; }
  console.log('errors', H.errs().length, H.errs().slice(0, 4).join(' | ')); await H.close(); process.exit(bad || (H.errs().length ? 1 : 0));
})();
