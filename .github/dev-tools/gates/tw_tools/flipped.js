// flipped.js <place|lat,lon> …: triangles of the ground, road and bank meshes that face downwards (they are not drawn), by mesh and material
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js');
(async () => {
  for (const pl of process.argv.slice(2)) {
    const [lat, lon] = P[pl] || pl.split(',').map(Number), H = await G.start({ viewport: { width: 300, height: 200 } });
    try {
      await H.boot(`autostart=1&nosave=1&q=mid&plateau=0&lat=${lat}&lon=${lon}`, 300000); await H.settle(300000, 6);
      console.log(pl, JSON.stringify(await H.page.evaluate(() => {
        const W = window.__tw.world, res = {}, list = []; let near = null;
        for (const cell of W.cells.values()) for (const m of cell.meshes || []) {
          if (!m || !m.geometry || !/^(ground|roads)$/.test(m.name)) continue;
          const g = m.geometry, p = g.attributes.position, ix = g.index, n = ix ? ix.count : p.count, keys = Object.keys(g.attributes), mt = g.attributes.mt || g.attributes.aMt || g.attributes.layer;
          for (let i = 0; i < n; i += 3) {
            const a = ix ? ix.getX(i) : i, b = ix ? ix.getX(i + 1) : i + 1, c = ix ? ix.getX(i + 2) : i + 2;
            const ax = p.getX(a), az = p.getZ(a), bx = p.getX(b), bz = p.getZ(b), cx = p.getX(c), cz = p.getZ(c), s = ((bz - az) * (cx - ax) - (bx - ax) * (cz - az)) / 2;
            const k = m.name + (mt ? ':' + mt.getX(a) : ''), r = res[k] || (res[k] = [0, 0, 0, 0]);
            if (s >= 0) { r[0]++; r[1] += s; } else if (s < -0.002) { r[2]++; r[3] -= s; if (-s > 1 && list.length < 8) list.push([k, +(ax + m.position.x).toFixed(1), +(az + m.position.z).toFixed(1), +(-s).toFixed(1), +p.getY(a).toFixed(2), +p.getY(b).toFixed(2), +p.getY(c).toFixed(2)]); }
          }
          near = keys;
        }
        for (const k in res) res[k] = res[k].map((v) => Math.round(v * 10) / 10);
        return { attrs: near, res, list, near: window.__tw.camera && window.__tw.camera.near, far: window.__tw.camera && window.__tw.camera.far };
      })));
    } catch (e) { console.log('EXC', String(e && e.message || e).slice(0, 400)); }
    await H.close();
  }
  process.exit(0);
})();
