// Train ride scene: full-screen 2D canvas. A view from the carriage window with a procedurally drawn
// Tokyo skyline scrolling past in parallax (or a tunnel for subway lines), an LED display that
// advances through the real intermediate stations, and a progress bar.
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
const SIGN_COLS = ['#e64a3c', '#2f8df0', '#f2b21e', '#2fa868', '#ffffff', '#e86a9a'];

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
    // rivers / open tunnel sections, kept clear of stations
    this.zones = [];
    const RP = 4300 * S, half = 520 * S;
    for (let j = 1; j * RP < this.L - RP * 0.5; j++) {
      if (hash(j, this.seed + 7) < 0.42) continue;
      const c = j * RP + (hash(j, this.seed + 8) - 0.5) * RP * 0.4;
      let ok = true;
      for (let k = 0; k <= this.n; k++) if (Math.abs(k / this.n * this.L - c) < half + 900 * S) { ok = false; break; }
      if (ok) this.zones.push([c - half, c + half]);
    }
    if (!this._ledPat) {
      const p = document.createElement('canvas'); p.width = 3; p.height = 3;
      const c = p.getContext('2d'); c.fillStyle = 'rgba(0,0,0,.2)'; c.fillRect(2, 0, 1, 3); c.fillRect(0, 2, 3, 1);
      this._ledPat = this.ctx.createPattern(p, 'repeat');
    }
  }

  _inZone(u) { for (const z of this.zones) if (u > z[0] && u < z[1]) return true; return false; }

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
    if (this.underground) this._tunnel(ctx, scroll, vel, clock); else this._skyline(ctx, scroll, vel, clock);
    ctx.restore();

    this._interior(ctx, prog, vel, clock);
  }

  // x on screen of trackside distance `d` for parallax factor f
  _sx(d, scroll, f) { return this.W / 2 + (d - scroll) * f; }

  _skyline(ctx, scroll, vel, clock) {
    const W = this.W, S = this.S, top = this.topH, wh = this.winH, gy = this.gy, seed = this.seed;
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

    // far silhouettes
    this._silhouette(ctx, scroll, 0.045, 74 * S, 0.16, 0.5, '#b4cbe2', seed + 1, gy - 4 * S, true);
    this._silhouette(ctx, scroll, 0.1, 58 * S, 0.12, 0.42, '#93b0cd', seed + 2, gy - 2 * S, false);
    // haze
    g = ctx.createLinearGradient(0, gy - wh * 0.3, 0, gy);
    g.addColorStop(0, 'rgba(225,238,250,0)'); g.addColorStop(1, 'rgba(225,238,250,.55)');
    ctx.fillStyle = g; ctx.fillRect(0, gy - wh * 0.3, W, wh * 0.3);

    // mid buildings
    this._buildings(ctx, scroll, 0.22, 84 * S, 0.16, 0.56, seed + 3, gy, 0.35, false);
    // water under bridges (drawn before the near rows so banks overlap it)
    for (const z of this.zones) {
      const xa = this._sx(z[0], scroll, 0.55), xb = this._sx(z[1], scroll, 0.55);
      if (xb < -50 || xa > W + 50) continue;
      const wy = gy - wh * 0.12;
      g = ctx.createLinearGradient(0, wy, 0, top + wh);
      g.addColorStop(0, '#8dbfe6'); g.addColorStop(1, '#4f8fc4');
      ctx.fillStyle = g; ctx.fillRect(xa, wy, xb - xa, top + wh - wy);
      ctx.fillStyle = 'rgba(255,255,255,.5)';
      for (let i = 0; i < 14; i++) {
        const gx = xa + hash(i, seed + 40) * (xb - xa), gyy = wy + 6 * S + hash(i, seed + 41) * (top + wh - wy - 10 * S);
        ctx.fillRect(gx, gyy, (10 + hash(i, seed + 42) * 26) * S, 1.5 * S);
      }
      // embankments
      ctx.fillStyle = '#8fa98a';
      ctx.beginPath(); ctx.moveTo(xa - 60 * S, top + wh); ctx.lineTo(xa - 10 * S, wy - 6 * S); ctx.lineTo(xa + 16 * S, wy - 6 * S); ctx.lineTo(xa + 40 * S, top + wh); ctx.fill();
      ctx.beginPath(); ctx.moveTo(xb + 60 * S, top + wh); ctx.lineTo(xb + 10 * S, wy - 6 * S); ctx.lineTo(xb - 16 * S, wy - 6 * S); ctx.lineTo(xb - 40 * S, top + wh); ctx.fill();
    }
    // near buildings and houses
    this._buildings(ctx, scroll, 0.42, 118 * S, 0.2, 0.74, seed + 4, gy, 0.22, true);
    this._houses(ctx, scroll, 0.72, 96 * S, seed + 5, gy);

    // station platforms
    for (let k = 0; k <= this.n; k++) this._platform(ctx, scroll, k);

    // track bed
    ctx.fillStyle = '#8b8378'; ctx.fillRect(0, gy, W, top + wh - gy + 6);
    ctx.fillStyle = '#6f685f'; ctx.fillRect(0, gy, W, 3 * S);
    // neighbouring track: sleepers + rails
    const ry = gy + (top + wh - gy) * 0.55;
    ctx.fillStyle = '#5d554c';
    const sw = 26 * S, so = scroll * 1.15;
    for (let x = -((so % sw) + sw) % sw; x < W; x += sw) ctx.fillRect(x, ry - 3 * S, 9 * S, 9 * S);
    ctx.fillStyle = '#c9cdd2'; ctx.fillRect(0, ry - 2 * S, W, 2 * S); ctx.fillRect(0, ry + 4 * S, W, 2.4 * S);
    // bridge girders over water
    for (const z of this.zones) {
      const xa = this._sx(z[0], scroll, 1), xb = this._sx(z[1], scroll, 1);
      if (xb < -50 || xa > W + 50) continue;
      ctx.fillStyle = '#5f7f86'; ctx.fillRect(xa, gy - 5 * S, xb - xa, 9 * S);
    }

    // catenary poles + wires
    const pw = 300 * S, f = 1.12, po = scroll * f;
    const wy1 = top + wh * 0.1, wy2 = top + wh * 0.19;
    ctx.strokeStyle = 'rgba(40,46,56,.75)'; ctx.lineWidth = 1.3 * S;
    for (let k = Math.floor(po / pw) - 1; k * pw - po < W + pw; k++) {
      const x = k * pw - po;
      ctx.beginPath(); ctx.moveTo(x, wy1); ctx.quadraticCurveTo(x + pw / 2, wy1 + 12 * S, x + pw, wy1); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x, wy2); ctx.quadraticCurveTo(x + pw / 2, wy2 + 5 * S, x + pw, wy2); ctx.stroke();
    }
    const blur = 1 + vel * 1.6;
    for (let k = Math.floor(po / pw) - 1; k * pw - po < W + pw; k++) {
      const x = k * pw - po;
      ctx.fillStyle = '#59616c'; ctx.fillRect(x - 4 * S * blur, top - 4, 8 * S * blur, gy - top + 8);
      ctx.fillStyle = '#6d7682'; ctx.fillRect(x - 4 * S * blur, wy1 - 5 * S, 46 * S, 4 * S); ctx.fillRect(x - 4 * S * blur, wy2 - 2 * S, 38 * S, 3 * S);
    }
    // through-truss of bridges flashing past in the foreground
    for (const z of this.zones) {
      const ff = 1.5, xa = this._sx(z[0], scroll, ff), xb = this._sx(z[1], scroll, ff);
      if (xb < -80 || xa > W + 80) continue;
      const tw = 170 * S, bw = 15 * S * (1 + vel * 0.5);
      ctx.fillStyle = '#4f6b72';
      ctx.fillRect(xa, top - 4, xb - xa, 15 * S);
      ctx.strokeStyle = '#557880'; ctx.lineWidth = bw; ctx.lineCap = 'butt';
      ctx.beginPath();
      for (let x = xa, i = 0; x < xb; x += tw, i++) {
        if (x + tw < -40 || x > W + 40) continue;
        if (i % 2 === 0) { ctx.moveTo(x, top + wh + 10); ctx.lineTo(x + tw, top - 6); } else { ctx.moveTo(x, top - 6); ctx.lineTo(x + tw, top + wh + 10); }
      }
      ctx.stroke();
    }
  }

  _silhouette(ctx, scroll, f, cw, minH, maxH, color, seed, base, landmarks) {
    const W = this.W, wh = this.winH, off = scroll * f + 5000;
    ctx.fillStyle = color;
    for (let k = Math.floor(off / cw) - 1; k * cw - off < W + cw; k++) {
      const r1 = hash(k, seed), r2 = hash(k, seed + 0.5), r3 = hash(k, seed + 0.9);
      const x = k * cw - off, w = cw * (0.6 + 0.5 * r1);
      const h = wh * (minH + (maxH - minH) * r2 * r2 * (r3 > 0.8 ? 1.35 : 1));
      ctx.fillRect(x, base - h, w, h + 8);
      if (r3 > 0.9) ctx.fillRect(x + w * 0.42, base - h - wh * 0.06, w * 0.08, wh * 0.06);       // antenna
      if (landmarks && k % 23 === 7) {                                                           // lattice tower silhouette
        const th = wh * 0.62, tx = x + cw * 0.5;
        ctx.beginPath(); ctx.moveTo(tx - th * 0.14, base); ctx.lineTo(tx - th * 0.018, base - th); ctx.lineTo(tx + th * 0.018, base - th); ctx.lineTo(tx + th * 0.14, base); ctx.fill();
        ctx.fillRect(tx - th * 0.07, base - th * 0.45, th * 0.14, th * 0.035);
      }
    }
  }

  _buildings(ctx, scroll, f, cw, minH, maxH, seed, base, gap, detailed) {
    const W = this.W, S = this.S, wh = this.winH, off = scroll * f + 3000;
    for (let k = Math.floor(off / cw) - 1; k * cw - off < W + cw; k++) {
      const r1 = hash(k, seed), r2 = hash(k, seed + 0.3), r3 = hash(k, seed + 0.6), r4 = hash(k, seed + 0.8);
      if (r3 < gap) continue;
      const x = k * cw - off, w = cw * (0.55 + 0.42 * r1);
      if (this._inZone((x + w / 2 - W / 2) / f + scroll)) continue;
      const h = wh * (minH + (maxH - minH) * r2 * r2);
      const col = NEAR_COLS[Math.floor(r4 * NEAR_COLS.length)];
      const y = base - h;
      if (!detailed) {
        ctx.fillStyle = mix(col, '#a9bfd6', 0.5); ctx.fillRect(x, y, w, h + 4);
        ctx.fillStyle = 'rgba(70,95,125,.22)';
        const step = 9 * S;
        for (let yy = y + 6 * S; yy < base - 4 * S; yy += step) ctx.fillRect(x + 3 * S, yy, w - 6 * S, 3 * S);
        continue;
      }
      ctx.fillStyle = col; ctx.fillRect(x, y, w, h + 4);
      ctx.fillStyle = 'rgba(0,0,0,.13)'; ctx.fillRect(x + w * 0.78, y, w * 0.22, h + 4);       // shaded side
      ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.fillRect(x, y, w, 3 * S);                          // parapet
      // windows
      const cols = Math.max(2, Math.min(6, Math.floor(w / (17 * S)))), rows = Math.max(2, Math.min(11, Math.floor(h / (17 * S))));
      const cwid = (w * 0.78 - 8 * S) / cols, rh = (h - 12 * S) / rows;
      ctx.fillStyle = r1 > 0.5 ? 'rgba(52,78,108,.62)' : 'rgba(84,120,150,.55)';
      if (r2 > 0.55) for (let j = 0; j < rows; j++) ctx.fillRect(x + 5 * S, y + 9 * S + j * rh, w * 0.78 - 10 * S, rh * 0.5);  // ribbon windows
      else for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) ctx.fillRect(x + 5 * S + i * cwid, y + 9 * S + j * rh, cwid * 0.62, rh * 0.55);
      if (r3 > 0.72) {                                                                          // rooftop sign / water tank
        ctx.fillStyle = SIGN_COLS[Math.floor(r1 * SIGN_COLS.length)];
        ctx.fillRect(x + w * 0.12, y - 15 * S, w * 0.5, 13 * S);
        ctx.fillStyle = 'rgba(40,40,40,.5)'; ctx.fillRect(x + w * 0.2, y - 2 * S, 2 * S, 2 * S); ctx.fillRect(x + w * 0.5, y - 2 * S, 2 * S, 2 * S);
      } else if (r3 > 0.5) { ctx.fillStyle = '#9aa3ad'; ctx.fillRect(x + w * 0.55, y - 9 * S, 14 * S, 9 * S); }
    }
  }

  _houses(ctx, scroll, f, cw, seed, base) {
    const W = this.W, S = this.S, off = scroll * f + 1000;
    for (let k = Math.floor(off / cw) - 1; k * cw - off < W + cw; k++) {
      const r1 = hash(k, seed), r2 = hash(k, seed + 0.3), r3 = hash(k, seed + 0.6);
      const x = k * cw - off;
      if (this._inZone((x + cw / 2 - W / 2) / f + scroll)) continue;
      if (r3 < 0.2) {                                         // tree
        const tx = x + cw * 0.5, th = (34 + r1 * 26) * S;
        ctx.fillStyle = '#6b5644'; ctx.fillRect(tx - 2.5 * S, base - th * 0.5, 5 * S, th * 0.5);
        ctx.fillStyle = r2 > 0.5 ? '#5f9a57' : '#4d8a52';
        ctx.beginPath(); ctx.arc(tx, base - th * 0.72, th * 0.36, 0, TAU); ctx.arc(tx - th * 0.2, base - th * 0.55, th * 0.26, 0, TAU); ctx.arc(tx + th * 0.22, base - th * 0.56, th * 0.26, 0, TAU); ctx.fill();
        continue;
      }
      if (r3 < 0.3) continue;
      const w = cw * (0.62 + 0.3 * r1), h = (30 + r2 * 46) * S, y = base - h;
      ctx.fillStyle = HOUSE_COLS[Math.floor(r2 * HOUSE_COLS.length)]; ctx.fillRect(x, y, w, h + 4);
      ctx.fillStyle = ROOF_COLS[Math.floor(r1 * ROOF_COLS.length)];
      if (r3 > 0.62) { ctx.beginPath(); ctx.moveTo(x - 5 * S, y); ctx.lineTo(x + w * 0.5, y - 17 * S); ctx.lineTo(x + w + 5 * S, y); ctx.fill(); }
      else ctx.fillRect(x - 2 * S, y - 4 * S, w + 4 * S, 5 * S);
      ctx.fillStyle = 'rgba(55,80,105,.6)';
      const n = Math.max(1, Math.floor(w / (26 * S)));
      for (let i = 0; i < n; i++) { ctx.fillRect(x + 7 * S + i * 26 * S, y + 8 * S, 13 * S, 10 * S); if (h > 52 * S) ctx.fillRect(x + 7 * S + i * 26 * S, y + 30 * S, 13 * S, 10 * S); }
      if (r1 > 0.6) {                                         // shop sign at street level
        ctx.fillStyle = SIGN_COLS[Math.floor(r3 * 7919 % SIGN_COLS.length)];
        ctx.fillRect(x + 2 * S, base - 22 * S, w - 4 * S, 8 * S);
      }
    }
  }

  // Station platform passing by at trackside distance of stop k
  _platform(ctx, scroll, k) {
    const W = this.W, S = this.S, top = this.topH, wh = this.winH, gy = this.gy;
    const c = this._sx(k / this.n * this.L, scroll, 1), half = 290 * S;
    if (c + half < -40 || c - half > W + 40) return;
    const xa = c - half, xb = c + half, ug = this.underground;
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

    // open sections: columns between the two tracks with the far wall dimly lit
    for (const z of this.zones) {
      const xa = this._sx(z[0], scroll, 1), xb = this._sx(z[1], scroll, 1);
      if (xb < -40 || xa > W + 40) continue;
      ctx.fillStyle = '#2a2f39'; ctx.fillRect(xa, top + wh * 0.12, xb - xa, gy - top - wh * 0.12);
      const fo = scroll * 0.6;
      ctx.fillStyle = 'rgba(255,240,200,.16)';
      for (let x = xa - ((fo % (120 * S)) + 120 * S) % (120 * S); x < xb; x += 120 * S) if (x > xa) ctx.fillRect(x, top + wh * 0.3, 40 * S, 3 * S);
      ctx.fillStyle = '#0e1014';
      for (let x = xa; x < xb; x += 74 * S) ctx.fillRect(x, top - 4, 22 * S * (1 + vel * 0.4), wh + 8);
    }

    // wall joints
    const jw = 132 * S, jo = scroll;
    ctx.fillStyle = 'rgba(255,255,255,.035)';
    for (let k = Math.floor((jo - W / 2) / jw) - 1; ; k++) {
      const x = this._sx(k * jw, scroll, 1);
      if (x > W + 10) break;
      if (this._inZone(k * jw)) continue;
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
      if (this.underground) {                                  // faint reflection of the lit carriage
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
