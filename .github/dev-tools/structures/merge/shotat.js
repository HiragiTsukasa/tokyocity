// shotat.js out.png lat lon x z tx ty tz dist-up : camera at (x, y, z) looking at a target; ROOT
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
(async () => { const [out, lat, lon, ...V] = process.argv.slice(2), H = await G.start({ mobile: false, dpr: 1 });
  await H.boot(`autostart=1&nosave=1&q=high&plateau=1&lite=0&lat=${lat}&lon=${lon}`, 400000); await H.page.waitForTimeout(3000); await H.settle(240000, 6);
  await H.page.evaluate(() => { const G = window.__tw, c = G.camera, f = G.renderer.render.bind(G.renderer); G.renderer.render = (s, cam) => { const v = window.__V; if (cam === c && v) { c.position.set(v[0], v[1], v[2]); c.lookAt(v[3], v[4], v[5]); c.updateMatrixWorld(true); } f(s, cam); }; });
  for (let k = 0; k < V.length; k++) { await H.page.evaluate((v) => { window.__V = v; }, V[k].split(',').map(Number)); await H.page.waitForTimeout(2000); await H.page.screenshot({ path: out + '_' + k + '.png', timeout: 120000 }); }
  console.log(out, 'errors', H.errs().length, H.errs()[0] || ''); await H.close(); process.exit(0); })().catch((e) => { console.log('FAILED', e.stack); process.exit(1); });
