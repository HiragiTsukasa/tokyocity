// node crossings.mjs <name>: level crossings that stay at grade
import { makeWorld, WT } from './wn.mjs';
const PL = { shinagawa: [35.6285, 139.7387], nerima: [35.7365, 139.6528], hachioji: [35.6553, 139.3386], shibuya: [35.6585, 139.7013], oji: [35.7528, 139.7378], tama: [35.6365, 139.4460], ueno: [35.7138, 139.7773] };
for (const nm of process.argv.slice(2)) { const p = PL[nm] || WT.P[nm] || nm.split(',').map(Number), M = await makeWorld(), tl = await M.at(p[0], p[1], 1), out = [];
  for (let cy = 0; cy < 8; cy++) for (let cx = 0; cx < 8; cx++) { const c = M.cell(tl.tx * 8 + cx, tl.ty * 8 + cy); M.W._levels(c, tl); const xr = c.railCrossings; for (let i = 0; i < xr.length; i += 8) if (xr[i + 6] === 0) out.push(xr[i].toFixed(0) + ',' + xr[i + 1].toFixed(0) + ' w' + (xr[i + 4] * 2).toFixed(0)); }
  console.log(nm, out.length, out.slice(0, 60).join('  ')); }
process.exit(0);
