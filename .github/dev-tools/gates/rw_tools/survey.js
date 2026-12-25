// survey.js: railway fences standing across streets at street level while the track runs above, at many places (one page, no drawing)
const fs = require('fs'); const S = '/tmp/claude-0/s/543019230490/scratchpad', { start } = require(S + '/gate/tools/g.js');
const P = { 東京北: [35.6885, 139.7705], 神田: [35.6917, 139.7709], 秋葉原: [35.6984, 139.7731], 御徒町: [35.7075, 139.7747], 上野: [35.7138, 139.7773], 鶯谷: [35.7217, 139.7779], 有楽町: [35.6750, 139.7628], 新橋: [35.6663, 139.7583], 浜松町: [35.6554, 139.7571], 品川: [35.6285, 139.7387], 大崎: [35.6197, 139.7284], 五反田: [35.6262, 139.7236], 目黒: [35.6339, 139.7157], 恵比寿: [35.6467, 139.7101], 渋谷南: [35.6540, 139.7050], 原宿: [35.6702, 139.7027], 代々木: [35.6830, 139.7020], 新大久保: [35.7013, 139.7000], 高田馬場: [35.7127, 139.7038], 目白: [35.7212, 139.7066], 池袋: [35.7295, 139.7109], 大塚: [35.7314, 139.7287], 駒込: [35.7366, 139.7470], 王子: [35.7527, 139.7380], 赤羽: [35.7776, 139.7209], 両国: [35.6958, 139.7930], 錦糸町: [35.6967, 139.8144], 亀戸: [35.6973, 139.8263], 飯田橋: [35.7021, 139.7450], 水道橋: [35.7020, 139.7533], 千駄ヶ谷: [35.6813, 139.7112], 中野: [35.7058, 139.6658], 高円寺: [35.7053, 139.6496], 吉祥寺: [35.7031, 139.5798], 国分寺: [35.7002, 139.4805], 立川: [35.6980, 139.4137], 八王子: [35.6556, 139.3389], 蒲田: [35.5625, 139.7160], 大森: [35.5884, 139.7279], 大井町: [35.6060, 139.7349], 北千住: [35.7497, 139.8049], 中目黒: [35.6443, 139.6990], 自由が丘: [35.6072, 139.6691], 二子玉川: [35.6116, 139.6268], 練馬: [35.7378, 139.6546], 調布: [35.6522, 139.5440], 町田: [35.5421, 139.4455], 青砥: [35.7457, 139.8562] };
const only = process.argv[2] ? process.argv[2].split(',') : null;
(async () => {
  const H = await start({ mobile: false, viewport: { width: 640, height: 400 }, init: fs.readFileSync(__dirname + '/page.js', 'utf8') }), pg = H.page, all = {};
  try {
    await H.boot('autostart=1&nosave=1&q=mid&plateau=0&lite=1&lat=35.6885&lon=139.7705', 300000);
    await pg.evaluate(() => { const G = window.__tw, R = G.renderer; R.render = (s, c) => { s.updateMatrixWorld(); c.updateMatrixWorld(); }; });
    for (const [n, [lat, lon]] of Object.entries(P)) {
      if (only && !only.includes(n)) continue;
      const T0 = Date.now();
      await pg.evaluate(async ([lat, lon]) => { const G = window.__tw, g = await import('./js/geo.js?' + (globalThis.VQ || 'v=4')), p = g.lonLatToWorld(lon, lat); if (Math.hypot(p.x - G.player.pos.x, p.z - G.player.pos.z) > 60) await G.ui.travelToPoint({ x: p.x, z: p.z }); }, [lat, lon]);
      const st = await H.settle(90000, 3);
      const r = await pg.evaluate(() => { const L = window.__rw.fenceCross(), c = {}; const W = window.__tw.world; for (const e of L) { const k = e.track !== null && e.track - e.street > 2 ? 'under' : e.track !== null && e.track - e.street < -2 ? 'over' : 'level'; (c[k] || (c[k] = [])).push(e); } return { cells: W.cells.size, c, low: window.__rw.lowTracks() }; });
      all[n] = r; const u = r.c.under || [], str = u.filter((e) => e.cls !== 'path' && e.cls !== 'service');
      console.log(n, 'cells', r.cells, 'settled', st, Math.round((Date.now() - T0) / 1000) + 's', 'fences at street level under a track: streets', new Set(str.map((e) => e.name + e.cls + Math.round(e.x / 25) + ',' + Math.round(e.z / 25))).size, '(lines', str.length + ')', 'paths', u.length - str.length, '| level', (r.c.level || []).length, 'over', (r.c.over || []).length);
      for (const e of r.low.filter((e) => e.cls !== 'path' && e.cls !== 'service').slice(0, 6)) console.log('     LOW TRACK', e.x, e.z, e.cls, e.name, 'street', e.street, 'track', e.track, 'dy', e.dy);
      for (const e of str.slice(0, 8)) console.log('    ', e.x, e.z, e.cls, e.name, 'w', e.w, 'street', e.street, 'track', e.track);
    }
  } catch (e) { console.log('EXC', e.stack.slice(0, 500)); }
  fs.writeFileSync(S + '/rw/out/survey.json', JSON.stringify(all)); console.log('errors', H.errs().length); await H.close(); process.exit(0);
})();
