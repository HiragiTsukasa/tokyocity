// DEM cross-sections across elevated structures / embankments: dem1a z17 (nearest), dem1a z15 & dem5a z15 (bilinear)
const L = require('./lib.cjs');
const LINES = [
  // name, lat, lon (centre), bearing of the SECTION (deg clockwise from north), half length m, note
  ['JR 有楽町駅 高架 (山手線・京浜東北線・東海道線, 新幹線)', 35.67510, 139.76300, 120, 70, 'tracks run ~30° → section at 120°'],
  ['JR 神田駅 高架', 35.69170, 139.77090, 100, 60, ''],
  ['JR 山手線 高田馬場〜目白 盛土 (神田川の北)', 35.71560, 139.70420, 95, 60, ''],
  ['JR 中央線 高円寺 高架', 35.70530, 139.64970, 0, 50, 'tracks E-W → section N-S'],
  ['JR 総武線 両国〜錦糸町 高架', 35.69670, 139.80300, 0, 50, ''],
  ['JR 京浜東北線 王子 (飛鳥山下の盛土)', 35.75190, 139.73800, 70, 70, ''],
  ['首都高3号渋谷線 六本木通り 高架 (六本木一丁目付近)', 35.66230, 139.73350, 0, 50, 'road E-W'],
  ['首都高都心環状線 江戸橋JCT付近 (日本橋川上)', 35.68420, 139.77550, 0, 60, ''],
  ['JR 中央線 御茶ノ水駅 (神田川南岸の段)', 35.69990, 139.76450, 0, 70, 'N-S through platforms and river'],
  ['東急東横線 中目黒 高架 (目黒川を渡る)', 35.64430, 139.69900, 150, 50, ''],
  ['京王線 笹塚 高架', 35.67370, 139.66720, 0, 40, ''],
  ['レインボーブリッジ 芝浦側アプローチ (ループ)', 35.63900, 139.75700, 90, 80, ''],
];
(async () => {
  for (const [name, lat, lon, brg, half, note] of LINES) {
    const m = L.metresPerDeg(lat), b = brg * Math.PI / 180, dx = Math.sin(b), dy = Math.cos(b);
    const rows = { t: [], a17: [], a15: [], f15: [] };
    for (let t = -half; t <= half; t += 5) {
      const lo = lon + dx * t / m.mLon, la = lat + dy * t / m.mLat;
      rows.t.push(t); rows.a17.push(await L.sampleLayer('dem1a_png', 17, lo, la, true)); rows.a15.push(await L.sampleLayer('dem1a_png', 15, lo, la)); rows.f15.push(await L.sampleLayer('dem5a_png', 15, lo, la));
    }
    const all = []; for (let t = -half; t <= half; t += 1) all.push(await L.sampleLayer('dem1a_png', 17, lon + dx * t / m.mLon, lat + dy * t / m.mLat, true));
    const s = L.stats(all);
    console.log(`\n${name}  @${lat},${lon} bearing ${brg}° ${note}`);
    console.log('  t (m)   ' + rows.t.map(v => String(v).padStart(6)).join(''));
    console.log('  1a z17  ' + rows.a17.map(v => L.f2(v).padStart(6)).join(''));
    console.log('  1a z15  ' + rows.a15.map(v => L.f2(v).padStart(6)).join(''));
    console.log('  5a z15  ' + rows.f15.map(v => L.f2(v).padStart(6)).join(''));
    console.log(`  1a z17 along the section (1 m): min ${L.f2(s.min)} med ${L.f2(s.med)} max ${L.f2(s.max)} range ${(s.max - s.min).toFixed(2)} nodata ${all.filter(v => !Number.isFinite(v)).length}/${all.length}`);
  }
})();
