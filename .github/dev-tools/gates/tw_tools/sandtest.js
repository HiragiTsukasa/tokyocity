const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), fs = require('fs');
(async () => {
  const x0 = 640, z0 = 5700, lat = (35.6812 - z0 / 110946).toFixed(6), lon = (139.7671 + x0 / 90425).toFixed(6);
  const H = await G.start({ viewport: { width: 1100, height: 700 } });
  try {
    await H.boot(`autostart=1&nosave=1&q=mid&plateau=0&lat=${lat}&lon=${lon}`, 300000); await H.settle(300000, 6);
    const shot = async (tag, fn) => {
      const r = await H.page.evaluate(fn); await H.page.waitForTimeout(700);
      await H.page.screenshot({ path: `/tmp/claude-0/s/543019230490/scratchpad/tw/shots/sandt_${tag}.png` }); console.log(tag, JSON.stringify(r));
    };
    await H.page.evaluate(() => { const tw = window.__tw, c = tw.camera, fc = tw.followCam; fc.update = () => { c.position.set(720, 9, 5665); c.lookAt(640, 0, 5700); c.updateMatrixWorld(); }; });
    await shot('a', () => { const o = {}; for (const cell of window.__tw.world.cells.values()) if (cell.x0 === undefined || true) for (const m of cell.meshes || []) if (m.name === 'ground') { const g = m.geometry, lr = g.attributes.lr, mt = g.attributes.mt; for (let i = 0; i < lr.count; i++) { const k = mt.getX(i) + '/' + lr.getX(i); o[k] = (o[k] || 0) + 1; } } return o; });
    await shot('b', () => { for (const cell of window.__tw.world.cells.values()) for (const m of cell.meshes || []) if (m.name === 'ground') { const g = m.geometry, ix = g.index, mt = g.attributes.mt; for (let i = 0; i < ix.count; i += 3) if (mt.getX(ix.getX(i)) === 5) { ix.setX(i + 1, ix.getX(i)); ix.setX(i + 2, ix.getX(i)); } ix.needsUpdate = true; } return 'without grass'; });
  } catch (e) { console.log('EXC', String(e && e.message || e).slice(0, 300)); }
  await H.close(); process.exit(0);
})();
