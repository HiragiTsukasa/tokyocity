// is the player hidden from the camera by something drawn, with the back to a wall of ground; and on a grid of ordinary spots
module.exports = async (H, page, u) => {
  const R = +u.opt('r', 260), tag = u.opt('tag', 'oc');
  const r = await page.evaluate((R) => {
    const G = window.__tw, W = G.world, P = G.player, C = G.followCam, rw = window.__rw, X0 = P.pos.x, Z0 = P.pos.z, out = {};
    const cand = [];
    for (let x = X0 - R; x <= X0 + R; x += 1.5) for (let z = Z0 - R; z <= Z0 + R; z += 1.5) {
      if (!W.isReadyAt(x, z)) continue; const y = W.terrainY(x, z); if (!(y === y)) continue;
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, bx = -Math.sin(a), bz = Math.cos(a), q = W.terrainY(x + bx * 0.9, z + bz * 0.9); if (q - y > 1.8 && W.terrainY(x + bx * 0.45, z + bz * 0.45) - y < 0.9) { cand.push([x, z, a, 'wall']); break; } }
    }
    const nw = cand.length; for (let x = X0 - R; x <= X0 + R; x += 23) for (let z = Z0 - R; z <= Z0 + R; z += 23) for (let k = 0; k < 4; k++) if (W.isReadyAt(x, z)) cand.push([x, z, k * Math.PI / 2 + 0.3, 'grid']);
    for (const kind of ['wall', 'grid']) {
      const L = cand.filter((c) => c[3] === kind), o = out[kind] = { cand: L.length, tested: 0, first: 0, hidden: 0, by: {}, under: 0, list: [] };
      for (const [x, z, a] of L) { if (W.isBlocked(x, z, 0.35, true, W.terrainY(x, z))) continue;
        P.teleport(x, z, a); C.pitch = 0.2; C.yaw = a; C.dist = 5.4; C.snap(); for (let q = 0; q < 6; q++) C.update(1 / 30);
        if (Math.hypot(P.pos.x - x, P.pos.z - z) > 0.6) continue; o.tested++;
        const c = G.camera.position; if (c.y < W.terrainY(c.x, c.z) - 0.02) o.under++; if (C._cur < 0.9) { o.first++; continue; }
        const h1 = rw.seg([c.x, c.y, c.z], [P.pos.x, P.groundY + 1.5, P.pos.z], { back: 0.25 }), h2 = h1 && rw.seg([c.x, c.y, c.z], [P.pos.x, P.groundY + 0.9, P.pos.z], { back: 0.25 });
        if (h1 && h2) { o.hidden++; const n = h1.name || h1.n || '?'; o.by[n] = (o.by[n] || 0) + 1; o.list.push([+P.pos.x.toFixed(2), +P.groundY.toFixed(2), +P.pos.z.toFixed(2), +a.toFixed(2), 'boom ' + C._cur.toFixed(2), 'lift ' + C._lift.toFixed(2), n, 'd ' + (h1.d || 0).toFixed(2)]); } }
      o.list = o.list.sort((p, q) => parseFloat(q[5].slice(5)) - parseFloat(p[5].slice(5))).slice(0, 14);
    }
    return out;
  }, R);
  for (const k in r) { const { list, ...o } = r[k]; console.log(tag, k, JSON.stringify(o)); for (const l of list) console.log('   ', l.join(' ')); }
};
