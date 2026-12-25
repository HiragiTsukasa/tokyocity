// Does the rim of the loaded world show? Finds places on ways with the farthest open view towards the left and right edge of a wide picture,
// and photographs the ordinary third-person view there. node rim.js <place> <out> [--n 3] [--w 1280 --h 600] [--q mid] [--fix "x,z,yaw;…"]
const { args, boot } = require('./lib.js'); const fs = require('fs'), { execFileSync } = require('child_process');
const o = args(process.argv), DIR = '/tmp/claude-0/s/543019230490/scratchpad/td/shots/';
(async () => {
  const H = await boot(o.pos[0], o), files = [];
  try {
    await H.page.evaluate(async () => { const P = window.__tw.props; while (P.queue.length || P._job) await new Promise((r) => setTimeout(r, 200)); });
    let list = o.opt('fix', '') ? o.opt('fix', '').split(';').map((s) => s.split(',').map(Number)) : await H.page.evaluate(([N]) => {
      const G = window.__tw, W = G.world, T = G.traffic, cam = G.camera, hw = Math.atan(Math.tan(cam.fov * Math.PI / 360) * cam.aspect), far = G.scene.fog.far, near = G.scene.fog.near;
      const col = (ax, ay, az, bx, by, bz) => { const dx = bx - ax, dy = by - ay, dz = bz - az, n = Math.ceil(Math.hypot(dx, dz) / 4); for (let i = 1; i < n; i++) { const t = i / n, x = ax + dx * t, z = az + dz * t, y = ay + dy * t; if (W.terrainY(x, z) > y) return true; } for (let i = 2; i < n; i++) { const t = i / n, x = ax + dx * t, z = az + dz * t, y = ay + dy * t; if (y < W.terrainY(x, z) + 14 && W.isBlocked(x, z, 0.1, false)) return true; } return false; };
      const out = [];
      for (const s of T.segs.ped) for (let q = 5; q < s.len - 3; q += 18) {
        const i = T._pieceAt(s, q), t = q - s.cum[i], x = s.px[i] + s.dx[i] * t, z = s.pz[i] + s.dz[i] * t; if (Math.hypot(x - G.player.pos.x, z - G.player.pos.z) > 120) continue;
        const y = W.floorY(x, z) + 3; if (W.isBlocked(x, z, 0.5, true)) continue;
        for (let k = 0; k < 24; k++) { const a = k * Math.PI / 12; let sc = 0;
          // the outer fifth of the picture on either side, where the depth is small although the distance is large
          for (const m of [-0.97, -0.85, 0.85, 0.97]) { const b = a + hw * m; for (const d of [340, 380, 410]) { const px = x + Math.sin(b) * d, pz = z - Math.cos(b) * d; if (!W.cellAt(px, pz)) continue; if (d * Math.cos(hw * m) > near + (far - near) * 0.7) continue; if (!col(x, y, z, px, W.terrainY(px, pz) + 5, pz)) sc++; } }
          if (sc) out.push([x, z, a, sc]); }
      }
      out.sort((a, b) => b[3] - a[3]); const pick = [];
      for (const e of out) { if (pick.length >= N) break; if (pick.some((p) => Math.hypot(p[0] - e[0], p[1] - e[1]) < 25)) continue; pick.push(e); }
      return pick;
    }, [+o.opt('n', 3)]);
    for (const v of list) {
      const info = await H.page.evaluate(([x, z, a]) => { const G = window.__tw; G.player.teleport(x, z, a); G.followCam.yaw = a; G.followCam.pitch = 0.08; G.followCam.snap(); G.followCam.pitch = 0.08; return [G.camera.aspect.toFixed(2), G.scene.fog.near, G.scene.fog.far, G.world.cells.size]; }, v);
      await H.page.waitForTimeout(3500);
      await H.page.evaluate(async () => { const P = window.__tw.props; let n = 0; while ((P.queue.length || P._job) && n++ < 100) await new Promise((r) => setTimeout(r, 100)); });
      const f = DIR + `tmp_${o.pos[1]}_${files.length}.png`; await H.shot(f); files.push(f);
      console.log(o.pos[0], v.map((q) => +q.toFixed(2)).join(','), JSON.stringify(info));
    }
    if (files.length) execFileSync('python3', [__dirname + '/sheet.py', DIR + o.pos[1] + '.jpg', '1', '1280', ...files]);
    for (const f of files) fs.unlinkSync(f);
    console.log(DIR + o.pos[1] + '.jpg', 'errors', H.errs().length, H.errs().slice(0, 2).join(' | '));
  } catch (e) { console.log('FAILED', e.stack); }
  await H.close();
})();
