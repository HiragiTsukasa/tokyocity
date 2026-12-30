// What the main thread does until he can walk, function by function: a CPU profile of the start, the thread slowed 4 times.
//   PERFAB=<dir with checkouts and tools/> node startprof.js <root,root,…> <place,place> [--cpu 4] [--rounds 1]
// Per place and checkout: time until he can walk (s), busy time, longest task, and the self time (ms, of the slowed thread) of js/camera.js as a whole and of the functions named in WATCH; the ten functions with the most.
const { chromium, devices } = require('playwright'), fs = require('fs'), PA = process.env.PERFAB, TO = PA + 'tools/', { startNet } = require(TO + 'net.js'), { PL, sleep } = require('../perf/lib.js');
const A = process.argv.slice(2), opt = (k, d) => { const i = A.indexOf('--' + k); return i >= 0 ? A[i + 1] : d; }, roots = A[0].split(','), places = A[1].split(',');
const WATCH = /^(_tris|_trisStep|_keepFaces|_faceStep|_faceWork|faceSteps|facesNear|gather|_put|reach|_near|_short|_calm|_limit|_clear|_forget|snap|_roofs|_take|_faces.*|hungNear|_houseTop|_overhang|_preopen|_compileStep|_onTile|_build)$/;
(async () => {
  for (let r = 0; r < +opt('rounds', 1); r++) for (const place of places) for (const root of (r % 2 ? roots.slice().reverse() : roots)) {
    const N = await startNet({ root: PA + root, kbps: 50000, rtt: 40 }), br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-proxy-server', '--ignore-certificate-errors-spki-list=' + fs.readFileSync(TO + 'spki.txt', 'utf8').trim()] });
    const ctx = await br.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1 }), pg = await ctx.newPage(); await ctx.addInitScript({ path: TO + 'init.js' });
    await ctx.addInitScript(() => { const T = window.__sp = { l: [], t: 0 }; new PerformanceObserver((l) => { for (const e of l.getEntries()) T.l.push(Math.round(e.duration)); }).observe({ entryTypes: ['longtask'] }); const iv = setInterval(() => { const G = window.__tw; if (G && G.ui && G.ui.started && !G.paused && !G.noRender) { T.t = performance.now(); clearInterval(iv); } }, 20); });
    const c = await ctx.newCDPSession(pg); await c.send('Emulation.setCPUThrottlingRate', { rate: +opt('cpu', 4) }); await c.send('Profiler.enable'); await c.send('Profiler.setSamplingInterval', { interval: 500 }); await c.send('Profiler.start');
    const L = PL[place]; pg.goto(N.base + `?autostart=1&nosave=1&q=mid&lat=${L[0]}&lon=${L[1]}`).catch(() => {});
    let T = null; for (let i = 0; i < 900 && !(T && T.t); i++) { await sleep(100); T = await pg.evaluate(() => window.__sp && { t: window.__sp.t, l: window.__sp.l }).catch(() => null); }
    const { profile: p } = await c.send('Profiler.stop'), by = new Map(p.nodes.map((n) => [n.id, n])), F = {}; let cam = 0, busy = 0;
    p.samples.forEach((id, i) => { const f = by.get(id).callFrame, d = p.timeDeltas[i] / 1000, file = (f.url || '').split('/').pop().split('?')[0]; if (/^\((idle|program)/.test(f.functionName)) return; busy += d; if (file === 'camera.js') cam += d; const k = file + ' ' + (f.functionName || '(anonymous)'); F[k] = (F[k] || 0) + d; });
    const S = Object.entries(F).sort((a, b) => b[1] - a[1]), W = {}; for (const [k, v] of S) if (WATCH.test(k.split(' ')[1]) && /^(camera|plateau|world|structures)\.js/.test(k)) W[k] = +v.toFixed(1);
    console.log(root, place, JSON.stringify({ walk: +(T.t / 1000).toFixed(2), busy: Math.round(busy), longest: Math.max(0, ...T.l), over50: T.l.length, camera: +cam.toFixed(1), watch: W, top: S.slice(0, 10).map(([k, v]) => k + ' ' + Math.round(v)) }));
    await br.close(); N.close();
  }
  process.exit(0);
})();
