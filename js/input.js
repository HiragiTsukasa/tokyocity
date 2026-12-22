// Input: touch (left half = virtual stick, right half = camera drag, two-finger pinch = zoom),
// keyboard (WASD / arrows, Shift = run) and mouse (drag = camera, wheel = zoom).
const STICK_R = 56;        // px, maximum knob travel
const DEAD = 0.12;         // stick dead zone (fraction)
const RUN_AT = 0.85;       // stick fraction that triggers running
const TAP_SLOP = 12;       // px a finger may move and still count as a tap
const TAP_MS = 700;
const TEXT_SEL = 'input, select, textarea, [contenteditable="true"]';
const UI_SEL = '.ui, button, a, input, select, textarea, label, [role="button"]';

const CSS = `
.tw-stick{position:fixed;left:0;top:0;width:${STICK_R * 2 + 28}px;height:${STICK_R * 2 + 28}px;margin:-${STICK_R + 14}px 0 0 -${STICK_R + 14}px;
  border-radius:50%;pointer-events:none;z-index:4;opacity:0;transition:opacity .25s ease;
  background:radial-gradient(circle,rgba(255,255,255,.10) 0%,rgba(255,255,255,.16) 62%,rgba(255,255,255,.05) 100%);
  border:2px solid rgba(255,255,255,.55);box-shadow:0 2px 14px rgba(0,20,50,.25),inset 0 0 18px rgba(255,255,255,.18);
  -webkit-user-select:none;user-select:none;touch-action:none;will-change:transform,opacity}
.tw-stick.rest{opacity:.34}
.tw-stick.on{opacity:.95;transition:opacity .08s ease}
.tw-stick.run{border-color:rgba(255,214,102,.95)}
.tw-stick-knob{position:absolute;left:50%;top:50%;width:58px;height:58px;margin:-29px 0 0 -29px;border-radius:50%;
  background:radial-gradient(circle at 35% 30%,rgba(255,255,255,.98),rgba(236,242,250,.86) 60%,rgba(205,218,235,.8));
  box-shadow:0 3px 10px rgba(0,20,50,.35);will-change:transform}
.tw-stick.run .tw-stick-knob{background:radial-gradient(circle at 35% 30%,#fffbe8,#ffdf7a 60%,#f5b93a)}
`;

function isUI(target) {
  return !!(target && target.closest && target.closest(UI_SEL));
}

export class Input {
  constructor(G) {
    this.G = G;
    this._enabled = true;
    this._keys = new Set();
    this._move = { x: 0, y: 0 };
    this._look = { dx: 0, dy: 0 };
    this._lookOut = { dx: 0, dy: 0 };
    this._zoom = 0;
    this.runToggle = false;
    this.lastLookTime = -1e9;           // performance.now() of the last look input
    this.isTouch = false;               // becomes true on first touch

    // virtual stick state
    this._stickId = null; this._sx = 0; this._sy = 0; this._stickX = 0; this._stickY = 0; this._stickMag = 0;
    this._lookTouches = new Map();      // id -> {x,y}
    this._pinch = 0;
    this._mouseDrag = false; this._mx = 0; this._my = 0;
    this._runBtn = null; this._runBtnBound = null;
    this._taps = new Map();             // touch id -> tap candidate on a UI control
    this._synth = { target: null, t: -1e9 };

    this._buildDom();
    this._bind();
  }

  // ---------------------------------------------------------------- public
  get enabled() { return this._enabled; }
  set enabled(v) {
    v = !!v;
    if (v === this._enabled) return;
    this._enabled = v;
    if (!v) this._reset();
    this._refreshStick();
  }

  /** Movement vector, x = right, y = forward, each -1..1 (length ≤ 1). */
  get move() {
    const m = this._move;
    if (!this._enabled) { m.x = 0; m.y = 0; return m; }
    let x = this._stickX, y = this._stickY;
    const k = this._keys;
    let kx = 0, ky = 0;
    if (k.has('KeyW') || k.has('ArrowUp')) ky += 1;
    if (k.has('KeyS') || k.has('ArrowDown')) ky -= 1;
    if (k.has('KeyD') || k.has('ArrowRight')) kx += 1;
    if (k.has('KeyA') || k.has('ArrowLeft')) kx -= 1;
    if (kx || ky) { const l = Math.hypot(kx, ky); x = kx / l; y = ky / l; }
    m.x = x; m.y = y;
    return m;
  }

