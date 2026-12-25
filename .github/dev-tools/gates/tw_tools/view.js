// free-camera screenshots with absolute heights, so that pictures before and after a change are taken from the same spot.
// usage: node view.js <name> <place|lat,lon> [--q mid] [--mobile] [--plateau 0] [--root dir] [--eval js] --cam "lat,lon,y,lat2,lon2,y2" [--cam …] [--play] 
//   cam: eye (lat, lon, metres above sea level) and target;  "g" before a height = above the drawn ground there (g1.7)
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js');
const a = process.argv.slice(2), name = a[0], place = a[1];
const opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
const flag = (k) => a.includes('--' + k);
const cams = []; a.forEach((v, i) => { if (v === '--cam') cams.push(a[i + 1].split(',')); if (v === '--wcam') cams.push(['w', ...a[i + 1].split(',')]); });   // (--wcam "x,z,y,x2,z2,y2": world metres)
const OUT = '/tmp/claude-0/s/543019230490/scratchpad/tw/shots/';
(async () => {
  const [lat, lon] = P[place] || place.split(',').map(Number);
  const H = await G.start({ root: opt('root', undefined), mobile: flag('mobile'), viewport: flag('mobile') ? undefined : { width: 1100, height: 700 } });
  let code = 0;
  try {
    await H.boot(`autostart=1&nosave=1&q=${opt('q', 'mid')}&plateau=${opt('plateau', '1')}&lat=${lat}&lon=${lon}` + (opt('extra', '') ? '&' + opt('extra', '') : ''), 300000);
    const s = await H.settle(300000, 4);
    await H.page.waitForTimeout(1200);
    const ev = opt('eval', null);
    if (ev) { try { console.log('[eval]', JSON.stringify(await H.page.evaluate(ev))); } catch (e) { console.log('[eval error]', e.message); } }
    const st = await H.stat();
    console.log(name, 'settle', s, 'calls', st.calls, 'tris', st.tris, 'cells', st.cells, 'heap', st.heapMB, 'player', JSON.stringify(await H.page.evaluate(() => { const G = window.__tw, p = G.player; return [+p.pos.x.toFixed(1), +p.pos.z.toFixed(1), +p.groundY.toFixed(2)]; })));
    if (flag('play')) { const f = OUT + name + '_play.png'; await H.shot(f); console.log('  saved', f); }
    for (let k = 0; k < cams.length; k++) {
      const info = await H.page.evaluate(async (v) => {
        const G = window.__tw, geo = await import('./js/geo.js?' + (globalThis.VQ || 'v=4'));
        const pt = (i) => { const p = geo.lonLatToWorld(+v[i + 1], +v[i]), s = String(v[i + 2]), g = G.world.terrainY(p.x, p.z); return { x: p.x, z: p.z, g, y: s[0] === 'g' ? g + +s.slice(1) : +s }; };
        const wp = (i) => { const x = +v[i], z = +v[i + 1], s = String(v[i + 2]), g = G.world.terrainY(x, z); return { x, z, g, y: s[0] === 'g' ? g + +s.slice(1) : +s }; };
        const e = v[0] === 'w' ? wp(1) : pt(0), t = v[0] === 'w' ? wp(4) : pt(3);
        G.followCam.update = () => {};
        G.camera.position.set(e.x, e.y, e.z); G.camera.up.set(0, 1, 0); G.camera.lookAt(t.x, t.y, t.z);
        const pl = G.player; if (pl.setOpacity) pl.setOpacity(1);
        return { eye: [e.x, e.y, e.z].map((q) => +q.toFixed(1)), ground: +e.g.toFixed(2), tgt: [t.x, t.y, t.z].map((q) => +q.toFixed(1)), tg: +t.g.toFixed(2) };
      }, cams[k]);
      await H.page.waitForTimeout(1300);
      const st2 = await H.stat();
      const f = OUT + name + (cams.length > 1 ? '_' + k : '') + '.png';
      await H.shot(f); console.log('  cam', k, JSON.stringify(info), 'calls', st2.calls, 'tris', st2.tris, f);
    }
    const er = H.errs(); console.log(name, 'errors', er.length, er.slice(0, 4).join('\n   ')); if (er.length) code = 1;
  } catch (e) { console.log(name, 'FAILED', e.message, '\n', H.errs().slice(0, 5).join('\n')); code = 2; }
  await H.close(); process.exit(code);
})();
