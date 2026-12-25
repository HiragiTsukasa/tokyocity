// Boots the game, waits until it can be played and (after --after s) until nothing is on its way any more, prints how things stand and takes a picture.
// usage: node boot.js <name> [--place tokyo | --at lat,lon] [--dev phone|desk] [--q mid] [--query "a=b&…"] [--after 3] [--init file.js] [--eval file.js] [--secs 170]   env ROOT
const { startNet } = require('/tmp/claude-0/s/543019230490/scratchpad/cw/tools/slownet.js'), { chromium, devices } = require('playwright'), fs = require('fs'), PL = Object.assign({}, require('/tmp/claude-0/s/543019230490/scratchpad/tw/tools/places.js'), require('/tmp/claude-0/s/543019230490/scratchpad/rp/tools/places.js'));
const a = process.argv.slice(2), name = a[0], opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
(async () => {
  const [lat, lon] = opt('at') ? opt('at').split(',').map(Number) : PL[opt('place', 'tokyo')], N = await startNet({ root: process.env.ROOT, kbps: +opt('kbps', 200000), rtt: 40 });
  const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-proxy-server'] });
  const dev = opt('dev', 'phone') === 'desk' ? { viewport: { width: 960, height: 540 } } : { ...devices['iPhone 13'], deviceScaleFactor: 1 };
  const ctx = await br.newContext(dev), pg = await ctx.newPage(), errs = [], warns = [];
  pg.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message)); pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); else if (m.type() === 'warning' && !/GPU stall|GL Driver/.test(m.text())) warns.push(m.text().slice(0, 200)); });
  if (+opt('cpu', 1) > 1) { const cdp = await ctx.newCDPSession(pg); await cdp.send('Emulation.setCPUThrottlingRate', { rate: +opt('cpu', 1) }); }
  if (opt('init')) await pg.addInitScript({ path: opt('init') });
  const T0 = Date.now(), el = () => +((Date.now() - T0) / 1000).toFixed(1), end = +opt('secs', 170);
  await pg.goto(N.base + `?autostart=1&nosave=1&q=${opt('q', 'mid')}&lat=${lat}&lon=${lon}${opt('query') ? '&' + opt('query') : ''}`, { timeout: 600000 });
  const st = () => pg.evaluate(() => { const G = window.__tw; if (!G || !G.world) return null; const W = G.world, P = G.plateau; return { on: !!(G.ui && G.ui.started && !G.paused), cells: W.cells.size, ld: W.status.loading, failed: W.status.failed, mode: W.link ? W.link.mode : '-', restarts: W.link ? W.link.restarts : 0, tiles: P ? P._shown.length : 0, todo: P ? P._wallDirty.size + P._cellDirty.size + P._seatDirty.size + P._queue.length : 0, props: G.props && G.props._job ? 1 : 0 }; }).catch(() => null);
  let s = null, play = 0, still = 0;
  while (el() < end) { await pg.waitForTimeout(400); s = await st(); if (!s) continue; if (s.on && !play) play = el(); if (!s.ld && !s.todo && !s.props) still++; else still = 0; if (play && el() > play + +opt('after', 3) && still >= 3) break; }
  let ev = null; if (opt('eval')) { try { ev = await pg.evaluate(fs.readFileSync(opt('eval'), 'utf8')); } catch (e) { ev = 'EVAL ' + e.message; } }
  await pg.screenshot({ path: `/tmp/claude-0/s/543019230490/scratchpad/cw/shots/${name}.png` });
  console.log((play && !errs.length ? 'ok  ' : 'BAD ') + name, 'play', play, 'all', el(), JSON.stringify(s), 'errors', errs.length, errs.slice(0, 4).join(' | '), 'warnings', warns.length, [...new Set(warns)].slice(0, 3).join(' | '), ev !== null ? '\n  ' + JSON.stringify(ev) : '');
  await br.close(); N.close(); process.exit(0);
})().catch((e) => { console.log('BAD', name, e.message); process.exit(1); });
