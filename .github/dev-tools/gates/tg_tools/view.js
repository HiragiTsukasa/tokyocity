// free-camera screenshots. usage: node view.js <name> <place|lat,lon> [--mobile] [--q mid] [--plateau 0] [--wire] [--below] --pose "ex,ey,ez,tx,ty,tz" [--pose …]
// pose: eye and target as offsets from the player (x east, y above the player's ground, z south)
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js');
const a = process.argv.slice(2), name = a[0], place = a[1];
const opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
const flag = (k) => a.includes('--' + k);
const poses = []; a.forEach((v, i) => { if (v === '--pose') poses.push(a[i + 1].split(',').map(Number)); });
(async () => {
  const [lat, lon] = P[place] || place.split(',').map(Number);
  const H = await G.start({ mobile: flag('mobile'), viewport: flag('mobile') ? undefined : { width: 1100, height: 700 } });
  let code = 0;
  try {
    await H.boot(`autostart=1&nosave=1&q=${opt('q', 'mid')}&plateau=${opt('plateau', '0')}&lat=${lat}&lon=${lon}`, 240000);
    await H.settle(240000, 4);
    if (flag('wire')) await H.page.evaluate(() => { for (const c of window.__tw.world.cells.values()) for (const m of c.meshes) if (m.name === 'ground') { m.material = m.material.clone(); m.material.wireframe = true; } });
    if (flag('below')) await H.page.evaluate(() => { const G = window.__tw; G.scene.background = new THREE.Color(0xff00ff); G.scene.fog = null; if (G.sky && G.sky.dome) G.sky.dome.visible = false; G.scene.traverse((o) => { if (o.material && o.isMesh) { const ms = Array.isArray(o.material) ? o.material : [o.material]; for (const m of ms) { m.side = 0; m.fog = false; m.needsUpdate = true; } } }); }).catch((e) => console.log('below setup', e.message));
    const st0 = await H.page.evaluate(() => { const G = window.__tw; return { y: G.player.groundY, x: G.player.pos.x, z: G.player.pos.z }; });
    console.log(name, 'player', JSON.stringify(st0));
    for (let k = 0; k < Math.max(1, poses.length); k++) {
      const p = poses[k];
      if (p) await H.page.evaluate((p) => { const G = window.__tw, pl = G.player; G.followCam.update = () => {}; G.camera.position.set(pl.pos.x + p[0], pl.groundY + p[1], pl.pos.z + p[2]); G.camera.up.set(0, 1, 0); G.camera.lookAt(pl.pos.x + p[3], pl.groundY + p[4], pl.pos.z + p[5]); if (pl.setOpacity) pl.setOpacity(1); }, p);
      await H.page.waitForTimeout(900);
      const f = '/tmp/claude-0/s/543019230490/scratchpad/tg/out/' + name + (poses.length > 1 ? '_' + k : '') + '.png';
      await H.shot(f); console.log('saved', f);
    }
    const er = H.errs(); console.log(name, 'errors', er.length, er.slice(0, 4).join('\n   ')); if (er.length) code = 1;
  } catch (e) { console.log(name, 'FAILED', e.message, '\n', H.errs().slice(0, 5).join('\n')); code = 2; }
  await H.close(); process.exit(code);
})();
