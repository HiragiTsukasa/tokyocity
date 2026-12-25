// unit tests of js/drape.js on real surfaces. usage: node t_drape.mjs [place,…]
import { randomDivide } from './divide.mjs';
import { makeTerrain, load, geo } from '/tmp/claude-0/s/543019230490/scratchpad/terrain/tools/tnode.mjs';
const LAT = await import((process.env.ROOT || '/tmp/claude-0/s/543019230490/scratchpad/wt/fix-ground') + '/js/lattice.js');
const DR = await import((process.env.ROOT || '/tmp/claude-0/s/543019230490/scratchpad/wt/fix-ground') + '/js/drape.js');
const PLACES = { tokyo: [35.68140, 139.76555], shibuya: [35.6595, 139.7005], okutama: [35.8093, 139.0967], tama: [35.62470, 139.42350] };
const names = (process.argv[2] || Object.keys(PLACES).join(',')).split(','), K = 8;
class GB {
  constructor(tex) { this.cap = 64; this.p = new Float32Array(this.cap * 3); this.n = new Int8Array(this.cap * 3); this.c = new Uint8Array(this.cap * 3); this.m = tex ? new Uint8Array(this.cap) : null; this.t = tex ? new Int16Array(this.cap * 2) : null; this.i = new Uint32Array(192); this.nv = 0; this.ni = 0; }
  _growV() { const c = this.cap * 2; const g = (a, k) => { const b = new a.constructor(c * k); b.set(a); return b; }; this.p = g(this.p, 3); this.n = g(this.n, 3); this.c = g(this.c, 3); if (this.m) { this.m = g(this.m, 1); this.t = g(this.t, 2); } this.cap = c; }
  v(x, y, z, nx, ny, nz, m) { if (this.nv >= this.cap) this._growV(); const d = this.nv++; this.p[d * 3] = x; this.p[d * 3 + 1] = y; this.p[d * 3 + 2] = z; this.n[d * 3] = nx; this.n[d * 3 + 1] = ny; this.n[d * 3 + 2] = nz; this.c[d * 3] = 100; this.c[d * 3 + 1] = 120; this.c[d * 3 + 2] = 140; if (this.m) this.m[d] = m | 0; return d; }
  tri(a, b, c) { if (this.ni + 3 > this.i.length) { const g = new Uint32Array(this.i.length * 2); g.set(this.i); this.i = g; } this.i[this.ni++] = a; this.i[this.ni++] = b; this.i[this.ni++] = c; }
}
const run = (gen) => { let k = 0; for (const _ of gen) k++; return k; };
let seed = 11; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
// area of a convex polygon clipped to a rectangle
function clipArea(P, r) {
  const cut = (pts, f) => { const o = []; for (let a = 0; a < pts.length; a++) { const p = pts[a], q = pts[(a + 1) % pts.length], dp = f(p), dq = f(q); if (dp >= 0) o.push(p); if ((dp > 0 && dq < 0) || (dp < 0 && dq > 0)) { const t = dp / (dp - dq); o.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } } return o; };
  let pts = P; pts = cut(pts, (p) => p[0] - r.x0); pts = cut(pts, (p) => r.x1 - p[0]); pts = cut(pts, (p) => p[1] - r.z0); pts = cut(pts, (p) => r.z1 - p[1]);
  let a = 0; for (let k = 0; k < pts.length; k++) { const p = pts[k], q = pts[(k + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; } return Math.abs(a) / 2;
}
const t = await makeTerrain(), P = t.pixelsPerCell(K), MG = P + 6;
let bad = 0; const fail = (...a) => { bad++; if (bad < 25) console.log('  FAIL', ...a); };
for (const name of names) {
  const [la, lo] = PLACES[name], c = geo.lonLatToWorld(lo, la);
  await load(t, c.x - 900, c.z - 900, c.x + 900, c.z + 900);
  const gx0 = Math.floor(geo.lonToTileX(lo) * K), gy0 = Math.floor(geo.latToTileY(la) * K);
  let srcT = 0, dstT = 0, wallsIn = 0, wallsOut = 0, worst = 0, ms = 0, blocks = 0;
  for (let cc = 0; cc < 9; cc++) {
    const gx = gx0 + (cc % 3) - 1, gy = gy0 + Math.floor(cc / 3) - 1;
    const win = t.windowPx(gx * P - MG, gy * P - MG, P + 2 * MG, P + 2 * MG);
    const lat = LAT.buildLattice(win, gx, gy, P, (ax, ay) => LAT.quadtree(win, ax * P, ay * P, P), t.pixelRectToWorld(gx * P, gy * P, P, P), undefined, process.env.DIV ? randomDivide(gx, gy, P) : undefined);
    blocks += lat.blocks;
    const ox = (lat.x0 + lat.x1) / 2, oz = (lat.z0 + lat.z1) / 2, W = lat.x1 - lat.x0, Hh = lat.z1 - lat.z0;
    // 1) flat convex quads and triangles of road-like sizes, some reaching over the border
    const src = new GB(true), dst = new GB(true); let want = 0;
    const OFF = 0.02;
    for (let k = 0; k < 600; k++) {
      const cx = (rnd() - 0.5) * (W + 30), cz = (rnd() - 0.5) * (Hh + 30), ang = rnd() * Math.PI, hw = 0.1 + rnd() * rnd() * 8, hl = 0.5 + rnd() * 14;
      const dx = Math.cos(ang), dz = Math.sin(ang), q = [[cx - dx * hl + dz * hw, cz - dz * hl - dx * hw], [cx + dx * hl + dz * hw, cz + dz * hl - dx * hw], [cx + dx * hl - dz * hw, cz + dz * hl + dx * hw], [cx - dx * hl - dz * hw, cz - dz * hl + dx * hw]];
      // up-facing winding in this frame: (A, B, C) with positive y of the cross product (C − A) × (B − A)… use the mesher's convention: counter-clockwise seen from above
      const sh = (q[1][0] - q[0][0]) * (q[2][1] - q[0][1]) - (q[2][0] - q[0][0]) * (q[1][1] - q[0][1]);
      if (sh > 0) q.reverse();
      const tri3 = k % 5 === 0;
      const ids = q.slice(0, tri3 ? 3 : 4).map((p) => src.v(p[0], OFF, p[1], 0, 127, 0, k % 9));
      src.tri(ids[0], ids[1], ids[2]); if (!tri3) src.tri(ids[0], ids[2], ids[3]);
      srcT += tri3 ? 1 : 2;
      want += clipArea(q.slice(0, tri3 ? 3 : 4).map((p) => [p[0] + ox, p[1] + oz]), lat);
    }
    const t0 = performance.now(); run(DR.drape(src, dst, lat, ox, oz, {})); ms += performance.now() - t0;
    let got = 0;
    for (let k = 0; k < dst.ni; k += 3) {
      const a = dst.i[k] * 3, b = dst.i[k + 1] * 3, c2 = dst.i[k + 2] * 3, p = dst.p;
      const ar = (p[b] - p[a]) * (p[c2 + 2] - p[a + 2]) - (p[c2] - p[a]) * (p[b + 2] - p[a + 2]);
      if (ar > 1e-7) fail(name, 'winding flipped', ar);
      got += -ar / 2;
      const mx = (p[a] + p[b] + p[c2]) / 3 + ox, mz = (p[a + 2] + p[b + 2] + p[c2 + 2]) / 3 + oz, my = (p[a + 1] + p[b + 1] + p[c2 + 1]) / 3;
      const e = Math.abs(lat.heightAt(mx, mz) + OFF - my); if (e > worst) worst = e;
      if (e > 1.5e-3) fail(name, 'triangle leaves the surface by', e.toFixed(4), 'at', mx.toFixed(1), mz.toFixed(1));
    }
    for (let d = 0; d < dst.nv; d++) { const e = Math.abs(lat.heightAt(dst.p[d * 3] + ox, dst.p[d * 3 + 2] + oz) + OFF - dst.p[d * 3 + 1]); if (e > worst) worst = e; if (e > 1.5e-3) fail(name, 'vertex off surface', e); if (dst.n[d * 3 + 1] < 20) fail(name, 'normal', dst.n[d * 3 + 1]); }
    if (Math.abs(got - want) > 1e-4 * want + 0.01) fail(name, 'area', got.toFixed(3), want.toFixed(3));
    dstT += dst.ni / 3;
    // 2) a fill over the whole cell and one over half of it: cover + emitGround give exactly the cell
    const fill = new GB(true), fd = new GB(true), cover = DR.makeCover(lat);
    const big = [[-W, -Hh], [-W, Hh], [W, Hh], [W, -Hh]].map((p) => fill.v(p[0], 0.004, p[1], 0, 127, 0, 5));
    fill.tri(big[0], big[1], big[2]); fill.tri(big[0], big[2], big[3]);
    run(DR.drape(fill, fd, lat, ox, oz, { cover }));
    let covered = 0; for (let k = 0; k < cover.has.length; k++) covered += cover.has[k];
    if (covered !== lat.blocks * 2 || fd.ni !== 0) fail(name, 'cover', covered, lat.blocks * 2, fd.ni);
    const gd = new GB(true); const gcol = [90, 90, 90]; gcol.mt = 4;
    DR.emitGround(gd, lat, ox, oz, cover, gcol);
    let ga = 0; for (let k = 0; k < gd.ni; k += 3) { const a = gd.i[k] * 3, b = gd.i[k + 1] * 3, c2 = gd.i[k + 2] * 3, p = gd.p; ga += -((p[b] - p[a]) * (p[c2 + 2] - p[a + 2]) - (p[c2] - p[a]) * (p[b + 2] - p[a + 2])) / 2; }
    if (Math.abs(ga - W * Hh) > 1e-4 * W * Hh) fail(name, 'ground area', ga, W * Hh);
    for (let d = 0; d < gd.nv; d++) if (gd.m[d] !== 5) { fail(name, 'ground not in the fill surface'); break; }
    // 3) walls: vertical quads 0.15 m and 1.1 m high
    const ws = new GB(true), wd = new GB(true); let wlen = 0;
    for (let k = 0; k < 200; k++) {
      const x0 = (rnd() - 0.5) * (W + 20), z0 = (rnd() - 0.5) * (Hh + 20), ang = rnd() * 6.283, L = 0.5 + rnd() * 25, x1 = x0 + Math.cos(ang) * L, z1 = z0 + Math.sin(ang) * L, hgt = k % 2 ? 0.15 : 1.1;
      const A = ws.v(x0, 0, z0, 40, 0, 40, 1), B = ws.v(x1, 0, z1, 40, 0, 40, 1), C = ws.v(x1, hgt, z1, 40, 0, 40, 1), D = ws.v(x0, hgt, z0, 40, 0, 40, 1);
      ws.tri(A, B, C); ws.tri(A, C, D); wallsIn += 2;
      // length inside the cell
      let ta = 0, tb = 1; const cl = (p0, d, lo, hi) => { if (Math.abs(d) < 1e-12) { if (p0 < lo || p0 > hi) ta = 2; return; } let a = (lo - p0) / d, b = (hi - p0) / d; if (a > b) [a, b] = [b, a]; ta = Math.max(ta, a); tb = Math.min(tb, b); };
      cl(x0 + ox, x1 - x0, lat.x0, lat.x1); cl(z0 + oz, z1 - z0, lat.z0, lat.z1);
      if (tb > ta) wlen += (tb - ta) * L * hgt;
    }
    run(DR.drape(ws, wd, lat, ox, oz, {}));
    let wa = 0;
    for (let k = 0; k < wd.ni; k += 3) {
      const a = wd.i[k] * 3, b = wd.i[k + 1] * 3, c2 = wd.i[k + 2] * 3, p = wd.p;
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c2] - p[a], vy = p[c2 + 1] - p[a + 1], vz = p[c2 + 2] - p[a + 2];
      const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
      // area of the face projected on its own vertical plane = |horizontal component of the normal| / 2
      wa += Math.sqrt(cx * cx + cz * cz) / 2;
      if (Math.abs(cy) > 1e-3 * Math.sqrt(cx * cx + cy * cy + cz * cz) + 1e-6) fail(name, 'wall not vertical');
    }
    for (let d = 0; d < wd.nv; d++) { const g = lat.heightAt(wd.p[d * 3] + ox, wd.p[d * 3 + 2] + oz), y = wd.p[d * 3 + 1] - g; if (Math.abs(y) > 1.5e-3 && Math.abs(y - 0.15) > 1.5e-3 && Math.abs(y - 1.1) > 1.5e-3) fail(name, 'wall vertex height', y.toFixed(4)); }
    if (Math.abs(wa - wlen) > 1e-3 * wlen + 0.01) fail(name, 'wall area', wa.toFixed(3), wlen.toFixed(3));
    wallsOut += wd.ni / 3;
    // 4) drapePolygon
    const out = []; const ring = [lat.x0 + 20, lat.z0 + 30, lat.x0 + 70, lat.z0 + 35, lat.x0 + 80, lat.z0 + 90, lat.x0 + 30, lat.z0 + 110];
    const nt = DR.drapePolygon(lat, ring, 0.03, out);
    let pa = 0; for (let k = 0; k < out.length; k += 9) { pa += -((out[k + 3] - out[k]) * (out[k + 8] - out[k + 2]) - (out[k + 6] - out[k]) * (out[k + 5] - out[k + 2])) / 2; for (let q = 0; q < 9; q += 3) if (Math.abs(lat.heightAt(out[k + q], out[k + q + 2]) + 0.03 - out[k + q + 1]) > 1.5e-3) fail(name, 'drapePolygon height'); }
    const ra = clipArea([[ring[0], ring[1]], [ring[2], ring[3]], [ring[4], ring[5]], [ring[6], ring[7]]], lat);
    if (Math.abs(pa - ra) > 1e-4 * ra || nt * 9 !== out.length) fail(name, 'drapePolygon area', pa, ra);
  }
  console.log(name.padEnd(9), 'blocks/cell', (blocks / 9).toFixed(0), 'flat tris', srcT, '→', dstT, '(×' + (dstT / srcT).toFixed(2) + ')', 'wall tris', wallsIn, '→', wallsOut, 'worst height error', worst.toExponential(1), 'drape ms/cell (600 prims)', (ms / 9).toFixed(1));
}
console.log(bad ? 'FAILED ' + bad : 'ALL OK');
