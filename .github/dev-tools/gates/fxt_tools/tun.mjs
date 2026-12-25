// tun.mjs <tag> k/n: tracks on the surface that cross a road tunnel of the map: elevation there, at the mouths, level of the track
import fs from 'fs';
import { rig, tileOf, PLACES } from './rig.mjs';
const [tag, part] = process.argv.slice(2), R = await rig(), seen = new Set(), out = [];
let names = Object.keys(PLACES).filter((nm) => { const t = tileOf(...PLACES[nm]), k = t.tx + '/' + t.ty; if (seen.has(k)) return false; seen.add(k); return true; });
if (part) { const [k, n] = part.split('/').map(Number); names = names.filter((_, i) => i % n === k); }
const isRail = (r) => r.cls === 'rail' || r.cls === 'transit';
for (const nm of names) {
  const t = tileOf(...PLACES[nm]), { W } = await R.build(t.tx, t.ty), tuns = [], rails = [], h = W.hydro, open = [];
  for (const c of W.cells.values()) for (const r of c.roads) { if (r.elev) continue; if (isRail(r)) { if (!r.tunnel) rails.push(r); } else if (r.cls !== 'path' && r.tunnel) tuns.push(r); else if (r.cls !== 'path') { open.push([r.pts[0], r.pts[1]], [r.pts[r.pts.length - 2], r.pts[r.pts.length - 1]]); } }
  // chains of tunnel pieces
  const ends = (r) => { const p = r.pts, e = p.length - 2; return [[p[0], p[1]], [p[e], p[e + 1]]]; }, near = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) < 0.8;
  for (const r of tuns) { const q = r.pts; for (const a of rails) { const A = a.pts; if (a.x1 < r.x0 || a.x0 > r.x1 || a.z1 < r.z0 || a.z0 > r.z1) continue;
    for (let k = 0; k + 3 < A.length; k += 2) for (let i = 0; i + 3 < q.length; i += 2) { const ax = q[i], az = q[i + 1], rx = q[i + 2] - ax, rz = q[i + 3] - az, ex = A[k + 2] - A[k], ez = A[k + 3] - A[k + 1], det = rx * ez - rz * ex; if (Math.abs(det) < 1e-9) continue; const u = ((A[k] - ax) * ez - (A[k + 1] - az) * ex) / det, v = ((A[k] - ax) * rz - (A[k + 1] - az) * rx) / det; if (u < 0 || u > 1 || v < 0 || v > 1) continue;
      const x = ax + rx * u, z = az + rz * u; 
      // walk both ways along the tunnel to its mouths
      const M = [];
      for (const dir of [0, 1]) { let cur = r, at = ends(r)[dir], len = 0; { const p = r.pts; let L = 0, s = 0; for (let j = 0; j + 3 < p.length; j += 2) { const l = Math.hypot(p[j + 2] - p[j], p[j + 3] - p[j + 1]); if (j < i) s += l; else if (j === i) s += l * u; L += l; } len = dir ? L - s : s; }
        const done = new Set([r]); for (let g = 0; g < 40; g++) { if (open.some((o) => near(o, at))) break; const nx = tuns.find((o) => !done.has(o) && ends(o).some((e) => near(e, at))); if (!nx) { at = null; break; } done.add(nx); const E = ends(nx), w = near(E[0], at) ? 1 : 0; const p = nx.pts; for (let j = 0; j + 3 < p.length; j += 2) len += Math.hypot(p[j + 2] - p[j], p[j + 3] - p[j + 1]); at = E[w]; }
        M.push(at ? [+len.toFixed(1), +h.groundAt(at[0], at[1]).toFixed(2)] : null); }
      const L = Math.hypot(ex, ez) || 1, lev = W.tracks.level(x, z, ex / L, ez / L);
      out.push({ nm, x: +x.toFixed(1), z: +z.toFixed(1), cls: r.cls, name: r.name || '', layer: r.layer, raw: +h.groundAt(x, z).toFixed(2), m0: M[0], m1: M[1], track: +lev.toFixed(2), tb: !!a.bridge, way: +W.terrainY(x, z).toFixed(2), di: a.di, sub: a.sub, up: false, wb: false, d: 0 }); } } }
  console.log(nm, out.length);
}
fs.writeFileSync('../out/xing_' + tag + '_' + part.replace('/', 'of') + '.json', JSON.stringify(out)); process.exit(0);
