// what is at a place: node at.mjs x,z [r]
import * as H from './h.mjs';
const { deckAt } = H.levels, O = {};
for (const a of process.argv.slice(2)) {
  const [x, z] = a.split(',').map(Number), P = await H.place(a, 40); console.log('==', a);
  for (const t of P.B._tiles.values()) { const L = t.data && t.data.struct && t.data.struct.levels; if (L) for (const q of L.at(x, z, +(process.env.R || 6))) console.log(' data', 'code', q.code, 'layer', q.layer, 'kind', q.kind, 'src', q.src, 'y', q.y.toFixed(2), 'd', q.d.toFixed(1), 's', q.s.toFixed(1), 'of', L.lengthOf(q.line).toFixed(0)); }
  const c = P.cells.find((c) => x >= c.x0 && x < c.x1 && z >= c.z0 && z < c.z1); console.log(' ground', c.lat.heightAt(x, z).toFixed(2), 'dem', P.B.hydro.groundAt(x, z).toFixed(2));
  for (const rd of c.roads) { deckAt(rd.pts, new Float32Array(rd.pts.length / 2), x, z, O); if (O.e > +(process.env.R || 6) || O.over > 1) continue; let s = rd.s0; for (let i = 0; i < O.i; i++) s += Math.hypot(rd.pts[i * 2 + 2] - rd.pts[i * 2], rd.pts[i * 2 + 3] - rd.pts[i * 2 + 1]); s += O.t * Math.hypot(rd.pts[O.i * 2 + 2] - rd.pts[O.i * 2], rd.pts[O.i * 2 + 3] - rd.pts[O.i * 2 + 1]);
    const K = rd.di >= 0 ? c.hy.known(rd.di) : null, D = rd.di >= 0 ? c.hy.deck(rd.di) : null;
    console.log(' road', rd.cls, rd.sub, 'w', rd.width, 'e', O.e.toFixed(1), 'br', +rd.bridge, 'tu', +rd.tunnel, 'ly', rd.layer, 'di', rd.di, 's', s.toFixed(1), rd.name || '', 'pr', rd.pr ? 'k' + rd.pr.kind + ' ' + H.levels.profileY(rd.pr, s).toFixed(2) + ' open ' + rd.pr.open : null, K ? 'known k' + K.kind + ' ' + H.levels.profileY(K, s).toFixed(2) + ' ends ' + K.y[0].toFixed(2) + ' ' + K.y[K.y.length - 1].toFixed(2) + ' L ' + K.s[K.s.length - 1].toFixed(1) : '', D ? 'deck ' + H.levels.profileY(D, s).toFixed(2) + ' spans ' + D.spans.map((v) => +v.toFixed(1)).join(',') : '', rd.parts ? 'parts ' + rd.parts.map((p) => (p.ey ? 'up' + (p.of ? '/of' + (p.of.in ? 'in' : '') + p.of.lift.toFixed(2) : '') : 'gr') + p.len.toFixed(0) + (p.touch ? '[' + p.touch.map(Number).join('') + ']' : '')).join(' ') : ''); }
  for (const d of c.decks) if (!d.ring && x >= d.x0 && x <= d.x1 && z >= d.z0 && z <= d.z1) { const h = deckAt(d.pts, d.ey, x, z, O); if (O.e < 8 && !(O.over > 1)) console.log(' deck di', d.rd.di, 'y', h.toFixed(2), 'e', O.e.toFixed(1), 'l', d.l.toFixed(1), 'r', d.r.toFixed(1), 'th', d.th.toFixed(2)); }
}