  get look() { return this._look; }

  /** Returns the accumulated camera drag {dx,dy} in px and resets it. */
  consumeLook() {
    const o = this._lookOut, l = this._look;
    o.dx = l.dx; o.dy = l.dy; l.dx = 0; l.dy = 0;
    return o;
  }

  /** Returns accumulated zoom (wheel-delta-like units, + = zoom out) and resets it. */
  consumeZoom() { const z = this._zoom; this._zoom = 0; return z; }

  get run() {
    if (!this._enabled) return false;
    this._findRunBtn();
    return this.runToggle || this._stickMag > RUN_AT || this._keys.has('ShiftLeft') || this._keys.has('ShiftRight');
  }

  setRunToggle(v) {
    this.runToggle = !!v;
    const b = this._findRunBtn();
    if (b) {
      b.classList.toggle('active', this.runToggle);
      b.classList.toggle('on', this.runToggle);
      b.setAttribute('aria-pressed', this.runToggle ? 'true' : 'false');
    }
  }

  update() { this._findRunBtn(); }

  // ---------------------------------------------------------------- internals
  _findRunBtn() {
    let b = this._runBtn;
    if (b && b.isConnected) return b;
    b = document.getElementById('btn-run');
    if (b && b !== this._runBtnBound) {
      this._runBtnBound = b;
      // touchstart: works for a second finger too (browsers only synthesize click for a lone tap)
      let last = -1e9;
      const toggle = (e) => {
        if (e.cancelable) e.preventDefault();
        const t = performance.now();
        if (e.type === 'click' && t - last < 700) return;     // the click that follows a handled touch
        if (e.type !== 'click') last = t;
        this.setRunToggle(!this.runToggle);
      };
      b.addEventListener('touchstart', toggle, { passive: false });
      b.addEventListener('click', toggle);
      b.setAttribute('aria-pressed', this.runToggle ? 'true' : 'false');
    }
    this._runBtn = b || null;
    return this._runBtn;
  }

  _buildDom() {
    if (!document.getElementById('tw-input-style')) {
      const st = document.createElement('style');
      st.id = 'tw-input-style'; st.textContent = CSS;
      document.head.appendChild(st);
    }
    const ring = document.createElement('div');
    ring.className = 'tw-stick'; ring.setAttribute('aria-hidden', 'true');
    const knob = document.createElement('div');
    knob.className = 'tw-stick-knob';
    ring.appendChild(knob);
    document.body.appendChild(ring);
    this._ring = ring; this._knob = knob;
    const cv = this.G && this.G.renderer && this.G.renderer.domElement;
    if (cv) { cv.style.touchAction = 'none'; cv.style.userSelect = 'none'; cv.style.webkitUserSelect = 'none'; cv.style.webkitTouchCallout = 'none'; cv.style.webkitTapHighlightColor = 'transparent'; }
    if (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) this.isTouch = true;
    this._refreshStick();
  }

  // Resting place of the stick ring. On short landscape screens it sits lower and shrinks a little
  // so that it stays clear of the place panel in the top-left corner.
  _restPos() {
    const w = window.innerWidth, h = window.innerHeight;
    const land = w > h;
    const scale = land && h < 340 ? Math.max(0.72, 1 - (340 - h) / 280) : 1;
    const rad = (STICK_R + 14) * scale;
    const off = land ? Math.max(rad + 14, Math.min(h * 0.28, 190)) : Math.max(112, Math.min(h * 0.19, 190));
    return { x: Math.max(96, Math.min(w * (land ? 0.14 : 0.24), 170)), y: h - off, scale };
  }

