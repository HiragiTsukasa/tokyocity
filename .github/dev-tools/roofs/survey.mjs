// The survey: every real model that the game opens below (js/plateau.js: t.cv ≥ 2) around a list of places, with what
// the model is (size, heights, roof form) and what the map has under it (tracks, platforms, streets, buildings).
//   node survey.mjs <places.json> <first> <count> [out.ndjson]      places: [{ id, name, lat, lon }]
// One line per model is appended to the output (default: <scratch>/roofs/out/survey.ndjson); a line { place, done } closes
// a place, so a run can be repeated: places that are done are skipped. Run in parts (a few places per process).
import fs from 'fs';
import { bench, ROOT, OUT, VQ } from './rig.mjs';
const { stamp, fill, rasterize } = await import(ROOT + '/js/cutout.js?' + VQ);
const [, , listFile, first = '0', count = '4', outFile = OUT + 'survey.ndjson'] = process.argv;
const places = JSON.parse(fs.readFileSync(listFile, 'utf8')).slice(+first, +first + +count);
const done = new Set();
if (fs.existsSync(outFile)) for (const l of fs.readFileSync(outFile, 'utf8').split('\n')) { if (!l) continue; try { const r = JSON.parse(l); if (r.done) done.add(r.place); } catch (e) { } }
const sets = new Map(JSON.parse(fs.readFileSync(ROOT + '/data/plateau.json', 'utf8')).sets.map((s) => [s.c, s]));
const STREET = 1, TRACKS = 2, CARRIAGE = 4, FOOTWAY = 8, TRACKBED = 16, HOUSE = 32, PLAT = 64;
const r1 = (v) => Math.round(v * 10) / 10;

