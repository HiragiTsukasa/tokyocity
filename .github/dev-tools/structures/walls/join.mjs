// joins the straightened lines: duplicates out, corners closed, short gaps closed where the step goes on, openings kept, T junctions, tapered ends; heights measured along the final lines
import { Segs } from './hashgrid.mjs'; import { step, along, tidy } from './trace.mjs';
const med = (a) => { if (!a.length) return NaN; const v = a.slice().sort((x, y) => x - y); return v[v.length >> 1]; };
const plen = (p) => { let s = 0; for (let i = 2; i < p.length; i += 2) s += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); return s; };
/** foot / head every 0.5 m along a polyline: arrays s, f, h, w (width of the step), ok (step seen) */
export function measure(at, p, reach = 0.9) {
  const st = along(p, 0.5, 0.6), n = st.length, f = new Float64Array(n), h = new Float64Array(n), w = new Float64Array(n), ok = new Uint8Array(n), sl = new Float64Array(n), sh = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const q = st[i], e = step(at, q.x, q.z, q.nx, q.nz, reach, 0.15);
    if (e) { f[i] = e.f; h[i] = e.h; w[i] = e.b - e.a; ok[i] = 1; sl[i] = e.sl; sh[i] = e.sh; }
    else { const a = at(q.x - q.nx, q.z - q.nz), b = at(q.x + q.nx, q.z + q.nz); f[i] = Math.min(a, b); h[i] = b > a ? b : (a + b) / 2; if (b <= a) f[i] = h[i]; w[i] = 2; }
  }
  return { st, f, h, w, ok, sl, sh, n };
}
const smooth = (a, r) => { const n = a.length, o = new Float64Array(n); for (let i = 0; i < n; i++) { const v = []; for (let k = Math.max(0, i - r); k <= Math.min(n - 1, i + r); k++) if (a[k] === a[k]) v.push(a[k]); o[i] = med(v); } return o; };
function endInfo(l) { // median foot / head of the first and last 2.5 m
  const { f, h, n } = l.m, k = Math.min(n, 6); l.fs = med([...f.slice(0, k)]); l.hs = med([...h.slice(0, k)]); l.fe = med([...f.slice(n - k)]); l.he = med([...h.slice(n - k)]);
}
/** at: ground grid, L: lines of trace(), house(x, z): inside a building? Returns { lines, gaps } */
export function join(at, L, house) {
  let id = 0; const lines = [];
  for (const l of L) { const m = measure(at, l.p); lines.push({ id: id++, p: l.p, m, len: plen(l.p), H: l.H, w: l.w }); }
  // ---- duplicates: a line that runs beside a longer one of the same step
  const S = new Segs(6); for (const l of lines) S.line(l.p, l);
  let dup = 0, cut = 0;
  const alive = (l) => !l.dead;
  for (const l of lines.slice().sort((a, b) => a.len - b.len)) {
    const { st, f, h, n } = l.m, cov = new Uint8Array(n); let c = 0;
    for (let i = 0; i < n; i++) {
      const q = st[i], b = S.nearest(q.x, q.z, 1.7, (v) => v !== l && !v.dead && v.len >= l.len); if (!b) continue;
      const o = b.v; if (b.dz * q.nx - b.dx * q.nz < 0.75) continue;                 // (same direction: normal of the piece = (dz, -dx))
      // step of the other line there
      let k = 0, bd = 1e9; for (let j = 0; j < o.m.n; j++) { const d = (o.m.st[j].x - b.x) ** 2 + (o.m.st[j].z - b.z) ** 2; if (d < bd) { bd = d; k = j; } }
      const ov = Math.min(h[i], o.m.h[k]) - Math.max(f[i], o.m.f[k]), sm = Math.min(h[i] - f[i], o.m.h[k] - o.m.f[k]); if (ov < 0.5 * sm) continue; cov[i] = 1; c++;
    }
    if (c > 0.6 * n) { l.dead = 1; dup++; continue; }
    // covered ends are trimmed
    let a = 0, b = n - 1; while (a < n && cov[a]) a++; while (b > a && cov[b]) b--; if ((a > 3 || b < n - 4) && b - a > 6) { l.p = sub(l.p, st[a].s, st[b].s); l.m = measure(at, l.p); l.len = plen(l.p); cut++; }
  }
  let live = lines.filter(alive); for (const l of live) endInfo(l);
  // ---- end to start: corners, straight continuations, gaps
  const G = new Map(), C = 6, key = (x, z) => Math.floor(x / C) * 4194304 + Math.floor(z / C);
  for (const l of live) { const k = key(l.p[0], l.p[1]); let q = G.get(k); if (!q) G.set(k, q = []); q.push(l); }
  const cand = [];
  for (const A of live) {
    const p = A.p, n = p.length, ex = p[n - 2], ez = p[n - 1]; let ux = ex - p[n - 4], uz = ez - p[n - 3]; const ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul;
    for (let i = Math.floor((ex - 9) / C); i <= Math.floor((ex + 9) / C); i++) for (let j = Math.floor((ez - 9) / C); j <= Math.floor((ez + 9) / C); j++) {
      const q = G.get(i * 4194304 + j); if (!q) continue;
      for (const B of q) {
        const r = B.p, sx = r[0], sz = r[1], gx = sx - ex, gz = sz - ez, d = Math.hypot(gx, gz); if (d > 9 || (A === B && A.len < 9)) continue;
        const ov = Math.min(A.he, B.hs) - Math.max(A.fe, B.fs), sm = Math.min(A.he - A.fe, B.hs - B.fs); if (ov < 0.4 * sm) continue;
        let vx = r[2] - sx, vz = r[3] - sz; const vl = Math.hypot(vx, vz) || 1; vx /= vl; vz /= vl;
        const cs = ux * vx + uz * vz, sn = ux * vz - uz * vx, fwd = gx * ux + gz * uz, lat = Math.abs(gx * uz - gz * ux); let X = null, cost = 1e9, kind = '';
        if (Math.abs(sn) > 0.2) { const t = (gx * vz - gz * vx) / sn, w = (gx * uz - gz * ux) / sn; if (t > -Math.min(1.2, ul * 0.6) && t < 6 && -w > -Math.min(1.2, vl * 0.6) && -w < 6) { X = [ex + ux * t, ez + uz * t]; cost = Math.abs(t) + Math.abs(w) + (cs < -0.5 ? 1.5 : 0); kind = 'corner'; } }
        if (!X && cs > 0.94 && lat < 0.55 + 0.05 * d && fwd > -0.8) { cost = d; kind = 'line'; }
        if (!X && !kind && d < 1.6) { cost = d + 1; kind = 'short'; }
        if (!kind) continue;
        cand.push({ A, B, X, cost, kind, d });
      }
    }
  }
  cand.sort((a, b) => a.cost - b.cost);
  const usedE = new Set(), usedS = new Set(), next = new Map(), gaps = []; let joined = 0, closed = 0;
  for (const c of cand) {
    if (usedE.has(c.A.id) || usedS.has(c.B.id)) continue;
    if (c.cost > 2.6) { // a longer gap: does the step go on?
      const p = c.A.p, n = p.length, path = [p[n - 2], p[n - 1]]; if (c.X) path.push(...c.X); path.push(c.B.p[0], c.B.p[1]); const m = measure(at, tidy(path, 0.01), 1.1), H = Math.min(c.A.he - c.A.fe, c.B.hs - c.B.fs); let good = 0, tot = 0, inh = 0;
      for (let i = 1; i < m.n - 1; i++) { tot++; if (house(m.st[i].x, m.st[i].z)) inh++; if (m.h[i] - m.f[i] >= 0.5 * H) good++; }
      if (!(good >= 0.75 * tot)) { if (inh < 0.3 * tot) gaps.push({ A: c.A, B: c.B, path, d: c.d, H, good: good / tot }); continue; } closed++;
    }
    usedE.add(c.A.id); usedS.add(c.B.id); next.set(c.A.id, c); joined++;
  }
  // ---- chains
  const byId = new Map(live.map((l) => [l.id, l])), done = new Set(), res = [], owner = new Map();
  const starts = live.filter((l) => !usedS.has(l.id)); const walk = (l0) => {
    let p = l0.p.slice(), l = l0, loop = false; const ids = [l0.id]; done.add(l0.id);
    for (;;) { const c = next.get(l.id); if (!c) break; const q = c.B.p; if (c.X) { p[p.length - 2] = c.X[0]; p[p.length - 1] = c.X[1]; } if (c.B === l0) { if (c.X) { p[0] = c.X[0]; p[1] = c.X[1]; } else p.push(q[0], q[1]); loop = true; break; } if (done.has(c.B.id)) break; done.add(c.B.id); ids.push(c.B.id); p = p.concat(c.X ? q.slice(2) : q); l = c.B; }
    const r = { p: tidy(p, 0.08), loop, ids, start: l0, end: l }; for (const i of ids) owner.set(i, r); res.push(r);
  };
  for (const l of starts) walk(l); for (const l of live) if (!done.has(l.id)) walk(l);
  return { lines: res, gaps, owner, stat: { dup, cut, joined, closed, gaps: gaps.length } };
}
export function sub(p, s0, s1) { // part of a polyline between two arc lengths
  const o = []; let s = 0; const pt = (i, t) => [p[i] + (p[i + 2] - p[i]) * t, p[i + 1] + (p[i + 3] - p[i + 1]) * t];
  for (let i = 0; i + 3 < p.length; i += 2) { const l = Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]), a = s, b = s + l; s = b; if (b <= s0 || a >= s1 || !l) continue; if (!o.length) o.push(...pt(i, Math.max(0, (s0 - a) / l))); o.push(...pt(i, Math.min(1, (s1 - a) / l))); }
  return o;
}
