// Railway tracks on the ground: how high their bed lies.
//
// Rails are smooth: a few per cent of gradient at the most, level across, parallel tracks at one height. The elevation data
// is not. It has a point every 5 m, so a retaining wall beside a track shows as a ramp that reaches across the track, and a
// road bridge or a station concourse over the tracks may be part of the "ground". Laid on the ground surface, tracks would
// rise and fall by metres. So they get a level of their own, in four steps from samples 6 m apart along every track:
//
//   1  the height of the flattest ground across the line;
//   2  a straight gradient fitted through the samples up to R1 before and behind, those of the tracks beside it included:
//      flat ground counts more than sloping ground, and what lies far off the gradient (a bridge in the data, a street that
//      passes below) does not count at all;
//   3  no steeper than STEEP along the connected line: the mean of the highest and the lowest profile that a railway could
//      have through these heights. The ground below a railway bridge says nothing about the track, unless the bridge is so
//      long that nothing else is near;
//   4  a second, shorter fit that rounds off what is left.
//
// js/world.js levels the ground beside a track at that height where it lies nearly there anyway (_trackBeds). Where it does
// not — cuttings, retaining walls, banks — it is opened along the track (js/beds.js). The track itself is drawn at its level.
//
// The level is a pure function of the place: it rests on the map tiles and the elevation data around it (within 200 m), not
// on the cell that asks. So tracks meet at the borders of cells and map tiles. The samples are kept with the map tile.
import { CONFIG } from './config.js?v=10';
import { due, run } from './step.js?v=10';
import { Streets } from './streets.js?v=10';
import { isTrack, profileY } from './levels.js?v=10';

const K = CONFIG.CELLS, KEYM = 1048576;
const DS = 6;                 // spacing of the samples (m)
const R1 = 60, R2 = 27;       // reach of the two fits along the track (m)
const SIDE = 14;              // … and to either side
const R3 = 150;               // how far a height is carried along the line (step 3)
const LONG = 60;              // the ground below a bridge counts from this far on behind its ends
const STEEP = 0.04;           // steepest gradient of a railway (cable cars excepted)
const FLAT = 0.07;            // ground tilted this much across the line counts half
const OFF = [2.6, 2, 1.6, 1.6];   // samples further than this from the gradient do not count (m, one fit after the other)
const APART = 1;              // a track higher than this above a street passes over it (m; js/beds.js) …
export const SLAB = 0.6;       // thickness of a railway bridge where there is no room for more (m)
const ROOM = 3.5 + SLAB, ROOMP = 2.2 + SLAB;    // … and then has this much from the street to the top of its bed, over a path a little less
const BANK = 2;               // a street higher than this above the ground on both sides of a bridge: that is the bank of the railway, not the street (m)
const RAMP = 105;             // how far before and behind the street it may rise for that (m) …
const LEVEL = 8;              // … and it is that high as far as this beyond the edge of the street (m)
const HUMP = 0.1;             // steepest rise next to a level crossing (or below the bridge of a street), where the two are too close to each other
const DP = 8;                 // spacing of the points of a profile (m)
const JOIN = 3.6, ASIDE = 1.2;     // an end of a track belongs to the track whose nearest sample is this close, and whose line runs through it (m)
const RUN = 8;                // samples are looked through in runs of so many: a run that lies too far off is skipped as a whole
const F = 8;                  // fields of a sample: x, z, direction (2), height, weight, kind, length it stands for
const GROUND = 0, BRIDGE = 1, UNDER = 2, CABLE = 4;   // kind: on the ground, on a bridge, under one; + cable car
const FIN = 2147483647;

export class Tracks {
  constructor(world) {
    this.w = world;
    this.open = false;          // the last answer rests on data still to come
    this.stats = { cells: 0, sampleMs: 0, levels: 0, levelMs: 0 };
    this._v = new Float64Array(7);
    this._m = new Float64Array(4 * 1024); this._l = new Float64Array(4 * 256); this._cells = [];
    this._qs = []; this._qi = []; this._qd = [];
    this._mark = 0;
  }

