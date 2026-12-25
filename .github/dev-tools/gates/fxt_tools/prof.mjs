// prof.mjs x,z,r …: the samples of the tracks within r of a place: raw, y1, y2, y3, level, what crosses
import { rig, tileOf } from './rig.mjs';
const P = process.argv.slice(2).map((s) => s.split(',').map(Number)), R = await rig(), done = new Map();
for (const [x, z, r] of P) {
  const lat = 35.6812 - z / 110953.1, lon = 139.7671 + x / 90525.2, t = tileOf(lat, lon), key = t.tx + '/' + t.ty;
  if (!done.has(key)) { done.clear(); done.set(key, await R.build(t.tx, t.ty)); }
  const { W } = done.get(key), T = W.tracks, F = 8;
  console.log(`== ${x},${z}`);
  for (const S of T._around(x, z, r, [])) for (let i = 0; i < S.n; i++) {
    const X = S.a[i * F], Z = S.a[i * F + 1]; if (Math.hypot(X - x, Z - z) > r) continue;
    const c = S.over && S.over.get(i);
    console.log(`  ${S.gx % 8},${S.gy % 8} ${String(i).padStart(3)} ${X.toFixed(1)},${Z.toFixed(1)} dir ${S.a[i * F + 2].toFixed(2)},${S.a[i * F + 3].toFixed(2)} k${S.a[i * F + 6]} raw ${S.a[i * F + 4].toFixed(2)} y1 ${T._y1(S, i).toFixed(2)} y2 ${T._y2(S, i).toFixed(2)} y3 ${T._y3 ? T._y3(S, i).toFixed(2) : ''} lev ${T.level(X, Z, S.a[i * F + 2], S.a[i * F + 3]).toFixed(2)} n${S.next[i]} p${S.prev[i]} ${S.beneath && S.beneath.has(i) ? 'beneath low=' + S.beneath.get(i).low : ''} ${c ? c.map((q) => `[y0 ${q.y0.toFixed(2)} y ${q.y.toFixed(2)} room ${q.room} br ${q.br} low ${q.low} m ${q.m.toFixed(1)}]`).join('') : ''}`);
  }
}
process.exit(0);
