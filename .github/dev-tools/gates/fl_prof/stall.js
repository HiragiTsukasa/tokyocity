// what the workers do when a server sends the headers and part of the body and then nothing more (local server, no browser)
const http = require('http'), fs = require('fs'), vm = require('vm');
const ROOT = '/tmp/claude-0/s/543019230490/scratchpad/rp/' + (process.argv[2] || 'cur'), SECS = +(process.argv[3] || 70);
const srv = http.createServer((q, r) => {
  if (q.url === '/tj.json') { r.setHeader('content-type', 'application/json'); r.end(JSON.stringify({ tiles: ['http://127.0.0.1:' + srv.address().port + '/t/{z}/{x}/{y}.pbf'] })); return; }
  console.log(((Date.now() - T0) / 1000).toFixed(1) + ' s request', q.url); r.setHeader('content-type', 'application/octet-stream'); r.setHeader('content-length', '400000'); r.write(Buffer.alloc(100000));   // … and nothing more
});
let T0 = Date.now();
srv.listen(0, '127.0.0.1', () => {
  const port = srv.address().port, load = (file, extra) => {
    const src = fs.readFileSync(ROOT + '/js/' + file, 'utf8'), self = Object.assign({ postMessage: (m) => console.log(((Date.now() - T0) / 1000).toFixed(1) + ' s ANSWER of ' + file, JSON.stringify({ type: m.type, ok: m.ok, error: m.error, timeout: m.timeout })) }, extra);
    const ctx = { self, fetch, AbortController, setTimeout, clearTimeout, setInterval, clearInterval, console, performance, Uint8Array, Float32Array, TextDecoder, URL, Promise, importScripts: () => {}, location: { href: 'http://127.0.0.1/' } }; ctx.globalThis = ctx; vm.createContext(ctx); vm.runInContext(src, ctx, { filename: file }); return self;
  };
  T0 = Date.now();
  try { const w = load('tileworker.js', { decodeMVT: () => ({}) }); w.onmessage({ data: { type: 'init', tilejson: 'http://127.0.0.1:' + port + '/tj.json' } }); w.onmessage({ data: { type: 'load', id: 1, tx: 14552, ty: 6451 } }); } catch (e) { console.log('tileworker', e.message); }
  try { const w = load('terrainworker.js', {}); w.onmessage({ data: { type: 'init', url: 'http://127.0.0.1:' + port + '/dem/{layer}/{z}/{x}/{y}.png', timeout: 15000, retries: 2 } }); w.onmessage({ data: { type: 'load', id: 1, z: 15, x: 29104, y: 12903, use: [{ layer: 'dem5a_png', z: 15 }], fallback: [] } }); } catch (e) { console.log('terrainworker', e.message); }
  setTimeout(() => { console.log(SECS + ' s: end of the test'); process.exit(0); }, SECS * 1000);
});
