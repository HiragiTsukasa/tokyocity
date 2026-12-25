// JS heap after a forced collection, renderer + real-building numbers after settling. Works on any checkout (ROOT=…).
// usage: node heap.js <place> [--q mid] [--mobile] [--lite 0|1]
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('/tmp/claude-0/s/543019230490/scratchpad/tg/tools/places.js');
const a = process.argv.slice(2), place = a[0];
const opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
(async () => {
  const [lat, lon] = P[place] || place.split(',').map(Number);
  const H = await G.start({ mobile: a.includes('--mobile') });
  try {
    const lite = opt('lite', null);
    await H.boot(`autostart=1&nosave=1&q=${opt('q', 'mid')}&plateau=1&lat=${lat}&lon=${lon}` + (lite != null ? '&lite=' + lite : ''), 300000);
    const settle = await H.settle(300000, 6);
    await H.page.waitForTimeout(2500);
    const hp = await H.heap(), st = await H.stat();
    const ex = await H.page.evaluate(() => { const p = window.__tw.plateau, S = p.stats; let und = 0, lifts = 0; for (const t of p.tiles.values()) if (t.undo) for (const u of t.undo.values()) { und++; for (let q = 1; q < u.lifts.length; q += 2) lifts += u.lifts[q].length / 2; } return { canopies: S.canopies, undo: und, liftedVertices: lifts, skirts: S.skirts, msBuild: Math.round(S.msBuild), loaded: S.loaded, netMB: +(S.netBytes / 1048576).toFixed(1) }; });
    console.log(JSON.stringify({ place, root: process.env.ROOT ? 'base' : 'work', q: opt('q', 'mid'), mobile: a.includes('--mobile'), lite, settle, heapMB: hp.heapMB, calls: st.calls, tris: st.tris, geos: st.geos, tex: st.tex, pl: st.pl && { shown: st.pl.shown, tris: st.pl.tris, texMB: st.pl.texMB, dc: st.pl.dc, netMB: st.pl.netMB }, ex, net: H.netMB().totalWireMB, errors: H.errs().length }));
  } catch (e) { console.log(place, 'FAILED', e.message); }
  await H.close();
})();
