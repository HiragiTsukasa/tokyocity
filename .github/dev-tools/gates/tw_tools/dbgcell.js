// dumps shores, water surfaces and railings of the built cells near a point: node dbgcell.js <lat,lon | x:z> <radius> [--at lat,lon to boot]
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js');
const a = process.argv.slice(2);
(async () => {
  let x, z, lat, lon;
  if (a[0].includes(':')) { [x, z] = a[0].split(':').map(Number); lon = 139.7671 + x / 90425; lat = 35.6812 - z / 110946; }
  else { [lat, lon] = P[a[0]] || a[0].split(',').map(Number); x = (lon - 139.7671) * 90425; z = -(lat - 35.6812) * 110946; }
  const R = +a[1] || 40;
  const H = await G.start({ viewport: { width: 700, height: 500 } });
  try {
    await H.boot(`autostart=1&nosave=1&q=mid&plateau=0&lat=${lat}&lon=${lon}`, 300000); await H.settle(300000, 4);
    const out = await H.page.evaluate(([x, z, R]) => {
      const W = window.__tw.world, o = [];
      const near = (p, n) => { let d = Infinity; for (let i = 0; i + 1 < n; i++) { const ax = p[i * 2], az = p[i * 2 + 1], ex = p[i * 2 + 2] - ax, ez = p[i * 2 + 3] - az, l2 = ex * ex + ez * ez || 1; let t = ((x - ax) * ex + (z - az) * ez) / l2; t = Math.max(0, Math.min(1, t)); d = Math.min(d, Math.hypot(ax + ex * t - x, az + ez * t - z)); } return d; };
      for (const c of W.cells.values()) {
        for (const s of c.shores || []) if (near(s.p, s.n) < R) o.push([c.gx + ',' + c.gy, 'shore', 'b' + s.b, 'face ' + s.face, s.rail ? 'RAIL' : '', s.top !== undefined ? 'top ' + s.top.toFixed(2) : '', Array.from({ length: s.n }, (_, i) => `${s.p[i * 2].toFixed(1)},${s.p[i * 2 + 1].toFixed(1)}:${s.lv[i].toFixed(2)}/${c.lat.heightAt(s.p[i * 2], s.p[i * 2 + 1]).toFixed(2)}`).join(' ')].join(' '));
        if (c.opening) { for (const s of c.opening.surf) if (near(s.ring, s.ring.length >> 1) < R) o.push([c.gx + ',' + c.gy, 'SURF b' + s.b, Array.from({ length: s.ring.length >> 1 }, (_, i) => `${s.ring[i * 2].toFixed(1)},${s.ring[i * 2 + 1].toFixed(1)}:${s.y[i].toFixed(2)}`).join(' ')].join(' ')); for (const q of c.opening.quads) if (near(q.p, 4) < R) o.push([c.gx + ',' + c.gy, 'quad b' + q.b, Array.from({ length: 4 }, (_, i) => `${q.p[i * 2].toFixed(1)},${q.p[i * 2 + 1].toFixed(1)}:${q.y[i].toFixed(2)}`).join(' ')].join(' ')); }
        for (const d of c.decks) if (d.ring) { if (near(d.ring, d.ring.length >> 1) < R) o.push(["PLATE", (d.y || 0).toFixed(2), Array.from(d.ring).map((v) => v.toFixed(1)).join(" ")].join(" ")); } else if (near(d.pts, d.pts.length >> 1) < R) o.push([c.gx + ',' + c.gy, 'DECK', d.rail ? 'rail' : d.ring ? 'plate' : d.rd ? d.rd.cls : '', 'l' + (+d.l).toFixed(1) + ' r' + (+d.r).toFixed(1), Array.from({ length: d.pts.length >> 1 }, (_, i) => `${d.pts[i * 2].toFixed(1)},${d.pts[i * 2 + 1].toFixed(1)}:${(d.ey[i]).toFixed(2)}`).join(' ')].join(' '));
      }
      return o;
    }, [x, z, R]);
    for (const l of out) console.log(l.slice(0, 900));
  } catch (e) { console.log('FAILED', e.message, H.errs().slice(0, 3)); }
  await H.close(); process.exit(0);
})();
