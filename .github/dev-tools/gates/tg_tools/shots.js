// four pictures per place, directions chosen from the slope at the player: looking uphill, looking downhill, oblique
// from the downhill side, side-on. usage: node shots.js place,place… [--q high] [--plateau 0] [--mobile]
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js');
const a = process.argv.slice(2);
const opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
const OUT = '/tmp/claude-0/s/543019230490/scratchpad/tg/shots/' + opt('prefix', '');
(async () => {
  for (const place of a[0].split(',')) {
    const [lat, lon] = P[place] || place.split(':').map(Number);
    const H = await G.start({ mobile: a.includes('--mobile'), viewport: a.includes('--mobile') ? undefined : { width: 880, height: 560 } });
    try {
      await H.boot(`autostart=1&nosave=1&q=${opt('q', 'high')}&plateau=${opt('plateau', '0')}&lat=${lat}&lon=${lon}`, 240000);
      await H.settle(240000, 4);
      const info = await H.page.evaluate((bearing) => {
        const G = window.__tw, w = G.world, p = G.player.pos, D = 30;
        if (!w.terrainY) { w.terrainY = () => 0; w.surfaceQuality = () => -1; }
        const gx = (w.terrainY(p.x + D, p.z) - w.terrainY(p.x - D, p.z)) / (2 * D), gz = (w.terrainY(p.x, p.z + D) - w.terrainY(p.x, p.z - D)) / (2 * D), l = Math.hypot(gx, gz);
        window.__u = l > 0.004 ? [gx / l, gz / l] : [0, -1];
        if (bearing !== null) window.__u = [Math.sin(bearing * Math.PI / 180), -Math.cos(bearing * Math.PI / 180)];
        G.followCam.update = () => {};
        return { y: +G.player.groundY.toFixed(2), slopePct: +(l * 100).toFixed(1), uphillBearing: Math.round((Math.atan2(window.__u[0], -window.__u[1]) * 180 / Math.PI + 360) % 360), cells: w.cells.size, quality: w.surfaceQuality(p.x, p.z) };
      }, a.includes('--bearing') ? +opt('bearing') : null);
      console.log(place, JSON.stringify(info));
      // [along, side, minimum height above the ground at the eye, target along, target side, target height above ground there]
      const poses = { up: [-8, 0.8, 2.1, 45, 0, 1.4], down: [8, 0.8, 2.1, -45, 0, 1.4], oblique: [-150, 40, 95, 25, 0, 0], side: [0, 115, 42, 0, 0, 0] };
      for (const k of Object.keys(poses)) {
        await H.page.evaluate((q) => { const G = window.__tw, w = G.world, p = G.player.pos, u = window.__u, v = [-u[1], u[0]];
          const ex = p.x + u[0] * q[0] + v[0] * q[1], ez = p.z + u[1] * q[0] + v[1] * q[1], tx = p.x + u[0] * q[3] + v[0] * q[4], tz = p.z + u[1] * q[3] + v[1] * q[4];
          G.camera.position.set(ex, w.terrainY(ex, ez) + q[2], ez); G.camera.up.set(0, 1, 0); G.camera.lookAt(tx, w.terrainY(tx, tz) + q[5], tz); if (G.player.setOpacity) G.player.setOpacity(1); }, poses[k]);
        await H.page.waitForTimeout(700);
        await H.shot(OUT + place + '_' + k + '.png');
      }
      const er = H.errs(); console.log(place, 'errors', er.length, er.slice(0, 3).join(' | '));
    } catch (e) { console.log(place, 'FAILED', e.message, H.errs().slice(0, 4).join('\n')); }
    await H.close();
  }
})();
