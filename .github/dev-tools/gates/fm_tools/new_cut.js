  // How high building i of a tile is opened below. For a model that is cut, per way through it: the lowest and the highest
  // ground in it (lo, hi), and the height y0 up to which the model is taken away; for a roof that is opened as a whole the
  // same in C.lo, C.hi, C.y0. The clearance is measured from the ground, not from the floor of the model.
  // → true when anything has changed.
  _levels(t, i, C) {
    const h = t.hm, d = h.data, res = h.res, seat = t.seat ? t.seat[i] : 0, top = t.bld[i * BST + 4], H = [], out = { lo: 0, hi: 0 };
    let changed = false;
    this._gc = null;
    const look = (n, at) => {   // the ground under n cells (or 400 of them), and the heights of the model there
      let lo = Infinity, hi = -Infinity;
      H.length = 0;
      for (let j = 0, every = Math.max(1, Math.floor(n / 400)); j < n; j += every) {
        const p = at(j), c = p % h.nx, y = this._ground(h.x0 + (c + 0.5) * res, h.z0 + ((p - c) / h.nx + 0.5) * res), v = d[p] & 32767;
        if (y === y) { if (y < lo) lo = y; if (y > hi) hi = y; }
        if (v && v <= C.lim) H.push(v);
      }
      out.lo = lo < Infinity ? lo : seat; out.hi = hi > -Infinity ? hi : seat;
    };
    const set = (W, y0) => { if (!(Math.abs(y0 - W.y0) < 0.01 && Math.abs(out.lo - W.lo) < 0.01)) { W.y0 = y0; W.lo = out.lo; W.hi = out.hi; changed = true; } };
    if (!C.plan) {
      look(C.cells.length, (j) => C.cells[j]);
      set(C, clearance(seat + top - CANOPY_SLAB, out.hi, seat + top - out.hi < CANOPY_SHED_H));
      return changed;
    }
    const w = C.w, dx = w.x0 + t.ox - h.x0, dz = w.z0 + t.oz - h.z0;
    for (const W of C.plan.ways) {
      look(W.cells.length, (j) => { const q = W.cells[j], c = q % w.nx; return Math.min(h.nz - 1, Math.floor((dz + ((q - c) / w.nx + 0.5) * w.res) / res)) * h.nx + Math.min(h.nx - 1, Math.floor((dx + (c + 0.5) * w.res) / res)); });
      H.sort((a, b) => a - b);
      set(W, clearance(seat + (H.length ? (H[Math.floor(H.length * 0.1)] - 1) / 10 : top) - CANOPY_SLAB, out.hi, false));   // (its lower roofs there, but for odd corners)
    }
    return changed;
  }
  // opens building i of a tile below as a whole: its corners under the clearance height are raised to it (C.lifts: per mesh
  // the corners raised, with their heights above the floor of the model)
  _raise(t, i, C) {
    if (C.lifts) this._lower(t, i, C);
    const seat = t.seat ? t.seat[i] : 0, y0 = C.y0;
    C.lifts = [];
    for (let k = 0; k < t.meshes.length; k++) {
      const X = this._tris(t, k), pos = t.meshes[k].geometry.attributes.position, P = pos.array, ids = [];
      for (let u = X.off[i] * 3, e = X.off[i + 1] * 3; u < e; u++) {
        const f = X.list[(u / 3) | 0] * 3 + u % 3, v = X.I ? X.I[f] : f;
        if (P[v * 3 + 1] < y0) { ids.push(v, P[v * 3 + 1] - seat); P[v * 3 + 1] = y0; }
      }
      if (ids.length) { pos.needsUpdate = true; C.lifts.push(k, ids); }
    }
  }
  _lower(t, i, C) {
    const seat = t.seat ? t.seat[i] : 0, L = C.lifts;
    for (let q = 0; q < L.length; q += 2) {
      const pos = t.meshes[L[q]].geometry.attributes.position, P = pos.array, ids = L[q + 1];
      for (let j = 0; j < ids.length; j += 2) P[ids[j] * 3 + 1] = seat + ids[j + 1];
      pos.needsUpdate = true;
    }
    C.lifts = null;
  }
  // Cuts the ways through building i of a tile: whatever of its triangles lies inside a way (C.plan) and below its
  // clearance height is taken away. Works on the triangles as they came; the result (C.res: per mesh the triangles of
  // the building as they are now, and the new corners as mixtures of three old ones, so that photo coordinates and the
  // other attributes fit) goes into the meshes in _compile. What is over a way gets a ceiling (C.ceil: polygon, way),
  // what stands beside it a wall (C.close: [ax, az, bx, bz, bottom, top]×n), see _line.
  _cut(t, i, C) {
    const ways = C.plan.ways, seat = t.seat ? t.seat[i] : 0, res = new Map(), ceil = C.ceil = [], NONE = [];
    let top = -Infinity, x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const W of ways) { const b = W.box; if (W.y0 > top) top = W.y0; if (b[0] < x0) x0 = b[0]; if (b[1] < z0) z0 = b[1]; if (b[2] > x1) x1 = b[2]; if (b[3] > z1) z1 = b[3]; }
    // a corner: its place, and its share of the first two corners of the triangle it lies in
    const mix = (p, q, f) => ({ x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f, z: p.z + (q.z - p.z) * f, a: p.a + (q.a - p.a) * f, b: p.b + (q.b - p.b) * f });
    for (let k = 0; k < t.meshes.length; k++) {
      const X = this._tris(t, k), P = t.meshes[k].geometry.attributes.position.array, tris = [], fresh = [];
      let cut = false;
      for (let u = X.off[i]; u < X.off[i + 1]; u++) {
        const f = X.list[u] * 3, ia = X.I ? X.I[f] : f, ib = X.I ? X.I[f + 1] : f + 1, ic = X.I ? X.I[f + 2] : f + 2;
        const ax = P[ia * 3], ay = P[ia * 3 + 1], az = P[ia * 3 + 2], bx = P[ib * 3], by = P[ib * 3 + 1], bz = P[ib * 3 + 2], cx = P[ic * 3], cy = P[ic * 3 + 1], cz = P[ic * 3 + 2];
        const nx = (by - ay) * (cz - az) - (bz - az) * (cy - ay), ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az), nz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
        const nh = Math.sqrt(nx * nx + nz * nz), nl = Math.sqrt(nh * nh + ny * ny), wall = Math.abs(ny) <= nl * 0.35, y1 = Math.min(ay, by, cy), y2 = Math.max(ay, by, cy);
        let parts = null;
        if (nl > 1e-9 && Math.max(ax, bx, cx) > x0 && Math.min(ax, bx, cx) < x1 && Math.max(az, bz, cz) > z0 && Math.min(az, bz, cz) < z1 && (y1 < top || (!wall && ny > 0))) {
          const poly = [{ x: ax, y: ay, z: az, a: 1, b: 0 }, { x: bx, y: by, z: bz, a: 0, b: 1 }, { x: cx, y: cy, z: cz, a: 0, b: 0 }];
          if (wall) {
            const ux = nx / nh, uz = nz / nh, at = (p) => p.z * ux - p.x * uz, s0 = Math.min(at(poly[0]), at(poly[1]), at(poly[2])), s1 = Math.max(at(poly[0]), at(poly[1]), at(poly[2]));
            let rest = poly;
            for (const [from, to, q] of this._cutsOf(C, ux, uz, ((ax + bx + cx) * ux + (az + bz + cz) * uz) / 3)) {
              const y0 = ways[q].y0;
              if (to <= s0 + 0.005 || from >= s1 - 0.005 || y1 >= y0) continue;
              if (!parts) parts = [];
              if (from > s0) parts.push(clip(rest, (p) => from - at(p), mix));
              if (y2 > y0) parts.push(clip(clip(clip(rest, (p) => at(p) - from, mix), (p) => to - at(p), mix), (p) => p.y - y0, mix));
              rest = clip(rest, (p) => at(p) - to, mix);
            }
            if (parts) parts.push(rest);
          } else {
            let left = [poly], hit = false;
            for (let q = 0; q < ways.length; q++) {
              const W = ways[q], y0 = W.y0;
              if (y1 >= y0) { if (ny > 0) for (const p of left) split(W, p, (s) => ceil.push(s, q), null, mix); continue; }
              if (ny < 0 && y2 <= W.lo + 0.02) continue;   // its floor, in the ground
              let some = false;
              for (const p of left) if (split(W, p, () => {}, null, mix)) some = true;
              if (!some) continue;
              const next = [];
              for (const p of left) split(W, p, (s) => { const o = y2 > y0 ? clip(s, (v) => v.y - y0, mix) : NONE; if (o.length > 2) { (parts || (parts = [])).push(o); if (ny > 0) ceil.push(o, q); } }, (s) => next.push(s), mix);
              left = next; hit = true;
            }
            if (hit) parts = parts ? parts.concat(left) : left;
          }
        }
        if (!parts) { tris.push(ia, ib, ic); continue; }
        cut = true;
        for (const poly of parts) {
          if (poly.length < 3) continue;
          let s = 0;   // (nothing of slivers)
          for (let j = 1; j + 1 < poly.length; j++) { const e = poly[0], g = poly[j], o = poly[j + 1]; s += Math.abs((g.y - e.y) * (o.z - e.z) - (g.z - e.z) * (o.y - e.y)) + Math.abs((g.z - e.z) * (o.x - e.x) - (g.x - e.x) * (o.z - e.z)) + Math.abs((g.x - e.x) * (o.y - e.y) - (g.y - e.y) * (o.x - e.x)); }
          if (s < 0.002) continue;
          const id = poly.map((p) => { if (p.a > 0.99999) return ia; if (p.b > 0.99999) return ib; if (p.a + p.b < 0.00001) return ic; fresh.push(ia, ib, ic, p.a, p.b); return -fresh.length / 5; });
          for (let j = 1; j + 1 < id.length; j++) tris.push(id[0], id[j], id[j + 1]);
        }
      }
      if (cut) res.set(k, { tris, fresh });
    }
    const st = t.stale || (t.stale = new Set());
    if (C.res) for (const k of C.res.keys()) st.add(k);
    for (const k of res.keys()) st.add(k);
    C.res = res;
    // the walls along the ways, up to the ceiling or the roof of what stands behind them
    const h = t.hm, d = h.data, shut = C.shut, close = C.close = [];
    for (let j = 0; j < shut.length; j += 5) {
      const ax = shut[j], az = shut[j + 1], bx = shut[j + 2], bz = shut[j + 3], W = ways[shut[j + 4]], l = Math.sqrt((bx - ax) * (bx - ax) + (bz - az) * (bz - az)) || 1;
      let v = 0;
      for (let q = 1; q < 6; q += 2) {
        const c = Math.floor((ax + (bx - ax) * q / 6 - (bz - az) / l * h.res * 0.8 + t.ox - h.x0) / h.res), r = Math.floor((az + (bz - az) * q / 6 - (ax - bx) / l * h.res * 0.8 + t.oz - h.z0) / h.res);
        if (c >= 0 && r >= 0 && c < h.nx && r < h.nz) { const o = d[r * h.nx + c] & 32767; if (o > v && o <= C.lim) v = o; }
      }
      const y = v ? Math.min(W.y0, seat + (v - 1) / 10) : W.y0;
      if (y > W.lo) close.push(ax, az, bx, bz, W.lo - LINER_DEEP, y);
    }
  }
  // the meshes of a tile whose cuts have changed (t.stale) again: the corners as they came, the new ones, and in place of
  // the triangles of the buildings that are cut those that _cut has left (the old buffers are released)
  _compile(t) {
    if (!t.stale) return;
    for (const k of t.stale) {
      const mesh = t.meshes[k], geo = mesh.geometry, X = this._tris(t, k), n0 = X.bid.length, nb = t.bld.length / BST, R = [], gone = new Uint8Array(nb);
      let nNew = 0, nIdx = (X.I ? X.I.length : n0);
      if (t.cut) for (const [i, C] of t.cut) { const r = C.res && C.res.get(k); if (r) { R.push(i, r); gone[i] = 1; nNew += r.fresh.length / 5; nIdx += r.tris.length - (X.off[i + 1] - X.off[i]) * 3; } }
      const n = n0 + nNew, g2 = new THREE.BufferGeometry(), bid = new Uint16Array(n);
      for (const name in geo.attributes) {
        const a = geo.attributes[name], A = a.array, m = a.itemSize, N = new A.constructor(n * m), int = !(A instanceof Float32Array);
        N.set(A.subarray(0, n0 * m));
        for (let j = 1, to = n0 * m; j < R.length; j += 2) for (let F = R[j].fresh, u = 0; u < F.length; u += 5) {
          const va = F[u] * m, vb = F[u + 1] * m, vc = F[u + 2] * m, wa = F[u + 3], wb = F[u + 4], wc = 1 - wa - wb;
          for (let c = 0; c < m; c++) { const v = A[va + c] * wa + A[vb + c] * wb + A[vc + c] * wc; N[to++] = int ? Math.round(v) : v; }
        }
        g2.setAttribute(name, new THREE.BufferAttribute(N, m, a.normalized));
      }
      bid.set(X.bid);
      if (R.length || X.I) {
        const I = new (n > 65535 ? Uint32Array : Uint16Array)(nIdx);
        let q = 0, v = n0;
        for (let f = 0, e = X.I ? X.I.length : n0; f < e; f += 3) {
          const a = X.I ? X.I[f] : f, b = X.bid[a];
          if (b < nb && gone[b]) continue;
          I[q++] = a; I[q++] = X.I ? X.I[f + 1] : f + 1; I[q++] = X.I ? X.I[f + 2] : f + 2;
        }
        for (let j = 0; j < R.length; j += 2) {
          const T = R[j + 1].tris, c = R[j + 1].fresh.length / 5;
          for (let u = 0; u < T.length; u++) I[q++] = T[u] >= 0 ? T[u] : v - 1 - T[u];
          bid.fill(R[j], v, v + c); v += c;
        }
        g2.setIndex(new THREE.BufferAttribute(I, 1));
      }
      g2.boundingBox = geo.boundingBox; g2.boundingSphere = geo.boundingSphere;
      g2.setDrawRange(geo.drawRange.start, geo.drawRange.count);   // (room for foundation walls at the start of a plain mesh, see _skirt)
      geo.dispose(); mesh.geometry = g2; t.bids[k] = bid;
    }
    t.stale = null;
  }
  // The inside of the ways cut through the buildings of a tile (the models are hollow shells): a ceiling at the clearance
  // height under all roofs over them, and the walls that close the models again beside them. Unlit (it is in the shade)
  // and seen from inside only, so a camera above the ceiling still looks down into the way.
  _line(t) {
    if (t.liner) { t.liner.geometry.dispose(); if (t.liner.parent) t.liner.parent.remove(t.liner); t.liner = null; }
    if (!t.cut || !t.group) return;
    const pos = [];
    for (const C of t.cut.values()) {
      if (!C.plan) continue;
      for (let j = 0; j < C.ceil.length; j += 2) {
        const p = C.ceil[j], y = C.plan.ways[C.ceil[j + 1]].y0;
        for (let q = 1; q + 1 < p.length; q++) pos.push(p[0].x, y, p[0].z, p[q + 1].x, y, p[q + 1].z, p[q].x, y, p[q].z);
      }
      for (let j = 0, S = C.close; j < S.length; j += 6) {
        const ax = S[j], az = S[j + 1], bx = S[j + 2], bz = S[j + 3], lo = S[j + 4], hi = S[j + 5];
        pos.push(bx, lo, bz, ax, lo, az, ax, hi, az, bx, lo, bz, ax, hi, az, bx, hi, bz);
      }
    }
    if (!pos.length) return;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3));
    geo.computeBoundingSphere();
    const mesh = new THREE.Mesh(geo, linerMaterial());
    mesh.matrixAutoUpdate = false;
    t.group.add(mesh); t.liner = mesh;
  }
}
// World height up to which a model is opened below: roof = the underside of its roof there, gHi = the highest ground under what
// is opened. A roof that is opened as a whole and is no higher above that ground than a platform shed keeps its own height
// (own); anything else is opened CANOPY_CLEAR above the ground, and never less than CANOPY_LEAST.
function clearance(roof, gHi, own) { return Math.max(gHi + CANOPY_LEAST, own ? roof : Math.min(roof, gHi + CANOPY_CLEAR)); }
