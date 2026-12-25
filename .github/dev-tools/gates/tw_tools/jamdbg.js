const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
const [ll, s] = process.argv.slice(2);
(async () => {
  const [lat, lon] = ll.split(',').map(Number), H = await G.start({ viewport: { width: 300, height: 200 } });
  try {
    await H.boot(`autostart=1&nosave=1&q=mid&plateau=0&lat=${lat}&lon=${lon}`, 300000); await H.settle(300000, 6);
    const [x, z] = s.split(',').map(Number);
    console.log(JSON.stringify(await H.page.evaluate(([x, z]) => {
      const tw = window.__tw, p = tw.player, W = tw.world, o = { has: [typeof p._free, typeof p._canLeave, typeof p._hop] };
      p.teleport(x, z, 0); const y = p.terrainY; o.y = y; o.ready = p._worldReady(x, z); o.can = p._canLeave(x, z, y, 0.8, 0);
      let tested = 0, high = 0, pushed = 0, stop = 0, notReady = 0, dead = 0, ok = [];
      for (let r = 0.6; r < 40; r += r < 4 ? 0.6 : 2) for (let d = 0; d < 24; d++) {
        const t = d * Math.PI / 12, X = x + Math.sin(t) * r, Z = z - Math.cos(t) * r; tested++;
        if (!p._worldReady(X, Z)) { notReady++; continue; }
        const fy = +W.floorY(X, Z, y) || 0; if (Math.abs(fy - y) > 3) { high++; continue; }
        const c = W.collide(X, Z, p.radius, fy); if (c.stop) { stop++; continue; } if (Math.hypot(c.x - X, c.z - Z) > 0.01) { pushed++; continue; }
        if (!p._canLeave(X, Z, fy, 4, t)) { dead++; continue; } if (ok.length < 4) ok.push([+r.toFixed(1), d, +X.toFixed(1), +Z.toFixed(1), +fy.toFixed(2)]); else ok.n = 1;
      }
      Object.assign(o, { tested, notReady, high, stop, pushed, dead, ok, enabled: tw.input && tw.input.enabled, paused: tw.paused });
      return o;
    }, [x, z])));
  } catch (e) { console.log('EXC', String(e && e.message || e).slice(0, 400)); }
  await H.close(); process.exit(0);
})();
