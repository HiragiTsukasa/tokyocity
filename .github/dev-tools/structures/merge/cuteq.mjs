// old and new js/deckcut.js on random decks and triangles: same cuts, same linings, same bands; and the time
const S = '/tmp/claude-0/s/543019230490/scratchpad/sm/'; import fs from 'fs';
fs.mkdirSync(S + 'eq/js', { recursive: true }); for (const f of fs.readdirSync('/home/user/tokyocity/js')) fs.copyFileSync('/home/user/tokyocity/js/' + f, S + 'eq/js/' + f); fs.copyFileSync(S + 'deckcut_old.js', S + 'eq/js/deckcut_old.js'); fs.writeFileSync(S + 'eq/js/package.json', '{"type":"module"}');
const N = await import(S + 'eq/js/deckcut.js'), O = await import(S + 'eq/js/deckcut_old.js');
let seed = 7; const R = (a, b) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return a + (b - a) * seed / 0x7fffffff; };
const mix = (p, q, f) => ({ x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f, z: p.z + (q.z - p.z) * f, a: p.a + (q.a - p.a) * f, b: p.b + (q.b - p.b) * f });
let tris = 0, cut = 0, bad = 0, tN = 0, tO = 0, lin = 0, bands = 0, missed = 0;
for (let k = 0; k < 400; k++) {
  const decks = [], hgt = R(4, 30), box = [1000, 2000, 1000 + R(10, 90), 2000 + R(10, 90)];
  for (let d = 0, n = 1 + R(0, 4) | 0; d < n; d++) { const m = 2 + (R(0, 6) | 0), pts = [], ey = []; let x = R(960, 1100), z = R(1960, 2100), a = R(0, 6.28), y = R(2, 16); for (let i = 0; i < m; i++) { pts.push(x, z); ey.push(y); const l = R(3, 40); x += Math.cos(a) * l; z += Math.sin(a) * l; a += R(-.3, .3); y += l * R(-.05, .05); } const w = R(1, 9); const xs = pts.filter((_, i) => !(i & 1)), zs = pts.filter((_, i) => i & 1); decks.push({ pts, ey, l: w, r: R(1, 9), th: R(.5, 2.4), rail: R(0, 1) < .5, motor: R(0, 1) < .3, path: R(0, 1) < .1, x0: Math.min(...xs) - 12, x1: Math.max(...xs) + 12, z0: Math.min(...zs) - 12, z1: Math.max(...zs) + 12 }); }
  const at = (x, z) => (x < box[0] || x > box[2] || z < box[1] || z > box[3] ? -Infinity : hgt - ((x * 7 + z * 3) % 5)), A = [[{ decks }], box, 0, hgt, 1000, 2000, at];
  const bn = N.bandsOf(...A), bo = O.bandsOf(...A); bands += bn.length; if (JSON.stringify(bn.map(({ box, ...q }) => q)) !== JSON.stringify(bo)) bad++; if (!bo.length) continue;
  const T = []; for (let i = 0; i < 300; i++) { const big = R(0, 1) < .3 ? 60 : 6, c = [R(-10, 100), R(-2, 32), R(-10, 100)], wall = R(0, 1) < .5; const v = [0, 1, 2].map((j) => ({ x: c[0] + R(-big, big), y: R(0, 1) < .2 ? c[1] : c[1] + (wall ? R(-6, 6) : R(-.2, .2)), z: c[2] + R(-big, big), a: j === 0 ? 1 : 0, b: j === 1 ? 1 : 0 })); T.push(v); }
  const run = (M, bs, isN) => { const out = []; for (const v of T) { if (isN && !M.near(bs, Math.min(v[0].x, v[1].x, v[2].x), Math.min(v[0].y, v[1].y, v[2].y), Math.min(v[0].z, v[1].z, v[2].z), Math.max(v[0].x, v[1].x, v[2].x), Math.max(v[0].y, v[1].y, v[2].y), Math.max(v[0].z, v[1].z, v[2].z))) { out.push(null); missed++; continue; } const o = []; out.push(M.cutBands(bs, v, o, mix) ? o : null); } return out; };
  let t = performance.now(); const o1 = run(O, bo); tO += performance.now() - t; t = performance.now(); const n1 = run(N, bn, true); tN += performance.now() - t;
  for (let i = 0; i < T.length; i++) { tris++; if (o1[i]) cut++; if (JSON.stringify(o1[i]) !== JSON.stringify(n1[i])) bad++; }
  const L = (M, bs) => { const q = []; M.liningOf(bs, (x, z) => at(x + 1000, z + 2000), (...w) => q.push(w), (...w) => q.push(w)); lin += q.length; return JSON.stringify(q); }; if (L(O, bo) !== L(N, bn)) bad++;
}
console.log({ tris, cut, missed, bands, lin: lin / 2, bad, msOld: +tO.toFixed(1), msNew: +tN.toFixed(1) });
