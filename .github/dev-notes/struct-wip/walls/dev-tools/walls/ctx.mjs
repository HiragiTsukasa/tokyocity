// the map around the walls of a tile: streets with their half width, buildings, areas, water, tracks, barriers, bridge ends
import fs from 'fs'; import * as G from './geo.mjs'; import { Segs, Polys, joinRings, area2 } from './hashgrid.mjs';
export const ROAD = { motorway: 9, motorway_link: 4, trunk: 9, trunk_link: 4, primary: 8, primary_link: 4, secondary: 6.5, secondary_link: 4, tertiary: 4.5, tertiary_link: 4, unclassified: 2.7, residential: 2.5, living_street: 2.3, service: 2, road: 2.5, pedestrian: 2.5, track: 1.5, busway: 3.5 };
export const FOOT = { footway: 1, path: 0.8, steps: 1, cycleway: 1.2, corridor: 1, bridleway: 1, platform: 1, elevator: 1 };
// kinds of areas, the first match counts (small numbers are the more special ones)
export const AREA = { castle: 1, temple: 2, church: 3, cemetery: 4, historic: 5, school: 6, hospital: 7, golf: 8, sport: 9, park: 10, parking: 11, square: 12, railway: 13, farm: 14, construction: 15, military: 16, green: 17, tourism: 18, commercial: 20, industrial: 21, residential: 22, rock: 28, wood: 29 };
export const ANAME = Object.fromEntries(Object.entries(AREA).map(([k, v]) => [v, k]));
export function context(tx, ty) {
  const C = { ways: [], road: new Segs(16), foot: new Segs(16), bld: new Polys(24), bldE: new Segs(12), area: new Polys(64), water: new Segs(12), waterP: new Polys(64), wline: new Segs(16), coast: new Segs(16), bar: new Segs(6), track: new Segs(12), bridge: [], over: new Segs(16), count: {} };
  const f = `${G.ME}/work/map/${tx}_${ty}.nd`; if (!fs.existsSync(f)) return C;
  for (const l of fs.readFileSync(f, 'utf8').split('\n')) {
    if (!l) continue; const o = JSON.parse(l), g = o.g;
    if (o.t === 'w') {
      if (o.i || o.a && o.h !== 'pedestrian') continue; const r = ROAD[o.h], hw = o.w ? Math.min(20, Math.max(0.6, parseFloat(o.w) / 2 || 1)) : r || FOOT[o.h]; if (!hw) continue; const w = { id: o.id, h: o.h, hw, b: !!o.b, u: !!o.u, l: o.l | 0, g: g[0], n: o.n, st: o.h === 'steps', r: !!r && !(o.h === 'service' && o.s === 'driveway' && 0) }; C.ways.push(w);
      if (w.u || w.l < 0 && !w.b) continue;
      if (w.b || w.l > 0) { C.over.line(g[0], w); if (w.b) C.bridge.push(w); continue; }
      (r ? C.road : C.foot).line(g[0], w);
    } else if (o.t === 'b') {
      if (o.l > 0 || o.m >= 3 || o.h === 'roof' || o.h === 'carport') continue; const out = o.o ? joinRings(g.filter((_, i) => !o.o[i])) : g.filter((r) => r.length >= 6), inn = o.o ? joinRings(g.filter((_, i) => o.o[i])) : []; if (!out.length) continue;
      const v = { id: o.id, h: o.h, v: o.v }; C.bld.add(out, inn, v); for (const r of out) C.bldE.line(r, v, true);
    } else if (o.t === 'a') {
      const k = AREA[o.h]; if (!k) continue; const out = o.o ? joinRings(g.filter((_, i) => !o.o[i])) : g.filter((r) => r.length >= 6), inn = o.o ? joinRings(g.filter((_, i) => o.o[i])) : []; if (out.length) C.area.add(out, inn, { k, id: o.id, n: o.n });
    } else if (o.t === 'q') {
      if (o.u) continue; const v = { id: o.id, n: o.n, l: o.l }; if (o.h === 'poly') { const out = o.o ? joinRings(g.filter((_, i) => !o.o[i])) : g.filter((r) => r.length >= 6), inn = o.o ? joinRings(g.filter((_, i) => o.o[i])) : []; if (out.length) C.waterP.add(out, inn, v); for (const r of g) C.water.line(r, v, false); } else C.wline.line(g[0], v);
    } else if (o.t === 'c') { for (const r of g) C.coast.line(r, { id: o.id }, false);
    } else if (o.t === 'f') { for (const r of g) C.bar.line(r, { h: o.h, m: o.m, w: o.w, e: o.e, id: o.id }); }
  }
  // tracks and expressways of st-viaducts with their type at every vertex
  const T = TR(); for (const q of T.at(tx, ty)) for (let i = 0; i + 1 < q.x.length; i++) { const ty_ = q.t[i]; if (ty_ === 5 || ty_ === 0 && q.t[i + 1] === 0) continue; C.track.add(q.x[i], q.z[i], q.x[i + 1], q.z[i + 1], { t: q.t[i], k: q.k, y: q.y[i], c: q.c, id: q.id }); }
  C.at = { };
  return C;
}
let _T; function TR() {
  if (_T) return _T; const D = JSON.parse(fs.readFileSync(G.ROOT + '/st-viaducts/tracks.json', 'utf8')), L = Array.isArray(D) ? D : D.tracks || D.lines; const M = new Map();
  const dec = (a, u) => { const o = new Float64Array(a.length); let s = 0; for (let i = 0; i < a.length; i++) { s += a[i]; o[i] = s * u; } return o; };
  for (const q of L) { const x = dec(q.x, 0.1), z = dec(q.z, 0.1), y = dec(q.y, 0.01), t = typeof q.t === 'string' ? [...q.t].map(Number) : q.t, e = { ...q, x, z, y, t: t.length === x.length ? t : rle(t, x.length) }; const S = new Set(); for (let i = 0; i < x.length; i++) for (const [a, b] of [[-20, -20], [20, -20], [-20, 20], [20, 20]]) S.add(G.tileAt(x[i] + a, z[i] + b).join('_')); for (const k of S) { let l = M.get(k); if (!l) M.set(k, l = []); l.push(e); } }
  _T = { all: L, at: (tx, ty) => M.get(tx + '_' + ty) || [] }; return _T;
}
function rle(t, n) { const o = []; for (let i = 0; i < t.length; i += 2) for (let k = 0; k < t[i + 1]; k++) o.push(t[i]); while (o.length < n) o.push(o[o.length - 1] || 0); return o; }
export { TR as tracks };
