// runs in the page. window.__measure(opt) -> result for the place (cx, cz)
window.__measure = async function (opt) {
  const T0 = performance.now(), G = window.__tw, W = G.world, PL = G.plateau, R = opt.R || 150, RES = 1, cx = opt.x, cz = opt.z, N = Math.round(2 * R / RES), X0 = cx - R, Z0 = cz - R, BST = 12;
  const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;
  G.scene.updateMatrixWorld(true);
  // ---- columns: surfaces (sloped or level) and walls, as linked lists
  const mk = (cap) => ({ n: 0, cap, next: new Int32Array(cap), a: new Float32Array(cap), b: new Float32Array(cap), obj: new Int32Array(cap), up: new Int8Array(cap) });
  const S = mk(1 << 20), V = mk(1 << 19), hS = new Int32Array(N * N).fill(-1), hV = new Int32Array(N * N).fill(-1);
  const grow = (L) => { L.cap *= 2; for (const k of ['next', 'a', 'b', 'obj', 'up']) { const o = L[k], n = new o.constructor(L.cap); n.set(o); L[k] = n; } };
  const push = (L, H, q, a, b, obj, up) => { if (L.n === L.cap) grow(L); const i = L.n++; L.next[i] = H[q]; H[q] = i; L.a[i] = a; L.b[i] = b; L.obj[i] = obj; L.up[i] = up; };
  let liner = false; const O = [];         // objects
  const add = (o) => { o.lo = Infinity; o.hi = -Infinity; o.aUp = 0; O.push(o); return O.length - 1; };
  const tri = (ax, ay, az, bx, by, bz, cx, cy, cz, obj, mask) => {
    const o = O[obj], mn = Math.min(ay, by, cy), mx = Math.max(ay, by, cy);
    if (mn < o.lo) o.lo = mn; if (mx > o.hi) o.hi = mx;
    const x0 = Math.min(ax, bx, cx), x1 = Math.max(ax, bx, cx), z0 = Math.min(az, bz, cz), z1 = Math.max(az, bz, cz);
    if (x1 < X0 || x0 > X0 + 2 * R || z1 < Z0 || z0 > Z0 + 2 * R) return;
    const ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az), nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay), nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax), nl = Math.sqrt(nx * nx + ny * ny + nz * nz);
    if (nl < 1e-9) return;
    if (Math.abs(ny) > nl * 0.02) {
      const den = ny;               // = cross in xz (sign: up)
      const c0 = Math.max(0, Math.ceil((x0 - X0) / RES - 0.5)), c1 = Math.min(N - 1, Math.floor((x1 - X0) / RES - 0.5)), q0 = Math.max(0, Math.ceil((z0 - Z0) / RES - 0.5)), q1 = Math.min(N - 1, Math.floor((z1 - Z0) / RES - 0.5));
      for (let r = q0; r <= q1; r++) { const z = Z0 + (r + 0.5) * RES; for (let c = c0; c <= c1; c++) { const x = X0 + (c + 0.5) * RES;
        const w0 = ((bz - z) * (cx - x) - (bx - x) * (cz - z)) / den, w1 = ((cz - z) * (ax - x) - (cx - x) * (az - z)) / den, w2 = 1 - w0 - w1;
        if (w0 < -1e-7 || w1 < -1e-7 || w2 < -1e-7) continue;
        if (mask && mask(x, z)) continue;
        const y = w0 * ay + w1 * by + w2 * cy; push(S, hS, r * N + c, y, y, obj, ny > 0 ? 1 : liner ? -2 : -1);
        if (ny > 0) o.aUp++;
      } }
    }
    if (Math.abs(ny) < nl * 0.35) {   // a wall: its trace on the grid
      const L = Math.max(Math.abs(x1 - x0), Math.abs(z1 - z0)), n = Math.max(1, Math.ceil(L / (RES * 0.5))), alongX = x1 - x0 >= z1 - z0;
      let last = -1;
      for (let k = 0; k < n; k++) {
        const f = (k + 0.5) / n, s = alongX ? x0 + (x1 - x0) * f : z0 + (z1 - z0) * f;
        let lo = Infinity, hi = -Infinity, ot = 0, on = 0;
        const E = (px, py, pz, qx, qy, qz) => { const p = alongX ? px : pz, q = alongX ? qx : qz; if ((p - s) * (q - s) > 0 || p === q) return; const t = (s - p) / (q - p), y = py + (qy - py) * t; if (y < lo) lo = y; if (y > hi) hi = y; ot += alongX ? pz + (qz - pz) * t : px + (qx - px) * t; on++; };
        if (L < 0.05) { lo = mn; hi = mx; ot = alongX ? az : ax; on = 1; } else { E(ax, ay, az, bx, by, bz); E(bx, by, bz, cx, cy, cz); E(cx, cy, cz, ax, ay, az); }
        if (!on || hi - lo < 0.02) continue;
        const other = ot / on, x = alongX ? s : other, z = alongX ? other : s, c = Math.floor((x - X0) / RES), r = Math.floor((z - Z0) / RES);
        if (c < 0 || r < 0 || c >= N || r >= N) continue;
        push(V, hV, r * N + c, lo, hi, obj, 0);
      }
    }
  };
  const vis = (m) => { let a = m; while (a) { if (!a.visible) return false; if (a === G.scene) return true; a = a.parent; } return false; };
  const mesh = (m, objOf, mask, from, to) => {   // objOf(vertex index, triangle start) -> object number or -1
    const g = m.geometry, P = g.attributes.position.array, I = g.index ? g.index.array : null, e = m.matrixWorld.elements, dr = g.drawRange;
    const n = I ? I.length : P.length / 3; let a0 = Math.max(from || 0, dr.start), a1 = Math.min(to === undefined ? n : to, dr.count === Infinity ? n : dr.start + dr.count);
    const tx = e[12], ty = e[13], tz = e[14], id = Math.abs(e[0] - 1) < 1e-6 && Math.abs(e[10] - 1) < 1e-6 && Math.abs(e[5] - 1) < 1e-6;
    const px = (v) => id ? P[v * 3] + tx : e[0] * P[v * 3] + e[4] * P[v * 3 + 1] + e[8] * P[v * 3 + 2] + tx, py = (v) => id ? P[v * 3 + 1] + ty : e[1] * P[v * 3] + e[5] * P[v * 3 + 1] + e[9] * P[v * 3 + 2] + ty, pz = (v) => id ? P[v * 3 + 2] + tz : e[2] * P[v * 3] + e[6] * P[v * 3 + 1] + e[10] * P[v * 3 + 2] + tz;
    for (let i = a0; i + 2 < a1; i += 3) {
      const a = I ? I[i] : i, b = I ? I[i + 1] : i + 1, c = I ? I[i + 2] : i + 2;
      if (a === b && b === c) continue;
      const o = objOf(a, i); if (o < 0) continue;
      tri(px(a), py(a), pz(a), px(b), py(b), pz(b), px(c), py(c), pz(c), o, mask);
    }
  };
  // ---- the map cells
  const cellsIn = [...W.cells.values()].filter((c) => c.x1 > X0 - 20 && c.x0 < X0 + 2 * R + 20 && c.z1 > Z0 - 20 && c.z0 < Z0 + 2 * R + 20);
  const maskOf = (cell) => {
    const m = cell.cutMat; if (!m || !m.cut.tex.value) return null;
    const im = m.cut.tex.value.image, D = im.data, w = im.width, mp = m.cut.map.value;
    return (x, z) => { const u = ((x - cell.ox) * mp.x + mp.z) * w - 0.5, v = ((z - cell.oz) * mp.y + mp.w) * w - 0.5, c = Math.max(0, Math.min(w - 1, Math.round(u))), r = Math.max(0, Math.min(w - 1, Math.round(v))); return D[r * w + c] < 128; };
  };
  const cellNo = new Map();
  for (const cell of cellsIn) {
    const mask = maskOf(cell), id = {};
    for (const m of cell.meshes || []) {
      if (m === cell.bldMesh || !vis(m)) continue;
      const o = id[m.name] = add({ k: m.name, cell });
      mesh(m, () => o, m.name === 'ground' || m.name === 'roads' ? mask : null);
    }
    cellNo.set(cell, id);
    if (cell.bldMesh) for (const b of cell.buildings) {
      if (b.hidden || b._i1 === b._i0 || b.cx + b.rad < X0 || b.cx - b.rad > X0 + 2 * R || b.cz + b.rad < Z0 || b.cz - b.rad > Z0 + 2 * R) continue;
      const o = add({ k: 'gen', b }); mesh(cell.bldMesh, () => o, null, b._i0, b._i1);
    }
  }
  const tGround = performance.now();
  // ---- the real models
  for (const t of PL._shown) {
    const h = t.hm; if (h.x1 < X0 || h.x0 > X0 + 2 * R || h.z1 < Z0 || h.z0 > Z0 + 2 * R || !t.group.parent) continue;
    const nb = t.bld.length / BST, no = new Int32Array(nb).fill(-1), B = t.bld;
    for (let i = 0; i < nb; i++) { const o = i * BST; if (B[o + 2] < X0 || B[o] > X0 + 2 * R || B[o + 3] < Z0 || B[o + 1] > Z0 + 2 * R) continue; no[i] = add({ k: 'real', t, i, cv: t.cv ? t.cv[i] : -1 }); }
    let sk = -1;
    for (let k = 0; k < t.meshes.length; k++) { const m = t.meshes[k], bid = t.bids[k]; if (!vis(m)) continue; mesh(m, (v) => { const b = bid[v]; if (b < nb) return no[b]; if (sk < 0) sk = add({ k: 'skirt', t }); return sk; }); }
    if (t.liner && vis(t.liner)) {   // the ceilings and walls of cuts, in the order of _line
      const own = []; for (const [i, C] of t.cut) if (C.plan) { let n = C.close.length; for (let j = 0; j < C.ceil.length; j += 2) n += (C.ceil[j].length - 2) * 3; if (C.nv >= 0) n = C.nv; own.push([n, i]); }
      for (const [i, C] of t.cut) for (const g of [C.roof && C.roof.geo, C.lid]) if (g) own.push([g.pos.length / 3, i]);   // (posts, beams and columns: they follow the cuts)
      let at = 0, p = 0; const ends = own.map(([n, i]) => (at += n, [at, i]));
      liner = true; mesh(t.liner, (v) => { while (p < ends.length && v >= ends[p][0]) p++; return p < ends.length ? no[ends[p][1]] : -1; }); liner = false;
    }
  }
  const tReal = performance.now();
  // the landmark bridges are meshes of their own, outside the cells
  if (G.structures) for (const e of G.structures.items.values()) { const m = e.mesh; if (!m || !vis(m)) continue; const o = add({ k: 'landmark', lm: e.item.key }); mesh(m, () => o); }
  // ---- props: one object per thing
  const KN = ['', 'signal', 'lamp', 'pole', 'vending', 'sign', 'tree', 'pylon', 'rail', 'hedge', 'wall'];
  const props = [];
  G.props.recs.forEach((rec) => {
    const c = rec.cell; if (c.x1 < X0 || c.x0 > X0 + 2 * R || c.z1 < Z0 || c.z0 > Z0 + 2 * R || !rec.items) return;
    const it = rec.items;
    for (let q = 0; q < it.length; q += 11) {
      const x = it[q + 1], z = it[q + 2]; if (x < X0 + 1 || x > X0 + 2 * R - 1 || z < Z0 + 1 || z > Z0 + 2 * R - 1) continue;
      let lo = Infinity, hi = -Infinity, sx = 0, sz = 0, n = 0, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      for (const [m, a, b] of [[rec.solid, it[q + 5], it[q + 6]], [rec.boards, it[q + 9], it[q + 10]]]) { if (!m) continue; const P = m.geometry.attributes.position.array, tx = m.matrixWorld.elements[12], ty = m.matrixWorld.elements[13], tz = m.matrixWorld.elements[14]; for (let v = a; v < b; v++) { const y = P[v * 3 + 1] + ty, vx = P[v * 3] + tx, vz = P[v * 3 + 2] + tz; if (y < lo) lo = y; if (y > hi) hi = y; sx += vx; sz += vz; n++; if (vx < x0) x0 = vx; if (vx > x1) x1 = vx; if (vz < z0) z0 = vz; if (vz > z1) z1 = vz; } }
      if (n) props.push({ kind: KN[it[q]], x, z, foot: it[q + 3], base: it[q + 4], lo, hi, mx: sx / n, mz: sz / n, w: Math.max(x1 - x0, z1 - z0), solid: it[q + 6] > it[q + 5] });
    }
  });
  G.props.pylons.forEach((p) => { if (p.group && p.x > X0 && p.x < X0 + 2 * R && p.z > Z0 && p.z < Z0 + 2 * R) props.push({ kind: p.wall ? 'station-board' : 'pylon', x: p.x, z: p.z, foot: p.y, base: NaN, lo: p.y - 0.1, hi: p.y + 3, mx: p.x, mz: p.z, w: 1, solid: true }); });

  // ---- ground
  const ter = new Float32Array(N * N), at = (r, c) => r * N + c;
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) ter[at(r, c)] = W.terrainY(X0 + c + 0.5, Z0 + r + 0.5);
  const isB = (o) => o.k === 'gen' || o.k === 'real';
  const name = (o) => o.k === 'real' ? 'real' + o.cv : o.k;
  const wid = (o) => o.k === 'real' ? o.t.key + '#' + o.i : o.k === 'gen' ? 'gen@' + Math.round(o.b.cx) + ',' + Math.round(o.b.cz) : o.k;
  const tmp = [];
  const col = (q) => { tmp.length = 0; for (let i = hS[q]; i >= 0; i = S.next[i]) tmp.push(i); tmp.sort((a, b) => S.a[a] - S.a[b]); return tmp; };
  const out = { place: opt.id, x: r1(cx), z: r1(cz), y: r1(W.terrainY(cx, cz)), n: { real: 0, gen: 0, props: props.length, tri: S.n, cells: cellsIn.length } };
  for (const o of O) { if (o.k === 'real' && o.aUp) out.n.real++; if (o.k === 'gen' && o.aUp) out.n.gen++; }

  // ---- (a) plates: the lowest thing above the ground whose underside is seen
  const und = new Int32Array(N * N).fill(-1), uy = new Float32Array(N * N), uth = new Float32Array(N * N);
  const holes = [], holeCells = new Uint8Array(N * N);
  let nHole = 0; const masks = new Map(); const bank = (x, z) => { const c = W._cellAt(x, z); if (!c || !(c.opening || c.cutMat)) return false; let m = masks.get(c); if (m === undefined) masks.set(c, m = maskOf(c)); return !!m && m(x, z); };
  for (let q = 0; q < N * N; q++) {
    const L = col(q), g = ter[q]; let gs = -Infinity, near = Infinity;
    for (const i of L) { const o = O[S.obj[i]]; if (S.up[i] > 0 && (o.k === 'ground' || o.k === 'roads' || o.k === 'elevated' || o.k === 'water')) { gs = Math.max(gs, S.a[i]); near = Math.min(near, Math.abs(S.a[i] - g)); } }
    if (gs === -Infinity) { holeCells[q] = 1; nHole++; } else if (near > 0.5) { const x = X0 + q % N + 0.5, z = Z0 + Math.floor(q / N) + 0.5; if (!W._wetAt(x, z) && !bank(x, z)) holeCells[q] = 2; }
    // (closed solids: what has an unmatched floor below is seen from inside; two faces of one model in one place close each other)
    const lv = new Map(); let j = 0;
    for (; j < L.length; j++) {
      const i = L[j], m = S.obj[i], u = S.up[i], ceil = u === -2;
      if (u === 1 && lv.get(m) > 0) lv.set(m, lv.get(m) - 1);
      if (S.a[i] < g + 1.5) { if (u === -1) lv.set(m, (lv.get(m) || 0) + 1); continue; }
      if (ceil) break;
      if (u === -1) { if (lv.get(m) > 0 && O[m].cv !== 2) { lv.set(m, lv.get(m) + 1); continue; } let shut = false; for (let k = j + 1; k < L.length && S.a[L[k]] - S.a[i] < 0.12; k++) if (S.obj[L[k]] === m && S.up[L[k]] === 1) shut = true; for (let k = j - 1; k >= 0 && S.a[i] - S.a[L[k]] < 0.12; k--) if (S.obj[L[k]] === m && S.up[L[k]] === 1) shut = true; if (shut && O[m].cv !== 2) { lv.set(m, 1); continue; } }
      break;
    }
    // inside a closed building? (its roof is the first thing above) → no plate, except where a model has been opened
    if (j < L.length) {
      const i = L[j], o = O[S.obj[i]];
      if (S.up[i] < 0 || (o.k === 'real' && o.cv === 2)) {
        und[q] = S.obj[i]; uy[q] = S.a[i] - g; let th = 0; for (let k = j + 1; k < L.length; k++) if (S.obj[L[k]] === S.obj[i] && S.up[L[k]] > 0) { th = S.a[L[k]] - S.a[i]; break; } uth[q] = S.up[i] > 0 ? 0 : th;
      }
    }
  }
  const lab = new Int32Array(N * N).fill(-1), plates = [], stack = [];
  for (let q = 0; q < N * N; q++) {
    if (und[q] < 0 || lab[q] >= 0) continue;
    const id = plates.length, o = und[q], cells = []; stack.push(q); lab[q] = id;
    while (stack.length) { const p = stack.pop(), c = p % N, r = (p - c) / N; cells.push(p); for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { const rr = r + dr, cc = c + dc; if (rr < 0 || cc < 0 || rr >= N || cc >= N) continue; const u = rr * N + cc; if (und[u] === o && lab[u] < 0) { lab[u] = id; stack.push(u); } } }
    plates.push({ o, cells });
  }
  const P = [];
  for (const p of plates) {
    if (p.cells.length < 4) continue;
    const o = O[p.o], seen = new Set(), sup = [], os = []; let mx = 0, mz = 0, x0 = N, x1 = 0, z0 = N, z1 = 0, edge = false;
    const ys = [], th = [];
    for (const q of p.cells) { const c = q % N, r = (q - c) / N; mx += c; mz += r; if (c < x0) x0 = c; if (c > x1) x1 = c; if (r < z0) z0 = r; if (r > z1) z1 = r; if (!c || !r || c === N - 1 || r === N - 1) edge = true; ys.push(uy[q]); if (uth[q]) th.push(uth[q]);
      for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) { const rr = r + dr, cc = c + dc; if (rr < 0 || cc < 0 || rr >= N || cc >= N) continue; const u = rr * N + cc; if (seen.has(u)) continue; seen.add(u);
        const need = ter[q] + uy[q] - 1.2, ob = new Map();
        for (let i = hV[u]; i >= 0; i = V.next[i]) { const m = V.obj[i], e = ob.get(m) || [Infinity, -Infinity]; e[0] = Math.min(e[0], V.a[i]); e[1] = Math.max(e[1], V.b[i]); ob.set(m, e); }
        let own = false, oth = false;
        // (foundation walls belong to the wall above them)
        let sl = Infinity; for (const [m, e] of ob) if (O[m].k === 'skirt') sl = Math.min(sl, e[0]);
        const fl = []; for (let i = hS[u]; i >= 0; i = S.next[i]) if (S.up[i] > 0 && O[S.obj[i]].k === 'elevated') fl.push(S.a[i]);   // (what stands on a deck or a raised platform is carried by it)
        for (const [m, e] of ob) if (O[m].k !== 'skirt' && (Math.min(e[0], sl) < ter[u] + 0.7 || fl.some((y) => Math.abs(e[0] - y) < 0.8)) && e[1] > need) { if (m === p.o) own = true; else oth = true; }
        if (own) sup.push(u); else if (oth) os.push(u);
      } }
    ys.sort((a, b) => a - b); th.sort((a, b) => a - b);
    const all = sup.concat(os); let far = 0;
    if (all.length) { const st = Math.max(1, Math.floor(p.cells.length / 300)), s2 = Math.max(1, Math.floor(all.length / 300)); for (let a = 0; a < p.cells.length; a += st) { const c = p.cells[a] % N, r = (p.cells[a] - c) / N; let d = 1e9; for (let b = 0; b < all.length; b += s2) { const cc = all[b] % N, rr = (all[b] - cc) / N, e = (c - cc) ** 2 + (r - rr) ** 2; if (e < d) d = e; } if (d > far) far = d; } far = Math.sqrt(far); } else far = -1;
    const n = p.cells.length, e = { by: name(o), id: wid(o), m2: n, x: r1(X0 + mx / n + 0.5), z: r1(Z0 + mz / n + 0.5), box: [x1 - x0 + 1, z1 - z0 + 1], h: [r1(ys[0]), r1(ys[n >> 1]), r1(ys[n - 1])], th: th.length ? r1(th[th.length >> 1]) : 0, own: sup.length, oth: os.length, far: r1(far), cut: edge };
    if (o.k === 'elevated') { let t = 0, w = 0, rl = 0; for (const q of p.cells) { const c = q % N, r = (q - c) / N; if (W._wetAt(X0 + c + 0.5, Z0 + r + 0.5)) w++; } e.wet = r2(w / n); }
    if (o.k === 'gen') { e.minH = r1(o.b.minH || 0); e.bh = r1(o.b.h); }
    if (n >= 8 || !all.length) P.push(e);
  }
  P.sort((a, b) => (b.own + b.oth ? 0 : 1e6) + b.m2 - (a.own + a.oth ? 0 : 1e6) - a.m2);
  out.plates = P.slice(0, 60); out.nPlates = P.length;

  // ---- (b) buildings: walls that end above the ground, sunk and buried ones
  const wallsOf = new Map();
  for (let q = 0; q < N * N; q++) {
    if (hV[q] < 0) continue;
    const ob = new Map(); let sl = Infinity;
    for (let i = hV[q]; i >= 0; i = V.next[i]) { const m = V.obj[i], k = O[m].k; if (k === 'skirt') { sl = Math.min(sl, V.a[i]); continue; } if (k !== 'gen' && k !== 'real') continue; const v = ob.get(m); if (v === undefined || V.a[i] < v) ob.set(m, V.a[i]); }
    for (const [m, lo0] of ob) {
      const lo = Math.min(lo0, sl), g = ter[q]; let free = true;
      for (let i = hS[q]; i >= 0; i = S.next[i]) if (S.obj[i] === m && S.a[i] < lo - 0.3) { free = false; break; }
      let w = wallsOf.get(m); if (!w) wallsOf.set(m, w = { n: 0, fl: 0, max: 0, x: 0, z: 0 });
      if (!free) continue;
      w.n++;
      if (lo > g + 0.4) {          // (the ground beside the wall can be the higher one)
        const c = q % N, r = (q - c) / N; let gh = g; for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) { const u = (r + dr) * N + c + dc; if (c + dc < 0 || c + dc >= N || r + dr < 0 || r + dr >= N) continue; if (ter[u] > gh) gh = ter[u]; for (let i = hV[u]; i >= 0; i = V.next[i]) if ((V.obj[i] === m || O[V.obj[i]].k === 'skirt') && V.a[i] < ter[u] + 0.4) gh = 1e9; }
        if (lo > gh + 0.4) { w.fl++; if (lo - g > w.max) { w.max = lo - g; w.x = X0 + c + 0.5; w.z = Z0 + r + 0.5; } }
      }
    }
  }
  const fl = []; for (const [m, w] of wallsOf) { const o = O[m]; if (o.k === 'real' && o.cv >= 2) continue; if (o.k === 'gen' && o.b.minH > 0.5) continue; if (w.fl >= 3 && w.fl > w.n * 0.1) fl.push({ by: name(o), id: wid(o), n: w.n, fl: w.fl, max: r1(w.max), x: r1(w.x), z: r1(w.z), own: r1(o.hi - o.lo) }); }
  fl.sort((a, b) => b.fl / b.n * Math.min(b.fl, 20) - a.fl / a.n * Math.min(a.fl, 20)); out.floating = fl.slice(0, 25); out.nFloating = fl.length;
  const top = new Map(); // object -> highest and mean height of its roof above the ground
  for (let q = 0; q < N * N; q++) for (let i = hS[q]; i >= 0; i = S.next[i]) { if (S.up[i] < 0) continue; const m = S.obj[i], k = O[m].k; if (k !== 'gen' && k !== 'real') continue; const d = S.a[i] - ter[q], e = top.get(m); if (!e) top.set(m, [d, 1, q, d]); else { if (d > e[0]) { e[0] = d; e[2] = q; } e[1]++; e[3] += d; } }
  const sunk = []; for (const [m, e] of top) { const o = O[m], own = o.hi - o.lo; if (e[1] < 9 || o.cv === 2 || own < 2.3 || e[0] > 1.7) continue; const c = e[2] % N, r = (e[2] - c) / N; sunk.push({ by: name(o), id: wid(o), top: r1(e[0]), mean: r1(e[3] / e[1]), own: r1(own), m2: e[1], x: r1(X0 + c + 0.5), z: r1(Z0 + r + 0.5) }); }
  sunk.sort((a, b) => a.top - b.top); out.sunk = sunk.slice(0, 25); out.nSunk = sunk.length;

  // ---- is a point (x, y, z) inside a building? the first building surface above it is a roof seen from inside
  const inside = (x, y, z) => { const c = Math.floor((x - X0) / RES), r = Math.floor((z - Z0) / RES); if (c < 0 || r < 0 || c >= N || r >= N) return null; let by = Infinity, bi = -1; for (let i = hS[r * N + c]; i >= 0; i = S.next[i]) { const k = O[S.obj[i]].k; if (k !== 'gen' && k !== 'real') continue; if (S.a[i] > y && S.a[i] < by) { by = S.a[i]; bi = i; } } if (bi < 0) return null; const o = O[S.obj[bi]]; return { in: S.up[bi] > 0 && !(o.k === 'real' && o.cv === 2), o, h: by - y }; };
  const wallNear = (x, z, y0, y1, reach) => { const c0 = Math.floor((x - X0) / RES), r0 = Math.floor((z - Z0) / RES); for (let dr = -reach; dr <= reach; dr++) for (let dc = -reach; dc <= reach; dc++) { const c = c0 + dc, r = r0 + dr; if (c < 0 || r < 0 || c >= N || r >= N) continue; for (let i = hV[r * N + c]; i >= 0; i = V.next[i]) { const k = O[V.obj[i]].k; if (k !== 'gen' && k !== 'real') continue; if (V.a[i] < y1 && V.b[i] > y0) return true; } } return false; };

  // ---- (c) buildings on tracks and carriageways; ways as [ax, ay, az, bx, by, bz, width, cls, id]
  const segs = [];
  for (const cell of cellsIn) for (const rd of cell.roads) {
    if (rd.tunnel || rd.sub === 'platform' || rd.sub === 'steps') continue;
    const p = rd.pts;
    for (let k = 0; k + 3 < p.length; k += 2) { const ax = p[k], az = p[k + 1], bx = p[k + 2], bz = p[k + 3]; if (Math.max(ax, bx) < X0 || Math.min(ax, bx) > X0 + 2 * R || Math.max(az, bz) < Z0 || Math.min(az, bz) > Z0 + 2 * R) continue; segs.push({ rd, ax, az, bx, bz, l: Math.hypot(bx - ax, bz - az), y0: rd.on && rd.on[k >> 1] ? rd.ey[k >> 1] : NaN, y1: rd.on && rd.on[k >> 1] ? rd.ey[(k >> 1) + 1] : NaN, w: rd.width, rail: rd.cls === 'rail' || rd.cls === 'transit', path: rd.cls === 'path' }); }
  }
  const block = new Map(), low = new Map();
  let nRail = 0, nRoad = 0;
  for (const s of segs) {
    if (s.path || s.l < 0.01) continue;
    const n = Math.max(1, Math.round(s.l / 2));
    for (let k = 0; k < n; k++) {
      const f = (k + 0.5) / n, x = s.ax + (s.bx - s.ax) * f, z = s.az + (s.bz - s.az) * f; if (x < X0 || z < Z0 || x > X0 + 2 * R || z > Z0 + 2 * R) continue;
      const ely = s.y0 === s.y0 ? s.y0 + (s.y1 - s.y0) * f : NaN, y = ely === ely ? ely : W.terrainY(x, z);
      if (!(y > -1e3)) continue;
      if (s.rail) nRail++; else nRoad++;
      const e = inside(x, y + 1.2, z); if (!e) continue;
      const M = e.in ? block : e.h + 1.2 < (s.rail ? 4.0 : 2.4) ? low : null; if (!M) continue;
      const key = wid(e.o) + '|' + (s.rail ? 'rail' : 'road'), v = M.get(key) || { on: s.rail ? 'rail' : 'road', cls: s.rd.cls, sub: s.rd.sub || '', cov: !!s.rd.covered, el: ely === ely ? 1 : 0, layer: s.rd.layer, by: name(e.o), id: wid(e.o), m: 0, x: 0, z: 0, up: 0, clr: 99 };
      v.m += s.l / n; v.x += x; v.z += z; v.up++; v.clr = Math.min(v.clr, e.h + 1.2); M.set(key, v);
    }
  }
  const fin = (M) => [...M.values()].filter((v) => v.m >= 3).map((v) => { v.x = r1(v.x / v.up); v.z = r1(v.z / v.up); v.m = r1(v.m); v.clr = r1(v.clr); delete v.up; return v; }).sort((a, b) => b.m - a.m);
  const bl = fin(block), lw = fin(low); out.block = bl.slice(0, 40); out.nBlock = bl.length; out.low = lw.slice(0, 20); out.nLow = lw.length; out.way = [nRail * 2, nRoad * 2];
  // ---- props
  const near = (x, z, y, rail) => { let b = Infinity, bs = null; for (const s of segs) { if (s.rail !== rail || s.path) continue; const ex = s.bx - s.ax, ez = s.bz - s.az, l2 = s.l * s.l || 1; let u = ((x - s.ax) * ex + (z - s.az) * ez) / l2; if (u < 0 || u > 1) continue; const d = Math.hypot(s.ax + ex * u - x, s.az + ez * u - z) - s.w / 2; if (d >= b) continue; const el = s.y0 === s.y0 ? s.y0 + (s.y1 - s.y0) * u : W.terrainY(x, z); if (Math.abs(el - y) > 2) continue; b = d; bs = s; } return [b, bs]; };
  const bad = {}; const rep = (what, p, v) => { (bad[what] || (bad[what] = [])).push([p.kind, r1(p.x), r1(p.z), r2(v)]); };
  for (const p of props) {
    const lin = p.kind === 'rail' || p.kind === 'hedge' || p.kind === 'wall', onB = p.base === p.base, g = W.groundY(p.x, p.z, onB ? p.base : W.terrainY(p.x, p.z));
    if (p.kind !== 'station-board' && p.lo > g + 0.4) { if (!(wallNear(p.mx, p.mz, p.lo, p.hi, 2)) && !(p.kind === 'signal' && props.some((o) => o !== p && o.lo < g + 0.4 && Math.abs(o.x - p.x) + Math.abs(o.z - p.z) < 0.5))) rep('float', p, p.lo - g); }
    if (p.hi < g) rep('buried', p, p.hi - g);
    if (p.kind === 'sign' && p.lo > g + 1.2 && !wallNear(p.mx, p.mz, p.lo, p.hi, 2)) rep('sign-no-wall', p, p.lo - g);
    if (p.kind === 'station-board' && !wallNear(p.x, p.z, p.foot + 1, p.foot + 6, 3)) rep('sign-no-wall', p, 0);
    if (lin || p.kind === 'sign' || p.kind === 'station-board') continue;
    const e = inside(p.x, g + 1.2, p.z); if (e && e.in && [[0.7, 0], [-0.7, 0], [0, 0.7], [0, -0.7]].every(([a, b]) => { const f = inside(p.x + a, g + 1.2, p.z + b); return f && f.in; })) rep('in-building', p, e.h + 1.2);
    if (p.kind === 'tree' && e && !e.in && g + 1.2 + e.h < p.hi - 0.8) rep('through-roof', p, e.h + 1.2);
    const [dr] = near(p.x, p.z, g, false), [dt] = near(p.x, p.z, g, true);
    if (dr < -0.35) rep('on-road', p, dr); if (dt < -0.2) rep('on-rail', p, dt);
    if (!onB && W._wetAt(p.x, p.z)) rep('in-water', p, 0);
  }
  out.props = {}; for (const k in bad) out.props[k] = { n: bad[k].length, at: bad[k].slice(0, 12) };

  // ---- traffic
  const tr = { checked: 0 }; const rt = (w, k, a, v) => { const e = tr[w] || (tr[w] = { n: 0, at: [] }); e.n++; if (e.at.length < 8) e.at.push([k, r1(a.x), r1(a.z), r2(v)]); };
  try {
    G.traffic.reset();
    for (let k = 0; k < 60; k++) { G.traffic.update(0.1); if (k % 20 !== 19) continue;
      for (const c of G.traffic.cars) if (c.st) { tr.checked++; const g = W.groundY(c.x, c.z, c.y + 0.3); const el = near(c.x, c.z, c.y, false); if (Math.abs(c.y - g) > 0.45 && !(el[1] && (el[1].rd.on || el[1].rd.bridge))) rt('car-off', 'car', c, c.y - g); const e = inside(c.x, c.y + 1, c.z); if (e && e.in) rt('car-in-building', name(e.o), c, e.h); }
      for (const p of G.traffic.peds) if (p.st) { tr.checked++; const g = W.groundY(p.x, p.z, p.gy + 0.3); if (Math.abs(p.gy - g) > 0.45) rt('ped-off', 'ped', p, p.gy - g); const e = inside(p.x, p.gy + 1, p.z); if (e && e.in) rt('ped-in-building', name(e.o), p, e.h); if (W._wetAt(p.x, p.z) && p.gy < W.terrainY(p.x, p.z) + 0.3 && !(g > W.terrainY(p.x, p.z) + 0.3)) rt('ped-in-water', 'ped', p, 0); }
    }
  } catch (e) { tr.err = e.message; }
  out.traffic = tr;

  // ---- (d) holes, and steps nobody drew
  const comp = (test, min) => { const seen = new Uint8Array(N * N), res = []; for (let q = 0; q < N * N; q++) { if (seen[q] || !test(q)) continue; stack.push(q); seen[q] = 1; let n = 0, mx = 0, mz = 0; while (stack.length) { const p = stack.pop(), c = p % N, r = (p - c) / N; n++; mx += c; mz += r; for (const [dr, dc] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) { const rr = r + dr, cc = c + dc; if (rr < 0 || cc < 0 || rr >= N || cc >= N) continue; const u = rr * N + cc; if (!seen[u] && test(u)) { seen[u] = 1; stack.push(u); } } } if (n >= min) res.push([n, r1(X0 + mx / n + 0.5), r1(Z0 + mz / n + 0.5)]); } return res.sort((a, b) => b[0] - a[0]); };
  const hl = comp((q) => holeCells[q] === 1, 2); out.holes = { n: hl.length, m2: hl.reduce((a, b) => a + b[0], 0), at: hl.slice(0, 10) };
  const gp = comp((q) => holeCells[q] === 2, 3); out.gap = { n: gp.length, m2: gp.reduce((a, b) => a + b[0], 0), at: gp.slice(0, 10) };
  const RS = Math.min(R, 100), M = RS * 4, F = new Float32Array(M * M), sx0 = cx - RS, sz0 = cz - RS;
  for (let r = 0; r < M; r++) for (let c = 0; c < M; c++) F[r * M + c] = W.terrainY(sx0 + (c + 0.5) / 2, sz0 + (r + 0.5) / 2);
  const st = new Map(); let nSt = 0;
  for (let r = 0; r + 1 < M; r++) for (let c = 0; c + 1 < M; c++) for (const [dr, dc] of [[0, 1], [1, 0]]) {
    const a = F[r * M + c], b = F[(r + dr) * M + c + dc], d = Math.abs(a - b); if (!(d > 0.6)) continue;
    const x = sx0 + (c + 0.5 + dc / 2) / 2, z = sz0 + (r + 0.5 + dr / 2) / 2, lo = Math.min(a, b), hi = Math.max(a, b);
    const c0 = Math.floor((x - X0) / RES), r0 = Math.floor((z - Z0) / RES); let drawn = false;
    for (let i1 = -1; i1 <= 1 && !drawn; i1++) for (let j1 = -1; j1 <= 1 && !drawn; j1++) { const cc = c0 + i1, rr = r0 + j1; if (cc < 0 || rr < 0 || cc >= N || rr >= N) continue; for (let i = hV[rr * N + cc]; i >= 0; i = V.next[i]) if (O[V.obj[i]].k !== 'ground' && O[V.obj[i]].k !== 'roads' && V.b[i] > lo + d * 0.5 && V.a[i] < hi - d * 0.4) { drawn = true; break; } }
    if (drawn || W._wetAt(x, z) || bank(x, z) || bank(x + 0.5, z) || bank(x - 0.5, z) || bank(x, z + 0.5) || bank(x, z - 0.5) || W.isBlocked(x, z, 0.3)) continue;
    nSt++; const k = Math.floor(x / 8) + ',' + Math.floor(z / 8), e = st.get(k) || [0, 0, 0, 0, 99]; if (e[0] % 8 === 0) for (const s of segs) { if (s.rail) continue; const ex = s.bx - s.ax, ez = s.bz - s.az; let u = ((x - s.ax) * ex + (z - s.az) * ez) / (s.l * s.l || 1); u = u < 0 ? 0 : u > 1 ? 1 : u; const d = Math.hypot(s.ax + ex * u - x, s.az + ez * u - z) - s.w / 2; if (d < e[4]) e[4] = d; } e[0]++; e[1] += x; e[2] += z; e[3] = Math.max(e[3], d); st.set(k, e);
  }
  out.steps = { n: nSt, at: [...st.values()].sort((a, b) => b[0] * b[3] - a[0] * a[3]).slice(0, 10).map((e) => [e[0], r1(e[1] / e[0]), r1(e[2] / e[0]), r1(e[3]), r1(e[4])]) };
  const T1 = performance.now(); out.ms = [Math.round(tGround - T0), Math.round(tReal - tGround), Math.round(T1 - tReal)];
  window.__last = { near, segs, O, S, V, hS, hV, ter, und, X0, Z0, N, inside };
  return out;
};
