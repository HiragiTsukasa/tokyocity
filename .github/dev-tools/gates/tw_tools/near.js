// lists the ways and decks near a place: node near.js <lat,lon | x:z> <radius> [q]
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
const a = process.argv.slice(2);
(async () => {
  const H = await G.start({ viewport: { width: 500, height: 400 } });
  try {
    let lat, lon;
    if (a[0].includes(':')) { const [x, z] = a[0].split(':').map(Number); lon = 139.7671 + x / 90425; lat = 35.6812 - z / 110946; } else [lat, lon] = a[0].split(',').map(Number);
    await H.boot(`autostart=1&nosave=1&q=mid&plateau=0&lat=${lat}&lon=${lon}`, 300000);
    await H.settle(300000, 3);
    const r = await H.page.evaluate(async ([lat, lon, R]) => {
      const W = window.__tw.world, geo = await import('./js/geo.js?' + (globalThis.VQ || 'v=4')), o = geo.lonLatToWorld(lon, lat), out = [];
      const f = (v) => +v.toFixed(2);
      for (const c of W.cells.values()) for (const rd of c.roads) {
        const p = rd.pts; let best = Infinity, bi = 0;
        for (let i = 0; i + 3 < p.length; i += 2) { const ex = p[i + 2] - p[i], ez = p[i + 3] - p[i + 1], l2 = ex * ex + ez * ez || 1; let t = ((o.x - p[i]) * ex + (o.z - p[i + 1]) * ez) / l2; t = Math.max(0, Math.min(1, t)); const d = Math.hypot(p[i] + ex * t - o.x, p[i + 1] + ez * t - o.z); if (d < best) { best = d; bi = i >> 1; } }
        if (best > R) continue;
        out.push({ d: f(best), cell: c.gx + ',' + c.gy, cls: rd.cls, sub: rd.sub, w: rd.width, br: rd.bridge, tn: rd.tunnel, el: rd.elev ? Array.from(rd.elev).map(f).slice(0, 8) : 0, layer: rd.layer, di: rd.di, on: rd.on ? Array.from(rd.on).join('') : '', ey: rd.ey ? Array.from(rd.ey).map(f).join(' ') : '', len: f(rd.len || 0), at: [f(p[bi * 2]), f(p[bi * 2 + 1])], g: f(W.terrainY(p[bi * 2], p[bi * 2 + 1])) });
      }
      out.sort((x, y) => x.d - y.d);
      return { o: [f(o.x), f(o.z)], ground: f(W.terrainY(o.x, o.z)), floor: f(W.floorY(o.x, o.z)), out };
    }, [lat, lon, +a[1] || 10]);
    console.log('at', r.o, 'ground', r.ground, 'floor', r.floor); for (const q of r.out) console.log(JSON.stringify(q));
    const e = H.errs(); if (e.length) console.log('errors', e.length, e[0]);
  } catch (e) { console.log('FAILED', e.message); }
  await H.close();
})();
