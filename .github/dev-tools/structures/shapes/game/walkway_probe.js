// node dbg3.js lat lon "x,z;x,z" : the real models that cover a place, and the pieces of raised footways there with what the rule for walkways sees
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
(async () => {
  const [lat, lon, pts] = process.argv.slice(2), H = await G.start({ viewport: { width: 640, height: 360 } }), pg = H.page;
  try {
    await H.boot(`autostart=1&nosave=1&q=mid&lat=${lat}&lon=${lon}`, 400000); await pg.waitForTimeout(2000); await H.settle(200000, 4);
    const r = await pg.evaluate((PTS) => {
      const G = window.__tw, P = G.plateau, w = G.world, out = [];
      for (const [X, Z] of PTS) {
        const o1 = { at: [X, Z], ground: +w.terrainY(X, Z).toFixed(1), models: [], decks: [] };
        for (const t of P._shown) { const B = t.bld, n = B.length / 12; for (let i = 0; i < n; i++) { const o = i * 12; if (X < B[o] || X > B[o + 2] || Z < B[o + 1] || Z > B[o + 3]) continue; const y = P._topOf(t, i, X, Z); if (y === -Infinity) continue; const C = t.cut && t.cut.get(i);
          o1.models.push({ tile: t.key, i, box: [B[o], B[o + 1], B[o + 2], B[o + 3]].map(Math.round), h: +B[o + 4].toFixed(1), seat: t.seat ? +t.seat[i].toFixed(1) : 0, topHere: +y.toFixed(1), res: +t.hm.res.toFixed(2), cv: t.cv ? t.cv[i] : -1, cut: C ? { kind: C.kind, bands: C.bands ? C.bands.length : 0, ground: C.bands ? C.bands.filter((b) => b.ground).length : 0, cells: C.cells.length, plan: !!C.plan, pw: C.plan ? C.plan.ways.length : 0 } : null });
          for (const c of w.cells.values()) for (const d of c.decks) { if (!d.path || d.ring) continue; const p = d.pts; for (let k = 0; k + 3 < p.length; k += 2) { const ax = p[k], az = p[k + 1], bx = p[k + 2], bz = p[k + 3], l = Math.hypot(bx - ax, bz - az); if (l < 0.05) continue; const ux = (bx - ax) / l, uz = (bz - az) / l, s = (X - ax) * ux + (Z - az) * uz, e = (X - ax) * uz - (Z - az) * ux; if (s < -1 || s > l + 1 || Math.abs(e) > Math.max(d.l, d.r) + 6) continue;
            const ya = d.ey[k >> 1], yb = d.ey[(k >> 1) + 1], n2 = Math.max(2, Math.ceil(l / 2)), row = [];
            for (let q = 0; q <= n2; q++) { const ss = l * q / n2, x = ax + ux * ss, z = az + uz * ss, y0 = ya + (yb - ya) * q / n2, f = (e2) => { const v = P._topOf(t, i, x + uz * e2, z - ux * e2) - y0; return v === -Infinity ? 'x' : v.toFixed(1); }; row.push([f(d.l + 2.5), f(d.l + 1.2), f(0), f(-d.r - 1.2), f(-d.r - 2.5)].join(' ')); }
            o1.decks.push({ model: i, len: +l.toFixed(1), l: d.l, r: d.r, th: d.th, y: [+ya.toFixed(1), +yb.toFixed(1)], beside: +e.toFixed(1), rows: row.slice(0, 12) }); } }
        } }
        out.push(o1);
      }
      return out;
    }, pts.split(';').map((p) => p.split(',').map(Number)));
    for (const o of r) { console.log(JSON.stringify({ at: o.at, ground: o.ground })); for (const m of o.models) console.log('  model', JSON.stringify(m)); for (const d of o.decks) console.log('  deck', JSON.stringify(d)); }
  } catch (e) { console.log('FAILED', String(e.stack || e).slice(0, 400)); }
  await H.close(); process.exit(0);
})();
