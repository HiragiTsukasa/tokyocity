// The walls of a map tile. WL1 lines (own and the neighbours' near the border) + 0.5 m ground grid + map -> clean lines, divided into parts of one kind, with heights, marks, openings.
//   node walls.mjs [x_y ...]   -> work/w1/<x>_<y>.json   (all tiles without arguments; done ones are skipped unless FORCE=1)
import fs from 'fs'; import * as G from './geo.mjs'; import { Segs } from './hashgrid.mjs'; import { trace, tidy } from './trace.mjs'; import { join, measure, sub } from './join.mjs'; import { context, ANAME } from './ctx.mjs';
export const MARGIN = 16;
const med = (a) => { if (!a.length) return NaN; const v = Array.from(a).sort((x, y) => x - y); return v[v.length >> 1]; }, sum = (a) => { let s = 0; for (const v of a) s += v; return s; };
export const plen = (p) => { let s = 0; for (let i = 2; i < p.length; i += 2) s += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); return s; };
export const KIND = { lot: 0, road: 1, roadtop: 2, temple: 3, cemetery: 4, castle: 5, park: 6, school: 7, public: 8, sport: 9, farm: 10, works: 11, open: 12, wood: 13, water: 14, stairs: 15 };
export const MARK = { none: 0, bank: 1, rail: 2, express: 3, abutment: 4, building: 5, scarp: 6 };
function rawLines(tx, ty, B) { // own lines and what the neighbours have within MARGIN of the border
  const out = readKeep(tx, ty).map((l) => ({ ...l, own: 1 })), x0 = B.x0 - MARGIN, z0 = B.z0 - MARGIN, x1 = B.x1 + MARGIN, z1 = B.z1 + MARGIN;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    if (!dx && !dy) continue;
    for (const l of readKeep(tx + dx, ty + dy)) { let cur = null; const n = l.x.length; for (let i = 0; i < n; i++) { const a = l.x[i], b = l.z[i]; if (a >= x0 && a <= x1 && b >= z0 && b <= z1) { if (!cur) { cur = { x: [], z: [], foot: [], top: [] }; if (i) { cur.x.push(l.x[i - 1]); cur.z.push(l.z[i - 1]); } out.push(cur); } cur.x.push(a); cur.z.push(b); } else if (cur) { cur.x.push(a); cur.z.push(b); cur = null; } } }
  }
  return out.filter((l) => l.x.length > 1);
}
const cache = new Map(); function readKeep(x, y) { const k = x * 1e5 + y; let v = cache.get(k); if (!v) { v = G.readWL1(x, y); cache.set(k, v); if (cache.size > 40) cache.delete(cache.keys().next().value); } return v; }
/** squares of 10 m within 40 m of something a walker reaches: a way, a building, a public place */
function reach(C, B) {
  const S = 10, w = Math.ceil((B.x1 - B.x0 + 80) / S), h = Math.ceil((B.z1 - B.z0 + 80) / S), M = new Uint8Array(w * h), x0 = B.x0 - 40, z0 = B.z0 - 40;
  const disc = (x, z) => { const c = Math.floor((x - x0) / S), r = Math.floor((z - z0) / S); for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) if (i * i + j * j <= 18 && r + j >= 0 && r + j < h && c + i >= 0 && c + i < w) M[(r + j) * w + c + i] = 1; };
  for (const y of C.ways) { if (y.u) continue; const g = y.g; for (let i = 0; i + 3 < g.length; i += 2) { const l = Math.hypot(g[i + 2] - g[i], g[i + 3] - g[i + 1]), n = Math.max(1, Math.ceil(l / 8)); for (let k = 0; k <= n; k++) disc(g[i] + (g[i + 2] - g[i]) * k / n, g[i + 1] + (g[i + 3] - g[i + 1]) * k / n); } }
  for (const b of C.bld.l) { disc(b.x0, b.z0); disc(b.x1, b.z1); if (b.x1 - b.x0 > 20 || b.z1 - b.z0 > 20) for (let x = b.x0; x <= b.x1; x += 15) for (let z = b.z0; z <= b.z1; z += 15) disc(x, z); }
  for (let r = 0; r < h; r++) for (let c = 0; c < w; c++) if (!M[r * w + c]) { let on = false; C.area.each(x0 + (c + 0.5) * S, z0 + (r + 0.5) * S, (v) => { if (v.k <= 12 && v.k !== 8) on = true; }); if (on) M[r * w + c] = 1; }
  return (x, z) => { const c = Math.floor((x - x0) / S), r = Math.floor((z - z0) / S); return r >= 0 && c >= 0 && r < h && c < w && M[r * w + c] === 1; };
}
const segX = (ax, az, bx, bz, cx, cz, dx, dz) => { const ex = bx - ax, ez = bz - az, fx = dx - cx, fz = dz - cz, det = ex * fz - ez * fx; if (Math.abs(det) < 1e-9) return null; const t = ((cx - ax) * fz - (cz - az) * fx) / det, u = ((cx - ax) * ez - (cz - az) * ex) / det; return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? { t, u } : null; };

