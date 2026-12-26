// node bents.js <lat> <lon> <X> <Z> [R] : the supports of the data within R m of (X, Z) (decks that are not footbridges), in the game that runs:
// kind, source, flags of each column, whether the game has a collision box at its place, and the streets of the map on the ground near it.
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
(async () => {
  const [lat, lon, X, Z, R = 80] = process.argv.slice(2), H = await G.start({ viewport: { width: 640, height: 360 } }), pg = H.page;
  try {
    await H.boot(`autostart=1&nosave=1&q=low&lat=${lat}&lon=${lon}`, 400000); await pg.waitForTimeout(2000);
    await pg.evaluate(([X, Z]) => { const G = window.__tw; G.player.teleport(X, Z, 0); }, [+X, +Z]); await pg.waitForTimeout(1500); await H.settle(200000, 4);
    const out = await pg.evaluate(async ([X, Z, R]) => {
      for (const f of ['structdata', 'structlevels', 'structshapes', 'walldata', 'stationdata']) await import(new URL('js/' + f + '.js?v=7', location.href).href);
      const S = globalThis.TWStruct, F = globalThis.TWShapes.FLAG, w = window.__tw.world, lines = [];
      const store = new S.Store({ base: new URL('data/struct/', location.href).href, fetch: (p) => fetch(p).then((r) => (r.ok ? r.arrayBuffer().then((b) => new Uint8Array(b)) : null)), keep: 40 });
      const boxes = [], roads = [];
      for (const c of w.cells.values()) { for (const k of c.columns) boxes.push(k); for (const r of c.roads || []) roads.push(r); }
      const segD = (P, x, z) => { let best = 1e9; for (let i = 0; i + 3 < P.length; i += 2) { const ax = P[i], az = P[i + 1], dx = P[i + 2] - ax, dz = P[i + 3] - az, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), d = Math.hypot(x - ax - dx * t, z - az - dz * t); if (d < best) best = d; } return best; };
      const fl = (f) => Object.keys(F).filter((k) => f & F[k]).join('+') || '-', seen = new Set();
      for (const c of w.cells.values()) {
        const a = S.tileAt((c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2), key = Math.floor(a[0]) + ',' + Math.floor(a[1]); if (seen.has(key)) continue; seen.add(key);
        const t = await store.load(Math.floor(a[0]), Math.floor(a[1])); if (!t || !t.shapes) continue;
        const T = t.shapes;
        for (let k = 0; k < T.count.decks; k++) {
          const D = T.deck(k); if (D.cls === 'foot') continue;
          for (let i = D.first; i < D.first + D.count; i++) {
            const b = T.bent(i); if (Math.hypot(b.x - X, b.z - Z) > R) continue;
            const cols = b.cols.map((q) => { const x = b.x - b.dz * q.o, z = b.z + b.dx * q.o; let best = 1e9; for (const k of boxes) { const d = Math.hypot(k.x - x, k.z - z); if (d < best) best = d; }
              let rd = ''; for (const r of roads) { if (r.tunnel || r.cls === 'rail' || r.cls === 'transit' || r.cls === 'path' || r.cls === 'foot') continue; const d = segD(r.pts, x, z); if (d < r.width / 2 + (r.sidewalk || 0)) rd += ' [' + r.cls + (r.oneway ? ' 1w' : ' 2w') + ' w' + r.width + ' d' + d.toFixed(1) + (r.bridge ? ' br' : '') + (r.ey ? ' ey' : '') + ']'; }
              return 'o' + q.o.toFixed(1) + ' ' + fl(q.flags) + ' a' + q.a.toFixed(1) + ' b' + q.b.toFixed(1) + ' foot' + q.foot.toFixed(1) + (best < 0.06 ? ' BOX' : ' no box(' + best.toFixed(1) + ')') + rd; });
            lines.push([Math.hypot(b.x - X, b.z - Z), `${D.cls} ${D.name || ''} d${k} i${i - D.first}/${D.count} (${b.x.toFixed(0)},${b.z.toFixed(0)}) y${b.y.toFixed(1)} ${b.kind} ${b.src} fl ${fl(b.flags)} w${(b.w || 0).toFixed(1)} | ` + cols.join(' | ')]);
          }
        }
      }
      lines.sort((a, b) => a[0] - b[0]); return lines.map((l) => l[0].toFixed(0) + ' m  ' + l[1]);
    }, [+X, +Z, +R]);
    for (const l of out) console.log(l); console.log('errors', H.errs().length);
  } catch (e) { console.log('FAILED', String(e.stack || e).slice(0, 400)); }
  await H.close(); process.exit(0);
})();
