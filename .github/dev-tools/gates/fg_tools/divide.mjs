// a block division with random finer blocks, the same whichever cell asks (test of js/lattice.js: divide)
export const rnd = (a, b, c) => { let h = (a * 73856093) ^ (b * 19349663) ^ (c * 83492791); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function randomDivide(gx, gy, P, p1 = 0.25, p2 = 0.4) {
  return (maps) => {
    const NB = P / 2, F = 4, N = NB * F, own = new Uint8Array(N * N), eb = [0, 1, 2, 3].map(() => new Uint8Array(N)); let any = false;
    const put = (set, I, J, a, b) => {       // block (a, b) of the smallest kind of a cell whose first pixel is (I, J)
      const i = I + a * 2, j = J + b * 2;
      if (rnd(i, j, 1) >= p1) return set(a * F, b * F, 4);
      any = true;
      for (let q = 0; q < 4; q++) { const u = a * F + (q & 1) * 2, v = b * F + (q >> 1) * 2; if (rnd(i * 2 + (q & 1), j * 2 + (q >> 1), 2) >= p2) set(u, v, 2); else for (let r = 0; r < 4; r++) set(u + (r & 1), v + (r >> 1), 1); }
    };
    const cell = (m, cx, cy, set, a0, a1, b0, b1) => { for (let b = b0; b < b1; b++) for (let a = a0; a < a1; a++) { const z = m[b * NB + a]; if (z === 1) put(set, cx * P, cy * P, a, b); else set(a * F, b * F, z * F, 1); } };
    cell(maps[0], gx, gy, (u, v, z, big) => { const w = big ? F : z; for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) own[(v + y) * N + u + x] = z; }, 0, NB, 0, NB);
    const line = (e, at) => (u, v, z, big) => { const w = big ? F : z; for (let y = 0; y < w; y++) for (let x = 0; x < w; x++) { const [s, d] = at(u + x, v + y); if (d) eb[e][s] = z; } };
    cell(maps[1], gx, gy - 1, line(0, (u, v) => [u, v === N - 1]), 0, NB, NB - 1, NB); cell(maps[2], gx + 1, gy, line(1, (u, v) => [v, u === 0]), 0, 1, 0, NB);
    cell(maps[3], gx, gy + 1, line(2, (u, v) => [u, v === 0]), 0, NB, 0, 1); cell(maps[4], gx - 1, gy, line(3, (u, v) => [v, u === N - 1]), NB - 1, NB, 0, NB);
    return any ? { own, eb } : null;
  };
}
