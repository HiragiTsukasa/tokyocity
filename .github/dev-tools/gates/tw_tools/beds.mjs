// node beds.mjs <names|lat,lon…> [--list]: runs World._tracks on every cell with tracks of the tiles, checks and counts
import { makeWorld, WT } from './wn.mjs';
import { bedAt, outsideBeds } from '/home/user/tokyocity/js/beds.js?v=4';
import { cutMask } from '/home/user/tokyocity/js/opening.js?v=4';
const args = process.argv.slice(2), list = args.includes('--list'), names = args.filter((a) => !a.startsWith('--'));
const PL = { yotsuya: [35.6862, 139.7305], ueno: [35.7138, 139.7773], shinagawa: [35.6285, 139.7387], meguro: [35.6338, 139.7155], hachioji: [35.6553, 139.3386], okutama: [35.8095, 139.0967], nerima: [35.7365, 139.6528], shinjuku: [35.6892, 139.7004], shibuya: [35.6585, 139.7013], tokyo: [35.6812, 139.7671], oji: [35.7528, 139.7381], tama: [35.6251, 139.4243], ome: [35.7903, 139.2582] };
for (const nm of names) {
  const p = PL[nm] || WT.P[nm] || nm.split(',').map(Number);
  const M = await makeWorld();
  const [lat, lon] = p;
  const tl = await M.at(lat, lon, 1);
  const K = 8, r = { cells: 0, open: 0, quads: 0, bed: 0, walls: 0, edges: 0, plates: 0, ms: 0, worst: 0, step: 0, nan: 0, loose: 0, maskMs: 0, maskWorst: 0, tracks: 0, air: 0, err: 0, bad: [], area: 0, wallArea: 0, high: 0, fences: 0, fpts: 0 };
  const B0 = new Map();
  for (let cy = 0; cy < K; cy++) for (let cx = 0; cx < K; cx++) {
    const gx = tl.tx * K + cx, gy = tl.ty * K + cy, c = M.cell(gx, gy);
    let t0 = performance.now(), st = 0, tot = 0;
    try {
      const g = M.W._tracks(c, tl);
      for (;;) { const a = performance.now(), q = g.next(), d = performance.now() - a; tot += d; st = Math.max(st, d); if (q.done) break; }
    } catch (e) { r.err++; if (r.err < 4) console.log('ERR', gx, gy, e.stack.split('\n').slice(0, 4).join(' | ')); continue; }
    if (!c.tracks) continue;
    r.cells++; r.ms += tot; r.worst = Math.max(r.worst, tot); r.step = Math.max(r.step, st);
    r.tracks += c.tracks.length; r.air += c.tracks.filter((q) => q.air).length;
    r.fences += c.fences.length; for (const f of c.fences) r.fpts += f.pts.length / 2;
    const B = c.beds;
    if (!B.cut) continue;
    r.open++;
    for (const q of B.quads) { r.quads += q.own ? 1 : 0; if (q.k === 0) r.bed++; for (let i = 0; i < 4; i++) if (!(q.y[i] === q.y[i]) || !(q.p[i * 2] === q.p[i * 2]) || !(q.p[i * 2 + 1] === q.p[i * 2 + 1])) r.nan++; }
    for (const w of B.walls) { r.walls++; for (const v of [...w.a, ...w.b]) if (v !== v) r.nan++; const L = Math.hypot(w.a[0] - w.b[0], w.a[1] - w.b[1]), h = Math.max(w.a[3] - w.a[2], w.b[3] - w.b[2]); r.wallArea += L * (w.a[3] - w.a[2] + w.b[3] - w.b[2]) / 2; if (h > r.high) { r.high = h; r.hi = [w.a.map((v) => +v.toFixed(1)), c.cx, c.cy]; } if (h > 12) r.bad.push([c.cx, c.cy, ...w.a.map((v) => +v.toFixed(1))]); }
    for (const [i, D] of B.plates) r.plates++;
    r.edges += B.cut.edges.length;
    const O = c.opening, o = !O ? B.cut : { rings: O.rings.concat(B.cut.rings), quads: O.quads.concat(B.cut.quads), edges: outsideBeds(B, O.edges).concat(B.cut.edges) };
    const a = performance.now(), m = cutMask(o, c), d = performance.now() - a; r.maskMs += d; r.maskWorst = Math.max(r.maskWorst, d); r.loose += m.loose; if (m.loose && list) console.log('loose', c.cx, c.cy, m.loose);
  }
  console.log(nm, JSON.stringify(r, (k, v) => typeof v === 'number' ? +v.toFixed(1) : k === 'bad' ? v.slice(0, 5) : v));
}
