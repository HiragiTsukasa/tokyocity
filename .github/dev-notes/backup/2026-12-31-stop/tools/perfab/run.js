// one run: node run.js pub|now place low|mid label [--walk 60] [--wthr 1]   → one JSON line appended to out/<label>.ndjson
const { startNet } = require('./net.js'), { STAT } = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), { chromium, devices } = require('playwright'), fs = require('fs'), os = require('os');
const A = process.argv.slice(2), [ver, place, q, label] = A, opt = (k, d) => { const i = A.indexOf('--' + k); return i >= 0 ? A[i + 1] : d; };
const PA = '/tmp/claude-0/s/543019230490/scratchpad/perfab/', CG = '/sys/fs/cgroup/cpu/perfab';
const PL = { tokyo: null, shibuya: [35.6580, 139.7016], shinjuku: [35.6905, 139.6985], akihabara: [35.6984, 139.7731], setagaya: [35.6460, 139.6530], okutama: [35.8090, 139.0960] };
const PATH = { tokyo: [[35.68140, 139.76555], [35.67620, 139.76230]], shibuya: [[35.65950, 139.70050], [35.66150, 139.70110], [35.66480, 139.70290]], shinjuku: [[35.68970, 139.70040], [35.68660, 139.70040]], akihabara: [[35.69850, 139.77300], [35.70130, 139.77160]], setagaya: [[35.64650, 139.65300], [35.64400, 139.65900]], okutama: [[35.80920, 139.09680], [35.80780, 139.10350]] };
const CPU = +opt('cpu', 4), WT = +opt('wthr', 1), SECS = +opt('walk', 60), SPEED = 4.2, QUIET = 5, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const INIT = () => { window.__noDraw = true; let inR = false; const C = WebGL2RenderingContext.prototype; for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) { const o = C[n]; C[n] = function (...a) { if (inR && window.__noDraw) { window.__skipped = (window.__skipped || 0) + 1; return; } return o.apply(this, a); }; }
  let gg; Object.defineProperty(window, '__tw', { configurable: true, get: () => gg, set(v) { gg = v; let rr = v.renderer; Object.defineProperty(v, 'renderer', { configurable: true, enumerable: true, get: () => rr, set(x) { rr = x; const o = x.render; x.render = function (s, c) { inR = s === v.scene; try { return o.call(this, s, c); } finally { inR = false; } }; } }); } });
  const T = window.__ab = { cells: 0, tCells: 0, tPlay: 0, fr: [], on: false };
  const iv = setInterval(() => { const G = window.__tw; if (!G || !G.world || !G.world.cells) return; const n = G.world.cells.size, l = G.world.status.loading; if (n !== T.cells || l > 0) { T.cells = n; T.tCells = performance.now(); } if (!T.t1 && n) T.t1 = performance.now();
    if (!T.tPlay && G.ui && G.ui.started && !G.paused) T.tPlay = performance.now(); if (T.stop) clearInterval(iv); }, 50); };
