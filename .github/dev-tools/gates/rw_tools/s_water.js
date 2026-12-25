// run straight at the water with the real keyboard, at several places: does he ever stand on / under water, does the camera go below it, where does he stop
const PL = { 隅田川: [35.70930, 139.79790], 千鳥ヶ淵: [35.69080, 139.74730], 桜田濠: [35.67900, 139.74830], 御茶ノ水: [35.69985, 139.76300], お台場: [35.62960, 139.77520], 目黒川: [35.64430, 139.69870], 竹芝: [35.65500, 139.76300], 奥多摩湖: [35.79000, 139.04800], 多摩川: [35.61000, 139.62600] };
module.exports = async (H, page, u) => {
  const only = u.opt('places', Object.keys(PL).join(',')).split(','), runs = +u.opt('runs', 4), secs = +u.opt('secs', 5), pic = +u.opt('pics', 1);
  for (const n of only) {
    const [lat, lon] = PL[n];
    await page.evaluate(() => { window.__noR = true; });
    await page.evaluate(async ([lat, lon]) => { const G = window.__tw, g = await import('./js/geo.js?' + (globalThis.VQ || 'v=4')), p = g.lonLatToWorld(lon, lat); if (Math.hypot(p.x - G.player.pos.x, p.z - G.player.pos.z) > 60) await G.ui.travelToPoint({ x: p.x, z: p.z }); }, [lat, lon]);
    await H.settle(60000, 2);
    const starts = await page.evaluate((runs) => {
      const G = window.__tw, W = G.world, P = G.player, X = P.pos.x, Z = P.pos.z, c = [];
      for (let q = 0; q < 6000 && c.length < 60; q++) { const r = 5 + 160 * ((q * 0.754877) % 1), a = 6.2832 * ((q * 0.569840) % 1), x = X + r * Math.cos(a), z = Z + r * Math.sin(a); if (!W.isReadyAt(x, z) || W._wetAt(x, z) || W.isBlocked(x, z, 0.35, true, W.terrainY(x, z))) continue;
        for (let k = 0; k < 16; k++) { const h = k * Math.PI / 8, sx = Math.sin(h), sz = -Math.cos(h); let d = 0; for (d = 1; d < 9; d += 0.5) if (W._wetAt(x + sx * d, z + sz * d)) break; if (d < 4 || d >= 9) continue; if (!W._wetAt(x + sx * (d + 3), z + sz * (d + 3))) continue; c.push([x, z, h, d]); break; } }
      const o = []; for (const s of c) if (!o.some((p) => Math.hypot(p[0] - s[0], p[1] - s[1]) < 25)) o.push(s); return o.slice(0, runs);
    }, runs);
    await page.evaluate(() => { window.__noR = false; });
    let k = 0; const bad = [], ends = [];
    for (const [x, z, h, d] of starts) {
      await page.evaluate(([x, z, h]) => { const G = window.__tw, P = G.player, W = G.world, C = G.followCam; P.teleport(x, z, h); C.pitch = 0.2; C.yaw = h; C.dist = 5.4; C.snap(); window.__wl = { n: 0, wet: 0, camwet: 0, deep: 0, ymin: 1e9, y0: P.groundY, jumps: 0, last: P.groundY, falls: 0 };
        if (!window.__wu) { window.__wu = 1; const U = C.update.bind(C); C.update = (...a) => { const r = U(...a), L = window.__wl, x = P.pos.x, z = P.pos.z, y = P.groundY, c = G.camera.position; if (L) { L.n++; if (W._wetAt(x, z) && !(W._nDecks && W._decksAt(x, z, y, 0).top > y - 0.7)) L.wet++; const wl = window.__rw.layers(c.x, c.z, c.y - 0.1, c.y + 40, ['water']); if (wl.length && W._wetAt(c.x, c.z)) L.camwet++; L.ymin = Math.min(L.ymin, y); if (Math.abs(y - L.last) > 0.5) L.falls++; L.last = y; } return r; }; } }, [x, z, h]);
      await page.keyboard.down('ShiftLeft'); await page.keyboard.down('KeyW'); await page.waitForTimeout(secs * 1000);
      if (k < pic) await H.shot(u.shots + `water_${n}_${k}.png`);
      await page.keyboard.up('KeyW'); await page.keyboard.up('ShiftLeft');
      const r = await page.evaluate(([x, z, h, d]) => { const G = window.__tw, P = G.player, W = G.world, c = G.camera.position, L = window.__wl, y = P.groundY; window.__wl = null; let g = 0; for (g = 0; g < 9; g += 0.1) if (W._wetAt(P.pos.x + Math.sin(h) * g, P.pos.z - Math.cos(h) * g)) break; const top = window.__rw.top ? null : null;
        const lay = window.__rw.layers(P.pos.x, P.pos.z, y - 3, y + 1.2, ['ground', 'roads', 'water', 'elevated', 'plateau', 'buildings']).filter((q) => q.up !== -1); const near = lay.reduce((m, q) => Math.abs(q.y - y) < Math.abs(m) ? +(y - q.y).toFixed(2) : m, 9);
        return { from: [+x.toFixed(1), +z.toFixed(1)], at: [+P.pos.x.toFixed(2), +P.pos.z.toFixed(2)], y: [+L.y0.toFixed(2), +y.toFixed(2)], toWaterBefore: d, toWaterNow: +g.toFixed(1), moved: +Math.hypot(P.pos.x - x, P.pos.z - z).toFixed(1), frames: L.n, wet: L.wet, camwet: L.camwet, falls: L.falls, feetGap: near, cam: +(c.y - y).toFixed(2) }; }, [x, z, h, d]);
      console.log(n, k++, JSON.stringify(r)); if (r.wet || r.camwet || r.falls) bad.push(r);
    }
    console.log(n, 'runs', starts.length, 'bad', bad.length);
  }
};
