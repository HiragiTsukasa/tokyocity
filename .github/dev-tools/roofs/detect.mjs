// The detector: roofs of real models that nobody carries.
//   ROOT=<checkout> node detect.mjs <places.json> <first> <count> <out.ndjson>
// Around every place (260 m) rays go up from the ground on a 2 m grid. A cell is "under a roof" when the ray meets the underside of a real
// model at least 1.8 m up. Cells under the same
// model form a roof. What can carry it: an upright face (of any model, or of what the game has put under it: posts,
// columns, walls along a way) that stands on the ground and reaches up to the roof (within 1.2 m of its underside).
// (A cell counts when the first thing over it is an underside, a face that looks down: inside a solid model the first thing is
// its roof, seen from within. A model that came without any underside is therefore not seen here.)
//   carried  such a face within 2 m of the roof           (false: A PLATE THAT NOBODY CARRIES)
//   own      one that belongs to the model itself or to what the game has built for it (false: it leans on its neighbours only)
//   span     the largest distance (m) from a cell of the roof to the nearest such face
// One line per roof of at least 8 m², one line { place, done, … } per place.
import fs from 'fs';
import { bench, triIndex, ROOT } from './rig.mjs';
import { fitPlace } from './fit.mjs';
const [, , listFile, first = '0', count = '4', outFile] = process.argv;
const places = JSON.parse(fs.readFileSync(listFile, 'utf8')).slice(+first, +first + +count);
const done = new Set();
if (fs.existsSync(outFile)) for (const l of fs.readFileSync(outFile, 'utf8').split('\n')) { if (!l) continue; try { const r = JSON.parse(l); if (r.done) done.add(r.place); } catch (e) { } }
const STEP = 2, RAD = 260;
for (const P of places) {
  if (done.has(P.id)) continue;
  const t0 = Date.now(), B = await bench({ lat: P.lat, lon: P.lon, R: 300, pr: RAD }), { pl, W, X, Z } = B;
  const ix = triIndex(pl, X, Z, 300), n = Math.ceil(2 * RAD / STEP), x0 = X - RAD, z0 = Z - RAD;
  const gY = new Float32Array(n * n), under = new Float32Array(n * n).fill(NaN), who = new Array(n * n), sup = new Float32Array(n * n).fill(-Infinity), supWho = new Array(n * n);
  const name = (o) => o[0].key + '#' + o[1];
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) { const x = x0 + (c + 0.5) * STEP, z = z0 + (r + 0.5) * STEP; let g = W.groundY(x, z); if (!(g === g)) g = W.terrainY ? W.terrainY(x, z) : 0; gY[r * n + c] = g; }
  // what stands: upright faces from the ground up
  const D = ix.D;
  for (let id = 0; id < ix.n; id++) {
    const o = id * 9, ax = D[o], ay = D[o + 1], az = D[o + 2], bx = D[o + 3], by = D[o + 4], bz = D[o + 5], cx = D[o + 6], cy = D[o + 7], cz = D[o + 8];
    const nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay), ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az), nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax), nl = Math.hypot(nx, ny, nz);
    if (!(nl > 1e-9) || Math.abs(ny) > 0.3 * nl) continue;
    const lo = Math.min(ay, by, cy), hi = Math.max(ay, by, cy);
    if (hi - lo < 1.8) continue;
    const pts = [[ax, az], [bx, bz], [cx, cz]], own = ix.own(id);
    for (let e = 0; e < 3; e++) { const p = pts[e], q = pts[(e + 1) % 3], l = Math.hypot(q[0] - p[0], q[1] - p[1]), m = Math.max(1, Math.ceil(l / 0.9));
      for (let j = 0; j <= m; j++) { const x = p[0] + (q[0] - p[0]) * j / m, z = p[1] + (q[1] - p[1]) * j / m, c = Math.floor((x - x0) / STEP), r = Math.floor((z - z0) / STEP); if (c < 0 || r < 0 || c >= n || r >= n) continue;
        const k = r * n + c; if (lo <= gY[k] + 0.6 && hi > sup[k]) { sup[k] = hi; supWho[k] = own; } } }
  }
  // what is under a roof
  const roofs = new Map();
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
    const k = r * n + c, x = x0 + (c + 0.5) * STEP, z = z0 + (r + 0.5) * STEP, g = gY[k];
    if (Math.hypot(x - X, z - Z) > RAD - 6) continue;
    const up = ix.hits([x, g + 0.3, z], [x, g + 45, z]);
    if (!up) continue;
    const u = g + 0.3 + up.f * 44.7;
    if (u - g < 1.8) continue;
    if (!(up.n[1] < -0.3)) continue;   // (no underside: the roof of a solid model seen from inside)
    under[k] = u; who[k] = up;
    const key = up.t.key + '#' + up.i;
    let R = roofs.get(key); if (!R) roofs.set(key, R = { t: up.t, i: up.i, cells: [] });
    R.cells.push(k);
  }
  const rows = [];
  let plates = 0, ownless = 0, far = 0;
  for (const [key, R] of roofs) {
    if (R.cells.length * STEP * STEP < 8) continue;
    let carried = false, own = false, span = 0, sx = 0, sz = 0, su = 0;
    for (const k of R.cells) {
      const c = k % n, r = (k - c) / n; let best = Infinity;
      sx += c; sz += r; su += under[k] - gY[k];
      for (let d = 0; d <= 12 && d - 1 < best; d++) for (let rr = r - d; rr <= r + d; rr++) for (let cc = c - d; cc <= c + d; cc++) {
        if (Math.max(Math.abs(rr - r), Math.abs(cc - c)) !== d || rr < 0 || cc < 0 || rr >= n || cc >= n) continue;
        const q = rr * n + cc; if (!(sup[q] >= under[k] - 1.2)) continue;
        const dist = Math.hypot(rr - r, cc - c) * STEP; if (dist < best) best = dist;
        if (d <= 1) { carried = true; const s = supWho[q]; if (s && s[0] === R.t && (s[1] === R.i || s[1] < 0)) own = true; }
      }
      if (best > span) span = best;
    }
    const m = R.cells.length, cv = R.i >= 0 && R.t.cv ? R.t.cv[R.i] : -1;
    rows.push({ place: P.id, key, cv, area: m * STEP * STEP, h: +(su / m).toFixed(1), x: +(x0 + (sx / m + 0.5) * STEP).toFixed(1), z: +(z0 + (sz / m + 0.5) * STEP).toFixed(1), carried, own, span: span === Infinity ? 99 : +span.toFixed(1) });
    if (!carried) plates++; if (!own) ownless++; if (span > 15) far++;
  }
  for (const r of rows) fs.appendFileSync(outFile, JSON.stringify(r) + '\n');
  // what the game has made of every model it has opened, and whether trains and walkers fit (fit.mjs)
  for (const t of pl._shown) if (t.cut) for (const [i, C] of t.cut) { const o = i * 12, b = t.bld; if (Math.hypot(Math.max(b[o] - X, 0, X - b[o + 2]), Math.max(b[o + 1] - Z, 0, Z - b[o + 3])) > RAD) continue;
    fs.appendFileSync(outFile, JSON.stringify({ place: P.id, model: t.key + '#' + i, cv: t.cv[i], mode: C.roof ? C.roof.mode : 0, posts: C.roof ? C.roof.posts.length / 2 : 0, top: +(b[o + 4] - (t.dip ? t.dip[i] : 0)).toFixed(1), rails: C.rails === C.rails && C.rails !== undefined ? +((t.seat ? t.seat[i] : 0) + b[o + 4] - C.rails).toFixed(1) : null, y0: C.y0 !== undefined ? +(C.y0 - C.hi).toFixed(1) : C.plan.ways.map((w) => +(w.y0 - w.hi).toFixed(1)) }) + '\n'); }
  fs.appendFileSync(outFile, JSON.stringify({ place: P.id, fit: fitPlace(P, B, ix) }) + '\n');
  fs.appendFileSync(outFile, JSON.stringify({ place: P.id, name: P.name, done: 1, roofs: rows.length, plates, ownless, far, tris: ix.n, ms: Date.now() - t0 }) + '\n');
  console.log(P.id, P.name, 'roofs', rows.length, 'plates', plates, 'ownless', ownless, 'far', far, 'ms', Date.now() - t0);
}
process.exit(0);
