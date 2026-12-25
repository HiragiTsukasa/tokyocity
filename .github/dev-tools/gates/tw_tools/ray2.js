// what is drawn at a pixel: node ray.js <name> <lat,lon> [--q mid] [--plateau 0] --wcam x,z,gH,x2,z2,gH --px u,v [--px …]   (px of the 1100 × 700 picture; several --px)
//   or --at x,z : straight down at a world place.   Lists the hits front to back: mesh, height, colour, layer rank, vertex heights of the triangle
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js');
const a = process.argv.slice(2), name = a[0], place = a[1], opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
const px = []; a.forEach((v, i) => { if (v === '--px') px.push(['p', ...a[i + 1].split(',').map(Number)]); if (v === '--at') px.push(['a', ...a[i + 1].split(',').map(Number)]); });
(async () => {
  let pl = P[place] || place.split(',').map(Number);
  if (Math.abs(pl[0]) > 90 || Math.abs(pl[1]) > 180) pl = [35.6812 - pl[1] / 110946, 139.7671 + pl[0] / 90425];
  const H = await G.start({ viewport: { width: 1100, height: 700 } });
  try {
    await H.boot(`autostart=1&nosave=1&q=${opt('q', 'mid')}&plateau=${opt('plateau', '0')}&lat=${pl[0]}&lon=${pl[1]}`, 300000);
    await H.settle(300000, 4);
    const out = await H.page.evaluate(async ({ cam, px }) => {
      const G = window.__tw, T = await import('./lib/three.module.min.js');
      if (cam) {
        const v = cam.split(','), wp = (i) => { const x = +v[i], z = +v[i + 1], s = String(v[i + 2]), g = G.world.terrainY(x, z); return { x, z, y: s[0] === 'g' ? g + +s.slice(1) : +s }; }, e = wp(0), t = wp(3);
        G.followCam.update = () => {}; G.camera.position.set(e.x, e.y, e.z); G.camera.up.set(0, 1, 0); G.camera.lookAt(t.x, t.y, t.z); G.camera.updateMatrixWorld(true);
      }
      const rc = new T.Raycaster(), res = [];
      const cells = []; G.scene.traverse((o) => { if (o.isMesh && o.visible) cells.push(o); });
      for (const p of px) {
        if (p[0] === 'p') rc.setFromCamera(new T.Vector2(p[1] / 1100 * 2 - 1, 1 - p[2] / 700 * 2), G.camera);
        else rc.set(new T.Vector3(p[1], 400, p[2]), new T.Vector3(0, -1, 0));
        rc.far = 3000;
        const hs = [];
        for (const m of cells) { let h = []; try { m.raycast(rc, h); } catch (e) { continue; } for (const q of h) hs.push(q); }
        hs.sort((x, y) => x.distance - y.distance);
        const seen = new Set(), rows = [];
        for (const h of hs) {
          const g = h.object.geometry, f = h.face; if (!f) continue;
          const c = g.attributes.color, col = c ? [c.getX(f.a), c.getY(f.a), c.getZ(f.a)].map((v) => +v.toFixed(3)).join('/') : '', mt = g.attributes.mt, py = g.attributes.position, k = h.object.name + h.point.y.toFixed(3) + col;
          if (seen.has(k)) continue; seen.add(k);
          rows.push([h.object.name || h.object.type, 'at', h.point.x.toFixed(2), h.point.y.toFixed(3), h.point.z.toFixed(2), 'dist', h.distance.toFixed(1), 'col', col, mt ? 'mt ' + [mt.getX(f.a), mt.itemSize > 1 ? mt.getY(f.a) : ''].join(',') : '', 'tri y', [f.a, f.b, f.c].map((i) => (py.getY(i) + h.object.matrixWorld.elements[13]).toFixed(2)).join(' ')].join(' '));
          if (rows.length > 9) break;
        }
        res.push([p.join(','), rows]);
      }
      return res;
    }, { cam: opt('wcam', null), px });
    for (const [p, r] of out) { console.log(name, p); for (const l of r) console.log('   ', l); }
    const er = H.errs(); console.log('errors', er.length, er.slice(0, 3).join(' | '));
  } catch (e) { console.log(name, 'FAILED', e.message); }
  await H.close(); process.exit(0);
})();
