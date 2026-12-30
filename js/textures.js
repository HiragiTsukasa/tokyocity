// Procedural surface textures, painted once at start-up (no image files), in js/helperworker.js or, where a worker has no canvas,
// in small steps on the main thread (js/meshers.js: paint). Every set is a generator that hands back every few milliseconds.
//   ground set : 9 tileable 512² layers  (asphalt, concrete, interlocking pavers, stone paving, soil, grass,
//                rail track bed, kerb / steps / tactile blocks / planks strip, road paint)
//   facade set : 12 Tokyo building types × (upper floor, ground floor) + plain wall + flat roof + tiled roof, 256² each
// Both are returned as raw RGBA layer stacks (for a 2D array texture). No three.js dependency.
// Facade alpha:  0 = wall that takes the building's colour,  0.5 = fixed-colour detail (frames, doors, railings),  1 = glass.

import { GROUND, TRACK_ACROSS, STYLE, FACADE } from './surfaces.js?v=11';
import { wallLayers } from './walltextures.js?v=11';

const GN = 512, FN = 256;

function rng(seed) {
  return function () {
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function canvas(w, h) { if (typeof document === 'undefined') return new OffscreenCanvas(w, h); const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
// (its loop over the pixels: a function of its own, a loop of this length runs much slower inside a generator)
const X0 = new Int32Array(GN), X1 = new Int32Array(GN), TX = new Float64Array(GN);
function fbmRows(out, lat, N, g, amp, from, to) {
  const step = N / g;
  for (let x = 0; x < N; x++) { const fx = x / step, x0 = fx | 0, t = fx - x0; X0[x] = x0; X1[x] = (x0 + 1) % g; TX[x] = t * t * (3 - 2 * t); }
  for (let y = from; y < to; y++) {
    const fy = y / step, y0 = fy | 0, r0 = y0 * g, r1 = (y0 + 1) % g * g, o = y * N; let ty = fy - y0; ty = ty * ty * (3 - 2 * ty);
    for (let x = 0; x < N; x++) {
      const x0 = X0[x], x1 = X1[x], tx = TX[x], a = lat[r0 + x0], b = lat[r0 + x1], c = lat[r1 + x0], d = lat[r1 + x1];
      out[o + x] += amp * (a + (b - a) * tx + (c + (d - c) * tx - a - (b - a) * tx) * ty);
    }
  }
}
// tileable fractal value noise, 0..1
function* fbmMap(N, base, oct, seed) {
  const out = new Float32Array(N * N), r = rng(seed);
  let amp = 1, tot = 0;
  for (let o = 0; o < oct; o++) {
    const g = base << o;
    if (g > N) break;
    const lat = new Float32Array(g * g);
    for (let i = 0; i < lat.length; i++) lat[i] = r();
    for (let y = 0; y < N; y += 32) { if ((y & 63) === 0) yield; fbmRows(out, lat, N, g, amp, y, Math.min(N, y + 32)); }
    tot += amp; amp *= 0.55;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}
function whiteMap(N, seed) { const o = new Float32Array(N * N), r = rng(seed); for (let i = 0; i < o.length; i++) o[i] = r(); return o; }
const LIN = new Float32Array(256);
for (let i = 0; i < 256; i++) { const v = i / 255; LIN[i] = v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
// draw fn at the 9 wrap offsets so shapes crossing an edge tile seamlessly
function wrap9(ctx, N, fn) {
  for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) { ctx.save(); ctx.translate(ox * N, oy * N); fn(); ctx.restore(); }
}

// ---------------------------------------------------------------------------------------------
// Ground
// ---------------------------------------------------------------------------------------------
export function* groundSteps() {
  const N = GN, L = GROUND.COUNT, data = new Uint8Array(N * N * 4 * L);
  const cv = canvas(N, N), ctx = cv.getContext('2d', { willReadFrequently: true });
  const W = whiteMap(N, 11), W2 = whiteMap(N, 12), B = yield* fbmMap(N, 32, 4, 23), A = yield* fbmMap(N, 4, 4, 37), MAC = yield* fbmMap(N, 6, 4, 51);
  const avg = [], bandAvg = [];
  const M = N - 1;
  // copies the canvas into a layer, multiplying each pixel by 1 + aW·white + aB·fine + aA·coarse (+ extra(i, x, y))
  const commit = function* (layer, aW, aB, aA, sh, extra, alpha) {
    const img = ctx.getImageData(0, 0, N, N).data, o = layer * N * N * 4;
    SUM[0] = SUM[1] = SUM[2] = 0;
    const bands = layer === GROUND.STRIP ? [[0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]] : null;
    for (let y = 0; y < N; y++) { if ((y & 31) === 0) yield; row(y, img, o, bands ? bands[y >> 7] : null, aW, aB, aA, sh, extra, alpha); }
    avg[layer] = [SUM[0] / (N * N), SUM[1] / (N * N), SUM[2] / (N * N)];
    if (bands) for (let q = 0; q < 4; q++) bandAvg[q] = bands[q].map((v) => v / (N * 128));
  };
  const SUM = new Float64Array(3);
  const row = (y, img, o, bd, aW, aB, aA, sh, extra, alpha) => {
      let sr = SUM[0], sg = SUM[1], sb = SUM[2];
      const jy = ((y + sh) & M) * N;
      for (let x = 0; x < N; x++) {
        const i = y * N + x, j = jy + ((x + sh * 3) & M), k = i * 4;
        let m = 1 + aW * (W[j] - 0.5) + aB * (B[j] - 0.5) + aA * (A[j] - 0.5);
        if (extra) m *= extra(j, x, y);
        const r = Math.max(0, Math.min(255, img[k] * m)), g = Math.max(0, Math.min(255, img[k + 1] * m)), b = Math.max(0, Math.min(255, img[k + 2] * m));
        data[o + k] = r; data[o + k + 1] = g; data[o + k + 2] = b; data[o + k + 3] = alpha ? alpha(i) : 255;
        const lr = LIN[r | 0], lg = LIN[g | 0], lb = LIN[b | 0];
        sr += lr; sg += lg; sb += lb;
        if (bd !== null) { bd[0] += lr; bd[1] += lg; bd[2] += lb; }
      }
      SUM[0] = sr; SUM[1] = sg; SUM[2] = sb;
  };
  const R = rng(777);
  const blob = (x, y, rad, color) => {
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, color); g.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
    ctx.fillStyle = g; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  };
  const crack = (x, y, len, color, lw) => {
    let a = R() * 6.283;
    ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.beginPath(); ctx.moveTo(x, y);
    for (let s = 0; s < len; s += 6) { a += (R() - 0.5) * 1.1; x += Math.cos(a) * 6; y += Math.sin(a) * 6; ctx.lineTo(x, y); }
    ctx.stroke();
  };

  // ---- asphalt: fine aggregate, old repair cuts, hairline cracks, oil stains  (alpha = large-scale variation map)
  ctx.fillStyle = '#696b6e'; ctx.fillRect(0, 0, N, N);
  wrap9(ctx, N, () => {
    ctx.fillStyle = 'rgba(40,41,44,0.16)'; ctx.fillRect(70, 300, 38, 250);          // utility trench reinstatement
    ctx.fillStyle = 'rgba(40,41,44,0.11)'; ctx.fillRect(250, 96, 150, 44);
    ctx.fillStyle = 'rgba(150,150,150,0.07)'; ctx.fillRect(330, 330, 120, 90);
    ctx.strokeStyle = 'rgba(30,30,32,0.20)'; ctx.lineWidth = 1; ctx.strokeRect(70.5, 300.5, 38, 250); ctx.strokeRect(250.5, 96.5, 150, 44);
    for (let i = 0; i < 5; i++) blob(R() * N, R() * N, 14 + R() * 26, 'rgba(34,34,38,0.16)');
  });
  for (let i = 0; i < 4; i++) { const x = R() * N, y = R() * N; wrap9(ctx, N, () => { const s = R; crack(x, y, 60 + s() * 90, 'rgba(28,28,30,0.34)', 1); }); }
  yield* commit(GROUND.ASPHALT, 0.26, 0.12, 0.07, 0, (j) => (W2[j] > 0.985 ? 1.3 : W2[j] < 0.03 ? 0.78 : 1), (i) => Math.round(MAC[i] * 255));

  // ---- concrete / open paved ground: fine grain, stains, pits
  ctx.fillStyle = '#b6b2a9'; ctx.fillRect(0, 0, N, N);
  for (let i = 0; i < 9; i++) { const x = R() * N, y = R() * N, r = 20 + R() * 50, c = R() < 0.5 ? 'rgba(90,86,78,0.10)' : 'rgba(235,232,224,0.10)'; wrap9(ctx, N, () => blob(x, y, r, c)); }
  for (let i = 0; i < 2; i++) { const x = R() * N, y = R() * N; wrap9(ctx, N, () => crack(x, y, 80, 'rgba(70,68,62,0.22)', 1)); }
  yield* commit(GROUND.CONCRETE, 0.10, 0.10, 0.07, 40, (j) => (W2[j] < 0.012 ? 0.8 : 1));

  // ---- interlocking concrete block paving (20 × 10 cm, stretcher bond)
  {
    const tones = ['#c3bfb6', '#b9b5ac', '#cac6bd', '#b2ada4', '#c4bbaf', '#bdb9b1', '#cdc8bc'];
    ctx.fillStyle = '#8b8881'; ctx.fillRect(0, 0, N, N);
    for (let y = 0, row = 0; y < N; y += 16, row++) {
      const off = (row & 1) ? 16 : 0;
      for (let x = -off; x < N; x += 32) {
        ctx.fillStyle = tones[(R() * tones.length) | 0];
        ctx.fillRect(x + 1, y + 1, 31, 15); if (x < 0) ctx.fillRect(x + N + 1, y + 1, 31, 15);
        ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.fillRect(x + 1, y + 1, 31, 1); if (x < 0) ctx.fillRect(x + N + 1, y + 1, 31, 1);
      }
    }
    for (let i = 0; i < 6; i++) { const x = R() * N, y = R() * N, r = 30 + R() * 50; wrap9(ctx, N, () => blob(x, y, r, 'rgba(70,66,60,0.09)')); }
    yield* commit(GROUND.PAVER, 0.11, 0.09, 0.05, 90);
  }

  // ---- stone / granite slab paving (50 × 25 cm)
  {
    const tones = ['#cac6bd', '#c0bbb1', '#d2cec6', '#b9b4ab', '#c8c0b3', '#c4c1ba', '#bdb9b2'];
    ctx.fillStyle = '#96928a'; ctx.fillRect(0, 0, N, N);
    for (let y = 0, row = 0; y < N; y += 32, row++) {
      const off = (row & 1) ? 32 : 0;
      for (let x = -off; x < N; x += 64) {
        ctx.fillStyle = tones[(R() * tones.length) | 0];
        ctx.fillRect(x + 1, y + 1, 63, 31); if (x < 0) ctx.fillRect(x + N + 1, y + 1, 63, 31);
      }
    }
    yield* commit(GROUND.STONE, 0.14, 0.08, 0.05, 150, (j) => (W2[j] < 0.03 ? 0.86 : 1));
  }

  // ---- compacted soil / fine gravel
  ctx.fillStyle = '#c6b598'; ctx.fillRect(0, 0, N, N);
  for (let i = 0; i < 900; i++) {
    const x = R() * N, y = R() * N, r = 0.8 + R() * 1.8, v = R();
    ctx.fillStyle = v < 0.5 ? 'rgba(226,216,196,0.55)' : v < 0.8 ? 'rgba(120,104,82,0.5)' : 'rgba(150,146,138,0.6)';
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.3); ctx.fill();
  }
  yield* commit(GROUND.SOIL, 0.16, 0.16, 0.13, 210);

  // ---- grass
  ctx.fillStyle = '#92bd6b'; ctx.fillRect(0, 0, N, N);
  for (let i = 0; i < 7; i++) { const x = R() * N, y = R() * N, r = 30 + R() * 60, c = R() < 0.5 ? 'rgba(170,170,90,0.16)' : 'rgba(50,100,40,0.16)'; wrap9(ctx, N, () => blob(x, y, r, c)); }
  ctx.lineWidth = 1;
  for (let i = 0; i < 5200; i++) {
    const x = R() * N, y = R() * N, a = -1.57 + (R() - 0.5) * 1.6, l = 2 + R() * 4, v = R();
    ctx.strokeStyle = v < 0.4 ? 'rgba(150,196,96,0.5)' : v < 0.8 ? 'rgba(70,118,52,0.5)' : 'rgba(186,190,110,0.4)';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); ctx.stroke();
  }
  yield* commit(GROUND.GRASS, 0.30, 0.24, 0.20, 270);

  // ---- rail track bed: ballast, concrete sleepers every 60 cm, fastenings, rust under the rails (x along, y across 3.2 m)
  {
    ctx.fillStyle = '#7b7268'; ctx.fillRect(0, 0, N, N);
    for (let i = 0; i < 5200; i++) {
      const x = R() * N, y = R() * N, r = 1.2 + R() * 2.2, v = R();
      ctx.fillStyle = v < 0.4 ? 'rgba(160,150,138,0.75)' : v < 0.75 ? 'rgba(84,76,68,0.75)' : 'rgba(126,112,98,0.8)';
      wrap9(ctx, N, () => { ctx.beginPath(); ctx.arc(x, y, r, 0, 6.3); ctx.fill(); });
    }
    const railY = [N / 2 - 0.72 / TRACK_ACROSS * N, N / 2 + 0.72 / TRACK_ACROSS * N];
    for (const ry of railY) { ctx.fillStyle = 'rgba(112,70,42,0.30)'; ctx.fillRect(0, ry - 14, N, 28); }
    const sl = 2.0 / TRACK_ACROSS * N, y0 = (N - sl) / 2;
    for (let k = 0; k < 4; k++) {
      const x = 64 + k * 128 - 26;
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x - 2, y0 - 2, 56, sl + 4);
      ctx.fillStyle = '#aaa69d'; ctx.fillRect(x, y0, 52, sl);
      ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(x, y0, 3, sl);
      ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(x + 48, y0, 4, sl);
      for (const ry of railY) {
        ctx.fillStyle = 'rgba(120,74,44,0.5)'; ctx.fillRect(x, ry - 20, 52, 40);
        ctx.fillStyle = '#4b4743'; ctx.fillRect(x + 8, ry - 15, 36, 30);
      }
    }
    yield* commit(GROUND.TRACK, 0.16, 0.10, 0.06, 330);
  }

  // ---- strip layer: 4 bands of 128 px laid along a way (x): granite kerb · stone steps · yellow tactile blocks · planks
  {
    // kerb: 60 cm granite blocks
    ctx.fillStyle = '#c6c4be'; ctx.fillRect(0, 0, N, 128);
    for (let k = 0; k < 4; k++) {
      ctx.fillStyle = ['rgba(255,255,255,0.07)', 'rgba(0,0,0,0.05)', 'rgba(255,255,255,0.02)', 'rgba(0,0,0,0.08)'][k]; ctx.fillRect(k * 128, 0, 128, 128);
      ctx.fillStyle = '#8f8d87'; ctx.fillRect(k * 128 - 1, 0, 3, 128);
    }
    ctx.fillStyle = '#8f8d87'; ctx.fillRect(N - 1, 0, 1, 128);
    // steps: 40 cm treads with a dark riser shadow and a light nosing
    const tw = N / 6;
    for (let k = 0; k < 6; k++) {
      const g = ctx.createLinearGradient(k * tw, 0, (k + 1) * tw, 0); g.addColorStop(0, '#b9b4aa'); g.addColorStop(1, '#a8a399');
      ctx.fillStyle = g; ctx.fillRect(k * tw, 128, tw + 1, 128);
      ctx.fillStyle = '#5f5b55'; ctx.fillRect(k * tw, 128, 7, 128);
      ctx.fillStyle = '#d9d5cc'; ctx.fillRect(k * tw + 7, 128, 5, 128);
      ctx.fillStyle = 'rgba(60,58,54,0.35)'; ctx.fillRect(k * tw + 16, 128, 2, 128); ctx.fillRect(k * tw + 21, 128, 2, 128);
    }
    // tactile paving: 30 cm blocks, 4 raised bars in the walking direction
    ctx.fillStyle = '#ddb228'; ctx.fillRect(0, 256, N, 128);
    for (let k = 0; k < 4; k++) {
      for (let b = 0; b < 4; b++) {
        const x = k * 128 + 9, y = 256 + 10 + b * 30;
        ctx.fillStyle = '#a17d18'; ctx.fillRect(x, y + 3, 110, 17);
        ctx.fillStyle = '#edc63c'; ctx.fillRect(x, y, 110, 16);
        ctx.fillStyle = '#f7da6a'; ctx.fillRect(x + 2, y + 1, 106, 4);
      }
      ctx.fillStyle = '#9a7a1a'; ctx.fillRect(k * 128 - 1, 256, 2, 128);
    }
    ctx.fillStyle = '#9a7a1a'; ctx.fillRect(N - 1, 256, 1, 128);
    // planks across the walking direction
    const pt = ['#9c8669', '#8f7a5f', '#a89274', '#86735a', '#978165'];
    for (let k = 0; k < 16; k++) {
      ctx.fillStyle = pt[(R() * pt.length) | 0]; ctx.fillRect(k * 32, 384, 32, 128);
      ctx.fillStyle = '#4c4034'; ctx.fillRect(k * 32, 384, 2, 128);
      ctx.fillStyle = 'rgba(60,48,36,0.22)';
      for (let q = 0; q < 3; q++) ctx.fillRect(k * 32 + 6 + R() * 22, 384, 1, 128);
    }
    yield* commit(GROUND.STRIP, 0.09, 0.07, 0.04, 400);
  }

  // ---- road paint (thermoplastic line): slightly worn white, tinted by the vertex colour
  ctx.fillStyle = '#f1f1ec'; ctx.fillRect(0, 0, N, N);
  for (let i = 0; i < 3; i++) { const x = R() * N, y = R() * N; wrap9(ctx, N, () => crack(x, y, 90, 'rgba(70,70,72,0.4)', 1)); }
  yield* commit(GROUND.PAINT, 0.06, 0.05, 0.05, 460, (j) => { const w = B[j] * 0.6 + A[j] * 0.4; return w > 0.68 ? Math.max(0.72, 1 - (w - 0.68) * 2.2) : 1; });

  // ---- river wall: cast concrete in lifts of 1.5 m and bays of 3 m, tie holes, weep pipes with their stains, rain
  //      streaks (6 × 6 m, the canvas' top is the wall's top)
  {
    const m = N / 6;
    ctx.fillStyle = '#aeaba2'; ctx.fillRect(0, 0, N, N);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 2; c++) { const v = R(); ctx.fillStyle = v < 0.5 ? 'rgba(70,68,60,' + (0.02 + v * 0.10).toFixed(3) + ')' : 'rgba(240,238,230,' + ((v - 0.5) * 0.16).toFixed(3) + ')'; ctx.fillRect(c * 3 * m, r * 1.5 * m, 3 * m, 1.5 * m); }
    for (let i = 0; i < 46; i++) {               // rain streaks below the lift joints and the wall's top
      const x = R() * N, y = Math.floor(R() * 4) * 1.5 * m, l = (0.5 + R() * 2.2) * m, w = 3 + R() * 16, a = 0.05 + R() * 0.12, dark = R() < 0.8;
      wrap9(ctx, N, () => { const g = ctx.createLinearGradient(0, y, 0, y + l), k = dark ? '62,62,52' : '226,224,214'; g.addColorStop(0, 'rgba(' + k + ',' + a.toFixed(3) + ')'); g.addColorStop(1, 'rgba(' + k + ',0)'); ctx.fillStyle = g; ctx.fillRect(x, y, w, l); });
    }
    for (let r = 0; r < 4; r++) { ctx.fillStyle = 'rgba(58,57,52,0.55)'; ctx.fillRect(0, r * 1.5 * m, N, 2); ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(0, r * 1.5 * m + 2, N, 1); }
    for (let c = 0; c < 2; c++) { ctx.fillStyle = 'rgba(48,47,43,0.75)'; ctx.fillRect(c * 3 * m, 0, 3, N); }
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { ctx.fillStyle = 'rgba(70,69,64,0.45)'; ctx.beginPath(); ctx.arc((c + 0.5) * 0.75 * m, (r + 0.5) * 0.75 * m, 1.8, 0, 6.3); ctx.fill(); }
    for (let c = 0; c < 2; c++) for (let r = 0; r < 2; r++) {
      const x = (c * 3 + 1.5 + (r ? 0.75 : 0)) * m % N, y = (r * 3 + 1.9) * m, l = 1.1 * m;
      wrap9(ctx, N, () => {
        const g = ctx.createLinearGradient(0, y, 0, y + l); g.addColorStop(0, 'rgba(64,58,44,0.55)'); g.addColorStop(1, 'rgba(64,58,44,0)');
        ctx.fillStyle = g; ctx.fillRect(x - 5, y, 10, l);
        ctx.fillStyle = '#2f2e2a'; ctx.beginPath(); ctx.arc(x, y, 5, 0, 6.3); ctx.fill();
        ctx.strokeStyle = 'rgba(210,208,200,0.7)'; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.arc(x, y, 5.6, 0, 6.3); ctx.stroke();
      });
    }
    yield* commit(GROUND.REVET, 0.10, 0.12, 0.10, 520);
  }

  // ---- castle wall (石垣): courses of large dressed blocks, 45 … 85 cm high and 60 … 150 cm wide, joints without mortar,
  //      small filler stones, weathering and lichen (6 × 6 m, top of the canvas = top)
  {
    const m = N / 6, tones = ['#a39d90', '#948e82', '#b0a99b', '#878277', '#9c9486', '#a8a194', '#8f8a80', '#b6b0a4'];
    ctx.fillStyle = '#35322c'; ctx.fillRect(0, 0, N, N);
    const rows = [0.72, 0.6, 0.84, 0.55, 0.78, 0.66, 0.85, 0.5, 0.5]; let sum = 0; for (const h of rows) sum += h;
    let y = 0;
    for (let r = 0; r < rows.length; r++) {
      const h = rows[r] / sum * N, ws = []; let w = 0;
      while (w < 5.3) { const v = Math.min(6 - w, 0.6 + R() * 0.9); ws.push(v); w += v; }
      ws.push(6 - w > 0.35 ? 6 - w : 0); if (!ws[ws.length - 1]) { ws.pop(); ws[ws.length - 1] += 6 - w; }
      let x = R() * N;
      for (const v of ws) {
        const W0 = v * m, t = tones[(R() * tones.length) | 0], q = [];
        const j = () => (R() - 0.5) * 5;
        // an uneven quadrilateral with cut corners
        q.push([x + 2 + R() * 6, y + 2 + R() * 3], [x + W0 - 2 - R() * 6, y + 2 + R() * 3], [x + W0 - 1.5, y + 5 + R() * 7], [x + W0 - 1.5 + j() * 0.3, y + h - 5 - R() * 7], [x + W0 - 3 - R() * 8, y + h - 1.5], [x + 3 + R() * 8, y + h - 1.5], [x + 1.5, y + h - 5 - R() * 7], [x + 1.5, y + 5 + R() * 6]);
        const lines = 2 + ((R() * 3) | 0), seeds = []; for (let k = 0; k < lines * 3; k++) seeds.push(R());
        wrap9(ctx, N, () => {
          ctx.beginPath(); ctx.moveTo(q[0][0], q[0][1]); for (let k = 1; k < q.length; k++) ctx.lineTo(q[k][0], q[k][1]); ctx.closePath();
          ctx.fillStyle = t; ctx.fill();
          ctx.save(); ctx.clip();
          const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, 'rgba(255,250,236,0.26)'); g.addColorStop(0.3, 'rgba(255,250,236,0.05)'); g.addColorStop(1, 'rgba(20,18,12,0.30)');
          ctx.fillStyle = g; ctx.fillRect(x, y, W0, h);
          for (let k = 0; k < lines; k++) { ctx.strokeStyle = 'rgba(50,46,38,0.22)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x + W0 * seeds[k * 3], y); ctx.lineTo(x + W0 * seeds[k * 3 + 1], y + h * (0.4 + 0.6 * seeds[k * 3 + 2])); ctx.stroke(); }
          ctx.restore();
        });
        x += W0;
      }
      y += h;
    }
    for (let i = 0; i < 26; i++) { const x = R() * N, yy = R() * N, r = 8 + R() * 26, c = R() < 0.55 ? 'rgba(84,92,58,0.20)' : 'rgba(214,210,196,0.16)'; wrap9(ctx, N, () => blob(x, yy, r, c)); }
    yield* commit(GROUND.MASONRY, 0.20, 0.20, 0.10, 580);
  }

  // ---- brick of the old viaducts, English bond (3.2 × 3.2 m: 48 courses of 6.7 cm, stretchers 22.9 cm and headers 11.4 cm in
  //      turn), hard-burnt and sooty, lime bloom below some joints
  {
    const rows = 48, h = N / rows, tones = ['#8e4a38', '#813f31', '#96513d', '#874535', '#7a3b2e', '#8b4836', '#9b5a45', '#6b352b', '#a06249', '#5a2e27'];
    ctx.fillStyle = '#a39b8e'; ctx.fillRect(0, 0, N, N);
    for (let r = 0; r < rows; r++) {
      const head = r & 1, n = head ? 28 : 14, w = N / n, off = head ? w / 2 : 0;
      for (let k = -1; k < n; k++) {
        const v = R(), x = k * w + off, y = r * h;
        ctx.fillStyle = tones[Math.min(tones.length - 1, (v * v * 1.15 * tones.length) | 0)]; ctx.fillRect(x + 0.7, y + 0.7, w - 1.4, h - 1.4);
        ctx.fillStyle = 'rgba(255,236,214,0.10)'; ctx.fillRect(x + 0.7, y + h - 2.2, w - 1.4, 1.5);
        ctx.fillStyle = 'rgba(20,10,8,0.16)'; ctx.fillRect(x + 0.7, y + 0.7, w - 1.4, 1.5);
      }
    }
    for (let i = 0; i < 16; i++) { const x = R() * N, y = R() * N, r = 26 + R() * 64; wrap9(ctx, N, () => blob(x, y, r, 'rgba(26,22,20,0.17)')); }
    for (let i = 0; i < 7; i++) {
      const x = R() * N, y = Math.floor(R() * rows) * h, l = 20 + R() * 70, w = 8 + R() * 30;
      wrap9(ctx, N, () => { const g = ctx.createLinearGradient(0, y, 0, y - l); g.addColorStop(0, 'rgba(226,220,208,0.20)'); g.addColorStop(1, 'rgba(226,220,208,0)'); ctx.fillStyle = g; ctx.fillRect(x, y - l, w, l); });
    }
    yield* commit(GROUND.BRICK, 0.10, 0.12, 0.10, 640);
  }

  // ---- painted steel of girders and steel piers, near white (the paint is the tint): 4 m along the girder. Upper half: a riveted
  //      plate girder from its top flange down to its bottom flange (angles with rivets every 10 cm, upright stiffeners every
  //      metre, a web splice). Lower half: a welded girder or box (stiffeners every 2 m, one bolted splice). Dust from above, rust
  {
    const m = N / 4, H = N / 2;
    ctx.fillStyle = '#dcdedb'; ctx.fillRect(0, 0, N, N);
    const rivet = (x, y, r) => { ctx.fillStyle = 'rgba(40,42,44,0.34)'; ctx.beginPath(); ctx.arc(x + 0.7, y + 0.8, r, 0, 6.3); ctx.fill(); ctx.fillStyle = 'rgba(250,250,248,0.75)'; ctx.beginPath(); ctx.arc(x - 0.3, y - 0.3, r * 0.75, 0, 6.3); ctx.fill(); };
    for (let i = 0; i < 40; i++) {                          // dust and water marks running down from the flange above
      const half = i & 1, x = R() * N, l = 30 + R() * 150, w = 4 + R() * 22, a = 0.04 + R() * 0.09, y = half * H + 10;
      wrap9(ctx, N, () => { const g = ctx.createLinearGradient(0, y, 0, y + l); g.addColorStop(0, 'rgba(60,58,50,' + a.toFixed(3) + ')'); g.addColorStop(1, 'rgba(60,58,50,0)'); ctx.fillStyle = g; ctx.fillRect(x, y, w, Math.min(l, H - 20)); });
    }
    for (const [y0, y1] of [[0, 15], [H - 15, H]]) {        // flange angles of the riveted girder
      ctx.fillStyle = 'rgba(255,255,255,0.20)'; ctx.fillRect(0, y0, N, y1 - y0);
      ctx.fillStyle = 'rgba(30,32,34,0.40)'; ctx.fillRect(0, y0 ? y0 - 2 : y1, N, 2);
      for (let x = 6.4; x < N; x += 12.8) rivet(x, (y0 + y1) / 2, 2.3);
    }
    for (let k = 0; k < 4; k++) {
      const x = k * m + m / 2;                              // stiffener angle: a lit leg and its shadow
      ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(x - 6, 15, 9, H - 30); ctx.fillStyle = 'rgba(30,32,34,0.38)'; ctx.fillRect(x + 3, 15, 3, H - 30);
      for (let y = 26; y < H - 20; y += 12.8) rivet(x - 1.5, y, 2);
    }
    wrap9(ctx, N, () => { ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(-22, 15, 44, H - 30); ctx.strokeStyle = 'rgba(30,32,34,0.30)'; ctx.lineWidth = 1; ctx.strokeRect(-21.5, 15.5, 43, H - 31); for (const o of [-13, 13]) for (let y = 26; y < H - 20; y += 12.8) rivet(o, y, 2); });
    // welded half
    ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fillRect(0, H, N, 5); ctx.fillStyle = 'rgba(30,32,34,0.34)'; ctx.fillRect(0, H + 5, N, 2);
    ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fillRect(0, N - 5, N, 5); ctx.fillStyle = 'rgba(30,32,34,0.30)'; ctx.fillRect(0, N - 7, N, 2);
    ctx.fillStyle = 'rgba(30,32,34,0.16)'; ctx.fillRect(0, H + 62, N, 1.5); ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fillRect(0, H + 60, N, 2);
    for (let k = 0; k < 2; k++) { const x = k * 2 * m + m; ctx.fillStyle = 'rgba(255,255,255,0.20)'; ctx.fillRect(x - 2, H + 7, 3, H - 14); ctx.fillStyle = 'rgba(30,32,34,0.30)'; ctx.fillRect(x + 1, H + 7, 2, H - 14); }
    wrap9(ctx, N, () => { ctx.fillStyle = 'rgba(255,255,255,0.13)'; ctx.fillRect(-30, H + 9, 60, H - 18); ctx.strokeStyle = 'rgba(30,32,34,0.32)'; ctx.lineWidth = 1; ctx.strokeRect(-29.5, H + 9.5, 59, H - 19); for (const o of [-21, -8, 8, 21]) for (let y = H + 18; y < N - 12; y += 11) rivet(o, y, 1.6); });
    for (let i = 0; i < 12; i++) {                          // rust: at the bottom flanges, under some rivets and stiffeners
      const half = i & 1, x = R() * N, y = half * H + H - 8 - R() * (i < 6 ? 14 : 150), r = 5 + R() * 13;
      wrap9(ctx, N, () => blob(x, y, r, 'rgba(126,72,38,0.26)'));
    }
    yield* commit(GROUND.STEEL, 0.05, 0.07, 0.05, 700);
  }

  // ---- concrete cast against formwork (4 × 4 m; on a wall the picture's bottom is up): panels of 1 × 2 m with their joints and
  //      tie holes, every panel of a tone a little its own, rain marks below the joints, lime runs, patched places. The joints are fine
  //      lines: with strong ones a pier reads as laid of blocks
  {
    const m = N / 4;
    ctx.fillStyle = '#c9c7c0'; ctx.fillRect(0, 0, N, N);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 2; c++) { const v = R(), x = ((c * 2 + (r & 1)) * m) % N; wrap9(ctx, N, () => { ctx.fillStyle = v < 0.5 ? 'rgba(74,72,64,' + (0.015 + v * 0.075).toFixed(3) + ')' : 'rgba(246,244,236,' + ((v - 0.5) * 0.10).toFixed(3) + ')'; ctx.fillRect(x, r * m, 2 * m, m); }); }
    for (let i = 0; i < 44; i++) {
      const x = R() * N, y = Math.floor(R() * 4) * m, l = (0.3 + R() * 1.6) * m, w = 3 + R() * 18, a = 0.05 + R() * 0.11, k = R() < 0.82 ? '58,58,50' : '232,230,220';
      wrap9(ctx, N, () => { const g = ctx.createLinearGradient(0, y, 0, y - l); g.addColorStop(0, 'rgba(' + k + ',' + a.toFixed(3) + ')'); g.addColorStop(1, 'rgba(' + k + ',0)'); ctx.fillStyle = g; ctx.fillRect(x, y - l, w, l); });
    }
    for (let r = 0; r < 4; r++) { ctx.fillStyle = 'rgba(54,53,48,0.20)'; ctx.fillRect(0, r * m, N, 1.2); ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fillRect(0, r * m + 1.2, N, 1); }
    for (let r = 0; r < 4; r++) for (let c = 0; c < 2; c++) { ctx.fillStyle = 'rgba(50,49,45,0.18)'; ctx.fillRect(((c * 2 + (r & 1)) * m) % N, r * m, 1.2, m); }
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { const x = (c + 0.5) * m / 2, y = (r + 0.5) * m / 2; ctx.fillStyle = 'rgba(64,63,58,0.34)'; ctx.beginPath(); ctx.arc(x, y, 1.9, 0, 6.3); ctx.fill(); ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.beginPath(); ctx.arc(x - 0.6, y + 0.9, 1.1, 0, 6.3); ctx.fill(); }
    for (let i = 0; i < 3; i++) { const x = R() * N, y = R() * N, w = 40 + R() * 60, h = 30 + R() * 50; wrap9(ctx, N, () => { ctx.fillStyle = 'rgba(236,234,226,0.20)'; ctx.fillRect(x, y, w, h); ctx.strokeStyle = 'rgba(60,58,52,0.22)'; ctx.lineWidth = 1; ctx.strokeRect(x + 0.5, y + 0.5, w, h); }); }
    for (let i = 0; i < 3; i++) { const x = R() * N, y = R() * N; wrap9(ctx, N, () => crack(x, y, 50 + R() * 70, 'rgba(40,40,36,0.22)', 1)); }
    yield* commit(GROUND.FORM, 0.07, 0.10, 0.09, 760);
  }
  yield* wallLayers({ ctx, N, R, wrap9, blob, commit });

  cv.width = cv.height = 1;
  return { size: N, layers: L, data, avg, bandAvg };
}

