// A saved game in the middle of a long bridge; the elevation host does not answer at boot and comes back a few seconds after
// the start. Where does the player stand when the ground is rebuilt, and can he walk on?
// usage: node bridge_save.js <name> <lat,lon> <mode abort|hang|500> [backAfterStart_s]
const { start } = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
const a = process.argv.slice(2), name = a[0], [lat, lon] = a[1].split(',').map(Number), mode = a[2] || 'abort', back = +(a[3] || 4);
const SH = '/tmp/claude-0/s/543019230490/scratchpad/fl/shots/';
(async () => {
  const save = JSON.stringify({ v: 1, stations: [], landmarks: [], pos: { lon, lat, heading: 0.6, label: 'x' }, quality: 'low', plateau: false, plateauLite: false });
  const H = await start({ mobile: true, init: `try{ if(!localStorage.getItem('tokyo-walk-v1')) localStorage.setItem('tokyo-walk-v1', ${JSON.stringify(save)}) }catch(e){}` });
  const t0 = Date.now(), T = () => ((Date.now() - t0) / 1000).toFixed(1) + 's';
  const S = () => H.page.evaluate(() => { const G = window.__tw, w = G.world, p = G.player, x = p.pos.x, z = p.pos.z, sh = w._shoreNear(x, z, 400); return { x: +x.toFixed(1), z: +z.toFixed(1), y: +p.terrainY.toFixed(2), deck: +w._decksAt(x, z, undefined, 0).top.toFixed(2), ground: +w.terrainY(x, z).toFixed(2), wet: w._wetAt(x, z), shore: sh ? +sh.d.toFixed(1) : null, q: w.surfaceQuality(x, z), astray: w.isAstray(x, z, p.terrainY), rebuilds: w.terrainStats.rebuilds, hold: G.ui.holding }; });
  try {
    H.fail(/cyberjapandata\.gsi\.go\.jp/, mode);
    await H.goto('');
    await H.page.waitForSelector('#btn-continue:not(.hidden)', { timeout: 200000 });
    console.log(name, T(), 'title screen ready');
    await H.page.click('#btn-continue');
    await H.page.waitForFunction(() => window.__tw.ui.started && !window.__tw.paused, null, { timeout: 200000 });
    console.log(name, T(), 'started', JSON.stringify(await S()));
    await H.page.waitForTimeout(back * 1000);
    await H.shot(SH + `bs_${name}_before.png`);
    console.log(name, T(), 'before', JSON.stringify(await S()));
    H.clearFails('answer'); console.log(name, T(), 'host back');
    for (let k = 0; k < 40; k++) { await H.page.waitForTimeout(1500); const s = await S(); if (s.rebuilds && s.q === 3) { const q = await H.page.evaluate(() => { const w = window.__tw.world; return w._redo.size + w.status.loading; }); if (!q) break; } }
    await H.page.waitForTimeout(1500);
    const af = await S(); console.log(name, T(), 'after ', JSON.stringify(af));
    await H.shot(SH + `bs_${name}_after.png`);
    let out = null;
    for (let k = 0; k < 4 && out === null; k++) {
      const yaw = 0.6 + k * Math.PI / 2;
      await H.page.evaluate((y) => { window.__tw.followCam.yaw = y; }, yaw);
      await H.page.keyboard.down('KeyW');
      for (let q = 0; q < 10; q++) { await H.page.waitForTimeout(1500); const s = await S(); if (!s.astray && !(s.wet && s.y < s.deck - 1)) { out = [k * 15 + (q + 1) * 1.5, yaw, s]; break; } if (q % 3 === 2) console.log(name, T(), 'walking yaw', yaw.toFixed(1), JSON.stringify(s)); }
      await H.page.keyboard.up('KeyW');
    }
    console.log(name, T(), out ? `out of the water after ${out[0]} s of walking ${JSON.stringify(out[2])}` : 'STILL IN THE WATER after 60 s of walking');
    await H.shot(SH + `bs_${name}_walked.png`);
    console.log(name, 'errors', H.errs().filter((e) => !/Failed to load resource|ERR_FAILED/.test(e)).slice(0, 5));
  } catch (e) { console.log(name, 'EXC', e.message.slice(0, 400)); }
  await H.close();
})();
