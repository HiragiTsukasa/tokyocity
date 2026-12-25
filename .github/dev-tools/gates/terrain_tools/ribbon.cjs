// Narrow open channels (OSM waterway lines, mostly no water polygon): what do the 1 m model (z17) and the game's z15 mosaic see?
const L = require('./lib.cjs'), O = require('./ofm.cjs'), M = require('./mosaic.cjs');
const SITES = [['神田川 高田馬場', 35.71300, 139.70300], ['目黒川 中目黒', 35.64400, 139.69900], ['渋谷川 並木橋', 35.65420, 139.70560], ['善福寺川 和田堀', 35.68900, 139.64300], ['妙正寺川 中井', 35.71480, 139.68700],
  ['石神井川 練馬高野台', 35.74250, 139.61650], ['野川 調布', 35.65900, 139.55700], ['呑川 大岡山', 35.60500, 139.68800], ['残堀川 立川', 35.71100, 139.39500], ['古川 麻布十番', 35.65450, 139.73850]];
const med = a => { if (!a.length) return NaN; const s = Float64Array.from(a).sort(); return s[s.length >> 1]; };
const pct = (a, p) => { if (!a.length) return NaN; const s = Float64Array.from(a).sort(); return s[Math.min(s.length - 1, Math.floor(s.length * p))]; };
(async () => {
  console.log('site | class tunnel? | n sections | z17: bed(min in ±5 m) , bank(median 12..20 m), depth=bank-bed (med/p10/p90), channel width at half depth (m) | z15 mosaic: centre-bank (med), min(±6 m)-bank (med), void share | polygon?');
  for (const [name, lat, lon] of SITES) {
    const m = L.metresPerDeg(lat), half = 160, pad = half / m.mLon, padLat = half / m.mLat;
    const ww = await O.layerFeatures('waterway', lon - pad, lat - padLat, lon + pad, lat + padLat), wp = await O.layerFeatures('water', lon - pad, lat - padLat, lon + pad, lat + padLat);
    const polys = wp.filter(f => f.type === 3 && f.props.brunnel !== 'tunnel').length;
    const depth = [], width = [], c15 = [], m15 = [], cls = {}; let voids = 0, nsec = 0;
    for (const f of ww) {
      if (f.type !== 2) continue; const key = (f.props.class || '?') + (f.props.brunnel ? '/' + f.props.brunnel : ''); 
      for (const g of f.geom) {
        const pts = O.ringLL(g, f.tx, f.ty, f.ext).map(p => [(p[0] - lon) * m.mLon, -(p[1] - lat) * m.mLat]);
        for (let k = 0; k + 1 < pts.length; k++) {
          const [x0, y0] = pts[k], [x1, y1] = pts[k + 1], len = Math.hypot(x1 - x0, y1 - y0); if (len < 1) continue; const ux = (x1 - x0) / len, uy = (y1 - y0) / len;
          for (let s = 5; s < len; s += 10) {
            const cx = x0 + ux * s, cy = y0 + uy * s; if (Math.abs(cx) > half || Math.abs(cy) > half) continue;
            if (f.props.brunnel === 'tunnel') { cls[key] = (cls[key] || 0) + 1; continue; }
            const prof = []; let anyVoid = false;
            for (let d = -20; d <= 20; d += 1) { const px = cx - uy * d, py = cy + ux * d; const h = await L.sampleLayer('dem1a_png', 17, lon + px / m.mLon, lat - py / m.mLat, true); prof.push(h); }
            const inner = prof.slice(15, 26).filter(v => v === v), outer = prof.filter((v, i) => v === v && (i <= 8 || i >= 32));
            if (!outer.length) continue; const bank = med(outer);
            let bed; if (inner.length < 11) { anyVoid = true; } bed = inner.length ? Math.min(...inner) : NaN;
            cls[key] = (cls[key] || 0) + 1; nsec++;
            if (bed === bed) { depth.push(bank - bed); let w = 0; for (let i = 0; i < prof.length; i++) if (!(prof[i] === prof[i]) || prof[i] < bank - (bank - bed) / 2) w++; width.push(w); }
            const hc = await M.heightLL(lon + cx / m.mLon, lat - cy / m.mLat); c15.push(hc - bank);
            let mn = Infinity; for (let d = -6; d <= 6; d += 2) { const px = cx - uy * d, py = cy + ux * d; const h = await M.heightLL(lon + px / m.mLon, lat - py / m.mLat); if (h < mn) mn = h; } m15.push(mn - bank);
            const gi = Math.floor(L.lonToX(lon + cx / m.mLon, 15) * 256), gj = Math.floor(L.latToY(lat - cy / m.mLat, 15) * 256); if ((await M.px(gi, gj))[1] || anyVoid) voids++;
          }
        }
      }
    }
    const f1 = v => (v === v ? v.toFixed(1) : 'n/a');
    console.log(`${name} | ${JSON.stringify(cls)} | ${nsec} | depth ${f1(med(depth))}/${f1(pct(depth, 0.1))}/${f1(pct(depth, 0.9))} width ${f1(med(width))} | centre ${f1(med(c15))} min ${f1(med(m15))} (p10 ${f1(pct(m15, 0.1))}, p90 ${f1(pct(m15, 0.9))}) void ${(100 * voids / Math.max(1, nsec)).toFixed(0)}% | polys ${polys}`);
  }
})();
