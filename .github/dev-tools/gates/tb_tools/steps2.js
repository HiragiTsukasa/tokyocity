// the slowest calls of _preseat / _seat with their context (wrapped in the page)
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('/tmp/claude-0/s/543019230490/scratchpad/tg/tools/places.js');
const a = process.argv.slice(2), place = a[0];
const opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
const INIT = `
  window.__slow = [];
  const iv = setInterval(() => { try {
    const G = window.__tw; if (!G || !G.plateau || window.__wrapped) return; window.__wrapped = true; clearInterval(iv);
    const pl = G.plateau, L = window.__slow;
    const pre = pl._preseat; pl._preseat = function (p) { const n0 = p.pre, i0 = n0 ? n0.i : 0, k0 = n0 ? n0.k : 0, v0 = n0 ? n0.v : 0, t0 = performance.now(); const r = pre.call(this, p); const d = performance.now() - t0; if (d > 3.2) { const n = p.pre; L.push(['preseat', +d.toFixed(1), 'nb', n.e.length, 'i', i0, '>', n.i, 'mesh', k0, '>', n.k, 'v', v0, '>', n.v, 'new', !n0, 'gen', pl._slowGen || 0]); } return r; };
    const seat = pl._seat; pl._seat = function (t, all, until) { const first = !t.seat, t0 = performance.now(); const sk0 = pl.stats.skirtWrites, ro = pl.stats.reopened; const r = seat.call(this, t, all, until); const d = performance.now() - t0; if (d > 3.2) { let verts = 0; for (const b of t.bids) verts += b.length; L.push(['seat', +d.toFixed(1), first ? 'first' : until ? 'slice' : 'now', 'nb', t.bld.length / 12, 'verts', verts, 'more', r, 'skirtWrite', pl.stats.skirtWrites - sk0, 'reopened', pl.stats.reopened - ro, 'skirtMs', +(window.__skMs || 0).toFixed(1)]); } return r; };
    const sk = pl._skirt; pl._skirt = function (t) { const t0 = performance.now(); sk.call(this, t); window.__skMs = performance.now() - t0; };
  } catch (e) {} }, 5);
`;
(async () => {
  const [lat, lon] = P[place] || place.split(',').map(Number);
  const H = await G.start({ mobile: a.includes('--mobile'), init: INIT });
  try {
    await H.boot(`autostart=1&nosave=1&q=${opt('q', 'mid')}&plateau=1&lat=${lat}&lon=${lon}`, 300000);
    await H.settle(300000, 6);
    await H.page.waitForTimeout(2500);
    const r = await H.page.evaluate(() => window.__slow);
    for (const x of r) console.log(place, x.join(' '));
    console.log('errors', H.errs().length);
  } catch (e) { console.log(place, 'FAILED', e.message); }
  await H.close();
})();