  _refreshStick() {
    const ring = this._ring, knob = this._knob;
    if (!ring) return;
    const active = this._stickId !== null;
    let cx, cy, sc = 1;
    if (active) { cx = this._sx; cy = this._sy; } else { const p = this._restPos(); cx = p.x; cy = p.y; sc = p.scale; }
    ring.style.transform = `translate3d(${cx.toFixed(1)}px,${cy.toFixed(1)}px,0)` + (sc !== 1 ? ` scale(${sc.toFixed(3)})` : '');
    knob.style.transform = `translate3d(${(this._stickX * STICK_R).toFixed(1)}px,${(-this._stickY * STICK_R).toFixed(1)}px,0)`;
    ring.classList.toggle('on', active && this._enabled);
    ring.classList.toggle('rest', !active && this.isTouch && this._enabled);
    ring.classList.toggle('run', active && this._stickMag > RUN_AT);
  }

  _reset() {
    this._keys.clear();
    this._stickId = null; this._stickX = this._stickY = this._stickMag = 0;
    this._lookTouches.clear(); this._pinch = 0; this._taps.clear();
    this._mouseDrag = false;
    this._look.dx = this._look.dy = 0; this._zoom = 0;
  }

  _setStick(px, py) {
    let dx = px - this._sx, dy = py - this._sy;
    const d = Math.hypot(dx, dy);
    if (d > STICK_R) {
      // the ring follows the finger once it is dragged past the rim
      const over = d - STICK_R;
      this._sx += dx / d * over; this._sy += dy / d * over;
      dx = dx / d * STICK_R; dy = dy / d * STICK_R;
    }
    const f = Math.min(1, d / STICK_R);
    if (f < DEAD) { this._stickX = this._stickY = this._stickMag = 0; }
    else {
      const m = (f - DEAD) / (1 - DEAD);
      const l = Math.hypot(dx, dy) || 1;
      this._stickX = dx / l * m; this._stickY = -dy / l * m; this._stickMag = f;
    }
    this._refreshStick();
  }

  // Browsers synthesize `click` only for a lone finger. While another finger is on the screen
  // (walking with the left thumb) a tap on a HUD control would be lost, so it is delivered here.
  _trackTaps(e) {
    const taps = this._taps;
    for (const c of taps.values()) c.multi = true;
    const ui = isUI(e.target) && !(e.target.closest && e.target.closest(TEXT_SEL));
    if (!ui || e.defaultPrevented) return;          // controls that handle touchstart themselves need no help
    const now = performance.now();
    for (const t of e.changedTouches) {
      taps.set(t.identifier, { target: e.target, x: t.clientX, y: t.clientY, t: now, multi: e.touches.length > 1 });
    }
  }

