// look around from a spot: node x_look.js name lat lon q "yaw,pitch,dist;yaw,pitch,dist" [mobile] [extra query]
const fs = require('fs'), path = require('path');
const { start, GATE } = require('./g.js');
(async () => {
  const [name, lat, lon, q, views, dev, extra] = process.argv.slice(2);
  const H = await start({ mobile: dev === 'mobile', viewport: dev === 'mobile' ? undefined : { width: 960, height: 540 }, init: fs.readFileSync(path.join(__dirname, 'page_helpers.js'), 'utf8') });
  const pg = H.page;
  await H.boot(`autostart=1&nosave=1&q=${q}&lat=${lat}&lon=${lon}${extra ? '&' + extra : '&lite=0'}`); await H.settle(240000, 6);
  let i = 0;
  for (const v of views.split(';')) { const [yaw, pitch, dist] = v.split(',').map(Number);
    await pg.evaluate(([yaw, pitch, dist]) => { const G = window.__tw; G.followCam.yaw = yaw; G.followCam.pitch = pitch; G.followCam.dist = dist; G.followCam.snap(); }, [yaw, pitch, dist]);
    await pg.waitForTimeout(1200); const f = path.join(process.env.OUT || path.join(GATE, 'shots'), `${name}_${i++}.png`); await H.shot(f); console.log(f); }
  const w = await pg.evaluate(() => window.__gate.where());
  console.log(JSON.stringify({ hud: w.hudWard + ' ' + w.hudTown, blocked: w.blocked, inGen: w.inGen }), 'errors', H.log.errors.length, 'warns', H.log.warns.length);
  await H.close();
})();
