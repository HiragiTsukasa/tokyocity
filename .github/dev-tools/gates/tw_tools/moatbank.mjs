// profiles of moat banks at known places: rise and steepness as the elevation data shows them
import { make, geo } from './hy.mjs';
const P = [['日比谷濠 晴海通り側', 35.6756, 139.7583], ['桜田濠 三宅坂', 35.6795, 139.7445], ['桜田濠 桜田門', 35.6777, 139.7519], ['半蔵濠', 35.6862, 139.7430], ['千鳥ヶ淵 戦没者墓苑', 35.6905, 139.7478], ['牛ヶ淵 武道館', 35.6942, 139.7513], ['清水濠', 35.6930, 139.7545], ['蛤濠 坂下門', 35.6815, 139.7578], ['二重橋濠 伏見櫓', 35.6797, 139.7542], ['大手濠', 35.6887, 139.7610], ['乾濠 北桔橋', 35.6906, 139.7533], ['平川濠', 35.6903, 139.7565], ['弁慶濠', 35.6795, 139.7365], ['市ヶ谷濠', 35.6905, 139.7335], ['牛込濠', 35.6995, 139.7435]];
const { t, H, at } = await make();
for (const [name, lat, lon] of P) {
  const tile = await at(lat, lon, 0), tw = H.of(tile), o = geo.lonLatToWorld ? geo.lonLatToWorld(lon, lat) : { x: (lon - 139.7671) * 90425, z: -(lat - 35.6812) * 110946 };
  const out = [];
  for (let r = 0; r < tw.nr; r++) {
    const R = tw.w.run, k0 = r * 8; if (!R[k0 + 1]) continue; const b = R[k0 + 2]; if (!tw.moat(b)) continue;
    const S = tw._shore(r);
    for (let k = 0; k < S.n; k += 3) {
      const x = S.p[k * 2], z = S.p[k * 2 + 1], D = Math.hypot(x - o.x, z - o.z); if (D > 130) continue;
      const a = Math.max(0, k - 1), c = Math.min(S.n - 1, k + 1), dx = S.p[c * 2] - S.p[a * 2], dz = S.p[c * 2 + 1] - S.p[a * 2 + 1], l = Math.hypot(dx, dz) || 1, W = tw.level(b, x, z);
      const h = []; for (let d = 0; d <= 26; d += 2) { const v = tw._raw(x + dz / l * d, z - dx / l * d); h.push(v === v ? (v - W).toFixed(1) : '--'); }
      out.push([D, `${(dz / l).toFixed(1)},${(-dx / l).toFixed(1)}`, h.join(' ')]);
    }
  }
  out.sort((a, b) => a[0] - b[0]);
  console.log('\n' + name, 'W', tw && out.length ? '' : 'no moat near');
  for (const q of out.slice(0, 200).filter((_, i, A) => i % Math.max(1, Math.floor(A.length / 9)) === 0)) console.log('   ', q[0].toFixed(0).padStart(4), q[1].padStart(9), ' ', q[2]);
}
