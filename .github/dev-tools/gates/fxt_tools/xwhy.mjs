// xwhy.mjs x,z [x,z …]: why a crossing has the height it has: the street's samples, the steps 2, 3, 3b, 4 of the track, the deck
import { rig, tileOf } from './rig.mjs';
const P = process.argv.slice(2).map((s) => s.split(',').map(Number)), R = await rig(), done = new Map();
for (const [x, z] of P) {
  const lat = 35.6812 - z / 110953.1, lon = 139.7671 + x / 90525.2, t = tileOf(lat, lon), key = t.tx + '/' + t.ty;
  if (!done.has(key)) { done.clear(); done.set(key, await R.build(t.tx, t.ty)); }
  const { W } = done.get(key), T = W.tracks, F = 8, h = W.hydro;
  console.log(`== ${x},${z} drawn ground ${W.terrainY(x, z).toFixed(2)} raw ${h.groundAt(x, z).toFixed(2)}`);
  const near = T._around(x, z, 30, []), L = [];
  for (const S of near) for (const [i, l] of S.over || []) for (const c of l) { const d = Math.hypot(c.x - x, c.z - z); if (d < 25) L.push([d, S, i, c]); }
  L.sort((a, b) => a[0] - b[0]);
  for (const [d, S, i, c] of L.slice(0, 6)) {
    const tx = S.a[i * F + 2], tz = S.a[i * F + 3], y4 = T.level(c.x, c.z, tx, tz);
    let line = null; for (const cl of W.cells.values()) for (const r of cl.roads) { const A = r.line; if (!A) continue; for (let k = 0; k + 1 < A.y.length; k++) { const ax = A.pts[k * 2], az = A.pts[k * 2 + 1], ex = A.pts[k * 2 + 2] - ax, ez = A.pts[k * 2 + 3] - az, l2 = ex * ex + ez * ez || 1, u = ((c.x - ax) * ex + (c.z - az) * ez) / l2; if (u < 0 || u > 1) continue; const e = Math.hypot(ax + ex * u - c.x, az + ez * u - c.z); if (e < 0.6 && (!line || e < line[0])) line = [e, A.y[k] + (A.y[k + 1] - A.y[k]) * u, r.di, r.bridge]; } }
    console.log(`  at ${c.x.toFixed(1)},${c.z.toFixed(1)} (${d.toFixed(1)} m) br ${c.br} street y ${c.y0.toFixed(2)}/${c.y.toFixed(2)} raw ${h.groundAt(c.x, c.z).toFixed(2)} drawn ${W.terrainY(c.x, c.z).toFixed(2)} m ${c.m.toFixed(1)} room ${c.room} | kind ${S.a[i * F + 6]} raw ${S.a[i * F + 4].toFixed(2)} y1 ${T._y1(S, i).toFixed(2)} y2 ${T._y2(S, i).toFixed(2)} y3 ${T._y3(S, i).toFixed(2)} level ${y4.toFixed(2)} | drawn ${line ? line[1].toFixed(2) + ' di ' + line[2] : '-'} d ${line ? (line[1] - W.terrainY(c.x, c.z)).toFixed(2) : ''}`);
  }
}
process.exit(0);
