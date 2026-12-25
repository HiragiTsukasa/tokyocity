// footing of buildings that straddle cell borders around one cell, approached from several sides (different build orders).
// usage: node t_foot.js <place> <gx,gy>
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js');
const fs = require('fs');
const src = fs.readFileSync(__dirname + '/t_misc.js', 'utf8');
const BLD = eval('(' + src.slice(src.indexOf('const BLD = ') + 12, src.indexOf('(async () => {')).trim().replace(/;$/, '') + ')');
(async () => {
  const [place, cellArg] = process.argv.slice(2), [gx, gy] = cellArg.split(',').map(Number), [lat, lon] = P[place];
  for (const [dn, ox, oz] of [['from the place', null, null], ['west', -420, 0], ['east', 420, 0], ['north', 0, -420], ['south', 0, 420]]) {
    const H = await G.start({ mobile: true });
    try {
      await H.boot(`autostart=1&nosave=1&q=mid&plateau=0&lat=${lat}&lon=${lon}`, 240000); await H.settle(180000, 4);
      const c = await H.page.evaluate(([gx, gy]) => { const r = window.__tw.world._cellRect(gx, gy); return { x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2 }; }, [gx, gy]);
      if (ox !== null) {    // jump to a point 420 m to one side, let it build, then walk in
        await H.page.evaluate(([x, z]) => { const p = window.__tw.player; p.pos.x = x; p.pos.z = z; }, [c.x + ox, c.z + oz]);
        await H.settle(180000, 4);
        await H.page.evaluate(async ([x0, z0, x1, z1]) => { const p = window.__tw.player; for (let s = 0; s <= 1; s += 0.01) { p.pos.x = x0 + (x1 - x0) * s; p.pos.z = z0 + (z1 - z0) * s; await new Promise((r) => setTimeout(r, 120)); } }, [c.x + ox, c.z + oz, c.x, c.z]);
      } else await H.page.evaluate(([x, z]) => { const p = window.__tw.player; p.pos.x = x; p.pos.z = z; }, [c.x, c.z]);
      await H.settle(180000, 4);
      for (let k = 0; k < 20; k++) { await H.page.waitForTimeout(1500); if (await H.page.evaluate(() => { const w = window.__tw.world; return !w._builder && !w._redo.size; })) break; }
      const r = await H.page.evaluate(BLD), has = await H.page.evaluate(([gx, gy]) => { const w = window.__tw.world; return [...w.cells.values()].some((c) => c.gx === gx && c.gy === gy); }, [gx, gy]);
      console.log(dn.padEnd(15), 'cell built', has, JSON.stringify({ buildings: r.buildings, floating: r.floating, gapUnderWall: r.gapUnderWall, worstGap: +r.worstGap.toFixed(3), outlineGap: r.outlineGap || 0, outlineWorst: r.outlineWorst || 0, rebuilds: r.rebuilds, outside: r.outside, examples: r.examples }), 'errors', H.errs().length);
    } catch (e) { console.log(dn, 'FAILED', e.message, H.errs().slice(0, 3).join('\n')); }
    await H.close();
  }
})();
