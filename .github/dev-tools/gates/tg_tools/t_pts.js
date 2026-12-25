// surface height and raw elevation at named points (bottom / top of the slopes in the picture list). usage: node t_pts.js
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
const PTS = [
  ['宮益坂下 (渋谷駅東口)', 35.65930, 139.70230], ['宮益坂上', 35.66075, 139.70640],
  ['九段下交差点', 35.69545, 139.75130], ['九段坂上 (靖国神社前)', 35.69440, 139.74470],
  ['神楽坂下', 35.70085, 139.74110], ['神楽坂上', 35.70265, 139.73600],
  ['聖橋 北詰', 35.70075, 139.76555], ['神田川 (聖橋の下)', 35.69985, 139.76545],
  ['目白台 (目白通り)', 35.71480, 139.72280], ['江戸川橋', 35.70950, 139.73330],
  ['多摩センター駅 南口', 35.62460, 139.42370], ['世田谷区役所', 35.64650, 139.65320],
];
(async () => {
  for (const [name, lat, lon] of PTS) {
    const H = await G.start({ mobile: true });
    try {
      await H.boot(`autostart=1&nosave=1&q=low&plateau=0&lat=${lat}&lon=${lon}`, 240000); await H.settle(120000, 3);
      const r = await H.page.evaluate(([lat, lon]) => { const G = window.__tw, w = G.world; return import('./js/geo.js?' + (globalThis.VQ || 'v=4')).then((geo) => { const p = geo.lonLatToWorld(lon, lat); return { surface: +w.terrainY(p.x, p.z).toFixed(2), data: +G.terrain.heightAt(p.x, p.z).toFixed(2), q: w.surfaceQuality(p.x, p.z), slope: +w.surfaceNormal(p.x, p.z, {}).slope.toFixed(3), void: G.terrain.isVoid(p.x, p.z), player: +G.player.groundY.toFixed(2) }; }); }, [lat, lon]);
      console.log(name.padEnd(16), lat, lon, JSON.stringify(r), 'errors', H.errs().length);
    } catch (e) { console.log(name, 'FAILED', e.message); }
    await H.close();
  }
})();
