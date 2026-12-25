// One browser, steered over HTTP (127.0.0.1:PORT): POST /  { op: 'go'|'shot'|'eval'|'stat'|'area'|'quit', … }
const http = require('http'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
const { SURF } = require('/tmp/claude-0/s/543019230490/scratchpad/td/tools/lib.js');
const BASE = '/tmp/claude-0/s/543019230490/scratchpad/fm/', a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
const PORT = +opt('port', 7491), mobile = a.includes('--mobile');
let H, busy = Promise.resolve();
const HELP = `window.__rv = (async () => {
  const geo = await import('./js/geo.js?' + (globalThis.VQ || 'v=4')), G = window.__tw, W = G.world, fcu = G.followCam.update.bind(G.followCam);
  const P = (p) => Math.abs(p[0]) < 90 && Math.abs(p[1]) > 100 && Math.abs(p[1]) < 180 ? geo.lonLatToWorld(p[1], p[0]) : { x: p[0], z: p[1] };
  return window.__R = { geo, P, ll: (x, z) => { const l = geo.worldToLonLat(x, z); return [+l.lat.toFixed(6), +l.lon.toFixed(6)]; },
    free: (on) => { G.followCam.update = on ? () => {} : fcu; if (G.player.model) G.player.model.visible = !on; } };
})();`;
async function boot(lat, lon) {
  H = await G.start({ mobile, viewport: mobile ? undefined : { width: +opt('w', 1280), height: +opt('h', 720) } });
  const extra = mobile && a.includes('--defaults') ? '' : `&q=${opt('q', 'high')}&plateau=${opt('plateau', '1')}&lite=${opt('lite', '1')}`;
  await H.boot(`autostart=1&nosave=1${extra}&lat=${lat}&lon=${lon}`, 400000);
  await H.page.evaluate(SURF); await H.page.evaluate(HELP);
  if (!a.includes('--hud')) await H.page.addStyleTag({ content: '#hud, #place, #topright, #attrib, #btn-run, #btn-board, #station-hint, #toasts, #notices, #loading-pill { display: none !important }' });
}
const settle = async (q = 4) => { const s = await H.settle(400000, q); await H.page.evaluate(async () => { const P = window.__tw.props; let n = 0; while ((P.queue.length || P._job) && n++ < 200) await new Promise((r) => setTimeout(r, 150)); }); return s; };
async function shot(s, prefix) {
  const info = await H.page.evaluate(async (s) => {
    const G = window.__tw, W = G.world, R = window.__R, f = (v) => +v.toFixed(2);
    if (s.player) {
      R.free(false); const p = R.P(s.player), q = R.P(s.toward), h = Math.atan2(q.x - p.x, -(q.z - p.z)), y = s.y !== undefined ? s.y : W.floorY(p.x, p.z) + 0.2;
      let n = p; if (!s.exact && W.isBlocked(p.x, p.z, 0.4, true, y)) { const m = W.nearestWalkable(p.x, p.z); if (m) n = m; }
      G.player.teleport(n.x, n.z, h, y); G.followCam.yaw = h; G.followCam.pitch = s.pitch !== undefined ? s.pitch : 0.25; if (s.dist) G.followCam.dist = s.dist; G.followCam.snap(); if (!s.quiet) G.traffic.reset();
      return { p: [f(n.x), f(n.z)], y: f(G.player.groundY), moved: f(Math.hypot(n.x - p.x, n.z - p.z)) };
    }
    R.free(true); const c = R.P(s.cam), l = R.P(s.look), gy = s.deck ? W.floorY(c.x, c.z) : W.terrainY(c.x, c.z), ly = s.deck ? W.floorY(l.x, l.z) : W.terrainY(l.x, l.z);
    G.camera.position.set(c.x, s.abs ? s.cam[2] : gy + s.cam[2], c.z); G.camera.up.set(0, 1, 0); if (s.top) G.camera.up.set(0, 0, -1); G.camera.lookAt(l.x, s.abs ? s.look[2] : ly + (s.look[2] || 0), l.z);
    return { cam: [f(c.x), f(c.z)], camGround: f(gy), look: [f(l.x), f(l.z)], lookGround: f(ly) };
  }, s);
  await H.page.waitForTimeout(s.wait || (s.player ? 2500 : 700));
  const file = BASE + 'shots/' + (prefix || '') + s.n + '.png'; await H.shot(file); return { file, info };
}
async function go(lat, lon, noWait) {
  await H.page.evaluate(async ([la, lo]) => { const G = window.__tw, p = window.__R.P([la, lo]); window.__R.free(false); const m = G.world.nearestWalkable && null; await G.ui.travel({ x: p.x, z: p.z, name: '' }).catch((e) => { throw e; }); }, [lat, lon]).catch(async (e) => {
    // the travel function wants something else: put the player there and wait for the world
    await H.page.evaluate(([la, lo]) => { const G = window.__tw, p = window.__R.P([la, lo]); G.player.teleport(p.x, p.z, 0); G.followCam.snap(); }, [lat, lon]); });
  return noWait ? 0 : settle();
}
async function handle(m) {
  if (m.op === 'stat') return H.stat();
  if (m.op === 'errs') return { errors: H.errs(), warns: H.log.warns };
  if (m.op === 'eval') return H.page.evaluate(`(async () => { ${m.src} })()`);
  if (m.op === 'evalfile') return H.page.evaluate(`(async (ARG) => { ${fs.readFileSync(m.file, 'utf8')} })(${JSON.stringify(m.arg === undefined ? null : m.arg)})`);
  if (m.op === 'go') return { settled: await go(m.at[0], m.at[1], m.nowait) };
  if (m.op === 'settle') return { settled: await settle(m.quiet) };
  if (m.op === 'shots') { const out = []; for (const s of m.shots) out.push(await shot(s, m.prefix || '')); if (m.sheet) { execFileSync('python3', [BASE + 'tools/sheet.py', BASE + 'shots/' + m.sheet + '.jpg', String(m.cols || 2), String(m.sw || 900), ...out.map((o) => o.file)]); } return { sheet: m.sheet && BASE + 'shots/' + m.sheet + '.jpg', shots: out.map((o) => [path.basename(o.file), o.info]) }; }
  if (m.op === 'area') { delete require.cache[require.resolve('./areas.js')]; const A = require('./areas.js')[m.name]; const w = m.stay ? 0 : await go(A.at[0], A.at[1]); const r = await handle({ op: 'shots', shots: m.only ? A.shots.filter((s) => m.only.includes(s.n)) : A.shots, prefix: m.name + '_', sheet: '_' + m.name + (m.tag || ''), cols: m.cols, sw: m.sw }); return { settled: w, ...r }; }
  if (m.op === 'quit') { setTimeout(async () => { await H.close(); process.exit(0); }, 50); return 'bye'; }
  throw new Error('op?');
}
http.createServer((q, s) => { let b = ''; q.on('data', (d) => { b += d; }); q.on('end', () => { busy = busy.then(async () => { try { const r = await handle(JSON.parse(b)); s.end(typeof r === 'string' ? r : JSON.stringify(r)); } catch (e) { s.end('ERR ' + e.stack); } }); }); }).listen(PORT, '127.0.0.1');
(async () => { const [la, lo] = opt('at', '35.7126,139.7735').split(',').map(Number); const t = Date.now(); await boot(la, lo); console.log('booted', ((Date.now() - t) / 1000).toFixed(0), 's'); })().catch((e) => { console.log('BOOT FAILED', e.stack); process.exit(1); });
