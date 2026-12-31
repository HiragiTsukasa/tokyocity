// Fast travel through the full-screen map of Tokyo, with real taps / clicks.
// usage: node t_map.js mobile|desktop [q]
const fs = require('fs'), path = require('path');
const { start, checker, GATE } = require('./g.js');
const { flows, HELPERS } = require('./flows.js');
const mode = process.argv[2] || 'mobile', mobile = mode === 'mobile', q = process.argv[3] || 'low';
const ONLY = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : null;
(async () => {
  const { look } = await import('./land.mjs');
  const H = await start({ mobile, init: HELPERS });
  const C = checker('map-travel-' + mode);
  const pg = H.page, F = flows(H, mobile);
  const shot = (n) => H.shot(path.join(GATE, 'shots', `map_${mode}_${n}.png`));
  const out = { cases: [] };
  const standOK = (w) => !w.blocked && w.pushed < 0.02 && !w.water && w.inGen === 0 && w.depthReal < 0.75 && w.rail >= 4 && !w.lane && w.free.n >= 5 && !!w.ward && w.gl.length === 1 && !w.busy && !w.paused && !w.noRender && w.open === null && !w.fade;
  const brief = (w) => ({ hud: w.hudWard + ' ' + w.hudTown, lonlat: [w.lon, w.lat], rail: w.rail, lane: w.lane, free: w.free, pushed: w.pushed, inGen: w.inGen, depthReal: w.depthReal, water: w.water, cam: [w.cam, w.camWant], gl: w.gl });
  const metres = (a, b) => pg.evaluate(async ([a, b]) => { const g = await window.__gate.geo(), p = g.lonLatToWorld(a[0], a[1]), q2 = g.lonLatToWorld(b[0], b[1]); return Math.hypot(p.x - q2.x, p.z - q2.z); }, [a, b]);
  const visited = () => pg.evaluate(() => ({ st: [...window.__tw.save.stations], lm: [...window.__tw.save.landmarks] }));
  /** one destination chosen on the map: view → tap → read the sheet → go (or be refused) */
  async function pick(c) {
    if (ONLY && !ONLY.has(c.id)) return null;
    const rec = { id: c.id, tap: [c.lon, c.lat] };
    try {
      if ((await F.ui()).open !== 'map') { if (c.via === 'minimap') await F.openMapFromMinimap(); else await F.openMapFromMenu(); }
      await F.mapJump(c.vlon != null ? c.vlon : c.lon, c.vlat != null ? c.vlat : c.lat, c.zoom || 15.2);
      const vis0 = await visited(), before = await F.where();
      if (c.hold) {
        const p = await F.mapPx(c.lon, c.lat);
        if (mobile) { await H.touch('touchStart', [[p.x, p.y]]); await pg.waitForTimeout(750); await H.touch('touchEnd', []); }
        else { await pg.mouse.click(p.x, p.y, { button: 'right' }); }
        await pg.waitForFunction(() => !!window.__tw.ui.mapView.sel, null, { timeout: 5000 });
        await pg.waitForTimeout(1500); await F.mapIdle();
      } else await F.mapTap(c.lon, c.lat);
      const s = rec.sheet = await F.sheet(), st = await F.mapState();
      rec.sel = st.sel;
      await shot(c.id + '_sheet');
      // what the map data says about the point, looked up without the game
      const ind = c.kind === 'point' ? await look(c.lon, c.lat) : null;
      rec.independent = ind;
      if (c.kind === 'station') {
        C.ok(s.shown && /^駅/.test(s.kind) && s.title === c.title && !s.disabled && s.go === 'ここへ移動', `[${c.id}] the sheet shows the station ${c.title}`, s);
        C.ok(c.where ? s.where.includes(c.where) : true, `[${c.id}] 所在地 names ${c.where}`, s.where);
      } else if (c.kind === 'landmark') {
        C.ok(s.shown && /^主要スポット/.test(s.kind) && s.title === c.title && !s.disabled, `[${c.id}] the sheet shows the landmark ${c.title}`, s);
      } else if (c.expect === 'outside') {
        C.ok(s.shown && s.title === '東京都の外です' && s.disabled && s.go === 'ここへは移動できません' && /23 区と多摩地域（53 区市町村）/.test(s.note), `[${c.id}] a point outside Tokyo is refused with an explanation`, s);
        C.ok(ind.ward === null, `[${c.id}] independent: the point is outside every municipality of Tokyo`, ind);
      } else if (c.expect === 'nowhere') {
        C.ok(s.shown && s.disabled && s.go === 'ここへは移動できません' && /水の上で、まわりに歩ける場所が見つかりません/.test(s.note), `[${c.id}] open water far from land is refused with an explanation`, s);
        C.ok(ind.water && (ind.wayInTokyo === null || ind.wayInTokyo > 700), `[${c.id}] independent: water, no walkable way inside Tokyo within 700 m`, ind);
      } else if (c.expect === 'water') {
        const m = /近くの歩ける場所（約 ([\d.]+) (m|km)先）へ移動します/.exec(s.note || '');
        const said = m ? +m[1] * (m[2] === 'km' ? 1000 : 1) : null;
        C.ok(s.shown && !s.disabled && /^ここは水の上です/.test(s.note) && said != null, `[${c.id}] water near land: the sheet says where the trip will end`, s);
        C.ok(ind.water && said != null && Math.abs(said - ind.wayInTokyo) <= 12, `[${c.id}] independent: water, nearest walkable way ${ind.wayInTokyo} m (sheet: ${said} m)`, ind);
        rec.said = said;
      } else {
        C.ok(s.shown && /^えらんだ地点/.test(s.kind) && !s.disabled && s.go === 'ここへ移動' && s.title.startsWith(ind.ward || '?') && /最寄り駅/.test(s.near), `[${c.id}] the sheet names the place (${s.title}) and the nearest station`, s);
        if (c.noNote) C.ok(!s.note, `[${c.id}] no remark for a point on land`, s.note);
      }
      if (s.disabled) {
        // the button is dead: pressing it changes nothing
        await F.press('#ms-go', { wait: 600 });
        const u = await F.ui(), after = await F.where();
        C.ok(u.open === 'map' && !u.busy && Math.hypot(after.x - before.x, after.z - before.z) < 0.01, `[${c.id}] 「ここへは移動できません」 does nothing when pressed`, u);
        await F.press('#ms-close');
        const s2 = await F.sheet();
        C.ok(!s2.shown && !(await F.mapState()).sel, `[${c.id}] × puts the choice away`);
        out.cases.push(rec);
        return rec;
      }
      const t0 = Date.now();
      await F.press('#ms-go', { wait: 60 });
      const fadeTxt = await pg.evaluate(() => document.getElementById('fade-text').textContent);
      rec.fadeText = fadeTxt;
      rec.ms = await F.tripDone(300000);
      const w = rec.where = await F.where(), toasts = rec.toasts = await F.toasts(), vis1 = await visited();
      const moved = rec.moved = +(await metres([c.lon, c.lat], [w.lon, w.lat])).toFixed(1);
      await pg.waitForTimeout(500);
      await shot(c.id + '_arrived');
      C.ok(standOK(w), `[${c.id}] arrived on free ground that can be walked away from (${w.hudWard} ${w.hudTown}, ${moved} m from the tapped point, ${Math.round((Date.now() - t0) / 100) / 10} s)`, brief(w));
      if (c.kind === 'station') {
        const d = await pg.evaluate((id) => { const G = window.__tw, s2 = G.rail.byId(id), p = G.player.pos; return { d: Math.hypot(s2.x - p.x, s2.z - p.z), board: G.ui.nearStation ? G.ui.nearStation.id : null, vis: G.save.hasStation(id) }; }, c.station);
        C.ok(d.d < 260 && d.board === c.station && d.vis && toasts.some((t) => t.includes(c.title)), `[${c.id}] ${Math.round(d.d)} m from the station, 乗車 offered, marked visited, toast shown`, { d, toasts });
      } else if (c.kind === 'landmark') {
        C.ok(moved < 200 && vis1.lm.includes(c.landmark) && toasts.some((t) => t.includes(c.title)), `[${c.id}] at the landmark, marked visited, toast shown`, { moved, toasts });
      } else {
        const far = toasts.find((t) => /はなれた歩ける場所に到着しました/.test(t));
        C.ok(moved > 50 ? !!far : !far, `[${c.id}] ${moved > 50 ? 'the player is told that the trip ended ' + Math.round(moved) + ' m away' : 'no remark: the trip ended at the point'}`, toasts);
        if (far) { const m = /約 ([\d.]+) (m|km)/.exec(far); const said = m ? +m[1] * (m[2] === 'km' ? 1000 : 1) : -1; C.ok(Math.abs(said - moved) <= Math.max(6, moved * 0.06), `[${c.id}] the distance in the toast (${said} m) is the real one (${moved} m)`); }
        { const hudName = w.hudWard === '東京都' ? w.hudTown : w.hudWard + ' ' + w.hudTown; rec.hudName = hudName; C.ok(toasts.some((t) => t.replace('ファストトラベル', '') === hudName), `[${c.id}] the toast names the place of arrival as the HUD does (${hudName})`, { toasts, hud: w.hudWard + ' ' + w.hudTown }); }
        C.ok(vis1.st.length === vis0.st.length && vis1.lm.length === vis0.lm.length, `[${c.id}] a free point marks nothing as visited`);
        if (c.maxMoved != null) C.ok(moved <= c.maxMoved, `[${c.id}] ended within ${c.maxMoved} m of the tapped point`, moved);
        if (c.expect === 'water') C.ok(Math.abs(moved - rec.said) <= 45, `[${c.id}] ended about where the sheet said (${rec.said} m announced, ${moved} m real)`);
        if (moved <= 30 && s.title !== rec.hudName) C.note(`[${c.id}] place name on the map sheet differs from the HUD`, { sheet: s.title, hud: w.hudWard + ' ' + w.hudTown });
      }
      if (c.after) await c.after(rec, w);
    } catch (e) { C.ok(false, `[${c.id}] exception: ${e.message.slice(0, 300)}`); try { await shot(c.id + '_FATAL'); } catch (e2) { /* */ } rec.error = e.message; try { if ((await F.ui()).open === 'map') await F.closeMap(); } catch (e3) { /* */ } }
    out.cases.push(rec);
    return rec;
  }
  try {
    await H.boot('autostart=1&nosave=1&q=' + q);
    await H.settle(120000, 3);
    const glib0 = await pg.evaluate(() => ({ lib: typeof window.maplibregl, css: !!document.querySelector('link[data-maplibre]'), gl: window.__glLive(), workers: window.__workers.filter((w) => w.alive).map((w) => w.url) }));
    C.ok(glib0.lib === 'undefined' && !glib0.css && glib0.gl.length === 1 && glib0.workers.length === 5, 'before the map is opened: no map library, one WebGL context, five workers (map tiles, elevation, cells, helper, real buildings)', glib0);
    const n0 = H.reqLog.length;
    // ---- points taken from the loaded world around the start (丸の内): the carriageway of a main road, the inside of a big building
    const near = await pg.evaluate(async () => {
      const G = window.__tw, w = G.world, geo = await window.__gate.geo(), p = G.player.pos, g = window.__gate;
      let road = null, bd = 1e9;
      for (const c of w.cells.values()) for (const r of c.roads) {
        if (r.tunnel || r.elev || r.bridge || !['trunk', 'primary', 'secondary'].includes(r.cls) || r.width < 9) continue;
        const a = r.pts;
        for (let i = 0; i + 3 < a.length; i += 2) { const mx = (a[i] + a[i + 2]) / 2, mz = (a[i + 1] + a[i + 3]) / 2, d = Math.hypot(mx - p.x, mz - p.z), len = Math.hypot(a[i + 2] - a[i], a[i + 3] - a[i + 1]); if (len < 24 || d < 70 || d > 240 || g.railDist(mx, mz) < 30) continue; if (d < bd) { bd = d; road = { x: mx, z: mz, cls: r.cls, w: +r.width.toFixed(1), name: r.name || '' }; } }
      }
      let big = null;
      for (const c of w.cells.values()) for (const b of c.buildings) {
        const d = Math.hypot(b.cx - p.x, b.cz - p.z);
        if (d > 240 || b.minH >= 2.4 || b.area < 2500) continue;
        const inside = b.pass ? G.plateau.footAt(b.cx, b.cz) && g.depthReal(b.cx, b.cz) >= 3 : g.inGen(b.cx, b.cz) > 12;
        if (inside && (!big || b.area > big.area)) big = { x: b.cx, z: b.cz, area: Math.round(b.area), h: +b.h.toFixed(0), real: !!b.pass };
      }
      const ll = (o) => (o ? Object.assign(o, geo.worldToLonLat(o.x, o.z)) : null);
      return { road: ll(road), big: ll(big) };
    });
    C.note('points taken from the loaded world', near);
    // ---- 1. open from the menu: the map library arrives only now
    await F.openMenu('travel');
    await shot('0_menu');
    await F.press('#travel-map');
    await F.mapReady();
    const mapReqs = H.reqLog.slice(n0).map((r) => r.path + (r.query ? '?' + r.query : ''));
    out.mapReqs = mapReqs;
    C.ok(['/js/mapview.js?' + (process.env.VQ || 'v=11'), '/js/mapstyle.js?' + (process.env.VQ || 'v=11'), '/lib/maplibre/maplibre-gl.js?' + (process.env.VQ || 'v=11'), '/lib/maplibre/maplibre-gl.css?' + (process.env.VQ || 'v=11')].every((u) => mapReqs.includes(u)) && mapReqs.every((u) => /\?v=9$/.test(u)), 'opening the map fetches its two modules, the library and its style sheet, all with ?' + (process.env.VQ || 'v=11'), mapReqs);
    let st = await F.mapState(), ui = await F.ui();
    const here = await pg.evaluate(async () => { const G = window.__tw, g = await window.__gate.geo(), ll = g.worldToLonLat(G.player.pos.x, G.player.pos.z), mv = G.ui.mapView; const me = document.querySelector('.map-me'); const r = me && me.getBoundingClientRect(); const pp = mv.map.project([ll.lon, ll.lat]), cr = mv.map.getContainer().getBoundingClientRect(); return { ll, me: r ? [r.left + r.width / 2 - cr.left, r.top + r.height / 2 - cr.top] : null, at: [pp.x, pp.y], gl: window.__glLive(), workers: window.__workers.filter((w) => w.alive).length, attrib: document.getElementById('map-attrib').textContent.trim(), attribShown: document.getElementById('map-attrib').getBoundingClientRect().height > 0, title: (document.querySelector('#mapview .map-top') || {}).textContent.trim().replace(/\s+/g, ' ') }; });
    C.ok(ui.open === 'map' && ui.paused && ui.noRender, 'the game is paused and the 3D view is not drawn while the map is up', ui);
    C.ok(st.map && Math.abs(st.zoom - 12.8) < 0.01 && Math.abs(st.center[0] - here.ll.lon) < 1e-4 && Math.abs(st.center[1] - here.ll.lat) < 1e-4, 'the map opens on the player at zoom 12.8', st);
    C.ok(here.me && Math.hypot(here.me[0] - here.at[0], here.me[1] - here.at[1]) < 3, 'the 現在地 marker stands where the player is', here);
    C.ok(here.gl.length === 2, 'two WebGL contexts while the map is up (game + map)', here.gl);
    C.ok(/© OpenStreetMap contributors/.test(here.attrib) && /OpenMapTiles/.test(here.attrib) && /OpenFreeMap/.test(here.attrib) && here.attribShown, 'the credits of the map data are on the map', here.attrib);
    await shot('1_open');
    // ---- gestures
    if (mobile) {
      const c0 = (await F.mapState()).center;
      await H.drag(200, 400, 120, 330, 8, 20);
      await F.mapIdle();
      st = await F.mapState();
      C.ok(Math.hypot(st.center[0] - c0[0], st.center[1] - c0[1]) > 0.002 && !st.sel, 'one finger drags the map and chooses nothing', { from: c0, to: st.center });
      const z0 = st.zoom;
      await H.pinch(195, 400, 80, 220, 10, 20);
      await pg.waitForTimeout(600); await F.mapIdle();
      st = await F.mapState();
      C.ok(st.zoom > z0 + 0.8 && !st.sel, 'two fingers apart zoom the map in', { from: z0, to: st.zoom });
      const z1 = st.zoom;
      await H.tap(195, 420); await pg.waitForTimeout(90); await H.tap(195, 420);
      await pg.waitForTimeout(1200); await F.mapIdle();
      st = await F.mapState();
      const sh = await F.sheet();
      C.ok(st.zoom > z1 + 0.7 && !st.sel && !sh.shown, 'a double tap zooms in and leaves nothing chosen', { from: z1, to: st.zoom, sel: st.sel, sheet: sh.shown });
    } else {
      const c0 = (await F.mapState()).center;
      await pg.mouse.move(640, 400); await pg.mouse.down(); await pg.mouse.move(560, 340, { steps: 8 }); await pg.mouse.up();
      await F.mapIdle();
      st = await F.mapState();
      C.ok(Math.hypot(st.center[0] - c0[0], st.center[1] - c0[1]) > 0.002 && !st.sel, 'dragging with the mouse moves the map and chooses nothing', { from: c0, to: st.center });
      const z0 = st.zoom;
      await pg.mouse.move(640, 400); for (let i = 0; i < 4; i++) { await pg.mouse.wheel(0, -240); await pg.waitForTimeout(120); }
      await pg.waitForTimeout(900); await F.mapIdle();
      st = await F.mapState();
      C.ok(st.zoom > z0 + 0.5 && !st.sel, 'the wheel zooms the map in', { from: z0, to: st.zoom });
      const z1 = st.zoom;
      await pg.mouse.dblclick(640, 420);
      await pg.waitForTimeout(1200); await F.mapIdle();
      st = await F.mapState();
      const sh = await F.sheet();
      C.ok(st.zoom > z1 + 0.7 && !st.sel && !sh.shown, 'a double click zooms in and leaves nothing chosen', { from: z1, to: st.zoom, sel: st.sel, sheet: sh.shown });
    }
    const zb = (await F.mapState()).zoom;
    await F.press('#map-zout', { wait: 600 }); await F.mapIdle();
    const zc = (await F.mapState()).zoom;
    await F.press('#map-zin', { wait: 600 }); await F.mapIdle();
    const zd = (await F.mapState()).zoom;
    C.ok(Math.abs(zc - (zb - 1)) < 0.02 && Math.abs(zd - zb) < 0.02, 'the − and ＋ buttons change the zoom by one level', [zb, zc, zd]);
    await F.mapJump(139.60, 35.70, 10);
    await shot('2_wide');
    await F.press('#map-here', { wait: 1200 }); await F.mapIdle();
    st = await F.mapState();
    C.ok(Math.abs(st.center[0] - here.ll.lon) < 3e-3 && Math.abs(st.center[1] - here.ll.lat) < 3e-3 && st.zoom >= 15 - 0.01, '現在地 brings the map back to the player at street level', st);
    // ---- destinations
    const cases = [];
    if (near.road) cases.push({ id: 'road', kind: 'point', lon: near.road.lon, lat: near.road.lat, zoom: 16.4, maxMoved: near.road.w / 2 + 14, after: async (rec, w) => { C.ok(!w.lane && rec.moved >= 0.5, `[road] not standing on the carriageway of ${near.road.cls} ${near.road.name} (${near.road.w} m wide): moved ${rec.moved} m to the side`); } });
    if (near.big) cases.push({ id: 'building', kind: 'point', lon: near.big.lon, lat: near.big.lat, zoom: 16, after: async (rec, w) => { C.ok(w.inGen === 0 && w.depthReal < 0.75 && rec.moved > 8, `[building] tapped the middle of a ${near.big.area} m² building (${near.big.real ? 'real model' : 'generated'}): ended outside it, ${rec.moved} m away`); } });
    cases.push({ id: 'rail', kind: 'point', lon: 139.7671, lat: 35.6812, zoom: 16.2, after: async (rec, w) => { C.ok(w.rail >= 6, `[rail] tapped the platforms of 東京駅: ended ${w.rail} m from the nearest track (${rec.moved} m from the tap)`); } });
    cases.push({ id: 'station', kind: 'station', station: 'nakano', title: '中野駅', where: '中野区', lon: 139.665536, lat: 35.705829, zoom: 14.6, via: 'minimap' });
    cases.push({ id: 'landmark', kind: 'landmark', landmark: 'tokyo-tower', title: '東京タワー', lon: 139.746123, lat: 35.658349, zoom: 14.6 });
    cases.push({ id: 'water', kind: 'point', expect: 'water', lon: 139.766, lat: 35.624, zoom: 15 });
    cases.push({ id: 'bay', kind: 'point', expect: 'nowhere', lon: 139.86, lat: 35.63, zoom: 14.6 });
    cases.push({ id: 'outside', kind: 'point', expect: 'outside', lon: 139.622, lat: 35.466, zoom: 14.6 });
    cases.push({ id: 'park', kind: 'point', lon: 139.6955, lat: 35.6712, zoom: 16, hold: true, noNote: true, maxMoved: 50 });
    cases.push({ id: 'house', kind: 'point', lon: 139.6530, lat: 35.6465, zoom: 16.4, noNote: true, maxMoved: 60 });
    cases.push({ id: 'mountain', kind: 'point', lon: 139.15, lat: 35.726, zoom: 14.6 });
    for (const c of cases) {
      if (!mobile && !['road', 'building', 'station', 'water', 'bay', 'outside', 'park'].includes(c.id)) continue;
      await pick(c);
    }
    // ---- closing: Esc on a PC puts the choice away first; × hands the game back
    await F.openMapFromMenu();
    await F.mapJump(139.70, 35.69, 14.6);
    await F.mapTap(139.70, 35.69);
    if (!mobile) {
      await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);
      let u = await F.ui(), sh = await F.sheet();
      C.ok(u.open === 'map' && !sh.shown, 'Esc puts the chosen point away and keeps the map');
      await pg.keyboard.press('Escape'); await pg.waitForTimeout(500);
      u = await F.ui();
      C.ok(u.open === null && !u.paused && !u.noRender, 'Esc again closes the map and the game goes on', u);
      await F.openMapFromMenu();
      await pg.keyboard.press('KeyM'); await pg.waitForTimeout(500);
      u = await F.ui();
      C.ok(u.open === null && !u.paused, 'M closes the map', u);
      await F.openMapFromMenu();
    }
    // 「一覧」 goes back to the list
    await F.press('#map-back', { wait: 500 });
    ui = await F.ui();
    C.ok(ui.open === 'menu' && ui.paused && !ui.noRender, '「一覧」 leads back to the fast travel list', ui);
    await F.press('#travel-map'); await F.mapReady();
    const pos0 = await F.where();
    await F.closeMap();
    await pg.waitForTimeout(800);
    const end = await pg.evaluate(() => ({ lib: typeof window.maplibregl, script: !!document.querySelector('script[src*="maplibre"]'), gl: window.__glLive(), all: window.__glAll(), workers: window.__workers.filter((w) => w.alive).map((w) => w.url), canvasKids: document.getElementById('map-canvas').childElementCount, hidden: document.getElementById('mapview').classList.contains('hidden') }));
    ui = await F.ui();
    const pos1 = await F.where();
    C.ok(ui.open === null && !ui.paused && !ui.noRender && Math.hypot(pos1.x - pos0.x, pos1.z - pos0.z) < 0.5, '× closes the map: the game goes on where it was', ui);
    C.ok(end.lib === 'undefined' && !end.script && end.gl.length === 1 && end.workers.length === 5 && end.canvasKids === 0 && end.hidden, 'after closing: the library is gone, one WebGL context, the five game workers', end);
    const st2 = await H.stat();
    C.ok(st2.calls > 10, 'the 3D view draws again', { calls: st2.calls });
    await shot('9_closed');
  } catch (e) { C.ok(false, 'exception: ' + e.message.slice(0, 400)); try { await shot('FATAL'); } catch (e2) { /* */ } }
  C.ok(H.log.errors.length === 0, 'no console / page errors', H.log.errors.slice(0, 6));
  C.ok(H.log.warns.length === 0, 'no console warnings', H.log.warns.slice(0, 6));
  C.note('failed requests', H.log.failed.slice(0, 6));
  C.note('network', H.netMB());
  const r = C.done();
  fs.writeFileSync(path.join(GATE, 'out', 'map_' + mode + '.json'), JSON.stringify({ ...r, out }, null, 1));
  await H.close();
  process.exit(r.fail ? 1 : 0);
})();
