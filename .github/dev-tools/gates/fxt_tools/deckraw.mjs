// deckraw.mjs x,z,r: the stored bridge lines near a place: chain, ends, levels asked from js/water.js
import { rig, tileOf } from './rig.mjs';
const [x, z, r] = process.argv[2].split(',').map(Number), R = await rig(), lat = 35.6812 - z / 110953.1, lon = 139.7671 + x / 90525.2, t = tileOf(lat, lon), { W } = await R.build(t.tx, t.ty, { cells: () => true });
const c = W._cellAt(x, z); console.log('cell decks', c.decks.length, 'keys', c.decks[0] ? Object.keys(c.decks[0]).join(',') : '');
for (const d of c.decks) { const p = d.pts || d.p; if (!p) continue; let near = 99; for (let i = 0; i < p.length; i += 2) near = Math.min(near, Math.hypot(p[i] - x, p[i + 1] - z)); if (near < r) console.log('deck', d.cls || '', d.name || '', 'w', d.hw || d.width, 'n', p.length / 2, 'from', p[0].toFixed(1), p[1].toFixed(1), 'to', p[p.length - 2].toFixed(1), p[p.length - 1].toFixed(1), 'y', d.y && d.y.length ? [d.y[0], d.y[d.y.length >> 1], d.y[d.y.length - 1]].map((q) => q.toFixed(2)).join(' ') : ''); }
for (const rd of c.roads) if (rd.bridge && Math.hypot(rd.pts[0] - x, rd.pts[1] - z) < r + 25) console.log('road', rd.cls, rd.name || '', 'layer', rd.layer, 'di', rd.di, Object.keys(rd).join(','));
const tw = c.tw || W.hydro.at(t.tx, t.ty); for (let i = 0; i < tw.nn; i++) { const N = tw.w.node, o = i * 6; if (Math.hypot(N[o] - x, N[o + 1] - z) < 25) { const q = tw.abut(i); console.log('node', i, [...N.slice(o, o + 6)].map((v) => +v.toFixed(2)).join(' '), 'lead', tw.w.lead[i * 2 + 1], 'abut', q.y.toFixed(2), 'raw', W.hydro.groundAt(N[o], N[o + 1]).toFixed(2)); } }
process.exit(0);
