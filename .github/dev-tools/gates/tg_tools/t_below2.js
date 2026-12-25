// analysis of the "from below" clear pixels: are they outside the built cells / beyond the far plane, or culled meshes?
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js');
const place = process.argv[2];
const BELOW = async () => {
  const G = window.__tw, w = G.world, r = G.renderer, gl = r.getContext(), cam = G.camera;
  const saveBg = G.scene.background, fog = G.scene.fog; G.scene.fog = null;
  if (G.scene.background && G.scene.background.set) G.scene.background = G.scene.background.clone().set(0xff00ff);
  if (G.sky && G.sky.dome) G.sky.dome.visible = false;
  const touched = [];
  G.scene.traverse((o) => { if (o.isMesh && o.material) for (const m of (Array.isArray(o.material) ? o.material : [o.material])) if (m.side !== 2) { touched.push([m, m.side]); m.side = 2; m.needsUpdate = true; } });
  const fc = G.followCam.update; G.followCam.update = () => {};
  const res = [];
  const cells = [...w.cells.values()].filter((c) => c.meshes && c.meshes.length), has = new Set(cells.map((c) => c.gx + ',' + c.gy));
  const W = r.domElement.width, H = r.domElement.height, buf = new Uint8Array(W * H * 4);
  const count = () => { r.render(G.scene, cam); gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, buf); let n = 0; for (let k = 0; k < buf.length; k += 4) if (buf[k] > 235 && buf[k + 1] < 30 && buf[k + 2] > 235) n++; return n; };
  const far0 = cam.far;
  for (const c of cells) {
    if (!(has.has((c.gx + 1) + ',' + c.gy) && has.has(c.gx + ',' + (c.gy + 1)) && has.has((c.gx + 1) + ',' + (c.gy + 1)))) continue;
    const y = w.terrainY(c.x1, c.z1), dist = 200;
    cam.position.set(c.x1, y - dist, c.z1); cam.up.set(0, 0, -1); cam.lookAt(c.x1, y, c.z1); cam.near = 0.5; cam.far = far0; cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const a = count();
    if (!a) continue;
    cam.far = 5000; cam.updateProjectionMatrix();
    const b = count();
    const offs = []; G.scene.traverse((o) => { if (o.isMesh && o.frustumCulled) { offs.push(o); o.frustumCulled = false; } });
    const d = count();
    for (const o of offs) o.frustumCulled = true;
    // does the view leave the built cells? unproject the four screen corners onto the surface height range of the four cells
    let hi = -Infinity; for (const cc of cells) if (Math.abs(cc.gx - c.gx - 0.5) < 1 && Math.abs(cc.gy - c.gy - 0.5) < 1) hi = Math.max(hi, cc.lat.ymax);
    const halfV = Math.tan(cam.fov * Math.PI / 360) * (hi - (y - dist)), halfH = halfV * cam.aspect;
    res.push({ at: c.gx + ',' + c.gy, far: far0, clear: a, clearFar5000: b, clearNoCulling: d, highestGround: +(hi - y).toFixed(0), viewHalfWidthAtHighest: +halfH.toFixed(0), cellSize: +(c.x1 - c.x0).toFixed(0) });
  }
  cam.far = far0; cam.updateProjectionMatrix();
  for (const [m, s] of touched) { m.side = s; m.needsUpdate = true; }
  G.scene.background = saveBg; G.scene.fog = fog; if (G.sky && G.sky.dome) G.sky.dome.visible = true; G.followCam.update = fc; cam.up.set(0, 1, 0);
  return res;
};
(async () => {
  let [lat, lon] = P[place];
  const n = 16384, x = Math.round((lon + 180) / 360 * n), s = Math.asinh(Math.tan(lat * Math.PI / 180)), y = Math.round((1 - s / Math.PI) / 2 * n);
  lon = x / n * 360 - 180; lat = Math.atan(Math.sinh(Math.PI * (1 - 2 * y / n))) * 180 / Math.PI;
  const H = await G.start({ mobile: false });
  try {
    await H.boot(`autostart=1&nosave=1&q=high&plateau=0&lat=${lat.toFixed(6)}&lon=${lon.toFixed(6)}`, 240000);
    await H.settle(240000, 4);
    for (const r of await H.page.evaluate(BELOW)) console.log(JSON.stringify(r));
    console.log('errors', H.errs().length);
  } catch (e) { console.log(place, 'FAILED', e.message, H.errs().slice(0, 4).join('\n')); }
  await H.close();
})();