  // ------------------------------------------------------------------------------------------------ step 1
  // The samples of the tracks whose line lies in cell (gx, gy), or null: no track there; undefined: its map tile is not at hand.
  //   a: F numbers per sample; next, prev: the neighbour along the same piece (−1: its end); ends: [sample, x, z, …] of the pieces
  //   y1, y2: results of steps 2 and 3 with the serial of the data they rest on (FIN: final)
  _samples(gx, gy) {
    const W = this.w, tile = W._tiles.get(Math.floor(gx / K) * KEYM + Math.floor(gy / K));
    if (!tile || tile.state !== 'ready') return undefined;
    const R = W._records(tile, gx, gy), h = W.hydro;
    let S = R.tracks;
    if (S !== undefined && (S === null || S.final || S.serial === h.serial)) return S;
    const t0 = performance.now(), a = [], v = this._v, ends = [], next = [], prev = [], made = [], arc = [], over = new Map(), beneath = new Map(), roads = R.roads;
    let final = true, n = 0, st = null;
    const streets = () => st || (st = this._streets(gx, gy));
    for (const r of roads) {
      if (!isTrack(r)) continue;
      const p = r.pts, cable = r.sub === 'funicular' ? CABLE : 0, first = n, e = p.length - 2;
      let run = r.s0;
      for (let i = 0; i < e; i += 2) {
        const dx = p[i + 2] - p[i], dz = p[i + 3] - p[i + 1], l = Math.sqrt(dx * dx + dz * dz);
        if (l < 0.05) continue;
        const m = Math.ceil(l / DS), tx = dx / l, tz = dz / l;
        for (let k = 0; k < m; k++) {
          const u = (k + 0.5) / m, x = p[i] + dx * u, z = p[i + 1] + dz * u;
          for (let q = 0; q < 7; q++) v[q] = h.groundAt(x - tz * (q - 3) * 1.5, z + tx * (q - 3) * 1.5);
          let sw = 0, sh = 0, best = 0;
          for (let q = 1; q < 6; q++) { const c = (v[q + 1] - v[q - 1]) / (3 * FLAT), w = 1 / (1 + c * c); sw += w; sh += w * v[q]; if (w > best) best = w; }
          const low = under(roads, r, x, z, tx, tz), kind = r.bridge ? BRIDGE : low ? UNDER : GROUND;
          if (low) beneath.set(n, { low: false, ls: -1 });
          a.push(x, z, tx, tz, sh / sw, Math.max(0.02, best) * (kind === BRIDGE ? 0.2 : kind === UNDER ? 0.03 : 1) * Math.min(1, l / m / DS), kind + cable, l / m);
          next.push(n + 1); prev.push(n > first ? n - 1 : -1); n++;
          made.push(r.pr); arc.push(run + l * u);
          if (final && !h.finalAt(x, z)) final = false;
        }
        run += l;
      }
      if (n > first) { next[n - 1] = -1; ends.push(first, p[0], p[1], n - 1, p[e], p[e + 1]); }
      if (n > first && !cable) this._crossed(roads, r, a, first, n, over, streets);
    }
    for (const l of over.values()) for (const c of l) if (!c.final) final = false;
    S = n ? { n, gx, gy, pr: made, arc, a: Float64Array.from(a), runs: runs(a, n), next, prev, ends, links: null, y1: new Float64Array(n), s1: new Int32Array(n).fill(-1), y2: new Float64Array(n), s2: new Int32Array(n).fill(-1), y3: new Float64Array(n), s3: new Int32Array(n).fill(-1), over, beneath, far: new Uint8Array(n), sf: new Int32Array(n).fill(-1), mark: new Int32Array(n), final, serial: h.serial } : null;
    R.tracks = S;
    this.stats.cells++; this.stats.sampleMs += performance.now() - t0;
    return S;
  }
  // The streets of cell (gx, gy) with their heights (js/streets.js), those around them included; … .whole: all map tiles for it are there.
  _streets(gx, gy) {
    const W = this.w, h = W.hydro, around = [], mouths = [], over = [];
    let whole = true;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const ax = gx + dx, ay = gy + dy, tile = W._tiles.get(Math.floor(ax / K) * KEYM + Math.floor(ay / K));
      if (!tile || tile.state !== 'ready') { whole = false; continue; }
      for (const rd of W._records(tile, ax, ay).roads) {
        const rail = rd.cls === 'rail' || rd.cls === 'transit';
        if (rd.cls === 'path') continue;
        if (rd.tun && (rd.tunnel, rd.throughAt !== Infinity)) whole = false;
        if (!rd.tunnel && (rd.bridge || rd.layer > 0)) over.push(rd);
        if (rail || rd.bridge || !(rd.width >= 2.5)) continue;
        (rd.tunnel ? mouths : around).push(rd);
      }
    }
    const S = new Streets({ gx, gy, P: W.G.terrain.pixelsPerCell(K), demY: (x, z) => h.groundAt(x, z), rise: null, ways: [], around, mouths, over });
    S.whole = whole;
    return S;
  }
  // The streets and paths on the ground that cross track r of a cell, by the sample nearest to each (first … n − 1 of a):
  // { x, z, y0, y: height of the street there and the highest around, m: how far along the track it reaches, room: what it needs up to the
  // track, br: the map has a railway bridge there, final }
  _crossed(roads, r, a, first, n, over, streets) {
    const p = r.pts, h = this.w.hydro;
    for (const w of roads) {
      if (w.tunnel || w.cls === 'motorway' || (w.bridge && !(r.bridge && w.layer < r.layer)) || w.cls === 'rail' || w.cls === 'transit' || w.sub === 'steps' || w.sub === 'platform' || w.sub === 'corridor' || w.sub === 'pier') continue;
      if (w.x1 < r.x0 || w.x0 > r.x1 || w.z1 < r.z0 || w.z0 > r.z1) continue;
      const q = w.pts, path = w.cls === 'path';
      for (let i = 0; i + 3 < p.length; i += 2) for (let k = 0; k + 3 < q.length; k += 2) {
        const ax = p[i], az = p[i + 1], ex = p[i + 2] - ax, ez = p[i + 3] - az, cx = q[k], cz = q[k + 1], fx = q[k + 2] - cx, fz = q[k + 3] - cz, det = ex * fz - ez * fx, le = Math.sqrt(ex * ex + ez * ez), lf = Math.sqrt(fx * fx + fz * fz);
        if (Math.abs(det) < 1e-6) continue;
        const t = ((cx - ax) * fz - (cz - az) * fx) / det, u = ((cx - ax) * ez - (cz - az) * ex) / det;
        if (t < 0 || t > 1 || u < 0 || u > 1) continue;
        const x = ax + ex * t, z = az + ez * t, tx = fx / lf, tz = fz / lf, S = streets(), W = path || w.bridge || !(w.width >= 2.5) ? null : S._way(w), s = W ? W.cum[k / 2] + u * lf : 0;
        // (a path on the pavement of a street has the height of that; a way on a bridge of its own, at the most, that of its banks)
        const bank = (e) => { let v = -Infinity; for (let m = 0; m <= 40; m += 8) v = Math.max(v, h.groundAt(x + tx * m * e, z + tz * m * e)); return v; };
        const at = w.bridge ? (d) => (d ? -Infinity : Math.max(bank(-1), bank(1))) : W ? (d) => S.level(W, Math.max(0, Math.min(W.len, s + d))) : (d) => { const v = S.levelAt(x + tx * d, z + tz * d); return v === v ? v : h.groundAt(x + tx * d, z + tz * d); };
        const y0 = at(0), y = Math.max(y0, at(-4), at(4));
        // Is the ground lower on both sides? Then the data shows the bank that the bridge belongs to, not the way below it: the track
        // lies at that height, and the two meet at one level as long as the height of the way is not known
        let br = !!r.bridge, l0 = Infinity, l1 = Infinity;
        if (br) { for (let m = 16; m <= 64; m += 8) { l0 = Math.min(l0, h.groundAt(x - tx * m, z - tz * m)); l1 = Math.min(l1, h.groundAt(x + tx * m, z + tz * m)); } br = y - Math.max(l0, l1) < BANK; }
        let j = first, d = Infinity;
        for (let m = first; m < n; m++) { const e = (a[m * F] - x) ** 2 + (a[m * F + 1] - z) ** 2; if (e < d) { d = e; j = m; } }
        let l = over.get(j);
        if (!l) over.set(j, l = []);
        l.push({ x, z, y, y0, m: (w.width / 2 + w.sidewalk) / Math.max(0.35, Math.abs(det) / le / lf) + LEVEL, room: path ? ROOMP : ROOM, br, low: false, ls: -1, final: S.whole && h.finalAt(x, z) && h.finalAt(x - tx * 64, z - tz * 64) && h.finalAt(x + tx * 64, z + tz * 64) });
      }
    }
  }
  /** What crosses a track on the ground at (x, z) (see _crossed), or null. this.open as for level(). */
  crossed(x, z) {
    let b = 1, r = null;
    for (const S of this._around(x, z, 2, [])) for (const l of S.over.values()) for (const c of l) { const e = Math.abs(c.x - x) + Math.abs(c.z - z); if (e < b) { b = e; r = c; } }
    return r;
  }
  // the cells with samples within r of a place
  _around(x, z, r, out) {
    const W = this.w;
    out.length = 0;
    let c = W._cellCoord(x - r, z - r);
    const ax = c.gx, ay = c.gy;
    c = W._cellCoord(x + r, z + r);
    const bx = c.gx, by = c.gy;
    for (let gy = ay; gy <= by; gy++) for (let gx = ax; gx <= bx; gx++) {
      const S = this._samples(gx, gy);
      if (S === undefined) this.open = true; else if (S) { if (!S.final) this.open = true; out.push(S); }
    }
    return out;
  }
  // The connections of a cell's samples to other pieces: at the ends of tracks, and where another one ends on them (points).
  _links(S) {
    if (S.links && (S.linksAt === FIN || S.linksAt === this.w.hydro.serial)) return S.links;
    const was = this.open, L = new Map(), near = [];
    this.open = false;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < S.n; i++) { const x = S.a[i * F], z = S.a[i * F + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    this._around((x0 + x1) / 2, (z0 + z1) / 2, Math.max(x1 - x0, z1 - z0) / 2 + 8, near);
    // (nothing of a cell's samples lies near enough: their bounding box says so)
    const away = (U, x, z) => {
      let b = U.box;
      if (!b) { b = U.box = [Infinity, Infinity, -Infinity, -Infinity]; for (let i = 0; i < U.n; i++) { const p = U.a[i * F], q = U.a[i * F + 1]; if (p < b[0]) b[0] = p; if (q < b[1]) b[1] = q; if (p > b[2]) b[2] = p; if (q > b[3]) b[3] = q; } }
      return x < b[0] - JOIN || z < b[1] - JOIN || x > b[2] + JOIN || z > b[3] + JOIN;
    };
    const add = (i, T, j, d) => { let l = L.get(i); if (!l) L.set(i, l = []); l.push(T, j, d); };
    for (const T of near) for (let e = 0; e < T.ends.length; e += 3) {
      const i = T.ends[e], x = T.ends[e + 1], z = T.ends[e + 2];
      if (x < x0 - 8 || x > x1 + 8 || z < z0 - 8 || z > z1 + 8) continue;
      const tx = T.a[i * F + 2], tz = T.a[i * F + 3];
      for (const U of T === S ? near : [S]) for (let j = away(U, x, z) ? U.n : 0; j < U.n; j++) {
        const o = j * F, dx = U.a[o] - x, dz = U.a[o + 1] - z, d = dx * dx + dz * dz;
        if (d > JOIN * JOIN || (U === T && (j === i || j === T.next[i] || j === T.prev[i])) || Math.abs(U.a[o + 2] * tx + U.a[o + 3] * tz) < 0.8) continue;
        if (Math.abs(dx * U.a[o + 3] - dz * U.a[o + 2]) > ASIDE) continue;      // (a track beside it, perhaps at another height)
        const l = Math.sqrt(d) + T.a[i * F + 7] / 2;
        if (T === S) add(i, U, j, l);
        if (U === S) add(j, T, i, l);
      }
    }
    S.links = L; S.linksAt = this.open ? this.w.hydro.serial : FIN;
    this.open = this.open || was;
    return L;
  }

  // ------------------------------------------------------------------------------------------------ step 2
  // (a track whose height is known has that: nothing is fitted, carried along or lifted)
  _known(S, i) { return profileY(S.pr[i], S.arc[i]); }
  _y1(S, i) {
    if (S.pr[i]) return this._known(S, i);
    const serial = this.w.hydro.serial;
    if (S.s1[i] === FIN) return S.y1[i];
    if (S.s1[i] === serial) { this.open = true; return S.y1[i]; }
    const was = this.open, o = i * F, A = S.a, near = [];
    this.open = false;
    this._around(A[o], A[o + 1], R1, near);
    const y = this._robust(S, i, near);
    S.y1[i] = y; S.s1[i] = this.open ? serial : FIN;
    this.open = this.open || was;
    return y;
  }
  _robust(S0, i0, near) {
    const o0 = i0 * F, x = S0.a[o0], z = S0.a[o0 + 1], tx = S0.a[o0 + 2], tz = S0.a[o0 + 3], cable = S0.a[o0 + 6] >= CABLE;
    this._walk(S0, i0, R1 + 6, () => false);        // (marks the line itself)
    let M = this._m, n = 0, W = 0, own = 0;
    const mark = this._mark;
    for (const S of near) {
      const A = S.a;
      for (let i = 0; i < S.n; i++) {
        if (i % RUN === 0 && off(S, i, x, z, R1 + SIDE)) { i += RUN - 1; continue; }        // (sideways a sample may lie SIDE + R1 / 3 away)
        const o = i * F, dx = A[o] - x, dz = A[o + 1] - z, a = dx * tx + dz * tz;
        if (a > R1 || a < -R1) continue;
        let c = A[o + 2] * tx + A[o + 3] * tz, s = A[o + 3] * tx - A[o + 2] * tz;
        if (c < 0) { c = -c; s = -s; }
        if (c < 0.8 || (A[o + 6] >= CABLE) !== cable) continue;
        const b = Math.abs(dz * tx - dx * tz - a * s / (1 + c)), line = S.mark[i] === mark && b < 3;     // (b: sideways distance from the arc through both)
        if (b > SIDE) continue;
        if (n * 4 + 4 > M.length) { const q = new Float64Array(M.length * 2); q.set(M); M = this._m = q; }
        const w = A[o + 5] * (line ? 1 : 0.35 / (1 + b * b / 36));
        M[n * 4] = a; M[n * 4 + 1] = A[o + 4]; M[n * 4 + 2] = w; M[n * 4 + 3] = line ? 1 : 0; n++; W += w; if (line) own += w;
      }
    }
    if (!n) return S0.a[o0 + 4];
    // start: the weighted median (found by halving: the heights need not be sorted) of the line itself, if it says enough
    const all = own < 1.5;
    if (!all) W = own;
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < n; i++) { const v = M[i * 4 + 1]; if (v < lo) lo = v; if (v > hi) hi = v; }
    for (let q = 0; q < 12 && hi - lo > 0.02; q++) { const m = (lo + hi) / 2; let s = 0; for (let i = 0; i < n; i++) if ((all || M[i * 4 + 3]) && M[i * 4 + 1] < m) s += M[i * 4 + 2]; if (s > W / 2) hi = m; else lo = m; }
    let y = (lo + hi) / 2, g = 0;
    const lim = cable ? 1 : STEEP;
    for (let it = 0; it < OFF.length; it++) {
      const c = OFF[it] * (cable ? 6 : 1);
      let s0 = 0, sa = 0, sh = 0, saa = 0, sah = 0;
      for (let i = 0; i < n; i++) {
        const a = M[i * 4], h = M[i * 4 + 1], e = (h - y - g * a) / c;
        if (e > 1 || e < -1) continue;
        const k = a / R1, q = 1 - k * k, r = 1 - e * e, w = M[i * 4 + 2] * q * q * r * r;
        s0 += w; sa += w * a; sh += w * h; saa += w * a * a; sah += w * a * h;
      }
      if (s0 < 1e-6) break;
      const am = sa / s0, hm = sh / s0;
      g = (sah / s0 - am * hm) / (saa / s0 - am * am + 40);           // (believed only as far as the samples spread along the track)
      g = g > lim ? lim : g < -lim ? -lim : g;
      y = hm - g * am;
    }
    return y;
  }

  // ------------------------------------------------------------------------------------------------ step 3
  // Walks along the connected tracks from sample i of S, nearest first, up to `reach`; f(S, i, distance) → true stops it.
  _walk(S, i, reach, f) {
    const Q = this._qs, I = this._qi, D = this._qd, mark = ++this._mark;
    Q.length = I.length = D.length = 0;
    Q.push(S); I.push(i); D.push(0); S.mark[i] = mark;
    for (let q = 0; q < Q.length; q++) {
      const T = Q[q], j = I[q], d = D[q];
      if (f(T, j, d)) return;
      const l = T.a[j * F + 7] / 2, a = T.next[j], b = T.prev[j];
      if (a >= 0 && T.mark[a] !== mark) this._put(q, T, a, d + l + T.a[a * F + 7] / 2, reach);
      if (b >= 0 && T.mark[b] !== mark) this._put(q, T, b, d + l + T.a[b * F + 7] / 2, reach);
      if (a < 0 || b < 0 || T.links === null || T.links.size) { const L = this._links(T).get(j); if (L) for (let k = 0; k < L.length; k += 3) if (L[k].mark[L[k + 1]] !== mark) this._put(q, L[k], L[k + 1], d + L[k + 2], reach); }
    }
  }
  // (what is still to come behind place q is kept in the order of the distance)
  _put(q, U, k, e, reach) {
    if (e > reach) return;
    const Q = this._qs, I = this._qi, D = this._qd;
    let p = Q.length;
    U.mark[k] = this._mark;
    Q.push(U); I.push(k); D.push(e);
    while (p > q + 1 && D[p - 1] > e) { Q[p] = Q[p - 1]; I[p] = I[p - 1]; D[p] = D[p - 1]; p--; }
    Q[p] = U; I[p] = k; D[p] = e;
  }
  // is there no track on the ground within LONG of a sample on a bridge?
  _far(S, i) {
    const serial = this.w.hydro.serial;
    if (S.sf[i] === FIN) return S.far[i] === 1;
    if (S.sf[i] === serial) { this.open = true; return S.far[i] === 1; }
    const was = this.open;
    this.open = false;
    let near = false;
    this._walk(S, i, LONG, (U, k) => { near = U.a[k * F + 6] === GROUND || !!U.pr[k]; return near; });
    S.far[i] = near ? 0 : 1; S.sf[i] = this.open ? serial : FIN;
    this.open = this.open || was;
    return !near;
  }
  // NaN: nothing within reach knows the height. src: the samples of the connected tracks within R3 [cell, sample, distance, …], if known
  _y2(S, i, src) {
    const serial = this.w.hydro.serial;
    if (S.pr[i]) return this._known(S, i);
    if (S.s2[i] === FIN) return S.y2[i];
    if (S.s2[i] === serial) { this.open = true; return S.y2[i]; }
    const was = this.open;
    this.open = false;
    const cable = S.a[i * F + 6] >= CABLE;
    let y;
    if (cable) y = this._y1(S, i);
    else {
      if (!src) { src = []; this._walk(S, i, R3, (T, j, d) => { if (T.a[j * F + 6] !== UNDER || T.pr[j]) src.push(T, j, d); return false; }); }
      let lo = Infinity, hi = -Infinity;
      for (let q = 0; q < src.length; q += 3) {
        const T = src[q], j = src[q + 1], d = src[q + 2];
        if (T.a[j * F + 6] === BRIDGE && !T.pr[j] && !this._far(T, j)) continue;
        const v = this._y1(T, j);
        if (v + STEEP * d < lo) lo = v + STEEP * d;
        if (v - STEEP * d > hi) hi = v - STEEP * d;
      }
      y = lo < Infinity ? (lo + hi) / 2 : S.a[i * F + 6] === UNDER ? this._y1(S, i) : NaN;
    }
    S.y2[i] = y; S.s2[i] = this.open ? serial : FIN;
    this.open = this.open || was;
    return y;
  }

  // … and where the track passes over a street or a path as high as that needs: it rises before it and comes down behind it.
  // It keeps its own height at a level crossing and below the bridge of another way.
  _y3(S, i) {
    const serial = this.w.hydro.serial;
    if (S.pr[i]) return this._known(S, i);
    if (S.s3[i] === FIN) return S.y3[i];
    if (S.s3[i] === serial) { this.open = true; return S.y3[i]; }
    const was = this.open, src = this._near(S, i);
    this.open = false;
    let y = this._y2(S, i);
    if (y === y && src.length) {
      let need = -Infinity, up = -Infinity, cap = Infinity;
      for (let q = 0; q < src.length; q += 4) {
        const T = src[q], j = src[q + 1], c = src[q + 2], d = src[q + 3], low = this._passes(T, j, c);
        if (low && c) { const h = c.y + c.room; if (d <= c.m) need = Math.max(need, h); else up = Math.max(up, h - STEEP * (d - c.m)); }
        else if (!low) { const v = this._y2(T, j); if (v === v) cap = Math.min(cap, v + HUMP * Math.max(0, d - (c ? c.m : LEVEL))); }
      }
      y = Math.max(y, need, Math.min(up, cap));
    }
    S.y3[i] = y; S.s3[i] = this.open ? serial : FIN;
    this.open = this.open || was;
    return y;
  }
  // Does crossing c at sample j of T pass below the track? c null: there the track itself lies below a bridge; is it one that it passes
  // over so closely that it cannot have come down in between?
  _passes(T, j, c) {
    const M = c || T.beneath.get(j), serial = this.w.hydro.serial;
    if (M.ls === FIN) return M.low;
    if (M.ls === serial) { this.open = true; return M.low; }
    const was = this.open;
    this.open = false;
    if (c && c.br) M.low = !(c.room === ROOMP && this._tied(T, j, c));
    else { const v = this._y2(T, j); M.low = (!!c && v - c.y0 > APART) || this._below(T, j, c ? c.y0 : v, !!c && c.room === ROOM); }
    M.ls = this.open ? serial : FIN;
    this.open = this.open || was;
    return M.low;
  }
  // Lies sample i so close to a bridge over a street that the track cannot have come down to height y there? (Then what crosses it
  // passes below, too: the map has cut the bridge into pieces. A street does so only next to another street.)
  _below(S, i, y, street) {
    let r = false;
    this._walk(S, i, 60, (T, j, d) => { const l = T.over.get(j); if (l) for (const c of l) if (c.br && (!street || c.room === ROOM) && c.y + c.room - y > HUMP * Math.max(0, d - c.m)) r = true; return r; });
    return r;
  }
  // Is there a level crossing with a street so close to this bridge over a path that the track cannot rise in between? (Then the path goes down.)
  _tied(S, i, b) {
    const src = [];
    this._walk(S, i, 60, (T, j, d) => { const l = T.over.get(j); if (l) for (const c of l) if (!c.br && c.room === ROOM && b.y + b.room - c.y0 > HUMP * Math.max(0, d - b.m)) src.push(T, j, c); return false; });
    for (let q = 0; q < src.length; q += 3) if (!this._passes(src[q], src[q + 1], src[q + 2])) return true;
    return false;
  }
  // what a sample has to do with there: [cell, sample, crossing (null: it lies below a bridge), distance, …], nothing where no way passes below
  _near(S, i) {
    const src = [];
    if (S.a[i * F + 6] >= CABLE) return src;
    const was = this.open, near = this._around(S.a[i * F], S.a[i * F + 1], RAMP, []);
    this.open = was;
    if (!near.some((T) => T.over.size)) return src;
    this._walk(S, i, RAMP, (T, j, d) => { const l = T.over.get(j); if (l) for (const c of l) src.push(T, j, c, d); if (T.beneath.has(j)) src.push(T, j, null, d); return false; });
    return src;
  }

  // the elevation and the samples of a cell, in small steps
  * _cell(gx, gy) {
    const H = this.w.hydro, tx = Math.floor(gx / K), ty = Math.floor(gy / K), tw = H.at(tx, ty), was = this.open;
    if (tw) { yield* tw.warm(gx - tx * K, gy - ty * K); H.cook(gx, gy); if (due()) yield; }
    const S = this._samples(gx, gy);
    this.open = was;
    return S;
  }
  _isLinked(S) { return S.links !== null && (S.linksAt === FIN || S.linksAt === this.w.hydro.serial); }
  // the connections of the samples of cell (gx, gy), in small steps
  * _linked(S, gx, gy) {
    if (this._isLinked(S)) return;
    const was = this.open;
    for (let k = 0; k < 9; k++) { yield* this._cell(gx + k % 3 - 1, gy + (k / 3 | 0) - 1); if (due()) yield; }
    this._links(S);
    this.open = was;
  }
  // _y3(S, i) in small steps: what it rests on first
  * _know(S, i) {
    const now = this.w.hydro.serial, st = S.s3[i], was = this.open;
    if (st === FIN || st === now || S.pr[i]) return;
    yield* this._know2(S, i);
    const src = this._near(S, i);
    for (let q = 0; q < src.length; q += 4) if (!src[q + 2] || !src[q + 2].br) yield* this._know2(src[q], src[q + 1]);
    this._y3(S, i);
    this.open = was;
  }
  // _y2(S, i) in small steps: the samples it rests on first
  * _know2(S, i) {
    const now = this.w.hydro.serial, st = S.s2[i], was = this.open, src = [];
    if (st === FIN || st === now || S.pr[i]) return;
    // (the walk comes to other cells: each has to have its connections first)
    for (let n = 0, miss = S; miss && n < 60; n++) {
      if (!this._isLinked(miss)) { yield* this._linked(miss, miss.gx, miss.gy); this.open = was; }
      miss = null; src.length = 0;
      this._walk(S, i, R3, (T, j, d) => { if (!this._isLinked(T)) { miss = T; return true; } if (T.a[j * F + 6] !== UNDER || T.pr[j]) src.push(T, j, d); return false; });
    }
    let same = this.w.hydro.serial === now;
    for (let q = 0; q < src.length; q += 3) {
      const T = src[q], j = src[q + 1], k = T.s1[j];
      if (k === FIN || k === now) continue;
      if (T.a[j * F + 6] !== BRIDGE || this._far(T, j)) this._y1(T, j);
      if (due()) { this.open = was; yield; same = this.w.hydro.serial === now; }
    }
    this._y2(S, i, same ? src : null);                 // (new data has come in meanwhile: walked again)
    this.open = was;
  }
  /** Works out, in small steps, what the levels of the tracks in and around cell (gx, gy) rest on; level() then answers at once. */
  * warm(gx, gy) {
    const W = this.w, L = [], was = this.open, box = W._cellRect(gx, gy);
    const rest = () => { this.open = was; return due(); };
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const S = yield* this._cell(gx + dx, gy + dy);
      if (S) { L.push(S); yield* this._linked(S, gx + dx, gy + dy); }
      if (rest()) yield;
    }
    const cx = (box.x0 + box.x1) / 2, cz = (box.z0 + box.z1) / 2, half = Math.max(box.x1 - box.x0, box.z1 - box.z0) / 2;
    for (const S of L) for (let i = 0; i < S.n; i++) {
      const x = S.a[i * F], z = S.a[i * F + 1], m = 60;
      if (i % RUN === 0 && off(S, i, cx, cz, half + m)) { i += RUN - 1; continue; }
      if (x < box.x0 - m || x > box.x1 + m || z < box.z0 - m || z > box.z1 + m) continue;
      yield* this._know(S, i);
      if (rest()) yield;
    }
    this.open = was;
  }

  /** The same for the samples within r of a place (reach: only if one lies as near as that). */
  * ready(x, z, r, reach = Infinity) {
    const W = this.w, L = [], was = this.open, a = W._cellCoord(x - r, z - r), ax = a.gx, ay = a.gy, b = W._cellCoord(x + r, z + r), bx = b.gx, by = b.gy;
    const rest = () => { this.open = was; return due(); };
    for (let gy = ay; gy <= by; gy++) for (let gx = ax; gx <= bx; gx++) {
      const S = yield* this._cell(gx, gy);
      if (S) L.push(S);
      if (rest()) yield;
    }
    if (reach < Infinity && !L.some((S) => { for (let i = 0; i < S.n; i++) if (i % RUN === 0 && off(S, i, x, z, reach)) i += RUN - 1; else if ((S.a[i * F] - x) ** 2 + (S.a[i * F + 1] - z) ** 2 < reach * reach) return true; return false; })) return;
    for (const S of L) yield* this._linked(S, S.gx, S.gy);
    for (const S of L) for (let i = 0; i < S.n; i++) {
      if (i % RUN === 0 && off(S, i, x, z, r)) { i += RUN - 1; continue; }
      const dx = S.a[i * F] - x, dz = S.a[i * F + 1] - z;
      if (dx * dx + dz * dz > r * r) continue;
      yield* this._know(S, i);
      if (rest()) yield;
    }
    this.open = was;
  }

  // ------------------------------------------------------------------------------------------------ step 4
  // the sample of the line that runs through (x, z) along (tx, tz)
  _on(x, z, tx, tz, near) {
    let best = 6, S0 = null, i0 = -1;
    for (const S of near) {
      const A = S.a;
      for (let i = 0; i < S.n; i++) {
        if (i % RUN === 0 && off(S, i, x, z, 9)) { i += RUN - 1; continue; }
        const o = i * F, dx = A[o] - x, dz = A[o + 1] - z;
        if (dx > 9 || dx < -9 || dz > 9 || dz < -9) continue;
        const a = Math.abs(dx * tx + dz * tz), b = Math.abs(dz * tx - dx * tz), c = Math.abs(A[o + 2] * tx + A[o + 3] * tz), d = b * 4 + a * 0.12 + (1 - c) * 20;
        if (d < best) { best = d; S0 = S; i0 = i; }
      }
    }
    this._oi = i0;
    return S0;
  }
  /**
   * Height of the bed of a track at (x, z), where the track runs along the unit vector (tx, tz); NaN where no track is
   * or where it is on a bridge so long that nothing near tells. this.open: the answer rests on data still to come.
   */
  level(x, z, tx, tz) {
    const t0 = performance.now(), near = this._around(x, z, R2 + 1, []), S0 = this._on(x, z, tx, tz, near), i0 = this._oi;
    this.stats.levels++;
    if (!S0) return NaN;
    if (S0.pr[i0]) { const o = i0 * F, A = S0.a; return profileY(S0.pr[i0], S0.arc[i0] + (x - A[o]) * A[o + 2] + (z - A[o + 1]) * A[o + 3]); }
    const cable = S0.a[i0 * F + 6] >= CABLE, lim = cable ? 1 : STEEP, own = [];
    this._walk(S0, i0, R2 + 6, (S, i) => { own.push(S, i); return false; });
    // (the tracks beside it are picked out now: working out a height walks along the tracks, too, and marks them anew)
    const mark = this._mark, beside = [];
    for (const S of near) for (let i = 0; i < S.n; i++) { if (i % RUN === 0 && off(S, i, x, z, 29)) { i += RUN - 1; continue; } if (S.mark[i] === mark) continue; const dx = S.a[i * F] - x, dz = S.a[i * F + 1] - z; if (dx * dx + dz * dz < 800) beside.push(S, i); }
    let L = this._l, n = 0;
    const put = (S, i, line) => {
      const A = S.a, o = i * F, dx = A[o] - x, dz = A[o + 1] - z, a = dx * tx + dz * tz;
      if (a > R2 || a < -R2) return;
      let c = A[o + 2] * tx + A[o + 3] * tz, s = A[o + 3] * tx - A[o + 2] * tz;
      if (c < 0) { c = -c; s = -s; }
      if (c < 0.8 || (A[o + 6] >= CABLE) !== cable) return;
      const b = Math.abs(dz * tx - dx * tz - a * s / (1 + c));
      if (b > 7) return;
      const y = this._y3(S, i);
      if (y !== y) return;
      const k = a / R2, q = 1 - k * k;
      if (n * 4 + 4 > L.length) { const m = new Float64Array(L.length * 2); m.set(L); L = this._l = m; }
      L[n * 4] = a; L[n * 4 + 1] = y; L[n * 4 + 2] = q * q * A[o + 7] * (line ? 1 : 0.3 * (1 - b / 7)); L[n * 4 + 3] = line ? 1 : 0; n++;
    };
    // the line itself first, then with the tracks beside it as far as they lie at the same height
    let y = NaN, g = 0;
    const fit = (all) => {
      let s0 = 0, sa = 0, sh = 0, saa = 0, sah = 0;
      for (let i = 0; i < n; i++) {
        const a = L[i * 4], h = L[i * 4 + 1];
        let w = L[i * 4 + 2];
        if (all && !L[i * 4 + 3]) { const e = (h - y - g * a) / 0.3; w /= (1 + e * e) * (1 + e * e); }
        s0 += w; sa += w * a; sh += w * h; saa += w * a * a; sah += w * a * h;
      }
      if (s0 < 1e-3) return;
      const am = sa / s0, hm = sh / s0;
      g = (sah / s0 - am * hm) / (saa / s0 - am * am + 8);
      g = g > lim ? lim : g < -lim ? -lim : g;
      y = hm - g * am;
    };
    for (let q = 0; q < own.length; q += 2) put(own[q], own[q + 1], true);
    fit(false);
    if (y === y) {
      for (let q = 0; q < beside.length; q += 2) put(beside[q], beside[q + 1], false);
      fit(true);
    }
    this.stats.levelMs += performance.now() - t0;
    return y;
  }

  // ------------------------------------------------------------------------------------------------ lines with heights
  /**
   * The line of a track record of a map tile (js/world.js: _records) with the height of its bed: { n, p: [x, z, …], y, s,
   * t: [tx, tz, …], final }, points at most DP apart. Kept with the record. this.open as for level(). A bridge, and what
   * belongs to the same line of decks, has the height that js/water.js (tw: the water of that map tile) worked out for it.
   */
  profile(rd, tw) { const P = rd.track; if (!P || !(P.final || P.serial === this.w.hydro.serial)) run(this.trace(rd, tw)); if (!rd.track.final) this.open = true; return rd.track; }
  /** The same in small steps. */
  * trace(rd, tw) {
    const serial = this.w.hydro.serial;
    let P = rd.track;
    if (P && (P.final || P.serial === serial)) return;
    const was = this.open, p = rd.pts, m = p.length >> 1, X = [], Y = [], T = [], S = [], D = rd.di >= 0 && tw ? tw.deck(rd.di) : null, B = [];
    // (a bridge: the points where its line bends, and where it leaves the ground)
    if (D) { B.push(...D.s); for (let q = 0; q < D.spans.length; q += 4) B.push(D.spans[q], D.spans[q + 1]); }
    const pr = D ? null : rd.pr;                           // (its height is known)
    if (pr) for (let q = 0; q < pr.s.length; q++) B.push(pr.s[q]);
    this.open = !!D && !D.final;
    let s = 0, px = 0, pz = 0, rx = Infinity, rz = 0;
    const far = (x, z) => !D && !pr && !((x - rx) * (x - rx) + (z - rz) * (z - rz) < R2 * R2);
    const put = (x, z, tx, tz) => { X.push(x, z); T.push(tx, tz); S.push(s); Y.push(D ? tw.constructor.yAt(D, rd.s0 + s) : pr ? profileY(pr, rd.s0 + s) : this.level(x, z, tx, tz)); };
    for (let i = 0; i + 1 < m; i++) {
      const dx = p[i * 2 + 2] - p[i * 2], dz = p[i * 2 + 3] - p[i * 2 + 1], l = Math.sqrt(dx * dx + dz * dz);
      if (l < 1e-3) continue;
      const tx = dx / l, tz = dz / l, k = Math.ceil(l / DP);
      if (far(p[i * 2], p[i * 2 + 1])) { const o = this.open; this.open = was; rx = p[i * 2]; rz = p[i * 2 + 1]; yield* this.ready(rx, rz, 2 * R2 + 6); this.open = o; }
      if (!X.length) put(p[0], p[1], tx, tz);
      else { const b = Math.sqrt((tx + px) ** 2 + (tz + pz) ** 2) || 1; T[T.length - 2] = (tx + px) / b; T[T.length - 1] = (tz + pz) / b; }     // (at a bend: half way between the two)
      const s0 = s, at = [];
      for (let q = 1; q <= k; q++) at.push(q / k);
      if (D || pr) { for (const v of B) { const f = (v - rd.s0 - s0) / l; if (f * l > 0.05 && (1 - f) * l > 0.05) at.push(f); } at.sort((a, b) => a - b); }
      for (const f of at) {
        if ((s0 + l * f - s < 0.05 && f < 1) || (f < 1 && (1 - f) * l < 0.05)) continue;
        const x = p[i * 2] + dx * f, z = p[i * 2 + 1] + dz * f, o = this.open;
        if (far(x, z)) { this.open = was; rx = x; rz = z; yield* this.ready(x, z, 2 * R2 + 6); this.open = o; }
        s = s0 + l * f; put(x, z, tx, tz);
        if (due()) { const q = this.open; this.open = was; yield; this.open = q; }
      }
      px = tx; pz = tz;
    }
    // where nothing tells the height it runs straight from the last known place to the next
    const n = Y.length;
    for (let i = 0, last = -1; i <= n; i++) {
      if (i < n && Y[i] !== Y[i]) continue;
      if (i - last > 1) for (let q = last + 1; q < i; q++) Y[q] = last < 0 ? (i < n ? Y[i] : this.w.hydro.groundAt(X[q * 2], X[q * 2 + 1])) : i < n ? Y[last] + (Y[i] - Y[last]) * (S[q] - S[last]) / (S[i] - S[last]) : Y[last];
      last = i;
    }
    rd.track = { n, p: Float64Array.from(X), y: Float64Array.from(Y), s: Float64Array.from(S), t: Float64Array.from(T), final: !this.open, serial };
    this.open = was;
  }
  /** Height of the track nearest to (x, z), within `reach`; NaN: none there. */
  at(x, z, reach = 4) {
    const near = this._around(x, z, reach + DS, []);
    let best = Infinity, S0 = null, i0 = 0;
    for (const S of near) for (let i = 0; i < S.n; i++) {
      if (i % RUN === 0 && off(S, i, x, z, reach + DS)) { i += RUN - 1; continue; }
      const A = S.a, o = i * F, dx = x - A[o], dz = z - A[o + 1], h = A[o + 7] / 2, a = dx * A[o + 2] + dz * A[o + 3], e = Math.max(0, Math.abs(a) - h - 0.3), b = dx * A[o + 3] - dz * A[o + 2], d = b * b + e * e;
      if (d < best) { best = d; S0 = S; i0 = i; }
    }
    if (best > reach * reach) return NaN;
    const o = i0 * F, A = S0.a, a = (x - A[o]) * A[o + 2] + (z - A[o + 1]) * A[o + 3];
    return this.level(A[o] + A[o + 2] * a, A[o + 1] + A[o + 3] * a, A[o + 2], A[o + 3]);
  }
  /**
   * Marks in M (n × n squares of the rectangle r, row by row) those that lie within `reach` of a track of the cells around
   * (gx, gy). Returns false if a map tile that may have one is not at hand.
   */
  corridor(gx, gy, r, n, reach, M) {
    const W = this.w, sx = (r.x1 - r.x0) / n, sz = (r.z1 - r.z0) / n, R = reach + Math.sqrt(sx * sx + sz * sz) / 2;
    let known = true, any = false;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const ax = gx + dx, ay = gy + dy, tile = W._tiles.get(Math.floor(ax / K) * KEYM + Math.floor(ay / K));
      if (!tile || tile.state !== 'ready') { known = false; continue; }
      for (const rd of W._records(tile, ax, ay).roads) {
        if (!isTrack(rd) || rd.x1 + R < r.x0 || rd.x0 - R > r.x1 || rd.z1 + R < r.z0 || rd.z0 - R > r.z1) continue;
        const p = rd.pts;
        for (let k = 0; k + 3 < p.length; k += 2) {
          const x = p[k], z = p[k + 1], ex = p[k + 2] - x, ez = p[k + 3] - z, l2 = ex * ex + ez * ez || 1;
          const i0 = Math.max(0, Math.floor((Math.min(x, x + ex) - R - r.x0) / sx)), i1 = Math.min(n - 1, Math.floor((Math.max(x, x + ex) + R - r.x0) / sx));
          const j0 = Math.max(0, Math.floor((Math.min(z, z + ez) - R - r.z0) / sz)), j1 = Math.min(n - 1, Math.floor((Math.max(z, z + ez) + R - r.z0) / sz));
          for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
            if (M[j * n + i]) continue;
            const qx = r.x0 + (i + 0.5) * sx - x, qz = r.z0 + (j + 0.5) * sz - z;
            let t = (qx * ex + qz * ez) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
            if ((qx - ex * t) ** 2 + (qz - ez * t) ** 2 < R * R) { M[j * n + i] = 1; any = true; }
          }
        }
      }
    }
    this.hit = any;
    return known;
  }
}

