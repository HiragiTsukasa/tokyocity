// Elevation host down at boot; the player is put on the middle of a bridge over water while the ground is the level stand-in;
// host comes back; where does he stand afterwards (on the deck? below it?), and can he walk on?
// usage: node bridge_reseat.js <name> <lat,lon> [mode=abort] [--desktop]
const { start } = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
const a = process.argv.slice(2), name = a[0], [lat, lon] = a[1].split(',').map(Number), mode = a[2] && !a[2].startsWith('--') ? a[2] : 'abort';
(async () => {
  const H = await start({ mobile: !a.includes('--desktop') });
  const t0 = Date.now(), T = () => ((Date.now() - t0) / 1000).toFixed(1) + 's';
  try {
    H.fail(/cyberjapandata\.gsi\.go\.jp/, mode);
    await H.boot(`autostart=1&nosave=1&q=low&plateau=0&lat=${lat}&lon=${lon}`, 180000);
    console.log(name, 'walkable', T());
    await H.page.waitForTimeout(2500);
    // middle of the nearest walkable deck over water
    const D = await H.page.evaluate(() => {
      const G = window.__tw, w = G.world, p = G.player.pos; let best = null;
      for (const c of w.cells.values()) for (const d of c.decks) {
        if (d.ring || d.rail) continue;
        const n = d.pts.length / 2; let L = 0; for (let i = 1; i < n; i++) L += Math.hypot(d.pts[i * 2] - d.pts[i * 2 - 2], d.pts[i * 2 + 1] - d.pts[i * 2 - 1]);
        if (L < 15) continue;
        for (let i = 1; i < n; i++) { const x = (d.pts[i * 2] + d.pts[i * 2 - 2]) / 2, z = (d.pts[i * 2 + 1] + d.pts[i * 2 - 1]) / 2; if (!w._wetAt(x, z)) continue; const m = Math.hypot(x - p.x, z - p.z); if (!best || m < best.m) best = { m, x, z, h: d.ey[i], cls: d.rd.cls, name: d.rd.name, L }; }
      }
      return best;
    });
    if (!D) { console.log(name, 'no deck over water near'); await H.close(); return; }
    const before = await H.page.evaluate((D) => { const G = window.__tw, w = G.world; G.player.teleport(D.x, D.z, 0); return { y: G.player.terrainY, deck: w._decksAt(D.x, D.z, undefined, 0).top, ground: w.terrainY(D.x, D.z), q: w.surfaceQuality(D.x, D.z), astray: w.isAstray(D.x, D.z, G.player.terrainY) }; }, D);
    console.log(name, 'deck', JSON.stringify(D), 'while down', JSON.stringify(before));
    await H.page.evaluate(() => { const G = window.__tw, R = window.__jump = []; let ly = G.player.groundY; const up = G.world.update.bind(G.world); G.world.update = (x, z) => { up(x, z); }; const tick = () => { const y = G.player.groundY; if (Math.abs(y - ly) > 0.3) R.push([+(performance.now() / 1000).toFixed(1), +ly.toFixed(2), +y.toFixed(2)]); ly = y; requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
    H.clearFails('answer');
    console.log(name, 'host back', T());
    for (let k = 0; k < 40; k++) { await H.page.waitForTimeout(1500); const q = await H.page.evaluate(() => { const w = window.__tw.world; let n = 0, f = 0; for (const c of w.cells.values()) { n++; if (c.terrainQuality === 3) f++; } return { n, f, l: w.status.loading, r: w._redo.size, u: w._unsettled.size }; }); if (q.n === q.f && !q.l && !q.r && k > 3) break; }
    const S = `(() => { const G = window.__tw, w = G.world, p = G.player, x = p.pos.x, z = p.pos.z; return { x: +x.toFixed(2), z: +z.toFixed(2), y: +p.terrainY.toFixed(2), deck: +w._decksAt(x, z, undefined, 0).top.toFixed(2), ground: +w.terrainY(x, z).toFixed(2), wet: w._wetAt(x, z), q: w.surfaceQuality(x, z), astray: w.isAstray(x, z, p.terrainY), jumps: window.__jump }; })()`;
    const after = await H.page.evaluate(S);
    console.log(name, 'after recovery', T(), JSON.stringify(after));
    await H.shot(`/tmp/claude-0/s/543019230490/scratchpad/fl/shots/reseat_${name}.png`);
    // walk: 4 s in each of four directions
    const walk = async (yaw) => { await H.page.evaluate((y) => { window.__tw.followCam.yaw = y; window.__tw.player.heading = y; }, yaw); await H.page.keyboard.down('KeyW'); await H.page.waitForTimeout(4000); await H.page.keyboard.up('KeyW'); return H.page.evaluate(S); };
    for (const y of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) { const s = await walk(y); delete s.jumps; console.log(name, 'walked', y.toFixed(2), JSON.stringify(s)); }
    await H.shot(`/tmp/claude-0/s/543019230490/scratchpad/fl/shots/reseat_${name}_walk.png`);
    console.log(name, 'errors', H.errs().filter((e) => !/Failed to load resource|ERR_FAILED/.test(e)).slice(0, 5));
  } catch (e) { console.log(name, 'EXC', e.message.slice(0, 400)); }
  await H.close();
})();
