// xing.mjs <tag> [k/n]: every crossing of a track with a street or path in the tiles of the 48 places: level of the track (as drawn), of the way there, who is a bridge in the map
import fs from 'fs';
import { rig, tileOf, PLACES } from './rig.mjs';
const [tag, part] = process.argv.slice(2), R = await rig(), seen = new Set(), out = [], SL = { total: 0, list: [] };
let names = Object.keys(PLACES).filter((nm) => { const t = tileOf(...PLACES[nm]), k = t.tx + '/' + t.ty; if (seen.has(k)) return false; seen.add(k); return true; });
if (part) { const [k, n] = part.split('/').map(Number); names = names.filter((_, i) => i % n === k); }
const isRail = (r) => r.cls === 'rail' || r.cls === 'transit';
const isec = (ax, az, bx, bz, cx, cz, dx, dz) => { const rx = bx - ax, rz = bz - az, ex = dx - cx, ez = dz - cz, det = rx * ez - rz * ex; if (Math.abs(det) < 1e-9) return null; const t = ((cx - ax) * ez - (cz - az) * ex) / det, u = ((cx - ax) * rz - (cz - az) * rx) / det; return t >= 0 && t <= 1 && u >= 0 && u <= 1 ? [t, u] : null; };
for (const nm of names) {
  const t = tileOf(...PLACES[nm]), { W } = await R.build(t.tx, t.ty), ways = [], rails = [];
  for (const c of W.cells.values()) for (const r of c.roads) { if (r.tunnel || r.elev) continue; if (isRail(r)) rails.push([r, c]); else if (r.sub !== 'platform' && r.cls !== 'motorway') ways.push([r, c]); }
  let n = 0;
  for (const [r, c] of ways) for (const [a, ca] of rails) { const A = a.line; if (!A || a.x1 < r.x0 || a.x0 > r.x1 || a.z1 < r.z0 || a.z0 > r.z1) continue; const q = r.pts;
    for (let k = 0; k + 1 < A.y.length; k++) for (let i = 0; i + 3 < q.length; i += 2) { const h = isec(q[i], q[i + 1], q[i + 2], q[i + 3], A.pts[k * 2], A.pts[k * 2 + 1], A.pts[k * 2 + 2], A.pts[k * 2 + 3]); if (!h) continue;
      const x = q[i] + (q[i + 2] - q[i]) * h[0], z = q[i + 1] + (q[i + 3] - q[i + 1]) * h[0], ty = A.y[k] + (A.y[k + 1] - A.y[k]) * h[1], up = !!(r.ey && r.on && r.on[i / 2]), ry = up ? r.ey[i / 2] + (r.ey[i / 2 + 1] - r.ey[i / 2]) * h[0] : W.terrainY(x, z), g = R.geo.worldToLonLat ? 0 : 0;
      const deck = c.decks.concat(ca.decks).find((d) => d.rail && d.rd.di === a.di && a.di >= 0);
      out.push({ nm, x: +x.toFixed(1), z: +z.toFixed(1), cls: r.cls, name: r.name || r.sub || '', way: +ry.toFixed(2), track: +ty.toFixed(2), d: +(ty - ry).toFixed(2), tb: !!a.bridge, wb: !!r.bridge, up, sub: a.sub, di: a.di, th: deck ? +deck.th.toFixed(2) : 0 }); n++; } }
  // gradients of the tracks as drawn (cable cars excepted): metres of line by steepness
  for (const [a] of rails) { const A = a.line; if (!A || a.sub === 'funicular') continue; for (let k = 0; k + 1 < A.y.length; k++) { const l = Math.hypot(A.pts[k * 2 + 2] - A.pts[k * 2], A.pts[k * 2 + 3] - A.pts[k * 2 + 1]); if (l < 1.5) continue; const m = Math.abs(A.y[k + 1] - A.y[k]) / l; SL.total += l; for (const v of [0.03, 0.05, 0.08, 0.12, 0.2]) if (m > v) SL[v] = (SL[v] || 0) + l; if (m > 0.05) SL.list.push([nm, +A.pts[k * 2].toFixed(1), +A.pts[k * 2 + 1].toFixed(1), +m.toFixed(3), +l.toFixed(1), +A.y[k].toFixed(2), a.di]); } }
  console.log(nm, n);
}
fs.writeFileSync('../out/xing_' + tag + (part ? '_' + part.replace('/', 'of') : '') + '.json', JSON.stringify(out)); fs.writeFileSync('../out/slope_' + tag + (part ? '_' + part.replace('/', 'of') : '') + '.json', JSON.stringify(SL)); process.exit(0);
