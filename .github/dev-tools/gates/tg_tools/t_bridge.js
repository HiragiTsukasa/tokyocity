// bridges (map flag) that are laid on the ground: how far they dip below the straight line between their ends
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js');
(async () => {
  for (const place of process.argv[2].split(',')) {
    const [lat, lon] = P[place]; const H = await G.start({ mobile: false });
    try {
      await H.boot(`autostart=1&nosave=1&q=high&plateau=0&lat=${lat}&lon=${lon}`, 240000); await H.settle(180000, 4);
      const r = await H.page.evaluate(() => {
        const w = window.__tw.world, out = [];
        for (const c of w.cells.values()) for (const rd of c.roads) {
          if (!rd.bridge || rd.elev || rd.tunnel) continue;
          const p = rd.pts; let len = 0, dip = 0, grade = 0; const n = p.length >> 1;
          const y0 = w.terrainY(p[0], p[1]), y1 = w.terrainY(p[n * 2 - 2], p[n * 2 - 1]);
          let L = 0; for (let i = 0; i + 3 < p.length; i += 2) L += Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]);
          let s = 0, prev = y0;
          for (let i = 0; i + 3 < p.length; i += 2) {
            const d = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]), st = Math.max(1, Math.ceil(d / 2));
            for (let k = 1; k <= st; k++) { const f = k / st, x = p[i] + (p[i + 2] - p[i]) * f, z = p[i + 1] + (p[i + 3] - p[i + 1]) * f, y = w.terrainY(x, z), ss = s + d * f, line = y0 + (y1 - y0) * ss / L;
              if (line - y > dip) dip = line - y; const g = Math.abs(y - prev) / (d / st); if (g > grade) grade = g; prev = y; }
            s += d;
          }
          out.push({ cls: rd.cls, len: +L.toFixed(0), dip: +dip.toFixed(1), grade: Math.round(grade * 100), w: rd.width });
        }
        out.sort((a, b) => b.dip - a.dip);
        return { pieces: out.length, dipOver1m: out.filter((o) => o.dip > 1).length, dipOver3m: out.filter((o) => o.dip > 3).length, worst: out.slice(0, 6) };
      });
      console.log(place.padEnd(13), JSON.stringify(r), 'errors', H.errs().length);
    } catch (e) { console.log(place, 'FAILED', e.message); }
    await H.close();
  }
})();