/**
 * Slopes of a rippled water surface that repeats without a seam: n × n texels, x slope in red, z slope in green (128 = level).
 * Fifty small waves of random length and direction, so no pattern shows.
 */
export function buildRipples(n = 128) {
  const sx = new Float32Array(n * n), sz = new Float32Array(n * n), T = new Float32Array(n);
  let seed = 20461;
  const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  for (let w = 0; w < 50; w++) {
    const k = 3 + 27 * rnd(), a = rnd() * 2 * Math.PI, kx = Math.round(k * Math.cos(a)), kz = Math.round(k * Math.sin(a)), l = Math.sqrt(kx * kx + kz * kz);
    if (l < 1.5) continue;
    const ph = rnd() * 2 * Math.PI, g = 1 / Math.pow(l, 0.3), gx = g * kx / l, gz = g * kz / l;
    for (let i = 0; i < n; i++) T[i] = Math.cos(2 * Math.PI * i / n + ph);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const v = T[(((kx * i + kz * j) % n) + n) % n], q = j * n + i; sx[q] += v * gx; sz[q] += v * gz; }
  }
  let e = 0;
  for (let q = 0; q < n * n; q++) e += sx[q] * sx[q] + sz[q] * sz[q];
  const f = 45 / Math.sqrt(e / (2 * n * n)), data = new Uint8Array(n * n * 4), byte = (v) => Math.max(0, Math.min(255, Math.round(128 + v * f)));
  for (let q = 0; q < n * n; q++) { data[q * 4] = byte(sx[q]); data[q * 4 + 1] = byte(sz[q]); data[q * 4 + 2] = 255; data[q * 4 + 3] = 255; }
  return { data, size: n };
}

