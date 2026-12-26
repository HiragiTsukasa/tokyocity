// node dbg5.js lat lon X Z : puts the walker at (X, Z) (the middle of a closed room) and lets him walk in eight directions for 7 s each: where he gets to
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
(async () => {
  const [lat, lon, X, Z] = process.argv.slice(2), H = await G.start({ viewport: { width: 640, height: 360 } }), pg = H.page;
  try {
    await H.boot(`autostart=1&nosave=1&q=low&lat=${lat}&lon=${lon}`, 400000); await pg.waitForTimeout(2000); await H.settle(200000, 4);
    const at = await pg.evaluate(([X, Z]) => { const G = window.__tw, w = G.world, y = w.groundY(X, Z); return { y, shut: w._inShut(X, Z), blocked: w.isBlocked(X, Z, 0.35, false, y), solid: !!(w._solid && w._solid(X, Z)), moved: (() => { const c = w.collide(X, Z, 0.35, y); return [+(c.x - X).toFixed(2), +(c.z - Z).toFixed(2), !!c.stop]; })(), col: !!w._columnPush(X, Z, 0.35, y, true) }; }, [+X, +Z]);
    console.log('at', JSON.stringify(at));
    for (let k = 0; k < 8; k++) {
      const h = k * Math.PI / 4;
      await pg.evaluate(([X, Z, h]) => { const G = window.__tw; G.player.teleport(X, Z, h); G.followCam.yaw = h; G.followCam.snap && G.followCam.snap(); }, [+X, +Z, h]);
      await pg.waitForTimeout(250); await pg.keyboard.down('KeyW'); const tr = [];
      for (let i = 0; i < 14; i++) { await pg.waitForTimeout(500); tr.push(await pg.evaluate(() => { const G = window.__tw, p = G.player.pos, w = G.world; return [+p.x.toFixed(1), +p.z.toFixed(1), w._inShut(p.x, p.z) ? 1 : 0]; })); }
      await pg.keyboard.up('KeyW'); await pg.waitForTimeout(150);
      const e = tr[tr.length - 1];
      console.log('heading', (k * 45), 'end', e[0], e[1], e[2] ? 'INSIDE' : 'out', 'moved', Math.hypot(e[0] - X, e[1] - Z).toFixed(1), 'path', tr.filter((_, i) => i % 2 === 1).map((p) => p[0] + ',' + p[1] + (p[2] ? '' : '*')).join(' '));
    }
    console.log('errors', H.errs().length);
  } catch (e) { console.log('FAILED', String(e.stack || e).slice(0, 400)); }
  await H.close(); process.exit(0);
})();
