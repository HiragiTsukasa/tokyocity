  // Collision for one tile: the ground-level wall lines of every real building in it (never a simplified stand-in).
  // Models over streets and tracks are opened below first (see CANOPY_*); of those only what is still drawn blocks: the
  // wall lines that stand, and the walls along the ways. A building is looked at when the map under it has come in, and
  // again only when more of the map under it has (t.seen). Works until `until` (performance.now), at least on one
  // building → true when some are left.
  _refreshWalls(t, until) {
    const world = this.G.world, B = t.bld, n = B.length / BST;
    if (!world.setWalls) return false;
    // per building: 0 = nothing to open as far as the map around it has come in, 1 = building, 2 = roof over a street or
    // over tracks (open below everywhere), 3 = open below where it crosses a carriageway or tracks, 4 = a building that a
    // street passes through
    if (!t.cv) { t.cv = new Uint8Array(n); t.seen = new Uint16Array(n); t.wi = 0; t.wRev = -1; }
    const cv = t.cv, seen = t.seen;
    if (t.wRev !== this._cellRev) {
      if (!t.wi) t.wScan = this._cellRev;
      let looked = 0;
      for (let i = t.wi; i < n; i++) {
        if (seen[i] === ALL || B[i * BST + 4] - (t.dip ? t.dip[i] : 0) < WALL_MIN_H) continue;   // (height above the ground: a floor can lie under it)
        const c = this._standing(t, i);
        if (c <= seen[i]) continue;
        if (looked++ && performance.now() > until) { t.wi = i; return true; }
        if (!t.wW || t.wW.rev !== this._cellRev) { t.wW = this._ways(t); t.wW.rev = this._cellRev; }
        seen[i] = c;
        this._decide(t, i, t.wW, c === ALL);
      }
      t.wi = 0; t.wW = null; t.wRev = t.wScan;
      if (t.wRev !== this._cellRev) return true;   // (map cells have come in meanwhile)
    }
    if (t.wNew) { this._compile(t); this._markCells(t.hm); this._line(t); this._skirt(t); }
    if (t.wNew || !t.mapRev) t.mapRev = (t.mapRev | 0) + 1;      // the footprint raster changed (the minimap draws it)
    t.wNew = false;
    let segs = t.segs, items = [], more = segs.length, x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    if (t.cut) {   // the lines of the models that have been opened stand behind those of the tile
      for (const C of t.cut.values()) more += C.lines.length;
      segs = new Float32Array(more); segs.set(t.segs); more = t.segs.length;
    }
    for (let i = 0; i < n; i++) {
      const o = i * BST, C = cv[i] >= 2 ? t.cut.get(i) : null;
      let first = B[o + 8], cnt = B[o + 9];
      if (C) { segs.set(C.lines, more); first = more / 4; cnt = C.lines.length / 4; more += C.lines.length; }
      if (!cnt || B[o + 4] - (t.dip ? t.dip[i] : 0) < WALL_MIN_H) continue;
      items.push(B[o], B[o + 1], B[o + 2], B[o + 3], first, cnt);
      if (B[o] < x0) x0 = B[o]; if (B[o + 1] < z0) z0 = B[o + 1]; if (B[o + 2] > x1) x1 = B[o + 2]; if (B[o + 3] > z1) z1 = B[o + 3];
    }
    this.stats.walls += items.length / 6 - (t.walls || 0); t.walls = items.length / 6;
    world.setWalls('plateau:' + t.key, items.length ? { x0, z0, x1, z1, ox: t.ox, oz: t.oz, items: new Float64Array(items), segs } : null);
    return false;
  }
  // how much of the map under building i of a tile has come in: ALL, or 1 + the number of places (its corners, and
  // places between them if it is large) with a map cell
  _standing(t, i) {
    const world = this.G.world, B = t.bld, o = i * BST, nx = Math.ceil((B[o + 2] - B[o]) / 24) || 1, nz = Math.ceil((B[o + 3] - B[o + 1]) / 24) || 1;
    let n = 0;
    for (let r = 0; r <= nz; r++) for (let c = 0; c <= nx; c++) if (world.cellAt(B[o] + (B[o + 2] - B[o]) * c / nx, B[o + 1] + (B[o + 3] - B[o + 1]) * r / nz)) n++;
    return n === (nx + 1) * (nz + 1) ? ALL : n + 1;
  }
  // streets, footways and open railway lines of the map around a tile (reach: how far around, 14 m unless given):
  // [ax, az, bx, bz, half width incl. sidewalks, kind (0 street, 1 tracks, 2 footway), half width of the carriageway / track]×n
  // .lines: the streets again as whole lines, [points, half width of the carriageway, half width incl. sidewalks,
  //         (stations, see _passages), a public street (not a service road or driveway)]×n
  // .houses: the buildings of the map there
  _ways(t, reach) {
    const out = [], h = t.hm, pad = reach || 14;
    out.lines = []; out.houses = [];
    for (const c of this.G.world.cells.values()) {
      if (!overlap(h, c, pad)) continue;
      if (!reach) for (const b of c.buildings) if (b.cx + b.rad > h.x0 && b.cx - b.rad < h.x1 && b.cz + b.rad > h.z0 && b.cz - b.rad < h.z1) out.houses.push(b);
      for (const rd of c.roads) {
        if (rd.tunnel || rd.cls === 'motorway') continue;
        const path = rd.cls === 'path', rail = rd.cls === 'rail' || rd.cls === 'transit' ? 1 : path ? 2 : 0, p = rd.pts;   // 2 = footway
        if (rd.sub === 'platform' || rd.sub === 'steps') continue;
        const hw = rd.width / 2 + (rail === 1 ? 1 : (rd.sidewalk || 0) + 0.3), tight = rail ? rd.width / 2 + 1 : Math.max(1.2, rd.width / 2 - 0.3);
        let used = false;
        for (let k = 0; k + 3 < p.length; k += 2) {
          const ax = p[k], az = p[k + 1], bx = p[k + 2], bz = p[k + 3];
          if (Math.max(ax, bx) < h.x0 - pad || Math.min(ax, bx) > h.x1 + pad || Math.max(az, bz) < h.z0 - pad || Math.min(az, bz) > h.z1 + pad) continue;
          out.push(ax, az, bx, bz, hw, rail, tight); used = true;
        }
        if (used && rail === 0) out.lines.push([p, tight, hw, null, rd.cls !== 'service']);
      }
    }
    return out;
  }
  // Decides what building i of a tile is (see _refreshWalls) and opens it below where it has to be. mapped: the map under
  // it has come in completely. A model that has been opened on part of the map is opened anew when more of it is there.
  _decide(t, i, ways, mapped) {
    const was = t.cut && t.cut.get(i);
    if (was) this._close(t, i, was);
    const C = this._survey(t, i, ways, mapped), c = t.cv[i] = C ? C.kind : mapped ? 1 : 0;
    this.stats.canopies += (c >= 2 ? 1 : 0) - (was ? 1 : 0);
    if (!C) return;
    const h = t.hm, d = h.data;
    if (!t.open) { t.open = new Uint8Array(d.length); t.foot = new Uint8Array(d.length); for (let q = 0; q < d.length; q++) t.foot[q] = d[q] >> 15; }
    for (const q of C.cells) { t.open[q]++; d[q] &= 32767; }
    (t.cut || (t.cut = new Map())).set(i, C);
    this._levels(t, i, C);
    if (C.plan) this._cut(t, i, C); else this._raise(t, i, C);
    t.wNew = true;
  }
  // building i of a tile as it was before it was opened
  _close(t, i, C) {
    const d = t.hm.data;
    for (const q of C.cells) if (!--t.open[q] && t.foot[q]) d[q] |= 32768;
    if (C.lifts) this._lower(t, i, C);
    if (C.res) for (const k of C.res.keys()) (t.stale || (t.stale = new Set())).add(k);
    t.cut.delete(i); t.wNew = true;
  }
  // The meshes of a tile have been replaced: what was opened below in the old ones is opened in the new ones.
  _openAgain(t) {
    const d = t.hm.data;
    for (let q = 0; q < d.length; q++) { t.foot[q] = d[q] >> 15; if (t.open[q]) d[q] &= 32767; }
    for (const [i, C] of t.cut) { C.res = null; C.lifts = null; this._levels(t, i, C); if (C.plan) this._cut(t, i, C); else this._raise(t, i, C); }
    this._compile(t); this._line(t);
    this._wallDirty.add(t);
  }
  // What building i of a tile is, by what the map has under it: null = a building, or what has to be opened: { kind (see
  // _refreshWalls), cells (of the height map, opened below), lim (its height, in the units of the height map), lines + nStand
  // (its wall lines that still stand, then the walls along the ways: [ax, az, bx, bz]×n), and for a model that is cut (kind 3
  // and 4) plan + w (see js/cutout.js), tris (the triangles it stands on), from ([wall line, metres along it] per line that
  // stands), shut (the walls along the ways) }.
  _survey(t, i, ways, mapped) {
    const B = t.bld, o = i * BST, bx0 = B[o], bz0 = B[o + 1], bx1 = B[o + 2], bz1 = B[o + 3];
    const dip = t.dip ? t.dip[i] : 0, top = B[o + 4] - dip, low = top < CANOPY_MAX_H;   // top: the height of the model above the ground (the limits are real heights above a street)
    const near = [];   // the ways that pass this model at all
    for (let k = 0; k < ways.length; k += 7) {
      const hw = ways[k + 4];
      if (Math.max(ways[k], ways[k + 2]) < bx0 - hw || Math.min(ways[k], ways[k + 2]) > bx1 + hw || Math.max(ways[k + 1], ways[k + 3]) < bz0 - hw || Math.min(ways[k + 1], ways[k + 3]) > bz1 + hw) continue;
      near.push(k);
    }
    if (!near.length) return null;
    // what the map has over the cells of a window (dx, dz: from world coordinates to those of the window)
    const map = (F, w, dx, dz) => {
      for (const k of near) {
        const ax = ways[k] + dx, az = ways[k + 1] + dz, ex = ways[k + 2] + dx, ez = ways[k + 3] + dz, kind = ways[k + 5];
        stamp(F, w, ax, az, ex, ez, ways[k + 4], kind === 1 ? TRACKS : kind === 2 ? FOOTWAY : STREET);
        if (kind === 0) stamp(F, w, ax, az, ex, ez, ways[k + 6], CARRIAGE);
        else if (kind === 1) stamp(F, w, ax, az, ex, ez, ways[k + 4] - 0.8, TRACKBED);
      }
      if (!mapped) for (const c of this.G.world.cells.values()) if (c.x1 > bx0 && c.x0 < bx1 && c.z1 > bz0 && c.z0 < bz1) fill(F, w, [[c.x0, c.z0, c.x1, c.z0, c.x1, c.z1, c.x0, c.z1]], dx, dz, MAPPED);
    };
    const houses = (F, w, dx, dz) => { for (const b of ways.houses) if (b.cx + b.rad > bx0 && b.cx - b.rad < bx1 && b.cz + b.rad > bz0 && b.cz - b.rad < bz1) fill(F, w, b.holes && b.holes.length ? [b.ring, ...b.holes] : [b.ring], dx, dz, HOUSE); };
    // over the cells of the height map where the model is
    const h = t.hm, d = h.data, res = h.res, c0 = Math.max(0, Math.floor((bx0 - h.x0) / res)), r0 = Math.max(0, Math.floor((bz0 - h.z0) / res));
    const w = { x0: h.x0 + c0 * res, z0: h.z0 + r0 * res, res, nx: Math.min(h.nx - 1, Math.floor((bx1 - h.x0) / res)) - c0 + 1, nz: Math.min(h.nz - 1, Math.floor((bz1 - h.z0) / res)) - r0 + 1 }, N = w.nx * w.nz;
    if (!(w.nx > 0 && w.nz > 0)) return null;
    const lim = Math.round((B[o + 4] + 0.3) * 10) + 1, F = this._F && this._F.length >= N ? this._F.fill(0, 0, N) : (this._F = new Uint8Array(Math.max(N, 4096)));
    map(F, w, 0, 0);
    let all = 0, ns = 0, nRoad = 0, nRail = 0, nWay = 0;
    for (let r = 0, q = 0; r < w.nz; r++) for (let c = 0, p = (r + r0) * h.nx + c0; c < w.nx; c++, p++, q++) {
      const v = d[p] & 32767, f = F[q];
      if (!v || v > lim) { F[q] = 0; continue; }
      all++;
      if (!mapped && !(f & MAPPED)) { F[q] = 0; continue; }
      F[q] |= 128; ns++;   // (128: a cell of the model on the map)
      if (f & TRACKS) nRail++; if (f & (STREET | FOOTWAY)) nRoad++; if (f & CARRIAGE) nWay++;
    }
    if (!nWay && !(low && ns >= 6 && (nRail || nRoad >= ns * 0.55))) return null;   // none of the rules below can apply
    houses(F, w, 0, 0);
    let nMap = 0, nPart = 0, sx = 0, sz = 0, sxx = 0, szz = 0, sxz = 0;
    for (let r = 0, q = 0; r < w.nz; r++) for (let c = 0; c < w.nx; c++, q++) {
      const f = F[q];
      if (!(f & 128)) continue;
      sx += c; sz += r; sxx += c * c; szz += r * r; sxz += c * r;
      if (f & HOUSE) nMap++;
      if ((f & TRACKS) || ((f & CARRIAGE) && !(f & HOUSE))) nPart++;
    }
    let whole = false;
    if (low && ns >= 6 && ns >= all * 0.5) {
      if (nRail >= ns * 0.25 && (top < CANOPY_SHED_H || nMap <= ns * 0.3)) whole = true;     // platform shed, roof or deck over the tracks
      else if (top < CANOPY_ROAD_H && ns >= 10 && nRoad >= ns * 0.55 && nMap <= ns * 0.3) {     // long and narrow along a street: an arcade
        const mx = sx / ns, mz = sz / ns, a = sxx / ns - mx * mx, c = szz / ns - mz * mz, b = sxz / ns - mx * mz;   // principal axes of the cells
        const m = (a + c) / 2, e = Math.sqrt(Math.max(0, (a - c) * (a - c) / 4 + b * b)), len = Math.sqrt(12 * Math.max(0, m + e)) * res, wid = Math.sqrt(12 * Math.max(0.01, m - e)) * res;
        whole = len >= 10 && len >= wid * 2.5;
      }
    }
    if (!whole && !nWay && !(low && nPart * res * res >= CANOPY_PART_M2)) return null;
    // the model itself (the height map does not say whose roof it holds)
    const tris = this._standsOn(t, i), dx = -t.ox, dz = -t.oz, cells = [];
    if (whole) {
      const own = new Uint8Array(N);
      rasterize(own, { ...w, x0: w.x0 + dx, z0: w.z0 + dz }, tris, 1);
      for (let r = 0, q = 0; r < w.nz; r++) for (let c = 0, p = (r + r0) * h.nx + c0; c < w.nx; c++, p++, q++) if (own[q] && (d[p] & 32767) <= lim) cells.push(p);
      return { kind: 2, cells, lim, lines: new Float32Array(0), nStand: 0 };
    }
    let m = Math.ceil(res / CUT_RES);
    while (m > 1 && N * m * m > CUT_CELLS) m--;
    const s = res / m, pad = planMargin(s), W = { x0: w.x0 + dx - pad * s, z0: w.z0 + dz - pad * s, res: s, nx: w.nx * m + 2 * pad, nz: w.nz * m + 2 * pad }, n = W.nx * W.nz;
    const own = new Uint8Array(n), G = new Uint8Array(n), hit = new Uint8Array(n);
    rasterize(own, W, tris, 1); map(G, W, dx, dz); houses(G, W, dx, dz);
    let area = 0;
    for (let q = 0; q < n; q++) {
      const f = G[q];
      if (!own[q] || (!mapped && !(f & MAPPED))) continue;
      if (f & TRACKS) { hit[q] = f & TRACKBED ? 2 : 1; area++; }
      else if ((f & STREET) && !(f & HOUSE)) { hit[q] = f & CARRIAGE ? 2 : 1; if (f & CARRIAGE) area++; }
    }
    const part = low && area * s * s >= CANOPY_PART_M2;
    if (!part) hit.fill(0);
    const at = (q) => { const c = q % W.nx, x = Math.floor((W.x0 - dx + (c + 0.5) * s - h.x0) / res), z = Math.floor((W.z0 - dz + ((q - c) / W.nx + 0.5) * s - h.z0) / res); return d[Math.min(h.nz - 1, z) * h.nx + Math.min(h.nx - 1, x)] & 32767; };
    const pass = this._passages(t, i, ways, W, own, G, at);   // the streets it cuts off
    if (pass) for (const q of pass) if (hit[q] < 2) hit[q] = G[q] & CARRIAGE ? 2 : 1;
    const plan = part || pass ? planOpening(W, own, hit, CANOPY_SIDE) : null;
    if (!plan) return null;
    for (let r = 0; r < w.nz; r++) for (let c = 0, p = (r + r0) * h.nx + c0; c < w.nx; c++, p++) {
      const v = d[p] & 32767;
      if (v && v <= lim && plan.lab[(pad + r * m + (m >> 1)) * W.nx + pad + c * m + (m >> 1)] > 0) cells.push(p);
    }
    const C = { kind: part ? 3 : 4, cells, lim, lines: null, nStand: 0, plan, w: W, tris, from: null, shut: closings(W, plan, tris), cuts: new Map(), res: null, ceil: null, close: null };
    this._stand(t, i, C);
    return C;
  }
  // what still stands of the wall lines of building i after the ways have been cut through it, and the walls along the ways (C.lines)
  _stand(t, i, C) {
    const B = t.bld, sg = t.segs, out = [], from = [];
    for (let k = B[i * BST + 8], e = k + B[i * BST + 9]; k < e; k++) {
      const ax = sg[k * 4], az = sg[k * 4 + 1], dx = sg[k * 4 + 2] - ax, dz = sg[k * 4 + 3] - az, l = Math.sqrt(dx * dx + dz * dz);
      if (l < 0.01) continue;
      const nx = dz / l, nz = -dx / l, sa = az * nx - ax * nz;   // (the outside of a wall line lies on the side (bz − az, ax − bx))
      let s = 0;
      const put = (a, b) => { if (b - a < 0.1) return; out.push(ax + dx / l * a, az + dz / l * a, ax + dx / l * b, az + dz / l * b); from.push(k, a); };
      for (const c of this._cutsOf(C, nx, nz, ax * nx + az * nz)) { if (c[1] - sa <= s) continue; if (c[0] - sa >= l) break; put(s, Math.min(l, c[0] - sa)); s = c[1] - sa; }
      put(s, l);
    }
    C.nStand = out.length / 4; C.from = from;
    for (let j = 0; j < C.shut.length; j += 5) out.push(C.shut[j], C.shut[j + 1], C.shut[j + 2], C.shut[j + 3]);
    C.lines = new Float32Array(out);
  }
  // the stretches cut out of a wall of a model (see wallCuts in js/cutout.js), the same for all triangles of the wall
  _cutsOf(C, nx, nz, p) {
    const key = (Math.round(Math.atan2(nz, nx) * 60) + 200) * 100000 + Math.round(p * 8);
    let c = C.cuts.get(key);
    if (!c) C.cuts.set(key, c = wallCuts(C.w, C.plan, nx, nz, p));
    return c;
  }
  // The triangles of mesh k of a tile by building, as they came: list[off[i] … off[i + 1]] = numbers of the triangles of
  // building i; I: the indices (null: three vertices each, in order), bid: the building of every vertex.
  _tris(t, k) {
    const T = t.tix || (t.tix = []);
    if (T[k]) return T[k];
    const bid = t.bids[k], g = t.meshes[k].geometry, I = g.index ? g.index.array : null, n = (I ? I.length : bid.length) / 3, nb = t.bld.length / BST, off = new Uint32Array(nb + 2);
    for (let f = 0; f < n; f++) { const b = bid[I ? I[f * 3] : f * 3]; if (b < nb) off[b + 2]++; }
    for (let b = 2; b < off.length; b++) off[b] += off[b - 1];
    const list = new Uint32Array(off[nb + 1]);
    for (let f = 0; f < n; f++) { const b = bid[I ? I[f * 3] : f * 3]; if (b < nb) list[off[b + 1]++] = f; }
    return (T[k] = { off, list, I, bid });
  }
  // The triangles building i stands on, seen from above (tile coordinates, [ax, az, bx, bz, cx, cz]×n): its ground faces,
  // or its roofs where a model has none (as in js/plateauworker.js, for the height map).
  _standsOn(t, i) {
    const seat = t.seat ? t.seat[i] : 0, down = [], up = [];
    let aDown = 0, aUp = 0;
    for (let k = 0; k < t.meshes.length; k++) {
      const X = this._tris(t, k), P = t.meshes[k].geometry.attributes.position.array;
      for (let u = X.off[i]; u < X.off[i + 1]; u++) {
        const f = X.list[u] * 3, a = (X.I ? X.I[f] : f) * 3, b = (X.I ? X.I[f + 1] : f + 1) * 3, c = (X.I ? X.I[f + 2] : f + 2) * 3;
        const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
        const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, s = Math.sqrt(nx * nx + ny * ny + nz * nz) * 0.5;
        if (ny > s) { up.push(P[a], P[a + 2], P[b], P[b + 2], P[c], P[c + 2]); aUp += ny; }
        else if (ny < -s && P[a + 1] - seat < 1 && P[b + 1] - seat < 1 && P[c + 1] - seat < 1) { down.push(P[a], P[a + 2], P[b], P[b + 2], P[c], P[c + 2]); aDown -= ny; }
      }
    }
    return new Float64Array(aDown > aUp * 0.5 ? down : up);
  }
