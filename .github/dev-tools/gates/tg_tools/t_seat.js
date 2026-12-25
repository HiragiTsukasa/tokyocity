// do cars, pedestrians and props stand on the surface? usage: node t_seat.js place,place…
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js');
(async () => {
  for (const place of process.argv[2].split(',')) {
    const [lat, lon] = P[place]; const H = await G.start({ mobile: true });
    try {
      await H.boot(`autostart=1&nosave=1&q=mid&plateau=0&lat=${lat}&lon=${lon}`, 240000); await H.settle(180000, 4);
      await H.page.waitForTimeout(8000);
      const r = await H.page.evaluate(() => {
        const G = window.__tw, w = G.world, T = G.traffic, out = { cars: 0, carOff: 0, carMax: 0, carDeck: 0, peds: 0, pedOff: 0, pedMax: 0, keysT: T ? Object.keys(T).filter((k) => Array.isArray(T[k])).map((k) => k + ':' + T[k].length).join(',') : null };
        const cars = (T && (T.cars || T._cars)) || [], peds = (T && (T.peds || T._peds || T.pedestrians)) || [];
        for (const c of cars) { if (!c.st) continue; const x = c.x !== undefined ? c.x : c.pos && c.pos.x, z = c.z !== undefined ? c.z : c.pos && c.pos.z, y = c.y !== undefined ? c.y : c.pos && c.pos.y; if (!(x === x) || !(y === y)) continue;
          out.cars++; const d = y - w.terrainY(x, z); if (d > 1.5) { out.carDeck++; continue; } if (Math.abs(d - 0.05) > 0.12) out.carOff++; if (Math.abs(d) > Math.abs(out.carMax)) out.carMax = +d.toFixed(2); }
        for (const p of peds) { if (!p.st) continue; const x = p.x, z = p.z, y = p.gy !== undefined ? p.gy : p.y; if (!(x === x) || !(y === y)) continue;
          out.peds++; const d = y - w.terrainY(x, z); if (d < -0.02 || d > 0.2) out.pedOff++; if (Math.abs(d) > Math.abs(out.pedMax)) out.pedMax = +d.toFixed(2); }
        // props: lowest vertex of every prop mesh chunk against the surface under it is not meaningful per mesh; sample instanced / merged meshes' vertices below the surface instead
        let pv = 0, under = 0, deep = 0, high = 0, meshes = 0; const hist = {};
        for (const c of w.cells.values()) c.group.traverse((o) => { if (!(o.isMesh || o.isLineSegments) || !o.geometry || !o.geometry.attributes.position || (c.meshes && c.meshes.indexOf(o) >= 0)) return; meshes++;
          const a = o.geometry.attributes.position.array; o.updateWorldMatrix(true, false); const e = o.matrixWorld.elements;
          for (let k = 0; k < a.length; k += 3) { const x = a[k] + e[12], y = a[k + 1] + e[13], z = a[k + 2] + e[14], d = y - w.terrainY(x, z); pv++; if (d < -0.05) under++; if (d < -0.5) deep++; if (d > 60) high++; const hk = d < -0.5 ? '<-0.5' : d < -0.05 ? '-0.5..-0.05' : d < 0.2 ? '-0.05..0.2' : d < 3 ? '0.2..3' : d < 12 ? '3..12' : '>12'; hist[hk] = (hist[hk] || 0) + 1; } });
        out.props = { meshes, verts: pv, below5cm: under, below50cm: deep, above60m: high, hist };
        return out;
      });
      console.log(place.padEnd(13), JSON.stringify(r), 'errors', H.errs().length, H.errs().slice(0, 2).join(' | '));
    } catch (e) { console.log(place, 'FAILED', e.message, H.errs().slice(0, 3).join('\n')); }
    await H.close();
  }
})();
