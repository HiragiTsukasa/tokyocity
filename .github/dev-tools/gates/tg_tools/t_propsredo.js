// after cells were rebuilt on recovered elevation data: are their props, traffic paths and meshes all back?
// usage: node t_propsredo.js <place> [recoverAfterMs]
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js');
const [place, rec] = process.argv.slice(2);
const SNAP = `(() => { const G = window.__tw, w = G.world, pr = G.props, q = {}; let cells = 0, withRec = 0, propMeshes = 0, propVerts = 0, cellMeshes = 0; const miss = [];
  for (const c of w.cells.values()) { cells++; q[c.terrainQuality] = (q[c.terrainQuality] || 0) + 1; cellMeshes += (c.meshes || []).length;
    const r = pr && pr.recs && pr.recs.get(c.key); if (r) { withRec++; if (r.group) r.group.traverse((o) => { if (o.isMesh || o.isLineSegments || o.isInstancedMesh) { propMeshes++; const a = o.geometry && o.geometry.attributes.position; if (a) propVerts += a.count * (o.isInstancedMesh ? o.count : 1); } }); } else miss.push(c.key); }
  return { cells, q, rebuilds: w.terrainStats.rebuilds, redo: w._redo.size, building: !!w._builder, propRecs: withRec, propQueue: pr && pr.queue ? pr.queue.length : null, propJob: !!(pr && pr._job), propMeshes, propVerts, cellMeshes, geos: G.renderer.info.memory.geometries, texs: G.renderer.info.memory.textures, calls: G.renderer.info.render.calls, tris: G.renderer.info.render.triangles, missing: miss.length }; })()`;
(async () => {
  const [lat, lon] = P[place];
  // reference: a normal boot
  let H = await G.start({ mobile: true });
  try { await H.boot(`autostart=1&nosave=1&q=mid&plateau=0&lat=${lat}&lon=${lon}`, 240000); await H.settle(180000, 4); await H.page.waitForTimeout(4000); console.log('normal boot   ', JSON.stringify(await H.page.evaluate(SNAP)), 'errors', H.errs().length); } catch (e) { console.log('FAILED', e.message); }
  await H.close();
  H = await G.start({ mobile: true });
  const rule = H.fail(/cyberjapandata\.gsi\.go\.jp/, 'abort');
  const t0 = Date.now(), T = () => ((Date.now() - t0) / 1000).toFixed(1) + 's';
  try {
    await H.boot(`autostart=1&nosave=1&q=mid&plateau=0&lat=${lat}&lon=${lon}`, 120000);
    await H.page.waitForTimeout(8000);
    console.log(T(), 'host down    ', JSON.stringify(await H.page.evaluate(SNAP)));
    await H.page.waitForTimeout(+(rec || 5000));
    H.clearFails('answer'); console.log(T(), 'host back');
    let stable = 0, last = '';
    for (let k = 0; k < 60; k++) {
      await H.page.waitForTimeout(4000);
      const s = await H.page.evaluate(SNAP), key = JSON.stringify([s.q, s.rebuilds, s.propRecs, s.propQueue, s.geos]);
      if (key !== last) { console.log(T(), '             ', JSON.stringify(s)); last = key; stable = 0; } else stable++;
      if (Object.keys(s.q).length === 1 && s.q['3'] && !s.redo && !s.building && !s.propQueue && !s.propJob && stable >= 2) break;
    }
    console.log('errors', H.errs().length, H.errs().slice(0, 3).join(' | '));
  } catch (e) { console.log('FAILED', e.message, H.errs().slice(0, 4).join('\n')); }
  await H.close();
})();
