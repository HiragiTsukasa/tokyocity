const { chromium } = require('playwright'); const zlib = require('zlib'); const http = require('http');
(async () => {
  const srv = http.createServer((q, s) => { s.writeHead(200, { 'content-type': 'text/html' }); s.end('<html></html>'); }).listen(0, '127.0.0.1');
  await new Promise((r) => srv.on('listening', r));
  const b = await chromium.launch(); const ctx = await b.newContext(); const pg = await ctx.newPage();
  const plain = Buffer.from('A'.repeat(100000)); const gz = zlib.gzipSync(plain);
  await ctx.route('https://example.test/**', (route) => route.fulfill({ status: 200, headers: { 'content-type': 'application/octet-stream', 'content-encoding': 'gzip', 'content-length': String(gz.length), 'access-control-allow-origin': '*', 'access-control-expose-headers': 'Content-Encoding, Content-Length' }, body: plain }));
  await pg.goto('http://127.0.0.1:' + srv.address().port + '/');
  const r = await pg.evaluate(async () => { const r = await fetch('https://example.test/x'); const d = new Uint8Array(await r.arrayBuffer()); return { len: d.length, first: d[0], enc: r.headers.get('content-encoding'), cl: r.headers.get('content-length') }; });
  console.log(JSON.stringify(r), 'gz length', gz.length);
  await b.close(); srv.close();
})();
