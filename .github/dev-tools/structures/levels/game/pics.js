// pics.js <view,view…> [--out dir] [--q mid] [--dpr 2] [--desktop] [--hud 0|1] [--lite 0|1] [--tag x]: release pictures, iPhone viewport, as a player sees the place. ROOT=<checkout>
// a view: player [lat,lon] or [x,z], toward the same; or cam [.., .., height above ground], look [.., .., height]
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), fs = require('fs');
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; }, flag = (k) => a.includes('--' + k);
const V = Object.assign({}, require('./views.js'));
const OUT = opt('out', '/tmp/claude-0/s/543019230490/scratchpad/shots/final-b'); fs.mkdirSync(OUT, { recursive: true });
const isLL = (p) => Math.abs(p[0]) < 90 && Math.abs(p[1]) > 100 && Math.abs(p[1]) < 180;
(async () => {
  const L = a[0].split(','), H = await G.start({ mobile: !flag('desktop'), dpr: +opt('dpr', 2) }); let first = true;
  try {
    for (const n of L) {
      const s = V[n]; if (!s) { console.log('no view', n); continue; }
      if (first) {
        let q = s.at || s.player || s.cam || [35.6812, 139.7671]; if (!isLL(q)) { const g = await import((process.env.ROOT || '/home/user/tokyocity') + '/js/geo.js'); const w = g.worldToLonLat(q[0], q[1]); q = [w.lat, w.lon]; } first = false;
        await H.boot(`autostart=1&nosave=1&q=${opt('q', 'mid')}&plateau=1&lite=${opt('lite', '0')}` + (s.spawn ? '' : `&lat=${q[0]}&lon=${q[1]}`), 400000);
        if (opt('hud', '0') === '0') await H.page.addStyleTag({ content: '#hud, #place, #topright, #attrib, #btn-run, #btn-board, #station-hint, #toasts, #notices, #loading-pill, #minimap, #stick { display: none !important }' });
      }
      const go = (s) => H.page.evaluate(async (s) => {
        const G = window.__tw, W = G.world, geo = window.__geo || (window.__geo = await window.__gate_geo()), P = (p) => Math.abs(p[0]) < 90 && Math.abs(p[1]) > 100 && Math.abs(p[1]) < 180 ? geo.lonLatToWorld(p[1], p[0]) : { x: p[0], z: p[1] };
        if (!window.__fcu) window.__fcu = G.followCam.update.bind(G.followCam);
        G.followCam.update = window.__fcu; if (G.player.model) G.player.model.visible = true;
        let p, q;
        if (s.at) {      // the street of that name nearest to the point: s.off metres to the right of its line (seen in the walking direction), s.dir ±1
          const c = P(s.at); let b = 1e9, best = null;
          for (const cell of W.cells.values()) for (const r of cell.roads) { if (r.tunnel || (s.street && !(r.name || '').includes(s.street))) continue; if (!s.street && !['minor', 'tertiary', 'secondary', 'primary', 'trunk'].includes(r.cls)) continue; const t = r.pts;
            for (let i = 0; i + 3 < t.length; i += 2) { const ax = t[i], az = t[i + 1], ex = t[i + 2] - ax, ez = t[i + 3] - az, l2 = ex * ex + ez * ez; if (l2 < 1) continue; let u = ((c.x - ax) * ex + (c.z - az) * ez) / l2; u = Math.max(0, Math.min(1, u)); const d = Math.hypot(ax + ex * u - c.x, az + ez * u - c.z); if (d < b) { b = d; const l = Math.sqrt(l2); best = { x: ax + ex * u, z: az + ez * u, dx: ex / l, dz: ez / l, w: r.width, name: r.name, cls: r.cls }; } } }
          if (!best) { p = c; q = { x: c.x, z: c.z - 10 }; } else {
            let dx = best.dx, dz = best.dz; if (s.toward) { const t = P(s.toward); if ((t.x - best.x) * dx + (t.z - best.z) * dz < 0) { dx = -dx; dz = -dz; } }
            const off = s.off !== undefined ? s.off : best.w / 2 + 1.8; p = { x: best.x - dz * off, z: best.z + dx * off }; q = { x: p.x + dx * 30, z: p.z + dz * 30 }; window.__best = best; }
        } else { p = P(s.player || s.cam); q = P(s.toward || s.look); }
        const h = Math.atan2(q.x - p.x, -(q.z - p.z));
        const y = (s.y !== undefined ? W.floorY(p.x, p.z, s.y) : W.floorY(p.x, p.z)) + 0.2; let n = p; if (s.player && W.isBlocked(p.x, p.z, 0.4, true, y)) { const m = W.nearestWalkable(p.x, p.z); if (m) n = m; }
        const fy = s.y !== undefined ? W.floorY(n.x, n.z, s.y) : s.under ? W.terrainY(n.x, n.z) : W.floorY(n.x, n.z);
        G.player.teleport(n.x, n.z, h, fy + 0.1); G.followCam.yaw = h; G.followCam.pitch = s.pitch !== undefined ? s.pitch : 0.14; if (s.dist) G.followCam.dist = s.dist; G.followCam.snap(); if (G.traffic && G.traffic.reset) G.traffic.reset();
        return { street: s.at && window.__best ? window.__best.name + ' ' + window.__best.cls + ' ' + window.__best.w.toFixed(1) : undefined, moved: +Math.hypot(n.x - p.x, n.z - p.z).toFixed(1), x: +n.x.toFixed(1), z: +n.z.toFixed(1), ground: +W.terrainY(n.x, n.z).toFixed(2), floor: +fy.toFixed(2) };
      }, s);
      let i = null, w = null;
      if (!s.spawn) { await go(s); w = await H.settle(240000, 5); i = await go(s); } else w = await H.settle(240000, 6);
      if (s.cam) await H.page.evaluate(async (s) => { const G = window.__tw, W = G.world, geo = window.__geo, P = (p) => Math.abs(p[0]) < 90 && Math.abs(p[1]) > 100 && Math.abs(p[1]) < 180 ? geo.lonLatToWorld(p[1], p[0]) : { x: p[0], z: p[1] }; G.followCam.update = () => {}; if (G.player.model) G.player.model.visible = false; const c = P(s.cam), l = P(s.look); G.camera.position.set(c.x, W.terrainY(c.x, c.z) + s.cam[2], c.z); G.camera.lookAt(l.x, W.terrainY(l.x, l.z) + (s.look[2] || 0), l.z); G.camera.updateMatrixWorld(true); }, s);
      await H.page.waitForTimeout(s.cam ? 1200 : 3000);
      const miss = () => H.page.evaluate(() => { const G = window.__tw, W = G.world, p = G.player.pos, R = W._viewRadius(); let m = 0; for (let a = -R; a <= R; a += 40) for (let b = -R; b <= R; b += 40) if (Math.hypot(a, b) < R - 20 && !W._cellAt(p.x + a, p.z + b)) m++; return { m, loading: W.status.loading, wanted: (W._wanted ? W._wanted.length : 0), cells: W.cells.size, pl: G.plateau.status.loading, shown: (G.plateau._shown || []).length }; });
      let ms = await miss(); if (ms.m) { console.log(n, 'NOT COMPLETE after settle', JSON.stringify(ms)); for (let k = 0; k < 90 && ms.m; k++) { await H.page.waitForTimeout(2000); ms = await miss(); } await H.settle(120000, 5); console.log(n, 'then', JSON.stringify(ms)); }
      const f = `${OUT}/${s.file || n}${opt('tag', '') ? '_' + opt('tag', '') : ''}.png`; await H.shot(f);
      const st = await H.stat(); console.log(n, 'settled', w, JSON.stringify(i), 'calls', st.calls, 'tris', st.tris, 'pl', st.pl && st.pl.shown, 'errors', H.errs().length);
    }
    console.log('errors', H.errs().length, H.errs().slice(0, 4).join(' | '), 'warns', H.log.warns.length, H.log.warns.slice(0, 3).join(' | '), 'failed', H.log.failed.length);
  } catch (e) { console.log('FAILED', e.stack.slice(0, 600), H.errs().slice(0, 6).join('\n')); }
  await H.close(); process.exit(0);
})();
