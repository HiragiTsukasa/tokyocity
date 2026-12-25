// water: is it still closed to walking, and where does its drawn surface lie? usage: node t_water.js place,…
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js');
(async () => {
  for (const place of process.argv[2].split(',')) {
    const [lat, lon] = P[place]; const H = await G.start({ mobile: true });
    try {
      await H.boot(`autostart=1&nosave=1&q=mid&plateau=0&lat=${lat}&lon=${lon}`, 240000); await H.settle(180000, 4);
      const r = await H.page.evaluate(() => {
        const G = window.__tw, w = G.world, t = G.terrain;
        const inRing = (r, x, z) => { let c = false; for (let i = 0, j = (r.length >> 1) - 1; i < r.length >> 1; j = i++) { const xi = r[i * 2], zi = r[i * 2 + 1], xj = r[j * 2], zj = r[j * 2 + 1]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c; } return c; };
        let polys = 0, pts = 0, blocked = 0, voidPts = 0, openPts = 0, pushed = 0, stuck = 0; const lv = [], span = [];
        for (const c of w.cells.values()) for (const wa of c.water || []) {
          const ring = wa.ring || wa; if (!ring || ring.length < 6) continue; polys++;
          let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (let i = 0; i < ring.length; i += 2) { x0 = Math.min(x0, ring[i]); x1 = Math.max(x1, ring[i]); z0 = Math.min(z0, ring[i + 1]); z1 = Math.max(z1, ring[i + 1]); }
          let lo = Infinity, hi = -Infinity, n = 0;
          for (let k = 0; k < 60; k++) { const x = x0 + (x1 - x0) * ((k * 0.618) % 1), z = z0 + (z1 - z0) * ((k * 0.381) % 1); if (!inRing(ring, x, z)) continue;
            let edge = Infinity; for (let i = 0, j = (ring.length >> 1) - 1; i < ring.length >> 1; j = i++) { const ax = ring[j * 2], az = ring[j * 2 + 1], bx = ring[i * 2], bz = ring[i * 2 + 1], dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1; let u = ((x - ax) * dx + (z - az) * dz) / l2; u = u < 0 ? 0 : u > 1 ? 1 : u; edge = Math.min(edge, Math.hypot(x - ax - dx * u, z - az - dz * u)); }
            if (edge < 1.5) continue;
            pts++; n++; const open = w._inOpenWater(x, z); if (open) openPts++; if (w.isBlocked(x, z, 0.3, true)) blocked++; const c2 = w.collide(x, z, 0.35); if (Math.hypot(c2.x - x, c2.z - z) > 0.01) pushed++; else if (open) stuck++; if (t.isVoid(x, z)) voidPts++;
            const y = w.terrainY(x, z); lo = Math.min(lo, y); hi = Math.max(hi, y); }
          if (n > 3) { lv.push(lo); span.push(hi - lo); }
        }
        span.sort((a, b) => a - b); const q = (f) => span.length ? +span[Math.min(span.length - 1, Math.floor(span.length * f))].toFixed(2) : null;
        return { waterPolygons: polys, pointsInWater: pts, openWater: openPts, blockedForWalking: blocked, pushedOut: pushed, openButNotPushed: stuck, onDataVoid: voidPts, surfaceSpanPerPolygon: { med: q(0.5), p90: q(0.9), max: q(1) } };
      });
      console.log(place.padEnd(13), JSON.stringify(r), 'errors', H.errs().length);
    } catch (e) { console.log(place, 'FAILED', e.message, H.errs().slice(0, 3).join('\n')); }
    await H.close();
  }
})();
