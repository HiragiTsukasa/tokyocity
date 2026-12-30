// bake.mjs: facade sheets (what a reader saw in photographs, one JSON per building) + shapes (block-shibuya.json) + decisions by hand (fixes-shibuya.json)
// → data/dense/<tile>.json and index.json, the records js/densemake.js draws from. Every decision is made here, none in the game.
//   node .github/dev-tools/dense/bake.mjs <folder of the sheets> [--out data/dense] [--log bake.log] [--only B23,B27] [--dry] [--bare]
// The rooms one can walk into (units-shibuya.json) are put in by units.mjs at the end; --bare leaves them out (the input of test-units.mjs).
// It STOPS with building and face named (exit 1, nothing written) when a rule is broken; bake.log lists every value that came from a rule and not from a
// reader, every correction made by hand and everything that was left out, each with its reason.
import fs from 'node:fs';
import path from 'node:path';
import { ZONE, MAT, DOOR, SMALL, LARGE, rgb } from '../../../js/densemake.js';
import { load as unitTable, apply as addRooms } from './units.mjs';

const here = new URL('.', import.meta.url).pathname, read = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const dir = process.argv[2], outDir = arg('out', path.join(here, '../../../data/dense')), only = arg('only', '').split(',').filter(Boolean);
if (!dir || dir.startsWith('--')) { console.error('bake.mjs <folder of the sheets>'); process.exit(2); }
const block = read(arg('block', path.join(here, 'block-shibuya.json'))), hand = read(arg('fixes', path.join(here, 'fixes-shibuya.json')));

// ---- what is written down
const lines = [], stops = [], count = {};
let lab = '', fid = '';
const tally = (k) => { (count[lab] = count[lab] || { read: 0, rule: 0, fix: 0, out: 0 })[k]++; };
const say = (k, what) => { tally(k); lines.push([lab, fid || '-', { rule: 'RULE', fix: 'FIX', out: 'LEFT OUT' }[k], what].join('\t')); };
const rule = (what) => say('rule', what), leave = (what) => say('out', what), got = () => tally('read');
const stop = (what) => { stops.push(`${lab} ${fid}: ${what}`); lines.push([lab, fid, 'STOP', what].join('\t')); };
const r2 = (x) => Math.round(x * 100) / 100 + 0, num = (x) => typeof x === 'number' && Number.isFinite(x), hex = (c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);
const lum = (c) => { const [r, g, b] = rgb(c); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const toHex = (a) => '#' + a.map((c) => Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055)).toString(16).padStart(2, '0')).join('');
/** How far two colours are apart, 0 … about 1.7 (sRGB). */
const apart = (a, b) => { const n = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255), A = n(a), B = n(b); return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]); };
/** A wall colour kept between 4 and 85 % reflectance. */
const wall = (c) => { const L = lum(c), t = Math.min(0.85, Math.max(0.04, L)); if (Math.abs(t - L) < 1e-4) return c.toLowerCase(); const v = L < 1e-4 ? [t, t, t] : rgb(c).map((x) => Math.min(1, x * t / L)); return toHex(v); };

// ---- materials and windows, each kept once
const mats = [], wins = [], once = (list, o) => { const s = JSON.stringify(o); let i = list.findIndex((x) => JSON.stringify(x) === s); if (i < 0) i = list.push(o) - 1; return i; };
const GREY = { glass_curtain: '#6d757a', metal_panel: '#a4a8aa', tile: '#a39d93', brick: '#8a5f50', stone: '#97928a', concrete: '#9b9a95', stucco: '#b3aea3', louver: '#7d8386', fins: '#7d8386', mesh: '#7c8083', shutter: '#9a9c9b', plain: '#9a9a98' };
const JW = { glass_curtain: 0.05, metal_panel: 0.02, tile: 0.012, brick: 0.012, stone: 0.01, concrete: 0.02, stucco: 0.012 }, TONE = { metal_panel: 0.05, tile: 0.1, brick: 0.18, stone: 0.12, concrete: 0.05, stucco: 0.03 };
/** The first word of the reader's material → a word of MAT, null: none given. */
const material = (s) => { if (!s) return null; const w = String(s).trim().toLowerCase().split(/[\s,(]+/)[0]; if (w === 'scaffold') return 'mesh'; if (w in MAT) return w; if (/panel|fence/.test(s)) return 'metal_panel'; stop('unknown material "' + s + '"'); return null; };
function matOf({ m, c, pattern }, what) {
  const P = pattern || {}, o = { m, c: wall(c) };
  if (P.type === 'fins_v') { o.m = 'fins'; o.dir = 'v'; o.sh = 0.5; o.mod = [P.module_w_m || 0.4, 0]; if (!P.module_w_m) rule(`${what}: spacing of the upright ribs 0.4 m`); if (hex(P.joint_color)) o.j = wall(P.joint_color); return o; }
  if (m === 'louver' || m === 'fins' || m === 'mesh') { o.dir = P.dir || (m === 'fins' ? 'v' : 'h'); o.sh = P.bar_share || (m === 'mesh' ? 0.35 : 0.5); if (P.bar_share && hex(P.joint_color)) o.j = wall(P.joint_color); o.mod = m === 'mesh' ? [P.module_w_m || 0.6, P.module_h_m || 0.6] : [0.25, 0.25]; return o; }
  if (hex(P.joint_color)) o.j = wall(P.joint_color);
  if (P.module_w_m || P.module_h_m) { o.mod = [P.type === 'bands_h' ? 0 : P.module_w_m || 0, P.module_h_m || 0]; o.jw = JW[m] || 0.015; }
  if (m === 'brick' && !o.mod) { o.mod = [0.22, 0.075]; o.jw = 0.01; o.off = 0.5; }
  if (TONE[m]) o.tone = TONE[m];
  return o;
}
const DEEP = { curtain: 0.08, ribbon: 0.12, punched: 0.2 }, FW = { curtain: 0.05, ribbon: 0.05, punched: 0.06 };

// ---- words of shops → what kind of room it is
const TRADE = [[2, /ガスト|しゃぶ|焼肉|yakiniku|ushi8|もんじゃ|お好み|うなぎ|珈琲|coffee|caf[eé]|starbucks|パーラー|parlor|cozy|コージー|甘栗/i], [3, /ドラッグ|薬|drug|キヨシ|kiyoshi|クスリ|処方/i], [4, /書店|books|tsutaya|taiseido/i], [5, /lush|occitane|dimoo/i], [7, /銀行|外貨|アコム|レイク|プロミス|アイフル/], [0, /クリニック|clinic|眼科|内科|外科|献血/i]];
const trade = (t) => { for (const [k, x] of TRADE) if (x.test(t)) return k; return null; };
const SAME = [[1, 3, 4, 5, 6], [2], [0, 7, 9], [8]], fits = (a, b) => a === b || SAME.some((s) => s.includes(a) && s.includes(b));

const ANG = Math.PI / 180, mid = (r) => [r[0] + r[2] / 2, r[1] + r[3] / 2];
const over = (a, b) => [Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0]), Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1])];

