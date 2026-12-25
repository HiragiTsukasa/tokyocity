import { make, geo } from './hy.mjs';
// name, lat, lon, truth (T.P. m), what
const T = [['神田川 御茶ノ水', 35.70005, 139.76370, -0.40], ['日本橋川 日本橋', 35.68405, 139.77440, -0.46], ['牛ヶ淵', 35.69440, 139.75010, 3.8], ['千鳥ヶ淵', 35.69080, 139.74730, 16.3], ['桜田濠', 35.67880, 139.74950, 4.0], ['日比谷濠', 35.67670, 139.75900, 1.8], ['不忍池', 35.71230, 139.77060, 4.28], ['奥多摩湖', 35.78500, 139.03500, 520.8], ['多摩湖', 35.76500, 139.44300, 97.4], ['隅田川 吾妻橋', 35.71070, 139.79750, 0.17], ['市ヶ谷濠', 35.69130, 139.73600, 11.2], ['弁慶濠', 35.67940, 139.73430, NaN], ['多摩川 二子玉川', 35.61110, 139.62500, NaN], ['お台場', 35.63050, 139.77400, 0], ['井の頭池', 35.69990, 139.57310, NaN], ['洗足池', 35.60090, 139.69080, NaN], ['小名木川 東', 35.68400, 139.83300, -1.83], ['神田川 高田馬場', 35.71300, 139.70600, NaN], ['神田川 飯田橋', 35.70200, 139.74700, NaN], ['道灌濠', 35.68640, 139.74690, 7.85]];
const { t, H, at } = await make();
for (const [name, lat, lon, y] of T) {
  const tl = await at(lat, lon), tw = H.of(tl), c = geo.lonLatToWorld(lon, lat), w = tl.data.water, B = w.body;
  // nearest body: smallest distance of the point to its outline, or inside
  const g = tl.data.dbg, bi = g.waterAt(c.x, c.z);
  let best = bi, d = 0;
  if (best < 0) { d = 1e9; g.bodies.forEach((b, i) => { if (b.cls === 3) return; for (let k = 0; k < b.o.length; k += 2) { const e = Math.hypot(b.o[k] - c.x, b.o[k + 1] - c.z); if (e < d) { d = e; best = i; } } }); }
  const x = d ? (() => { let e = 1e9, p = null; const o = g.bodies[best].o; for (let k = 0; k < o.length; k += 2) { const q = Math.hypot(o[k] - c.x, o[k + 1] - c.z); if (q < e) { e = q; p = [o[k], o[k + 1]]; } } return p; })() : [c.x, c.z];
  const lv = tw.level(best, x[0], x[1]);
  console.log(name.padEnd(12), 'class', B[best * 12], 'moat', B[best * 12 + 1], 'off', d.toFixed(0).padStart(3), 'level', lv.toFixed(2).padStart(7), 'truth', String(y).padStart(6), Math.abs(lv - y) > 0.5 ? '  <<<' : '');
}
console.log(H.stats);
