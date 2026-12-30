// Surfaces of retaining walls, painted once at start-up behind the other ground layers (js/textures.js): blocks laid diagonally
// (間知石, 間知ブロック), courses of soft tuff (大谷石), field stones and cobbles in mortar (玉石), hollow blocks, and the concrete
// frames that hold steep slopes (法枠). The top of the canvas is up. How many metres one repeat covers is said by js/wallfaces.js,
// wall by wall; the size here is the usual one.
import { GROUND } from './surfaces.js?v=12';

/** t: { ctx, N, R (random numbers), wrap9, blob, commit } of groundSteps() */
export function* wallLayers({ ctx, N, R, wrap9, blob, commit }) {
  const tone = (l, warm) => { const v = Math.round(l), w = warm || 0; return 'rgb(' + Math.min(255, v + w) + ',' + v + ',' + Math.max(0, v - w * 1.6 | 0) + ')'; };
  const rain = (n, len) => {
    for (let i = 0; i < n; i++) {
      const x = R() * N, y = R() * N * 0.5, l = N * (0.2 + R() * len), w = 6 + R() * 22, a = 0.02 + R() * 0.05;
      wrap9(ctx, N, () => { const g = ctx.createLinearGradient(0, y, 0, y + l); g.addColorStop(0, 'rgba(56,58,48,' + a.toFixed(3) + ')'); g.addColorStop(1, 'rgba(56,58,48,0)'); ctx.fillStyle = g; for (let q = 0; q < 4; q++) ctx.fillRect(x + q * w / 9, y, w * (1 - q / 4.5), l); });
    }
  };
  // ---- blocks on their corner: 5 × 5 of them, each with a chamfered edge and a face of its own (55 cm from corner to corner: 2.75 m)
  {
    const h = N / 10;
    ctx.fillStyle = '#6f6c64'; ctx.fillRect(0, 0, N, N);
    for (let j = 0; j < 10; j++) {
      yield;
      for (let i = 0; i < 10; i++) {
        if ((i + j) & 1) continue;
        const x = i * h, y = j * h, r = h - 2.6, l = 172 + R() * 34, w = (R() - 0.2) * 6, k = [R(), R(), R(), R(), R(), R()];
        wrap9(ctx, N, () => {
          const dia = (q) => { ctx.beginPath(); ctx.moveTo(x, y - q); ctx.lineTo(x + q, y); ctx.lineTo(x, y + q); ctx.lineTo(x - q, y); ctx.closePath(); };
          dia(r); ctx.fillStyle = tone(l, w); ctx.fill();
          ctx.save(); ctx.clip();
          // light falls on its two upper edges, the lower ones lie in their own shade
          ctx.lineWidth = 6; ctx.strokeStyle = 'rgba(255,252,240,0.30)'; ctx.beginPath(); ctx.moveTo(x - r, y); ctx.lineTo(x, y - r); ctx.lineTo(x + r, y); ctx.stroke();
          ctx.strokeStyle = 'rgba(30,28,22,0.34)'; ctx.beginPath(); ctx.moveTo(x - r, y); ctx.lineTo(x, y + r); ctx.lineTo(x + r, y); ctx.stroke();
          for (let q = 0; q < 3; q++) blob(x + (k[q + 1] - 0.5) * h * 1.6, y + (k[q + 3] - 0.5) * h * 1.6, h * (0.3 + 0.7 * k[q + 2]), k[q] < 0.5 ? 'rgba(60,56,46,0.20)' : 'rgba(250,246,232,0.20)');
          ctx.restore();
        });
      }
    }
    rain(20, 0.5);
    for (const [a, b] of [[3, 3], [8, 8]]) {       // drain pipes (75 mm, one for every 3 m²) with what runs out of them
      const x = a * h, y = b * h, l = h * 1.8;
      wrap9(ctx, N, () => {
        const g = ctx.createLinearGradient(0, y, 0, y + l); g.addColorStop(0, 'rgba(58,54,40,0.5)'); g.addColorStop(1, 'rgba(58,54,40,0)'); ctx.fillStyle = g; ctx.fillRect(x - 6, y, 12, l);
        ctx.fillStyle = '#23221e'; ctx.beginPath(); ctx.arc(x, y, 7, 0, 6.3); ctx.fill(); ctx.strokeStyle = 'rgba(214,212,204,0.8)'; ctx.lineWidth = 2; ctx.stroke();
      });
    }
    for (let i = 0; i < 12; i++) { const x = R() * N, y = R() * N, r = 10 + R() * 26; wrap9(ctx, N, () => blob(x, y, r, 'rgba(78,92,56,0.20)')); }
    yield* commit(GROUND.KENCHI, 0.20, 0.22, 0.10, 640);
  }
  // ---- tuff: 8 courses of 30 cm, blocks of 90 cm, soft edges, pits where the clay has washed out (2.7 × 2.4 m)
  {
    const h = N / 8, w = N / 3;
    ctx.fillStyle = '#7d7968'; ctx.fillRect(0, 0, N, N);
    for (let j = 0; j < 8; j++) for (let i = 0; i < 3; i++) {
      const x = i * w + (j & 1 ? w / 2 : 0) + (R() - 0.5) * 14, y = j * h, l = 186 + R() * 26, pits = 5 + (R() * 9 | 0), K = []; for (let q = 0; q < pits * 3; q++) K.push(R());
      wrap9(ctx, N, () => {
        ctx.fillStyle = 'rgb(' + (l | 0) + ',' + (l - 2 | 0) + ',' + (l - 24 | 0) + ')'; ctx.beginPath(); ctx.moveTo(x + 5, y + 1.5); ctx.lineTo(x + w - 5, y + 1.5); ctx.quadraticCurveTo(x + w - 1.5, y + 2, x + w - 1.5, y + 7); ctx.lineTo(x + w - 1.5, y + h - 6); ctx.quadraticCurveTo(x + w - 2, y + h - 1.5, x + w - 7, y + h - 1.5); ctx.lineTo(x + 6, y + h - 1.5); ctx.quadraticCurveTo(x + 1.5, y + h - 2, x + 1.5, y + h - 7); ctx.lineTo(x + 1.5, y + 6); ctx.quadraticCurveTo(x + 2, y + 1.5, x + 5, y + 1.5); ctx.fill();
        for (let q = 0; q < pits; q++) { ctx.fillStyle = K[q * 3] < 0.6 ? 'rgba(84,80,52,0.42)' : 'rgba(112,118,84,0.34)'; ctx.beginPath(); ctx.ellipse(x + 8 + K[q * 3 + 1] * (w - 16), y + 6 + K[q * 3 + 2] * (h - 12), 1.5 + K[q * 3] * 6, 1.2 + K[q * 3 + 1] * 3, K[q * 3 + 2] * 3, 0, 6.3); ctx.fill(); }
        const g = ctx.createLinearGradient(0, y + h * 0.6, 0, y + h); g.addColorStop(0, 'rgba(60,58,40,0)'); g.addColorStop(1, 'rgba(60,58,40,0.22)'); ctx.fillStyle = g; ctx.fillRect(x + 2, y, w - 4, h - 1.5);
      });
    }
    yield;
    rain(26, 0.6);
    for (let i = 0; i < 16; i++) { const x = R() * N, y = R() * N, r = 12 + R() * 34; wrap9(ctx, N, () => blob(x, y, r, 'rgba(88,98,64,0.22)')); }
    yield* commit(GROUND.OYA, 0.22, 0.16, 0.12, 700);
  }
  // ---- field stones: 11 × 11 of all sizes, rounded, in dark mortar (3 × 3 m)
  {
    const n = 11, u = N / n, X = [], Y = [], L = [], W = [], im = ctx.createImageData(N, N), D = im.data;
    for (let q = 0; q < n * n; q++) { X.push(((q % n) + 0.5 + (R() - 0.5) * 0.72 + ((q / n | 0) & 1 ? 0.5 : 0)) * u); Y.push(((q / n | 0) + 0.5 + (R() - 0.5) * 0.55) * u); L.push(138 + R() * 74); W.push((R() - 0.3) * 16); }
    for (let y = 0; y < N; y++) {
      if ((y & 15) === 0) yield;
      const b = y / u | 0;
      for (let x = 0; x < N; x++) {
        const a = x / u | 0;
        let d1 = 1e9, d2 = 1e9, k = 0, kx = 0, ky = 0;
        for (let j = b - 1; j <= b + 1; j++) for (let i = a - 2; i <= a + 1; i++) {
          const q = ((j + n) % n) * n + (i + n) % n, dx = X[q] + (i < 0 ? -N : i >= n ? N : 0) - x, dy = Y[q] + (j < 0 ? -N : j >= n ? N : 0) - y, d = dx * dx + dy * dy * 1.35;
          if (d < d1) { d2 = d1; d1 = d; k = q; kx = dx; ky = dy; } else if (d < d2) d2 = d;
        }
        const e = Math.sqrt(d2) - Math.sqrt(d1), o = (y * N + x) * 4, t = Math.min(1, Math.max(0, (e - 3) / 5)), f = (1 + ky / u * 0.34 + kx / u * 0.10) * (0.86 + 0.14 * Math.min(1, e / 16));
        const v = L[k] * f, w = W[k];
        D[o] = 92 + (v + w - 92) * t; D[o + 1] = 90 + (v - 90) * t; D[o + 2] = 84 + (v - w * 1.3 - 84) * t; D[o + 3] = 255;
      }
    }
    ctx.putImageData(im, 0, 0);
    for (let i = 0; i < 18; i++) { const x = R() * N, y = R() * N, r = 10 + R() * 30; wrap9(ctx, N, () => blob(x, y, r, 'rgba(74,88,50,0.24)')); }
    yield* commit(GROUND.RUBBLE, 0.20, 0.24, 0.10, 760);
  }
  // ---- hollow blocks: 4 × 8 of 40 × 20 cm in running bond, dark joints (1.6 m)
  {
    const h = N / 8, w = N / 4;
    ctx.fillStyle = '#8f8d86'; ctx.fillRect(0, 0, N, N);
    for (let j = 0; j < 8; j++) for (let i = 0; i < 4; i++) {
      const x = i * w + (j & 1 ? w / 2 : 0), y = j * h, l = 176 + R() * 20;
      wrap9(ctx, N, () => {
        ctx.fillStyle = tone(l, 2); ctx.fillRect(x + 2, y + 2, w - 4, h - 4);
        ctx.fillStyle = 'rgba(255,255,250,0.20)'; ctx.fillRect(x + 2, y + 2, w - 4, 2); ctx.fillStyle = 'rgba(40,40,36,0.26)'; ctx.fillRect(x + 2, y + h - 4, w - 4, 2);
      });
    }
    yield;
    rain(24, 0.7);
    yield* commit(GROUND.BLOCK, 0.24, 0.12, 0.10, 820);
  }
  // ---- slope frame: beams of sprayed concrete, 30 cm wide, squares of 2 m, grass and earth between them (4 m)
  {
    const u = N / 2, b = N * 0.3 / 4;
    ctx.fillStyle = '#8b9a62'; ctx.fillRect(0, 0, N, N);
    for (let i = 0; i < 300; i++) { const x = R() * N, y = R() * N, r = 5 + R() * 20, c = R(); wrap9(ctx, N, () => blob(x, y, r, c < 0.45 ? 'rgba(66,86,38,0.42)' : c < 0.8 ? 'rgba(170,182,112,0.34)' : 'rgba(128,108,76,0.40)')); }
    yield;
    for (let k = 0; k < 2; k++) for (const v of [0, 1]) {
      const at = k * u;
      wrap9(ctx, N, () => {
        if (v) { ctx.fillStyle = 'rgba(30,30,22,0.40)'; ctx.fillRect(at + b, 0, 6, N); ctx.fillStyle = '#c0bdb3'; ctx.fillRect(at, 0, b, N); ctx.fillStyle = 'rgba(255,255,250,0.25)'; ctx.fillRect(at, 0, 3, N); }
        else { ctx.fillStyle = 'rgba(30,30,22,0.45)'; ctx.fillRect(0, at + b, N, 9); ctx.fillStyle = '#b6b3a9'; ctx.fillRect(0, at, N, b); ctx.fillStyle = 'rgba(255,255,250,0.35)'; ctx.fillRect(0, at, N, 4); }
      });
    }
    rain(14, 0.4);
    yield* commit(GROUND.FRAME, 0.22, 0.22, 0.12, 880);
  }
}
