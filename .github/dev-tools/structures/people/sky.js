// skyline.bin fails the first time: does the skyline come back?
const G0 = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), S = '/tmp/claude-0/s/543019230490/scratchpad';
(async () => { const H = await G0.start({ mobile: true, dpr: 1 }); let n = 0; const T0 = Date.now(), at = [];
  await H.page.route(/skyline\.bin/, (r) => { n++; at.push(((Date.now() - T0) / 1000).toFixed(0)); return n === 1 ? r.abort() : r.continue(); });
  await H.boot('autostart=1&nosave=1&q=mid&plateau=1&lite=0&lat=35.68140&lon=139.76555', 300000);
  const st = () => H.page.evaluate(() => { const s = window.__tw.skyline, o = {}; for (const k in s) { const v = s[k]; if (v === null || typeof v !== 'object') o[k] = v; } o.kids = s.group ? s.group.children.length : (s.mesh ? 1 : 0); return o; });
  for (let i = 0; i < 9; i++) { console.log(((Date.now() - T0) / 1000).toFixed(0), n, at.join(','), JSON.stringify(await st())); if (n > 1 && i > 3) break; await H.page.waitForTimeout(12000); }
  await H.settle(100000, 3); await H.page.screenshot({ path: S + '/fo/out/sky.png' }); console.log('errors', JSON.stringify(H.errs())); await H.close(); process.exit(0); })();
