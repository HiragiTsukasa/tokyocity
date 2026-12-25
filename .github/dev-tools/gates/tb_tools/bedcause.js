// Which ways' beds make the drawn ground leave the elevation data under real buildings?
// For every outline sample with |drawn - data| > thr: the nearest bed-making way (class) and the distance beyond its edge.
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('/tmp/claude-0/s/543019230490/scratchpad/tg/tools/places.js');
const a = process.argv.slice(2);
(async () => {
  for (const place of a) {
    const [lat, lon] = P[place] || place.split(',').map(Number);
    const H = await G.start({});
    try {
      await H.boot(`autostart=1&nosave=1&q=high&plateau=1&lat=${lat}&lon=${lon}`, 300000);
      await H.settle(300000, 5);
      const r = await H.page.evaluate(`(() => {
        const G = window.__tw, pl = G.plateau, w = G.world, tr = G.terrain, p = G.player.pos;
        const K = G.config.CELLS, KEYM = 1048576;
        const ways = [];
        const seen = new Set();
        for (const c of w.cells.values()) {
          const tile = w._tiles.get(Math.floor(c.gx / K) * KEYM + Math.floor(c.gy / K));
          if (!tile || tile.state !== 'ready') continue;
          for (const rd of w._records(tile, c.gx, c.gy).roads) { if (seen.has(rd)) continue; seen.add(rd); if (rd.tunnel || rd.elev || rd.bridge || rd.cls === 'path' || !(rd.width >= 2.5)) continue; ways.push(rd); }
        }
        const near = (x, z) => { let best = Infinity, cls = '-';
          for (const rd of ways) { const m = rd.width / 2 + 16; if (x < rd.x0 - m || x > rd.x1 + m || z < rd.z0 - m || z > rd.z1 + m) continue; const q = rd.pts;
            for (let s = 0; s + 3 < q.length; s += 2) { const ax = q[s], az = q[s + 1], dx = q[s + 2] - ax, dz = q[s + 3] - az, L2 = dx * dx + dz * dz; if (L2 < 1e-6) continue; let t = ((x - ax) * dx + (z - az) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t; const e = Math.hypot(x - ax - dx * t, z - az - dz * t) - rd.width / 2; if (e < best) { best = e; cls = rd.cls; } } }
          return [best, cls]; };
        const tally = {}, T = (k, v) => { tally[k] = (tally[k] || 0) + v; };
        let n = 0, nb = 0;
        const bcls = {};
        for (const t of pl._shown) {
          const B = t.bld, sg = t.segs, m = B.length / 12;
          for (let i = 0; i < m; i++) {
            const o = i * 12, cnt = B[o + 9];
            if (!cnt || B[o + 4] < 2.2) continue;
            if (Math.hypot((B[o] + B[o + 2]) / 2 - p.x, (B[o + 1] + B[o + 3]) / 2 - p.z) > 320) continue;
            nb++;
            const mine = {}; let big = 0, tot = 0;
            for (let k = B[o + 8]; k < B[o + 8] + cnt; k++) {
              const ax = sg[k * 4] + t.ox, az = sg[k * 4 + 1] + t.oz, ex = sg[k * 4 + 2] + t.ox - ax, ez = sg[k * 4 + 3] + t.oz - az, mm = Math.max(1, Math.ceil(Math.hypot(ex, ez) / 2));
              for (let q = 0; q <= mm; q++) {
                const x = ax + ex * q / mm, z = az + ez * q / mm, c = w.cellAt(x, z);
                if (!c) continue;
                n++; tot++;
                const d = c.lat.heightAt(x, z) - tr.heightAt(x, z);
                if (Math.abs(d) <= 0.65) continue;
                big++;
                const [e, cls] = near(x, z);
                const zone = e === Infinity ? 'no way within 16 m' : cls + (e <= 8 ? ' flat' : ' blend');
                T((d > 0 ? 'high ' : 'low  ') + zone, 1); mine[zone] = (mine[zone] || 0) + 1;
              }
            }
            if (big > tot * 0.25) { const top = Object.entries(mine).sort((x, y) => y[1] - x[1])[0][0]; bcls[top] = (bcls[top] || 0) + 1; }
          }
        }
        return { n, nb, tally, bcls };
      })()`);
      console.log('==', place, 'buildings', r.nb, 'outline samples', r.n);
      const tot = Object.values(r.tally).reduce((x, y) => x + y, 0);
      console.log('  samples with |drawn - data| > 0.65 m:', tot, (tot / r.n * 100).toFixed(1) + ' %');
      for (const [k, v] of Object.entries(r.tally).sort((x, y) => y[1] - x[1])) console.log('     ', k.padEnd(34), String(v).padStart(6), (v / r.n * 100).toFixed(2) + ' %');
      console.log('  buildings with more than a quarter of the outline off by > 0.65 m, by the main cause:', JSON.stringify(r.bcls));
    } catch (e) { console.log(place, 'FAILED', e.message); }
    await H.close();
  }
})();
