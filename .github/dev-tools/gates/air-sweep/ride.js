// window.__ride(cx, cz, R): a train (2.9 m wide, 0.4 to 4.0 m over the rail) along every open track of the map, every 2 m, against all triangles of the real
// models (and what was built under them) and of the houses of the map; and every post under a real model: its foot, its distance to tracks and carriageways.
window.__ride = function (cx, cz, R) {
  const G = window.__tw, W = G.world, PL = G.plateau, C = 4, n = Math.ceil(2 * (R + 10) / C), x0 = cx - R - 10, z0 = cz - R - 10, bins = new Array(n * n), T = [], B = [], r1 = (v) => Math.round(v * 10) / 10;
  const add = (g, ox, oy, oz, from, to, who) => {
    const P = g.attributes.position.array, I = g.index ? g.index.array : null, all = I ? I.length : P.length / 3, d = g.drawRange, s = Math.max(from || 0, d.start), e = Math.min(to === undefined ? all : to, d.count === Infinity ? all : d.start + d.count);
    for (let f = s; f + 2 < e; f += 3) {
      const a = I ? I[f] : f, b = I ? I[f + 1] : f + 1, c = I ? I[f + 2] : f + 2, V = [P[a * 3] + ox, P[a * 3 + 1] + oy, P[a * 3 + 2] + oz, P[b * 3] + ox, P[b * 3 + 1] + oy, P[b * 3 + 2] + oz, P[c * 3] + ox, P[c * 3 + 1] + oy, P[c * 3 + 2] + oz];
      const i0 = Math.max(0, Math.floor((Math.min(V[0], V[3], V[6]) - x0) / C)), i1 = Math.min(n - 1, Math.floor((Math.max(V[0], V[3], V[6]) - x0) / C)), j0 = Math.max(0, Math.floor((Math.min(V[2], V[5], V[8]) - z0) / C)), j1 = Math.min(n - 1, Math.floor((Math.max(V[2], V[5], V[8]) - z0) / C));
      if (i0 > i1 || j0 > j1) continue;
      const id = B.length; for (const v of V) T.push(v); B.push(who(a));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) (bins[j * n + i] || (bins[j * n + i] = [])).push(id);
    }
  };
  for (const t of PL._shown) {
    t.meshes.forEach((m, k) => add(m.geometry, t.ox, 0, t.oz, 0, undefined, (v) => t.key + '#' + t.bids[k][v] + ':cv' + (t.cv ? t.cv[t.bids[k][v]] : '?')));
    if (t.liner) add(t.liner.geometry, t.ox, 0, t.oz, 0, undefined, () => t.key + '#liner:L');
  }
  for (const c of W.cells.values()) if (c.bldMesh && c.x1 > x0 && c.x0 < cx + R && c.z1 > z0 && c.z0 < cz + R) { const e = c.bldMesh.matrixWorld.elements; for (const b of c.buildings) if (!b.hidden && b._i1 > b._i0) add(c.bldMesh.geometry, e[12], e[13], e[14], b._i0, b._i1, () => 'gen@' + Math.round(b.cx) + ',' + Math.round(b.cz) + ':gen'); }
  const D = new Float64Array(T); T.length = 0;
  const hit = (px, py, pz, qx, qy, qz) => {
    const dx = qx - px, dy = qy - py, dz = qz - pz, i0 = Math.floor((Math.min(px, qx) - x0) / C), i1 = Math.floor((Math.max(px, qx) - x0) / C), j0 = Math.floor((Math.min(pz, qz) - z0) / C), j1 = Math.floor((Math.max(pz, qz) - z0) / C);
    for (let j = Math.max(0, j0); j <= Math.min(n - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(n - 1, i1); i++) { const L = bins[j * n + i]; if (L) for (const id of L) {
      const o = id * 9, e1x = D[o + 3] - D[o], e1y = D[o + 4] - D[o + 1], e1z = D[o + 5] - D[o + 2], e2x = D[o + 6] - D[o], e2y = D[o + 7] - D[o + 1], e2z = D[o + 8] - D[o + 2], hx = dy * e2z - dz * e2y, hy = dz * e2x - dx * e2z, hz = dx * e2y - dy * e2x, det = e1x * hx + e1y * hy + e1z * hz;
      if (Math.abs(det) < 1e-9) continue;
      const iv = 1 / det, sx = px - D[o], sy = py - D[o + 1], sz = pz - D[o + 2], u = iv * (sx * hx + sy * hy + sz * hz); if (u < 0 || u > 1) continue;
      const kx = sy * e1z - sz * e1y, ky = sz * e1x - sx * e1z, kz = sx * e1y - sy * e1x, v = iv * (dx * kx + dy * ky + dz * kz); if (v < 0 || u + v > 1) continue;
      const f = iv * (e2x * kx + e2y * ky + e2z * kz); if (f >= 0 && f <= 1) return id;
    } }
    return -1;
  };
  const rails = [], roads = [];
  for (const c of W.cells.values()) for (const rd of c.roads) { if (rd.tunnel || rd.sub === 'platform' || rd.sub === 'steps') continue; if (rd.cls === 'rail' || rd.cls === 'transit') rails.push(rd); else if (rd.cls !== 'path' && rd.cls !== 'motorway') roads.push(rd); }
  const out = { pts: 0, up: 0, touch: { ground: {}, up: {} }, n: { ground: 0, up: 0 }, at: [] };
  const segY = (rd, k, f, x, z) => rd.on && rd.on[k] ? rd.ey[k] + (rd.ey[k + 1] - rd.ey[k]) * f : W.terrainY(x, z);
  for (const rd of rails) { const p = rd.pts; for (let k = 0; k + 3 < p.length; k += 2) {
    const ex = p[k + 2] - p[k], ez = p[k + 3] - p[k + 1], l = Math.hypot(ex, ez), m = Math.max(1, Math.round(l / 2)); if (l < 0.05) continue; const ux = ex / l, uz = ez / l;
    for (let q = 0; q < m; q++) { const f = (q + 0.5) / m, x = p[k] + ex * f, z = p[k + 1] + ez * f; if (Math.hypot(x - cx, z - cz) > R) continue; const y = segY(rd, k >> 1, f, x, z); if (!(y > -1e3)) continue;
      const up = rd.on && rd.on[k >> 1] ? 'up' : 'ground'; out.pts++; if (up === 'up') out.up++;
      let id = -1; for (const h of [0.5, 1.6, 2.8, 3.9]) { id = hit(x - uz * 1.45, y + h, z + ux * 1.45, x + uz * 1.45, y + h, z - ux * 1.45); if (id >= 0) break; }
      if (id < 0) id = hit(x, y + 0.5, z, x, y + 3.9, z);
      if (id >= 0) { const w = B[id], kk = w.slice(w.lastIndexOf(':') + 1); out.n[up]++; out.touch[up][kk] = (out.touch[up][kk] || 0) + 1; if (out.at.length < 25 && !out.at.some((a) => a[3] === w && Math.hypot(a[0] - x, a[1] - z) < 25)) out.at.push([r1(x), r1(z), r1(y), w, up]); }
    } } }
  const seg = (x, z, p, k) => { const dx = p[k + 2] - p[k], dz = p[k + 3] - p[k + 1], l2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - p[k]) * dx + (z - p[k + 1]) * dz) / l2)); return [Math.hypot(x - p[k] - dx * t, z - p[k + 1] - dz * t), t]; };
  const P = out.posts = { n: 0, gauge: 0, road: 0, onPlat: 0, below: 0, at: [] };
  for (const t of PL._shown) if (t.cut) for (const [i, K] of t.cut) if (K.roof && K.roof.foot) for (let k = 0; k < K.roof.posts.length; k += 2) {
    const x = K.roof.posts[k] + t.ox, z = K.roof.posts[k + 1] + t.oz, y0 = K.roof.foot[k >> 1], y1 = K.roof.top[k >> 1]; if (Math.hypot(x - cx, z - cz) > R || !(y1 > y0 + 0.05)) continue; P.n++;
    if (y0 > W.terrainY(x, z) + 1.5) P.onPlat++;
    for (const rd of rails) { const p = rd.pts; let bad = false; for (let j = 0; j + 3 < p.length; j += 2) { const [d, f] = seg(x, z, p, j); if (d < 1.7) { const y = segY(rd, j >> 1, f, x, z); if (y1 > y + 0.3 && y0 < y + 3.9) { bad = true; break; } } } if (bad) { P.gauge++; if (P.at.length < 12) P.at.push(['gauge', r1(x), r1(z), r1(y0), r1(y1), t.key + '#' + i]); break; } }
    for (const rd of roads) { const p = rd.pts; let bad = false; for (let j = 0; j + 3 < p.length; j += 2) { const [d, f] = seg(x, z, p, j); if (d < rd.width / 2 - 0.05) { const y = segY(rd, j >> 1, f, x, z); if (y1 > y + 0.3 && y0 < y + 2.5) { bad = true; break; } } } if (bad) { P.road++; if (P.at.length < 12) P.at.push(['road', r1(x), r1(z), r1(y0), r1(y1), t.key + '#' + i]); break; } }
  }
  return out;
};
