// Fast travel through the list UI (quick access, search in kana / romaji / kanji, line accordion, landmark accordion).
// usage: node t_list.js desktop|mobile
const fs = require('fs'), path = require('path');
const { start, checker, GATE } = require('./g.js');
const { flows, HELPERS } = require('./flows.js');
const mode = process.argv[2] || 'mobile', mobile = mode === 'mobile';
(async () => {
  const H = await start({ mobile, init: HELPERS });
  const C = checker('travel-list-' + mode);
  const pg = H.page, F = flows(H, mobile);
  const arrive = async (label, target, opt = {}) => {
    const ms = await F.tripDone();
    const w = await F.where(), toasts = await F.toasts();
    const d = target ? await pg.evaluate(([id, kind]) => { const G = window.__tw, o = kind === 'lm' ? G.places.landmarkById(id) : G.rail.byId(id), p = G.player.pos; return o ? { d: Math.hypot(o.x - p.x, o.z - p.z), name: o.name, vis: kind === 'lm' ? G.save.hasLandmark(id) : G.save.hasStation(id), board: G.ui.nearStation ? G.ui.nearStation.id : null, boardShown: !document.getElementById('btn-board').classList.contains('hidden') } : null; }, target) : null;
    const good = !w.blocked && w.pushed < 0.02 && !w.water && w.inGen === 0 && w.depthReal < 0.75 && w.rail >= 4 && !w.lane && w.free.n >= 6 && w.ward && w.gl.length === 1 && !w.busy && !w.paused && !w.noRender && w.open === null && !w.fade;
    C.ok(good && d && d.d < (opt.maxD || 260) && d.vis, `${label}: arrived ${d ? Math.round(d.d) : '?'} m from ${d ? d.name : '?'} on free ground, marked visited`, { ms, hud: w.hudWard + ' ' + w.hudTown, rail: w.rail, lane: w.lane, free: w.free, cam: [w.cam, w.camWant], toasts, pushed: w.pushed, inGen: w.inGen, depthReal: w.depthReal, gl: w.gl });
    if (target && target[1] !== 'lm') C.ok(d.board === target[0] && d.boardShown, `${label}: 「乗車」 offers the station of arrival`, { board: d.board });
    return { w, d, toasts };
  };
  try {
    await H.boot('autostart=1&nosave=1&q=low');
    await H.settle(120000, 3);
    // ---- 1. quick access button
    await F.openMenu('travel');
    let ui = await F.ui();
    C.ok(ui.open === 'menu' && ui.paused, 'menu opens on the fast travel tab and pauses the game');
    const cnt = await pg.evaluate(() => document.getElementById('travel-count').textContent);
    C.ok(/全 \d+ 駅・スポット 50 か所/.test(cnt), 'the list counts every station and 50 landmarks', cnt);
    await H.shot(path.join(GATE, 'shots', 'list_' + mode + '_1.png'));
    await F.press('#travel-list .tquick [data-st="ginza"]');
    const fadeTxt = await pg.evaluate(() => document.getElementById('fade-text').textContent);
    C.ok(/銀座駅 へ移動しています/.test(fadeTxt), 'the dark screen names the destination', fadeTxt);
    await arrive('quick access 銀座', ['ginza', 'st']);
    // ---- 2. search in hiragana
    await F.openMenu('travel');
    await pg.fill('#travel-filter', 'しぶや'); await pg.waitForTimeout(300);
    let rows = await pg.evaluate(() => [...document.querySelectorAll('#travel-list .trow')].slice(0, 4).map((b) => b.textContent.trim().replace(/\s+/g, ' ').slice(0, 60)));
    C.ok(rows.length > 0 && /^渋谷駅/.test(rows[0]), 'search 「しぶや」 lists 渋谷駅 first', rows);
    await F.press('#travel-list .trow >> nth=0');
    await arrive('search しぶや', ['shibuya', 'st'], { maxD: 320 });
    // ---- 3. search in romaji, with a long vowel folded
    await F.openMenu('travel');
    await pg.fill('#travel-filter', 'hachiouji'); await pg.waitForTimeout(300);
    rows = await pg.evaluate(() => [...document.querySelectorAll('#travel-list .trow')].slice(0, 4).map((b) => b.textContent.trim().replace(/\s+/g, ' ').slice(0, 60)));
    C.ok(rows.length > 0 && /^八王子駅/.test(rows[0]), 'search 「hachiouji」 lists 八王子駅 first', rows);
    await F.press('#travel-list .trow >> nth=0');
    await arrive('search hachiouji', ['hachioji', 'st']);
    // ---- 4. line accordion: 西武新宿線 → a station of it
    await F.openMenu('travel');
    await pg.fill('#travel-filter', ''); await pg.waitForTimeout(200);
    await F.press('#travel-list [data-acc="seibu-shinjuku"]', { wait: 500 });
    const stBtn = await pg.evaluate(() => { const b = [...document.querySelectorAll('#travel-list .tacc.open .tstations [data-st]')]; const t = b.find((e) => /田無/.test(e.textContent)) || b[5]; return t ? { id: t.dataset.st, text: t.textContent, n: b.length } : null; });
    C.ok(stBtn && stBtn.n >= 15, 'the line accordion lists its stations', stBtn);
    await F.press(`#travel-list .tacc.open [data-st="${stBtn.id}"]`);
    await arrive('line list ' + stBtn.text, [stBtn.id, 'st']);
    // ---- 5. landmark accordion
    await F.openMenu('travel');
    await F.press('#travel-list [data-acc="lm"]', { wait: 500 });
    const lm = await pg.evaluate(() => { const b = [...document.querySelectorAll('#travel-list .tacc.open [data-lm]')]; const t = b.find((e) => /東京タワー/.test(e.textContent)) || b[0]; return t ? { id: t.dataset.lm, text: t.textContent, n: b.length } : null; });
    C.ok(lm && lm.n === 50, 'the landmark accordion lists 50 places', lm);
    await F.press(`#travel-list .tacc.open [data-lm="${lm.id}"]`);
    await arrive('landmark ' + lm.text, [lm.id, 'lm'], { maxD: 200 });
    // ---- 6. kanji search for a station far west, then the ✓ marks
    await F.openMenu('travel');
    await pg.fill('#travel-filter', '奥多摩'); await pg.waitForTimeout(300);
    await F.press('#travel-list .trow >> nth=0');
    await arrive('search 奥多摩', ['oku-tama', 'st']);
    await F.openMenu('travel');
    await pg.fill('#travel-filter', ''); await pg.waitForTimeout(200);
    const marks = await pg.evaluate(() => ({ count: document.getElementById('travel-count').textContent, quick: [...document.querySelectorAll('#travel-list .tquick .tst.vis')].map((b) => b.dataset.st) }));
    C.ok(/訪問済み (\d+)/.test(marks.count) && +marks.count.match(/訪問済み (\d+)/)[1] >= 5 && marks.quick.includes('ginza') && marks.quick.includes('shibuya') && marks.quick.includes('hachioji'), 'visited places carry ✓ in the list', marks);
    await H.shot(path.join(GATE, 'shots', 'list_' + mode + '_2.png'));
    // close with the × button
    await F.press('#menu .btn-close');
    ui = await F.ui();
    C.ok(ui.open === null && !ui.paused, '× closes the menu and the game goes on');
    // ---- 7. no match text
    await F.openMenu('travel');
    await pg.fill('#travel-filter', 'zzzz'); await pg.waitForTimeout(250);
    const empty = await pg.evaluate(() => (document.querySelector('#travel-list .empty') || {}).textContent || '');
    C.ok(/一致する駅・路線・スポットがありません/.test(empty), 'a search without hits says so', empty);
    await pg.fill('#travel-filter', ''); await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);
  } catch (e) { C.ok(false, 'exception: ' + e.message.slice(0, 400)); try { await H.shot(path.join(GATE, 'shots', 'list_' + mode + '_FATAL.png')); } catch (e2) { /* */ } }
  C.ok(H.log.errors.length === 0, 'no console / page errors', H.log.errors.slice(0, 5));
  C.ok(H.log.warns.length === 0, 'no console warnings', H.log.warns.slice(0, 5));
  C.note('network', H.netMB());
  const r = C.done();
  fs.writeFileSync(path.join(GATE, 'out', 'list_' + mode + '.json'), JSON.stringify(r, null, 1));
  await H.close();
  process.exit(r.fail ? 1 : 0);
})();
