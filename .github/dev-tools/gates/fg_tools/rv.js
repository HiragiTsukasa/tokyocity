// review-fidelity: one boot per area, many pictures from given cameras, probes in the same session.
// usage: ROOT=…/rf/stage node rv.js <area> [--q high] [--plateau 1] [--only a,b] [--mobile] [--noshots] [--probe file.js[,file2.js]] [--w 1280 --h 720] [--tag t]
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const { SURF } = require('/tmp/claude-0/s/543019230490/scratchpad/td/tools/lib.js');
const AREAS = require('./areas.js');
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; }, flag = (k) => a.includes('--' + k);
const BASE = '/tmp/claude-0/s/543019230490/scratchpad/fg/stage_out/';
const name = a[0], A = AREAS[name], tag = opt('tag', '');
if (!A) { console.log('areas:', Object.keys(AREAS).join(' ')); process.exit(1); }
(async () => {
  const t0 = Date.now(), mobile = flag('mobile');
  const H = await G.start({ mobile, viewport: mobile ? undefined : { width: +opt('w', 1280), height: +opt('h', 720) } });
  try {
    const [lat, lon] = A.at;
    await H.boot(`autostart=1&nosave=1&q=${opt('q', 'high')}&plateau=${opt('plateau', '1')}&lite=${opt('lite', '0')}&lat=${lat}&lon=${lon}`, 400000);
    const w = await H.settle(400000, 5);
    await H.page.evaluate(SURF);
    await H.page.evaluate(async () => { const P = window.__tw.props; let n = 0; while ((P.queue.length || P._job) && n++ < 300) await new Promise((r) => setTimeout(r, 200)); });
    console.log(name, 'boot+settle', ((Date.now() - t0) / 1000).toFixed(0) + ' s', 'settled after', w, JSON.stringify(await H.stat()).slice(0, 700));
    const only = opt('only', '') ? opt('only').split(',') : null, files = [];
    if (!flag('noshots')) {
      if (!flag('hud')) await H.page.addStyleTag({ content: '#hud, #place, #topright, #attrib, #btn-run, #btn-board, #station-hint, #toasts, #notices, #loading-pill { display: none !important }' });
      for (const s of A.shots) {
        if (only && !only.includes(s.n)) continue;
        const info = await H.page.evaluate(async (s) => {
          const G = window.__tw, W = G.world, geo = window.__geo || (window.__geo = await import('./js/geo.js?' + (globalThis.VQ || 'v=4')));
          const P = (p) => Math.abs(p[0]) < 90 && Math.abs(p[1]) > 100 && Math.abs(p[1]) < 180 ? geo.lonLatToWorld(p[1], p[0]) : { x: p[0], z: p[1] };
          if (!window.__fcu) window.__fcu = G.followCam.update.bind(G.followCam);
          if (s.player) {                                  // the ordinary third-person view
            const p = P(s.player), q = P(s.toward), h = Math.atan2(q.x - p.x, -(q.z - p.z));
            G.followCam.update = window.__fcu; if (G.player.model) G.player.model.visible = true;
            const y = s.y !== undefined ? s.y : W.floorY(p.x, p.z) + 0.2;
            let n = p; if (W.isBlocked(p.x, p.z, 0.4, true, y)) { const m = W.nearestWalkable(p.x, p.z); if (m) n = m; }
            G.player.teleport(n.x, n.z, h, y); G.followCam.yaw = h; if (s.pitch !== undefined) G.followCam.pitch = s.pitch; if (s.dist) G.followCam.dist = s.dist; G.followCam.snap(); G.traffic.reset();
            return { p: [n.x, n.z], y: G.player.groundY, moved: +Math.hypot(n.x - p.x, n.z - p.z).toFixed(1) };
          }
          G.followCam.update = () => {}; if (G.player.model) G.player.model.visible = false;
          const c = P(s.cam), l = P(s.look), gy = s.deck ? W.floorY(c.x, c.z) : W.terrainY(c.x, c.z), ly = s.deck ? W.floorY(l.x, l.z) : W.terrainY(l.x, l.z);
          G.camera.position.set(c.x, s.abs ? s.cam[2] : gy + s.cam[2], c.z); G.camera.up.set(0, 1, 0); G.camera.lookAt(l.x, s.abs ? s.look[2] : ly + (s.look[2] || 0), l.z);
          return { cam: [+c.x.toFixed(1), +c.z.toFixed(1)], camGround: +gy.toFixed(2), look: [+l.x.toFixed(1), +l.z.toFixed(1)], lookGround: +ly.toFixed(2), blocked: W.isBlocked(c.x, c.z, 0.2, false, gy + s.cam[2]) };
        }, s);
        await H.page.waitForTimeout(s.wait || (s.player ? 3500 : 900));
        const f = BASE + 'shots/' + name + (tag ? '_' + tag : '') + '_' + s.n + '.png'; await H.shot(f); files.push(f);
        console.log(' shot', s.n, JSON.stringify(info));
      }
      if (files.length) { execFileSync('python3', [BASE + 'tools/sheet.py', BASE + 'shots/_' + name + (tag ? '_' + tag : '') + '.jpg', opt('cols', '2'), opt('sw', '900'), ...files]); console.log(BASE + 'shots/_' + name + (tag ? '_' + tag : '') + '.jpg'); }
    }
    for (const p of (opt('probe', A.probe || '') || '').split(',').filter(Boolean)) {
      const src = fs.readFileSync(path.join(__dirname, p), 'utf8');
      const r = await H.page.evaluate(`(async () => { ${src} })()`);
      const f = BASE + 'out/' + name + '_' + p.replace(/\.js$/, '') + '.json'; fs.writeFileSync(f, JSON.stringify(r)); console.log(' probe', p, '->', f, typeof r === 'string' ? r : JSON.stringify(r).slice(0, 1500));
    }
    console.log(name, 'errors', H.errs().length, H.errs().slice(0, 4).join(' | '), 'warns', H.log.warns.length, H.log.warns.slice(0, 2).join(' | '), 'total', ((Date.now() - t0) / 1000).toFixed(0) + ' s');
  } catch (e) { console.log(name, 'FAILED', e.stack, H.errs().slice(0, 6).join('\n')); }
  await H.close();
})();