for (const P of places) {
  if (done.has(P.id)) continue;
  const t0 = Date.now(), B = await bench({ lat: P.lat, lon: P.lon, R: P.R || 300, pr: P.pr || 260 }), { pl, W, geo, X, Z } = B, rows = [];
  for (const t of pl._shown) {
    if (!t.cv || !t.cut) continue;
    const ways = pl._ways(t), set = sets.get(t.key.split(':')[0]);
    for (const [i, C] of t.cut) {
      const Bd = t.bld, o = i * 12, bx0 = Bd[o], bz0 = Bd[o + 1], bx1 = Bd[o + 2], bz1 = Bd[o + 3], cx = (bx0 + bx1) / 2, cz = (bz0 + bz1) / 2;
      if (Math.hypot(Math.max(bx0 - X, 0, X - bx1), Math.max(bz0 - Z, 0, Z - bz1)) > (P.pr || 260)) continue;
      const seat = t.seat ? t.seat[i] : 0, dip = t.dip ? t.dip[i] : 0;
      if (C.lifts) pl._lower(t, i, C);
      // the triangles of the model as they are (tile coordinates): footprint from above, roofs and walls
      const all = []; let aUp = 0, aFlat = 0, yUpLo = Infinity, yUpHi = -Infinity, sUp = 0, aDown = 0, aWall = 0, nTri = 0, yLo = Infinity;
      for (let k = 0; k < t.meshes.length; k++) {
        const Xk = pl._tris(t, k), Pk = t.meshes[k].geometry.attributes.position.array;
        const I = t.cv[i] >= 3 && t.meshes[k].geometry.index ? t.meshes[k].geometry.index.array : Xk.I;
        for (let u = Xk.off[i]; u < Xk.off[i + 1]; u++) {
          const f = Xk.list[u] * 3, a = (I ? I[f] : f) * 3, b = (I ? I[f + 1] : f + 1) * 3, c = (I ? I[f + 2] : f + 2) * 3;
          const ux = Pk[b] - Pk[a], uy = Pk[b + 1] - Pk[a + 1], uz = Pk[b + 2] - Pk[a + 2], vx = Pk[c] - Pk[a], vy = Pk[c + 1] - Pk[a + 1], vz = Pk[c + 2] - Pk[a + 2];
          const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, s = Math.sqrt(nx * nx + ny * ny + nz * nz) * 0.5;
          if (!(s > 1e-6)) continue;
          nTri++; all.push(Pk[a], Pk[a + 2], Pk[b], Pk[b + 2], Pk[c], Pk[c + 2]);
          const y1 = Math.min(Pk[a + 1], Pk[b + 1], Pk[c + 1]) - seat, y2 = Math.max(Pk[a + 1], Pk[b + 1], Pk[c + 1]) - seat, ym = (Pk[a + 1] + Pk[b + 1] + Pk[c + 1]) / 3 - seat;
          if (y1 < yLo) yLo = y1;
          if (ny > 0.7 * s) { const ar = ny / 2; aUp += ar; sUp += ar * ym; if (y2 - y1 < 0.05) aFlat += ar; if (y1 < yUpLo) yUpLo = y1; if (y2 > yUpHi) yUpHi = y2; }
          else if (ny < -0.7 * s) aDown += -ny / 2; else aWall += s;
        }
      }
      // a window over the model, 1 m cells, world coordinates
      const res = 1, pad = 4, w = { x0: Math.floor(bx0) - pad, z0: Math.floor(bz0) - pad, res, nx: Math.ceil(bx1 - bx0) + 2 * pad + 1, nz: Math.ceil(bz1 - bz0) + 2 * pad + 1 }, N = w.nx * w.nz;
      if (N > 4e6) continue;
      const own = new Uint8Array(N), F = new Uint8Array(N);
      rasterize(own, { ...w, x0: w.x0 - t.ox, z0: w.z0 - t.oz }, new Float64Array(all), 1);
      const near = [], tr = [], st = [];
      let tdx = 0, tdz = 0;
      for (let k = 0; k < ways.length; k += 7) {
        const hw = ways[k + 4], ax = ways[k], az = ways[k + 1], ex = ways[k + 2], ez = ways[k + 3], kind = ways[k + 5];
        if (Math.max(ax, ex) < bx0 - hw - 6 || Math.min(ax, ex) > bx1 + hw + 6 || Math.max(az, ez) < bz0 - hw - 6 || Math.min(az, ez) > bz1 + hw + 6) continue;
        stamp(F, w, ax, az, ex, ez, hw, kind === 1 ? TRACKS : kind === 2 ? FOOTWAY : STREET);
        if (kind === 0) stamp(F, w, ax, az, ex, ez, ways[k + 6], CARRIAGE); else if (kind === 1) stamp(F, w, ax, az, ex, ez, hw - 0.8, TRACKBED);
        (kind === 1 ? tr : st).push(r1(ax), r1(az), r1(ex), r1(ez), r1(kind === 1 ? hw : ways[k + 6]), kind);
        if (kind === 1) { const l = Math.hypot(ex - ax, ez - az) || 1, c2 = ((ex - ax) * (ex - ax) - (ez - az) * (ez - az)) / l, s2 = 2 * (ex - ax) * (ez - az) / l; tdx += c2; tdz += s2; }
      }
      const hs = [], pls = [];
      for (const b of ways.houses) if (b.cx + b.rad > bx0 && b.cx - b.rad < bx1 && b.cz + b.rad > bz0 && b.cz - b.rad < bz1) { fill(F, w, b.holes && b.holes.length ? [b.ring, ...b.holes] : [b.ring], 0, 0, HOUSE); hs.push(Array.from(b.ring, r1)); }
      for (const c of W.cells.values()) {
        if (c.x1 < bx0 - 20 || c.x0 > bx1 + 20 || c.z1 < bz0 - 20 || c.z0 > bz1 + 20) continue;
        for (const a of c.areas) if (a.kind === 'platform') { fill(F, w, [a.ring], 0, 0, PLAT); pls.push(Array.from(a.ring, r1)); }
        for (const rd of c.roads) if (rd.sub === 'platform') { const p = rd.pts; for (let j = 0; j + 3 < p.length; j += 2) stamp(F, w, p[j], p[j + 1], p[j + 2], p[j + 3], Math.max(1.5, rd.width / 2), PLAT); pls.push(Array.from(p, r1)); }
      }
      let n = 0, nRail = 0, nBed = 0, nRoad = 0, nWay = 0, nMap = 0, nPlat = 0, sx = 0, sz = 0, sxx = 0, szz = 0, sxz = 0;
      const runs = [];
      for (let r = 0, q = 0; r < w.nz; r++) { let c0 = -1; for (let c = 0; c < w.nx; c++, q++) {
        if (own[q]) { const f = F[q]; n++; if (f & TRACKS) nRail++; if (f & TRACKBED) nBed++; if (f & (STREET | FOOTWAY)) nRoad++; if (f & CARRIAGE) nWay++; if (f & HOUSE) nMap++; if (f & PLAT) nPlat++;
          sx += c; sz += r; sxx += c * c; szz += r * r; sxz += c * r; if (c0 < 0) c0 = c; }
        else if (c0 >= 0) { runs.push(r, c0, c - 1); c0 = -1; } }
        if (c0 >= 0) runs.push(r, c0, w.nx - 1); }
      if (!n) continue;
      const mx = sx / n, mz = sz / n, a = sxx / n - mx * mx, c = szz / n - mz * mz, b = sxz / n - mx * mz, m = (a + c) / 2, e = Math.sqrt(Math.max(0, (a - c) * (a - c) / 4 + b * b));
      const len = Math.sqrt(12 * Math.max(0, m + e)) * res, wid = Math.sqrt(12 * Math.max(0.01, m - e)) * res, ang = 0.5 * Math.atan2(2 * b, a - c), tAng = 0.5 * Math.atan2(tdz, tdx);
      const ll = geo.worldToLonLat(cx, cz);
      rows.push({ place: P.id, name: P.name, key: t.key, i, kind: t.cv[i], lod: set ? set.lod : 0, x: r1(cx), z: r1(cz), lat: +ll.lat.toFixed(6), lon: +ll.lon.toFixed(6),
        bw: r1(bx1 - bx0), bd: r1(bz1 - bz0), top: r1(Bd[o + 4]), dip: r1(dip), area: Math.round(Bd[o + 7]), nseg: Bd[o + 9], cells: C.cells.length, y0: C.y0 !== undefined ? r1(C.y0 - C.lo) : null, gspan: C.hi !== undefined ? r1(C.hi - C.lo) : null,
        n, nRail, nBed, nRoad, nWay, nMap, nPlat, len: r1(len), wid: r1(wid), ang: +ang.toFixed(3), tAng: tr.length ? +tAng.toFixed(3) : null, across: tr.length ? +Math.abs(Math.sin(ang - tAng)).toFixed(2) : null,
        nTri, aUp: Math.round(aUp), aFlat: Math.round(aFlat), aDown: Math.round(aDown), aWall: Math.round(aWall), upLo: r1(yUpLo), upHi: r1(yUpHi), upMean: aUp ? r1(sUp / aUp) : null, yLo: r1(yLo),
        ways: C.plan ? C.plan.ways.length : 0, win: [w.x0, w.z0, w.nx, w.nz], runs, tr, st, hs, pls });
    }
  }
  for (const r of rows) fs.appendFileSync(outFile, JSON.stringify(r) + '\n');
  fs.appendFileSync(outFile, JSON.stringify({ place: P.id, name: P.name, done: 1, models: rows.length, shown: pl._shown.length, ms: Date.now() - t0, miss: B.net.miss }) + '\n');
  console.log(P.id, P.name, 'models', rows.length, 'tiles', pl._shown.length, 'ms', Date.now() - t0, 'miss', B.net.miss);
  if (pl.dispose) try { pl.dispose(); } catch (e) { }
}
process.exit(0);
