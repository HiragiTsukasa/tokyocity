// node pier.js <name> <lat> <lon> : the piers of the data against the game that runs. For every column of the shipped files in the loaded
// cells that the rules keep: the distance to the nearest collision box (cell.columns); and where it stands on the map of the game: in a
// carriageway on the ground (in the middle of a two-way road = a median the map does not draw), on a track. ROOT = checkout.
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), fs = require('fs');
const [name, lat, lon] = process.argv.slice(2);
(async () => {
  const H = await G.start({ viewport: { width: 640, height: 360 } }), pg = H.page; let out = { name };
  try {
    await H.boot(`autostart=1&nosave=1&q=mid&lat=${lat}&lon=${lon}`, 400000); await pg.waitForTimeout(2000); await H.settle(200000, 4);
    out = Object.assign(out, await pg.evaluate(async () => {
      for (const f of ['structdata', 'structlevels', 'structshapes', 'walldata', 'stationdata']) await import(new URL('js/' + f + '.js?v=7', location.href).href);
      const S = globalThis.TWStruct, F = globalThis.TWShapes.FLAG, T0 = window.__tw, w = T0.world;
      const store = new S.Store({ base: new URL('data/struct/', location.href).href, fetch: (p) => fetch(p).then((r) => (r.ok ? r.arrayBuffer().then((b) => new Uint8Array(b)) : null)), keep: 40 });
      const boxes = [], roads = [], CAR = /^(motorway|trunk|primary|secondary|tertiary|residential|unclassified|service|living_street|road)/, RAIL = /^(rail|subway|light_rail|tram|monorail|narrow_gauge)/;
      for (const c of w.cells.values()) { for (const k of c.columns) boxes.push(k); for (const r of c.roads || []) if (!r.bridge && !r.tunnel && !r.ey) roads.push(r); }
      const o = { cells: w.cells.size, boxes: boxes.length, data: 0, kept: 0, droppedRoad: 0, skipped: 0, hit: 0, far: [], maxHit: 0, road: 0, median: 0, track: 0, roadBy: {}, ex: [], cls: {} };
      const segD = (P, x, z) => { let best = 1e9; for (let i = 0; i + 3 < P.length; i += 2) { const ax = P[i], az = P[i + 1], dx = P[i + 2] - ax, dz = P[i + 3] - az, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / l2)), d = Math.hypot(x - ax - dx * t, z - az - dz * t); if (d < best) best = d; } return best; };
      for (const c of w.cells.values()) {
        const a = S.tileAt((c.x0 + c.x1) / 2, (c.z0 + c.z1) / 2), t = await store.load(Math.floor(a[0]), Math.floor(a[1]));
        if (!t || !t.shapes) continue;
        const T = t.shapes, it = T.inBox(c.x0, c.z0, c.x1, c.z1), deckOf = (i) => { for (let k = 0; k < T.count.decks; k++) { const D = T.deck(k); if (i >= D.first && i < D.first + D.count) return D; } return null; };
        for (const i of it.bents) {
          const b = T.bent(i); if (b.x < c.x0 || b.x >= c.x1 || b.z < c.z0 || b.z >= c.z1) continue;
          const D = deckOf(i); if (!D || D.cls === 'foot') continue;
          o.data += b.cols.length;
          if (b.flags & F.end || b.flags & F.beam || !b.cols.length) { o.skipped += b.cols.length; continue; }
          const head = b.y - b.depth, list = [];
          if (b.kind === 'abutment') list.push([0, b.cols[0]]);
          else for (const q of b.cols) { if (b.src === 'assumed' && q.flags & (F.road | F.track)) { o.droppedRoad++; continue; } if (b.kind === 'wall' || b.kind === 'arch' || q.foot < head - b.capRoot - 0.1) list.push([q.o, q]); else o.skipped++; }
          for (const [off, q] of list) {
            const x = b.x - b.dz * off, z = b.z + b.dx * off; o.kept++; o.cls[D.cls] = (o.cls[D.cls] || 0) + 1;
            let best = 1e9; for (const k of boxes) { const d = Math.hypot(k.x - x, k.z - z); if (d < best) best = d; }
            if (best < 0.06) { o.hit++; if (best > o.maxHit) o.maxHit = best; } else if (o.far.length < 8) o.far.push([Math.round(x), Math.round(z), +best.toFixed(2), b.kind, b.src, D.cls]); else o.farMore = (o.farMore || 0) + 1;
            if (b.kind === 'abutment' || b.kind === 'wall' || b.kind === 'arch') continue;
            // on the line a street is walked along (one way, or both ways without a lane's room beside it), with its box at that place
            if (best < 0.06) for (const r of roads) { if (!CAR.test(r.cls)) continue; const h = Math.max(q.a, q.b) / 2, d = segD(r.pts, x, z); if (d < h + 0.35 && (r.oneway || r.width / 2 < h + 3)) { o.onLine = (o.onLine || 0) + 1; if (!o.lineEx) o.lineEx = []; if (o.lineEx.length < 6) o.lineEx.push([Math.round(x), Math.round(z), r.cls, +d.toFixed(1), r.width, r.oneway ? 1 : 2, b.src, D.cls, D.name || '']); break; } }
            for (const r of roads) {
              const car = CAR.test(r.cls), rail = RAIL.test(r.cls); if (!car && !rail) continue;
              const d = segD(r.pts, x, z), hw = rail ? 0.9 : r.width / 2 - 0.2;
              if (d < hw) { if (best >= 0.06) { o.cleared = (o.cleared || 0) + 1; break; } if (rail) o.track++; else { o.road++; if (d < 1.4 && !r.oneway) o.median++; o.roadBy[b.src + ' ' + D.cls] = (o.roadBy[b.src + ' ' + D.cls] || 0) + 1; } if (o.ex.length < 6) o.ex.push([Math.round(x), Math.round(z), r.cls, +d.toFixed(1), r.width, b.src, D.cls, D.name || '']); break; }
            }
          }
        }
      }
      return o;
    }));
    out.errors = H.errs().length; out.err0 = H.errs().slice(0, 2);
  } catch (e) { out.failed = String(e.stack || e).slice(0, 400); }
  fs.appendFileSync('/tmp/claude-0/s/543019230490/scratchpad/ss/out/pier.ndjson', JSON.stringify(out) + '\n'); console.log(JSON.stringify(out));
  await H.close(); process.exit(0);
})();
