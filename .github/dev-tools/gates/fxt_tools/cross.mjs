// cross.mjs [names…|lat,lon] [--list] [--tag t]: for the map tile of every place, with the real world code of $ROOT, no buildings in the way:
//  F  fence / guard pieces that stand across a street or path at its level while the track beside them passes well above or below it
//  L  … that stand across a way while track and way are at one level (open crossings: a fence there is wrong, too)
//  W  walks with the real steps of the player (Player._hop, height of the feet) along every way over / under every track: centre line and both pavements
//  C  room between the street and the underside of what passes above (tracks as decks, tracks in the air)
import fs from 'fs';
import { rig, tileOf, PLACES, ROOT } from './rig.mjs';
const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; }, tag = opt('tag', 'x'), list = args.includes('--list');
let names = args.filter((a, i) => !a.startsWith('--') && !(i && args[i - 1] === '--tag') && !(i && args[i - 1] === '--part'));
if (!names.length) names = Object.keys(PLACES);
{ const S = new Set(); names = names.filter((nm) => { const p = PLACES[nm] || nm.split(',').map(Number), t = tileOf(p[0], p[1]), k = t.tx + '/' + t.ty; if (S.has(k)) return false; S.add(k); return true; }); }
const part = opt('part', null); if (part) { const [k, n] = part.split('/').map(Number); names = names.filter((_, i) => i % n === k); }
const R = await rig(), { Player } = R, seen = new Set(), all = {};
const OK = { minor: 1, tertiary: 1, secondary: 1, primary: 1, trunk: 1, service: 1, path: 1 };
const isRail = (r) => r.cls === 'rail' || r.cls === 'transit';
const isec = (ax, az, bx, bz, cx, cz, dx, dz) => { const rx = bx - ax, rz = bz - az, ex = dx - cx, ez = dz - cz, det = rx * ez - rz * ex; if (Math.abs(det) < 1e-9) return null; const t = ((cx - ax) * ez - (cz - az) * ex) / det, u = ((cx - ax) * rz - (cz - az) * rx) / det; return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [t, u] : null; };
for (const nm of names) {
  const p = PLACES[nm] || nm.split(',').map(Number), t = tileOf(p[0], p[1]), key = t.tx + '/' + t.ty;
  if (seen.has(key)) { console.log(nm, 'same tile', key); continue; } seen.add(key);
  const t0 = Date.now(), { W, G } = await R.build(t.tx, t.ty), P = { G: { world: W }, radius: 0.35, _worldReady: () => true }, hop = (x, z, sx, sz, y) => Player.prototype._hop.call(P, x, z, sx, sz, y);
  const ways = [], rails = []; for (const c of W.cells.values()) for (const r of c.roads) { if (r.tunnel || r.elev) continue; if (isRail(r)) rails.push([r, c]); else if (OK[r.cls] && r.sub !== 'platform') ways.push([r, c]); }
  const cells = [...W.cells.values()], bx0 = Math.min(...cells.map((c) => c.x0)), bx1 = Math.max(...cells.map((c) => c.x1)), bz0 = Math.min(...cells.map((c) => c.z0)), bz1 = Math.max(...cells.map((c) => c.z1));
  // height at which a track is drawn at a place
  const trackAt = (x, z, reach = 9) => { let td = reach, ty = NaN, rr = null; for (const [r, c] of rails) { const L = r.line; if (!L || r.x1 + reach < x) continue; if (x < c.x0 - 20 || x > c.x1 + 20 || z < c.z0 - 20 || z > c.z1 + 20) continue; for (let m = 0; m + 1 < L.y.length; m++) { const px = L.pts[m * 2], pz = L.pts[m * 2 + 1], ex = L.pts[m * 2 + 2] - px, ez = L.pts[m * 2 + 3] - pz, l = ex * ex + ez * ez || 1; let g = ((x - px) * ex + (z - pz) * ez) / l; g = Math.max(0, Math.min(1, g)); const d = Math.hypot(px + ex * g - x, pz + ez * g - z); if (d < td) { td = d; ty = L.y[m] + (L.y[m + 1] - L.y[m]) * g; rr = r; } } } return { y: ty, d: td, r: rr }; };
  const wayY = (r, j, u, x, z) => r.ey && r.on && r.on[j] ? r.ey[j] + (r.ey[j + 1] - r.ey[j]) * u : W.terrainY(x, z);
  // offset lines of a way: its centre and the middle of its pavements
  const offs = (r) => { const o = [0]; if (r.sidewalk > 0.8) { const q = r.width / 2 + r.sidewalk / 2; o.push(q); if (r.swSide !== 1) o.push(-q); } return o; };
  // ---- fences across ways
  const F = [], L = [];
  for (const c of cells) for (const f of c.barriers) {
    const q = f.pts; if (!q || q.length < 4) continue;
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < q.length; i += 2) { x0 = Math.min(x0, q[i]); x1 = Math.max(x1, q[i]); z0 = Math.min(z0, q[i + 1]); z1 = Math.max(z1, q[i + 1]); }
    for (const [r] of ways) { const m = r.width / 2 + r.sidewalk; if (r.x1 + m < x0 || r.x0 - m > x1 || r.z1 + m < z0 || r.z0 - m > z1) continue;
      for (const o of offs(r)) for (let j = 0; j + 3 < r.pts.length; j += 2) { const ex = r.pts[j + 2] - r.pts[j], ez = r.pts[j + 3] - r.pts[j + 1], l = Math.hypot(ex, ez); if (l < 1e-3) continue; const ox = ez / l * o, oz = -ex / l * o;
        for (let i = 0; i + 3 < q.length; i += 2) { const h = isec(q[i], q[i + 1], q[i + 2], q[i + 3], r.pts[j] + ox, r.pts[j + 1] + oz, r.pts[j + 2] + ox, r.pts[j + 3] + oz); if (!h) continue; const x = q[i] + (q[i + 2] - q[i]) * h[0], z = q[i + 1] + (q[i + 3] - q[i + 1]) * h[0];
          const fy = f.y ? f.y[i / 2] + (f.y[i / 2 + 1] - f.y[i / 2]) * h[0] : W.terrainY(x, z), ry = wayY(r, j / 2, h[1], x, z); if (Math.abs(fy - ry) > 1.6) continue;
          const T = trackAt(x, z), e = { x: +x.toFixed(1), z: +z.toFixed(1), cls: r.cls, name: r.name || r.sub || '', o: +o.toFixed(1), fence: +fy.toFixed(2), way: +ry.toFixed(2), track: +T.y.toFixed(2), guard: !!f.guard, di: f.di, on: f.on ? f.on.length : 0 };
          (Math.abs(T.y - ry) > 1.5 ? F : L).push(e); } } }
  }
  const uniq = (A, r) => { const M = []; for (const e of A) if (!M.some((q) => q.name === e.name && q.cls === e.cls && Math.hypot(q.x - e.x, q.z - e.z) < r)) M.push(e); return M; };
  // ---- walks
  let walks = 0; const B = [], C = [], street = (r) => r.cls !== 'path' && r.cls !== 'service';
  for (const [r, c] of ways) {
    const q = r.pts, n = q.length >> 1, cum = [0]; for (let i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(q[i * 2] - q[i * 2 - 2], q[i * 2 + 1] - q[i * 2 - 1])); const Lw = cum[n - 1], hits = [];
    for (const [a] of rails) { if (a.x1 < r.x0 || a.x0 > r.x1 || a.z1 < r.z0 || a.z0 > r.z1 || !a.line) continue; const A = a.line; for (let k = 0; k + 1 < A.y.length; k++) for (let i = 0; i + 1 < n; i++) { const h = isec(q[i * 2], q[i * 2 + 1], q[i * 2 + 2], q[i * 2 + 3], A.pts[k * 2], A.pts[k * 2 + 1], A.pts[k * 2 + 2], A.pts[k * 2 + 3]); if (!h) continue; const x = q[i * 2] + (q[i * 2 + 2] - q[i * 2]) * h[0], z = q[i * 2 + 1] + (q[i * 2 + 3] - q[i * 2 + 1]) * h[0], ty = A.y[k] + (A.y[k + 1] - A.y[k]) * h[1], ry = wayY(r, i, h[0], x, z);
      hits.push(cum[i] + (cum[i + 1] - cum[i]) * h[0]); if (ty - ry > 0.35) { let th = 1.2; for (const d of c.decks) if (d.rail && d.rd.di === a.di) { th = d.th; break; } C.push({ x: +x.toFixed(1), z: +z.toFixed(1), cls: r.cls, name: r.name || r.sub || '', street: +ry.toFixed(2), track: +ty.toFixed(2), room: +(ty - th - ry).toFixed(2), sub: a.sub, di: a.di, br: a.bridge }); } } }
    if (!hits.length) continue; hits.sort((a, b) => a - b);
    for (const o of offs(r)) for (let i = 0; i < hits.length;) {
      let j = i; while (j + 1 < hits.length && hits[j + 1] - hits[j] < 16) j++; const a = Math.max(0, hits[i] - 14), b = Math.min(Lw, hits[j] + 14); i = j + 1;
      const at = (s) => { let k = 0; while (k < n - 2 && cum[k + 1] < s) k++; const e = cum[k + 1] - cum[k] || 1, f = Math.max(0, Math.min(1, (s - cum[k]) / e)), ex = q[k * 2 + 2] - q[k * 2], ez = q[k * 2 + 3] - q[k * 2 + 1], l = Math.hypot(ex, ez) || 1; return [q[k * 2] + ex * f + ez / l * o, q[k * 2 + 1] + ez * f - ex / l * o, k, f]; };
      const own = (x, z) => x > bx0 + 2 && x < bx1 - 2 && z > bz0 + 2 && z < bz1 - 2;
      let [x, z, k0, f0] = at(a), y = wayY(r, k0, f0, x, z), ok = true, s = a, stall = 0, why = null; if (!own(x, z)) continue; walks++;
      { const c0 = W.collide(x, z, 0.35, y); if (!c0.stop) { x = c0.x; z = c0.z; } y = W.floorY(x, z, y); }
      for (let g = 0; g < 4000; g++) {
        while (s < b && Math.hypot(at(s)[0] - x, at(s)[1] - z) < 1) s += 0.1; const [tx, tz] = at(Math.min(b, s)), d = Math.hypot(tx - x, tz - z); if (s >= b && d < 1.2) break; if (!own(x, z)) break;
        const sx = (tx - x) / d * 0.2, sz = (tz - z) / d * 0.2, h = hop(x, z, sx, sz, y); let m = 0; if (h) { m = d - Math.hypot(tx - h.x, tz - h.z); x = h.x; z = h.z; y = W.floorY(x, z, y); }
        if (m < 0.02) { if (++stall > 60) { ok = false; const nx = x + sx * 2, nz = z + sz * 2, f = W._fencePush(nx, nz, 0.35, y), kp = W._keep(nx, nz, y); why = f ? 'FENCE' : kp ? (kp.stop ? 'STOP' : 'push') : W.isBlocked(nx, nz, 0.35, false, y) ? 'BLD' : '?'; break; } } else stall = 0;
      }
      if (!ok) { const T = trackAt(x, z); B.push({ x: +x.toFixed(1), z: +z.toFixed(1), y: +y.toFixed(2), cls: r.cls, name: r.name || r.sub || '', o: +o.toFixed(1), why, track: +T.y.toFixed(2) }); }
    }
  }
  const st = (A) => A.filter(street), low = uniq(C.filter((e) => e.room < 3.5), 14).sort((a, b) => a.room - b.room), fB = B.filter((e) => e.why === 'FENCE' || e.why === 'BLD' && 0);
  const o = { cells: W.cells.size, fences: cells.reduce((a, c) => a + c.fences.length, 0), fenceM: Math.round(cells.reduce((a, c) => a + c.fences.reduce((s, f) => { for (let i = 0; i + 3 < f.pts.length; i += 2) s += Math.hypot(f.pts[i + 2] - f.pts[i], f.pts[i + 3] - f.pts[i + 1]); return s; }, 0), 0)), F: uniq(F, 6), L: uniq(L, 6), walks, B, low, crossings: C.length }; all[nm] = o;
  console.log(nm.padEnd(8, '　'), key, 'fence', o.fences, o.fenceM + 'm', '| across, apart: streets', st(o.F).length, 'paths', o.F.length - st(o.F).length, '| level: streets', st(o.L).length, 'paths', o.L.length - st(o.L).length, '| walks', walks, 'stuck: streets', st(B).length, 'paths', B.length - st(B).length, 'by fence', fB.length, '| room < 3.5:', st(low).length, '<1.9:', st(low).filter((e) => e.room < 1.9).length, Math.round((Date.now() - t0) / 1000) + 's');
  if (list) { for (const e of st(o.F).slice(0, 12)) console.log('   F', JSON.stringify(e)); for (const e of st(o.L).slice(0, 6)) console.log('   L', JSON.stringify(e)); for (const e of B.slice(0, 14)) console.log('   B', JSON.stringify(e)); for (const e of st(low).slice(0, 14)) console.log('   C', JSON.stringify(e)); }
}
fs.writeFileSync('../out/cross_' + tag + (part ? '_' + part.replace('/', 'of') : '') + '.json', JSON.stringify(all)); process.exit(0);