// boxes [x0, z0, x1, z1, …] around the runs of samples; off(): does the run that begins with sample i lie further than r from a place?
function runs(a, n) {
  const B = new Float64Array(Math.ceil(n / RUN) * 4);
  for (let i = 0; i < n; i++) {
    const o = Math.floor(i / RUN) * 4, x = a[i * F], z = a[i * F + 1], q = i % RUN;
    if (!q || x < B[o]) B[o] = x; if (!q || z < B[o + 1]) B[o + 1] = z; if (!q || x > B[o + 2]) B[o + 2] = x; if (!q || z > B[o + 3]) B[o + 3] = z;
  }
  return B;
}
function off(S, i, x, z, r) { const B = S.runs, o = i / RUN * 4; return B[o] > x + r || B[o + 2] < x - r || B[o + 1] > z + r || B[o + 3] < z - r; }

// does a bridge of another way pass over the track r there?
function under(roads, r, x, z, tx, tz) {
  for (const b of roads) {
    if (!b.bridge || b.tunnel || b === r || b.cls === 'motorway' || (r.bridge && !(b.layer > r.layer))) continue;
    const h = b.width / 2 + b.sidewalk, m = h + 4;
    if (x < b.x0 - m || x > b.x1 + m || z < b.z0 - m || z > b.z1 + m) continue;
    const p = b.pts;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ex = p[i + 2] - p[i], ez = p[i + 3] - p[i + 1], l2 = ex * ex + ez * ez;
      if (l2 < 1e-6) continue;
      let t = ((x - p[i]) * ex + (z - p[i + 1]) * ez) / l2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const q = Math.abs(ex * tx + ez * tz) > 0.94 * Math.sqrt(l2) ? h : m;     // (one that runs along the track is above it or beside it)
      if ((p[i] + ex * t - x) ** 2 + (p[i + 1] + ez * t - z) ** 2 < q * q) return true;
    }
  }
  return false;
}
