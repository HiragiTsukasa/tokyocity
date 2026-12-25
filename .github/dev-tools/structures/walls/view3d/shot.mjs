// pictures of a scene as a walker sees it (Chromium by playwright, three.js of the game). At most one browser at a time.
//   node shot.mjs scene.json name [x y z tx ty tz ...]      -> name_1.png ... beside the scene; without places the ones scene.mjs or stscene.mjs chose
import http from 'http'; import fs from 'fs'; import path from 'path'; import { createRequire } from 'module';
const REPO = process.env.TW_REPO || new URL('../../../../..', import.meta.url).pathname, pw = createRequire((process.env.NODE_PATH || new URL('.', import.meta.url).pathname) + '/')('playwright');
const HERE = path.dirname(new URL(import.meta.url).pathname), SCENE = path.resolve(process.argv[2]), OUT = path.dirname(SCENE), name = process.argv[3], type = { '.js': 'text/javascript', '.json': 'application/json', '.html': 'text/html' };
const srv = http.createServer((q, r) => {
  const u = path.posix.normalize(q.url.split('?')[0]), f = u === '/' ? HERE + '/view.html' : u.startsWith('/lib/') ? REPO + u : u === '/scene' ? SCENE : ''; if (!f || !fs.existsSync(f)) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': type[path.extname(f)] || 'text/plain' }); fs.createReadStream(f).pipe(r);
}).listen(0, '127.0.0.1');
await new Promise((ok) => srv.once('listening', ok)); const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
try {
  const pg = await b.newPage({ viewport: { width: 900, height: 600 } }); pg.on('console', (m) => { if (!/GPU stall/.test(m.text())) console.log('console', m.text().slice(0, 300)); }); pg.on('pageerror', (e) => console.log('ERROR', e.message));
  await pg.goto(`http://127.0.0.1:${srv.address().port}/`); await pg.waitForFunction(() => window.ready, null, { timeout: 20000 }); await pg.evaluate(() => window.load('/scene'));
  const v = process.argv.slice(4).map(Number), own = []; for (let i = 0; i + 5 < v.length; i += 6) own.push({ x: v[i], y: v[i + 1], z: v[i + 2], tx: v[i + 3], ty: v[i + 4], tz: v[i + 5] });
  const L = own.length ? own : await pg.evaluate(() => window.cams); for (let i = 0; i < L.length; i++) { await pg.evaluate((c) => window.view(c), L[i]); await pg.screenshot({ path: `${OUT}/${name}_${i + 1}.png` }); console.log(`${name}_${i + 1}`, JSON.stringify(L[i], (k, e) => (typeof e === 'number' ? +e.toFixed(2) : e))); }
} finally { await b.close(); srv.close(); }
