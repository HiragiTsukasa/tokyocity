// Train ride scene: full-screen 2D canvas. The view from the carriage window, an LED display that advances through the real
// intermediate stations, and a progress bar.
//
// What passes outside is what lies beside the real line (data/ride.bin, about every 50 m): the height of the track above the ground,
// tunnels, rivers, the larger streets it crosses, how high the houses on this side are next to the track and behind, trees and grass.
// Behind them stand the tall buildings of js/skyline.js in the direction in which they are. Not real: the look of the single houses.
// data/ride.bin: length of the index (u32), the index { line: [samples between two stations, …] }, 6 bytes per sample: kind (1 ground,
// 2 bank, 3 cutting, 4 viaduct, 5 tunnel) + 8 water + 16 street + 32 green on the left + 64 on the right; (height + 12) × 4; height
// of the houses left, right (m), and of those behind, left, right.
let DATA = null, asked = null;
function rideData() {
  return asked || (asked = fetch('data/ride.bin?v=11').then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); }).then((b) => {
    const n = new DataView(b).getUint32(0, true), idx = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), at = {}; let o = 4 + n;
    for (const id in idx) at[id] = idx[id].map((k) => { const p = { o, n: k }; o += k * 6; return p; });
    DATA = { at, b: new Uint8Array(b) };
  }).catch((e) => { asked = null; console.warn('ride', e.message || e); }));
}
const TAU = Math.PI * 2;
const FONT = "'Hiragino Sans','Hiragino Kaku Gothic ProN','Noto Sans JP','Yu Gothic UI','Yu Gothic',Meiryo,sans-serif";

