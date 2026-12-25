// Release-gate harness for Tokyo Walk.
//  - static server for the repo with a request log (path + query of every local request)
//  - headless Chromium (software GL) as desktop 1280x720 or as an iPhone 13 (touch, mobile UA)
//  - every cross-origin GET is answered from an on-disk cache of the REAL responses (raw bytes as they came over the
//    wire, real status and headers); a miss is fetched once, politely, through the session proxy. Nothing is faked:
//    no CORS header is added, Range requests are cached per range. Wire bytes are counted per host for every run.
//  - failure injection: H.fail(regexp, mode) aborts / answers 5xx for matching URLs (local or remote)
//  - console / page error collection, WebGL context accounting, CDP touch + heap helpers
const http = require('http'), https = require('https'), fs = require('fs'), path = require('path'), crypto = require('crypto'), zlib = require('zlib');
const { chromium, devices } = require('playwright');
const ROOT = process.env.ROOT || '/home/user/tokyocity';
const GATE = '/tmp/claude-0/s/543019230490/scratchpad/gate';
const CACHE = path.join(GATE, 'cache');
const UA = 'Mozilla/5.0 (compatible; static-site-test)';
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8', '.wasm': 'application/wasm' };

function serve(root, reqLog) {
  return new Promise((res) => {
    const srv = http.createServer((q, s) => {
      const [p0, query] = q.url.split('?');
      let p = decodeURIComponent(p0);
      if (p.endsWith('/')) p += 'index.html';
      reqLog.push({ path: p, query: query || '' });
      const f = path.join(root, p);
      if (!f.startsWith(root)) { s.writeHead(403); s.end(); return; }
      fs.readFile(f, (e, d) => {
        if (e) { s.writeHead(404); s.end('nf'); return; }
        // like a plain static host: validators, no explicit cache policy
        s.writeHead(200, { 'content-type': MIME[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-cache' });
        s.end(d);
      });
    }).listen(0, '127.0.0.1', () => res(srv));
  });
}

// ---- raw fetch through the session proxy (NODE_USE_ENV_PROXY=1): body exactly as transferred, real headers
let inflight = 0; const waiters = [];
const MAXC = +(process.env.GATE_CONC || 4);
function slot() { if (inflight < MAXC) { inflight++; return Promise.resolve(); } return new Promise((r) => waiters.push(r)); }
function release() { const w = waiters.shift(); if (w) w(); else inflight--; }
function rawGet(url, headers, timeout = 60000) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { headers, timeout }, (r) => {
      const ch = []; let n = 0;
      r.on('data', (d) => { ch.push(d); n += d.length; });
      r.on('end', () => resolve({ status: r.statusCode, headers: r.headers, raw: Buffer.concat(ch, n) }));
      r.on('error', reject);
    });
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.on('error', reject);
  });
}
function decode(raw, enc) {
  if (!enc || enc === 'identity') return raw;
  if (enc === 'gzip' || enc === 'x-gzip') return zlib.gunzipSync(raw);
  if (enc === 'br') return zlib.brotliDecompressSync(raw);
  if (enc === 'deflate') { try { return zlib.inflateSync(raw); } catch (e) { return zlib.inflateRawSync(raw); } }
  if (enc === 'zstd' && zlib.zstdDecompressSync) return zlib.zstdDecompressSync(raw);
  throw new Error('unknown content-encoding ' + enc);
}
const keyOf = (url, range) => crypto.createHash('sha1').update(url + (range ? '|' + range : '')).digest('hex');
/** One cached exchange: { meta:{url, range, status, headers, wire}, body (decoded) }. */
async function cachedGet(url, reqHeaders, opts = {}) {
  const range = reqHeaders.range || '';
  const key = keyOf(url, range), fb = path.join(CACHE, key + '.raw'), fm = path.join(CACHE, key + '.json');
  if (!opts.nocache && fs.existsSync(fb) && fs.existsSync(fm)) {
    const meta = JSON.parse(fs.readFileSync(fm, 'utf8')), raw = fs.readFileSync(fb);
    return { meta, body: decode(raw, meta.headers['content-encoding']), hit: true };
  }
  await slot();
  try {
    const h = { 'user-agent': UA, 'accept': reqHeaders.accept || '*/*', 'accept-encoding': 'gzip, deflate, br' };
    if (range) h.range = range;
    if (reqHeaders.origin) h.origin = 'http://localhost';       // generic origin: asks the host for its CORS answer
    let r, err;
    for (let i = 0; i < 3; i++) {
      try { r = await rawGet(url, h); err = null; if (r.status < 500 && r.status !== 429) break; } catch (e) { err = e; }
      await new Promise((s) => setTimeout(s, 1500 * (i + 1)));
    }
    if (err) throw err;
    const meta = { url, range, status: r.status, headers: r.headers, wire: r.raw.length, at: new Date().toISOString() };
    if (r.status === 200 || r.status === 206) { fs.writeFileSync(fb, r.raw); fs.writeFileSync(fm, JSON.stringify(meta)); }
    return { meta, body: decode(r.raw, r.headers['content-encoding']), hit: false };
  } finally { release(); }
}

