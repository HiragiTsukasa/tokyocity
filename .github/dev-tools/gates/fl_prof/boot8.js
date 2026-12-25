// boots: node boot.js --dev iphone,saveroff,desktop --q mid --places a,b [--plateau 1] [--shot dir]   (ROOT=… for another checkout)
// iphone = iPhone 13 emulation with the data saver on (default of the game), saveroff = same with ?lite=0, desktop = 1280x720
const G = require('./h.js'), P = Object.assign({}, require('./places.js'), require('/tmp/claude-0/s/543019230490/scratchpad/tw/tools/places.js')), path = require('path');
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
const PAGE = () => { const G = window.__tw, w = G.world, t = G.terrain, R = window.__rp, p = G.plateau, inf = G.renderer.info;
  const q = {}; let col = 0; for (const c of w.cells.values()) { if (c.terrainQuality !== undefined) q[c.terrainQuality] = (q[c.terrainQuality] || 0) + 1; }
  const s = w.stats || {}, d = t && t.stats ? t.stats() : null; const mb = (x) => +(x / 1048576).toFixed(1);
  const rt = {}; for (const k in R.w) { const r = R.w[k].rt.slice().sort((x, y) => x - y); rt[k] = { posted: R.w[k].posted, med: r[r.length >> 1], max: r[r.length - 1] }; }
  return { calls: inf.render.calls, tris: inf.render.triangles, geos: inf.memory.geometries, tex: inf.memory.textures, progs: inf.programs.length, cells: w.cells.size, tiles: w._tiles.size, gpu: { buf: mb(R.gpu.buf), tex: mb(R.gpu.tex), rb: mb(R.gpu.rb), bufN: R.gpu.bufN, texN: R.gpu.texN }, unk: R.unk,
    quality: q, ts: w.terrainStats || null, dem: d ? { kb: Math.round(d.bytes / 1024), tiles: d.tiles, req: d.requests, failed: d.failedTiles, memMB: d.memoryBytes !== undefined ? mb(d.memoryBytes) : undefined } : null,
    build: s.cellsBuilt ? { n: s.cellsBuilt, avg: +(s.buildMsTotal / s.cellsBuilt).toFixed(1), max: +s.buildMsMax.toFixed(1), step: s.stepMsMax !== undefined ? +s.stepMsMax.toFixed(1) : null } : null,
    lt: { n: R.lt.length, sum: R.lt.reduce((x, y) => x + y[1], 0), max: R.lt.reduce((x, y) => Math.max(x, y[1]), 0) }, rt }; };
(async () => {
  for (const place of opt('places', 'tokyo').split(',')) for (const q of opt('q', 'mid').split(',')) for (const dev of opt('dev', 'iphone').split(',')) {
    const [lat, lon] = P[place]; const mobile = dev !== 'desktop';
    const H = await G.start({ mobile, dpr: +opt('dpr', 1) });
    const row = { place, dev, q };
    try {
      const t0 = Date.now();
      await H.boot(`autostart=1&nosave=1&q=${q}&plateau=${opt('plateau', '1')}&lat=${lat}&lon=${lon}${dev === 'saveroff' ? '&lite=0' : ''}`, 240000);
      row.play = +((Date.now() - t0) / 1000).toFixed(1);
      row.settle = await H.settle(240000, 4);
      await H.page.waitForTimeout(800);
      const st = await H.stat();
      Object.assign(row, await H.page.evaluate(PAGE)); row.pl = st.pl;
      await H.gc(); await H.gc(); const hu = await H.cdp.send('Runtime.getHeapUsage');
      row.heapMB = +(hu.usedSize / 1048576).toFixed(1); row.bufMB = hu.backingStorageSize !== undefined ? +(hu.backingStorageSize / 1048576).toFixed(1) : null;
      try { row.proc = await H.procs(); } catch (e) { row.proc = e.message; } if (opt('wh')) { try { row.wh = await H.workerHeaps(); } catch (e) { row.wh = e.message; } }
      const net = H.netMB(); row.net = {}; for (const [h, e] of Object.entries(net.hosts)) row.net[/127\.0/.test(h) ? 'site' : /openfree/.test(h) ? 'map' : /gsi/.test(h) ? 'gsi' : /plateau/.test(h) ? 'plateau' : h] = [e.n, e.wireMB]; row.miss = net.miss;
      row.errors = H.errs().length; row.warns = H.log.warns.length; row.failed = H.log.failed.length;
      if (row.errors) row.err = H.errs().slice(0, 3); if (row.warns) row.warn = H.log.warns.slice(0, 2); if (row.failed) row.fl = H.log.failed.slice(0, 3);
      if (opt('shot')) await H.shot(path.join(opt('shot'), `${place}_${q}_${dev}.png`));
    } catch (e) { row.FAILED = e.message.slice(0, 300); row.err = H.errs().slice(0, 3); }
    console.log(JSON.stringify(row));
    await H.close();
  }
  process.exit(0);
})();
