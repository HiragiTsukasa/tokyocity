// Stairs, escalators and lifts, as the structure data has them (js/structshapes.js: stair, lift): real steps, landings and turns, stringers
// or side walls, railings, handrails in the middle of wide ones. Runs in the cell worker with js/cellbuilder.js; no three.js, no DOM.
//
//   stairSteps(B, cell, tile)   after the decks of a cell are known (CellBuilder._decks): which stairs reach into it, how they lie on the
//                               ground or join a deck, what they mean for whoever walks (cell.decks, cell.barriers, cell.columns) and where
//                               the ground opens for them (cell.low.cut)
//   buildStairs(ge, cell)       their bodies, written into the mesh 'elevated' (js/cellmesh.js)
//
// The map draws a stair as a line with a width; the data knows where its flights begin and end, how high they are and how many steps they have.
// Somebody walks on the line through the middle of the treads, so his feet are on the steps without a jolt at each of them.
// A stair whose end hangs in the air, or lies in the ground, is led on in its own direction until it meets the ground.
import { mappedEntrances } from './entrances.js?v=10';
import { deckAt, profileY } from './levels.js?v=10';
import { lowKind } from './lowways.js?v=10';
import { railRun, inWay } from './footways.js?v=10';
import { due } from './step.js?v=10';
import { pointInRing } from './grid.js?v=10';
import { RAIL_COL, paint } from './surfaces.js?v=10';
import { inside, face, box, tint, strip, railing, KEYM, K, seatOf } from './waysteps.js?v=10';

const REACH = 70;             // stairs that begin this far outside of a cell may reach into it (m)
const RISE = 0.166, TREAD = 0.3;    // steps that the data does not know
const TIP = 0.3;              // an end that lies further than this above or below the ground is led on (m)
const FAR = 14;               // … but no further than this
const LID = 2.9;              // a stair that goes down is open to the sky until its steps lie this deep, then the ground closes above it (m)
const HALF = 0.12;            // of a stringer or a side wall
const OPEN = 1.2;             // railings: height

const tone = paint;
let TREADC, RISERC, STONE, STONER, WALLC, METAL, RIB, DARK, GLASS, FRAME, SHUT;
function paints() {                       // (js/surfaces.js knows its colours once a builder has started)
  if (TREADC) return;
  TREADC = tone(0xa7a49c); RISERC = tone(0x8d8a83); STONE = tone(0xb1ac9f); STONER = tone(0x9b9588); WALLC = tone(0xaaa79e); METAL = tone(0x8e9498); RIB = tone(0x5b6064); DARK = tone(0x23262a); GLASS = tone(0x9fb9c2); FRAME = tone(0x6c757a); SHUT = tone(0x9aa0a2);
}

/** Stairs whose path touches the cell, from its own map tile and those beside it: [{ s, own }] */
function gather(B, cell) {
  const out = [], seen = new Set(), t0x = Math.floor(cell.gx / K), t0y = Math.floor(cell.gy / K);
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const tl = B._tiles.get((t0x + dx) * KEYM + t0y + dy);
    if (!tl || tl.state !== 'ready') continue;
    const d = tl.data.struct || (B.struct && B.struct.tile(t0x + dx, t0y + dy)), T = d && d.shapes;
    if (!T) continue;
    const b = T.inBox(cell.x0 - REACH, cell.z0 - REACH, cell.x1 + REACH, cell.z1 + REACH);
    for (const i of b.stairs) {
      let s = T.stair(i);
      if (s && s.path && s.path.length > 1) s = toTunnel(B, wayDown(B, tl, s));
      const p = s && s.path;
      if (!p || p.length < 2) continue;
      const k = Math.round(p[0].x * 4) + ',' + Math.round(p[0].z * 4) + ',' + Math.round(p[p.length - 1].x * 4) + ',' + Math.round(p[p.length - 1].z * 4) + ',' + Math.round(p[0].y * 2);
      if (seen.has(k)) continue;
      seen.add(k);
      out.push({ s, T });
    }
    for (const i of b.lifts) { const l = T.lift(i); if (inside(cell, l.x, l.z)) cell.lifts.push(l); }
  }
  return out;
}

// A stair whose heights nobody has measured is taken to climb from the ground. One that has the map's entrance of an underground station at its
// one end goes down from there: the same steps, with that end on the ground and the other as far below it.
function wayDown(B, tile, s) {
  if (!(s.problem & 32) || s.build === 'under') return s;
  const d = tile.data, p = s.path, e = p.length - 1;
  const doors = d.doors || (d.doors = [].concat(...(d.cells || []).map((c) => (c.pois || []).filter((q) => q.sub === 'subway_entrance'))));
  let at = -1, bd = 3;
  for (const k of [0, e]) for (const q of doors) { const l = Math.hypot(q.x - p[k].x, q.z - p[k].z); if (l < bd) { bd = l; at = k; } }
  const rise = Math.abs(p[e].y - p[0].y);
  if (at < 0 || rise < 2 || !(rise === rise)) return s;
  const o = at ? 0 : e, g = B.hydro.groundAt(p[at].x, p[at].z), up = p[at].y > p[o].y;
  return { ...s, build: 'under', covered: true, path: p.map((q) => ({ ...q, y: up ? g + q.y - p[at].y : g - (q.y - p[at].y) })) };
}

// A stair that the survey saw from above ends where the roof over it begins. When a passage of the map (a tunnel for walkers) begins at its lower end, well
// below the ground, it is the way down to that passage; it is not led up again on the other side.
function toTunnel(B, s) {
  const p = s.path, k = p[0].y < p[p.length - 1].y ? 0 : p.length - 1, q = p[k];
  if (s.build === 'under' || !(q.y === q.y) || !(B.hydro.groundAt(q.x, q.z) - q.y > 1)) return s;
  const c = B._cellCoord(q.x, q.z), cx = c.gx, cy = c.gy;
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const gx = cx + dx, gy = cy + dy, t = B._tiles.get(Math.floor(gx / K) * KEYM + Math.floor(gy / K));
    if (t && t.state === 'ready') for (const r of B._records(t, gx, gy).roads) {
      if (r.cls !== 'path' || !r.tunnel || r.sub === 'steps') continue;
      const v = r.pts, n = v.length - 2;
      if (Math.min(Math.hypot(v[0] - q.x, v[1] - q.z), Math.hypot(v[n] - q.x, v[n + 1] - q.z)) < 1.6) return { ...s, build: 'under', mouth: true };
    }
  }
  return s;
}

// The path of a stair as arc lengths: { x, z, y, c (arc), mx, mz (to the left, longer at a bend), n, run: [[from point, to point, steps]…] }
function lineOf(path, half) {
  const P = path.filter((q, i) => i === 0 || Math.hypot(q.x - path[i - 1].x, q.z - path[i - 1].z) > 0.02 || q.steps > 0), n = P.length;
  if (n < 2) return null;
  const L = { n, x: P.map((q) => q.x), z: P.map((q) => q.z), y: P.map((q) => q.y), c: [0], mx: [], mz: [], run: [], half };
  for (let i = 1; i < n; i++) L.c.push(L.c[i - 1] + Math.hypot(L.x[i] - L.x[i - 1], L.z[i] - L.z[i - 1]));
  let px = 0, pz = 0;
  for (let i = 0; i < n; i++) {
    let nx = px, nz = pz;
    if (i < n - 1) { const l = L.c[i + 1] - L.c[i]; if (l > 1e-3) { nx = (L.z[i + 1] - L.z[i]) / l; nz = -(L.x[i + 1] - L.x[i]) / l; } }
    if (i === 0 || (!px && !pz)) { L.mx.push(nx); L.mz.push(nz); }
    else { let a = nx + px, b = nz + pz; const m = Math.hypot(a, b); if (m < 0.2) { a = nx; b = nz; } else { a /= m; b /= m; const d = Math.max(0.5, a * nx + b * nz); a /= d; b /= d; } L.mx.push(a); L.mz.push(b); }
    px = nx; pz = nz;
  }
  for (let i = 1, a = 0; i < n; i++) if (P[i].steps >= 0) { L.run.push([a, i, P[i].steps]); a = i; } else if (i === n - 1) L.run.push([a, i, 0]);
  for (const r of L.run) if (!r[2]) { const h = Math.abs(L.y[r[1]] - L.y[r[0]]), l = L.c[r[1]] - L.c[r[0]]; if (h > 0.3 && h > l * 0.2) r[2] = Math.max(1, Math.round(h / RISE)); }     // (steeper than a ramp, and no steps known)
  for (const r of L.run) if (r[2]) r[2] = Math.max(r[2], Math.ceil(Math.abs(L.y[r[1]] - L.y[r[0]]) / 0.21));      // (a count that would make steps nobody can climb)
  return L;
}
// the place at the arc length s, off metres to the left: writes x, z, y (of the line, bent from point to point) into q
function at(L, s, off, q) {
  let i = 0;
  while (i < L.n - 2 && L.c[i + 1] < s) i++;
  const l = L.c[i + 1] - L.c[i], t = l > 1e-6 ? Math.max(0, Math.min(1, (s - L.c[i]) / l)) : 0;
  q[0] = L.x[i] + (L.x[i + 1] - L.x[i]) * t + (L.mx[i] + (L.mx[i + 1] - L.mx[i]) * t) * off;
  q[2] = L.z[i] + (L.z[i + 1] - L.z[i]) * t + (L.mz[i] + (L.mz[i + 1] - L.mz[i]) * t) * off;
  q[1] = L.y[i] + (L.y[i + 1] - L.y[i]) * t;
  return q;
}