// ---- one shared downlink (processor sharing), used when opts.kbps is set: a body arrives when its share of the link has carried it
function makeLink(kbps, rtt) {
  let rate = kbps * 1000 / 8 / 1000;           // bytes per ms
  const act = new Set(), by = {}; let last = Date.now(), timer = null;
  const run = () => { const t = Date.now(), n = act.size; if (n) { const q = (t - last) * rate / n; for (const a of act) { a.left -= q; const b = by[a.h] || (by[a.h] = [0, 0]); b[0] += q; a.got += q; } } last = t; for (const a of [...act]) if (a.dead && a.dead()) { act.delete(a); by[a.h][1] += a.got; a.res(); } else if (a.left <= 0.5) { act.delete(a); a.res(); }
    clearTimeout(timer); if (act.size) { let m = Infinity; for (const a of act) if (a.left < m) m = a.left; timer = setTimeout(run, Math.max(1, Math.min(200, m * act.size / rate))); } };
  return { total: 0, rate(k) { run(); rate = k * 1000 / 8 / 1000; run(); }, by, carry(bytes, h, dead) { this.total += bytes; return new Promise((res) => { setTimeout(() => { run(); act.add({ left: bytes + 300, res, h: h || '', dead, got: 0 }); run(); }, rtt); }); }, get busy() { return act.size; } };
}
const brSize = new Map();
function localSize(root, p) { if (p.endsWith('/')) p += 'index.html'; const f = path.join(root, decodeURIComponent(p)); let s = brSize.get(f); if (s === undefined) { try { const d = fs.readFileSync(f); s = /\.(js|css|html|json|svg|txt)$/.test(f) ? zlib.brotliCompressSync(d, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }).length : d.length; } catch (e) { s = 200; } brSize.set(f, s); } return s; }

// WebGL contexts created by the page (held weakly)
const GL_INIT = `(() => {
  const list = window.__glList = [];
  const orig = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...rest) {
    const ctx = orig.call(this, type, ...rest);
    if (ctx && /webgl/.test(type) && !list.some((e) => e.ctx.deref() === ctx)) list.push({ ctx: new WeakRef(ctx), canvas: new WeakRef(this), id: this.id || this.className || 'canvas' });
    return ctx;
  };
  const state = (e) => { const c = e.ctx.deref(); return !c ? 'collected' : c.isContextLost() ? 'lost' : 'live'; };
  window.__glLive = () => list.filter((e) => state(e) === 'live').map((e) => e.id);
  window.__glAll = () => list.map((e) => e.id + ':' + state(e));
  // workers started by the page
  const NW = window.Worker; const ws = window.__workers = [];
  window.Worker = function (url, opts) { const w = new NW(url, opts); const rec = { url: String(url).replace(/^.*\\//, '').slice(0, 60), alive: true }; ws.push(rec); const t = w.terminate.bind(w); w.terminate = () => { rec.alive = false; t(); }; return w; };
  window.Worker.prototype = NW.prototype;
})();`;

