// drawn surfaces of the cells of a place: surf(P).at(x,z) -> [[y, mesh, ny]…] (ground and roads only where the mask leaves them)
export function surf(P) {
  const G = new Map(), C = 2, T = [];
  const add = (t, x0, z0, x1, z1) => { for (let i = Math.floor(x0 / C); i <= Math.floor(x1 / C); i++) for (let j = Math.floor(z0 / C); j <= Math.floor(z1 / C); j++) { const k = i * 1e6 + j; let g = G.get(k); if (!g) G.set(k, g = []); g.push(t); } };
  for (const c of P.cells) for (const m of c.meshes) {
    const p = m.a.position, I = m.a.index, n = m.name;
    for (let i = 0; i < I.length; i += 3) {
      const a = I[i] * 3, b = I[i + 1] * 3, d = I[i + 2] * 3, ax = p[a] + c.ox, az = p[a + 2] + c.oz, bx = p[b] + c.ox, bz = p[b + 2] + c.oz, dx = p[d] + c.ox, dz = p[d + 2] + c.oz, det = (bx - ax) * (dz - az) - (dx - ax) * (bz - az);
      const flat = Math.abs(det) < 1e-6; if (flat && !process.env.WALLS) continue;
      const t = T.push([ax, p[a + 1], az, bx, p[b + 1], bz, dx, p[d + 1], dz, det, n, c]) - 1;
      add(t, Math.min(ax, bx, dx), Math.min(az, bz, dz), Math.max(ax, bx, dx), Math.max(az, bz, dz));
    }
  }
  const open = (c, x, z) => { if (!c.mask) return false; const N = 512, D = c.mask.data, i = Math.round((x - c.x0) / (c.x1 - c.x0) * N), j = Math.round((z - c.z0) / (c.z1 - c.z0) * N); return i >= 0 && j >= 0 && i <= N && j <= N && D[j * 513 + i] < 128; };
  return { T, G, C, isOpen: open, open: (x, z) => { const c = P.cells.find((c) => x >= c.x0 && x < c.x1 && z >= c.z0 && z < c.z1); return c ? open(c, x, z) : false; }, cell: (x, z) => P.cells.find((c) => x >= c.x0 && x < c.x1 && z >= c.z0 && z < c.z1),
    at(x, z) { const o = [], g = G.get(Math.floor(x / C) * 1e6 + Math.floor(z / C)) || []; for (const k of g) { const t = T[k]; if (Math.abs(t[9]) < 1e-6) continue; const u = ((x - t[0]) * (t[8] - t[2]) - (t[6] - t[0]) * (z - t[2])) / t[9], v = ((t[3] - t[0]) * (z - t[2]) - (x - t[0]) * (t[5] - t[2])) / t[9]; if (u < -1e-4 || v < -1e-4 || u + v > 1.0002) continue; if ((t[10] === 'ground' || t[10] === 'roads') && open(t[11], x, z)) continue; o.push([t[1] + (t[4] - t[1]) * u + (t[7] - t[1]) * v, t[10], t[9] < 0 ? 1 : -1]); } return o.sort((a, b) => b[0] - a[0]); } };
}
