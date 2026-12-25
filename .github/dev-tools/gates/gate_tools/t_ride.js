// Train rides through the 乗車 UI: a subway line, a subway line with スキップ, a surface line.
// usage: node t_ride.js mobile|desktop
const fs = require('fs'), path = require('path');
const { start, checker, GATE } = require('./g.js');
const { flows, HELPERS } = require('./flows.js');
const mode = process.argv[2] || 'mobile', mobile = mode === 'mobile';
(async () => {
  const H = await start({ mobile, init: HELPERS });
  const C = checker('train-ride-' + mode);
  const pg = H.page, F = flows(H, mobile);
  const shot = (n) => H.shot(path.join(GATE, 'shots', `ride_${mode}_${n}.png`));
  const panel = () => pg.evaluate(() => ({ open: window.__tw.ui._open, step: window.__tw.ui._trainStep, title: document.getElementById('train-title').textContent, sub: document.getElementById('train-sub').textContent, heads: [...document.querySelectorAll('#train-body .lgroup-head')].map((e) => e.textContent.trim().replace(/\s+/g, ' ')), lines: [...document.querySelectorAll('#train-body .lrow')].map((b) => b.querySelector('b').textContent + ' | ' + b.querySelector('.lmeta').textContent), back: !document.getElementById('train-back').classList.contains('hidden') }));
  const dests = () => pg.evaluate(() => ({ banner: (document.querySelector('#train-body .line-banner') || {}).textContent, rows: [...document.querySelectorAll('#train-body .drow')].map((r) => r.querySelector('b').textContent + (r.classList.contains('cur') ? '*' : '') + (r.querySelector('.newbadge') ? '(未訪問)' : '')) }));
  const rideState = () => pg.evaluate(() => { const G = window.__tw, t = G.ui.trainRide, cv = document.getElementById('ride-canvas'); let colours = 0, mean = 0;
    try { const c = cv.getContext('2d'), w = cv.width, h = cv.height, d = c.getImageData(0, 0, w, h).data, set = new Set(); let s = 0, n = 0; for (let i = 0; i < d.length; i += 4 * 97) { set.add((d[i] >> 3) << 10 | (d[i + 1] >> 3) << 5 | (d[i + 2] >> 3)); s += d[i] + d[i + 1] + d[i + 2]; n++; } colours = set.size; mean = Math.round(s / n / 3); } catch (e) { colours = -1; }
    return { active: t.active, underground: t.underground, n: t.n, duration: +t.duration.toFixed(1), t: +t.t.toFixed(1), done: t.done, shown: !document.getElementById('ride').classList.contains('hidden'), skipShown: !document.getElementById('btn-skip').classList.contains('hidden'), noRender: !!G.noRender, paused: !!G.paused, busy: !!G.ui.busy, colours, mean, canvas: [cv.width, cv.height], stops: t.stops.map((s) => s.name) }; });
  /** board `line` at the station on the button and ride to `dest`. opts.skip: press スキップ after that many ms */
  async function ride(label, lineName, destName, expect, opts = {}) {
    try {
      const board = await pg.evaluate(() => ({ shown: !document.getElementById('btn-board').classList.contains('hidden'), name: document.getElementById('board-name').textContent }));
      C.ok(board.shown && board.name === expect.from + '駅', `[${label}] 「乗車」 offers ${expect.from}駅`, board);
      await F.press('#btn-board');
      let p = await panel();
      C.ok(p.open === 'train' && p.step === 1 && p.title === expect.from + '駅' && p.lines.some((l) => l.startsWith(lineName + ' |')), `[${label}] the panel lists the lines of ${expect.from}駅 (${p.lines.length})`, p.lines.map((l) => l.split(' |')[0]));
      if (opts.shots) await shot(label + '_1_lines');
      const idx = p.lines.findIndex((l) => l.startsWith(lineName + ' |'));
      await F.press(`#train-body .lrow >> nth=${idx}`, { wait: 500 });
      p = await panel();
      const d = await dests();
      C.ok(p.step === 2 && p.title === lineName && p.back && d.rows.some((r) => r.startsWith(expect.from + '*')) && d.rows.some((r) => r.startsWith(destName)), `[${label}] ${lineName}: ${d.rows.length} stations, the current one marked 現在地`, { banner: d.banner, n: d.rows.length });
      if (opts.shots) await shot(label + '_2_dests');
      if (opts.back) {
        // back to the lines and in again
        await F.press('#train-back', { wait: 400 });
        const pb = await panel();
        C.ok(pb.step === 1 && !pb.back, `[${label}] 「もどる」 returns to the list of lines`);
        await F.press(`#train-body .lrow >> nth=${idx}`, { wait: 500 });
      }
      const di = (await dests()).rows.findIndex((r) => r.startsWith(destName));
      const t0 = Date.now();
      await F.press(`#train-body .drow >> nth=${di}`, { wait: 700 });
      let rs = await rideState();
      C.ok(rs.active && rs.shown && rs.noRender && rs.paused && rs.busy && rs.underground === expect.underground && rs.stops[0] === expect.from && rs.stops[rs.stops.length - 1] === destName && rs.n === expect.n,
        `[${label}] the ride scene is up: ${rs.stops.join('→')} (${rs.underground ? 'tunnel' : 'surface'} view, ${rs.duration} s)`, { n: rs.n, noRender: rs.noRender, skip: rs.skipShown });
      await pg.waitForTimeout(Math.min(1800, rs.duration * 300));
      rs = await rideState();
      C.ok(rs.colours >= (expect.underground ? 12 : 40), `[${label}] the window view is drawn (${rs.colours} colours, mean brightness ${rs.mean})`, { canvas: rs.canvas });
      await shot(label + '_3_ride');
      if (opts.skip != null) { await F.press('#btn-skip', { wait: 200 }); }
      const ms = await F.tripDone(240000, 1000);
      const total = Date.now() - t0;
      const w = await F.where(), toasts = await F.toasts();
      const a = await pg.evaluate((name) => { const G = window.__tw, p = G.player.pos; const st = G.rail.stations.find((s) => s.name === name && s.lines.length); return { d: Math.hypot(st.x - p.x, st.z - p.z), id: st.id, vis: G.save.hasStation(st.id), board: G.ui.nearStation ? G.ui.nearStation.name : null, rideHidden: document.getElementById('ride').classList.contains('hidden'), active: G.ui.trainRide.active }; }, destName);
      const good = !w.blocked && w.pushed < 0.02 && !w.water && w.inGen === 0 && w.depthReal < 0.75 && w.rail >= 4 && !w.lane && w.free.n >= 5 && w.gl.length === 1 && !w.busy && !w.paused && !w.noRender && w.open === null;
      C.ok(good && a.d < 260 && a.vis && a.board === destName && a.rideHidden && !a.active && toasts.some((t) => t.includes(destName + '駅に到着')),
        `[${label}] arrived ${Math.round(a.d)} m from ${destName}駅 on free ground after ${(total / 1000).toFixed(1)} s, toast 「${destName}駅に到着」, 乗車 offers it`, { hud: w.hudWard + ' ' + w.hudTown, rail: w.rail, lane: w.lane, free: w.free, toasts, inGen: w.inGen, depthReal: w.depthReal, pushed: w.pushed });
      if (opts.skip != null) C.ok(total < rs.duration * 1000 + 20000, `[${label}] スキップ ends the ride early`, { total, duration: rs.duration });
      await shot(label + '_4_arrived');
      return { total, where: w };
    } catch (e) { C.ok(false, `[${label}] exception: ${e.message.slice(0, 300)}`); try { await shot(label + '_FATAL'); } catch (e2) { /* */ } return null; }
  }
  try {
    await H.boot('autostart=1&nosave=1&q=low');
    await H.settle(120000, 3);
    // closing the panel without riding
    await F.press('#btn-board');
    let p = await panel();
    C.ok(p.open === 'train', 'the boarding panel opens');
    await F.press('#train .btn-close');
    const u = await F.ui();
    C.ok(u.open === null && !u.paused, '× closes the boarding panel and the game goes on', u);
    if (!mobile) {
      await pg.keyboard.press('KeyE'); await pg.waitForTimeout(300);
      p = await panel();
      C.ok(p.open === 'train', 'E opens the boarding panel');
      await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);
      C.ok((await F.ui()).open === null, 'Esc closes it');
    }
    await ride('subway', '丸ノ内線', '赤坂見附', { from: '東京', underground: true, n: 4 }, { shots: true, back: true });
    await ride('subway-skip', '銀座線', '渋谷', { from: '赤坂見附', underground: true, n: 4 }, { skip: 1 });
    await ride('surface', '山手線', '新宿', { from: '渋谷', underground: false, n: 3 }, { shots: true });
  } catch (e) { C.ok(false, 'exception: ' + e.message.slice(0, 400)); try { await shot('FATAL'); } catch (e2) { /* */ } }
  C.ok(H.log.errors.length === 0, 'no console / page errors', H.log.errors.slice(0, 6));
  { const w = H.log.warns.filter((x) => !/willReadFrequently/.test(x)); C.ok(w.length === 0, 'no console warnings (the read-back of the ride canvas by this test set aside)', w.slice(0, 6)); }
  const r = C.done();
  fs.writeFileSync(path.join(GATE, 'out', 'ride_' + mode + '.json'), JSON.stringify(r, null, 1));
  await H.close();
  process.exit(r.fail ? 1 : 0);
})();
