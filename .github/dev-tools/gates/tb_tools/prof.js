// Per building: the drawn ground g and the elevation data d along its wall lines (every 2 m), and its true base.
// usage: node prof.js <place|lat,lon> <out.json> [--q high] [--r 320]
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('/tmp/claude-0/s/543019230490/scratchpad/tg/tools/places.js');
const fs = require('fs');
const a = process.argv.slice(2), place = a[0], out = a[1];
const opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
(async () => {
  const [lat, lon] = P[place] || place.split(',').map(Number);
  const H = await G.start({});
  try {
    await H.boot(`autostart=1&nosave=1&q=${opt('q', 'high')}&plateau=1&lat=${lat}&lon=${lon}`, 300000);
    await H.settle(300000, 5);
    await H.page.waitForTimeout(2000);
    const r = await H.page.evaluate(`(async (R) => {
      const G = window.__tw, pl = G.plateau, w = G.world, tr = G.terrain, p = G.player.pos, rows = [];
      const geo = await import('./js/geo.js?' + (globalThis.VQ || 'v=4'));
      const ways = [], seen = new Set();
      for (const c of w.cells.values()) for (const rd of c.roads) { if (seen.has(rd)) continue; seen.add(rd); if (rd.tunnel || rd.cls === 'motorway' || rd.sub === 'platform' || rd.sub === 'steps') continue; ways.push(rd); }
      // distance beyond the outer edge (carriageway + sidewalk) of the nearest street / of the nearest track
      const near = (x, z) => { let st = 99, rl = 99;
        for (const rd of ways) { const rail = rd.cls === 'rail' || rd.cls === 'transit', path = rd.cls === 'path', hw = rd.width / 2 + (rail ? 0 : (rd.sidewalk || 0)), m = hw + 20; if (x < rd.x0 - m || x > rd.x1 + m || z < rd.z0 - m || z > rd.z1 + m) continue; const q = rd.pts;
          for (let s = 0; s + 3 < q.length; s += 2) { const ax = q[s], az = q[s + 1], dx = q[s + 2] - ax, dz = q[s + 3] - az, L2 = dx * dx + dz * dz; if (L2 < 1e-6) continue; let t = ((x - ax) * dx + (z - az) * dz) / L2; t = t < 0 ? 0 : t > 1 ? 1 : t; const e = Math.hypot(x - ax - dx * t, z - az - dz * t) - hw; if (rail) { if (e < rl) rl = e; } else if (!path && e < st) st = e; } }
        return [st, rl]; };
      for (const t of pl._shown) {
        const B = t.bld, sg = t.segs, nb = B.length / 12;
        for (let i = 0; i < nb; i++) {
          const o = i * 12, cnt = B[o + 9];
          if (!cnt || B[o + 4] < 2.2) continue;
          const cx = (B[o] + B[o + 2]) / 2, cz = (B[o + 1] + B[o + 3]) / 2;
          if (Math.hypot(cx - p.x, cz - p.z) > R) continue;
          const ll = geo.worldToLonLat(B[o + 5], B[o + 6]), base = tr.ellipsoidalToY(ll.lon, ll.lat, B[o + 10]);
          const g = [], d = [], k3 = [], fs = [], fr = [], kb = [];
          for (let k = B[o + 8]; k < B[o + 8] + cnt; k++) {
            const ax = sg[k * 4] + t.ox, az = sg[k * 4 + 1] + t.oz, ex = sg[k * 4 + 2] + t.ox - ax, ez = sg[k * 4 + 3] + t.oz - az, l = Math.hypot(ex, ez), m = Math.max(1, Math.ceil(l / 2));
            for (let q = 0; q <= m; q++) {
              const x = ax + ex * q / m, z = az + ez * q / m, c = w.cellAt(x, z);
              if (!c) continue;
              g.push(Math.round(c.lat.heightAt(x, z) * 100)); d.push(Math.round(tr.heightAt(x, z) * 100)); k3.push(tr.qualityAt(x, z));
              const nr = near(x, z); fs.push(Math.round(nr[0] * 10)); fr.push(Math.round(nr[1] * 10));
              // the walking surface just outside the wall (the outside is on the side (bz − az, ax − bx))
              const l2 = Math.hypot(ex, ez) || 1, px = x + ez / l2 * 0.5, pz = z - ex / l2 * 0.5; kb.push(Math.round(w.kerbAt(px, pz) * 100));
            }
          }
          if (!g.length) continue;
          rows.push({ lon: +ll.lon.toFixed(6), lat: +ll.lat.toFixed(6), base: Math.round(base * 100), top: +B[o + 4].toFixed(1), w: +(B[o + 2] - B[o]).toFixed(0), dp: +(B[o + 3] - B[o + 1]).toFixed(0), g, d, fs, fr, kb, q3: k3.every((v) => v === 3), seat: Math.round(t.seat[i] * 100), how: t.how ? t.how[i] : -1, lod: t.leaf.set.lod });
        }
      }
      return rows;
    })(${+opt('r', 320)})`);
    const st = await H.page.evaluate(() => { const p = window.__tw.plateau; return { seating: p.seating ? p.seating() : null, s: p.stats }; });
    fs.writeFileSync(out, JSON.stringify({ place, lat, lon, rows: r, seating: st.seating }));
    console.log(place, 'buildings', r.length, 'errors', H.errs().length, H.errs().slice(0, 3).join(' | '), JSON.stringify(st.seating), 'seats', st.s.seats, 'reseats', st.s.reseats, 'moved', st.s.moved, 'skirts', st.s.skirts, 'cut', st.s.skirtCut, 'msSeat', st.s.msSeat.toFixed(0), 'max', st.s.msSeatMax.toFixed(1));
  } catch (e) { console.log(place, 'FAILED', e.message); }
  await H.close();
})();
