// node steps.js <tag> <lat> <lon> : phone profile, CPU 4 times slower. The longest calls on the main thread of the functions that take a cell
// over (world._take, world._tick), of the PLATEAU upkeep and of js/structures.js, during the start and while the walker is moved
// 6 × 120 m along a line (new cells arrive). ROOT = checkout. One line of JSON to ss/out/steps.ndjson
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), fs = require('fs');
const [tag, lat, lon] = process.argv.slice(2);
(async () => {
  const H = await G.start({ mobile: true, dpr: 1 }), pg = H.page, out = { tag, root: (process.env.ROOT || '').split('/').filter(Boolean).pop() };
  try {
    const cdp = await pg.context().newCDPSession(pg); await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await pg.addInitScript(() => {
      window.__steps = {};
      const wrap = (o, k, tag) => { const f = o && o[k]; if (!f || f.__w) return; const g = function () { const t = performance.now(); try { return f.apply(this, arguments); } finally { const d = performance.now() - t, r = window.__steps[tag] || (window.__steps[tag] = { n: 0, max: 0, sum: 0, over: 0 }); r.n++; r.sum += d; if (d > r.max) r.max = d; if (d > 50) r.over++; } }; g.__w = 1; o[k] = g; };
      const iv = setInterval(() => { const T = window.__tw; if (!T) return; if (T.world) { wrap(T.world, '_take', 'world._take'); wrap(T.world, '_tick', 'world._tick'); } if (T.plateau) { wrap(T.plateau, 'update', 'plateau.update'); for (const k of ['_apply', '_housekeeping', '_reseat', '_refreshCell', '_refreshWalls', '_pump', '_select', '_fade']) wrap(T.plateau, k, 'pl.' + k); } if (T.structures) { wrap(T.structures, 'update', 'structures.update'); wrap(T.structures, '_mesh', 'structures._mesh'); wrap(T.structures, '_boxes', 'structures._boxes'); wrap(T.structures, '_collide', 'structures._collide'); } if (T.renderer) wrap(T.renderer, 'render', 'render'); }, 20);
    });
    const t0 = Date.now();
    await H.boot(`autostart=1&nosave=1&q=mid&lat=${lat}&lon=${lon}`, 600000); out.bootS = +((Date.now() - t0) / 1000).toFixed(1);
    out.settleS = await H.settle(300000, 5); out.start = await pg.evaluate(() => { const s = JSON.parse(JSON.stringify(window.__steps)); window.__steps = {}; return s; });
    for (let k = 0; k < 6; k++) { await pg.evaluate(() => { const G = window.__tw, p = G.player.pos; G.player.teleport(p.x + 85, p.z + 85); }); await pg.waitForTimeout(1500); await H.settle(120000, 3); }
    out.walk = await pg.evaluate(() => window.__steps); out.errors = H.errs().length; out.err0 = H.errs().slice(0, 2);
    const fmt = (S) => Object.fromEntries(Object.entries(S).map(([k, v]) => [k, { n: v.n, max: +v.max.toFixed(1), mean: +(v.sum / v.n).toFixed(2), over50: v.over }])); out.start = fmt(out.start); out.walk = fmt(out.walk);
  } catch (e) { out.failed = String(e.stack || e).slice(0, 300); }
  fs.appendFileSync('/tmp/claude-0/s/543019230490/scratchpad/ss/out/steps.ndjson', JSON.stringify(out) + '\n'); console.log(JSON.stringify(out));
  await H.close(); process.exit(0);
})();
