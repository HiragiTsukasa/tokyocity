// cost of _shift per building over all shown tiles (warm): the slowest buildings with lines, wall length, ways near
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('/tmp/claude-0/s/543019230490/scratchpad/tg/tools/places.js');
const a = process.argv.slice(2), place = a[0];
(async () => {
  const [lat, lon] = P[place] || place.split(',').map(Number);
  const H = await G.start({});
  try {
    await H.boot(`autostart=1&nosave=1&q=${a[1] || 'high'}&plateau=1&lat=${lat}&lon=${lon}`, 300000);
    await H.settle(300000, 5);
    await H.page.waitForTimeout(1500);
    const r = await H.page.evaluate(() => {
      const G = window.__tw, pl = G.plateau, all = [];
      let total = 0, count = 0;
      for (let pass = 0; pass < 2; pass++) {   // (second pass counts: warm)
        all.length = 0; total = 0; count = 0;
        for (const t of pl._shown) {
          const nb = t.bld.length / 12, ways = pl._ways(t, 30);
          const n = { bld: t.bld, segs: t.segs, ox: t.ox, oz: t.oz, hm: t.hm, how: new Uint8Array(nb), glo: new Float32Array(nb), runLo: new Float32Array(t.segs.length / 4), runHi: new Float32Array(t.segs.length / 4) };
          pl._gc = null;
          for (let i = 0; i < nb; i++) {
            const y = pl._trueY(n, i), t0 = performance.now(); pl._shift(n, i, y, ways); const d = performance.now() - t0; total += d; count++;
            const o = i * 12; let len = 0; for (let k = t.bld[o + 8], e = k + t.bld[o + 9]; k < e; k++) len += Math.hypot(t.segs[k * 4 + 2] - t.segs[k * 4], t.segs[k * 4 + 3] - t.segs[k * 4 + 1]);
            all.push([+d.toFixed(2), t.bld[o + 9], Math.round(len), Math.round(t.bld[o + 2] - t.bld[o]) + 'x' + Math.round(t.bld[o + 3] - t.bld[o + 1]), ways.length / 7]);
          }
        }
      }
      all.sort((a, b) => b[0] - a[0]);
      const ds = all.map((x) => x[0]).sort((a, b) => a - b);
      return { count, totalMs: +total.toFixed(1), meanMs: +(total / count).toFixed(3), p99: ds[Math.floor(ds.length * 0.99)], over1ms: ds.filter((d) => d > 1).length, top: all.slice(0, 8) };
    });
    console.log(place, JSON.stringify(r));
  } catch (e) { console.log(place, 'FAILED', e.message); }
  await H.close();
})();
