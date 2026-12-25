// is a cell missing although the world says that everything is there? boot at one place, teleport to another like pics.js
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
(async () => {
  const H = await G.start({ mobile: true, dpr: 1 }), pg = H.page;
  await H.boot('autostart=1&nosave=1&q=mid&plateau=1&lite=0', 240000); await H.settle(240000, 6);
  const st = (x, z) => pg.evaluate(([x, z]) => { const G = window.__tw, W = G.world, miss = []; const R = W._viewRadius(); for (let a = -R; a <= R; a += 40) for (let b = -R; b <= R; b += 40) { if (Math.hypot(a, b) > R - 20) continue; if (!W._cellAt(x + a, z + b)) miss.push([a, b]); }
    return { t: +performance.now().toFixed(0), cells: W.cells.size, loading: W.status.loading, failed: W.status.failed, wanted: W._wanted.length, builder: !!W._builder, missing: miss.length, first: miss.slice(0, 4), vis: [...W.cells.values()].filter((c) => c.group ? c.group.visible : true).length, p: [G.player.pos.x, G.player.pos.z].map((v) => +v.toFixed(1)), frame: G.renderer.info.render.frame, tiles: [...W._tiles.values()].map((t) => t.tx + '/' + t.ty + ':' + t.state).join(' ') }; }, [x, z]);
  const [x, z] = [567.3, -68.2];
  await pg.evaluate(([x, z]) => { const G = window.__tw, W = G.world; G.player.teleport(x, z, 0.24, W.floorY(x, z) + 0.1); G.followCam.yaw = 0.24; G.followCam.snap(); }, [x, z]);
  for (let i = 0; i < 24; i++) { await pg.waitForTimeout(i < 10 ? 1500 : 4000); const s = await st(x, z); if (i > 0) delete s.tiles; console.log(JSON.stringify(s)); if (i > 10 && !s.missing) break; }
  await H.shot('/tmp/claude-0/s/543019230490/scratchpad/tv/out/hole.png'); console.log('errors', H.errs().length, JSON.stringify(H.errs().slice(0, 3)), H.log.warns.slice(0, 3)); await H.close(); process.exit(0);
})();
