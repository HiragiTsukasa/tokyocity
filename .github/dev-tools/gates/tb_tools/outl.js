// which tiles hold the buildings whose true base is far from the elevation data? prints tile url + building index + numbers
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('/tmp/claude-0/s/543019230490/scratchpad/tg/tools/places.js');
const a = process.argv.slice(2), place = a[0], thr = +(a[1] || 2);
(async () => {
  const [lat, lon] = P[place] || place.split(',').map(Number);
  const H = await G.start({});
  try {
    await H.boot(`autostart=1&nosave=1&q=high&plateau=1&lat=${lat}&lon=${lon}`, 300000);
    await H.settle(300000, 5);
    const r = await H.page.evaluate(`(async (thr) => {
      const G = window.__tw, pl = G.plateau, w = G.world, tr = G.terrain, out = [];
      const geo = await import('./js/geo.js?' + (globalThis.VQ || 'v=4'));
      for (const t of pl._shown) {
        const B = t.bld, sg = t.segs, nb = B.length / 12;
        for (let i = 0; i < nb; i++) {
          const o = i * 12, cnt = B[o + 9];
          if (!cnt || B[o + 4] < 2.2) continue;
          const ll = geo.worldToLonLat(B[o + 5], B[o + 6]), base = tr.ellipsoidalToY(ll.lon, ll.lat, B[o + 10]);
          let dlo = Infinity, dhi = -Infinity, n = 0, sum = 0;
          for (let k = B[o + 8]; k < B[o + 8] + cnt; k++) {
            const ax = sg[k * 4] + t.ox, az = sg[k * 4 + 1] + t.oz, ex = sg[k * 4 + 2] + t.ox - ax, ez = sg[k * 4 + 3] + t.oz - az, m = Math.max(1, Math.ceil(Math.hypot(ex, ez) / 2));
            for (let q = 0; q <= m; q++) { const d = tr.heightAt(ax + ex * q / m, az + ez * q / m); n++; sum += d; if (d < dlo) dlo = d; if (d > dhi) dhi = d; }
          }
          if (Math.abs(base - dlo) > thr) out.push({ url: t.leaf.url || t.url || (t.leaf.set && t.leaf.set.base) + '|' + (t.leaf.uri || t.leaf.content), i, lon: +ll.lon.toFixed(6), lat: +ll.lat.toFixed(6), base: +base.toFixed(2), h: +B[o + 10].toFixed(2), top: +B[o + 4].toFixed(1), dlo: +dlo.toFixed(2), dhi: +dhi.toFixed(2), dmean: +(sum / n).toFixed(2), keys: Object.keys(t.leaf).join(',') });
        }
      }
      return out;
    })(${thr})`);
    for (const x of r) console.log(JSON.stringify(x));
  } catch (e) { console.log('FAILED', e.message); }
  await H.close();
})();
