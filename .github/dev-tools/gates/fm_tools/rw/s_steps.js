// s_steps.js x,z,yaw[,pitch,dist] … : real keyboard, real rendering, normal clock: pictures while he walks on, with the sight line and walls crossed
module.exports = async (H, page, u, args) => {
  let k = 0; const n = +u.opt('n', 6), gap = +u.opt('gap', 900);
  for (const s of args.filter((v) => /^-?[\d.]+,-?[\d.]+,-?[\d.]+/.test(v))) {
    const [x, z, yaw, pitch, dist] = s.split(',').map(Number), tag = u.opt('tag', 'st') + '_' + (k++);
    console.log(tag, 'start', JSON.stringify(await u.view(`${tag}_0.png`, x, z, yaw, null, pitch === undefined ? 0.2 : pitch, dist || 5.4)));
    await page.evaluate(() => { const G = window.__tw, P = G.player; window.__q = null; if (!window.__pu) { window.__pu = 1; const U = P.update.bind(P); P.update = (...a) => { const r = U(...a); if (window.__log) window.__log.push([P.pos.x, P.pos.z, P.groundY]); return r; }; } window.__log = [[P.pos.x, P.pos.z, P.groundY]]; });
    if (u.flag('run')) await page.keyboard.down('ShiftLeft'); await page.keyboard.down('KeyW');
    for (let i = 1; i <= n; i++) {
      await page.waitForTimeout(gap); await H.shot(u.shots + `${tag}_${i}.png`);
      const r = await page.evaluate(() => { const G = window.__tw, P = G.player, C = G.followCam, rw = window.__rw, c = G.camera.position, x = P.pos.x, z = P.pos.z, y = P.groundY; const a = [c.x, c.y, c.z], h = [1.55, 0.9, 0.3].map((q) => rw.seg(a, [x, y + q, z], { back: 0.25 })); let wall = null; const L = window.__log; for (let i = 0, q = L[0]; i < L.length; i++) { const p = L[i]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.12) continue; for (const t of [0.6, 1.2]) { const w = rw.seg([q[0], q[2] + t, q[1]], [p[0], p[2] + t, p[1]], { names: ['elevated', 'buildings', 'plateau'] }); if (w) { wall = [w.name, w.x, w.y, w.z]; break; } } q = p; if (wall) break; } return { pos: [+x.toFixed(2), +z.toFixed(2)], y: +y.toFixed(2), cam: a.map((v) => +v.toFixed(2)), boom: +C._cur.toFixed(2), hidden: h.map((q) => q ? q.name + ' ' + q.d.toFixed(1) + '/' + q.L.toFixed(1) : 0), wallCrossed: wall, open: G.plateau && G.plateau.openAt ? G.plateau.openAt(x, z) : null }; });
      console.log('  ', i, JSON.stringify(r));
    }
    await page.keyboard.up('KeyW'); await page.keyboard.up('ShiftLeft');
  }
};
