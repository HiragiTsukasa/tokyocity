// node xsec.js <lat> <lon> <x0> <z0> <x1> <z1> [step] : a section through what is drawn along a line: for every step the ground and what a ray from 40 m above meets on its way down
// (mesh name and height over the ground at that place, the first four hits)
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
(async () => {
  const [lat, lon, x0, z0, x1, z1, step = 1] = process.argv.slice(2).map(Number), H = await G.start({ viewport: { width: 640, height: 360 } }), pg = H.page;
  try {
    await H.boot(`autostart=1&nosave=1&q=mid&lat=${lat}&lon=${lon}`, 400000); await pg.waitForTimeout(2000);
    await pg.evaluate(([X, Z]) => { window.__tw.player.teleport(X, Z, 0); }, [(x0 + x1) / 2, (z0 + z1) / 2]); await pg.waitForTimeout(2500); await H.settle(200000, 4);
    const out = await pg.evaluate(async ([x0, z0, x1, z1, step]) => {
      const G = window.__tw, w = G.world, THREE = await import(new URL('lib/three.module.min.js', location.href).href), rc = new THREE.Raycaster(), objs = [], L = [];
      G.scene.traverse((o) => { if (o.isMesh && o.visible && o.geometry && o.name !== 'player' && !(o.material && o.material.depthWrite === false)) objs.push(o); });
      for (const o of objs) o.material && (o.__side = o.material.side, o.material.side = THREE.DoubleSide);
      const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / step));
      for (let i = 0; i <= n; i++) {
        const x = x0 + (x1 - x0) * i / n, z = z0 + (z1 - z0) * i / n, g = w.terrainY(x, z);
        rc.set(new THREE.Vector3(x, g + 40, z), new THREE.Vector3(0, -1, 0)); rc.far = 45;
        const hits = rc.intersectObjects(objs, false).slice(0, 12), row = [];
        for (const h of hits) { const nm = h.object.name || (h.object.parent && h.object.parent.name) || '?', y = +(h.point.y - g).toFixed(1); if (row.length && row[row.length - 1][0] === nm && Math.abs(row[row.length - 1][1] - y) < 0.06) continue; row.push([nm, y]); if (row.length >= 6) break; }
        L.push(`${x.toFixed(1)},${z.toFixed(1)} g${g.toFixed(1)} ` + row.map((r) => r[0].slice(0, 8) + ' ' + r[1]).join(' | '));
      }
      for (const o of objs) if (o.material) o.material.side = o.__side;
      return L;
    }, [x0, z0, x1, z1, step]);
    for (const l of out) console.log(l); console.log('errors', H.errs().length);
  } catch (e) { console.log('FAILED', String(e.stack || e).slice(0, 500)); }
  await H.close(); process.exit(0);
})();
