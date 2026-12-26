const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
(async () => {
  const [lat, lon, X, Z] = process.argv.slice(2), H = await G.start({ viewport: { width: 640, height: 360 } }), pg = H.page;
  try {
    await H.boot(`autostart=1&nosave=1&q=low&lat=${lat}&lon=${lon}`, 400000); await pg.waitForTimeout(2000); await H.settle(200000, 4);
    const r = await pg.evaluate(([X, Z]) => {
      const G = window.__tw, w = G.world, out = [];
      for (const c of w.cells.values()) (c.barriers || []).forEach((f, i) => { if (!f.bay) return; const p = f.pts; for (let k = 0; k + 3 < p.length; k += 2) { const mx = (p[k] + p[k + 2]) / 2, mz = (p[k + 1] + p[k + 3]) / 2; if (Math.hypot(mx - X, mz - Z) < 9) out.push({ cell: c.gx + ',' + c.gy, i, bay: f.bay, seg: [p[k], p[k + 1], p[k + 2], p[k + 3]].map((v) => +v.toFixed(2)), shut: Array.from(f.shut).map((v) => +v.toFixed(2)), fbb: Array.from(c._fbb.slice(i * 4, i * 4 + 4)).map((v) => +v.toFixed(1)) }); } });
      const cols = []; for (const c of w.cells.values()) for (const k of c.columns) if (Math.hypot(k.x - X, k.z - Z) < 12) cols.push([+k.x.toFixed(1), +k.z.toFixed(1), +k.ux.toFixed(2), +k.uz.toFixed(2), +k.a.toFixed(2), +k.w.toFixed(2), +k.y1.toFixed(1)]);
      const probe = []; for (let dx = -6; dx <= 6; dx += 1) { let row = ''; for (let dz = -6; dz <= 6; dz += 1) { const x = X + dx, z = Z + dz, y = w.groundY(x, z), f = w._fencePush(x, z, 0.35, y), s = w._inShut(x, z), cp = w._columnPush(x, z, 0.35, y, true); row += s ? (f ? 'S' : 's') : f ? 'F' : cp ? 'C' : '.'; } probe.push(row); }
      return { out, cols, probe, cell: (() => { const c = w.cellAt(X, Z); return c ? c.gx + ',' + c.gy + ' ' + [c.x0, c.z0, c.x1, c.z1].map(Math.round) : null; })() };
    }, [+X, +Z]);
    for (const o of r.out) console.log(JSON.stringify(o));
    console.log('cols', JSON.stringify(r.cols)); console.log(r.cell); console.log(r.probe.join('\n'));
  } catch (e) { console.log('FAILED', String(e.stack || e).slice(0, 400)); }
  await H.close(); process.exit(0);
})();
