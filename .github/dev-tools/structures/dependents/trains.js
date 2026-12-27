// trains.js <place,…>: do trains stop at the platforms, and how high do they run? ROOT=<checkout>
const L = require('/tmp/claude-0/s/543019230490/scratchpad/td/tools/lib.js'), G = L.G, P = require('./places.json');
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
(async () => { for (const n of a[0].split(',')) {
  const p = P[n] || n.split(':').map(Number), H = await G.start({ viewport: { width: 800, height: 500 } });
  try {
    await H.boot(`autostart=1&nosave=1&q=mid&plateau=${opt('plateau', '0')}&lat=${p[0]}&lon=${p[1]}`, 230000); await H.settle(200000, 4); await H.page.evaluate(L.SURF);
    const r = await H.page.evaluate(async (secs) => {
      const G = window.__tw, W = G.world, T = G.traffic; let stops = 0, nosto = 0; const out = { stops: 0, on: 0, trains: 0, stands: [], pass: 0, crash: 0, jump: 0, y: [] };
      for (const c of W.cells.values()) for (const o of c.stops || []) { out.stops++; }
      const hit = new Set(); for (const s of T.segs.rail) for (const q of (T._platsOf ? T._platsOf(s) : null) || []) { out.on++; }
      G.noRender = true; const real = T.update.bind(T); T.update = () => {}; window.__surf.seed(5); T.reset(); const st = new Map(); let was = [];
      for (let f = 0; f < secs * 30; f++) { G.time += 1 / 30; real(1 / 30); if (f % 200 === 199) await new Promise((r) => setTimeout(r, 0));
        T.trains.forEach((t, i) => { if (!t.on) { was[i] = null; return; } const w = was[i]; if (!w) { out.trains++; st.set(i, 0); } else { if (Math.hypot(t.hx - w.x, t.hz - w.z) > 1.2 && Math.abs(t.T - w.T) < 1) out.jump++; }
          if (t.v < 0.05) { st.set(i, (st.get(i) || 0) + 1); if (st.get(i) === 60) { const m = t.T - t.ncars * t.clen / 2; const k = T._onRails(t, m), x = T._sx, y = T._sy, z = T._sz; let d = 1e9, dy = 0; for (const c of W.cells.values()) for (const o of c.stops || []) { const e = Math.hypot(o.x - x, o.z - z); if (e < d) { d = e; dy = y - o.y; } } out.stands.push([+x.toFixed(0), +z.toFixed(0), +y.toFixed(1), +(y - W.terrainY(x, z)).toFixed(1), 'off ' + d.toFixed(1), 'dy ' + dy.toFixed(2), t.ncars, t.halt < 1e9 ? 'halt' : '']); } } else st.set(i, 0);
          was[i] = { x: t.hx, z: t.hz, T: t.T }; });
        const [u, v] = T.trains; if (u.on && v.on && f % 15 === 0) for (let a = 0; a < u.ncars; a++) { T._onRails(u, u.T - (a + 0.5) * u.clen); const x = T._sx, y = T._sy, z = T._sz; let c = 0; for (let b = 0; b < v.ncars; b++) { T._onRails(v, v.T - (b + 0.5) * v.clen); if (Math.hypot(T._sx - x, T._sz - z) < 1.5 && Math.abs(T._sy - y) < 2) c = 1; } if (c) { out.crash++; break; } } }
      return out;
    }, +opt('secs', 400));
    console.log(n, 'platform tracks', r.stops, 'found on drawn tracks', r.on, 'trains', r.trains, 'stands', r.stands.length, 'crash', r.crash, 'jump', r.jump, 'errors', H.errs().length); for (const s of r.stands) console.log('   ', JSON.stringify(s));
  } catch (e) { console.log(n, 'FAILED', e.stack.slice(0, 300)); } await H.close(); } process.exit(0); })();
