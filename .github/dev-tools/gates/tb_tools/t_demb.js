// Elevation host down / slow / recovering WITH real buildings on.
// While the host fails: real buildings are shown and stand on the ground that is drawn (stand-in rule), nothing floats.
// After it recovers: every frame is watched until all ground is final:
//   late     buildings standing on ground that was replaced in a frame and not seated again before that frame was drawn
//   moves    frames in which buildings moved, most buildings moved in one frame
//   frames   longest gap between frames, longest update of the real-building layer
//   net      PLATEAU bytes and tiles before / after (nothing is downloaded again), geometries / textures (no leak)
// usage: node t_demb.js <name> <place|lat,lon> <abort|500|hang> [recoverAfterMs=8000] [--q mid] [--desktop]
const { start, checker } = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
const P = require('/tmp/claude-0/s/543019230490/scratchpad/tg/tools/places.js');
const a = process.argv.slice(2), name = a[0], place = a[1], mode = a[2] || 'abort', rec = +(a[3] && !a[3].startsWith('--') ? a[3] : 8000);
const opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
const SNAP = `(() => { const G = window.__tw, w = G.world, t = G.terrain, pl = G.plateau, q = {}; let cells = 0; for (const c of w.cells.values()) { cells++; q[c.terrainQuality] = (q[c.terrainQuality] || 0) + 1; }
  const S = pl.stats, i = G.renderer.info;
  // how the shown buildings meet the ground that is drawn now: floor − lowest drawn ground along the walls (fresh), per building
  let n = 0, fl = 0, deep = 0, maxUp = 0, standIn = 0;
  for (const tl of pl._shown) { const B = tl.bld, sg = tl.segs; if (!tl.seat) continue;
    for (let b = 0; b < B.length / 12; b++) { const o = b * 12; if (B[o + 4] < 2.2 || !B[o + 9]) continue; let lo = Infinity;
      for (let k = B[o + 8], e = k + B[o + 9]; k < e; k++) for (const f of [0, 0.5, 1]) { const x = sg[k * 4] + (sg[k * 4 + 2] - sg[k * 4]) * f + tl.ox, z = sg[k * 4 + 1] + (sg[k * 4 + 3] - sg[k * 4 + 1]) * f + tl.oz, c = w.cellAt(x, z); if (c) { const y = c.lat.heightAt(x, z); if (y < lo) lo = y; } }
      if (lo === Infinity) continue; n++; const up = tl.seat[b] - lo; if (tl.how[b] === 3) { standIn++; if (up > 0.12) fl++; if (up < -0.12) deep++; if (Math.abs(up) > maxUp) maxUp = Math.abs(up); } } }
  return { cells, q, rebuilds: w.terrainStats.rebuilds, loading: w.status.loading, demTiles: t.stats().tiles, online: t.online, tiles: pl._shown.length, plLoaded: S.loaded, plRebuilt: S.rebuilt, plFailed: S.failed, netMB: +(S.netBytes / 1048576).toFixed(2), seating: pl.seating(), onGround: n, standIn, standInFloating: fl, standInDeep: deep, standInMaxOff: +maxUp.toFixed(2), reseats: S.reseats, moved: S.moved, geos: i.memory.geometries, tex: i.memory.textures, dirty: pl._seatDirty.size, skirts: S.skirts, cut: S.skirtCut, heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null }; })()`;
