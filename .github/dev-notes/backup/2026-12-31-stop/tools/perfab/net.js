// A slow link that STREAMS (the reviewers' model hands a body over in one piece at the end): local servers for the site, the map, the elevation
// and the building hosts share one rate limit (round robin, small chunks). Answers = the real responses of gate/cache. No proxy, no outside request
// from the browser; a cache miss is fetched once through the session proxy by cachedGet.
//   const N = await startNet({ root, kbps, rtt }); N.base (address of the game), N.rate(kbps), N.by (host → bytes sent, thrown away, requests),
//   N.fail({ host: 'map'|'dem'|'plateau', re, mode: 'stall'|'hang'|'500'|'reset', n }), N.lift(), N.close()
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), zlib = require('zlib');
const { cachedGet, GATE } = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
const CACHE = path.join(GATE, 'cache'), keyOf = (u, r) => crypto.createHash('sha1').update(u + (r ? '|' + r : '')).digest('hex');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8', '.wasm': 'application/wasm' };
async function raw(url, range) {
  const k = keyOf(url, range), fb = path.join(CACHE, k + '.raw'), fm = path.join(CACHE, k + '.json');
  if (!fs.existsSync(fb)) { const r = await cachedGet(url, range ? { range } : {}); if (!fs.existsSync(fb)) return { status: r.meta.status, headers: {}, body: Buffer.alloc(0) }; }
  const m = JSON.parse(fs.readFileSync(fm, 'utf8')); return { status: m.status, headers: m.headers, body: fs.readFileSync(fb) };
}
async function startNet(opts) {
  let bpms = (opts.kbps || 100000) / 8, rtt = opts.rtt || 120, last = Date.now(), credit = 0, turn = 0;
  const S = [], by = {}, rules = [], held = new Set(), log = [], T0 = Date.now(), root = path.resolve(opts.root);
  const count = (h) => by[h] || (by[h] = { sent: 0, thrown: 0, req: 0, done: 0 });
  const timer = setInterval(() => {
    const t = Date.now(); credit = Math.min(credit + (t - last) * bpms, bpms * 60); last = t;
    while (credit > 0 && S.length) {
      turn = turn % S.length; const s = S[turn], n = Math.min(1400, s.buf.length - s.off);
      if (s.gone) { S.splice(turn, 1); continue; }
      s.res.write(s.buf.subarray(s.off, s.off + n)); s.off += n; credit -= n + 40; count(s.host).sent += n;
      if (s.stallAt && s.off >= s.stallAt) { S.splice(turn, 1); s.stalled = true; continue; }
      if (s.off >= s.buf.length) { S.splice(turn, 1); s.fin = true; count(s.host).done++; s.res.end(); } else turn++;
    }
    if (!S.length) credit = Math.min(credit, 0);
  }, 10);
  const send = (host, url, res, status, headers, body, stallAt) => { const s = { host, url, res, buf: body, off: 0, stallAt, t: Date.now() }; res.on('close', () => { s.gone = true; if (!s.fin) { count(host).thrown += s.off; log.push([((Date.now() - T0) / 1000).toFixed(1), host, 'ABORTED after ' + s.off + ' of ' + body.length, url.slice(-60)]); } }); res.writeHead(status, headers); if (!body.length) { s.fin = true; res.end(); return; } S.push(s); };
  const remote = (host, map) => http.createServer(async (q, r) => {
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-expose-headers': '*' };
    if (q.method === 'OPTIONS') { r.writeHead(204, cors); r.end(); return; }
    const url = map(q); count(host).req++; log.push([((Date.now() - T0) / 1000).toFixed(1), host, 'request', url.slice(-60), q.headers.range || '']);
    await new Promise((z) => setTimeout(z, rtt));
    let stallAt = 0;
    for (const f of rules) if (f.n > 0 && f.host === host && (!f.re || f.re.test(url))) { f.n--; f.hits = (f.hits || 0) + 1;
      if (f.mode === '500') { r.writeHead(500, cors); r.end('error'); return; } if (f.mode === 'reset') { r.destroy(); return; }
      if (f.mode === 'hang') { held.add(r); r.on('close', () => held.delete(r)); return; } if (f.mode === 'stall') stallAt = f.at || 20000; break; }
    let a; try { a = await raw(url, q.headers.range); } catch (e) { r.destroy(); return; }
    const h = Object.assign({}, cors, { 'content-type': a.headers['content-type'] || 'application/octet-stream' }); let body = a.body;
    if (a.headers['content-encoding']) h['content-encoding'] = a.headers['content-encoding']; if (a.headers['content-range']) h['content-range'] = a.headers['content-range'];
    if (host === 'map' && /planet$/.test(url)) { const enc = a.headers['content-encoding']; body = Buffer.from((enc === 'br' ? zlib.brotliDecompressSync(body) : enc === 'gzip' ? zlib.gunzipSync(body) : body).toString('utf8').split('https://tiles.openfreemap.org').join(P.map)); delete h['content-encoding']; }
    h['content-length'] = body.length; if (r.destroyed) return; send(host, url, r, a.status, h, body, stallAt && Math.min(stallAt, body.length - 1));
  });
  const P = {}, servers = [], listen = (s) => new Promise((z) => s.listen(0, '127.0.0.1', () => { servers.push(s); z(s.address().port); }));
  P.map = 'http://map.localhost:' + await listen(remote('map', (q) => 'https://tiles.openfreemap.org' + q.url));
  P.dem = 'http://{layer}.localhost:' + await listen(remote('dem', (q) => 'https://cyberjapandata.gsi.go.jp/xyz/' + q.headers.host.split('.')[0] + q.url));
  P.pl = 'http://plateau.localhost:' + await listen(remote('plateau', (q) => 'https://assets.cms.plateau.reearth.io' + q.url));
  const gz = new Map();
  const kindOf = (p) => 'site:' + (/\.m?js$/.test(p) ? 'script' : /data\/struct\//.test(p) ? 'struct' : /\/data\//.test(p) ? 'data' : /\.wasm$/.test(p) ? 'wasm' : 'other');
  const site = require('http2').createSecureServer({ allowHTTP1: true, key: fs.readFileSync(__dirname + '/k.pem'), cert: fs.readFileSync(__dirname + '/c.pem') }, async (q, s) => {
    await new Promise((z) => setTimeout(z, rtt)); if (s.destroyed) return;
    let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(root, p);
    if (!f.startsWith(root) || !fs.existsSync(f)) { s.writeHead(404); s.end('nf'); return; }
    let e = gz.get(f);
    if (!e) { let d = fs.readFileSync(f); const sub = (a, b) => { const t = d.toString('utf8'); if (!t.includes(a)) throw new Error('no ' + a + ' in ' + f); d = Buffer.from(t.split(a).join(b)); };
      // SLOWCELL=4: the workers that are new take 4 times as long, too (the browser's CPU throttling only slows the page itself down)
      const K = +(process.env.SLOWCELL || 1);
      if (K > 1 && p === '/js/cellworker.js') sub('more = builder.run(SLICE);', `const t9 = performance.now(); more = builder.run(SLICE); const e9 = performance.now() + (performance.now() - t9) * ${K - 1}; while (performance.now() < e9);`);
      if (K > 1 && p === '/js/helperworker.js') d = Buffer.concat([d, Buffer.from(`\n{ const h9 = self.onmessage; self.onmessage = (e) => { const t9 = performance.now(); h9(e); const e9 = performance.now() + (performance.now() - t9) * ${K - 1}; while (performance.now() < e9); }; }\n`)]);
      if (p === '/js/tileworker.js' && d.includes('var g = r[1] ? known.give')) sub('var g = r[1] ? known.give', "if (known && self.TWStruct.fileOf(m.tx, m.ty)) void ('STRUCT ' + (r[1] ? 'yes ' : 'NO ') + m.tx + '_' + m.ty); var g = r[1] ? known.give");
      if (p === '/js/config.js') sub('https://tiles.openfreemap.org/planet', P.map + '/planet');
      if (p === '/data/dem.json') sub('https://cyberjapandata.gsi.go.jp/xyz/{layer}/', P.dem + '/');
      if (p === '/data/plateau.json') { sub('https://assets.cms.plateau.reearth.io', P.pl); sub('https://api.plateauview.mlit.go.jp', P.pl); }
      const z = /\.(js|css|html|json|svg|txt|wasm)$/.test(f); e = { d: z ? zlib.brotliCompressSync(d, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }) : d, z }; gz.set(f, e); }
    count(kindOf(p)).req++; send(kindOf(p), p, s, 200, Object.assign({ 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': /\.html$/.test(f) ? 'no-cache' : 'max-age=604800', 'content-length': e.d.length }, e.z ? { 'content-encoding': 'br' } : {}), e.d);
  });
  const port = await listen(site);
  return { base: 'https://localhost:' + port + '/index.html', by, log, T0, rate(k) { bpms = k / 8; credit = 0; }, fail(r) { r.n = r.n === undefined ? Infinity : r.n; rules.push(r); return r; }, lift() { rules.length = 0; for (const r of held) r.destroy(); held.clear(); },
    get active() { return S.length; }, mark() { const m = JSON.parse(JSON.stringify(by)); return () => { const o = {}; for (const h of Object.keys(by)) { const a = by[h], b = m[h] || { sent: 0, thrown: 0, req: 0 }; if (a.sent - b.sent > 0 || a.req > b.req) o[h] = [+((a.sent - b.sent) / 1048576).toFixed(2), +((a.thrown - b.thrown) / 1048576).toFixed(2), a.req - b.req]; } return o; }; },
    close() { clearInterval(timer); for (const s of servers) { s.closeAllConnections && s.closeAllConnections(); s.close(); } } };
}
module.exports = { startNet };
