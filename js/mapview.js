// Fast travel by map: a full-screen, north-up map of all of Tokyo. Tap any point (or a station / landmark symbol),
// read where that is, and travel there. Drawn with MapLibre GL JS (vendored under lib/maplibre/, fetched when the map
// is first opened) from the same OpenFreeMap vector tiles as the 3D world. The map is destroyed again when the view
// closes, so its WebGL context, tile cache and workers do not stay around while walking.
// The style module (js/mapstyle.js) is handed to MapView by the caller instead of being imported here: js/ui.js
// fetches the two modules side by side and can ask again for exactly the one that failed to arrive.
import { CONFIG } from './config.js?v=11';
import { lonLatToWorld, worldToLonLat, lonToTileX, latToTileY, tileXToLon, tileYToLat } from './geo.js?v=11';

const LIB_JS = new URL('../lib/maplibre/maplibre-gl.js?v=11', import.meta.url).href;
const LIB_CSS = new URL('../lib/maplibre/maplibre-gl.css?v=11', import.meta.url).href;
// the camera stays around Tokyo; wide enough to show the whole prefecture on a tall phone screen
const BOUNDS = [[138.15, 34.82], [140.70, 36.56]];
const MIN_ZOOM = 8, MAX_ZOOM = 18.5, START_ZOOM = 12.8;
const PICK_ZOOM = 14.4;      // a point chosen from further out is shown at this zoom (street level, town names loaded)
const TAP_PX = 10;           // a tap this close to a station / landmark symbol or its name selects it
const HOLD_MS = 500;         // a finger resting this long on the map chooses the point under it (long press)
const SLOW_MS = 25000;       // tiles awaited this long with nothing arriving: say so and offer to ask again
const TOWN_M = 700;          // m, a town label further away than this does not name the point
const LAND_NEAR = 50;        // m, water this close to a walkable way needs no remark
const LAND_FAR = 700;        // m, the furthest a point on water is moved to reach land

/**
 * Metres per degree of longitude (kx) and of latitude (ky) around a point, as the game measures them: taken from
 * js/geo.js and CONFIG.WORLD_SCALE on every call, so the distances and radii of this view are the ones the 3D world
 * uses (the 700 m of the town names, the distance walked to a station) whatever the scale of the world is.
 */
function perDegree(lon, lat) {
  const a = lonLatToWorld(lon, lat), b = lonLatToWorld(lon + 0.01, lat + 0.01), s = 100 / (CONFIG.WORLD_SCALE || 1);
  return { kx: (b.x - a.x) * s, ky: (a.z - b.z) * s };
}
/** Distance in metres between two lon/lat points. */
function metres(lon1, lat1, lon2, lat2) {
  const a = lonLatToWorld(lon1, lat1), b = lonLatToWorld(lon2, lat2);
  return Math.hypot(b.x - a.x, b.z - a.z) / (CONFIG.WORLD_SCALE || 1);
}
const fmtDist = (m) => (m < 995 ? `約 ${Math.max(10, Math.round(m / 10) * 10)} m` : `約 ${(m / 1000).toFixed(m < 9950 ? 1 : 0)} km`);
const stName = (s) => (/駅$/.test(s.name) ? s.name : s.name + '駅');
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

// ---------------------------------------------------------------------------------------------- library
let libP = null, libScript = null;
/** Load MapLibre GL JS (script + style sheet). Rejects when either cannot be fetched; a later call tries again. */
function loadLib() {
  if (libP) return libP;
  const have = () => (window.maplibregl && window.maplibregl.Map ? window.maplibregl : null);
  const added = [];
  const add = (node) => new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('timeout')), 40000);
    node.onload = () => { clearTimeout(t); resolve(); };
    node.onerror = () => { clearTimeout(t); reject(new Error('load failed')); };
    added.push(node);
    document.head.appendChild(node);
  });
  const need = [];
  if (!document.querySelector('link[data-maplibre]')) {
    const css = document.createElement('link');
    css.rel = 'stylesheet'; css.href = LIB_CSS; css.setAttribute('data-maplibre', '');
    need.push(add(css));
  }
  let js = null;
  if (!have()) {
    js = document.createElement('script');
    js.src = LIB_JS; js.async = true;
    need.push(add(js));
  }
  libP = Promise.all(need).then(() => {
    const lib = have();
    if (!lib) throw new Error('maplibre-gl');
    if (js) libScript = js;
    return lib;
  }).catch((e) => {
    // nothing half-loaded stays behind: the next attempt fetches the style sheet and the script afresh
    libP = null;
    for (const n of added) n.remove();
    if (js) { try { delete window.maplibregl; } catch (err) { window.maplibregl = undefined; } }
    throw e;
  });
  return libP;
}

/**
 * Let go of the library when the map closes. MapLibre keeps its tile workers and their message channels for as long
 * as it is loaded (also after map.remove()), so they are stopped and closed here and the library itself is dropped;
 * the next opening loads it again from the browser cache. Nothing of the map stays in memory while walking.
 * held: {workers, ports} = what the library started while the map was built.
 */
function dropLib(held) {
  for (const w of held.workers.splice(0)) { try { w.terminate(); } catch (e) { /* already gone */ } }
  for (const p of held.ports.splice(0)) { try { p.onmessage = null; p.close(); } catch (e) { /* already closed */ } }
  const lib = window.maplibregl;
  try { const u = lib && lib.getWorkerUrl && lib.getWorkerUrl(); if (u && /^blob:/.test(u)) URL.revokeObjectURL(u); } catch (e) { /* nothing to revoke */ }
  try { delete window.maplibregl; } catch (e) { window.maplibregl = undefined; }
  if (libScript) { libScript.remove(); libScript = null; }
  libP = null;
}

