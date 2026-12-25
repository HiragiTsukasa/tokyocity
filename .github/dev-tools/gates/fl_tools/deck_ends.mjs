// ends of a deck: node type, leads and the ground around. usage: node deck_ends.mjs lat,lon deck
import { rig, tileOf } from './nodeworld.mjs';
const [lat, lon] = process.argv[2].split(',').map(Number), { tx, ty } = tileOf(lat, lon), d = +process.argv[3];
const R = await rig(); const { W } = await R.build(tx, ty, { cells: () => false });
const H = W.hydro, tw = H.of(W._tiles.get(tx * R.KEYM + ty)), D = tw.w.deck, N = tw.w.node, C = tw.C; tw._graph(); tw.deck(d);
for (const e of [0, 1]) { const n = D[d * 13 + 2 + e], o = n * 5; const L = tw.w.lead; console.log('end', e, 'node', n, 'at', N[o].toFixed(1), N[o + 1].toFixed(1), 'type', N[o + 2], 'land', N[o + 3], 'comp', N[o + 4], 'lead', L[n * 2 + 1], 'abut', JSON.stringify({ ...tw.abut(n), p: undefined }));
  const P = tw.w.way, a = L[n * 2]; const out = []; for (let i = 0; i < L[n * 2 + 1]; i++) out.push(P[a + i * 2].toFixed(0) + ',' + P[a + i * 2 + 1].toFixed(0) + ':' + H.groundAt(P[a + i * 2], P[a + i * 2 + 1]).toFixed(2)); console.log('   lead', out.join(' ')); 
  for (const q of tw.ends[n]) console.log('   joined', q.d, 'cls', D[q.d * 13 + 8], q.mate ? 'mate ' + q.mate.d : ''); }
// profile along the axis beyond both ends
const a = D[d * 13], n = D[d * 13 + 1], x0 = C[a], z0 = C[a + 1], x1 = C[a + n * 2 - 2], z1 = C[a + n * 2 - 1], l = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / l, uz = (z1 - z0) / l;
const line = []; for (let s = -60; s <= l + 60; s += 6) { if (s > 40 && s < l - 60) continue; line.push(s.toFixed(0) + ':' + [-20, 0, 20].map((o) => H.groundAt(x0 + ux * s + uz * o, z0 + uz * s - ux * o).toFixed(1)).join('/')); } console.log(line.join('  '));
