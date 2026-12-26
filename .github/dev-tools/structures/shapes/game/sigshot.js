// node sigshot.js <name> <x> <z> <heading> [side] : boots beside a signal of js/signals.js and takes pictures of it: from the track 13 m before it (as the driver
// sees it), from 9 m beside it, from the ground 30 m away. x, z, heading, side as in the table.
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), fs = require('fs');
(async () => {
  const [name, X, Z, HD, SD] = process.argv.slice(2), x = +X, z = +Z, a = +HD * Math.PI / 180, dx = Math.sin(a), dz = -Math.cos(a), side = SD === undefined ? -1 : +SD, out = '/tmp/claude-0/s/543019230490/scratchpad/ss/out3';
  const LON0 = 139.7671, LAT0 = 35.6812, D = Math.PI / 180, S0 = Math.sin(LAT0 * D), E2 = 0.00669438002290, W0 = Math.sqrt(1 - E2 * S0 * S0), MX = 6378137 / W0 * Math.cos(LAT0 * D) * D, MZ = 6378137 * (1 - E2) / (W0 * W0 * W0) * D;
  const lat = LAT0 - z / MZ, lon = LON0 + x / MX, H = await G.start({ dpr: 1 }), rec = { name, x, z };
  try {
    await H.boot(`autostart=1&nosave=1&q=mid&lat=${lat}&lon=${lon}`, 400000); await H.page.waitForTimeout(2000); rec.settleS = await H.settle(200000, 4);
    const info = await H.page.evaluate(([x, z]) => { const G = window.__tw, w = G.world, c = w.cellAt(x, z); let near = 0, tris = 0; for (const m of (c ? c.meshes : [])) if (m.name === 'elevated') { tris = m.geometry.index.count / 3; near = m.userData.near ? (m.geometry.index.count - m.userData.near) / 3 : 0; }
      return { y: w.floorY(x, z, 500), g: w.terrainY ? w.terrainY(x, z) : w.groundY(x, z), tris, near, pos: [G.player.pos.x, G.player.pos.y, G.player.pos.z] }; }, [x, z]);
    Object.assign(rec, info);
    const y = info.y, mx = x + (-dz) * side * 2.35, mz = z + dx * side * 2.35;
    const views = [[x - dx * 13, y + 2.6, z - dz * 13, mx, y + 4.4, mz], [mx - dx * 3 + (-dz) * side * -9, y + 3.2, mz - dz * 3 + dx * side * -9, mx, y + 3.6, mz], [mx - dx * 22 + (-dz) * side * 14, info.g + 1.6, mz - dz * 22 + dx * side * 14, mx, y + 4, mz]];
    await H.page.evaluate(() => { const G = window.__tw, c = G.camera, f = G.renderer.render.bind(G.renderer), set = () => { const v = window.__V; if (v) { c.position.set(v[0], v[1], v[2]); c.lookAt(v[3], v[4], v[5]); c.updateMatrixWorld(true); } return v; }; G.renderer.render = (s, cam) => { if (cam === c) set(); f(s, cam); }; if (G.structures) { const u = G.structures.update.bind(G.structures); G.structures.update = (dt, px, pz) => { const v = set(); return v ? u(dt, v[0], v[2]) : u(dt, px, pz); }; } });
    rec.views = [];
    for (let k = 0; k < views.length; k++) { await H.page.evaluate((v) => { window.__V = v; }, views[k]); await H.page.waitForTimeout(1800); const f = `${out}/sig_${name}_${k}.png`; await H.page.screenshot({ path: f, timeout: 120000 }); rec.views.push(f); }
    rec.errors = H.errs().length; rec.err0 = H.errs().slice(0, 3); rec.warns = H.log.warns.slice(0, 3);
  } catch (e) { rec.failed = String(e.stack || e).slice(0, 400); }
  fs.appendFileSync(`${out}/sig.ndjson`, JSON.stringify(rec) + '\n'); console.log(JSON.stringify(rec));
  await H.close(); process.exit(0);
})();
