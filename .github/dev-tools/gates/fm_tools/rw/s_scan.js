// systematic: (A) camera with the back to a wall of ground, (B) wall lines of real buildings that do not block although nothing is open behind them
module.exports = async (H, page, u, args) => {
  const R = +u.opt('r', 260), tag = u.opt('tag', 'sc');
  const r = await page.evaluate((R) => {
    const G = window.__tw, W = G.world, P = G.player, C = G.followCam, pl = G.plateau, X0 = P.pos.x, Z0 = P.pos.z, out = {};
    // (A)
    const cand = []; let pts = 0;
    for (let x = X0 - R; x <= X0 + R; x += 1.5) for (let z = Z0 - R; z <= Z0 + R; z += 1.5) {
      if (!W.isReadyAt || !W.isReadyAt(x, z)) continue; pts++;
      const y = W.terrainY(x, z); if (!(y === y)) continue;
      for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, bx = -Math.sin(a), bz = Math.cos(a), q = W.terrainY(x + bx * 0.9, z + bz * 0.9); if (q - y > 1.8 && W.terrainY(x + bx * 0.45, z + bz * 0.45) - y < 0.9) { cand.push([x, z, a, q - y]); break; } }
    }
    out.points = pts; out.backToWall = cand.length;
    const bad = [], lifts = []; let tested = 0;
    const st = Math.max(1, Math.floor(cand.length / 500));
    for (let i = 0; i < cand.length; i += st) { const [x, z, a, h] = cand[i]; if (W.isBlocked(x, z, 0.35, true, W.terrainY(x, z))) continue;
      P.teleport(x, z, a); C.pitch = 0.2; C.yaw = a; C.dist = 5.4; C.snap(); for (let q = 0; q < 6; q++) C.update(1 / 30);
      const d = Math.hypot(P.pos.x - x, P.pos.z - z); if (d > 0.6) continue; tested++;
      const c = G.camera.position, up = c.y - (P.groundY + 1.55); lifts.push(up);
      if (C._lift > 1.5) bad.push({ x: +P.pos.x.toFixed(2), z: +P.pos.z.toFixed(2), yaw: +a.toFixed(3), y: +P.groundY.toFixed(2), wall: +h.toFixed(2), lift: +C._lift.toFixed(2), boom: +C._cur.toFixed(2), cam: [+c.x.toFixed(2), +c.y.toFixed(2), +c.z.toFixed(2)] }); }
    lifts.sort((a, b) => a - b); bad.sort((a, b) => b.lift - a.lift);
    out.tested = tested; out.badLift = bad.length; out.upMedian = lifts.length ? +lifts[lifts.length >> 1].toFixed(2) : null; out.worst = bad.slice(0, 12);
    // (B)
    let total = 0, leak = 0, mouth = 0; const L = [], open = (x, z) => pl.openAt(x, z);
    for (const w of W._walls.values()) { const it = w.items, sg = w.segs; for (let i = 0; i < it.length; i += 6) for (let k = it[i + 4] * 4, e = k + it[i + 5] * 4; k < e; k += 4) {
      const ax = sg[k] + w.ox, az = sg[k + 1] + w.oz, ex = sg[k + 2] + w.ox - ax, ez = sg[k + 3] + w.oz - az, l = Math.hypot(ex, ez); if (l < 0.3) continue; const nx = ez / l, nz = -ex / l, n = Math.max(1, Math.round(l));
      for (let j = 0; j < n; j++) { const f = (j + 0.5) / n, x = ax + ex * f, z = az + ez * f, m = l / n; total += m; if (!pl.openAt(x, z)) continue;
        // not blocking here: is one side open and the other side the inside of the building?
        const s1 = open(x + nx * 0.6, z + nz * 0.6), s2 = open(x - nx * 0.6, z - nz * 0.6), f1 = pl.footAt(x + nx * 0.6, z + nz * 0.6), f2 = pl.footAt(x - nx * 0.6, z - nz * 0.6);
        if ((f1 && !s1) || (f2 && !s2)) { leak += m; L.push([x, z, m]); } else mouth += m; } } }
    out.wallMetres = Math.round(total); out.notBlockingInsideBehind = Math.round(leak); out.notBlockingMouth = Math.round(mouth);
    const M = []; for (const q of L) { const g = M.find((o) => Math.hypot(o.x - q[0], o.z - q[1]) < 18); if (g) g.m += q[2]; else M.push({ x: +q[0].toFixed(1), z: +q[1].toFixed(1), m: q[2] }); }
    out.places = M.sort((a, b) => b.m - a.m).slice(0, 14).map((o) => ({ x: o.x, z: o.z, m: +o.m.toFixed(1) })); out.openModels = M.length;
    return out;
  }, R);
  console.log(tag, JSON.stringify(r, null, 0));
  { let q = 0; for (const [x, z, yaw] of [[-5943.18, 2131.35, 1.571], [-5926.68, 1975.35, 2.356], [-5936.8, 2116.5, 1.571]]) { try { console.log('spot', q, JSON.stringify(await u.view(`${tag}_spot_${q++}.png`, x, z, yaw, null, 0.2, 5.4, 6))); } catch (e) { console.log('spot', e.message); } } }
  let k = 0; for (const b of r.worst.slice(0, 2)) { console.log('pic', k, JSON.stringify(await u.view(`${tag}_lift_${k++}.png`, b.x, b.z, b.yaw, null, 0.2, 5.4, 6))); }
};
