// stand.js <place,…> [--q high] [--secs 60] [--plateau 1]: what stands or moves inside a pier, a deck, a stair or a wall. ROOT=<checkout>
const L = require('/tmp/claude-0/s/543019230490/scratchpad/td/tools/lib.js'), G = L.G, P = require('./places.json');
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
(async () => {
  for (const n of a[0].split(',')) {
    const p = P[n] || n.split(':').map(Number), H = await G.start({ viewport: { width: 640, height: 400 } });
    try {
      await H.boot(`autostart=1&nosave=1&q=${opt('q', 'high')}&plateau=${opt('plateau', '1')}&lite=0&lat=${p[0]}&lon=${p[1]}`, 230000); await H.settle(200000, 4);
      await H.page.evaluate(L.SURF); await H.page.evaluate(async () => { const m = await import('./js/levels.js?' + window.VQ); window.__deckAt = m.deckAt; });
      const r = await H.page.evaluate(async (secs) => {
        const G = window.__tw, W = G.world, T = G.traffic, KN = ['', 'signal', 'lamp', 'pole', 'vending', 'sign', 'tree', 'pylon', 'rail', 'hedge', 'wall'], HT = [0, 5.2, 8.4, 9.1, 1.8, 2.5, 5.5, 5, 0.8, 0.8, 0], RD = [0, 0.1, 0.1, 0.15, 0.5, 0.15, 0.25, 0.3, 0.1, 0.3, 0];
        const out = { items: 0, bad: {}, list: [], wires: 0, wirebad: 0, wirelist: [] }, C = [...W.cells.values()], cols = [], bars = [];
        for (const c of C) { for (const q of c.columns) cols.push(q); for (const b of c.barriers || []) bars.push(b); }
        const add = (k, t, x, z, e) => { const key = KN[k] + ':' + t; out.bad[key] = (out.bad[key] || 0) + 1; if (out.list.length < 60) out.list.push([key, +x.toFixed(1), +z.toFixed(1), e]); };
        const inCol = (x, z, r, y0, y1) => { for (const c of cols) { const dx = x - c.x, dz = z - c.z; if (Math.abs(dx) + Math.abs(dz) > 60) continue; const u = Math.abs(dx * c.ux + dz * c.uz) - c.a, v = Math.abs(dx * c.uz - dz * c.ux) - c.w; if (u < r && v < r && c.y1 > y0 + 0.3) return c; } return null; };
        const segHit = (ax, az, bx, bz, cx, cz, dx, dz) => { const d = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx); if (Math.abs(d) < 1e-9) return -1; const t = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / d, u = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / d; return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? u : -1; };
        const barAt = (ax, az, bx, bz, y) => { for (const f of bars) { const q = f.pts; for (let k = 0; k + 3 < q.length; k += 2) { if (Math.min(q[k], q[k + 2]) > Math.max(ax, bx) || Math.max(q[k], q[k + 2]) < Math.min(ax, bx) || Math.min(q[k + 1], q[k + 3]) > Math.max(az, bz) || Math.max(q[k + 1], q[k + 3]) < Math.min(az, bz)) continue; const u = segHit(ax, az, bx, bz, q[k], q[k + 1], q[k + 2], q[k + 3]); if (u < 0) continue; const i = k / 2, h = f.y ? f.y[i] + (f.y[i + 1] - f.y[i]) * u : (f.di >= 0 ? W._decksAt(q[k], q[k + 1], undefined, 0, true).top : W.terrainY(q[k], q[k + 1])); const t = f.top ? f.top[i] + (f.top[i + 1] - f.top[i]) * u : h + 1; if (y > h - 1 && y < t + 0.3) return f; } } return null; };
        // ---- props
        G.props.recs.forEach((rec) => { const it = rec.items; if (!it) return; for (let o = 0; o < it.length; o += 11) {
          const k = it[o], x = it[o + 1], z = it[o + 2], y = it[o + 3]; if (k === 10) continue; out.items++;
          if (inCol(x, z, RD[k], y, y + HT[k])) add(k, 'pier', x, z, '');
          const R = Math.min(W.roofY(x, z, y), k === 6 ? Math.min(W.roofY(x + 1.2, z, y), W.roofY(x - 1.2, z, y), W.roofY(x, z + 1.2, y), W.roofY(x, z - 1.2, y)) : Infinity); if (R < y + HT[k]) add(k, 'deck', x, z, +(R - y).toFixed(1));
          const D = W._decksAt(x, z, y, 0).deck; if (D && D.stair) add(k, 'stair', x, z, '');
          if (barAt(x - 0.12, z - 0.12, x + 0.12, z + 0.12, y) || barAt(x - 0.12, z + 0.12, x + 0.12, z - 0.12, y)) add(k, 'wall', x, z, '');
        }
        // ---- wires
        if (rec.wire && rec.wires) { const p = rec.wire.geometry.attributes.position.array, ox = rec.cell.ox, oz = rec.cell.oz; for (let i = 0; i < rec.wires.length; i += 3) { out.wires++; let bad = '';
          for (let k = 0; k < 8 && !bad; k += 2) { const a = (rec.wires[i] + k) * 3; for (let t = 0; t <= 1; t += 0.2) { const x = p[a] + (p[a + 3] - p[a]) * t + ox, y = p[a + 1] + (p[a + 4] - p[a + 1]) * t, z = p[a + 2] + (p[a + 5] - p[a + 2]) * t + oz;
            for (const c of C) { if (bad) break; if (!c.decks.length || x < c.x0 - 30 || x > c.x1 + 30 || z < c.z0 - 30 || z > c.z1 + 30) continue; for (const d of c.decks) { if (x < d.x0 || x > d.x1 || z < d.z0 || z > d.z1) continue; let h; if (d.ring) { let on = false; const r = d.ring; for (let i = 0, n = r.length >> 1, j = n - 1; i < n; j = i++) if ((r[i * 2 + 1] > z) !== (r[j * 2 + 1] > z) && x < (r[j * 2] - r[i * 2]) * (z - r[i * 2 + 1]) / (r[j * 2 + 1] - r[i * 2 + 1]) + r[i * 2]) on = !on; if (!on) continue; h = d.along ? NaN : d.y; } else { const O = {}; h = window.__deckAt(d.pts, d.ey, x, z, O); if ((O.over > 0.02 && O.end) || O.e > (O.d >= 0 ? d.l : d.r)) continue; } if (y > h - d.th - 0.2 && y < h + (d.rail || d.motor ? 6 : 4) && h > W.terrainY(x, z) + 1.5) { bad = (d.rail ? 'rail' : d.motor ? 'motor' : 'other') + ' ' + (y - h).toFixed(1); break; } } }
            if (bad) { if (out.wirelist.length < 25) out.wirelist.push([bad, +x.toFixed(1), +z.toFixed(1)]); break; } } }
          if (bad) out.wirebad++; } } });
        // ---- traffic
        G.noRender = true; const real = T.update.bind(T); window.__surf.seed(1); T.reset(); T.update = () => {};
        const mv = out.move = { ped: 0, pedPier: 0, pedWall: 0, pedBld: 0, pedHigh: 0, pedStair: 0, pedLow: 0, car: 0, carPier: 0, carWall: 0, carDark: 0, carHigh: 0, carPath: 0, list: [] }, last = new Map(), g = {};
        const say = (t, x, z, e) => { const k = t + Math.round(x / 4) + ',' + Math.round(z / 4); if (!g[k]) { g[k] = [t, 0, +x.toFixed(1), +z.toFixed(1), e]; } g[k][1]++; };
        for (let f = 0; f < secs * 60; f++) { G.time += 1 / 60; real(1 / 60); if (f % 200 === 199) await new Promise((r) => setTimeout(r, 0)); if (f % 6) continue;
          for (const p of T.peds) { if (!p.st || !p.seg) { last.delete(p); continue; } mv.ped++; const y = p.gy; if (inCol(p.x, p.z, 0.2, y)) { mv.pedPier++; say('pedPier', p.x, p.z, p.seg.cls); } const L = last.get(p); if (L && Math.hypot(L.x - p.x, L.z - p.z) < 2) { if (barAt(L.x, L.z, p.x, p.z, y)) { mv.pedWall++; say('pedWall', p.x, p.z, p.seg.cls + '/' + p.seg.sub); } }
            if (W.isBlocked(p.x, p.z, 0.05, false, y)) { mv.pedBld++; say('pedBlocked', p.x, p.z, p.seg.cls + '/' + p.seg.sub); }
            const gr = W.terrainY(p.x, p.z); if (y > gr + 2) mv.pedHigh++; if (y < gr - 2) mv.pedLow++; if (p.seg.on && p.seg.on[p.i] && W._decksAt(p.x, p.z, y, 0).deck && W._decksAt(p.x, p.z, y, 0).deck.stair) mv.pedStair++; last.set(p, { x: p.x, z: p.z }); }
          for (const c of T.cars) { if (!c.st || !c.seg) { last.delete(c); continue; } mv.car++; let hit = false; for (const [s, w] of [[1, 1], [1, -1], [0, 1], [0, -1], [-1, 1], [-1, -1]]) { const x = c.x + c.hx * s * c.len / 2 + c.hz * w * c.hw, z = c.z + c.hz * s * c.len / 2 - c.hx * w * c.hw; if (inCol(x, z, 0.02, c.y)) hit = true; } if (hit) { mv.carPier++; say('carPier', c.x, c.z, c.seg.cls + ' ' + (c.seg.road.name || '')); }
            const ax = c.x + c.hz * c.hw, az = c.z - c.hx * c.hw, bx = c.x - c.hz * c.hw, bz = c.z + c.hx * c.hw; if (barAt(ax, az, bx, bz, c.y + 0.3)) { mv.carWall++; say('carWall', c.x, c.z, c.seg.cls + ' ' + (c.seg.road.name || '')); }
            const gr = W.terrainY(c.x, c.z); if (c.y > gr + 2) mv.carHigh++; if (c.y < gr - 2) mv.carDark++; if (c.seg.cls === 'path') mv.carPath++; }
        }
        mv.list = Object.values(g).sort((a, b) => b[1] - a[1]).slice(0, 30); mv.segs = { veh: T.segs.veh.length, ped: T.segs.ped.length, rail: T.segs.rail.length }; mv.cars = T.cars.filter((c) => c.st).length; mv.peds = T.peds.filter((c) => c.st).length;
        return out;
      }, +opt('secs', 60)).catch((e) => ({ err: e.message }));
      if (r.err) console.log(n, 'ERR', r.err); else { const m = r.move; console.log(n, 'props', r.items, JSON.stringify(r.bad), 'wires', r.wires, 'bad', r.wirebad, '| ped', m.ped, 'pier', m.pedPier, 'wall', m.pedWall, 'blocked', m.pedBld, 'high', m.pedHigh, 'stair', m.pedStair, 'low', m.pedLow, '| car', m.car, 'pier', m.carPier, 'wall', m.carWall, 'high', m.carHigh, 'low', m.carDark, 'errors', H.errs().length); require('fs').appendFileSync(opt('json', '../out/stand.ndjson'), JSON.stringify({ n, r }) + '\n'); }
    } catch (e) { console.log(n, 'FAILED', e.stack.slice(0, 300)); }
    await H.close();
  }
  process.exit(0);
})();
