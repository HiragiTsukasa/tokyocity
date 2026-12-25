// Pictures from given camera positions: node viewat.js <place> <out prefix> "x,z,height above ground,look x,look z,look height" … [--q high] [--plateau 0|1] [--w 900 --h 560] [--cols 3] [--hide (no HUD)]
const { args, boot } = require('./lib.js'); const fs = require('fs'), { execFileSync } = require('child_process');
const o = args(process.argv), DIR = '/tmp/claude-0/s/543019230490/scratchpad/td/shots/';
(async () => {
  const H = await boot(o.pos[0], o); const files = [];
  try {
    await H.page.evaluate(async () => { const P = window.__tw.props; while (P.queue.length || P._job) await new Promise((r) => setTimeout(r, 200)); });
    await H.page.addStyleTag({ content: '#hud, .hud, #minimap, #menu-btn, .attribution { }' });
    for (let i = 2; i < o.pos.length; i++) {
      const v = o.pos[i].split(',').map(Number);
      await H.page.evaluate(([x, z, h, lx, lz, lh]) => { const G = window.__tw, W = G.world; G.followCam.update = () => {}; G.camera.position.set(x, W.floorY(x, z) + h, z); G.camera.up.set(0, 1, 0); G.camera.lookAt(lx, W.floorY(lx, lz) + (lh || 0), lz); if (G.player.model) G.player.model.visible = false; }, v);
      await H.page.waitForTimeout(700);
      const f = DIR + `tmp_${o.pos[1]}_${i}.png`; await H.shot(f); files.push(f);
    }
    execFileSync('python3', [__dirname + '/sheet.py', DIR + o.pos[1] + '.jpg', o.opt('cols', '3'), '700', ...files]);
    for (const f of files) fs.unlinkSync(f);
    console.log(DIR + o.pos[1] + '.jpg', 'errors', H.errs().length, H.errs().slice(0, 2).join(' | '));
  } catch (e) { console.log('FAILED', e.stack); }
  await H.close();
})();
