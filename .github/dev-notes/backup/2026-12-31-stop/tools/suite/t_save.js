// Save / restore through the title screen: fresh start, 続きから, 東京駅から, settings, a save written by the old
// 0.6-scale build (no plateau keys), broken saves, ?nosave=1.   usage: node t_save.js mobile|desktop
const fs = require('fs'), path = require('path');
const { start, checker, GATE } = require('./g.js');
const { flows, HELPERS } = require('./flows.js');
const mode = process.argv[2] || 'mobile', mobile = mode === 'mobile';
const KEY = 'tokyo-walk-v1';
(async () => {
  const H = await start({ mobile, init: HELPERS, viewport: mobile ? undefined : { width: 960, height: 540 } });
  const C = checker('save-' + mode);
  const pg = H.page, F = flows(H, mobile);
  const shot = (n) => H.shot(path.join(GATE, 'shots', `save_${mode}_${n}.png`));
  const ls = () => pg.evaluate((k) => { const r = localStorage.getItem(k); try { return r == null ? null : JSON.parse(r); } catch (e) { return { raw: r }; } }, KEY);
  // a save is planted from a page of the same origin on which the game is not running (the running game writes its own save when the page is left)
  const setLS = async (v) => { await pg.goto(H.base.replace('index.html', 'data/landmarks.json')); await pg.evaluate(([k, v]) => { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); }, [KEY, v]); };
  /** load the page and wait for the choice on the title screen */
  const title = async (query) => {
    await H.goto(query);
    await pg.waitForFunction(() => { const b = document.getElementById('start-btns'); return b && !b.classList.contains('hidden'); }, null, { timeout: 120000 });
    await pg.waitForTimeout(300);
    return pg.evaluate(() => { const v = (id) => !document.getElementById(id).classList.contains('hidden'); return { start: v('btn-start'), cont: v('btn-continue'), tokyo: v('btn-fromtokyo'), where: document.getElementById('continue-where').textContent, startText: document.getElementById('btn-start').textContent.trim() }; });
  };
  const begin = async (sel) => { await F.press(sel); await pg.waitForFunction(() => window.__tw && window.__tw.ui.started && !window.__tw.paused, null, { timeout: 180000 }); await pg.waitForTimeout(900); };
  const state = () => pg.evaluate(async () => { const G = window.__tw, g = await window.__gate.geo(), p = G.player.pos, ll = g.worldToLonLat(p.x, p.z); return { lon: ll.lon, lat: ll.lat, heading: G.player.heading, q: G.config.quality, plateau: G.plateau.enabled, lite: G.plateau.lite, st: [...G.save.stations], lm: [...G.save.landmarks], hud: document.getElementById('place-ward').textContent + ' ' + document.getElementById('place-town').textContent, blocked: G.world.isBlocked(p.x, p.z, 0.3), existed: G.save.existed }; });
  const dist = (a, b) => pg.evaluate(async ([a, b]) => { const g = await window.__gate.geo(), p = g.lonLatToWorld(a[0], a[1]), q = g.lonLatToWorld(b[0], b[1]); return Math.hypot(p.x - q.x, p.z - q.z); }, [a, b]);
  const waitSave = async (pred, ms = 30000) => { const t0 = Date.now(); for (;;) { const v = await ls(); if (v && pred(v)) return v; if (Date.now() - t0 > ms) return v; await pg.waitForTimeout(500); } };
  try {
    // ---- A. first visit
    let t = await title('q=low');
    C.ok(t.start && !t.cont && !t.tokyo && /はじめる/.test(t.startText), 'first visit: the title offers 「タップしてはじめる」 only', t);
    C.ok((await ls()) === null || !(await ls()).pos, 'nothing with a position is stored before the game starts', await ls());
    await shot('1_title_fresh');
    await begin('#btn-start');
    let s = await state();
    let v = await waitSave((x) => x.pos && x.stations.includes('tokyo'));
    C.ok(v && v.v === 1 && v.pos && Math.abs(v.pos.lon - s.lon) < 1e-4 && v.stations.includes('tokyo') && v.quality === null && v.plateau === true && v.plateauLite === null, 'the game saves by itself: position, 東京 visited, no explicit quality, PLATEAU on, data saver automatic', v);
    // ---- B. travel + walk, then leave the page
    await F.openMenu('travel');
    await F.press('#travel-list .tquick [data-st="ginza"]');
    await F.tripDone();
    if (mobile) { const vw = pg.viewportSize(), sx = Math.round(vw.width * 0.24), sy = Math.round(vw.height * 0.72); await H.touch('touchStart', [[sx, sy, 1]]); for (let i = 1; i <= 8; i++) { await H.touch('touchMove', [[sx + i * 3, sy - i * 6, 1]]); await pg.waitForTimeout(20); } await pg.waitForTimeout(3500); await H.touch('touchEnd', []); }
    else { await pg.mouse.move(480, 300); await pg.keyboard.down('KeyW'); await pg.waitForTimeout(2500); await pg.keyboard.down('KeyD'); await pg.waitForTimeout(1500); await pg.keyboard.up('KeyD'); await pg.keyboard.up('KeyW'); }
    await pg.waitForTimeout(1500);
    s = await state();
    v = await waitSave((x) => x.pos && Math.abs(x.pos.lon - s.lon) < 2e-6 && Math.abs(x.pos.lat - s.lat) < 2e-6);
    const dv = v && v.pos ? await dist([v.pos.lon, v.pos.lat], [s.lon, s.lat]) : -1;
    C.ok(v && dv >= 0 && dv < 0.3 && v.stations.includes('ginza') && Math.abs(v.pos.heading - s.heading) < 0.01 && v.pos.label === s.hud, `after a trip and a walk the save holds the spot (${dv.toFixed(2)} m off), the heading, the place name and 銀座 as visited`, { pos: v && v.pos, hud: s.hud });
    const saved1 = v.pos;
    // ---- C. come back: 続きから
    t = await title('q=low');
    C.ok(!t.start && t.cont && t.tokyo && t.where === saved1.label, 'second visit: the title offers 「続きから」 with the saved place name and 「東京駅から」', t);
    await shot('2_title_continue');
    await begin('#btn-continue');
    s = await state();
    let d = await dist([saved1.lon, saved1.lat], [s.lon, s.lat]);
    C.ok(d < 0.5 && Math.abs(s.heading - saved1.heading) < 0.01 && !s.blocked && s.st.includes('ginza') && s.st.includes('tokyo'), `続きから resumes at the saved spot (${d.toFixed(2)} m off), same heading, visited stations kept`, { hud: s.hud, st: s.st });
    await shot('3_continued');
    // ---- D. settings are remembered
    await F.openMenu('quality');
    await F.press('#menu .qbtn[data-q="high"]', { wait: 600 });
    await F.press('#plateau-toggle', { wait: 600 });
    let m = await pg.evaluate(() => ({ q: window.__tw.config.quality, pl: window.__tw.plateau.enabled, on: [...document.querySelectorAll('#menu .qbtn[data-q].on')].map((b) => b.dataset.q), sw: document.getElementById('plateau-toggle').getAttribute('aria-checked'), liteDisabled: document.getElementById('plateau-lite').disabled, note: document.getElementById('plateau-note').textContent, qnote: document.getElementById('quality-note').textContent }));
    C.ok(m.q === 'high' && m.pl === false && m.on.join() === 'high' && m.sw === 'false' && m.liteDisabled && m.note === '実在建物はオフです', 'menu: 画質 高 and PLATEAU off take effect at once', m);
    v = await ls();
    C.ok(v.quality === 'high' && v.plateau === false, 'both choices are written to the save', { quality: v.quality, plateau: v.plateau, plateauLite: v.plateauLite });
    await shot('4_settings');
    await pg.keyboard.press('Escape');
    t = await title('');
    await begin('#btn-continue');
    s = await state();
    C.ok(s.q === 'high' && s.plateau === false, 'after a reload (no ?q=): 画質 高 and PLATEAU off are in force', { q: s.q, plateau: s.plateau });
    await F.openMenu('quality');
    await F.press('#plateau-toggle', { wait: 600 });
    const lite0 = (await state()).lite;
    await F.press('#plateau-lite', { wait: 600 });
    await F.press('#menu .qbtn[data-q="low"]', { wait: 600 });
    v = await ls();
    C.ok(v.plateau === true && v.plateauLite === !lite0 && v.quality === 'low', `PLATEAU on again, 通信量を節約 switched ${lite0 ? 'off' : 'on'}, 画質 低: saved`, { plateau: v.plateau, plateauLite: v.plateauLite, quality: v.quality });
    await pg.keyboard.press('Escape');
    // ---- E. 東京駅から
    t = await title('');
    await begin('#btn-fromtokyo');
    s = await state();
    const dTokyo = await pg.evaluate(() => { const G = window.__tw, st = G.rail.byId('tokyo'), p = G.player.pos; return Math.hypot(st.x - p.x, st.z - p.z); });
    C.ok(dTokyo < 260 && s.st.includes('ginza') && s.lite === !lite0 && s.q === 'low' && s.plateau === true, `「東京駅から」 starts ${Math.round(dTokyo)} m from 東京駅 with visited stations and settings kept`, { hud: s.hud, lite: s.lite, q: s.q });
    // ---- F. a save written by the old build (world compressed to 0.6; no plateau keys)
    const old = { v: 1, stations: ['tokyo', 'shinjuku', 'no-such-station'], landmarks: ['tokyo-tower', 'gone-landmark'], pos: { lon: 139.70432, lat: 35.69095, heading: 1.2, label: '新宿区 新宿三丁目' }, quality: 'mid' };
    await setLS(JSON.stringify(old));
    t = await title('');
    C.ok(t.cont && t.where === '新宿区 新宿三丁目', 'old save: the title offers 「続きから 新宿区 新宿三丁目」', t);
    await begin('#btn-continue');
    await pg.waitForTimeout(1500);
    s = await state();
    d = await dist([old.pos.lon, old.pos.lat], [s.lon, s.lat]);
    const fresh = mobile;      // a phone without a saved choice: data saver on; a PC: off
    C.ok(d < 40 && !s.blocked && s.q === 'mid' && s.plateau === true && s.lite === fresh && s.st.includes('shinjuku') && s.lm.includes('tokyo-tower') && /^新宿区/.test(s.hud), `old save: resumes ${d.toFixed(1)} m from the saved longitude / latitude in ${s.hud}, 画質 中, PLATEAU on, data saver ${fresh ? 'on (phone default)' : 'off (PC default)'}`, { st: s.st, lm: s.lm, heading: s.heading });
    C.ok(d < 0.5 ? Math.abs(s.heading - 1.2) < 0.01 : true, 'old save: the heading is restored when the spot itself is free', { d, heading: s.heading });
    await F.openMenu('travel');
    const cnt = await pg.evaluate(() => document.getElementById('travel-count').textContent);
    const known = await pg.evaluate(() => { const G = window.__tw; return { st: [...G.save.stations].filter((id) => G.rail.byId(id)), lm: [...G.save.landmarks].filter((id) => G.places.landmarkById(id)), all: G.save.stations.size + G.save.landmarks.size }; });
    C.ok(new RegExp('訪問済み ' + (known.st.length + known.lm.length) + '$').test(cnt) && known.all > known.st.length + known.lm.length, `old save: ids that no longer exist are not counted as visited (${known.st.join(', ')} + ${known.lm.join(', ')})`, cnt);
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);
    await shot('5_old_save');
    v = await waitSave((x) => x.plateau === true && 'plateauLite' in x && x.pos && Math.abs(x.pos.lon - s.lon) < 1e-4, 20000);
    C.ok(v && v.v === 1 && v.plateau === true && v.plateauLite === null && v.quality === 'mid' && v.stations.includes('shinjuku'), 'old save: rewritten in the current format without losing anything', v && { keys: Object.keys(v), plateauLite: v.plateauLite, stations: v.stations });
    // ---- G. broken saves never stop the game
    for (const [label, raw] of [['not JSON', '{not json'], ['null', 'null'], ['an array', '[1,2,3]'], ['wrong types', JSON.stringify({ v: 1, stations: [1, null, {}, 'ueno'], landmarks: 'x', pos: { lon: 'abc', lat: null }, quality: 'ultra', plateau: 'no', plateauLite: 'yes' })]]) {
      await setLS(raw);
      t = await title('q=low');
      C.ok(t.start && !t.cont, `broken save (${label}): the title offers a fresh start`, t);
    }
    await begin('#btn-start');
    s = await state();
    C.ok(s.q === 'low' && s.plateau === true && s.st.includes('ueno') && s.st.includes('tokyo') && s.st.length === 2 && s.lm.length === 0, 'broken save (wrong types): usable parts kept (上野), the rest ignored', { st: s.st, lm: s.lm, q: s.q, plateau: s.plateau, lite: s.lite });
    // ---- H. ?nosave=1 writes nothing
    await setLS(JSON.stringify({ v: 1, stations: ['tokyo'], landmarks: [], pos: null, quality: null, plateau: true, plateauLite: null, marker: 'untouched' }));
    await H.boot('autostart=1&nosave=1&q=low');
    await F.openMenu('travel');
    await F.press('#travel-list .tquick [data-st="yurakucho"]');
    await F.tripDone();
    await pg.waitForTimeout(6000);
    v = await ls();
    C.ok(v && v.marker === 'untouched' && v.pos === null, '?nosave=1: the stored save is left untouched', v);
  } catch (e) { C.ok(false, 'exception: ' + e.message.slice(0, 400)); try { await shot('FATAL'); } catch (e2) { /* */ } }
  C.ok(H.log.errors.length === 0, 'no console / page errors', H.log.errors.slice(0, 6));
  C.ok(H.log.warns.length === 0, 'no console warnings', H.log.warns.slice(0, 6));
  const r = C.done();
  fs.writeFileSync(path.join(GATE, 'out', 'save_' + mode + '.json'), JSON.stringify(r, null, 1));
  await H.close();
  process.exit(r.fail ? 1 : 0);
})();
