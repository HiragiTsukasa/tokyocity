// A trip on a slow, streaming link. node trip.js <name> [--kbps 300] [--cpu 1] [--from tokyo] [--to shibuya] [--plateau 1] [--boot slow] [--retry 1]
//   [--fail host:mode:n[:regexp]] (from the start of the trip) [--secs 300] [--q mid] [--after 0] [--shotat s,s] [--cancel s]     env ROOT = game folder
const { startNet } = require('./slownet.js'), { chromium, devices } = require('playwright'), PL = Object.assign({}, require('/tmp/claude-0/s/543019230490/scratchpad/tg/tools/places.js'), require('/tmp/claude-0/s/543019230490/scratchpad/tw/tools/places.js'), require('/tmp/claude-0/s/543019230490/scratchpad/rp/tools/places.js'));
const a = process.argv.slice(2), name = a[0], opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
const SH = '/tmp/claude-0/s/543019230490/scratchpad/fl/shots/';
(async () => {
  const kbps = +opt('kbps', 300), cpu = +opt('cpu', 1), slowBoot = !!opt('boot'), secs = +opt('secs', 300), shots = (opt('shotat', '') || '').split(',').filter(Boolean).map(Number);
  const N = await startNet({ root: process.env.ROOT, kbps: slowBoot ? kbps : 200000, rtt: +opt('rtt', 120) });
  const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-proxy-server'] });
  const ctx = await br.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1, viewport: { width: 195, height: 422 } }), pg = await ctx.newPage(), errs = [];
  if (opt('vp')) await pg.setViewportSize({ width: 390, height: 844 });
  pg.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message)); pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
  const cdp = await ctx.newCDPSession(pg); if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  await pg.addInitScript((retry) => { window.__dlg = []; window.__fade = []; addEventListener('DOMContentLoaded', () => { const e = document.getElementById('error'); new MutationObserver(() => { if (!e.classList.contains('hidden')) { window.__dlg.push([+(performance.now() / 1000).toFixed(1), document.getElementById('error-title').textContent + ' / ' + document.getElementById('error-detail').textContent]); if (retry) setTimeout(() => document.getElementById('btn-error-retry').click(), 2000); } }).observe(e, { attributes: true, attributeFilter: ['class'] }); const f = document.getElementById('fade'); let t0 = ''; new MutationObserver(() => { const t = f.innerText.replace(/\s+/g, ' ').trim() + (f.classList.contains('on') ? '' : ' (off)'); if (t.replace(/[\d.]+/g, '#') !== t0) { t0 = t.replace(/[\d.]+/g, '#'); window.__fade.push([+(performance.now() / 1000).toFixed(1), t]); } }).observe(f, { attributes: true, childList: true, subtree: true, characterData: true }); }); }, !!opt('retry'));
  const T0 = Date.now(), el = () => +((Date.now() - T0) / 1000).toFixed(1);
  const S = () => pg.evaluate(() => { const G = window.__tw; if (!G || !G.world) return null; const w = G.world, t = G.terrain, q = {}; for (const c of w.cells.values()) q[c.terrainQuality] = (q[c.terrainQuality] || 0) + 1; const st = t && t.stats ? t.stats() : {}; return { started: !!(G.ui && G.ui.started && !G.paused), busy: !!G.ui.busy, cells: w.cells.size, loading: w.status.loading, q, fb: w.terrainStats.fallbackBuilds, rb: w.terrainStats.rebuilds, dem: st.tiles, dl: st.loading, dq: st.queued, pl: G.plateau && G.plateau._shown ? G.plateau._shown.length : 0, nb: [w.netBytes || 0, t && t.netBytes || 0], pload: G.plateau && G.plateau.status ? G.plateau.status.loading : 0 }; }).catch(() => null);
  const [lat, lon] = PL[opt('from', 'tokyo')]; let mark = N.mark();
  try {
    pg.goto(N.base + `?autostart=1&nosave=1&q=${opt('q', 'mid')}&plateau=${opt('plateau', '1')}&lat=${lat}&lon=${lon}`, { timeout: 600000 }).catch((e) => errs.push('goto ' + e.message));
    let s, quiet = 0, first = 0, play = 0; while (el() < +opt('bootsecs', 90)) { await pg.waitForTimeout(500); s = await S(); if (!s) continue; if (s.cells && !first) first = el(); if (s.started && !play) { play = el(); if (slowBoot) break; } if (s.started && !s.loading && !s.pload) { if (++quiet > 8) break; } else quiet = 0; }
    console.log(name, 'boot: first cell', first, 's, playable', play, 's, settled', el(), JSON.stringify(mark()));
    if (opt('to')) {
      for (const f of (opt('fail', '') || '').split(',').filter(Boolean)) { const [host, mode, n, re] = f.split(':'); N.fail({ host, mode, n: +n || Infinity, re: re && new RegExp(re) }); }
      N.rate(kbps); mark = N.mark(); const [la, lo] = PL[opt('to')], t0 = Date.now(), T = () => +((Date.now() - t0) / 1000).toFixed(1), p0 = await pg.evaluate(() => performance.now() / 1000), b0 = await S(); let lift = +opt('lift', 0), cancel = +opt('cancel', 0);
      await pg.evaluate(([lat, lon]) => { window.__arr = 0; window.__fade.length = 0; import('./js/geo.js?' + (globalThis.VQ || 'v=4')).then((g) => { const w = g.lonLatToWorld(lon, lat); return window.__tw.ui.travelToPoint({ x: w.x, z: w.z }); }).then((ok) => { window.__arr = ok ? 1 : 2; }); }, [la, lo]);
      const rows = []; let prev = '', arr = 0, pAt = 0, atArr = null, f1 = 0, q2 = 0;
      while (T() < secs) {
        await pg.waitForTimeout(250); const r = await pg.evaluate(() => window.__arr).catch(() => 0); s = await S(); if (!s) continue;
        if (shots.length && T() >= shots[0]) { await pg.screenshot({ path: SH + name + '_' + shots.shift() + '.png' }); }
        if (lift && T() >= lift) { N.lift(); lift = 0; rows.push([T(), 'lifted']); }
        if (cancel && T() >= cancel) { const v = await pg.evaluate(() => { const b = document.getElementById('btn-wait-cancel'); if (b && b.offsetParent) { b.click(); return true; } return false; }); if (v) { rows.push([T(), 'cancel pressed']); cancel = 0; } }
        const k = JSON.stringify([s.cells, s.q, s.fb, s.rb, s.pl > 0, Math.floor(T() / 10)]); if (k !== prev) { prev = k; rows.push([T(), 'cells', s.cells, JSON.stringify(s.q), 'fb', s.fb - b0.fb, 'rb', s.rb - b0.rb, 'dem', s.dem, s.dl, s.dq, 'pl', s.pl, 'bytes', (s.nb[0] - b0.nb[0]) / 1e6, (s.nb[1] - b0.nb[1]) / 1e6, JSON.stringify(mark())]); }
        if (!f1 && s.cells && T() > 1 && s.cells < 14) f1 = T();
        if (r && !arr) { arr = T(); atArr = { r, cells: s.cells, q: s.q, pl: s.pl, carried: mark() }; if (!+opt('after', 0)) break; }
        if (arr && s.pl && !pAt) pAt = T();
        if (arr && T() - arr > +opt('after', 0)) break;
      }
      const o = await pg.evaluate(() => ({ dlg: window.__dlg, fade: window.__fade })); s = await S();
      if (opt('rows')) for (const r of rows) console.log('   ', r.join(' '));
      if (opt('log')) for (const l of N.log.filter((l) => +l[0] > (t0 - N.T0) / 1000)) console.log('   net', (+l[0] - (t0 - N.T0) / 1000).toFixed(1), l.slice(1).join(' '));
      console.log(name, JSON.stringify({ kbps, cpu, to: opt('to'), firstCell: f1, arrived: arr, result: atArr && atArr.r, dialogs: o.dlg.map((d) => [+(d[0] - p0).toFixed(1), d[1]]), fade: o.fade.map((d) => [+(d[0] - p0).toFixed(1), d[1]]), atArrival: atArr, fallback: s.fb - b0.fb, rebuilds: s.rb - b0.rb, firstModel: pAt, carried_MB_thrown_req: mark(), end: s.q }));
    }
    if (opt('shot')) await pg.screenshot({ path: SH + opt('shot') });
    console.log(name, 'errors', JSON.stringify(errs.slice(0, 5)));
  } catch (e) { console.log(name, 'EXC', e.message.slice(0, 300), JSON.stringify(errs.slice(0, 5))); }
  await br.close(); N.close(); process.exit(0);
})();
