// cross-fall of carriageways on the drawn surface. usage: node t_cross.js place,place…
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js');
const PAGE = () => {
  const G = window.__tw, w = G.world, cf = [], long = [], seen = new Set();
  for (const c of w.cells.values()) for (const rd of c.roads) {
    if (rd.elev || rd.tunnel || rd.cls === 'rail' || rd.cls === 'path' || !(rd.width >= 3)) continue;
    const p = rd.pts, hw = rd.width / 2;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3], L = Math.hypot(bx - ax, bz - az); if (L < 1) continue;
      const tx = (bx - ax) / L, tz = (bz - az) / L, steps = Math.max(1, Math.round(L / 5));
      for (let s = 0; s < steps; s++) {
        const f = (s + 0.5) / steps, x = ax + (bx - ax) * f, z = az + (bz - az) * f, key = Math.round(x) + ',' + Math.round(z);
        if (seen.has(key) || w._cellAt(x, z) !== c) continue; seen.add(key);
        const l = w.terrainY(x - tz * hw, z + tx * hw), r = w.terrainY(x + tz * hw, z - tx * hw), m = w.terrainY(x, z);
        cf.push(Math.abs(l - r) / (2 * hw) * 100);
        long.push(Math.abs(w.terrainY(x + tx * 2.5, z + tz * 2.5) - w.terrainY(x - tx * 2.5, z - tz * 2.5)) / 5 * 100);
      }
    }
  }
  const t = G.terrain, disp = [];
  let seed = 99; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (const c of w.cells.values()) { if (c.terrainQuality < 3) continue; for (let k = 0; k < 400; k++) { const x = c.x0 + (c.x1 - c.x0) * rnd(), z = c.z0 + (c.z1 - c.z0) * rnd(); disp.push(Math.abs(c.lat.heightAt(x, z) - t.heightAt(x, z))); } }
  const bld = []; for (const c of w.cells.values()) for (const b of c.buildings) { if (b.baseY === undefined || b.minH > 0.5) continue; bld.push(Math.abs(b.baseY - t.heightAt(b.cx, b.cz))); }
  disp.sort((a, b) => a - b); bld.sort((a, b) => a - b);
  cf.sort((a, b) => a - b); long.sort((a, b) => a - b);
  const q = (a, p) => a.length ? +a[Math.min(a.length - 1, Math.floor(a.length * p))].toFixed(1) : null;
  return { samples: cf.length, cross: { med: q(cf, 0.5), p90: q(cf, 0.9), p99: q(cf, 0.99), max: q(cf, 1), over8: +(cf.filter((v) => v > 8).length / cf.length * 100).toFixed(1) }, along: { med: q(long, 0.5), p90: q(long, 0.9), p99: q(long, 0.99) }, surfVsDem: { med: q(disp, 0.5), p90: q(disp, 0.9), p99: q(disp, 0.99), max: q(disp, 1) }, bldBaseVsDemAtCentre: { med: q(bld, 0.5), p90: q(bld, 0.9), p99: q(bld, 0.99) } };
};
(async () => {
  for (const place of process.argv[2].split(',')) {
    const [lat, lon] = P[place]; const H = await G.start({ mobile: true });
    try {
      await H.boot(`autostart=1&nosave=1&q=mid&plateau=0&lat=${lat}&lon=${lon}`, 240000); await H.settle(180000, 4);
      console.log(place.padEnd(13), JSON.stringify(await H.page.evaluate(PAGE)), 'errors', H.errs().length);
    } catch (e) { console.log(place, 'FAILED', e.message); }
    await H.close();
  }
})();
