// Headless Chromium harness for the terrain layer.
//   node brow.cjs <page under web/> [--mobile] [--throttle N] [--shot file.png] [--wait ms] [--q "query"] [--size WxH]
// Serves the repository at /, terrain/web at /__t/, and a caching mirror of the GSI tiles at /__gsi/{layer}/{z}/{x}/{y}.png
// (disk cache first; a miss is fetched once, politely, by lib.cjs). /__ctl?fail=<layer|all>&hang=<layer|all>&slow=ms steers it.
// The page reports through window.__report(obj) (printed as JSON) and may ask Node for reference data with window.__node(cmd, arg).
const http = require('http'), fs = require('fs'), path = require('path'); const { chromium, devices } = require('playwright');
const L = require('./lib.cjs');
const REPO = '/home/user/tokyocity', WEB = path.join(L.ROOT, 'web'); const a = process.argv.slice(2);
const opt = (n, d) => { const i = a.indexOf('--' + n); return i >= 0 ? a[i + 1] : d; }; const mobile = a.includes('--mobile'), throttle = +opt('throttle', 0), shot = opt('shot', ''), wait = +opt('wait', 0);
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const ctl = { fail: '', hang: '', slow: 0 }; let served = 0, servedBytes = 0;
const srv = http.createServer(async (q, s) => {
  const u = new URL(q.url, 'http://x'); let p = decodeURIComponent(u.pathname);
  if (p === '/__ctl') { for (const k of ['fail', 'hang']) if (u.searchParams.has(k)) ctl[k] = u.searchParams.get(k); if (u.searchParams.has('slow')) ctl.slow = +u.searchParams.get('slow'); s.writeHead(200, { 'content-type': 'application/json' }); s.end(JSON.stringify(ctl)); return; }
  const m = /^\/__gsi\/([a-z0-9_]+)\/(\d+)\/(\d+)\/(\d+)\.png$/.exec(p);
  if (m) {
    const layer = m[1], id = layer + '/' + m[2]; if (ctl.hang && new RegExp(ctl.hang).test(id)) return;         // never answers
    if (ctl.fail && new RegExp(ctl.fail).test(id)) { s.writeHead(503); s.end('unavailable'); return; }
    if (ctl.slow) await new Promise(r => setTimeout(r, ctl.slow));
    try { const b = await L.gsiTile(layer, +m[2], +m[3], +m[4]); if (!b) { s.writeHead(404, { 'content-type': 'application/xml' }); s.end('<Error><Code>NoSuchKey</Code></Error>'); return; }
      served++; servedBytes += b.length; s.writeHead(200, { 'content-type': 'image/png', 'cache-control': 'no-store' }); s.end(b); } catch (e) { s.writeHead(502); s.end(String(e.message)); }
    return;
  }
  const mo = /^\/__ofm\/(\d+)\/(\d+)\.pbf$/.exec(p);
  if (mo) { try { const b = await require('./ofm.cjs').ofmRaw(+mo[1], +mo[2]); if (!b) { s.writeHead(404); s.end('nf'); return; } s.writeHead(200, { 'content-type': 'application/x-protobuf' }); s.end(b); } catch (e) { s.writeHead(502); s.end(String(e.message)); } return; }
  if (p.endsWith('/')) p += 'index.html';
  const f = p.startsWith('/__t/') ? path.join(WEB, p.slice(5)) : path.join(REPO, p);
  fs.readFile(f, (e, d) => { if (e) { s.writeHead(404); s.end('nf'); return; } s.writeHead(200, { 'content-type': mime[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); s.end(d); });
}).listen(0, async () => {
  const port = srv.address().port;
  const b = await chromium.launch({ proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1,localhost' } : undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const size = opt('size', '1280x720').split('x').map(Number);
  const ctx = await b.newContext(mobile ? { ...devices['iPhone 13'], deviceScaleFactor: 1 } : { viewport: { width: size[0], height: size[1] }, deviceScaleFactor: 1 });
  const pg = await ctx.newPage(); let errors = 0;
  pg.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors++; console.log('[console.' + m.type() + ']', m.text().slice(0, 600)); });
  pg.on('pageerror', e => { errors++; console.log('[pageerror]', e.message, (e.stack || '').split('\n').slice(0, 4).join(' | ')); });
  pg.on('requestfailed', r => { if (!/__gsi|__ctl|missing/.test(r.url())) console.log('[reqfailed]', r.url().slice(0, 150), r.failure() && r.failure().errorText); });
  let done; const fin = new Promise(r => { done = r; });
  await pg.exposeFunction('__report', (o) => { console.log(typeof o === 'string' ? o : JSON.stringify(o)); });
  await pg.exposeFunction('__done', () => done());
  const NODE = require('./brow_node.cjs');
  await pg.exposeFunction('__node', async (cmd, arg) => NODE[cmd](arg));
  if (throttle) { const cdp = await ctx.newCDPSession(pg); await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle }); }
  await pg.goto('http://127.0.0.1:' + port + '/__t/' + a[0] + (opt('q', '') ? '?' + opt('q', '') : ''));
  if (wait) await pg.waitForTimeout(wait); else await Promise.race([fin, pg.waitForTimeout(+opt('max', 240000))]);
  if (shot) { await pg.screenshot({ path: shot }); console.log('saved', shot); }
  console.log(`[harness] ua ${mobile ? 'iPhone 13 emulation' : 'desktop'}${throttle ? ', CPU throttle ×' + throttle : ''}; console errors/warnings ${errors}; mirror served ${served} tiles, ${(servedBytes / 1e6).toFixed(2)} MB`);
  await b.close(); srv.close();
});
