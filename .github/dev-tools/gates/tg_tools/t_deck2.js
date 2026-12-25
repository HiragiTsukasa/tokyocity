// details of the shallowest pier feet. usage: node t_deck2.js place
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js');
(async () => {
  const place = process.argv[2]; const [lat, lon] = P[place]; const H = await G.start({ mobile: true });
  try {
    await H.boot(`autostart=1&nosave=1&q=high&plateau=0&lat=${lat}&lon=${lon}`, 240000); await H.settle(180000, 4);
    const r = await H.page.evaluate(() => {
      const w = window.__tw.world, res = [];
      for (const c of w.cells.values()) for (const m of c.meshes || []) {
        if (m.name !== 'elevated') continue;
        const a = m.geometry.attributes.position.array; m.updateWorldMatrix(true, false); const e = m.matrixWorld.elements, col = new Map();
        for (let k = 0; k < a.length; k += 3) { const x = a[k] + e[12], y = a[k + 1] + e[13], z = a[k + 2] + e[14], key = Math.round(x * 50) + ',' + Math.round(z * 50); const v = col.get(key); if (!v) col.set(key, [x, z, y, y]); else { if (y < v[2]) v[2] = y; if (y > v[3]) v[3] = y; } }
        for (const v of col.values()) { if (v[3] - v[2] < 2.3) continue; const g = w.terrainY(v[0], v[1]), d = v[2] - g;
          if (d > -0.3) res.push({ cell: c.key, x: +v[0].toFixed(2), z: +v[1].toFixed(2), foot: +v[2].toFixed(2), top: +v[3].toFixed(2), ground: +g.toFixed(2), inCell: v[0] >= c.x0 && v[0] <= c.x1 && v[1] >= c.z0 && v[1] <= c.z1, cellGround: +c.lat.heightAt(v[0], v[1]).toFixed(2), slope: +w.surfaceNormal(v[0], v[1], {}).slope.toFixed(2) }); }
      }
      return res;
    });
    for (const x of r) console.log(JSON.stringify(x));
  } catch (e) { console.log('FAILED', e.message); }
  await H.close();
})();
