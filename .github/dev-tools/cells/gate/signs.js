// station name signs over time. usage: ROOT=<checkout> node signs.js <lat> <lon> [q] [mobile 0|1] [seconds]
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), [lat, lon, q = 'high', m = '0', sec = '60'] = process.argv.slice(2);
(async () => {
  const H = await G.start({ mobile: m === '1' });
  try {
    await H.boot(`autostart=1&nosave=1&q=${q}&plateau=1&lite=0&lat=${lat}&lon=${lon}`, 240000);
    for (let t = 0; t <= +sec; t += 10) {
      console.log(t, JSON.stringify(await H.page.evaluate(() => { const G = window.__tw, P = G.props; return { frame: G.renderer.info.render.frame, queue: P.queue.length, job: P._job && [P._job.cell.key, Math.round(P._job.ms), P._job.now], placing: !!P._placing, of: P._placingOf && P._placingOf.name, dirty: P.stDirty.size, pend: P.stationPending.size, rail: !!(G.rail && G.rail.stations), waited: P._waited, pylons: [...P.pylons].map(([k, v]) => [k, !!v.group, v.wall, +v.x.toFixed(1), +v.z.toFixed(1)]), stations: G.rail && G.rail.stations && G.rail.stations.length }; })));
      await H.page.waitForTimeout(10000);
    }
    console.log('errors', H.log.errors.length, H.log.warns.slice(0, 4));
  } catch (e) { console.log('ERR', e.message); }
  await H.close(); process.exit(0);
})();
