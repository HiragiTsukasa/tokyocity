// keepat.js <place|lat,lon> x,z,y [x,z,y …] : what the walking rules say at a place
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js');
const a = process.argv.slice(2);
(async () => {
  const [lat, lon] = P[a[0]] || a[0].split(',').map(Number);
  const H = await G.start({ viewport: { width: 300, height: 200 } });
  try {
    await H.boot(`autostart=1&nosave=1&q=mid&plateau=0&lat=${lat}&lon=${lon}`, 300000); await H.settle(300000, 6);
    for (const s of a.slice(1)) {
      const [x, z, y] = s.split(',').map(Number);
      const r = await H.page.evaluate(([x, z, y]) => {
        const W = window.__tw.world, f = (v) => typeof v === 'number' ? +v.toFixed(3) : v, D = W._decksAt(x, z, y, 0.35), o = { terr: f(W.terrainY(x, z)), floor: f(W.floorY(x, z, y)), top: f(D.top), roof: f(D.roof), wet: W._wetAt(x, z), isWater: W.isWater(x, z) };
        const S = W._shoreNear(x, z, 3); o.shore = S && [f(S.d), f(S.qx), f(S.qz), f(S.nx), f(S.nz)];
        const k = W._keep(x, z, y); o.keep = k && [f(k.x), f(k.z), k.stop]; const c = W.collide(x, z, 0.3, y); o.col = [f(c.x), f(c.z), !!c.stop]; o.decks = [];
        for (const c of W.cells.values()) for (const d of c.decks || []) if (x > d.x0 - 2 && x < d.x1 + 2 && z > d.z0 - 2 && z < d.z1 + 2) { let e = 1e9; if (!d.ring) for (let i = 0; i + 3 < d.pts.length; i += 2) { const ax = d.pts[i], az = d.pts[i + 1], ex = d.pts[i + 2] - ax, ez = d.pts[i + 3] - az, L = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / L)); e = Math.min(e, Math.hypot(ax + ex * t - x, az + ez * t - z)); } if (d.ring || e < 25) o.decks.push([d.ring ? 'ring' : d.rail ? 'rail' : (d.rd && d.rd.cls) || 'way', d.ring ? f(d.y) : f(e), f(d.l), f(d.r), f(d.th), d.ey ? [f(Math.min(...d.ey)), f(Math.max(...d.ey))] : '', c.gx & 7, c.gy & 7]); }
        o.water = []; for (const c of W.cells.values()) for (const w of c.water || []) { let s = false; for (let i = 0, n = w.length >> 1, j = n - 1; i < n; j = i++) if ((w[i * 2 + 1] > z) !== (w[j * 2 + 1] > z) && x < (w[j * 2] - w[i * 2]) * (z - w[i * 2 + 1]) / (w[j * 2 + 1] - w[i * 2 + 1]) + w[i * 2]) s = !s; if (s) o.water.push([c.gx & 7, c.gy & 7, w.length >> 1]); }
        return o;
      }, [x, z, y]);
      console.log(s, JSON.stringify(r));
    }
  } catch (e) { console.log('EXC', String(e && e.message || e).slice(0, 300)); }
  await H.close(); process.exit(0);
})();