// ---------------------------------------------------------------------------------------------
// Facades
// ---------------------------------------------------------------------------------------------
export function* facadeSteps() {
  const N = FN, L = FACADE.COUNT, data = new Uint8Array(N * N * 4 * L);
  const cv = canvas(N, N), mk = canvas(N, N);
  const c = cv.getContext('2d', { willReadFrequently: true }), m = mk.getContext('2d', { willReadFrequently: true });
  const W = whiteMap(N, 5), B = yield* fbmMap(N, 8, 4, 6), rnd = rng(4242);
  const px = (v) => Math.round(v * N);
  const box = (ctx, x, y, w, h) => { const x0 = px(x), y0 = px(y); ctx.fillRect(x0, y0, Math.max(1, px(x + w) - x0), Math.max(1, px(y + h) - y0)); };
  const put = (x, y, w, h, color, mask) => { c.fillStyle = color; box(c, x, y, w, h); m.fillStyle = mask; box(m, x, y, w, h); };
  const R = (x, y, w, h, color) => put(x, y, w, h, color, '#000');                 // wall (takes the building colour)
  const S = (x, y, w, h, color) => put(x, y, w, h, color, '#808080');              // fixed-colour detail
  const G = (x, y, w, h, top = '#586e7d', bot = '#34454f') => {                    // glass
    const g = c.createLinearGradient(0, px(y), 0, px(y + h)); g.addColorStop(0, top); g.addColorStop(1, bot);
    put(x, y, w, h, g, '#fff');
  };
  const SH = (x, y, w, h, a) => { c.fillStyle = 'rgba(0,0,0,' + a + ')'; box(c, x, y, w, h); };
  const HL = (x, y, w, h, a) => { c.fillStyle = 'rgba(255,255,255,' + a + ')'; box(c, x, y, w, h); };
  const SHG = (x, y, w, h, a0, a1) => { const g = c.createLinearGradient(0, px(y), 0, px(y + h)); g.addColorStop(0, 'rgba(0,0,0,' + a0 + ')'); g.addColorStop(1, 'rgba(0,0,0,' + a1 + ')'); c.fillStyle = g; box(c, x, y, w, h); };
  const P1 = 1 / N;
  // window: reveal shadow, frame, glass, mullions at fractions `mull` (or `cols` equal sashes), lintel shadow, sill
  const win = (x, y, w, h, o = {}) => {
    const fr = o.frame || '#cdd0d2', fw = o.fw || 0.014;
    SH(x - P1, y - P1, w + 2 * P1, h + 2 * P1, 0.35);
    S(x, y, w, h, fr);
    G(x + fw, y + fw, w - 2 * fw, h - 2 * fw, o.top, o.bot);
    const mull = o.mull || [];
    if (!o.mull && o.cols) for (let i = 1; i < o.cols; i++) mull.push(x + w * i / o.cols);
    for (const mx of mull) S(mx - fw / 2, y, fw, h, fr);
    if (o.rows) for (let i = 1; i < o.rows; i++) S(x, y + h * i / o.rows - fw / 2, w, fw, fr);
    SHG(x + fw, y + fw, w - 2 * fw, 0.07, 0.34, 0);
    if (o.sill !== false) { R(x - 0.012, y + h, w + 0.024, 0.02, '#fbfaf7'); SH(x - 0.012, y + h + 0.02, w + 0.024, 0.012, 0.2); }
  };
  // small ceramic / brick tiles in stretcher bond, drawn as tone variation + joints over the current wall
  const tilesPat = (tw, th, vary, joint, y0 = 0, y1 = N) => {
    for (let y = y0, row = 0; y < y1; y += th, row++) {
      const off = (row & 1) ? tw / 2 : 0;
      for (let x = -off; x < N; x += tw) {
        const v = (rnd() - 0.5) * vary;
        c.fillStyle = v < 0 ? 'rgba(0,0,0,' + (-v) + ')' : 'rgba(255,255,255,' + v + ')';
        c.fillRect(x, y, tw, th); if (x < 0) c.fillRect(x + N, y, tw, th);
      }
      c.fillStyle = 'rgba(0,0,0,' + joint + ')'; c.fillRect(0, y, N, 1);
      for (let x = -off; x < N; x += tw) c.fillRect((x + N) % N, y, 1, th);
    }
  };
  const slats = (x, y, w, h, step, a) => { for (let yy = y; yy < y + h - 0.002; yy += step) { SH(x, yy, w, P1, a); HL(x, yy + P1, w, P1, a * 0.6); } };
  const acUnit = (x, y, w, h) => {
    SH(x + 0.01, y + 0.012, w, h, 0.25); S(x, y, w, h, '#e3e2dd'); S(x, y, w, P1 * 2, '#f3f2ee');
    c.fillStyle = '#8f9396'; c.beginPath(); c.arc(px(x + w * 0.38), px(y + h * 0.52), px(h * 0.36), 0, 6.3); c.fill();
    c.fillStyle = '#5a5e62'; c.beginPath(); c.arc(px(x + w * 0.38), px(y + h * 0.52), px(h * 0.12), 0, 6.3); c.fill();
    S(x + w * 0.76, y + h * 0.2, w * 0.16, h * 0.6, '#cfcec9');
  };
  const WALL = '#f2f1ed';

  const styles = [
    // 0 detached house, sprayed stucco
    (gr) => {
      R(0, 0, 1, 1, WALL);
      if (!gr) {
        win(0.22, 0.27, 0.46, 0.42, { cols: 2, frame: '#d7d9da' });
        S(0.68, 0.27, 0.11, 0.42, '#dddbd5'); slats(0.685, 0.28, 0.1, 0.4, 0.03, 0.10);      // shutter case
        S(0.89, 0.16, 0.036, 0.036, '#d3d1cb'); SH(0.895, 0.165, 0.026, 0.026, 0.25);          // vent cap
      } else {
        S(0, 0.9, 1, 0.1, '#b1aea8'); SH(0, 0.9, 1, 0.012, 0.18);
        SH(0.085, 0.165, 0.29, 0.74, 0.22); S(0.09, 0.17, 0.28, 0.73, '#d4d1ca'); S(0.105, 0.19, 0.25, 0.71, '#5f4b3d');
        SH(0.115, 0.21, 0.23, 0.3, 0.12); SH(0.115, 0.55, 0.23, 0.32, 0.12);
        G(0.2, 0.25, 0.045, 0.36, '#70848f', '#4b5c66'); S(0.315, 0.5, 0.014, 0.1, '#cbc6b4');
        S(0.4, 0.22, 0.035, 0.05, '#f6efd4'); S(0.4, 0.21, 0.035, 0.012, '#4a4a4a');           // porch light
        win(0.52, 0.3, 0.38, 0.36, { cols: 2, frame: '#d7d9da' });
        acUnit(0.6, 0.745, 0.21, 0.155);
      }
    },
    // 1 detached house, siding boards, balcony
    (gr) => {
      R(0, 0, 1, 1, '#f0efeb'); slats(0, 0, 1, 1, 12 / N, 0.11);
      if (!gr) {
        win(0.2, 0.16, 0.6, 0.5, { cols: 2, frame: '#4b4e52', sill: false });
        SH(0.07, 0.6, 0.86, 0.4, 0.2);
        R(0.07, 0.6, 0.86, 0.385, '#fcfbf8'); S(0.06, 0.585, 0.88, 0.028, '#b7babd');
        for (let x = 0.12; x < 0.9; x += 0.065) SH(x, 0.66, 0.018, 0.27, 0.22);
        SH(0.07, 0.985, 0.86, 0.015, 0.4);
      } else {
        S(0, 0.91, 1, 0.09, '#aeaba5'); SH(0, 0.91, 1, 0.012, 0.18);
        win(0.1, 0.3, 0.42, 0.34, { cols: 2, frame: '#4b4e52' });
        SH(0.615, 0.195, 0.27, 0.72, 0.22); S(0.62, 0.2, 0.26, 0.71, '#c9c6bf'); S(0.635, 0.215, 0.23, 0.695, '#3e3b39');
        G(0.66, 0.26, 0.035, 0.56, '#7a8d97', '#52626b'); S(0.835, 0.52, 0.012, 0.12, '#c9c9c5');
        S(0.55, 0.5, 0.05, 0.085, '#bdbdb8'); SH(0.555, 0.52, 0.04, 0.008, 0.3);                // post box
        S(0.9, 0.24, 0.03, 0.045, '#f6efd4');
      }
    },
    // 2 mansion (condominium): tiled walls, recessed balconies with solid parapets
    (gr) => {
      R(0, 0, 1, 1, '#f1f0ec'); tilesPat(16, 8, 0.07, 0.07);
      if (!gr) {
        R(0, 0.085, 1, 0.53, '#d2d1cc'); SHG(0, 0.085, 1, 0.3, 0.42, 0.06);                    // shaded balcony recess
        win(0.07, 0.15, 0.5, 0.46, { cols: 2, frame: '#7d8186', sill: false, fw: 0.012 });
        win(0.67, 0.2, 0.2, 0.27, { cols: 2, frame: '#7d8186', sill: false, fw: 0.01 });
        acUnit(0.68, 0.5, 0.17, 0.1);
        S(0, 0.085, 0.02, 0.53, '#eeede8'); SH(0.02, 0.085, 0.008, 0.53, 0.2);                 // partition board
        R(0, 0, 1, 0.085, '#f8f7f3'); SH(0, 0.075, 1, 0.012, 0.25);
        R(0, 0.615, 1, 0.385, '#f5f4f0'); tilesPat(16, 8, 0.05, 0.06, 160, 256);
        S(0, 0.6, 1, 0.024, '#c2c5c8'); SH(0, 0.624, 1, 0.012, 0.22);
        SH(0.497, 0.63, 0.006, 0.37, 0.14); SH(0, 0.975, 1, 0.025, 0.32);
        S(0.9, 0.085, 0.014, 0.915, '#d9d8d3');                                                // drain pipe
      } else {
        S(0, 0.92, 1, 0.08, '#8e8a83'); R(0, 0, 1, 0.085, '#f8f7f3'); SH(0, 0.075, 1, 0.012, 0.25);
        SH(0.3, 0.13, 0.4, 0.8, 0.3); S(0.29, 0.12, 0.42, 0.055, '#8b8f93'); SH(0.29, 0.175, 0.42, 0.03, 0.3);
        G(0.31, 0.19, 0.38, 0.73, '#6c818c', '#2f3e47'); S(0.495, 0.19, 0.01, 0.73, '#b9bdc0'); S(0.31, 0.19, 0.012, 0.73, '#b9bdc0'); S(0.678, 0.19, 0.012, 0.73, '#b9bdc0');
        S(0.47, 0.5, 0.008, 0.14, '#dfe1e2'); S(0.522, 0.5, 0.008, 0.14, '#dfe1e2');
        S(0.76, 0.36, 0.17, 0.2, '#b6b9bb'); for (let i = 1; i < 4; i++) { SH(0.76, 0.36 + i * 0.05, 0.17, 0.004, 0.3); SH(0.76 + i * 0.0425, 0.36, 0.004, 0.2, 0.3); }
        win(0.05, 0.3, 0.18, 0.3, { frame: '#7d8186', fw: 0.01 }); for (let x = 0.07; x < 0.22; x += 0.03) S(x, 0.3, 0.006, 0.3, '#a9adb0');
      }
    },
    // 3 office, precast / stone panels with punched windows
    (gr) => {
      R(0, 0, 1, 1, WALL); SH(0, 0, 1, P1, 0.2); SH(0, 0, P1, 1, 0.2); HL(P1, 0, P1, 1, 0.3); SH(0.5, 0, P1, 0.18, 0.12); SH(0.5, 0.78, P1, 0.22, 0.12);
      if (!gr) {
        SH(0.115, 0.175, 0.77, 0.6, 0.12);
        win(0.13, 0.19, 0.74, 0.55, { cols: 2, frame: '#5d6268', fw: 0.016 });
      } else {
        S(0, 0.92, 1, 0.08, '#77736d'); SH(0, 0.92, 1, 0.012, 0.2);
        SH(0.08, 0.1, 0.84, 0.82, 0.25);
        G(0.09, 0.11, 0.82, 0.81, '#667b86', '#2a3841');
        for (const x of [0.09, 0.355, 0.63, 0.895]) S(x, 0.11, 0.015, 0.81, '#a4a9ad');
        S(0.09, 0.11, 0.82, 0.015, '#a4a9ad'); S(0.09, 0.33, 0.82, 0.012, '#a4a9ad'); SHG(0.09, 0.125, 0.82, 0.1, 0.4, 0);
        S(0.475, 0.56, 0.008, 0.16, '#e2e4e5'); S(0.52, 0.56, 0.008, 0.16, '#e2e4e5');
      }
    },
    // 4 glass curtain wall: vision glass + darker spandrel, four panes per bay
    (gr) => {
      if (!gr) {
        G(0, 0, 1, 0.7, '#5f7889', '#3d5363'); G(0, 0.7, 1, 0.3, '#33485a', '#2b3d4c');
        S(0, 0.692, 1, 0.014, '#9ea6ac'); S(0, 0.988, 1, 0.012, '#9ea6ac'); SH(0, 0, 1, 0.01, 0.3);
      } else {
        G(0, 0.09, 1, 0.83, '#5a7282', '#25333d'); S(0, 0, 1, 0.09, '#8c9298'); SH(0, 0.09, 1, 0.03, 0.35);
        S(0, 0.92, 1, 0.08, '#5e5f61'); S(0, 0.36, 1, 0.01, '#9ea6ac');
        S(0.36, 0.58, 0.008, 0.16, '#e2e4e5'); S(0.39, 0.58, 0.008, 0.16, '#e2e4e5');
      }
      const mw = gr ? 0.012 : 0.008, y0 = gr ? 0.09 : 0, hh = gr ? 0.83 : 1;
      S(0, y0, mw / 2, hh, '#9ea6ac'); S(1 - mw / 2, y0, mw / 2, hh, '#9ea6ac');
      for (let k = 1; k < 4; k++) S(k / 4 - mw / 2, y0, mw, hh, '#9ea6ac');
    },
    // 5 office with continuous strip windows and tiled spandrels
    (gr) => {
      R(0, 0, 1, 1, WALL); tilesPat(32, 8, 0.05, 0.06);
      if (!gr) {
        S(0, 0.2, 1, 0.45, '#b4b9bd'); G(0, 0.215, 1, 0.42, '#5a7181', '#374957');
        for (let k = 0; k < 4; k++) S(k / 4 - 0.005 + (k === 0 ? 0.005 : 0), 0.2, k === 0 ? 0.005 : 0.01, 0.45, '#b4b9bd');
        S(0.995, 0.2, 0.005, 0.45, '#b4b9bd');
        SHG(0, 0.215, 1, 0.08, 0.36, 0); R(0, 0.65, 1, 0.02, '#fbfaf7'); SH(0, 0.67, 1, 0.012, 0.2); SH(0, 0.185, 1, 0.015, 0.15);
      } else {
        R(0, 0, 0.07, 1, WALL); R(0.93, 0, 0.07, 1, WALL); S(0, 0.93, 1, 0.07, '#7b7872');
        S(0.07, 0.03, 0.86, 0.15, '#474b50'); S(0.12, 0.07, 0.5, 0.07, '#ece8dd'); SH(0.07, 0.18, 0.86, 0.02, 0.4);
        G(0.07, 0.2, 0.86, 0.73, '#647a85', '#283640');
        for (const x of [0.07, 0.355, 0.64, 0.918]) S(x, 0.2, 0.012, 0.73, '#9fa5a9');
        S(0.07, 0.38, 0.86, 0.01, '#9fa5a9'); S(0.48, 0.6, 0.008, 0.14, '#e2e4e5'); S(0.52, 0.6, 0.008, 0.14, '#e2e4e5');
      }
    },
    // 6 zakkyo: narrow multi-tenant building, window band, outdoor units; shopfront + sign band + shutter
    (gr) => {
      R(0, 0, 1, 1, '#f0efeb'); tilesPat(16, 8, 0.06, 0.07);
      if (!gr) {
        win(0.04, 0.15, 0.92, 0.47, { mull: [1 / 3, 2 / 3], frame: '#c3c7ca', fw: 0.014 });
        acUnit(0.08, 0.74, 0.2, 0.17); S(0.3, 0.64, 0.014, 0.36, '#d7d5cf'); SH(0.314, 0.64, 0.006, 0.36, 0.15);
        SH(0, 0.985, 1, 0.015, 0.16); HL(0, 0, 1, 0.012, 0.3);
      } else {
        S(0, 0.025, 1, 0.175, '#34383d'); S(0.05, 0.055, 0.5, 0.115, '#f1eee4'); S(0.6, 0.055, 0.15, 0.115, '#c5503f'); S(0.78, 0.055, 0.17, 0.115, '#e4c24c');
        SH(0, 0.2, 1, 0.025, 0.4);
        S(0, 0.91, 1, 0.09, '#8c8983');
        G(0.05, 0.24, 0.56, 0.67, '#748a92', '#2e3c44'); SHG(0.05, 0.24, 0.56, 0.1, 0.4, 0);
        for (const x of [0.05, 0.3, 0.598]) S(x, 0.24, 0.012, 0.67, '#a5aaad');
        S(0.05, 0.24, 0.56, 0.012, '#a5aaad'); S(0.05, 0.4, 0.56, 0.01, '#a5aaad'); S(0.44, 0.6, 0.008, 0.14, '#e2e4e5');
        S(0.655, 0.24, 0.3, 0.67, '#b5b8ba'); slats(0.655, 0.3, 0.3, 0.6, 0.028, 0.2); S(0.645, 0.23, 0.32, 0.06, '#9da0a2'); SH(0.645, 0.29, 0.32, 0.012, 0.3);
      }
    },
    // 7 brick-tile mid-rise
    (gr) => {
      R(0, 0, 1, 1, '#f3f0ea'); tilesPat(16, 8, 0.2, 0.2);
      if (!gr) {
        S(0, 0.13, 1, 0.04, '#e4e0d7'); SH(0, 0.17, 1, 0.012, 0.22);
        win(0.27, 0.2, 0.46, 0.5, { cols: 2, frame: '#e6e6e2', sill: false });
        S(0.24, 0.7, 0.52, 0.035, '#e4e0d7'); SH(0.24, 0.735, 0.52, 0.014, 0.25);
      } else {
        S(0, 0.9, 1, 0.1, '#8a857d'); S(0, 0.05, 1, 0.045, '#e4e0d7'); SH(0, 0.095, 1, 0.012, 0.22);
        SH(0.25, 0.15, 0.5, 0.76, 0.3); S(0.26, 0.16, 0.48, 0.75, '#d9d5cc');
        G(0.29, 0.2, 0.42, 0.71, '#6c818c', '#2f3e47'); S(0.493, 0.2, 0.014, 0.71, '#a8acae'); S(0.29, 0.36, 0.42, 0.012, '#a8acae');
        S(0.46, 0.56, 0.008, 0.14, '#e2e4e5'); S(0.532, 0.56, 0.008, 0.14, '#e2e4e5');
        S(0.82, 0.3, 0.04, 0.06, '#f6efd4'); S(0.1, 0.42, 0.09, 0.14, '#b6b9bb');
      }
    },
    // 8 exposed / painted concrete (schools, public and utilitarian buildings)
    (gr) => {
      R(0, 0, 1, 1, '#efede9');
      for (const v of [0, 0.5]) { SH(0, v, 1, P1, 0.16); SH(v, 0, P1, 1, 0.16); }
      for (let y = 0.125; y < 1; y += 0.25) for (let x = 0.125; x < 1; x += 0.25) { c.fillStyle = 'rgba(0,0,0,0.2)'; c.beginPath(); c.arc(px(x), px(y), 1.6, 0, 6.3); c.fill(); }
      if (!gr) {
        win(0.05, 0.22, 0.9, 0.42, { mull: [1 / 3, 2 / 3], frame: '#bcc0c3', fw: 0.014 });
        SHG(0.1, 0.68, 0.8, 0.3, 0.1, 0);
      } else {
        S(0, 0.93, 1, 0.07, '#9a9790');
        SH(0.075, 0.215, 0.25, 0.72, 0.25); S(0.08, 0.22, 0.24, 0.71, '#7f858a'); SH(0.198, 0.22, 0.004, 0.71, 0.3); S(0.17, 0.56, 0.008, 0.08, '#d5d7d8');
        win(0.42, 0.26, 0.5, 0.36, { cols: 2, frame: '#bcc0c3' }); for (let x = 0.45; x < 0.91; x += 0.04) S(x, 0.26, 0.006, 0.36, '#a9adb0');
      }
    },
    // 9 industrial / warehouse: ribbed metal cladding, roller shutter
    (gr) => {
      R(0, 0, 1, 1, '#efedea');
      for (let x = 0; x < N; x += 8) { c.fillStyle = 'rgba(0,0,0,0.10)'; c.fillRect(x, 0, 2, N); c.fillStyle = 'rgba(255,255,255,0.22)'; c.fillRect(x + 4, 0, 2, N); }
      SH(0, 0, 1, 0.01, 0.15);
      if (!gr) win(0.26, 0.2, 0.48, 0.2, { cols: 4, frame: '#aeb2b5', fw: 0.01 });
      else {
        S(0, 0.93, 1, 0.07, '#908e89');
        S(0.07, 0.14, 0.54, 0.07, '#a7aaac'); SH(0.07, 0.21, 0.54, 0.015, 0.3);
        S(0.08, 0.21, 0.52, 0.72, '#c4c7c9'); slats(0.08, 0.22, 0.52, 0.7, 0.024, 0.16);
        S(0.08, 0.21, 0.014, 0.72, '#8f9396'); S(0.586, 0.21, 0.014, 0.72, '#8f9396');
        SH(0.715, 0.435, 0.15, 0.5, 0.25); S(0.72, 0.44, 0.14, 0.49, '#6f767c'); S(0.83, 0.68, 0.01, 0.05, '#d5d7d8');
        S(0.72, 0.3, 0.14, 0.08, '#f1eee4');
      }
    },
    // 10 walk-up apartment: open access corridor with doors, kitchen windows and a steel railing
    (gr) => {
      R(0, 0, 1, 1, '#d9d8d3'); SHG(0, 0.07, 1, 0.4, 0.34, 0.04);
      R(0, 0, 1, 0.075, '#f8f7f3'); SH(0, 0.065, 1, 0.012, 0.25);
      S(0.11, 0.17, 0.3, 0.83, '#c9c7c1'); S(0.125, 0.185, 0.27, 0.815, '#786a5e'); SH(0.14, 0.21, 0.24, 0.3, 0.1); S(0.35, 0.56, 0.014, 0.07, '#d4d2c8');
      S(0.2, 0.3, 0.12, 0.03, '#b9b3a6');
      win(0.53, 0.24, 0.34, 0.27, { cols: 2, frame: '#c9cccd', fw: 0.012 }); for (let x = 0.56; x < 0.86; x += 0.035) S(x, 0.24, 0.006, 0.27, '#c2c5c7');
      S(0.44, 0.5, 0.055, 0.1, '#dcdbd6'); SH(0.44, 0.6, 0.055, 0.008, 0.25);
      if (!gr) {
        R(0, 0.955, 1, 0.045, '#f8f7f3'); SH(0, 0.945, 1, 0.012, 0.3);
        S(0, 0.585, 1, 0.022, '#bfc2c4'); SH(0, 0.607, 1, 0.008, 0.25);
        for (let x = 0.02; x < 1; x += 0.04) S(x, 0.6, 0.008, 0.36, '#bfc2c4');
      } else { S(0, 0.95, 1, 0.05, '#a9a6a0'); }
    },
    // 11 retail / department store: large cladding panels, show windows, dark fascia with a light sign strip
    (gr) => {
      R(0, 0, 1, 1, WALL);
      for (const v of [0, 0.5]) { SH(v, 0, P1, 1, 0.16); HL(v + P1, 0, P1, 1, 0.25); }
      SH(0, 0, 1, P1, 0.16); SH(0, 0.8, 1, P1, 0.12);
      if (!gr) {
        SH(0.11, 0.2, 0.78, 0.54, 0.15);
        win(0.12, 0.21, 0.76, 0.52, { cols: 2, frame: '#3d4147', fw: 0.012, sill: false, top: '#647b8a', bot: '#3b4d5a' });
      } else {
        S(0, 0.02, 1, 0.15, '#2f3236'); S(0.1, 0.065, 0.8, 0.055, '#ece8dd'); SH(0, 0.17, 1, 0.03, 0.4);
        S(0, 0.94, 1, 0.06, '#4e4f50');
        G(0.03, 0.2, 0.94, 0.74, '#7a8f97', '#34424a'); SHG(0.03, 0.2, 0.94, 0.1, 0.4, 0);
        for (const x of [0.03, 0.26, 0.494, 0.73, 0.958]) S(x, 0.2, 0.012, 0.74, '#3d4147');
        S(0.03, 0.2, 0.94, 0.012, '#3d4147');
        S(0.47, 0.58, 0.008, 0.16, '#e2e4e5'); S(0.53, 0.58, 0.008, 0.16, '#e2e4e5');
      }
    },
  ];

  // copies the pair of canvases into a layer; wall pixels get grain and faint vertical weather streaks
  const streak = new Float32Array(N);
  const commit = function* (layer, grain, streakAmt) {
    yield;
    const img = c.getImageData(0, 0, N, N).data, msk = m.getImageData(0, 0, N, N).data, o = layer * N * N * 4;
    for (let x = 0; x < N; x++) streak[x] = B[((layer * 37) & (N - 1)) * N + x] - 0.5;
    rows(img, msk, o, layer, grain, streakAmt);
  };
  // (a function of its own: a loop of this length runs much slower inside a generator)
  const rows = (img, msk, o, layer, grain, streakAmt) => {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x, k = i * 4, a = msk[k];
      let mul = 1;
      if (a < 64) mul = 1 + grain * (W[(i + layer * 977) & (N * N - 1)] - 0.5) + grain * 0.8 * (B[(i + layer * 4099) & (N * N - 1)] - 0.5) + streakAmt * streak[x] * (0.35 + 0.65 * y / N);
      data[o + k] = Math.min(255, img[k] * mul); data[o + k + 1] = Math.min(255, img[k + 1] * mul); data[o + k + 2] = Math.min(255, img[k + 2] * mul); data[o + k + 3] = a;
    }
  };
  for (let s = 0; s < styles.length; s++) for (let row = 0; row < 2; row++) {
    c.clearRect(0, 0, N, N); m.fillStyle = '#000'; m.fillRect(0, 0, N, N);
    styles[s](row === 1);
    yield* commit(s * 2 + row, s === STYLE.STUCCO ? 0.07 : 0.045, s === STYLE.CONCRETE ? 0.12 : 0.06);
  }

  // ---- plain wall (party walls, short returns, plant rooms): sprayed finish with faint streaks
  m.fillStyle = '#000'; m.fillRect(0, 0, N, N);
  c.fillStyle = WALL; c.fillRect(0, 0, N, N);
  SH(0, 0, 1, P1, 0.08);
  yield* commit(FACADE.PLAIN, 0.08, 0.10);

  // ---- flat roof: waterproofing sheet with lap seams, ponding stains, a few rooftop units (8 m repeat)
  c.fillStyle = '#f0efeb'; c.fillRect(0, 0, N, N);
  for (let v = 0; v < N; v += 64) { c.fillStyle = 'rgba(0,0,0,0.13)'; c.fillRect(v, 0, 1, N); c.fillStyle = 'rgba(255,255,255,0.2)'; c.fillRect(v + 1, 0, 1, N); }
  for (let i = 0; i < 7; i++) {
    const x = rnd() * N, y = rnd() * N, r = 12 + rnd() * 26;
    wrap9(c, N, () => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, 'rgba(60,60,56,0.16)'); g.addColorStop(1, 'rgba(60,60,56,0)'); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); });
  }
  const unit = (x, y, w, h) => {
    c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(x + 4, y + 4, w, h);
    c.fillStyle = '#d9d8d3'; c.fillRect(x, y, w, h); m.fillStyle = '#808080'; m.fillRect(x, y, w, h);
    c.fillStyle = '#8d9194'; c.beginPath(); c.arc(x + w / 2, y + h / 2, Math.min(w, h) * 0.34, 0, 6.3); c.fill();
    c.fillStyle = '#b9bcbe'; c.beginPath(); c.arc(x + w / 2, y + h / 2, Math.min(w, h) * 0.1, 0, 6.3); c.fill();
  };
  unit(40, 50, 26, 26); unit(70, 50, 26, 26); unit(170, 150, 30, 22); unit(120, 210, 22, 22);
  c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(205, 45, 12, 12); c.fillStyle = '#b4b7b9'; c.fillRect(202, 42, 12, 12); m.fillStyle = '#808080'; m.fillRect(202, 42, 12, 12);
  yield* commit(FACADE.ROOF_FLAT, 0.07, 0);

  // ---- tiled / sheet house roof: courses every 25 cm up the slope (2 m repeat)
  m.fillStyle = '#000'; m.fillRect(0, 0, N, N);
  c.fillStyle = '#f0efec'; c.fillRect(0, 0, N, N);
  for (let y = 0, row = 0; y < N; y += 32, row++) {
    const g = c.createLinearGradient(0, y, 0, y + 32); g.addColorStop(0, 'rgba(0,0,0,0.34)'); g.addColorStop(0.16, 'rgba(0,0,0,0.05)'); g.addColorStop(0.8, 'rgba(255,255,255,0.10)'); g.addColorStop(1, 'rgba(255,255,255,0.22)');
    c.fillStyle = g; c.fillRect(0, y, N, 32);
    const off = (row & 1) ? 16 : 0;
    for (let x = off; x < N; x += 32) { c.fillStyle = 'rgba(0,0,0,0.2)'; c.fillRect(x, y, 1, 32); c.fillStyle = 'rgba(255,255,255,0.12)'; c.fillRect(x + 1, y, 1, 32); const v = (rnd() - 0.5) * 0.1; c.fillStyle = v < 0 ? 'rgba(0,0,0,' + (-v) + ')' : 'rgba(255,255,255,' + v + ')'; c.fillRect(x, y, 32, 32); if (x + 32 > N) c.fillRect(x - N, y, 32, 32); }
  }
  yield* commit(FACADE.ROOF_TILE, 0.05, 0);

  cv.width = cv.height = mk.width = mk.height = 1;
  return { size: N, layers: L, data };
}

/** The sets by name, as generators (js/meshers.js: paint). */
export const SETS = { ground: groundSteps, facade: facadeSteps, * ripples() { return buildRipples(); } };
