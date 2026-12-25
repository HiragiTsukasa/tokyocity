// open point 1: 御茶ノ水 #3 — walk with the real keyboard into the building that is open where the tracks cross it
module.exports = async (H, page, u) => {
  const P = [[-291.24, -2059.78, -299.07, -2055.33, 'down'], [-307.11, -2050.76, -299.07, -2055.33, 'up']];
  for (const [x, z, tx, tz, nm] of P) {
    const yaw = Math.atan2(tx - x, -(tz - z));
    console.log(nm, 'start', JSON.stringify(await u.view('op1_' + nm + '_0.png', x, z, yaw, null)));
    await page.evaluate(() => { window.__t = []; const G = window.__tw, U = G.player.update.bind(G.player); if (!window.__pu) { window.__pu = 1; G.player.update = (...a) => { const r = U(...a); window.__t.push([+G.player.pos.x.toFixed(2), +G.player.pos.z.toFixed(2), +G.player.groundY.toFixed(2), G.ui.holding ? 1 : 0]); return r; }; } });
    await page.keyboard.down('KeyW');
    for (let i = 1; i <= 8; i++) { await page.waitForTimeout(1200); if (i === 3 || i === 5 || i === 8) await H.shot(u.shots + `op1_${nm}_${i}.png`); }
    await page.keyboard.up('KeyW');
    const r = await page.evaluate(([tx, tz]) => {
      const G = window.__tw, W = G.world, P = G.player, t = window.__t, L = t[t.length - 1], y = P.groundY, x = P.pos.x, z = P.pos.z, cam = G.camera.position;
      // every wall crossed on the way (0.6 and 1.2 m above the feet)
      const cr = []; let q = t[0]; for (const p of t) { if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.15) continue; for (const h of [0.3, 0.6, 1.2, 1.6]) { const w = window.__rw.seg([q[0], q[2] + h, q[1]], [p[0], p[2] + h, p[1]], { names: ['elevated', 'buildings', 'plateau'] }); if (w) cr.push([h, w.name, w.x, w.y, w.z, +w.d.toFixed(2)]); } q = p; }
      // free distances around where he ended
      const around = {}; for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, w = window.__rw.seg([x, y + 1, z], [x + Math.sin(a) * 25, y + 1, z - Math.cos(a) * 25], { names: ['elevated', 'buildings', 'plateau'] }); around['NNEESESSWWNW'.length && ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][k]] = w ? +w.d.toFixed(2) + ' ' + w.name : '-'; }
      const up = window.__rw.seg([x, y + 0.3, z], [x, y + 60, z], { names: ['elevated', 'buildings', 'plateau'] });
      const b = W.isBlocked(x, z, 0.35, true, y), open = G.plateau.openAt ? G.plateau.openAt(x, z) : null;
      // how far the opening goes: free directions with the real step
      const fd = []; for (let k = 0; k < 16; k++) { const a = k * Math.PI / 8; let px = x, pz = z, py = P.terrainY, d = 0; for (let s = 0; s < 200; s++) { const n = P._hop(px, pz, Math.sin(a) * 0.2, -Math.cos(a) * 0.2, py); if (!n || Math.hypot(n.x - px, n.z - pz) < 0.03) break; px = n.x; pz = n.z; py = n.y; d += 0.2; } fd.push(+d.toFixed(1)); }
      return { end: L, cam: [cam.x, cam.y, cam.z].map((v) => +v.toFixed(2)), cur: +G.followCam._cur.toFixed(2), boxed: L[3], crossed: cr.slice(0, 10), around, up: up && [up.name, up.y], blocked: b, open, freeDirs: fd };
    }, [tx, tz]);
    console.log(nm, JSON.stringify(r));
  }
  // from the side and from above
  await u.cam('op1_side.png', -281, 17, -2066, -298, 13, -2056);
  await u.cam('op1_top.png', -291, 42, -2050, -298, 11, -2057);
};
