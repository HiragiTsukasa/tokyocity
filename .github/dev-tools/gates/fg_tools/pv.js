// pv.js <tag> <view,view…> [--q high] [--plateau 1] [--mobile]: pictures of the places of the findings, one boot, ROOT=<checkout>
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; }, flag = (k) => a.includes('--' + k);
const V = {
  yamate: { player: [35.64236, 139.70107], toward: [35.64320, 139.70045] },
  yamate_ob: { cam: [35.64270, 139.70180, 12], look: [35.64270, 139.70085, 0] },
  tama: { player: [35.62939, 139.42345], toward: [35.63030, 139.42290] },
  tama2: { player: [35.63100, 139.42275], toward: [35.63000, 139.42310] },
  ushigome: { cam: [35.70020, 139.74320, 12], look: [35.69800, 139.74100, 0] },
  shinmitsuke: { cam: [35.69560, 139.73980, 14], look: [35.69420, 139.73900, 0] },
  pave_walk: { player: [-2483, -1721], toward: [-2440, -1780] },
  pave_side: { cam: [-2470, -1700, 9], look: [-2425, -1800, 1] },
  ueno: { player: [35.71125, 139.77405], toward: [35.71172, 139.77445] },
  ueno_x: { player: [35.71160, 139.77500], toward: [35.71185, 139.77440] },
  ueno_p: { player: [679, -3386], toward: [652, -3396] },
  ueno_ob: { cam: [35.71120, 139.77370, 16], look: [35.71180, 139.77440, 0] },
  osaka: { player: [-7017, 3232], toward: [-7022, 3150] },
  osaka_ob: { cam: [-7050, 3225, 12], look: [-7020, 3180, 0] },
  under: { player: [-6366, 3397], toward: [-6356.7, 3378] },
  shokuan: { player: [-6066, -1867.3], toward: [-6096, -1867.1] },
  shokuan2: { player: [-6066, -1861.4], toward: [-6096, -1860.8] },
  shokuan_ob: { cam: [-6040, -1864, 9], look: [-6085, -1864, 0] },
  okubo: { player: [-6363, -2276.5], toward: [-6393, -2279.8] },
  shoto: { player: [35.67360, 139.68775], toward: [35.67430, 139.68760] },
  showa: { player: [35.68950, 139.77540], toward: [35.69020, 139.77580] },
  mejiro: { player: [35.70810, 139.74170], toward: [35.70770, 139.74270] },
  okutama: { player: [35.79330, 139.05900], toward: [35.79385, 139.05760] },
  yoyogi: { player: [35.67955, 139.69450], toward: [35.67955, 139.69380] },
  sanno: { player: [35.67440, 139.74330], toward: [35.67475, 139.74300] },
  tsukiji: { player: [35.65790, 139.77000], toward: [35.65700, 139.77100] },
};
(async () => {
  const tag = a[0], L = a[1].split(','), t0 = Date.now(), H = await G.start({ mobile: flag('mobile'), viewport: flag('mobile') ? undefined : { width: 1280, height: 720 } });
  try {
    const f = V[L[0]], p0 = f.player || f.cam; let q = p0;
    if (!(Math.abs(q[0]) < 90 && q[1] > 100)) { const geo = await import((process.env.ROOT || '/home/user/tokyocity') + '/js/geo.js?' + (globalThis.VQ || 'v=4')); const g = geo.worldToLonLat(q[0], q[1]); q = [g.lat, g.lon]; }
    await H.boot(`autostart=1&nosave=1&q=${opt('q', 'high')}&plateau=${opt('plateau', '1')}&lite=0&lat=${q[0]}&lon=${q[1]}`, 400000);
    await H.page.addStyleTag({ content: '#hud, #place, #topright, #attrib, #btn-run, #btn-board, #station-hint, #toasts, #notices, #loading-pill { display: none !important }' });
    for (const n of L) {
      const s = V[n]; if (!s) { console.log('no view', n); continue; }
      const go = (s) => H.page.evaluate(async (s) => {
        const G = window.__tw, W = G.world, geo = window.__geo || (window.__geo = await import('./js/geo.js?' + (globalThis.VQ || 'v=4'))), P = (p) => Math.abs(p[0]) < 90 && Math.abs(p[1]) > 100 && Math.abs(p[1]) < 180 ? geo.lonLatToWorld(p[1], p[0]) : { x: p[0], z: p[1] };
        if (!window.__fcu) window.__fcu = G.followCam.update.bind(G.followCam);
        G.followCam.update = window.__fcu; if (G.player.model) G.player.model.visible = true;
        const p = P(s.player || s.cam), q = P(s.toward || s.look), h = Math.atan2(q.x - p.x, -(q.z - p.z));
        const y = W.floorY(p.x, p.z) + 0.2; let n = p; if (s.player && W.isBlocked(p.x, p.z, 0.4, true, y)) { const m = W.nearestWalkable(p.x, p.z); if (m) n = m; }
        G.player.teleport(n.x, n.z, h, W.floorY(n.x, n.z) + 0.1); G.followCam.yaw = h; G.followCam.pitch = s.pitch !== undefined ? s.pitch : 0.12; G.followCam.snap(); G.traffic.reset();
        return { moved: +Math.hypot(n.x - p.x, n.z - p.z).toFixed(1), y: +W.terrainY(n.x, n.z).toFixed(2) };
      }, s);
      await go(s); const w = await H.settle(150000, 4); const i = await go(s);
      if (s.cam) await H.page.evaluate(async (s) => { const G = window.__tw, W = G.world, geo = window.__geo, P = (p) => Math.abs(p[0]) < 90 && Math.abs(p[1]) > 100 && Math.abs(p[1]) < 180 ? geo.lonLatToWorld(p[1], p[0]) : { x: p[0], z: p[1] }; G.followCam.update = () => {}; if (G.player.model) G.player.model.visible = false; const c = P(s.cam), l = P(s.look); G.camera.position.set(c.x, W.terrainY(c.x, c.z) + s.cam[2], c.z); G.camera.up.set(0, 1, 0); G.camera.lookAt(l.x, W.terrainY(l.x, l.z) + (s.look[2] || 0), l.z); }, s);
      await H.page.waitForTimeout(s.player ? 2500 : 900);
      await H.shot(`/tmp/claude-0/s/543019230490/scratchpad/fg/shots/${n}_${tag}.png`);
      const st = await H.stat(); console.log(n, 'settled', w, JSON.stringify(i), 'tris', st.tris, 'calls', st.calls, 'cells', st.cells, 'heap', st.heapMB);
    }
    console.log(tag, 'errors', H.errs().length, H.errs().slice(0, 4).join(' | '), 'warns', H.log.warns.length, H.log.warns.slice(0, 3).join(' | '), 'total', ((Date.now() - t0) / 1000).toFixed(0) + ' s');
  } catch (e) { console.log('FAILED', e.stack, H.errs().slice(0, 6).join('\n')); }
  await H.close();
})();
