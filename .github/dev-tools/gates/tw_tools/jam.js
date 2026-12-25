// jam.js <place|lat,lon> x,z [x,z …] [--plateau 1]: the real player, put there, pushes in 16 directions for 1.6 s each: how far does he get?
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js');
const a = process.argv.slice(2), pl = a.includes('--plateau') ? 1 : 0, pts = a.slice(1).filter((s) => /^-?[\d.]+,-?[\d.]+$/.test(s));
(async () => {
  const [lat, lon] = P[a[0]] || a[0].split(',').map(Number);
  const H = await G.start({ viewport: { width: 300, height: 200 } });
  try {
    await H.boot(`autostart=1&nosave=1&q=mid&plateau=${pl}&lat=${lat}&lon=${lon}`, 300000); await H.settle(300000, 6);
    for (const s of pts) {
      const [x, z] = s.split(',').map(Number);
      const r = await H.page.evaluate(([x, z]) => {
        const tw = window.__tw, p = tw.player, W = tw.world, out = [], was = tw.input; let far = 0, freed = 0, ms = 0;
        for (let d = 0; d < 16; d++) {
          p.teleport(x, z, 0); const x0 = p.pos.x, z0 = p.pos.z; let m = 0, jump = 0, slow = 0;
          const yaw = tw.followCam ? tw.followCam.yaw : 0, an = d * Math.PI / 8;
          tw.input = { update() {}, move: { x: Math.sin(an), y: Math.cos(an) }, run: false, moveX: Math.sin(an), moveY: Math.cos(an) };
          for (let i = 0; i < 160; i++) { const ax = p.pos.x, az = p.pos.z, T0 = performance.now(); p.update(1 / 60); slow = Math.max(slow, performance.now() - T0); jump = Math.max(jump, Math.hypot(p.pos.x - ax, p.pos.z - az)); m = Math.max(m, Math.hypot(p.pos.x - x0, p.pos.z - z0)); }
          out.push(+m.toFixed(2)); far = Math.max(far, m); if (jump > 0.25) freed++; ms = Math.max(ms, slow);
        }
        tw.input = was; const c = W.collide(x, z, p.radius, p.terrainY);
        return { ready: W.isReadyAt(x, z), far: +far.toFixed(2), freed, ms: +ms.toFixed(1), by: out.join(' '), col: [+(c.x - x).toFixed(3), +(c.z - z).toFixed(3), !!c.stop], at: [+p.pos.x.toFixed(2), +p.pos.z.toFixed(2), +p.terrainY.toFixed(2)] };
      }, [x, z]);
      console.log(s, JSON.stringify(r));
    }
  } catch (e) { console.log('EXC', String(e && e.message || e).slice(0, 400)); }
  console.log('errors', H.errors ? H.errors.length : '?'); await H.close(); process.exit(0);
})();
