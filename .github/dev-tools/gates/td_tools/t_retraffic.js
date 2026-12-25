// Traffic while cells are built again (elevation host down, then back): does everybody go on, on the new surface, in the very
// next step?  Also: nothing left that points to a cell that is gone.
// usage: node t_retraffic.js <place> [--mobile] [--q mid]
const { G, args, place } = require('./lib.js');
const o = args(process.argv);
const HOOK = `(() => { const G = window.__tw, w = G.world, T = G.traffic, R = window.__re = { rebuilds: 0, cars: 0, carsKept: 0, carsGone: [], peds: 0, pedsKept: 0, pedsGone: [], trains: 0, trainsKept: 0, worstCar: 0, worstPed: 0, worstTrain: 0, jump: 0, maxDy: 0 };
  let wait = null; const inCell = (s, c) => !!s && s.cell === c;
  w.onCellDisposed((c) => { if (!c.next) return; R.rebuilds++; if (!wait) wait = { cars: new Map(), peds: new Map(), trains: new Map() };
    for (const k of T.cars) if (k.st && (inCell(k.seg, c))) wait.cars.set(k, { x: k.x, z: k.z, y: k.y, st: k.st, sc: k.scale, nm: k.seg.cls + ':' + (k.seg.road.name || '') });
    for (const k of T.peds) if (k.st && inCell(k.seg, c)) wait.peds.set(k, { x: k.x, z: k.z, y: k.gy, st: k.st, nm: k.seg.cls + ':' + k.seg.sub });
    for (const t of T.trains) if (t.on) for (let j = 0; j < t.n; j++) if (inCell(t.cSeg[j], c)) wait.trains.set(t, { T: t.T }); });
  const up = T.update.bind(T);
  T.update = (dt) => { const q = wait; wait = null; up(dt); if (!q) return;
    for (const [k, b] of q.cars) { R.cars++; if (!k.st || !k.seg || !k.seg.alive || Math.hypot(k.x - b.x, k.z - b.z) > 3) { R.carsGone.push([b.nm, b.x.toFixed(1), b.z.toFixed(1), 'st ' + b.st + '>' + k.st]); continue; } R.carsKept++;
      if (k.seg.dh === null && !(k.seg.on && k.seg.on[k.i])) { const ty = (T._axle(k, 0, 0), T._hl), e = Math.abs(k.y - k.res - (T._hl + T._hr) / 2); if (e > R.worstCar && k.scale > 0.5) R.worstCar = e; } R.maxDy = Math.max(R.maxDy, Math.abs(k.y - b.y)); if (Math.abs(k.res) > R.jump) R.jump = Math.abs(k.res); }
    for (const [k, b] of q.peds) { R.peds++; if (!k.st || !k.seg || !k.seg.alive || Math.hypot(k.x - b.x, k.z - b.z) > 3) { R.pedsGone.push([b.nm, b.x.toFixed(1), b.z.toFixed(1), 'st ' + b.st + '>' + k.st]); continue; } R.pedsKept++;
      const f = w.floorY(k.x, k.z, k.fy), e = Math.abs(k.gy - f - k.k); if (e > R.worstPed) R.worstPed = e; }
    for (const [t, b] of q.trains) { R.trains++; if (!t.on || Math.abs(t.T - b.T) > 5) continue; R.trainsKept++; for (let m = Math.max(1, t.T - t.ncars * t.clen); m < t.T; m += 9) { T._onRails(t, m); const s = t.cSeg[T._sj]; if (!s.dh) continue; let at = NaN; const j = T._sj; const u = Math.max(0, Math.min(s.len, t.cA[j] + t.cDir[j] * (m - t.cD[j]))); let a = 0; while (a < s.ds.length - 2 && s.ds[a + 1] < u) a++; at = s.dh[a] + (s.dh[a + 1] - s.dh[a]) * (u - s.ds[a]) / (s.ds[a + 1] - s.ds[a] || 1); const e = Math.abs(T._sy - at); if (e > R.worstTrain) R.worstTrain = e; } }
  };
})()`;
const LEFT = `(() => { const G = window.__tw, w = G.world, T = G.traffic; let deadHash = 0, hash = 0, deadSegs = 0, deadRefs = 0, foreign = 0; for (const b of T._hash.values()) for (let k = 0; k < b.length; k += 2) { hash++; if (!b[k].alive) deadHash++; }
  for (const k of ['veh', 'ped', 'rail']) for (const s of T.segs[k]) { if (!s.alive) deadSegs++; if (w.cells.get(s.cell.key) !== s.cell) foreign++; }
  for (const c of T.cars) for (const s of [c.seg, c.pSeg, c.nSeg]) if (s && !s.alive) deadRefs++; for (const p of T.peds) if (p.seg && !p.seg.alive) deadRefs++; for (const t of T.trains) for (const s of t.cSeg) if (s && !s.alive) deadRefs++;
  const q = {}; for (const c of w.cells.values()) q[c.terrainQuality] = (q[c.terrainQuality] || 0) + 1;
  return { quality: q, rebuilds: w.terrainStats.rebuilds, cells: w.cells.size, cellSegs: T._cellSegs.size, hash, deadHash, segs: [T.segs.veh.length, T.segs.ped.length, T.segs.rail.length], deadSegs, foreign, deadRefs, cars: T.cars.filter((c) => c.st).length, peds: T.peds.filter((c) => c.st).length, trains: T.trains.filter((c) => c.on).length, geos: G.renderer.info.memory.geometries }; })()`;
(async () => {
  const [lat, lon] = place(o.pos[0]), q = `autostart=1&nosave=1&q=${o.opt('q', 'high')}&plateau=0&lat=${lat}&lon=${lon}`;
  const H = await G.start({ mobile: o.flag('mobile') });
  H.fail(/cyberjapandata\.gsi\.go\.jp/, 'abort');
  try {
    await H.boot(q, 200000); await H.page.waitForTimeout(6000);
    await H.page.evaluate(HOOK);
    // (traffic goes on much faster than the software renderer draws: more of it is on its way when the cells change)
    await H.page.evaluate(() => { const T = window.__tw.traffic; for (let i = 0; i < 1500; i++) T.update(1 / 30); });
    console.log(o.pos[0], 'host down', JSON.stringify(await H.page.evaluate(LEFT)));
    H.clearFails('answer');
    let last = '', stable = 0;
    for (let k = 0; k < 80 && stable < 4; k++) { await H.page.waitForTimeout(3000); const s = await H.page.evaluate(LEFT), key = JSON.stringify([s.quality, s.rebuilds]); if (key === last) { if (s.quality['3'] === s.cells) stable++; } else { stable = 0; last = key; } }
    console.log(o.pos[0], 'host back', JSON.stringify(await H.page.evaluate(LEFT)));
    const R = await H.page.evaluate(() => window.__re);
    console.log(o.pos[0], JSON.stringify(R, (k, v) => typeof v === 'number' ? +v.toFixed(4) : Array.isArray(v) && v.length > 12 ? v.slice(0, 12).concat('… ' + v.length) : v));
    console.log(o.pos[0], 'errors', H.errs().length, H.errs().slice(0, 3).join(' | '), 'warnings', H.log.warns.length);
  } catch (e) { console.log('FAILED', e.stack, H.errs().slice(0, 4).join('\n')); }
  await H.close();
})();