export function* stairSteps(B, cell, tile) {
  cell.stairs = []; cell.lifts = [];
  const own0 = tile.data.struct || (B.struct && B.struct.tile(tile.tx, tile.ty)); cell.shapes = own0 && own0.shapes || null;
  paints();
  const lat = cell.lat, h = B.hydro, found = gather(B, cell);
  if (!found.length && !cell.lifts.length && !(cell.pois || []).some((p) => p.sub === 'subway_entrance')) return;
  const ground = (x, z) => (inside(cell, x, z) ? lat.heightAt(x, z) : h.groundAt(x, z)), q = [0, 0, 0];
  // passages below the ground that one can walk through: a stair that ends at one is open
  const deep = [], ways = [], lanes = [];      // (and the raised ways that a stair leads to)
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const gx = cell.gx + dx, gy = cell.gy + dy, t = B._tiles.get(Math.floor(gx / K) * KEYM + Math.floor(gy / K));
    if (t && t.state === 'ready') for (const r of B._records(t, gx, gy).roads) if (isLane(r) && !lanes.push(r)); else if (r.pr && !r.pr.rel && !r.tunnel && r.sub !== 'steps' && r.cls !== 'rail' && r.cls !== 'transit' && r.cls !== 'motorway' && ((r.pr.kind > 0 && r.pr.kind < 4) || r.pr.kind === 8 || r.pr.kind === 9)) ways.push(r); else if (r.cls === 'path' && r.tunnel && lowKind(r) && cell.low.shut && !cell.low.shut.has(r)) { const p = r.pts, e = p.length - 2; deep.push([p[0], p[1], profileY(r.pr, r.s0)], [p[e], p[e + 1], profileY(r.pr, r.s0 + r.len)]); }
  }
  for (const m of mappedEntrances(cell, found, { lanes, ground, clearOf, inHouse, lifts: cell.lifts })) found.push(m);
  const ends = [];            // of all stairs: one that begins where another ends hangs from it
  const outward = (p, o) => { const l = Math.hypot(p.x - o.x, p.z - o.z) || 1; return [(p.x - o.x) / l, (p.z - o.z) / l]; };
  for (const f of found) { const p = f.s.path, n = p.length, e = p[n - 1]; ends.push([p[0].x, p[0].z, p[0].y, f, ...outward(p[0], p[Math.min(1, n - 1)])], [e.x, e.z, e.y, f, ...outward(e, p[Math.max(0, n - 2)])]); }
  let n = 0;
  for (const f of found) {
    if ((++n & 7) === 0 && due()) yield;
    const s = f.s, under = s.build === 'under', half = s.width / 2;
    let path = s.path.map((p) => ({ x: p.x, z: p.z, y: p.y, steps: p.steps }));
    if (path.some((p) => !(p.y === p.y))) continue;
    // (measured without any rise, on the ground: nothing to climb there. Asked of the elevation data, so that every cell the stair passes says the same)
    if (level(path, (x, z) => h.groundAt(x, z))) continue;
    const st = { kind: s.kind, build: s.build, under, half, left: s.left, right: s.right, center: s.center, ramp: s.ramp, covered: s.covered, name: s.name, problem: s.problem, mapped: s.mapped, shut: null, color: null };
    let inner = false;
    // ---- its two ends: on a deck, on another stair, or on the ground
    for (let e = 0; e < 2; e++) {
      const k = e ? path.length - 1 : 0, j = e ? k - 1 : 1, p = path[k], o = path[j], l = Math.hypot(p.x - o.x, p.z - o.z) || 1, ux = (p.x - o.x) / l, uz = (p.z - o.z) / l;
      // (a flight right beside this one, an escalator say, arrives here in the same direction: it does not lead on)
      const leadsOn = (v) => v[3] !== f && v[4] * ux + v[5] * uz < 0.8;
      if (ends.some((v) => leadsOn(v) && Math.abs(v[0] - p.x) + Math.abs(v[1] - p.z) < 1.2 && Math.abs(v[2] - p.y) < 0.5)) continue;
      // (two flights that meet, measured one by one, may differ by some steps there: the upper one is led to the lower)
      const free = !under && p.y > ground(p.x, p.z) - TIP;
      const m = free && ends.find((v) => leadsOn(v) && Math.abs(v[0] - p.x) + Math.abs(v[1] - p.z) < 1.2 && Math.abs(v[2] - p.y) < 1.8);
      if (m) { if (p.y > m[2]) p.y = m[2]; continue; }
      // the map's bridge begins some metres further than the stair of the data ends: a landing between the two
      const on = toWay(ways, p, ux, uz);
      if (on) { if (on.far) { const v = { x: on.x, z: on.z, y: on.y, steps: 0 }; if (e) path.push(v); else path.unshift(v), path[1].steps = 0; } const D = f.T.deckAt(p.x, p.z, p.y, 0.7), c = D && f.T.deck(D.deck).color; if (c) st.color = c; continue; }
      const d = f.T.deckAt(p.x, p.z, p.y, 0.7), D = d && f.T.deck(d.deck);
      if (d && D.cls !== 'rail' && D.cls !== 'motorway') {
        if (D.color) st.color = D.color;
        const more = d.beside + 0.35;                                          // (it goes on to where one stands on the deck)
        if (d.beside < 1.6 && d.beside > 0.01) { const w = { x: p.x + ux * more, z: p.z + uz * more, y: d.y, steps: 0 }; if (e) path.push(w); else path.unshift(w), path[1].steps = 0; }
        continue;
      }
      // (flights side by side, and no deck near: as measured. Only a landing may be missing there, never more steps)
      if (ends.some((v) => v[3] !== f && Math.abs(v[0] - p.x) + Math.abs(v[1] - p.z) < 1.2 && Math.abs(v[2] - p.y) < 0.5)) continue;
      const a = free && ends.find((v) => { const dx = v[0] - p.x, dz = v[1] - p.z, d = Math.hypot(dx, dz); return v[3] !== f && d < 2.8 && dx * ux + dz * uz > d * 0.8 && Math.abs(v[2] - p.y) < 1.8; });
      if (a) {
        if (p.y > a[2]) { const w = { x: a[0], z: a[1], y: a[2], steps: Math.round((p.y - a[2]) / RISE) }; if (e) path.push(w); else { path.unshift({ ...w, steps: 0 }); path[1].steps = w.steps; } }
        continue;
      }
      const g = ground(p.x, p.z), lowEnd = p.y < path[e ? 0 : path.length - 1].y;
      if (under && lowEnd) { if (!deep.some((v) => Math.hypot(v[0] - p.x, v[1] - p.z) < 1.6 && Math.abs(v[2] - p.y) < 0.8)) st.shut = e; continue; }                       // (its foot is below the ground: js/lowways.js knows what is there)
      if (Math.abs(p.y - g) <= TIP) continue;
      if (!under && lowEnd && g - p.y > 0.8 && cell.decks.some((D) => D.low && !D.stair && !D.lid && D.pts && [0, D.pts.length - 2].some((i) => Math.hypot(D.pts[i] - p.x, D.pts[i + 1] - p.z) < 1.6 && Math.abs(D.ey[i >> 1] - p.y) < 0.8))) continue;      // (a way below the ground begins at its foot)
      if (under && g - p.y > 3.2 && !deep.some((v) => Math.hypot(v[0] - p.x, v[1] - p.z) < 1.6 && Math.abs(v[2] - p.y) < 0.8)) { inner = true; break; }      // (begins well below the street: a stair inside the station)
      // the data has the way down to a station only up to the hall below the street: its last flight is led to the pavement, straight on or round a corner
      if (under && g - p.y > 1.6) {
        const w = lastFlight(cell, lanes, path, e, half, ground, ux, uz);
        if (!w) { inner = true; break; }
        path = w; continue;
      }
      // led on until it meets the ground
      let far = 0, y = p.y;
      const down = p.y > g ? -1 : 1, slope = RISE / TREAD;
      while (far < FAR) { far += TREAD; y += down * RISE; const v = ground(p.x + ux * far, p.z + uz * far); if ((v - y) * down <= 0) { y = v; break; } }
      // (it ends a metre or two over the ground and cannot go on, before a house or in one: a landing on a base of its own)
// (no room for one: only a base below its own last metre)
      const block = () => {
        if (under || !(p.y - g > 0.3 && p.y - g < 2.3)) return;
        const o = baseRoom(cell, found, f, p, ux, uz, half + HALF) ? 1 : lowEnd && baseRoom(cell, found, f, p, -ux, -uz, half + HALF) ? -1 : 0, v = { x: p.x + ux * 1.2, z: p.z + uz * 1.2, y: p.y, steps: 0 };
        if (o > 0) { if (e) path.push(v); else { path.unshift(v); path[1].steps = 0; } }
        if (o) (st.base = st.base || []).push([p.x + ux * 0.6 * o, p.z + uz * 0.6 * o, ux, uz, p.y]);
      };
      if (far >= FAR || (inHouse(cell, p.x + ux * far, p.z + uz * far) && (under || !(p.y - g < 2.3 && Math.abs(y - g) < 0.5 && sameHouse(cell, p, ux, uz, far))))) { block(); st.hang = (st.hang | 0) | (e ? 2 : 1); continue; }
      const c = Math.max(1, Math.round(Math.abs(y - p.y) / RISE)), w = { x: p.x + ux * far, z: p.z + uz * far, y, steps: c };
      if (Math.abs(y - p.y) / far > slope * 1.4) { block(); st.hang = (st.hang | 0) | (e ? 2 : 1); continue; }
      if (e) path.push(w); else { path.unshift(w); path[1].steps = c; w.steps = 0; }
    }
    if (inner || (under && !clearOf(lanes, path, half, ground))) continue;
    if (!under) path = fromEdge(ways, path);
    if (level(path, ground)) continue;
    const L = lineOf(path, half);
    if (!L || L.c[L.n - 1] < 0.3) continue;
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let i = 0; i < L.n; i++) { x0 = Math.min(x0, L.x[i]); x1 = Math.max(x1, L.x[i]); z0 = Math.min(z0, L.z[i]); z1 = Math.max(z1, L.z[i]); }
    if (x1 + half < cell.x0 || x0 - half > cell.x1 || z1 + half < cell.z0 || z0 - half > cell.z1) continue;
    const mx = L.x[0], mz = L.z[0], own = inside(cell, mx, mz);
    // A stair to a station that lies in a house altogether is the affair of that house: neither drawn nor walked. Above the ground it is measured from the
    // air, so nothing solid covers it, whatever outline the map draws around it: it is built like any other. (Never a floor for the feet without a body.)
    if (under && L.x.every((x, i) => inHouse(cell, x, L.z[i]))) st.indoors = true;
    st.L = L; st.own = own;
    // ---- the ground on both sides, every metre or two: g[k * 2] left, g[k * 2 + 1] right; and the middle
    const m = Math.max(1, Math.ceil(L.c[L.n - 1] / 1.5)), S = new Float64Array(m + 1), G = new Float64Array((m + 1) * 3), Y = new Float64Array(m + 1);
    for (let i = 0; i <= m; i++) {
      S[i] = L.c[L.n - 1] * i / m; at(L, S[i], 0, q); Y[i] = q[1]; G[i * 3 + 2] = ground(q[0], q[2]);
      at(L, S[i], half + 0.35, q); G[i * 3] = ground(q[0], q[2]); at(L, S[i], -half - 0.35, q); G[i * 3 + 1] = ground(q[0], q[2]);
    }
    st.S = S; st.G = G; st.Y = Y; st.m = m;
    if (!st.indoors) cuts(cell, st, ground);
    if (st.shut !== null && !st.indoors) shutEnd(cell, st);
    if (st.under && !st.indoors) st.roof = roofOver(cell, st);
    st.box = [x0 - half - 0.7, z0 - half - 0.7, x1 + half + 0.7, z1 + half + 0.7];
    cell.stairs.push(st);
    if (own) floors(cell, st);
  }
  // ---- the ways of the map that these stairs are: they are not drawn or walked on a second time
  if (cell.stairs.length) {
    const gone = new Set();
    for (const rd of cell.roads) {
      if (rd.cls !== 'path' || rd.sub !== 'steps' || rd.tunnel) continue;
      const list = rd.parts || [rd];
      let all = true;
      for (const p of list) if (isStair(cell.stairs, p)) { if (p.ey) { p.skip = true; gone.add(p); } else p.stepped = true; } else all = false;
      if (all) rd.stepped = true;
    }
    if (gone.size) cell.decks = cell.decks.filter((d) => !d.rd || !gone.has(d.rd));
  }
  for (const l of cell.lifts) aside(cell, l, lanes);
  cell.lifts = cell.lifts.filter((l) => !l.gone);
  for (const l of cell.lifts) cell.columns.push({ x: l.x, z: l.z, ux: Math.cos(l.ang), uz: Math.sin(l.ang), a: l.l / 2, w: l.w / 2, y1: Math.max(l.y0, l.y1) + 2.4 });
}
function level(path, ground) {
  let lo = Infinity, hi = -Infinity;
  for (const p of path) { lo = Math.min(lo, p.y); hi = Math.max(hi, p.y); }
  return hi - lo < 0.3 && path.every((p) => Math.abs(p.y - ground(p.x, p.z)) < 0.4);
}
// The map has a lift as a point, a stair beside it as a line: a shaft of the usual size on that point may reach into the flight. It stands beside it then, as
// far as 2.6 m from its point; where that leads into another flight, a lane or a house it stays (a wrong place is no better than a tight one).
// So it does beside a raised footway that leads on past its point (up to 4 m; where there is no room for that, it leaves PASS free on one side of the way). A
// short way that only ends at the shaft leads to its door.
const PASS = 1.7;
function aside(cell, l, lanes) {
  // the raised footways that lead past the shaft: not where it stands at the end of the only one there
  const near = cell.decks.filter((d) => d.path && d.pts && !d.ring && !d.rail && !d.motor && !d.lid && !d.stair && !d.low && l.x > d.x0 - 2 && l.x < d.x1 + 2 && l.z > d.z0 - 2 && l.z < d.z1 + 2);
  let arms = 0;
  for (const d of near) {
    const h = deckAt(d.pts, d.ey, l.x, l.z, D0); if (D0.e > (D0.d >= 0 ? d.l : d.r) + 0.5 || h > Math.max(l.y0, l.y1) + 2 || h < Math.min(l.y0, l.y1) - 0.5) continue;
    const p = d.pts, n = p.length; arms += Math.hypot(p[0] - l.x, p[1] - l.z) < 1.6 || Math.hypot(p[n - 2] - l.x, p[n - 1] - l.z) < 1.6 ? 1 : 2;
  }
  const by = arms > 1 ? near : [];
  if (standAside(cell, l, lanes, by, 0, by.length ? 4 : 2.6)) return;
  if (!by.length) { l.gone = !standAside(cell, l, lanes, by, 0, 4.5) && l.into > 0.9; return; }      // (no place for it, and it would close the flight: it is left out)
  if (!standAside(cell, l, lanes, by, PASS, 4)) standAside(cell, l, lanes, [], 0, 2.6);
}
// true: it stands free (moved or not). ways: decks to keep clear of, pass: all of their width (0) or this much of it; most: how far it may be moved
function standAside(cell, l, lanes, ways, pass, most) {
  const ux = Math.cos(l.ang), uz = Math.sin(l.ang), a = l.l / 2, w = l.w / 2, y0 = Math.min(l.y0, l.y1) - 0.3, y1 = Math.max(l.y0, l.y1) + 2.4, q = [0, 0, 0];
  const worst = (x, z) => {
    let far = 0.02, nx = 0, nz = 0, both = 0;
    for (const st of cell.stairs) {
      if (x < st.box[0] - 2 || x > st.box[2] + 2 || z < st.box[1] - 2 || z > st.box[3] + 2) continue;
      const L = st.L, len = L.c[L.n - 1];
      for (let s = 0; s <= len; s += 0.25) {
        at(L, s, 0, q); if (q[1] > y1 || q[1] < y0 - 0.5) continue;
        const dx = x - q[0], dz = z - q[2], d = Math.hypot(dx, dz); if (d > st.half + 2.5) continue;
        let i = 0; while (i < L.n - 2 && L.c[i + 1] < s) i++;
        // across the flight, away from its middle
        const h = L.c[i + 1] - L.c[i] || 1, tx = (L.x[i + 1] - L.x[i]) / h, tz = (L.z[i + 1] - L.z[i]) / h, o = dx * tz - dz * tx, g = o < 0 ? -1 : 1, cx = tz * g, cz = -tx * g;
        if (Math.abs(dx * tx + dz * tz) > Math.abs(ux * tx + uz * tz) * a + Math.abs(uz * tx - ux * tz) * w) continue;
        const need = st.half + 0.05 + Math.abs(cx * ux + cz * uz) * a + Math.abs(cx * uz - cz * ux) * w - Math.abs(o);
        if (need > far) { far = need; nx = cx; nz = cz; both = 2 * (need + Math.abs(o)); }
      }
    }
    for (const d of ways) {
      const p = d.pts;
      for (let i = 0; i + 3 < p.length; i += 2) {
        const ex = p[i + 2] - p[i], ez = p[i + 3] - p[i + 1], h = Math.hypot(ex, ez); if (h < 0.05) continue;
        const tx = ex / h, tz = ez / h, dx = x - p[i], dz = z - p[i + 1], s = dx * tx + dz * tz, reach = Math.abs(ux * tx + uz * tz) * a + Math.abs(uz * tx - ux * tz) * w;
        if (s < -reach || s > h + reach) continue;
        const y = d.ey[i / 2] + (d.ey[i / 2 + 1] - d.ey[i / 2]) * Math.max(0, Math.min(1, s / h)); if (y > y1 || y < y0 - 0.5) continue;
        const o = dx * tz - dz * tx, g = o < 0 ? -1 : 1, cx = tz * g, cz = -tx * g, half = o < 0 ? d.r : d.l, back = o < 0 ? d.l : d.r, wide = Math.abs(cx * ux + cz * uz) * a + Math.abs(cx * uz - cz * ux) * w;
        const edge = pass ? Math.min(half, pass - back) : half, need = edge + 0.03 + wide - Math.abs(o);
        if (need > far) { far = need; nx = cx; nz = cz; both = 2 * Math.abs(o) + need + (pass ? Math.min(back, pass - half) : back) + 0.03 + wide - Math.abs(o); }
      }
    }
    return far > 0.02 ? [far, nx, nz, both] : null;
  };
  // how far it reaches into a lane
  const inLane = (x, z) => {
    let far = 0;
    for (const r of lanes) {
      const R = r.width / 2 + Math.max(a, w); if (x < r.x0 - R || x > r.x1 + R || z < r.z0 - R || z > r.z1 + R) continue;
      const p = r.pts;
      for (let k = 0; k + 3 < p.length; k += 2) { const ex = p[k + 2] - p[k], ez = p[k + 3] - p[k + 1], u = Math.max(0, Math.min(1, ((x - p[k]) * ex + (z - p[k + 1]) * ez) / (ex * ex + ez * ez || 1))); far = Math.max(far, R - Math.hypot(x - p[k] - ex * u, z - p[k + 1] - ez * u)); }
    }
    return far;
  };
  const first = worst(l.x, l.z); if (!first) return true;
  l.into = first[0];
  const was = inLane(l.x, l.z) + 0.02, home = inHouse(cell, l.x, l.z);
  for (const side of [1, -1]) {      // (to the nearer side of the flight, else to the other)
    let x = l.x, z = l.z, m = side > 0 ? first : [first[3] - first[0], -first[1], -first[2]];
    for (let k = 0; k < 5 && m; k++) { x += m[1] * m[0]; z += m[2] * m[0]; if (Math.hypot(x - l.x, z - l.z) > most) break; m = worst(x, z); }
    if (m || Math.hypot(x - l.x, z - l.z) > most || inLane(x, z) > was || (!home && inHouse(cell, x, z))) continue;
    l.x0 = l.x; l.z0 = l.z; l.x = x; l.z = z; return true;
  }
  return false;
}
// The way down to a station stands on the pavement. Where the lanes of the map reach under it, it is moved aside; false: there is no room for it.
const isLane = (r) => !r.tunnel && r.cls !== 'path' && r.cls !== 'rail' && r.cls !== 'transit' && r.cls !== 'motorway' && r.cls !== 'service' && !(r.pr && r.pr.kind > 0 && r.pr.kind < 4);
// `path` with a flight from its upper end e to the street, going on in the direction (ux, uz) or from a landing to one side; null: no room beside the lanes and houses
function lastFlight(cell, lanes, path, e, half, ground, ux, uz) {
  const p = path[e ? path.length - 1 : 0], room = half * 2 + 0.1;
  for (const t of [0, 1, -1]) {
    const dx = t ? uz * t : ux, dz = t ? -ux * t : uz, x0 = p.x + (t ? ux * room / 2 + dx * room / 2 : 0), z0 = p.z + (t ? uz * room / 2 + dz * room / 2 : 0);
    let far = 0, y = p.y, v = 0;
    while (far < FAR) { far += TREAD; y += RISE; v = ground(x0 + dx * far, z0 + dz * far); if (y >= v) break; }
    if (far >= FAR) continue;
    const n = Math.max(1, Math.round((v - p.y) / RISE)), add = t ? [{ x: p.x + ux * room / 2, z: p.z + uz * room / 2, y: p.y, steps: 0 }, { x: x0, z: z0, y: p.y, steps: 0 }] : [];
    add.push({ x: x0 + dx * far, z: z0 + dz * far, y: v, steps: n });
    const w = path.map((q) => ({ ...q }));
    if (e) w.push(...add); else { for (const q of add) { w[0].steps = q.steps; w.unshift({ ...q, steps: 0 }); } }
    if (!clearOf(lanes, w, half, ground)) continue;
    const f = e ? w[w.length - 1] : w[0], a = e ? w[w.length - 2] : w[1];
    if ([0.35, 0.7, 1].some((s) => inHouse(cell, a.x + (f.x - a.x) * s, a.z + (f.z - a.z) * s))) continue;
    return w;
  }
  return null;
}
function clearOf(lanes, path, half, ground) {
  const top = path.filter((p) => ground(p.x, p.z) - p.y < LID);
  if (!top.length || path.every((p) => ground(p.x, p.z) - p.y > 1.5)) return true;
  let mx = 0, mz = 0, x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const p of path) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
  // (it is moved by 6 m at most)
  lanes = lanes.filter((r) => { const R = r.width / 2 + half + 6.5; return !(x1 < r.x0 - R || x0 > r.x1 + R || z1 < r.z0 - R || z0 > r.z1 + R); });
  const worst = () => {
    let w = 0, ux = 0, uz = 0;
    for (let i = 0; i < path.length; i++) for (let k = 0, m = i + 1 < path.length ? Math.max(3, Math.ceil(Math.hypot(path[i + 1].x - path[i].x, path[i + 1].z - path[i].z))) : 1; k < m; k++) {
      const t = k / m, a = path[i], b = path[i + 1] || a, x = a.x + (b.x - a.x) * t + mx, z = a.z + (b.z - a.z) * t + mz, y = a.y + (b.y - a.y) * t;
      if (ground(x, z) - y > LID) continue;
      for (const r of lanes) {
        const R = r.width / 2 + half + 0.35;
        if (x < r.x0 - R || x > r.x1 + R || z < r.z0 - R || z > r.z1 + R) continue;
        const p = r.pts;
        for (let k = 0; k + 3 < p.length; k += 2) {
          const ex = p[k + 2] - p[k], ez = p[k + 3] - p[k + 1], u = Math.max(0, Math.min(1, ((x - p[k]) * ex + (z - p[k + 1]) * ez) / (ex * ex + ez * ez || 1))), dx = x - p[k] - ex * u, dz = z - p[k + 1] - ez * u, d = Math.hypot(dx, dz);
          if (R - d > w) { w = R - d; ux = d > 0.05 ? dx / d : 1; uz = d > 0.05 ? dz / d : 0; }
        }
      }
    }
    return [w, ux, uz];
  };
  for (let n = 0; n < 8; n++) {
    const [w, ux, uz] = worst();
    if (w < 0.05) { for (const p of path) { p.x += mx; p.z += mz; } return true; }
    mx += ux * (w + 0.02); mz += uz * (w + 0.02);
    if (Math.hypot(mx, mz) > 6) return false;
  }
  return false;
}
// A flight that is measured from the middle of a deck goes down below its floor: the first steps would lie under it, and at its edge they would be
// a drop. It begins at the edge then, a little steeper for that.
function fromEdge(ways, path) {
  const n = path.length, e = path[0].y > path[n - 1].y ? 0 : 1, P = e ? path.slice().reverse() : path, top = P[0];
  if (Math.abs(P[n - 1].y - top.y) < 1.2) return path;
  const on = (x, z) => ways.some((r) => {
    if (x < r.x0 - 9 || x > r.x1 + 9 || z < r.z0 - 9 || z > r.z1 + 9) return false;
    const q = r.pts, half = r.width / 2 + (r.cls === 'path' ? 0 : r.sidewalk || 0);
    for (let i = 0, c = r.s0; i + 3 < q.length; i += 2) {
      const ex = q[i + 2] - q[i], ez = q[i + 3] - q[i + 1], l = Math.hypot(ex, ez) || 1e-6, t = ((x - q[i]) * ex + (z - q[i + 1]) * ez) / (l * l);
      if (t >= 0 && t <= 1 && Math.hypot(q[i] + ex * t - x, q[i + 1] + ez * t - z) < half && Math.abs(profileY(r.pr, c + l * t) - top.y) < 0.75) return true;
      c += l;
    }
    return false;
  });
  // the first leg down, and how far along it the deck reaches
  let a = 0; while (a + 2 < n && top.y - P[a + 1].y < 0.25) a++;
  const A = P[a], B = P[a + 1], l = Math.hypot(B.x - A.x, B.z - A.z), at = (s) => [A.x + (B.x - A.x) * s / l, A.z + (B.z - A.z) * s / l];
  if (l < 1 || A.y - B.y < 1) return path;
  // (a flight that leaves the deck at a slant lies under it for longer; what is left of it stays no steeper than 40 degrees)
  let d = 0; while (d < 5.2 && on(...at(d + 0.05))) d += 0.05;
  if (d < 0.2 || d >= 5.2 || (d > 3.2 || d > l * 0.45) && !(l - d > 1 && (A.y - B.y) / (l - d + 0.15) < 0.84) || (A.y - B.y) * d / l < 0.4) return path;
  const [x, z] = at(d - 0.15), steps = e ? A.steps : B.steps;
  const Q = [...P.slice(0, a + 1), { x, z, y: A.y, steps: 0 }, ...P.slice(a + 1)].map((q) => ({ ...q }));
  // (the number of steps stands with the later one of two points)
  if (!e) { Q[a + 2].steps = steps; return Q; }
  Q[a + 1].steps = steps; Q[a].steps = 0; return Q.reverse();
}
// The raised way at, or near, the end p of a stair that leads on in the direction (ux, uz): null, or { far: 0 when one stands on it already, x, z, y a place on it }
function toWay(ways, p, ux, uz) {
  let best = null, bd = 7;
  for (const r of ways) {
    if (p.x < r.x0 - 9 || p.x > r.x1 + 9 || p.z < r.z0 - 9 || p.z > r.z1 + 9) continue;
    const q = r.pts, half = r.width / 2 + (r.cls === 'path' ? 0 : r.sidewalk || 0);
    for (let i = 0, c = r.s0; i + 3 < q.length; i += 2) {
      const ex = q[i + 2] - q[i], ez = q[i + 3] - q[i + 1], l = Math.hypot(ex, ez) || 1e-6, t = Math.max(0, Math.min(1, ((p.x - q[i]) * ex + (p.z - q[i + 1]) * ez) / (l * l))), x = q[i] + ex * t, z = q[i + 1] + ez * t, d = Math.hypot(x - p.x, z - p.z), y = profileY(r.pr, c + l * t);
      c += l;
      if (d >= bd || Math.abs(y - p.y) > 0.75) continue;
      const side = t > 0 && t < 1;
      if (side && d < half - 0.35) { bd = 0; best = { far: 0 }; continue; }
      if (d > 0.2 && ((x - p.x) * ux + (z - p.z) * uz) / d < -0.35) continue;
      if (d > half + 6) continue;
      const over = side ? Math.max(0.1, d - half + 0.8) / d : (d + 0.5) / Math.max(d, 0.05);       // (from the side a step onto it, from its end half a metre in)
      bd = d; best = { far: d, x: p.x + (x - p.x) * over, z: p.z + (z - p.z) * over, y };
    }
  }
  return best;
}
const D0 = { d: 0, e: 0, over: 0, end: 0, i: 0, t: 0 };
// is a piece of a way one of these stairs, all along?
// (what the map's line knows of its height is its two ends only: it may lie some metres off in between, if it rises the same way along the same line)
// (or it lies over one of them in plan from end to end: where that leads down below a roof the survey has the roof for the way, up and down again; and where it
// turns, the map's line has the height of its ends only)
function isStair(list, p) {
  if (p.ey && overStair(list, p)) return true;
  const q = p.pts, n = q.length >> 1, up = p.ey ? p.ey[n - 1] - p.ey[0] : 0;
  let ok = 0, all = 0;
  for (let i = 0; i + 1 < n; i++) for (const t of [0.15, 0.5, 0.85]) {
    const x = q[i * 2] + (q[i * 2 + 2] - q[i * 2]) * t, z = q[i * 2 + 1] + (q[i * 2 + 3] - q[i * 2 + 1]) * t, y = p.ey ? p.ey[i] + (p.ey[i + 1] - p.ey[i]) * t : NaN, w = Math.hypot(q[i * 2 + 2] - q[i * 2], q[i * 2 + 3] - q[i * 2 + 1]);
    all += w;
    for (const s of list) {
      const b = s.box;
      if (x < b[0] || x > b[2] || z < b[1] || z > b[3]) continue;
      const h = deckAt(s.flat || (s.flat = flatOf(s.L)), s.L.y, x, z, D0);
      if (D0.e < 0.9 && !(Math.abs(h - y) > (sameWay(s, q, n, up) ? 5.5 : 1.8))) { ok += w; break; }
    }
  }
  return ok >= all * (p.ey ? 0.45 : 0.8);          // (the map draws a stair up to the middle of its bridge)
}
function overStair(list, p) {
  const q = p.pts, n = q.length >> 1;
  let lo = Infinity, hi = -Infinity;
  for (const y of p.ey) { lo = Math.min(lo, y); hi = Math.max(hi, y); }
  const hump = hi - Math.max(p.ey[0], p.ey[n - 1]), begins = (s) => [0, n - 1].some((i) => { const h = deckAt(s.flat || (s.flat = flatOf(s.L)), s.L.y, q[i * 2], q[i * 2 + 1], D0); return D0.e < 0.9 && Math.abs(h - p.ey[i]) < 0.5; });
  for (const s of list) {
    if (s.box[0] > p.x1 || s.box[2] < p.x0 || s.box[1] > p.z1 || s.box[3] < p.z0) continue;
    let a = Infinity, b = -Infinity, ok = 0, all = 0;
    for (const y of s.L.y) { a = Math.min(a, y); b = Math.max(b, y); }
    if (!(s.under && (s.problem & 32) ? hump > 1.5 : (lo > a - 0.8 && hi < b + 0.8) || begins(s))) continue;
    for (let i = 0; i + 1 < n; i++) for (const t of [0.15, 0.5, 0.85]) {
      const w = Math.hypot(q[i * 2 + 2] - q[i * 2], q[i * 2 + 3] - q[i * 2 + 1]);
      all += w;
      deckAt(s.flat || (s.flat = flatOf(s.L)), s.L.y, q[i * 2] + (q[i * 2 + 2] - q[i * 2]) * t, q[i * 2 + 1] + (q[i * 2 + 3] - q[i * 2 + 1]) * t, D0);
      if (D0.e < 0.9) ok += w;
    }
    if (all > 0 && ok >= all * 0.9) return true;
  }
  return false;
}
function sameWay(s, q, n, up) {
  const L = s.L, k = L.n - 1, dx = L.x[k] - L.x[0], dz = L.z[k] - L.z[0], ex = q[n * 2 - 2] - q[0], ez = q[n * 2 - 1] - q[1], c = (dx * ex + dz * ez) / ((Math.hypot(dx, dz) * Math.hypot(ex, ez)) || 1);
  return Math.abs(c) > 0.94 && (L.y[k] - L.y[0]) * c * up > 0;
}
const flatOf = (L) => { const p = new Float64Array(L.n * 2); for (let i = 0; i < L.n; i++) { p[i * 2] = L.x[i]; p[i * 2 + 1] = L.z[i]; } return p; };
// (a stair that ends within the outline of a station has its floor there: that house is no obstacle, only another one is)
function sameHouse(cell, p, ux, uz, far) {
  for (let d = 0; d <= far; d += 0.6) if (!inHouse(cell, p.x + ux * d, p.z + uz * d)) return false;
  for (const b of cell.buildings) if (!(b.minH >= 2) && pointInRing(b.ring, p.x, p.z) && pointInRing(b.ring, p.x + ux * far, p.z + uz * far)) return true;
  return false;
}
// Is there room for the base below the end p of a stair: 1.2 m on in the direction (ux, uz), w to each side? Not in a carriageway, on a track or a platform's way, in the flight of
// another stair, across a footway, nor in a house it does not stand in already.
function baseRoom(cell, found, f, p, ux, uz, w) {
  for (const d of [0.1, 0.65, 1.2]) for (const o of [-w, 0, w]) {
    const x = p.x + ux * d - uz * o, z = p.z + uz * d + ux * o;
    if (!free(cell, x, z, 0.05, p) || inWay(cell, x, z, 0.05, p.y + 1)) return false;
    for (const q of found) if (q !== f) for (let i = 0, P = q.s.path; i + 1 < P.length; i++) {
      const ex = P[i + 1].x - P[i].x, ez = P[i + 1].z - P[i].z, t = Math.max(0, Math.min(1, ((x - P[i].x) * ex + (z - P[i].z) * ez) / (ex * ex + ez * ez || 1)));
      if (Math.abs(P[i].y + (P[i + 1].y - P[i].y) * t - p.y) < 2.5 && Math.hypot(P[i].x + ex * t - x, P[i].z + ez * t - z) < q.s.width / 2) return false;
    }
  }
  const cx = p.x + ux * 0.6, cz = p.z + uz * 0.6;
  for (const rd of cell.roads) if (rd.cls === 'path' && rd.sub !== 'steps' && !rd.tunnel && !rd.ey) for (let i = 0, q = rd.pts; i + 3 < q.length; i += 2) {
    const ex = q[i + 2] - q[i], ez = q[i + 3] - q[i + 1], l = Math.hypot(ex, ez) || 1, t = Math.max(0, Math.min(1, ((cx - q[i]) * ex + (cz - q[i + 1]) * ez) / (l * l)));
    if (Math.abs(ex * uz - ez * ux) / l > 0.5 && Math.hypot(q[i] + ex * t - cx, q[i + 1] + ez * t - cz) < 0.6 + rd.width / 4) return false;
  }
  return true;
}
function inHouse(cell, x, z, but) {
  for (const b of cell.buildings) {
    if (but && pointInRing(b.ring, but.x, but.z)) continue;
    if (b.minH >= 2 || Math.abs(x - b.cx) > b.rad + 1 || Math.abs(z - b.cz) > b.rad + 1) continue;
    const r = b.ring;
    let on = false;
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > z) !== (r[j + 1] > z) && x < (r[j] - r[i]) * (z - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) on = !on;
    if (on) return true;
  }
  return false;
}

