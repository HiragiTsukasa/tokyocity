// Where does a visitor stand, in the browser, after the travel list (or a train) at each station? One line each: x, z, metres to the edge of the nearest carriageway (below 0: on it), kerb under his feet, direction.
//   node land.js <root dir under perfab> <low|mid> <station id | ride:line id/station id,…> [--pic folder] [--cpu 4]
//   --pic: two pictures of each arrival, as it is and looking down at his feet.  --cpu 4: nothing is drawn and the main thread is so many times slower; told: s from the choice until he can walk, longest tasks (ms) meanwhile
const { chromium, devices } = require('playwright'), fs = require('fs'), PA = process.env.PERFAB, T = PA + 'tools/', { startNet } = require(T + 'net.js'), { settle } = require('../perf/lib.js');
const A = process.argv.slice(2), [root, q, ids] = A, opt = (k) => { const i = A.indexOf('--' + k); return i >= 0 ? A[i + 1] : null; }, pic = opt('pic'), cpu = +opt('cpu') || 0, sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const where = () => { const G = window.__tw, W = G.world, { x, z } = G.player.pos; let car = Infinity;
  for (const c of W.cells.values()) for (const r of c.roads) { if (r.tunnel || r.bridge || /^(rail|transit|path|pier)$/.test(r.cls)) continue; const p = r.pts; for (let i = 0; i + 3 < p.length; i += 2) { if (r.on && r.on[i >> 1]) continue; const ex = p[i + 2] - p[i], ez = p[i + 3] - p[i + 1], t = Math.max(0, Math.min(1, ((x - p[i]) * ex + (z - p[i + 1]) * ez) / (ex * ex + ez * ez || 1))); car = Math.min(car, Math.hypot(p[i] + ex * t - x, p[i + 1] + ez * t - z) - r.width / 2); } }
  const y = G.player.groundY; return [x.toFixed(2), z.toFixed(2), 'yaw', G.followCam.yaw.toFixed(3), 'road', car.toFixed(1), 'kerb', W.kerbAt(x, z, y).toFixed(2), 'blocked', W.isBlocked(x, z, 0.3, true, y)].join(' '); };
const go = async (id) => { const G = window.__tw, R = G.rail, m = /^ride:(.*)\/(.*)$/.exec(id); window.__rp.lt.length = 0; const t0 = performance.now(); let end = 0; const w = (async () => { while (!(G.ui.busy)) await new Promise((r) => setTimeout(r, 5)); while (G.ui.busy || G.paused) await new Promise((r) => setTimeout(r, 5)); end = performance.now(); })();
  if (m) { const L = R.lines.find((l) => l.id === m[1]), i = L.stations.indexOf(m[2]); await G.ui._ride(L, i > 2 ? i - 2 : i + 2, i); } else await G.ui.travelToStation(R.byId(id));
  await w; return [Math.round(end - t0) / 1000, window.__rp.lt.filter((e) => e[0] < end).map((e) => Math.round(e[1])).sort((a, b) => b - a).slice(0, 5)]; };
(async () => {
  const N = await startNet({ root: PA + root, kbps: cpu ? 50000 : 200000, rtt: cpu ? 40 : 1 }), br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-proxy-server', '--ignore-certificate-errors-spki-list=' + fs.readFileSync(T + 'spki.txt', 'utf8').trim()] }), errs = [];
  const ctx = await br.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1 }); await ctx.addInitScript({ path: T + 'init.js' });
  if (cpu) await ctx.addInitScript(() => { const C = WebGL2RenderingContext.prototype; for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'drawRangeElements']) C[n] = function () {}; });
  const pg = await ctx.newPage(); pg.on('pageerror', (e) => errs.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
  await pg.goto(N.base + `?autostart=1&nosave=1&q=${q}`); await settle(pg, 60000, 2500); console.log(root, q, 'start', await pg.evaluate(where));
  if (cpu) await (await ctx.newCDPSession(pg)).send('Emulation.setCPUThrottlingRate', { rate: cpu });
  for (const id of ids.split(',')) {
    const [s, lt] = await pg.evaluate(go, id); const w = await pg.evaluate(where); console.log(root, q, id, w, 's', s, 'tasks', lt.join('/'));
    if (cpu) await sleep(4000);
    if (pic) { const n = `${pic}/${root}_${id.replace(/\W/g, '-')}`; await sleep(600); await pg.screenshot({ path: n + '.jpg', type: 'jpeg', quality: 70 }); await pg.evaluate(() => { window.__tw.followCam.pitch = 0.95; }); await sleep(700); await pg.screenshot({ path: n + '_down.jpg', type: 'jpeg', quality: 70 }); await pg.evaluate(() => { window.__tw.followCam.pitch = 0.2; }); }
  }
  console.log('errors', errs.length, errs.slice(0, 2).join(' | ')); await br.close(); N.close(); process.exit(0);
})();
