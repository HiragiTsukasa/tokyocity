// where does the time of a complete re-seat pass go? (in the page, on the largest tiles)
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
      const G = window.__tw, pl = G.plateau, out = [];
      const tiles = pl._shown.slice().sort((a, b) => b.bld.length - a.bld.length).slice(0, 5);
      for (const t of tiles) {
        const nb = t.bld.length / 12; let verts = 0; for (const b of t.bids) verts += b.length;
        // (1) skirt alone, nothing changed
        let t0 = performance.now(); for (let k = 0; k < 5; k++) pl._skirt(t); const msSkirt = (performance.now() - t0) / 5;
        // (2) the vertex loop as in _seat (D all zero)
        const D = new Float32Array(nb); t0 = performance.now();
        for (let k = 0; k < t.meshes.length; k++) { const bid = t.bids[k], P = t.meshes[k].geometry.attributes.position.array; let y0 = Infinity, y1 = -Infinity; for (let v = 0, n = bid.length; v < n; v++) { const d = D[bid[v]]; if (d !== 0) P[v * 3 + 1] += d; const y = P[v * 3 + 1]; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
        const msVerts = performance.now() - t0;
        // (3) a whole pass through _seat with everything marked
        t.sd.fill(1); t0 = performance.now(); pl._seat(t, false, 0); const msAll = performance.now() - t0;
        // (4) the re-opening part: how many are opened
        let opened = 0; if (t.undo) for (const i of t.undo.keys()) if (t.cv && t.cv[i] >= 2) opened++;
        t0 = performance.now(); if (t.undo) for (const i of t.undo.keys()) if (t.cv && t.cv[i] >= 2) pl._openGround(t, i, t.cv[i] === 2); const msOpenGround = performance.now() - t0;
        out.push({ nb, lines: t.segs.length / 4, verts, meshes: t.meshes.length, skirtCap: t.skirt ? t.skirt.cap : 0, skirtUsed: t.skirt ? t.skirt.used : 0, msSkirt: +msSkirt.toFixed(2), msVerts: +msVerts.toFixed(2), msAll: +msAll.toFixed(2), opened, msOpenGround: +msOpenGround.toFixed(2) });
      }
      return out;
    });
    for (const x of r) console.log(place, JSON.stringify(x));
    console.log('errors', H.errs().length);
  } catch (e) { console.log(place, 'FAILED', e.message); }
  await H.close();
})();
