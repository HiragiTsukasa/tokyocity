// small helpers: spatial hash of line pieces, point in ring, distances
export class Segs {
  constructor(cell = 8) { this.c = cell; this.m = new Map(); this.a = []; this.n = 0; this.q = 0; this.seen = []; }
  add(ax, az, bx, bz, v) {
    const i = this.n++, c = this.c; this.a.push(ax, az, bx, bz, v); this.seen.push(0);
    const x0 = Math.floor(Math.min(ax, bx) / c), x1 = Math.floor(Math.max(ax, bx) / c), z0 = Math.floor(Math.min(az, bz) / c), z1 = Math.floor(Math.max(az, bz) / c);
    for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
      if ((x1 - x0) * (z1 - z0) > 2) { // skip squares the piece does not touch
        const mx = (x + 0.5) * c, mz = (z + 0.5) * c, ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((mx - ax) * ex + (mz - az) * ez) / l2)); if (Math.hypot(ax + ex * t - mx, az + ez * t - mz) > c * 0.7072) continue;
      }
      const k = x * 4194304 + z; let l = this.m.get(k); if (!l) this.m.set(k, l = []); l.push(i);
    }
  }
  line(p, v, close = false) { const n = p.length; for (let i = 0; i + 3 < n; i += 2) if (p[i] !== p[i + 2] || p[i + 1] !== p[i + 3]) this.add(p[i], p[i + 1], p[i + 2], p[i + 3], v); if (close && (p[0] !== p[n - 2] || p[1] !== p[n - 1])) this.add(p[n - 2], p[n - 1], p[0], p[1], v); }
  // calls f(i, ax, az, bx, bz, v) for every piece within r (square search) of a point
  near(x, z, r, f) {
    const c = this.c, q = ++this.q; for (let i = Math.floor((x - r) / c), i1 = Math.floor((x + r) / c); i <= i1; i++) for (let j = Math.floor((z - r) / c), j1 = Math.floor((z + r) / c); j <= j1; j++) {
      const l = this.m.get(i * 4194304 + j); if (l) for (const k of l) { if (this.seen[k] === q) continue; this.seen[k] = q; const o = k * 5, a = this.a; f(k, a[o], a[o + 1], a[o + 2], a[o + 3], a[o + 4]); }
    }
  }
  /** nearest piece within r: { d, i, t, x, z, dx, dz, v } or null; ok(v, i) filters */
  nearest(x, z, r, ok) {
    let best = null, bd = r * r;
    this.near(x, z, r, (i, ax, az, bx, bz, v) => { if (ok && !ok(v, i)) return; const ex = bx - ax, ez = bz - az, l2 = ex * ex + ez * ez || 1e-9; let t = ((x - ax) * ex + (z - az) * ez) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t; const px = ax + ex * t, pz = az + ez * t, d = (x - px) ** 2 + (z - pz) ** 2; if (d < bd) { bd = d; const l = Math.sqrt(l2); best = { d, i, t, x: px, z: pz, dx: ex / l, dz: ez / l, v, l }; } });
    if (best) best.d = Math.sqrt(best.d); return best;
  }
}
export const inRing = (r, x, z) => { let c = false; for (let i = 0, n = r.length >> 1, j = n - 1; i < n; j = i++) { const zi = r[i * 2 + 1], zj = r[j * 2 + 1]; if ((zi > z) !== (zj > z) && x < (r[j * 2] - r[i * 2]) * (z - zi) / (zj - zi) + r[i * 2]) c = !c; } return c; };
export class Polys { // outlines (with holes) by squares; at(x, z) -> list of values that contain the point
  constructor(cell = 32) { this.c = cell; this.m = new Map(); this.l = []; }
  add(rings, holes, v) { // rings: outer rings, holes: inner ones
    let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const r of rings) for (let i = 0; i < r.length; i += 2) { x0 = Math.min(x0, r[i]); x1 = Math.max(x1, r[i]); z0 = Math.min(z0, r[i + 1]); z1 = Math.max(z1, r[i + 1]); }
    const k = this.l.length, c = this.c; this.l.push({ rings, holes, v, x0, z0, x1, z1 });
    for (let x = Math.floor(x0 / c); x <= Math.floor(x1 / c); x++) for (let z = Math.floor(z0 / c); z <= Math.floor(z1 / c); z++) { const q = x * 4194304 + z; let l = this.m.get(q); if (!l) this.m.set(q, l = []); l.push(k); }
  }
  each(x, z, f) { const l = this.m.get(Math.floor(x / this.c) * 4194304 + Math.floor(z / this.c)); if (l) for (const k of l) { const p = this.l[k]; if (x < p.x0 || x > p.x1 || z < p.z0 || z > p.z1) continue; let ins = false; for (const r of p.rings) if (inRing(r, x, z)) ins = !ins; if (ins) for (const r of p.holes) if (inRing(r, x, z)) { ins = false; break; } if (ins) f(p.v, p); } }
  has(x, z) { let h = false; this.each(x, z, () => { h = true; }); return h; }
}
/** rings of a multipolygon given as open ways: joins them end to end */
export function joinRings(parts) {
  const out = [], left = parts.map((p) => p.slice()); const eq = (a, i, b, j) => Math.abs(a[i] - b[j]) < 0.03 && Math.abs(a[i + 1] - b[j + 1]) < 0.03;
  while (left.length) {
    let r = left.shift(), go = true;
    while (go && !eq(r, 0, r, r.length - 2)) { go = false; for (let k = 0; k < left.length; k++) { const q = left[k]; if (eq(r, r.length - 2, q, 0)) { r = r.concat(q.slice(2)); left.splice(k, 1); go = true; break; } if (eq(r, r.length - 2, q, q.length - 2)) { const u = []; for (let i = q.length - 4; i >= 0; i -= 2) u.push(q[i], q[i + 1]); r = r.concat(u); left.splice(k, 1); go = true; break; } } }
    if (r.length >= 6) out.push(r);
  }
  return out;
}
export function area2(r) { let s = 0; for (let i = 0, n = r.length >> 1, j = n - 1; i < n; j = i++) s += r[j * 2] * r[i * 2 + 1] - r[i * 2] * r[j * 2 + 1]; return s; }
