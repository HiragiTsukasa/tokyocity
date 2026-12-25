// what of the measured parts goes into the files (what is assumed about a wall, its material and what stands on it, the reader works out itself: look() in walldata.js)
import { KIND, MARK } from './walls.mjs';
const hmean = (q) => { let s = 0, l = 0; for (let i = 1; i < q.f.length; i++) { const d = Math.hypot(q.p[i * 2] - q.p[i * 2 - 2], q.p[i * 2 + 1] - q.p[i * 2 - 1]); s += d * (q.h[i] - q.f[i] + q.h[i - 1] - q.f[i - 1]) / 2; l += d; } return l ? s / l : 0; };
const NATURAL = new Set([KIND.wood, KIND.open, KIND.park, KIND.farm]);
/**
 * true = a scarp of the terrain, not a wall anybody built. People build a wall to get level ground: at its foot or at its head the ground is nearly flat
 * (flat: the smaller one of the slopes from 1.5 to 7 m beyond the foot and beyond the head, flat.mjs). A scarp in a mountain side has steep ground on both
 * sides. Never where a house stands beside it (lb, hb: distance of the nearest building on the low and on the high side).
 */
export function scarp(q) {
  if (q.lb < 6 || q.hb < 6 || q.kind === KIND.castle || q.mark === MARK.rail || q.mark === MARK.express) return false; const run = q.w - 1.25, flat = Math.min(q.fl, q.fh);
  if (q.kind === KIND.wood) return flat > (run >= 2.5 ? 0.12 : 0.25);
  return flat > (NATURAL.has(q.kind) ? (run >= 2.5 ? 0.2 : 0.3) : 0.45);
}
/** kept chains; those dropped only for being short go to `short` (one that reaches the border of the tile is kept after all when the wall goes on in the next tile: both.mjs) */
export function select(D, stat, short = []) {
  const P = D.parts; for (const q of P) { q.H = hmean(q); } const kill = new Set(); P.forEach((q, i) => { if (scarp(q)) kill.add(i); else if (q.H < 0.3) kill.add(i); });
  // chains; short remains go
  const chains = []; let c = null; P.forEach((q, i) => { if (!c || !P[i - 1].go || !q.from) chains.push(c = []); if (kill.has(i)) { stat.drop += q.L; if (c.length) c[c.length - 1].cutE = 1; c = null; if (P[i].go) { chains.push(c = []); c.cutS = 1; } return; } c.push(q); });
  const out = []; for (const ch of chains) { if (!ch.length) continue; let L = 0; for (const q of ch) L += q.L; const e = ch[ch.length - 1], s = ch[0]; const tied = (s.ts ? 1 : 0) + (e.te ? 1 : 0); ch.forEach((q, i) => { q.go = i < ch.length - 1 ? 1 : 0; q.from = i ? 1 : 0; }); if (e.cutE) e.te = 0; if (ch.cutS) s.ts = 0; ch.L = L; if (L < 1.5 || (L < 4 && tied < 2) || slight(ch, L)) { stat.short += L; short.push(ch); continue; } out.push(ch); }
  return out;
}
/** little use for its bytes: a low bank gentler than 45 degrees all along, a low step wholly inside of buildings */
function slight(ch, L) { let H = 0; for (const q of ch) H = Math.max(H, q.H); return ch.every((q) => q.H < lean(q.w, q.H)) && (H < 1.8 || (H < 2.5 && L < 16)) || H < 1.5 && ch.every((q) => q.mark === MARK.building); }
/**
 * how far a wall leans back (m) that looks w metres wide on the 0.5 m grid. An upright wall looks 1.25 to 1.5 m wide there (concrete banks of the Kanda river, walls under 1 m,
 * made-up walls seen through laser points 0.5 to 0.7 m apart: leancal.mjs), one that leans by 1, 1.5, 2, 3 m looks 1.75, 2.25, 2.75, 3.75 m wide. A lean under 0.5 m cannot be seen.
 */
export const lean = (w, H = 9) => w < 1.65 ? 0 : w < 1.9 ? (H < 1 ? 0 : 0.75) : w - 0.75;
/** what the map says about a part: run (0.25 m steps), what stands on the top edge (0 nothing known, 1 a house, 2 a small street, 3 a main street), ev: barrier of the map (1 wall 2 fence 3 hedge 4 guard rail 5 retaining wall) + 8 x its material tag (1 concrete 2 stone 3 concrete block) */
export function facts(q) {
  const run = Math.min(40, Math.round(lean(q.w, q.H) * 4)), top = q.high < 2.5 && q.hb > 1 ? (/primary|secondary|tertiary|trunk|motorway/.test(q.hroad || '') ? 3 : 2) : q.hb < 0.6 ? 1 : 0; let ev = 0; const b = q.bar;
  if (b) { const m = String(b.m || b.w || ''); ev = b.h === 'retaining_wall' ? 5 : b.h === 'wall' || b.h === 'city_wall' ? 1 : b.h === 'fence' ? 2 : b.h === 'hedge' ? 3 : b.h === 'guard_rail' ? 4 : 0; if (ev) ev += 8 * (/stone|masonry/.test(m) ? 2 : /concrete_block|cinder|block/.test(m) ? 3 : /concrete/.test(m) ? 1 : 0); }
  return { run, top, ev };
}
