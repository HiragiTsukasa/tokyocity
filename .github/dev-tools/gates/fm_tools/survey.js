// how often the buildings of a real-building tile are examined while the map around them is still loading
// node survey.js --places tokyo,shibuya --dev iphone --q mid
const G = require('/tmp/claude-0/s/543019230490/scratchpad/rp/tools/h.js'), PL = require('/tmp/claude-0/s/543019230490/scratchpad/rp/tools/places.js');
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
(async () => {
  const dev = opt('dev', 'iphone'), q = opt('q', 'mid');
  for (const p of opt('places', 'tokyo').split(',')) {
    const H = await G.start({ mobile: dev !== 'desktop', dpr: 1, viewport: { width: 195, height: 332 } }), pg = H.page;
    try {
      await H.ctx.addInitScript(() => {
        const S = window.__sv = { n: 0, ms: 0, un: 0, unMs: 0, dec: 0, decMs: 0, once: {}, walls: 0, wallsMs: 0, ways: 0, waysMs: 0 };
        const iv = setInterval(() => {
          const P = window.__tw && window.__tw.plateau; if (!P || !P._survey || P.__w) return; P.__w = 1; clearInterval(iv);
          const f = P._survey, g = P._refreshWalls, h = P._ways;
          P._survey = function (t, i, w, mp) { const t0 = performance.now(), r = f.call(this, t, i, w, mp), d = performance.now() - t0; S.n++; S.ms += d; if (r === 0 || (r == null && f.length > 3 && !mp)) { S.un++; S.unMs += d; } else { S.dec++; S.decMs += d; } const k = t.key + '/' + i; S.once[k] = (S.once[k] || 0) + 1; return r; };
          P._refreshWalls = function (t, u) { const t0 = performance.now(), r = g.call(this, t, u), d = performance.now() - t0; S.walls++; S.wallsMs += d; S.wallsMax = Math.max(S.wallsMax || 0, d); return r; };
          P._ways = function (t, r) { const t0 = performance.now(), o = h.call(this, t, r); S.ways++; S.waysMs += performance.now() - t0; return o; };
        }, 5);
      });
      const [la, lo] = PL[p]; await H.boot(`autostart=1&nosave=1&q=${q}&plateau=1&lat=${la}&lon=${lo}`, 300000); await H.settle(240000, 4);
      console.log(p, JSON.stringify(await pg.evaluate(() => { const S = window.__sv, v = Object.values(S.once).sort((a, b) => b - a); return { surveys: S.n, ms: Math.round(S.ms), undecided: S.un, undecidedMs: Math.round(S.unMs), decided: S.dec, decidedMs: Math.round(S.decMs), buildings: v.length, most: v.slice(0, 5), median: v[v.length >> 1], refreshWalls: S.walls, refreshWallsMs: Math.round(S.wallsMs), ways: S.ways, waysMs: Math.round(S.waysMs), tiles: window.__tw.plateau._shown.length, cells: window.__tw.world.stats.cellsBuilt }; })), 'errors', H.errs().length);
    } catch (e) { console.log('FAILED', p, e.message.slice(0, 300), H.errs().slice(0, 2)); }
    await H.close();
  }
  process.exit(0);
})();
