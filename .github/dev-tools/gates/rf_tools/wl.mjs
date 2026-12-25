// Water levels: the game's level against an independent reading of the laser model (5 m z15 mosaic of dem1a / dem5a): flood of
// connected no-data pixels within 200 m of the point, heights of the ground pixels that touch them (min, p5, p10, p25)
import { createRequire } from 'module';
import { makeWorld, geo } from '/tmp/claude-0/s/543019230490/scratchpad/tw/tools/wn.mjs';
const require = createRequire(import.meta.url), L = require('/tmp/claude-0/s/543019230490/scratchpad/terrain/tools/lib.cjs');
const T = [['神田川 御茶ノ水', 35.70005, 139.76370, -0.40], ['日本橋川 日本橋', 35.68405, 139.77480, -0.46], ['牛ヶ淵', 35.69440, 139.75010, 3.8], ['千鳥ヶ淵', 35.69080, 139.74730, 16.3], ['半蔵濠', 35.68680, 139.74440, 16.3], ['桜田濠', 35.67880, 139.74950, 4.0], ['凱旋濠', 35.67690, 139.75560, NaN], ['日比谷濠', 35.67720, 139.75900, 1.8], ['馬場先濠', 35.68020, 139.76080, NaN], ['和田倉濠', 35.68290, 139.76150, NaN], ['大手濠', 35.68820, 139.76000, NaN], ['清水濠', 35.69220, 139.75330, NaN], ['二重橋濠', 35.67860, 139.75400, NaN], ['蛤濠', 35.68180, 139.75680, NaN], ['桔梗濠', 35.68460, 139.75950, NaN], ['市ヶ谷濠', 35.69010, 139.73440, 11.2], ['新見附濠', 35.69380, 139.73860, NaN], ['牛込濠', 35.69800, 139.74180, NaN], ['弁慶濠', 35.67940, 139.73430, NaN], ['不忍池', 35.71230, 139.77060, 4.28], ['隅田川 吾妻橋', 35.71030, 139.79850, 0.17], ['隅田川 勝鬨', 35.66250, 139.77550, 0], ['目黒川 中目黒', 35.64430, 139.69860, NaN], ['目黒川 目黒新橋', 35.63440, 139.70920, NaN], ['渋谷川 稲荷橋南', 35.65560, 139.70400, NaN], ['神田川 江戸川公園', 35.71180, 139.72500, NaN], ['神田川 飯田橋', 35.70200, 139.74700, NaN], ['小名木川 西', 35.68300, 139.79800, NaN], ['小名木川 東', 35.68400, 139.83300, -1.83], ['横十間川', 35.69000, 139.82300, NaN], ['旧中川', 35.69600, 139.84700, NaN], ['荒川', 35.69000, 139.85500, NaN], ['お台場', 35.63150, 139.77300, 0], ['奥多摩湖', 35.78500, 139.03500, 520.8], ['多摩川 奥多摩駅', 35.80800, 139.09650, NaN], ['多摩湖', 35.76500, 139.44300, 97.4], ['井の頭池', 35.69990, 139.57310, NaN], ['洗足池', 35.60090, 139.69080, NaN], ['案内川 高尾山口', 35.63210, 139.27000, NaN]];
const N15 = 2 ** 15 * 256;
async function shore(lat, lon, layer, z, R) {
  const D = 2 ** z * 256, px = (lon + 180) / 360 * D - 0.5, r = lat * Math.PI / 180, py = (1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2 * D - 0.5, m = 40075016.686 * Math.cos(r) / D, W = Math.ceil(R / m), I = Math.round(px), J = Math.round(py), S = 2 * W + 1, h = new Float32Array(S * S);
  const g = async (i, j) => { const t = await L.demTile(layer, z, Math.floor(i / 256), Math.floor(j / 256)); return t ? t[(j & 255) * 256 + (i & 255)] : NaN; };
  for (let b = 0; b < S; b++) for (let a = 0; a < S; a++) h[b * S + a] = await g(I - W + a, J - W + b);
  // start: nearest void pixel within 25 m
  let s = -1, bd = 1e9; const near = Math.ceil(25 / m); for (let b = -near; b <= near; b++) for (let a = -near; a <= near; a++) { const o = (W + b) * S + W + a; if (h[o] !== h[o] && a * a + b * b < bd) { bd = a * a + b * b; s = o; } }
  if (s < 0) return null; const seen = new Uint8Array(S * S), q = [s], G = []; seen[s] = 1; let nv = 0;
  while (q.length) { const o = q.pop(); nv++; const a = o % S, b = (o / S) | 0; for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const c = a + u, d = b + v; if (c < 0 || d < 0 || c >= S || d >= S) continue; const k = d * S + c; if (seen[k]) continue; seen[k] = 1; if (h[k] !== h[k]) q.push(k); else G.push(h[k]); } }
  G.sort((x, y) => x - y); const p = (f) => G[Math.min(G.length - 1, Math.floor(f * G.length))]; return { n: G.length, voids: nv, min: G[0], p5: p(0.05), p10: p(0.1), p25: p(0.25), p50: p(0.5) };
}
const f = (v) => Number.isFinite(v) ? v.toFixed(2).padStart(7) : '     --';
for (const [name, lat, lon, truth] of T) {
  const M = await makeWorld(), W = M.W; let tl; try { tl = await M.at(lat, lon, 1); } catch (e) { console.log(name, e.message); continue; }
  const c = geo.lonLatToWorld(lon, lat), tw = W.hydro.of(tl), g = tl.data.dbg; let bi = g.waterAt(c.x, c.z), at = [c.x, c.z], off = 0;
  if (bi < 0) { let d = 1e9; g.bodies.forEach((b, i) => { if (b.cls === 3) return; for (let k = 0; k < b.o.length; k += 2) { const e = Math.hypot(b.o[k] - c.x, b.o[k + 1] - c.z); if (e < d) { d = e; bi = i; at = [b.o[k], b.o[k + 1]]; } } }); off = d; }
  let lv = NaN; try { lv = tw.level(bi, at[0], at[1]); } catch (e) { lv = NaN; }
  let s = await shore(lat, lon, 'dem1a_png', 17, 120), src = '1m'; if (!s || s.n < 20) { s = await shore(lat, lon, 'dem5a_png', 15, 200); src = '5m'; }
  console.log(name.padEnd(12, '　'), 'game', f(lv), 'cls', bi >= 0 ? g.bodies[bi].cls : '--', off ? 'off ' + off.toFixed(0) : '', '| table', f(truth), '| shore', src, s ? `n ${s.n} min ${f(s.min)} p5 ${f(s.p5)} p10 ${f(s.p10)} p25 ${f(s.p25)}` : 'no void near', s && Math.abs(lv - s.p5) > 0.6 ? '  <<<' : '');
}
process.exit(0);
