// channel fits of the lines near a place: node fits.mjs <tile name | lat,lon> <x> <z> <radius>
import { make, WT } from './hy.mjs';
const A = process.argv.slice(2), p = WT.list.find((q) => q.name === A[0]) || { lat: +A[0].split(',')[0], lon: +A[0].split(',')[1] }, [x, z, R] = A.slice(1).map(Number);
const { H, at } = await make(); const tile = await at(p.lat, p.lon, 0), d = tile.data, tw = H.of(tile), L = d.water.line, C = d.coords;
for (let l = 0; l < tw.nl; l++) { const o = l * 9, a = L[o], n = L[o + 1]; let hit = false;
  for (let q = 0; q < n && !hit; q++) hit = Math.hypot(C[a + q * 2] - x, C[a + q * 2 + 1] - z) < R; if (!hit) continue;
  console.log('line', l, 'body', L[o + 2], 'hw', L[o + 3], 'n', n);
  for (let q = 0; q < n; q++) { if (Math.hypot(C[a + q * 2] - x, C[a + q * 2 + 1] - z) > R + 6) continue; const s = [q, C[a + q * 2].toFixed(1), C[a + q * 2 + 1].toFixed(1)]; for (let k = 0; k < 2; k++) { const c = tw._channel(l, q, k), t = tw._top(l, q, k); s.push('| ' + 'LR'[k] + ' w ' + c.w.toFixed(1) + '>' + tw._halfWidth(l, q, k).toFixed(1), 'T ' + c.T.toFixed(2) + '>' + t[0].toFixed(2), c.wall ? 'wall' : 'soft', 'W ' + c.W.toFixed(2), 'lim ' + d.water.lim[L[o + 4] + q * 4 + k * 2].toFixed(1) + '/' + d.water.lim[L[o + 4] + q * 4 + k * 2 + 1], 'h ' + Array.from(c.h).slice(0, 24).map((v) => v === v ? (v - c.W).toFixed(1) : '~').join(' ')); } console.log('  ', s.join(' ')); } }
process.exit(0);
