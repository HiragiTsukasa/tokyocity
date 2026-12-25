// A tap on 夢の大橋 and 和田倉橋 on the map of Tokyo: where does the player arrive? usage: node yume2.js
const { start } = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
const SH = '/tmp/claude-0/s/543019230490/scratchpad/fl/shots/';
(async () => {
  const H = await start({ mobile: true }), pg = H.page;
  try {
    await H.boot('autostart=1&nosave=1&q=low&plateau=0&lat=35.62800&lon=139.78310', 240000);
    let k = 0;
    for (const [n, x, z] of [['yume_ne_part', 1620, 5801], ['yume_middle', 1540, 5845], ['yume_sw_part', 1520, 5878], ['yume_ne_part2', 1600, 5815], ['wadakura', -471, -257.8]]) {
      const ok = await pg.evaluate(async ([x, z]) => { try { return await window.__tw.ui.travelToPoint({ x, z }); } catch (e) { return 'EXC ' + e.message; } }, [x, z]); await pg.waitForTimeout(1500);
      const s = await pg.evaluate(([x, z]) => { const G = window.__tw, p = G.player, W = G.world, c = W._cellAt(p.pos.x, p.pos.z); let level = null; const i = W._tiles.get(c.tx * 1048576 + c.ty); try { const tw = W.hydro.of(i); for (let b = 0; b < c.water.length; b++) { const r = c.water[b]; let q = false; for (let a = 0, n = r.length >> 1, j = n - 1; a < n; j = a++) if ((r[a * 2 + 1] > p.pos.z) !== (r[j * 2 + 1] > p.pos.z) && p.pos.x < (r[j * 2] - r[a * 2]) * (p.pos.z - r[a * 2 + 1]) / (r[j * 2 + 1] - r[a * 2 + 1]) + r[a * 2]) q = !q; if (q) level = +tw.level(c.waterBody[b], p.pos.x, p.pos.z).toFixed(2); } } catch (e) { level = 'EXC ' + e.message; } return { x: +p.pos.x.toFixed(1), z: +p.pos.z.toFixed(1), feet: +p.terrainY.toFixed(2), waterSurfaceHere: level, away: +Math.hypot(p.pos.x - x, p.pos.z - z).toFixed(1), hud: (document.getElementById('hud-place') || {}).textContent || (document.querySelector('#place') || {}).innerText || '' }; }, [x, z]);
      console.log(n, 'asked', x, z, 'ok', ok, JSON.stringify(s)); await H.shot(SH + `tap_${n}.png`); k++;
    }
  } catch (e) { console.log('EXC', e.message.slice(0, 300)); }
  console.log('errors', JSON.stringify(H.errs().slice(0, 5))); await H.close();
})();