/** One sheet → the record of its building. */
function building(sheet, B, H) {
  const text = JSON.stringify(sheet);
  lab = B.label; fid = '';
  if (!num(H.datum)) { stop('no height of y = 0 in the list of decisions (datum)'); return null; }
  if (H.says && !new RegExp(H.says).test(text)) stop('the sheet does not say any more what the height of y = 0 was taken from: ' + H.says);
  if (H.fill) for (const f of H.fill) say('fix', f);
  const storey = num(sheet.storey_height_m) ? sheet.storey_height_m : (rule('storey height 3.9 m'), 3.9);
  const known = new Map(B.faces.map((f) => [f.id, f])), faces = new Map();
  const at = B.at;

  // the reader's faces, with what was corrected by hand
  const S = new Map();
  for (const f of sheet.faces) if (known.has(f.face)) S.set(f.face, JSON.parse(JSON.stringify(f))); else { fid = ''; leave(`"${f.face}": several walls in words, drawn with the colour of the rest`); }
  for (const x of H.fix || []) {
    fid = x.f;
    const f = S.get(x.f), L = f && (x.in ? (f[x.in] = f[x.in] || []) : null);
    if (!f) { stop('a correction for a face that is not in the sheet'); continue; }
    if (x.add) { L[x.first ? 'unshift' : 'push']({ hand: true, ...x.add }); say('fix', `${x.in}: added ${JSON.stringify(x.add)}: ${x.why}`); continue; }
    if (!x.in) { Object.assign(f, x.set); say('fix', `face: ${JSON.stringify(x.set)}: ${x.why}`); continue; }
    const hit = L.filter((s) => Object.entries(x.is).every(([k, v]) => (v && v.like ? new RegExp(v.like).test(s[k] || '') : (s[k] == null ? null : s[k]) === v)));
    if (hit.length !== 1) { stop(`a correction fits ${hit.length} entries of ${x.in}, not one: ${JSON.stringify(x.is)}`); continue; }
    if (x.drop) { L.splice(L.indexOf(hit[0]), 1); leave(`${x.in} ${JSON.stringify(x.is)}: ${x.why}`); } else if (x.split) { L.splice(L.indexOf(hit[0]), 1, ...x.split.map((s) => ({ ...hit[0], note: '', ...s }))); say('fix', `${x.in} ${JSON.stringify(x.is)} in ${x.split.length} pieces: ${x.why}`); } else { Object.assign(hit[0], x.set); say('fix', `${x.in} ${JSON.stringify(x.is)} → ${JSON.stringify(x.set)}: ${x.why}`); }
  }

  // frames of all faces first: boards and parts can run round a corner on to the next one
  const make = (id) => { if (!faces.has(id)) { const g = known.get(id); faces.set(id, { g, o: { path: g.path.map((p) => [r2(p[0] - at[0]), r2(p[1] - at[1])]), v: g.v, foot: g.foot, zones: [], doors: [], signs: [], screens: [], parts: [] } }); } return faces.get(id); };
  for (const id of S.keys()) make(id);
  const foot = (g, u) => g.foot[0] + (g.foot[1] - g.foot[0]) * Math.min(1, Math.max(0, u / g.w));
  const dirOf = (g) => { const [a, b] = g.path; return Math.atan2(b[1] - a[1], b[0] - a[0]); };
  const next = (g, side, v) => {                                  // the face beyond the left (-1) or right (1) edge at height v → [face, how far the wall turns there, more than 0: an outer corner]
    const set = H.next && H.next[g.id + (side < 0 ? '<' : '>')], p = g.path[side < 0 ? 0 : 1];
    let best = null, d = 0.45;
    for (const q of B.faces) if (q !== g && v > q.v[0] - 0.3 && v < q.v[1] + 0.3) { const e = q.path[side < 0 ? 1 : 0], l = Math.hypot(e[0] - p[0], e[1] - p[1]) - (set && set.includes(q.id) ? 1 : 0); if (l < d) { d = l; best = q; } }
    if (!best) return null;
    let t = side < 0 ? dirOf(best) - dirOf(g) : dirOf(g) - dirOf(best); while (t > Math.PI) t -= 2 * Math.PI; while (t < -Math.PI) t += 2 * Math.PI;
    return Math.abs(t) > 100 * ANG ? null : [best, t];
  };
  /** A rectangle z in front of the wall that may reach beyond the edges of its face → its pieces [{ id, r, of }]; what is up to 0.35 m too far is cut off. */
  const pieces = (id, r, z, what) => {
    const g = known.get(id), out = [], full = r[2], v = r[1] + r[3] / 2, one = (g2, a, b, t0) => out.push({ id: g2.id, r: [a, r[1], b - a, r[3]], of: [t0, t0 + (b - a) / full] });
    let a = Math.max(0, r[0]), b = Math.min(g.w, r[0] + r[2]);
    if (b > a) one(g, a, b, (a - r[0]) / full);
    for (const side of [-1, 1]) {
      let left = side < 0 ? -r[0] : r[0] + r[2] - g.w, h = g, done = side < 0 ? 0 : 1;
      if (left <= 0.02) continue;
      if (left > full - 0.02) {                                  // wholly on the next face: measured from there
        const n = next(g, side, v); if (!n) { stop(`${what}: lies wholly beside the face`); return []; }
        make(n[0].id); return pieces(n[0].id, [side < 0 ? r[0] + n[0].w : r[0] - g.w, r[1], r[2], r[3]], z, what);
      }
      while (left > 0.02) {
        const n = next(h, side, v);
        if (!n) { if (left <= 0.35) { rule(`${what}: ${r2(left)} m beyond the edge of the face cut off`); break; } stop(`${what}: reaches ${r2(left)} m beyond the ${side < 0 ? 'left' : 'right'} edge of ${h.id} and there is no wall there`); return []; }
        const w = Math.min(left, n[0].w), ext = z * Math.tan(n[1] / 2), last = side < 0 ? out[0] : out[out.length - 1];
        if (last) { if (side < 0) last.r[0] -= ext; last.r[2] += ext; }
        make(n[0].id);
        const t = left / full;
        if (side < 0) out.unshift({ id: n[0].id, r: [n[0].w - w, r[1], w + ext, r[3]], of: [t - w / full, t] });
        else out.push({ id: n[0].id, r: [-ext, r[1], w + ext, r[3]], of: [done - t, done - t + w / full] });
        left -= w; h = n[0];
      }
    }
    return out.length > 1 ? out : out.map((p) => ({ ...p, of: null }));
  };

  const rooms = (H.rooms || []).map(([f, x0, x1, y0, y1, k]) => ({ f, x: [x0, x1], y: [y0, y1], k }));
  const late = [];                                               // boards and parts, after all zones are there
  for (const [id, f] of S) {
    fid = id;
    const { g, o } = faces.get(id), datum = num(f.y_zero_abs_m) ? f.y_zero_abs_m : H.datums && num(H.datums[id]) ? H.datums[id] : H.datum, V = (y) => r2(y + datum - B.floor), top = g.v[1], low = g.v[0], brief = f.brief || !(f.zones || []).length;
    const src = f.seen_in ? (f.seen_in.some((s) => /\.jpg/.test(s)) ? 0 : 1) : g.seen >= 0.3 ? 0 : 1;
    if (num(f.width_m) && Math.abs(f.width_m - g.w) > 0.1) stop(`the sheet measures ${f.width_m} m across, the model ${g.w} m`);
    const X = (z) => { const n = (a, b, d) => (num(a) ? a : num(b) ? b : d), x = [n(z.x_from_m, z.from_x_m, 0), n(z.x_to_m, z.to_x_m, g.w)]; return Math.abs(x[1] - g.w) < 0.12 ? [Math.abs(x[0]) < 0.06 ? 0 : x[0], g.w] : [Math.abs(x[0]) < 0.06 ? 0 : x[0], x[1]]; };
    const snap = (v) => (Math.abs(v - top) < 0.12 ? top : Math.abs(v - low) < 0.12 ? low : v);
    const put = (z, sheetSpot) => {                               // a zone, cut off at the face; beyond its edges on the next one
      z.v = [Math.max(low, snap(z.v[0])), Math.min(top, snap(z.v[1]))];
      if (z.v[1] - z.v[0] < 0.05 || z.x[1] - z.x[0] < 0.05) return leave(`${z.k} ${JSON.stringify(sheetSpot || z.x)}: outside the model's wall`);
      for (const p of pieces(id, [z.x[0], z.v[0], z.x[1] - z.x[0], z.v[1] - z.v[0]], 0, `zone at ${r2(z.x[0])}, ${z.v[0]}`)) {
        const q = { ...z, x: [r2(p.r[0]), r2(p.r[0] + p.r[2])], v: z.v.map(r2) };
        if (z.cols && p.of) q.cols = Math.max(1, Math.round(z.cols * (p.of[1] - p.of[0])));
        const F = faces.get(p.id); (p.id === id ? F.o.zones : (F.spill = F.spill || [])).push(q);
      }
    };
    // what the wall is made of where nothing else is said
    const base = f.base || {}, bm = material(base.material) || (rule('material of the wall: ' + (H.rest && H.rest.m || 'concrete') + ' (none read)'), H.rest && H.rest.m || 'concrete');
    const bc = hex(base.color) ? (got(), base.color) : g.colour ? (rule('wall colour ' + g.colour + ' measured on the model\'s own blurred picture'), g.colour) : (rule('wall colour: grey of the material'), GREY[bm]);
    const bases = [{ x: [0, g.w], m: bm, c: bc, pattern: base.pattern, top }];
    if (f.base_right) { const x = /x ([\d.]+)-([\d.]+)/.exec(f.base_right.applies_to); bases.push({ x: [+x[1], g.w], m: material(f.base_right.material), c: f.base_right.color, pattern: f.base_right.pattern, top }); }
    for (const p of f.parts_of_face || []) if (p.base) bases.push({ x: [p.x_from_m, Math.min(g.w, p.x_to_m)], m: material(p.base.material), c: p.base.color, pattern: p.base.pattern, top });
    const under = (x) => bases.findLast((b) => x >= b.x[0] - 0.01 && x <= b.x[1] + 0.01) || bases[0];
    const blankMat = (b) => once(mats, matOf({ ...b, m: b.m === 'glass_curtain' ? 'metal_panel' : b.m }, 'wall'));
    for (const b of bases) {
      const P = b.pattern || {}, z = { x: b.x, v: [low, b.top], k: 'blank', mat: blankMat(b), src: hex(base.color) ? src : 3 };
      if (b.m === 'glass_curtain') {                              // glass all over: a grid of its panes
        const w = P.module_w_m || 1.5, h = P.module_h_m || storey; if (!P.module_w_m) rule('panes of the glass wall 1.5 m wide'); if (!P.module_h_m) rule(`panes of the glass wall one storey (${storey} m) high`);
        Object.assign(z, { k: 'grid', cols: Math.max(1, Math.round((b.x[1] - b.x[0]) / w)), rows: Math.max(1, Math.round((b.top - low) / h)), win: once(wins, { w: [0.95, 0.96], sill: 0.02, deep: 0.05, frame: wall(hex(P.joint_color) ? P.joint_color : '#6a6f73'), fw: 0.04, panes: [1, 1], tint: wall(b.c), blinds: 0, lit: 0.1, sp: null }), room: null });
      }
      put(z);
    }
    if (bm !== 'mesh' && !hex(base.color) && !base.material && brief && low < 1 && top > 7) {      // a side nobody has seen: windows by rule (a scaffold has none)
      const sure = (a) => a && (a[1] === 'high' || a[1] === 'medium'), w = sure(g.across) && g.across[0] > 1.6 && g.across[0] < 7 ? g.across[0] : 3.2, z0 = Math.max(...g.foot) + 4, rows = Math.max(1, Math.round((top - 1 - z0) / storey));
      put({ x: [0, g.w], v: [z0, top - 1], k: 'grid', mat: blankMat(bases[0]), win: once(wins, { w: [0.55, 0.45], sill: 0.28, deep: 0.15, frame: '#6a6f73', fw: 0.05, panes: [2, 1], tint: '#3d474c', blinds: 0.4, lit: 0.2, sp: null }), cols: Math.max(1, Math.round(g.w / w)), rows, room: 0, src: 3 });
      rule(`unseen side: windows ${Math.max(1, Math.round(g.w / w))} × ${rows} (${w === 3.2 ? 'one per 3.2 m' : 'rhythm measured on the blurred picture ' + w + ' m'}, one row per storey)`);
    }
    // the reader's zones; one that covers another one wholly goes first
    const Z = (f.zones || []).filter((z) => { if (num(z.from_m) && num(z.to_m)) return true; leave(`zone ${z.kind}: no height read (${String(z.note || '').slice(0, 60)})`); return false; }).map((z) => ({ z, x: X(z), y: [z.from_m, z.to_m] }));
    for (let i = 0; i < Z.length; i++) for (let j = 0; j < i; j++) {
      const a = Z[i], b = Z[j], w = Math.min(a.x[1], b.x[1]) - Math.max(a.x[0], b.x[0]), h = Math.min(a.y[1], b.y[1]) - Math.max(a.y[0], b.y[0]);
      if (w < 0.3 || h < 0.3) continue;
      const holds = (p, q) => p.x[0] <= q.x[0] + 0.3 && p.x[1] >= q.x[1] - 0.3 && p.y[0] <= q.y[0] + 0.3 && p.y[1] >= q.y[1] - 0.3;
      if (holds(b, a)) continue;
      if (holds(a, b)) { Z.splice(i, 1); Z.splice(j, 0, a); i = 0; break; }
      if (!a.z.over) stop(`zones lie over each other: ${b.z.kind} ${b.x} × ${b.y} and ${a.z.kind} ${a.x} × ${a.y}`);
    }
    for (const { z, x, y } of Z) {
      const b = under((x[0] + x[1]) / 2), W = x[1] - x[0], wn = z.window || {}, zs = z.src === 'rule' ? 3 : z.hand ? 0 : src, K = z.kind;
      let v0 = V(y[0]), v1 = V(y[1]);
      if (v1 > top + 0.12) { rule(`${K} up to ${v1} m: the model ends at ${top} m, cut off there`); v1 = top; }
      const own = material(z.material), mechanical = K === 'mechanical', c = hex(z.color) ? (got(), z.color) : b.c;
      const zm = { m: own || (mechanical ? 'louver' : K === 'open_scaffold' ? 'mesh' : b.m), c, pattern: z.pattern || (own && own !== b.m || mechanical ? null : b.pattern) };
      if (mechanical && !own) rule('technical storey: louvres');
      const plain = blankMat(zm), hidden = b.m === 'glass_curtain' && !hex(z.color) && !z.material && K === 'blank' && bases[0].m === 'glass_curtain' && !f.base_right;
      const room = (yy = (y[0] + y[1]) / 2, xx = (x[0] + x[1]) / 2) => { const m = rooms.findLast((q) => q.f === id && xx >= q.x[0] && xx <= q.x[1] && yy >= q.y[0] && yy <= q.y[1]); return m ? (got(), m.k) : undefined; }; // null: nothing to be seen behind the glass, undefined: nothing said
      if (K === 'window_grid') {
        got();
        // rows at uneven heights: each its own zone, borders halfway between the panes
        const tops = z.tops_m && num(wn.h_m) ? z.tops_m.map((t) => [t - wn.h_m, t]) : null, mids = z.window_centres_y_m && num(wn.h_m) ? z.window_centres_y_m.map((t) => [t - wn.h_m / 2, t + wn.h_m / 2]) : null;
        const st = z.storeys || z.row_levels || [], lev = (tops || mids || (st.length ? st.map((s) => [s.glass_bottom_m ?? s.y_bottom_m, s.glass_top_m ?? s.y_top_m, parseInt(s.storey, 10)]) : null) || []).sort((p, q) => p[0] - q[0]);
        if (lev.length && z.rows && lev.length !== z.rows) stop(`${z.rows} rows of windows, but heights for ${lev.length}`);
        const wx = z.windows_x_m || null, x0 = wx ? wx[0] : x[0], x1 = wx ? wx[1] : x[1], ww = x1 - x0;
        let cols = z.cols, wide = wn.w_m, long = false; const tp = wn.type && wn.type !== 'none' ? wn.type : (rule('kind of window: punched'), 'punched');
        if (!cols) { cols = Math.max(1, Math.round(ww / (num(wide) ? wide : 1.6))); rule(`${cols} windows across (${num(wide) ? 'width of one' : 'panes of 1.6 m'})`); }
        if (cols === 1 && ww > 3.2 && !wn.panes && (!num(wide) || wide > 0.8 * ww)) { const n = z.mullions_x_m ? Math.max(z.mullions_x_m.length + 1, Math.round(ww / 1.9)) : Math.round(ww / 1.9); rule(`long window of ${r2(ww)} m: ${n} panes`); cols = n; wide = null; long = true; }
        if (!z.rows && !lev.length) { z.rows = Math.max(1, Math.round((v1 - v0) / storey)); rule(`${z.rows} rows of windows (storeys of ${storey} m)`); }
        if (num(wide) && tp === 'curtain' && wide * cols > ww * 1.12) { const n = Math.max(1, Math.round(ww / wide)); if (cols - n > 1 + cols * 0.1) stop(`${cols} panes of ${wide} m do not fit into ${r2(ww)} m`); rule(`${n} panes instead of ${cols}: ${cols} of ${wide} m do not fit into ${r2(ww)} m`); cols = n; }
        const cw = ww / cols;
        let share = num(wide) ? wide / cw : tp === 'punched' && !long ? 0.6 : 0.97; if (!num(wide) && !long) rule(`windows ${r2(share)} of the bay wide`);
        if (share > 1.12 && tp === 'curtain') { rule(`panes of ${wide} m cut to ${r2(cw)} m`); share = 0.985; }
        if (share > 1.12) stop(`windows ${wide} m wide in bays of ${r2(cw)} m`);
        share = Math.min(0.985, share);
        const frame = hex(wn.frame_color) ? (got(), wn.frame_color) : hex(z.frame_color) ? z.frame_color : (rule('window frame #5b6064'), '#5b6064'), tint = hex(wn.glass_tint) ? (got(), wn.glass_tint) : (rule('glass #3d474c'), '#3d474c');
        const note = (z.note || '') + ' ' + (wn.blinds || ''), blinds = /no curtains/.test(note) ? 0 : /white curtains/.test(note) ? 0.95 : /blinds/.test(note) ? 0.6 : tp === 'curtain' ? 0 : (rule('blinds in 15 % of the windows'), 0.15);
        const inside = (yy) => { const q = room(yy); return q !== undefined ? q : (rule(`room behind the windows: ${H.room || 0}, by the use of the building`), H.room || 0); };
        const winOf = (sill, up, pn, R) => once(wins, { w: [r2(share), r2(up)], sill: r2(sill), deep: num(wn.deep_m) ? wn.deep_m : DEEP[tp], frame: wall(frame), fw: wn.fw_m || FW[tp], panes: pn, tint: wall(tint), blinds, lit: R == null ? 0 : R === 0 || R === 9 ? 0.3 : 0.8, sp: null });
        const pn = wn.panes || [tp === 'curtain' || cw * share < 1.3 ? 1 : 2, 1];
        if (wx || lev.length || z.layers_from_below) put({ x, v: [v0, v1], k: 'blank', mat: hidden || hex(z.color) || z.material ? plain : blankMat(b), src: zs }, [x, y]);
        const one = (a, e, s0, s1, stn) => { const R = inside((s0 + s1) / 2 + B.floor - datum), H2 = e - a, h = Math.min(s1, e) - Math.max(s0, a); put({ x: [x0, x1], v: [a, e], k: 'grid', mat: plain, win: winOf(Math.max(0, s0 - a) / H2, h / H2, pn, R), cols, rows: 1, room: R, st: stn || 0, src: zs }, [x, y]); };
        if (lev.length) {
          const L = lev.map((l) => [V(l[0]), V(l[1]), l[2]]);
          for (let i = 1; i < L.length; i++) if (L[i][0] < L[i - 1][1] - 0.02) stop(`rows of windows overlap at ${lev[i][0]} m`);
          L.forEach((l, i) => one(i ? r2((L[i - 1][1] + l[0]) / 2) : Math.min(v0, l[0]), i + 1 < L.length ? r2((l[1] + L[i + 1][0]) / 2) : Math.max(v1, l[1]), l[0], l[1], num(l[2]) ? l[2] - 1 : 0));
        } else {
          const ch = (v1 - v0) / z.rows; let h = num(wn.h_m) ? wn.h_m : (rule(`windows ${tp === 'punched' ? 0.5 : 0.9} of the storey high`), (tp === 'punched' ? 0.5 : 0.9) * ch);
          if (h > ch * 1.12) { stop(`windows ${h} m high cross the floors: rows of ${r2(ch)} m (${z.rows} in ${r2(v1 - v0)} m)`); }
          if (z.rows > 1 && tp !== 'curtain' && Math.abs(z.rows * storey / (v1 - v0) - 1) > 0.12) { if (z.uneven) say('fix', `${z.rows} storeys of ${storey} m against ${r2(v1 - v0)} m: ${z.uneven}`); else stop(`${z.rows} rows × ${storey} m a storey = ${r2(z.rows * storey)} m, but the zone is ${r2(v1 - v0)} m high`); }
          h = Math.min(h, ch * 0.985);
          let sill = num(wn.sill_m) ? wn.sill_m : (rule('window in the middle of its storey'), (ch - h) / 2); sill = Math.max(0, Math.min(sill, ch - h));
          const R = inside();
          if (z.stagger && z.rows > 1) {                          // every other row half a bay to the side ('low': the lowest one too), half windows at its ends: a zone per row, plain wall behind
            put({ x: [x0, x1], v: [v0, v1], k: 'blank', mat: plain, src: zs }, [x, y]);
            for (let i = 0; i < z.rows; i++) { const o = (i % 2 === 1) === (z.stagger !== 'low') ? cw / 2 : 0, half = { v: [v0 + i * ch, v0 + (i + 1) * ch], k: 'grid', mat: plain, win: winOf(sill / ch, h / ch, pn, R), cols: 1, rows: 1, room: R, src: zs }; if (o) { put({ ...half, x: [x0, x0 + o] }, [x, y]); put({ ...half, x: [x1 - o, x1] }, [x, y]); } put({ x: [x0 + o, x1 - o], v: [v0 + i * ch, v0 + (i + 1) * ch], k: 'grid', mat: plain, win: winOf(sill / ch, h / ch, pn, R), cols: cols - (o ? 1 : 0), rows: 1, room: R, st: Math.max(0, Math.round((v0 + i * ch - foot(g, 0)) / storey)), src: zs }, [x, y]); }
          } else put({ x: [x0, x1], v: [v0, v1], k: 'grid', mat: plain, win: winOf(sill / ch, h / ch, pn, R), cols, rows: z.rows, room: R, st: Math.max(0, Math.round((v0 - foot(g, 0)) / storey)), src: zs }, [x, y]);
        }
        for (const l of [...(z.layers_from_below || []).filter((l) => !/window/.test(l.what)), ...(z.bands || [])]) { got(); put({ x, v: [V(l.from_m), V(l.to_m)], k: 'blank', mat: once(mats, { m: 'metal_panel', c: wall(l.color) }), src: zs }); }
      } else if (K === 'shopfront') {
        const open = z.glass_ratio === 0, gr = num(z.glass_ratio) ? (got(), z.glass_ratio) : (rule('share of glass in the shop front 0.75'), 0.75);
        const ground = Math.min(foot(g, x[0]), foot(g, x[1])), a = Math.max(low, y[0] < 1 ? ground : v0);
        if (y[0] < 1 && a > low + 0.03) put({ x, v: [low, a], k: 'blank', mat: plain, src: 3 });
        const bays = z.bay_edges_m || [x]; if (z.bay_edges_m) put({ x, v: [a, v1], k: 'blank', mat: plain, src: zs });
        for (const e of bays) {
          const w = e[1] - e[0], n = z.bay_edges_m || !z.bays ? Math.max(1, Math.round(w / 2.4)) : z.bays; if (!z.bays && !z.bay_edges_m) rule(`shop front in ${n} panes of about 2.4 m`);
          const rm = room(undefined, (e[0] + e[1]) / 2), R = rm !== undefined ? rm : (rule('room behind the shop front: shop'), 1);
          if (open) put({ x: e, v: [a, v1], k: 'open', mat: plain, src: zs, ...(rm != null ? { room: rm, deep: 5 } : { deep: 1 }) }, [x, y]);
          else put({ x: e, v: [a, v1], k: 'shop', mat: plain, win: once(wins, { w: [0.95, r2(Math.min(0.95, gr / 0.95))], sill: r2(Math.max(0.02, 0.97 - gr / 0.95 > 0.12 ? 0.1 : 0.03)), deep: 0.12, frame: wall(hex(z.frame_color) ? z.frame_color : '#4a4e51'), fw: 0.06, panes: [1, 1], tint: hex(z.glass_tint) ? wall(z.glass_tint) : '#39434a', blinds: 0, lit: z.dark ? 0.1 : 1, sp: null }), cols: n, rows: 1, room: R, src: zs }, [x, y]);
        }
        if (y[0] < 1 && !(z.entrances || []).length) leave('entrance: none could be read');
        for (const d of z.entrances || []) {
          let k = d.type; if (!(k in DOOR)) { rule('kind of door: glass_swing (not readable)'); k = 'glass_swing'; }
          const u = r2(d.x_m + d.w_m / 2), G = foot(g, u);
          if (d.w_m < 0.8) stop(`door ${d.w_m} m wide`);
          if (g.seen < 0.3 && !d.hidden) stop('a door in a side that is not seen');
          if (y[0] > 1) stop('a door in a zone that does not begin at the ground');
          if (open) { leave(`entrance at ${d.x_m} m (${d.w_m} × ${d.h_m} m, ${d.type}): the whole zone is drawn as an open recess`); continue; }
          if (u - d.w_m / 2 < x[0] - 0.35 || u + d.w_m / 2 > x[1] + 0.35 || u < 0 || u > g.w) stop(`door at ${d.x_m} m outside its shop front`);
          const L0 = Math.max(0, d.x_m), L1 = Math.min(g.w, d.x_m + d.w_m); if (L1 - L0 < d.w_m - 0.02) rule(`door at ${d.x_m} m: ${r2(L1 - L0)} m of ${d.w_m} m lie on this face`);
          for (const p of [{ id, r: [(L0 + L1) / 2 - 0.05, G, 0.1] }]) { got(); faces.get(p.id).o.doors.push({ x: r2(p.r[0] + p.r[2] / 2), w: r2(L1 - L0), h: r2(Math.min(d.h_m, v1 - G - 0.05)), k, n: k === 'open' ? 1 : 2, ...(hex(d.color) ? { leaf: d.color } : {}) }); }
        }
      } else {
        if (!['blank', 'billboard', 'parapet', 'mechanical', 'open_level', 'open_scaffold', 'mixed', 'unknown'].includes(K)) stop('unknown kind of zone "' + K + '"');
        got(); put({ x, v: [v0, v1], k: K === 'open_level' ? 'open' : 'blank', mat: plain, src: zs }, [x, y]);
      }
    }
    late.push({ id, f, V, src, under });
  }
  for (const F of faces.values()) if (F.spill) F.o.zones.push(...F.spill);
  const zoneAt = (o, u, v) => o.zones.findLast((z) => u >= z.x[0] && u <= z.x[1] && v >= z.v[0] && v <= z.v[1]);

  for (const { id, f, V, src } of late) {
    fid = id;
    const { g, o } = faces.get(id);
    // awnings the reader noted with a shop front, unless they are among the parts
    for (const z of f.zones || []) if (z.awning && hex(z.awning.color)) {
      const a = z.awning, x0 = a.x_from_m ?? z.x_from_m ?? z.from_x_m ?? 0, x1 = a.x_to_m ?? z.x_to_m ?? z.to_x_m ?? g.w;
      if ((f.parts || []).some((p) => p.kind === 'canopy' && num(p.x_m) && Math.min(x1, p.x_m + p.w_m) - Math.max(x0, p.x_m) > 0.4 * (x1 - x0) && Math.abs(p.y_m - z.to_m) < 2)) continue;
      (f.parts = f.parts || []).push({ kind: 'canopy', x_m: x0, y_m: num(a.y_m) ? a.y_m - 0.5 : z.to_m - 0.6, w_m: x1 - x0, h_m: 0.6, color: a.color, depth_m: a.depth_m, note: 'awning of the shop front' }); if (!num(a.y_m)) rule('awning at the top of its shop front');
    }
    // parts
    const large = [];
    for (const p of f.parts || []) {
      const n = (p.note || '') + ' ' + (p.what || ''), what = `part ${p.kind} (${n.trim().slice(0, 70)})`, told = /row of (\d+)|about (\d+)\b|^(\d+) small/.exec(n); let cnt = p.count || p.n || (told && /lamp|light/.test(n) ? +(told[1] || told[2] || told[3]) : 1);
      let k = { column: 'column', canopy: 'canopy', ledge: 'slab', cornice: 'slab', sill: 'slab', panel_band: 'slab', scaffold_deck: 'slab', balcony: 'balcony', ac_unit: 'ac_unit', light: 'lamp', lamp: 'lamp', pipe: 'pipe', ladder: 'pipe', antenna: 'antenna', camera: 'box', bracket: 'box', fire_stair: 'fire_stair', railing: 'rail', louver: '', other: 'slab', box: 'slab' }[p.kind];
      if (k === undefined) { stop('unknown kind of part "' + p.kind + '"'); continue; }
      if (/behind the .*glass|behind the 3F|inside the porch|behind the scaffold|belongs to the structure behind/.test(n)) { leave(`${what}: stands behind the front`); continue; }
      if (k === '') { leave(`${what}: drawn as the pattern of the wall`); continue; }
      if (/lamp|light/.test(n) && /railing|other/.test(p.kind) && !/deck|frame|awning|girder/.test(n)) k = 'lamp';
      if (k === 'lamp' && cnt === 1 && num(p.w_m) && p.w_m > 1.2) { cnt = Math.round(p.w_m / 1.2); rule(`${what}: ${cnt} lamps, one per 1.2 m`); }
      if (/girder|lattice/.test(n)) { leave(`${what}: drawn as the pattern of the wall`); continue; }
      if (/band/.test(n) && p.kind === 'railing') k = 'slab';
      if (![p.y_m, p.h_m].every(num)) { leave(`${what}: no place read`); continue; }
      let x = num(p.x_m) ? p.x_m : 0, w = num(p.w_m) ? p.w_m : g.w - x; if (!num(p.x_m) || !num(p.w_m)) { if (k !== 'slab') { leave(`${what}: no place read`); continue; } rule(`${what}: over the whole face`); }
      let z = num(p.depth_m) ? (got(), p.depth_m) : { column: 0.3, canopy: 1, slab: 0.25, balcony: 1.1, lamp: 0.5, pipe: 0.12, rail: 0.05, fire_stair: 1.4 }[k] || 0.3; if (!num(p.depth_m)) rule(`${what}: ${z} m deep`);
      const c = hex(p.color) ? (got(), wall(p.color)) : (rule(`${what}: grey`), '#8a8d8f');
      let v = V(p.y_m), h = p.h_m; const G = Math.max(foot(g, x), foot(g, x + w));
      if (z > 0.3 && v < G + 2.8 && v + h > G) {                  // the camera does not know these parts: nothing that stands out further under 2.8 m
        if (k === 'canopy' && v > G + 1.7 && !p.low) { const top = Math.max(v + h, G + 3); rule(`${what}: underside raised from ${r2(v - G)} to 2.8 m over the ground`); v = r2(G + 2.8); h = r2(top - v); }
        else if (k === 'canopy') { stop(`${what}: underside ${r2(v - G)} m over the ground`); continue; }
        else { rule(`${what}: 0.3 m deep instead of ${z} (it reaches the street)`); z = 0.3; }
      }
      if (LARGE.includes(k) && k !== 'canopy' && w < 1.2 && (f.signs || []).some((s) => s.kind === 'projecting' && s.x_m > x - 0.5 && s.x_m < x + w + 0.3)) { rule(`${what}: drawn flat, the boards it carries stand out instead`); z = 0.04; }
      if (k === 'ac_unit' && cnt > 1 && w < cnt * 0.6) { rule(`${what}: ${w} m taken as the width of one`); w = w * cnt * 1.15; }
      if (k === 'canopy' && v > G + 6 && z <= 0.7) k = 'slab'; if (p.as) k = p.as;
      if (p.kind === 'other' && !num(p.depth_m)) { leave(`${what}: no depth, no use known`); continue; }
      got();
      for (const q of pieces(id, [x, v, w, h], z, what)) {
        const e = { k, r: q.r.map(r2), z: r2(z), c };
        if (cnt > 1) e.n = q.of ? Math.max(1, Math.round(cnt * (q.of[1] - q.of[0]))) : cnt;
        if (k === 'canopy') e.under = wall(toHex(rgb(c).map((t) => t * 0.45)));
        if (p.front) { e.front = p.front; e.rail = p.rail; }
        if (k === 'fire_stair') e.rows = Math.max(1, Math.round(h / 3.2));
        faces.get(q.id).o.parts.push(e); if (LARGE.includes(k) && q.id === id) large.push(e);
      }
    }
    // screens
    const front = [];                                             // [rectangle, how far it stands out, colour] of what hangs there already
    (f.screens || []).forEach((s, i) => {
      if (![s.x_m, s.y_m, s.w_m, s.h_m].every(num)) return leave(`screen ${s.name}: no place read`);
      const r = [s.x_m, V(s.y_m), s.w_m, s.h_m]; let z = num(s.depth_m) ? s.depth_m : 0.2; if (!num(s.depth_m)) rule(`screen "${s.name}": 0.2 m in front of the wall`);
      for (const [q, zq] of front) { const [a, b] = over(q, r); if (a > 0.02 && b > 0.02) z = Math.max(z, zq + 0.1); }
      if (r[1] + r[3] > g.v[1] + 0.02) { const d = r[1] + r[3] - g.v[1]; if (d > 0.6) return stop(`screen "${s.name}" ${r2(d)} m above the wall`); rule(`screen "${s.name}": ${r2(d)} m above the wall cut off`); r[3] -= d; }
      front.push([r, z, '#101216']); got();
      const p = num(s.p) ? s.p : /ticker/.test(s.name) ? 2 : i % 2 ? 3 : 1;
      for (const q of pieces(id, r, z, `screen "${s.name}"`)) faces.get(q.id).o.screens.push({ r: q.r.map(r2), p, rim: s.rim == null ? 0.06 : s.rim, z: r2(z), ...(s.of ? { of: s.of } : q.of ? { of: q.of.map((t) => Math.round(t * 1e4) / 1e4) } : {}), ...(s.seed || q.of ? { seed: s.seed || 0.37 } : {}) });      // (pieces of one screen share its colours)
    });
    // boards
    for (const s of f.signs || []) {
      const t0 = (s.text || '').trim(), what = `sign "${t0 || (s.logo || s.note || s.role || '').slice(0, 50)}"`;
      if (s.historical) { leave(`${what}: not there any more`); continue; }
      if (![s.x_m, s.y_m, s.w_m, s.h_m].every(num)) { leave(`${what}: no place read`); continue; }
      if (s.kind === 'billboard_text') { leave(`${what}: wording of an advertisement`); continue; }
      if (!(s.kind in { fascia: 1, vertical: 1, projecting: 1, rooftop: 1, window_decal: 1, banner: 1, billboard: 1 })) { stop('unknown kind of sign "' + s.kind + '"'); continue; }
      let text = s.lines || (t0 ? [t0] : []), r = [s.x_m, V(s.y_m), s.w_m, s.h_m], bg = hex(s.bg) ? s.bg : null, fg = hex(s.fg) ? s.fg : '#f2f2f0';
      if (text.length && s.transient) { leave(`${what}: an advertisement that changes; the board stays empty`); text = []; }
      if (text.length && s.confidence === 'low' && !s.sure) { leave(`${what}: the reader is not sure of the text; the board stays without letters`); text = []; }
      if (text.some((l) => /[□…?？�]/.test(Array.isArray(l) ? l[0] : l))) { leave(`${what}: not wholly readable; the board stays without letters`); text = []; }
      const [u, vm] = mid(r), zn = zoneAt(o, Math.min(g.w - 0.01, Math.max(0.01, u)), vm), wm = zn && mats[zn.mat], wn = zn && zn.win != null ? wins[zn.win] : null;
      const wc = wm ? wm.c : '#999999', same = bg && (s.kind !== 'projecting') && (apart(wall(bg), wc) < 0.07 || (s.kind === 'window_decal' && wn && apart(wall(bg), wn.tint) < 0.16) || front.some(([q, , c]) => c && apart(wall(bg), wall(c)) < 0.03 && over(q, r)[0] > r[2] * 0.9 && over(q, r)[1] > r[3] * 0.9));
      const on = text.length && bg && s.kind !== 'projecting' && large.find((p) => { const [a, b] = over(p.r, r); return a > 0.5 * r[2] && b > 0.4 * r[3] && apart(wall(bg), p.c) < 0.25; });      // on an awning of the same colour: the letters alone
      const bare = !text.length && (s.logo || !/banner|billboard|rooftop|vertical/.test(s.kind));
      if (!bg || same) { if (bare || (!bg && !text.length)) { leave(`${what}: a mark without letters on the bare wall (logos are not drawn)`); continue; } }
      if (s.logo && /logo|mark|emblem|crest|ring|balloon|curve|heart|wordmark|letters|picture|rosette|disc|pot/i.test(s.logo)) leave(`${what}: logo or picture beside the letters not drawn`);
      let k = s.kind === 'projecting' ? 'projecting' : !bg || on || (same && text.length) ? 'letters' : { window_decal: 'window', vertical: 'wall', billboard: 'wall' }[s.kind] || s.kind;
      const G = foot(g, u), e = { k };
      const lit = typeof s.lit === 'number' ? s.lit : s.lit ? 0.7 : 0;
      if (k === 'projecting') {
        // the readers give the width as it is seen from the front (a blade) or how far it reaches out
        let reach = num(s.reach_m) ? s.reach_m : s.w_m >= 0.45 ? s.w_m : num(s.depth_m) ? s.depth_m : (rule(`${what}: reaches 0.9 m out`), 0.9), th = num(s.thick_m) ? s.thick_m : s.w_m < 0.45 ? s.w_m : (rule(`${what}: 0.2 m thick`), 0.2);
        let at = s.w_m < 0.45 ? s.x_m + s.w_m / 2 : s.x_m; if (num(s.reach_m) && s.w_m >= 0.45) at = s.x_m + s.w_m / 2;
        if (at < th / 2) { rule(`${what}: moved ${r2(th / 2 - at)} m on to the face`); at = th / 2; } if (at > g.w - th / 2) { rule(`${what}: moved ${r2(at - g.w + th / 2)} m on to the face`); at = g.w - th / 2; }
        if (r[1] < G + 3) { const d = G + 3 - r[1]; if (d > 1.1) { stop(`${what}: its lower edge ${r2(r[1] - G)} m over the ground`); continue; } rule(`${what}: lower edge raised from ${r2(r[1] - G)} to 3 m over the ground`); r[1] += d; r[3] -= d; }
        if (r[3] < 0.3) { stop(`${what}: too little of it left`); continue; }
        Object.assign(e, { t: text, d: r[3] > reach * 1.4 && !s.across ? 'v' : 'h', r: [at, r[1], reach, r[3]].map(r2), fg, bg: wall(bg || '#d8d8d4'), lit, z: r2(th), src, ...(s.turn ? { turn: 1 } : {}) }); o.signs.push(e); got(); continue;
      }
      // letters that fill only a part of their board
      const note = (s.note || '') + ' ' + (s.lettering || ''), lx = /letters x (?:about )?([\d.]+)(?:-| to )([\d.]+)(?:, y ([\d.]+)-([\d.]+))?/.exec(note) || /^\s*x (?:about )?([\d.]+) to ([\d.]+) m/.exec(note), lh = /letters about ([\d.]+) m high/.exec(note);
      let z = num(s.depth_m) ? s.depth_m : { letters: 0.12, window: 0.05, banner: 0.1, fascia: 0.25, wall: 0.25, rooftop: 0.25 }[k];
      if (k !== 'letters' && k !== 'window' && !num(s.depth_m)) rule(`${what}: ${z} m in front of the wall`);
      if (z > 0.3 && r[1] < G + 2.8) z = 0.3;
      for (const [q, zq] of front) { const [a, b] = over(q, r); if (a > 0.02 && b > 0.02) z = Math.max(z, zq + 0.05); }
      for (const p of large) { const [a, b] = over(p.r, r); if (a > 0.3 * r[2] && b > 0.02) { z = Math.max(z, p.z + 0.05); e.back = p.z; } }
      if (r[1] + r[3] > g.v[1] + 0.03) { const d = r[1] + r[3] - g.v[1]; if (d <= 0.35) { rule(`${what}: moved down ${r2(d)} m to the top of the wall`); r[1] -= d; } else { stop(`${what}: ${r2(d)} m above the top of the wall`); continue; } }
      if (r[1] < g.v[0] - 0.05) { const d = g.v[0] - r[1]; if (d > 0.35) { stop(`${what}: ${r2(d)} m below the wall`); continue; } r[1] += d; }
      const cjk = /[\u3040-\u9fff]/.test(t0), d = s.across ? 'h' : s.down || (s.kind === 'vertical' && cjk && r[3] > 1.2 * r[2]) || r[3] > 2.2 * r[2] ? 'v' : 'h';
      const ad = !text.length && (s.transient || (!t0 && /banner|billboard|rooftop/.test(s.kind))) && r[2] * r[3] > 6;      // a place for advertisements: quiet fields of colour, see densemat.js. The board of a tenant that could not be read is plain
      const many = text.length && text.some((l) => Array.isArray(l)), t = text, put = (rect, kk, tt, zz) => {
        for (const p of pieces(id, rect, zz, what)) {
          const q = { t: tt, d, r: p.r.map(r2), k: kk, fg, bg: kk === 'letters' ? null : wall(bg), lit, z: r2(zz), src: p.id === id ? src : src };
          if (s.thin) q.f = 'r'; if (ad && !tt.length) q.p = 1; if (e.back) q.back = r2(e.back); if (p.of) { q.of = p.of.map((x) => Math.round(x * 1e4) / 1e4); if (q.p) q.seed = 0.37; }
          faces.get(p.id).o.signs.push(q);
        }
      };
      got();
      if (lx && !many && text.length && k !== 'letters') {
        const x = [+lx[1], +lx[2]], y = lx[3] ? [V(+lx[3]), V(+lx[4])] : lh ? [r[1] + (r[3] - +lh[1]) / 2, r[1] + (r[3] + +lh[1]) / 2] : [r[1], r[1] + r[3]];
        if (x[0] >= r[0] - 0.3 && x[1] <= r[0] + r[2] + 0.3 && y[1] > y[0]) { put(r, k, [], z); put([x[0], y[0], x[1] - x[0], y[1] - y[0]], 'letters', t, z + 0.05); front.push([r, z + 0.05, bg]); continue; }
      }
      put(r, k, t, z); front.push([r, z, k === 'letters' ? null : bg]);
    }
  }

  // one picture over several faces: each screen shows its share of it
  for (const c of H.chain || []) {
    const L = c.map(([i, n]) => faces.get(i).o.screens[n]);
    // (they stand in front of the wall: at an outer corner each goes on until they meet)
    c.forEach(([i], n) => { if (!n) return; const p = L[n - 1], q = L[n]; let t = dirOf(known.get(c[n - 1][0])) - dirOf(known.get(i)); while (t > Math.PI) t -= 2 * Math.PI; while (t < -Math.PI) t += 2 * Math.PI; if (Math.abs(t) > 1.2) return; const e = (Math.max(p.z, q.z) + 0.04) * Math.tan(t / 2) + 0.02; p.r[2] = r2(p.r[2] + e); q.r[0] = r2(q.r[0] - e); q.r[2] = r2(q.r[2] + e); });
    const all = L.reduce((s, x) => s + x.r[2], 0); let a = 0;
    for (const x of L) { x.of = [a / all, (a + x.r[2]) / all].map((t) => Math.round(t * 1e4) / 1e4); a += x.r[2]; x.p = L[0].p; x.seed = 0.37; }
  }
  // last look: rooms against the names on the front; a letter nobody could read never gets here
  for (const [id, { g, o }] of faces) {
    fid = id;
    for (const s of o.signs) {
      const t = s.t.map((l) => (Array.isArray(l) ? l[0] : l)).join(' '), k = t && trade(t); if (k == null || k === '' || s.k === 'projecting') continue;
      const [u, v] = mid(s.r);
      for (const z of o.zones) if (z.room != null && u > z.x[0] && u < z.x[1] && v > z.v[0] - (z.k === 'shop' ? 0 : 0.6) && v < z.v[1] + (z.k === 'shop' ? 2.2 : 0.6) && !fits(z.room, k) && zoneAt(o, (z.x[0] + z.x[1]) / 2, (z.v[0] + z.v[1]) / 2) === z) {
        const said = rooms.some((q) => q.f === id && (z.x[0] + z.x[1]) / 2 >= q.x[0] && (z.x[0] + z.x[1]) / 2 <= q.x[1] && s.k === 'window'); if (said) stop(`"${t}" and the room behind it (${z.room}) are different trades`); else if (!rooms.some((q) => q.f === id) && z.room !== k) { rule(`room behind "${t}": ${k}`); z.room = k; }
      }
    }
    for (const L of ['doors', 'signs', 'screens', 'parts']) if (!o[L].length) delete o[L];
    for (const z of o.zones) { if (z.room == null) delete z.room; if (!z.st) delete z.st; }
    if (o.zones.some((z) => !(z.k in ZONE))) stop('a kind of zone the game does not know');
    if ((o.parts || []).some((p) => !(p.k in SMALL) && !LARGE.includes(p.k) && p.k !== 'fire_stair')) stop('a kind of part the game does not know');
  }
  fid = '';
  for (const i of (sheet.roof && sheet.roof.items) || []) leave(`roof ${i.kind} (${String(i.note || '').slice(0, 80)}): no place or size read`);
  const R = H.rest || {}, big = [...faces.values()].filter((F) => S.get(F.g.id) && S.get(F.g.id).base && hex(S.get(F.g.id).base.color)).sort((a, b) => b.g.area - a.g.area)[0];
  const base = wall(hex(R.c) ? R.c : big ? S.get(big.g.id).base.color : '#9a9a98');
  rule(`walls on no face (roof structures, small steps): ${R.m || 'concrete'} ${base}, ${R.win === false ? 'no windows' : 'windows one per 3.2 m and storey'}`);
  for (const q of H.bars || []) { fid = q.f; say('fix', `${q.n} bars: ${q.why}`); const F = faces.get(q.f), V = (y) => y + (H.datum - B.floor); for (const x of q.x) for (const y of q.y) (F.o.parts = F.o.parts || []).push({ k: 'slab', r: [x, V(y), q.w, q.h].map(r2), z: q.z || 0.03, c: wall(q.c), src: 0 }); }
  // bars between two places [x, y, x, y], or a lattice: two chords, posts and slanting bars in n bays
  for (const q of H.beams || []) {
    fid = q.f; say('fix', `${q.lattice ? 'lattice' : q.b.length + ' slanting bars'}: ${q.why}`);
    const F = faces.get(q.f), dy = (q.datum ?? (H.datums && H.datums[q.f]) ?? H.datum) - B.floor, L = q.b ? q.b.slice() : [];
    if (q.lattice) { const { x: [a, b], y: [c, d], n } = q.lattice, w = (b - a) / n; L.push([a, c, b, c], [a, d, b, d]); for (let i = 0; i <= n; i++) { L.push([a + i * w, c, a + i * w, d]); if (i < n) L.push(i % 2 ? [a + i * w, d, a + (i + 1) * w, c] : [a + i * w, c, a + (i + 1) * w, d]); } }
    for (const [a, b, c, d] of L) F.o.parts = [...(F.o.parts || []), { k: 'beam', r: [a, b + dy, c - a, d - b].map(r2), s: q.w, z: q.z, c: wall(q.c), src: 0 }];
  }
  const out = { id: B.id, at, box: B.box, h: B.h, base, seed: parseInt(B.id.replace(/\D/g, '').slice(-5), 10), rest: { mat: once(mats, { m: R.m || 'concrete', c: base }), win: R.win === false ? null : once(wins, { w: [0.5, 0.42], sill: 0.3, deep: 0.15, frame: '#6a6f73', fw: 0.05, panes: [1, 1], tint: '#3d474c', blinds: 0.4, lit: 0.2, sp: null }), cell: [3.2, storey] }, faces: [...faces.values()].map((F) => F.o) };
  if (H.high) { const q = H.high; say('fix', `walls without a face above ${q.from} m: ${q.why}`); out.rest.high = { from: r2(q.from + H.datum - B.floor), mat: once(mats, q.mat), win: once(wins, q.win), cell: q.cell }; }
  if (H.ring) out.ring = H.ring.map(({ why, base: y, ...q }) => { say('fix', `glazed ring: ${why}`); return { ...q, v: r2(y + H.datum - B.floor) }; });
  if (H.roof) out.roof = H.roof;
  // houses over the stairs of the underground: `y` = the ground there, world height
  if (H.sheds) out.sheds = H.sheds.map(({ x, z, y, why, ...q }) => { say('fix', `house over a stair at ${x}, ${z}: ${why}`); return { at: [r2(x - at[0]), r2(z - at[1])], v: r2(y - B.floor), ...q }; });
  if (H.skip || B.cut) { out.skip = true; lines.push([lab, '-', 'SKIP', B.cut ? 'the game opens this model above a street: it stays as published' : H.skip].join('\t')); }
  return out;
}

