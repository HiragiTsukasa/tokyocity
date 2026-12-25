// isect.js place,… [--dir base]: real models against raised decks. Per model with more than 4 m² of its roof over the underside of a deck inside the deck's width: m², how far over the underside
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
const PL = { tokyo: [35.6812, 139.7671], shimbashi: [35.6664, 139.7583], kanda: [35.6918, 139.7709], yuraku: [35.6750, 139.7630], akiba: [35.6984, 139.7731], ueno: [35.7138, 139.7770], naka: [35.6443, 139.6990], koenji: [35.7053, 139.6497], kinshi: [35.6967, 139.8145], shibuya: [35.6585, 139.7015], kamata: [35.5625, 139.7160] };
(async () => {
  if (process.argv[2] !== '--one') {
    const cp = require('child_process'); for (const n of (process.argv[2] || Object.keys(PL).join(',')).split(',')) { const r = cp.spawnSync('node', [__filename, '--one', n], { encoding: 'utf8', timeout: 300000 }); process.stdout.write(r.stdout + (r.status ? r.stderr.slice(-600) + 'status ' + r.status + '\n' : '')); } return;
  }
  process.argv.splice(2, 1);
  const L = process.argv[2] ? process.argv[2].split(',') : Object.keys(PL), H = await G.start({ mobile: true, dpr: 1 }); let first = true;
  for (const n of L) {
    const p = PL[n];
    if (first) { await H.boot(`autostart=1&nosave=1&q=mid&plateau=1&lite=0&lat=${p[0]}&lon=${p[1]}`, 400000); first = false; }
    else await H.page.evaluate(async (p) => { const g = await window.__gate_geo(), w = g.lonLatToWorld(p[1], p[0]), G = window.__tw, m = G.world.nearestWalkable(w.x, w.z) || w; G.player.teleport(m.x, m.z, 0, G.world.floorY(m.x, m.z) + 0.1); }, p);
    await H.page.waitForTimeout(3000); await H.settle(240000, 6);
    const r = await H.page.evaluate(() => {
      const G = window.__tw, W = G.world, P = G.plateau, out = [], T = { models: 0, poke: 0, through: 0, m2: 0, drawn: 0, decks: 0 }, D = [];
      for (const c of W.cells.values()) for (const d of c.decks) if (!d.ring && (d.rail || d.motor || !d.path)) D.push(d);
      T.decks = D.length;
      const on = (d, x, z) => { let b = 1e9, y = 0; for (let k = 0; k + 3 < d.pts.length; k += 2) { const ax = d.pts[k], az = d.pts[k + 1], ex = d.pts[k + 2] - ax, ez = d.pts[k + 3] - az, l2 = ex * ex + ez * ez || 1, u = Math.max(0, Math.min(1, ((x - ax) * ex + (z - az) * ez) / l2)), q = Math.hypot(ax + ex * u - x, az + ez * u - z); if (q < b) { b = q; y = d.ey[k / 2] + (d.ey[k / 2 + 1] - d.ey[k / 2]) * u; } } return b < Math.min(d.l, d.r) - 0.3 ? y : NaN; };
      // drawn: triangles as they are now, inside a deck's band [y + 0.2, y + 3.5]
      for (const t of P._shown) {
        const nb = t.bld.length / 12, A = new Float64Array(nb), X = new Float64Array(nb).fill(-99), Y = new Float64Array(nb);
        t.group.updateMatrixWorld(true);
        for (let m = 0; m < t.meshes.length; m++) {
          const g = t.meshes[m].geometry, I = g.index ? g.index.array : null, V = g.attributes.position.array, n = I ? I.length : V.length / 3, bid = t.bids[m];
          for (let f = 0; f < n; f += 3) {
            const a = (I ? I[f] : f) * 3, b = (I ? I[f + 1] : f + 1) * 3, c = (I ? I[f + 2] : f + 2) * 3;
            const ux = V[b] - V[a], uy = V[b + 1] - V[a + 1], uz = V[b + 2] - V[a + 2], vx = V[c] - V[a], vy = V[c + 1] - V[a + 1], vz = V[c + 2] - V[a + 2];
            const ar = 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx); if (ar < 0.05) continue;
            const x0 = Math.min(V[a], V[b], V[c]) + t.ox, x1 = Math.max(V[a], V[b], V[c]) + t.ox, z0 = Math.min(V[a + 2], V[b + 2], V[c + 2]) + t.oz, z1 = Math.max(V[a + 2], V[b + 2], V[c + 2]) + t.oz, y1 = Math.max(V[a + 1], V[b + 1], V[c + 1]), y0 = Math.min(V[a + 1], V[b + 1], V[c + 1]);
            let N = null;
            for (const d of D) {
              if (d.x0 > x1 || d.x1 < x0 || d.z0 > z1 || d.z1 < z0) continue;
              if (!N) N = Math.min(400, Math.ceil(ar * 2));
              let hit = 0;
              for (let k = 0; k < N; k++) { let s = (k * 0.7548776662) % 1, w = (k * 0.5698402909) % 1; if (s + w > 1) { s = 1 - s; w = 1 - w; } const x = V[a] + ux * s + vx * w + t.ox, y = V[a + 1] + uy * s + vy * w, z = V[a + 2] + uz * s + vz * w + t.oz; if (y < y0 - 1) continue; const h = on(d, x, z); if (y > h + 0.05 && y < h + 3.8) { hit++; X[bid[a / 3]] = Math.max(X[bid[a / 3]], y - h); Y[bid[a / 3]] = h; } }
              if (hit) A[bid[a / 3]] += ar * hit / N;
            }
          }
        }
        for (let i = 0; i < nb; i++) if (A[i] > 2) { const o = i * 12; T.models++; T.m2 += A[i]; out.push([A[i], t.cv ? t.cv[i] : -1, (t.bld[o] + t.bld[o + 2]) / 2, (t.bld[o + 1] + t.bld[o + 3]) / 2, t.seat[i] + t.bld[o + 4] - Y[i], t.bld[o + 7]].map((v) => +v.toFixed(1))); }
      }
      // the models as they came (height map): decks with a model's roof over their underside in the middle of the way, every 2 m
      T.hm = 0; T.hmAll = 0; const at = {};
      for (const d of D) for (let k = 0; k + 3 < d.pts.length; k += 2) { const ax = d.pts[k], az = d.pts[k + 1], ex = d.pts[k + 2] - ax, ez = d.pts[k + 3] - az, l = Math.hypot(ex, ez); for (let s = 1; s < l; s += 2) { const x = ax + ex * s / l, z = az + ez * s / l, y = d.ey[k / 2] + (d.ey[k / 2 + 1] - d.ey[k / 2]) * s / l; T.hmAll++;
        for (const t of P._shown) { const h = t.hm; if (x < h.x0 || x >= h.x1 || z < h.z0 || z >= h.z1) continue; const v = h.data[Math.floor((z - h.z0) / h.res) * h.nx + Math.floor((x - h.x0) / h.res)] & 32767; if (!v) continue; let b = -1, bt = 1e9; for (let i = 0; i < t.bld.length / 12; i++) { const o = i * 12, B = t.bld; if (x < B[o] || x > B[o + 2] || z < B[o + 1] || z > B[o + 3] || (v - 1) / 10 > B[o + 4] + 0.3) continue; if (B[o + 4] < bt) { bt = B[o + 4]; b = i; } } if (b < 0) continue; const top = t.seat[b] + (v - 1) / 10 - y; T.under = (T.under || 0) + 1; if (top > -d.th) { T.hm++; const q = t.key + '/' + b; at[q] = at[q] || [0, t.cv[b], x | 0, z | 0, top.toFixed(1)]; at[q][0]++; } } } }
      T.at = Object.values(at).sort((a, b) => b[0] - a[0]).slice(0, 6).map((a) => a.join(' ')).join(' | ');
      out.sort((a, b) => b[0] - a[0]); return { T, out: out.slice(0, 12) };
    });
    console.log(n, JSON.stringify(await H.page.evaluate(() => { const G = window.__tw; return [G.player.pos.x | 0, G.player.pos.z | 0, G.plateau._shown.length, G.plateau.status.failed, G.plateau.stats.canopies, G.plateau.stats.reopened, +G.plateau.stats.msSeatMax.toFixed(1)]; })), 'models inside the band over a deck', r.T.models, 'deck points', r.T.hmAll, 'over a model', r.T.under, 'in a model', r.T.hm, '[', r.T.at, '] m2', r.T.m2.toFixed(0), 'decks', r.T.decks, 'errors', H.errs().length); for (const o of r.out) console.log('   m2', o[0], 'kind', o[1], 'at', o[2], o[3], 'top over deck', o[4], 'area', o[5]);
  }
  await H.close(); process.exit(0);
})().catch((e) => { console.log('FAILED', e.stack); process.exit(1); });
