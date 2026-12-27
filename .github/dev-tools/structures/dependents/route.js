// route.js <route[,route]> [--out dir] [--step 150] [--mobile] [--only 3,5] [--q mid]: walks along a list of waypoints, a picture every `step` metres, standing on the pavement and looking along the way
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), fs = require('fs');
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; }, flag = (k) => a.includes('--' + k);
const R = require('./routes.json'), OUT = opt('out', '/tmp/claude-0/s/543019230490/scratchpad/sd/shots/base'), STEP = +opt('step', 150), only = opt('only', '') ? opt('only').split(',').map(Number) : null; fs.mkdirSync(OUT, { recursive: true });
(async () => {
  const { lonLatToWorld } = await import((process.env.ROOT || '/home/user/tokyocity') + '/js/geo.js');
  for (const n of a[0].split(',')) {
    const W = R[n].map((p) => lonLatToWorld(p[1], p[0])), P = []; let left = 0;
    for (let i = 0; i + 1 < W.length; i++) { const dx = W[i + 1].x - W[i].x, dz = W[i + 1].z - W[i].z, l = Math.hypot(dx, dz); let s = left; for (; s < l; s += STEP) P.push([W[i].x + dx * s / l, W[i].z + dz * s / l, dx / l, dz / l]); left = s - l; }
    const H = await G.start({ mobile: flag('mobile'), viewport: flag('mobile') ? undefined : { width: 960, height: 600 } });
    try {
      await H.boot(`autostart=1&nosave=1&q=${opt('q', 'mid')}&plateau=1&lite=0&lat=${R[n][0][0]}&lon=${R[n][0][1]}`, 230000);
      await H.page.addStyleTag({ content: '#hud, #place, #topright, #attrib, #btn-run, #btn-board, #station-hint, #toasts, #notices, #loading-pill, #minimap, #stick { display: none !important }' });
      for (let k = 0; k < P.length; k++) {
        if (only && !only.includes(k)) continue;
        const p = P[k], go = () => H.page.evaluate(async ([x, z, dx, dz]) => {
          const G = window.__tw, W = G.world; let b = 1e9, best = null;
          for (const c of W.cells.values()) for (const r of c.roads) { if (r.tunnel || !['minor', 'tertiary', 'secondary', 'primary', 'trunk', 'path', 'service'].includes(r.cls)) continue; const t = r.pts;
            for (let i = 0; i + 3 < t.length; i += 2) { const ax = t[i], az = t[i + 1], ex = t[i + 2] - ax, ez = t[i + 3] - az, l2 = ex * ex + ez * ez; if (l2 < 1) continue; const l = Math.sqrt(l2), al = Math.abs(ex * dx + ez * dz) / l; let u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2)); const d = Math.hypot(ax + ex * u - x, az + ez * u - z) + (1 - al) * 25 + (r.cls === 'path' || r.cls === 'service' ? 8 : 0); if (d < b) { b = d; best = { x: ax + ex * u, z: az + ez * u, dx: ex / l, dz: ez / l, w: r.width, name: r.name, cls: r.cls, ey: !!r.ey }; } } }
          let q = { x, z }, h = Math.atan2(dx, -dz);
          if (best) { if (best.dx * dx + best.dz * dz < 0) { best.dx = -best.dx; best.dz = -best.dz; } const o = best.cls === 'path' ? 0 : best.w / 2 + 1.6; q = { x: best.x + best.dz * o, z: best.z - best.dx * o }; h = Math.atan2(best.dx, -best.dz); }
          let y = W.floorY(q.x, q.z); if (W.isBlocked(q.x, q.z, 0.4, true, y)) { const m = W.nearestWalkable(q.x, q.z); if (m) q = m; y = W.floorY(q.x, q.z); }
          G.player.teleport(q.x, q.z, h, y + 0.1); G.followCam.yaw = h; G.followCam.pitch = 0.1; G.followCam.snap(); if (G.traffic) G.traffic.reset();
          return { st: best && best.cls + ' ' + (best.name || '') + (best.ey ? ' DECK' : ''), x: +q.x.toFixed(1), z: +q.z.toFixed(1), y: +y.toFixed(2) };
        }, p);
        await go(); const w = await H.settle(150000, 3), i = await go(); await H.page.waitForTimeout(2500);
        const f = `${OUT}/${n}_${String(k).padStart(2, '0')}.png`; await H.shot(f);
        const s = await H.stat(); console.log(n, k, w, JSON.stringify(i), 'calls', s.calls, 'tris', s.tris, 'err', H.errs().length);
      }
      console.log(n, 'errors', H.errs().length, H.errs().slice(0, 3).join(' | '), 'warn', H.log.warns.length, 'failed', H.log.failed.length);
    } catch (e) { console.log('FAILED', n, e.stack.slice(0, 500), H.errs().slice(0, 4).join('\n')); }
    await H.close();
  }
  process.exit(0);
})();
