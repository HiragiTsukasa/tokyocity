// Boot + load numbers for one place / preset / device.
// usage: node t_boot.js <name> "<query>" [--mobile] [--shot] [--yaws] [--live] [--nocache] [--wait ms]
// Prints one JSON line (also written to ../out/<name>.json): errors, settle time, renderer / world / PLATEAU stats,
// real wire bytes per host, the versions of every local resource that was requested.
const fs = require('fs'), path = require('path');
const { start, GATE } = require('./g.js');
const a = process.argv.slice(2), has = (k) => a.includes(k), opt = (k, d) => { const i = a.indexOf(k); return i >= 0 ? a[i + 1] : d; };
const name = a[0], query = a[1] || 'autostart=1&nosave=1&q=mid';
(async () => {
  const H = await start({ mobile: has('--mobile'), live: has('--live'), nocache: has('--nocache') });
  const res = { name, query, mobile: has('--mobile') };
  const t0 = Date.now();
  try {
    await H.boot(query, 240000);
    res.bootS = +((Date.now() - t0) / 1000).toFixed(1);
    res.settleS = await H.settle(+opt('--wait', 300000), 8);
    res.stat = await H.stat();
    if (has('--yaws')) {
      let mc = 0, mt = 0;
      for (const yaw of [0, 1.5708, 3.1416, 4.7124]) {
        await H.page.evaluate((y) => { const f = window.__tw.followCam; f.yaw = y; if (f.snap) f.snap(); }, yaw);
        await H.page.waitForTimeout(1500);
        const s2 = await H.stat(); mc = Math.max(mc, s2.calls); mt = Math.max(mt, s2.tris);
      }
      res.maxCalls = mc; res.maxTris = mt;
    }
    res.ua = await H.page.evaluate(() => ({ lite: !!(window.__tw.plateau && window.__tw.plateau.lite), ls: Object.keys(localStorage), gl: window.__glLive(), workers: window.__workers.filter((w) => w.alive).map((w) => w.url), toast: [...document.querySelectorAll('#toasts .toast')].map((t) => t.textContent) }));
    if (has('--shot')) await H.shot(path.join(GATE, 'shots', name + '.png'));
  } catch (e) { res.fatal = e.message.slice(0, 300); try { await H.shot(path.join(GATE, 'shots', name + '_FATAL.png')); } catch (e2) { /* no page */ } }
  res.net = H.netMB();
  res.errors = H.log.errors; res.warns = H.log.warns; res.failed = H.log.failed; res.info = H.log.info;
  // versions of the local resources requested during the run
  const ver = {};
  for (const r of H.reqLog) { (ver[r.path] || (ver[r.path] = new Set())).add(r.query); }
  res.local = Object.fromEntries(Object.entries(ver).map(([k, v]) => [k, [...v]]));
  fs.writeFileSync(path.join(GATE, 'out', name + '.json'), JSON.stringify(res));
  const brief = { name, bootS: res.bootS, settleS: res.settleS, fatal: res.fatal, calls: res.stat && res.stat.calls, maxCalls: res.maxCalls, tris: res.stat && res.stat.tris, maxTris: res.maxTris, heapMB: res.stat && res.stat.heapMB, pl: res.stat && res.stat.pl, place: res.stat && (res.stat.ward + ' ' + res.stat.town), net: res.net, errors: res.errors.length, warns: res.warns.length, failed: res.failed.length };
  console.log(JSON.stringify(brief));
  if (res.errors.length) console.log('ERRORS', JSON.stringify(res.errors.slice(0, 6)));
  if (res.warns.length) console.log('WARNS', JSON.stringify(res.warns.slice(0, 6)));
  if (res.failed.length) console.log('FAILED', JSON.stringify(res.failed.slice(0, 6)));
  if (res.info.length) console.log('INFO', JSON.stringify(res.info.slice(0, 6)));
  await H.close();
})();
