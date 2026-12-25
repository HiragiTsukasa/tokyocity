// Candidate A: the elevation host is down for a while at A; travel to B; the host is back shortly after the arrival.
// How long does B stay on the stand-in ground?   usage: node retry_travel.js <waitAtA_s> [backAfterArrival_s=3]
const { start } = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
const P = require('/tmp/claude-0/s/543019230490/scratchpad/tg/tools/places.js');
const waitA = +(process.argv[2] || 75), back = +(process.argv[3] || 3);
(async () => {
  const H = await start({ mobile: true });
  const t0 = Date.now(), T = () => ((Date.now() - t0) / 1000).toFixed(1) + 's';
  try {
    H.fail(/cyberjapandata\.gsi\.go\.jp/, 'abort');
    await H.boot(`autostart=1&nosave=1&q=low&plateau=0&lat=${P.tokyo[0]}&lon=${P.tokyo[1]}`, 180000);
    console.log(T(), 'walkable at 東京駅');
    const S = () => H.page.evaluate(() => { const G = window.__tw, w = G.world, t = G.terrain, q = {}; for (const c of w.cells.values()) q[c.terrainQuality] = (q[c.terrainQuality] || 0) + 1; const A = t._active; const rec = []; if (A) for (let ty = A.ty0; ty <= A.ty1; ty++) for (let tx = A.tx0; tx <= A.tx1; tx++) { const r = t.tiles.get(t._key(tx, ty)); rec.push(r ? [r.state, r.tries, r.retryAt ? Math.round((r.retryAt - Date.now()) / 100) / 10 : null] : null); } return { q, timer: !!t._retryTimer, rec: JSON.stringify(rec.slice(0, 4)), req: t.stats().requests }; });
    const stop = Date.now() + waitA * 1000;
    while (Date.now() < stop) { await H.page.waitForTimeout(Math.min(15000, Math.max(200, stop - Date.now()))); console.log(T(), 'at A', JSON.stringify(await S())); }
    // instrument the retry timer
    const r = await H.page.evaluate(async ([la, lo]) => { const G = window.__tw, geo = await import('./js/geo.js?' + (globalThis.VQ || 'v=4')), p = geo.lonLatToWorld(lo, la); return G.ui.travelToPoint({ x: p.x, z: p.z }); }, P.shinjukueast);
    console.log(T(), 'arrived at 新宿駅東口', r, JSON.stringify(await S()));
    await H.page.waitForTimeout(back * 1000);
    console.log(T(), 'before the host is back', JSON.stringify(await S()));
    H.clearFails('answer');
    const tb = Date.now();
    console.log(T(), 'HOST BACK');
    let done = null, first = null;
    for (let k = 0; k < 110; k++) {
      await H.page.waitForTimeout(1500);
      const s = await S(), n = Object.values(s.q).reduce((a, b) => a + b, 0);
      if (first === null && s.q[3]) { first = (Date.now() - tb) / 1000; console.log(T(), 'first final cell after', first.toFixed(1), 's', JSON.stringify(s)); }
      if (k % 10 === 0) console.log(T(), JSON.stringify(s));
      if (s.q[3] === n) { done = (Date.now() - tb) / 1000; break; }
    }
    console.log(`RESULT waitA=${waitA}s back=${back}s after arrival: first final cell ${first && first.toFixed(1)} s, all cells final ${done && done.toFixed(1)} s after the host was back`);
    console.log('errors', H.errs().filter((e) => !/Failed to load resource|ERR_FAILED/.test(e)).slice(0, 5));
  } catch (e) { console.log('EXC', e.message.slice(0, 400)); }
  await H.close();
})();
