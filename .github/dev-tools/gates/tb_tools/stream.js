// Streaming load: boot, settle, then move the player 20 m/s along a line for 30 s (new map cells and real-building
// tiles keep arriving) and record main-thread work: long tasks (Long Tasks API, ≥ 50 ms), frame gaps, the longest
// apply / upkeep step of the real-building layer, worker time per tile. Works on any checkout (ROOT=… node stream.js).
// usage: node stream.js <place> [--q mid] [--mobile] [--lite 0|1] [--dir deg] [--secs 30] [--speed 20] [--plateau 1]
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('/tmp/claude-0/s/543019230490/scratchpad/tg/tools/places.js');
const a = process.argv.slice(2), place = a[0];
const opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
(async () => {
  const [lat, lon] = P[place] || place.split(',').map(Number);
  const H = await G.start({ mobile: a.includes('--mobile'), init: `window.__lt = []; try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__lt.push([Math.round(e.startTime), Math.round(e.duration)]); }).observe({ entryTypes: ['longtask'] }); } catch (e) {}` });
  try {
    const lite = opt('lite', null);
    await H.boot(`autostart=1&nosave=1&q=${opt('q', 'mid')}&plateau=${opt('plateau', '1')}&lat=${lat}&lon=${lon}` + (lite != null ? '&lite=' + lite : ''), 300000);
    const settle = await H.settle(300000, 5);
    await H.page.waitForTimeout(1500);
    const st0 = await H.stat();
    const boot = await H.page.evaluate(() => { const p = window.__tw.plateau, S = p.stats, lt = window.__lt.map((e) => e[1]).sort((a, b) => b - a); const r = { longTasks: lt.length, longest: lt.slice(0, 5), msApplyMax: +S.msApplyMax.toFixed(1), msUpkeepMax: +S.msUpkeepMax.toFixed(1), loaded: S.loaded, msBuild: Math.round(S.msBuild), msDraco: Math.round(S.msDraco), msFetch: Math.round(S.msFetch), msSeat: S.msSeat != null ? Math.round(S.msSeat) : null, msSeatMax: S.msSeatMax != null ? +S.msSeatMax.toFixed(1) : null };
      S.msApplyMax = 0; S.msUpkeepMax = 0; if (S.msSeatMax != null) S.msSeatMax = S.msSeatFirst = S.msSeatSlice = S.msSeatNow = 0; window.__lt.length = 0;
      // frame gaps from now on
      window.__gaps = []; let last = performance.now(); const tick = (t) => { window.__gaps.push(t - last); last = t; requestAnimationFrame(tick); }; requestAnimationFrame(tick);
      return r; });
    const secs = +opt('secs', 30), speed = +opt('speed', 20), dir = +opt('dir', 90) * Math.PI / 180;
    const t0 = Date.now();
    await H.page.evaluate(([secs, speed, dir]) => new Promise((res) => {
      const G = window.__tw, pl = G.player, x0 = pl.pos.x, z0 = pl.pos.z, T0 = performance.now(), dx = Math.sin(dir), dz = -Math.cos(dir);
      const iv = setInterval(() => {
        const s = (performance.now() - T0) / 1000;
        if (s >= secs) { clearInterval(iv); res(); return; }
        let x = x0 + dx * speed * s, z = z0 + dz * speed * s;
        const q = G.world.collide ? G.world.collide(x, z, 0.35) : null; if (q) { x = q.x; z = q.z; }
        pl.teleport(x, z, dir); if (G.followCam.snap) { G.followCam.yaw = dir; }
      }, 250);
    }), [secs, speed, dir]);
    await H.page.waitForTimeout(4000);
    const r = await H.page.evaluate(() => { const p = window.__tw.plateau, S = p.stats, lt = window.__lt.map((e) => e[1]).sort((a, b) => b - a), g = window.__gaps.slice().sort((a, b) => b - a);
      const f = (v) => (v != null ? +v.toFixed(1) : null);
      return { longTasks: lt.length, longest: lt.slice(0, 6), frames: g.length, gapMax: Math.round(g[0]), gapP99: Math.round(g[Math.floor(g.length * 0.01)]), gapMed: Math.round(g[g.length >> 1]), msApplyMax: f(S.msApplyMax), msUpkeepMax: f(S.msUpkeepMax), loaded: S.loaded, rebuilt: S.rebuilt, disposed: S.disposed, msBuild: Math.round(S.msBuild), msDraco: Math.round(S.msDraco),
        seatMax: f(S.msSeatMax), seatFirst: f(S.msSeatFirst), seatSlice: f(S.msSeatSlice), seatNow: f(S.msSeatNow), reseats: S.reseats, kept: S.seatsKept, reopened: S.reopened, seating: p.seating ? p.seating() : null }; });
    const st1 = await H.stat();
    console.log(JSON.stringify({ place, root: process.env.ROOT || 'work', q: opt('q', 'mid'), mobile: a.includes('--mobile'), settle, boot: Object.assign(boot, { calls: st0.calls, tris: st0.tris, heapMB: st0.heapMB, tiles: st0.pl && st0.pl.shown, workerMsPerTile: boot.loaded ? +((boot.msBuild + boot.msDraco) / boot.loaded).toFixed(1) : null }), stream: Object.assign(r, { workerMsPerTile: r.loaded ? +((r.msBuild + r.msDraco) / r.loaded).toFixed(1) : null, heapMB: st1.heapMB, calls: st1.calls, tris: st1.tris }), errors: H.errs().length, err: H.errs().slice(0, 3) }));
  } catch (e) { console.log(place, 'FAILED', e.message, H.errs().slice(0, 3).join(' | ')); }
  await H.close();
})();