function hash(i, s) { const x = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return x - Math.floor(x); }
function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function hexToRgb(hex) { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function mix(hex, to, t) { const a = hexToRgb(hex), b = hexToRgb(to); return `rgb(${Math.round(a[0] + (b[0] - a[0]) * t)},${Math.round(a[1] + (b[1] - a[1]) * t)},${Math.round(a[2] + (b[2] - a[2]) * t)})`; }
function luma(hex) { const c = hexToRgb(hex); return (c[0] * 299 + c[1] * 587 + c[2] * 114) / 255000; }
// trapezoid speed profile: accelerate, cruise, brake.  u, result in 0..1
const RAMP = 0.24;
function easePos(u) {
  const k = 1 - RAMP;
  if (u <= 0) return 0; if (u >= 1) return 1;
  if (u < RAMP) return u * u / (2 * RAMP) / k;
  if (u > 1 - RAMP) return 1 - (1 - u) * (1 - u) / (2 * RAMP) / k;
  return (RAMP / 2 + (u - RAMP)) / k;
}
function easeVel(u) { return u <= 0 || u >= 1 ? 0 : u < RAMP ? u / RAMP : u > 1 - RAMP ? (1 - u) / RAMP : 1; }

const NEAR_COLS = ['#e9e3d7', '#cfd6dd', '#bda893', '#dccab3', '#a3b5c6', '#f2f0ea', '#aab7a3', '#c9b9b0', '#8f9fb3'];
const HOUSE_COLS = ['#efe9dc', '#d8cdbb', '#c4b6a2', '#e4ded2', '#b7c1c9', '#d9c2a8'];
const ROOF_COLS = ['#5d6470', '#7a4b3c', '#3f4a5a', '#6b6f5e', '#8a8f98'];

export class TrainRide {
  constructor(G, root, canvas, skipBtn) {
    this.G = G;
    this.root = root; this.canvas = canvas; this.skipBtn = skipBtn;
    this.ctx = canvas.getContext('2d');
    this.active = false;
    this._raf = 0;
    this._tick = this._tick.bind(this);
    this._onResize = () => { if (this.active) this._resize(); };
    window.addEventListener('resize', this._onResize);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', this._onResize);
    skipBtn.addEventListener('click', (e) => { e.preventDefault(); this.skip(); });
    this._ledPat = null;
  }

  /**
   * Start a ride. opts = { line, stops:[station...] (origin … destination, real order), terminal: station|null,
   *                        isLoading: () => bool (destination still loading; shown after arrival) }
   * Resolves when the train has arrived (or the ride was skipped). The scene stays up until close().
   */
  start(opts) {
    this.line = opts.line;
    this.stops = opts.stops;
    this.n = Math.max(1, this.stops.length - 1);
    this.terminal = opts.terminal || null;
    this.isLoading = opts.isLoading || (() => false);
    this.underground = !!opts.line.underground;
    this.color = opts.line.color || '#7a8799';
    this.duration = opts.duration || clamp(1.3 * this.n, 4, 14);
    this.t = 0; this.arrivedT = 0;
    this.done = false;
    this.seed = Math.floor(Math.random() * 1000);
    this.side = this.seed & 1;                    // the window looks to the left (0) or to the right (1) of the way
    this.beam = /monorail$/.test(this.line.id); this.wires = !/monorail$|^yurikamome$|^nippori-toneri$|^metro-(ginza|marunouchi)/.test(this.line.id);
    this._hops = null; this._course();
    if (this.G.skyline && this.G.skyline.load) this.G.skyline.load();
    this.active = true;
    this.root.classList.remove('hidden', 'out');
    this.skipBtn.classList.remove('hidden');
    this._resize();
    this._last = performance.now();
    cancelAnimationFrame(this._raf);
    this._raf = requestAnimationFrame(this._tick);
    return new Promise((res) => { this._resolve = res; });
  }

  skip() {
    if (!this.active || this.done) return;
    this.t = this.duration;
  }

  /** Fade the scene out and stop drawing. */
  close() {
    if (!this.active) return Promise.resolve();
    this.root.classList.add('out');
    return new Promise((res) => setTimeout(() => {
      this.active = false;
      cancelAnimationFrame(this._raf);
      this.root.classList.add('hidden');
      this.root.classList.remove('out');
      res();
    }, 340));
  }

  _resize() {
    const cv = this.canvas;
    const W = this.root.clientWidth || window.innerWidth, H = this.root.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, W * H > 900000 ? 1 : 1.5);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    this.W = W; this.H = H; this.dpr = dpr;
    // safe-area inset (notch) so the LED display is never hidden
    const probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;padding-top:env(safe-area-inset-top,0px)';
    document.body.appendChild(probe);
    this._st = parseFloat(getComputedStyle(probe).paddingTop) || 0;
    probe.remove();
    const S = this.S = clamp(Math.min(W, H) / 420, 0.8, 2);
    const portrait = H > W;
    this.topH = clamp(H * (portrait ? 0.16 : 0.2), 64, 150) + this._st;
    this.winH = portrait ? H * 0.4 : H * 0.5;
    this.winBot = this.topH + this.winH;
    this.gy = this.topH + this.winH * 0.84;
    // total scroll length (px of the trackside layer)
    this.L = this.duration * 1250 * S;
    if (!this._ledPat) {
      const p = document.createElement('canvas'); p.width = 3; p.height = 3;
      const c = p.getContext('2d'); c.fillStyle = 'rgba(0,0,0,.2)'; c.fillRect(2, 0, 1, 3); c.fillRect(0, 2, 3, 1);
      this._ledPat = this.ctx.createPattern(p, 'repeat');
    }
  }

  // the pieces of the way in data/ride.bin: for every hop where its samples lie and which way round
  _course() {
    if (!DATA) { rideData().then(() => { if (DATA && this.active) this._course(); }); return; }
    const ids = this.line.stations, P = DATA.at[this.line.id]; this._hops = null;
    if (!P) return;
    const H = [], m = ids.length;
    for (let k = 0; k < this.n; k++) {
      const A = this.stops[k].id, B = this.stops[k + 1].id; let hop = null;      // (a station can be on a line twice: 都庁前)
      for (let i = 0; i < m && !hop; i++) if (P[i]) { const p = ids[i], q = ids[(i + 1) % m]; if (p === A && q === B) hop = { p: P[i], back: false }; else if (p === B && q === A) hop = { p: P[i], back: true }; }
      if (!hop) return;
      H.push(hop);
    }
    this._hops = H;
  }
  // what is outside at the place u (px of the trackside layer): in _k (kind), _h (height of the track), _near, _far, _w, _r, _g
  _at(u) {
    const q = clamp(u / this.L, 0, 0.99999) * this.n, k = Math.floor(q), H = this._hops;
    if (!H) { this._k = this.underground ? 5 : 1; this._h = this._near = 0; this._far = 12; this._near = 8; this._w = this._r = this._g = false; return this._k; }
    const h = H[k], i = Math.floor((h.back ? 1 - (q - k) : q - k) * h.p.n * 0.99999), o = h.p.o + i * 6, B = DATA.b, f = B[o], right = (this.side === 1) !== h.back ? 1 : 0;
    this._k = f & 7; this._w = (f & 8) !== 0; this._r = (f & 16) !== 0; this._g = (f & (32 << right)) !== 0;
    this._h = B[o + 1] / 4 - 12; this._near = B[o + 2 + right]; this._far = B[o + 4 + right];
    return this._k;
  }
  // the height of the track, evened out over the length of a train
  _height(u) { let s = 0, n = 0; const d = this.L / this.n * 0.02; for (let i = -3; i <= 3; i++) if (this._at(u + i * d) !== 5) { s += this._h; n++; } return n ? s / n : 0; }

  _tick(now) {
    if (!this.active) return;
    this._raf = requestAnimationFrame(this._tick);
    const dt = Math.min(0.1, (now - this._last) / 1000);
    this._last = now;
    this.t += dt;
    if (this.t >= this.duration && !this.done) {
      this.done = true; this.arrivedT = 0;
      this.skipBtn.classList.add('hidden');
      if (this._resolve) { this._resolve(); this._resolve = null; }
    }
    if (this.done) this.arrivedT += dt;
    this._draw(now / 1000);
  }

  // ------------------------------------------------------------------ drawing
  _draw(clock) {
    const ctx = this.ctx, W = this.W, H = this.H, S = this.S;
    const u = clamp(this.t / this.duration, 0, 1);
    const prog = easePos(u), vel = easeVel(u);
    const scroll = prog * this.L;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // --- outside view, clipped to the window band
    ctx.save();
    ctx.beginPath(); ctx.rect(0, this.topH - 2, W, this.winH + 4); ctx.clip();
    const shake = (Math.sin(clock * 11.3) * 0.8 + Math.sin(clock * 23.7) * 0.5) * S * vel;
    ctx.translate(0, shake);
    // in the open, in a tunnel, or on the way from one into the other
    const ha = scroll - W / 2 - 60 * S, st = 40 * S, runs = []; let open = false;
    for (let x = Math.floor(ha / st) * st; x < scroll + W / 2 + 60 * S; x += st) { const t = this._at(x) === 5; if (!t) open = true; const r = runs[runs.length - 1]; if (r && r[2] === t) r[1] = x + st; else runs.push([x, x + st, t]); }
    this.dark = this._at(scroll) === 5;
    if (open) this._outside(ctx, scroll, vel, clock);
    for (const [a, b, t] of runs) {
      if (!t) continue;
      const xa = this._sx(a, scroll, 1), xb = this._sx(b, scroll, 1);
      ctx.save(); ctx.beginPath(); ctx.rect(xa, this.topH - 6, xb - xa, this.winH + 12); ctx.clip(); this._tunnel(ctx, scroll, vel, clock); ctx.restore();
      if (open) { ctx.fillStyle = '#8d8a84'; for (const x of [xa, xb]) if (x > 0 && x < W) ctx.fillRect(x - 14 * S, this.topH - 6, 28 * S, this.winH + 12); }      // the portal
    }
    ctx.restore();

    this._interior(ctx, prog, vel, clock);
  }

  // x on screen of trackside distance `d` for parallax factor f
  _sx(d, scroll, f) { return this.W / 2 + (d - scroll) * f; }

  _outside(ctx, scroll, vel, clock) {
    const W = this.W, S = this.S, top = this.topH, wh = this.winH, seed = this.seed, F = wh * 0.9;
    // the eye is 2.5 m above the rails; hz: the horizon; a thing D metres away and y metres above the ground there stands at hz + (eye − y) × F / D
    const h = this._height(scroll), eye = h + 2.5, hz = top + wh * 0.52, gy = hz, low = top + wh + 8;
    // sky
    let g = ctx.createLinearGradient(0, top, 0, gy);
    g.addColorStop(0, '#3f8fe0'); g.addColorStop(0.6, '#9ccbf2'); g.addColorStop(1, '#e3f1fb');
    ctx.fillStyle = g; ctx.fillRect(0, top - 4, W, wh + 8);
    // sun glow
    const sunx = W * 0.78, suny = top + wh * 0.16;
    g = ctx.createRadialGradient(sunx, suny, 0, sunx, suny, wh * 0.55);
    g.addColorStop(0, 'rgba(255,255,240,.95)'); g.addColorStop(0.08, 'rgba(255,252,225,.6)'); g.addColorStop(1, 'rgba(255,250,220,0)');
    ctx.fillStyle = g; ctx.fillRect(0, top, W, wh);
    // clouds
    ctx.fillStyle = 'rgba(255,255,255,.88)';
    const cw = 420 * S, co = scroll * 0.012 + clock * 2;
    for (let k = Math.floor(co / cw) - 1; k * cw - co < W + cw; k++) {
      if (hash(k, seed + 20) < 0.25) continue;
      const x = k * cw - co + hash(k, seed + 21) * cw * 0.5, y = top + wh * (0.08 + hash(k, seed + 22) * 0.3), r = (16 + hash(k, seed + 23) * 16) * S;
      ctx.beginPath();
      ctx.ellipse(x, y, r * 2.2, r * 0.7, 0, 0, TAU); ctx.ellipse(x - r * 0.9, y - r * 0.35, r * 1.1, r * 0.75, 0, 0, TAU);
      ctx.ellipse(x + r * 0.7, y - r * 0.5, r * 1.3, r * 0.9, 0, 0, TAU);
      ctx.fill();
    }


    this._towers(ctx, scroll, eye, hz, F);
    // the ground, to the horizon
    g = ctx.createLinearGradient(0, hz, 0, low);
    g.addColorStop(0, '#c9d3da'); g.addColorStop(0.12, '#b3b9b6'); g.addColorStop(1, '#9d9c94');
    ctx.fillStyle = g; ctx.fillRect(0, hz, W, low - hz);
    // the houses behind, those next to the track, with the rivers and streets between them
    this._row(ctx, scroll, 0.2, 90 * S, 95, eye, hz, F, seed + 3, 2);
    this._ground(ctx, scroll, eye, hz, F, low);
    this._row(ctx, scroll, 0.36, 128 * S, 48, eye, hz, F, seed + 4, 1);
    this._row(ctx, scroll, 0.6, 150 * S, 27, eye, hz, F, seed + 5, 0);

    // what the track itself lies on, seen beside it
    const st = 24 * S, by = low - wh * 0.1;
    for (let x = Math.floor((scroll - W / 2) / st) * st; x < scroll + W / 2 + st; x += st) {
      const kind = this._at(x), y = this._h, X = this._sx(x, scroll, 1), w = st + 1;
      if (kind === 3 || y < -1) {                          // the wall or the slope of a cutting
        const t = hz + (2.5 + Math.min(y, -1.2)) * F / 9; ctx.fillStyle = '#93938c'; ctx.fillRect(X, t, w, low - t); ctx.fillStyle = 'rgba(0,0,0,.12)'; ctx.fillRect(X, t, w, 3 * S); ctx.fillStyle = '#6f8f5c'; ctx.fillRect(X, t - 7 * S, w, 7 * S);
      } else if (kind === 2) { const t = hz + 2.9 * F / 9; ctx.fillStyle = '#7d9a63'; ctx.fillRect(X, t, w, low - t); }
      else if (kind === 4 || y > 3) {                      // the wall along a viaduct
        const t = hz + 1.75 * F / 6; ctx.fillStyle = '#b9b8b2'; ctx.fillRect(X, t, w, low - t); ctx.fillStyle = '#d3d2cc'; ctx.fillRect(X, t, w, 4 * S); ctx.fillStyle = 'rgba(0,0,0,.16)'; if (Math.round(x / st) % 9 === 0) ctx.fillRect(X, t, 2 * S, low - t);
      } else { const t = hz + 1.5 * F / 7; ctx.strokeStyle = 'rgba(90,98,104,.8)'; ctx.lineWidth = 1.4 * S; ctx.beginPath(); ctx.moveTo(X, t); ctx.lineTo(X + w, t); ctx.moveTo(X, t + 9 * S); ctx.lineTo(X + w, t + 9 * S); ctx.moveTo(X, t); ctx.lineTo(X, by); ctx.stroke(); }      // a fence
    }
    // station platforms
    for (let k = 0; k <= this.n; k++) this._platform(ctx, scroll, k);
    // the track beside it: ballast, sleepers and rails; or the other beam of a monorail
    if (this.beam) { ctx.fillStyle = '#bdbcb6'; ctx.fillRect(0, by, W, low - by); ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.fillRect(0, by, W, 2 * S); }
    else {
      ctx.fillStyle = '#8b8378'; ctx.fillRect(0, by, W, low - by); ctx.fillStyle = '#6f685f'; ctx.fillRect(0, by, W, 3 * S);
      const ry = by + (low - by) * 0.5, sw = 26 * S, so = scroll * 1.15;
      ctx.fillStyle = '#5d554c'; for (let x = -((so % sw) + sw) % sw; x < W; x += sw) ctx.fillRect(x, ry - 3 * S, 9 * S, 9 * S);
      ctx.fillStyle = '#c9cdd2'; ctx.fillRect(0, ry - 2 * S, W, 2 * S); ctx.fillRect(0, ry + 4 * S, W, 2.4 * S);
    }
    // catenary poles + wires (not where a rail beside the track feeds the trains)
    if (!this.wires) return;
    const pw = 380 * S, f = 1.12, po = scroll * f, wy1 = top + wh * 0.06, wy2 = top + wh * 0.13;
    ctx.strokeStyle = 'rgba(40,46,56,.75)'; ctx.lineWidth = 1.3 * S;
    const blur = 1 + vel * 1.6;
    for (let k = Math.floor(po / pw) - 1; k * pw - po < W + pw; k++) {
      const x = k * pw - po;
      ctx.beginPath(); ctx.moveTo(x, wy1); ctx.quadraticCurveTo(x + pw / 2, wy1 + 12 * S, x + pw, wy1); ctx.moveTo(x, wy2); ctx.quadraticCurveTo(x + pw / 2, wy2 + 5 * S, x + pw, wy2); ctx.stroke();
      ctx.fillStyle = '#59616c'; ctx.fillRect(x - 4 * S * blur, top - 4, 8 * S * blur, by - top + 4);
      ctx.fillStyle = '#6d7682'; ctx.fillRect(x - 4 * S * blur, wy1 - 5 * S, 46 * S, 4 * S); ctx.fillRect(x - 4 * S * blur, wy2 - 2 * S, 38 * S, 3 * S);
    }
  }

  // The tall buildings of the city, where they stand as seen from here. The way is taken as straight from station to station.
  _towers(ctx, scroll, eye, hz, F) {
    const B = this.G.skyline && this.G.skyline.bodies, W = this.W, S = this.S; if (!B) return;
    const q = clamp(scroll / this.L, 0, 0.99999) * this.n, k = Math.floor(q), t = q - k, P = this.stops, a = P[k], b = P[k + 1];
    const dir = (i) => { const p = P[clamp(i, 0, this.n - 1)], r = P[clamp(i, 0, this.n - 1) + 1]; return Math.atan2(r.z - p.z, r.x - p.x); };
    let d0 = dir(k), e = t < 0.5 ? dir(k - 1) : dir(k + 1), w = Math.abs(t - 0.5); while (e - d0 > Math.PI) e -= TAU; while (e - d0 < -Math.PI) e += TAU;
    d0 += (e - d0) * w * w * 2;                             // (it turns evenly from one hop into the next)
    const x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, ux = Math.cos(d0), uz = Math.sin(d0), s = this.side ? 1 : -1, nx = -uz * s, nz = ux * s, m = this.side ? -1 : 1, L = [];
    for (const o of B) {
      const dx = o.x - x, dz = o.z - z, D = dx * nx + dz * nz; if (D < 170 || D > 8000 || o.h < D * 0.012) continue;
      const X = W / 2 + m * (dx * ux + dz * uz) * F / D; if (X < -200 || X > W + 200) continue;
      L.push(o, D, X);
    }
    const I = []; for (let i = 0; i < L.length; i += 3) I.push(i); I.sort((p, r) => L[r + 1] - L[p + 1]);
    for (const i of I) {
      const o = L[i], D = L[i + 1], X = L[i + 2], c = o.n, r = o.q; let lo = Infinity, hi = -Infinity, tl = Infinity, th = -Infinity;
      for (let j = 0; j < c; j++) { const v = m * (r[j * 2] * ux + r[j * 2 + 1] * uz) / 10; if (v < lo) lo = v; if (v > hi) hi = v; const y = m * (r[o.t + j * 2] * ux + r[o.t + j * 2 + 1] * uz) / 10; if (y < tl) tl = y; if (y > th) th = y; }
      const f = F / D, p = 0.75 * Math.exp(-D / 3000) + 0.12, y0 = hz + (eye - o.lo) * f, y1 = hz + (eye - o.h) * f;
      ctx.fillStyle = `rgba(112,140,172,${p.toFixed(3)})`; ctx.beginPath(); ctx.moveTo(X + lo * f, y0); ctx.lineTo(X + tl * f, y1); ctx.lineTo(X + Math.max(th * f, tl * f + 1.2 * S), y1); ctx.lineTo(X + Math.max(hi * f, lo * f + 1.2 * S), y0); ctx.fill();
      if (D < 1500 && o.h - o.lo > 40) { ctx.fillStyle = 'rgba(235,243,250,.22)'; for (let y = y1 + 5 * S; y < y0 - 4 * S; y += Math.max(5 * S, 8 * f)) ctx.fillRect(X + lo * f + 2 * S, y, (hi - lo) * f - 4 * S, Math.max(1, 2.4 * f)); }
    }
  }

  // rivers and streets below, lawns and trees: strips that run away from the track towards the horizon
  _ground(ctx, scroll, eye, hz, F, low) {
    const W = this.W, S = this.S, st = 60 * S, near = 0.72, far = 0.12, yn = Math.min(low, hz + eye * F / 14), yf = hz + eye * F / 160, R = [];
    for (let x = Math.floor((scroll - W / 2 / far) / st) * st; x < scroll + W / 2 / far; x += st) { this._at(x); const c = this._k === 5 ? 0 : this._w ? 2 : this._r ? 1 : this._g ? 3 : 0, r = R[R.length - 1]; if (r && r[2] === c && r[1] === x) r[1] = x + st; else if (c) R.push([x, x + st, c]); }
    for (const pass of [3, 1, 2]) for (const [a, b, c] of R) {
      if (c !== pass) continue;
      let p = a, q = b; if (c === 1) { const m = (a + b) / 2, w = Math.min(b - a, 150 * S) / 2; p = m - w; q = m + w; }
      const x0 = this._sx(p, scroll, near), x1 = this._sx(q, scroll, near), x2 = this._sx(q, scroll, far), x3 = this._sx(p, scroll, far);
      if (Math.max(x0, x1, x2, x3) < -20 || Math.min(x0, x1, x2, x3) > W + 20) continue;
      ctx.fillStyle = c === 2 ? '#6fa5cf' : c === 1 ? '#6d7176' : '#86a66d';
      ctx.beginPath(); ctx.moveTo(x3, yf); ctx.lineTo(x2, yf); ctx.lineTo(x1, yn); ctx.lineTo(x1, low); ctx.lineTo(x0, low); ctx.lineTo(x0, yn); ctx.fill();
      if (c === 2) { ctx.fillStyle = 'rgba(255,255,255,.45)'; for (let i = 0; i < 16; i++) { const v = hash(i, 41 + (p / st | 0)), y = yf + (yn - yf) * v * v, f = far + (near - far) * v * v; ctx.fillRect(this._sx(p + (q - p) * hash(i, 42 + (p / st | 0)), scroll, f), y, (6 + v * 26) * S, 1 + 1.2 * v * S); } }
      if (c === 1) { ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 1.5 * S; ctx.beginPath(); ctx.moveTo((x2 + x3) / 2, yf); ctx.lineTo((x0 + x1) / 2, yn); ctx.stroke(); }
    }
  }

  // A row of houses D metres away: as high as the real ones there (which: 0, 1 next to the track, 2 behind), none where there are none.
  _row(ctx, scroll, f, cw, D, eye, hz, F, seed, which) {
    const W = this.W, S = this.S, off = scroll * f + 3000, s = F / D, base = hz + eye * s, low = this.topH + this.winH + 8;
    for (let k = Math.floor(off / cw) - 1; k * cw - off < W + cw; k++) {
      const r1 = hash(k, seed), r2 = hash(k, seed + 0.3), r3 = hash(k, seed + 0.6), r4 = hash(k, seed + 0.8), x = k * cw - off, w0 = cw * (0.6 + 0.36 * r1);
      const kind = this._at((x + w0 / 2 - W / 2) / f + scroll); if (kind === 5 || this._w || (this._r && which < 2)) continue;
      const real = which === 2 ? this._far : this._near;
      if (this._g || !real) {                               // no house: a tree now and then where it is green
        if (!this._g || r3 > 0.75) continue;
        const h = (5 + r1 * 6) * s, tx = x + cw * 0.5; ctx.fillStyle = '#6b5644'; ctx.fillRect(tx - 0.2 * s, base - h * 0.5, 0.4 * s, h * 0.5);
        ctx.fillStyle = r2 > 0.5 ? '#5f9a57' : '#4d8a52'; ctx.beginPath(); ctx.arc(tx, base - h * 0.72, h * 0.34, 0, TAU); ctx.arc(tx - h * 0.2, base - h * 0.52, h * 0.24, 0, TAU); ctx.arc(tx + h * 0.22, base - h * 0.54, h * 0.24, 0, TAU); ctx.fill();
        continue;
      }
      if (which === 0 && (real > 25 || r3 < 0.35)) continue;      // (next to the track only the small ones, with gaps; the high ones stand in the row behind)
      const H = Math.max(3.2, which === 0 ? Math.min(real, 9) * (0.7 + 0.3 * r2) : real * (r3 < 0.55 ? 1 : 0.45 + 0.5 * r2)), h = H * s, y = base - h, house = H < 11, fl = 3.2 * s;
      const pale = which === 2 ? 0.45 : which === 1 ? 0.14 : 0, col = mix((house ? HOUSE_COLS : NEAR_COLS)[Math.floor(r4 * (house ? HOUSE_COLS : NEAR_COLS).length)], '#a9bfd6', pale);
      if (y > low) continue;
      ctx.fillStyle = col; ctx.fillRect(x, y, w0, Math.min(low, base) - y);
      ctx.fillStyle = 'rgba(0,0,0,.12)'; ctx.fillRect(x + w0 * 0.8, y, w0 * 0.2, Math.min(low, base) - y);
      if (house && r3 > 0.5) { ctx.fillStyle = mix(ROOF_COLS[Math.floor(r1 * ROOF_COLS.length)], '#a9bfd6', pale); ctx.beginPath(); ctx.moveTo(x - 0.4 * s, y); ctx.lineTo(x + w0 * 0.5, y - 1.9 * s); ctx.lineTo(x + w0 + 0.4 * s, y); ctx.fill(); }
      else { ctx.fillStyle = 'rgba(0,0,0,.16)'; ctx.fillRect(x, y, w0, Math.max(1.5, 0.5 * s)); if (!house && r1 > 0.5) { ctx.fillStyle = mix('#9aa3ad', '#a9bfd6', pale); ctx.fillRect(x + w0 * 0.5, y - 2.2 * s, 3.5 * s, 2.2 * s); } }
      ctx.fillStyle = r1 > 0.5 ? 'rgba(52,78,108,.55)' : 'rgba(84,120,150,.5)';
      const n = Math.max(1, Math.round(H / 3.2)), c = Math.max(1, Math.round(w0 * 0.8 / (3.4 * s)));
      for (let i = 0; i < n; i++) { const wy = y + (i + 0.3) * fl; if (wy > low) break; if (r2 > 0.6 && !house) ctx.fillRect(x + 0.6 * s, wy, w0 * 0.8 - 1.2 * s, fl * 0.42); else for (let j = 0; j < c; j++) ctx.fillRect(x + (j + 0.22) * w0 * 0.8 / c, wy, w0 * 0.8 / c * 0.55, fl * 0.45); }
    }
  }

  // Station platform passing by at trackside distance of stop k
  _platform(ctx, scroll, k) {
    const W = this.W, S = this.S, top = this.topH, wh = this.winH, gy = this._at(k / this.n * this.L) === 5 ? this.gy : top + wh * 0.9 + 1;
    const c = this._sx(k / this.n * this.L, scroll, 1), half = 290 * S;
    if (c + half < -40 || c - half > W + 40) return;
    const xa = c - half, xb = c + half, ug = this._at(k / this.n * this.L) === 5;
    const roofY = top + wh * 0.2, floorY = gy - 16 * S;
    if (ug) {
      // lit platform hall
      let g = ctx.createLinearGradient(0, top, 0, gy);
      g.addColorStop(0, '#d9d6cc'); g.addColorStop(0.2, '#f1eee5'); g.addColorStop(1, '#dedad0');
      ctx.fillStyle = g; ctx.fillRect(xa, top - 4, xb - xa, gy - top + 4);
      ctx.fillStyle = 'rgba(0,0,0,.07)';
      for (let x = xa; x < xb; x += 44 * S) ctx.fillRect(x, roofY, 1.5 * S, floorY - roofY);
      ctx.fillStyle = this.color; ctx.fillRect(xa, top + wh * 0.5, xb - xa, 9 * S);
      ctx.fillStyle = '#fff'; ctx.fillRect(xa, top + wh * 0.5 + 9 * S, xb - xa, 2 * S);
      ctx.fillStyle = '#3b3f46'; ctx.fillRect(xa, top - 4, xb - xa, roofY - top - 6 * S);
      ctx.fillStyle = '#fffbe6';
      for (let x = xa + 30 * S; x < xb - 60 * S; x += 150 * S) ctx.fillRect(x, roofY - 12 * S, 84 * S, 5 * S);
    } else {
      // back fence + roof
      ctx.fillStyle = '#dfe3e6'; ctx.fillRect(xa, floorY - 44 * S, xb - xa, 44 * S);
      ctx.fillStyle = 'rgba(0,0,0,.08)';
      for (let x = xa; x < xb; x += 30 * S) ctx.fillRect(x, floorY - 44 * S, 1.5 * S, 44 * S);
      ctx.fillStyle = '#4a5560'; ctx.fillRect(xa - 12 * S, roofY - 12 * S, xb - xa + 24 * S, 12 * S);
      ctx.fillStyle = '#6b7783'; ctx.fillRect(xa - 12 * S, roofY, xb - xa + 24 * S, 3 * S);
    }
    // floor
    ctx.fillStyle = '#b5b2aa'; ctx.fillRect(xa, floorY, xb - xa, gy - floorY);
    ctx.fillStyle = '#f2c41c'; ctx.fillRect(xa, floorY + 4 * S, xb - xa, 4 * S);
    ctx.fillStyle = '#8a8780'; ctx.fillRect(xa, gy - 3 * S, xb - xa, 3 * S);
    // columns
    ctx.fillStyle = ug ? '#c9c5ba' : '#7d8894';
    for (let x = xa + 12 * S; x < xb - 10 * S; x += 185 * S) ctx.fillRect(x, roofY, (ug ? 16 : 9) * S, floorY - roofY);
    // name boards
    const st = this.stops[k];
    const bw = 168 * S, bh = 50 * S, by = roofY + (floorY - roofY) * 0.2;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let x = xa + 30 * S; x < xb - bw + 1; x += 382 * S) {
      if (x + bw < 0 || x > W) continue;
      ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.fillRect(x + 2 * S, by + 3 * S, bw, bh);
      ctx.fillStyle = '#fff'; ctx.fillRect(x, by, bw, bh);
      ctx.fillStyle = this.color; ctx.fillRect(x, by + bh - 9 * S, bw, 9 * S);
      ctx.fillStyle = '#1b2430';
      let fs = 21 * S;
      ctx.font = `700 ${fs}px ${FONT}`;
      const tw = ctx.measureText(st.name).width;
      if (tw > bw - 14 * S) { fs *= (bw - 14 * S) / tw; ctx.font = `700 ${fs}px ${FONT}`; }
      ctx.fillText(st.name, x + bw / 2, by + (st.en ? 16 : 20) * S);
      if (st.en) {
        let es = 9.5 * S; ctx.font = `600 ${es}px ${FONT}`;
        const ew = ctx.measureText(st.en).width;
        if (ew > bw - 12 * S) { es *= (bw - 12 * S) / ew; ctx.font = `600 ${es}px ${FONT}`; }
        ctx.fillStyle = '#56616f'; ctx.fillText(st.en, x + bw / 2, by + 33 * S);
      }
    }
  }

  _tunnel(ctx, scroll, vel, clock) {
    const W = this.W, S = this.S, top = this.topH, wh = this.winH, gy = this.gy, seed = this.seed;
    let g = ctx.createLinearGradient(0, top, 0, top + wh);
    g.addColorStop(0, '#0b0d11'); g.addColorStop(0.5, '#1b1e25'); g.addColorStop(1, '#0c0e12');
    ctx.fillStyle = g; ctx.fillRect(0, top - 4, W, wh + 8);

    // wall joints
    const jw = 132 * S, jo = scroll;
    ctx.fillStyle = 'rgba(255,255,255,.035)';
    for (let k = Math.floor((jo - W / 2) / jw) - 1; ; k++) {
      const x = this._sx(k * jw, scroll, 1);
      if (x > W + 10) break;
      ctx.fillRect(x, top, 3 * S * (1 + vel * 2), wh);
    }
    // cables
    const cy = [0.3, 0.36, 0.44, 0.7];
    ctx.strokeStyle = 'rgba(120,128,140,.5)'; ctx.lineWidth = 1.6 * S;
    for (let i = 0; i < cy.length; i++) {
      const y = top + wh * cy[i] + Math.sin((scroll * 0.004) + i * 1.7) * 2.5 * S;
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
    }
    // brackets
    const bw = 66 * S;
    ctx.fillStyle = 'rgba(95,102,114,.7)';
    for (let k = Math.floor((scroll - W / 2) / bw) - 1; ; k++) {
      const x = this._sx(k * bw, scroll, 1);
      if (x > W + 10) break;
      ctx.fillRect(x, top + wh * 0.28, 2.5 * S * (1 + vel * 3), wh * 0.19);
    }
    // tunnel lights: streaks that stretch with speed
    const lw = 250 * S;
    for (let k = Math.floor((scroll - W / 2) / lw) - 1; ; k++) {
      const x = this._sx(k * lw, scroll, 1);
      if (x > W + 200 * S) break;
      const len = (40 + vel * 120) * S, ly = top + wh * 0.16;
      const gl = ctx.createRadialGradient(x, ly, 0, x, ly, 90 * S);
      gl.addColorStop(0, 'rgba(255,244,214,.34)'); gl.addColorStop(1, 'rgba(255,244,214,0)');
      ctx.fillStyle = gl; ctx.fillRect(x - 100 * S, ly - 90 * S, 200 * S + len, 180 * S);
      ctx.fillStyle = '#fff6dc'; ctx.fillRect(x - len / 2, ly - 2.5 * S, len, 5 * S);
      if (hash(k, seed + 60) > 0.72) {                         // distance marker / signal
        ctx.fillStyle = hash(k, seed + 61) > 0.5 ? '#39d98a' : '#ffb02e';
        ctx.fillRect(x + 80 * S, top + wh * 0.56, 7 * S * (1 + vel * 2), 7 * S);
      }
    }
    // platforms
    for (let k = 0; k <= this.n; k++) this._platform(ctx, scroll, k);
    // track bed
    ctx.fillStyle = '#16181d'; ctx.fillRect(0, gy, W, top + wh - gy + 6);
    ctx.fillStyle = '#3a3f48'; ctx.fillRect(0, gy + (top + wh - gy) * 0.5, W, 2 * S);
  }

  _interior(ctx, prog, vel, clock) {
    const W = this.W, H = this.H, S = this.S, top = this.topH, wh = this.winH, bot = this.winBot;
    const color = this.color, light = luma(color) > 0.62;
    const onCol = light ? '#1b2430' : '#ffffff';

    // window layout
    const count = W < 560 ? 1 : W < 1050 ? 2 : 3;
    const m = 12 * S, pillar = 30 * S;
    const ww = (W - m * 2 - pillar * (count - 1)) / count;
    const wy = top + 8 * S, whh = wh - 16 * S, rad = 16 * S;

    // wall with window holes
    let g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#f6f5f1'); g.addColorStop(top / H, '#e6e4de'); g.addColorStop(bot / H, '#eceae4'); g.addColorStop(1, '#d6d3cc');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    for (let i = 0; i < count; i++) this._rr(ctx, m + i * (ww + pillar), wy, ww, whh, rad);
    ctx.fill('evenodd');
    // gaskets, glass sheen
    for (let i = 0; i < count; i++) {
      const x = m + i * (ww + pillar);
      ctx.beginPath(); this._rr(ctx, x, wy, ww, whh, rad);
      ctx.lineWidth = 5 * S; ctx.strokeStyle = '#2c3038'; ctx.stroke();
      ctx.lineWidth = 1.5 * S; ctx.strokeStyle = 'rgba(255,255,255,.5)';
      ctx.beginPath(); this._rr(ctx, x - 4 * S, wy - 4 * S, ww + 8 * S, whh + 8 * S, rad + 4 * S); ctx.stroke();
      ctx.save();
      ctx.beginPath(); this._rr(ctx, x, wy, ww, whh, rad); ctx.clip();
      const sh = ctx.createLinearGradient(x, wy, x + ww * 0.7, wy + whh);
      sh.addColorStop(0, 'rgba(255,255,255,.16)'); sh.addColorStop(0.3, 'rgba(255,255,255,.03)'); sh.addColorStop(0.5, 'rgba(255,255,255,.09)'); sh.addColorStop(0.62, 'rgba(255,255,255,0)');
      ctx.fillStyle = sh; ctx.fillRect(x, wy, ww, whh);
      if (this.dark) {                                         // faint reflection of the lit carriage
        ctx.fillStyle = 'rgba(255,250,235,.05)'; ctx.fillRect(x, wy, ww, whh);
        ctx.fillStyle = 'rgba(255,250,235,.1)'; ctx.fillRect(x, wy + whh * 0.05, ww, 4 * S);
      }
      ctx.restore();
    }

    // ceiling shade + LED display
    g = ctx.createLinearGradient(0, 0, 0, 14 * S); g.addColorStop(0, 'rgba(0,0,0,.16)'); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, 14 * S);
    const safeT = this._safeTop();
    const lh = Math.min(top - 16 * S - safeT, 62 * S), lw = Math.min(W - 24 * S, 520 * S);
    const lx = (W - lw) / 2, ly = safeT + (top - safeT - lh) / 2 - 1 * S;
    ctx.fillStyle = '#23272e'; ctx.beginPath(); this._rr(ctx, lx - 4 * S, ly - 4 * S, lw + 8 * S, lh + 8 * S, 9 * S); ctx.fill();
    ctx.fillStyle = '#07080a'; ctx.beginPath(); this._rr(ctx, lx, ly, lw, lh, 5 * S); ctx.fill();
    ctx.save();
    ctx.beginPath(); ctx.rect(lx, ly, lw, lh); ctx.clip();
    const dest = this.stops[this.n];
    const hop = Math.min(this.n - 1, Math.floor(prog * this.n + 1e-6));
    const next = this.stops[hop + 1];
    const isLast = hop + 1 === this.n;
    const frac = prog * this.n - hop;
    const en = Math.floor(clock / 2.6) % 2 === 1;
    let small, big, bigCol = '#ffab2e';
    const dirTxt = this.terminal && this.terminal.id !== dest.id ? `${this.terminal.name} 方面` : `${dest.name} ゆき`;
    small = `${this.line.name}　${dirTxt}`;
    if (this.done) { big = en && dest.en ? `Arrived at ${dest.en}` : `${dest.name}　に到着`; bigCol = '#7dff9b'; }
    else if (isLast && (frac > 0.45 || this.n === 1 && prog > 0.3)) big = en && next.en ? `Arriving at ${next.en}` : `まもなく　${next.name}`;
    else big = en && next.en ? `Next  ${next.en}` : `次は　${next.name}`;
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    const sfs = Math.min(13 * S, lh * 0.24), bfs = Math.min(27 * S, lh * 0.48);
    ctx.font = `700 ${sfs}px ${FONT}`;
    ctx.fillStyle = '#58e07c';
    ctx.fillText(small, lx + 12 * S, ly + lh * 0.24, lw - 24 * S);
    ctx.font = `800 ${bfs}px ${FONT}`;
    ctx.fillStyle = bigCol; ctx.shadowColor = bigCol; ctx.shadowBlur = 4 * S;
    ctx.textAlign = 'center';
    ctx.fillText(big, lx + lw / 2, ly + lh * 0.66, lw - 24 * S);
    ctx.shadowBlur = 0;
    if (this._ledPat) { ctx.fillStyle = this._ledPat; ctx.fillRect(lx, ly, lw, lh); }
    ctx.restore();

    // grab rail + hanging straps in front of the window
    const railY = top + 2 * S;
    ctx.fillStyle = '#b9bec5'; ctx.fillRect(0, railY - 3 * S, W, 5 * S);
    ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.fillRect(0, railY - 3 * S, W, 1.5 * S);
    const sp = 96 * S, n = Math.ceil(W / sp);
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * (W / n);
      const ang = (Math.sin(clock * 2.1 + i * 0.9) * 0.05 + Math.sin(clock * 0.9 + i) * 0.03) * (0.25 + vel);
      const len = 36 * S;
      const ex = x + Math.sin(ang) * len, ey = railY + Math.cos(ang) * len;
      ctx.strokeStyle = '#e9e9e6'; ctx.lineWidth = 5 * S; ctx.lineCap = 'butt';
      ctx.beginPath(); ctx.moveTo(x, railY); ctx.lineTo(ex, ey); ctx.stroke();
      ctx.strokeStyle = 'rgba(0,0,0,.18)'; ctx.lineWidth = 1 * S;
      ctx.beginPath(); ctx.moveTo(x + 2.5 * S, railY); ctx.lineTo(ex + 2.5 * S, ey); ctx.stroke();
      ctx.strokeStyle = '#f7f7f4'; ctx.lineWidth = 4.2 * S;
      ctx.beginPath(); ctx.arc(ex + Math.sin(ang) * 11 * S, ey + Math.cos(ang) * 11 * S, 11 * S, 0, TAU); ctx.stroke();
      ctx.strokeStyle = 'rgba(0,0,0,.22)'; ctx.lineWidth = 1 * S;
      ctx.beginPath(); ctx.arc(ex + Math.sin(ang) * 11 * S, ey + Math.cos(ang) * 11 * S, 13.2 * S, 0, TAU); ctx.stroke();
    }

    // line band
    const bandY = bot + 12 * S, bandH = 36 * S;
    ctx.fillStyle = color; ctx.fillRect(0, bandY, W, bandH);
    ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(0, bandY, W, 1.5 * S);
    ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.fillRect(0, bandY + bandH - 1.5 * S, W, 1.5 * S);
    ctx.fillStyle = onCol; ctx.textBaseline = 'middle';
    ctx.font = `800 ${15 * S}px ${FONT}`; ctx.textAlign = 'left';
    const lname = (this.line.operator ? this.line.operator + '　' : '') + this.line.name;
    ctx.fillText(lname, 16 * S, bandY + bandH / 2 + 1, W * 0.56);
    ctx.font = `700 ${13 * S}px ${FONT}`; ctx.textAlign = 'right';
    ctx.fillText(`${this.stops[0].name} → ${dest.name}`, W - 16 * S, bandY + bandH / 2 + 1, W * 0.38);

    // progress track
    const py = bandY + bandH + 34 * S;
    const seats = H - (py + 44 * S) > 46 * S;
    const px0 = 30 * S, px1 = W - (seats ? 30 * S : 172);   // leave room for the skip button when there is no seat row
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#b9b6ae'; ctx.lineWidth = 6 * S;
    ctx.beginPath(); ctx.moveTo(px0, py); ctx.lineTo(px1, py); ctx.stroke();
    ctx.strokeStyle = color;
    ctx.beginPath(); ctx.moveTo(px0, py); ctx.lineTo(px0 + (px1 - px0) * prog, py); ctx.stroke();
    if (light) { ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 1 * S; ctx.beginPath(); ctx.moveTo(px0, py + 3 * S); ctx.lineTo(px0 + (px1 - px0) * prog, py + 3 * S); ctx.stroke(); }
    const showDots = (px1 - px0) / this.n >= 9 * S;
    for (let k = 0; k <= this.n; k++) {
      const end = k === 0 || k === this.n;
      if (!end && !showDots) continue;
      const x = px0 + (px1 - px0) * k / this.n, passed = prog * this.n >= k - 1e-3;
      ctx.beginPath(); ctx.arc(x, py, (end ? 7 : 4.2) * S, 0, TAU);
      ctx.fillStyle = '#fff'; ctx.fill();
      ctx.lineWidth = (end ? 3 : 2) * S; ctx.strokeStyle = passed ? (light ? '#55606e' : color) : '#9a968e'; ctx.stroke();
    }
    // train marker
    const tx = px0 + (px1 - px0) * prog;
    ctx.fillStyle = '#1b2430'; ctx.beginPath(); this._rr(ctx, tx - 13 * S, py - 21 * S, 26 * S, 13 * S, 4 * S); ctx.fill();
    ctx.fillStyle = color; ctx.fillRect(tx - 13 * S, py - 13 * S, 26 * S, 3 * S);
    ctx.fillStyle = '#bfe3ff'; ctx.fillRect(tx - 10 * S, py - 19 * S, 5 * S, 4.5 * S); ctx.fillRect(tx - 2.5 * S, py - 19 * S, 5 * S, 4.5 * S); ctx.fillRect(tx + 5 * S, py - 19 * S, 5 * S, 4.5 * S);
    // labels
    ctx.fillStyle = '#2b3340'; ctx.font = `700 ${13 * S}px ${FONT}`; ctx.textBaseline = 'top';
    ctx.textAlign = 'left'; ctx.fillText(this.stops[0].name, px0 - 10 * S, py + 12 * S, W * 0.3);
    ctx.textAlign = 'right'; ctx.fillText(dest.name, px1 + 10 * S, py + 12 * S, W * 0.3);
    ctx.textAlign = 'center'; ctx.fillStyle = '#5b6573'; ctx.font = `600 ${12 * S}px ${FONT}`;
    let mid;
    if (this.done) mid = this.isLoading() ? '駅前の街を読み込んでいます…' : '到着しました';
    else { const left = this.n - hop - 1; mid = left > 0 ? `あと ${left + 1} 駅` : 'つぎの駅でおります'; }
    ctx.fillText(mid, W / 2, py + 13 * S, W * 0.36);

    // seats
    const seatTop = py + 44 * S;
    if (seats) {
      const sc = mix(color, '#1d2534', 0.55), sc2 = mix(color, '#1d2534', 0.72);
      ctx.fillStyle = '#c9c6be'; ctx.fillRect(0, seatTop - 6 * S, W, 6 * S);
      const sw = Math.max(64 * S, W / Math.max(3, Math.round(W / (84 * S))));
      for (let x = 0, i = 0; x < W; x += sw, i++) {
        const sg = ctx.createLinearGradient(0, seatTop, 0, H);
        sg.addColorStop(0, i % 2 ? sc : sc2); sg.addColorStop(1, '#141a25');
        ctx.fillStyle = sg;
        ctx.beginPath(); this._rr(ctx, x + 2 * S, seatTop, sw - 4 * S, H - seatTop + 30 * S, 14 * S); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,.07)';
        ctx.beginPath(); this._rr(ctx, x + 8 * S, seatTop + 6 * S, sw - 16 * S, 8 * S, 4 * S); ctx.fill();
      }
      g = ctx.createLinearGradient(0, H - 60 * S, 0, H); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.35)');
      ctx.fillStyle = g; ctx.fillRect(0, H - 60 * S, W, 60 * S);
    }
  }

  _safeTop() { return this._st || 0; }

  _rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r); ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h); ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r); ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
  }
}