(async () => {
  const load = os.loadavg()[0], row = { ver, place, q, cpu: CPU, wthr: WT, load: +load.toFixed(2), at: new Date().toISOString().slice(11, 19) };
  const N = await startNet({ root: PA + (opt('root') || ver), kbps: +opt('kbps', 50000), rtt: 40 });
  const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-proxy-server', '--js-flags=--expose-gc', '--ignore-certificate-errors-spki-list=' + fs.readFileSync(__dirname + '/spki.txt', 'utf8').trim()] });
  const ctx = await br.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1 }), errs = [];
  await ctx.addInitScript({ path: __dirname + '/init.js' }); await ctx.addInitScript(INIT); if (opt('draw')) await ctx.addInitScript('window.__noDraw=false');
  const pg = await ctx.newPage(); pg.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message)); pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
  const cdp = await ctx.newCDPSession(pg), bs = await br.newBrowserCDPSession(); await cdp.send('Performance.enable', { timeDomain: 'threadTicks' });
  if (CPU > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
  // renderer threads: worker threads get their own quota (a quarter of a core each); CPU per thread in ms
  const pids = (await bs.send('SystemInfo.getProcessInfo')).processInfo, TH = {}, seen = new Set(); let gpu = pids.find((p) => /gpu/i.test(p.type)); 
  const cpuOf = (p) => { try { return +fs.readFileSync(p + '/schedstat', 'utf8').split(' ')[0] / 1e6; } catch (e) { return null; } };
  const scan = () => { for (const p of pids.filter((x) => x.type === 'renderer')) { let l; try { l = fs.readdirSync('/proc/' + p.id + '/task'); } catch (e) { continue; } for (const t of l) { const d = '/proc/' + p.id + '/task/' + t; if (!seen.has(t)) { let c = ''; try { c = fs.readFileSync(d + '/comm', 'utf8').trim(); } catch (e) { continue; } if (/^chrom|headless/i.test(c) && t !== String(p.id)) continue; seen.add(t); if (/Dedicated/.test(c)) { TH[t] = { c, ms: 0, d };
      if (WT) { const g = CG + '/' + t; try { fs.mkdirSync(g, { recursive: true }); fs.writeFileSync(g + '/cpu.cfs_period_us', '10000'); fs.writeFileSync(g + '/cpu.cfs_quota_us', String(Math.round(10000 / CPU))); fs.writeFileSync(g + '/tasks', t); TH[t].g = g; } catch (e) { row.cgErr = e.message; } } } else if (t === String(p.id)) TH[t] = { c: 'main', ms: 0, d }; }
      if (TH[t]) { const v = cpuOf(d); if (v !== null) TH[t].ms = v; } } } };
  const poll = setInterval(scan, 25);
  const M = async () => { const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value])); return { task: Math.round(m.TaskDuration * 1000), script: Math.round(m.ScriptDuration * 1000) }; };
  const wcpu = () => { scan(); const o = {}; for (const t in TH) if (TH[t].c !== 'main') o[t] = Math.round(TH[t].ms); return o; };
  const lt = () => pg.evaluate(() => { const l = window.__rp.lt.splice(0).map((e) => e[1]); return { n: l.length, sum: l.reduce((a, b) => a + b, 0), max: Math.max(0, ...l), top: l.sort((a, b) => b - a).slice(0, 5) }; });
  const quiet = async (maxS, needPl) => { let last = '', since = Date.now(); const t0 = Date.now(); while (Date.now() - t0 < maxS * 1000) { await sleep(500); const s = await pg.evaluate(STAT).catch(() => null); if (!s) continue; const key = [s.cells, s.loading, s.pl && [s.pl.loaded, s.pl.rebuilt, s.pl.texMB, s.pl.tris, JSON.stringify(s.pl.status)]].join('|');
      if (key !== last || s.loading || !s.cells || (s.pl && s.pl.status && s.pl.status.loading)) { last = key; since = Date.now(); } else if (Date.now() - since >= QUIET * 1000) return since; } return null; };
  const wk = new Map(), ans = new Map(); let wid = 1, ws; const nm = (u) => u.replace(/^.*\//, '').replace(/\?.*/, '');
  const ask = (sid, method, params = {}) => new Promise((res) => { const id = wid++; ans.set(id, res); ws.send('Target.sendMessageToTarget', { sessionId: sid, message: JSON.stringify({ id, method, params }) }).catch(() => res(null)); setTimeout(() => { if (ans.delete(id)) res(null); }, 20000); });
  const MB = (x) => +(x / 1048576).toFixed(1);
  const mem = async () => { for (let i = 0; i < 3; i++) await cdp.send('HeapProfiler.collectGarbage'); await sleep(300); const h = await cdp.send('Runtime.getHeapUsage'), o = { page: MB(h.usedSize), pageBuf: MB(h.backingStorageSize || 0), w: {}, wsum: 0 };
    for (const [sid, u] of wk) { await ask(sid, 'HeapProfiler.collectGarbage'); await ask(sid, 'HeapProfiler.collectGarbage'); const r = await ask(sid, 'Runtime.getHeapUsage'); if (r && r.usedSize) { const v = [MB(r.usedSize), MB(r.backingStorageSize || 0)]; o.w[nm(u)] = v; o.wsum += v[0] + v[1]; } else o.w[nm(u)] = null; }
    Object.assign(o, await pg.evaluate(() => { const g = window.__rp.gpu, i = window.__tw.renderer.info, t = window.__tw.terrain, d = t && t.stats ? t.stats() : null; return { geomMB: g.buf / 1048576, gpuTexMB: g.tex / 1048576, geos: i.memory.geometries, texs: i.memory.textures, demMB: d ? d.memoryBytes / 1048576 : null }; }));
    o.js = +(o.page + o.pageBuf + o.wsum).toFixed(1); o.total = +(o.js + o.geomMB).toFixed(1); try { const r = pids.map((p) => { const m = /VmRSS:\s+(\d+)/.exec(fs.readFileSync('/proc/' + p.id + '/status', 'utf8')); return [p.type, m ? +m[1] / 1024 : 0]; }); o.rss = Math.round(Math.max(...r.filter((x) => x[0] === 'renderer').map((x) => x[1]))); } catch (e) { /* */ } return o; };
  try {
    const L = PL[place]; const m0 = await M(); pg.goto(N.base + '?autostart=1&nosave=1&q=' + q + (L ? `&lat=${L[0]}&lon=${L[1]}` : '') + (opt('extra') || ''), { timeout: 200000 }).catch((e) => errs.push('goto ' + e.message));
    const T0 = Date.now(); let play = null;
    while (Date.now() - T0 < 150000) { await sleep(100); play = await pg.evaluate(() => window.__ab && window.__ab.tPlay ? { t: window.__ab.tPlay, first: window.__ab.t1, off: performance.timeOrigin } : null).catch(() => null); if (play) break; }
    if (!play) throw new Error('never walkable');
    const m1 = await M(), w1 = wcpu(); row.play = Math.round(play.t); row.first = Math.round(play.first); row.mainPlay = m1.task - m0.task; row.scriptPlay = m1.script - m0.script; row.ltPlay = await lt();
    const s = await quiet(170); row.settle = s ? Math.round(s - play.off) : null; const m2 = await M(), w2 = wcpu(); row.mainSettle = m2.task - m0.task; row.ltSettle = await lt();
    Object.assign(row, await pg.evaluate(() => ({ cellsT: Math.round(window.__ab.tCells), cells: window.__ab.cells, lite: window.__tw.plateau.lite, quality: window.__tw.config.quality })));
    row.net = JSON.parse(JSON.stringify(N.by));
    // which thread is which worker
    ws = await ctx.newCDPSession(pg); ws.on('Target.attachedToTarget', (e) => { if (e.targetInfo.type === 'worker') wk.set(e.sessionId, e.targetInfo.url); }); ws.on('Target.receivedMessageFromTarget', (e) => { const m = JSON.parse(e.message), f = ans.get(m.id); if (f) { ans.delete(m.id); f(m.result || m.error); } });
    await ws.send('Target.setAutoAttach', { autoAttach: true, waitForDebuggerOnStart: false, flatten: false }); await sleep(500);
    row.wcpu = {}; for (const [sid, u] of wk) { const a = wcpu(); await ask(sid, 'Runtime.evaluate', { expression: 'const __t=performance.now();while(performance.now()-__t<250);1' }); const b = wcpu(); const t = Object.keys(b).sort((x, y) => (b[y] - (a[y] || 0)) - (b[x] - (a[x] || 0)))[0]; row.wcpu[nm(u)] = [w1[t] || 0, w2[t] || 0]; }
    row.wAll = [Object.values(w1).reduce((a, b) => a + b, 0), Object.values(w2).reduce((a, b) => a + b, 0)];
    row.wst = await pg.evaluate(() => { const s = window.__tw.world.stats; return { built: s.cellsBuilt, ms: Math.round(s.buildMsTotal), max: Math.round(s.buildMsMax) }; });
    row.mem = await mem();
    if (opt('start')) throw new Error('STARTONLY');
    // the route
    await pg.evaluate(async ([P, len, vq]) => { const g = await import('./js/geo.js?' + vq); const p = P.map((a) => { const w = g.lonLatToWorld(a[1], a[0]); return { x: w.x, z: w.z }; }), out = [p[0]]; let left = len; for (let i = 1; i < p.length && left > 0; i++) { const a = out[out.length - 1], b = p[i], l = Math.hypot(b.x - a.x, b.z - a.z), f = l >= left || i === p.length - 1 ? left / l : 1; out.push({ x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f }); left -= l * f; }
      const G = window.__tw; window.__pts = out; const h = Math.atan2(out[1].x - out[0].x, -(out[1].z - out[0].z)); G.player.teleport(out[0].x, out[0].z, h); G.followCam.yaw = h; G.followCam.snap(); window.__h = h; }, [PATH[place], SECS * SPEED, await pg.evaluate(() => { const m = document.documentElement.innerHTML.match(/\?(v=\d+)/); return m ? m[1] : 'v=8'; })]);
    await quiet(60);
    row.view = { tris: [], calls: [] }; for (let k = 0; k < 4; k++) { await pg.evaluate((k) => { const f = window.__tw.followCam; f.yaw = window.__h + k * Math.PI / 2; f.snap(); }, k); await sleep(700); await pg.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); const i = await pg.evaluate(() => { const r = window.__tw.renderer.info.render; return [r.triangles, r.calls]; }); row.view.tris.push(i[0]); row.view.calls.push(i[1]); }
    await pg.evaluate(() => { const G = window.__tw, f = G.followCam; f.yaw = window.__h; f.snap(); const W = window.__mod = {}; const w = (o, k, n) => { if (!o || typeof o[k] !== 'function') return; const g = o[k], m = W[n] = { n: 0, sum: 0, max: 0 }; o[k] = function (...a) { const t = performance.now(); try { return g.apply(this, a); } finally { const d = performance.now() - t; m.n++; m.sum += d; if (d > m.max) m.max = d; } }; };
      for (const n of ['world', 'plateau', 'structures', 'props', 'traffic', 'sky', 'skyline', 'ui', 'player', 'followCam']) w(G[n], 'update', n); w(G.renderer, 'render', 'render'); });
    const walk = async (key, secs, noDraw, prof) => { await pg.evaluate((n) => { window.__noDraw = n; const p = window.__pts[0], G = window.__tw; G.player.teleport(p.x, p.z, window.__h); G.followCam.yaw = window.__h; G.followCam.snap(); for (const k in window.__mod) { const m = window.__mod[k]; m.n = m.sum = m.max = 0; } }, noDraw);
      await quiet(40); await sleep(500); await lt(); const a = await M(), wa = wcpu();
      if (prof) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', { interval: 1000 }); await cdp.send('Profiler.start'); }
      await pg.evaluate(([speed, secs]) => { const G = window.__tw, P = window.__pts, T = window.__ab, ac = [0]; for (let i = 1; i < P.length; i++) ac.push(ac[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].z - P[i - 1].z)); const L = ac[ac.length - 1], t0 = performance.now(); T.fr = []; T.tri = []; T.notReady = 0; T.done = false; G.input._keys.add('KeyW'); G.input._keys.add('ShiftLeft');
        const f = (ts) => { T.fr.push(ts); const i0 = G.renderer.info.render; T.tri.push(i0.triangles); const d = Math.min(L, (performance.now() - t0) / 1000 * speed); let i = 1; while (i < P.length - 1 && ac[i] < d) i++; const k = Math.min(1, (d - ac[i - 1]) / (ac[i] - ac[i - 1])), p = G.player.pos; p.x = P[i - 1].x + (P[i].x - P[i - 1].x) * k; p.z = P[i - 1].z + (P[i].z - P[i - 1].z) * k; G.followCam.yaw = Math.atan2(P[i].x - P[i - 1].x, -(P[i].z - P[i - 1].z)); if (!G.world.isReadyAt(p.x, p.z)) T.notReady++; if (d >= L || performance.now() - t0 > secs * 1000) { G.input._keys.clear(); T.done = true; T.secs = (performance.now() - t0) / 1000; return; } requestAnimationFrame(f); }; requestAnimationFrame(f); }, [SPEED, secs]);
      await pg.waitForFunction(() => window.__ab.done, null, { timeout: 150000, polling: 500 });
      if (prof) fs.writeFileSync(PA + 'out/' + prof + '.cpuprofile', JSON.stringify((await cdp.send('Profiler.stop')).profile));
      const b = await M(), wb = wcpu(); const wk1 = row[key] = await pg.evaluate(() => { const T = window.__ab, d = []; for (let i = 1; i < T.fr.length; i++) d.push(T.fr[i] - T.fr[i - 1]); d.sort((a, b) => a - b); const p = (f) => +d[Math.min(d.length - 1, Math.floor(d.length * f))].toFixed(1), t = T.tri.slice().sort((a, b) => a - b), mod = {}; for (const k in window.__mod) { const m = window.__mod[k]; mod[k] = [m.n, +(m.sum / Math.max(1, m.n)).toFixed(2), +m.max.toFixed(1)]; } return { secs: T.secs, n: d.length, mean: +(d.reduce((a, b) => a + b, 0) / d.length).toFixed(1), p50: p(0.5), p95: p(0.95), max: p(1), over50: +(d.filter((x) => x > 50).length / d.length).toFixed(3), triMed: t[t.length >> 1], notReady: T.notReady, mod }; });
      wk1.main = b.task - a.task; wk1.script = b.script - a.script; wk1.lt = await lt(); wk1.w = Object.values(wb).reduce((x, y) => x + y, 0) - Object.values(wa).reduce((x, y) => x + y, 0);
    };
    if (SECS > 0) { await walk('walk', SECS, true, opt('prof')); await quiet(60); row.mem2 = await mem(); }
    if (+opt('draws', 20) > 0) await walk('drawn', +opt('draws', 20), false);
    row.errs = errs.length; row.err1 = errs.slice(0, 2);
    if (opt('shot')) await pg.screenshot({ path: PA + 'out/' + opt('shot') + '.png' });
  } catch (e) { row.FAILED = e.message.slice(0, 300); row.err1 = errs.slice(0, 3); }
  clearInterval(poll); row.load1 = +os.loadavg()[0].toFixed(2); row.wall = Math.round(process.uptime());
  fs.appendFileSync(PA + 'out/' + label + '.ndjson', JSON.stringify(row) + '\n');
  await br.close().catch(() => {}); N.close(); await sleep(300); for (const t in TH) if (TH[t].g) try { fs.rmdirSync(TH[t].g); } catch (e) { /* */ }
  process.exit(0);
})();
