// UI: HUD (place name, station hint, minimap, compass, buttons), menus (fast travel, help, quality, credits),
// train boarding flow, loading / error overlays, toasts.
import { CONFIG, QUALITY, setQuality } from './config.js?v=12';
import { worldToLonLat } from './geo.js?v=12';
import { pointInRing } from './grid.js?v=12';
import { Minimap } from './minimap.js?v=12';
import { WALLS_R } from './plateau.js?v=12';
import { TrainRide } from './trainride.js?v=12';
import { due, run, spread } from './step.js?v=12';

const $ = (id) => document.getElementById(id);
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
// Boarding / discovery distance. Hub stations are physically large (the station point lies deep inside
// the building), so the radius grows with the number of lines.
const stRadius = (s) => CONFIG.STATION_RADIUS + (CONFIG.STATION_LINE_EXTRA || 14) * Math.min(8, Math.max(0, s.lines.length - 1));
const stName = (s) => (/駅$/.test(s.name) ? s.name : s.name + '駅');
const shortLine = (l) => l.name.replace(/^(JR|東京メトロ|都営地下鉄|都営)\s*/, '').replace(/（.*?）/g, '');
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ASIDE = 40;           // a place to arrive at a station that is no place for walkers is left for one at most this far from it (m)
const LOOK = 160;           // a trip looks for its end as soon as the ground this far around the place stands (m)
function textOn(hex) { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 255000 > 0.66 ? '#1b2430' : '#fff'; }

// ---- fast travel list: operator groups, quick access, search folding
const TV_OPS = [['JR東日本', /^JR/], ['東京メトロ', /メトロ/], ['都営', /東京都交通局|都営/], ['京王', /京王/], ['小田急', /小田急/], ['東急', /東急/],
  ['西武', /西武/], ['東武', /東武/], ['京成', /京成/], ['京急', /京浜急行|京急/], ['その他', null]];
const TV_QUICK = ['tokyo', 'ginza', 'yurakucho', 'shimbashi', 'akihabara', 'ueno', 'ikebukuro', 'shinjuku', 'shibuya', 'shinagawa', 'asakusa', 'kichijoji', 'tachikawa', 'hachioji'];
const TV_MAX = 60;          // search result rows built at once
// text key: full/half-width forms unified, lower case, katakana → hiragana, separators dropped, ヶ/ケ/が spellings unified (霞ケ関 = 霞が関)
const tvNorm = (s) => String(s || '').normalize('NFKC').toLowerCase()
  .replace(/[ヶヵケ]/g, 'が').replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60)).replace(/[\s　・･\-‐－―'’.()（）]/g, '');
// romaji key: macrons and long vowels folded, n/m before b/m/p unified, so "toukyou", "Tōkyō" and "tokyo" all agree
const tvRoma = (s) => String(s || '').normalize('NFKC').toLowerCase()
  .normalize('NFD').replace(/[^a-z0-9]/g, '').replace(/tch/g, 'cch').replace(/m(?=[bmp])/g, 'n').replace(/ou|oo|oh(?![aiueo])/g, 'o').replace(/uu/g, 'u');
const TV_KANA = (() => {
  const m = {};
  const rows = { '': 'あいうえお', k: 'かきくけこ', s: 'さしすせそ', t: 'たちつてと', n: 'なにぬねの', h: 'はひふへほ', m: 'まみむめも', r: 'らりるれろ',
    g: 'がぎぐげご', z: 'ざじずぜぞ', d: 'だぢづでど', b: 'ばびぶべぼ', p: 'ぱぴぷぺぽ' };
  for (const c in rows) [...rows[c]].forEach((k, i) => { m[k] = c + 'aiueo'[i]; });
  Object.assign(m, { し: 'shi', ち: 'chi', つ: 'tsu', ふ: 'fu', じ: 'ji', ぢ: 'ji', づ: 'zu', や: 'ya', ゆ: 'yu', よ: 'yo', わ: 'wa', を: 'o', ん: 'n', ゔ: 'vu' });
  const y = { ゃ: 'a', ゅ: 'u', ょ: 'o' };
  for (const [k, c] of [['き', 'ky'], ['ぎ', 'gy'], ['し', 'sh'], ['じ', 'j'], ['ち', 'ch'], ['に', 'ny'], ['ひ', 'hy'], ['び', 'by'], ['ぴ', 'py'], ['み', 'my'], ['り', 'ry']]) for (const s in y) m[k + s] = c + y[s];
  return m;
})();
/** Hiragana (as produced by tvNorm) → Hepburn romaji; other characters pass through. */
function tvKanaToRoma(s) {
  let out = '', dbl = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === 'っ') { dbl = true; continue; }
    if (c === 'ー') continue;
    let r = TV_KANA[s.substr(i, 2)];
    if (r) i++; else r = TV_KANA[c];
    if (r == null) { out += c; dbl = false; continue; }
    if (dbl && r) { out += r[0]; dbl = false; }
    out += r;
  }
  return out;
}

export class UI {
  constructor(G) {
    this.G = G;
    this.d = {
      hud: $('hud'), place: $('place'), ward: $('place-ward'), town: $('place-town'),
      hint: $('station-hint'), hintName: $('station-hint-name'), hintDist: $('station-hint-dist'),
      mmWrap: $('minimap-wrap'), mm: $('minimap'), rose: $('compass-rose'),
      btnMenu: $('btn-menu'), btnRun: $('btn-run'), btnBoard: $('btn-board'), boardName: $('board-name'),
      loading: $('loading-pill'), fail: $('fail-banner'), failRetry: $('btn-fail-retry'), toasts: $('toasts'),
      mapview: $('mapview'), travelMap: $('travel-map'), mmFull: $('minimap-full'),
      menu: $('menu'), travelFilter: $('travel-filter'), travelList: $('travel-list'), travelCount: $('travel-count'), travelClear: $('travel-clear'), qNote: $('quality-note'), plateauToggle: $('plateau-toggle'), plateauLite: $('plateau-lite'), plateauNote: $('plateau-note'),
      train: $('train'), trainTitle: $('train-title'), trainSub: $('train-sub'), trainBody: $('train-body'), trainBack: $('train-back'),
      ride: $('ride'), rideCanvas: $('ride-canvas'), skip: $('btn-skip'), fade: $('fade'), wait: $('wait'), waitText: $('wait-text'), waitCancel: $('btn-wait-cancel'),
      title: $('title'), bootMsg: $('boot-msg'), bootFill: $('boot-fill'), bootStatus: $('boot-status'), startBtns: $('start-btns'),
      btnStart: $('btn-start'), btnContinue: $('btn-continue'), btnTokyo: $('btn-fromtokyo'), contWhere: $('continue-where'),
      error: $('error'), errTitle: $('error-title'), errMsg: $('error-msg'), errDetail: $('error-detail'), errRetry: $('btn-error-retry'), errCancel: $('btn-error-cancel'),
    };
    this.minimap = new Minimap(G, this.d.mm, this.d.mmWrap);
    this.trainRide = new TrainRide(G, this.d.ride, this.d.rideCanvas, this.d.skip);

    this.started = false;       // gameplay has begun (title dismissed)
    this.busy = false;          // a teleport / ride is in progress
    this.holding = false;       // set by main: player is waiting for the map ahead to load
    this.nearStation = null;    // nearest station within boarding distance
    this._open = null;          // 'menu' | 'train' | 'map' | null
    this.mapView = null;        // js/mapview.js, loaded when the map of Tokyo is first opened
    this._acc = 1; this._holdT = 0; this._loadT = 0;
    this._wardName = null; this._townName = null;
    this._camBearing = 0; this._lastRose = 9;
    this._lpx = null; this._lpz = null;
    this._trainStep = 0;
    this._arrival = null;       // {station, x, z}: spot where a trip ended; boarding always works around it
    this._v = null;
    this.onQuality = null;      // set by main: (name) => void, applies renderer-side changes
    this.onPlateau = null;      // set by main: (on) => void, switches the real building models

    this._bind();
  }