export function tileWalls(tx, ty) {
  const g = G.readGrid(tx, ty), B = G.bounds(tx, ty), C = context(tx, ty), at = g.at, stat = { raw: 0, rawkm: 0, far: 0, farkm: 0 };
  // ---- 1 only what is near something
  const ok = reach(C, B); let W = rawLines(tx, ty, B); const rl = (l) => { let s = 0; for (let i = 1; i < l.x.length; i++) s += Math.hypot(l.x[i] - l.x[i - 1], l.z[i] - l.z[i - 1]); return s; };
  W = W.filter((l) => { const L = rl(l); if (l.own) { stat.raw++; stat.rawkm += L / 1000; } let n = 0, k = 0; for (let i = 0; i < l.x.length; i++) { n++; if (ok(l.x[i], l.z[i])) k++; } if (k * 2 >= n) return true; if (l.own) { stat.far++; stat.farkm += L / 1000; } return false; });
  // ---- 2 measured again, straight, joined
  const inB = (x, z) => C.bld.has(x, z), T = trace(g, W), J = join(at, T, inB); let lines = J.lines.map((l) => ({ p: l.p, loop: l.loop })); stat.join = J.stat;
  // ---- 3 free ends that point at another line go on to it
  let S = new Segs(5); lines.forEach((l, k) => { l.k = k; for (let i = 0; i + 3 < l.p.length; i += 2) S.add(l.p[i], l.p[i + 1], l.p[i + 2], l.p[i + 3], { k, i }); }); const tee = []; stat.tee = 0;
  for (const l of lines) {
    if (l.loop) continue; const L = plen(l.p);
    for (const e of [0, 1]) {
      const p = l.p, n = p.length, a = e ? n - 2 : 0, b = e ? n - 4 : 2; let ux = p[a] - p[b], uz = p[a + 1] - p[b + 1]; const ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul; let best = null;
      S.near(p[a], p[a + 1], 1.8, (i, ax, az, bx, bz, v) => {
        if (v.k === l.k && (L < 8 || (e ? v.i > n - 8 : v.i < 6))) return; const ex = bx - ax, ez = bz - az, el = Math.hypot(ex, ez) || 1, sn = Math.abs(ux * ez - uz * ex) / el; if (sn < 0.35) return;
        const det = ux * ez - uz * ex, t = ((ax - p[a]) * ez - (az - p[a + 1]) * ex) / det, u = ((ax - p[a]) * uz - (az - p[a + 1]) * ux) / det; if (t < -1.6 || t > 1.8 || u < -0.3 / el || u > 1 + 0.3 / el || t < -ul * 0.7) return; if (!best || Math.abs(t) < Math.abs(best.t)) best = { t, u: Math.max(0, Math.min(1, u)), x: ax + ex * Math.max(0, Math.min(1, u)), z: az + ez * Math.max(0, Math.min(1, u)), v, sn };
      });
      if (best) { l.p[a] = best.x; l.p[a + 1] = best.z; tee.push({ k: best.v.k, x: best.x, z: best.z, by: l.k }); if (e) l.te = 1; else l.ts = 1; stat.tee++; }
    }
  }
  // ---- 4 ways on the ground that cross: the wall opens there
  const open = [], cut = []; stat.cross = {};
  for (const l of lines) {
    const p = l.p, cuts = []; let s0 = 0;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3], len = Math.hypot(bx - ax, bz - az), mx = (ax + bx) / 2, mz = (az + bz) / 2;
      for (const [T2, road] of [[C.road, 1], [C.foot, 0]]) T2.near(mx, mz, len / 2 + 0.1, (q, cx, cz, dx, dz, w) => {
        const X = segX(ax, az, bx, bz, cx, cz, dx, dz); if (!X) return; const wl = Math.hypot(dx - cx, dz - cz) || 1, sn = Math.abs((bx - ax) * (dz - cz) - (bz - az) * (dx - cx)) / (len * wl || 1); cuts.push({ s: s0 + X.t * len, sn, w, road, x: ax + (bx - ax) * X.t, z: az + (bz - az) * X.t, ux: (dx - cx) / wl, uz: (dz - cz) / wl });
      });
      s0 += len;
    }
    l.cuts = cuts;
  }
  const next = [];
  for (const l of lines) {
    const L = plen(l.p); if (!l.cuts.length) { next.push(l); continue; }
    const m = measure(at, l.p), iv = []; // stretches that open
    for (const c of l.cuts) {
      const j = Math.round(c.s / L * (m.n - 1)), H = med(m.h.slice(Math.max(0, j - 2), j + 3).map((v, i) => v - m.f[Math.max(0, j - 2) + i])), steep = med(m.w.slice(Math.max(0, j - 2), j + 3)) < 2, key = (c.w.st ? 'steps' : c.road ? 'road' : 'path'); const q = stat.cross[key] || (stat.cross[key] = [0, 0, 0]);
      if (c.sn < (c.road ? 0.3 : 0.45) && !c.w.st) { q[1]++; continue; }              // runs along the wall: the way's position is not that exact
      const hw = (c.w.hw + (c.w.st ? 0.1 : 0.4)) / Math.max(0.5, c.sn); iv.push([c.s - hw, c.s + hw, c, H, m.f[j], m.h[j]]); q[0]++; if (H > 0.8 && steep) q[2]++;
    }
    if (!iv.length) { next.push(l); continue; } iv.sort((a, b) => a[0] - b[0]); let s = 0; const put = (a, b) => { if (b - a > 1.2) { const p = sub(l.p, a, b); if (p.length >= 4) next.push({ p, k: l.k, ts: a === 0 ? l.ts : 2, te: b === L ? l.te : 2 }); } };
    for (const v of iv) { if (v[0] > s) put(s, v[0]); s = Math.max(s, v[1]); const c = v[2]; open.push({ x: c.x, z: c.z, w: v[1] - v[0], t: c.w.st ? 2 : c.road ? 1 : 3, f: v[4], h: v[5], ux: c.ux, uz: c.uz, id: c.w.id }); } if (s < L) put(s, L);
  }
  lines = next;
  // ---- 5 gaps between two lines where the step stops: ramp, stairs, notch
  for (const q of J.gaps) { if (q.d < 0.9 || q.d > 9) continue; const p = q.path, n = p.length, a = [p[0], p[1]], b = [p[n - 2], p[n - 1]], o = gapKind(at, a, b, q.H); if (o) open.push(o); }
  // ---- 6 stations, surroundings, parts
  const parts = []; for (const l of lines) for (const q of divide(at, C, l, tee)) parts.push(q);
  return { parts, open, stat, C, g, B };
}
/** What fills the gap between the wall ends a and b (high side on the left)? Heights along the way through its middle */
function gapKind(at, a, b, H) {
  const dx = b[0] - a[0], dz = b[1] - a[1], d = Math.hypot(dx, dz), nx = dz / d, nz = -dx / d, mx = (a[0] + b[0]) / 2, mz = (a[1] + b[1]) / 2, v = []; for (let t = -5; t <= 12; t += 0.5) v.push(at(mx + nx * t, mz + nz * t)); if (v.some((q) => q !== q)) return null;
  const f = Math.min(v[6], v[8]), top = Math.max(...v.slice(14, 35)), up = top - f; if (up < 0.4) return { x: mx, z: mz, w: d, t: 5, f, h: top, ux: nx, uz: nz };   // level behind: the lot opens to the street
  let lo = -1, hi = -1; for (let i = 6; i < v.length; i++) { if (lo < 0 && v[i] > f + 0.15 * up) lo = i; if (hi < 0 && v[i] > f + 0.85 * up) hi = i; } const run = Math.max(0.5, (hi - lo) * 0.5), sl = 0.7 * up / run, back = lo * 0.5 - 5;
  const t = sl > 1.1 ? (back > 2.5 ? 4 : 0) : sl > 0.33 ? 2 : 1; if (!t) return null; return { x: mx, z: mz, w: d, t: t === 1 ? 6 : t === 2 ? 7 : 4, f, h: f + up, ux: nx, uz: nz, run: +run.toFixed(1), back: +back.toFixed(1) };
}
/** Surroundings of one place on a wall; (nx, nz) points to the high side */
function look(C, x, z, nx, nz, f, h, at) {
  const o = { low: 99, high: 99, lb: 9, hb: 9, k: 0, k2: 0, water: 0, rail: 0, ab: 0, bar: null, inb: 0, lw: null, hw: null };
  C.road.near(x, z, 16, (i, ax, az, bx, bz, w) => { const ex = bx - ax, ez = bz - az, l = Math.hypot(ex, ez) || 1; let t = ((x - ax) * ex + (z - az) * ez) / (l * l); t = t < 0 ? 0 : t > 1 ? 1 : t; const px = ax + ex * t - x, pz = az + ez * t - z, d = Math.hypot(px, pz), par = Math.abs(ex * nz - ez * nx) / l; if (par < 0.75 || d > 16) return; const s = px * nx + pz * nz, e = d - w.hw; if (s < 0) { if (e < o.low) { o.low = e; o.lw = w; } } else if (e < o.high) { o.high = e; o.hw = w; } });
  for (const t of [0.3, 0.8, 1.4, 2.2, 3.5, 5]) { if (o.lb === 9 && C.bld.has(x - nx * t, z - nz * t)) o.lb = t; if (o.hb === 9 && C.bld.has(x + nx * t, z + nz * t)) o.hb = t; } if (C.bld.has(x, z)) o.inb = 1;
  const kind = (px, pz) => { let k = 99; C.area.each(px, pz, (v) => { if (v.k < k) k = v.k; }); return k; }; o.k = kind(x + nx * 2.5, z + nz * 2.5); o.k2 = kind(x - nx * 2.5, z - nz * 2.5);
  // water on the low side
  const w = C.water.nearest(x, z, 5); if (w && Math.abs(w.dx * nz - w.dz * nx) > 0.6) { const s = (w.x - x) * nx + (w.z - z) * nz; if (s < 1.2 && w.d < 4.2) o.water = 1; } if (!o.water && C.waterP.has(x - nx * 1.5, z - nz * 1.5)) o.water = 1;
  if (!o.water) { const q = C.wline.nearest(x, z, 11); if (q && Math.abs(q.dx * nz - q.dz * nx) > 0.8) { const s = (q.x - x) * nx + (q.z - z) * nz, y = at(q.x, q.z); if (s < 0 && y < f + 1.2 && !between(C, x, z, q.x, q.z)) o.water = 2; } }
  if (!o.water && f < 1.5) { // the sea: the map draws only its edge. Sometimes a little behind the wall: then the survey must know nothing in front of it
    const q = C.coast.nearest(x, z, 8); if (q && Math.abs(q.dx * nz - q.dz * nx) > 0.6) { let no = 0; if ((q.x - x) * nx + (q.z - z) * nz >= 1.2) for (const t of [4, 6, 8, 10, 12]) no += Number.isFinite(at(x - nx * t, z - nz * t)) ? 0 : 1; else no = 5; if (no >= 3) o.water = 3; } }
  // tracks and expressways with their own ground (st-viaducts types 1 at grade, 2 embankment, 3 cutting)
  const r = C.track.nearest(x, z, 24, (v) => (v.t === 1 || v.t === 2 || v.t === 3)); if (r && Math.abs(r.dx * nz - r.dz * nx) > 0.85 && r.d < (r.v.k === 'r' ? 16 : 22) && !between(C, x, z, r.x, r.z)) { const s = (r.x - x) * nx + (r.z - z) * nz, side = s < 0 ? f : h; if (Math.abs(r.v.y - side) < 2.2) o.rail = r.v.k === 'r' ? 1 : 2; }
  const b = C.bar.nearest(x + nx * 0.4, z + nz * 0.4, 1.8); if (b && Math.abs(b.dx * nz - b.dz * nx) > 0.85) o.bar = b.v;
  return o;
}
function between(C, x, z, X, Z) { // a street or a building between the two points?
  const d = Math.hypot(X - x, Z - z); if (d < 2) return false; let hit = false; C.road.near((x + X) / 2, (z + Z) / 2, d / 2, (i, ax, az, bx, bz) => { if (!hit && segX(x, z, X, Z, ax, az, bx, bz)) hit = true; }); if (hit) return true;
  for (let t = 1.5; t < d - 1; t += 2) if (C.bld.has(x + (X - x) * t / d, z + (Z - z) * t / d)) return true; return false;
}
const modeOf = (a) => { const m = new Map(); for (const v of a) m.set(v, (m.get(v) || 0) + 1); let b = null, n = 0; for (const [k, c] of m) if (c > n) { n = c; b = k; } return b; };
function abut(C, x, z, nx, nz) { // under the end of a bridge, across its direction?
  let r = 0; for (const w of C.bridge) { const g = w.g, n = g.length; for (const [a, b] of [[0, 2], [n - 2, n - 4]]) { const ex = x - g[a], ez = z - g[a + 1]; if (Math.abs(ex) > 25 || Math.abs(ez) > 25) continue; let ux = g[b] - g[a], uz = g[b + 1] - g[a + 1]; const l = Math.hypot(ux, uz) || 1; ux /= l; uz /= l; const al = ex * ux + ez * uz, la = Math.abs(ex * uz - ez * ux), pr = Math.abs(ux * nx + uz * nz); if (la < w.hw + 1.5 && al > -4 && al < 9 && pr > 0.6) r = 1; } } return r;
}
const SCH = { 6: 1, 7: 1 };
function kindOf(o, H) {
  const k = o.k, k2 = o.k2;
  if (k === 1 || k2 === 1) return KIND.castle; if (o.low < 4.5 && o.lb > 1.5) return KIND.road; if (o.high < 3.5 && o.hb > 1.5) return KIND.roadtop;
  if (k === 2 || k2 === 2 || k === 3) return KIND.temple; if (k === 4 || k2 === 4) return KIND.cemetery; if (SCH[k] || SCH[k2]) return KIND.school; if (k === 8 || k === 9 || k2 === 8 || k2 === 9) return KIND.sport; if (k === 10 || k2 === 10 || k === 17 || k === 18 || k === 5) return KIND.park;
  if (k === 14 || k2 === 14) return KIND.farm; if (k === 15 || k === 16 || k === 13) return KIND.works; if (o.lb < 9 || o.hb < 9 || (k >= 20 && k <= 22) || (k2 >= 20 && k2 <= 22) || k === 11) return KIND.lot; if (k === 29 || k2 === 29 || k === 28) return KIND.wood; return KIND.open;
}
/** a line -> parts of one kind and one mark, cut also where the foot or the head jumps */
function divide(at, C, l, tee) {
  const p = l.p, L = plen(p); if (L < 1) return []; const m = measure(at, p), n = m.n, ds = L / (n - 1), sm = (a, r) => { const o = new Float64Array(n); for (let i = 0; i < n; i++) { const v = []; for (let k = Math.max(0, i - r); k <= Math.min(n - 1, i + r); k++) if (m.ok[k]) v.push(a[k]); o[i] = v.length ? med(v) : a[i]; } return o; };
  const f = sm(m.f, 2), h = sm(m.h, 2), w = sm(m.w, 4), A = new Array(n), code = new Int32Array(n);
  for (let i = 0; i < n; i += 2) { const s = m.st[i], o = look(C, s.x, s.z, s.nx, s.nz, f[i], h[i], at); let mk = 0; if (o.water) mk = MARK.bank; else if (o.rail) mk = o.rail === 1 ? MARK.rail : MARK.express; else if (abut(C, s.x, s.z, s.nx, s.nz)) mk = MARK.abutment; else if (o.inb) mk = MARK.building; o.mark = mk; o.kind = kindOf(o, h[i] - f[i]); A[i] = o; if (i + 1 < n) A[i + 1] = o; code[i] = o.kind * 16 + mk; if (i + 1 < n) code[i + 1] = code[i]; }
  // majority over 8 m, stretches shorter than 6 m go to the longer neighbour
  const R = 8, c2 = new Int32Array(n); for (let i = 0; i < n; i++) c2[i] = modeOf(code.subarray(Math.max(0, i - R), Math.min(n, i + R + 1))); let runs = []; for (let i = 0; i < n; i++) if (runs.length && runs[runs.length - 1].c === c2[i]) runs[runs.length - 1].b = i; else runs.push({ c: c2[i], a: i, b: i });
  for (;;) { if (runs.length < 2) break; let k = -1, len = +(process.env.RUNL || 24); runs.forEach((r, i) => { const q = r.b - r.a + 1; if (q < len) { len = q; k = i; } }); if (k < 0) break; const a = runs[k - 1], b = runs[k + 1], t = !a ? b : !b ? a : (a.b - a.a > b.b - b.a ? a : b); if (t === a) a.b = runs[k].b; else b.a = runs[k].a; runs.splice(k, 1); for (let i = 1; i < runs.length;) if (runs[i].c === runs[i - 1].c) { runs[i - 1].b = runs[i].b; runs.splice(i, 1); } else i++; }
  // jumps of the head or the foot: straight lines through the 3 m on either side miss each other by JUMP or more where they meet, and one line through both would be worse
  const js = [], pre = (y) => { const q = { n: new Float64Array(n + 1), s: new Float64Array(n + 1), ss: new Float64Array(n + 1), y: new Float64Array(n + 1), sy: new Float64Array(n + 1) }; for (let i = 0; i < n; i++) { const v = m.ok[i] ? 1 : 0; q.n[i + 1] = q.n[i] + v; q.s[i + 1] = q.s[i] + v * i; q.ss[i + 1] = q.ss[i] + v * i * i; q.y[i + 1] = q.y[i] + v * y[i]; q.sy[i + 1] = q.sy[i] + v * i * y[i]; } return q; }, PF = pre(f), PH = pre(h);
  const line = (q, a, b, x) => { const N = q.n[b] - q.n[a]; if (N < 3) return NaN; const sx = q.s[b] - q.s[a], sxx = q.ss[b] - q.ss[a], sy = q.y[b] - q.y[a], sxy = q.sy[b] - q.sy[a], det = N * sxx - sx * sx, k = det > 1e-9 ? (N * sxy - sx * sy) / det : 0, kk = Math.max(-0.12, Math.min(0.12, k)); return (sy - kk * sx) / N + kk * x; };
  for (let i = 4; i < n - 4; i++) { const a0 = Math.max(0, i - 7), b1 = Math.min(n, i + 8), jh = line(PH, i + 1, b1, i) - line(PH, a0, i, i), jf = line(PF, i + 1, b1, i) - line(PF, a0, i, i), e = Math.max(Math.abs(jh), Math.abs(jf)); if (e >= JUMP) js.push([i, e]); }
  js.sort((a, b) => b[1] - a[1]); const cuts = new Set(); const far = (i, d) => { for (const c of cuts) if (Math.abs(c - i) < d) return false; return i > 3 && i < n - 4; }; for (const [i] of js) if (far(i, 7)) cuts.add(i);
  for (let i = 1; i < runs.length; i++) { const a = runs[i].a; let near = null; for (const c of cuts) if (Math.abs(c - a) < 6 && (near === null || Math.abs(c - a) < Math.abs(near - a))) near = c; if (near !== null) { runs[i].a = near; runs[i - 1].b = near - 1; } else if (far(a, 4)) cuts.add(a); }
  // a cut goes to a corner of the line or to a T junction within 1.2 m
  const S = [0]; for (let i = 2; i < p.length; i += 2) S.push(S[S.length - 1] + Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1])); const pins = S.slice(1, -1); for (const t of tee) if (t.k === l.k) { let s = 0, bd = 0.6, bs = -1; for (let i = 0; i + 3 < p.length; i += 2) { const ex = p[i + 2] - p[i], ez = p[i + 3] - p[i + 1], q = Math.hypot(ex, ez) || 1; let u = ((t.x - p[i]) * ex + (t.z - p[i + 1]) * ez) / (q * q); u = u < 0 ? 0 : u > 1 ? 1 : u; const d = Math.hypot(p[i] + ex * u - t.x, p[i + 1] + ez * u - t.z); if (d < bd) { bd = d; bs = s + u * q; } s += q; } if (bs > 0) pins.push(bs); }
  const cs = [...cuts].sort((a, b) => a - b).map((i) => { let s = i * ds, b = 1.2, r = s; for (const q of pins) if (Math.abs(q - s) < b) { b = Math.abs(q - s); r = q; } return r; }); const E = [0]; for (const s of cs) if (s - E[E.length - 1] > 0.8 && L - s > 0.8) E.push(s); E.push(L);
  const out = [];
  for (let e = 0; e + 1 < E.length; e++) {
    const a = E[e], b = E[e + 1], i0 = Math.max(0, Math.ceil(a / ds - 1e-6)), i1 = Math.min(n - 1, Math.floor(b / ds + 1e-6)); if (i1 <= i0) continue; const q = p.length === 4 && a === 0 && b === L ? p : sub(p, a, b), M = A.slice(i0, i1 + 1), F = [], Hh = [], ss = [];
    for (let i = i0; i <= i1; i++) { const s = i * ds; if ((e > 0 && s - a < 0.7 || e + 2 < E.length && b - s < 0.7) && i1 - i0 > 4) continue; if (!m.ok[i] && i1 - i0 > 4) continue; F.push(m.f[i]); Hh.push(m.h[i]); ss.push(s - a); } if (F.length < 2) for (const i of [i0, i1]) { F.push(f[i]); Hh.push(h[i]); ss.push(i * ds - a); }
    const P = heights(q, ss, F, Hh), cnt = (fn) => M.reduce((s, o) => s + (fn(o) ? 1 : 0), 0) / M.length, r = { p: P.p, f: P.f, h: P.h, w: +med(w.subarray(i0, i1 + 1)).toFixed(2), kind: +modeOf(M.map((o) => o.kind)), mark: +modeOf(M.map((o) => o.mark)), L: b - a, go: e + 2 < E.length ? 1 : 0, from: e ? 1 : 0 };
    r.ts = e ? 0 : l.ts | 0; r.te = r.go ? 0 : l.te | 0; const mn = (k) => { const v = M.map((o) => o[k]).filter((x) => x < 99); return v.length > M.length / 2 ? +med(v).toFixed(1) : 99; }; r.low = mn('low'); r.high = mn('high'); r.lb = med(M.map((o) => o.lb)); r.hb = med(M.map((o) => o.hb)); r.inb = +cnt((o) => o.inb).toFixed(2); r.sl = +med(m.sl.subarray(i0, i1 + 1)).toFixed(2); r.sh = +med(m.sh.subarray(i0, i1 + 1)).toFixed(2);
    r.k = +modeOf(M.map((o) => o.k)); r.k2 = +modeOf(M.map((o) => o.k2)); const bs = M.filter((o) => o.bar); if (bs.length > M.length * 0.4) { const v = bs[bs.length >> 1].bar; r.bar = v; } const hw = M.find((o) => o.hw); if (r.high < 4 && hw) r.hroad = hw.hw.h; const lw = M.find((o) => o.lw); if (r.low < 5 && lw) r.lroad = lw.lw.h; if (l.loop) r.loop = 1;
    out.push(r);
  }
  return out;
}
/** foot and head as straight pieces between the corners of the line and further points where a height bends by more than TOL */
const TOL = +(process.env.TOL || 0.27), JUMP = +(process.env.JUMP || 0.6);
function heights(p, ss, F, Hh) {
  const S = [0]; for (let i = 2; i < p.length; i += 2) S.push(S[S.length - 1] + Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1])); const L = S[S.length - 1], n = ss.length;
  // running median, then points where needed
  const run = (a, r) => a.map((_, i) => med(a.slice(Math.max(0, i - r), Math.min(n, i + r + 1)))), f = run(F, 2), h = run(Hh, 2); let K = [0, n - 1]; const seg = (a, b) => { let w = 0, k = -1; for (let i = a + 1; i < b; i++) { const t = (ss[i] - ss[a]) / (ss[b] - ss[a] || 1), e = Math.max(Math.abs(f[i] - f[a] - (f[b] - f[a]) * t), Math.abs(h[i] - h[a] - (h[b] - h[a]) * t)); if (e > w) { w = e; k = i; } } if (w > TOL && k > 0) { seg(a, k); K.push(k); seg(k, b); } }; if (n > 2) seg(0, n - 1); K = [...new Set(K)].sort((a, b) => a - b);
  // least squares at the knots (tent functions), so that single values do not decide
  const m = K.length, solve = (y) => { const d = new Float64Array(m), u = new Float64Array(m), b = new Float64Array(m); for (let i = 0; i < m; i++) { d[i] = 1e-3; b[i] = 1e-3 * y[K[i]]; } let k = 0; for (let i = 0; i < n; i++) { while (k < m - 2 && ss[i] > ss[K[k + 1]]) k++; const a = ss[K[k]], c = ss[K[k + 1]], t = Math.max(0, Math.min(1, (ss[i] - a) / (c - a || 1))); d[k] += (1 - t) ** 2; d[k + 1] += t * t; u[k] += t * (1 - t); b[k] += (1 - t) * y[i]; b[k + 1] += t * y[i]; } for (let i = 1; i < m; i++) { const q = u[i - 1] / d[i - 1]; d[i] -= q * u[i - 1]; b[i] -= q * b[i - 1]; } const x = new Float64Array(m); for (let i = m - 1; i >= 0; i--) x[i] = (b[i] - (i + 1 < m ? u[i] * x[i + 1] : 0)) / d[i]; return x; }, kf = m > 1 ? solve(f) : [f[0]], kh = m > 1 ? solve(h) : [h[0]], ks = K.map((i) => ss[i]);
  const ev = (v, s) => { if (m < 2) return v[0]; let i = 0; while (i < m - 2 && s > ks[i + 1]) i++; const t = Math.max(0, Math.min(1, (s - ks[i]) / (ks[i + 1] - ks[i] || 1))); return v[i] + (v[i + 1] - v[i]) * t; };
  // corners + knots; a knot next to a corner falls to it
  const add = []; for (let i = 1; i < m - 1; i++) { if (S.some((s) => Math.abs(s - ks[i]) < 0.8)) continue; add.push(ks[i]); } const all = S.map((s, i) => ({ s, i })).concat(add.map((s) => ({ s, i: -1 }))).sort((a, b) => a.s - b.s), o = { p: [], f: [], h: [] };
  for (const q of all) { let x, z; if (q.i >= 0) { x = p[q.i * 2]; z = p[q.i * 2 + 1]; } else { let k = 0; while (k < S.length - 2 && S[k + 1] < q.s) k++; const t = (q.s - S[k]) / (S[k + 1] - S[k] || 1); x = p[k * 2] + (p[k * 2 + 2] - p[k * 2]) * t; z = p[k * 2 + 1] + (p[k * 2 + 3] - p[k * 2 + 1]) * t; } const a = ev(kf, q.s), b = ev(kh, q.s); o.p.push(x, z); o.f.push(a); o.h.push(Math.max(a, b)); }
  void L; return o;
}
if (process.argv[1].endsWith('walls.mjs')) {
  const OUT = G.ME + '/work/' + (process.env.OUT || 'w1') + '/'; fs.mkdirSync(OUT, { recursive: true }); const list = process.argv[2] ? process.argv.slice(2).map((s) => s.split('_').map(Number)) : G.TILES, r1 = (v) => Math.round(v * 100) / 100;
  for (const [tx, ty] of list) {
    const f = `${OUT}${tx}_${ty}.json`; if (fs.existsSync(f) && !process.env.FORCE) continue; if (!fs.existsSync(`${G.ME}/work/grid/${tx}_${ty}.g`)) continue; const t0 = Date.now(); let R; try { R = tileWalls(tx, ty); } catch (e) { console.log(tx, ty, 'FAILED', e.stack.split('\n').slice(0, 3).join(' | ')); continue; }
    const P = R.parts.map((q) => ({ ...q, p: q.p.map(r1), f: Array.from(q.f, r1), h: Array.from(q.h, r1), L: r1(q.L) })), O = R.open.map((q) => ({ ...q, x: r1(q.x), z: r1(q.z), w: r1(q.w), f: r1(q.f), h: r1(q.h), ux: r1(q.ux), uz: r1(q.uz) })); fs.writeFileSync(f + '.t', JSON.stringify({ tile: [tx, ty], stat: R.stat, parts: P, open: O })); fs.renameSync(f + '.t', f);
    const km = (fn) => (sum(P.filter(fn).map((q) => q.L)) / 1000).toFixed(1); console.log(`${tx}_${ty}`, 'raw', R.stat.raw, R.stat.rawkm.toFixed(1), 'far', R.stat.farkm.toFixed(1), 'parts', P.length, km(() => 1), 'km pts', sum(P.map((q) => q.f.length)), 'marks', Object.entries(MARK).map(([k, v]) => k + ' ' + km((q) => q.mark === v)).join(' '), 'join', JSON.stringify(R.stat.join), 'tee', R.stat.tee, 'cross', JSON.stringify(R.stat.cross), 'open', O.length, ((Date.now() - t0) / 1000).toFixed(1) + ' s');
  }
}
void ANAME; void tidy;
