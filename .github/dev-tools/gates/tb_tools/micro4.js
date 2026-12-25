// cost of a full write of the foundation walls of every shown tile (warm), and of a whole urgent re-seat of every tile
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('/tmp/claude-0/s/543019230490/scratchpad/tg/tools/places.js');
const a = process.argv.slice(2), place = a[0];
(async () => {
  const [lat, lon] = P[place] || place.split(',').map(Number);
  const H = await G.start({ mobile: a.includes('--mobile') });
  try {
    await H.boot(`autostart=1&nosave=1&q=${a[1] || 'high'}&plateau=1&lat=${lat}&lon=${lon}`, 300000);
    await H.settle(300000, 5);
    await H.page.waitForTimeout(1500);
    const r = await H.page.evaluate(() => {
      const G = window.__tw, pl = G.plateau, sk = [], full = [];
      for (let pass = 0; pass < 3; pass++) {
        sk.length = 0; full.length = 0;
        for (const t of pl._shown) {
          if (!t.skirt) continue;
          const A = t.meshes[t.skirt.k].geometry.attributes;
          A.position.array.fill(NaN, 0, t.skirt.cap * 18);
          let t0 = performance.now(); pl._skirt(t); sk.push([+(performance.now() - t0).toFixed(2), t.skirt.used, t.skirt.cap, t.bld.length / 12]);
          t.sd.fill(1); t0 = performance.now(); pl._seat(t, false, 0); full.push([+(performance.now() - t0).toFixed(2), t.bld.length / 12, t.segs.length / 4]);
        }
      }
      sk.sort((a, b) => b[0] - a[0]); full.sort((a, b) => b[0] - a[0]);
      const sum = (v) => +v.reduce((s, x) => s + x[0], 0).toFixed(1);
      return { tiles: sk.length, skirtFullWrite: { totalMs: sum(sk), top: sk.slice(0, 4) }, wholeReseat: { totalMs: sum(full), top: full.slice(0, 4) } };
    });
    console.log(place, JSON.stringify(r));
  } catch (e) { console.log(place, 'FAILED', e.message); }
  await H.close();
})();
