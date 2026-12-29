// Houses whose height the map does not know, with the height the laser scan has for them (in the cell worker: no three.js, no page).
// The game has to guess the height of nine houses in ten that the map draws. Most of these guesses are never seen, a real model stands there; but
// beside and under the raised railways and expressways there are outlines without a model (the outline of a viaduct, of a station that was rebuilt, of
// an air terminal the expressway runs through), and a guess there is a tower over the tracks. The scan covers these places:
//   kind 0  the outline lies on a tower, a pier or an anchorage of a landmark bridge: the bridge is drawn from its own file, no house
//   kind 1  one height for the house
//   kind 2  parts: 0 a house up to its measured roof; 1 under a deck: it ends below the slab; 2 the outline of a brick or arch viaduct: no house;
//           3 the same as 1, and the house goes on above the deck
//   kind 4  a windowless body round a court whose planted roof climbs once round it, with an expressway inside (Ohashi junction): its roof line
// A measured height that is hardly above the ground says that nothing stands there. js/railhouses.js goes on from here where tracks run through.
import { COUNT, HOUSES } from './housedata.js?v=10';
import { part, floorOf } from './railhouses.js?v=10';
import { pointInRing } from './grid.js?v=10';

const LOW = 2.2, ROOM = 2.6;           // m: lower than this is no house; the lowest room under a deck
const SLAB = 1.6, OVER = 5.2;          // m from the road or rail on a deck down to what may stand under it, and up to the floor of what is built over it
let table = null;

function read() {
  table = new Map();
  const T = atob(HOUSES);
  let o = 0, x = 0, z = 0;
  const u = () => { let v = 0, m = 1, c; do { c = T.charCodeAt(o++); v += (c & 127) * m; m *= 128; } while (c > 127); return v; }, s = () => { const v = u(); return v & 1 ? -(v + 1) / 2 : v / 2; };
  for (let i = 0; i < COUNT; i++) {
    x += s(); z += s();
    const r = { x, z, kind: u(), top: 0, parts: null, line: null };
    if (r.kind === 1) r.top = s() / 4;
    if (r.kind === 4) { r.line = []; for (let n = u(); n > 0; n--) r.line.push(u(), s() / 4); }
    if (r.kind === 2) {
      r.parts = [];
      for (let n = u(); n > 0; n--) {
        const p = { kind: u(), y: s() / 4, top: NaN, high: NaN, rings: [] };
        if (p.kind === 3) { p.top = p.y + u() / 4; p.high = p.y + u() / 4; }
        for (let m = u(); m > 0; m--) { const g = new Float64Array(u() * 2); let a = x, b = z; for (let k = 0; k < g.length; k += 2) { a += s(); b += s(); g[k] = a / 2; g[k + 1] = b / 2; } p.rings.push(g); }
        r.parts.push(p);
      }
    }
    const key = (x >> 2) + ',' + (z >> 2), l = table.get(key);
    if (l) l.push(r); else table.set(key, [r]);
  }
}
function find(b) {
  const x = b.cx * 2, z = b.cz * 2, i = Math.floor(x / 4), j = Math.floor(z / 4);
  for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
    const l = table.get((i + di) + ',' + (j + dj));
    if (l) for (const r of l) if (Math.abs(r.x - x) <= 1.2 && Math.abs(r.z - z) <= 1.2) return r;
  }
  return null;
}
const turn = (r) => { let a = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) a += (r[j] - r[0]) * (r[i + 1] - r[1]) - (r[i] - r[0]) * (r[j + 1] - r[1]); return a; };
const like = (r, sign) => { if (turn(r) * sign > 0) return r; const q = new Float64Array(r.length); for (let i = 0; i < r.length; i += 2) { q[i] = r[r.length - 2 - i]; q[i + 1] = r[r.length - 1 - i]; } return q; };

/** A step of CellBuilder._buildGen, after the decks and before everything that changes houses for what runs through them */
export function measureHouses(cell) {
  if (!table) read();
  const list = cell.buildings;
  for (let i = 0; i < list.length; i++) {
    const b = list[i], r = b.at ? null : find(b);
    if (!r) continue;
    if (r.kind === 0) { list.splice(i--, 1); continue; }
    if (r.kind < 4 && (!b.estimated || b.minH > 2.4)) continue;
    if (r.kind === 4) {
      if (b.holes.length !== 1) continue;
      b.rise = r.line; b.top = r.line.reduce((m, y, k) => k & 1 ? Math.max(m, y) : m, -1e9); b.h = b.top - floorOf(cell, b); b.at = [NaN, b.top];
      continue;
    }
    const base = floorOf(cell, b), out = [];
    if (r.kind === 1) { if (r.top - base < LOW) list.splice(i--, 1); else { b.h = r.top - base; b.top = r.top; } continue; }
    const sign = turn(b.ring);
    for (const q of r.parts) {
      if (q.kind === 2) continue;
      const at = { ring: q.rings.length ? like(q.rings[0], sign) : b.ring, holes: q.rings.length ? q.rings.slice(1).map((h) => like(h, -sign)) : b.holes }, p = part(b, at);
      if (!p) continue;
      if (q.kind === 0) { if (q.y - base >= LOW) out.push(Object.assign(p, { h: q.y - base, top: q.y })); continue; }
      const y = q.y - SLAB, up = q.high + OVER;
      if (y - cell.lat.heightAt(p.cx, p.cz) < ROOM && p.cx > cell.lat.x0 && p.cx < cell.lat.x1 && p.cz > cell.lat.z0 && p.cz < cell.lat.z1) { if (q.kind === 1) continue; }      // (a bank, not a deck)
      if (q.kind === 3 && q.top > up + ROOM) out.push(Object.assign({}, p, { minH: up - base, h: q.top - base, top: q.top, at: [up, q.top] }));
      if (y - base >= ROOM) out.push(Object.assign(p, { h: y - base, top: y, at: [NaN, y] }));
    }
    list.splice(i, 1, ...out); i += out.length - 1;
  }
}

