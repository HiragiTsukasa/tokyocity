import { rig, tileOf } from './rig.mjs';
const [x, z] = process.argv[2].split(',').map(Number), di0 = +process.argv[3], R = await rig(), lat = 35.6812 - z / 110953.1, lon = 139.7671 + x / 90525.2, t = tileOf(lat, lon), { W } = await R.build(t.tx, t.ty), T = W.tracks;
for (const c of W.cells.values()) for (const r of c.roads) if (r.di === di0) {
  const tw = c.tw, L = r.line;
  console.log('cell', c.gx % 8, c.gy % 8, r.cls, 's0', r.s0.toFixed(1), 'len', r.len, 'pts', r.pts.length / 2, 'parts', r.parts ? r.parts.map((p) => (p.ey ? 'deck' : 'ground') + ' ' + p.s0.toFixed(1) + '+' + (p.len || 0).toFixed(1) + (p.skip ? ' skip' : '')).join(' | ') : 'none', 'air', L ? L.air.map((v) => +v.toFixed(1)).join(',') : '-');
  const P = tw.deck(di0); console.log('  deck s', Array.from(P.s).map((v) => +v.toFixed(0)).join(' ').slice(0, 300)); console.log('  deck Y', Array.from(P.y).map((v) => +v.toFixed(1)).join(' ').slice(0, 300)); console.log('  keys', Object.keys(P).join(','), 'touch', JSON.stringify(P.touch), 'runs', JSON.stringify(P.up || P.lift || P.runs || null));
  if (!R.once) { R.once = 1; let s = ''; for (let k = 0; k <= 30; k++) { const v = r.s0 + (L ? L.s[L.s.length - 1] : 100) * k / 30, y = tw.lifted(di0, v); s += ` ${v.toFixed(0)}:${y === y ? y.toFixed(1) : '-'}`; } console.log('  lifted', s); }
}
process.exit(0);
