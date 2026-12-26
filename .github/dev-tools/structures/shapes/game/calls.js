// node calls.js <tag> <name> <lat> <lon> [dirs] : which meshes make the draw calls in each of eight directions (by name of the mesh),
// traffic hidden. One line of JSON in ss/out2/calls.ndjson. ROOT = checkout to serve. Compare two trees with calls_cmp.py.
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), fs = require('fs');
(async () => {
  const [tag, name, lat, lon] = process.argv.slice(2), H = await G.start({ dpr: 1 }), rec = { tag, name, root: process.env.ROOT || '' };
  try {
    await H.boot(`autostart=1&nosave=1&q=mid&lat=${lat}&lon=${lon}`, 400000); await H.page.waitForTimeout(2000); rec.settleS = await H.settle(200000, 5);
    await H.page.evaluate(() => { const G = window.__tw; if (G.traffic && G.traffic.group) G.traffic.group.visible = false; });
    await H.page.evaluate(() => { const G = window.__tw, c = G.camera, f = G.renderer.render.bind(G.renderer); window.__R = f; G.renderer.render = (s, cam) => { const a = window.__A; if (cam === c && a !== undefined && a !== null) { c.lookAt(c.position.x + Math.sin(a) * 50, c.position.y - 1, c.position.z - Math.cos(a) * 50); c.updateMatrixWorld(true); } f(s, cam); }; });
    rec.dirs = [];
    for (let k = 0; k < 8; k++) {
      await H.page.evaluate((a) => { window.__A = a; }, k * Math.PI / 4); await H.page.waitForTimeout(2200);
      rec.dirs.push(await H.page.evaluate(async () => {
        const G = window.__tw, THREE = await import('/lib/three.module.min.js'), c = G.camera, fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse));
        const by = {}; let n = 0;
        G.scene.traverse((o) => {
          if (!(o.isMesh || o.isLine || o.isPoints || o.isSprite)) return;
          for (let p = o; p; p = p.parent) if (!p.visible) return;
          if (o.frustumCulled && o.geometry) { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); if (!fr.intersectsObject(o)) return; }
          let g = 1;
          if (Array.isArray(o.material) && o.geometry && o.geometry.groups.length) { const dr = o.geometry.drawRange, e = dr.count === Infinity ? Infinity : dr.start + dr.count; g = 0; for (const q of o.geometry.groups) if (q.start < e && q.start + q.count > dr.start && o.material[q.materialIndex] && o.material[q.materialIndex].visible !== false) g++; }
          else if (o.geometry && o.geometry.drawRange && o.geometry.drawRange.count === 0) g = 0;
          let key = o.name || ''; if (!key) { let p = o.parent; while (p && !p.name) p = p.parent; key = (p ? p.name + '/' : '') + o.type; }
          key = key.replace(/[-_ ]?\d[\d,_.:-]*/g, '#');
          by[key] = (by[key] || 0) + g; n += g;
        });
        return { calls: G.renderer.info.render.calls, tris: G.renderer.info.render.triangles, counted: n, by };
      }));
    }
    rec.errors = H.log.errors.length;
  } catch (e) { rec.failed = String(e.stack || e).slice(0, 400); }
  fs.appendFileSync('/tmp/claude-0/s/543019230490/scratchpad/ss/out2/calls.ndjson', JSON.stringify(rec) + '\n');
  console.log(JSON.stringify({ tag: rec.tag, name: rec.name, calls: (rec.dirs || []).map((d) => d.calls), counted: (rec.dirs || []).map((d) => d.counted), errors: rec.errors, failed: rec.failed }));
  await H.close(); process.exit(0);
})();
