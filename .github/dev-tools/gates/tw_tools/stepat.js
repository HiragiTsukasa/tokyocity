// stepat.js <place|lat,lon> x,z,yawDeg[,steps[,y]] … : the player walks (runs) from a place in a direction, every step printed
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js');
const a = process.argv.slice(2);
(async () => {
  const [lat, lon] = P[a[0]] || a[0].split(',').map(Number);
  const H = await G.start({ viewport: { width: 300, height: 200 } });
  try {
    await H.boot(`autostart=1&nosave=1&q=mid&plateau=0&lat=${lat}&lon=${lon}`, 300000); await H.settle(300000, 6);
    for (const s of a.slice(1)) {
      const q = s.split(',').map(Number);
      const r = await H.page.evaluate(([x, z, yaw, n, y]) => {
        const G = window.__tw, W = G.world, p = G.player, cam = G.followCam, keep = G.input, out = [];
        G.input = { enabled: true, move: { x: 0, y: 1 }, run: true, consumeLook: () => ({ x: 0, y: 0, dx: 0, dy: 0 }), consumeZoom: () => 0 };
        p.teleport(x, z, 0); if (y !== undefined) { p.terrainY = y; p._ground(false, 0); }
        for (let i = 0; i < (n || 20); i++) { cam.yaw = yaw * Math.PI / 180; p.update(0.05); out.push([p.pos.x.toFixed(3), p.pos.z.toFixed(3), p.terrainY.toFixed(2), W.isWater(p.pos.x, p.pos.z) ? 'WET' : ''].join(' ')); }
        G.input = keep; return out;
      }, q);
      console.log(s, '|', r.join(' | '));
    }
  } catch (e) { console.log('EXC', String(e && e.message || e).slice(0, 300)); }
  await H.close(); process.exit(0);
})();
