// slow phone on a slow network: node slow.js --place tokyo --dev iphone --q mid --cpu 4 --kbps 1500 [--walk 300] [--travel shibuya] [--plateau 1]
const G = require('./h.js'), { PAGE_HELP, PATHS } = require('./page.js'), PL = require('./places.js');
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
const NM = (h) => /127\.0/.test(h) ? 'site' : /openfree/.test(h) ? 'map' : /gsi/.test(h) ? 'gsi' : /plateau/.test(h) ? 'plateau' : h;
(async () => {
  const dev = opt('dev', 'iphone'), q = opt('q', 'mid'), mobile = dev !== 'desktop', cpu = +opt('cpu', 4), kbps = +opt('kbps', 1500), place = opt('place', 'tokyo');
  const vp = opt('vp', '195x422').split('x').map(Number);
  const H = await G.start({ mobile, dpr: 1, kbps, viewport: { width: vp[0], height: vp[1] } }), pg = H.page; H.net.log = [];
  const cdp2 = await H.ctx.newCDPSession(pg); if (opt('fastboot') && H.link) H.link.rate(100000);
  if (cpu > 1) await cdp2.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  const T0 = Date.now(), el = () => +((Date.now() - T0) / 1000).toFixed(1);
  const net = () => { const o = {}; for (const [h, e] of Object.entries(H.net.byHost)) o[NM(h)] = +(e.wire / 1048576).toFixed(2); return o; };
  const watch = async (label, secs, until) => { // poll the state once a second
    const out = []; let prev = ''; const t0 = Date.now(); let tl = {};
    while (Date.now() - t0 < secs * 1000) {
      let s = null; try { s = await pg.evaluate(() => { const G = window.__tw; if (!G || !G.world) return null; const w = G.world, t = G.terrain, d = t && t.stats ? t.stats() : {}, q = {}; for (const c of w.cells.values()) q[c.terrainQuality] = (q[c.terrainQuality] || 0) + 1; const P = G.player && G.player.pos; return { started: !!(G.ui && G.ui.started && !G.paused), cells: w.cells.size, loading: w.status && w.status.loading, q, ts: w.terrainStats ? Object.assign({}, w.terrainStats) : null, dem: d.tiles, dl: d.loading, dq: d.queued, pl: G.plateau ? G.plateau._shown ? G.plateau._shown.length : 0 : 0, pload: G.plateau && G.plateau.status ? G.plateau.status.loading : null, ready: P && w._ready ? w._ready((G.focus || P).x, (G.focus || P).z, 0) : null, err: !(document.getElementById('error') || { classList: { contains: () => true } }).classList.contains('hidden') ? ((document.getElementById('error-detail') || {}).textContent || 'dialog') : '', gy: G.player ? +G.player.groundY.toFixed(1) : null, built: w.stats ? w.stats.cellsBuilt : null, load: (document.querySelector('#loading:not(.hidden) .msg, #load-msg') || {}).textContent, busy: G.ui && G.ui.busy, rdone: !!(window.__rp && window.__rp.run && window.__rp.run.done) }; }); } catch (e) { s = null; }
      if (s) { const k = JSON.stringify([s.err, s.started, s.cells, s.q, s.ts && [s.ts.fallbackBuilds, s.ts.rebuilds], s.pl]); if (k !== prev) { prev = k; out.push([el(), s.started ? 1 : 0, s.cells, JSON.stringify(s.q), s.ts ? s.ts.fallbackBuilds + '/' + s.ts.rebuilds : '-', 'dem' + s.dem + '+' + s.dl + '+' + s.dq, 'pl' + s.pl, 'gy' + s.gy, s.ready ? 'r' : 'NOT', JSON.stringify(net()), s.err || '']); } if (s.started && !tl.play) tl.play = el(); if (until && until(s)) break; }
      await pg.waitForTimeout(1000);
    }
    console.log(JSON.stringify({ label, t: el(), tl, rows: out }));
  };
  const row = { place, dev, q, cpu, kbps };
  try {
    const [lat, lon] = PL[place];
    pg.goto(H.base + `?autostart=1&nosave=1&q=${q}&plateau=${opt('plateau', '1')}&lat=${lat}&lon=${lon}${dev === 'saveroff' ? '&lite=0' : ''}`).catch((e) => console.log('goto ' + e.message));
    let quiet = 0;
    await watch('boot', +opt('bootsecs', 240), (s) => { if (s.started && s.loading === 0 && !s.pload) quiet++; else quiet = 0; return quiet > 6; });
    await pg.evaluate(PAGE_HELP); await pg.evaluate(() => { window.__rp.watch(); window.__rp.modReset(); window.__rp.keepFr = true; });
    console.log(JSON.stringify({ label: 'state', t: el(), net: net(), snap: await pg.evaluate(() => window.__rp.snap()) }));
    if (+opt('walk', 0) > 0) {
      const w = +opt('walk'), name = opt('path', place === 'tokyo' ? 'marunouchi' : place), mode = opt('mode', 'steer');
      await pg.evaluate(async ([P, dist, mode]) => { const g = await import('./js/geo.js?' + (globalThis.VQ || 'v=4')); const pts = P.map((p) => { const w = g.lonLatToWorld(p[1], p[0]); return { x: w.x, z: w.z }; }); const out = [{ x: window.__tw.player.pos.x, z: window.__tw.player.pos.z }]; let left = dist; for (let i = 1; i < pts.length && left > 0; i++) { const a = out[out.length - 1], b = pts[i], l = Math.hypot(b.x - a.x, b.z - a.z); if (l >= left || i === pts.length - 1) { const f = left / l; out.push({ x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f }); left = 0; } else { out.push(b); left -= l; } } window.__rp.go(out, 4.2, mode); }, [PATHS[name], w, mode]);
      const n0 = net(); await watch('walk', +opt('walksecs', 240), (s) => s.rdone);
      const run = await pg.evaluate(() => { const R = window.__rp, r = R.run; r.stop = true; return Object.assign({}, r, { sum: R.sum() }); });
      console.log(JSON.stringify({ label: 'walked', t: el(), run, net0: n0, net: net() }));
    }
    if (opt('fastboot') && H.link) H.link.rate(kbps);
    const by0 = H.link ? JSON.parse(JSON.stringify(H.link.by)) : {};
    for (const p of (opt('travel', '') || '').split(',').filter(Boolean)) {
      const [la, lo] = PL[p]; const t0 = Date.now();
      await pg.evaluate(() => { window.__rp.modReset(); });
      await pg.evaluate(([lat, lon]) => { window.__arr = 0; import('./js/geo.js?' + (globalThis.VQ || 'v=4')).then((g) => { const w = g.lonLatToWorld(lon, lat); return window.__tw.ui.travelToPoint({ x: w.x, z: w.z }); }).then((ok) => { window.__arr = ok ? 1 : 2; }); }, [la, lo]);
      let seenBusy = false, quiet2 = 0, arr = 0, dialogs = []; await pg.evaluate(() => { window.__dlg = []; const e = document.getElementById('error'); new MutationObserver(() => { if (!e.classList.contains('hidden')) { window.__dlg.push([+(performance.now() / 1000).toFixed(1), document.getElementById('error-title').textContent + ' / ' + document.getElementById('error-detail').textContent]); if (window.__retry) setTimeout(() => document.getElementById('btn-error-retry').click(), 2000); } }).observe(e, { attributes: true, attributeFilter: ['class'] }); }); if (opt('retry')) await pg.evaluate(() => { window.__retry = 1; });
      await watch('travel ' + p, +opt('travelsecs', 200), (s) => { if (s.busy) seenBusy = true; if (!seenBusy) return false; if (!s.busy && s.started && !arr) { arr = el(); } if (arr && opt('arr') && el() - arr > 3) return true; if (!s.busy && s.started && s.loading === 0 && !s.pload) quiet2++; else quiet2 = 0; return quiet2 > 5; });
      console.log(JSON.stringify({ label: 'arrived ' + p, dialogs: await pg.evaluate(() => window.__dlg), t0: +((t0 - T0) / 1000).toFixed(1), arrivedAfter: arr ? +(arr - (t0 - T0) / 1000).toFixed(1) : null, t: el(), net: net(), sum: await pg.evaluate(() => window.__rp.sum()), snap: await pg.evaluate(() => window.__rp.snap()) }));
    }
    if (H.link) console.log(JSON.stringify({ label: 'carried since the start of the trip (MB, of it thrown away by aborts)', by: Object.fromEntries(Object.entries(H.link.by).map(([h, v]) => [NM(h), [+((v[0] - (by0[h] ? by0[h][0] : 0)) / 1048576).toFixed(2), +((v[1] - (by0[h] ? by0[h][1] : 0)) / 1048576).toFixed(2)]])) }));
    if (opt('shot')) await H.shot(opt('shot'));
    console.log(JSON.stringify({ label: 'end', errors: H.errs().slice(0, 6), warns: H.log.warns.slice(0, 5), failed: H.log.failed.slice(0, 6), nfailed: H.log.failed.length, miss: H.netMB().miss }));
  } catch (e) { console.log(JSON.stringify({ label: 'FAILED', m: e.message.slice(0, 500), errors: H.errs().slice(0, 4) })); }
  await H.close(); process.exit(0);
})();
