// node what.js <lat> <lon> "<x,y,z,dx,dy,dz;…>" : boots at a place and tells what a ray from (x, y, z) towards (dx, dy, dz) hits first: mesh, distance, normal, colour
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
(async () => {
  const [lat, lon, rays] = process.argv.slice(2), H = await G.start({ dpr: 1 });
  try {
    await H.boot(`autostart=1&nosave=1&q=mid&lat=${lat}&lon=${lon}`, 400000); await H.page.waitForTimeout(2000); await H.settle(200000, 4);
    const R = rays.split(';').map((r) => r.split(',').map(Number));
    const out = await H.page.evaluate(async (R) => {
      const G = window.__tw, THREE = await import('/lib/three.module.min.js'), rc = new THREE.Raycaster(), objs = [], res = [];
      G.scene.traverse((o) => { if (o.isMesh && o.visible && o.geometry && !(o.material && o.material.depthWrite === false)) objs.push(o); });
      for (const r of R) {
        if (r.length >= 8) {                                 // a pixel of a picture taken from (x, y, z) towards (tx, ty, tz), 1280 x 720
          const cam = new THREE.PerspectiveCamera(G.camera.fov, 1280 / 720, 0.1, 5000); cam.position.set(r[0], r[1], r[2]); cam.lookAt(r[3], r[4], r[5]); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
          rc.setFromCamera(new THREE.Vector2(r[6] / 640 - 1, 1 - r[7] / 360), cam);
        } else rc.set(new THREE.Vector3(r[0], r[1], r[2]), new THREE.Vector3(r[3], r[4], r[5]).normalize());
        rc.far = 300;
        const hs = rc.intersectObjects(objs, false).filter((h) => h.distance > 0.05).slice(0, 3);
        res.push(hs.map((h) => { const g = h.object.geometry, c = g.attributes.color, i = h.face.a, mt = g.attributes.mt || g.attributes.layer, n = h.face.normal, u = h.object.userData || {}; let part = ''; if (h.object.name === 'elevated') { const k = h.faceIndex * 3; part = (!g.index ? "" : u.near && k >= u.near ? 'near' : u.roofEnd && k < u.roofEnd ? 'roof' : 'body') + ' @' + k + '/' + g.index.count; }
          return { name: h.object.name || h.object.type, d: +h.distance.toFixed(2), at: [+h.point.x.toFixed(1), +h.point.y.toFixed(2), +h.point.z.toFixed(1)], n: [+n.x.toFixed(2), +n.y.toFixed(2), +n.z.toFixed(2)], col: c ? [c.getX(i), c.getY(i), c.getZ(i)].map((v) => +v.toFixed(3)) : null, part, mt: mt ? mt.getX(i) : null, side: h.object.material && h.object.material.side }; }));
      }
      return res;
    }, R);
    for (let i = 0; i < R.length; i++) console.log(JSON.stringify(R[i]), '->', JSON.stringify(out[i]));
  } catch (e) { console.log('FAILED', String(e.stack || e).slice(0, 500)); }
  await H.close(); process.exit(0);
})();
