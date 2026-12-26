// Late elevation data in the real game:  ROOT=<checkout> node late.js <lat> <lon> [name]
// Boot with the elevation tiles held back (the models are shown, decided and opened on ground without elevation), look,
// let the elevation through (everything is re-seated and opened again), look again, and compare with a boot in which
// the elevation was there from the start. Per look: for every post and column of the place its foot against the
// walking surface (world.groundY) under it and its top against the roof, and what every opened model was made into.
// Needs the gate's harness (g.js) and its cached answers. One JSON line.
const { start } = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
const [lat, lon, name = 'place'] = process.argv.slice(2);
const Q = `autostart=1&nosave=1&q=mid&plateau=1&lite=1&lat=${lat}&lon=${lon}`;
const look = (H) => H.page.evaluate(() => {
  const G = window.__tw, pl = G.plateau, W = G.world, o = { models: {}, posts: 0, footOff: 0, floating: 0, short: 0, reopened: pl.stats.reopened, reseats: pl.stats.reseats, seatMs: +pl.stats.msSeatMax.toFixed(1) };
  for (const t of pl._shown) if (t.cut) for (const [i, C] of t.cut) {
    const R = C.roof, g = R && R.geo;
    o.models[t.key + '#' + i] = [t.cv[i], R ? R.mode : 0, R ? R.posts.length / 2 : 0].join(' ');
    if (g) for (let k = 0; k < R.posts.length / 2; k++) {
      const x = R.posts[k * 2] + t.ox, z = R.posts[k * 2 + 1] + t.oz, y = W.groundY(x, z), foot = g.pos[k * 72 + 1], top = g.pos[k * 72 + 7];
      o.posts++; const d = Math.abs(foot - y); if (d > o.footOff) o.footOff = d; if (d > 0.3) o.floating++; if (top - foot < 1.8) o.short++;
    }
  }
  o.footOff = +o.footOff.toFixed(2); o.ground = +W.groundY(G.player.pos.x, G.player.pos.z).toFixed(1);
  return o;
});
(async () => {
  const out = { name, lat: +lat, lon: +lon };
  let H = await start({ mobile: true });
  try {
    const rule = H.fail(/cyberjapandata\.gsi\.go\.jp/, 'hang');
    await H.boot(Q, 400000);
    for (let k = 0; k < 90; k++) { await H.page.waitForTimeout(2000); const n = await H.page.evaluate(() => { const pl = window.__tw.plateau; let n = 0; for (const t of pl._shown) if (t.cut) n += t.cut.size; return pl.status.loading || pl.jobs.size ? -1 : n; }); if (n > 0 && k > 5) break; }
    out.held = rule.hits; out.before = await look(H);
    H.clearFails();
    out.settle = await H.settle(300000, 8);
    await H.page.waitForTimeout(4000);
    out.after = await look(H); out.errors = H.log.errors.slice(0, 5); out.warns = H.log.warns.length;
  } finally { await H.close(); }
  H = await start({ mobile: true });
  try { await H.boot(Q, 400000); await H.settle(300000, 8); await H.page.waitForTimeout(4000); out.ref = await look(H); out.errors2 = H.log.errors.slice(0, 5); } finally { await H.close(); }
  const a = out.after.models, b = out.ref.models; out.diff = [];
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) if (a[k] !== b[k]) out.diff.push(k + ': ' + a[k] + ' | ' + b[k]);
  console.log(JSON.stringify(out));
})().catch((e) => { console.log('FATAL', e.message); process.exit(1); });
