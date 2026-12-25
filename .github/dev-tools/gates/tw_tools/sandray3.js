const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
(async () => {
  const x0 = 640, z0 = 5700, lat = (35.6812 - z0 / 110946).toFixed(6), lon = (139.7671 + x0 / 90425).toFixed(6), tag = process.argv[2];
  const H = await G.start({ viewport: { width: 1100, height: 700 }, deviceScaleFactor: 3, dpr: 3 });
  try {
    await H.boot(`autostart=1&nosave=1&q=mid&plateau=0&lat=${lat}&lon=${lon}`, 300000); await H.settle(300000, 6);
    await H.page.evaluate(() => { const tw = window.__tw, c = tw.camera, fc = tw.followCam; fc.update = () => { c.position.set(720, 9, 5665); c.lookAt(640, 0, 5700); c.updateMatrixWorld(); }; });
    await H.page.evaluate(() => { const r = window.__tw.renderer; r.setPixelRatio(3); }); await H.page.waitForTimeout(2500); console.log('subpixel bits', await H.page.evaluate(() => { const r = window.__tw.renderer, gl = r.getContext(); return [gl.getParameter(gl.SUBPIXEL_BITS), gl.getParameter(gl.DEPTH_BITS), r.getPixelRatio(), gl.drawingBufferWidth, gl.getParameter(gl.SAMPLES)].join(' '); })); await H.page.screenshot({ path: `/tmp/claude-0/s/543019230490/scratchpad/tw/shots/sandr_${tag}.png` });
    console.log(tag, JSON.stringify(await H.page.evaluate(async () => {
      const tw = window.__tw, T = await import('./lib/three.module.min.js'), cam = tw.camera, out = [], V = new T.Vector3(), M = new T.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      for (const [px, py] of [[245, 362], [300, 368], [470, 352]]) {
        const X = px / 1100 * 2 - 1, Y = 1 - py / 700 * 2;
        for (const cell of tw.world.cells.values()) for (const m of cell.meshes || []) {
          if (!/ground|roads/.test(m.name)) continue;
          const g = m.geometry, p = g.attributes.position, ix = g.index, mt = g.attributes.mt, lr = g.attributes.lr, P = [];
          for (let i = 0; i < ix.count; i += 3) {
            let ok = true; const q = [];
            for (let e = 0; e < 3; e++) { const k = ix.getX(i + e), v = new T.Vector4(p.getX(k) + m.matrixWorld.elements[12], p.getY(k) + m.matrixWorld.elements[13], p.getZ(k) + m.matrixWorld.elements[14], 1).applyMatrix4(M); if (v.w < 0.3) { ok = false; break; } q.push([v.x / v.w, v.y / v.w, v.z / v.w, k, v.w]); }
            if (!ok) continue;
            const [a, b, c] = q, D = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(D) < 1e-14) continue;
            const u = ((X - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (Y - a[1])) / D, v = ((b[0] - a[0]) * (Y - a[1]) - (X - a[0]) * (b[1] - a[1])) / D;
            if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
            out.push([px, m.name, 'mt', mt.getX(a[3]), 'lr', lr.getX(a[3]), lr.getX(b[3]), lr.getX(c[3]), 'lsb', +(((a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2])) - 0.99) * 8388608).toFixed(1), 'w', +a[4].toFixed(1), 'ord', m.renderOrder, 'i', i / 3, 'side', D > 0 ? 'ccw' : 'cw', 'cell', m.position.x.toFixed(0) + ',' + m.position.z.toFixed(0)]);
          }
        }
      }
      return out;
    }), null, 0).replace(/\],\[/g, ']\n['));
  } catch (e) { console.log('EXC', String(e && e.message || e).slice(0, 300)); }
  await H.close(); process.exit(0);
})();
