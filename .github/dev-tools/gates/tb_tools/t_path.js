// Replay the rammings of a t_slope.js run (targets file) on any checkout (ROOT=…): for every start point run at the
// building and count the rendered triangles of real models / generated buildings that the path walked crosses.
// usage: [ROOT=<checkout>] node t_path.js <targets.json> [only #]
const fs = require('fs');
const { start } = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
const T = JSON.parse(fs.readFileSync(process.argv[2], 'utf8')), only = process.argv[3] ? +process.argv[3] : 0;
(async () => {
  const H = await start({ viewport: { width: 640, height: 360 } });
  const pg = H.page;
  try {
    await H.boot(`autostart=1&nosave=1&q=${T.q}&lat=${T.lat}&lon=${T.lon}&lite=0`);
    await H.settle(240000, 5);
    await pg.evaluate(() => {
      const G = window.__tw, R = window.__rec = { on: false, path: [] };
      const pl = G.player, orig = pl.update.bind(pl);
      pl.update = (dt) => { orig(dt); if (R.on) { const p = pl.pos; R.path.push([p.x, pl.object3D ? pl.object3D.position.y : (G.world.groundY ? G.world.groundY(p.x, p.z) : 0), p.z]); } };
      window.__cross = async () => {
        const THREE = await import('./lib/three.module.min.js');
        const rc = new THREE.Raycaster(), objs = [], grp = G.scene.getObjectByName('plateau'); if (grp) objs.push(grp);
        G.scene.traverse((o) => { if (o.isMesh && o.name === 'buildings') objs.push(o); });
        const out = [], P = R.path;
        for (let i = 0; i + 2 < P.length; i += 2) {
          const a = P[i], b = P[i + 2], dx = b[0] - a[0], dz = b[2] - a[2], len = Math.hypot(dx, dz); if (len < 0.02) continue;
          for (const h of [0.5, 1.1, 1.6]) { rc.set(new THREE.Vector3(a[0], a[1] + h, a[2]), new THREE.Vector3(dx / len, 0, dz / len)); rc.near = 0; rc.far = len; const hits = rc.intersectObjects(objs, true); if (hits.length) { out.push([+hits[0].point.x.toFixed(2), +hits[0].point.y.toFixed(2), +hits[0].point.z.toFixed(2), h]); break; } }
        }
        return out;
      };
    });
    await pg.mouse.move(320, 250);
    let i = 0;
    for (const t of T.targets) {
      i++; if (only && i !== only) continue;
      for (const side of ['up', 'dn']) {
        const s = t[side], hdg = Math.atan2(t.cx - s.sx, -(t.cz - s.sz));
        await pg.evaluate(([s, hdg]) => { const G = window.__tw; G.player.teleport(s.sx, s.sz, hdg); G.followCam.yaw = hdg; if (G.followCam.snap) G.followCam.snap(); window.__rec.path = []; }, [s, hdg]);
        await pg.waitForTimeout(350);
        await pg.evaluate(() => { window.__rec.on = true; });
        await pg.keyboard.down('ShiftLeft'); await pg.keyboard.down('KeyW');
        await pg.waitForTimeout(Math.min(9000, Math.round((s.edge + 11) / 4.2 * 1000) + 1500));
        await pg.keyboard.down('KeyA'); await pg.waitForTimeout(700); await pg.keyboard.up('KeyA');
        await pg.keyboard.down('KeyD'); await pg.waitForTimeout(700); await pg.keyboard.up('KeyD');
        await pg.keyboard.up('ShiftLeft'); await pg.waitForTimeout(400); await pg.keyboard.up('KeyW'); await pg.waitForTimeout(250);
        const r = await pg.evaluate(async () => { window.__rec.on = false; const c = await window.__cross(), p = window.__tw.player.pos; return { n: c.length, first: c.slice(0, 2), end: [+p.x.toFixed(2), +p.z.toFixed(2)], slices: window.__rec.path.length }; });
        console.log(process.env.ROOT ? 'base' : 'work', '#' + i, side, 'crossings', r.n, JSON.stringify(r.first), 'end', r.end.join(','), 'slices', r.slices);
      }
    }
    console.log('errors', H.errs().length);
  } catch (e) { console.log('FAILED', e.message); }
  await H.close();
})();
