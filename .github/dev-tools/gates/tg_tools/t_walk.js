// walking up a slope with the keyboard (desktop) or a CDP touch joystick (iPhone): height profile, jitter, camera.
// usage: node t_walk.js <place> <headingDeg> <seconds> [--mobile]
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js');
const a = process.argv.slice(2), from = a[0].split(',').map(Number), to = a[1].split(',').map(Number), secs = +a[2], mobile = a.includes('--mobile'), place = a.includes('--name') ? a[a.indexOf('--name') + 1] : 'walk', heading = 0;
(async () => {
  const [lat, lon] = from; const H = await G.start({ mobile, viewport: mobile ? { width: 320, height: 520 } : { width: 520, height: 340 } });
  try {
    await H.boot(`autostart=1&nosave=1&q=low&plateau=0&lat=${lat}&lon=${lon}`, 240000); await H.settle(180000, 4);
    // face the walking direction (camera yaw = compass direction of view) and record every frame
    await H.page.evaluate(async (to) => { const G = window.__tw, geo = await import('./js/geo.js?' + (globalThis.VQ || 'v=4')), goal = geo.lonLatToWorld(to[1], to[0]); window.__goal = goal;
      const MAJOR = { trunk: 1, primary: 1, secondary: 1, tertiary: 1, minor: 1 };
      const steer = () => { const p = G.player, w = G.world; let best = null, bd = 25 * 25;
        for (const c of w.cells.values()) { if (p.pos.x < c.x0 - 30 || p.pos.x > c.x1 + 30 || p.pos.z < c.z0 - 30 || p.pos.z > c.z1 + 30) continue;
          for (const rd of c.roads) { if (!MAJOR[rd.cls] || rd.elev || rd.tunnel || rd.width < 5) continue; const q = rd.pts;
            for (let i = 0; i + 3 < q.length; i += 2) { const ax = q[i], az = q[i + 1], dx = q[i + 2] - ax, dz = q[i + 3] - az, L2 = dx * dx + dz * dz; if (L2 < 0.01) continue; let t = ((p.pos.x - ax) * dx + (p.pos.z - az) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t; const qx = ax + dx * t, qz = az + dz * t, d = (p.pos.x - qx) ** 2 + (p.pos.z - qz) ** 2; if (d < bd) { bd = d; best = [qx, qz, dx / Math.sqrt(L2), dz / Math.sqrt(L2)]; } } } }
        let gx = goal.x - p.pos.x, gz = goal.z - p.pos.z; const gl = Math.hypot(gx, gz) || 1; gx /= gl; gz /= gl; let ax = gx, az = gz;
        if (best && gl > 25) { let tx = best[2], tz = best[3]; if (tx * gx + tz * gz < 0) { tx = -tx; tz = -tz; } if (tx * gx + tz * gz > 0.35) { const cx = best[0] + tx * 8 - p.pos.x, cz = best[1] + tz * 8 - p.pos.z, cl = Math.hypot(cx, cz) || 1; ax = cx / cl; az = cz / cl; } }
        G.followCam.yaw = Math.atan2(ax, -az); G.followCam.pitch = 0.22; window.__left = gl; };
      const rec = window.__rec = []; const loop = () => { const p = G.player, c = G.camera, w = G.world; steer(); rec.push([performance.now(), p.pos.x, p.pos.z, p.groundY, w.terrainY(p.pos.x, p.pos.z), w.kerbAt(p.pos.x, p.pos.z), c.position.y - w.terrainY(c.position.x, c.position.z), p.object3D ? p.object3D.position.y : NaN]); requestAnimationFrame(loop); }; requestAnimationFrame(loop); }, to);
    await H.page.waitForTimeout(600);
    if (mobile) {
      // the joystick: touch in the lower-left quarter and push up
      const vp = H.page.viewportSize(), x0 = vp.width * 0.24, y0 = vp.height * 0.8;
      await H.touch('touchStart', [[x0, y0]]); for (let k = 1; k <= 6; k++) { await H.touch('touchMove', [[x0, y0 - k * 12]]); await H.page.waitForTimeout(16); }
      for (let k = 0; k < secs; k++) { await H.page.waitForTimeout(1000); if ((await H.page.evaluate(() => window.__left)) < 12) break; } await H.touch('touchEnd', []);
    } else { await H.page.mouse.click(260, 170); await H.page.keyboard.down('ShiftLeft'); await H.page.keyboard.down('KeyW'); for (let k = 0; k < secs; k++) { await H.page.waitForTimeout(1000); if ((await H.page.evaluate(() => window.__left)) < 12) break; } await H.page.keyboard.up('KeyW'); await H.page.keyboard.up('ShiftLeft'); }
    await H.page.waitForTimeout(400);
    const r = await H.page.evaluate(() => { const R = window.__rec, G = window.__tw; let dist = 0, up = 0, maxStep = 0, maxErr = 0, camMin = Infinity, maxAcc = 0, frames = 0, objErr = 0, jit = 0; let pv = 0;
      for (let k = 1; k < R.length; k++) { const A = R[k - 1], B = R[k], d = Math.hypot(B[1] - A[1], B[2] - A[2]); if (d < 1e-4) continue; frames++; dist += d; const dy = B[3] - A[3]; up += dy;
        // the height the player is drawn at against the surface (+ kerb, which is eased) and the vertical step per metre walked
        const slope = dy / d; if (Math.abs(slope) > maxStep) maxStep = Math.abs(slope);
        const e = Math.abs(B[3] - B[4]); if (e > maxErr && B[5] === 0 && A[5] === 0) maxErr = e;
        if (Math.abs(B[7] - B[3]) > objErr) objErr = Math.abs(B[7] - B[3]);
        const v = dy / Math.max(1e-3, (B[0] - A[0]) / 1000); if (k > 2 && Math.abs(v - pv) > jit && B[5] === A[5]) jit = Math.abs(v - pv); pv = v;
        if (B[6] < camMin) camMin = B[6]; }
      return { frames, dist: +dist.toFixed(1), climbed: +up.toFixed(2), from: +R[0][3].toFixed(2), to: +R[R.length - 1][3].toFixed(2), maxSlope: +maxStep.toFixed(3), offSurfaceMax: +maxErr.toFixed(4), meshVsPlayer: +objErr.toFixed(4), maxVerticalSpeedChange: +jit.toFixed(2), camClearanceMin: +camMin.toFixed(2), cells: G.world.cells.size, left: +window.__left.toFixed(0), fps: +(R.length / ((R[R.length - 1][0] - R[0][0]) / 1000)).toFixed(1), speed: +(dist / ((R[R.length - 1][0] - R[0][0]) / 1000)).toFixed(2) }; });
    console.log(place, mobile ? 'touch' : 'keyboard', 'heading', heading, JSON.stringify(r), 'errors', H.errs().length, H.errs().slice(0, 2).join(' | '));
    await H.shot('/tmp/claude-0/s/543019230490/scratchpad/tg/out/walk_' + place + (mobile ? '_m' : '_d') + '.png');
  } catch (e) { console.log(place, 'FAILED', e.message, H.errs().slice(0, 3).join('\n')); }
  await H.close();
})();
