// averages of the generated ground textures in this browser. usage: ROOT=… node texavg.js
const http = require('http'), fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const ROOT = process.env.ROOT, T = { '.js': 'text/javascript', '.html': 'text/html', '.json': 'application/json' };
(async () => {
  const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); if (u === '/blank') { r.setHeader('content-type', 'text/html'); return r.end('<!doctype html><title>x</title>'); } fs.readFile(path.join(ROOT, u), (e, d) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', T[path.extname(u)] || 'application/octet-stream'); r.end(d); }); }).listen(0);
  const base = 'http://127.0.0.1:' + srv.address().port, b = await chromium.launch({ args: ['--use-gl=swiftshader'] }), p = await b.newPage();
  await p.goto(base + '/blank');
  const r = await p.evaluate(async () => { const m = await import('/js/textures.js?v=5'); const g = m.buildGroundTextures(); let h = 0; for (let i = 0; i < g.data.length; i++) h = (Math.imul(h, 31) + g.data[i]) | 0; const f = m.buildFacadeTextures(); let k = 0; for (let i = 0; i < f.data.length; i++) k = (Math.imul(k, 31) + f.data[i]) | 0; return { avg: g.avg, band: g.bandAvg, h, k }; });
  console.log(JSON.stringify(r));
  await b.close(); srv.close();
})();
