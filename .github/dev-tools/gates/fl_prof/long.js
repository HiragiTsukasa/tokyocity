// long session: walk 1 km, 10 travels (5 places twice), 2 train rides. node long.js --dev iphone|saveroff|desktop --q mid [--walk 1000] [--places a,b,c,d,e] [--rides 1]
const G = require('./h.js'), { PAGE_HELP, PATHS } = require('./page.js'), PL = require('./places.js');
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
const NM = (h) => /127\.0/.test(h) ? 'site' : /openfree/.test(h) ? 'map' : /gsi/.test(h) ? 'gsi' : /plateau/.test(h) ? 'plateau' : h;
(async () => {
  const dev = opt('dev', 'iphone'), q = opt('q', 'mid'), mobile = dev !== 'desktop', cpu = +opt('cpu', 1);
  const H = await G.start({ mobile, dpr: 1 }), pg = H.page; let last = {};
  const sample = async (label, extra = {}) => {
    await pg.waitForTimeout(800);
    const s = await pg.evaluate(() => { const R = window.__rp, s = R.snap(), o = R.sum(); s.lt = o.lt; s.frames = o.frames; s.mod = o.mod; R.modReset(); return s; });
    await H.gc(); await H.gc(); await H.gc();
    const hu = await H.cdp.send('Runtime.getHeapUsage'), m = Object.fromEntries((await H.cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
    const net = H.netMB().hosts, dn = {}; for (const h in net) { const d = net[h].wireMB - (last[h] || 0); if (d > 0.001) dn[NM(h)] = +d.toFixed(2); last[h] = net[h].wireMB; }
    const proc = await H.procs(); let wh = null; try { wh = await H.workerHeaps(); } catch (e) { wh = e.message; }
    const r = Object.assign({ label, proc, wh, heap: +(hu.usedSize / 1048576).toFixed(1), backing: +(hu.backingStorageSize / 1048576).toFixed(1), nodes: m.Nodes, listeners: m.JSEventListeners, net: dn }, extra, s);
    console.log(JSON.stringify(r)); return r;
  };
  try {
    const st = PATHS.marunouchi[0];
    await H.boot(`autostart=1&nosave=1&q=${q}&lat=${st[0]}&lon=${st[1]}${dev === 'saveroff' ? '&lite=0' : ''}`, 240000);
    const s0 = await H.settle(240000, 4);
    await pg.evaluate(PAGE_HELP); await pg.evaluate(() => { window.__rp.watch(); window.__rp.modReset(); window.__rp.keepFr = true; });
    if (cpu > 1) await H.cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
    await sample('start', { settle: s0 });
    const walk = +opt('walk', 1000);
    if (walk > 0) {
      // out and back along the street in front of the station
      await pg.evaluate(async ([P, half]) => { const g = await import('./js/geo.js?' + (globalThis.VQ || 'v=4')); const A = g.lonLatToWorld(P[0][1], P[0][0]), B = g.lonLatToWorld(P[1][1], P[1][0]), L = Math.hypot(B.x - A.x, B.z - A.z), C = { x: A.x + (B.x - A.x) / L * half, z: A.z + (B.z - A.z) / L * half }; window.__rp.go([{ x: A.x, z: A.z }, C, { x: A.x, z: A.z }], 4.2, 'forced'); }, [PATHS.marunouchi, walk / 2]);
      await pg.waitForFunction(() => window.__rp.run.done, null, { timeout: 560000, polling: 500 });
      const run = await pg.evaluate(() => window.__rp.run); const s = await H.settle(240000, 4);
      await sample('walked ' + walk, { settle: s, run: { notReady: run.notReady, notReadyMs: Math.round(run.notReadyMs), lowQ: run.lowQ, qmin: run.qmin, jumps: run.jumps.length, below: run.below, frames: run.frames } });
    }
    const places = opt('places', 'shibuya,hachioji,ginza,okutama,tokyo').split(',');
    for (let round = 1; round <= +opt('rounds', 2); round++) for (const p of places) {
      const [lat, lon] = PL[p]; const t0 = Date.now();
      const ok = await pg.evaluate(async ([lat, lon]) => { const g = await import('./js/geo.js?' + (globalThis.VQ || 'v=4')), w = g.lonLatToWorld(lon, lat); return window.__tw.ui.travelToPoint({ x: w.x, z: w.z }); }, [lat, lon]);
      const ms = Date.now() - t0, s = await H.settle(240000, 4);
      await sample(`travel ${round} ${p}`, { ok, ms, settle: s });
    }
    if (opt('rides', '1') === '1') {
      // two rides through the game's own function (the panel only picks line and destination)
      for (const [line, from, to] of [['丸ノ内線', '東京', '赤坂見附'], ['銀座線', '赤坂見附', '渋谷']]) {
        const t0 = Date.now();
        const ok = await pg.evaluate(async ([line, from, to]) => { const G = window.__tw, r = G.rail, L = r.lines.find((l) => l.name.indexOf(line) >= 0 && l.stations.some((s) => r.byId(s).name === from) && l.stations.some((s) => r.byId(s).name === to)); if (!L) return 'no line'; const i = L.stations.findIndex((s) => r.byId(s).name === from), j = L.stations.findIndex((s) => r.byId(s).name === to); await G.ui._ride(L, i, j); return G.player.pos.x + ',' + G.player.pos.z; }, [line, from, to]);
        const ms = Date.now() - t0, s = await H.settle(240000, 4);
        await sample(`ride ${line} ${from}-${to}`, { ok, ms, settle: s });
      }
    }
    console.log(JSON.stringify({ label: 'end', errors: H.errs().slice(0, 6), nerr: H.errs().length, warns: H.log.warns.slice(0, 5), failed: H.log.failed.slice(0, 4), miss: H.netMB().miss }));
  } catch (e) { console.log(JSON.stringify({ label: 'FAILED', m: e.message.slice(0, 500), errors: H.errs().slice(0, 4) })); }
  await H.close(); process.exit(0);
})();
