// follow camera against the terrain: orbit at every yaw / several pitches / zooms at steep places, plus at points moved
// around the start. Measures the camera's height above the ground under it and the clearance of the sight line.
// usage: node t_cam.js place,place…
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('./places.js');
(async () => {
  for (const place of process.argv[2].split(',')) {
    const [lat, lon] = P[place]; const H = await G.start({ mobile: true });
    try {
      await H.boot(`autostart=1&nosave=1&q=mid&plateau=0&lat=${lat}&lon=${lon}`, 240000); await H.settle(180000, 4);
      const r = await H.page.evaluate(() => {
        const G = window.__tw, w = G.world, p = G.player, cam = G.followCam, c = G.camera.position;
        const x0 = p.pos.x, z0 = p.pos.z;
        let n = 0, minCam = Infinity, minLine = Infinity, below = 0, lineBelow = 0, maxSlope = 0, worst = null, shortest = Infinity;
        const spots = [[0, 0]]; for (let k = 0; k < 24; k++) { const a = k / 24 * Math.PI * 2, d = 20 + (k % 4) * 25; spots.push([Math.cos(a) * d, Math.sin(a) * d]); }
        for (const [ox, oz] of spots) {
          const x = x0 + ox, z = z0 + oz;
          if (!w.isReadyAt(x, z) || w.isBlocked(x, z, 0.4)) continue;
          p.teleport(x, z);
          const sl = w.surfaceNormal(x, z, {}).slope; if (sl > maxSlope) maxSlope = sl;
          for (const dist of [5.4, 13]) for (const pitch of [-0.55, -0.2, 0.2, 0.7, 1.2]) for (let k = 0; k < 36; k++) {
            cam.yaw = -Math.PI + k / 36 * Math.PI * 2; cam.pitch = pitch; cam.dist = dist; cam.snap();
            const py = p.groundY + 1.5, h = c.y - w.terrainY(c.x, c.z);
            n++; if (h < minCam) minCam = h; if (h < 0) below++;
            const len = Math.hypot(c.x - x, c.y - py, c.z - z); if (len < shortest) shortest = len;
            let lm = Infinity;
            for (let i = 1; i <= 40; i++) { const f = i / 40, lx = x + (c.x - x) * f, lz = z + (c.z - z) * f, ly = py + (c.y - py) * f, cl = ly - w.terrainY(lx, lz); if (cl < lm) lm = cl; }
            if (lm < minLine) { minLine = lm; worst = { ox: Math.round(ox), oz: Math.round(oz), dist, pitch, yawDeg: Math.round(cam.yaw * 180 / Math.PI), slope: +sl.toFixed(2), boom: +len.toFixed(2) }; }
            if (lm < 0) lineBelow++;
          }
        }
        p.teleport(x0, z0);
        return { poses: n, maxSlopeAtSpots: +maxSlope.toFixed(2), camAboveGroundMin: +minCam.toFixed(3), camBelowGround: below, sightLineClearanceMin: +minLine.toFixed(3), sightLineBelowGround: lineBelow, shortestBoom: +shortest.toFixed(2), worst };
      });
      console.log(place.padEnd(14), JSON.stringify(r), 'errors', H.errs().length);
    } catch (e) { console.log(place, 'FAILED', e.message, H.errs().slice(0, 3).join('\n')); }
    await H.close();
  }
})();
