// node dbg4.js lat lon X Z [R]   : what stops a walker around (X, Z): the lines of closed rooms, the boxes, the streets of the map there
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
(async () => {
  const [lat, lon, X, Z, R = 12] = process.argv.slice(2), H = await G.start({ viewport: { width: 640, height: 360 } }), pg = H.page;
  try {
    await H.boot(`autostart=1&nosave=1&q=low&lat=${lat}&lon=${lon}`, 400000); await pg.waitForTimeout(2000); await H.settle(200000, 4);
    const r = await pg.evaluate(([X, Z, R]) => {
      const G = window.__tw, w = G.world, out = [], roads = [];
      const segD = (P, x, z) => { let best = 1e9; for (let i = 0; i + 3 < P.length; i += 2) { const ax = P[i], az = P[i + 1], dx = P[i + 2] - ax, dz = P[i + 3] - az, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), d = Math.hypot(x - ax - dx * t, z - az - dz * t); if (d < best) best = d; } return best; };
      for (const c of w.cells.values()) {
        (c.barriers || []).forEach((f, i) => { const p = f.pts; let near = 1e9; for (let k = 0; k + 3 < p.length; k += 2) near = Math.min(near, segD([p[k], p[k + 1], p[k + 2], p[k + 3]], X, Z)); if (near < R) out.push({ cell: c.gx + ',' + c.gy, i, bay: f.bay || 0, run: f.run || 0, near: +near.toFixed(1), y: f.y, top: f.top, n: p.length / 2, pts: Array.from(p).slice(0, 12).map((v) => +v.toFixed(1)), shut: f.shut ? Array.from(f.shut).map((v) => +v.toFixed(1)) : undefined }); });
        for (const rd of c.roads || []) { const list = rd.parts ? rd.parts.map((q) => [q.pts, q.ey]) : [[rd.pts, rd.ey]]; for (const [p, ey] of list) { const d = segD(p, X, Z); if (d < R + 8) roads.push({ cell: c.gx + ',' + c.gy, cls: rd.cls, sub: rd.sub, name: rd.name, w: rd.width, sw: rd.sidewalk, tunnel: !!rd.tunnel, bridge: !!rd.bridge, ey: ey === undefined ? null : typeof ey === 'number' ? +ey.toFixed(1) : 'arr', layer: rd.layer, d: +d.toFixed(1), n: p.length / 2, parts: rd.parts ? rd.parts.length : 0, low: rd.low, high: rd.high, on: rd.on ? Array.from(rd.on).join('') : null, eyN: rd.ey ? Array.from(rd.ey).filter((v) => v === v).length : null, dark: rd.dark, di: rd.di, pts: d < 3 ? Array.from(p).map((v) => +v.toFixed(2)) : undefined, oneway: rd.oneway }); } }
      }
      const probe = []; for (let dz = -R; dz <= R; dz += 1) { let row = ''; for (let dx = -R; dx <= R; dx += 1) { const x = X + dx, z = Z + dz, y = w.groundY(x, z), f = w._fencePush(x, z, 0.35, y), s = w._inShut(x, z), cp = w._columnPush(x, z, 0.35, y, true), b = w.isBlocked(x, z, 0.35); const q = s ? w.collide(x, z, 0.35, y) : null, mv = q ? q.stop || Math.hypot(q.x - x, q.z - z) > 0.01 : false; row += s ? (cp ? 'c' : mv ? 'x' : f ? 'S' : 's') : f ? 'F' : cp ? 'C' : b ? 'b' : '.'; } probe.push(row); }
      return { out, roads, probe, cell: (() => { const c = w.cellAt(X, Z); return c ? c.gx + ',' + c.gy + ' ' + [c.x0, c.z0, c.x1, c.z1].map(Math.round) : null; })(), y: w.groundY(X, Z) };
    }, [+X, +Z, +R]);
    console.log('cell', r.cell, 'ground', r.y);
    for (const o of r.out) console.log('line', JSON.stringify(o));
    for (const o of r.roads) console.log('road', JSON.stringify(o));
    console.log('rows = z from north to south, columns = x from west to east; in a room: s free, c a box, x pushed by something else; outside: F line, C box, b blocked otherwise'); console.log(r.probe.join('\n'));
  } catch (e) { console.log('FAILED', String(e.stack || e).slice(0, 400)); }
  await H.close(); process.exit(0);
})();
