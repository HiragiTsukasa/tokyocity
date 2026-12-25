// seating time by kind after a boot: node seatms.js <place> [--q high] [--mobile]
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), P = require('/tmp/claude-0/s/543019230490/scratchpad/tg/tools/places.js');
const a = process.argv.slice(2), place = a[0];
const opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
(async () => {
  const [lat, lon] = P[place] || place.split(',').map(Number);
  const H = await G.start({ mobile: a.includes('--mobile') });
  try {
    await H.boot(`autostart=1&nosave=1&q=${opt('q', 'high')}&plateau=1&lat=${lat}&lon=${lon}` + (opt('extra', '') ? '&' + opt('extra', '') : ''), 300000);
    await H.settle(300000, 5);
    await H.page.waitForTimeout(1500);
    const r = await H.page.evaluate(() => { const p = window.__tw.plateau, S = p.stats, f = (v) => +v.toFixed(1); return { seats: S.seats, kept: S.seatsKept, reseats: S.reseats, moved: S.moved, reopened: S.reopened, skirts: S.skirts, cut: S.skirtCut, writes: S.skirtWrites, msSeat: f(S.msSeat), max: f(S.msSeatMax), first: f(S.msSeatFirst), slice: f(S.msSeatSlice), now: f(S.msSeatNow), msApplyMax: f(S.msApplyMax), msUpkeepMax: f(S.msUpkeepMax), tiles: p._shown.length, seating: p.seating() }; });
    console.log(place, JSON.stringify(r), 'errors', H.errs().length, H.errs().slice(0, 3).join(' | '));
  } catch (e) { console.log(place, 'FAILED', e.message); }
  await H.close();
})();