const list = [];
for (const B of block.buildings) {
  const f = path.join(dir, B.label + '.json'), H = hand[B.label];
  if (only.length ? !only.includes(B.label) : !H) continue;
  if (!H || !fs.existsSync(f)) { lab = B.label; fid = ''; stop(H ? 'no sheet' : 'no entry in the list of decisions'); continue; }
  try { const b = building(read(f), B, H); if (b) list.push([B, b]); } catch (e) { stop('error: ' + e.stack.split('\n').slice(0, 3).join(' | ')); }
}
// limits of the whole block
lab = 'all'; fid = '';
const hide = list.flatMap(([, b], i) => (b.skip ? [] : (hand[list[i][0].label].sheds || []).map((q) => [q.x, q.z, b.id])));
const use = list.filter(([, b]) => !b.skip), n = (k) => use.reduce((s, [, b]) => s + b.faces.reduce((q, f) => q + (f[k] || []).length, 0), 0), small = use.reduce((s, [, b]) => s + b.faces.reduce((q, f) => q + (f.parts || []).filter((p) => !LARGE.includes(p.k)).reduce((a, p) => a + (p.n || (p.k === 'fire_stair' ? 6 * p.rows : 1)), 0), 0), 0);
if (small > 4000) stop(`${small} small parts, at most 4000`);
if (n('signs') * 10 + n('parts') * 10 > 9000) stop('more than 9000 triangles of boards and large parts');
const pack = { v: 1, set: block.set, edition: block.edition, mats, wins, buildings: list.map(([, b]) => b), hide };
const bareSize = JSON.stringify(pack).length;
if (!process.argv.includes('--bare')) for (const [B, b] of list) { if (b.skip) continue; lab = B.label; try { addRooms(b, unitTable(), wins); if (b.units) lines.push([lab, '-', 'ROOMS', b.units.map((u) => `${u.id} ${u.n || '(no name)'}: ${u.k}`).join(', ')].join('\t')); } catch (e) { stop('rooms: ' + e.message); } }
// a shop on the ground floor that nobody can walk into looks closed: empty behind the glass, no lamps on
for (const [B, b] of list) for (const f of b.faces) for (const z of f.zones) if (z.k === 'shop' && z.u == null && z.win != null && z.v[0] < Math.max(...f.foot) + 1) { lab = B.label; fid = ''; z.room = 9; z.win = once(wins, { ...wins[z.win], lit: 0 }); rule(`shop front ${z.x} m without a room to walk into: dark and empty behind the glass`); }
lab = 'all';
const body = JSON.stringify(pack), roomSize = body.length - bareSize;
if (roomSize > 12288) stop(`the rooms take ${roomSize} bytes of the pack, at most 12288`);
if (body.length > 400000) stop('the pack is larger than 400 KB');
const log = arg('log', '');
lines.push(''); for (const [k, c] of Object.entries(count)) lines.push(`${k}\tread ${c.read}\tfilled by rule ${c.rule}\tcorrected by hand ${c.fix}\tleft out ${c.out}`);
if (log) fs.writeFileSync(log, lines.join('\n') + '\n');
for (const [B, b] of list) { const s = (k) => b.faces.reduce((q, f) => q + (f[k] || []).length, 0); console.log(`${B.label} ${b.skip ? '(stays as published) ' : ''}faces ${b.faces.length}, zones ${s('zones')}, windows ${b.faces.reduce((q, f) => q + f.zones.reduce((a, z) => a + (z.win != null && z.k === 'grid' ? z.cols * z.rows : 0), 0), 0)}, doors ${s('doors')}, boards ${s('signs')} (${b.faces.reduce((q, f) => q + (f.signs || []).filter((x) => x.t.length).length, 0)} with text), screens ${s('screens')}, parts ${s('parts')}; read ${count[B.label].read}, by rule ${count[B.label].rule}, corrected ${count[B.label].fix}, left out ${count[B.label].out}`); }
if (stops.length) { console.error('STOP\n' + stops.map((s) => '  ' + s).join('\n')); process.exit(1); }
if (!process.argv.includes('--dry')) {
  const bx = use.map(([, b]) => b.box), index = { v: 1, set: block.set, edition: block.edition, tiles: use.length ? [{ f: block.file, box: [Math.min(...bx.map((b) => b[0])), Math.min(...bx.map((b) => b[1])), Math.max(...bx.map((b) => b[2])), Math.max(...bx.map((b) => b[3]))], n: use.length }] : [] };
  fs.mkdirSync(outDir, { recursive: true });
  // one line per face: small, and a change of one value is one line in the history
  const q = (o) => JSON.stringify(o), bl = pack.buildings.map((b) => { const { faces, ...h } = b; return q(h).slice(0, -1) + ',"faces":[\n' + faces.map(q).join(',\n') + ']}'; });
  fs.writeFileSync(path.join(outDir, block.file), `{"v":1,"set":${q(pack.set)},"edition":${q(pack.edition)},\n"mats":[\n${mats.map(q).join(',\n')}],\n"wins":[\n${wins.map(q).join(',\n')}],\n"buildings":[\n${bl.join(',\n')}],\n"hide":${q(hide)}}\n`);
  fs.writeFileSync(path.join(outDir, 'index.json'), q(index) + '\n');
}
console.log(`${list.length} buildings, ${mats.length} materials, ${wins.length} windows, ${small} small parts, pack ${(body.length / 1024).toFixed(0)} KB, ${roomSize} bytes of it for the rooms`);
