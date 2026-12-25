// no / late structure data: node fb.js block|late lat lon
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
(async () => {
  const [mode, lat, lon] = process.argv.slice(2), H = await G.start({ mobile: true, dpr: 1 }); let n = 0;
  if (mode !== 'plain') { const hit = (u) => /\/data\/struct/.test(u.pathname || u); await H.page.context().route((u) => hit(u), async (r) => { n++; if (mode === 'block') return r.abort(); await new Promise((q) => setTimeout(q, 30000)); return r.fallback(); }); }
  await H.page.addInitScript(() => { window.__tr = []; let l = null; setInterval(() => { const G = window.__tw; if (!G || !G.player || !G.world || !G.world.cells.size) return; const p = G.player.pos, y = G.player.groundY, t = G.world.terrainY(p.x, p.z), d = [...G.world.cells.values()].reduce((a, c) => a + c.decks.length, 0), s = [y, t, d].map((v) => v === undefined ? 'x' : (+v).toFixed(2)).join(' '); if (s !== l) { l = s; window.__tr.push((performance.now() / 1000).toFixed(1) + 's feet/ground/decks ' + s + ' at ' + p.x.toFixed(1) + ',' + p.z.toFixed(1)); } }, 100); });
  await H.boot(`autostart=1&nosave=1&q=mid&plateau=1&lite=0&lat=${lat}&lon=${lon}`, 400000); await H.settle(240000, 6); await H.page.waitForTimeout(35000); await H.settle(240000, 6);
  const tr = await H.page.evaluate(() => window.__tr); console.log(mode, lat, lon, 'struct requests held', n, 'errors', H.errs().length, H.errs().slice(0, 3).join(' | ')); for (const t of tr.filter((_, i) => i < 4 || i > tr.length - 8)) console.log('  ', t);
  await H.close(); process.exit(0);
})().catch((e) => { console.log('FAILED', e.stack); process.exit(1); });
