// final screenshots: phone viewport (iPhone 13, 390 × 664 CSS px at 2×), 画質 中, as a player sees the place on arrival
const fs = require('fs'), path = require('path');
const { start } = require('./g.js');
const { flows, HELPERS } = require('./flows.js');
const OUT = '/tmp/claude-0/s/543019230490/scratchpad/shots/final-a';
const only = (process.argv[2] || '').split(',').filter(Boolean);
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const places = [['01_tokyo-marunouchi', null, null], ['02_ginza-4chome', 35.67165, 139.76502], ['03_shibuya', 35.65950, 139.70055], ['04_setagaya', 35.6436, 139.6533]];
  const res = [];
  for (const [name, lat, lon] of places) for (const mode of ['saver', 'full']) {
    if (only.length && !only.includes(name.slice(0, 2)) ) continue;
    const H = await start({ mobile: true, dpr: 2, init: HELPERS }), pg = H.page, F = flows(H, true);
    await H.boot(`autostart=1&nosave=1&q=mid${lat ? `&lat=${lat}&lon=${lon}` : ''}${mode === 'full' ? '&lite=0' : ''}`, 300000);
    const s = await H.settle(300000, 8);
    await pg.waitForTimeout(2500);
    const f = path.join(OUT, `${name}_${mode === 'saver' ? 'data-saver-on' : 'data-saver-off'}.png`);
    await H.shot(f);
    const w = await F.where(), st = await H.stat();
    const pl = await pg.evaluate(() => ({ lite: window.__tw.plateau.lite, q: window.__tw.config.quality, dpr: window.devicePixelRatio, pr: window.__tw.renderer.getPixelRatio(), vw: innerWidth, vh: innerHeight }));
    res.push({ file: f, hud: w.hudWard + ' ' + w.hudTown, settled: s, calls: st.calls, tris: st.tris, pl, errors: H.log.errors.length, warns: H.log.warns.length });
    console.log(JSON.stringify(res[res.length - 1]));
    await H.close();
  }
  if (!only.length || only.includes('05')) {
    const H = await start({ mobile: true, dpr: 2, init: HELPERS }), pg = H.page, F = flows(H, true);
    await H.boot('autostart=1&nosave=1&q=mid', 300000); await H.settle(300000, 5);
    await F.openMapFromMenu(); await F.mapIdle(); await pg.waitForTimeout(1500);
    let f = path.join(OUT, '05_map-picker_open.png'); await H.shot(f); res.push({ file: f, state: await F.mapState() }); console.log(JSON.stringify(res[res.length - 1]));
    await F.mapTap(139.7528, 35.6895);        // a point in 北の丸公園
    await F.mapIdle(); await pg.waitForTimeout(1500);
    f = path.join(OUT, '05_map-picker_point-chosen.png'); await H.shot(f); res.push({ file: f, sheet: await F.sheet(), errors: H.log.errors.length, warns: H.log.warns.length }); console.log(JSON.stringify(res[res.length - 1]));
    await H.close();
  }
  fs.writeFileSync(path.join('/tmp/claude-0/s/543019230490/scratchpad/gate/out', 'final_shots.json'), JSON.stringify(res, null, 1));
})();
