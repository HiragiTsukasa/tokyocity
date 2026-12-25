// baseline: draw calls / triangles (renderer.info) and triangles per mesh kind over all built cells.
// usage: node base.js <out.json> place[,place...] q[,q...] plateau(0|1) [mobile(1|0)]
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js'), fs = require('fs');
const KIND = `(() => { const G = window.__tw, w = G.world, o = {}; let cells = 0;
  for (const c of w.cells.values()) { cells++; for (const m of (c.meshes || [])) { const g = m.geometry, n = (g.index ? g.index.count : g.attributes.position.count) / 3; o[m.name] = (o[m.name] || 0) + n; } }
  o.cells = cells; return o; })()`;
(async () => {
  const [out, places, qs, pl, mob] = process.argv.slice(2);
  const res = fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')) : {};
  for (const q of qs.split(',')) for (const name of places.split(',')) {
    const [lat, lon] = P[name];
    const H = await G.start({ mobile: mob !== '0' });
    try {
      await H.boot(`autostart=1&nosave=1&q=${q}&plateau=${pl}&lat=${lat}&lon=${lon}`);
      const s = await H.settle(180000, 5);
      const st = await H.stat(), kinds = await H.page.evaluate(KIND), heap = await H.heap();
      const key = [name, q, 'pl' + pl, mob !== '0' ? 'm' : 'd'].join('/');
      res[key] = { settle: s, calls: st.calls, tris: st.tris, cells: st.cells, kinds, heapMB: heap.heapMB, pl: st.pl ? { tris: st.pl.tris, dc: st.pl.dc } : null, errs: H.errs().length, net: H.netMB().totalWireMB };
      console.log(key, JSON.stringify(res[key]));
      if (H.errs().length) console.log('  ERR', H.errs().slice(0, 3));
    } catch (e) { console.log(name, q, 'FAILED', e.message); }
    await H.close();
    fs.writeFileSync(out, JSON.stringify(res, null, 1));
  }
})();
