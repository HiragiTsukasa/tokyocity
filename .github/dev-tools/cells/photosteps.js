// steps of the upload of photos: node steps.js [cpu] ; ROOT = checkout. Reloads up to 5 photo tiles twice.
const G = require('/tmp/claude-0/s/543019230490/scratchpad/fl/prof/h.js'), fs = require('fs');
(async () => {
  const cpu = +(process.argv[2] || 1), H = await G.start({ mobile: true, dpr: 1, viewport: { width: 150, height: 200 } }), pg = H.page;
  await H.boot('autostart=1&nosave=1&q=mid&plateau=1&lite=0&lat=35.6717&lon=139.7650', 240000);
  await pg.waitForTimeout(25000);
  if (cpu > 1) await H.cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  const r = JSON.parse(await pg.evaluate(fs.readFileSync(__dirname + '/steps.txt', 'utf8')));
  const med = (k) => { const v = r.map((x) => x[k]).sort((a, b) => a - b); return v[v.length >> 1]; };
  console.log(process.env.ROOT.split('/').pop(), 'cpu', cpu, 'tiles', r.length, 'median: shown after arrival ms', med(2), 'frames', med(3), 'upload steps', med(4), 'longest', med(5), 'sum', med(6), '| max longest', Math.max(...r.map((x) => x[5])), 'errors', H.errs().length);
  await H.close(); process.exit(0);
})();
