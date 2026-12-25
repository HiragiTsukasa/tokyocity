// micro-benchmarks in the page: _ways, _shift per building, kerbAt, lattice heightAt, terrain heightAt
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('/tmp/claude-0/s/543019230490/scratchpad/tg/tools/places.js');
const a = process.argv.slice(2), place = a[0];
(async () => {
  const [lat, lon] = P[place] || place.split(',').map(Number);
  const H = await G.start({});
  try {
    await H.boot(`autostart=1&nosave=1&q=high&plateau=1&lat=${lat}&lon=${lon}`, 300000);
    await H.settle(300000, 5);
    await H.page.waitForTimeout(1500);
    const r = await H.page.evaluate(() => {
      const G = window.__tw, pl = G.plateau, w = G.world, tr = G.terrain, out = [];
      const tiles = pl._shown.slice().sort((a, b) => b.bld.length - a.bld.length).slice(0, 3);
      for (const t of tiles) {
        const nb = t.bld.length / 12;
        let t0 = performance.now(); let ways; for (let k = 0; k < 5; k++) ways = pl._ways(t, 30); const msWays = (performance.now() - t0) / 5;
        t0 = performance.now(); let ways14; for (let k = 0; k < 5; k++) ways14 = pl._ways(t, 14); const msWays14 = (performance.now() - t0) / 5;
        // _shift on a copy of the fields it writes
        const n = { bld: t.bld, segs: t.segs, ox: t.ox, oz: t.oz, hm: t.hm, how: new Uint8Array(nb), glo: new Float32Array(nb), runLo: new Float32Array(t.segs.length / 4), runHi: new Float32Array(t.segs.length / 4) };
        let worst = 0, wi = -1; t0 = performance.now();
        for (let i = 0; i < nb; i++) { const a = performance.now(); pl._shift(n, i, pl._trueY(n, i), ways); const d = performance.now() - a; if (d > worst) { worst = d; wi = i; } }
        const msShift = performance.now() - t0;
        out.push({ nb, lines: t.segs.length / 4, waySegs: ways.length / 7, msWays: +msWays.toFixed(2), msWays14: +msWays14.toFixed(2), msShiftAll: +msShift.toFixed(1), perBuilding: +(msShift / nb).toFixed(3), worstBuilding: +worst.toFixed(2), worstLines: t.bld[wi * 12 + 9] });
      }
      const p = G.player.pos; let s = 0, t0 = performance.now();
      for (let k = 0; k < 20000; k++) s += w.kerbAt(p.x + (k % 200) - 100, p.z + ((k / 200) | 0) - 50);
      const kerb = (performance.now() - t0) / 20; t0 = performance.now();
      for (let k = 0; k < 20000; k++) s += w.terrainY(p.x + (k % 200) - 100, p.z + ((k / 200) | 0) - 50);
      const lat = (performance.now() - t0) / 20; t0 = performance.now();
      for (let k = 0; k < 20000; k++) s += tr.heightAt(p.x + (k % 200) - 100, p.z + ((k / 200) | 0) - 50) + tr.qualityAt(p.x + (k % 200) - 100, p.z + ((k / 200) | 0) - 50);
      const dem = (performance.now() - t0) / 20;
      return { tiles: out, usPerCall: { kerbAt: +kerb.toFixed(2), terrainY: +lat.toFixed(2), demHeightAndQuality: +dem.toFixed(2) } };
    });
    console.log(place, JSON.stringify(r, null, 1));
  } catch (e) { console.log(place, 'FAILED', e.message); }
  await H.close();
})();
