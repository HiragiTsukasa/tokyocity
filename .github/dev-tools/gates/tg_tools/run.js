// general driver: boot at a place, settle, optional camera pose / eval, screenshots.
// usage: node run.js <name> <place|lat,lon> [--q mid] [--mobile] [--plateau 0|1] [--yaw deg] [--pitch rad] [--dist m] [--eval js] [--settle s] [--noshot] [--extra query]
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js');
const a = process.argv.slice(2), name = a[0], place = a[1];
const opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
const flag = (k) => a.includes('--' + k);
(async () => {
  const [lat, lon] = P[place] || place.split(',').map(Number);
  const H = await G.start({ mobile: flag('mobile'), verbose: flag('verbose') });
  let code = 0;
  try {
    await H.boot(`autostart=1&nosave=1&q=${opt('q', 'mid')}&plateau=${opt('plateau', '0')}&lat=${lat}&lon=${lon}` + (opt('extra', '') ? '&' + opt('extra', '') : ''), 240000);
    const s = await H.settle(+opt('settle', 240) * 1000, 4);
    const yaw = opt('yaw', null), pitch = opt('pitch', null), dist = opt('dist', null);
    if (yaw !== null || pitch !== null || dist !== null) await H.page.evaluate(([y, p, d]) => { const c = window.__tw.followCam; if (y !== null) c.yaw = y * Math.PI / 180; if (p !== null) c.pitch = +p; if (d !== null) { c.dist = +d; } }, [yaw, pitch, dist]);
    await H.page.waitForTimeout(1500);
    const st = await H.stat();
    const tr = await H.page.evaluate(() => { const G = window.__tw, w = G.world, t = G.terrain, p = G.player; const hist = {}; let q = {}; const kinds = {};
      let blocks = 0; for (const c of w.cells.values()) { hist[c.lat.n] = (hist[c.lat.n] || 0) + 1; blocks += c.lat.blocks; q[c.terrainQuality] = (q[c.terrainQuality] || 0) + 1; for (const m of (c.meshes || [])) { const g = m.geometry, n = (g.index ? g.index.count : g.attributes.position.count) / 3; kinds[m.name] = (kinds[m.name] || 0) + n; } }
      return { y: +p.groundY.toFixed(2), n: hist, blocks, quality: q, kinds, ts: w.terrainStats, dem: t ? (() => { const s = t.stats(); return { kb: Math.round(s.bytes / 1024), tiles: s.tiles, req: s.requests, failed: s.failedTiles, degraded: s.degradedTiles }; })() : null, build: { avg: +(w.stats.buildMsTotal / Math.max(1, w.stats.cellsBuilt)).toFixed(1), max: +w.stats.buildMsMax.toFixed(1), step: +w.stats.stepMsMax.toFixed(1) } }; });
    console.log(name, 'settle', s, 'calls', st.calls, 'tris', st.tris, 'cells', st.cells, 'heap', st.heapMB, JSON.stringify(tr));
    const ev = opt('eval', null);
    if (ev) { try { console.log('[eval]', JSON.stringify(await H.page.evaluate(ev))); } catch (e) { console.log('[eval error]', e.message); } await H.page.waitForTimeout(1200); }
    if (!flag('noshot')) { await H.shot('/tmp/claude-0/s/543019230490/scratchpad/tg/out/' + name + '.png'); }
    const er = H.errs();
    console.log(name, 'errors', er.length, er.slice(0, 4).join('\n   '));
    if (H.log.warns.length) console.log('  warns', H.log.warns.slice(0, 3).join(' | '));
    if (er.length) code = 1;
  } catch (e) { console.log(name, 'FAILED', e.message, '\n', H.errs().slice(0, 5).join('\n')); code = 2; }
  await H.close();
  process.exit(code);
})();
