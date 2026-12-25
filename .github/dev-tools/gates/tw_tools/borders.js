// the surfaces of neighbouring built cells along their common borders: node borders.js <place | lat,lon | x:z> [root]
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js');
const a = process.argv.slice(2);
(async () => {
  let lat, lon;
  if (a[0].includes(':')) { const [x, z] = a[0].split(':').map(Number); lon = 139.7671 + x / 90425; lat = 35.6812 - z / 110946; } else [lat, lon] = P[a[0]] || a[0].split(',').map(Number);
  const H = await G.start({ root: a[1], viewport: { width: 700, height: 500 } });
  try {
    await H.boot(`autostart=1&nosave=1&q=mid&plateau=0&lat=${lat}&lon=${lon}`, 300000); await H.settle(300000, 4); await H.page.waitForTimeout(1500);
    const r = await H.page.evaluate(() => {
      const W = window.__tw.world, C = [...W.cells.values()], o = { cells: C.length, borders: 0, pts: 0, over1cm: 0, max: 0, list: [] };
      for (const c of C) for (const [dx, dy] of [[1, 0], [0, 1]]) {
        const n = C.find((q) => q.gx === c.gx + dx && q.gy === c.gy + dy); if (!n) continue;
        o.borders++; let m = 0, at = null, k = 0;
        for (let i = 0; i <= 512; i++) { const f = i / 512, x = dx ? c.x1 : c.x0 + (c.x1 - c.x0) * f, z = dx ? c.z0 + (c.z1 - c.z0) * f : c.z1, e = Math.abs(c.lat.heightAt(x, z) - n.lat.heightAt(x, z)); o.pts++; if (e > 0.01) { o.over1cm++; k++; } if (e > m) { m = e; at = [x.toFixed(1), z.toFixed(1), c.lat.heightAt(x, z).toFixed(2), n.lat.heightAt(x, z).toFixed(2)]; } }
        if (m > 0.01) o.list.push([m.toFixed(3), k, c.gx + ',' + c.gy, n.gx + ',' + n.gy, ...at, 'q', c.terrainQuality, n.terrainQuality, 'settled', c.settled, n.settled, 'rebuilt', !!c.rebuilt, !!n.rebuilt, 'n', c.lat.n, n.lat.n]);
        o.max = Math.max(o.max, m);
      }
      o.list.sort((p, q) => q[0] - p[0]); o.unsettled = W._unsettled.size; o.redo = W._redo.size; return o;
    });
    const l = r.list; delete r.list; console.log(a[0], JSON.stringify(r)); for (const q of l.slice(0, 12)) console.log('  ', q.join(' ')); console.log('errors', H.errs().length, H.errs().slice(0, 2).join('\n'));
  } catch (e) { console.log('FAILED', e.message, H.errs().slice(0, 3)); }
  await H.close(); process.exit(0);
})();
