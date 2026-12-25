// trees.js <name> <place|lat,lon> : lowest point of every solid prop (tree, pole …) against the ground under it, per cell
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js');
const a = process.argv.slice(2), name = a[0], place = a[1];
(async () => {
  const [lat, lon] = P[place] || place.split(',').map(Number);
  const H = await G.start({ viewport: { width: 500, height: 320 } });
  try {
    await H.boot(`autostart=1&nosave=1&q=mid&plateau=${a.includes('--plateau') ? 1 : 0}&lat=${lat}&lon=${lon}`, 300000); await H.settle(300000, 6); await H.page.waitForTimeout(1500);
    const r = await H.page.evaluate(() => {
      const G = window.__tw, W = G.world, out = []; let n = 0, off = 0, up = 0;
      for (const c of W.cells.values()) {
        const rec = G.props && G.props.recs && G.props.recs.get(c.key); if (!rec) continue;
        for (const m of rec.group.children) {
          if (!m.isMesh || !m.geometry.index) continue;
          const pos = m.geometry.attributes.position, ix = m.geometry.index.array, par = new Int32Array(pos.count).map((_, i) => i), find = (i) => { while (par[i] !== i) { par[i] = par[par[i]]; i = par[i]; } return i; };
          // vertices at the same place belong together
          const at = new Map(); for (let i = 0; i < pos.count; i++) { const k = pos.getX(i).toFixed(2) + ',' + pos.getY(i).toFixed(2) + ',' + pos.getZ(i).toFixed(2); if (at.has(k)) par[find(i)] = find(at.get(k)); else at.set(k, i); }
          for (let i = 0; i < ix.length; i += 3) { par[find(ix[i])] = find(ix[i + 1]); par[find(ix[i + 1])] = find(ix[i + 2]); }
          const low = new Map(); for (let i = 0; i < pos.count; i++) { const r = find(i), y = pos.getY(i), q = low.get(r); const X = pos.getX(i), Z = pos.getZ(i); if (!q) low.set(r, [i, y, y, X, X, Z, Z]); else { if (y < q[1]) { q[0] = i; q[1] = y; } if (y > q[2]) q[2] = y; q[3] = Math.min(q[3], X); q[4] = Math.max(q[4], X); q[5] = Math.min(q[5], Z); q[6] = Math.max(q[6], Z); } }
          for (const [, [i, y, top, X0, X1, Z0, Z1]] of low) { if (X1 - X0 > 0.9 || Z1 - Z0 > 0.9) continue; const x = pos.getX(i) + rec.group.matrixWorld.elements[12], z = pos.getZ(i) + rec.group.matrixWorld.elements[14], g = W.terrainY(x, z), wy = y + rec.group.matrixWorld.elements[13]; if (!(g === g) || top - y < 1.2) continue; n++; const d = wy - g; if (d > 0.4) { off++; if (d > 2.6 + 0) up++; out.push([+x.toFixed(1), +z.toFixed(1), +g.toFixed(2), +wy.toFixed(2), +d.toFixed(2), c.gx & 7, c.gy & 7, +(top - y).toFixed(1)]); } }
        }
      }
      return { n, off, out };
    });
    const by = {}; for (const o of r.out) { const k = o[5] + ',' + o[6] + ' d ' + (Math.round(o[4] * 2) / 2); by[k] = (by[k] || 0) + 1; }
    console.log(name, 'things', r.n, 'above the ground by > 0.4 m', r.off, JSON.stringify(by)); for (const o of r.out.slice(0, 40)) console.log('  ', o.join(' '));
    console.log(name, 'errors', H.errs().length);
  } catch (e) { console.log(name, 'EXC', String(e && e.message || e).slice(0, 300)); }
  await H.close(); process.exit(0);
})();