export class MapView {
  /** style = the module js/mapstyle.js ({ SRC, buildStyle, boundaryData, drawSymbol, STATION_LAYERS, LANDMARK_LAYERS, WATER_LAYERS }). */
  constructor(G, ui, style) {
    this.G = G; this.ui = ui; this.S = style;
    const root = document.getElementById('mapview'), q = (s) => root.querySelector(s);
    this.el = {
      root, canvas: q('#map-canvas'), top: q('.map-top'), busy: q('#map-busy'), note: q('#map-note'), noteText: q('#map-note-text'), noteRetry: q('#map-note-retry'),
      zin: q('#map-zin'), zout: q('#map-zout'), here: q('#map-here'),
      sheet: q('#map-sheet'), kind: q('#ms-kind'), title: q('#ms-title'), where: q('#ms-where'), near: q('#ms-near'), selNote: q('#ms-note'), go: q('#ms-go'), selClose: q('#ms-close'),
    };
    this.map = null;
    this.isOpen = false;
    this.sel = null;             // the chosen destination: {kind:'point'|'station'|'landmark', lon, lat, x, z, ward, town, land, …}
    this._gen = 0;               // bumped whenever the map is (re)started or closed: late callbacks of an old map are ignored
    this._bounds = null;         // outline of Tokyo (GeoJSON), built once
    this._me = null; this._pin = null; this._here = null;
    this._focusT = 0; this._busyT = 0; this._slowT = 0; this._restT = 0;
    this._held = { workers: [], ports: [] };     // what the library started for this map (see dropLib)
    this._tapT = 0; this._tapPrev = null; this._tapPt = null;      // the last tap that chose something, and what was chosen before it
    this._again = null;          // a finger that came down again right after that tap (see _wire)
    this._press = null; this._holdT = 0;         // the finger on the map now or last, for the long press
    this._stillT = 0;            // running while the map is kept from fetching tiles (see _glide)
    this._netDown = false; this._netSlow = false;      // the note about tiles that do not arrive is up (slow: nothing failed, they are late)
    this._bind();
  }

  _bind() {
    const d = this.el;
    d.canvas.lang = 'ja';
    // map gestures belong to the map alone: the game's touch tracker (window level) never sees them
    d.canvas.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    d.zin.addEventListener('click', () => { if (this.map) this.map.zoomIn({ duration: 260 }); });
    d.zout.addEventListener('click', () => { if (this.map) this.map.zoomOut({ duration: 260 }); });
    d.here.addEventListener('click', () => {
      const map = this.map, h = this._here;
      if (!map || !h) return;
      clearTimeout(this._focusT);
      this._glide({ center: [h.lon, h.lat], zoom: Math.max(map.getZoom(), 15), duration: 700 });
    });
    d.selClose.addEventListener('click', () => this.select(null));
    d.go.addEventListener('click', () => this._go());
    d.noteRetry.addEventListener('click', () => this._retryTiles());
    this._onOnline = () => { if (this.isOpen && this._netDown) this._retryTiles(); };
    this._onResize = () => { if (this.isOpen) this._measure(); };
  }

  // ------------------------------------------------------------------ open / close
  open() {
    if (this.isOpen) return;
    this.isOpen = true;
    window.addEventListener('online', this._onOnline);
    window.addEventListener('resize', this._onResize);
    this._start();
  }

  close() {
    if (!this.isOpen) return;
    this.isOpen = false;
    this._gen++;
    window.removeEventListener('online', this._onOnline);
    window.removeEventListener('resize', this._onResize);
    this._destroy();
    this.select(null);
    this._tapT = 0; this._tapPrev = null; this._again = null; this._press = null;
    this.ui.mapStatus(false, '');
  }

  /** Esc: put the chosen point away first. Returns false when there was nothing to put away. */
  back() {
    if (!this.sel) return false;
    this.select(null);
    return true;
  }

  async _start() {
    const gen = ++this._gen, ui = this.ui;
    this._destroy();
    ui.mapStatus(true, '地図を準備しています…');
    let lib;
    try { lib = await loadLib(); } catch (e) {
      if (gen === this._gen) ui.mapStatus(false, '地図を読み込めませんでした', '通信環境を確認して、もう一度お試しください。一覧からは、これまでどおり行き先をえらべます。');
      return;
    }
    if (gen !== this._gen || !this.isOpen) {
      if (!this.isOpen && !this.map) dropLib(this._held);       // closed while loading: nothing is going to use it
      return;
    }
    try { this._create(lib, gen); } catch (e) {
      this._destroy();
      dropLib(this._held);
      ui.mapStatus(false, 'この端末では地図を表示できません', '地図の描画（WebGL）を開始できませんでした。ほかのタブやアプリを閉じると表示できることがあります。一覧からは、これまでどおり行き先をえらべます。');
      return;
    }
    ui.mapStatus(false, '');
  }

