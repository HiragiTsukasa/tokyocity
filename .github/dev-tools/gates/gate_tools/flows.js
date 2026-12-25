// UI flows shared by the gate tests: every step goes through the real controls (taps on a phone, clicks on a PC).
const fs = require('fs'), path = require('path');
const HELPERS = fs.readFileSync(path.join(__dirname, 'page_helpers.js'), 'utf8');
function flows(H, mobile) {
  const pg = H.page;
  const F = {
    /** press a control: a real tap (CDP touch) on the phone, a real mouse click on the PC */
    async press(sel, opts = {}) {
      const loc = typeof sel === 'string' ? pg.locator(sel).first() : sel;
      await loc.scrollIntoViewIfNeeded({ timeout: 5000 }).catch(() => {});
      const b = await loc.boundingBox();
      if (!b) throw new Error('not on screen: ' + sel);
      const x = b.x + b.width / 2, y = b.y + b.height / 2;
      if (mobile) await H.tap(x, y); else await pg.mouse.click(x, y);
      await pg.waitForTimeout(opts.wait != null ? opts.wait : 250);
    },
    async pressXY(x, y, wait = 250) { if (mobile) await H.tap(x, y); else await pg.mouse.click(x, y); await pg.waitForTimeout(wait); },
    ui: () => pg.evaluate(() => { const u = window.__tw.ui; return { open: u._open, busy: !!u.busy, paused: !!window.__tw.paused, noRender: !!window.__tw.noRender, near: u.nearStation ? u.nearStation.id : null }; }),
    async openMenu(tab) {
      await F.press('#btn-menu');
      await pg.waitForFunction(() => window.__tw.ui._open === 'menu', null, { timeout: 5000 });
      if (tab) { await F.press(`#menu .tab[data-tab="${tab}"]`); }
    },
    /** wait for a trip to finish (busy went up and came down again). Returns ms. */
    async tripDone(timeout = 240000, startTimeout = 4000) {
      const t0 = Date.now();
      await pg.waitForFunction(() => window.__tw.ui.busy === true, null, { timeout: startTimeout }).catch(() => {});
      await pg.waitForFunction(() => window.__tw.ui.busy === false && !window.__tw.paused && !document.getElementById('fade').classList.contains('on'), null, { timeout });
      await pg.waitForTimeout(700);
      return Date.now() - t0;
    },
    where: () => pg.evaluate(() => window.__gate.where()),
    toasts: () => pg.evaluate(() => window.__gate.toasts()),
    // ---- the map of Tokyo
    async openMapFromMenu() { await F.openMenu('travel'); await F.press('#travel-map'); await F.mapReady(); },
    async openMapFromMinimap() {
      await F.press('#minimap-wrap', { wait: 500 });
      await F.press('#minimap-full');
      await F.mapReady();
    },
    async mapReady(timeout = 90000) {
      await pg.waitForFunction(() => { const u = window.__tw.ui, mv = u.mapView; return u._open === 'map' && mv && mv.map && mv.map.loaded() && mv.map.areTilesLoaded() && !mv.map.isMoving(); }, null, { timeout });
      await pg.waitForTimeout(500);
    },
    async mapIdle(timeout = 90000) {
      await pg.waitForFunction(() => { const mv = window.__tw.ui.mapView; return mv && mv.map && mv.map.loaded() && mv.map.areTilesLoaded() && !mv.map.isMoving() && !mv._stillT; }, null, { timeout });
      await pg.waitForTimeout(450);
      // the sheet has looked up what the street-level tiles know about the chosen point
      await pg.waitForFunction(() => { const mv = window.__tw.ui.mapView, s = mv.sel; return !s || !s.ward || mv.map.getZoom() < 14 || (s.town !== undefined && (s.kind !== 'point' || s.land !== undefined)); }, null, { timeout: 20000 }).catch(() => {});
      await pg.waitForTimeout(250);
    },
    mapState: () => pg.evaluate(() => { const mv = window.__tw.ui.mapView, m = mv && mv.map; if (!m) return { map: false, status: document.getElementById('map-status').textContent.trim().replace(/\s+/g, ' ').slice(0, 120), statusShown: !document.getElementById('map-status').classList.contains('hidden') }; const c = m.getCenter(); return { map: true, zoom: +m.getZoom().toFixed(2), center: [+c.lng.toFixed(5), +c.lat.toFixed(5)], loaded: m.loaded(), tiles: m.areTilesLoaded(), moving: m.isMoving(), sel: mv.sel ? { kind: mv.sel.kind, lon: mv.sel.lon, lat: mv.sel.lat, can: mv.sel.can } : null, note: document.getElementById('map-note').classList.contains('hidden') ? null : document.getElementById('map-note-text').textContent, busyPill: !document.getElementById('map-busy').classList.contains('hidden') }; }),
    /** move the map view by program (a person would drag and pinch) */
    async mapJump(lon, lat, zoom) { await pg.evaluate(([lon, lat, zoom]) => { window.__tw.ui.mapView.map.jumpTo({ center: [lon, lat], zoom }); }, [lon, lat, zoom]); await F.mapIdle(); },
    /** where a lon/lat is on the screen now */
    mapPx: (lon, lat) => pg.evaluate(([lon, lat]) => { const mv = window.__tw.ui.mapView, p = mv.map.project([lon, lat]), r = mv.map.getContainer().getBoundingClientRect(); return { x: r.left + p.x, y: r.top + p.y, w: r.width, h: r.height }; }, [lon, lat]),
    /** real tap / click on the map at a lon/lat that is in view */
    async mapTap(lon, lat) {
      const p = await F.mapPx(lon, lat);
      if (p.x < 4 || p.y < 60 || p.x > p.w - 4 || p.y > p.h - 4) throw new Error('point not in view ' + JSON.stringify(p));
      await F.pressXY(p.x, p.y, 200);
      await pg.waitForFunction(() => !!window.__tw.ui.mapView.sel, null, { timeout: 5000 });
      await pg.waitForTimeout(1500);      // the view glides to the pin
      await F.mapIdle();
    },
    sheet: () => pg.evaluate(() => { const q = (s) => { const e = document.querySelector(s); return e ? e.textContent.trim().replace(/\s+/g, ' ') : null; }; const go = document.getElementById('ms-go'); return { shown: !document.getElementById('map-sheet').classList.contains('hidden'), kind: q('#ms-kind'), title: q('#ms-title'), where: q('#ms-where'), near: q('#ms-near'), note: q('#ms-note'), go: go.textContent.trim(), disabled: go.disabled }; }),
    async closeMap() { await F.press('#map-close'); await pg.waitForFunction(() => window.__tw.ui._open === null, null, { timeout: 5000 }); await pg.waitForTimeout(400); },
  };
  return F;
}
module.exports = { flows, HELPERS };
