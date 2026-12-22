// UI: HUD (place name, station hint, minimap, compass, buttons), menus (fast travel, help, quality, credits),
// train boarding flow, loading / error overlays, toasts.
import { CONFIG, QUALITY, setQuality } from './config.js';
import { worldToLonLat } from './geo.js';
import { Minimap } from './minimap.js';
import { TrainRide } from './trainride.js';

const $ = (id) => document.getElementById(id);
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
// Boarding / discovery distance. Hub stations are physically large (the station point lies deep inside
// the building), so the radius grows with the number of lines.
const stRadius = (s) => CONFIG.STATION_RADIUS + 14 * Math.min(8, Math.max(0, s.lines.length - 1));
const stName = (s) => (/駅$/.test(s.name) ? s.name : s.name + '駅');
const norm = (s) => String(s || '').toLowerCase().replace(/[\s　・\-‐－]/g, '').replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
const shortLine = (l) => l.name.replace(/^(JR|東京メトロ|都営地下鉄|都営)\s*/, '').replace(/（.*?）/g, '');
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r()));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
function textOn(hex) { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 255000 > 0.66 ? '#1b2430' : '#fff'; }

export class UI {
  constructor(G) {
    this.G = G;
    this.d = {
      hud: $('hud'), place: $('place'), ward: $('place-ward'), town: $('place-town'),
      hint: $('station-hint'), hintName: $('station-hint-name'), hintDist: $('station-hint-dist'),
      mmWrap: $('minimap-wrap'), mm: $('minimap'), rose: $('compass-rose'),
      btnMenu: $('btn-menu'), btnRun: $('btn-run'), btnBoard: $('btn-board'), boardName: $('board-name'),
      loading: $('loading-pill'), fail: $('fail-banner'), failRetry: $('btn-fail-retry'), toasts: $('toasts'),
      menu: $('menu'), travelFilter: $('travel-filter'), travelList: $('travel-list'), travelCount: $('travel-count'), qNote: $('quality-note'),
      train: $('train'), trainTitle: $('train-title'), trainSub: $('train-sub'), trainBody: $('train-body'), trainBack: $('train-back'),
      ride: $('ride'), rideCanvas: $('ride-canvas'), skip: $('btn-skip'), fade: $('fade'),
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
    this._open = null;          // 'menu' | 'train' | null
    this._acc = 1; this._holdT = 0; this._loadT = 0;
    this._wardName = null; this._townName = null;
    this._camBearing = 0; this._lastRose = 9;
    this._lpx = null; this._lpz = null;
    this._trainStep = 0;
    this._arrival = null;       // {station, x, z}: spot where a trip ended; boarding always works around it
    this._v = null;
    this.onQuality = null;      // set by main: (name) => void, applies renderer-side changes

    this._bind();
  }

  // ------------------------------------------------------------------ wiring
  _bind() {
    const d = this.d;
    d.btnMenu.addEventListener('click', () => this.openMenu());
    d.btnBoard.addEventListener('click', () => this.openTrain());
    d.failRetry.addEventListener('click', () => { const w = this.G.world; if (w && w.retry) w.retry(); d.fail.classList.add('hidden'); this._failShownAt = performance.now(); });
    for (const ov of [d.menu, d.train]) {
      ov.addEventListener('click', (e) => { if (e.target === ov || e.target.closest('[data-close]')) this.closeAll(); });
    }
    d.menu.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => this._tab(t.dataset.tab)));
    d.menu.querySelectorAll('.qbtn').forEach((b) => b.addEventListener('click', () => this._setQuality(b.dataset.q)));
    d.travelFilter.addEventListener('input', () => this._renderTravel());
    // keep game key handlers away from the text field
    for (const ev of ['keydown', 'keyup', 'keypress']) d.travelFilter.addEventListener(ev, (e) => { if (e.key !== 'Escape') e.stopPropagation(); });
    d.trainBack.addEventListener('click', () => this._trainLines());

    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      if (!this.started || this.busy || !this.d.error.classList.contains('hidden')) return;
      const typing = e.target && e.target.closest && e.target.closest('input, textarea');
      if (e.code === 'Escape') {
        if (this._open === 'train' && this._trainStep === 2) this._trainLines();
        else if (this._open) this.closeAll();
        else this.openMenu();
        e.preventDefault();
      } else if (typing) { /* text input */ }
      else if (e.code === 'KeyM') { if (this._open === 'menu') this.closeAll(); else if (!this._open) this.openMenu(); }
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
    return new Promise((res) => {
      const done = (v) => (e) => {
        e.preventDefault();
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

  fade(on) {
    this.d.fade.classList.toggle('on', !!on);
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
   * Wait until the world is built at (x,z). Shows a retry dialog on failure.
   * Resolves true when ready, false when the user gave up (only possible with opts.cancel).
   */
  async waitWorld(x, z, opts = {}) {
    const G = this.G, world = G.world;
    for (;;) {
      let err = null;
      try {
        await new Promise((resolve, reject) => {
          let fin = false;
          const t0 = performance.now();
          const ok = () => { if (!fin) { fin = true; clearInterval(iv); resolve(); } };
          const ng = (e) => { if (!fin) { fin = true; clearInterval(iv); reject(e instanceof Error ? e : new Error(String(e || 'load failed'))); } };
          const iv = setInterval(() => {
            let ready = false;
            try { ready = world.isReadyAt(x, z); } catch (e) { /* not ready */ }
            if (ready) ok();
            else if (world.status && world.status.failed) ng(new Error(world.status.error || 'tile fetch failed'));
            else if (performance.now() - t0 > 75000) ng(new Error('timeout'));
          }, 200);
          let p;
          try { p = world.whenReadyAt(x, z); } catch (e) { ng(e); return; }
          if (p && p.then) p.then(ok, ng);
        });
      } catch (e) { err = e; }
      if (!err) return true;
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      const choice = await this.showError(
        offline ? 'インターネットに接続されていないようです。接続を確認して、もう一度お試しください。'
          : '地図データを取得できませんでした。通信環境を確認して、もう一度お試しください。',
        { title: '地図データの取得に失敗しました', detail: err.message || '', cancel: !!opts.cancel, cancelLabel: opts.cancelLabel });
      if (choice === 'cancel') { if (world.retry) world.retry(); return false; }
      if (world.retry) world.retry();
    }
  }

  // ------------------------------------------------------------------ travel
  /**
   * A place to stand near (x,z) in front of a station: the pavement of a real street (or a footpath / station
   * forecourt), clear of buildings, water, railway tracks and traffic lanes. null if nothing suitable is loaded.
   */
  _streetSpot(x, z) {
    const world = this.G.world;
    if (!world || !world.cells || !world.cells.forEach) return null;
    const R = 280;
    const SIDE = { trunk: 1, primary: 1, secondary: 1, tertiary: 1 };
    const cells = [], rails = [], lanes = [], laneRoad = [], cand = [];
    try {
      world.cells.forEach((c) => {
        if (c.x1 < x - R - 40 || c.x0 > x + R + 40 || c.z1 < z - R - 40 || c.z0 > z + R + 40 || !c.roads) return;
        cells.push(c);
        for (const r of c.roads) {
          if (r.tunnel || r.cls === 'pier') continue;
          const pts = r.pts, isRail = r.cls === 'rail' || r.cls === 'transit', isPath = r.cls === 'path';
          const vehicle = !isRail && !isPath && !r.elev;      // elevated expressway decks pass overhead
          // how this road offers standing room: off = distance from the centreline, pen = preference (m)
          let off = -1, pen = 0;
          if (r.bridge || isRail || r.elev || r.cls === 'motorway') off = -1;
          else if (isPath) { if (r.sub !== 'platform' && r.sub !== 'steps') { off = 0; pen = 10; } }
          else if (r.sidewalk > 0) off = r.width / 2 + r.sidewalk / 2;
          else if (SIDE[r.cls]) { off = r.width / 2 + 0.8; pen = 8; }
          else if (r.cls === 'minor') { off = Math.max(0.8, r.width / 2 - 0.9); pen = 14; }
          else if (r.cls === 'service') { off = r.width / 2 + 0.8; pen = 24; }
          for (let i = 0; i + 3 < pts.length; i += 2) {
            const ax = pts[i], az = pts[i + 1], bx = pts[i + 2], bz = pts[i + 3];
            if (Math.max(ax, bx) < x - R - 20 || Math.min(ax, bx) > x + R + 20 || Math.max(az, bz) < z - R - 20 || Math.min(az, bz) > z + R + 20) continue;
            if (isRail) rails.push(ax, az, bx, bz);
            else if (vehicle) { lanes.push(ax, az, bx, bz); laneRoad.push(r); }
            if (off < 0) continue;
            const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
            if (len < 0.5) continue;
            const nx = -dz / len, nz = dx / len, n = Math.max(1, Math.round(len / 7));
            for (let k = 0; k <= n; k++) {
              const t = (k + 0.5) / (n + 1), cx = ax + dx * t, cz = az + dz * t;
              for (let side = -1; side <= 1; side += 2) {
                const px = cx + nx * off * side, pz = cz + nz * off * side;
                const dd = Math.hypot(px - x, pz - z);
                if (dd <= R) cand.push({ x: px, z: pz, s: dd + pen, road: r, nx: nx * side, nz: nz * side });
                if (off === 0) break;
              }
            }
          }
        }
      });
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
      const pick = (RAIL_CLEAR) => {
        next: for (let i = 0; i < lim; i++) {
        const c = cand[i], own = c.road, ownMinor = own.cls === 'minor' || own.cls === 'service' || own.cls === 'path';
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
          const lim2 = minor && own.cls === 'minor' ? Math.max(0.6, hw - 1.2) : hw + 0.3;
          if (d2 < lim2 * lim2) continue next;
          // a strip between two carriageways (median): another main road runs right behind this kerb
          if (!minor && !ownMinor && d2 < (hw + 5) * (hw + 5)) {
            const vx = near.x - c.x, vz = near.z - c.z;
            if (vx * c.nx + vz * c.nz > 0.7 * Math.sqrt(d2)) continue next;
          }
        }
        if (world.isBlocked(c.x, c.z, 0.6, true)) continue;
        return c;
        }
        return null;
      };
      // well away from the tracks if such a spot is not much farther (passing trains, camera behind the player)
      const tight = pick(6);
      if (!tight) return null;
      const roomy = pick(14);
      const c = roomy && roomy.s <= tight.s + 90 ? roomy : tight;
      return { x: c.x, z: c.z };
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

  /**
   * Decide where a trip to `target` ends and make sure the map is standing there.
   * Resolves {spot} (spot may be null: use the fallbacks) or null when the user gave up.
   */
  async _settle(target, wopt) {
    const G = this.G, world = G.world;
    let spot = null;
    for (let i = 0; i < 3; i++) {
      spot = this._streetSpot(target.x, target.z);
      if (!spot || world.isReadyAt(spot.x, spot.z)) break;
      // the spot lies towards the edge of what is loaded: load around it, then look again with the full picture
      G.focus = { x: spot.x, z: spot.z };
      if (!(await this.waitWorld(spot.x, spot.z, wopt))) return null;
    }
    return { spot };
  }

  /** Find a standing spot near (x,z) and put the player there, facing away from it. */
  placePlayerNear(x, z, heading, spot, station) {
    const G = this.G, world = G.world;
    let p = spot || this._streetSpot(x, z);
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
      // camera boom behind (off walls and tracks); slightly prefer looking away from the station building and
      // having the station's name sign in view.
      let sign = null;
      try { if (station && G.props && G.props.ensureStationSign) sign = G.props.ensureStationSign(station); } catch (e) { sign = null; }
      let best = h, bs = -Infinity;
      try {
        for (let k = 0; k < 16; k++) {
          const hh = h + k * Math.PI / 8, fx = Math.sin(hh), fz = -Math.cos(hh);
          let boom = 0;
          for (const dd of [2, 4, 6]) {
            const qx = p.x - fx * dd, qz = p.z - fz * dd;
            if (world.isBlocked(qx, qz, 0.4) || !this._offTracks(qx, qz, 2.6)) break;
            boom = dd;
          }
          let open = 0;
          for (const a of [-0.35, 0, 0.35]) {
            const rx = Math.sin(hh + a), rz = -Math.cos(hh + a);
            let dd = 3;
            for (; dd < 45; dd += 3) if (world.isBlocked(p.x + rx * dd, p.z + rz * dd, 0.6)) break;
            open += (a === 0 ? 1 : 0.5) * dd;
          }
          let sc = open + boom * 8 + 6 * Math.cos(k * Math.PI / 8);
          if (sign) {
            const sx = sign.x - p.x, sz = sign.z - p.z, sd = Math.hypot(sx, sz);
            if (sd > 2.5 && sd < 40) { const c = (sx * fx + sz * fz) / sd; if (c > 0.6) sc += 30 * Math.min(1, (c - 0.6) / 0.3); }
          }
          if (sc > bs) { bs = sc; best = hh; }
        }
      } catch (e) { best = h; }
      h = best;
    }
    G.player.teleport(p.x, p.z, h);
    if (G.followCam) { G.followCam.yaw = h; if (G.followCam.snap) G.followCam.snap(); }
    try { if (G.traffic && G.traffic.reset) G.traffic.reset(); } catch (e) { console.error(e); }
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
   * Resolves true on arrival, false when the trip was called off (the player then stays where they were).
   */
  async travel(target, opts = {}) {
    const G = this.G;
    if (this.busy) return false;
    this.busy = true;
    const ride = opts.ride || null;
    let ok = false, failed = false, rideUp = false, loading = true;
    try {
      this.closeAll(true);
      this._pause(true);
      let rideDone = null;
      if (ride) {
        G.noRender = true; rideUp = true;
        rideDone = this.trainRide.start({ line: ride.line, stops: ride.stops, terminal: ride.terminal, isLoading: () => loading });
      } else {
        await this.fade(true);
      }
      G.focus = { x: target.x, z: target.z };
      const wopt = { cancel: true, cancelLabel: 'やめる' };
      const readyP = (async () => {
        try { return (await this.waitWorld(target.x, target.z, wopt)) ? await this._settle(target, wopt) : null; }
        finally { loading = false; }
      })();
      const [res] = await Promise.all([readyP, rideDone]);
      if (res) {
        this.placePlayerNear(target.x, target.z, null, res.spot, target.station || null);
        if (target.station) this.setArrival(target.station);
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
      G.noRender = false;
      await nextFrame(); await nextFrame();
      if (rideUp) { if (ok) await sleep(700); await this.trainRide.close(); }
      else await this.fade(false);
    } catch (e) { console.error(e); }
    G.focus = null; G.noRender = false;
    this.d.fade.classList.remove('on');
    if (rideUp) this.d.ride.classList.add('hidden');
    this._pause(false);
    this.busy = false;
    this._acc = 1;
    if (ok && opts.toast) this.toast(opts.toast, opts.toastSub);
    else if (failed) this.toast('移動できませんでした', 'もう一度お試しください');
    return ok;
  }

  // ------------------------------------------------------------------ menu
  closeAll(keepPaused) {
    const d = this.d;
    d.menu.classList.add('hidden'); d.train.classList.add('hidden');
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
    this._open = null;
    if (!keepPaused && this.started && !this.busy) this._pause(false);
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
    this.d.menu.querySelectorAll('.qbtn').forEach((b) => b.classList.toggle('on', b.dataset.q === cur));
    const q = CONFIG.q;
    this.d.qNote.textContent = `現在の設定：描画距離 約 ${q.viewRadius} m ／ 影 ${q.shadow ? 'あり' : 'なし'} ／ 車 ${q.cars} 台・歩行者 ${q.peds} 人まで`;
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

  _renderTravel() {
    const G = this.G, d = this.d, rail = G.rail, save = G.save, places = G.places;
    const list = d.travelList;
    list.textContent = '';
    if (!rail || !save) return;
    const q = norm(d.travelFilter.value);
    const here = this.nearStation ? this.nearStation.id : null;
    const frag = document.createDocumentFragment();
    let shown = 0;

    const lms = (places ? places.landmarks : []).filter((l) => save.hasLandmark(l.id));
    const lmHit = lms.filter((l) => !q || norm(l.name).includes(q) || norm(l.en).includes(q));
    if (lmHit.length) {
      const g = el('div', 'tgroup');
      const h = el('div', 'tgroup-head');
      const chip = el('span', 'chip'); chip.style.background = '#ff6a4a'; chip.style.transform = 'rotate(45deg) scale(.8)';
      h.append(chip, el('span', null, '主要スポット'), el('span', 'cnt', `${lms.length} / ${places.landmarks.length}`));
      const row = el('div', 'tstations');
      for (const l of lmHit) {
        const b = el('button', 'tst'); b.type = 'button';
        b.append(el('i', 'lm'), document.createTextNode(l.name));
        b.addEventListener('click', () => this.travel({ x: l.x, z: l.z }, { toast: l.name, toastSub: 'ファストトラベル' }));
        row.appendChild(b); shown++;
      }
      g.append(h, row); frag.appendChild(g);
    }

    for (const line of rail.lines) {
      const visited = [];
      for (const id of line.stations) { if (save.hasStation(id)) { const s = rail.byId(id); if (s && !visited.includes(s)) visited.push(s); } }
      if (!visited.length) continue;
      const lineHit = !q || norm(line.name).includes(q) || norm(line.en).includes(q) || norm(line.operator + line.name).includes(q);
      const hit = lineHit ? visited : visited.filter((s) => norm(s.name).includes(q) || norm(s.en).includes(q) || (s.kana && norm(s.kana).includes(q)));
      if (!hit.length) continue;
      const g = el('div', 'tgroup');
      const h = el('div', 'tgroup-head');
      const chip = el('span', 'chip'); chip.style.background = line.color;
      const uniq = new Set(line.stations).size;
      h.append(chip, el('span', null, line.name), el('small', null, line.operator), el('span', 'cnt', `${visited.length} / ${uniq} 駅`));
      const row = el('div', 'tstations');
      for (const s of hit) {
        const b = el('button', 'tst' + (s.id === here ? ' here' : '')); b.type = 'button';
        b.textContent = s.name;
        b.addEventListener('click', () => this.travel({ x: s.x, z: s.z, station: s }, { toast: stName(s), toastSub: 'ファストトラベル' }));
        row.appendChild(b); shown++;
      }
      g.append(h, row); frag.appendChild(g);
    }

    const total = rail.stations.length, got = rail.stations.reduce((n, s) => n + (save.hasStation(s.id) ? 1 : 0), 0);
    d.travelCount.textContent = `訪れた駅 ${got} / ${total}　・　主要スポット ${lms.length} / ${places ? places.landmarks.length : 0}`;
    if (!shown) {
      const e = el('p', 'empty');
      e.textContent = q ? '一致する場所がありません。訪れたことのある駅やスポットだけが表示されます。'
        : '訪れた場所はまだありません。駅や主要スポットに近づくと、ここから一瞬で移動できるようになります。';
      frag.appendChild(e);
    }
    list.appendChild(frag);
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
    if (save && save.visitStation(st.id) && !quiet) this.toast(`${stName(st)}を発見`, 'ファストトラベルに登録');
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
    if (this._acc < 0.5) return;
    this._acc = 0;
    if (G.paused && !this._open) return;

    const x = p.pos.x, z = p.pos.z;
    // place name
    const ll = worldToLonLat(x, z);
    const ward = G.places ? G.places.wardAt(ll.lon, ll.lat) : null;
    let town = null;
    // a town label lying in another ward cannot be the town we are in (千代田区 + 八重洲 would be impossible)
    if (!this._townOk) {
      const seen = this._labelWard = new WeakMap();
      this._townOk = (pl) => {
        const cur = this._curWard;
        if (!cur || !G.places) return true;
        let w = seen.get(pl);
        if (w === undefined) { const l = worldToLonLat(pl.x, pl.z); w = G.places.wardAt(l.lon, l.lat) || null; seen.set(pl, w); }
        return !w || w === cur;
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
        if (dx * dx + dz * dz <= CONFIG.LANDMARK_RADIUS * CONFIG.LANDMARK_RADIUS && G.save.visitLandmark(l.id)) this.toast(`${l.name}を発見`, 'ファストトラベルに登録');
      }
    }
    // remember where we are
    if (G.save && !G.paused && !this.holding) {
      G.save.setPos(ll.lon, ll.lat, p.heading || 0, (ward ? ward.name : '') + (town ? ' ' + town : ''));
      G.save.tick(G.time);
    }
  }
}
