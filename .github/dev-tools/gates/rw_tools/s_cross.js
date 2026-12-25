// cross-sections of streets under railways: args x,z ; prints the height across the nearest street and pictures along it
module.exports = async (H, page, u, args) => {
  let k = 0;
  for (const s of args.filter((v) => /^-?[\d.]+,-?[\d.]+/.test(v))) {
    const [x, z] = s.split(',').map(Number);
    const r = await page.evaluate(([x, z]) => {
      const W = window.__tw.world; let b = null; for (const c of W.cells.values()) for (const rd of c.roads) { if (rd.tunnel || rd.elev || ['rail', 'transit', 'path', 'service'].includes(rd.cls)) continue; const p = rd.pts; for (let i = 0; i + 3 < p.length; i += 2) { const ax = p[i], az = p[i + 1], ex = p[i + 2] - ax, ez = p[i + 3] - az, l = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l)), d = Math.hypot(ax + ex * t - x, az + ez * t - z); if (!b || d < b.d) b = { d, x: ax + ex * t, z: az + ez * t, ux: ex / Math.sqrt(l), uz: ez / Math.sqrt(l), name: rd.name || rd.cls, w: rd.width, sw: rd.sidewalk }; } }
      const out = []; for (let o = -12; o <= 12; o += 1.5) out.push(+W.terrainY(b.x - b.uz * o, b.z + b.ux * o).toFixed(2));
      const along = []; for (let o = -45; o <= 45; o += 5) along.push(+W.terrainY(b.x + b.ux * o, b.z + b.uz * o).toFixed(2));
      let m = 0; for (let o = -b.w / 2; o <= b.w / 2 - 1; o += 0.5) m = Math.max(m, Math.abs(W.terrainY(b.x - b.uz * (o + 1), b.z + b.ux * (o + 1)) - W.terrainY(b.x - b.uz * o, b.z + b.ux * o)));
      return { street: b.name, w: b.w, sw: b.sw, at: [+b.x.toFixed(1), +b.z.toFixed(1)], dir: [+b.ux.toFixed(2), +b.uz.toFixed(2)], across: out, maxCrossfallInLane: Math.round(m * 100) + ' %', along, yaw: Math.atan2(b.ux, -b.uz), X: b.x - b.ux * 14, Z: b.z - b.uz * 14 };
    }, [x, z]);
    console.log(JSON.stringify(r)); await u.view(`cross_${u.opt('tag', 'x')}_${k++}.png`, r.X, r.Z, r.yaw, null, 0.12, 6);
  }
};
