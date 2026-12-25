// share of surface blocks under roads whose two triangles are coplanar (twist below a tolerance)
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js');
(async () => {
  for (const place of process.argv[2].split(',')) {
    const [lat, lon] = P[place]; const H = await G.start({ mobile: true });
    try {
      await H.boot(`autostart=1&nosave=1&q=mid&plateau=0&lat=${lat}&lon=${lon}`, 240000); await H.settle(180000, 4);
      const r = await H.page.evaluate(() => {
        const w = window.__tw.world, out = { samples: 0, t1: 0, t2: 0, t5: 0, t10: 0, sizes: {}, allBlocks: 0, allPlanar2: 0 };
        for (const c of w.cells.values()) {
          const lat = c.lat, n = lat.n, N1 = n + 1, h = lat.h, lv = lat.lv;
          const twist = (i, j) => { const z = lv[j * n + i], i0 = i - (i % z), j0 = j - (j % z), k = j0 * N1 + i0; return [Math.abs(h[k] + h[k + z * N1 + z] - h[k + z] - h[k + z * N1]), z]; };
          for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const z = lv[j * n + i]; if ((i % z) || (j % z)) continue; out.allBlocks++; if (twist(i, j)[0] < 0.002) out.allPlanar2++; }
          for (const rd of c.roads) {
            if (rd.elev || rd.tunnel) continue;
            const p = rd.pts, hw = rd.width / 2;
            for (let s = 0; s + 3 < p.length; s += 2) {
              const L = Math.hypot(p[s + 2] - p[s], p[s + 3] - p[s + 1]), st = Math.max(1, Math.round(L / 3)), tx = (p[s + 2] - p[s]) / (L || 1), tz = (p[s + 3] - p[s + 1]) / (L || 1);
              for (let q = 0; q < st; q++) for (const off of [-hw * 0.8, 0, hw * 0.8]) {
                const f = (q + 0.5) / st, x = p[s] + (p[s + 2] - p[s]) * f - tz * off, z = p[s + 1] + (p[s + 3] - p[s + 1]) * f + tx * off;
                const i = Math.floor((x - lat.x0) * lat.ix), j = Math.floor((z - lat.z0) * lat.iz); if (i < 0 || j < 0 || i >= n || j >= n) continue;
                const [t, zz] = twist(i, j); out.samples++; if (t < 0.001) out.t1++; if (t < 0.002) out.t2++; if (t < 0.005) out.t5++; if (t < 0.01) out.t10++;
                const m = Math.round(zz * (lat.x1 - lat.x0) / n); out.sizes[m] = (out.sizes[m] || 0) + 1;
              }
            }
          }
        }
        const pc = (v) => +(v / out.samples * 100).toFixed(1);
        return { samples: out.samples, under1mm: pc(out.t1), under2mm: pc(out.t2), under5mm: pc(out.t5), under10mm: pc(out.t10), blockSizeUnderRoads: out.sizes, allBlocksPlanar2mmPct: +(out.allPlanar2 / out.allBlocks * 100).toFixed(1) };
      });
      console.log(place.padEnd(13), JSON.stringify(r));
    } catch (e) { console.log(place, 'FAILED', e.message); }
    await H.close();
  }
})();
