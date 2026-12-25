// Stairs, escalators, moving walkways and lifts: path, width, flights and landings, steps, handrails, checks against the map.
//   NODE_USE_ENV_PROXY=1 nice -n 15 node stairs.mjs [lines.ndjson]        about 5 minutes, in the background
//   test of some places only, without the lifts: BOX="x0,z0,x1,z1;..." STAIRS_OUT=/some/folder/ node stairs.mjs
// in:  st-levels/data (map stairs with tags), level lines of sd-levels (heights of the ends by map way id, else by place), 0.5 m ground grids of sd-walls,
//      work/stairpts.ndjson (scan profiles, stairpts.py), work/map (what the game draws), work/osm/conveying.ndjson, nodes.ndjson, support.ndjson (lifts)
// out: work/stairs.ndjson, work/lifts.ndjson, work/conflicts_stairs.json
import fs from 'fs';
import { ROOT, ME, tileOf, ll2w } from './lib/geo.mjs';
import { Hash, allDecks, dirs } from './lib/decks.mjs';
import { flagsAt, F } from './lib/raster.mjs';
import { loadLines } from './lib/lines.mjs'; import { segments, follow } from './lib/follow.mjs';
const { dem } = await import(ROOT + 'st-bridges/scripts/dem.mjs'), { readGrid } = await import(ROOT + 'sd-walls/tools/geo.mjs');
const t0 = Date.now(), T = () => ((Date.now() - t0) / 1000).toFixed(0) + ' s', rd = f => fs.readFileSync(f, 'utf8').split('\n').filter(Boolean), r2 = v => Math.round(v * 100) / 100;
export const PR = { FOOT_AIR: 1, HEAD_AIR: 2, ROAD: 4, BUILDING: 8, STEEP: 16, NO_HEIGHT: 32, INCLINE: 64, COUNT: 128 };

// ==== inputs ===================================================================================================
const LN = loadLines(process.argv[2]); console.log('lines', LN.n, LN.final ? '(final)' : '(preliminary)', T());
const RAW = JSON.parse(fs.readFileSync(ROOT + 'st-levels/data/steps_tokyo.json')), KIND = new Map(JSON.parse(fs.readFileSync(ROOT + 'st-levels/data/stairs_z15.json')).map(z => [z.id, z.kind]));
const SCAN = new Map(rd(ME + 'work/stairpts.ndjson').map(l => { const r = JSON.parse(l); return [r.id, r]; }));
{ const have = new Set(RAW.map(s => s.id)); for (const l of rd(ME + 'work/osm/conveying.ndjson')) { const w = JSON.parse(l); if (have.has(w.id) || w.tags.highway === 'steps' || w.tags.conveying === 'no') continue; RAW.push({ id: w.id, ll: w.ll, nd: w.nd, tags: w.tags, flat: 1 }); } }
const deg = new Map(), deckNode = new Set(); for (const s of RAW) for (const k of [0, s.nd.length - 1]) deg.set(s.nd[k], (deg.get(s.nd[k]) || 0) + 1);
for (const f of ['walk', 'road']) for (const l of rd(ROOT + 'st-levels/data/osm/' + f + '.ndjson')) { const i = l.indexOf('"nd":['); if (i < 0) continue; const nd = l.slice(i + 6, l.indexOf(']', i)).split(','), up = /"bridge":"(?!no)/.test(l) || /"layer":"[1-9]/.test(l); for (const q of nd) { const v = +q; if (deg.has(v)) { deg.set(v, deg.get(v) + 1); if (up) deckNode.add(v); } } }
const DK = new Hash(10); { const { roadD, railD } = allDecks(); for (const d of [...roadD, ...railD]) { dirs(d.S); for (const p of d.S) DK.add(p.x, p.z, p); } } console.log('map stairs', RAW.length, 'scan profiles', SCAN.size, T());

