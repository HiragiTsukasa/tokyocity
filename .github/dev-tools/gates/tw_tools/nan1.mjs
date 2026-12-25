import { makeWorld, WT } from './wn.mjs';
const p = WT.P.ichigaya, M = await makeWorld(), tl = await M.at(p[0], p[1], 1), tw = M.W.hydro.of(tl);
const c = M.cell(tl.tx * 8 + 4, tl.ty * 8 + 0);
let n = 0; for (let r = 0; r < tw.nr && n < 5; r++) { const S = tw.shores[r]; if (!S) continue; for (let k = 0; k < S.n; k++) if (S.wall[k] !== 255 && !(S.L[k] === S.L[k]) || !(S.T[k] === S.T[k])) { console.log(r, k, 'T', S.T[k], 'L', S.L[k], 'L0', S.L0[k], 'T0', S.T0[k]); if (++n > 5) break; } }
const L = c.lat.h; let k = 0; for (const v of L) if (v !== v) k++; console.log('lattice NaN', k, L.length);
process.exit(0);
