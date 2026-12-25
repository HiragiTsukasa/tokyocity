// The painted textures of the worker's canvas against those of the page's canvas, layer by layer. usage: ROOT=… node texdiff.js
const http = require('http'), fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const ROOT = process.env.ROOT, T = { '.js': 'text/javascript', '.html': 'text/html', '.json': 'application/json' };
(async () => {
  const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]); if (u === '/blank') { r.setHeader('content-type', 'text/html'); return r.end('<!doctype html><title>x</title>'); } fs.readFile(path.join(ROOT, u), (e, d) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader('content-type', T[path.extname(u)] || 'application/octet-stream'); r.end(d); }); }).listen(0);
  const base = 'http://127.0.0.1:' + srv.address().port, b = await chromium.launch({ args: ['--use-gl=swiftshader'] }), p = await b.newPage(); await p.goto(base + '/blank');
  const src = `import * as m from '${base}/js/textures.js?v=5'; const G = m.SETS.ground(); let g; do { g = G.next(); } while (!g.done); postMessage(g.value.data);`;
  console.log(JSON.stringify(await p.evaluate(async (src) => {
    const m = await import('/js/textures.js?v=5'), A = (() => { const G = m.SETS.ground(); let g; do { g = G.next(); } while (!g.done); return g.value.data; })(), B = await new Promise((r, x) => { const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })), { type: 'module' }); w.onmessage = (e) => r(e.data); w.onerror = (e) => x(new Error(e.message)); });
    const n = 512 * 512 * 4, o = []; for (let l = 0; l * n < A.length; l++) { let c = 0, mx = 0, s = 0, x0 = 512, x1 = 0, y0 = 512, y1 = 0; for (let i = 0; i < n; i++) { const d = Math.abs(A[l * n + i] - B[l * n + i]); if (d) { c++; s += d; if (d > mx) mx = d; const q = i >> 2, x = q % 512, y = q >> 9; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } } if (c) o.push({ layer: l, values: c, share: +(c / n).toFixed(5), max: mx, mean: +(s / c).toFixed(2), box: [x0, y0, x1, y1] }); } return o;
  }, src)));
  await b.close(); srv.close();
})().catch((e) => { console.log(e.message); process.exit(1); });
