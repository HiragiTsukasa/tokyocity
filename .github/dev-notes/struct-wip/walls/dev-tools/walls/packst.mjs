// work/st6.json -> out/data/stations/<x>_<y>.json, one file per map tile of zoom 12 (a platform that reaches over a border is in both files)
import fs from 'fs'; import zlib from 'zlib'; import * as G from './geo.mjs'; import { Col, sumOf } from './vlq.mjs';
const KINDS = ['rail', 'shinkansen', 'monorail', 'tamamono', 'agt', 'tram', 'setagaya', 'funicular'], HOW = { '': 0, 'far outline': 0, hand: 0, 'made: scan': 1, 'made: scan+line': 2, 'made: line': 3 }, ST = '?Rrmsbo';
const PU = 0.05, YU = 0.02, OUT = G.ME + '/out/data/stations/'; fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
const all = JSON.parse(fs.readFileSync(G.ME + '/work/st6.json', 'utf8')), files = new Map(), tileX = (x) => ((x / G.MX + G.LON0 + 180) / 360) * 4096, tileY = (z) => { const la = (G.LAT0 - z / G.MZ) * Math.PI / 180; return (1 - Math.asinh(Math.tan(la)) / Math.PI) / 2 * 4096; };
for (const p of all) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const r of p.R) for (const v of r.p) { a = Math.min(a, v[0]); c = Math.max(c, v[0]); b = Math.min(b, v[1]); d = Math.max(d, v[1]); }
  for (let y = Math.floor(tileY(b - 10)); y <= Math.floor(tileY(d + 10)); y++) for (let x = Math.floor(tileX(a - 10)); x <= Math.floor(tileX(c + 10)); x++) { const k = x + '_' + y; if (!files.has(k)) files.set(k, []); files.get(k).push(p); } }
const area = (r) => { let s = 0; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
const sizes = []; let dup = 0;
for (const [key, list] of [...files].sort()) {
  const [tx, ty] = key.split('_').map(Number), B0 = G.bounds(tx * 4, ty * 4), X0 = B0.x0, Z0 = B0.z0, S = [''], si = new Map([['', 0]]), str = (s) => { s = s || ''; if (!si.has(s)) { si.set(s, S.length); S.push(s); } return si.get(s); };
  list.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.base[0][0] - b.base[0][0])); dup += list.length;
  const A = new Col(), B = new Col(), R = new Col(), X = new Col(), Y = new Col(), V = new Col(), F = new Col(), T = new Col(), n = [list.length, 0, 0, 0, 0, 0, 0]; let px = 0, pz = 0, py = 0;
  for (const p of list) {
    const flip = p.S[p.main].side < 0, L = p.L;
    A.u(p.id < 0 ? -p.id * 2 + 1 : p.id * 2).u(str(p.name)).u(str(p.ref)).u(KINDS.indexOf(p.kind)).u((HOW[p.how] || 0) + (p.line ? 4 : 0) + (p.hand ? 8 : 0) + (p.nh >= 25 ? 16 : 0) + (p.guess > 0.25 ? 32 : 0) + (p.private ? 64 : 0) + (p.long ? 128 : 0)).u(Math.round(L * 2)).u(p.S.length).u(p.main).u(p.R.length).u(p.base.length).u(p.roof.length).u(p.bw ? Math.round(p.bw[0] * 10) + 1 : 0); if (p.bw) A.u(Math.round(p.bw[1] * 100));
    for (const s of p.S) { n[1]++; B.u(str(s.line)).i(s.chain).u((s.side > 0 ? 1 : 0) + 2 * s.door).u(Math.max(0, s.s0)).u(Math.max(0, s.s1 - s.s0)).u(str(s.ref)).u(Math.round((s.doorh || 0) * 20)); }
    for (const r of p.R) {                              // floor on the left of the outline (seen from above): outer rings one way round, holes the other
      let P = r.p, E = r.e; const left = area(P) < 0; if (left === !!r.hole) { P = P.slice().reverse(); const m = E.length; E = E.map((_, i) => E[(2 * m - 2 - i) % m]); }
      n[2]++; n[3] += P.length; R.u(P.length * 2 + (r.hole ? 1 : 0)); for (let i = 0; i < P.length;) { let j = i; while (j < P.length && E[j] === E[i]) j++; R.u(E[i] + 1).u(j - i); i = j; }
      for (const v of P) { const x = Math.round((v[0] - X0) / PU), z = Math.round((v[1] - Z0) / PU), y = Math.round(v[2] / YU); X.i(x - px).i(z - pz); Y.i(y - py); px = x; pz = z; py = y; }
    }
    let bs = p.base; if (flip) bs = bs.slice().reverse(); let l0 = 0, l1 = 0, l2 = 0; for (const v of bs) { n[4]++; const x = Math.round((v[0] - X0) / PU), z = Math.round((v[1] - Z0) / PU), y = Math.round(v[2] / YU), a = Math.round(v[3] * 10), b = Math.round(v[4] * 10), c = Math.round(v[5] / YU); V.i(x - px).i(z - pz).i(y - py).i(a - l0).i(b - l1).i(c - l2); px = x; pz = z; py = y; l0 = a; l1 = b; l2 = c; }
    let e = 0; const rf = (flip ? p.roof.map((r) => ({ ...r, a: L - r.b, b: L - r.a })).reverse() : p.roof); for (const r of rf) { n[5]++; const a = Math.round(r.a * 2), b = Math.round(r.b * 2); F.i(a - e).u(b - a).u(Math.round(r.w * 10)).u(r.pts.length); e = b; let u = 0, h = 0; for (const q of r.pts) { n[6]++; const uu = Math.round(q[0] * 10), hh = Math.round(q[1] * 20); F.i(uu - u).i(hh - h); u = uu; h = hh; } }
    let st = p.st, top = p.top; if (flip) { st = [...st].reverse().join(''); top = top.slice().reverse(); } T.u(st.length); for (let i = 0; i < st.length;) { let j = i; while (j < st.length && st[j] === st[i]) j++; T.u((j - i) * 7 + ST.indexOf(st[i])); if (st[i] === 'b') { const q = top.slice(i, j).filter((v) => v !== null).sort((a, b) => a - b); T.u(q.length ? Math.round(q[q.length >> 1] * 5) : 0); } i = j; }
  }
  const cols = [A, B, R, X, Y, V, F, T].map(String), txt = JSON.stringify({ magic: 'TWSTAT', v: 1, t: [tx, ty], n, sum: sumOf([...S, ...cols]), s: S, c: cols }); fs.writeFileSync(OUT + key + '.json', txt);
  sizes.push([zlib.brotliCompressSync(Buffer.from(txt), { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }).length, key, list.length, txt.length]);
}
{ const js = G.ME + '/out/js/stationdata.js'; if (fs.existsSync(js)) fs.writeFileSync(js, fs.readFileSync(js, 'utf8').replace(/\/\*FILES\*\/'[^']*'\/\*END\*\//, `/*FILES*/'${sizes.map((a) => a[1]).sort().join(' ')}'/*END*/`)); }
sizes.sort((a, b) => a[0] - b[0]); console.log('files', sizes.length, 'platforms', all.length, 'with doubles', dup, 'brotli KB sum', (sizes.reduce((s, a) => s + a[0], 0) / 1024).toFixed(1), 'median', sizes[sizes.length >> 1][0], 'largest', sizes.slice(-3).map((a) => a.join(' ')).join(' | '));
