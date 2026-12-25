// boot matrix: places × presets × devices, one JSON line per boot. Works on the baseline too (ROOT=…).
// usage: node t_matrix.js --dev mobile,desktop --q low,mid,high --places a,b,c [--plateau 0]
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./lib.js').P || Object.assign({}, require('/tmp/claude-0/s/543019230490/scratchpad/tg/tools/places.js'), require('/tmp/claude-0/s/543019230490/scratchpad/tw/tools/places.js'));
const a = process.argv.slice(2);
const opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
const PAGE = () => { const G = window.__tw, w = G.world, t = G.terrain, hist = {}, q = {}, kinds = {}; let blocks = 0, verts = 0;
  for (const c of w.cells.values()) { if (c.lat) { hist[c.lat.n] = (hist[c.lat.n] || 0) + 1; blocks += c.lat.blocks; q[c.terrainQuality] = (q[c.terrainQuality] || 0) + 1; }
    for (const m of (c.meshes || [])) { const g = m.geometry, n = (g.index ? g.index.count : g.attributes.position.count) / 3; kinds[m.name] = (kinds[m.name] || 0) + n; verts += g.attributes.position.count; } }
  const s = w.stats || {};
  return { y: +(G.player.groundY || 0).toFixed(2), n: hist, blocks, quality: q, kinds, verts, ts: w.terrainStats || null,
    dem: t && t.stats ? (() => { const d = t.stats(); return { kb: Math.round(d.bytes / 1024), tiles: d.tiles, req: d.requests, failed: d.failedTiles }; })() : null,
    build: s.cellsBuilt ? { n: s.cellsBuilt, avg: +(s.buildMsTotal / s.cellsBuilt).toFixed(1), max: +s.buildMsMax.toFixed(1), step: s.stepMsMax !== undefined ? +s.stepMsMax.toFixed(1) : null } : null }; };
(async () => {
  for (const dev of opt('dev', 'mobile').split(',')) for (const q of opt('q', 'mid').split(',')) for (const place of opt('places', 'tokyo').split(',')) {
    const [lat, lon] = P[place]; const H = await G.start({ mobile: dev === 'mobile' });
    const row = { place, dev, q };
    try {
      await H.boot(`autostart=1&nosave=1&q=${q}&plateau=${opt('plateau', '0')}&lat=${lat}&lon=${lon}`, 240000);
      row.settle = await H.settle(240000, 4);
      await H.page.waitForTimeout(1500);
      const st = await H.stat(), hp = await H.heap(), net = H.netMB(), gsi = net.hosts['cyberjapandata.gsi.go.jp'];
      Object.assign(row, { calls: st.calls, tris: st.tris, cells: st.cells, geos: st.geos, heapMB: hp.heapMB, gsiKB: gsi ? Math.round(gsi.wireMB * 1024) : 0, gsiN: gsi ? gsi.n : 0 }, await H.page.evaluate(PAGE));
      row.errors = H.errs().length; row.warns = H.log.warns.length;
      if (row.errors) row.err = H.errs().slice(0, 3);
      if (row.warns) row.warn = H.log.warns.slice(0, 2);
    } catch (e) { row.FAILED = e.message; row.err = H.errs().slice(0, 3); }
    console.log(JSON.stringify(row));
    await H.close();
  }
})();
