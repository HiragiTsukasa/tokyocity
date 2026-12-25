// Cells built on the coarse surface (elevation host down), then built again when the host is back: what happens to the props
// (and to the traffic) in the very step of the rebuild, and what is left at the end.
// usage: node t_rebuild.js <place> [--mobile] [--q mid] [--normal]   (--normal: also a boot without failures for the final counts)
const { G, args, place, SURF } = require('./lib.js');
const o = args(process.argv);
const SNAP = `(() => { const G = window.__tw, w = G.world, P = G.props, q = {}; let cells = 0, recs = 0, wrongGroup = 0, bad = 0, items = 0, worst = 0;
  for (const c of w.cells.values()) { cells++; q[c.terrainQuality] = (q[c.terrainQuality] || 0) + 1; const r = P.recs.get(c.key); if (!r) continue; recs++; if (r.cell !== c || (r.group.parent !== c.group)) wrongGroup++;
    const n = c.group.children.filter((g) => g.name === 'props').length; if (n !== 1) wrongGroup++;
    if (r.items) for (let k = 0; k < r.items.length; k += 11) { items++; const d = Math.abs(r.items[k + 3] - P._foot(r.items[k + 1], r.items[k + 2], r.items[k + 4])); if (d > worst) worst = d; if (d > 0.03) bad++; } }
  let orphan = 0; for (const [k, r] of P.recs) if (!w.cells.has(k)) orphan++;
  let py = 0; for (const p of P.pylons.values()) if (p.group) { const d = Math.abs(p.y - P._foot(p.x, p.z, NaN)); if (d > py) py = d; if (!p.group.parent) orphan++; }
  return { cells, q, rebuilds: w.terrainStats.rebuilds, recs, queue: P.queue.length + (P._job ? 1 : 0), items, off3cm: bad, worst: +worst.toFixed(3), pylon: +py.toFixed(3), wrongGroup, orphan, geos: G.renderer.info.memory.geometries, texs: G.renderer.info.memory.textures, seated: P.stats.seated, seatMs: +(P.stats.seatMs || 0).toFixed(1), redone: P.stats.redone }; })()`;
const WATCH = `(() => { const G = window.__tw, w = G.world, P = G.props, T = G.traffic, L = window.__log = []; let before = null;
  w.onCellDisposed((c) => { if (!c.next) return; const r = P.recs.get(c.key); before = { key: c.key, had: !!r, cars: T.cars.filter((k) => k.seg && k.seg.cell === c.key).length }; });
  w.onCellBuilt((c) => { if (!c.rebuilt || !before || before.key !== c.key) return; const r = P.recs.get(c.key); let worst = 0, n = 0, pw = 0, pn = 0, wire = 0;
    if (r && r.items) for (let k = 0; k < r.items.length; k += 11) { n++; const d = Math.abs(r.items[k + 3] - P._foot(r.items[k + 1], r.items[k + 2], r.items[k + 4])); if (d > worst) worst = d; }
    if (r && r.paint && r.paint.mesh) { const p = r.paint.mesh.geometry.attributes.position.array; for (let i = 0; i < p.length; i += 9) { const x = p[i] + c.ox, z = p[i + 2] + c.oz; if (x < c.x0 + 0.02 || x > c.x1 - 0.02 || z < c.z0 + 0.02 || z > c.z1 - 0.02) continue; const d = Math.abs(p[i + 1] - 0.075 - w.floorY(x, z, p[i + 1])); pn++; if (d > pw) pw = d; } }
    L.push({ key: c.key, had: before.had, kept: !!(r && r.group.parent === c.group), items: n, worst, paint: pn, paintOff: pw, q: c.terrainQuality, ms: 0 }); before = null; });
})()`;
(async () => {
  const [lat, lon] = place(o.pos[0]), q = `autostart=1&nosave=1&q=${o.opt('q', 'mid')}&plateau=0&lat=${lat}&lon=${lon}`;
  if (o.flag('normal')) { const H = await G.start({ mobile: o.flag('mobile') }); try { await H.boot(q, 240000); await H.settle(180000, 4); await H.page.waitForTimeout(5000); console.log('normal boot', JSON.stringify(await H.page.evaluate(SNAP)), 'errors', H.errs().length); } catch (e) { console.log('FAILED', e.message); } await H.close(); }
  const H = await G.start({ mobile: o.flag('mobile') });
  H.fail(/cyberjapandata\.gsi\.go\.jp/, 'abort');
  try {
    await H.boot(q, 200000); await H.page.waitForTimeout(9000);
    await H.page.evaluate(WATCH);
    console.log('host down  ', JSON.stringify(await H.page.evaluate(SNAP)));
    H.clearFails('answer');
    let last = '', stable = 0;
    for (let k = 0; k < 80 && stable < 4; k++) { await H.page.waitForTimeout(3000); const s = await H.page.evaluate(SNAP), key = JSON.stringify([s.q, s.rebuilds, s.recs, s.queue, s.geos]); if (key === last) { if (s.q['3'] === s.cells && !s.queue) stable++; } else { stable = 0; last = key; } }
    console.log('host back  ', JSON.stringify(await H.page.evaluate(SNAP)));
    const L = await H.page.evaluate(() => window.__log), had = L.filter((e) => e.had);
    const mx = (k) => +Math.max(0, ...had.map((e) => e[k])).toFixed(4);
    console.log('rebuilt cells', L.length, 'with props', had.length, 'props kept through', had.filter((e) => e.kept).length, 'items', had.reduce((a, e) => a + e.items, 0), 'worst foot error in that step', mx('worst'), 'paint vertices checked', had.reduce((a, e) => a + e.paint, 0), 'worst paint error', mx('paintOff'));
    console.log('errors', H.errs().length, H.errs().slice(0, 3).join(' | '), 'warnings', H.log.warns.length, [...new Set(H.log.warns.map((e) => e.slice(0, 120)))].slice(0, 3).join(' | '));
  } catch (e) { console.log('FAILED', e.stack, H.errs().slice(0, 4).join('\n')); }
  await H.close();
})();