const K = 8, KEYM = 1048576, EDGE = 1.2, UP = 4;      // (cells per map tile); m inside the edge of a deck where it is tried; the room a vehicle needs over it
/**
 * No street, expressway or railway on a structure runs through a house whose height is not in the map: the house ends below the slab, or is left out
 * where no room of 2.6 m is left there; a part of a house above the deck begins clear of it. (After the parts and the railways: what is
 * left by then are outlines that touch the edge of a deck, and roofs that the scan could not see under it.)
 */
export function keepOff(builder, cell) {
  const list = cell.buildings.filter((b) => b.estimated && !b.rise && !(b.minH > 2.4 && b.h - b.minH < 0.5));
  if (!list.length) return;
  const low = new Map();
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const gx = cell.gx + dx, gy = cell.gy + dy, tile = builder._tiles.get(Math.floor(gx / K) * KEYM + Math.floor(gy / K));
    if (!tile || tile.state !== 'ready') continue;
    const w = builder.hydro.of(tile);
    for (const rd of builder._records(tile, gx, gy).roads) {
      if (!(rd.di >= 0) || rd.tunnel || rd.cls === 'path') continue;
      const R = rd.width / 2, near = list.filter((b) => b.cx + b.rad > rd.x0 - R && b.cx - b.rad < rd.x1 + R && b.cz + b.rad > rd.z0 - R && b.cz - b.rad < rd.z1 + R);
      if (!near.length) continue;
      const p = rd.pts, off = Math.max(0, R - EDGE);
      let s = rd.s0 || 0;
      if (!w.deck(rd.di).final) w.open = true;
      for (let i = 0; i + 3 < p.length; i += 2) {
        const ex = p[i + 2] - p[i], ez = p[i + 3] - p[i + 1], l = Math.sqrt(ex * ex + ez * ez), n = Math.max(1, Math.ceil(l / 2)), m = off + 0.02;
        const by = near.filter((b) => !(Math.max(p[i], p[i + 2]) < b.cx - b.rad - m || Math.min(p[i], p[i + 2]) > b.cx + b.rad + m || Math.max(p[i + 1], p[i + 3]) < b.cz - b.rad - m || Math.min(p[i + 1], p[i + 3]) > b.cz + b.rad + m));
        for (let k = 0; k <= n && l > 0.01 && by.length; k++) {
          const x = p[i] + ex * k / n, z = p[i + 1] + ez * k / n;
          if (!by.some((b) => Math.abs(x - b.cx) <= b.rad + off + 0.01 && Math.abs(z - b.cz) <= b.rad + off + 0.01)) continue;
          const y = w.lifted(rd.di, s + l * k / n);
          if (y !== y) continue;
          for (const b of by) for (let o = -1; o <= 1; o++) {
            const px = x - ez / l * off * o, pz = z + ex / l * off * o;
            if (Math.abs(px - b.cx) > b.rad || Math.abs(pz - b.cz) > b.rad || !pointInRing(b.ring, px, pz) || b.holes.some((h) => pointInRing(h, px, pz))) continue;
            let L = low.get(b);
            if (!L) low.set(b, L = { base: b.at && b.at[1] === b.at[1] ? b.at[1] - b.h : floorOf(cell, b), y: [] });
            L.y.push(y);
          }
        }
        s += l;
      }
    }
  }
  const gone = new Set();
  for (const [b, L] of low) {
    let top = L.base + b.h, foot = b.minH > 2.4 ? L.base + b.minH : -Infinity;
    L.y.sort((p, q) => q - p);           // (from the highest deck down)
    for (const y of L.y) {
      if (foot >= y + UP || top <= y - 1) continue;
      if (foot > y) foot = y + OVER; else if (foot === -Infinity || y - SLAB > foot + ROOM) top = y - SLAB; else foot = y + OVER;
    }
    if (top - Math.max(foot, L.base) < ROOM) gone.add(b);
    else if (top < L.base + b.h || foot > L.base + b.minH) { b.h = top - L.base; if (foot > -Infinity) b.minH = foot - L.base; b.top = top; b.at = [foot > -Infinity ? foot : NaN, top]; }
  }
  if (gone.size) cell.buildings = cell.buildings.filter((b) => !gone.has(b));
}
