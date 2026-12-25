// which steps of a cell build are the longest? (instrumented in the page, nothing in the repo). usage: node t_steps.js <from> <to> [throttle]
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js');
const [from, to, thr] = process.argv.slice(2);
(async () => {
  const H = await G.start({ mobile: true });
  try {
    const [lat, lon] = P[from];
    await H.boot(`autostart=1&nosave=1&q=mid&plateau=0&lat=${lat}&lon=${lon}`, 240000); await H.settle(180000, 4);
    if (thr) await H.cdp.send('Emulation.setCPUThrottlingRate', { rate: +thr });
    const [la, lo] = P[to];
    const r = await H.page.evaluate(async ([la, lo]) => {
      const G = window.__tw, w = G.world, M = await import('./js/meshers.js?' + (globalThis.VQ || 'v=4')), geo = await import('./js/geo.js?' + (globalThis.VQ || 'v=4'));
      const rec = [];
      const W = Object.getPrototypeOf(w);
      const timed = function* (label, gen, cell) { let i = 0; while (true) { const t0 = performance.now(); const r = gen.next(); const ms = performance.now() - t0; rec.push({ label, i: i++, ms, meshes: (cell.meshes || []).map((m) => m.name).join('+'), b: cell.buildings.length, r: cell.roads.length }); if (r.done) return; yield; } };
      W._buildGen = function* (cell) { cell.overMissing = null; yield* timed('surface', this._surface(cell), cell); yield; let t0 = performance.now(); cell.over = this._overhang(cell); rec.push({ label: 'overhang', i: 0, ms: performance.now() - t0, meshes: '', b: 0, r: 0 }); yield; yield* timed('meshes', M.buildCellMeshes(cell), cell); cell.over = null; };
      const fb = W._finishBuild; W._finishBuild = function (b) { const t0 = performance.now(); fb.call(this, b); rec.push({ label: 'finish(collision…)', i: 0, ms: performance.now() - t0, meshes: '', b: b.cell.buildings.length, r: 0 }); };
      const p = geo.lonLatToWorld(lo, la);
      await G.ui.travelToPoint({ x: p.x, z: p.z });
      await new Promise((r) => setTimeout(r, 6000));
      rec.sort((a, b) => b.ms - a.ms);
      const by = {}; for (const e of rec) { const k = e.label + (e.label === 'meshes' ? ' after [' + e.meshes + ']' : ' #' + e.i); const o = by[k] || (by[k] = { n: 0, sum: 0, max: 0 }); o.n++; o.sum += e.ms; if (e.ms > o.max) o.max = e.ms; }
      return { steps: rec.length, top: rec.slice(0, 10).map((e) => ({ l: e.label, i: e.i, ms: +e.ms.toFixed(1), after: e.meshes, b: e.b, r: e.r })), by: Object.entries(by).map(([k, o]) => [k, o.n, +o.sum.toFixed(0), +o.max.toFixed(1)]).sort((a, b) => b[3] - a[3]).slice(0, 12) };
    }, [la, lo]);
    console.log('top steps:'); for (const e of r.top) console.log('  ', JSON.stringify(e));
    console.log('by phase [phase, steps, total ms, max ms]:'); for (const e of r.by) console.log('  ', JSON.stringify(e));
    console.log('errors', H.errs().length, H.errs().slice(0, 2).join(' | '));
  } catch (e) { console.log('FAILED', e.message, H.errs().slice(0, 4).join('\n')); }
  await H.close();
})();
