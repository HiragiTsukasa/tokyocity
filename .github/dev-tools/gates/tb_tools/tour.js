// Three pictures of a place with real buildings: the game's own camera looking both ways along the nearest street
// (ground level), and one oblique view from 55 m up. usage: node tour.js <name> <place|lat,lon> [--q high] [--mobile] [--extra query] [--height 55] [--back 70]
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('/tmp/claude-0/s/543019230490/scratchpad/tg/tools/places.js');
const a = process.argv.slice(2), name = a[0], place = a[1];
const opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
(async () => {
  const [lat, lon] = P[place] || place.split(',').map(Number);
  const H = await G.start({ mobile: a.includes('--mobile'), viewport: a.includes('--mobile') ? undefined : { width: 1100, height: 700 } });
  let code = 0;
  try {
    await H.boot(`autostart=1&nosave=1&q=${opt('q', 'high')}&plateau=1&lat=${lat}&lon=${lon}` + (opt('extra', '') ? '&' + opt('extra', '') : ''), 300000);
    const s = await H.settle(300000, 5);
    await H.page.waitForTimeout(1500);
    const st = await H.stat();
    const info = await H.page.evaluate(() => {
      const G = window.__tw, p = G.player.pos, w = G.world, pl = G.plateau;
      // direction of the nearest street
      let best = 1e9, yaw = 0;
      for (const c of w.cells.values()) for (const r of c.roads) {
        if (r.tunnel || r.elev || ['rail', 'transit', 'motorway'].includes(r.cls)) continue;
        const q = r.pts;
        for (let i = 0; i + 3 < q.length; i += 2) { const ax = q[i], az = q[i + 1], ex = q[i + 2] - ax, ez = q[i + 3] - az, l2 = ex * ex + ez * ez; if (l2 < 4) continue; let t = ((p.x - ax) * ex + (p.z - az) * ez) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t; const d = Math.hypot(ax + ex * t - p.x, az + ez * t - p.z); if (d < best) { best = d; yaw = Math.atan2(ex, -ez); } }
      }
      const S = pl.stats;
      return { yaw, streetDist: +best.toFixed(1), y: +w.groundY(p.x, p.z).toFixed(2), seating: pl.seating(), shown: pl._shown.length, lod1: pl._shown.filter((t) => !t.textured).length, skirts: S.skirts, cut: S.skirtCut, canopies: S.canopies, seatMax: +S.msSeatMax.toFixed(1), q: w.surfaceQuality(p.x, p.z) };
    });
    console.log(name, 'settle', s, 'calls', st.calls, 'tris', st.tris, 'place', st.ward, st.town, JSON.stringify(info));
    const shot = async (tag) => { await H.page.waitForTimeout(1300); const f = '/tmp/claude-0/s/543019230490/scratchpad/tb/shots/t_' + name + '_' + tag + '.png'; await H.shot(f); console.log('  saved', f); };
    for (const [tag, dy] of [['g0', 0], ['g1', Math.PI]]) {
      await H.page.evaluate((y) => { const f = window.__tw.followCam; f.yaw = y; if (f.snap) f.snap(); }, info.yaw + dy);
      await shot(tag);
    }
    await H.page.evaluate(([hh, back, yaw]) => {
      const G = window.__tw, p = G.player.pos, y = G.world.groundY(p.x, p.z);
      G.followCam.update = () => {};
      G.camera.position.set(p.x - Math.sin(yaw + 0.6) * back, y + hh, p.z + Math.cos(yaw + 0.6) * back); G.camera.up.set(0, 1, 0); G.camera.lookAt(p.x, y + 4, p.z);
    }, [+opt('height', 55), +opt('back', 70), info.yaw]);
    await shot('o');
    const er = H.errs(); console.log(name, 'errors', er.length, er.slice(0, 4).join('\n   ')); if (er.length) code = 1;
  } catch (e) { console.log(name, 'FAILED', e.message, '\n', H.errs().slice(0, 5).join('\n')); code = 2; }
  await H.close(); process.exit(code);
})();
