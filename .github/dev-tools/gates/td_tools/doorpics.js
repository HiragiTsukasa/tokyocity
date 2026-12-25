// Somebody comes out of a house in the player's sight: photographs of it, from the ordinary view, enlarged round the place.
// node doorpics.js <place> <out> [--n 3 (how many)] [--k 6 (pictures each)] [--dt 0.7] [--q high] [--plateau 1] [--max 60 (farthest, m)]
const { args, boot } = require('./lib.js'); const fs = require('fs'), { execFileSync } = require('child_process');
const o = args(process.argv), DIR = '/tmp/claude-0/s/543019230490/scratchpad/td/shots/', N = +o.opt('n', 3), K = +o.opt('k', 6), DT = +o.opt('dt', 0.7);
(async () => {
  const H = await boot(o.pos[0], o), files = [];
  try {
    await H.page.evaluate(async () => { const G = window.__tw, P = G.props; while (P.queue.length || P._job) await new Promise((r) => setTimeout(r, 200)); window.__T0 = G.traffic.update.bind(G.traffic); G.traffic.update = () => {}; window.__surf.seed(3); });
    for (let j = 0; j < N; j++) {
      const at = await H.page.evaluate(async ([j, max]) => {
        const G = window.__tw, T = G.traffic, fc = G.followCam, cam = G.camera, T0 = window.__T0, W = G.world, p0 = G.player.pos;
        for (let q = 0; q < 24; q++) {
          fc.yaw = (j * 7 + q) * Math.PI / 6; fc.pitch = 0.14; fc.snap(); for (let i = 0; i < 20; i++) fc.update(1 / 60); cam.updateMatrixWorld(true); for (const p of T.peds) { p.st = 0; p.seg = null; }
          for (let f = 0; f < 240; f++) {
            const off = T.peds.map((p) => p.st === 0); G.time += 1 / 60; T0(1 / 60);
            for (let i = 0; i < T.peds.length; i++) { const p = T.peds[i]; if (!off[i] || p.st !== 2) continue; const d = Math.hypot(p.x - p0.x, p.z - p0.z); if (d > max) continue;
              // is the place in front of the wall in the picture?
              T._sample(p.seg, p.i, p.s); const x = T._sx + p.seg.dz[p.i] * p.off, z = T._sz - p.seg.dx[p.i] * p.off, e = cam.matrixWorld.elements, dx = x - e[12], dy = p.gy + 1 - e[13], dz = z - e[14], dep = -(dx * e[8] + dy * e[9] + dz * e[10]), sx = (dx * e[0] + dy * e[1] + dz * e[2]) / dep / T._tx, sy = (dx * e[4] + dy * e[5] + dz * e[6]) / dep / T._ty;
              if (dep < 5 || Math.abs(sx) > 0.9 || Math.abs(sy) > 0.8) continue;
              return { i, d: +d.toFixed(0), X: (sx + 1) / 2 * innerWidth, Y: (1 - sy) / 2 * innerHeight, px: 1.7 / dep / T._ty * innerHeight / 2 }; }
          }
        }
        return null;
      }, [j, +o.opt('max', 60)]);
      if (!at) { console.log('nobody came out in sight'); break; }
      const half = Math.max(60, Math.min(160, at.px * 2.6)), vp = H.page.viewportSize(), clip = { x: Math.max(0, Math.min(vp.width - 2 * half, at.X - half)), y: Math.max(0, Math.min(vp.height - 2 * half, at.Y - half)), width: 2 * half, height: 2 * half };
      for (let k = 0; k < K; k++) {
        await H.page.evaluate(async (dt) => { const G = window.__tw, n = Math.round(dt * 60); for (let i = 0; i < n; i++) { G.time += 1 / 60; window.__T0(1 / 60); } const r = () => new Promise((q) => requestAnimationFrame(q)); await r(); await r(); await r(); }, k ? DT : 0.02);
        const f = `${DIR}tmp_${o.pos[1]}_${j}_${k}.png`; await H.page.screenshot({ path: f, clip }); files.push(f);
      }
      console.log(o.pos[0], JSON.stringify(at));
    }
    if (files.length) execFileSync('python3', [__dirname + '/sheet.py', DIR + o.pos[1] + '.jpg', String(K), '260', ...files]);
    for (const f of files) fs.unlinkSync(f);
    console.log(DIR + o.pos[1] + '.jpg', 'errors', H.errs().length, H.errs().slice(0, 2).join(' | '));
  } catch (e) { console.log('FAILED', e.stack); }
  await H.close();
})();
