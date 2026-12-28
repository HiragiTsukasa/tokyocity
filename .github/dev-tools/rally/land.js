// Where does a visitor stand, in the browser: at the very first start (no place asked for), and after the travel list at each station? One line each: x, z, metres to the edge of the nearest carriageway (below 0: on it), kerb under his feet; twice the first start (the same place?).
//   node land.js <root dir under perfab> <low|mid> <station id,…> [picture folder]
const { chromium, devices } = require('playwright'), fs = require('fs'), PA = process.env.PERFAB, T = PA + 'tools/', { startNet } = require(T + 'net.js'), { settle } = require('../perf/lib.js');
const [root, q, ids, pic] = process.argv.slice(2);
const where = () => { const G = window.__tw, W = G.world, { x, z } = G.player.pos; let car = Infinity;
  for (const c of W.cells.values()) for (const r of c.roads) { if (r.tunnel || r.bridge || /^(rail|transit|path|pier)$/.test(r.cls)) continue; const p = r.pts; for (let i = 0; i + 3 < p.length; i += 2) { if (r.on && r.on[i >> 1]) continue; const ex = p[i + 2] - p[i], ez = p[i + 3] - p[i + 1], t = Math.max(0, Math.min(1, ((x - p[i]) * ex + (z - p[i + 1]) * ez) / (ex * ex + ez * ez || 1))); car = Math.min(car, Math.hypot(p[i] + ex * t - x, p[i + 1] + ez * t - z) - r.width / 2); } }
  const y = G.player.groundY; return [x.toFixed(2), z.toFixed(2), 'road', car.toFixed(1), 'kerb', W.kerbAt(x, z, y).toFixed(2), 'blocked', W.isBlocked(x, z, 0.3, true, y), 'yaw', G.followCam.yaw.toFixed(3), document.querySelector('#place-town').textContent].join(' '); };
(async () => {
  const N = await startNet({ root: PA + root, kbps: 200000, rtt: 1 }), br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-proxy-server', '--ignore-certificate-errors-spki-list=' + fs.readFileSync(T + 'spki.txt', 'utf8').trim()] }), errs = [];
  for (let k = 0; k < 2; k++) {
    const ctx = await br.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1 }), pg = await ctx.newPage(); await ctx.addInitScript({ path: T + 'init.js' }); pg.on('pageerror', (e) => errs.push(e.message));
    await pg.goto(N.base + `?autostart=1&nosave=1&q=${q}`); await settle(pg, 50000, k ? 1500 : 3000); console.log(root, 'start', k + 1, await pg.evaluate(where)); if (pic && !k) await pg.screenshot({ path: `${pic}/${root}_start.jpg`, type: 'jpeg', quality: 70 });
    if (k) for (const id of ids.split(',')) { if (!(await pg.evaluate((i) => !!window.__tw.rail.byId(i), id))) { console.log("no station", id); continue; } await pg.evaluate((id) => window.__tw.ui.travelToStation(window.__tw.rail.byId(id)), id); await new Promise((r) => setTimeout(r, 700)); console.log(root, id, await pg.evaluate(where)); if (pic) await pg.screenshot({ path: `${pic}/${root}_land_${id}.jpg`, type: 'jpeg', quality: 70 }); }
    await ctx.close();
  }
  console.log('errors', errs.length, errs.slice(0, 2).join(' | ')); await br.close(); N.close(); process.exit(0);
})();