const G = new Map(), grid = (x, z) => { const t = tileOf(x, z), k = t[0] + '_' + t[1]; let g = G.get(k); if (g === undefined) { try { g = readGrid(t[0], t[1]); } catch (e) { g = null; } G.set(k, g); while (G.size > 3) G.delete(G.keys().next().value); } return g ? g.at(x, z) : NaN; };
const S = RAW.filter(s => s.tags.indoor !== 'yes' && s.ll.length > 1).map(s => { const p = s.ll.map(q => ll2w(q[0], q[1])), Q = [p[0]]; for (const v of p) { const a = Q[Q.length - 1]; if (Math.hypot(v[0] - a[0], v[1] - a[1]) > .05) Q.push(v); } const c = [0]; for (let i = 1; i < Q.length; i++) c.push(c[i - 1] + Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1])); return { id: s.id, t: s.tags, nd: s.nd, p: Q, c, L: c[c.length - 1], flat: s.flat, k: KIND.get(s.id) || (s.flat ? 'flat' : 'ground'), tile: tileOf(p[0][0], p[0][1]) }; }).filter(s => s.L > .3 && s.L < 400 && Number.isFinite(s.tile[0])).sort((a, b) => a.tile[0] - b.tile[0] || a.tile[1] - b.tile[1]);
// LIFTS_ONLY=1: leave work/stairs.ndjson as it is and do the lifts again
const LIFTS_ONLY = !!process.env.LIFTS_ONLY; if (LIFTS_ONLY) S.length = 0;
const BOX = process.env.BOX && process.env.BOX.split(';').map(b => b.split(',').map(Number)); if (BOX) { const q = S.filter(s => BOX.some(b => s.p[0][0] > b[0] && s.p[0][0] < b[2] && s.p[0][1] > b[1] && s.p[0][1] < b[3])); S.length = 0; S.push(...q); } // test: only stairs in boxes x0,z0,x1,z1;...
const D = await dem(S.flatMap(s => s.p)); console.log('to do', S.length, T());
const num = v => { const f = parseFloat(String(v || '').replace(',', '.')); return Number.isFinite(f) ? f : 0; }, ground = (x, z) => { const g = grid(x, z); return Number.isFinite(g) ? g : D.h(x, z); };

