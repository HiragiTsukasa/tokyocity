// restoring a stored position in difficult places. usage: node t_restore.js [--mobile]
const { G, args } = require('./lib.js'); const o = args(process.argv);
const CASES = [
  ['middle of 隅田川, south of 吾妻橋', 2905, -3140, 0], ['middle of 隅田川, north of 吾妻橋', 2915, -3260, 0], ['Tokyo Bay off お台場', 1200, 7600, 0],
];
const REST = [
  ['below 聖橋, on 外堀通り', -149, -2093.5, 1], ['the same place without the mark: on the bridge', -149, -2093.5, 0], ['on 聖橋', -144, -2060, 0], ['in the moat 千鳥ヶ淵', -1604, -907, 0], ['on the tracks at 御茶ノ水', -300, -2085, 0], ['between the tracks at 御茶ノ水, 9 m on', -291, -2083, 0], ['on 聖橋 above the tracks', -141, -2036, 0],
  ['on the slope beside 奥多摩駅', -60760, -14150, 0], ['in the river 隅田川', 2960, -3200, 0], ['on 吾妻橋', 2905, -3190, 0],
];
(async () => {
  const geo = await import((process.env.ROOT || '/home/user/tokyocity') + '/js/geo.js');
  for (const [name, x, z, low] of CASES) {
    const ll = geo.worldToLonLat(x, z), H = await G.start({ mobile: o.flag('mobile') });
    try {
      await H.page.addInitScript(([lat, lon, low]) => { try { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('tokyo-walk-v1', JSON.stringify({ v: 1, stations: [], landmarks: [], pos: { lon, lat, heading: 1.2, label: 'x', low: low ? 1 : undefined }, quality: 'mid', plateau: false })); } } catch (e) {} }, [ll.lat, ll.lon, low]);
      await H.boot('autostart=1', 240000); await H.settle(180000, 4);
      const r = await H.page.evaluate(([x, z]) => { const G = window.__tw, W = G.world, p = G.player, y = p.groundY, g = W.groundY(p.pos.x, p.pos.z, y + 0.2), nrm = {}; W.surfaceNormal(p.pos.x, p.pos.z, nrm); let ways = 0; for (let k = 0; k < 16; k++) { let ok = true; for (let d = 1; d <= 3 && ok; d++) ok = !W.isBlocked(p.pos.x + Math.sin(k * Math.PI / 8) * d, p.pos.z + Math.cos(k * Math.PI / 8) * d, 0.3, true, y); if (ok) ways++; } G.save.flush();
        return { moved: +Math.hypot(p.pos.x - x, p.pos.z - z).toFixed(1), y: +y.toFixed(2), foot: +(y - g).toFixed(3), ground: +W.terrainY(p.pos.x, p.pos.z).toFixed(2), wet: W._wetAt(p.pos.x, p.pos.z), blocked: W.isBlocked(p.pos.x, p.pos.z, 0.3, true, y), slope: +nrm.slope.toFixed(2), ways, saved: JSON.parse(localStorage.getItem('tokyo-walk-v1')).pos.low || 0 }; }, [x, z]);
      console.log(name.padEnd(46), JSON.stringify(r), 'errors', H.errs().length);
    } catch (e) { console.log(name, 'FAILED', e.message, H.errs().slice(0, 3).join('\n')); }
    await H.close();
  }
})();
