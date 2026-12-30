// The longest tasks of the main thread after an arrival and on a walk, the thread slowed: do things come in pieces?
//   PERFAB=<dir with checkouts and tools/> node hitch.js <root> arrive [--cpu 4] [--q low]      10 s after each arrival at 東京駅, 渋谷 (桜丘側), 恵比寿, 有楽町
//   … node hitch.js <root> walk tokyo|shibuya [--secs 60]                                      running from there on, turning where something is in the way
// Told per place: longest task (ms), tasks over 50 ms, their sum, frames; pieces: longest and sum (ms) of what picks up faces for the camera (js/world.js, js/camera.js), by name. Nothing is drawn (the programs for the graphics chip stand still), chance is seeded.
const { open, sleep } = require('../perf/lib.js'), A = process.argv.slice(2), [root, what, at] = A, opt = (k, d) => { const i = A.indexOf('--' + k); return i >= 0 ? A[i + 1] : d; };
const ARR = [['tokyo', 's:tokyo'], ['sakuragaoka', [35.65695, 139.70120]], ['ebisu', 's:ebisu'], ['yurakucho', [35.67480, 139.76270]]], WALK = { tokyo: [35.68140, 139.76555], shibuya: [35.65950, 139.70050] };
const lib = () => {
  const G = window.__tw, W = G.world, F = G.followCam, H = window.__hi = { L: [], on: 0, n: 0, P: {} };
  const C = WebGL2RenderingContext.prototype; for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) C[n] = () => {};
  let s = 77; Math.random = () => (s = s * 16807 % 2147483647) / 2147483647;
  new PerformanceObserver((l) => { for (const e of l.getEntries()) if (H.on && e.startTime >= H.on) H.L.push([Math.round(e.startTime - H.on), Math.round(e.duration)]); }).observe({ entryTypes: ['longtask'] });
  const wrap = (o, k, nm) => { const f = o && o[k]; if (!f) return; o[k] = function (...a) { const t = performance.now(), r = f.apply(this, a), d = performance.now() - t; if (H.on) { const p = H.P[nm] || (H.P[nm] = [0, 0, 0]); p[0] = Math.max(p[0], d); p[1] += d; p[2]++; } return r; }; };
  wrap(W, '_faceWork', 'faceWork'); wrap(F._faces, 'gather', 'gather'); wrap(F._faces, 'work', 'tables'); wrap(F, 'update', 'camera'); wrap(W, '_take', 'take');
  const rr = G.renderer.render; G.renderer.render = function (...a) { if (!G.noRender && G.player && a[1] === G.camera) { H.n++; if (H.arm) { H.arm = false; H.on = performance.now(); } } return rr.apply(this, a); };
  H.start = () => { H.L = []; H.P = {}; H.n = 0; H.on = 0; H.arm = true; };
  H.tell = () => { const l = H.L.map((e) => e[1]), P = {}; for (const k in H.P) P[k] = [+H.P[k][0].toFixed(1), Math.round(H.P[k][1]), H.P[k][2]]; H.on = 0; return { longest: Math.max(0, ...l), over50: l.length, sum: l.reduce((a, b) => a + b, 0), frames: H.n, worst: H.L.sort((a, b) => b[1] - a[1]).slice(0, 4), pieces: P }; };
  H.walk = (secs) => new Promise((done) => { const P = G.player, inp = G.input; let lx = P.pos.x, lz = P.pos.z, stuck = 0, way = 0, cells = new Set(); const d = Object.getOwnPropertyDescriptor(inp, 'move');
    Object.defineProperty(inp, 'move', { configurable: true, get: () => ({ x: 0, y: 1 }) }); Object.defineProperty(inp, 'run', { configurable: true, get: () => true });
    const t0 = performance.now(), f = () => { const m = Math.hypot(P.pos.x - lx, P.pos.z - lz); way += m; lx = P.pos.x; lz = P.pos.z; stuck = m < 0.02 ? stuck + 1 : 0; if (stuck > 8) { F.yaw += 1.9; stuck = 0; } const c = W.cellAt(lx, lz); if (c) cells.add(c.key); if (performance.now() - t0 < secs * 1000) { requestAnimationFrame(f); return; } delete inp.run; delete inp.move; if (d) Object.defineProperty(inp, 'move', d); done({ way: Math.round(way), cells: cells.size }); }; f(); });
};
(async () => {
  const w = WALK[at] || WALK.tokyo, { pg, errs, end } = await open(root, what === 'walk' ? w : [35.70, 139.77], opt('q', 'low'), { most: 60000, quiet: 2500 }); await pg.evaluate(lib);
  const cdp = await pg.context().newCDPSession(pg); await cdp.send('Emulation.setCPUThrottlingRate', { rate: +opt('cpu', 4) });
  const say = (nm, o) => console.log(root, what, nm, JSON.stringify(o));
  if (what === 'walk') { await pg.evaluate(() => { window.__tw.followCam.yaw = 0.6; window.__hi.start(); }); const r = await pg.evaluate((s) => window.__hi.walk(s), +opt('secs', 60)); say(at, { ...r, ...(await pg.evaluate(() => window.__hi.tell())) }); }
  else for (const [nm, t] of ARR) {
    await pg.evaluate(() => window.__hi.start());
    const ok = await pg.evaluate(async (t) => { const G = window.__tw; if (typeof t === 'string') return G.ui.travelToStation(G.rail.byId(t.slice(2))); const g = await import(new URL('js/geo.js?v=11', document.baseURI).href), w = g.lonLatToWorld(t[1], t[0]); return G.ui.travelToPoint({ x: w.x, z: w.z }); }, t);
    for (let i = 0; i < 300 && !(await pg.evaluate(() => window.__hi.on && performance.now() - window.__hi.on > 10000)); i++) await sleep(200);
    say(nm, { ok: !!ok, ...(await pg.evaluate(() => window.__hi.tell())) });
  }
  if (errs.length) console.log('errors', errs.length, errs.slice(0, 3)); await end();
})();