// ==== geometry =================================================================================================
const at = (s, u) => { u = Math.max(0, Math.min(s.L, u)); let i = 0; while (i < s.c.length - 2 && s.c[i + 1] < u) i++; const k = (u - s.c[i]) / (s.c[i + 1] - s.c[i] || 1); return [s.p[i][0] + (s.p[i + 1][0] - s.p[i][0]) * k, s.p[i][1] + (s.p[i + 1][1] - s.p[i][1]) * k]; };
const dirAt = (s, e) => { const a = at(s, e ? s.L - .8 : 0), b = at(s, e ? s.L : .8), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
// part of the path between two distances
function part(s, a, b) { const p = [at(s, a)]; for (let i = 1; i < s.c.length - 1; i++) if (s.c[i] > a + .1 && s.c[i] < b - .1) p.push(s.p[i]); p.push(at(s, b)); const c = [0]; for (let i = 1; i < p.length; i++) c.push(c[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); return { ...s, p, c, L: c[c.length - 1] }; }

// ==== heights of the ends ======================================================================================
function level(s, e, low) { const q = e ? s.p[s.p.length - 1] : s.p[0], own = LN.wayAt(s.id, q[0], q[1]), g = ground(q[0], q[1]); if (own !== null) return [own, 'line', g]; const up = deckNode.has(s.nd[e ? s.nd.length - 1 : 0]), y = LN.near(q[0], q[1], 1.1, v => !low && v < g - 1.8 ? 9 : up === (v - g > 1.5) ? 0 : .6); return y !== null ? [y, 'near', g] : [g, 'ground', g]; }
// how far an end reaches into a carriageway, a building or onto the deck it belongs to
function trim(s, e, y, g) {
  const f = d => { const q = at(s, e ? s.L - d : d); return flagsAt(q[0], q[1]); }, lim = Math.min(9, s.L * .7), first = f(0), up = y - g > 1.6; let why = null;
  if (up) { let hw = 0; const q = at(s, e ? s.L : 0), v = dirAt(s, e); DK.near(q[0], q[1], 8, p => { const ex = q[0] - p.x, ez = q[1] - p.z, a = ex * p.dx + ez * p.dz, o = -ex * p.dz + ez * p.dx; if (Math.abs(a) > 5 || Math.abs(p.y - y) > 1.2 || o < -p.L - .3 || o > p.R + .3) return; const sn = -v[0] * p.dz + v[1] * p.dx, c = Math.abs(sn); if (c < .45) return; const inward = e ? sn > 0 : sn < 0; // stair comes from the left (−) or the right side of the deck
      const d = inward ? o + p.L : p.R - o; hw = Math.max(hw, Math.min(3.5, d / c)); }); return [Math.min(hw, s.L * .45), hw ? 'deck' : null]; }
  if (first & F.ROAD) { for (let d = .25; d <= lim; d += .25) if (!(f(d) & F.ROAD) && !(f(d + .25) & F.ROAD)) return [d + .1, 'road']; return [0, 'all road']; }
  if (first & F.BLDG && !(first & F.EDGE)) { for (let d = .25; d <= lim; d += .25) if (!(f(d) & F.BLDG) || f(d) & F.EDGE) return [d, 'building']; return [0, 'all building']; }
  return [0, why]; }

// numbers of steps that the map does not have but guide books and the tourist pages of the wards give: [name, x, z, steps]
const KNOWN = [['男坂', -2424, 728, 53], ['女坂', 120, -2925, 33], ['女坂', -771, -2125, 82], ['夕焼けだんだん', 21, -5153, 36]], known = s => { const n = s.t.name || ''; for (const k of KNOWN) if (n.includes(k[0]) && s.p.some(q => Math.hypot(q[0] - k[1], q[1] - k[2]) < 25)) return k[3]; return 0; };
// ==== all stairs ===============================================================================================
const stat = {}, bump = (k, n = 1) => { stat[k] = (stat[k] || 0) + n; }, out = fs.createWriteStream(LIFTS_ONLY ? '/dev/null' : (process.env.STAIRS_OUT || ME + 'work/') + 'stairs.ndjson'), conf = []; let done = 0;
for (const s0 of S) {
  const t = s0.t, esc = t.conveying && t.conveying !== 'no', kind = s0.flat ? 'walkway' : esc ? 'escalator' : 'steps', inc = /^(up|down)$/.test(t.incline || '') ? t.incline : null, cnt = Math.round(num(t.step_count)) || known(s0), tagged = s0.k === 'under' || /^-/.test(t.layer || ''), A = level(s0, 0, tagged), B = level(s0, 1, tagged), deep = [A, B].some(q => q[1] === 'line' && q[2] - q[0] > 2.2), under = tagged || deep; let pr = 0; if (deep && !tagged) bump('below the ground by its own heights');
  if (!Number.isFinite(A[0]) || !Number.isFinite(B[0])) { bump('no height'); continue; }
  // cut back what lies in a carriageway, in a building or on the deck
  const ta = under ? [0, null] : trim(s0, 0, A[0], A[2]), tb = under ? [0, null] : trim(s0, 1, B[0], B[2]); let s = s0, c0 = 0; if (ta[1] === 'all road' || tb[1] === 'all road') { pr |= PR.ROAD; bump('! lies in a carriageway'); } if (ta[1] === 'all building' || tb[1] === 'all building') { pr |= PR.BUILDING; bump('! lies in a building'); }
  if (ta[0] || tb[0]) { if (s0.L - ta[0] - tb[0] > Math.min(1.2, s0.L * .4)) { s = part(s0, ta[0], s0.L - tb[0]); c0 = ta[0]; for (const q of [ta, tb]) if (q[0]) bump('end cut back at a ' + q[1]); } else bump('too short to cut back'); }
  const pa = s.p[0], pb = s.p[s.p.length - 1]; let ya = ta[0] && ta[1] !== 'deck' && A[0] - A[2] < 1 ? ground(...pa) : A[0], yb = tb[0] && tb[1] !== 'deck' && B[0] - B[2] < 1 ? ground(...pb) : B[0]; if (!Number.isFinite(ya)) ya = A[0]; if (!Number.isFinite(yb)) yb = B[0]; let R = yb - ya;
  // no rise in the data: count or slope give it
  if (kind !== 'walkway' && Math.abs(R) < .25 && (cnt > 2 || under)) { const r = cnt ? cnt * .155 : Math.min(6, s.L * .45), dir = inc === 'up' ? 1 : inc === 'down' ? -1 : under ? deg.get(s.nd[0]) > deg.get(s.nd[s.nd.length - 1]) ? -1 : 1 : 0; if (dir) { if (under) { if (dir < 0) yb = ya - r; else ya = yb - r; } else if (dir > 0) yb = ya + r; else yb = ya - r; R = yb - ya; pr |= PR.NO_HEIGHT; bump('! rise from ' + (cnt ? 'the count' : 'the slope')); } }
  if (inc && Math.abs(R) > .5 && R > 0 !== (inc === 'up')) { pr |= PR.INCLINE; bump('! incline tag against heights'); }
  const upw = R >= 0, H = Math.abs(R); let w = num(t.width) || num(t.est_width); const wm = w > .5 && w < 40; if (!wm) w = esc ? 1.2 : s.k === 'bridge' ? 1.9 : under ? 2.2 : 2;
  // free width between footprints
  if (!wm && s.k !== 'bridge' && !(pr & PR.BUILDING)) { const m = Math.max(2, Math.ceil(s.L / 1.5)), W = []; for (let k = 0; k <= m; k++) { const u = s.L * k / m, a = at(s, u - .3), b = at(s, u + .3), q = at(s, u), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l; let e = 0; while (e < 3 && !(flagsAt(q[0] + nx * (e + .25), q[1] + nz * (e + .25)) & F.BLDG) && !(flagsAt(q[0] - nx * (e + .25), q[1] - nz * (e + .25)) & F.BLDG)) e += .25; W.push(e); } W.sort((a, b) => a - b); const f = W[Math.floor(W.length * .3)]; if (f >= .5 && f * 2 < w) w = Math.max(1, f * 2); }
  const mg = [.3, .5, .7].map(u => { const q = at(s, u * s.L); return ya + R * u - ground(...q); }), over = Math.max(...mg), N = Math.floor(s.L / .5), bend = []; for (let i = 1; i + 1 < s.p.length; i++) { const a = Math.atan2(s.p[i][1] - s.p[i - 1][1], s.p[i][0] - s.p[i - 1][0]), b = Math.atan2(s.p[i + 1][1] - s.p[i][1], s.p[i + 1][0] - s.p[i][0]), d = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))); if (d > .6) bend.push([s.c[i], Math.min(w, 2.4)]); }
  // on the ground: flights and landings follow the ground grid, also over an embankment
  let fo = null; if (kind === 'steps' && !under && !(pr & PR.NO_HEIGHT) && !(s.k === 'bridge' && over > 1) && s.L > 2.4) { const h = []; for (let k = 0; k <= N; k++) { const v = grid(...at(s, k * .5)); h.push(Number.isFinite(v) ? v : null); } fo = follow(h, s.L, ya, yb, bend); if (!fo && h.filter(v => v !== null).length > N * .7) bump('ground cannot be followed'); }
  const pass = !fo && !under && Math.max(...mg.map(v => -v)) > 2.2, build = under || pass ? 3 : fo ? 0 : s.k === 'bridge' && over > 1 || over > 2 ? 1 : 0; if (pass) bump('passage below the ground'); // 0 on the ground, 1 open, 3 underground
  // flights and landings: scan points over open stairs, ground grid under the others, else bends and long flights
  let seg = null, from = ''; const sc = SCAN.get(s.id);
  if (fo) { seg = fo.seg; from = fo.seen ? 'grid' : 'ground'; }
  else if (kind === 'walkway') { seg = [[0, s.L, true]]; from = 'flat'; }
  else if (build === 1 && sc && s.L > 3) { const h = []; for (let k = 0; k <= N; k++) { const i = Math.round((k * .5 + c0) / .5) + 3; h.push(sc.n[i] > 1 ? sc.md[i] : null); } seg = segments(h, s.L); if (seg) { from = 'scan'; const a = h.find(v => v !== null), z = [...h].reverse().find(v => v !== null); if (Math.abs(a - ya) > 1.2 || Math.abs(z - yb) > 1.2) { seg = null; from = ''; } } }
  else if (build === 0 && s.L > 3) { const h = []; for (let k = 0; k <= N; k++) { const v = grid(...at(s, k * .5)); h.push(Number.isFinite(v) ? v : null); } seg = segments(h, s.L); if (seg) from = 'grid'; }
  if (seg && !fo && kind !== 'walkway' && (H < .5 || seg.every(q => q[2]))) seg = null; const riser = esc ? .2 : build === 1 ? .166 : .155;
  if (!seg) { const cut = bend.slice();
    if (!cut.length && !esc && H > 3.3 && s.L > H * 1.75) { const m = Math.ceil(H / 3.2); for (let k = 1; k < m; k++) cut.push([s.L * k / m, 1.2]); }
    seg = []; let u = 0; for (const [c, l] of cut) { const a = Math.max(u + .3, c - l / 2), b = Math.min(s.L - .3, c + l / 2); if (b - a < .4) continue; seg.push([u, a, false], [a, b, true]); u = b; } seg.push([u, s.L, false]); if (esc && s.L > 5) seg = [[0, 1.2, true], [1.2, s.L - 1.2, false], [s.L - 1.2, s.L, true]]; from = 'rule'; }
  // landings may not eat the run: treads of at least 24 cm
  const need = Math.ceil(H / .2) * .24; { let run = seg.reduce((a, q) => a + (q[2] ? 0 : q[1] - q[0]), 0); if (!fo && kind === 'steps' && run < need && run < s.L * .95 && seg.some(q => q[2])) { seg = [[0, s.L, false]]; from = 'no room for landings'; } }
  // steps: the count of the map if it fits the rise, else the usual riser
  const run = seg.reduce((a, q) => a + (q[2] ? 0 : q[1] - q[0]), 0) || s.L; let n = cnt, nm = cnt > 0 && kind === 'steps'; if (nm && (H / n < .09 || H / n > .26)) { pr |= PR.COUNT; bump('! count against rise'); nm = false; }
  if (kind === 'walkway') n = 0; else if (!nm) { n = Math.max(1, Math.round(H / (esc ? riser : Math.min(.22, Math.max(riser, .155 + (H / run - .5) * .11))))); if (!esc && run / n < .26) n = Math.max(1, Math.ceil(H / .225), Math.floor(run / .26)); } if (n && kind === 'steps' && (H / n > .24 || run / n < .17)) { pr |= PR.STEEP; bump('! steep'); }
  const fli = seg.filter(q => !q[2]), P = [], add = (u, y, k) => { const q = at(s, u); P.push([r2(q[0]), r2(q[1]), r2(y), k]); }; let nn = 0;
  if (fo) { const rise = fli.reduce((a, q) => a + Math.abs(q[4] - q[3]), 0); nm = cnt > 0 && rise / cnt >= .09 && rise / cnt <= .26; if (cnt && !nm) { if (!(pr & PR.COUNT)) bump('! count against rise'); pr |= PR.COUNT; } else pr &= ~PR.COUNT; pr &= ~PR.STEEP; let sum = 0, used = 0; // every flight has its own slope, so its own number of steps
    for (const q of fli) { const h = Math.abs(q[4] - q[3]), l = q[1] - q[0]; let k; if (nm) { sum += h; const e = Math.round(cnt * sum / rise); k = Math.max(1, e - used); used += k; } else { k = Math.max(1, Math.round(h / Math.min(.22, Math.max(.155, .155 + (h / l - .5) * .11)))); if (l / k < .26) k = Math.max(1, Math.ceil(h / .225), Math.floor(l / .26)); } q[5] = k; nn += k; if (h / k > .24 || l / k < .17) pr |= PR.STEEP; } if (pr & PR.STEEP) bump('! steep'); }
  else { let left = n; fli.forEach((q, i) => { q[5] = i === fli.length - 1 ? Math.max(1, left) : Math.max(1, Math.min(left - (fli.length - 1 - i), Math.round(n * (q[1] - q[0]) / run))); left -= q[5]; }); nn = fli.reduce((a, q) => a + q[5], 0); let y = ya; for (const q of seg) { q[3] = y; y = q[4] = q[2] ? kind === 'walkway' ? yb : y : y + R * q[5] / nn; } }
  // points: x, z, y, steps of the flight that ends here (0 level piece, -1 bend inside a flight)
  add(0, ya, 0); for (const q of seg) { for (let i = 1; i < s.c.length - 1; i++) if (s.c[i] > q[0] + .15 && s.c[i] < q[1] - .15) add(s.c[i], q[3] + (q[4] - q[3]) * (s.c[i] - q[0]) / (q[1] - q[0]), q[2] ? 0 : -1); add(q[1], q[4], q[2] ? 0 : q[5]); }
  // ends in the air
  const lo = upw ? 0 : 1; for (const e of [0, 1]) { const g = ground(...(e ? pb : pa)), yy = e ? yb : ya, d = deg.get(s.nd[e ? s.nd.length - 1 : 0]) || 1; if (!under && yy - g > .8 && d < 2 && (e ? B : A)[1] === 'line') { pr |= e === lo ? PR.FOOT_AIR : PR.HEAD_AIR; bump('! ' + (e === lo ? 'foot' : 'head') + ' in the air'); } }
  const hr = [t.handrail, t['handrail:left'], t['handrail:right'], t['handrail:center']], mapped = hr.some(Boolean); let rail = 0; if (hr[0] === 'yes' && !hr[1] && !hr[2] && !hr[3]) rail = w > 2.4 ? 3 : 1; if (hr[1] === 'yes') rail |= 1; if (hr[2] === 'yes') rail |= 2; if (hr[3] === 'yes') rail |= 4; if (!mapped) rail = build === 1 || esc ? 3 : nn < 8 ? 0 : w < 2.5 ? 1 : w < 4.5 ? 3 : 7;
  const rec = { id: s.id, kind, build, w: +w.toFixed(1), wm: wm ? 1 : 0, n: nn, nm: nm ? 1 : 0, rail, rm: mapped ? 1 : 0, dir: esc ? t.conveying === 'forward' ? 1 : t.conveying === 'backward' ? -1 : 0 : undefined, ramp: ['ramp:bicycle', 'ramp:wheelchair', 'ramp:stroller', 'ramp:luggage'].some(k => t[k] === 'yes') || t.ramp === 'yes' ? 1 : 0, cov: t.covered === 'yes' ? 1 : 0, name: t.name, surf: t.surface, seg: from, src: [A[1], B[1]], pr: pr || undefined, cut: [r2(ta[0]), r2(tb[0])], P };
  if (pr & (PR.ROAD | PR.BUILDING | PR.FOOT_AIR | PR.HEAD_AIR | PR.INCLINE)) conf.push({ x: P[0][0], z: P[0][1], what: 'stair ' + Object.keys(PR).filter(k => pr & PR[k]).join('+'), deck: 'way ' + s.id, cls: 'stair' });
  out.write(JSON.stringify(rec) + '\n'); bump(kind + ' ' + ['on the ground', 'open', '', 'underground'][build]); bump('profile ' + from); if (nm) bump('count mapped'); if (wm) bump('width mapped'); if (mapped) bump('handrail mapped'); bump('end ' + A[1]); bump('end ' + B[1]); if (++done % 4000 === 0) console.log(done, T()); }