  _create(lib, gen) {
    const pp = this.G.player.pos, here = this._here = worldToLonLat(pp.x, pp.z);
    // note the workers and message channels the library starts while the map is built (see dropLib)
    const NW = window.Worker, NC = window.MessageChannel, held = this._held;
    if (NW) {
      window.Worker = function (url, opts) { const w = new NW(url, opts); held.workers.push(w); return w; };
      window.Worker.prototype = NW.prototype;
    }
    if (NC) {
      window.MessageChannel = function () { const c = new NC(); held.ports.push(c.port1, c.port2); return c; };
      window.MessageChannel.prototype = NC.prototype;
    }
    let map;
    try { map = this.map = this._build(lib, here); } finally {
      if (NW) window.Worker = NW;
      if (NC) window.MessageChannel = NC;
    }
    this._wire(lib, map, gen, here);
  }

  _build(lib, here) {
    return new lib.Map({
      container: this.el.canvas,
      style: this.S.buildStyle(this._data()),
      center: [here.lon, here.lat], zoom: START_ZOOM, minZoom: MIN_ZOOM, maxZoom: MAX_ZOOM, maxBounds: BOUNDS,
      attributionControl: false,        // the credits are a fixed line of this view (#map-attrib), always visible
      dragRotate: false, pitchWithRotate: false, touchPitch: false, rollEnabled: false, boxZoom: false,   // north-up, flat
      renderWorldCopies: false, refreshExpiredTiles: false, fadeDuration: 150, maxTileCacheSize: 24,
      pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
      canvasContextAttributes: { antialias: false, powerPreference: 'default', failIfMajorPerformanceCaveat: false },
      locale: { 'Map.Title': '東京の地図' },
    });
  }

  _wire(lib, map, gen, here) {
    const G = this.G, d = this.el;
    const live = () => this.map === map && gen === this._gen;
    map.touchZoomRotate.disableRotation();
    map.keyboard.disableRotation();
    map.on('styleimagemissing', (e) => {
      if (!live() || map.hasImage(e.id)) return;
      const img = this.S.drawSymbol(e.id);
      if (img) map.addImage(e.id, { width: img.width, height: img.height, data: img.data }, { pixelRatio: img.pixelRatio });
    });
    map.on('error', (e) => {
      if (!live()) return;
      const err = e && e.error;
      if (err && err.name === 'AbortError') return;
      // tiles or their index could not be fetched: the map stays usable with what it has (stations, borders, cached tiles)
      if ((e && (e.sourceId || e.tile)) || (err && (err.status != null || err instanceof TypeError))) this._netFail();
      else console.error('[map]', err || e);
    });
    map.on('webglcontextlost', () => {
      if (!live()) return;
      this._gen++;
      this._destroy();
      this.select(null);
      this.ui.mapStatus(false, '地図の表示が中断されました', '「再試行」でもう一度表示できます。一覧からは、これまでどおり行き先をえらべます。');
    });
    map.on('click', (e) => {
      if (!live()) return;
      const pr = this._press;
      if (pr && pr.picked && performance.now() - pr.end < 700) return;      // the click that ends a long press: its point is chosen already
      this._tap(e);
    });
    map.on('contextmenu', (e) => {       // right click, and the long-press event of the browsers that have one
      if (!live()) return;
      const pr = this._press;
      if (pr && !pr.end) { if (pr.picked) return; pr.picked = true; clearTimeout(this._holdT); }
      this._tap(e);
    });
    // A tap that turns out to be the first half of a zoom gesture chose nothing: the choice is put back to what it
    // was before. Double click / double tap zoom in; tap, touch again and slide zooms with one finger.
    const untap = (late) => {
      clearTimeout(this._focusT);
      if (!this._tapT || (!late && performance.now() - this._tapT > 650)) return;
      this._tapT = 0;
      this.select(this._tapPrev, true);
    };
    map.on('dblclick', () => { if (live()) untap(); });
    map.on('touchstart', (e) => {
      if (!live()) return;
      const t = e && e.originalEvent && e.originalEvent.touches, one = !!t && t.length === 1;
      // a finger that comes down again right after a tap: wait and see what it does before moving the map to the pin
      this._again = one && this._tapT && performance.now() - this._tapT < 600 ? { moved: false } : null;
      if (this._again) clearTimeout(this._focusT);
      // long press: a finger that rests on the map chooses the point under it (not every browser has an event for this)
      clearTimeout(this._holdT);
      if (!one || !e.point) { if (this._press) this._press.end = this._press.end || performance.now(); return; }
      const pr = this._press = { x: e.point.x, y: e.point.y, picked: false, end: 0 };
      this._holdT = setTimeout(() => {
        if (!live() || this._press !== pr || pr.end || pr.picked) return;
        pr.picked = true;
        this._tap({ point: { x: pr.x, y: pr.y }, lngLat: map.unproject([pr.x, pr.y]) });
      }, HOLD_MS);
    });
    map.on('touchmove', (e) => {
      const pr = this._press;
      if (pr && !pr.picked && e && e.point && Math.hypot(e.point.x - pr.x, e.point.y - pr.y) > 10) clearTimeout(this._holdT);
    });
    const lift = () => {
      clearTimeout(this._holdT);
      if (this._press && !this._press.end) this._press.end = performance.now();
    };
    map.on('touchcancel', lift);
    map.on('touchend', () => {
      lift();
      const a = this._again;
      this._again = null;
      // it was lifted again without moving the map (a double tap is undone just below): the pin is brought into view after all
      if (live() && a && !a.moved && this._tapT && this.sel) { clearTimeout(this._focusT); this._focusT = setTimeout(() => this._focus(), 300); }
    });
    map.on('moveend', () => { if (live() && this._stillT) this._still(false); });
    map.on('movestart', (e) => {
      if (!live() || !e || !e.originalEvent) return;
      clearTimeout(this._focusT);
      if (this._stillT) this._still(false);      // the user takes over from a camera movement of the view
      if (this._press && !this._press.picked) clearTimeout(this._holdT);      // the finger is moving the map
      if (this._again) this._again.moved = true;
      if (e.originalEvent.type === 'touchend') untap();
    });
    map.on('zoomstart', (e) => {
      const oe = e && e.originalEvent;
      if (live() && this._again && oe && oe.type === 'touchmove' && oe.touches && oe.touches.length === 1) { this._again = null; untap(true); }
    });
    // a transfer that stalls raises no error: when the tiles (or their index) are awaited and nothing of them has
    // arrived for a long while, say so
    const awaited = () => {
      try {
        const src = map.getSource(this.S.SRC);
        return !!(src && typeof src.loaded === 'function' && !src.loaded()) || !map.areTilesLoaded();
      } catch (e) { return false; }
    };
    const watch = () => {
      clearTimeout(this._slowT);
      this._slowT = setTimeout(() => {
        this._slowT = 0;
        if (live() && !this._netDown && awaited()) this._netFail(true);
      }, SLOW_MS);
    };
    map.on('sourcedataloading', () => {
      if (!live()) return;
      if (!this._slowT) watch();
      if (this._busyT) return;
      this._busyT = setTimeout(() => { if (live() && !this._netDown) d.busy.classList.remove('hidden'); }, 700);
    });
    map.on('sourcedata', (e) => { if (live() && this._slowT && e && e.sourceId === this.S.SRC) watch(); });      // something of the map data has arrived: the wait starts anew
    const settled = () => {
      clearTimeout(this._busyT); clearTimeout(this._slowT); this._busyT = this._slowT = 0;
      d.busy.classList.add('hidden');
      if (this._netSlow) { this._netSlow = this._netDown = false; d.note.classList.add('hidden'); }      // it all arrived after all
      this._resolve();
    };
    map.on('idle', () => { if (live()) settled(); });
    // Should the library go on drawing without ever reporting that it has come to rest, the view stops waiting all the
    // same: a moment after frames were drawn it looks for itself whether everything is there.
    map.on('render', () => {
      if (!live() || this._restT) return;
      this._restT = setTimeout(() => {
        this._restT = 0;
        if (!live()) return;
        let there = false;
        try { there = map.loaded() && !map.isMoving(); } catch (e) { there = false; }
        if (there) settled();
      }, 1500);
    });

    // where the player is, pointing the way they face
    const me = el('div', 'map-me'), arrow = el('i');
    const bearing = this.ui.minimap && isFinite(this.ui.minimap.bearing) ? this.ui.minimap.bearing : (G.player.heading || 0);
    arrow.style.transform = `rotate(${(bearing * 180 / Math.PI).toFixed(1)}deg)`;
    me.appendChild(arrow);
    this._me = new lib.Marker({ element: me }).setLngLat([here.lon, here.lat]).addTo(map);
    me.setAttribute('aria-label', '現在地');
    const pin = el('div', 'map-pin');
    pin.appendChild(el('i'));
    this._pin = new lib.Marker({ element: pin, anchor: 'bottom' });
    pin.setAttribute('aria-label', 'えらんだ地点');
    this._netDown = this._netSlow = false;
  }

