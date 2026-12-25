// real models that stand (partly) in the water: how far did seating move them?  node wetseat.js [ROOT via env]  name:lat:lon …
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
const PL = process.argv.slice(2).map((s) => { const [n, a, b] = s.split(':'); return [n, +a, +b]; });
(async () => {
  const H = await G.start({ mobile: true, dpr: 1, root: process.env.ROOT }), pg = H.page; let first = true;
  for (const [name, lat, lon] of PL) {
    if (first) { await H.boot(`autostart=1&nosave=1&q=mid&plateau=1&lite=1&lat=${lat}&lon=${lon}`, 240000); first = false; }
    else await pg.evaluate(async ([lat, lon]) => { const g = await window.__gate_geo(), p = g.lonLatToWorld(lon, lat); await window.__tw.ui.travelToPoint({ x: p.x, z: p.z }); }, [lat, lon]);
    await H.settle(240000, 4);
    const r = await pg.evaluate(() => {
      const G = window.__tw, W = G.world, P = G.plateau, BST = 12, out = { n: 0, wet: 0, moved: 0, list: [] };
      for (const t of P.tiles.values()) { if (!t.seat) continue; const nb = t.bld.length / BST;
        for (let i = 0; i < nb; i++) { const o = i * BST, B = t.bld, k0 = B[o + 8], kn = B[o + 9]; let w = 0, n = 0; out.n++;
          for (let k = k0; k < k0 + kn; k++) for (const u of [0.25, 0.75]) { const x = t.segs[k * 4] + (t.segs[k * 4 + 2] - t.segs[k * 4]) * u + t.ox, z = t.segs[k * 4 + 1] + (t.segs[k * 4 + 3] - t.segs[k * 4 + 1]) * u + t.oz; n++; if (W._wetAt(x, z)) w++; }
          if (!n || w / n < 0.1) continue; out.wet++; const d = t.seat[i] - P._trueY(t, i); if (Math.abs(d) > 0.3) out.moved++;
          if (Math.abs(d) > 0.3) out.list.push([+(d).toFixed(2), +(w / n).toFixed(2), Math.round(B[o + 5]), Math.round(B[o + 6]), 'h ' + (B[o + 7] || 0).toFixed(1), t.how[i], t.key + '#' + i, 'y ' + t.seat[i].toFixed(1)]); } }
      out.list.sort((a, b) => Math.abs(b[0]) - Math.abs(a[0])); out.list = out.list.slice(0, 8); return out;
    });
    console.log(name, 'models', r.n, 'with a wall over water', r.wet, 'of these moved > 0.3 m', r.moved); for (const l of r.list) console.log('    ', l.join(' | '));
  }
  console.log('errors', H.errs().length); await H.close(); process.exit(0);
})();