// Where the ground lies higher than the steps it opens; along such stretches there are walls, and nobody steps over them where they are high.
function cuts(cell, st, ground) {
  const { L, S, G, Y, m, half } = st, cut = cell.low.cut, a = [0, 0, 0], b = [0, 0, 0], lap = half + HALF * 0.5;
  st.cut = new Uint8Array(m);
  for (let i = 0; i < m; i++) {
    const g = Math.max(G[i * 3], G[i * 3 + 1], G[i * 3 + 2], G[i * 3 + 3], G[i * 3 + 4], G[i * 3 + 5]), y = Math.min(Y[i], Y[i + 1]), deep = Math.min(G[i * 3 + 2] - Y[i], G[i * 3 + 5] - Y[i + 1]);
    if (g > y - 0.12 && !(st.under && deep > LID)) st.cut[i] = 1;
  }
  let any = false;
  if (!st.under) any = dug(cell, st, ground);
  else for (let i = 0; i < m; i++) if (st.cut[i]) {
    any = true;
    const p = [];
    at(L, S[i], lap, a); at(L, S[i + 1], lap, b); p.push(a[0], a[2], b[0], b[2]);
    cut.edges.push({ p: [a[0], a[2], b[0], b[2]], n: 2 });
    at(L, S[i + 1], -lap, a); at(L, S[i], -lap, b); p.push(a[0], a[2], b[0], b[2]);
    cut.edges.push({ p: [b[0], b[2], a[0], a[2]], n: 2 });
    cut.quads.push({ p });
    if (i === 0 || !st.cut[i - 1]) cut.edges.push({ p: [p[0], p[1], p[6], p[7]], n: 2 });
    if (i === m - 1 || !st.cut[i + 1]) cut.edges.push({ p: [p[2], p[3], p[4], p[5]], n: 2 });
  }
  st.open = any;
  if (!st.own) return;
  for (const s of [1, -1]) {
    let run = null;
    const end = () => { if (run && run.pts.length > 2) cell.barriers.push({ pts: Float64Array.from(run.pts), y: Float32Array.from(run.y), low: 1 }); run = null; };
    for (let i = 0; i <= m; i++) {
      const g = G[i * 3 + (s > 0 ? 0 : 1)];
      if (g - Y[i] < 0.6 || !(st.cut[i] || (i && st.cut[i - 1]))) { end(); continue; }
      at(L, S[i], s * (half + HALF), a);
      (run = run || { pts: [], y: [] }).pts.push(a[0], a[2]); run.y.push(g);
    }
    end();
  }
}
// A stair out of doors: the ground opens only where it really lies above the steps, half a metre by half a metre along it and in five strips across.
// (Beside a bank the one side of a flight may lie in the ground and the other hang above it: under steps of steel one would look into the hole.)
const ACROSS = [-1, -0.6, -0.2, 0.2, 0.6, 1];
function dug(cell, st, ground) {
  const { L, half } = st, cut = cell.low.cut, all = L.c[L.n - 1], n = Math.max(1, Math.ceil(all / 0.5)), lap = half + HALF * 0.5, a = [0, 0, 0], b = [0, 0, 0], q = [0, 0, 0];
  const high = (s, u) => { at(L, s, u, q); return ground(q[0], q[2]) > q[1] - 0.12; };
  const edge = (s, t, u, v) => { at(L, s, u, a); at(L, t, v, b); cut.edges.push({ p: [a[0], a[2], b[0], b[2]], n: 2 }); };
  let was = null, any = false;
  for (let i = 0; i <= n; i++) {
    let r = null;
    if (i < n && st.cut[Math.min(st.m - 1, Math.floor((i + 0.5) / n * st.m))]) for (let k = 0; k < 5; k++) {
      const u = ACROSS[k] * half, v = ACROSS[k + 1] * half, s0 = all * i / n, s1 = all * (i + 1) / n;
      if (high(s0, u) || high(s0, v) || high(s1, u) || high(s1, v)) r = [r ? r[0] : ACROSS[k] * lap, ACROSS[k + 1] * lap];
    }
    const s = all * i / n;
    // (the line across between this piece and the last: an edge where only one of them is open)
    if (was && r) { for (const k of [0, 1]) if (was[k] !== r[k]) edge(s, s, was[k], r[k]); } else if (was || r) { const w = was || r; edge(s, s, w[0], w[1]); }
    if (r) {
      const t = all * (i + 1) / n, p = [];
      any = true;
      edge(s, t, r[1], r[1]); p.push(a[0], a[2], b[0], b[2]);
      edge(t, s, r[0], r[0]); p.push(a[0], a[2], b[0], b[2]);
      cut.quads.push({ p });
    }
    was = r;
  }
  return any;
}
// Is there a roof over the top of a stair that goes down to a station? { s0, s1: from where to where along it, e: its upper end, y: the ground there }
function roofOver(cell, st) {
  const { L, S, G, Y, m } = st, e = L.y[0] > L.y[L.n - 1] ? 0 : 1, k = e ? m : 0, g = Math.max(G[k * 3], G[k * 3 + 1], G[k * 3 + 2]), top = Y[k], all = L.c[L.n - 1];
  if (Math.abs(top - g) > 1 || top - Y[e ? 0 : m] < 1.5) return null;
  const x = L.x[e ? L.n - 1 : 0], z = L.z[e ? L.n - 1 : 0];
  if (!st.name && !st.covered && !cell.low.roofs.some((r) => { for (let i = 0; i < r.length; i += 2) if (Math.hypot(r[i] - x, r[i + 1] - z) < 6) return true; return false; })) return null;
  let far = all;
  for (let i = 0; i <= m; i++) { const j = e ? m - i : i; if (G[j * 3 + 2] - Y[j] > LID) { far = Math.abs(S[j] - S[k]); break; } }
  return { e, y: Math.max(g, top), len: Math.min(all, far + 0.4) };
}
// The lower end of a stair that leads to rooms nobody can enter yet: a shutter across it.
function shutEnd(cell, st) {
  const { L } = st, e = st.shut, s = e ? L.c[L.n - 1] : 0, a = [0, 0, 0], b = [0, 0, 0];
  at(L, Math.max(0, s + (e ? -0.05 : 0.05)), st.half, a); at(L, Math.max(0, s + (e ? -0.05 : 0.05)), -st.half, b);
  st.gate = [a[0], a[2], b[0], b[2], a[1]];
  if (st.own) cell.low.gates.push(st);
}
// What carries somebody: the line through the middle of the treads. A stair that turns above or below itself is several floors.
function floors(cell, st) {
  if (st.indoors) return;
  const L = st.L, pts = [], ey = [], q = [0, 0, 0], put = (s, y) => { at(L, s, 0, q); const n = pts.length; if (n && Math.hypot(q[0] - pts[n - 2], q[2] - pts[n - 1]) < 0.02) { ey[ey.length - 1] = y; return; } pts.push(q[0], q[2]); ey.push(y); };
  put(0, L.y[0]);
  for (const [a, b, c] of L.run) {
    const s0 = L.c[a], s1 = L.c[b], l = s1 - s0, y0 = L.y[a], y1 = L.y[b];
    if (l < 0.02) continue;
    if (c < 1) { for (let i = a + 1; i <= b; i++) put(L.c[i], L.y[i]); continue; }
    const d = l / c;
    const cutsAt = [s0 + d / 2, s1 - d / 2];
    for (let i = a + 1; i < b; i++) cutsAt.push(L.c[i]);
    cutsAt.push(s1);
    cutsAt.sort((x, y) => x - y);
    for (const s of cutsAt) put(s, y1 > y0 ? treadY((s - s0) / d, y0, y1, c) : treadY((s1 - s) / d, y1, y0, c));
  }
  const pieces = split(pts, ey, st.half * 2);
  for (const [p, y] of pieces) {
    const d = { pts: Float64Array.from(p), ey: Float32Array.from(y), l: st.half, r: st.half, th: 0.25, path: true, rail: false, motor: false, stair: 1, x0: Infinity, z0: Infinity, x1: -Infinity, z1: -Infinity };
    if (st.open || st.under) d.low = 1;
    if (st.under) d.under = 1;
    for (let i = 0; i < p.length; i += 2) { d.x0 = Math.min(d.x0, p[i]); d.x1 = Math.max(d.x1, p[i]); d.z0 = Math.min(d.z0, p[i + 1]); d.z1 = Math.max(d.z1, p[i + 1]); }
    const m = st.half + 0.1; d.x0 -= m; d.z0 -= m; d.x1 += m; d.z1 += m;
    cell.decks.push(d);
  }
}
// Height for the feet k treads up a flight of c steps from y0 to y1: up the first step within half a tread, then from the middle of one to the next
function treadY(k, y0, y1, c) { return y0 + (y1 - y0) / c * Math.min(c, k < 0.5 ? k * 2 : k + 0.5); }
function split(p, y, w) {
  const n = p.length >> 1;
  let over = false;
  for (let i = 0; i + 1 < n && !over; i++) for (let j = i + 2; j + 1 < n; j++) {
    const ax = (p[i * 2] + p[i * 2 + 2]) / 2, az = (p[i * 2 + 1] + p[i * 2 + 3]) / 2, bx = p[j * 2], bz = p[j * 2 + 1], ex = p[j * 2 + 2] - bx, ez = p[j * 2 + 3] - bz, l2 = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((ax - bx) * ex + (az - bz) * ez) / l2));
    if (Math.hypot(bx + ex * t - ax, bz + ez * t - az) < w && Math.abs(y[j] + (y[j + 1] - y[j]) * t - (y[i] + y[i + 1]) / 2) > 0.8) { over = true; break; }
  }
  if (!over) return [[p, y]];
  const out = [];
  let P = [p[0], p[1]], Y = [y[0]], turn = 0, hx = 0, hz = 0;
  for (let i = 0; i + 1 < n; i++) {
    const ex = p[i * 2 + 2] - p[i * 2], ez = p[i * 2 + 3] - p[i * 2 + 1], l = Math.hypot(ex, ez) || 1, ux = ex / l, uz = ez / l;
    if (hx || hz) turn += Math.atan2(hx * uz - hz * ux, hx * ux + hz * uz);
    hx = ux; hz = uz;
    if (Math.abs(turn) > 1.2 && l > 0.15) {
      const mx = p[i * 2] + ex / 2, mz = p[i * 2 + 1] + ez / 2, my = (y[i] + y[i + 1]) / 2;
      P.push(mx, mz); Y.push(my); out.push([P, Y]); P = [mx, mz]; Y = [my]; turn = 0;
    }
    P.push(p[i * 2 + 2], p[i * 2 + 3]); Y.push(y[i + 1]);
  }
  out.push([P, Y]);
  return out;
}

