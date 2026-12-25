// Longest main-thread steps of the real-building layer by kind (methods wrapped in the page, nothing in the repo).
// Works on any checkout (ROOT=… node steps.js). usage: node steps.js <place> [--q mid] [--mobile] [--lite 0|1]
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('/tmp/claude-0/s/543019230490/scratchpad/tg/tools/places.js');
const a = process.argv.slice(2), place = a[0];
const opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
const INIT = `
  window.__st = {};
  window.__wrapAll = () => {
    const G = window.__tw; if (!G || !G.plateau || !G.renderer || window.__wrapped) return !!window.__wrapped;
    window.__wrapped = true;
    const pl = G.plateau, R = window.__st;
    const wrap = (obj, name, key) => { const f = obj[name]; if (typeof f !== 'function') return; obj[name] = function () { const t0 = performance.now(); try { return f.apply(this, arguments); } finally { const d = performance.now() - t0, r = R[key] || (R[key] = { n: 0, sum: 0, max: 0 }); r.n++; r.sum += d; if (d > r.max) r.max = d; } }; };
    wrap(pl, '_build', 'build'); wrap(G.renderer, 'initTexture', 'texture'); wrap(pl, '_preseat', 'preseat'); wrap(pl, '_seat', 'seat'); wrap(pl, '_reseat', 'reseat'); wrap(pl, '_fade', 'fade');
    wrap(pl, '_applyStep', 'applyStep'); wrap(pl, '_apply', 'apply'); wrap(pl, '_housekeeping', 'upkeep'); wrap(pl, '_refreshWalls', 'walls'); wrap(pl, '_skirt', 'skirt'); wrap(pl, '_select', 'select'); wrap(pl, '_raise', 'raise'); wrap(pl, '_line', 'line'); wrap(pl, '_clearMeshes', 'clear'); wrap(pl, '_show', 'show'); wrap(pl, 'update', 'update');
    return true;
  };
  const iv = setInterval(() => { try { if (window.__wrapAll()) clearInterval(iv); } catch (e) {} }, 5);
`;
(async () => {
  const [lat, lon] = P[place] || place.split(',').map(Number);
  const H = await G.start({ mobile: a.includes('--mobile'), init: INIT });
  try {
    const lite = opt('lite', null);
    await H.boot(`autostart=1&nosave=1&q=${opt('q', 'mid')}&plateau=1&lat=${lat}&lon=${lon}` + (lite != null ? '&lite=' + lite : ''), 300000);
    await H.settle(300000, 6);
    await H.page.waitForTimeout(2500);
    const r = await H.page.evaluate(() => { const o = {}; for (const k in window.__st) { const e = window.__st[k]; o[k] = [e.n, +e.sum.toFixed(0), +e.max.toFixed(1)]; } return o; });
    console.log(place, process.env.ROOT ? 'base' : 'work', opt('q', 'mid'), a.includes('--mobile') ? 'mobile' : 'desktop', '[calls, total ms, longest ms]', JSON.stringify(r), 'errors', H.errs().length);
  } catch (e) { console.log(place, 'FAILED', e.message); }
  await H.close();
})();
