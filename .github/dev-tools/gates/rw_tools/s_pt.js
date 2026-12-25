module.exports = async (H, page, u, args) => {
  for (const s of args.filter((v) => /^-?[\d.]+,-?[\d.]+/.test(v))) { const [x, z] = s.split(',').map(Number);
    console.log(s, JSON.stringify(await page.evaluate(([x, z]) => { const G = window.__tw, W = G.world, pl = G.plateau, g = []; let dmin = 9, seg = null;
      for (const w of W._walls.values()) { const sg = w.segs; for (let k = 0; k < sg.length; k += 4) { const ax = sg[k] + w.ox, az = sg[k + 1] + w.oz, ex = sg[k + 2] + w.ox - ax, ez = sg[k + 3] + w.oz - az, l2 = ex * ex + ez * ez; const t = l2 ? Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2)) : 0, d = Math.hypot(x - ax - ex * t, z - az - ez * t); if (d < dmin) { dmin = d; seg = [ax, az, ax + ex, az + ez].map((v) => +v.toFixed(1)); } } }
      for (let dz = 3; dz >= -3; dz -= 1) { let r = ''; for (let dx = -3; dx <= 3; dx += 1) { const X = x + dx, Z = z - dz; r += (W.isBlocked(X, Z, 0.35, true, W.terrainY(X, Z)) ? '#' : '.') + (pl.openNear(X, Z) ? 'o' : ' ') + (pl.footAt(X, Z) ? 'F' : ' ') + W.terrainY(X, Z).toFixed(1) + ' '; } g.push(r); }
      const d = window.__rw.seg([x - 1.5, W.terrainY(x, z) + 0.5, z - 1.5], [x + 1.5, W.terrainY(x, z) + 0.5, z + 1.5], { names: ['plateau'] });
      return { terrain: +W.terrainY(x, z).toFixed(2), openNear: pl.openNear(x, z), nearestLine: +dmin.toFixed(2), line: seg, drawn: d && d.at, grid: g }; }, [x, z]), null, 1)); }
};
