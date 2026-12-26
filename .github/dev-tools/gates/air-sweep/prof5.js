// ev.js <points.json> <name,…> <code file: async (G, w, p) => result> : runs a function at each place once it has settled. ROOT
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), fs = require('fs');
const [pf, names, cf] = process.argv.slice(2), code = fs.readFileSync(cf, 'utf8');
(async () => {
  let P = JSON.parse(fs.readFileSync(pf)); if (names !== 'all') P = names.split(',').map((n) => P.find((p) => p.name === n || p.id === n)).filter(Boolean);
  const H = await G.start({ mobile: false, dpr: 1, viewport: { width: 640, height: 360 } });
  await H.boot(`autostart=1&nosave=1&q=low&plateau=1&lite=1&lat=${P[0].lat}&lon=${P[0].lon}`, 400000);
  await H.page.evaluate(() => { const G = window.__tw, c = G.config; c.q.viewRadius = 180; const q = G.plateau.q; q.radius = 225; q.settleMs = 300; q.concurrency = 6; q.photoRadius = 0; q.maxSharp = 0; });
  await H.page.evaluate(() => { const PL = window.__tw.plateau, pr = Object.getPrototypeOf(PL), T = window.__T = {}; for (const n of ['_decide', '_frame', '_line', '_late', '_look', '_raise', '_cut', '_bands', '_ways', '_postsUp', '_refreshWalls', '_refreshCell', 'update']) { const f = pr[n]; if (typeof f !== 'function') continue; pr[n] = function (...a) { const t = performance.now(), r = f.apply(this, a), d = performance.now() - t, q = T[n] || (T[n] = [0, 0, 0]); q[0]++; q[1] += d; if (d > q[2]) q[2] = d; return r; }; } });
  for (const p of P) {
    await H.page.evaluate(() => { for (const k in window.__T) delete window.__T[k]; });
    try {
    const cdp = await H.page.context().newCDPSession(H.page); await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 300 }); await cdp.send('Profiler.start');
    const r = await H.page.evaluate(async ([p, code]) => {
      const G = window.__tw, W = G.world, PL = G.plateau, geo = await window.__gate_geo(), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), w = p.x !== undefined ? p : geo.lonLatToWorld(p.lon, p.lat);
      G.paused = true; G.noRender = W.hurry = true; W.buildBudgetMs = 30; G.focus = { x: w.x, z: w.z };
      const t1 = performance.now(); let still = 0, last = '';
      while (performance.now() - t1 < 60000) {
        await sleep(120); let miss = 0; for (let a = -150; a <= 150; a += 30) for (let b = -150; b <= 150; b += 30) if (!W._cellAt(w.x + a, w.z + b)) miss++;
        if (miss) { still = 0; continue; } let pl = 0; for (const t of PL.tiles.values()) if (t.state !== 3 || t.fading) pl++;
        const near = (c) => c.x1 > w.x - 150 && c.x0 < w.x + 150 && c.z1 > w.z - 150 && c.z0 < w.z + 150;
        const busy = pl || !PL.tiles.size && performance.now() - t1 < 4000 || PL._queue.length || PL.status.loading || PL._wallDirty.size || PL._cellDirty.size || [...W.cells.values()].some((c) => near(c) && c.terrainQuality < 3 && performance.now() - t1 < 15000);
        const key = [W.terrainStats.rebuilds, PL.stats.loaded, PL.stats.rebuilt, pl].join('/'); if (!busy && key === last) { if (++still >= 6) break; } else still = 0; last = key;
      }
      return await (0, eval)('(' + code + ')')(G, w, p);
    }, [p, code]);
    const pf2 = (await cdp.send('Profiler.stop')).profile, self = {}, dt = pf2.timeDeltas, by = new Map(pf2.nodes.map((n) => [n.id, n]));
    pf2.samples.forEach((id, i) => { const n = by.get(id).callFrame; if (!/deckcut|plateau|cutout|platforms/.test(n.url)) return; const k = n.functionName + ' ' + n.url.replace(/.*\//, '').replace(/\?.*/, '') + ':' + (n.lineNumber + 1); self[k] = (self[k] || 0) + dt[i] / 1000; });
    console.log(Object.entries(self).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => v.toFixed(0) + ' ' + k).join('\n'));
    console.log(p.name, typeof r === 'string' ? r : JSON.stringify(r));
    } catch (e) { console.log(p.name, 'ERR', String(e).slice(0, 300)); }
  }
  console.log('errors', H.errs().length, H.errs().slice(0, 3).join(' | ').slice(0, 300)); await H.close(); process.exit(0);
})().catch((e) => { console.log('FATAL', e.stack.slice(0, 800)); process.exit(1); });
