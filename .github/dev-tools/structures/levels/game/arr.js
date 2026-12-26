// arrivals by the map, storing in a tunnel, the camera in low places: node arr.js
const G0 = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
(async () => { const g = await import(process.env.ROOT + '/js/geo.js'); const ll = (x, z) => g.worldToLonLat(x, z);
  const H = await G0.start({ mobile: true, dpr: 1 }); await H.boot('autostart=1&nosave=1&q=low&plateau=1&lite=0&lat=35.7119&lon=139.7769', 400000);
  const T = process.env.CAM ? [] : [['上野 deck', 840, -3512], ['上野 pavement near', 834, -3470], ['多摩センター deck', -30980, 6330], ['立川 deck', -31981, -1760], ['日本橋郵便局 bridge', null], ['乃木坂 above tunnel', -3757, 1684], ['八王子 deck', -38740, 2716]];
  for (const [n, x, z] of T) { if (x === null) continue; await H.page.evaluate(async ([x, z]) => { const G = window.__tw; G.ui.travelToPoint({ x, z }); }, [x, z]); await H.page.waitForTimeout(3000); await H.settle(240000, 4);
    console.log(n, x, z, JSON.stringify(await H.page.evaluate(() => { const G = window.__tw, p = G.player; return { x: +p.pos.x.toFixed(1), z: +p.pos.z.toFixed(1), y: +p.terrainY.toFixed(1), ground: +G.world.terrainY(p.pos.x, p.pos.z).toFixed(1), leave: p._canLeave(p.pos.x, p.pos.z, p.terrainY, 6, 0) }; })), 'errors', H.errs().length); }
  // the camera: never through a ceiling or below a floor
  for (const [n, a, b] of [['乃木坂トンネル', [-3780, 1706], [-3700, 1630]], ['六本木トンネル', [-3790, 2040], [-3760, 1990]]]) {
    const c = ll((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); void c;
    await H.page.evaluate((a) => window.__tw.player.teleport(a[0], a[1], 0), a); await H.settle(240000, 4);
    console.log(n, JSON.stringify(await H.page.evaluate(([a, b]) => { const G = window.__tw, W = G.world, p = G.player, R = { n: 0, above: 0, below: 0 }; const L = []; for (const c of W.cells.values()) for (const d of c.decks) if (d.low === 2 && d.pts) L.push(d);
      for (const d of L.slice(0, 12)) for (let i = 0; i + 1 < d.pts.length / 2; i += 2) for (let h = 0; h < 8; h++) { p.teleport(d.pts[i * 2], d.pts[i * 2 + 1], h * Math.PI / 4, d.ey[i] + 0.05); G.followCam.snap(); for (let k = 0; k < 5; k++) G.followCam.update(1 / 30); const q = G.camera.position, D = W._decksAt(p.pos.x, p.pos.z, p.terrainY, 0); if (D.low < p.terrainY - 1) continue; R.n++; const E = W._decksAt(q.x, q.z, p.terrainY, 0); if (q.y > p.terrainY + (d.clear || 4.5) + 0.2) { if (E.low > -1e9 && !E.open) { R.above++; if (!R.at) R.at = [p.pos.x, p.pos.z, p.terrainY, q.x, q.y, q.z, d.clear, h, W.terrainY(q.x, q.z)].map((v) => +(+v).toFixed(2)); } else R.outside = (R.outside || 0) + 1; } if (q.y < W.floorY(q.x, q.z, p.terrainY) + 0.1) R.below++; }
      R.tunnels = L.length; return R; }, [a, b]))); }
  console.log('errors', H.errs().length); await H.close(); process.exit(0); })().catch((e) => { console.log(e); process.exit(1); });