const STAT = `(() => { const G = window.__tw; if (!G || !G.world || !G.renderer) return null; const i = G.renderer.info, w = G.world, p = G.plateau;
  let b = 0, rd = 0, hid = 0; for (const c of w.cells.values()) { b += c.buildings.length; rd += c.roads.length; for (const x of c.buildings) if (x.hidden) hid++; }
  const o = { calls: i.render.calls, tris: i.render.triangles, geos: i.memory.geometries, tex: i.memory.textures, cells: w.cells.size, bld: b, hid, roads: rd, loading: w.status.loading, failed: !!w.status.failed,
    pos: [+G.player.pos.x.toFixed(1), +G.player.pos.z.toFixed(1)], ward: (document.querySelector('#place-ward') || {}).textContent, town: (document.querySelector('#place-town') || {}).textContent,
    paused: !!G.paused, noRender: !!G.noRender, heapMB: performance.memory ? +(performance.memory.usedJSHeapSize / 1048576).toFixed(0) : null, q: G.config.quality, R: G.config.q.viewRadius, time: +G.time.toFixed(1) };
  if (p && p.stats) { const s = p.stats; let nt = 0, ns = 0, far = 0; for (const t of p.tiles.values()) { if (t.state !== 3) continue; if (t.textured) nt++; else ns++; if (t.d > far) far = t.d; }
    o.pl = { on: !!p.enabled, lite: !!p.lite, r: p.q && p.q.radius, status: p.status, shown: p._shown ? p._shown.length : undefined, nTex: nt, nShape: ns, far: Math.round(far), tris: s.tris, texMB: +s.texMB.toFixed(1), dc: s.drawCalls, loaded: s.loaded, rebuilt: s.rebuilt, hidden: s.hidden, failed: s.failed, netMB: +(s.netBytes / 1048576).toFixed(1) }; }
  return o; })()`;

