// tall60.json (ext2.js) -> data/skyline.bin: 'TWSK', u32 count, then per body i32 x, i32 z (dm), u16 top, u16 foot (m above ground), u8 n, u8 0, n × (i16 dx, i16 dz) dm of the foot, and the same of the top when the last byte is 1
const fs = require('fs'); let L = JSON.parse(fs.readFileSync(__dirname + '/tall60.json')).map(([h, lo, ...p]) => ({ h, lo, p, t: null }));
const c = (o) => { let x = 0, z = 0; for (let i = 0; i < o.p.length; i += 2) { x += o.p[i]; z += o.p[i + 1]; } return [x / o.p.length * 2, z / o.p.length * 2]; };
const ST = [3948.5, -3200.5], TT = [-1960, 2508.5];      // Skytree, Tokyo Tower
const near = (o, q, r) => { const [x, z] = c(o); return Math.hypot(x - q[0], z - q[1]) < r; };
L = L.filter((o) => !(o.h > 440 && !near(o, ST, 60)) && !near(o, ST, 45) && !(near(o, process.env.TT ? process.env.TT.split(',').map(Number) : TT, 60)));
const ring = (q, r, n, a0) => Array.from({ length: n }, (_, i) => [q[0] + r * Math.cos(a0 - i / n * 2 * Math.PI), q[1] + r * Math.sin(a0 - i / n * 2 * Math.PI)]).flat();
const T = (q, lo, h, r0, r1, n, a) => L.push({ h, lo, p: ring(q, r0, n, a), t: ring(q, r1, n, a) });
// the two towers: heights and widths as their owners give them, straight between them
T(ST, 0, 300, 37, 15, 6, 0.5); T(ST, 300, 340, 15, 13, 8, 0); T(ST, 322, 345, 14, 25, 12, 0); T(ST, 345, 355, 25, 23, 12, 0); T(ST, 355, 445, 12.5, 11, 8, 0); T(ST, 438, 446, 11, 18, 10, 0); T(ST, 446, 456, 18, 15, 10, 0); T(ST, 456, 497, 9.5, 8, 8, 0); T(ST, 497, 634, 3.6, 1.6, 6, 0);
const tt = process.env.TT ? process.env.TT.split(',').map(Number) : TT, a = -0.18;
T(tt, 0, 66, 56, 28.6, 4, a); T(tt, 66, 97, 28.6, 20, 4, a); T(tt, 97, 146, 20, 15.5, 4, a); T(tt, 142, 156, 18, 18, 8, a); T(tt, 156, 217, 14, 9.6, 4, a); T(tt, 217, 243, 9.6, 6, 4, a); T(tt, 243, 252, 7.5, 7.5, 6, 0); T(tt, 252, 311, 2, 1.7, 4, a); T(tt, 311, 333, 0.8, 0.4, 4, a);
const sa = (p) => { let s = 0; for (let i = 0, n = p.length; i < n; i += 2) s += p[i] * p[(i + 3) % n] - p[(i + 2) % n] * p[i + 1]; return s; };
const B = [Buffer.from('TWSK'), Buffer.alloc(4)]; B[1].writeUInt32LE(L.length); let pts = 0;
for (const o of L) { let p = o.p, t = o.t; if (sa(p) < 0) { const rev = (q) => { const r = []; for (let i = q.length - 2; i >= 0; i -= 2) r.push(q[i], q[i + 1]); return r; }; p = rev(p); if (t) t = rev(t); } const [x, z] = c(o), X = Math.round(x * 10), Z = Math.round(z * 10), n = p.length / 2; pts += n; const b = Buffer.alloc(14 + n * 4 * (t ? 2 : 1)); b.writeInt32LE(X, 0); b.writeInt32LE(Z, 4); b.writeUInt16LE(o.h, 8); b.writeUInt16LE(o.lo, 10); b[12] = n; b[13] = t ? 1 : 0; let k = 14; for (const q of t ? [p, t] : [p]) for (let i = 0; i < n; i++) { b.writeInt16LE(Math.round(q[i * 2] * 10 - X), k); b.writeInt16LE(Math.round(q[i * 2 + 1] * 10 - Z), k + 2); k += 4; } B.push(b); }
const out = Buffer.concat(B); fs.writeFileSync('/home/user/tokyocity/data/skyline.bin', out); console.log(L.length, 'bodies', pts, 'points', out.length, 'bytes');
