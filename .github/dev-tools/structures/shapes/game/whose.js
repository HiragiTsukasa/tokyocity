// node whose.js '<json [[name, x, z, h], …]>' : for a plate the detector found (x, z, h = its height above the ground): which deck of the game lies there
// (a way with heights or a ring; of a path, a railway, an expressway or a street), what the data has there (slab of TWStruct, platform of a station),
// and which mesh a ray from below meets first.
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), fs = require('fs');
(async () => {
  const L = JSON.parse(fs.existsSync(process.argv[2]) ? fs.readFileSync(process.argv[2], 'utf8') : process.argv[2]);
  const H = await G.start({ viewport: { width: 640, height: 360 } }), pg = H.page;
  try {
    let first = true;
    for (const [name, X, Z, h] of L) {
      if (first) { const ll = await (async () => { const { worldToLonLat } = await import((process.env.ROOT || '/tmp/claude-0/s/543019230490/scratchpad/wt/struct-shapes') + '/js/geo.js?v=7'); return worldToLonLat; })(); H.ll = ll; const p = ll(X, Z); await H.boot(`autostart=1&nosave=1&q=low&lat=${p.lat}&lon=${p.lon}`, 400000); first = false; }
      await pg.evaluate(([X, Z]) => { const G = window.__tw; G.player.teleport(X, Z, 0); G.focus = null; }, [X, Z]); await pg.waitForTimeout(2500); await H.settle(200000, 4);
      const r = await pg.evaluate(async ([X, Z, h]) => {
        const G = window.__tw, w = G.world, g = w.terrainY(X, Z), out = { ground: +g.toFixed(1), decks: [], rays: [] };
        const THREE = await import(new URL('lib/three.module.min.js', location.href).href).catch(() => null);
        for (const c of w.cells.values()) for (const d of c.decks) {
          if (X < d.x0 || X > d.x1 || Z < d.z0 || Z > d.z1) continue;
          let y = null, e = null;
          if (d.ring) { let inside = false; const R = d.ring; for (let i = 0, j = R.length - 2; i < R.length; j = i, i += 2) if ((R[i + 1] > Z) !== (R[j + 1] > Z) && X < (R[j] - R[i]) * (Z - R[i + 1]) / (R[j + 1] - R[i + 1]) + R[i]) inside = !inside; if (!inside) continue; y = d.y; }
          else { let best = 1e9; const P = d.pts; for (let i = 0; i + 3 < P.length; i += 2) { const ax = P[i], az = P[i + 1], dx = P[i + 2] - ax, dz = P[i + 3] - az, l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((X - ax) * dx + (Z - az) * dz) / l2)), dd = Math.hypot(X - ax - dx * t, Z - az - dz * t); if (dd < best) { best = dd; y = d.ey[i / 2] + (d.ey[i / 2 + 1] - d.ey[i / 2]) * t; } } e = best; if (best > Math.max(d.l || 0, d.r || 0) + 1) continue; }
          out.decks.push({ kind: d.ring ? 'ring' : 'way', y: y === null || y !== y ? null : +(y - g).toFixed(1), off: e === null ? null : +e.toFixed(1), half: d.ring ? null : [+(d.l || 0).toFixed(1), +(d.r || 0).toFixed(1)], th: +(d.th || 0).toFixed(2), rail: !!d.rail, path: !!d.path, motor: !!d.motor, low: d.low || 0, stair: d.stair || 0, plat: !!d.plat, keys: Object.keys(d).filter((k) => !['ring', 'pts', 'ey', 'x0', 'x1', 'z0', 'z1', 'l', 'r', 'th', 'rail', 'path', 'motor', 'y', 'ar', 'rd'].includes(k)).join(',') });
        }
        // rays from 0.3 m over the ground straight up, at the place and 2 m around it: what is met first
        if (THREE) { const rc = new THREE.Raycaster(); for (const [dx, dz] of [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]]) { rc.set(new THREE.Vector3(X + dx, g + 0.3, Z + dz), new THREE.Vector3(0, 1, 0)); rc.far = h + 6; const hit = rc.intersectObjects(G.scene.children, true).filter((q) => q.object.visible && q.object.isMesh)[0];
          out.rays.push(hit ? [(hit.object.name || hit.object.parent && hit.object.parent.name || '?'), +(hit.point.y - g).toFixed(1)] : null); } }
        return out;
      }, [X, Z, h]);
      console.log(name, X, Z, 'h', h, JSON.stringify(r));
    }
    console.log('errors', H.errs().length);
  } catch (e) { console.log('FAILED', String(e.stack || e).slice(0, 500)); }
  await H.close(); process.exit(0);
})();