async function start(opts = {}) {
  const link = opts.kbps ? makeLink(opts.kbps, opts.rtt || 120) : null;
  fs.mkdirSync(CACHE, { recursive: true });
  const reqLog = [];
  const srv = await serve(opts.root || ROOT, reqLog);
  const port = srv.address().port;
  const browser = await chromium.launch({
    proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: '127.0.0.1,localhost' } : undefined,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--js-flags=--expose-gc', '--enable-precise-memory-info'],
  });
  let cfg;
  if (opts.mobile) {
    cfg = { ...devices['iPhone 13'], deviceScaleFactor: opts.dpr || 1 };
    if (opts.viewport) cfg.viewport = opts.viewport;
  } else cfg = { viewport: opts.viewport || { width: 1280, height: 720 }, deviceScaleFactor: 1 };
  if (opts.storageState) cfg.storageState = opts.storageState;
  const ctx = await browser.newContext(cfg);
  if (!opts.noGl) await ctx.addInitScript(GL_INIT);
  await ctx.addInitScript({ path: path.join(__dirname, 'init.js') });
  if (opts.init) await ctx.addInitScript(opts.init);
  const log = { errors: [], warns: [], failed: [], info: [] };
  const net = { hit: 0, miss: 0, byHost: {}, live: [] };
  const rules = [];           // {re, mode:'abort'|'500'|'hang'|'slow', n (remaining, Infinity = always), hits}
  const hung = [];            // requests held back by a 'hang' rule: released by clearFails (answered late, or aborted)
  const count = (url, wire, body) => { const h = new URL(url).host; const e = net.byHost[h] || (net.byHost[h] = { n: 0, wire: 0, body: 0 }); e.n++; e.wire += wire; e.body += body; };
  await ctx.route(() => true, async (route) => {
    const rq = route.request(), url = rq.url();
    for (const r of rules) {
      if (!r.re.test(url) || r.n <= 0) continue;
      r.n--; r.hits++;
      if (r.mode === 'abort') return route.abort('failed');
      if (r.mode === 'offline') return route.abort('internetdisconnected');
      if (r.mode === '500') return route.fulfill({ status: 500, headers: { 'access-control-allow-origin': '*' }, body: 'error' });
      if (r.mode === '404') return route.fulfill({ status: 404, headers: { 'access-control-allow-origin': '*' }, body: 'nf' });
      if (r.mode === 'hang') {                // not answered until clearFails()
        const how = await new Promise((res) => hung.push(res));
        if (how === 'abort') return route.abort('timedout').catch(() => {});
        break;
      }
    }
    if (/^http:\/\/(127\.0\.0\.1|localhost)[:/]/.test(url)) { const sz = localSize(opts.root || ROOT, new URL(url).pathname); count(url, sz, sz); if (link) await link.carry(sz); return route.continue().catch(() => {}); }
    if (rq.method() !== 'GET' || opts.live) { net.live.push(rq.method() + ' ' + url.slice(0, 120)); return route.continue(); }
    try {
      const { meta, body, hit } = await cachedGet(url, rq.headers(), { nocache: opts.nocache });
      if (hit) net.hit++; else net.miss++;
      count(url, meta.wire, body.length); if (net.log) net.log.push([Date.now(), new URL(url).host, meta.wire, url]); if (link) { await link.carry(meta.wire, new URL(url).host, () => rq.failure && rq.failure()); if (rq.failure && rq.failure()) return; }
      const h = {};
      for (const [k, v] of Object.entries(meta.headers)) if (!/^(transfer-encoding|connection|set-cookie|alt-svc|nel|report-to)$/i.test(k)) h[k] = Array.isArray(v) ? v.join(', ') : v;
      // The body handed to the page is the decoded one (a fulfilled body is not decoded by the browser), while the
      // real Content-Encoding / Content-Length headers are kept: a script sees exactly what it sees from the real
      // server (decoded data, the compressed length in Content-Length where the host exposes it).
      if (meta.headers['content-encoding'] && !meta.headers['content-length']) delete h['content-encoding'];
      return route.fulfill({ status: meta.status, headers: h, body });
    } catch (e) { log.info.push('proxy fetch failed ' + url.slice(0, 100) + ' ' + e.message); return route.abort('failed').catch(() => {}); }
  });
  const page = await ctx.newPage();
  page.on('console', (m) => {
    const t = m.type(), s = m.text();
    if (t === 'error') log.errors.push(s.slice(0, 500));
    else if (t === 'warning' && !/GL Driver Message|ReadPixels|GPU stall/.test(s)) log.warns.push(s.slice(0, 300));
    if (opts.verbose) console.log('[console.' + t + ']', s.slice(0, 300));
  });
  page.on('pageerror', (e) => { log.errors.push('PAGEERROR ' + e.message + ' | ' + (e.stack || '').split('\n').slice(0, 4).join(' | ')); });
  page.on('requestfailed', (r) => { log.failed.push(r.url().slice(0, 140) + ' ' + (r.failure() && r.failure().errorText)); });
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Performance.enable');
  const base = 'http://127.0.0.1:' + port + '/index.html';
  const H = { link,
    srv, browser, ctx, page, cdp, log, net, reqLog, base, port, rules, STAT,
    /** inject a failure for URLs matching re. mode: abort | offline | 500 | 404 | hang. n = how many requests (default all). Returns the rule (set .n = 0 to lift). */
    fail(re, mode = 'abort', n = Infinity) { const r = { re, mode, n, hits: 0 }; rules.push(r); return r; },
    /** lift all failure rules; requests held by a 'hang' rule are answered now ('answer', the default) or die ('abort') */
    clearFails(how = 'answer') { rules.length = 0; for (const res of hung.splice(0)) res(how); },
    async goto(query) { await page.goto(base + (query ? '?' + query : '')); },
    /** load the game and wait until the player can walk */
    async boot(query = 'autostart=1&nosave=1&q=mid', timeout = 180000) {
      await page.goto(base + (query ? '?' + query : ''));
      await page.waitForFunction(() => window.__tw && window.__tw.ui && window.__tw.ui.started && !window.__tw.paused, null, { timeout });
      await page.waitForTimeout(500);
    },
    stat: () => page.evaluate(STAT),
    /** wait until the world and the real buildings have stopped changing for `quiet` seconds. Returns seconds waited or null on timeout. */
    async settle(maxMs = 240000, quiet = 6) {
      const t0 = Date.now(); let last = '', stable = 0;
      while (Date.now() - t0 < maxMs) {
        await page.waitForTimeout(1000);
        let st = null; try { st = await page.evaluate(STAT); } catch (e) { st = null; }
        if (!st) continue;
        const key = [st.cells, st.loading, st.pl ? [st.pl.loaded, st.pl.rebuilt, st.pl.texMB, st.pl.tris, JSON.stringify(st.pl.status)].join('/') : ''].join('|');
        if (key === last && st.loading === 0 && st.cells > 0 && (!st.pl || !st.pl.status || !st.pl.status.loading)) { if (++stable >= quiet) return Math.round((Date.now() - t0) / 1000) - quiet; } else { stable = 0; last = key; }
      }
      return null;
    },
    // ---- touch through CDP (real, trusted touch events)
    async touch(type, pts) { await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: Math.round(p[0]), y: Math.round(p[1]), id: p[2] != null ? p[2] : i })) }); },
    async tap(x, y) { await H.touch('touchStart', [[x, y]]); await page.waitForTimeout(50); await H.touch('touchEnd', []); await page.waitForTimeout(80); },
    async tapEl(sel) { const b = await page.locator(sel).boundingBox(); if (!b) throw new Error('no box for ' + sel); await H.tap(b.x + b.width / 2, b.y + b.height / 2); },
    async drag(x0, y0, x1, y1, steps = 8, ms = 16, hold = 0) {
      await H.touch('touchStart', [[x0, y0]]);
      for (let i = 1; i <= steps; i++) { await H.touch('touchMove', [[x0 + (x1 - x0) * i / steps, y0 + (y1 - y0) * i / steps]]); await page.waitForTimeout(ms); }
      if (hold) await page.waitForTimeout(hold);
      await H.touch('touchEnd', []);
    },
    async pinch(cx, cy, d0, d1, steps = 10, ms = 16) {
      await H.touch('touchStart', [[cx - d0 / 2, cy, 0]]);
      await H.touch('touchStart', [[cx - d0 / 2, cy, 0], [cx + d0 / 2, cy, 1]]);
      for (let i = 1; i <= steps; i++) { const d = d0 + (d1 - d0) * i / steps; await H.touch('touchMove', [[cx - d / 2, cy, 0], [cx + d / 2, cy, 1]]); await page.waitForTimeout(ms); }
      await H.touch('touchEnd', [[cx - d1 / 2, cy, 0]]);
      await H.touch('touchEnd', []);
    },
    async gc() { await cdp.send('HeapProfiler.collectGarbage'); await page.waitForTimeout(60); },
    async heap() { await H.gc(); await H.gc(); const m = await cdp.send('Performance.getMetrics'); const o = {}; for (const e of m.metrics) o[e.name] = e.value; return { heapMB: +(o.JSHeapUsedSize / 1048576).toFixed(1), nodes: o.Nodes, listeners: o.JSEventListeners, docs: o.Documents }; },
    netMB() { const o = {}; let tw = 0; for (const [h, e] of Object.entries(net.byHost)) { o[h] = { n: e.n, wireMB: +(e.wire / 1048576).toFixed(2), bodyMB: +(e.body / 1048576).toFixed(2) }; tw += e.wire; } return { hosts: o, totalWireMB: +(tw / 1048576).toFixed(2), hit: net.hit, miss: net.miss }; },
    /** renderer process: resident memory (MB) and CPU seconds of all its threads (page + workers); GPU process CPU seconds */
    async procs() { if (!H._bs) H._bs = await browser.newBrowserCDPSession(); const l = (await H._bs.send('SystemInfo.getProcessInfo')).processInfo, o = { rss: 0, pss: 0, cpu: 0, gpuCpu: 0 };
      for (const p of l) { if (p.type === 'renderer') { try { const st = fs.readFileSync('/proc/' + p.id + '/status', 'utf8'), r = +(/VmRSS:\s+(\d+)/.exec(st) || [0, 0])[1] / 1024; if (r > o.rss) { o.rss = Math.round(r); o.cpu = +p.cpuTime.toFixed(1); o.pid = p.id; } } catch (e) { /* gone */ } } else if (/gpu/i.test(p.type)) o.gpuCpu = +p.cpuTime.toFixed(1); }
      return o; },
    /** heaps of the page's workers: { url: [usedMB, backingMB] } */
    async workerHeaps() {
      if (!H._wk) { H._wk = new Map(); H._wp = new Map(); H._wid = 1; H._ws = await ctx.newCDPSession(page);
        H._ws.on('Target.attachedToTarget', (e) => { if (e.targetInfo.type === 'worker') H._wk.set(e.sessionId, e.targetInfo.url); });
        H._ws.on('Target.detachedFromTarget', (e) => H._wk.delete(e.sessionId));
        H._ws.on('Target.receivedMessageFromTarget', (e) => { const m = JSON.parse(e.message), f = H._wp.get(m.id); if (f) { H._wp.delete(m.id); f(m.result || m.error); } });
        await H._ws.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: false }); await page.waitForTimeout(500); }
      const ask = (sid, method) => new Promise((res) => { const id = H._wid++; H._wp.set(id, res); H._ws.send('Target.sendMessageToTarget', { sessionId: sid, message: JSON.stringify({ id, method, params: {} }) }).catch(() => res(null)); setTimeout(() => { if (H._wp.delete(id)) res(null); }, 8000); });
      const out = {};
      for (const [sid, url] of H._wk) { await ask(sid, 'HeapProfiler.collectGarbage'); const h = await ask(sid, 'Runtime.getHeapUsage'); const k = url.replace(/^.*\//, '').replace(/\?.*/, ''); out[k] = h && h.usedSize ? [+(h.usedSize / 1048576).toFixed(1), h.backingStorageSize !== undefined ? +(h.backingStorageSize / 1048576).toFixed(1) : null] : h; }
      return out; },
    netReset() { for (const k of Object.keys(net.byHost)) delete net.byHost[k]; net.hit = net.miss = 0; },
    /** errors that are not caused by an injected failure */
    errs() { return log.errors.slice(); },
    async shot(file) { await page.screenshot({ path: file }); return file; },
    async close() { try { await browser.close(); } catch (e) { /* gone */ } srv.close(); },
  };
  return H;
}
// small result helpers
function checker(name) {
  const rows = []; let pass = 0, fail = 0;
  const ok = (cond, label, detail) => { if (cond) pass++; else fail++; const line = (cond ? 'PASS ' : 'FAIL ') + label + (detail !== undefined ? '  ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) : ''); rows.push(line); console.log(line); return !!cond; };
  const note = (label, detail) => { const line = 'NOTE ' + label + (detail !== undefined ? '  ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) : ''); rows.push(line); console.log(line); };
  const done = () => { const s = `== ${name}: ${pass} PASS, ${fail} FAIL`; console.log(s); return { name, pass, fail, rows }; };
  return { ok, note, done, get fail() { return fail; } };
}
module.exports = { makeLink, start, checker, cachedGet, GATE, ROOT, STAT };
