// bedhole.mjs <names|lat,lon…> [--list]: places inside the openings along tracks that nothing covers (no bed, slope, platform or water)
import { makeWorld, WT } from './wn.mjs';
const args = process.argv.slice(2), list = args.includes('--list'), names = args.filter((a) => !a.startsWith('--'));
const PL = { x0: 0, yotsuya: [35.6862, 139.7305], ueno: [35.7138, 139.7773], shinagawa: [35.6285, 139.7387], meguro: [35.6338, 139.7155], hachioji: [35.6553, 139.3386], okutama: [35.8095, 139.0967], nerima: [35.7365, 139.6528], oji: [35.7526, 139.738], tama: [35.6246, 139.4243], ome: [35.7903, 139.2582], shinjuku: [35.6896, 139.7006], tokyo: [35.6812, 139.7671] };
const inR = (r, x, z) => { let c = false; for (let i = 0, n = r.length >> 1, j = n - 1; i < n; j = i++) { if ((r[i * 2 + 1] > z) !== (r[j * 2 + 1] > z) && x < (r[j * 2] - r[i * 2]) * (z - r[i * 2 + 1]) / (r[j * 2 + 1] - r[i * 2 + 1]) + r[i * 2]) c = !c; } return c; };
const bb = (p) => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (let i = 0; i < p.length; i += 2) { a = Math.min(a, p[i]); c = Math.max(c, p[i]); b = Math.min(b, p[i + 1]); d = Math.max(d, p[i + 1]); } return [a, b, c, d]; };
for (const nm of names) {
  const p = PL[nm] || WT.P[nm] || nm.split(',').map(Number), M = await makeWorld(), tl = await M.at(p[0], p[1], 1), K = 8;
  let tot = 0, bad = 0; const spots = [];
  for (let cy = 0; cy < K; cy++) for (let cx = 0; cx < K; cx++) {
    const c = M.cell(tl.tx * K + cx, tl.ty * K + cy);
    for (const _ of M.W._tracks(c, tl));
    const B = c.beds; if (!B || !B.cut) continue;
    const Q = B.quads.map((q) => [q.p, bb(q.p)]), G = new Map(), ST = 0.5, O = c.opening;
    const key = (i, j) => i * 100000 + j, gi = (x) => Math.floor(x / 4);
    for (const q of Q) for (let i = gi(q[1][0] - 0.1); i <= gi(q[1][2] + 0.1); i++) for (let j = gi(q[1][1] - 0.1); j <= gi(q[1][3] + 0.1); j++) { const k = key(i, j); if (!G.has(k)) G.set(k, []); G.get(k).push(q[0]); }
    const seen = new Set();
    for (const o of B.cut.quads) {
      const b = bb(o.p);
      for (let i = Math.ceil(b[0] / ST); i * ST <= b[2]; i++) for (let j = Math.ceil(b[1] / ST); j * ST <= b[3]; j++) {
        const x = i * ST + 0.013, z = j * ST + 0.017, k = key(i, j); if (seen.has(k) || !inR(o.p, x, z)) continue; seen.add(k);
        if (x < c.x0 || x > c.x1 || z < c.z0 || z > c.z1) continue;
        tot++;
        let ok = false;
        for (const [dx, dz] of [[0, 0], [0.04, 0], [-0.04, 0], [0, 0.04], [0, -0.04]]) if (!ok) for (const q of G.get(key(gi(x + dx), gi(z + dz))) || []) if (inR(q, x + dx, z + dz)) { ok = true; break; }
        if (!ok) for (const D of B.plates.values()) if (inR(D.ring, x, z)) { ok = true; break; }
        if (!ok && O) { for (const r of O.rings) if (inR(r, x, z)) { ok = true; break; } if (!ok) for (const q of O.quads) if (inR(q.p, x, z)) { ok = true; break; } }
        if (!ok) { bad++; const s = spots.find((s) => Math.hypot(s.x - x, s.z - z) < 5); if (s) s.n++; else spots.push({ x, z, n: 1, cx, cy, y: c.lat.heightAt(x, z) }); }
      }
    }
  }
  console.log(nm, 'points in openings', tot, 'covered by nothing', bad, (bad / tot * 100).toFixed(3) + ' %', 'places', spots.length);
  spots.sort((a, b) => b.n - a.n);
  if (list) for (const s of spots.slice(0, 24)) console.log('  ', s.n, 'at', s.x.toFixed(1), s.z.toFixed(1), 'y', s.y.toFixed(1), 'cell', s.cx, s.cy);
}
process.exit(0);