// ---------------------------------------------------------------------------------------------
/** fine: a mesh for what is seen from near by only (handrails, small bars, the steps in the ground) */
export function* buildStairs(g, cell, fine) {
  if (!cell.stairs) return;
  let n = 0;
  for (const st of cell.stairs) {
    if (st.indoors) continue;
    body(g, cell, st, fine || g);
    if ((++n & 3) === 0 && due()) yield;
  }
  for (const st of cell.stairs) if (st.roof) entrance(g, cell, st, fine || g);
  for (const l of cell.lifts) if (!inHouse(cell, l.x, l.z)) lift(g, cell, l, fine || g);     // (a shaft in a house is the affair of that house)
}
function body(g, cell, st, fine) {
  const { L, half, S, G, Y, m } = st, ox = cell.ox, oz = cell.oz, solid = st.build !== 'open', a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0], d = [0, 0, 0], q = [0, 0, 0];
  const mine = (s) => { at(L, s, 0, q); return inside(cell, q[0], q[2]); };
  const pc = st.color ? tone(parseInt(st.color.slice(1), 16)) : RAIL_COL[Math.abs(Math.floor(L.x[0] / 60) * 7 + Math.floor(L.z[0] / 60) * 13) % RAIL_COL.length];
  const moving = st.kind !== 'steps', tc = moving ? RIB : solid && !st.under ? STONE : TREADC, rc = moving ? METAL : solid && !st.under ? STONER : RISERC, side = moving ? METAL : solid ? WALLC : pc;
  const loc = (v) => { v[0] -= ox; v[2] -= oz; return v; };
  const deep = (s) => { if (!st.under) return 1; let i = Math.min(m - 1, Math.floor(s / S[m] * m)); const e = Math.max(G[i * 3 + 2] - Y[i], 0); return e > LID ? Math.max(0.12, 0.5 - (e - LID) * 0.12) : e > 1 ? 1 - (e - 1) * 0.24 : 1; };
  const w = moving ? half - 0.05 : half, gs = st.under ? fine : g;
  let rc0 = null, rh = 0;
  const run = railRun((...p) => railing(fine, rc0, ...p, rh)), bar = (c, ax, ay, az, bx, by, bz, sa, sb, H) => { if (c !== rc0 || H !== rh) { run.end(); rc0 = c; rh = H; } run.add(ax, ay, az, bx, by, bz, sa, sb); };
  for (const [i0, i1, k] of L.run) {
    const s0 = L.c[i0], s1 = L.c[i1], y0 = L.y[i0], y1 = L.y[i1], l = s1 - s0;
    if (l < 0.02) continue;
    if (!k) {
      for (let i = i0; i < i1; i++) for (let v = 0, n = Math.max(1, Math.ceil((L.c[i + 1] - L.c[i]) / 4)); v < n; v++) {      // (in pieces: each cell draws what lies in it)
        const u0 = L.c[i] + (L.c[i + 1] - L.c[i]) * v / n, u1 = L.c[i] + (L.c[i + 1] - L.c[i]) * (v + 1) / n;
        if (!mine((u0 + u1) / 2)) continue;
        loc(at(L, u0, w, a)); loc(at(L, u1, w, b)); loc(at(L, u1, -w, c)); loc(at(L, u0, -w, d));
        face(g, tint(tc, deep(u0)), a, b, c, d, 0, 1, 0);
        if (!solid) { loc(at(L, u0, half + HALF, a)); loc(at(L, u1, half + HALF, b)); loc(at(L, u1, -half - HALF, c)); loc(at(L, u0, -half - HALF, d)); for (const v of [a, b, c, d]) v[1] -= 0.3; face(g, side, a, b, c, d, 0, -1, 0); }
      }
      continue;
    }
    const r = (y1 - y0) / k, t = l / k, up = r > 0;
    // (from farther away a ramp stands for the steps: it touches their inner corners from below)
    if (gs !== fine) for (let i = i0; i < i1; i++) {
      const u0 = L.c[i], u1 = L.c[i + 1];
      if (!mine((u0 + u1) / 2)) continue;
      loc(at(L, u0, w, a)); loc(at(L, u1, w, b)); loc(at(L, u1, -w, c)); loc(at(L, u0, -w, d));
      a[1] = d[1] = y0 + r * k * (u0 - s0) / l - 0.03; b[1] = c[1] = y0 + r * k * (u1 - s0) / l - 0.03;
      face(g, tint(tc, 0.86 * deep((u0 + u1) / 2)), a, b, c, d, 0, 1, 0);
    }
    for (let e = 0; e < k; e++) {
      const u0 = s0 + t * e, u1 = u0 + t, sm = (u0 + u1) / 2;
      if (!mine(sm)) continue;
      const y = up ? y0 + r * (e + 1) : y0 + r * e, low = up ? y - r : y + r, v = up ? u0 : u1, f = deep(sm);
      loc(at(L, u0, w, a)); loc(at(L, u1, w, b)); loc(at(L, u1, -w, c)); loc(at(L, u0, -w, d));
      a[1] = b[1] = c[1] = d[1] = y;
      face(fine, tint(tc, f), a, b, c, d, 0, 1, 0);
      loc(at(L, v, w, a)); loc(at(L, v, -w, b));
      const dx = b[2] - a[2], dz = a[0] - b[0], o = up ? -1 : 1;                 // (the riser looks down the flight)
      face(fine, tint(rc, f), [a[0], low, a[2]], [b[0], low, b[2]], [b[0], y, b[2]], [a[0], y, a[2]], dx * o, 0, dz * o);
    }
    if (!solid) for (let i = i0; i < i1; i++) {                                 // the plate below the steps
      const u0 = L.c[i], u1 = L.c[i + 1];
      if (!mine((u0 + u1) / 2)) continue;
      loc(at(L, u0, half + HALF, a)); loc(at(L, u1, half + HALF, b)); loc(at(L, u1, -half - HALF, c)); loc(at(L, u0, -half - HALF, d));      // (as wide as the strings: they are closed below)
      for (const v of [a, b, c, d]) v[1] -= 0.3;
      face(g, side, a, b, c, d, 0, -1, 0);
    }
  }
  // ---- both sides: stringers of steel, or walls of stone and concrete that go down into the ground and hold it back
  const rail = !st.under && (st.build === 'open' || Math.abs(L.y[L.n - 1] - L.y[0]) > 1.2 || st.left || st.right);
  for (const s of [1, -1]) {
    let arc = 0;
    for (let i = 0; i + 1 < L.n; i++) {
      const u0 = L.c[i], u1 = L.c[i + 1], parts = solid ? Math.max(1, Math.ceil((u1 - u0) / 3)) : 1;
      if (u1 - u0 < 0.02) continue;
      for (let e = 0; e < parts; e++) {
        const v0 = u0 + (u1 - u0) * e / parts, v1 = u0 + (u1 - u0) * (e + 1) / parts;
        if (!mine((v0 + v1) / 2)) continue;
        const gr = (v) => { const f = v / S[m] * m, k = Math.min(m - 1, Math.floor(f)), t = f - k, j = s > 0 ? 0 : 1; return G[k * 3 + j] + (G[k * 3 + 3 + j] - G[k * 3 + j]) * t; };
        const g0 = gr(v0), g1 = gr(v1), f = deep((v0 + v1) / 2);
        loc(at(L, v0, s * half, a)); loc(at(L, v1, s * half, b)); loc(at(L, v0, s * (half + HALF), c)); loc(at(L, v1, s * (half + HALF), d));
        const ya = a[1], yb = b[1], lid = st.under && (g0 - ya > LID || g1 - yb > LID);
        const over = moving ? 0.9 : 0.14, sunk0 = g0 > ya + 0.1, sunk1 = g1 > yb + 0.1;
        const ta = lid ? ya + LID - 0.3 : Math.max(ya + over, sunk0 ? g0 + (st.under ? 0.15 : 0.08) : -1e9), tb = lid ? yb + LID - 0.3 : Math.max(yb + over, sunk1 ? g1 + (st.under ? 0.15 : 0.08) : -1e9);
        const ba = solid ? Math.min(ya, g0) - 0.4 : ya - 0.3, bb = solid ? Math.min(yb, g1) - 0.4 : yb - 0.3, nx = c[0] - a[0], nz = c[2] - a[2], k = tint(side, f);
        face(gs, k, [a[0], ya - 0.2, a[2]], [b[0], yb - 0.2, b[2]], [b[0], tb, b[2]], [a[0], ta, a[2]], -nx, 0, -nz);
        if (!lid) {
          face(g, k, [c[0], ba, c[2]], [d[0], bb, d[2]], [d[0], tb, d[2]], [c[0], ta, c[2]], nx, 0, nz);
          face(g, k, [a[0], ta, a[2]], [b[0], tb, b[2]], [d[0], tb, d[2]], [c[0], ta, c[2]], 0, 1, 0);
          const mx = (a[0] + c[0]) / 2, mz = (a[2] + c[2]) / 2, ex = (b[0] + d[0]) / 2, ez = (b[2] + d[2]) / 2;
          if (moving) strip(fine, DARK, [mx, ta, mz], [ex, tb, ez], 0.05, 0.06);
          else if (st.under || g0 - ya > 1 || g1 - yb > 1) { if (Math.max(g0 - ya, g1 - yb) > 0.5) bar(pc, mx, ta, mz, ex, tb, ez, arc + v0, arc + v1, st.under ? 1.0 : 1.05); }
          else if (rail) bar(solid ? METAL : pc, mx, ta, mz, ex, tb, ez, arc + v0, arc + v1, solid ? 0.85 : OPEN - 0.14);
        } else if (s > 0) {                                                       // the ceiling below the ground
          const e0 = loc(at(L, v0, -half, [0, 0, 0])), e1 = loc(at(L, v1, -half, [0, 0, 0]));
          face(gs, tint(WALLC, f * 0.8), [a[0], ta, a[2]], [b[0], tb, b[2]], [e1[0], tb, e1[2]], [e0[0], ta, e0[2]], 0, -1, 0);
        }
      }
    }
    run.end();
    // the ends of the sides
    for (const e of [0, 1]) {
      const v = e ? L.c[L.n - 1] : 0;
      if (!mine(Math.max(0.01, Math.min(L.c[L.n - 1] - 0.01, v)))) continue;
      loc(at(L, v, s * half, a)); loc(at(L, v, s * (half + HALF), c)); const i = e ? L.n - 1 : 0, dx = -L.mz[i] * (e ? 1 : -1), dz = L.mx[i] * (e ? 1 : -1), y = a[1];
      face(g, side, [a[0], y - 0.4, a[2]], [c[0], y - 0.4, c[2]], [c[0], y + (moving ? 0.9 : 0.14), c[2]], [a[0], y + (moving ? 0.9 : 0.14), a[2]], dx, 0, dz);
    }
  }
  // … and of an open stair the plate between them (or one looks into the hollow under the steps)
  if (!solid) for (const e of [0, 1]) {
    const v = e ? L.c[L.n - 1] : 0, i = e ? L.n - 1 : 0, o = e ? 1 : -1;
    if (!mine(Math.max(0.01, Math.min(L.c[L.n - 1] - 0.01, v)))) continue;
    loc(at(L, v, half, a)); loc(at(L, v, -half, b));
    face(g, side, [a[0], a[1] - 0.3, a[2]], [b[0], b[1] - 0.3, b[2]], [b[0], b[1] - 0.01, b[2]], [a[0], a[1] - 0.01, a[2]], -L.mz[i] * o, 0, L.mx[i] * o);
  }
  // a handrail in the middle of a wide stair
  if (!moving && (st.center || half > 2.4)) for (const [i0, i1, k] of L.run) if (k > 2) for (let i = i0; i < i1; i++) {
    if (!mine((L.c[i] + L.c[i + 1]) / 2)) continue;
    loc(at(L, L.c[i], 0, a)); loc(at(L, L.c[i + 1], 0, b));
    railing(fine, METAL, a[0], a[1], a[2], b[0], b[1], b[2], L.c[i], L.c[i + 1], 0.85, true);
  }
  // the base under an end that stands above the ground: down into the lowest ground under its corners
  for (const [x, z, ux, uz, y] of st.base || []) if (inside(cell, x, z)) {
    const w = half + HALF - 0.02, l = 0.59, K = [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([s, t]) => [x + ux * l * s - uz * w * t, z + uz * l * s + ux * w * t]), y0 = Math.min(y - 0.5, seatOf(cell, K) - 0.4);
    box(g, WALLC, x - ox, z - oz, l, w, ux, uz, y0, y - 0.05);
    cell.columns.push({ x, z, ux, uz, a: l, w, y1: y - 0.25 });
  }
  // posts below a landing that hangs free (the data has the columns of the bridge, not those of its stairs)
  if (!solid) for (const [i0, i1, k] of L.run) {
    const s = (L.c[i0] + L.c[i1]) / 2;
    if ((k && L.c[i1] - L.c[i0] < 9) || i0 === 0 || i1 === L.n - 1 || !mine(s)) continue;
    at(L, s, 0, q);
    const y = cell.lat.heightAt(q[0], q[2]);
    if (q[1] - y < 1.4 || !free(cell, q[0], q[2], 0.4) || inWay(cell, q[0], q[2], 0.15, q[1] - 0.25)) continue;
    box(g, side, q[0] - ox, q[2] - oz, 0.13, 0.13, -L.mz[i0], L.mx[i0], y - 0.3, q[1] - 0.25);
    cell.columns.push({ x: q[0], z: q[2], ux: 1, uz: 0, a: 0.13, w: 0.13, y1: q[1] - 0.25 });
  }
  if (st.gate && inside(cell, (st.gate[0] + st.gate[2]) / 2, (st.gate[1] + st.gate[3]) / 2) && !st.through) {
    const t = st.gate, y = t[4], dx = -L.mz[st.shut ? L.n - 1 : 0] * (st.shut ? -1 : 1), dz = L.mx[st.shut ? L.n - 1 : 0] * (st.shut ? -1 : 1);
    face(g, tint(SHUT, 0.35), [t[0] - ox, y - 0.1, t[1] - oz], [t[2] - ox, y - 0.1, t[3] - oz], [t[2] - ox, y + 2.7, t[3] - oz], [t[0] - ox, y + 2.7, t[1] - oz], dx, 0, dz);
  }
}
// is there room for a post: not in a carriageway, on a track or in a house
function free(cell, x, z, r, but) {
  for (const rd of cell.roads) {
    if (rd.tunnel || rd.high || (rd.cls === 'path' && rd.sub !== 'steps')) continue;
    if (x < rd.x0 - 12 || x > rd.x1 + 12 || z < rd.z0 - 12 || z > rd.z1 + 12) continue;
    const p = rd.pts, w = rd.width / 2 + r;
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ex = p[i + 2] - p[i], ez = p[i + 3] - p[i + 1], l = ex * ex + ez * ez || 1, t = Math.max(0, Math.min(1, ((x - p[i]) * ex + (z - p[i + 1]) * ez) / l));
      if (Math.hypot(p[i] + ex * t - x, p[i + 1] + ez * t - z) < w && rd.sub !== 'steps') return false;
    }
  }
  return !inHouse(cell, x, z, but);
}
// The entrance to a station: a low roof on posts over the stair that goes down, open at its front, a sign with the name of the station
// under its edge; panes above the walls at the sides and at the back.
function entrance(g, cell, st, fine) {
  const { L, half } = st, R = st.roof, all = L.c[L.n - 1], S = (d) => (R.e ? all - d : d), P = (d, o) => { const v = at(L, Math.max(0, Math.min(all, S(d))), o, [0, 0, 0]); return [v[0] - cell.ox, v[2] - cell.oz]; };
  const a = at(L, S(0), 0, [0, 0, 0]);
  if (!inside(cell, a[0], a[2])) return;
  const i = R.e ? L.n - 1 : 0, ux = -L.mz[i] * (R.e ? 1 : -1), uz = L.mx[i] * (R.e ? 1 : -1), w = half + HALF + 0.12, y = R.y, y1 = y + 2.55, n = Math.max(1, Math.round(R.len / 2.4)), out = 0.7;
  for (let k = 0; k < n; k++) {
    const d0 = R.len * k / n, d1 = R.len * (k + 1) / n, p0 = P(d0, w), p1 = P(d1, w), q0 = P(d0, -w), q1 = P(d1, -w);
    if (!k) { p0[0] += ux * out; p0[1] += uz * out; q0[0] += ux * out; q0[1] += uz * out; }
    const v = (p, h) => [p[0], h, p[1]];
    face(g, FRAME, v(p0, y1 + 0.22), v(p1, y1 + 0.22), v(q1, y1 + 0.22), v(q0, y1 + 0.22), 0, 1, 0);
    face(fine, STONE, v(p0, y1), v(p1, y1), v(q1, y1), v(q0, y1), 0, -1, 0);
    for (const [s, t, o] of [[p0, p1, 1], [q0, q1, -1]]) {
      const nx = (s[1] - t[1]), nz = (t[0] - s[0]), f = (nx * (p0[0] - q0[0]) + nz * (p0[1] - q0[1])) * o > 0 ? 1 : -1;
      face(g, FRAME, v(s, y1), v(t, y1), v(t, y1 + 0.22), v(s, y1 + 0.22), nx * f, 0, nz * f);
      const m0 = P(d0, o * (half + HALF / 2)), m1 = P(d1, o * (half + HALF / 2));
      box(g, FRAME, m0[0], m0[1], 0.05, 0.05, ux, uz, y - 0.1, y1);
      if (k === n - 1) box(g, FRAME, m1[0], m1[1], 0.05, 0.05, ux, uz, y - 0.1, y1);
      strip(fine, METAL, [m0[0], y + 1.95, m0[1]], [m1[0], y + 1.95, m1[1]], 0.02, 0.05);
    }
    if (!k) face(g, FRAME, v(p0, y1), v(q0, y1), v(q0, y1 + 0.22), v(p0, y1 + 0.22), ux, 0, uz);
    if (k === n - 1) {
      face(g, FRAME, v(p1, y1), v(q1, y1), v(q1, y1 + 0.22), v(p1, y1 + 0.22), -ux, 0, -uz);
      if (R.len < all) for (const s of [1, -1]) face(g, GLASS, v(p1, y - 0.1), v(q1, y - 0.1), v(q1, y1), v(p1, y1), ux * s, 0, uz * s);
    }
  }
}
// A lift: a shaft of glass in a steel frame, closed; doors at each level it serves
function lift(g, cell, l, fine) {
  const x = l.x - cell.ox, z = l.z - cell.oz, ux = Math.cos(l.ang), uz = Math.sin(l.ang), a = l.l / 2, w = l.w / 2, y1 = Math.max(l.y0, l.y1) + 2.8, foot = Math.min(l.y0, l.y1);
  // (the shaft goes down into the lowest ground under its corners)
  const gy = seatOf(cell, [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([s, t]) => [l.x + ux * a * s - uz * w * t, l.z + uz * a * s + ux * w * t])), y0 = (gy < foot && gy > foot - 5 ? gy : foot) - 0.4;
  box(g, GLASS, x, z, a - 0.04, w - 0.04, ux, uz, y0, y1 - 0.15);
  box(g, FRAME, x, z, a + 0.05, w + 0.05, ux, uz, y1 - 0.2, y1, true);
  for (const s of [1, -1]) for (const t of [1, -1]) box(g, FRAME, x + ux * a * s - uz * w * t, z + uz * a * s + ux * w * t, 0.07, 0.07, ux, uz, y0, y1 - 0.2);
  for (const y of [l.y0, l.y1]) {
    box(fine, FRAME, x, z, a + 0.03, w + 0.03, ux, uz, y + 2.25, y + 2.4, true);
    for (const s of [1, -1]) { const e = a + 0.02; for (const t of [0.24, -0.24]) box(fine, METAL, x + ux * e * s - uz * t * 2 * w * 0.45, z + uz * e * s + ux * t * 2 * w * 0.45, 0.02, w * 0.24, ux, uz, y, y + 2.1); }
  }
}
