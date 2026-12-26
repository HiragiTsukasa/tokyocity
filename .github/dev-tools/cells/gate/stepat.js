const { start } = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
const [lat, lon, x, z] = process.argv.slice(2).map(Number);
(async () => {
  const H = await start({ mobile: true, viewport: { width: 195, height: 422 } });
  await H.boot(`autostart=1&nosave=1&q=low&plateau=${process.env.PL || 1}&lat=${lat}&lon=${lon}`, 240000); await H.settle(120000, 6);
  const r = await H.page.evaluate(([x, z]) => { const W = window.__tw.world, o = [], c = W._cellAt(x, z);
    for (let dz = -3; dz <= 3; dz += 0.5) { let s = ''; for (let dx = -4; dx <= 4; dx += 0.5) s += W.terrainY(x + dx, z + dz).toFixed(1) + (W.isBlocked(x + dx, z + dz, 0.3) ? '#' : ' '); o.push(s); }
    const m = {}; for (const k in c) if (Array.isArray(c[k]) || (c[k] && c[k].length)) m[k] = c[k].length; return { o, m, meshes: c.meshes.map((q) => q.name + (q.visible ? '' : '-') + q.geometry.index.count), tq: c.terrainQuality, rect: [c.x0, c.z0, c.x1, c.z1] }; }, [x, z]);
  console.log(process.env.ROOT.split('/').pop()); for (const l of r.o) console.log(l); console.log(JSON.stringify({ m: r.m, k: r.meshes, tq: r.tq, rect: r.rect }), H.log.errors.length);
  await H.close(); process.exit(0);
})();
