// In-page helpers of the reviewer "review-walk" (independent of the world's height API: everything is read from the drawn triangles).
window.__rw = (() => {
  const B = 2, M = 24;
  const store = new WeakMap();
  // triangles of a cell mesh binned on a 2 m grid; up = faces upward (ny > 0.05), else 0 (steep) or -1 (faces down)
  const index = (cell, name) => {
    const mesh = (cell.meshes || []).find((m) => m.name === name); if (!mesh) return null;
    let S = store.get(mesh); if (S) return S;
    const x0 = cell.x0 - M, z0 = cell.z0 - M, nx = Math.ceil((cell.x1 - cell.x0 + 2 * M) / B), nz = Math.ceil((cell.z1 - cell.z0 + 2 * M) / B), bins = new Array(nx * nz);
    const g = mesh.geometry, p = g.attributes.position.array, ix = g.index ? g.index.array : null, n = ix ? ix.length : p.length / 3, ox = cell.ox, oz = cell.oz, T = [], U = [];
    for (let i = 0; i < n; i += 3) {
      const a = (ix ? ix[i] : i) * 3, b = (ix ? ix[i + 1] : i + 1) * 3, c = (ix ? ix[i + 2] : i + 2) * 3; if (a === b && b === c) continue;
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      const ny = uz * vx - ux * vz, nn = Math.hypot(uy * vz - uz * vy, ny, ux * vy - uy * vx); if (nn < 1e-9) continue;
      const up = ny > 0.05 * nn ? 1 : ny < -0.05 * nn ? -1 : 0; if (!up) continue;
      const t = T.length; T.push(p[a] + ox, p[a + 1], p[a + 2] + oz, p[b] + ox, p[b + 1], p[b + 2] + oz, p[c] + ox, p[c + 1], p[c + 2] + oz); U.push(up);
      const cl = (v, m) => Math.max(0, Math.min(m - 1, v));
      const i0 = cl(Math.floor((Math.min(T[t], T[t + 3], T[t + 6]) - x0) / B), nx), i1 = cl(Math.floor((Math.max(T[t], T[t + 3], T[t + 6]) - x0) / B), nx);
      const j0 = cl(Math.floor((Math.min(T[t + 2], T[t + 5], T[t + 8]) - z0) / B), nz), j1 = cl(Math.floor((Math.max(T[t + 2], T[t + 5], T[t + 8]) - z0) / B), nz);
      for (let j = j0; j <= j1; j++) for (let k = i0; k <= i1; k++) { const q = j * nx + k; (bins[q] || (bins[q] = [])).push(t); }
    }
    S = { x0, z0, nx, nz, bins, T, U }; store.set(mesh, S); return S;
  };
  // signed distance of the opening mask at a place (m, > 0: drawn; Infinity: the cell has no mask)
  const cut = (cell, x, z) => {
    const m = cell.cutMat && cell.cutMat.cut.tex.value; if (!m) return Infinity;
    const N = 513, d = m.image.data, u = (x - cell.x0) / (cell.x1 - cell.x0) * (N - 1), v = (z - cell.z0) / (cell.z1 - cell.z0) * (N - 1);
    const i = Math.max(0, Math.min(N - 2, Math.floor(u))), j = Math.max(0, Math.min(N - 2, Math.floor(v))), fu = u - i, fv = v - j;
    const q = (d[j * N + i] * (1 - fu) + d[j * N + i + 1] * fu) * (1 - fv) + (d[(j + 1) * N + i] * (1 - fu) + d[(j + 1) * N + i + 1] * fu) * fv;
    return (q - 128) / 127 + 0.02;
  };
  // all drawn layers over a place: [{ y, up, name }], highest first
  const layers = (x, z, lo, hi, names) => {
    const W = window.__tw.world, out = [];
    for (const cell of W.cells.values()) {
      if (x < cell.x0 - M || x > cell.x1 + M || z < cell.z0 - M || z > cell.z1 + M) continue;
      const own = x >= cell.x0 && x < cell.x1 && z >= cell.z0 && z < cell.z1;
      for (const name of names || ['ground', 'roads', 'elevated']) {
        if (!own && name !== 'elevated') continue;
        if (name !== 'elevated' && name !== 'water' && cut(cell, x, z) < 0) continue;
        const S = index(cell, name); if (!S) continue;
        const L = S.bins[Math.floor((z - S.z0) / B) * S.nx + Math.floor((x - S.x0) / B)]; if (!L) continue;
        const T = S.T;
        for (const t of L) {
          const ax = T[t], az = T[t + 2], bx = T[t + 3], bz = T[t + 5], cx = T[t + 6], cz = T[t + 8], d = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(d) < 1e-12) continue;
          const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / d, v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / d, w = 1 - u - v;
          if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue;
          const y = u * T[t + 1] + v * T[t + 4] + w * T[t + 7];
          if (y >= lo && y <= hi) out.push({ y, up: S.U[t / 9], name });
        }
      }
    }
    return out.sort((a, b) => b.y - a.y);
  };
  // height of the highest upward face between lo and hi (NaN: none)
  const top = (x, z, lo, hi, names) => { const L = layers(x, z, lo, hi, names); for (const l of L) if (l.up > 0) return l.y; return NaN; };
  // what a segment meets first: ground / roads (with the mask), elevated, buildings, real models. a, b: [x, y, z]
  let RC = null, V = null;
  const seg = (a, b, opt = {}) => {
    const G = window.__tw, T = G.THREE; if (!RC) { RC = new T.Raycaster(); V = [new T.Vector3(), new T.Vector3()]; }
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz); if (L < 1e-3) return null;
    V[0].set(a[0], a[1], a[2]); V[1].set(dx / L, dy / L, dz / L); RC.set(V[0], V[1]); RC.near = opt.near || 0; RC.far = L - (opt.back || 0);
    const objs = [], x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), z0 = Math.min(a[2], b[2]), z1 = Math.max(a[2], b[2]);
    for (const c of G.world.cells.values()) { if (c.x1 + 30 < x0 || c.x0 - 30 > x1 || c.z1 + 30 < z0 || c.z0 - 30 > z1) continue; for (const m of c.meshes || []) if (m.name !== 'water' && (!opt.names || opt.names.includes(m.name))) objs.push(m); }
    if ((!opt.names || opt.names.includes('plateau')) && G.plateau && G.plateau.group) G.plateau.group.traverse((o) => { if (o.isMesh && o.visible) objs.push(o); });
    let best = null; const hs = [];
    for (const o of objs) { hs.length = 0; const s0 = o.material.side; try { o.raycast(RC, hs); } catch (e) { continue; } for (const h of hs) { if (best && h.distance >= best.d) continue; let nm = o.name || 'plateau', cell = null;
      if (nm === 'ground' || nm === 'roads') { cell = [...G.world.cells.values()].find((c) => c.meshes && c.meshes.includes(o)); if (cell && cut(cell, h.point.x, h.point.z) < 0) continue; }
      best = { d: h.distance, L, name: nm, x: +h.point.x.toFixed(2), y: +h.point.y.toFixed(2), z: +h.point.z.toFixed(2) }; } }
    return best;
  };
  // ------------------------------------------------------------------ routes over the map's ways in the loaded cells
  const OK = { minor: 1, tertiary: 1, secondary: 1, primary: 1, trunk: 1, service: 1, path: 1 };
  const graph = (opt = {}) => {
    const W = window.__tw.world, N = new Map(), key = (x, z) => Math.round(x * 5) + ',' + Math.round(z * 5);
    const node = (x, z) => { const k = key(x, z); let n = N.get(k); if (!n) N.set(k, n = { x, z, e: [], k }); return n; };
    // all pieces as segments; they are cut where they meet (the map's lines do not always share a vertex at a junction)
    const G = 16, grid = new Map(), segs = [];
    for (const c of W.cells.values()) for (const r of c.roads) {
      if ((r.tunnel && (r.len > 120 || r.cls === 'path')) || r.elev || !OK[r.cls] || r.sub === 'platform' || (opt.noPath && r.cls === 'path') || (opt.only && !opt.only.includes(r.cls))) continue;
      const p = r.pts, n = p.length >> 1;
      for (let i = 0; i + 1 < n; i++) { const S = { ax: p[i * 2], az: p[i * 2 + 1], bx: p[i * 2 + 2], bz: p[i * 2 + 3], r, t: [0, 1], end: (i === 0 ? 1 : 0) | (i === n - 2 ? 2 : 0), up: !!(r.on && r.on[i]) }; if (Math.hypot(S.bx - S.ax, S.bz - S.az) < 1e-3) continue; const k = segs.length; segs.push(S);
        for (let gx = Math.floor((Math.min(S.ax, S.bx) - 2) / G); gx <= Math.floor((Math.max(S.ax, S.bx) + 2) / G); gx++) for (let gz = Math.floor((Math.min(S.az, S.bz) - 2) / G); gz <= Math.floor((Math.max(S.az, S.bz) + 2) / G); gz++) { const q = gx * 100003 + gz; (grid.get(q) || grid.set(q, []).get(q)).push(k); } }
    }
    const seen = new Set();
    for (const L of grid.values()) for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const a = L[i], b = L[j], id = Math.min(a, b) * 1e6 + Math.max(a, b); if (seen.has(id)) continue; seen.add(id);
      const A = segs[a], B0 = segs[b]; if (A.r === B0.r) continue;
      const ax = A.bx - A.ax, az = A.bz - A.az, bx = B0.bx - B0.ax, bz = B0.bz - B0.az, k = ax * bz - az * bx;
      if (Math.abs(k) > 1e-6 && A.up === B0.up) { const u = ((B0.ax - A.ax) * bz - (B0.az - A.az) * bx) / k, v = ((B0.ax - A.ax) * az - (B0.az - A.az) * ax) / k; if (u > 0 && u < 1 && v > 0 && v < 1) { A.t.push(u); B0.t.push(v); A.x = B0.x = 1; continue; } }
      // the end of one on the other
      for (const [P, Q] of [[A, B0], [B0, A]]) for (const e of [1, 2]) { if (!(P.end & e)) continue; const x = e === 1 ? P.ax : P.bx, z = e === 1 ? P.az : P.bz, qx = Q.bx - Q.ax, qz = Q.bz - Q.az, t = ((x - Q.ax) * qx + (z - Q.az) * qz) / (qx * qx + qz * qz); for (const f of [1, 2]) if (Q.end & f) { const ex = f === 1 ? Q.ax : Q.bx, ez = f === 1 ? Q.az : Q.bz, dd = Math.hypot(ex - x, ez - z); if (dd < 1.3 && dd > 0.01) (P.j || (P.j = [])).push([x, z, ex, ez]); } if (t <= 0 || t >= 1) continue; const d = Math.hypot(Q.ax + qx * t - x, Q.az + qz * t - z); if (d < 1.2) { Q.t.push(t); (P.j || (P.j = [])).push([x, z, Q.ax + qx * t, Q.az + qz * t]); } }
    }
    for (const S of segs) {
      const r = S.r, w = (r.cls === 'path' || r.cls === 'service') ? (opt.pathCost || 1.4) : 1, st = /steps/.test(r.sub || '') ? 3 : 1, T = [...new Set(S.t)].sort((p, q) => p - q);
      for (let i = 0; i + 1 < T.length; i++) { const a = node(S.ax + (S.bx - S.ax) * T[i], S.az + (S.bz - S.az) * T[i]), b = node(S.ax + (S.bx - S.ax) * T[i + 1], S.az + (S.bz - S.az) * T[i + 1]); if (a === b) continue; const e = { r, l: Math.hypot(b.x - a.x, b.z - a.z) * w * st }; a.e.push([b, e]); b.e.push([a, e]); }
      if (S.j) for (const [x, z, qx, qz] of S.j) { const a = node(x, z), b = node(qx, qz); if (a !== b) { const e = { r, l: 0.5 }; a.e.push([b, e]); b.e.push([a, e]); } }
    }
    return N;
  };
  const route = (from, to, opt) => {
    const N = graph(opt), list = [...N.values()], near = (x, z) => { let b = null, bd = Infinity; for (const n of list) { if (!n.e.length) continue; const d = Math.hypot(n.x - x, n.z - z); if (d < bd) { bd = d; b = n; } } return b; };
    const s = near(from.x, from.z), t = near(to.x, to.z); if (!s || !t) return null;
    const D = new Map([[s, 0]]), P = new Map(), Q = [[0, s]], done = new Set();
    while (Q.length) {
      let m = 0; for (let i = 1; i < Q.length; i++) if (Q[i][0] < Q[m][0]) m = i; const [d, n] = Q[m]; Q[m] = Q[Q.length - 1]; Q.pop(); if (done.has(n)) continue; done.add(n); if (n === t) break;
      for (const [o, e] of n.e) { const v = d + e.l; if (v < (D.get(o) ?? Infinity)) { D.set(o, v); P.set(o, [n, e]); Q.push([v, o]); } }
    }
    if (!D.has(t)) return { miss: true, end: [s.x, s.z, t.x, t.z] };
    const out = []; let n = t; while (n) { const p = P.get(n); out.push({ x: n.x, z: n.z, r: p ? p[1].r : null }); n = p ? p[0] : null; }
    out.reverse(); for (let i = 0; i < out.length; i++) if (!out[i].r) out[i].r = out[i + 1] ? out[i + 1].r : null;
    return { pts: out, len: D.get(t) };
  };
  // fences that stand across the centre line of a street or path, at the level of that street
  const fenceCross = () => {
    const W = window.__tw.world, out = [], ways = [];
    for (const c of W.cells.values()) for (const r of c.roads) { if (r.tunnel || r.elev || !OK[r.cls] || r.sub === 'platform') continue; ways.push([r, c]); }
    for (const c of W.cells.values()) for (const f of c.fences) {
      const p = f.pts, y = f.y; if (!p || p.length < 4 || !y) continue;
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); z0 = Math.min(z0, p[i + 1]); z1 = Math.max(z1, p[i + 1]); }
      for (const [r, rc] of ways) {
        if (r.x1 < x0 || r.x0 > x1 || r.z1 < z0 || r.z0 > z1) continue;
        const q = r.pts;
        for (let i = 0; i + 3 < p.length; i += 2) for (let j = 0; j + 3 < q.length; j += 2) {
          const ax = p[i], az = p[i + 1], bx = p[i + 2] - ax, bz = p[i + 3] - az, cx = q[j], cz = q[j + 1], dx = q[j + 2] - cx, dz = q[j + 3] - cz, k = bx * dz - bz * dx; if (Math.abs(k) < 1e-9) continue;
          const u = ((cx - ax) * dz - (cz - az) * dx) / k, v = ((cx - ax) * bz - (cz - az) * bx) / k; if (u < 0 || u > 1 || v < 0 || v > 1) continue;
          const x = ax + bx * u, z = az + bz * u, fy = y[i / 2] + (y[i / 2 + 1] - y[i / 2]) * u, ry = r.ey && r.on && r.on[j / 2] ? r.ey[j / 2] : W.terrainY(x, z);
          if (Math.abs(fy - ry) > 1.2) continue;
          let ty = NaN, td = 9; for (const cc of W.cells.values()) for (const t of cc.roads) { if (!t.line || !(t.cls === 'rail' || t.cls === 'transit')) continue; const L = t.line; for (let m = 0; m + 1 < L.y.length; m++) { const px = L.pts[m * 2], pz = L.pts[m * 2 + 1], ex = L.pts[m * 2 + 2] - px, ez = L.pts[m * 2 + 3] - pz, l = ex * ex + ez * ez || 1; let g = ((x - px) * ex + (z - pz) * ez) / l; g = Math.max(0, Math.min(1, g)); const d = Math.hypot(px + ex * g - x, pz + ez * g - z); if (d < td) { td = d; ty = L.y[m] + (L.y[m + 1] - L.y[m]) * g; } } }
          out.push({ x: +x.toFixed(1), z: +z.toFixed(1), cls: r.cls, name: r.name || r.sub || '', w: +(+r.width).toFixed(1), bridge: !!r.bridge, fence: +fy.toFixed(2), street: +ry.toFixed(2), track: ty === ty ? +ty.toFixed(2) : null, td: +td.toFixed(1), di: f.di, on: f.on ? f.on.length : 0 });
        }
      }
    }
    const L = []; for (const o of out) if (!L.some((q) => q.name === o.name && q.cls === o.cls && Math.hypot(q.x - o.x, q.z - o.z) < 1.5)) L.push(o);
    return L;
  };
  // tracks that pass over a street with less room than a person needs (drawn slab), or through it
  const lowTracks = () => {
    const W = window.__tw.world, out = [], ways = [];
    for (const c of W.cells.values()) for (const r of c.roads) { if (r.tunnel || r.elev || !OK[r.cls] || r.sub === 'platform') continue; ways.push(r); }
    for (const c of W.cells.values()) for (const t of c.roads) { const L = t.line; if (!L || !(t.cls === 'rail' || t.cls === 'transit') || t.tunnel || t.sub === 'tram') continue; const p = L.pts;
      for (let i = 0; i + 1 < L.y.length; i++) { const ax = p[i * 2], az = p[i * 2 + 1], bx = p[i * 2 + 2] - ax, bz = p[i * 2 + 3] - az, x0 = Math.min(ax, ax + bx), x1 = Math.max(ax, ax + bx), z0 = Math.min(az, az + bz), z1 = Math.max(az, az + bz);
        for (const r of ways) { if (r.x1 < x0 || r.x0 > x1 || r.z1 < z0 || r.z0 > z1) continue; const q = r.pts;
          for (let j = 0; j + 3 < q.length; j += 2) { const cx = q[j], cz = q[j + 1], dx = q[j + 2] - cx, dz = q[j + 3] - cz, k = bx * dz - bz * dx; if (Math.abs(k) < 1e-9) continue; const u = ((cx - ax) * dz - (cz - az) * dx) / k, v = ((cx - ax) * bz - (cz - az) * bx) / k; if (u < 0 || u > 1 || v < 0 || v > 1) continue;
            const x = ax + bx * u, z = az + bz * u, ty = L.y[i] + (L.y[i + 1] - L.y[i]) * u, ry = r.ey && r.on && r.on[j / 2] ? r.ey[j / 2] : W.terrainY(x, z), dy = ty - ry; if (dy > 0.4 && dy < 2.75) out.push({ x: +x.toFixed(1), z: +z.toFixed(1), cls: r.cls, name: r.name || r.sub || '', street: +ry.toFixed(2), track: +ty.toFixed(2), dy: +dy.toFixed(2) }); } } } }
    const M = []; for (const o of out.sort((a, b) => a.dy - b.dy)) if (!M.some((q) => q.name === o.name && q.cls === o.cls && Math.hypot(q.x - o.x, q.z - o.z) < 14)) M.push(o); return M;
  };
  return { index, cut, layers, top, seg, graph, route, fenceCross, lowTracks };
})();
