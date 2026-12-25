// Which shader programs are made when: before the first picture (behind the title), in it, in the ones after it. usage: node progs.js [--place tokyo] [--q mid] [--secs 90] [--plateau 1]   env ROOT
const { startNet } = require('/tmp/claude-0/s/543019230490/scratchpad/cw/tools/slownet.js'), { chromium, devices } = require('playwright'), PL = Object.assign({}, require('/tmp/claude-0/s/543019230490/scratchpad/tw/tools/places.js'), require('/tmp/claude-0/s/543019230490/scratchpad/rp/tools/places.js'));
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
(async () => {
  const [lat, lon] = PL[opt('place', 'tokyo')], N = await startNet({ root: process.env.ROOT, kbps: 200000, rtt: 40 });
  const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-proxy-server'] });
  const ctx = await br.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1, viewport: { width: 195, height: 422 } }), pg = await ctx.newPage(), errs = [];
  pg.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message)); pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
  await pg.addInitScript(() => {
    const L = window.__progs = []; let seen = new Set(), n = 0, hooked = false;
    const iv = setInterval(() => {
      const G = window.__tw, R = G && G.renderer; if (!R || hooked) return; hooked = true; clearInterval(iv);
      const render = R.render, compile = R.compile;
      const users = (p) => { const u = []; const look = (o) => { const M = [].concat(o.material || [], o.customDepthMaterial || []); for (const m of M) { const q = R.properties.get(m); if (q.currentProgram === p || (q.programs && [...q.programs.values()].includes(p))) { let g = o, path = ''; while (g && g !== G.scene) { path = (g.name || g.type) + (path ? '/' + path : ''); g = g.parent; } u.push(path + ' [' + (m.name || m.type) + (o.visible ? '' : ' hidden') + ']'); } } }; G.scene.traverse(look); return [...new Set(u)].slice(0, 4); };
      const news = (when, ms) => { for (const p of R.info.programs) if (!seen.has(p)) { seen.add(p); L.push({ when, ms: Math.round(ms), name: p.type + (p.name ? ' ' + p.name : ''), id: p.id, key: p.cacheKey.slice(-150), users: users(p) }); } };
      R.compile = function (...x) { const t = performance.now(), r = compile.apply(this, x); news('compile', performance.now() - t); return r; };
      R.render = function (...x) { const t = performance.now(); render.apply(this, x); n++; news('render ' + n, performance.now() - t); window.__renders = n; if (n <= 3) L.push({ when: 'picture ' + n, ms: Math.round(performance.now() - t) }); };
    }, 20);
  });
  await pg.goto(N.base + `?autostart=1&nosave=1&q=${opt('q', 'mid')}&plateau=${opt('plateau', '1')}&lat=${lat}&lon=${lon}`, { timeout: 600000 });
  const T0 = Date.now(); let r = 0; while (Date.now() - T0 < +opt('secs', 90) * 1000) { await pg.waitForTimeout(500); r = await pg.evaluate(() => window.__renders || 0).catch(() => 0); if (r > 25) break; }
  for (const p of await pg.evaluate(() => window.__progs)) console.log(p.when.padEnd(10), String(p.ms).padStart(5), p.name ? p.name.padEnd(22) + ' #' + p.id + ' ' + JSON.stringify(p.users) + (opt('keys') ? '\n      ' + p.key : '') : '');
  console.log('pictures', r, 'errors', errs.length, errs.slice(0, 3).join(' | '));
  await br.close(); N.close(); process.exit(0);
})();
