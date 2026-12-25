// Reads the files the three preparation stages write (levels: .bin with 'TWLV', shapes: 'TWS1' and groups 'TWSG', walls and stations: JSON with columns of base-64 numbers) as raw blocks per map
// tile of zoom 14. Only for the scripts here: the game reads data/struct/*.bin, which pack.mjs makes of them.
import fs from 'fs'; import path from 'path'; import zlib from 'zlib'; import { fileURLToPath } from 'url';
const up = (d, f) => { for (;; d = path.dirname(d)) { if (fs.existsSync(path.join(d, f))) return d; if (d === path.dirname(d)) return null; } };
/** folder with st-bridges, st-viaducts, st-levels, sd-levels, sd-shapes, sd-walls, struct-data */
export const ROOT = (process.env.STRUCT_SCRATCH || up(path.dirname(fileURLToPath(import.meta.url)), 'sd-levels') || '.') + '/';
export const SRC = { levels: ROOT + 'sd-levels/out/data/levels/', shapes: ROOT + 'sd-shapes/out/data/struct/shapes/', landmarks: ROOT + 'sd-shapes/out/data/struct/landmarks/', walls: ROOT + 'sd-walls/out/data/walls/', stations: ROOT + 'sd-walls/out/data/stations/', courses: ROOT + 'sd-levels/work/courses.json' };
/** a script of another stage: the folder beside this one (shapes/, walls/), else the one in the scratch folder */
export const tool = (stage, file) => { const near = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', stage, file); return import('file://' + (fs.existsSync(near) ? near : path.resolve(ROOT, 'sd-' + stage, 'out/dev-tools', stage === 'walls' ? 'walls' : '', file))); };
/** the repository (js/geo.js, lib/three.module.min.js) */
export const REPO = process.env.TW_REPO || up(path.dirname(fileURLToPath(import.meta.url)), 'js/geo.js') || 'set TW_REPO (the repository)';
/** folder that holds js/ and data/ of the game: the repository, or struct-data/out */
export const SITE = (process.env.STRUCT_SITE || up(path.dirname(fileURLToPath(import.meta.url)), 'js/structdata.js') || ROOT + 'struct-data/out') + '/';
export async function readers(site = SITE) { for (const f of ['structdata', 'structlevels', 'structshapes', 'walldata', 'wallground', 'stationdata']) await import('file://' + path.resolve(site) + '/js/' + f + '.js'); return globalThis; }

const gz = f => new Uint8Array(zlib.gunzipSync(fs.readFileSync(f))), tag = (b, n = 4) => String.fromCharCode(...b.subarray(0, n));
/** { '<x>_<y>': bytes } */
export function levelBlocks(dir = SRC.levels) {
  const out = {}; for (const f of fs.readdirSync(dir)) { if (!f.endsWith('.bin')) continue; const b = gz(dir + f), v = new DataView(b.buffer, b.byteOffset, b.length); if (tag(b) !== 'TWLV' || b[4] !== 1) throw new Error(f); let p = 6, o = 6 + b[5] * 8; for (let i = 0; i < b[5]; i++, p += 8) { const l = v.getUint32(p + 4, true); out[v.getUint16(p, true) + '_' + v.getUint16(p + 2, true)] = b.slice(o, o += l); } if (o !== b.length) throw new Error(f + ' length'); }
  return out;
}
export function shapeBlocks(dir = SRC.shapes) {
  const out = {}, idx = JSON.parse(fs.readFileSync(dir + 'index.json')), pk = new Map(); if (idx.format !== 'tokyo-walk-shapes') throw new Error('index of the shapes');
  for (const [x, y, , g] of idx.tiles) { if (!g) { out[x + '_' + y] = gz(dir + x + '_' + y + '.bin'); continue; } let q = pk.get(g); if (!q) { const b = gz(dir + g + '.bin'), v = new DataView(b.buffer, b.byteOffset, b.length); if (tag(b) !== 'TWSG' || v.getUint32(8, true) !== b.length) throw new Error(g); const n = v.getUint32(12, true); q = { b, p: 16 + n, h: JSON.parse(new TextDecoder().decode(b.subarray(16, 16 + n))) }; pk.set(g, q); } const t = q.h.tiles.find(t => t[0] === x && t[1] === y); out[x + '_' + y] = q.b.slice(q.p + t[2], q.p + t[2] + t[3]); }
  for (const k in out) if (tag(out[k]) !== 'TWS1') throw new Error('shapes ' + k); return out;
}

// ---- numbers of the text columns of walls and stations: 5 bits a sign, lowest first
const A64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', DEC = new Int8Array(128).fill(-1); for (let i = 0; i < 64; i++) DEC[A64.charCodeAt(i)] = i;
export function numbers(s) { const o = []; let v = 0, m = 1; for (let i = 0; i < s.length; i++) { const c = DEC[s.charCodeAt(i)]; if (c < 0) throw new Error('sign'); v += (c & 31) * m; if (c < 32) { o.push(v); v = 0; m = 1; } else m *= 32; } if (m !== 1) throw new Error('cut off'); return o; }
export const sumOf = list => { let h = 0x811c9dc5; for (const s of list) for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return h >>> 0; };
/** bytes: whole numbers with 7 bits a byte, lowest first; z = zigzag */
export class Out { constructor() { this.a = []; } u(v) { if (!(v >= 0) || !Number.isInteger(v)) throw new Error('number ' + v); while (v > 127) { this.a.push(v % 128 | 128); v = Math.floor(v / 128); } this.a.push(v); return this; } i(v) { return this.u(v < 0 ? -v * 2 - 1 : v * 2); } raw(b) { for (const v of b) this.a.push(v); return this; } text(s) { const b = new TextEncoder().encode(s); this.u(b.length); return this.raw(b); } get bytes() { return Uint8Array.from(this.a); } }
const parts = (o, list) => { for (const l of list) o.u(l.length); for (const l of list) o.raw(l); return o; };
/** walls: 4 counts, then 10 columns, each with its length */
export function wallBlock(d) { if (d.magic !== 'TWWALL' || d.v !== 1 || sumOf(d.c) !== d.sum || d.c.length !== 10) throw new Error('walls ' + d.t); const o = new Out(); for (const n of d.n) o.u(n); return parts(o, d.c.map(s => { const q = new Out(); for (const v of numbers(s)) q.u(v); return q.bytes; })).bytes; }
export function wallBlocks(dir = SRC.walls) { const out = {}; for (const f of fs.readdirSync(dir)) { if (!/^\d+_\d+\.json$/.test(f)) continue; const d = JSON.parse(fs.readFileSync(dir + f)); if (d.t.join('_') + '.json' !== f) throw new Error(f); out[d.t.join('_')] = wallBlock(d); } return out; }

// ---- stations: the files hold a map tile of zoom 12; here every platform becomes a record of its own (places from the corner of the zoom 12 tile), so that each tile of zoom 14 gets the whole platforms that touch it
const zig = v => v & 1 ? -(v + 1) / 2 : v / 2;
export function platformRecords(d) {
  if (d.magic !== 'TWSTAT' || d.v !== 1 || sumOf(d.s.concat(d.c)) !== d.sum) throw new Error('stations ' + d.t); const c = d.c.map(numbers), p = new Array(8).fill(0), u = k => { if (p[k] >= c[k].length) throw new Error('cut off'); return c[k][p[k]++]; }, i = k => { const v = u(k); return v % 2 ? -(v + 1) / 2 : v / 2; }, S = d.s, list = []; let px = 0, pz = 0, py = 0;
  const [A, B, R, X, Y, V, F, T] = [0, 1, 2, 3, 4, 5, 6, 7];
  for (let n = 0; n < d.n[0]; n++) {
    const r = { id: u(A), name: S[u(A)], ref: S[u(A)], kind: u(A), flags: u(A), length: u(A), box: [1e9, 1e9, -1e9, -1e9] }, nt = u(A); r.main = u(A); const nr = u(A), nb = u(A), nf = u(A); r.back = u(A); r.share = r.back ? u(A) : 0;
    r.tracks = []; for (let j = 0; j < nt; j++) r.tracks.push({ line: S[u(B)], chain: i(B), side: u(B), s0: u(B), ds: u(B), ref: S[u(B)], door: u(B) });
    r.rings = []; for (let j = 0; j < nr; j++) { const q = u(R), m = Math.floor(q / 2), g = { q, runs: [], p: [] }; for (let k = 0; k < m;) { const e = u(R), l = u(R); g.runs.push([e, l]); k += l; } for (let k = 0; k < m; k++) { px += i(X); pz += i(X); py += i(Y); g.p.push([px, pz, py]); r.box[0] = Math.min(r.box[0], px); r.box[1] = Math.min(r.box[1], pz); r.box[2] = Math.max(r.box[2], px); r.box[3] = Math.max(r.box[3], pz); } r.rings.push(g); }
    r.base = []; for (let k = 0; k < nb; k++) { px += i(V); pz += i(V); py += i(V); r.base.push([px, pz, py, i(V), i(V), i(V)]); }
    r.roofs = []; for (let j = 0; j < nf; j++) { const g = [i(F), u(F), u(F)], m = u(F); g.push(m); for (let k = 0; k < m * 2; k++) g.push(i(F)); r.roofs.push(g); }
    const ns = u(T); r.states = [ns]; for (let k = 0; k < ns;) { const q = u(T); r.states.push(q); if (q % 7 === 5) r.states.push(u(T)); k += Math.floor(q / 7); }
    list.push(r);
  }
  for (let k = 0; k < 8; k++) if (p[k] !== c[k].length) throw new Error('stations ' + d.t + ' column ' + k); return list;
}
export function stationBlock(list) {
  const S = new Map([['', 0]]), str = s => { s = s || ''; if (!S.has(s)) S.set(s, S.size); return S.get(s); }, C = Array.from({ length: 8 }, () => new Out()), [A, B, R, X, Y, V, F, T] = C;
  for (const r of list) {
    let px = 0, pz = 0, py = 0; A.u(r.id).u(str(r.name)).u(str(r.ref)).u(r.kind).u(r.flags).u(r.length).u(r.tracks.length).u(r.main).u(r.rings.length).u(r.base.length).u(r.roofs.length).u(r.back); if (r.back) A.u(r.share);
    for (const t of r.tracks) B.u(str(t.line)).i(t.chain).u(t.side).u(t.s0).u(t.ds).u(str(t.ref)).u(t.door);
    for (const g of r.rings) { R.u(g.q); for (const [e, l] of g.runs) R.u(e).u(l); for (const q of g.p) { X.i(q[0] - px).i(q[1] - pz); Y.i(q[2] - py); [px, pz, py] = q; } }
    for (const q of r.base) { V.i(q[0] - px).i(q[1] - pz).i(q[2] - py).i(q[3]).i(q[4]).i(q[5]); [px, pz, py] = q; }
    for (const g of r.roofs) { F.i(g[0]).u(g[1]).u(g[2]).u(g[3]); for (let k = 4; k < g.length; k++) F.i(g[k]); }
    for (const v of r.states) T.u(v);
  }
  const o = new Out(); o.u(list.length).u(S.size); for (const s of S.keys()) o.text(s); return parts(o, C.map(c => c.bytes)).bytes;
}
/** every tile of zoom 14 with the platforms that touch it (3 m margin: canopies are wider than the floor) */
export function stationBlocks(TW, dir = SRC.stations) {
  const at = {}; for (const f of fs.readdirSync(dir)) { if (!/^\d+_\d+\.json$/.test(f)) continue; const d = JSON.parse(fs.readFileSync(dir + f)), X0 = TW.xOf(d.t[0], 12), Z0 = TW.zOf(d.t[1], 12); for (const r of platformRecords(d)) { const a = TW.tileAt(X0 + r.box[0] * .05 - 3, Z0 + r.box[1] * .05 - 3), b = TW.tileAt(X0 + r.box[2] * .05 + 3, Z0 + r.box[3] * .05 + 3); for (let y = Math.floor(a[1]); y <= Math.floor(b[1]); y++) for (let x = Math.floor(a[0]); x <= Math.floor(b[0]); x++) { const k = x + '_' + y, q = at[k] = at[k] || []; let s = r; if (x >> 2 !== d.t[0] || y >> 2 !== d.t[1]) s = shifted(r, Math.round((X0 - TW.xOf(x >> 2, 12)) / .05), Math.round((Z0 - TW.zOf(y >> 2, 12)) / .05)); q.push(s); } } }
  const out = {}; for (const k in at) out[k] = stationBlock(at[k].sort((a, b) => a.id - b.id)); return out;
}
// the same platform counted from the corner of a neighbouring tile of zoom 12 (moves by at most 2.5 cm)
function shifted(r, dx, dz) { const f = q => [q[0] + dx, q[1] + dz, ...q.slice(2)]; return { ...r, rings: r.rings.map(g => ({ ...g, p: g.p.map(f) })), base: r.base.map(f) }; }
/** ways whose course is wrong on the map: n x { old, new }, places in decimetres from the corner of the map tile */
export function courseBlocks(TW, file = SRC.courses) {
  const at = {}; for (const c of JSON.parse(fs.readFileSync(file))) { const xs = c.old.map(p => p[0]), zs = c.old.map(p => p[1]), a = TW.tileAt(Math.min(...xs) - 45, Math.min(...zs) - 45), b = TW.tileAt(Math.max(...xs) + 45, Math.max(...zs) + 45); for (let y = Math.floor(a[1]); y <= Math.floor(b[1]); y++) for (let x = Math.floor(a[0]); x <= Math.floor(b[0]); x++) (at[x + '_' + y] = at[x + '_' + y] || []).push(c); }
  const out = {}; for (const k in at) { const [x, y] = k.split('_').map(Number), X0 = TW.xOf(x, 14), Z0 = TW.zOf(y, 14), o = new Out(); o.u(at[k].length); for (const c of at[k]) for (const l of [c.old, c.new]) { o.u(l.length); let a = 0, b = 0; for (const p of l) { const u = Math.round((p[0] - X0) * 10), v = Math.round((p[1] - Z0) * 10); o.i(u - a).i(v - b); a = u; b = v; } } out[k] = o.bytes; } return out;
}
