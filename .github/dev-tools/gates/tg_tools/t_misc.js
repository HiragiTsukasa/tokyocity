// known heights + generated buildings against the ground. usage: node t_misc.js heights | buildings <place,…>
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js');
const [what, arg] = process.argv.slice(2);
const KNOWN = [['東京駅丸の内', 35.68140, 139.76555, 3.0], ['新宿東口', 35.69120, 139.70130, 38.5], ['渋谷ハチ公', 35.65905, 139.70060, 15.4], ['道玄坂上', 35.65640, 139.69480, 35.7], ['高尾山口駅', 35.63230, 139.26990, 190.6], ['奥多摩駅', 35.80920, 139.09680, 339.5]];
const BLD = () => {
  const G = window.__tw, w = G.world, out = { buildings: 0, floating: 0, gapUnderWall: 0, worstGap: 0, sunkMax: 0, baseVsLowest: 0, examples: [] };
  for (const c of w.cells.values()) {
    const mesh = c.bldMesh; if (!mesh) continue;
    const g = mesh.geometry, p = g.attributes.position.array, ix = g.index.array; mesh.updateWorldMatrix(true, false); const e = mesh.matrixWorld.elements;
    for (const b of c.buildings) {
      if (b._i0 === undefined || b._i1 <= b._i0 || b.hidden || b.minH > 0.5) continue;
      out.buildings++;
      // lowest vertex of every wall column of this building against the ground right under it
      let lowest = Infinity, gmin = Infinity, gmax = -Infinity, worst = -Infinity, sunk = 0;
      const seen = new Map();
      for (let k = b._i0; k < b._i1; k++) { const v = ix[k] * 3, x = p[v] + e[12], y = p[v + 1] + e[13], z = p[v + 2] + e[14], key = Math.round(x * 20) + ',' + Math.round(z * 20); const o = seen.get(key); if (o === undefined || y < o.y) seen.set(key, { x, y, z }); if (y < lowest) lowest = y; }
      for (const o of seen.values()) {
        const gy = w.terrainY(o.x, o.z); if (gy < gmin) gmin = gy; if (gy > gmax) gmax = gy;
        // a column whose lowest point is the roof edge etc. is not a wall foot: only columns that reach near the building's lowest level count
        if (o.y > lowest + 1.6) continue;
        const gap = o.y - gy; if (gap > worst) worst = gap; if (-gap > sunk) sunk = -gap;
      }
      // the same along the whole footprint outline, every metre (the ground between two corners can be lower than at both)
      { const r = b.ring, n = r.length >> 1; let em = Infinity;
        for (let i = 0, j = n - 1; i < n; j = i++) { const ax = r[j * 2], az = r[j * 2 + 1], bx = r[i * 2], bz = r[i * 2 + 1], st = Math.max(1, Math.ceil(Math.hypot(bx - ax, bz - az))); for (let k = 0; k <= st; k++) { const gy = w.terrainY(ax + (bx - ax) * k / st, az + (bz - az) * k / st); if (gy < em) em = gy; } }
        out.outlinePts = (out.outlinePts || 0) + 1; if (lowest > em + 0.02) { out.outlineGap = (out.outlineGap || 0) + 1; if (lowest - em > (out.outlineWorst || 0)) out.outlineWorst = lowest - em; } }
      if (worst > 0.02) { out.gapUnderWall++; if (out.examples.length < 5) out.examples.push({ cell: c.gx + ',' + c.gy, baseY: +b.baseY.toFixed(2), lowest: +lowest.toFixed(2), gmin: +gmin.toFixed(2), gmax: +gmax.toFixed(2), gap: +worst.toFixed(2) }); }
      if (lowest > gmin + 0.02) out.floating++;
      if (worst > out.worstGap) out.worstGap = worst; if (sunk > out.sunkMax) out.sunkMax = sunk;
      const d = Math.abs(b.baseY - gmin); if (d > out.baseVsLowest) out.baseVsLowest = d;
      { const u = gmax - b.baseY; (out.up || (out.up = [])).push(u); }
    }
  }
  { const u = (out.up || []).sort((a, b) => a - b), q = (f) => u.length ? +u[Math.min(u.length - 1, Math.floor(u.length * f))].toFixed(2) : 0; out.buriedUphill = { med: q(0.5), p90: q(0.9), p99: q(0.99), max: q(1), over3m: u.filter((v) => v > 3).length }; delete out.up; }
  out.rebuilds = w.terrainStats.rebuilds; out.redoQueued = w._redo.size; out.outside = 0; for (const c of w.cells.values()) for (const b of c.buildings) if (b.footY === b.footY) out.outside++;
  return out;
};
(async () => {
  if (what === 'heights') {
    for (const [name, lat, lon, want] of KNOWN) {
      const H = await G.start({ mobile: true });
      try {
        await H.boot(`autostart=1&nosave=1&q=low&plateau=0&lat=${lat}&lon=${lon}`, 240000); await H.settle(120000, 3);
        const r = await H.page.evaluate(([lat, lon]) => { const G = window.__tw, w = G.world; return import('./js/geo.js?' + (globalThis.VQ || 'v=4')).then((geo) => { const p = geo.lonLatToWorld(lon, lat); return { terrainY: +w.terrainY(p.x, p.z).toFixed(2), groundY: +w.groundY(p.x, p.z).toFixed(2), dem: +G.terrain.heightAt(p.x, p.z).toFixed(2), q: w.surfaceQuality(p.x, p.z), player: +G.player.groundY.toFixed(2), n: w.surfaceNormal(p.x, p.z, {}).slope.toFixed(3) }; }); }, [lat, lon]);
        console.log(name.padEnd(8), 'expected ≈', want, JSON.stringify(r), 'Δ', (r.terrainY - want).toFixed(2), 'errors', H.errs().length);
      } catch (e) { console.log(name, 'FAILED', e.message); }
      await H.close();
    }
  } else {
    let tot = { buildings: 0, floating: 0, gapUnderWall: 0, worstGap: 0, sunkMax: 0 };
    for (const place of arg.split(',')) {
      const [lat, lon] = P[place]; const H = await G.start({ mobile: true });
      try {
        await H.boot(`autostart=1&nosave=1&q=mid&plateau=0&lat=${lat}&lon=${lon}`, 240000); await H.settle(180000, 4);
        for (let k = 0; k < 20; k++) { await H.page.waitForTimeout(1500); if (await H.page.evaluate(() => { const w = window.__tw.world; return !w._builder && !w._redo.size; })) break; }
        const r = await H.page.evaluate(BLD);
        console.log(place.padEnd(12), JSON.stringify(r), 'errors', H.errs().length);
        tot.buildings += r.buildings; tot.floating += r.floating; tot.gapUnderWall += r.gapUnderWall; tot.worstGap = Math.max(tot.worstGap, r.worstGap); tot.sunkMax = Math.max(tot.sunkMax, r.sunkMax); tot.outlineGap = (tot.outlineGap || 0) + (r.outlineGap || 0); tot.rebuilds = (tot.rebuilds || 0) + r.rebuilds; tot.outside = (tot.outside || 0) + r.outside;
      } catch (e) { console.log(place, 'FAILED', e.message); }
      await H.close();
    }
    console.log('TOTAL', JSON.stringify(tot));
  }
})();
