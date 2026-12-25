// Base-minus-ground statistics of the real buildings (PLATEAU) at a place, measured in the running game.
// usage: node seat.js <place|lat,lon> [--q high] [--r 260] [--mobile] [--json file] [--extra query]
//   base    true elevation of the model's lowest vertex (terrain.ellipsoidalToY of the tile's ellipsoidal height)
//   gLo/gHi lowest / highest DRAWN ground along the model's wall lines (the lattice of the built cells, every 2 m)
//   dem     lowest raw elevation data along the same lines (terrain.heightAt)
//   seat    where the model's floor was put
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('/tmp/claude-0/s/543019230490/scratchpad/tg/tools/places.js');
const fs = require('fs');
const a = process.argv.slice(2), place = a[0];
const opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
const flag = (k) => a.includes('--' + k);
const MEASURE = `(async (R) => {
  const G = window.__tw, pl = G.plateau, w = G.world, tr = G.terrain, p = G.player.pos, rows = [];
  const geo = await import('./js/geo.js?' + (globalThis.VQ || 'v=4'));
  for (const t of pl._shown) {
    const B = t.bld, sg = t.segs, nb = B.length / 12;
    for (let i = 0; i < nb; i++) {
      const o = i * 12, cnt = B[o + 9];
      if (!cnt || B[o + 4] < 2.2) continue;
      const cx = (B[o] + B[o + 2]) / 2, cz = (B[o + 1] + B[o + 3]) / 2;
      if (Math.hypot(cx - p.x, cz - p.z) > R) continue;
      const ll = geo.worldToLonLat(B[o + 5], B[o + 6]), base = tr.ellipsoidalToY(ll.lon, ll.lat, B[o + 10]);
      let lo = Infinity, hi = -Infinity, dlo = Infinity, q3 = true, n = 0, len = 0;
      for (let k = B[o + 8]; k < B[o + 8] + cnt; k++) {
        const ax = sg[k * 4] + t.ox, az = sg[k * 4 + 1] + t.oz, ex = sg[k * 4 + 2] + t.ox - ax, ez = sg[k * 4 + 3] + t.oz - az, l = Math.hypot(ex, ez), m = Math.max(1, Math.ceil(l / 2));
        len += l;
        for (let q = 0; q <= m; q++) {
          const x = ax + ex * q / m, z = az + ez * q / m, c = w.cellAt(x, z);
          if (!c) continue;
          if (c.terrainQuality < 3) q3 = false;
          const y = c.lat.heightAt(x, z), d = tr.heightAt(x, z);
          n++; if (y < lo) lo = y; if (y > hi) hi = y; if (d < dlo) dlo = d;
        }
      }
      if (!n) continue;
      rows.push({ lon: +ll.lon.toFixed(6), lat: +ll.lat.toFixed(6), base: +base.toFixed(3), lo: +lo.toFixed(3), hi: +hi.toFixed(3), dem: +dlo.toFixed(3), seat: +t.seat[i].toFixed(3), top: +B[o + 4].toFixed(1), w: +(B[o + 2] - B[o]).toFixed(0), d: +(B[o + 3] - B[o + 1]).toFixed(0), len: +len.toFixed(0), q3, lod: t.leaf.set.lod });
    }
  }
  return { rows, y: G.player.groundY, tiles: pl._shown.length, stats: pl.stats };
})`;
const pct = (v, q) => { if (!v.length) return NaN; const s = v.slice().sort((x, y) => x - y); const i = (s.length - 1) * q, f = Math.floor(i); return s[f] + (s[Math.min(s.length - 1, f + 1)] - s[f]) * (i - f); };
const f2 = (x) => (x >= 0 ? '+' : '') + x.toFixed(2);
function line(name, v) { return `${name.padEnd(34)} n ${String(v.length).padStart(4)}  med ${f2(pct(v, 0.5))}  p5 ${f2(pct(v, 0.05))}  p95 ${f2(pct(v, 0.95))}  min ${f2(Math.min(...v))}  max ${f2(Math.max(...v))}`; }
(async () => {
  const [lat, lon] = P[place] || place.split(',').map(Number);
  const H = await G.start({ mobile: flag('mobile') });
  let code = 0;
  try {
    await H.boot(`autostart=1&nosave=1&q=${opt('q', 'high')}&plateau=1&lat=${lat}&lon=${lon}` + (opt('extra', '') ? '&' + opt('extra', '') : ''), 300000);
    const s = await H.settle(300000, 5);
    await H.page.waitForTimeout(2500);
    const r = await H.page.evaluate(MEASURE + '(' + (+opt('r', 260)) + ')');
    const rows = r.rows;
    console.log(`\n== ${place} (${lat},${lon})  ground y ${r.y.toFixed(2)}  tiles ${r.tiles}  buildings ${rows.length}  (LOD${[...new Set(rows.map(x => x.lod))].join('/')})  settle ${s}s  all final terrain: ${rows.every(x => x.q3)}`);
    const dLo = rows.map(x => x.base - x.lo), dHi = rows.map(x => x.base - x.hi), dDem = rows.map(x => x.base - x.dem), mv = rows.map(x => x.seat - x.base), rel = rows.map(x => x.hi - x.lo), lat2 = rows.map(x => x.lo - x.dem);
    console.log(line('base - lowest drawn ground', dLo));
    console.log(line('base - highest drawn ground', dHi));
    console.log(line('base - lowest elevation data', dDem));
    console.log(line('drawn - data (lowest, per bldg)', lat2));
    console.log(line('relief along the walls', rel));
    console.log(line('seat - base (moved by)', mv));
    const up = rows.filter(x => x.seat - x.base > 0.004), dn = rows.filter(x => x.seat - x.base < -0.004), same = rows.length - up.length - dn.length;
    console.log(`at true elevation ${same} (${(same / rows.length * 100).toFixed(1)} %), raised ${up.length} (${(up.length / rows.length * 100).toFixed(1)} %, median ${f2(pct(up.map(x => x.seat - x.base), 0.5))}), lowered ${dn.length} (${(dn.length / rows.length * 100).toFixed(1)} %, median ${f2(pct(dn.map(x => x.seat - x.base), 0.5))})`);
    const big = (thr) => rows.filter(x => Math.abs(x.seat - x.base) > thr).length;
    console.log(`moved by more than 0.2 m: ${big(0.2)}, 0.5 m: ${big(0.5)}, 1 m: ${big(1)}, 2 m: ${big(2)}`);
    const worst = rows.slice().sort((x, y) => Math.abs(y.seat - y.base) - Math.abs(x.seat - x.base)).slice(0, 6);
    for (const x of worst) console.log(`   worst: ${x.lat},${x.lon}  ${x.w}x${x.d} m h ${x.top}  base ${x.base}  ground ${x.lo}..${x.hi}  data-min ${x.dem}  seat ${x.seat}  (${f2(x.seat - x.base)})`);
    const st = r.stats;
    console.log(`seats ${st.seats} reseats ${st.reseats} moved ${st.moved} skirts ${st.skirts} cut ${st.skirtCut} msSeat ${st.msSeat.toFixed(1)} max ${st.msSeatMax.toFixed(1)}`);
    if (opt('json', null)) fs.writeFileSync(opt('json'), JSON.stringify({ place, lat, lon, rows }));
    const er = H.errs();
    console.log('errors', er.length, er.slice(0, 3).join(' | '));
    if (er.length) code = 1;
  } catch (e) { console.log(place, 'FAILED', e.message, '\n', H.errs().slice(0, 5).join('\n')); code = 2; }
  await H.close();
  process.exit(code);
})();
