// Models whose floor lies far above the elevation data: what are they? Lists them with the models under / around them.
// usage: node floaters.js <place> [thr m] [--q high]
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('/tmp/claude-0/s/543019230490/scratchpad/tg/tools/places.js');
const a = process.argv.slice(2), place = a[0], thr = +(a[1] && !a[1].startsWith('--') ? a[1] : 2);
const opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
(async () => {
  const [lat, lon] = P[place] || place.split(',').map(Number);
  const H = await G.start({});
  try {
    await H.boot(`autostart=1&nosave=1&q=${opt('q', 'high')}&plateau=1&lat=${lat}&lon=${lon}`, 300000);
    await H.settle(300000, 5);
    await H.page.waitForTimeout(1500);
    const r = await H.page.evaluate(async (thr) => {
      const G = window.__tw, pl = G.plateau, w = G.world, tr = G.terrain, geo = await import('./js/geo.js?' + (globalThis.VQ || 'v=4')), out = [], all = [];
      for (const t of pl._shown) { const B = t.bld; for (let i = 0; i < B.length / 12; i++) all.push({ t, i, o: i * 12 }); }
      let n = 0, nAll = 0;
      for (const e of all) {
        const B = e.t.bld, o = e.o;
        if (B[o + 4] < 2.2) continue;
        const ll = geo.worldToLonLat(B[o + 5], B[o + 6]), base = tr.ellipsoidalToY(ll.lon, ll.lat, B[o + 10]);
        if (tr.qualityAt(B[o + 5], B[o + 6]) !== 3) continue;
        nAll++;
        // the elevation data at its corners and its middle
        let dlo = Infinity, dhi = -Infinity;
        for (const [x, z] of [[B[o], B[o + 1]], [B[o + 2], B[o + 1]], [B[o], B[o + 3]], [B[o + 2], B[o + 3]], [B[o + 5], B[o + 6]]]) { const h = tr.heightAt(x, z); if (h < dlo) dlo = h; if (h > dhi) dhi = h; }
        if (base - dhi < thr) continue;
        n++;
        // other models whose box overlaps and whose roof reaches up to this floor
        const under = [];
        for (const f of all) {
          if (f === e) continue;
          const C = f.t.bld, p = f.o;
          if (C[p + 2] < B[o] || C[p] > B[o + 2] || C[p + 3] < B[o + 1] || C[p + 1] > B[o + 3]) continue;
          const l2 = geo.worldToLonLat(C[p + 5], C[p + 6]), b2 = tr.ellipsoidalToY(l2.lon, l2.lat, C[p + 10]);
          const ox = Math.min(B[o + 2], C[p + 2]) - Math.max(B[o], C[p]), oz = Math.min(B[o + 3], C[p + 3]) - Math.max(B[o + 1], C[p + 1]);
          under.push({ base: +b2.toFixed(1), roof: +(b2 + C[p + 4]).toFixed(1), share: +((ox * oz) / ((B[o + 2] - B[o]) * (B[o + 3] - B[o + 1]))).toFixed(2), lines: C[p + 9] });
        }
        under.sort((a, b) => b.share - a.share);
        out.push({ lat: +ll.lat.toFixed(6), lon: +ll.lon.toFixed(6), w: +(B[o + 2] - B[o]).toFixed(0), d: +(B[o + 3] - B[o + 1]).toFixed(0), top: +B[o + 4].toFixed(1), base: +base.toFixed(2), data: [+dlo.toFixed(2), +dhi.toFixed(2)], above: +(base - dhi).toFixed(2), seat: +e.t.seat[e.i].toFixed(2), how: e.t.how[e.i], lines: B[o + 9], area: +B[o + 7].toFixed(0), cv: e.t.cv ? e.t.cv[e.i] : -1, textured: e.t.textured, under: under.slice(0, 3) });
      }
      out.sort((a, b) => b.above - a.above);
      return { n, nAll, out };
    }, thr);
    console.log(place, 'models with the floor more than', thr, 'm above the elevation data:', r.n, 'of', r.nAll);
    for (const e of r.out.slice(0, 40)) console.log(' ', e.lat + ',' + e.lon, `${e.w}x${e.d} area ${e.area} h${e.top} floor ${e.base} data ${e.data[0]}..${e.data[1]} above ${e.above} seat ${e.seat} how ${e.how} lines ${e.lines} cv ${e.cv}`, 'around:', JSON.stringify(e.under));
  } catch (e) { console.log(place, 'FAILED', e.message); }
  await H.close();
})();
