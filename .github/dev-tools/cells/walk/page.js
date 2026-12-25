// page-side helpers of the review scripts: injected with page.evaluate(PAGE_HELP)
module.exports.PAGE_HELP = `(() => {
  const R = window.__rp, G = window.__tw;
  if (R.go) return;
  R.mb = (x) => +(x / 1048576).toFixed(1);
  R.snap = () => { const w = G.world, t = G.terrain, p = G.plateau, i = G.renderer.info, s = w.stats || {}, d = t && t.stats ? t.stats() : null; let ob = 0; G.scene.traverse(() => ob++);
    const q = {}; for (const c of w.cells.values()) q[c.terrainQuality] = (q[c.terrainQuality] || 0) + 1;
    const wk = {}; for (const k in R.w) wk[k] = [R.w[k].started - R.w[k].terminated, R.w[k].posted, R.w[k].got, R.w[k].errors];
    return { geos: i.memory.geometries, tex: i.memory.textures, progs: i.programs.length, calls: i.render.calls, tris: i.render.triangles, objs: ob, cells: w.cells.size, tiles: (w._tiles ? w._tiles.size : -1), q,
      buf: R.mb(R.gpu.buf), bufN: R.gpu.bufN, gtex: R.mb(R.gpu.tex), texN: R.gpu.texN,
      built: s.cellsBuilt, msTot: Math.round(s.buildMsTotal), msMax: Math.round(s.buildMsMax), step: s.stepMsMax ? +s.stepMsMax.toFixed(1) : null, ts: w.terrainStats ? Object.assign({}, w.terrainStats) : null,
      dem: d ? { tiles: d.tiles, base: d.baseTiles, mem: R.mb(d.memoryBytes), kb: Math.round(d.bytes / 1024), req: d.requests, load: d.loading, queued: d.queued, evicted: d.evicted, failed: d.failedTiles, dec: +d.decodeMs.toFixed(1), aborted: d.aborted } : null,
      pl: p && p.stats ? { tiles: p.tiles.size, tex: +p.stats.texMB.toFixed(1), raw: p.stats.rawMB != null ? +p.stats.rawMB.toFixed(1) : null, net: +(p.stats.netBytes / 1048576).toFixed(1), loaded: p.stats.loaded, rebuilt: p.stats.rebuilt, tris: p.stats.tris } : null,
      wk, cars: G.traffic ? G.traffic.cars.filter((c) => c.st !== 0).length : 0, peds: G.traffic ? G.traffic.peds.filter((c) => c.st !== 0).length : 0,
      sizes: { nCache: w._nCache ? w._nCache.size : null, rect: w._cellRectCache ? w._cellRectCache.size : null, demSince: w._demSince ? w._demSince.size : null, unsettled: w._unsettled ? w._unsettled.size : null, seats: G.props && G.props._seats ? G.props._seats.length : null, recs: G.props ? G.props.recs.size : null, pylons: G.props ? G.props.pylons.size : null, sig: G.props ? G.props.sigNodes.size : null, thash: G.traffic ? G.traffic._hash.size : null, segs: G.traffic ? G.traffic._cellSegs.size : null, mini: G.ui && G.ui.minimap && G.ui.minimap._cache ? G.ui.minimap._cache.size : null } }; };
  // runs along a line of world points at a given speed by the clock (forced = position set; steer = the game's own walk, steered by the camera)
  R.go = (pts, speed, mode) => { const acc = [0]; for (let i = 1; i < pts.length; i++) acc.push(acc[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
    const L = acc[acc.length - 1], w = G.world, log = R.run = { L, d: 0, done: false, frames: 0, notReady: 0, notReadyMs: 0, lowQ: 0, qmin: 9, jumps: [], below: 0, belowMax: 0, stuckMs: 0, stops: [], y0: 1e9, y1: -1e9 };
    const t0 = performance.now(); let last = t0, seg = 1, px = NaN, pz = NaN, py = NaN, cell = null, wasReady = true, st0 = 0;
    const at = (d) => { let i = 1; while (i < pts.length - 1 && acc[i] < d) i++; const f = Math.min(1, Math.max(0, (d - acc[i - 1]) / Math.max(1e-6, acc[i] - acc[i - 1]))); return { x: pts[i - 1].x + (pts[i].x - pts[i - 1].x) * f, z: pts[i - 1].z + (pts[i].z - pts[i - 1].z) * f, h: Math.atan2(pts[i].x - pts[i - 1].x, -(pts[i].z - pts[i - 1].z)) }; };
    if (mode === 'steer') { G.input._keys.add('KeyW'); if (speed > 2) G.input._keys.add('ShiftLeft'); }
    const f = () => { const t = performance.now(), dt = t - last; last = t; const P = G.player.pos;
      // what the last frame has drawn
      if (px === px) { const rdy = w.isReadyAt(P.x, P.z), q = w.surfaceQuality ? w.surfaceQuality(P.x, P.z) : 3, gy = G.player.groundY, ty = w.terrainY ? w.terrainY(P.x, P.z) : 0; log.frames++;
        if (!rdy) { log.notReady++; log.notReadyMs += dt; if (wasReady) { st0 = t; log.stops.push([Math.round(t - t0), Math.round(log.d), 0]); } else if (log.stops.length) log.stops[log.stops.length - 1][2] = Math.round(t - st0); } wasReady = rdy;
        if (rdy) { if (q < log.qmin) log.qmin = q; if (q < 3) log.lowQ++; if (gy < ty - 0.3) { log.below++; if (ty - gy > log.belowMax) log.belowMax = ty - gy; }
          const hd = Math.hypot(P.x - px, P.z - pz), dy = Math.abs(gy - py); if (dy > 0.35 + hd * 0.5) log.jumps.push([Math.round(log.d), +(gy - py).toFixed(2), +hd.toFixed(2), +P.x.toFixed(1), +P.z.toFixed(1)]);
          if (gy < log.y0) log.y0 = gy; if (gy > log.y1) log.y1 = gy; } }
      px = P.x; pz = P.z; py = G.player.groundY;
      if (mode === 'steer') { // steering point 6 m ahead of the projection on the line
        let bd = 1e9, bs = log.d; for (let s = Math.max(0, log.d - 5); s < Math.min(L, log.d + 25); s += 0.5) { const a = at(s), d = (a.x - P.x) ** 2 + (a.z - P.z) ** 2; if (d < bd) { bd = d; bs = s; } }
        log.d = bs; const a = at(Math.min(L, bs + 6)); G.followCam.yaw = Math.atan2(a.x - P.x, -(a.z - P.z)); if (G.player.speed < 0.3) log.stuckMs += dt; if (bs >= L - 1) log.done = true;
      } else { log.d = Math.min(L, (t - t0) / 1000 * speed); const a = at(log.d); P.x = a.x; P.z = a.z; G.player.heading = a.h; G.followCam.yaw = a.h; if (log.d >= L) log.done = true; }
      log.ms = Math.round(t - t0);
      if (log.done || log.stop) { G.input._keys.clear(); log.done = true; return; }
      requestAnimationFrame(f); };
    requestAnimationFrame(f); return L; };
  R.pct = (a, p) => { if (!a.length) return 0; const b = a.slice().sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(b.length * p))]; };
  R.sum = () => { const fr = R.fr.map((e) => e[1]), o = { frames: { n: fr.length, p50: R.pct(fr, 0.5), p95: R.pct(fr, 0.95), p99: R.pct(fr, 0.99), max: Math.max(0, ...fr), over33: fr.filter((x) => x > 33).length, over50: fr.filter((x) => x > 50).length, over100: fr.filter((x) => x > 100).length }, lt: { n: R.lt.length, sum: R.lt.reduce((x, y) => x + y[1], 0), max: R.lt.reduce((x, y) => Math.max(x, y[1]), 0), top: R.lt.slice().sort((a, b) => b[1] - a[1]).slice(0, 8) }, mod: {} };
    for (const k in R.mod) { const m = R.mod[k]; o.mod[k] = { n: m.n, avg: +(m.sum / Math.max(1, m.n)).toFixed(2), max: +m.max.toFixed(1), over: m.over.length, top: m.over.slice().sort((a, b) => b[1] - a[1]).slice(0, 5) }; } return o; };
})()`;
module.exports.PATHS = {
  ginza: [[35.67010, 139.76345], [35.67460, 139.76905]],
  shibuya: [[35.65950, 139.70050], [35.66150, 139.70110], [35.66480, 139.70290]],
  marunouchi: [[35.68140, 139.76555], [35.67620, 139.76230]],
  hachioji: [[35.65570, 139.33900], [35.65850, 139.33400], [35.66030, 139.33050]],
  takao: [[35.63230, 139.26990], [35.63420, 139.27560], [35.63620, 139.28230]],
  okutama: [[35.80920, 139.09680], [35.80780, 139.10350]],
  setagaya: [[35.64650, 139.65300], [35.64400, 139.65900]],
};
