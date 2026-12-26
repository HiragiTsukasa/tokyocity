// floor heights on the real page at points: node floors.js x,z … (first point = arrival)
const G0 = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
(async () => { const P = process.argv.slice(2).map((s) => s.split(',').map(Number)); const g = await import(process.env.ROOT + '/js/geo.js'); const H = await G0.start({ mobile: true, dpr: 1 }); const a = g.worldToLonLat(P[0][0], P[0][1]);
  await H.boot(`autostart=1&nosave=1&q=low&plateau=0&lite=0&lat=${a.lat}&lon=${a.lon}`, 400000); await H.settle(240000, 4);
  console.log(JSON.stringify(await H.page.evaluate((P) => P.map(([x, z]) => [x, z, +window.__tw.world.terrainY(x, z).toFixed(2), +window.__tw.world.floorY(x, z).toFixed(2)]), P)));
  if (process.env.PIC) { await H.page.evaluate((p) => { const G = window.__tw; G.player.teleport(p[0], p[1], p[2] || 0); G.followCam.snap && G.followCam.snap(); }, P[0].concat(+(process.env.YAW || 0))); await new Promise((r) => setTimeout(r, 4000)); await H.page.screenshot({ path: process.env.PIC }); }
  await H.close(); process.exit(0); })();
