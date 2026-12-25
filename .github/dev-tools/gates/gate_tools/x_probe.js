// probe a spot: node x_probe.js "<query>" x z [name]
const fs = require('fs'), path = require('path');
const { start, GATE } = require('./g.js');
(async () => {
  const H = await start({ viewport: { width: 960, height: 540 }, init: fs.readFileSync(path.join(__dirname, 'page_helpers.js'), 'utf8') });
  const pg = H.page, x = +process.argv[3], z = +process.argv[4], name = process.argv[5] || 'probe';
  await H.boot(process.argv[2]); await H.settle(240000, 5);
  const info = await pg.evaluate(([x, z]) => { const G = window.__tw, p = G.plateau, w = G.world, g = window.__gate; const out = { foot: p.footAt(x, z), open: p.openAt(x, z), openNear: p.openNear(x, z), solid: p.solidAt(x, z), h: p.heightAt(x, z), depth: g.depthReal(x, z), inGen: g.inGen(x, z), blocked: w.isBlocked(x, z, 0.35), rail: g.railDist(x, z) };
    const c = w.collide(x, z, 0.35); out.push = +Math.hypot(c.x - x, c.z - z).toFixed(2);
    // generated buildings containing the point
    out.gen = []; for (const cell of w.cells.values()) for (const b of cell.buildings) { if (x < b._x0 || x > b._x1 || z < b._z0 || z > b._z1) continue; out.gen.push({ h: +b.h.toFixed(1), minH: b.minH, area: Math.round(b.area), pass: b.pass, hidden: b.hidden, kind: b.kind, name: b.name }); }
    // profile of the footprint raster along x and z
    out.profX = []; for (let d = -6; d <= 6; d += 0.5) out.profX.push((p.footAt(x + d, z) ? (p.openAt(x + d, z) ? 'o' : '#') : '.')); out.profX = out.profX.join('');
    out.profZ = []; for (let d = -6; d <= 6; d += 0.5) out.profZ.push((p.footAt(x, z + d) ? (p.openAt(x, z + d) ? 'o' : '#') : '.')); out.profZ = out.profZ.join('');
    out.hX = []; for (let d = -6; d <= 6; d += 1) out.hX.push(+p.heightAt(x + d, z).toFixed(1));
    return out; }, [x, z]);
  console.log(JSON.stringify(info, null, 1));
  for (const [i, yaw] of [0, Math.PI / 2, Math.PI, -Math.PI / 2].entries()) {
    await pg.evaluate(([x, z, yaw]) => { const G = window.__tw; G.player.teleport(x, z, yaw); G.followCam.yaw = yaw; G.followCam.snap(); }, [x, z, yaw]);
    await pg.waitForTimeout(900);
    await H.shot(path.join(GATE, 'shots', `${name}_${i}.png`));
  }
  await H.close();
})();
