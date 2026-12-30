// Are the real models of two checkouts the same, building by building, whatever the order of their triangles? No browser (../roofs/rig.mjs).
//   ROOT=<checkout> [LITE=1 AGAIN=1] node models.mjs <lat,lon | tokyo …> … > <file>      then compare the files of two checkouts (diff): a line per tile and mesh with checksums:
//   raw: every building's triangles as a set (corners, normals, picture places, lift, colour), seq: the same in the order they stand in, building by building (the order that openings are worked out in)
//   end: what is drawn once all is opened (index order aside), lin: the linings
// It also checks that the triangles of a building stand where t.offs says (bad: triangles that do not).
import crypto from 'crypto'; import { bench } from '../roofs/rig.mjs';
const PL = { tokyo: [35.6812, 139.7671], shinjuku: [35.6905, 139.6985], shibuya: [35.6580, 139.7016], ebisu: [35.6467, 139.7101], ueno: [35.7138, 139.7773], yurakucho: [35.6748, 139.7627] };
const H = (L) => { const h = crypto.createHash('sha1'); for (const s of L) h.update(s + '\n'); return h.digest('hex').slice(0, 10); };
for (const nm of process.argv.slice(2)) {
  const [lat, lon] = PL[nm] || nm.split(',').map(Number), B = await bench({ lat, lon, R: 200, pr: +(process.env.PR || 160), q: process.env.Q || 'mid', lite: process.env.LITE === '1' }), pl = B.pl;
  if (process.env.AGAIN) {      // (every tile comes again: with photos, with openings made in the old one)
    pl.setLite(process.env.LITE !== '1'); let quiet = 0;
    for (let i = 0; i < 40000 && quiet < 60; i++) { pl.update(B.X, B.Z); await new Promise((r) => setTimeout(r, 1)); quiet = pl.jobs.size || pl._queue.length || pl._wallDirty.size || pl._cellDirty.size || pl._seatDirty.size || pl._fading.length ? 0 : quiet + 1; }
  }
  for (const t of [...pl.tiles.values()].filter((t) => t.group).sort((a, b) => (a.key < b.key ? -1 : 1))) {
    const nb = t.bld.length / 12;
    for (let k = 0; k < t.meshes.length; k++) {
      const g = t.meshes[k].geometry, A = g.attributes, names = Object.keys(A).sort(), X = t.tix && t.tix[k], bid = t.bids[k];
      const at = (v) => names.map((n) => { const a = A[n], m = a.itemSize, o = []; for (let c = 0; c < m; c++) o.push(a.array instanceof Float32Array ? Math.round(a.array[v * m + c] * 512) : a.array[v * m + c]); return o.join(); }).join('|');
      const per = (I, n) => { const L = Array.from({ length: nb }, () => []); for (let f = 0; f < n; f += 3) { const a = I ? I[f] : f, b = bid[a]; if (b < nb) L[b].push(at(a) + '/' + at(I ? I[f + 1] : f + 1) + '/' + at(I ? I[f + 2] : f + 2)); } return L; };
      const I = g.index && g.index.array, now = per(I, I ? I.length : bid.length), first = X ? per(X.I, X.I ? X.I.length : X.bid.length) : now;
      let bad = 0; if (t.offs) { const off = t.offs[k], J = X ? X.I : I, E = X ? X.bid : bid; let all = 0; for (let b = 0; b < nb; b++) for (let u = off[b]; u < off[b + 1]; u++) { all++; if (E[J ? J[u * 3] : u * 3] !== b) bad++; } if (all !== first.reduce((s, l) => s + l.length, 0)) bad += 1e6; }
      console.log(nm, t.key, k, 'tris', now.reduce((s, l) => s + l.length, 0), 'raw', H(first.map((l) => l.slice().sort().join())), 'seq', H(first.map((l) => l.join())), 'end', H(now.map((l) => l.slice().sort().join())), 'bad', bad);
    }
    if (t.liner) { const P = t.liner.geometry.attributes.position.array, L = []; for (let o = 0; o < P.length; o += 9) L.push(Array.from(P.slice(o, o + 9), (v) => Math.round(v * 512)).join()); console.log(nm, t.key, 'lin', L.length, H(L.sort())); }
  }
  console.log(nm, 'tiles', pl.tiles.size, 'rebuilt', pl.stats.rebuilt, 'opened', [...pl.tiles.values()].reduce((s, t) => s + (t.cut ? t.cut.size : 0), 0));
}
process.exit(0);
