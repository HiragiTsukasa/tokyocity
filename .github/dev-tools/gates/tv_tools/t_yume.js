// map taps on the two bridges that the map has as a paved area: feet against the water, then a walk with the real keys over the edge directions
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
(async () => {
  const H = await G.start({ mobile: false }), pg = H.page; await H.boot('autostart=1&nosave=1&q=mid&plateau=1', 240000);
  const go = (p) => pg.evaluate(async (p) => { const G = window.__tw, g = await window.__gate_geo(); let q = p; if (p[0] < 90 && p[1] > 100) { const w = g.lonLatToWorld(p[1], p[0]); q = [w.x, w.z]; } const ok = await G.ui.travelToPoint({ x: q[0], z: q[1] }); const P = G.player; return { ok, want: q.map((v) => +v.toFixed(0)), at: [P.pos.x, P.pos.z].map((v) => +v.toFixed(1)), feet: +P.groundY.toFixed(2), ground: +G.world.terrainY(P.pos.x, P.pos.z).toFixed(2), inWater: G.world.isWater(P.pos.x, P.pos.z), deck: !!(G.world._decksAt(P.pos.x, P.pos.z, P.groundY, 0)) }; }, p);
  for (const p of [[35.6286, 139.7845], [1620, 5801], [1520, 5878], [1600, 5815], [35.6835, 139.7620]]) {
    const r = await go(p); await H.settle(60000, 3);
    const w = await (async () => { let min = 99, jump = 0; for (const yaw of [0, 1.57, 3.14, 4.71]) { const s = await pg.evaluate(async ([yaw]) => { const G = window.__tw, P = G.player; G.followCam.yaw = yaw; G.followCam.snap(); window.__m = { min: 99, jump: 0, x: P.pos.x, z: P.pos.z }; if (!window.__u) { window.__u = P.update.bind(P); P.update = (...a) => { const r = window.__u(...a), m = window.__m; if (m) { m.min = Math.min(m.min, P.groundY); m.jump = Math.max(m.jump, Math.hypot(P.pos.x - m.x, P.pos.z - m.z)); m.x = P.pos.x; m.z = P.pos.z; } return r; }; } }, [yaw]); await pg.keyboard.down('ShiftLeft'); await pg.keyboard.down('KeyW'); await pg.waitForTimeout(6000); await pg.keyboard.up('KeyW'); await pg.keyboard.up('ShiftLeft'); const m = await pg.evaluate(() => window.__m); min = Math.min(min, m.min); jump = Math.max(jump, m.jump); } return { lowestFeet: +min.toFixed(2), largestStep: +jump.toFixed(2) }; })();
    console.log(JSON.stringify(p), JSON.stringify(r), JSON.stringify(w));
  }
  await H.shot('/tmp/claude-0/s/543019230490/scratchpad/tv/out/wada.png'); console.log('errors', H.errs().length); await H.close(); process.exit(0);
})();
