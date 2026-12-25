// one bridge way: its supports, cut ends and the profile (data under its middle line, deck): TWROOT=… node deck.mjs <x:z> <name part>
import { makeWorld, geo } from '/tmp/claude-0/s/543019230490/scratchpad/tw/tools/wn.mjs';
const [x0, z0] = process.argv[2].split(':').map(Number), NAME = process.argv[3] || '';
const ll = geo.worldToLonLat(x0, z0), M = await makeWorld(), tl = await M.at(ll.lat, ll.lon, 1), W = M.W, tw = W.hydro.of(tl);
const cc = W._cellCoord(x0, z0), R = W._split(tl, W._records(tl, cc.gx, cc.gy));
for (const r of R.roads) { if (NAME && !(r.name || '').includes(NAME)) continue; let d = 1e9; for (let i = 0; i < r.pts.length; i += 2) d = Math.min(d, Math.hypot(r.pts[i] - x0, r.pts[i + 1] - z0)); if (d > 60) continue; console.log(r.cls, r.name || '', 'bridge', !!r.bridge, 'layer', r.layer, 'w', r.width.toFixed(1), 'cap', r.cap, 'swSide', r.swSide, 'pts', Array.from(r.pts).map((v) => v.toFixed(1)).join(' '), r.ey ? 'ey ' + Array.from(r.ey).map((v) => v.toFixed(1)).join(' ') : '', r.on ? 'on ' + Array.from(r.on).join('') : ''); }
console.log('ground records:'); for (const r of R.ground) { let d = 1e9; for (let i = 0; i < r.pts.length; i += 2) d = Math.min(d, Math.hypot(r.pts[i] - x0, r.pts[i + 1] - z0)); if (d > 40 || r.cls === 'path') continue; console.log('  ', r.cls, r.name || '', 'bridge', !!r.bridge, 'layer', r.layer, 'w', r.width.toFixed(1), 'cap', r.cap, 'sw', r.sidewalk, r.swSide, 'pts', Array.from(r.pts).map((v) => v.toFixed(1)).slice(0, 12).join(' ')); }
process.exit(0);