  _finishTaps(e) {
    const taps = this._taps;
    if (taps.size === 0) return;
    const now = performance.now();
    for (const t of e.changedTouches) {
      const c = taps.get(t.identifier);
      if (!c) continue;
      taps.delete(t.identifier);
      if (e.type !== 'touchend' || !c.multi || e.defaultPrevented) continue;
      if (now - c.t > TAP_MS || Math.hypot(t.clientX - c.x, t.clientY - c.y) > TAP_SLOP) continue;
      const el = c.target;
      if (!el || !el.isConnected || el.disabled || (el.closest && el.closest('[disabled], .hidden'))) continue;
      const top = document.elementFromPoint(t.clientX, t.clientY);
      if (!top || !(top === el || el.contains(top) || top.contains(el))) continue;
      this._synth.target = el; this._synth.t = now;
      el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, view: window, clientX: t.clientX, clientY: t.clientY }));
    }
  }

  _addLook(dx, dy) {
    this._look.dx += dx; this._look.dy += dy;
    this.lastLookTime = performance.now();
  }

  _pinchDist() {
    let a = null, b = null;
    for (const t of this._lookTouches.values()) { if (!a) a = t; else if (!b) b = t; }
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }

  _bind() {
    const opt = { passive: false };
    const noDefault = (e) => { if (e.cancelable) e.preventDefault(); };

    // ---- touch
    window.addEventListener('touchstart', (e) => {
      this.isTouch = true;
      this._trackTaps(e);
      if (!this._enabled || isUI(e.target)) { this._refreshStick(); return; }
      noDefault(e);
      const half = window.innerWidth * 0.5;
      for (const t of e.changedTouches) {
        if (this._stickId === null && t.clientX < half) {
          this._stickId = t.identifier; this._sx = t.clientX; this._sy = t.clientY;
          this._stickX = this._stickY = this._stickMag = 0;
        } else {
          this._lookTouches.set(t.identifier, { x: t.clientX, y: t.clientY });
          this._pinch = this._lookTouches.size >= 2 ? this._pinchDist() : 0;
        }
      }
      this._refreshStick();
    }, opt);

    window.addEventListener('touchmove', (e) => {
      if (this._stickId === null && this._lookTouches.size === 0) return;
      noDefault(e);
      for (const t of e.changedTouches) {
        if (t.identifier === this._stickId) { this._setStick(t.clientX, t.clientY); continue; }
        const lt = this._lookTouches.get(t.identifier);
        if (!lt) continue;
        const dx = t.clientX - lt.x, dy = t.clientY - lt.y;
        lt.x = t.clientX; lt.y = t.clientY;
        if (this._lookTouches.size >= 2) {
          const d = this._pinchDist();
          if (this._pinch > 0 && d > 0) this._zoom += (this._pinch - d) * 2.2;
          this._pinch = d;
        } else this._addLook(dx, dy);
      }
    }, opt);

    const end = (e) => {
      this._finishTaps(e);
      for (const t of e.changedTouches) {
        if (t.identifier === this._stickId) {
          this._stickId = null; this._stickX = this._stickY = this._stickMag = 0;
        } else if (this._lookTouches.delete(t.identifier)) {
          this._pinch = this._lookTouches.size >= 2 ? this._pinchDist() : 0;
        }
      }
      this._refreshStick();
    };
    window.addEventListener('touchend', end, opt);
    window.addEventListener('touchcancel', end, opt);

    // swallow the browser's own click if it arrives after a tap that was already delivered above
    window.addEventListener('click', (e) => {
      const sy = this._synth;
      if (e.isTrusted && sy.target && performance.now() - sy.t < TAP_MS && (e.target === sy.target || sy.target.contains(e.target) || e.target.contains(sy.target))) {
        e.stopImmediatePropagation(); e.preventDefault();
      }
    }, true);

    // iOS pinch / double-tap page zoom
    for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, noDefault, opt);
    document.addEventListener('dblclick', (e) => { if (!isUI(e.target)) noDefault(e); }, opt);
    document.addEventListener('contextmenu', (e) => { if (!e.target.closest || !e.target.closest('input, textarea')) noDefault(e); });
    document.addEventListener('selectstart', (e) => { if (!e.target.closest || !e.target.closest('input, textarea')) noDefault(e); });

    // ---- mouse
    window.addEventListener('mousedown', (e) => {
      if (!this._enabled || isUI(e.target) || e.button > 2) return;
      this._mouseDrag = true; this._mx = e.clientX; this._my = e.clientY;
      noDefault(e);
      if (document.activeElement && document.activeElement !== document.body && document.activeElement.blur) document.activeElement.blur();
    });
    window.addEventListener('mousemove', (e) => {
      if (!this._mouseDrag) return;
      if (e.buttons === 0) { this._mouseDrag = false; return; }
      this._addLook(e.clientX - this._mx, e.clientY - this._my);
      this._mx = e.clientX; this._my = e.clientY;
    });
    window.addEventListener('mouseup', () => { this._mouseDrag = false; });
    window.addEventListener('wheel', (e) => {
      if (!this._enabled || isUI(e.target)) return;
      noDefault(e);
      const unit = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 300 : 1;
      this._zoom += Math.max(-300, Math.min(300, e.deltaY * unit));
    }, opt);

    // ---- keyboard
    const typing = (e) => { const t = e.target; return !!(t && t.closest && t.closest('input, textarea, select, [contenteditable="true"]')); };
    const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight']);
    window.addEventListener('keydown', (e) => {
      if (!this._enabled || typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (!MOVE_KEYS.has(e.code)) return;
      this._keys.add(e.code);
      if (e.code.startsWith('Arrow')) noDefault(e);
    });
    window.addEventListener('keyup', (e) => { this._keys.delete(e.code); });
    window.addEventListener('blur', () => { this._reset(); this._refreshStick(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { this._reset(); this._refreshStick(); } });
    window.addEventListener('resize', () => this._refreshStick());
  }
}
