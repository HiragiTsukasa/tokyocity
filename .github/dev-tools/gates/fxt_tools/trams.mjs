// trams.mjs [name=lat,lon …]: for every tram track, per section of 2 m: in a street (carriageway + pavement), or how far from the nearest carriageways on both sides
import { rig, tileOf } from './rig.mjs';
const A = process.argv.slice(2).map((s) => { const [n, r] = s.split('='); return [n, r.split(',').map(Number)]; }), R = await rig(), done = new Set();
for (const [name, [lat, lon]] of A) {
  const t = tileOf(lat, lon), key = t.tx + '/' + t.ty; if (done.has(key)) continue; done.add(key);
  const { W } = await R.build(t.tx, t.ty); let tot = 0, inS = 0, bed = 0; const runs = [];
  const segs = []; for (const c of W.cells.values()) for (const r of c.roads) { if (r.tunnel || r.elev || ['path', 'rail', 'transit'].includes(r.cls)) continue; const p = r.pts; for (let i = 0; i + 3 < p.length; i += 2) segs.push([p[i], p[i + 1], p[i + 2] - p[i], p[i + 3] - p[i + 1], r.width / 2, r.sidewalk || 0, r.name || r.cls, r.cls]); }
  const gap = (x, z, nx, nz) => { // distance to the edge of the nearest carriageway on the side (nx, nz), parallel ones only
    let b = 99, nm = ''; for (const s of segs) { const l2 = s[2] * s[2] + s[3] * s[3] || 1, l = Math.sqrt(l2); if (Math.abs(s[2] * nz - s[3] * nx) / l < 0.8) continue; let u = ((x - s[0]) * s[2] + (z - s[1]) * s[3]) / l2; if (u < 0 || u > 1) continue; const dx = s[0] + s[2] * u - x, dz = s[1] + s[3] * u - z, d = dx * nx + dz * nz; if (d < -0.01) { const e = -s[4] - d * 0; if (Math.hypot(dx, dz) < s[4]) return [-1, s[6]]; continue; } const g = d - s[4]; if (g < b) { b = g; nm = s[6]; } } return [b, nm]; };
  for (const c of W.cells.values()) for (const r of c.roads) if (r.sub === 'tram' && r.line) {
    const L = r.line, p = L.pts; let run = null;
    for (let i = 0; i + 1 < L.s.length; i++) { const l = L.s[i + 1] - L.s[i]; if (l < 0.05) continue; const x = (p[i * 2] + p[i * 2 + 2]) / 2, z = (p[i * 2 + 1] + p[i * 2 + 3]) / 2, tx = (p[i * 2 + 2] - p[i * 2]) / l, tz = (p[i * 2 + 3] - p[i * 2 + 1]) / l; tot += l;
      const pv = L.paved; let paved = false; if (pv) for (let q = 0; q < pv.length; q += 4) if ((L.s[i] + L.s[i + 1]) / 2 > pv[q] && (L.s[i] + L.s[i + 1]) / 2 < pv[q + 1]) paved = true;
      const a = gap(x, z, tz, -tx), b = gap(x, z, -tz, tx), isBed = Number.isFinite(c.beds && c.beds.bedAt ? c.beds.bedAt(x, z) : NaN), k = paved ? 'P' : isBed ? 'B' : 'w'; if (k === 'P') inS += l; if (k === 'B') bed += l;
      if (!run || run.k !== k) { if (run) runs.push(run); run = { k, x: +x.toFixed(0), z: +z.toFixed(0), len: 0, a: [], b: [], cell: (c.gx % 8) + ',' + (c.gy % 8), nm: a[1] || b[1] }; } run.len += l; run.a.push(a[0]); run.b.push(b[0]); }
    if (run) runs.push(run);
  }
  console.log(name, 'tram', Math.round(tot), 'm, paved', Math.round(inS), 'bed', Math.round(bed));
  const med = (a) => { a = a.slice().sort((x, y) => x - y); return a[a.length >> 1].toFixed(1); };
  for (const q of runs) if (q.k !== 'P' && Math.min(...q.a, ...q.b) < 4) console.log('  ', q.k, q.x, q.z, 'cell', q.cell, 'len', q.len.toFixed(0), 'gap left', med(q.a), 'right', med(q.b), q.nm);
}
process.exit(0);
