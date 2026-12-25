// free-camera screenshots of the running game.
// usage: node views.js <name> <place|lat,lon> [--q high] [--mobile] [--plateau 1] [--extra query] [--eval js] --view "lat,lon,ex,ey,ez[,ty]" [--view …]
//   view: the camera looks at the ground point (lat, lon) raised by ty; the eye is ex m east, ey m up, ez m south of it
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('/tmp/claude-0/s/543019230490/scratchpad/tg/tools/places.js');
const a = process.argv.slice(2), name = a[0], place = a[1];
const opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
const flag = (k) => a.includes('--' + k);
const views = []; a.forEach((v, i) => { if (v === '--view') views.push(a[i + 1].split(',').map(Number)); if (v === '--wview') { const w = a[i + 1].split(',').map(Number); w.world = true; views.push(Object.assign([0, 0, w[2], w[3], w[4], w[5] || 0], { wx: w[0], wz: w[1] })); } });
(async () => {
  const [lat, lon] = P[place] || place.split(',').map(Number);
  const H = await G.start({ mobile: flag('mobile'), viewport: flag('mobile') ? undefined : { width: 1100, height: 700 } });
  let code = 0;
  try {
    await H.boot(`autostart=1&nosave=1&q=${opt('q', 'high')}&plateau=${opt('plateau', '1')}&lat=${lat}&lon=${lon}` + (opt('extra', '') ? '&' + opt('extra', '') : ''), 300000);
    const s = await H.settle(300000, 5);
    await H.page.waitForTimeout(1500);
    const ev = opt('eval', null);
    if (ev) { try { console.log('[eval]', JSON.stringify(await H.page.evaluate(ev))); } catch (e) { console.log('[eval error]', e.message); } }
    const st = await H.stat();
    console.log(name, 'settle', s, 'calls', st.calls, 'tris', st.tris, 'heap', st.heapMB, JSON.stringify(await H.page.evaluate(() => window.__tw.plateau.seating())));
    for (let k = 0; k < Math.max(1, views.length); k++) {
      const v = views[k];
      if (v) {
        if (v.wx != null) { v[6] = v.wx; v[7] = v.wz; }
        const info = await H.page.evaluate(async (v) => {
          const G = window.__tw, geo = await import('./js/geo.js?' + (globalThis.VQ || 'v=4')), p = v[6] != null ? { x: v[6], z: v[7] } : geo.lonLatToWorld(v[1], v[0]);
          const y = G.world.terrainY(p.x, p.z) + (v[5] || 0);
          G.followCam.update = () => {};
          G.camera.position.set(p.x + v[2], y - (v[5] || 0) + v[3], p.z + v[4]); G.camera.up.set(0, 1, 0); G.camera.lookAt(p.x, y, p.z);
          const pl = G.player; if (pl.setOpacity) pl.setOpacity(1);
          return { x: +p.x.toFixed(1), z: +p.z.toFixed(1), y: +y.toFixed(2), q: G.world.surfaceQuality(p.x, p.z) };
        }, v);
        console.log('  view', k, JSON.stringify(info));
      }
      await H.page.waitForTimeout(1200);
      const f = '/tmp/claude-0/s/543019230490/scratchpad/tb/shots/' + name + (views.length > 1 ? '_' + k : '') + '.png';
      await H.shot(f); console.log('  saved', f);
    }
    const er = H.errs(); console.log(name, 'errors', er.length, er.slice(0, 4).join('\n   ')); if (er.length) code = 1;
  } catch (e) { console.log(name, 'FAILED', e.message, '\n', H.errs().slice(0, 5).join('\n')); code = 2; }
  await H.close(); process.exit(code);
})();
