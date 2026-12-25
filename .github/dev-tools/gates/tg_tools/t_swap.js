// the player stays on the ground in every rendered frame while cells are rebuilt on better elevation data.
// usage: node t_swap.js <place> [abort|500]
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js');
(async () => {
  const [place, mode = '500'] = process.argv.slice(2), [lat, lon] = P[place];
  const H = await G.start({ mobile: true });
  H.fail(/cyberjapandata\.gsi\.go\.jp/, mode);
  try {
    await H.boot(`autostart=1&nosave=1&q=mid&plateau=0&lat=${lat}&lon=${lon}`, 120000);
    await H.page.evaluate(() => {
      const G = window.__tw, S = window.__swap = { frames: 0, maxOff: 0, maxCamBelow: 0, jumps: [], lastY: null };
      const tick = () => {
        requestAnimationFrame(tick);
        const p = G.player, w = G.world, ty = w.terrainY(p.pos.x, p.pos.z), y = p.object3D.position.y;
        const off = Math.abs(y - (ty + (p._kerb || 0)));
        S.frames++; if (off > S.maxOff) S.maxOff = off;
        const c = G.camera.position, below = w.terrainY(c.x, c.z) - c.y; if (below > S.maxCamBelow) S.maxCamBelow = below;
        if (S.lastY !== null && Math.abs(y - S.lastY) > 1) S.jumps.push([+S.lastY.toFixed(2), +y.toFixed(2), w.terrainStats.rebuilds]);
        S.lastY = y;
      };
      requestAnimationFrame(tick);
    });
    await H.page.waitForTimeout(6000);
    H.clearFails('answer');
    for (let k = 0; k < 30; k++) {
      await H.page.waitForTimeout(4000);
      const s = await H.page.evaluate(() => { const w = window.__tw.world; let low = 0; for (const c of w.cells.values()) if (c.terrainQuality < 3) low++; return { low, rebuilds: w.terrainStats.rebuilds, busy: !!w._builder || w._redo.size > 0 }; });
      if (!s.low && !s.busy && k > 2) break;
    }
    const r = await H.page.evaluate(() => { const S = window.__swap, w = window.__tw.world; return { frames: S.frames, maxOff: S.maxOff, maxCamBelowTerrain: S.maxCamBelow, heightJumps: S.jumps, rebuilds: w.terrainStats.rebuilds, cells: w.cells.size, y: +window.__tw.player.groundY.toFixed(2) }; });
    console.log(place, mode, JSON.stringify(r), 'errors', H.errs().length, H.errs().slice(0, 2).join(' | '));
  } catch (e) { console.log(place, 'FAILED', e.message, H.errs().slice(0, 3).join('\n')); }
  await H.close();
})();
