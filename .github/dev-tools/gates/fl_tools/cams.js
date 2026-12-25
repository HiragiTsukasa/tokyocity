// pictures from free cameras. usage: ROOT=<checkout> node cams.js <name> <lat,lon> '<json: [[tag, ex,ey,ez, tx,ty,tz], …]>' [q] [plateau 0|1] [w,h]
const { start } = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
const SH = '/tmp/claude-0/s/543019230490/scratchpad/fl/shots/', [nm, at, js, q = 'mid', pl = '0', wh = '1000,620'] = process.argv.slice(2);
(async () => {
  const [lat, lon] = at.split(','), [w, h] = wh.split(',').map(Number), H = await start({ mobile: false, viewport: { width: w, height: h } }), pg = H.page;
  try {
    await H.boot(`autostart=1&nosave=1&q=${q}&plateau=${pl}&lat=${lat}&lon=${lon}`, 240000); console.log('settled', await H.settle(200000, 4));
    if (process.env.WAIT) await pg.waitForTimeout(+process.env.WAIT);
    for (const [n, ex, ey, ez, tx, ty, tz] of JSON.parse(js)) {
      await pg.evaluate(([e, t]) => { const G = window.__tw; G.followCam.update = () => {}; G.camera.position.set(...e); G.camera.lookAt(...t); G.player.object3D.visible = false; const el = document.getElementById('hud'); if (el) el.style.display = 'none'; }, [[ex, ey, ez], [tx, ty, tz]]);
      await pg.waitForTimeout(1600); await H.shot(SH + `${nm}_${n}.png`);
    }
    if (process.env.EVAL) console.log('eval', JSON.stringify(await pg.evaluate(process.env.EVAL)));
  } catch (e) { console.log('EXC', e.message.slice(0, 300)); }
  console.log('errors', JSON.stringify(H.errs().slice(0, 5))); await H.close();
})();