  // ------------------------------------------------------------------ wiring
  _bind() {
    const d = this.d;
    d.btnMenu.addEventListener('click', () => this.openMenu());
    d.btnBoard.addEventListener('click', () => this.openTrain());
    d.failRetry.addEventListener('click', () => { const w = this.G.world; if (w && w.retry) w.retry(); if (this.G.plateau) this.G.plateau.retry(); d.fail.classList.add('hidden'); this._failShownAt = performance.now(); });
    for (const ov of [d.menu, d.train]) {
      ov.addEventListener('click', (e) => { if (e.target === ov || e.target.closest('[data-close]')) this.closeAll(); });
    }
    d.menu.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => this._tab(t.dataset.tab)));
    d.menu.querySelectorAll('.qbtn[data-q]').forEach((b) => b.addEventListener('click', () => this._setQuality(b.dataset.q)));
    if (d.plateauToggle) d.plateauToggle.addEventListener('click', () => this._setPlateau(d.plateauToggle.getAttribute('aria-checked') !== 'true'));
    if (d.plateauLite) d.plateauLite.addEventListener('click', () => this._setPlateauLite(d.plateauLite.getAttribute('aria-checked') !== 'true'));
    d.travelFilter.addEventListener('input', () => { this._renderTravel(); d.menu.querySelector('.sheet-body').scrollTop = 0; });
    d.travelList.addEventListener('click', (e) => this._travelClick(e));
    if (d.travelClear) d.travelClear.addEventListener('click', () => { d.travelFilter.value = ''; this._renderTravel(); d.travelFilter.focus(); });
    // keep game key handlers away from the text field
    for (const ev of ['keydown', 'keyup', 'keypress']) d.travelFilter.addEventListener(ev, (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
    d.trainBack.addEventListener('click', () => this._trainLines());
    if (d.travelMap) d.travelMap.addEventListener('click', () => this.openMap());
    // (the button sits inside the enlarged minimap: its click must not reach the minimap, which would shrink it)
    if (d.mmFull) d.mmFull.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); this.openMap(); });
    if (d.mapview) {
      const on = (id, fn) => { const b = d.mapview.querySelector(id); if (b) b.addEventListener('click', fn); };
      on('#map-close', () => this.closeAll());
      on('#map-back', () => this.openMenu('travel'));
      on('#map-tolist', () => this.openMenu('travel'));
      on('#map-retry', () => this.openMap());
    }

    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (!this.started || this.busy || !this.d.error.classList.contains('hidden')) return;
      const typing = e.target && e.target.closest && e.target.closest('input, textarea');
      if (e.code === 'Escape') {
        if (this._open === 'train' && this._trainStep === 2) this._trainLines();
        else if (this._open === 'map' && this.mapView && this.mapView.back()) { /* the chosen point was put away first */ }
        else if (this._open) this.closeAll();
        else this.openMenu();
        e.preventDefault();
      } else if (typing) { /* text input */ }
      else if (e.code === 'KeyM') { if (this._open === 'menu' || this._open === 'map') this.closeAll(); else if (!this._open) this.openMenu(); }
      else if (e.code === 'KeyE') { if (!this._open && this.nearStation) this.openTrain(); }
    });
  }

  _pause(on) {
    const G = this.G;
    G.paused = !!on;
    if (G.input) G.input.enabled = !on;
  }

  // ------------------------------------------------------------------ boot / title
  setBoot(text, frac) {
    if (text != null) this.d.bootMsg.textContent = text;
    if (frac != null) this.d.bootFill.style.width = Math.round(Math.max(0.04, Math.min(1, frac)) * 100) + '%';
  }

  /** Show the start buttons and wait for the choice: 'start' | 'continue' | 'tokyo'. */
  askStart(hasSave, whereLabel) {
    const d = this.d;
    d.bootStatus.classList.add('hidden');
    d.startBtns.classList.remove('hidden');
    d.btnStart.classList.toggle('hidden', hasSave);
    d.btnContinue.classList.toggle('hidden', !hasSave);
    d.btnTokyo.classList.toggle('hidden', !hasSave);
    d.contWhere.textContent = whereLabel || '';
    this.asking = true;                    // (nobody waits for anything yet: time to get more ready than has to be)
    return new Promise((res) => {
      const done = (v) => (e) => {
        e.preventDefault();
        this.asking = false;
        d.startBtns.classList.add('hidden');
        d.bootStatus.classList.remove('hidden');
        res(v);
      };
      d.btnStart.onclick = done('start');
      d.btnContinue.onclick = done('continue');
      d.btnTokyo.onclick = done('tokyo');
    });
  }

  /** Dismiss the title screen and enable the HUD. */
  beginPlay() {
    const d = this.d;
    this.started = true;
    d.hud.classList.remove('hidden');
    d.title.classList.add('out');
    setTimeout(() => d.title.classList.add('hidden'), 800);
    this._acc = 1;
    this._pause(false);
    this._markQuality();
  }

  // ------------------------------------------------------------------ overlays
  /** Blocking error dialog. Resolves 'retry' or 'cancel'. */
  showError(msg, opts = {}) {
    const d = this.d;
    d.errTitle.textContent = opts.title || '読み込みに失敗しました';
    d.errMsg.textContent = msg;
    d.errDetail.textContent = opts.detail || '';
    d.errRetry.textContent = opts.retryLabel || '再試行';
    d.errCancel.textContent = opts.cancelLabel || 'もどる';
    d.errCancel.classList.toggle('hidden', !opts.cancel);
    d.errRetry.classList.toggle('hidden', opts.retry === false);
    d.error.classList.remove('hidden');
    return new Promise((res) => {
      d.errRetry.onclick = () => { d.error.classList.add('hidden'); res('retry'); };
      d.errCancel.onclick = () => { d.error.classList.add('hidden'); res('cancel'); };
    });
  }

  /** Darken / clear the screen for a trip. `text` names where it goes (shown with a spinner when the trip takes a while). */
  fade(on, text) {
    const f = this.d.fade, t = f.querySelector('#fade-text');
    if (on && t) t.textContent = text || '移動しています…';
    f.classList.toggle('on', !!on);
    return sleep(on ? 340 : 60);
  }

  toast(text, sub, ms = 2600) {
    const box = this.d.toasts;
    while (box.children.length >= 3) box.firstChild.remove();
    const t = el('div', 'toast');
    if (sub) t.appendChild(el('small', null, sub));
    t.appendChild(document.createTextNode(text));
    box.appendChild(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 420); }, ms);
  }

  /**
   * What a long wait is about, over the dark screen of a trip or over the ride (on the title screen in the line below the
   * bar), with a button to call it off. null: not a long wait (any more).
   */
  _waitNote(text, onCancel, label) {
    const d = this.d;
    if (!this.started) { if (text) d.bootMsg.textContent = text; return; }
    d.wait.classList.toggle('hidden', !text);
    if (!text) return;
    if (d.waitText.textContent !== text) d.waitText.textContent = text;
    d.waitCancel.classList.toggle('hidden', !onCancel);
    d.waitCancel.textContent = label || 'やめる';
    d.waitCancel.onclick = onCancel;
  }

  /**
   * Wait until the world is built at (x,z). As long as data keeps arriving and cells get finished it goes on, however slow the
   * link: after ten seconds it says so and can be called off. Shows a retry dialog on failure, or when nothing has happened for
   * 75 s. Resolves true when ready, false when the user gave up (only possible with opts.cancel). opts.reach: what lies as
   * near as that is enough (a first look at the place, see _settle).
   */
  async waitWorld(x, z, opts = {}) {
    const G = this.G, world = G.world, bytes = () => world.netBytes + (G.terrain ? G.terrain.netBytes : 0);
    const trip = opts.trip || (opts.trip = { t: performance.now(), b: bytes() });      // (one trip may wait more than once)
    for (;;) {
      let err = null, quit = false;
      try {
        await new Promise((resolve, reject) => {
          let fin = false, seen = -1, news = performance.now();
          const end = (f, v) => { if (!fin) { fin = true; clearInterval(iv); this._waitNote(null); f(v); } };
          const ok = () => end(resolve), ng = (e) => end(reject, e instanceof Error ? e : new Error(String(e || 'load failed')));
          const iv = setInterval(() => {
            let ready = false;
            try { ready = world.isReadyAt(x, z, opts.reach); } catch (e) { /* not ready */ }
            if (ready) { ok(); return; }
            if (world.status && world.status.failed) { ng(new Error(world.status.error || 'tile fetch failed')); return; }
            const t = performance.now(), n = world.stats.cellsBuilt;
            if (n !== seen) { seen = n; news = t; }
            news = Math.max(news, world.netAt, G.terrain ? G.terrain.newsAt : 0);
            if (t - news > 75000) ng(new Error('timeout'));
            else if (t - trip.t > 10000) {
              const c = world._progress(x, z, opts.reach), load = world.groundFirst();
              if (load) trip.slow = true;
              this._waitNote(load && t - news > 10000 ? 'サーバーの応答を待っています'
                : load ? `地図データを受信しています（${((bytes() - trip.b) / 1e6).toFixed(1)} MB）` : `街を組み立てています（${c[0]} / ${c[1]}）`,
              opts.cancel ? () => { quit = true; ok(); } : null, opts.cancelLabel);
            }
          }, 200);
          let p;
          try { p = world.whenReadyAt(x, z, opts.reach); } catch (e) { ng(e); return; }
          if (p && p.then) p.then(ok, ng);
        });
      } catch (e) { err = e; }
      if (quit) { world.forget(x, z); return false; }
      // (the nearest real buildings and what stands along the streets are waited for too, unless the link has shown that they cannot be here in a few seconds)
      if (!err) {
        if (G.plateau && !opts.reach && !trip.slow) await G.plateau.whenSettled(x, z);
        if (G.props && !opts.reach && !trip.slow && G.noRender) await G.props.whenSettled(x, z);         // (what stands along the streets there)
        return true;
      }
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      const choice = await this.showError(
        offline ? 'インターネットに接続されていないようです。接続を確認して、もう一度お試しください。'
          : '地図データを取得できませんでした。通信環境を確認して、もう一度お試しください。',
        { title: '地図データの取得に失敗しました', detail: err.message || '', cancel: !!opts.cancel, cancelLabel: opts.cancelLabel });
      if (choice === 'cancel') { world.forget(x, z); if (world.retry) world.retry(); return false; }
      if (world.retry) world.retry();
    }
  }

  // ------------------------------------------------------------------ travel
  /**
   * What speaks against (x, z) as a place to arrive at, in metres of detour worth making to avoid it: a slope, a drop or a
   * wall right beside it, the edge of a bank, a bridge overhead. 0 = level, open ground. low: the ground counts even where
   * a bridge passes above it (a street below), otherwise what carries somebody there: the bridge.
   */
  _footing(x, z, low) {
    const w = this.G.world, y = low ? w.terrainY(x, z) : w.floorY(x, z), deck = y > w.terrainY(x, z) + 0.05;
    let f = 0;
    if (!deck) {
      f = Math.min(120, Math.max(0, w.surfaceNormal(x, z, this._nrm || (this._nrm = {})).slope - 0.06) * 200);
      const d = w.shoreDist(x, z, 4);
      if (d < 4) f += d < 1 ? 120 : (4 - d) * 15;
      if (w.bridgeOver(x, z, 1.5)) f += 120;
    }
    let rough = 0;
    for (let k = 0; k < 16; k++) {
      const a = k * Math.PI / 4, r = k < 8 ? 1.6 : 3.5, e = Math.abs(w.floorY(x + Math.sin(a) * r, z + Math.cos(a) * r, y) - y) - 0.15 * r;
      if (e > rough) rough = e;
    }
    return f + Math.min(100, rough * 60);
  }

  /**
   * A place to stand near (x,z) in front of a station: the pavement of a real street (or a footpath / station
   * forecourt), clear of buildings, water, railway tracks and traffic lanes, rather on level ground than on a slope or at
   * an edge (see _footing). null if nothing suitable is loaded.
   * `accept(x, z)` may veto spots (a freely chosen point must not end beyond the border of Tokyo).
   * known: how far around the place everything is loaded that counts; the answer says (sure) whether more could change it.
   */
  _streetSpot(x, z, accept, known = 0) { return run(this._streetSpotSteps(x, z, accept, known)); }
  // (the same in small steps: thousands of candidates stand along the streets around a large station)
  // (beside: next to a street without a pavement he stands outside of its edge, not on it)
  * _streetSpotSteps(x, z, accept, known = 0, beside = false) {
    const world = this.G.world;
    if (!world || !world.cells || !world.cells.forEach) return null;
    const R = 280;
    const SIDE = { trunk: 1, primary: 1, secondary: 1, tertiary: 1 };
    const cells = [], rails = [], lanes = [], laneRoad = [], cand = [];
    try {
      for (const c of [...world.cells.values()]) {
        if (c.x1 < x - R - 40 || c.x0 > x + R + 40 || c.z1 < z - R - 40 || c.z0 > z + R + 40 || !c.roads) continue;
        cells.push(c);
        for (const r of c.roads) {
          if (due()) yield;
          if (r.tunnel || r.cls === 'pier') continue;
          const pts = r.pts, isRail = r.cls === 'rail' || r.cls === 'transit', isPath = r.cls === 'path';
          const vehicle = !isRail && !isPath && !(r.cls === 'motorway' && r.bridge);      // elevated expressway decks pass overhead
          // how this road offers standing room: off = distance from the centreline, pen = preference (m)
          let off = -1, pen = 0;
          if (r.bridge || isRail || r.cls === 'motorway') off = -1;
          else if (isPath) { if (r.sub !== 'platform' && r.sub !== 'steps') { off = 0; pen = 10; } }
          else if (r.sidewalk > 0) off = r.width / 2 + r.sidewalk / 2;
          else if (SIDE[r.cls]) { off = r.width / 2 + 0.8; pen = 8; }
          else if (r.cls === 'minor') { off = beside ? r.width / 2 + 0.9 : Math.max(0.8, r.width / 2 - 0.9); pen = 14; }
          else if (r.cls === 'service') { off = r.width / 2 + 0.8; pen = 24; }
          for (let i = 0; i + 3 < pts.length; i += 2) {
            const ax = pts[i], az = pts[i + 1], bx = pts[i + 2], bz = pts[i + 3];
            if (Math.max(ax, bx) < x - R - 20 || Math.min(ax, bx) > x + R + 20 || Math.max(az, bz) < z - R - 20 || Math.min(az, bz) > z + R + 20) continue;
            if (isRail) rails.push(ax, az, bx, bz);
            else if (vehicle) { lanes.push(ax, az, bx, bz); laneRoad.push(r); }
            if (off < 0) continue;
            const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
            if (len < 0.5 || (r.on && r.on[i >> 1])) continue;              // (not on a bridge)
            const nx = -dz / len, nz = dx / len, n = Math.max(1, Math.round(len / 7));
            for (let k = 0; k <= n; k++) {
              const t = (k + 0.5) / (n + 1), cx = ax + dx * t, cz = az + dz * t;
              for (let side = -1; side <= 1; side += 2) {
                if (side > 0 && r.swSide === 1 && r.sidewalk > 0) break;     // one half of a divided road: its only pavement is on the left
                const px = cx + nx * off * side, pz = cz + nz * off * side;
                const dd = Math.hypot(px - x, pz - z);
                if (dd <= R) cand.push({ x: px, z: pz, s: dd + pen, f: -1, road: r, nx: nx * side, nz: nz * side });
                if (off === 0) break;
              }
            }
          }
        }
      }
      cand.sort((p, q) => p.s - q.s);
      // squared distance from (px,pz) to segment i of a flat [ax,az,bx,bz,...] list; the closest point goes to `near`
      const near = { x: 0, z: 0 };
      const segD2 = (arr, i, px, pz) => {
        const ax = arr[i], az = arr[i + 1], ex = arr[i + 2] - ax, ez = arr[i + 3] - az, l2 = ex * ex + ez * ez;
        let t = l2 > 1e-9 ? ((px - ax) * ex + (pz - az) * ez) / l2 : 0;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        near.x = ax + ex * t; near.z = az + ez * t;
        return (near.x - px) * (near.x - px) + (near.z - pz) * (near.z - pz);
      };
      const lim = Math.min(cand.length, 6000), side = new Float64Array(64);
      const self = this, pick = function* (RAIL_CLEAR, WALL_CLEAR = 0.6) {
        let best = null;
        next: for (let i = 0; i < lim; i++) {
        if ((i & 7) === 7 && due()) yield;
        const c = cand[i], own = c.road, ownMinor = own.cls === 'minor' || own.cls === 'service' || own.cls === 'path';
        if (best && c.s >= best.s + best.f) break;                         // what comes now is no better on the best of grounds
        let built = false;
        for (const cell of cells) if (c.x >= cell.x0 && c.x <= cell.x1 && c.z >= cell.z0 && c.z <= cell.z1) { built = true; break; }
        if (!built) continue;
        // not on the tracks, and not on a strip of ground with tracks on both sides (rail yards, between viaducts)
        let rn = 0;
        for (let k = 0; k < rails.length; k += 4) {
          const d2 = segD2(rails, k, c.x, c.z);
          if (d2 < RAIL_CLEAR * RAIL_CLEAR) continue next;
          if (d2 < 32 * 32) {
            const d = Math.sqrt(d2), ux = (near.x - c.x) / d, uz = (near.z - c.z) / d;
            for (let m = 0; m < rn; m += 2) if (ux * side[m] + uz * side[m + 1] < -0.5) continue next;
            if (rn < side.length) { side[rn++] = ux; side[rn++] = uz; }
          }
        }
        for (let k = 0, j = 0; k < lanes.length; k += 4, j++) {
          const r = laneRoad[j];
          if (r === own) continue;
          const minor = r.cls === 'minor' || r.cls === 'service';
          const hw = r.width / 2, d2 = segD2(lanes, k, c.x, c.z);
          // inside another carriageway (the edge of a back street is fine when standing on a back street anyway)
          const lim2 = minor && own.cls === 'minor' && !beside ? Math.max(0.6, hw - 1.2) : hw + 0.3;
          if (d2 < lim2 * lim2) continue next;
          // a strip between two carriageways (median): another main road runs right behind this kerb
          if (!minor && !ownMinor && d2 < (hw + 5) * (hw + 5)) {
            const vx = near.x - c.x, vz = near.z - c.z;
            if (vx * c.nx + vz * c.nz > 0.7 * Math.sqrt(d2)) continue next;
          }
        }
        if (world.isBlocked(c.x, c.z, WALL_CLEAR, true) || world._wetAt(c.x, c.z)) continue;
        if (accept && !accept(c.x, c.z)) continue;
        if (shut.length && isShut(c)) continue;
        if (c.f < 0) c.f = self._footing(c.x, c.z, true);
        if (!best || c.s + c.f < best.s + best.f) best = c;
        }
        return best;
      };
      // (ground shut in on all sides is no place to arrive at: look again without it)
      const shut = [], isShut = (c) => { for (let k = 0; k < shut.length; k += 2) if (Math.abs(shut[k] - c.x) < 0.8 && Math.abs(shut[k + 1] - c.z) < 0.8) return true; return false; };
      const cost = (c) => c.s + c.f, spot = (c) => ({ x: c.x, z: c.z, low: true });
      // well away from the tracks if such a spot is not much farther (passing trains, camera behind the player)
      for (let turn = 0; ; turn++) {
      const tight = yield* pick(6);
      if (!tight) return null;
      const roomy = yield* pick(14);
      const c = roomy && cost(roomy) <= cost(tight) + 90 ? roomy : tight;
      // … and off the walls when open ground is about as near: room for the camera behind the player
      const open = yield* pick(c === roomy ? 14 : 6, 2.6);
      // (a spot costs its distance at least: none beyond `known` can take the place of one that costs less)
      const sure = c === roomy && cost(roomy) < known && ((open && cost(open) < known) || cost(roomy) + 30 < known);
      const end = open && cost(open) <= cost(c) + 30 ? open : c, pl = self.G.player;
      const pen = turn < 8 && pl && pl._pennedSteps ? yield* pl._pennedSteps(end.x, end.z, world.terrainY(end.x, end.z)) : null;
      if (!pen) return Object.assign(spot(end), { sure });
      shut.push(...pen);
      }
    } catch (e) { console.error(e); }
    return null;
  }

  /**
   * Where somebody stands who arrives at the station at (x, z): where _streetSpot says, if walkers may stand there; else at the nearest place for
   * walkers beside that one; else at the best one around the station's point. null: nothing suitable is loaded.
   * known, sure: as in _streetSpot. far: how far from (x, z) something could have changed the answer (m), if farther than the place lies.
   */
  * _stationSteps(x, z, known) {
    const world = this.G.world, p = yield* this._streetSpotSteps(x, z, null, known);
    let w = p;
    if (!w) { try { w = world.nearestWalkable(x, z); } catch (e) { w = null; } }
    const d = w ? Math.hypot(w.x - x, w.z - z) : 0;
    let q = w ? yield* this._groundSteps(w.x, w.z, ASIDE, 0) : null;
    if (q && q.stay) return p || { x: w.x, z: w.z, low: true };
    if (q) return Object.assign(q, { sure: !!(p && p.sure), far: d + Math.hypot(q.x - w.x, q.z - w.z) });
    q = (yield* this._groundSteps(x, z, 100, 1)) || (yield* this._groundSteps(x, z, 280, 1)) || (yield* this._streetSpotSteps(x, z, null, 0, true)) || (yield* this._groundSteps(w ? w.x : x, w ? w.z : z, 100, 2));
    return q && Object.assign(q, { sure: false, far: Math.max(d + ASIDE, Math.hypot(q.x - x, q.z - z)) });
  }
  /**
   * The nearest place for walkers within R m of (x, z). Never a carriageway (nor a crossing on it), an island or a strip between two of them, a track, a
   * platform, a stair, water, a house, a wall, or the ground under or beside a bridge.
   * how: 0 = (x, z) is where somebody would stand otherwise: {stay: true} if that is such a place, else a pavement or a square close by, a footway if
   * it is nearer, the ground beside a street if there is nothing else, and never across a track; 1 = (x, z) is the point of a station: squares
   * first, what is far from any street or beyond the tracks last; 2 = any ground.
   */
  * _groundSteps(x, z, R, how) {
    const world = this.G.world, pl = this.G.player;
    if (!world || !world.cells || !world.cells.forEach) return null;
    try {
      const S = R + 40, STREET = 25, BACK = { minor: 1, service: 1 }, PEN = how ? [0, 25, 40, 60, 0] : [0, 0, 8, 30];      // (the detour worth to avoid a kind of ground: square, pavement, footway, beside a street)
      const rails = [], low = [], stairs = [], sw = [], lanes = [], hw = [], road = [], over = [], ways = [], areas = [];      // (low: is the track on the ground? over: is the carriageway on a bridge?)
      for (const c of world.cells.values()) {
        if (!c.roads || c.x1 < x - S || c.x0 > x + S || c.z1 < z - S || c.z0 > z + S) continue;
        areas.push(c.areas);
        for (const r of c.roads) {
          if (due()) yield;
          if (r.tunnel || r.cls === 'pier') continue;
          const p = r.pts, rail = r.cls === 'rail' || r.cls === 'transit', path = r.cls === 'path', no = r.bridge || rail || r.cls === 'motorway' || r.sub === 'steps' || r.sub === 'platform';
          for (let i = 0; i + 3 < p.length; i += 2) {
            const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3], up = !!(r.bridge || (r.on && r.on[i >> 1]));
            if (Math.max(ax, bx) < x - S || Math.min(ax, bx) > x + S || Math.max(az, bz) < z - S || Math.min(az, bz) > z + S) continue;
            if (rail) { rails.push(ax, az, bx, bz); low.push(!up); }
            else if (path) { if (r.sub === 'steps') { stairs.push(ax, az, bx, bz); sw.push(Math.max(1, r.width / 2)); } }
            else if (!(r.cls === 'motorway' && r.bridge)) { lanes.push(ax, az, bx, bz); hw.push(r.width / 2); road.push(r); over.push(up); }
            if (!no && !up) ways.push(r, i);
          }
        }
      }
      const to = { x: 0, z: 0 }, side = [], strip = [], ring = [];
      // squared distance to segment k; `to`: the way there
      const near = (arr, k, px, pz) => {
        const ax = arr[k], az = arr[k + 1], ex = arr[k + 2] - ax, ez = arr[k + 3] - az, l2 = ex * ex + ez * ez;
        let t = l2 > 1e-9 ? ((px - ax) * ex + (pz - az) * ez) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
        to.x = ax + ex * t - px; to.z = az + ez * t - pz;
        return to.x * to.x + to.z * to.z;
      };
      // how many tracks on the ground does the straight way from (x, z) to (px, pz) cross?
      const crossed = (px, pz) => {
        const dx = px - x, dz = pz - z;
        let n = 0;
        for (let k = 0, j = 0; k < rails.length; k += 4, j++) {
          if (!low[j]) continue;
          const ax = rails[k] - x, az = rails[k + 1] - z, bx = rails[k + 2] - x, bz = rails[k + 3] - z, a = dx * az - dz * ax, b = dx * bz - dz * bx;
          if ((a > 0) === (b > 0)) continue;
          const ex = bx - ax, ez = bz - az, u = ex * az - ez * ax, v = ex * (az - dz) - ez * (ax - dx);
          if ((u > 0) !== (v > 0)) n++;
        }
        return n;
      };
      // Ground with carriageways all around it before there is a house or 7 m of open ground: a traffic island. (`ring`: the carriageways close by.)
      const island = (px, pz) => {
        if (ring.length < 2) return false;
        next: for (let a = 0; a < 12; a++) {
          const ux = Math.sin(a * Math.PI / 6), uz = Math.cos(a * Math.PI / 6);
          for (let d = 1; d <= 7; d += 1.2) {
            const qx = px + ux * d, qz = pz + uz * d;
            for (const j of ring) if (near(lanes, j * 4, qx, qz) < hw[j] * hw[j]) continue next;
            if (world.isBlocked(qx, qz, 0.2)) return false;
          }
          return false;
        }
        return true;
      };
      let street = 0, track = 0;      // (of the place asked about last: m to the nearest carriageway, m² to the nearest track)
      // May somebody stand there? edge: so far from every carriageway (m); easy: it is the place he would have anyway.
      const fits = (px, pz, edge, easy) => {
        if (!world.cellAt(px, pz)) return false;
        street = track = Infinity;
        side.length = strip.length = ring.length = 0;
        // (not on the tracks, and not between tracks on both sides)
        for (let k = 0; k < rails.length; k += 4) {
          const d = near(rails, k, px, pz);
          if (d < 36) return false;
          if (d < track) track = d;
          if (d > 1024) continue;
          const l = Math.sqrt(d), ux = to.x / l, uz = to.z / l;
          for (let m = 0; m < side.length; m += 2) if (ux * side[m] + uz * side[m + 1] < -0.5) return false;
          side.push(ux, uz);
        }
        for (let k = 0, j = 0; k < stairs.length; k += 4, j++) { const lim = easy ? sw[j] + 0.3 : 2.5; if (near(stairs, k, px, pz) < lim * lim) return false; }
        for (let k = 0, j = 0; k < lanes.length; k += 4, j++) {
          const l = Math.sqrt(near(lanes, k, px, pz)), e = l - hw[j];
          if (e < edge) return false;
          if (over[j]) continue;
          if (e < street) street = e;
          if (e < 8) ring.push(j);
          if (e > 7) continue;
          // (a strip between two carriageways: one close on this side, another on the opposite one)
          const ux = to.x / l, uz = to.z / l, back = BACK[road[j].cls] ? 1 : 0;
          for (let m = 0; m < strip.length; m += 4) if (ux * strip[m] + uz * strip[m + 1] < -0.7 && e + strip[m + 2] < (back || strip[m + 3] ? 3.5 : 7)) return false;
          strip.push(ux, uz, e, back);
        }
        if (world.platformAt(px, pz) || world.isBlocked(px, pz, easy ? 0.5 : 0.7, true) || world._wetAt(px, pz)) return false;
        const y = world.terrainY(px, pz);
        return !(world.bridgeOver(px, pz, easy ? 0.5 : 1.5) || Math.abs(world.floorY(px, pz) - y) > 0.05 || world.barred(px, pz, easy ? 0.35 : 0.5, y) || island(px, pz));
      };
      if (!how && fits(x, z, 0.3, true)) return { stay: true };

      const squares = [], cand = [];
      const add = (px, pz, kind, edge) => { const d = Math.hypot(px - x, pz - z); if (d <= R) cand.push({ x: px, z: pz, s: d + PEN[kind], kind, edge }); };
      if (how === 2) { for (let i = -R; i <= R; i += 4) for (let j = -R; j <= R; j += 4) add(x + i, z + j, 4, 0.5); }
      else {
        for (const list of areas) for (const a of list) if (a.kind === 'pedestrian' && !a.over && !a.carried && a.y !== a.y) {
          const q = a.ring, D = how ? 4 : 2;
          let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
          for (let i = 0; i < q.length; i += 2) { x0 = Math.min(x0, q[i]); x1 = Math.max(x1, q[i]); z0 = Math.min(z0, q[i + 1]); z1 = Math.max(z1, q[i + 1]); }
          if (x1 < x - R || x0 > x + R || z1 < z - R || z0 > z + R) continue;
          squares.push(q);
          if (due()) yield;
          for (let i = Math.ceil(Math.max(x0 - x, -R) / D), e = Math.min(x1 - x, R) / D; i <= e; i++) for (let j = Math.ceil(Math.max(z0 - z, -R) / D), g = Math.min(z1 - z, R) / D; j <= g; j++) if (pointInRing(q, x + i * D, z + j * D)) add(x + i * D, z + j * D, 0, 1);
        }
        for (let w = 0; w < ways.length; w += 2) {
          if (due()) yield;
          const r = ways[w], i = ways[w + 1], p = r.pts, ax = p[i], az = p[i + 1], dx = p[i + 2] - ax, dz = p[i + 3] - az, len = Math.hypot(dx, dz), path = r.cls === 'path', walk = !path && r.sidewalk > 0;
          if (len < 0.5) continue;
          const off = path ? 0 : r.width / 2 + (walk ? r.sidewalk / 2 : 0.9), kind = path ? 2 : walk ? 1 : 3, edge = walk ? Math.min(0.8, r.sidewalk / 2 - 0.05) : 0.8, n = Math.max(1, Math.round(len / (how ? 5 : 3)));
          for (let k = 0; k <= n; k++) for (let s = -1; s <= (path || (walk && r.swSide === 1) ? -1 : 1); s += 2) {      // (one half of a divided road has its only pavement on the left)
            const t = (k + 0.5) / (n + 1);
            add(ax + dx * t - dz / len * off * s, az + dz * t + dx / len * off * s, kind, edge);
          }
        }
      }
      cand.sort((p, q) => p.s - q.s || p.x - q.x || p.z - q.z);      // (whatever the order the cells came in)
      if (cand.length > 6000) cand.length = 6000;
      // (the point of a station is often in the middle of its tracks: no side is its own then)
      let far = 0;
      if (how === 1) {
        let d0 = 1600, k0 = -1;
        far = 100;
        for (let k = 0, j = 0; k < rails.length; k += 4, j++) if (low[j]) { const d = near(rails, k, x, z); if (d < d0) { d0 = d; k0 = k; } }
        if (k0 >= 0) { const ex = rails[k0 + 2] - rails[k0], ez = rails[k0 + 3] - rails[k0 + 1], l = Math.hypot(ex, ez) || 1, nx = -ez / l * 60, nz = ex / l * 60; if (d0 < 4 || (crossed(x + nx, z + nz) && crossed(x - nx, z - nz))) far = 0; }
      }
      const onSquare = (px, pz) => { for (const q of squares) if (pointInRing(q, px, pz)) return true; return false; };
      // does the kind of ground he is to stand on go on around him?
      const inside = (c) => {
        if (c.kind > 1) return true;
        for (let k = 0; k < 4; k++) {
          const r = c.kind ? 0.4 : 1.5, px = c.x + (k === 0 ? r : k === 1 ? -r : 0), pz = c.z + (k === 2 ? r : k === 3 ? -r : 0);
          if (c.kind ? !(world.kerbAt(px, pz) > 0.1) : !onSquare(px, pz)) return false;
        }
        return true;
      };
      const judge = (c) => {
        const n = how === 2 ? 0 : crossed(c.x, c.z);
        if ((!how && n) || !fits(c.x, c.z, c.edge, false) || !inside(c)) return Infinity;
        const foot = this._footing(c.x, c.z, true), away = c.kind === 4 ? 0 : street - STREET;
        if (foot > 90 || (!how && c.kind === 0 && away > 0)) return Infinity;      // (a slope, an edge; a square that no street leads to)
        // (rather with room for the camera behind him, and not right beside the tracks)
        return foot + (n ? far + 5 * Math.min(n, 8) : 0) + (how && away > 0 ? Math.min(150, 3 * away) : 0) + (world.isBlocked(c.x, c.z, 2.6) ? (how ? 12 : 4) : 0) + (track < 196 ? (how ? 15 : 4) : 0);
      };
      // The street rule has just found (x, z) not to be shut in (js/player.js _pennedSteps). Can he walk straight there from c? Then c is not shut in either.
      const joined = (c) => {
        const L = pl._openAt, y = world.terrainY(c.x, c.z);
        if (how || !L || L.x !== x || L.z !== z || L.rev !== world._rev || L.wrev !== world._wrev) return false;
        for (let px = c.x, pz = c.z, fy = y, l = Math.hypot(x - px, z - pz); ;) {
          if (l < 0.15) { if (Math.abs(fy - L.y) > 0.5) return false; break; }
          const s = Math.min(1, 0.1 / l), q = pl._hop(px, pz, (x - px) * s, (z - pz) * s, fy), d = q ? Math.hypot(x - q.x, z - q.z) : l;
          if (d > l - 0.02) return false;
          px = q.x; pz = q.z; l = d; fy = +world.floorY(px, pz, fy) || 0;
        }
        pl._openAt = Object.assign({}, L, { x: c.x, z: c.z, y, t: performance.now() });
        return true;
      };
      const shut = [], isShut = (c) => { for (let k = 0; k < shut.length; k += 2) if (Math.abs(shut[k] - c.x) < 0.8 && Math.abs(shut[k + 1] - c.z) < 0.8) return true; return false; };
      for (let turn = 0; turn < 12; turn++) {
        let best = null;
        for (let i = 0; i < cand.length && !(best && cand[i].s >= best.s + best.f); i++) {
          const c = cand[i];
          if ((i & 7) === 7 && due()) yield;
          if (c.f === undefined) c.f = judge(c);
          if (c.f < Infinity && !isShut(c) && (!best || c.s + c.f < best.s + best.f)) best = c;
        }
        if (!best || (how === 1 && R < 280 && best.s + best.f > R + 60)) break;      // (what lies further away may be better)
        const pen = pl && pl._pennedSteps && !joined(best) ? yield* pl._pennedSteps(best.x, best.z, world.terrainY(best.x, best.z)) : null;
        if (!pen) return { x: best.x, z: best.z, low: true, kind: best.kind, how };
        shut.push(...pen);
      }
    } catch (e) { console.error(e); }
    return null;
  }

  /** True if (x,z) keeps `clear` metres from every surface railway track of the loaded cells. */
  _offTracks(x, z, clear) {
    let ok = true;
    try {
      this.G.world.cells.forEach((c) => {
        if (!ok || !c.roads || c.x1 < x - clear || c.x0 > x + clear || c.z1 < z - clear || c.z0 > z + clear) return;
        for (const r of c.roads) {
          if (r.tunnel || (r.cls !== 'rail' && r.cls !== 'transit')) continue;
          const pts = r.pts;
          for (let i = 0; i + 3 < pts.length; i += 2) {
            const ax = pts[i], az = pts[i + 1], ex = pts[i + 2] - ax, ez = pts[i + 3] - az, l2 = ex * ex + ez * ez;
            let t = l2 > 1e-9 ? ((x - ax) * ex + (z - az) * ez) / l2 : 0;
            t = t < 0 ? 0 : t > 1 ? 1 : t;
            if (Math.hypot(ax + ex * t - x, az + ez * t - z) < clear) { ok = false; return; }
          }
        }
      });
    } catch (e) { /* treat as clear */ }
    return ok;
  }

  // The footbridge or the deck for walkers under the finger (at most 2.5 m beside it), if one can walk on from there; else null.
  _deckSpot(x, z) {
    const w = this.G.world, pl = this.G.player;
    try {
      if (!w.isReadyAt(x, z)) return null;
      for (const r of [0, 1.2, 2.5]) for (let k = 0; k < (r ? 8 : 1); k++) {
        const px = x + Math.sin(k * Math.PI / 4) * r, pz = z + Math.cos(k * Math.PI / 4) * r, d = w._decksAt(px, pz, undefined, 0).deck;
        if (!d || d.stair || !(d.path || d.ring) || d.low) continue;
        const y = w.floorY(px, pz), c = w.collide(px, pz, 0.45, y);
        if (y - w.terrainY(px, pz) < 1.6 || c.stop || Math.hypot(c.x - px, c.z - pz) > 0.02 || w.isBlocked(px, pz, 0.4, true, y)) continue;
        if (pl._canLeave(px, pz, y, 4, 0)) return { x: px, z: pz };
      }
    } catch (e) { console.error(e); }
    return null;
  }

  _inTokyo(px, pz) { const P = this.G.places; if (!P) return true; const l = worldToLonLat(px, pz); return !!P.wardAt(l.lon, l.lat); }
  /**
   * Where a trip to a freely chosen map point (x,z) ends: on or beside a street, the standing place of that street;
   * on open ground that is not walled in, the point itself; otherwise the nearest pavement, path or open ground.
   * Never inside buildings, water or railway land, never on the carriageway of a main road and never outside Tokyo.
   * null if nothing suitable is loaded around the point.
   */
  // street: what _streetSpot says there, if that is known already.
  _pointSpot(x, z, known, street) {
    const G = this.G, world = G.world;
    if (!world || !world.cells || !world.cells.forEach) return null;
    const up = this._deckSpot(x, z);
    if (up) return up;
    const inTokyo = (px, pz) => this._inTokyo(px, pz);
    try {
      const s = street !== undefined ? street : this._streetSpot(x, z, inTokyo, known);
      const ds = s ? Math.hypot(s.x - x, s.z - z) : Infinity;
      if (ds <= 8) return s;
      // ---- the ground around the point: railway tracks, carriageways of main roads, ways a person can walk along
      const RR = 200, MAIN = { motorway: 1, trunk: 1, primary: 1, secondary: 1, tertiary: 1 };
      const rails = [], lanes = [], laneHW = [], ways = [], wayHW = [];
      world.cells.forEach((c) => {
        if (!c.roads || c.x1 < x - RR || c.x0 > x + RR || c.z1 < z - RR || c.z0 > z + RR) return;
        for (const r of c.roads) {
          if (r.tunnel) continue;
          const isRail = r.cls === 'rail' || r.cls === 'transit';
          const lane = !isRail && !(r.cls === 'motorway' && r.bridge) && MAIN[r.cls];                 // elevated decks pass overhead
          const way = !isRail && !r.bridge && r.cls !== 'motorway' && r.cls !== 'pier' && r.sub !== 'platform';
          const pts = r.pts;
          for (let i = 0; i + 3 < pts.length; i += 2) {
            const ax = pts[i], az = pts[i + 1], bx = pts[i + 2], bz = pts[i + 3];
            if (Math.max(ax, bx) < x - RR || Math.min(ax, bx) > x + RR || Math.max(az, bz) < z - RR || Math.min(az, bz) > z + RR) continue;
            if (isRail) rails.push(ax, az, bx, bz);
            if (lane) { lanes.push(ax, az, bx, bz); laneHW.push(r.width / 2); }
            if (way) { ways.push(ax, az, bx, bz); wayHW.push(r.width / 2 + (r.sidewalk || 0)); }
          }
        }
      });
      const near = { x: 0, z: 0 };
      // squared distance from (px,pz) to segment i of a flat [ax,az,bx,bz,...] list; the closest point goes to `near`
      const segD2 = (arr, i, px, pz) => {
        const ax = arr[i], az = arr[i + 1], ex = arr[i + 2] - ax, ez = arr[i + 3] - az, l2 = ex * ex + ez * ez;
        let t = l2 > 1e-9 ? ((px - ax) * ex + (pz - az) * ez) / l2 : 0;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        near.x = ax + ex * t; near.z = az + ez * t;
        return (near.x - px) * (near.x - px) + (near.z - pz) * (near.z - pz);
      };
      // nothing pushes a body of radius r away from (px,pz): no building, wall or fence, and it is not out on open water
      // (far from every bank there is nowhere to push to, so the water is asked about separately)
      const free = (px, pz, r) => { const c = world.collide(px, pz, r); return Math.abs(c.x - px) < 0.02 && Math.abs(c.z - pz) < 0.02 && !world.isBlocked(px, pz, r, true); };
      const offRails = (px, pz, clear) => { for (let k = 0; k < rails.length; k += 4) if (segD2(rails, k, px, pz) < clear * clear) return false; return true; };
      const side = new Float64Array(32);
      // a place to stand: free ground in a built cell that is not too steep and no edge, off the tracks (and not on a strip
      // with tracks on both sides), off the carriageway of every main road, inside Tokyo
      const stand = (px, pz) => {
        if (!world.cellAt(px, pz) || !free(px, pz, 0.45) || this._footing(px, pz) > 150) return false;
        let rn = 0;
        for (let k = 0; k < rails.length; k += 4) {
          const d2 = segD2(rails, k, px, pz);
          if (d2 < 36) return false;
          if (d2 < 32 * 32) {
            const d = Math.sqrt(d2), ux = (near.x - px) / d, uz = (near.z - pz) / d;
            for (let m = 0; m < rn; m += 2) if (ux * side[m] + uz * side[m + 1] < -0.5) return false;
            if (rn < side.length) { side[rn++] = ux; side[rn++] = uz; }
          }
        }
        for (let k = 0, j = 0; k < lanes.length; k += 4, j++) { const lim = laneHW[j] + 0.3; if (segD2(lanes, k, px, pz) < lim * lim) return false; }
        return inTokyo(px, pz);
      };
      const onWay = (px, pz) => { for (let k = 0, j = 0; k < ways.length; k += 4, j++) { const lim = wayHW[j] + 1; if (segD2(ways, k, px, pz) < lim * lim) return true; } return false; };
      // ---- can a person walk away from grid node (i0,j0)? Yes when a walkable way is reached or 60 m of ground is
      // covered; no when the ground turns out to be walled in (courtyard, fenced strip, islet). The search works on a
      // 2 m grid around the chosen point, checks every step for walls and fences, and remembers what it has explored.
      const STEP = 2, DIRS = [1, 0, -1, 0, 0, 1, 0, -1, 1, 1, 1, -1, -1, 1, -1, -1];
      const seen = new Set(), key = (i, j) => (i + 4096) * 8192 + j + 4096;
      const t0 = performance.now();
      let budget = 3200;
      const spent = () => budget <= 0 || performance.now() - t0 > 350;
      const roams = (i0, j0) => {
        const open = [i0, j0];
        seen.add(key(i0, j0));
        while (open.length) {
          // farthest first: open ground is recognised after a few steps
          let bi = 0, bd = -1;
          for (let k = 0; k < open.length; k += 2) { const d = (open[k] - i0) * (open[k] - i0) + (open[k + 1] - j0) * (open[k + 1] - j0); if (d > bd) { bd = d; bi = k; } }
          const ci = open[bi], cj = open[bi + 1];
          open[bi] = open[open.length - 2]; open[bi + 1] = open[open.length - 1]; open.length -= 2;
          const cx = x + ci * STEP, cz = z + cj * STEP;
          if (bd * STEP * STEP >= 3600 || onWay(cx, cz)) return true;
          for (let k = 0; k < 16; k += 2) {
            const ni = ci + DIRS[k], nj = cj + DIRS[k + 1], nk = key(ni, nj);
            if (seen.has(nk)) continue;
            if (spent()) return false;
            budget--;
            const nx = x + ni * STEP, nz = z + nj * STEP, len = Math.hypot(nx - cx, nz - cz);
            let ok = !!world.cellAt(nx, nz) && offRails(nx, nz, 2.5);
            for (let t = 0.5; ok && t <= len + 1e-6; t += 0.5) ok = free(cx + (nx - cx) * t / len, cz + (nz - cz) * t / len, 0.35);
            if (ok) { seen.add(nk); open.push(ni, nj); }
          }
        }
        return false;
      };
      // room for the camera behind the player and a level place for the feet: a few steps on where that is better
      const roomy = (p) => {
        const cost = (qx, qz) => (world.isBlocked(qx, qz, 2.6) ? 25 : 0) + this._footing(qx, qz);
        let best = p, bc = cost(p.x, p.z);
        for (const rr of [1.6, 3.2, 4.8, 8, 12]) for (let k = 0; k < 8 && rr < bc; k++) {
          const ux = Math.sin(k * Math.PI / 4), uz = Math.cos(k * Math.PI / 4), qx = p.x + ux * rr, qz = p.z + uz * rr;
          if (world.cellAt(qx, qz) === null || rr + cost(qx, qz) >= bc || !stand(qx, qz)) continue;
          let ok = true;
          for (let t = 0.5; ok && t < rr; t += 0.5) ok = free(p.x + ux * t, p.z + uz * t, 0.35);
          if (ok) { best = { x: qx, z: qz }; bc = rr + cost(qx, qz); }
        }
        return best;
      };
      // ---- the chosen point itself, or the nearest open ground around it (4 m lattice, nearest first)
      let g = null;
      if (stand(x, z) && roams(0, 0)) g = { x, z };
      else {
        const GR = 160, n = Math.floor(GR / (STEP * 2)), nodes = [];
        for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const d2 = i * i + j * j; if (d2 > 0 && d2 <= n * n) nodes.push(d2 * 65536 + (i + n) * 256 + j + n); }
        nodes.sort((a, b) => a - b);
        for (let q = 0; q < nodes.length && !g && !spent(); q++) {
          const v = nodes[q] % 65536, i = ((v >> 8) - n) * 2, j = ((v & 255) - n) * 2;
          if (s && Math.sqrt(i * i + j * j) * STEP > ds - 25) break;      // the street spot is as near as anything still to come
          const px = x + i * STEP, pz = z + j * STEP;
          if (seen.has(key(i, j)) || !stand(px, pz)) continue;
          if (roams(i, j)) g = { x: px, z: pz };
        }
      }
      if (g && (!s || Math.hypot(g.x - x, g.z - z) < ds - 25)) return roomy(g);
      return s;
    } catch (e) { console.error(e); }
    return null;
  }

  /**
   * Wait for the map around `target`, decide where a trip to it ends and make sure the map is standing there.
   * Resolves {spot} (spot may be null: use the fallbacks; for a freely chosen point, null with none:true means that
   * there is nowhere to stand) or null when the user gave up.
   */
  // Runs what looks at the city (where to stand, which way to face) in pieces while nobody sees anything. The city holds still meanwhile, as if it were
  // done in one go: no cell, no model and no wall comes or goes between two pieces (js/main.js: G.still).
  async _still(g) { const G = this.G; G.still = true; try { return await spread(g, 40); } finally { G.still = false; } }
  /**
   * What was waited for (waitWorld) lies around `at`. A place to stand that was found for `aim` but lies far from there has been chosen, and the way he
   * will face would be, among houses whose walls are not all known yet: then those are waited for as well, and look() is asked again. Mostly nothing
   * is to be done. → the place
   */
  async _firm(spot, aim, at, look, slow) {
    const G = this.G, W = G.world, P = G.plateau, rev = () => W._rev + ' ' + W._wrev + ' ' + P._coverRev + ' ' + P._passRev;
    for (let i = 0; i < 3 && spot && P && !slow; i++) {
      // (every place nearer to `aim` than this one, and the 45 m that he looks along the streets from here)
      const far = Math.max(Math.hypot(at.x - aim.x, at.z - aim.z) + (spot.far || Math.hypot(spot.x - aim.x, spot.z - aim.z)), Math.hypot(spot.x - at.x, spot.z - at.z) + 50);
      if (far <= WALLS_R) break;
      const was = rev();
      await P.whenSettled(at.x, at.z, 0, far);
      if (rev() === was) break;
      const s = await look();
      if (!s || (s.x === spot.x && s.z === spot.z)) { spot = s || spot; break; }
      spot = s;
    }
    return spot;
  }
  /** The place where the game begins that is asked to begin at (x, z), once waitWorld is through there; null: see _placeSteps. */
  async startSpot(x, z, slow) {
    const look = () => this._still(this._streetSpotSteps(x, z)), at = { x, z };
    return this._firm(await look(), at, at, look, slow);
  }
  async _settle(target, wopt) {
    const G = this.G, world = G.world, aim = target.alt || target;
    const look = async (known) => {
      if (target.station) return this._still(this._stationSteps(aim.x, aim.z, known));
      if (target.point && this._deckSpot(aim.x, aim.z)) return this._pointSpot(aim.x, aim.z, known);
      const s = await this._still(this._streetSpotSteps(aim.x, aim.z, target.point ? (px, pz) => this._inTokyo(px, pz) : null, known));
      return target.point ? this._pointSpot(aim.x, aim.z, known, s) : s;
    };
    // The ground close to the place mostly tells already where the trip ends: then only what lies around that spot is waited for.
    if (!(await this.waitWorld(aim.x, aim.z, Object.assign(wopt, { reach: LOOK })))) return null;
    wopt.reach = undefined;
    // (a station: what is waited for lies around the place beside which he will stand, _stationSteps)
    let spot = await (target.station ? this._still(this._streetSpotSteps(aim.x, aim.z, null, LOOK - 35)) : look(LOOK - 35));      // (a spot is judged by what lies up to 35 m around it)
    if (spot && spot.sure) {
      G.focus = { x: spot.x, z: spot.z };
      if (!(await this.waitWorld(spot.x, spot.z, wopt))) return null;
      const at = spot;
      spot = await this._firm(await look(LOOK - 35), aim, at, () => look(LOOK - 35), wopt.trip && wopt.trip.slow);      // (the real buildings are there now, one of them perhaps on that spot)
      if (spot && spot.sure && target.station && !world.isReadyAt(spot.x, spot.z)) {      // (moved aside: the edge of what he will see from there)
        G.focus = { x: spot.x, z: spot.z };
        if (!(await this.waitWorld(spot.x, spot.z, wopt))) return null;
      }
      if (spot && spot.sure && world.isReadyAt(spot.x, spot.z)) return { spot };
      G.focus = { x: aim.x, z: aim.z };
    }
    if (!(await this.waitWorld(aim.x, aim.z, wopt))) return null;
    for (let i = 0, at = aim; i < 3; i++) {
      spot = await this._firm(await look(), aim, at, look, wopt.trip && wopt.trip.slow);
      if (!spot || world.isReadyAt(spot.x, spot.z)) break;
      at = spot;
      // the spot lies towards the edge of what is loaded: load around it, then look again with the full picture
      G.focus = { x: spot.x, z: spot.z };
      if (!(await this.waitWorld(spot.x, spot.z, wopt))) return null;
    }
    if (target.point && !spot) {
      // nothing around the point itself: the nearest walkable way of everything that is loaded, if it is a safe one
      let w = null;
      try { w = world.nearestWalkable(aim.x, aim.z); } catch (e) { w = null; }
      const ll = w && G.places ? worldToLonLat(w.x, w.z) : null;
      if (w && this._offTracks(w.x, w.z, 6) && !world.isBlocked(w.x, w.z, 0.5, true) && (!ll || G.places.wardAt(ll.lon, ll.lat))) spot = { x: w.x, z: w.z };
      else return { spot: null, none: true };
    }
    return { spot };
  }

  /** Find a standing spot near (x,z) and put the player there, facing away from it. */
  placePlayerNear(x, z, heading, spot) { return run(this._placeSteps(x, z, heading, spot)); }
  /** The same in small pieces, while nobody sees anything yet. Resolves with the place. */
  arriveNear(x, z, heading, spot) { return this._still(this._placeSteps(x, z, heading, spot)); }
  * _placeSteps(x, z, heading, spot) {
    const G = this.G, world = G.world;
    let p = spot || (yield* this._streetSpotSteps(x, z));
    if (!p) {
      let w = null;
      try { w = world.nearestWalkable(x, z); } catch (e) { w = null; }
      if (w && !this._offTracks(w.x, w.z, 4)) {
        // the nearest path runs along the tracks: step away from them if there is free ground nearby
        for (let k = 1; k <= 24 && !p; k++) {
          const a = k * 2.4, rr = 5 + k * 1.5, qx = w.x + Math.sin(a) * rr, qz = w.z + Math.cos(a) * rr;
          try { if (this._offTracks(qx, qz, 4) && !world.isBlocked(qx, qz, 0.6, true) && world.isReadyAt(qx, qz)) p = { x: qx, z: qz }; } catch (e) { /* keep looking */ }
        }
      }
      if (!p) p = w;
    }
    if (!p) { try { p = world.collide(x, z, CONFIG.PLAYER_RADIUS); } catch (e) { p = null; } }
    if (!p) p = { x, z };
    let h = heading;
    if (h == null) {
      const dx = p.x - x, dz = p.z - z;
      h = dx * dx + dz * dz > 4 ? Math.atan2(dx, -dz) : (G.player.heading || 0);
    }
    if (heading == null) {
      // Face the street, not a wall: of 16 directions take the one with the most open view ahead and room for the
      // camera boom behind (off walls and tracks); slightly prefer looking away from the station building.
      // Nothing (a stop sign, a pole, a tree) stands between camera and player.
      let posts = [];
      let best = h, bs = -Infinity;
      try { if (G.props && G.props.standing) posts = G.props.standing(p.x, p.z, 7); } catch (e) { posts = []; }
      try {
        const y0 = p.low ? world.terrainY(p.x, p.z) : world.floorY(p.x, p.z);
        for (let k = 0; k < 16; k++) {
          if (due()) yield;
          const hh = h + k * Math.PI / 8, fx = Math.sin(hh), fz = -Math.cos(hh);
          let boom = 0;
          for (const dd of [2, 4, 6]) {
            const qx = p.x - fx * dd, qz = p.z - fz * dd;
            if (world.isBlocked(qx, qz, 0.4) || !this._offTracks(qx, qz, 2.6)) break;
            if (world.floorY(qx, qz, y0) - y0 > 0.9 + 0.3 * dd || world.roofY(qx, qz, y0) - y0 < 1.9 + 0.2 * dd) break;      // (a bank behind him, a bridge)
            boom = dd;
          }
          let open = 0;
          for (const a of [-0.35, 0, 0.35]) {
            const rx = Math.sin(hh + a), rz = -Math.cos(hh + a);
            let dd = 3;
            for (; dd < 45; dd += 3) {
              const qx = p.x + rx * dd, qz = p.z + rz * dd;
              if (world.isBlocked(qx, qz, 0.6) || world.floorY(qx, qz, y0) - y0 > 1.6 + 0.1 * dd) break;
            }
            open += (a === 0 ? 1 : 0.5) * dd;
          }
          let sc = open + boom * 12 + 6 * Math.cos(k * Math.PI / 8);
          for (let i = 0; i < posts.length; i += 4) {
            const back = -(posts[i] - p.x) * fx - (posts[i + 1] - p.z) * fz, side = Math.abs((posts[i] - p.x) * fz - (posts[i + 1] - p.z) * fx);
            if (back > 0.3 && back < 6 && side < 0.75) { sc -= 40; break; }
          }
          if (sc > bs) { bs = sc; best = hh; }
        }
      } catch (e) { best = h; }
      h = best;
    }
    yield;
    G.player.teleport(p.x, p.z, h, p.low ? world.terrainY(p.x, p.z) : undefined);
    try { yield* G.player._freeSteps(G.player.heading); if (G.player.pos.x !== p.x || G.player.pos.z !== p.z) { p = { x: G.player.pos.x, z: G.player.pos.z, low: p.low }; G.player.teleport(p.x, p.z, h, G.player.terrainY); } } catch (e) { console.error(e); }      // (shut in there)
    if (G.followCam) { G.followCam.yaw = h; if (G.followCam.snap) G.followCam.snap(); }
    yield;
    try { if (G.traffic && G.traffic.resetSteps) yield* G.traffic.resetSteps(); } catch (e) { console.error(e); }
    this._lpx = p.x; this._lpz = p.z;
    this.minimap.bearing = h;
    this._acc = 1;
    this._arrival = null;
    return p;
  }

  /** Remember that the player stands at the arrival spot of `station` (boarding stays possible there). */
  setArrival(station) {
    const p = this.G.player.pos;
    this._arrival = station ? { station, x: p.x, z: p.z } : null;
    this._acc = 1;
  }

  /**
   * Teleport to a target {x, z, station?}. With opts.ride = {line, stops, terminal} a train ride is shown meanwhile.
   * A target with point:true is a freely chosen map point: the trip ends at the nearest place where a person can
   * stand (see _pointSpot); alt:{x,z} names walkable ground to look around instead when the point itself lies far
   * out on water, label is the place name shown while the trip loads.
   * Resolves true on arrival, false when the trip was called off (the player then stays where they were).
   */
  async travel(target, opts = {}) {
    const G = this.G;
    if (this.busy) return false;
    this.busy = true;
    const ride = opts.ride || null, aim = target.alt || target;
    let ok = false, failed = false, rideUp = false, loading = true, nowhere = false, moved = 0;
    try {
      const going = opts.toast || target.label || '';
      // from the map of Tokyo: the screen goes dark over the map first, so that the 3D view behind it does not flash up
      const dark = !ride && this._open === 'map';
      if (dark) await this.fade(true, going && going + ' へ移動しています…');
      this.closeAll(true);
      this._pause(true);
      let rideDone = null;
      if (ride) {
        G.noRender = true; rideUp = true;
        rideDone = this.trainRide.start({ line: ride.line, stops: ride.stops, terminal: ride.terminal, isLoading: () => loading });
      } else {
        if (!dark) await this.fade(true, going && going + ' へ移動しています…');
        G.noRender = G.world.hurry = true;                                  // (the screen is dark)
      }
      G.focus = { x: aim.x, z: aim.z };
      const wopt = { cancel: true, cancelLabel: 'やめる' };
      const readyP = (async () => {
        try { return await this._settle(target, wopt); }
        finally { loading = false; }
      })();
      const [res] = await Promise.all([readyP, rideDone]);
      if (res && res.none) nowhere = true;
      else if (res) {
        const p = await this.arriveNear(aim.x, aim.z, null, res.spot);
        if (target.station) this.setArrival(target.station);
        if (target.point) moved = Math.hypot(p.x - target.x, p.z - target.z) / (CONFIG.WORLD_SCALE || 1);
        ok = true;
      }
    } catch (e) { console.error(e); ok = false; failed = true; }
    // hand the game back in a consistent state whatever happened above
    try {
      G.focus = null;
      if (!ok) {
        // staying where we were: the map there may have been released while the destination loaded
        const p = G.player.pos;
        await this.waitWorld(p.x, p.z, { cancel: true, cancelLabel: 'とじる' });
      }
      G.noRender = G.world.hurry = false;
      await nextFrame(); await nextFrame();
      if (rideUp) { if (ok) await sleep(700); await this.trainRide.close(); }
      else await this.fade(false);
    } catch (e) { console.error(e); }
    G.focus = null; G.noRender = G.world.hurry = false;
    this.d.fade.classList.remove('on');
    if (rideUp) this.d.ride.classList.add('hidden');
    this._pause(false);
    this.busy = false;
    this._acc = 1;
    if (ok && target.point) {
      // name the place of arrival as the HUD is about to; say so when the chosen point itself could not be stood on
      const p = G.player.pos, ll = worldToLonLat(p.x, p.z), w = G.places ? G.places.wardAt(ll.lon, ll.lat) : null;
      let town = null;
      try { if (w && this._townOk) { this._curWard = w; town = G.world.townAt(p.x, p.z, this._townOk); } } catch (e) { town = null; }
      const name = w ? w.name + (town && town !== w.name ? ' ' + town : '') : '';
      if (name) this.toast(name, opts.toastSub);
      if (moved > 50) this.toast(`約 ${moved < 995 ? Math.round(moved / 10) * 10 + ' m' : (moved / 1000).toFixed(1) + ' km'} はなれた歩ける場所に到着しました`, 'えらんだ地点には立てないため', 5200);
    } else if (ok && opts.toast) this.toast(opts.toast, opts.toastSub);
    else if (nowhere) this.toast('歩ける場所が見つかりませんでした', '別の地点をえらんでください', 4200);
    else if (failed) this.toast('移動できませんでした', 'もう一度お試しください');
    return ok;
  }

  // Fast travel destinations (list and map): a station, a landmark, or a freely chosen point of the map.
  travelToStation(s) {
    return this.travel({ x: s.x, z: s.z, station: s }, { toast: stName(s), toastSub: 'ファストトラベル' }).then((ok) => { if (ok) this._visit(s, true); return ok; });
  }

  travelToLandmark(l) {
    return this.travel({ x: l.x, z: l.z }, { toast: l.name, toastSub: 'ファストトラベル' }).then((ok) => { if (ok && this.G.save) this.G.save.visitLandmark(l.id); return ok; });
  }

  /** p: {x, z, alt?, label?} — a point picked on the map of Tokyo. Stations and landmarks are not marked as visited by this. */
  travelToPoint(p) {
    const G = this.G, ll = worldToLonLat(p.x, p.z);
    if (G.places && !G.places.wardAt(ll.lon, ll.lat)) { this.toast('東京都の外へは移動できません', '地図の明るい部分からえらんでください', 4200); return Promise.resolve(false); }
    return this.travel({ x: p.x, z: p.z, point: true, alt: p.alt || null, label: p.label || '' }, { toastSub: 'ファストトラベル' });
  }

  // ------------------------------------------------------------------ menu
  closeAll(keepPaused) {
    const d = this.d;
    d.menu.classList.add('hidden'); d.train.classList.add('hidden');
    this._closeMap();
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    this._open = null;
    if (!keepPaused && this.started && !this.busy) this._pause(false);
  }

  // ------------------------------------------------------------------ map of Tokyo (fast travel to any point)
  /**
   * Open the full-screen map. The 3D view is not drawn while it is up (two WebGL scenes at once are too much for a
   * phone); the map itself lives in js/mapview.js, which is fetched on first use together with its library.
   */
  openMap() {
    if (!this.started || this.busy) return;
    const G = this.G, d = this.d;
    if (!d.mapview) return;
    this.closeAll(true);
    this._open = 'map';
    this._pause(true);
    this.minimap.toggle(false);
    G.noRender = true;
    d.mapview.classList.remove('hidden');
    document.getElementById('app').classList.add('map-open');
    if (this.mapView) { this.mapView.open(); return; }
    this.mapStatus(true, '地図を準備しています…');
    const gen = this._mapGen = (this._mapGen || 0) + 1;
    this._mapModules().then(([m, style]) => {
      if (!this.mapView) this.mapView = new m.MapView(G, this, style);
      if (this._open === 'map' && gen === this._mapGen) this.mapView.open();
    }, () => {
      if (this._open === 'map' && gen === this._mapGen) this.mapStatus(false, '地図を読み込めませんでした', '通信環境を確認して、もう一度お試しください。一覧からは、これまでどおり行き先をえらべます。');
    });
  }

  /**
   * The two modules of the map view, fetched when the map is first opened. Some browsers remember an import that
   * failed and never fetch it again, so a module that did not arrive is asked for under a new address on the next
   * attempt (only that module: one that has arrived is never loaded a second time).
   */
  _mapModules() {
    const t = this._mapTry || (this._mapTry = [0, 0]);
    const again = (i) => (t[i] ? '&r=' + t[i] : '');
    const got = (i, p) => p.catch((e) => { t[i]++; throw e; });
    return Promise.all([got(0, import('./mapview.js?v=12' + again(0))), got(1, import('./mapstyle.js?v=12' + again(1)))]);
  }

  /** The panel over the map: wait = true shows a spinner, false a message with 「一覧からえらぶ」「再試行」; no title hides it. */
  mapStatus(wait, title, msg) {
    const mv = this.d.mapview, box = mv && mv.querySelector('#map-status');
    if (!box) return;
    mv.classList.toggle('stat', !!title);
    box.classList.toggle('hidden', !title);
    box.classList.toggle('wait', !!wait);
    mv.querySelector('#map-status-title').textContent = title || '';
    mv.querySelector('#map-status-msg').textContent = msg || '';
  }

  _closeMap() {
    const d = this.d;
    if (this._open !== 'map' || !d.mapview) return;
    this._mapGen = (this._mapGen || 0) + 1;
    if (this.mapView) this.mapView.close();
    d.mapview.classList.add('hidden');
    document.getElementById('app').classList.remove('map-open');
    this.G.noRender = false;
  }

  openMenu(tab) {
    if (!this.started || this.busy) return;
    this.closeAll(true);
    this._open = 'menu';
    this._pause(true);
    this.minimap.toggle(false);
    this.d.menu.classList.remove('hidden');
    this._tab(tab || this._lastTab || 'travel');
  }

  _tab(name) {
    this._lastTab = name;
    this.d.menu.querySelectorAll('.tab').forEach((t) => t.classList.toggle('on', t.dataset.tab === name));
    this.d.menu.querySelectorAll('.tabpane').forEach((p) => p.classList.toggle('on', p.dataset.pane === name));
    this.d.menu.querySelector('.sheet-body').scrollTop = 0;
    if (name === 'travel') this._renderTravel();
    if (name === 'quality') this._markQuality();
  }

  _markQuality() {
    const cur = CONFIG.quality;
    this.d.menu.querySelectorAll('.qbtn[data-q]').forEach((b) => b.classList.toggle('on', b.dataset.q === cur));
    const sv = this.G.save, pt = this.d.plateauToggle;
    const pl = this.G.plateau, on = pl ? pl.enabled : !sv || sv.plateau !== false;
    if (pt) { pt.setAttribute('aria-checked', on ? 'true' : 'false'); pt.classList.toggle('on', on); }
    const lt = this.d.plateauLite;
    if (lt) { const lite = !!(pl && pl.lite); lt.setAttribute('aria-checked', lite ? 'true' : 'false'); lt.classList.toggle('on', lite); lt.disabled = !on; }
    this._plateauNote();
    const q = CONFIG.q;
    this.d.qNote.textContent = `現在の設定：描画距離 約 ${q.viewRadius} m ／ 影 ${q.shadow ? 'あり' : 'なし'} ／ 車 ${q.cars} 台・歩行者 ${q.peds} 人まで`;
  }

  _setPlateau(on) {
    const G = this.G;
    if (G.save) G.save.setPlateau(on);
    if (this.onPlateau) this.onPlateau(on);
    this._markQuality();
    this.toast(on ? '実在建物（PLATEAU）をオンにしました' : '実在建物（PLATEAU）をオフにしました', on ? '現在地のまわりから順に読み込みます' : '地図から生成した建物を表示します');
  }

  _setPlateauLite(on) {
    const G = this.G;
    if (G.save) G.save.setPlateauLite(on);
    if (G.plateau) G.plateau.setLite(on);
    this._markQuality();
    this.toast(on ? '通信量の節約をオンにしました' : '通信量の節約をオフにしました', on ? '写真はすぐ近くの建物だけ読み込みます' : 'まわりの建物も写真つきで読み込みます');
  }
  // how much the real buildings have downloaded since the page was opened
  _plateauNote() {
    const el = this.d.plateauNote, pl = this.G.plateau;
    if (!el) return;
    const mb = pl ? pl.stats.netBytes / 1048576 : 0;
    const txt = pl && pl.enabled ? `実在建物の通信量（今回）：約 ${mb < 10 ? mb.toFixed(1) : Math.round(mb)} MB` : '実在建物はオフです';
    if (txt !== this._plNote) { this._plNote = txt; el.textContent = txt; }
  }

  _setQuality(name) {
    if (!QUALITY[name]) return;
    setQuality(name);
    const G = this.G;
    if (G.save) G.save.setQuality(name);
    if (this.onQuality) this.onQuality(name);
    this._markQuality();
    this.toast(`画質を「${{ low: '低', mid: '中', high: '高' }[name]}」にしました`);
  }

  // Fast travel: every station and landmark is selectable. The list is built lazily — headers only, station
  // buttons when a line is expanded, at most TV_MAX rows for a search — so it opens instantly with ~700 entries.
  _tvIndex() {
    const G = this.G, rail = G.rail, places = G.places;
    if (this._tv && this._tv.rail === rail.stations && this._tv.nlm === (places ? places.landmarks.length : 0)) return this._tv;
    const groups = TV_OPS.map(([label]) => ({ label, lines: [] }));
    const lineKey = new Map();
    for (const line of rail.lines) {
      let gi = TV_OPS.findIndex(([, re]) => re && re.test(line.operator || line.name));
      if (gi < 0) gi = TV_OPS.length - 1;
      groups[gi].lines.push(line);
      const uniq = []; for (const id of line.stations) { const s = rail.byId(id); if (s && !uniq.includes(s)) uniq.push(s); }
      lineKey.set(line.id, { line, group: groups[gi].label, uniq, heads: [line.name, line.operator, groups[gi].label].map(tvNorm), k: tvNorm(line.name + '|' + line.operator + '|' + groups[gi].label + line.name), r: tvRoma(line.en) });
    }
    const stations = rail.stations.filter((s) => s.lines.length).map((s) => ({ s, k: tvNorm(s.name), r: tvRoma(s.en) }));
    const lms = (places ? places.landmarks : []).map((l) => ({ l, k: tvNorm(l.name), r: tvRoma(l.en) }));
    const quick = TV_QUICK.map((id) => rail.byId(id)).filter((s) => s && s.lines.length);
    return (this._tv = { rail: rail.stations, nlm: lms.length, groups: groups.filter((g) => g.lines.length), lineKey, stations, lms, quick });
  }

  _tvStationBtn(s, here) {
    const vis = this.G.save.hasStation(s.id);
    const b = el('button', 'tst' + (s.id === here ? ' here' : '') + (vis ? ' vis' : '')); b.type = 'button';
    b.dataset.st = s.id;
    b.appendChild(document.createTextNode(s.name));
    if (vis) { const v = el('i', 'tv-ok', '✓'); v.title = '訪問済み'; b.appendChild(v); }
    return b;
  }

  _tvLandmarkBtn(l) {
    const vis = this.G.save.hasLandmark(l.id);
    const b = el('button', 'tst' + (vis ? ' vis' : '')); b.type = 'button';
    b.dataset.lm = l.id;
    b.append(el('i', 'lm'), document.createTextNode(l.name));
    if (vis) { const v = el('i', 'tv-ok', '✓'); v.title = '訪問済み'; b.appendChild(v); }
    return b;
  }

  /** Fill the body of an accordion (key 'lm' = landmarks, otherwise a line id). */
  _tvFill(body, key) {
    const tv = this._tvIndex(), here = this.nearStation ? this.nearStation.id : null;
    body.textContent = '';
    const row = el('div', 'tstations');
    if (key === 'lm') for (const e of tv.lms) row.appendChild(this._tvLandmarkBtn(e.l));
    else {
      const lk = tv.lineKey.get(key);
      if (!lk) return;
      body.style.setProperty('--lc', lk.line.color);
      for (const s of lk.uniq) row.appendChild(this._tvStationBtn(s, here));
    }
    body.appendChild(row);
  }

  _tvAccordion(key, name, sub, count, color) {
    const open = this._tvOpen.has(key);
    const g = el('div', 'tacc' + (open ? ' open' : ''));
    const h = el('button', 'tacc-head'); h.type = 'button';
    h.dataset.acc = key; h.setAttribute('aria-expanded', open ? 'true' : 'false');
    const chip = el('span', 'chip' + (key === 'lm' ? ' lmchip' : ''));
    chip.style.background = color;
    const nm = el('span', 'tacc-name', name);
    if (sub) nm.appendChild(el('small', null, sub));
    h.append(chip, nm, el('span', 'cnt', count), el('span', 'chev'));
    const body = el('div', 'tacc-body');
    g.append(h, body);
    if (open) this._tvFill(body, key);
    return g;
  }

  _renderTravel() {
    const G = this.G, d = this.d, rail = G.rail, save = G.save;
    const list = d.travelList;
    list.textContent = '';
    if (!rail || !save) return;
    if (!this._tvOpen) this._tvOpen = new Set();
    const tv = this._tvIndex();
    const raw = d.travelFilter.value;
    const qk = tvNorm(raw);
    const qr = /^[\u3041-\u3096ーa-z0-9]+$/.test(qk) ? tvRoma(tvKanaToRoma(qk)) : '';   // romaji key only for kana / latin input
    if (d.travelClear) d.travelClear.classList.toggle('hidden', !raw);
    const here = this.nearStation ? this.nearStation.id : null;
    const frag = document.createDocumentFragment();

    let got = 0; for (const e of tv.stations) if (save.hasStation(e.s.id)) got++;
    let gotLm = 0; for (const e of tv.lms) if (save.hasLandmark(e.l.id)) gotLm++;
    d.travelCount.textContent = `全 ${tv.stations.length} 駅・スポット ${tv.lms.length} か所　✓ 訪問済み ${got + gotLm}`;

    if (!qk) {
      if (tv.quick.length) {
        frag.appendChild(el('div', 'tsec', 'よく行く場所'));
        const row = el('div', 'tstations tquick');
        for (const s of tv.quick) row.appendChild(this._tvStationBtn(s, here));
        frag.appendChild(row);
      }
      if (tv.lms.length) {
        frag.appendChild(el('div', 'tsec', '主要スポット'));
        frag.appendChild(this._tvAccordion('lm', '名所・公園・街なみ', 'Landmarks', `${tv.lms.length} か所`, '#ff6a4a'));
      }
      for (const g of tv.groups) {
        const sec = el('div', 'tsec', g.label);
        sec.appendChild(el('small', null, `${g.lines.length} 路線`));
        frag.appendChild(sec);
        for (const line of g.lines) frag.appendChild(this._tvAccordion(line.id, line.name, line.en, `${tv.lineKey.get(line.id).uniq.length} 駅`, line.color));
      }
      list.appendChild(frag);
      return;
    }

    // ---- search: rank 0 = exact, 1 = starts with, 2 = contains
    const rank = (k, r) => {
      let b = 9;
      if (k.includes(qk)) b = k === qk ? 0 : k.startsWith(qk) ? 1 : 2;
      if (b > 0 && qr.length >= 2 && r.includes(qr)) b = Math.min(b, r === qr ? 0 : r.startsWith(qr) ? 2.2 : 2.5);   // a reading match ranks just below a name match
      return b;
    };
    const hits = [];
    for (const e of tv.lms) { const r = rank(e.k, e.r); if (r < 9) hits.push({ r, lm: e.l }); }
    for (const e of tv.stations) { const r = rank(e.k, e.r); if (r < 9) hits.push({ r, st: e.s }); }
    hits.sort((a, b) => a.r - b.r || (b.st ? b.st.lines.length : 0) - (a.st ? a.st.lines.length : 0));
    const lineHits = [];
    for (const lk of tv.lineKey.values()) if (lk.k.includes(qk) || (qr.length >= 2 && lk.r.includes(qr))) lineHits.push(lk);

    // a query that begins a line / operator name ("京王", "都営", "山手") is a line search: list the lines first
    const linesFirst = lineHits.some((lk) => lk.heads.some((h) => h.startsWith(qk)));
    const addStations = () => {
      if (hits.length) {
        const sec = el('div', 'tsec', '駅・スポット');
        sec.appendChild(el('small', null, `${hits.length} 件`));
        frag.appendChild(sec);
        const box = el('div', 'trows');
        for (const h of hits.slice(0, TV_MAX)) {
          const b = el('button', 'trow'); b.type = 'button';
          const main = el('span', 'tr-main');
          const dots = el('span', 'tr-dots');
          let vis;
          if (h.st) {
            const s = h.st, ls = rail.linesAt(s);
            b.dataset.st = s.id; vis = save.hasStation(s.id);
            main.append(el('b', null, stName(s)), el('small', null, [s.en, ls.slice(0, 2).map((l) => l.name).join('・') + (ls.length > 2 ? ` ほか ${ls.length - 2} 路線` : '')].filter(Boolean).join('　')));
            for (const l of ls.slice(0, 6)) { const c = el('i'); c.style.background = l.color; dots.appendChild(c); }
            if (s.id === here) b.classList.add('here');
          } else {
            const l = h.lm;
            b.dataset.lm = l.id; vis = save.hasLandmark(l.id);
            main.append(el('b', null, l.name), el('small', null, [l.en, '主要スポット'].filter(Boolean).join('　')));
            dots.appendChild(el('i', 'lm'));
          }
          b.append(main);
          if (vis) b.appendChild(el('span', 'tr-vis', '✓ 訪問済み'));
          b.append(dots);
          box.appendChild(b);
        }
        frag.appendChild(box);
        if (hits.length > TV_MAX) frag.appendChild(el('p', 'tmore', `ほかに ${hits.length - TV_MAX} 件あります。文字を足して絞り込んでください。`));
      }
    };
    const addLines = () => {
      if (lineHits.length) {
        const sec = el('div', 'tsec', '路線');
        sec.appendChild(el('small', null, `${lineHits.length} 路線`));
        frag.appendChild(sec);
        for (const lk of lineHits) frag.appendChild(this._tvAccordion(lk.line.id, lk.line.name, lk.group, `${lk.uniq.length} 駅`, lk.line.color));
      }
    };
    if (linesFirst) { addLines(); addStations(); } else { addStations(); addLines(); }
    if (!hits.length && !lineHits.length) frag.appendChild(el('p', 'empty', '一致する駅・路線・スポットがありません。漢字、ひらがな、ローマ字のどれでも探せます。'));
    list.appendChild(frag);
  }

  _travelClick(e) {
    const t = e.target.closest('[data-acc], [data-st], [data-lm]');
    if (!t || !this.d.travelList.contains(t)) return;
    if (t.dataset.acc) {
      const key = t.dataset.acc, box = t.parentNode, open = !this._tvOpen.has(key);
      if (open) this._tvOpen.add(key); else this._tvOpen.delete(key);
      box.classList.toggle('open', open);
      t.setAttribute('aria-expanded', open ? 'true' : 'false');
      const body = box.querySelector('.tacc-body');
      if (open) {
        this._tvFill(body, key);
        // keep the opened group in view
        const sc = this.d.menu.querySelector('.sheet-body');
        requestAnimationFrame(() => {
          const r = box.getBoundingClientRect(), v = sc.getBoundingClientRect();
          const topLimit = v.top + 96;
          if (r.bottom > v.bottom) sc.scrollTop += Math.min(r.top - topLimit, r.bottom - v.bottom + 10);
        });
      } else body.textContent = '';
      return;
    }
    if (t.dataset.st) {
      const s = this.G.rail.byId(t.dataset.st);
      if (s) this.travelToStation(s);
    } else {
      const l = this.G.places && this.G.places.landmarkById(t.dataset.lm);
      if (l) this.travelToLandmark(l);
    }
  }

  // ------------------------------------------------------------------ train
  openTrain() {
    if (!this.started || this.busy || !this.nearStation) return;
    this.closeAll(true);
    this._open = 'train';
    this._pause(true);
    this.minimap.toggle(false);
    this.d.train.classList.remove('hidden');
    this._trainLines();
  }

  _trainLines() {
    const G = this.G, d = this.d, rail = G.rail, p = G.player.pos;
    this._trainStep = 1;
    d.trainBack.classList.add('hidden');
    const near = rail.stationsNear(p.x, p.z, 260).filter((n) => n.station.lines.length && (n.dist <= stRadius(n.station) || n.station === this.nearStation));
    if (this.nearStation) {          // the station on the button always comes first
      const i = near.findIndex((n) => n.station === this.nearStation);
      if (i > 0) near.unshift(near.splice(i, 1)[0]);
      else if (i < 0) near.unshift({ station: this.nearStation, dist: Math.hypot(this.nearStation.x - p.x, this.nearStation.z - p.z) });
    }
    d.trainTitle.textContent = near.length ? stName(near[0].station) : '駅';
    d.trainSub.textContent = '乗る路線をえらんでください';
    const body = d.trainBody;
    body.textContent = ''; body.scrollTop = 0;
    for (const n of near) {
      const st = n.station;
      if (near.length > 1) {
        const h = el('div', 'lgroup-head');
        h.append(el('span', null, stName(st)), el('small', null, `ここから ${Math.round(n.dist)} m`));
        body.appendChild(h);
      } else body.appendChild(el('div', 'lgroup-head', `${rail.linesAt(st).length} 路線`));
      for (const line of rail.linesAt(st)) {
        const b = el('button', 'lrow'); b.type = 'button';
        const bar = el('span', 'bar'); bar.style.background = line.color;
        const txt = el('span', 'ltxt');
        txt.append(el('small', null, line.operator || ''), el('b', null, line.name));
        const ids = line.stations;
        const meta = el('span', 'lmeta', line.loop ? '環状'
          : line.closure >= 0 ? `${rail.byId(ids[0]).name} ↔ ${rail.byId(ids[line.closure]).name}（環状部）`
            : `${rail.byId(ids[0]).name} ↔ ${rail.byId(ids[ids.length - 1]).name}`);
        b.append(bar, txt, meta, el('span', 'arrow'));
        b.addEventListener('click', () => this._trainDest(st, line));
        body.appendChild(b);
      }
    }
  }

  _trainDest(st, line) {
    const G = this.G, d = this.d, rail = G.rail, save = G.save;
    this._trainStep = 2;
    d.trainBack.classList.remove('hidden');
    d.trainTitle.textContent = line.name;
    d.trainSub.textContent = `${stName(st)}から ・ 行き先をえらんでください`;
    const body = d.trainBody;
    body.textContent = '';
    const banner = el('div', 'line-banner');
    banner.style.background = line.color; banner.style.color = textOn(line.color);
    if (textOn(line.color) !== '#fff') banner.style.textShadow = 'none';
    banner.append(el('small', null, line.operator || ''), el('span', null, line.name));
    banner.appendChild(el('span', 'tag', line.loop ? '環状運転' : `${line.partial ? '' : '全 '}${line.stations.length} 駅`));
    body.appendChild(banner);
    if (line.partial) {
      // the list ends where the line leaves the area covered by the station data: say so instead of implying a terminus
      const first = rail.byId(line.stations[0]).name, last = rail.byId(line.stations[line.stations.length - 1]).name;
      const by = line.beyond.filter(Boolean).map((b) => `${b.name} 方面`).join('・');
      body.appendChild(el('p', 'line-note', `${first}〜${last} の区間を表示しています（その先の ${by} の駅は収録していません）`));
    }
    const list = el('div', 'dlist' + (line.loop ? ' loop' : ''));
    list.style.setProperty('--lc', line.color);
    const ids = line.stations;
    // origin index: the occurrence of this station (lines may visit a station twice)
    const occ = []; ids.forEach((id, i) => { if (id === st.id) occ.push(i); });
    let curEl = null;
    ids.forEach((id, i) => {
      const s = rail.byId(id);
      const cur = id === st.id;
      const row = el(cur ? 'div' : 'button', 'drow' + (cur ? ' cur' : ''));
      if (!cur) row.type = 'button';
      const nm = el('span', 'dname');
      nm.append(el('b', null, s.name)); if (s.en) nm.append(el('small', null, s.en));
      row.appendChild(nm);
      if (cur) { row.appendChild(el('span', 'herebadge', '現在地')); if (!curEl) curEl = row; }
      else if (save && !save.hasStation(s.id)) row.appendChild(el('span', 'newbadge', '未訪問'));
      const others = rail.linesAt(s).filter((l) => l.id !== line.id);
      if (others.length) {
        const xf = el('span', 'xfers');
        const max = 4;
        others.slice(0, max).forEach((l) => { const c = el('span', 'xf', shortLine(l)); c.style.background = l.color; c.style.color = textOn(l.color); if (textOn(l.color) !== '#fff') c.style.textShadow = 'none'; xf.appendChild(c); });
        if (others.length > max) xf.appendChild(el('span', 'xf more', `+${others.length - max}`));
        row.appendChild(xf);
      }
      if (!cur) row.addEventListener('click', () => {
        // nearest occurrence of the origin on this line
        let from = occ[0], best = Infinity;
        for (const o of occ) {
          const r = rail.route(line, o, i).stops.length;
          if (r < best) { best = r; from = o; }
        }
        this._ride(line, from, i);
      });
      list.appendChild(row);
    });
    if (line.closure >= 0) list.classList.add('closed');
    if (line.closure >= 0) list.appendChild(el('div', 'dlink', `${rail.byId(ids[line.closure]).name}につながります（環状部）`));
    body.appendChild(list);
    body.scrollTop = 0;
    if (curEl) requestAnimationFrame(() => { body.scrollTop = Math.max(0, curEl.offsetTop - body.clientHeight * 0.4); });
  }

  async _ride(line, fromIdx, toIdx) {
    const rail = this.G.rail;
    const r = rail.route(line, fromIdx, toIdx);
    const dest = r.stops[r.stops.length - 1];
    if (!dest || r.stops.length < 2) return;
    const ok = await this.travel({ x: dest.x, z: dest.z, station: dest }, { ride: { line, stops: r.stops, terminal: r.terminal }, toast: `${stName(dest)}に到着`, toastSub: line.name });
    if (ok) this._visit(dest, true);
  }

  _visit(st, quiet) {
    const save = this.G.save;
    if (save && save.visitStation(st.id) && !quiet) this.toast(`${stName(st)}を発見`, '訪問済みに記録');
  }

  // ------------------------------------------------------------------ per-frame
  update(dt) {
    const G = this.G, d = this.d, p = G.player;
    if (!this.started || !p) return;

    // headings: camera bearing from the real camera matrix, player bearing from actual movement
    if (G.camera) {
      const e = G.camera.matrixWorld.elements;      // camera looks down its -Z axis
      const fx = -e[8], fz = -e[10];
      if (fx * fx + fz * fz > 1e-6) this._camBearing = Math.atan2(fx, -fz);
    }
    if (Math.abs(this._camBearing - this._lastRose) > 0.01) {
      this._lastRose = this._camBearing;
      d.rose.style.transform = `rotate(${(-this._camBearing * 180 / Math.PI).toFixed(1)}deg)`;
    }
    if (this._lpx == null) { this._lpx = p.pos.x; this._lpz = p.pos.z; this.minimap.bearing = typeof p.heading === 'number' ? p.heading : this._camBearing; }
    const mx = p.pos.x - this._lpx, mz = p.pos.z - this._lpz;
    if (mx * mx + mz * mz > 0.16) { this.minimap.bearing = Math.atan2(mx, -mz); this._lpx = p.pos.x; this._lpz = p.pos.z; }
    if (!G.noRender) this.minimap.update(this._camBearing);

    // "loading ahead" pill (debounced so it does not flicker)
    this._holdT = this.holding ? this._holdT + dt : 0;
    const st = G.world && G.world.status;
    d.loading.classList.toggle('hidden', !(this._holdT > 0.25) || this.busy);
    if (st && st.failed && !this.busy && d.error.classList.contains('hidden')) {
      if (!(this._failShownAt && performance.now() - this._failShownAt < 3000)) d.fail.classList.remove('hidden');
    } else if (!st || !st.failed) d.fail.classList.add('hidden');

    this._acc += dt;
    if (!d.menu.classList.contains('hidden') && (this._plT = (this._plT || 0) + dt) > 1) { this._plT = 0; this._plateauNote(); }
    if (this._acc < 0.5) return;
    this._acc = 0;
    if (G.paused && !this._open) return;

    const x = p.pos.x, z = p.pos.z;
    // place name
    const ll = worldToLonLat(x, z);
    const ward = G.places ? G.places.wardAt(ll.lon, ll.lat) : null;
    let town = null;
    // a town label lying in another ward cannot be the town we are in (千代田区 + 八重洲 would be impossible), and the
    // label of the municipality itself is not a town in it (the 全体地図 names places by the same rule)
    if (!this._townOk) {
      const seen = this._labelWard = new WeakMap();
      this._townOk = (pl) => {
        const cur = this._curWard;
        if (!cur || !G.places) return true;
        let w = seen.get(pl);
        if (w === undefined) { const l = worldToLonLat(pl.x, pl.z); w = G.places.wardAt(l.lon, l.lat) || null; seen.set(pl, w); }
        return (!w || w === cur) && pl.name !== cur.name;
      };
    }
    this._curWard = ward;
    try { town = G.world.townAt(x, z, this._townOk); } catch (e) { town = null; }
    const wn = ward ? ward.name : '東京都外';
    if (town && ward && town === ward.name) town = null;
    if (wn !== this._wardName || (town || '') !== (this._townName || '')) {
      const first = this._wardName == null;
      // keep the last town while the label data of a new cell is still on its way
      if (town || wn !== this._wardName) {
        this._wardName = wn; this._townName = town || '';
        d.ward.textContent = town ? wn : (ward ? '東京都' : '');
        d.town.textContent = town || wn;
        d.place.classList.remove('changed');
        if (!first) { void d.place.offsetWidth; d.place.classList.add('changed'); }
      }
    }

    // stations: discovery, hint, boarding
    const rail = G.rail;
    if (rail) {
      const near = rail.stationsNear(x, z, 400);
      let board = null;
      const arr = this._arrival;
      if (arr) {
        const ax = x - arr.x, az = z - arr.z;
        if (ax * ax + az * az <= 45 * 45) board = arr.station; else this._arrival = null;
      }
      for (const n of near) {
        if (n.dist > stRadius(n.station)) continue;
        if (!board && n.station.lines.length) board = n.station;
        if (!G.paused) this._visit(n.station);
      }
      if (board !== this.nearStation) {
        this.nearStation = board;
        if (board) d.boardName.textContent = stName(board);
        d.btnBoard.classList.toggle('hidden', !board);
      }
      if (near.length) {
        d.hintName.textContent = stName(near[0].station);
        d.hintDist.textContent = near[0].station === board || near[0].dist < stRadius(near[0].station) ? 'すぐそこ' : `${Math.round(near[0].dist / 10) * 10} m`;
      }
      d.hint.classList.toggle('hidden', !near.length);
    }
    // landmarks
    if (G.places && G.save && !G.paused) {
      for (const l of G.places.landmarks) {
        const dx = l.x - x, dz = l.z - z;
        if (dx * dx + dz * dz <= CONFIG.LANDMARK_RADIUS * CONFIG.LANDMARK_RADIUS && G.save.visitLandmark(l.id)) this.toast(`${l.name}を発見`, '訪問済みに記録');
      }
    }
    // remember where we are
    if (G.save && !G.paused && !this.holding) {
      G.save.setPos(ll.lon, ll.lat, p.heading || 0, (ward ? ward.name : '') + (town ? ' ' + town : ''), G.world.floorY(p.pos.x, p.pos.z) > p.terrainY + 0.65, p.terrainY);
      G.save.tick(G.time);
    }
  }
}
