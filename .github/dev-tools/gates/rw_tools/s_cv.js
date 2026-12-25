// streets that run through a drawn wall of a real building: walkable (opened) or not; and how the model there was opened (t.cv)
const PL = { 有楽町: [35.67553, 139.76393], 宮下公園: [35.66200, 139.70130], 渋谷駅: [35.65850, 139.70150], 新宿駅: [35.69000, 139.70050], 東京駅: [35.68120, 139.76710], 御茶ノ水: [35.69950, 139.76450], 新橋: [35.66630, 139.75830], 秋葉原: [35.69840, 139.77310] };
module.exports = async (H, page, u) => {
  for (const n of u.opt('places', Object.keys(PL).join(',')).split(',')) {
    const [lat, lon] = PL[n], T0 = Date.now();
    await page.evaluate(() => { window.__noR = true; });
    await page.evaluate(async ([lat, lon]) => { const G = window.__tw, g = await import('./js/geo.js?' + (globalThis.VQ || 'v=4')), p = g.lonLatToWorld(lon, lat); if (Math.hypot(p.x - G.player.pos.x, p.z - G.player.pos.z) > 60) await G.ui.travelToPoint({ x: p.x, z: p.z }); }, [lat, lon]);
    await H.settle(60000, 3);
    const r = await page.evaluate(() => {
      const G = window.__tw, W = G.world, pl = G.plateau, rw = window.__rw, X = G.player.pos.x, Z = G.player.pos.z, hits = []; let km = 0;
      const who = (x, z) => { const o = []; for (const t of pl._shown) { if (!t.bld || !t.cv) continue; const h = t.hm; if (x < h.x0 || x > h.x1 || z < h.z0 || z > h.z1) continue; for (let i = 0; i < t.cv.length; i++) if (t.cv[i] >= 2) { const a = t.walls && t.walls[i]; o.push([i, t.cv[i]]); } } return o.length; };
      for (const c of W.cells.values()) for (const rd of c.roads) { if (rd.tunnel || rd.elev || ['rail', 'transit', 'path', 'service', 'motorway'].includes(rd.cls)) continue; const p = rd.pts;
        for (let i = 0; i + 3 < p.length; i += 2) { const ax = p[i], az = p[i + 1], ex = p[i + 2] - ax, ez = p[i + 3] - az, l = Math.hypot(ex, ez); if (l < 0.5 || Math.hypot((ax + ex / 2) - X, (az + ez / 2) - Z) > 380) continue; km += l / 1000; const m = Math.max(1, Math.ceil(l / 4));
          for (let q = 0; q < m; q++) { const x0 = ax + ex * q / m, z0 = az + ez * q / m, x1 = ax + ex * (q + 1) / m, z1 = az + ez * (q + 1) / m; if (!W.isReadyAt(x0, z0)) continue; const y0 = W.terrainY(x0, z0), y1 = W.terrainY(x1, z1);
            const w = rw.seg([x0, y0 + 1.2, z0], [x1, y1 + 1.2, z1], { names: ['plateau'] }); if (!w) continue; const x = w.at ? w.at[0] : (x0 + x1) / 2, z = w.at ? w.at[2] : (z0 + z1) / 2, open = pl.openNear(x, z), blocked = W.isBlocked(x, z, 0.35, true, W.terrainY(x, z));
            hits.push({ x: +x.toFixed(1), z: +z.toFixed(1), cls: rd.cls, name: rd.name || '', open, blocked }); } } }
      const M = []; for (const h of hits) if (!M.some((q) => Math.hypot(q.x - h.x, q.z - h.z) < 12)) M.push(h);
      const cv = {}; for (const t of pl._shown) if (t.cv) for (const v of t.cv) cv[v] = (cv[v] || 0) + 1;
      return { km: +km.toFixed(1), through: M.filter((h) => !h.blocked).length, closed: M.filter((h) => h.blocked).length, cv, list: M.filter((h) => !h.blocked).slice(0, 14), closedList: M.filter((h) => h.blocked).slice(0, 4) };
    });
    console.log(n, Math.round((Date.now() - T0) / 1000) + 's', 'streets', r.km, 'km; street line passes a drawn wall and is walkable:', r.through, '; blocked:', r.closed, 'cv', JSON.stringify(r.cv));
    for (const h of r.list) console.log('    THROUGH', JSON.stringify(h)); for (const h of r.closedList) console.log('    closed', JSON.stringify(h));
  }
  // the wall at 有楽町: vertices of the triangles that hang over the street
};