(async () => {
  const [lat, lon] = P[place] || place.split(',').map(Number);
  const H = await start({ mobile: !a.includes('--desktop') });
  const C = checker('elevation-host-' + mode + '-' + name);
  const rule = H.fail(/cyberjapandata\.gsi\.go\.jp/, mode);
  const t0 = Date.now(), T = () => ((Date.now() - t0) / 1000).toFixed(1) + 's';
  try {
    await H.boot(`autostart=1&nosave=1&q=${opt('q', 'mid')}&plateau=1&lite=0&lat=${lat}&lon=${lon}`, 180000);
    C.note('walkable after', T());
    // wait for the real buildings while the host fails
    for (let k = 0; k < 40; k++) { await H.page.waitForTimeout(1500); const s = await H.page.evaluate(() => { const p = window.__tw.plateau; return { n: p._shown.length, load: p.status.loading, q: p._queue.length }; }); if (s.n > 4 && !s.load && !s.q && k > 3) break; }
    const s1 = await H.page.evaluate(SNAP);
    C.note('while the host fails (' + T() + ', rule hits ' + rule.hits + ')', s1);
    C.ok(s1.tiles > 0 && s1.seating.buildings > 50, 'real buildings are shown although the elevation host fails', { tiles: s1.tiles, buildings: s1.seating.buildings });
    C.ok(s1.seating.atTrue + s1.seating.moved === 0 || s1.q['3'] > 0, 'on stand-in ground no building is placed by elevation data', s1.seating);
    C.ok(s1.standInFloating === 0, 'no building floats above the stand-in ground', { floating: s1.standInFloating, deep: s1.standInDeep, maxOff: s1.standInMaxOff, of: s1.standIn });
    await H.shot('/tmp/claude-0/s/543019230490/scratchpad/tb/shots/demb_' + name + '_' + mode + '_fail.png');
    // watch every frame from now on
    await H.page.evaluate(() => {
      const G = window.__tw, pl = G.plateau, w = G.world, R = window.__rec = { frames: 0, gapMax: 0, gaps: [], updMax: 0, late: 0, lateMax: 0, moveFrames: 0, movedMax: 0, rebuiltCells: 0, lastMoved: pl.stats.moved, urgentMs: 0 };
      let fresh = [];
      w.onCellBuilt((c) => { if (c.rebuilt) { fresh.push(c); R.rebuiltCells++; } });
      const up = pl.update.bind(pl);
      pl.update = (x, z) => {
        const t0 = performance.now(); up(x, z); const d = performance.now() - t0; if (d > R.updMax) R.updMax = d;
        // buildings on ground replaced in this frame must have been seated again by now
        if (fresh.length) {
          let late = 0;
          for (const t of pl._shown) { if (!t.sd) continue; const B = t.bld; for (let i = 0, o = 0; o < B.length; o += 12, i++) { if (!t.sd[i]) continue; for (const c of fresh) if (B[o + 2] >= c.x0 && B[o] <= c.x1 && B[o + 3] >= c.z0 && B[o + 1] <= c.z1) { late++; break; } } }
          if (late) { R.late++; if (late > R.lateMax) R.lateMax = late; }
          fresh = [];
        }
        const mv = pl.stats.moved - R.lastMoved; R.lastMoved = pl.stats.moved;
        if (mv > 0) { R.moveFrames++; if (mv > R.movedMax) R.movedMax = mv; }
      };
      let last = performance.now(); const tick = (t) => { const g = t - last; last = t; R.frames++; R.gaps.push(g); if (g > R.gapMax) R.gapMax = g; requestAnimationFrame(tick); }; requestAnimationFrame(tick);
    });
    await H.page.waitForTimeout(rec);
    const before = await H.page.evaluate(SNAP);
    H.clearFails('answer');
    C.note('host back at', T());
    let s2 = null, last = '';
    for (let k = 0; k < 40; k++) {
      await H.page.waitForTimeout(3000);
      s2 = await H.page.evaluate(SNAP);
      const key = JSON.stringify([s2.q, s2.rebuilds, s2.seating.standIn]);
      if (key !== last) { console.log('   ', T(), JSON.stringify({ q: s2.q, rebuilds: s2.rebuilds, seating: s2.seating, dirty: s2.dirty })); last = key; }
      if (Object.keys(s2.q).length === 1 && s2.q['3'] && s2.loading === 0 && s2.dirty === 0 && s2.seating.standIn === 0 && k > 2) break;
    }
    await H.page.waitForTimeout(2500);
    s2 = await H.page.evaluate(SNAP);
    const R = await H.page.evaluate(() => { const R = window.__rec, g = R.gaps.slice().sort((a, b) => b - a); return { frames: R.frames, gapMax: Math.round(R.gapMax), gapP95: Math.round(g[Math.floor(g.length * 0.05)]), gapMed: Math.round(g[g.length >> 1]), updMax: +R.updMax.toFixed(1), late: R.late, lateMax: R.lateMax, moveFrames: R.moveFrames, movedMax: R.movedMax, rebuiltCells: R.rebuiltCells, seatNow: +window.__tw.plateau.stats.msSeatNow.toFixed(1), seatSlice: +window.__tw.plateau.stats.msSeatSlice.toFixed(1) }; });
    C.note('after recovery (' + T() + ')', s2);
    C.note('frames while recovering', R);
    C.ok(Object.keys(s2.q).length === 1 && !!s2.q['3'], 'all ground is final after the host is back', s2.q);
    C.ok(s2.seating.standIn === 0 && s2.dirty === 0, 'no building is left on stand-in ground', s2.seating);
    C.ok(R.late === 0, 'buildings on replaced ground were seated again in the same frame, every time', { framesLate: R.late, most: R.lateMax, cellsRebuilt: R.rebuiltCells });
    C.ok(s2.plLoaded === before.plLoaded && s2.plRebuilt === before.plRebuilt && Math.abs(s2.netMB - before.netMB) < 0.01, 'no real-building tile was loaded or downloaded again', { before: [before.plLoaded, before.plRebuilt, before.netMB], after: [s2.plLoaded, s2.plRebuilt, s2.netMB] });
    C.ok(s2.cut === 0, 'room for every foundation wall', { skirts: s2.skirts, cut: s2.cut });
    C.note('geometries / textures before → after', [before.geos, before.tex, s2.geos, s2.tex]);
    // from scratch
    const again = await H.page.evaluate(() => { const pl = window.__tw.plateau; let ch = 0, n = 0; for (const t of pl._shown) { const b = Float32Array.from(t.seat); t.sd.fill(1); pl._seat(t, false, 0); for (let i = 0; i < b.length; i++) { n++; if (Math.abs(b[i] - t.seat[i]) > 0.005) ch++; } } return { n, ch }; });
    C.ok(again.ch === 0, 'seating every building again from scratch changes nothing', again);
    await H.shot('/tmp/claude-0/s/543019230490/scratchpad/tb/shots/demb_' + name + '_' + mode + '_back.png');
  } catch (e) { C.ok(false, 'exception: ' + e.message.slice(0, 300)); }
  C.ok(H.log.errors.length === 0, 'no console / page errors', H.log.errors.slice(0, 5));
  C.note('warnings', [...new Set(H.log.warns.map((e) => e.slice(0, 100)))].slice(0, 4));
  const res = C.done();
  await H.close();
  process.exit(res.fail ? 1 : 0);
})();
