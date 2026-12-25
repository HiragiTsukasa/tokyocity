// node camdbg.js <lat,lon> <x> <z> <yaw°>: what stands between the camera and the player there
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
(async () => {
  const [ll, X, Z, Y] = process.argv.slice(2), [lat, lon] = ll.split(',').map(Number), H = await G.start({ viewport: { width: 1100, height: 700 } });
  try {
    await H.boot(`autostart=1&nosave=1&q=mid&plateau=1&lat=${lat}&lon=${lon}`, 300000); await H.settle(300000, 4);
    console.log(JSON.stringify(await H.page.evaluate(async ([x, z, yw]) => {
      const T = window.__tw, W = T.world, yaw = yw * Math.PI / 180; T.player.teleport(x, z, yaw); T.followCam.yaw = yaw; T.followCam.pitch = 0.3; T.followCam.snap();
      const o = [], floor = T.player.groundY, dx = Math.sin(yaw), dz = -Math.cos(yaw);
      await new Promise((r) => setTimeout(r, 1500));
      for (let t = 0; t <= 6; t += 0.5) { const a = T.player.pos.x - dx * t, b = T.player.pos.z - dz * t; o.push([t, W.isBlocked(a, b, 0.32, false, floor) ? 'B' : '-', W.roofY ? +W.roofY(a, b, floor + t * 0.25).toFixed(2) : null, +W.floorY(a, b, floor + t * 0.25).toFixed(2)]); }
      const c = T.camera.position; return { at: [T.player.pos.x, T.player.pos.z], floor, cam: [c.x, c.y, c.z], cur: T.followCam._cur, dist: T.followCam.dist, o };
    }, [+X, +Z, +Y])));
  } catch (e) { console.log('FAILED', e.message); }
  await H.close(); process.exit(0);
})();