  _destroy() {
    clearTimeout(this._focusT); clearTimeout(this._holdT); clearTimeout(this._stillT); clearTimeout(this._busyT); clearTimeout(this._slowT); clearTimeout(this._restT);
    this._busyT = this._stillT = this._slowT = this._restT = 0;
    const d = this.el, map = this.map;
    this.map = null;
    for (const m of [this._me, this._pin]) { try { if (m) m.remove(); } catch (e) { /* already gone */ } }
    this._me = this._pin = null;
    if (map) { try { map.remove(); } catch (e) { console.error('[map]', e); } }
    if (this._held.workers.length) dropLib(this._held);
    else this._held.ports.length = 0;
    d.canvas.textContent = '';
    d.canvas.className = '';
    d.busy.classList.add('hidden'); d.note.classList.add('hidden');
    this._netDown = this._netSlow = false;
  }

  /** Stations, landmarks and the outline of Tokyo as GeoJSON for the style. */
  _data() {
    const G = this.G, rail = G.rail, places = G.places, save = G.save;
    if (!this._bounds) this._bounds = this.S.boundaryData(places ? places.wards : []);
    const pt = (lon, lat, properties) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [lon, lat] }, properties });
    const stations = [], landmarks = [];
    for (const s of rail ? rail.stations : []) {
      if (!s.lines.length || !isFinite(s.lon) || !isFinite(s.lat)) continue;
      const cols = [];
      for (const l of rail.linesAt(s)) if (!cols.includes(l.color)) cols.push(l.color);
      const vis = save && save.hasStation(s.id) ? 1 : 0;
      stations.push(pt(s.lon, s.lat, { id: s.id, name: s.name, n: s.lines.length, c: cols[0] || '#7a8799', vis, icon: 'st|' + cols.slice(0, 8).join('|') + (vis ? '|v' : '') }));
    }
    for (const l of places ? places.landmarks : []) landmarks.push(pt(l.lon, l.lat, { id: l.id, name: l.name, vis: save && save.hasLandmark(l.id) ? 1 : 0 }));
    const fc = (features) => ({ type: 'FeatureCollection', features });
    return { outside: this._bounds.outside, border: this._bounds.border, wardLines: this._bounds.wardLines, stations: fc(stations), landmarks: fc(landmarks) };
  }

  // ------------------------------------------------------------------ tiles that do not arrive
  /** slow = nothing failed, but the tiles have been awaited for a long while (the note goes by itself if they still arrive). */
  _netFail(slow) {
    const d = this.el;
    this._netDown = true; this._netSlow = !!slow;
    d.noteText.textContent = typeof navigator !== 'undefined' && navigator.onLine === false
      ? 'インターネットに接続されていないようです。地図の続きを取得できません。'
      : slow ? '地図の読み込みに時間がかかっています。通信環境を確認してください。' : '地図データを取得できませんでした。通信環境を確認してください。';
    d.note.classList.remove('hidden');
    d.busy.classList.add('hidden');
  }

  _retryTiles() {
    const map = this.map;
    this._netDown = this._netSlow = false;
    clearTimeout(this._slowT); clearTimeout(this._busyT); this._slowT = this._busyT = 0;      // both start anew with the requests made below
    this.el.note.classList.add('hidden');
    if (!map) { this._start(); return; }
    // fetch the tile index again; every tile, the failed ones included, is then requested anew
    try { const src = map.getSource(this.S.SRC); if (src && src.setUrl) src.setUrl(CONFIG.TILEJSON); } catch (e) { this._netFail(); }
  }

  // ------------------------------------------------------------------ choosing a destination
  _tap(e) {
    const map = this.map, G = this.G, p = e.point, { STATION_LAYERS, LANDMARK_LAYERS } = this.S;
    let hit = null, hd = Infinity;
    const layers = [...STATION_LAYERS, ...LANDMARK_LAYERS].filter((id) => map.getLayer(id));
    if (layers.length) {
      let feats = [];
      try { feats = map.queryRenderedFeatures([[p.x - TAP_PX, p.y - TAP_PX], [p.x + TAP_PX, p.y + TAP_PX]], { layers }); } catch (err) { feats = []; }
      for (const f of feats) {
        const station = STATION_LAYERS.includes(f.layer.id);
        const o = station ? G.rail.byId(f.properties.id) : G.places.landmarkById(f.properties.id);
        if (!o) continue;
        const q = map.project([o.lon, o.lat]), dd = Math.hypot(q.x - p.x, q.y - p.y) - (station ? 1 : 0);
        if (dd < hd) { hd = dd; hit = station ? { kind: 'station', station: o, lon: o.lon, lat: o.lat } : { kind: 'landmark', landmark: o, lon: o.lon, lat: o.lat }; }
      }
    }
    const now = performance.now(), again = now - this._tapT < 650 && this._tapPt && Math.hypot(p.x - this._tapPt.x, p.y - this._tapPt.y) < 30;
    if (!again) this._tapPrev = this.sel;      // (the second click of a double click keeps the older one)
    this._tapT = now; this._tapPt = { x: p.x, y: p.y };
    this.select(hit || { kind: 'point', lon: e.lngLat.lng, lat: e.lngLat.lat });
  }

  /** Choose a destination (null puts the pin and the sheet away). `stay` leaves the camera where it is. */
  select(sel, stay) {
    const d = this.el, G = this.G;
    clearTimeout(this._focusT);
    if (sel && sel === this.sel) return;
    this.sel = sel;
    if (!sel) {
      if (this._pin) this._pin.remove();
      d.sheet.classList.add('hidden');
      this._measure();
      return;
    }
    if (sel.x === undefined) {
      // a new choice (one that is put back after a double tap keeps what was looked up for it)
      const w = lonLatToWorld(sel.lon, sel.lat);
      sel.x = w.x; sel.z = w.z;
      sel.ward = G.places ? G.places.wardAt(sel.lon, sel.lat) : null;
      sel.town = undefined;        // undefined = not looked up yet (the street-level tiles are still on their way)
      sel.land = undefined;
    }
    if (this._pin && this.map) {
      const pe = this._pin.getElement(), dot = pe.firstChild;
      pe.classList.toggle('off', sel.kind === 'point' && !sel.ward);
      this._pin.setLngLat([sel.lon, sel.lat]).addTo(this.map);
      if (dot) { dot.style.animation = 'none'; void dot.offsetWidth; dot.style.animation = ''; }     // drop in again
    }
    this._resolve(true);
    // bring the point to the middle of the free part of the map (unless a double tap / drag follows at once)
    if (!stay) this._focusT = setTimeout(() => this._focus(), 300);
  }

  /** Look up what the street-level tiles know about the chosen point (town name, water), once they are loaded. */
  _resolve(render) {
    const sel = this.sel, map = this.map;
    let changed = !!render;
    if (sel && map && map.getLayer(this.S.WATER_LAYERS[0]) && map.getZoom() >= 14 && map.areTilesLoaded()) {
      const p = map.project([sel.lon, sel.lat]), c = map.getContainer();
      if (p.x >= 0 && p.y >= 0 && p.x <= c.clientWidth && p.y <= c.clientHeight) {
        if (sel.town === undefined && sel.ward) { sel.town = this._townAt(sel); changed = true; }
        if (sel.kind === 'point' && sel.ward && sel.land === undefined) {
          let land = this._landAt(sel, p);
          if (land && land.state === 'wide') {
            // water, and the tiles under the screen do not reach far enough to tell: look again from further out, once
            if (!sel.wide && map.getZoom() > 14.05) { sel.wide = true; land = undefined; map.easeTo({ center: [sel.lon, sel.lat], zoom: 14, offset: this._free().off, duration: 600 }); }
            else land = { state: 'none' };
          }
          if (land) { sel.land = land; changed = true; }
        }
      }
    }
    if (sel && changed) this._renderSheet();
  }

  /**
   * Town name of the chosen point, by the rule of the HUD (world.townAt): the nearest place label within 700 m, 丁目
   * names preferred, district names when clearly closer, a label beyond a railway or open water counted as 1.6 ×
   * further away, never a label that lies in another ward. null = no name. The tiles under the screen are enough for
   * the labels: the place layer of every tile also carries the labels of the eight tiles around it.
   */
  _townAt(sel) {
    const map = this.map, places = this.G.places, ward = sel.ward, list = [], { kx, ky } = perDegree(sel.lon, sel.lat);
    let feats = [];
    try { feats = map.querySourceFeatures(this.S.SRC, { sourceLayer: 'place' }); } catch (e) { return null; }
    const seen = new Set();
    for (const f of feats) {
      const pr = f.properties || {}, c = pr.class, nb = c === 'neighbourhood', g = f.geometry, name = pr.name || pr['name:ja'];
      if (!name || !g || g.type !== 'Point' || !(nb || c === 'quarter' || c === 'suburb' || c === 'village' || c === 'hamlet')) continue;
      const x = (g.coordinates[0] - sel.lon) * kx, y = (g.coordinates[1] - sel.lat) * ky, dd = Math.hypot(x, y), key = name + '|' + Math.round(x) + '|' + Math.round(y);
      if (dd > TOWN_M || seen.has(key)) continue;         // (a label comes once from every tile that carries it)
      seen.add(key);
      // s = the distance that counts: district names are weighted further away than 丁目 names
      list.push({ name: String(name), nb, x, y, s: nb ? dd : dd / 0.6, lon: g.coordinates[0], lat: g.coordinates[1], w: undefined });
    }
    list.sort((a, b) => a.s - b.s);
    const n = Math.min(list.length, 6);
    if (n) {
      const cut = this._dividers(sel, list.slice(0, n));
      for (let i = 0; i < n; i++) if (list[i].s < 900 && cut(list[i])) list[i].s *= 1.6;
      list.sort((a, b) => a.s - b.s);
    }
    const ok = (e) => { if (e.w === undefined) e.w = (places && places.wardAt(e.lon, e.lat)) || null; return (!e.w || e.w === ward) && e.name !== ward.name; };
    let pick = null;
    for (const e of list) if (ok(e)) { pick = e; break; }
    if (pick && !pick.nb) {
      // a district name won: when the nearest 丁目 label belongs to that district, show the 丁目 (銀座 → 銀座四丁目)
      for (const e of list) {
        if (!e.nb || !ok(e)) continue;
        if (e.name.length > pick.name.length && e.name.indexOf(pick.name) === 0) pick = e;
        break;
      }
    }
    return pick ? pick.name : null;
  }

  /**
   * What divides towns around the chosen point: returns a test "is label e (x, y in metres from the point) beyond a
   * railway that is not in a tunnel, or beyond 20 m or more of open water?" for the given labels.
   */
  _dividers(sel, labels) {
    const map = this.map, { SRC, WATER_LAYERS } = this.S, { kx, ky } = perDegree(sel.lon, sel.lat), rails = [];
    let x0 = 0, x1 = 0, y0 = 0, y1 = 0;
    for (const e of labels) { x0 = Math.min(x0, e.x); x1 = Math.max(x1, e.x); y0 = Math.min(y0, e.y); y1 = Math.max(y1, e.y); }
    try {
      const fs = map.querySourceFeatures(SRC, { sourceLayer: 'transportation', filter: ['all', ['==', ['get', 'class'], 'rail'], ['!=', ['get', 'brunnel'], 'tunnel']] });
      for (const f of fs) {
        const g = f.geometry, lines = g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
        for (const ln of lines) {
          for (let i = 0; i + 1 < ln.length; i++) {
            const ax = (ln[i][0] - sel.lon) * kx, ay = (ln[i][1] - sel.lat) * ky, bx = (ln[i + 1][0] - sel.lon) * kx, by = (ln[i + 1][1] - sel.lat) * ky;
            if (Math.max(ax, bx) >= x0 && Math.min(ax, bx) <= x1 && Math.max(ay, by) >= y0 && Math.min(ay, by) <= y1) rails.push(ax, ay, bx, by);
          }
        }
      }
    } catch (e) { rails.length = 0; }
    // open water is looked up in what is drawn; nothing to look up when no water is drawn around the point and the labels
    const px = (x, y) => map.project([sel.lon + x / kx, sel.lat + y / ky]);
    const c = map.getContainer(), W = c.clientWidth, H = c.clientHeight;
    let anyWater = false;
    try { const a = px(x0, y1), b = px(x1, y0); anyWater = map.queryRenderedFeatures([[a.x, a.y], [b.x, b.y]], { layers: WATER_LAYERS }).length > 0; } catch (e) { anyWater = false; }
    return (e) => {
      const len = Math.hypot(e.x, e.y);
      if (len < 20) return false;
      for (let i = 0; i < rails.length; i += 4) {
        const ax = rails[i], ay = rails[i + 1], ex = rails[i + 2] - ax, ey = rails[i + 3] - ay, den = e.x * ey - e.y * ex;
        if (Math.abs(den) < 1e-9) continue;
        const t = (ax * ey - ay * ex) / den, u = (ax * e.y - ay * e.x) / den;
        if (t > 0 && t < 1 && u >= 0 && u <= 1) return true;
      }
      if (!anyWater) return false;
      let wet = 0;
      for (let d = 10; d < len; d += 10) {
        const q = px(e.x * d / len, e.y * d / len);
        let w = false;
        if (q.x >= 0 && q.y >= 0 && q.x <= W && q.y <= H) { try { w = map.queryRenderedFeatures(q, { layers: WATER_LAYERS }).length > 0; } catch (err) { w = false; } }
        if (w) { if (++wet >= 3) return true; } else wet = 0;
      }
      return false;
    };
  }

  /** Distance in metres from a point to the edge of the block of street-level tiles under the screen (0 outside it): how far the roads around it are known. */
  _knownRadius(lon, lat) {
    const b = this.map.getBounds();
    const w = tileXToLon(Math.floor(lonToTileX(b.getWest()))), e = tileXToLon(Math.floor(lonToTileX(b.getEast())) + 1);
    const n = tileYToLat(Math.floor(latToTileY(b.getNorth()))), s = tileYToLat(Math.floor(latToTileY(b.getSouth())) + 1);
    const { kx, ky } = perDegree(lon, lat);
    return Math.max(0, Math.min((lon - w) * kx, (e - lon) * kx, (n - lat) * ky, (lat - s) * ky));
  }

  /**
   * Is the chosen point out on water? {state:'ok'} = no (or a walkable way is right there), {state:'near', lon, lat, d} =
   * yes, and the nearest walkable way inside Tokyo is d metres away, {state:'none'} = yes, with nothing within LAND_FAR,
   * {state:'wide'} = yes, and the tiles under the screen do not cover LAND_FAR around the point.
   */
  _landAt(sel, px) {
    const map = this.map, places = this.G.places, { SRC, WATER_LAYERS } = this.S;
    let wet = [];
    try { wet = map.queryRenderedFeatures(px, { layers: WATER_LAYERS }); } catch (e) { return undefined; }
    if (!wet.length) return { state: 'ok' };
    let feats = [];
    try {
      feats = map.querySourceFeatures(SRC, { sourceLayer: 'transportation', filter: ['all',
        ['match', ['get', 'class'], ['trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service', 'track', 'path'], true, false],
        ['!', ['has', 'brunnel']], ['!=', ['get', 'subclass'], 'platform'], ['match', ['geometry-type'], ['LineString', 'MultiLineString'], true, false]] });
    } catch (e) { return undefined; }
    const { kx, ky } = perDegree(sel.lon, sel.lat), cand = [];
    for (const f of feats) {
      const g = f.geometry, lines = g.type === 'LineString' ? [g.coordinates] : g.coordinates;
      let bd = Infinity, bx = 0, by = 0;
      for (const ln of lines) for (let i = 0; i + 1 < ln.length; i++) {
        const ax = (ln[i][0] - sel.lon) * kx, ay = (ln[i][1] - sel.lat) * ky, ex = (ln[i + 1][0] - sel.lon) * kx - ax, ey = (ln[i + 1][1] - sel.lat) * ky - ay, l2 = ex * ex + ey * ey;
        let t = l2 > 1e-9 ? -(ax * ex + ay * ey) / l2 : 0;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const qx = ax + ex * t, qy = ay + ey * t, dd = qx * qx + qy * qy;
        if (dd < bd) { bd = dd; bx = qx; by = qy; }
      }
      if (bd <= LAND_FAR * LAND_FAR) cand.push({ d: Math.sqrt(bd), lon: sel.lon + bx / kx, lat: sel.lat + by / ky });
    }
    cand.sort((a, b) => a.d - b.d);
    // the nearest way that lies inside Tokyo (a river bank on the far side of the border does not count)
    for (let i = 0; i < cand.length && i < 60; i++) {
      const c = cand[i];
      if (places && !places.wardAt(c.lon, c.lat)) continue;
      return c.d <= LAND_NEAR ? { state: 'ok' } : { state: 'near', lon: c.lon, lat: c.lat, d: c.d };
    }
    return this._knownRadius(sel.lon, sel.lat) >= LAND_FAR ? { state: 'none' } : { state: 'wide' };
  }

  _nearestStation(lon, lat) {
    const rail = this.G.rail;
    let best = null, bd = Infinity;
    for (const s of rail ? rail.stations : []) {
      if (!s.lines.length || !isFinite(s.lon)) continue;
      const dd = metres(lon, lat, s.lon, s.lat);
      if (dd < bd) { bd = dd; best = s; }
    }
    return best ? { station: best, d: bd } : null;
  }

  _renderSheet() {
    const sel = this.sel, d = this.el, G = this.G;
    if (!sel) return;
    const ward = sel.ward, place = ward ? ward.name + (sel.town ? ' ' + sel.town : '') : '東京都外';
    const tag = (label, ...rest) => { const f = document.createDocumentFragment(); f.append(el('small', null, label), ...rest); return f; };
    let kind = 'えらんだ地点', vis = false, title = place, note = '', bad = false, can = true;
    d.where.textContent = ''; d.near.textContent = '';
    if (sel.kind === 'station') {
      const s = sel.station, lines = G.rail.linesAt(s);
      kind = '駅'; title = stName(s); vis = !!(G.save && G.save.hasStation(s.id));
      d.where.append(tag('所在地', place));
      const dots = el('span', 'ms-dots');
      for (const l of lines.slice(0, 8)) { const i = el('i'); i.style.background = l.color; dots.appendChild(i); }
      d.near.append(dots, lines.slice(0, 2).map((l) => l.name).join('・') + (lines.length > 2 ? ` ほか ${lines.length - 2} 路線` : ''));
      if (!ward) note = '東京都の外にある駅です（都内から路線がつながっています）。';
    } else {
      if (sel.kind === 'landmark') {
        kind = '主要スポット'; title = sel.landmark.name; vis = !!(G.save && G.save.hasLandmark(sel.landmark.id));
        d.where.append(tag('所在地', place));
      } else if (!ward) {
        title = '東京都の外です'; can = false; bad = true;
        note = '移動できるのは東京都の 23 区と多摩地域（53 区市町村）の中だけです。地図の明るい部分からえらんでください。';
      } else if (sel.land && sel.land.state === 'near') {
        note = `ここは水の上です。近くの歩ける場所（${fmtDist(sel.land.d)}先）へ移動します。`;
      } else if (sel.land && sel.land.state === 'none') {
        can = false; bad = true;
        note = 'ここは水の上で、まわりに歩ける場所が見つかりません。岸の近くをえらんでください。';
      }
      const ns = ward || sel.kind === 'landmark' ? this._nearestStation(sel.lon, sel.lat) : null;
      if (ns) d.near.append(tag('最寄り駅', el('b', null, stName(ns.station)), fmtDist(ns.d)));
    }
    d.kind.textContent = kind;
    if (vis) d.kind.appendChild(el('span', 'ms-vis', '✓ 訪問済み'));
    d.title.textContent = title;
    d.selNote.textContent = note;
    d.selNote.classList.toggle('bad', bad);
    d.go.disabled = !can;
    d.go.textContent = can ? 'ここへ移動' : 'ここへは移動できません';
    sel.can = can;
    sel.label = sel.kind === 'point' && ward ? place : '';
    d.sheet.classList.remove('hidden');
    this._measure();
  }

  // the controls and the credits ride on top of the sheet
  _measure() {
    const d = this.el, open = !d.sheet.classList.contains('hidden');
    d.root.style.setProperty('--sheet-h', open ? (d.sheet.offsetHeight + 8) + 'px' : '0px');
  }

  /** The part of the map that is not covered by the sheet and the buttons, and the offset of its middle from the middle of the map. */
  _free() {
    const d = this.el, c = this.map.getContainer(), W = c.clientWidth, H = c.clientHeight, rr = d.root.getBoundingClientRect();
    const sr = d.sheet.getBoundingClientRect(), up = !d.sheet.classList.contains('hidden');
    let x0 = 12, x1 = W - 66, y0 = d.top.getBoundingClientRect().bottom - rr.top + 6, y1 = H - 14;
    // the sheet lies along the bottom; on a phone held sideways it is a card on the left (see the style sheet)
    if (up) { if (window.matchMedia && window.matchMedia('(max-height: 480px)').matches) x0 = sr.right - rr.left + 12; else y1 = sr.top - rr.top - 14; }
    return { x0, x1, y0, y1, off: [(x0 + x1) / 2 - W / 2, (y0 + y1) / 2 - H / 2 + 14] };
  }

  /**
   * A camera movement of the view itself across zoom levels or a long way (to a chosen point, to the player). The
   * tiles of the places and zoom levels passed on the way would be thrown away the moment they arrive, so nothing is
   * fetched until the camera rests: the picture of the tiles at hand is stretched meanwhile, then the final view loads.
   */
  _glide(opts) {
    const map = this.map;
    if (!map) return;
    map.stop();
    this._still(true, (opts.duration || 0) + 200);
    map.easeTo(opts);
  }

  /**
   * Keep the street map from fetching tiles (on, for at most ms) or let it catch up with the view (off). Uses the
   * tile manager of the vendored MapLibre 5; where that is not available the map simply loads as it always does.
   */
  _still(on, ms) {
    const map = this.map;
    clearTimeout(this._stillT); this._stillT = 0;
    let tm = null;
    try { tm = map && map.style && map.style.tileManagers ? map.style.tileManagers[this.S.SRC] : null; } catch (e) { tm = null; }
    if (!tm || typeof tm.pause !== 'function' || typeof tm.resume !== 'function') return;
    try {
      if (on) { tm.pause(); this._stillT = setTimeout(() => this._still(false), ms); }
      else { tm.resume(); map.triggerRepaint(); }
    } catch (e) { console.error('[map]', e); }
  }

  /** Bring the chosen point into the free part of the map; a point chosen from far out is shown at street level. */
  _focus() {
    const map = this.map, sel = this.sel;
    if (!map || !sel) return;
    const f = this._free(), at = [sel.lon, sel.lat];
    if (map.getZoom() < 14) { this._glide({ center: at, zoom: PICK_ZOOM, offset: f.off, duration: 900 }); return; }
    const p = map.project(at);
    if (p.x < f.x0 + 16 || p.x > f.x1 - 16 || p.y < f.y0 + 48 || p.y > f.y1 - 6) map.easeTo({ center: at, offset: f.off, duration: 450 });
  }

  _go() {
    const sel = this.sel, ui = this.ui;
    if (!sel || !sel.can) return;
    if (sel.kind === 'station') ui.travelToStation(sel.station);
    else if (sel.kind === 'landmark') ui.travelToLandmark(sel.landmark);
    else {
      const alt = sel.land && sel.land.state === 'near' ? lonLatToWorld(sel.land.lon, sel.land.lat) : null;
      ui.travelToPoint({ x: sel.x, z: sel.z, alt, label: sel.label });
    }
  }
}
