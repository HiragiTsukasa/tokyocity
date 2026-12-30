// Pictures and measures of the bench:  node shoot.cjs <folder> <plan.cjs …>   (pictures.cjs, measure.cjs)
// plan.cjs exports async (page, save, log): save(name, data URL). Starts a small server for this checkout on this machine; nothing goes outside.
const http = require('http'), fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const root = path.resolve(__dirname, '../../../..'), out = path.resolve(process.argv[2]), TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json' };
(async () => {
  fs.mkdirSync(out, { recursive: true });
  const srv = http.createServer((q, r) => { const f = path.join(root, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f.endsWith('/') ? f + 'index.html' : f, (e, d) => { if (e || !f.startsWith(root)) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': TYPE[path.extname(f.endsWith('/') ? 'index.html' : f)] || 'application/octet-stream' }); r.end(d); } }); }).listen(0, '127.0.0.1');
  await new Promise((g) => srv.on('listening', g));
  const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-proxy-server'] });
  const pg = await br.newPage({ viewport: { width: 900, height: 900 } });
  pg.on('pageerror', (e) => console.log('ERROR', e.message)); pg.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.type(), m.text().slice(0, 3000)); });
  const t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1) + 's', ...a);
  try {
    await pg.goto(`http://127.0.0.1:${srv.address().port}/.github/dev-tools/dense/bench/`);
    await pg.waitForSelector('html[data-ready]', { timeout: 60000, state: 'attached' }); log('ready');
    for (const f of process.argv.slice(3)) await require(path.resolve(f))(pg, (name, url) => fs.writeFileSync(path.join(out, name), Buffer.from(url.split(',')[1], 'base64')), log);
  } catch (e) { console.log('FAILED', e.message.slice(0, 1500)); }
  await br.close(); srv.close();
})();