out.end(); if (!LIFTS_ONLY) fs.writeFileSync((process.env.STAIRS_OUT || ME + 'work/') + 'conflicts_stairs.json', JSON.stringify(conf)); console.log(stat, T());

if (BOX) { await new Promise(r => out.on('close', r)); process.exit(0); }
// ==== lifts ====================================================================================================
{ const E = []; for (const l of rd(ME + 'work/osm/nodes.ndjson')) { const n = JSON.parse(l); if (n.tags.highway === 'elevator') { const p = ll2w(n.lon, n.lat); E.push({ x: p[0], z: p[1], t: n.tags, m: 0 }); } }
  for (const l of rd(ME + 'work/osm/support.ndjson')) { const v = JSON.parse(l); if (v.tags.highway !== 'elevator' || v.ll.length < 4) continue; const p = v.ll.map(q => ll2w(...q)); let a = 0, b = 0; for (let i = 0; i + 1 < p.length; i++) { const e = Math.hypot(p[i + 1][0] - p[i][0], p[i + 1][1] - p[i][1]); if (e > b) { b = e; a = Math.atan2(p[i + 1][1] - p[i][1], p[i + 1][0] - p[i][0]); } } const c = Math.cos(a), s = Math.sin(a), U = p.map(q => q[0] * c + q[1] * s), W = p.map(q => -q[0] * s + q[1] * c), u0 = Math.min(...U), u1 = Math.max(...U), w0 = Math.min(...W), w1 = Math.max(...W), u = (u0 + u1) / 2, w = (w0 + w1) / 2; if (u1 - u0 < 9 && w1 - w0 < 9) E.push({ x: u * c - w * s, z: u * s + w * c, l: u1 - u0, w: w1 - w0, ang: a, t: v.tags, m: 1 }); }
  // tile by tile, else the ground raster is read again and again; outlines before nodes
  { const key = e => { const t = tileOf(e.x, e.z); return t[0] * 1e5 + t[1]; }; for (const e of E) e.k = key(e); E.sort((a, b) => a.k - b.k || b.m - a.m); }
  const DE = await dem(E.map(e => [e.x, e.z])), L = [], st = {}; for (const e of E) { if (e.t.indoor === 'yes') { st.indoor = (st.indoor || 0) + 1; continue; } if (L.some(q => Math.hypot(q.x - e.x, q.z - e.z) < 2.2)) continue; const g0 = grid(e.x, e.z), g = Number.isFinite(g0) && Math.abs(g0 - DE.h(e.x, e.z)) < 1.5 ? g0 : DE.h(e.x, e.z); if (!Number.isFinite(g)) continue; let top = null, ang = null, bd = 9; LN.each(e.x, e.z, 5, v => { const d = Math.hypot(v.x - e.x, v.z - e.z); if (d > 4.5 || v.c === 'rail' || v.c === 'motorway' || v.st) return; if (v.y - g > 2.4 && v.y - g < 25 && (top === null || v.y > top)) top = v.y; if (d < bd) { bd = d; ang = Math.atan2(v.dz, v.dx); } }); const f = flagsAt(e.x, e.z); if (top === null && f & F.BLDG) { st['inside a building'] = (st['inside a building'] || 0) + 1; continue; } if (top === null && f & (F.ROAD | F.TRACK)) { st['in a carriageway or on a track'] = (st['in a carriageway or on a track'] || 0) + 1; continue; } const k = top === null ? 'street level only' : 'to a deck'; st[k] = (st[k] || 0) + 1; L.push({ x: r2(e.x), z: r2(e.z), y0: r2(g), y1: r2(top === null ? g : top), l: +(e.l || 2.6).toFixed(1), w: +(e.w || 2.4).toFixed(1), ang: +(e.ang ?? ang ?? 0).toFixed(3), m: e.m }); }
  if (!BOX) fs.writeFileSync(ME + 'work/lifts.ndjson', L.map(l => JSON.stringify(l)).join('\n') + '\n'); console.log('lifts', L.length, st, T()); }
