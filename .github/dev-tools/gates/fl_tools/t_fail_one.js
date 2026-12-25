// Network failures: map tiles (boot, travel, while walking), PLATEAU host (silent), 全体地図 library / modules / tiles /
// WebGL.   usage: node t_fail.js mobile|desktop [only=a,b,...]   (sections: boot travel play plateau maplib maptile mapgl)
const fs = require('fs'), path = require('path');
const { start, checker, GATE } = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
const { flows, HELPERS } = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/flows.js');
const mode = process.argv[2] || 'mobile', mobile = mode === 'mobile';
const only = (process.argv[3] || '').replace('only=', '').split(',').filter(Boolean);
const want = (s) => !only.length || only.includes(s);
const OSM = /tiles\.openfreemap\.org/, OSM_TILE = /tiles\.openfreemap\.org\/.*\.pbf/, PL = /assets\.cms\.plateau\.reearth\.io|api\.plateauview\.mlit\.go\.jp/;
// (a page that loses the network logs "Failed to load resource" itself: that is the browser speaking, not the game)
const NETLOG = /Failed to load resource|net::ERR_|ERR_INTERNET_DISCONNECTED|ERR_FAILED|status of 500|status of 404|503|Fetch failed loading|AJAXError|Failed to fetch/;
(async () => {
  const C = checker('fail-' + mode);
  const newH = (extra = {}) => start(Object.assign({ mobile, init: HELPERS, viewport: mobile ? undefined : { width: 960, height: 540 } }, extra));
  const shotOf = (H) => (n) => H.shot(path.join(GATE, 'shots', `fail_${mode}_${n}.png`));
  const errDlg = (pg) => pg.evaluate(() => { const e = document.getElementById('error'), v = !e.classList.contains('hidden'); return { open: v, title: document.getElementById('error-title').textContent, msg: document.getElementById('error-msg').textContent, detail: document.getElementById('error-detail').textContent, retry: !document.getElementById('btn-error-retry').classList.contains('hidden') && document.getElementById('btn-error-retry').textContent, cancel: !document.getElementById('btn-error-cancel').classList.contains('hidden') && document.getElementById('btn-error-cancel').textContent }; });
  const waitDlg = async (pg, ms = 120000) => { const t0 = Date.now(); try { await pg.waitForFunction(() => !document.getElementById('error').classList.contains('hidden'), null, { timeout: ms }); } catch (e) { return null; } return (Date.now() - t0) / 1000; };
  const started = (pg, ms = 180000) => pg.waitForFunction(() => window.__tw && window.__tw.ui && window.__tw.ui.started && !window.__tw.paused, null, { timeout: ms }).then(() => true, () => false);
  const gameErrors = (H) => H.log.errors.filter((e) => !NETLOG.test(e));
  const finish = async (H, label) => { const ge = gameErrors(H); C.ok(ge.length === 0, `[${label}] no page errors and no console errors of the game's own (network messages of the browser aside)`, ge.slice(0, 5)); await H.close(); };

  // ------------------------------------------------------------------ A. map tiles unreachable when the game starts
  if (want('boot')) {
    for (const how of ['abort', '500']) {
      const H = await newH(), pg = H.page, F = flows(H, mobile), shot = shotOf(H);
      try {
        H.fail(OSM, how);
        const t0 = Date.now();
        await H.goto('autostart=1&nosave=1&q=low&plateau=0');
        let s = await waitDlg(pg);
        let d = await errDlg(pg);
        C.ok(s !== null && d.open && d.title === '地図データの取得に失敗しました' && d.retry === '再試行' && /通信環境|接続/.test(d.msg), `[boot/${how}] tiles unreachable: the dialog 「地図データの取得に失敗しました」 with 「再試行」 appears (${s === null ? 'never' : s.toFixed(1) + ' s'} after opening the page)`, d);
        if (how === 'abort') await shot('boot_dialog');
        const st = await pg.evaluate(() => ({ started: !!(window.__tw && window.__tw.ui && window.__tw.ui.started), boot: document.getElementById('boot-msg').textContent }));
        C.ok(!st.started, `[boot/${how}] the game has not started behind the dialog`, st);
        // still down: 再試行 brings the dialog back
        await F.press('#btn-error-retry', { wait: 300 });
        const gone = await pg.evaluate(() => document.getElementById('error').classList.contains('hidden'));
        s = await waitDlg(pg);
        C.ok(gone && s !== null, `[boot/${how}] 再試行 while the network is still down: the dialog closes and comes back (${s === null ? 'never' : s.toFixed(1) + ' s'})`);
        // back up: 再試行 starts the game
        H.clearFails();
        await F.press('#btn-error-retry', { wait: 300 });
        const ok = await started(pg);
        const w = ok ? await F.where() : null;
        C.ok(ok && w && w.ready && !w.blocked && /千代田区/.test(w.hudWard), `[boot/${how}] network back + 再試行: the game starts at 東京駅 (${((Date.now() - t0) / 1000).toFixed(0)} s in all)`, w && { hud: w.hudWard + ' ' + w.hudTown, ready: w.ready });
        C.ok(!(await errDlg(pg)).open && await pg.evaluate(() => document.getElementById('fail-banner').classList.contains('hidden')), `[boot/${how}] no dialog and no banner left behind`);
      } catch (e) { C.ok(false, `[boot/${how}] exception: ` + e.message.slice(0, 300)); try { await shot('boot_FATAL_' + how); } catch (e2) { /* */ } }
      await finish(H, 'boot/' + how);
    }
    // the tile index (TileJSON) answers, the tiles themselves do not
    {
      const H = await newH(), pg = H.page, F = flows(H, mobile);
      try {
        H.fail(OSM_TILE, 'abort');
        await H.goto('autostart=1&nosave=1&q=low&plateau=0');
        const s = await waitDlg(pg), d = await errDlg(pg);
        C.ok(s !== null && d.open && d.retry === '再試行', `[boot/tiles-only] index reachable, tiles not: the dialog appears (${s === null ? 'never' : s.toFixed(1) + ' s'})`, d);
        H.clearFails();
        await F.press('#btn-error-retry', { wait: 300 });
        C.ok(await started(pg), '[boot/tiles-only] network back + 再試行: the game starts');
      } catch (e) { C.ok(false, '[boot/tiles-only] exception: ' + e.message.slice(0, 300)); }
      await finish(H, 'boot/tiles-only');
    }
  }

  // ------------------------------------------------------------------ B. map tiles unreachable during fast travel
  if (want('travel')) {
    const H = await newH(), pg = H.page, F = flows(H, mobile), shot = shotOf(H);
    try {
      await H.boot('autostart=1&nosave=1&q=low&plateau=0'); await H.settle(120000, 3);
      const w0 = await F.where();
      H.fail(OSM, 'abort');
      await F.openMenu('travel');
      await pg.fill('#travel-filter', 'hachiouji'); await pg.waitForTimeout(400);
      await F.press('#travel-list [data-st="hachioji"]');
      let s = await waitDlg(pg), d = await errDlg(pg);
      C.ok(s !== null && d.open && d.title === '地図データの取得に失敗しました' && d.retry === '再試行' && d.cancel === 'やめる', `[travel] tiles unreachable on the way to 八王子: dialog with 「再試行」 and 「やめる」 (${s === null ? 'never' : s.toFixed(1) + ' s'})`, d);
      await shot('travel_dialog');
      await F.press('#btn-error-cancel', { wait: 400 });
      await pg.waitForFunction(() => !window.__tw.ui.busy && !window.__tw.paused, null, { timeout: 60000 });
      await pg.waitForTimeout(800);
      let w = await F.where(); const toasts = await F.toasts();
      const back = Math.hypot(w.x - w0.x, w.z - w0.z);
      C.ok(back < 1 && w.ready && !w.fade && !w.busy && !w.paused && /千代田区/.test(w.hudWard), `[travel] 「やめる」: back where the trip began (${back.toFixed(2)} m), the game goes on`, { hud: w.hudWard + ' ' + w.hudTown, toasts });
      C.ok(!(await pg.evaluate(() => window.__tw.save.stations.has('hachioji'))), '[travel] the station that was not reached is not marked as visited');
      // again; this time the network comes back and 再試行 completes the trip
      await F.openMenu('travel');
      await pg.fill('#travel-filter', 'hachiouji'); await pg.waitForTimeout(400);
      await F.press('#travel-list [data-st="hachioji"]');
      s = await waitDlg(pg);
      H.clearFails();
      await F.press('#btn-error-retry', { wait: 300 });
      await F.tripDone();
      w = await F.where();
      const dSt = await pg.evaluate(() => { const G = window.__tw, st = G.rail.byId('hachioji'), p = G.player.pos; return Math.hypot(st.x - p.x, st.z - p.z); });
      C.ok(s !== null && /八王子市/.test(w.hudWard) && dSt < 150 && w.ready && !w.blocked, `[travel] second try, network back + 再試行: arrives ${Math.round(dSt)} m from 八王子駅`, { hud: w.hudWard + ' ' + w.hudTown });
    } catch (e) { C.ok(false, '[travel] exception: ' + e.message.slice(0, 300)); try { await shot('travel_FATAL'); } catch (e2) { /* */ } }
    await finish(H, 'travel');
  }

  // ------------------------------------------------------------------ C. map tiles unreachable while walking on
  if (want('play')) {
    const H = await newH(), pg = H.page, F = flows(H, mobile), shot = shotOf(H);
    try {
      await H.boot('autostart=1&nosave=1&q=low&plateau=0'); await H.settle(120000, 3);
      H.fail(OSM, 'abort');
      // 2.6 km further west the tiles are not in memory (the walk itself is replaced by a jump; the loader does not know the difference)
      await pg.evaluate(async () => { const G = window.__tw, g = await window.__gate.geo(), p = g.lonLatToWorld(139.7350, 35.6812); G.player.teleport(p.x, p.z, 0); });
      let seen = true; const t0 = Date.now();
      try { await pg.waitForFunction(() => !document.getElementById('fail-banner').classList.contains('hidden'), null, { timeout: 90000 }); } catch (e) { seen = false; }
      const b = await pg.evaluate(() => ({ text: document.getElementById('fail-banner').textContent, err: !document.getElementById('error').classList.contains('hidden'), paused: window.__tw.paused }));
      C.ok(seen && /地図データの取得に失敗しました/.test(b.text) && /再試行/.test(b.text) && !b.err && !b.paused, `[play] tiles unreachable ahead: the banner 「地図データの取得に失敗しました 再試行」 appears (${((Date.now() - t0) / 1000).toFixed(1)} s), no blocking dialog, the game keeps running`, b);
      await shot('play_banner');
      await F.press('#btn-fail-retry', { wait: 500 });
      let again = true;
      try { await pg.waitForFunction(() => !document.getElementById('fail-banner').classList.contains('hidden'), null, { timeout: 60000 }); } catch (e) { again = false; }
      C.ok(again, '[play] 再試行 while still down: the banner comes back');
      H.clearFails();
      await F.press('#btn-fail-retry', { wait: 500 });
      await pg.waitForFunction(() => { const G = window.__tw, p = G.player.pos; return G.world.isReadyAt(p.x, p.z); }, null, { timeout: 120000 });
      await pg.waitForTimeout(4000);
      const w = await F.where(), hid = await pg.evaluate(() => document.getElementById('fail-banner').classList.contains('hidden'));
      C.ok(hid && w.ready && /千代田区|新宿区|港区/.test(w.hudWard), '[play] network back + 再試行: the banner goes and the ground under the player is built', { hud: w.hudWard + ' ' + w.hudTown });
    } catch (e) { C.ok(false, '[play] exception: ' + e.message.slice(0, 300)); try { await shot('play_FATAL'); } catch (e2) { /* */ } }
    await finish(H, 'play');
  }

  // ------------------------------------------------------------------ D. PLATEAU host unreachable: nothing on screen, generated buildings stay
  if (want('plateau')) {
    for (const how of ['abort', '500', 'hang']) {
      const H = await newH(), pg = H.page, F = flows(H, mobile), shot = shotOf(H);
      try {
        H.fail(PL, how);
        const t0 = Date.now();
        await H.goto('autostart=1&nosave=1&q=low&lite=0');
        const ok = await started(pg, 240000), tBoot = (Date.now() - t0) / 1000;
        await pg.waitForTimeout(3000);
        let st = await H.stat(), w = ok ? await F.where() : null;
        const ui = await pg.evaluate(() => ({ err: !document.getElementById('error').classList.contains('hidden'), banner: !document.getElementById('fail-banner').classList.contains('hidden'), toasts: [...document.querySelectorAll('#toasts .toast')].map((t) => t.textContent), bld: (() => { let n = 0, hid = 0; for (const c of window.__tw.world.cells.values()) for (const b of c.buildings) { n++; if (b.hidden) hid++; } return { n, hid }; })(), pl: { enabled: window.__tw.plateau.enabled, failed: window.__tw.plateau.status.failed, shown: window.__tw.plateau.stats.loaded, tiles: window.__tw.plateau.tiles.size } }));
        C.ok(ok && tBoot < 75 && w.ready, `[plateau/${how}] PLATEAU unreachable: the game still starts, in ${tBoot.toFixed(1)} s`, { hud: w && w.hudWard + ' ' + w.hudTown });
        C.ok(!ui.err && !ui.banner && !ui.toasts.some((t) => /失敗|エラー|PLATEAU/.test(t)), `[plateau/${how}] nothing is shown about it (no dialog, no banner, no toast)`, ui.toasts);
        C.ok(ui.bld.n > 100 && ui.bld.hid === 0 && st.tris > 20000, `[plateau/${how}] the generated buildings of the map stay on screen (${ui.bld.n} buildings, none hidden, ${st.tris} triangles)`, ui.pl);
        if (how === 'abort') await shot('plateau_down');
        // a trip while it is still down must not hang on it
        const t1 = Date.now();
        await F.openMenu('travel');
        await F.press('#travel-list .tquick [data-st="ginza"]');
        await F.tripDone();
        const tTrip = (Date.now() - t1) / 1000;
        w = await F.where();
        C.ok(tTrip < 75 && /中央区/.test(w.hudWard) && w.ready, `[plateau/${how}] fast travel to 銀座 while it is down takes ${tTrip.toFixed(1)} s`, { hud: w.hudWard + ' ' + w.hudTown });
        if (how !== 'hang') {
          // back up: it recovers by itself (README: retried after a while)
          H.clearFails();
          const t2 = Date.now(); let shown = 0;
          while (Date.now() - t2 < 150000) { await pg.waitForTimeout(3000); shown = await pg.evaluate(() => { let n = 0; for (const t of window.__tw.plateau.tiles.values()) if (t.group && t.group.parent) n++; return n; }); if (shown >= 3) break; }
          const hid = await pg.evaluate(() => { let hid = 0; for (const c of window.__tw.world.cells.values()) for (const b of c.buildings) if (b.hidden) hid++; return hid; });
          C.ok(shown >= 3 && hid > 0, `[plateau/${how}] host back: real models appear without any action after ${((Date.now() - t2) / 1000).toFixed(0)} s (${shown} tiles shown, ${hid} generated buildings replaced)`);
        }
      } catch (e) { C.ok(false, `[plateau/${how}] exception: ` + e.message.slice(0, 300)); try { await shot('plateau_FATAL_' + how); } catch (e2) { /* */ } }
      await finish(H, 'plateau/' + how);
    }
  }

  // ------------------------------------------------------------------ E. 全体地図: library / module / style sheet cannot be loaded
  const mapPanel = (pg) => pg.evaluate(() => { const s = document.getElementById('map-status'), v = (id) => { const e = document.getElementById(id); return !!e && !e.classList.contains('hidden') && e.offsetParent !== null; }; return { open: !s.classList.contains('hidden'), title: document.getElementById('map-status-title').textContent, msg: document.getElementById('map-status-msg').textContent, retry: v('map-retry'), tolist: v('map-tolist'), spin: v('map-status-spin'), mapOpen: window.__tw.ui._open === 'map', lib: typeof window.maplibregl, canvases: document.querySelectorAll('#map-canvas canvas').length }; });
  const waitPanel = async (pg, title, ms = 70000) => { const t0 = Date.now(); try { await pg.waitForFunction((t) => { const s = document.getElementById('map-status'); return !s.classList.contains('hidden') && document.getElementById('map-status-title').textContent === t; }, title, { timeout: ms }); } catch (e) { return null; } return (Date.now() - t0) / 1000; };
  if (want('maplib')) {
    for (const [label, re, how] of [['module mapview.js / abort', /\/js\/mapview\.js/, 'abort'], ['module mapview.js / abort', /\/js\/mapview\.js/, 'abort'], ['library js / abort', /\/lib\/maplibre\/maplibre-gl\.js/, 'abort'], ['library js / 404', /\/lib\/maplibre\/maplibre-gl\.js/, '404'], ['library css / abort', /\/lib\/maplibre\/maplibre-gl\.css/, 'abort'], ['module mapview.js / abort', /\/js\/mapview\.js/, 'abort'], ['module mapstyle.js / 500', /\/js\/mapstyle\.js/, '500']]) {
      if ((globalThis.__n = (globalThis.__n || 0) + 1) > 2) break;
      const H = await newH(), pg = H.page, F = flows(H, mobile), shot = shotOf(H);
      pg.on('crash', () => console.log('NOTE PAGE CRASH')); pg.on('close', () => console.log('NOTE page closed')); H.browser && H.browser.on('disconnected', () => console.log('NOTE browser gone'));
      try {
        await H.boot('autostart=1&nosave=1&q=low&plateau=0'); await H.settle(120000, 3);
        const rule = H.fail(re, how);
        await F.openMenu('travel');
        await F.press('#travel-map');
        let s = await waitPanel(pg, '地図を読み込めませんでした'), p = await mapPanel(pg);
        C.ok(s !== null && p.open && p.retry && p.tolist && rule.hits >= 1 && /一覧/.test(p.msg), `[maplib: ${label}] the panel 「地図を読み込めませんでした」 with 「再試行」 and 「一覧からえらぶ」 appears (${s === null ? 'never' : s.toFixed(1) + ' s'})`, p);
        if (label === 'library js / abort') await shot('maplib_panel');
        // still failing
        const h0 = rule.hits;
        await F.press('#map-retry', { wait: 400 });
        s = await waitPanel(pg, '地図を読み込めませんでした');
        C.ok(s !== null && rule.hits > h0, `[maplib: ${label}] 再試行 while still failing: asked again (${rule.hits - h0} more request(s)) and the panel returns`);
        // the list still works from here
        await F.press('#map-tolist', { wait: 500 });
        let u = await pg.evaluate(() => ({ open: window.__tw.ui._open, menu: !document.getElementById('menu').classList.contains('hidden'), tab: document.querySelector('#menu .tab.on').dataset.tab, map: !document.getElementById('mapview').classList.contains('hidden') }));
        C.ok(u.open === 'menu' && u.menu && u.tab === 'travel' && !u.map, `[maplib: ${label}] 「一覧からえらぶ」 returns to the fast-travel list`, u);
        await F.press('#travel-list .tquick [data-st="yurakucho"]');
        await F.tripDone();
        let w = await F.where();
        C.ok(/千代田区/.test(w.hudWard) && w.ready && !w.blocked, `[maplib: ${label}] list travel works while the map cannot be loaded (有楽町)`, { hud: w.hudWard + ' ' + w.hudTown });
        // working again
        H.clearFails();
        await F.openMenu('travel');
        await F.press('#travel-map');
        let ready = true;
        try { await F.mapReady(90000); } catch (e) { ready = false; }
        p = await mapPanel(pg);
        const m = ready ? await F.mapState() : null, me = await pg.evaluate(() => !!document.querySelector('#map-canvas .map-me'));
        C.ok(ready && !p.open && p.lib === 'object' && p.canvases === 1 && m && m.map && me, `[maplib: ${label}] once it can be loaded again the map opens normally`, { p, zoom: m && m.zoom });
        const dup = H.reqLog.filter((r) => /^\/js\//.test(r.path) && !/mapview|mapstyle/.test(r.path) && r.query !== (process.env.VQ || 'v=5')).map((r) => r.path + '?' + r.query);
        C.ok(dup.length === 0, `[maplib: ${label}] no game module was requested under a second address (one instance each)`, dup.slice(0, 5));
        await F.closeMap();
      } catch (e) { C.ok(false, `[maplib: ${label}] exception: ` + e.message.slice(0, 300)); try { await shot('maplib_FATAL'); } catch (e2) { /* */ } }
      await finish(H, 'maplib: ' + label);
    }
  }

  // ------------------------------------------------------------------ F. 全体地図 open, tiles stop coming
  if (want('maptile')) {
    const H = await newH(), pg = H.page, F = flows(H, mobile), shot = shotOf(H);
    const note = () => pg.evaluate(() => { const n = document.getElementById('map-note'); return { open: !n.classList.contains('hidden'), text: document.getElementById('map-note-text').textContent, retry: document.getElementById('map-note-retry').offsetParent !== null }; });
    try {
      await H.boot('autostart=1&nosave=1&q=low&plateau=0'); await H.settle(120000, 3);
      await F.openMapFromMenu(); await F.mapIdle();
      H.fail(OSM, 'abort');
      await pg.evaluate(() => window.__tw.ui.mapView.map.jumpTo({ center: [139.3389, 35.6556], zoom: 13.5 }));     // 八王子: nothing of it is loaded
      let seen = true; const t0 = Date.now();
      try { await pg.waitForFunction(() => !document.getElementById('map-note').classList.contains('hidden'), null, { timeout: 60000 }); } catch (e) { seen = false; }
      let n = await note();
      C.ok(seen && /地図データを取得できませんでした/.test(n.text) && n.retry, `[maptile] tiles unreachable with the map open: the note 「地図データを取得できませんでした…」 with 「再試行」 appears (${((Date.now() - t0) / 1000).toFixed(1)} s)`, n);
      await shot('maptile_note');
      const m = await F.mapState(), nst = await pg.evaluate(() => window.__tw.ui.mapView.map.queryRenderedFeatures({ layers: ['st'] }).length);
      C.ok(m && m.map && nst > 0 && !(await mapPanel(pg)).open, `[maptile] the map stays usable: ${nst} station symbols are still drawn, no blocking panel`, m && { zoom: m.zoom, center: m.center });
      // a station can still be chosen and travelled to?  (the trip itself needs tiles: only the choice is checked here)
      H.clearFails();
      await F.press('#map-note-retry', { wait: 500 });
      await F.mapIdle();
      n = await note();
      const tiles = await pg.evaluate(() => { const map = window.__tw.ui.mapView.map; return map.areTilesLoaded(); });
      C.ok(!n.open && tiles, '[maptile] network back + 再試行: the note goes and the tiles arrive', n);
      // tiles that never answer: after 25 s the "slow" note, gone by itself once they arrive
      const hang = H.fail(OSM, 'hang');
      await pg.evaluate(() => window.__tw.ui.mapView.map.jumpTo({ center: [139.4094, 35.6979], zoom: 13.5 }));     // 立川
      const t1 = Date.now(); seen = true;
      try { await pg.waitForFunction(() => !document.getElementById('map-note').classList.contains('hidden'), null, { timeout: 60000 }); } catch (e) { seen = false; }
      n = await note(); const tSlow = (Date.now() - t1) / 1000;
      C.ok(seen && /時間がかかっています/.test(n.text) && n.retry && tSlow > 20 && tSlow < 40, `[maptile] tiles that never answer: 「地図の読み込みに時間がかかっています」 after ${tSlow.toFixed(1)} s`, n);
      // 再試行 while they are still stalled must do no harm (MapLibre does not ask twice for a tile that is on its way)
      await F.press('#map-note-retry', { wait: 800 });
      n = await note();
      C.ok(!n.open && !(await mapPanel(pg)).open, '[maptile] 再試行 while the tiles are still stalled: the note closes, nothing breaks', n);
      H.clearFails();                         // the stalled answers arrive at last
      await F.mapIdle();
      n = await note();
      C.ok(!n.open && await pg.evaluate(() => window.__tw.ui.mapView.map.areTilesLoaded()), '[maptile] when the late answers arrive the map completes by itself and no note is left', { n, hung: hang.hits });
      // stalled once more; this time the note is left alone and must go by itself when the tiles arrive
      H.fail(OSM, 'hang');
      await pg.evaluate(() => window.__tw.ui.mapView.map.jumpTo({ center: [139.5600, 35.7030], zoom: 13.5 }));     // 三鷹
      seen = true;
      try { await pg.waitForFunction(() => !document.getElementById('map-note').classList.contains('hidden'), null, { timeout: 60000 }); } catch (e) { seen = false; }
      H.clearFails();
      let gone = true;
      try { await pg.waitForFunction(() => document.getElementById('map-note').classList.contains('hidden'), null, { timeout: 30000 }); } catch (e) { gone = false; }
      C.ok(seen && gone, '[maptile] the 「時間がかかっています」 note goes by itself as soon as map data arrives (README)');
      // stalled connections that die instead: the error note, and 再試行 then loads the tiles
      H.fail(OSM, 'hang');
      await pg.evaluate(() => window.__tw.ui.mapView.map.jumpTo({ center: [139.4460, 35.5420], zoom: 13.5 }));     // 町田
      await pg.waitForTimeout(3000);
      H.clearFails('abort');
      seen = true;
      try { await pg.waitForFunction(() => !document.getElementById('map-note').classList.contains('hidden') && /取得できませんでした/.test(document.getElementById('map-note-text').textContent), null, { timeout: 30000 }); } catch (e) { seen = false; }
      await F.press('#map-note-retry', { wait: 500 });
      await F.mapIdle();
      n = await note();
      C.ok(seen && !n.open && await pg.evaluate(() => window.__tw.ui.mapView.map.areTilesLoaded()), '[maptile] stalled connections that end in an error: the error note appears, 再試行 loads the tiles', n);
      await F.closeMap();
    } catch (e) { C.ok(false, '[maptile] exception: ' + e.message.slice(0, 300)); try { await shot('maptile_FATAL'); } catch (e2) { /* */ } }
    await finish(H, 'maptile');
  }

  // ------------------------------------------------------------------ G. 全体地図: no second WebGL context to be had
  if (want('mapgl')) {
    const NOGL = HELPERS + `;(() => { const o = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...r) { if (window.__noMapGL && /webgl/.test(t) && this.closest && this.closest('#map-canvas')) return null; return o.call(this, t, ...r); }; })();`;
    const H = await start({ mobile, init: NOGL, viewport: mobile ? undefined : { width: 960, height: 540 } }), pg = H.page, F = flows(H, mobile), shot = shotOf(H);
    try {
      await H.boot('autostart=1&nosave=1&q=low&plateau=0'); await H.settle(120000, 3);
      await pg.evaluate(() => { window.__noMapGL = true; });
      await F.openMenu('travel');
      await F.press('#travel-map');
      const s = await waitPanel(pg, 'この端末では地図を表示できません'), p = await mapPanel(pg);
      C.ok(s !== null && p.open && p.tolist && /一覧/.test(p.msg), `[mapgl] no WebGL for the map: the panel 「この端末では地図を表示できません」 with 「一覧からえらぶ」 appears (${s === null ? 'never' : s.toFixed(1) + ' s'})`, p);
      await shot('mapgl_panel');
      await pg.evaluate(() => { window.__noMapGL = false; });
      if (p.retry) { await F.press('#map-retry', { wait: 400 }); let ready = true; try { await F.mapReady(90000); } catch (e) { ready = false; } C.ok(ready && !(await mapPanel(pg)).open, '[mapgl] 再試行 once a context can be had: the map opens'); await F.closeMap(); }
      else { await F.press('#map-tolist', { wait: 500 }); const u = await pg.evaluate(() => window.__tw.ui._open); C.ok(u === 'menu', '[mapgl] 「一覧からえらぶ」 returns to the list', u); await pg.keyboard.press('Escape'); }
      await pg.waitForTimeout(600);
      const w = await F.where();
      C.ok(!w.paused && !w.noRender && w.gl.length === 1, '[mapgl] afterwards the game runs on with one WebGL context', { paused: w.paused, noRender: w.noRender, gl: w.gl });
    } catch (e) { C.ok(false, '[mapgl] exception: ' + e.message.slice(0, 300)); try { await shot('mapgl_FATAL'); } catch (e2) { /* */ } }
    await finish(H, 'mapgl');
  }

  const r = C.done();
  fs.writeFileSync(path.join(GATE, 'out', `fail_${mode}${only.length ? '_' + only.join('-') : ''}.json`), JSON.stringify(r, null, 1));
  process.exit(r.fail ? 1 : 0);
})();
