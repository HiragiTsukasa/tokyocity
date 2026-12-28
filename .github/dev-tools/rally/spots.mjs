// On what does somebody stand who arrives at a station? (no browser; map data and heights out of the local caches; without the real building models)
//   ROOT=<checkout whose rule is asked> [SAY=1] [WALK=1] node spots.mjs [station id …] > a.txt      (none: all stations of data/rail.json; PART=0/2: every second one)
// A line: id, name, where the rule of the street puts him (kind of ground, m to the edge of the nearest carriageway: below 0 = on it, x, z) > where he arrives (the same; how it was found: stay, near = beside that place, wide = around
// the station's point, last), m between the two, tracks on the ground crossed on the way, m to the nearest track, times of the search (all, of it for the new part)
import { readFileSync } from 'fs'; import { V } from '../perf/ver.mjs';
const H = await import('../structures/levels/game/h.mjs'), ROOT = process.env.ROOT, v = V(ROOT), imp = (f) => import(ROOT + '/js/' + f + '.js?v=' + v);
globalThis.window = globalThis.window || globalThis; globalThis.location = globalThis.location || { search: '' };
const { World } = await imp('world'), { UI } = await imp('ui'), { Player } = await imp('player'), { pointInRing } = await imp('grid'), step = await imp('step'), geo = await imp('geo');
let st = JSON.parse(readFileSync(ROOT + '/data/rail.json')).stations; const ids = process.argv.slice(2), [pi, pn] = (process.env.PART || '0/1').split('/').map(Number);
st = ids.length ? st.filter((s) => ids.includes(s.id)) : st.filter((s, i) => i % pn === pi);
const seg = (p, i, x, z) => { const ax = p[i], az = p[i + 1], ex = p[i + 2] - ax, ez = p[i + 3] - az, l = ex * ex + ez * ez; let t = l > 1e-9 ? ((x - ax) * ex + (z - az) * ez) / l : 0; t = t < 0 ? 0 : t > 1 ? 1 : t; return Math.hypot(ax + ex * t - x, az + ez * t - z); };
export function judge(W, x, z) {
  let car = Infinity, rail = Infinity, path = false, sq = false, stair = false;
  for (const c of W.cells.values()) {
    for (const a of c.areas) if (a.kind === 'pedestrian' && !a.over && !a.carried && pointInRing(a.ring, x, z)) sq = true;
    for (const r of c.roads) { if (r.tunnel || r.cls === 'pier') continue; const rl = r.cls === 'rail' || r.cls === 'transit'; if (r.bridge && !rl) continue;
      for (let i = 0; i + 3 < r.pts.length; i += 2) { if (r.on && r.on[i >> 1] && !rl) continue; const d = seg(r.pts, i, x, z); if (rl) rail = Math.min(rail, d); else if (r.cls === 'path') { if (d < Math.max(1, r.width / 2)) { if (r.sub === 'steps') stair = true; else if (r.sub !== 'platform') path = true; } } else car = Math.min(car, d - r.width / 2); } }
  }
  const g = W.terrainY(x, z), kerb = W.kerbAt(x, z, g), roof = W.roofY(x, z, g) - g;
  const kind = W.isBlocked(x, z, 0.3) ? 'WALL' : W.isWater(x, z) ? 'WATER' : rail < 2.2 ? 'TRACK' : W.platformAt(x, z) ? 'PLATFORM' : car < 0 ? 'CARRIAGEWAY' : stair ? 'STAIR' : roof < 6 ? 'UNDER' : sq ? 'square' : kerb > 0.1 ? 'pavement' : path ? 'footway' : 'beside';
  return { kind, car, kerb, rail };
}
const cross = (W, a, b) => { let n = 0; for (const c of W.cells.values()) for (const r of c.roads) { if (r.tunnel || r.bridge || !(r.cls === 'rail' || r.cls === 'transit')) continue; const p = r.pts;
  for (let i = 0; i + 3 < p.length; i += 2) { if (r.on && r.on[i >> 1]) continue; const o = (ax, az, bx, bz, cx, cz) => (bx - ax) * (cz - az) - (bz - az) * (cx - ax) > 0; if (o(a.x, a.z, b.x, b.z, p[i], p[i + 1]) !== o(a.x, a.z, b.x, b.z, p[i + 2], p[i + 3]) && o(p[i], p[i + 1], p[i + 2], p[i + 3], a.x, a.z) !== o(p[i], p[i + 1], p[i + 2], p[i + 3], b.x, b.z)) n++; } } return n; };
const old = {}, now = {}, hows = {}, moves = [], ms = [], add = []; let tracks = 0, same = 0;
for (const s of st) {
  try {
    const { cells, w } = await H.place(s.lat + ',' + s.lon, 300);
    if (H.cache.size > 60) H.cache.clear();
    const G = { config: { q: { viewRadius: 280 } }, terrain: { heightAt: () => 0 } }, W = new World(G, {}); G.world = W;
    for (const c of cells) { W.cells.set(c.key, c); W._nDecks += c.decks.length; W._rev++; }
    W.isReadyAt = (x, z) => !!W.cellAt(x, z);
    const pl = Object.create(Player.prototype); pl.G = G; pl.radius = 0.35; pl.pos = { x: w.x, z: w.z }; G.player = pl;
    const ui = Object.create(UI.prototype); ui.G = G;
    let t = performance.now(); const p = step.run(ui._streetSpotSteps(w.x, w.z, null, 1e9)) || W.nearestWalkable(w.x, w.z); t = performance.now() - t;
    let t2 = performance.now(); const q = ui._stationSteps ? step.run(ui._stationSteps(w.x, w.z, 1e9)) : p; t2 = performance.now() - t2; ms.push(t2); add.push(Math.max(0, t2 - t));
    if (!p || !q) { console.log(s.id, s.name, 'NOTHING', !!p, !!q); now.NOTHING = (now.NOTHING || 0) + 1; continue; }
    const a = judge(W, p.x, p.z), b = judge(W, q.x, q.z), d = Math.hypot(p.x - q.x, p.z - q.z), how = d === 0 ? 'stay' : ['near', 'wide', 'any'][q.how] || 'last', n = cross(W, p, q);
    old[a.kind] = (old[a.kind] || 0) + 1; now[b.kind] = (now[b.kind] || 0) + 1; hows[how] = (hows[how] || 0) + 1; if (d) { moves.push(d); if (n) tracks++; } else same++;
    console.log(s.id, s.name, a.kind, a.car.toFixed(1), p.x.toFixed(1), p.z.toFixed(1), '>', b.kind, b.car.toFixed(1), q.x.toFixed(1), q.z.toFixed(1), how, d.toFixed(1), 'tracks', n, a.rail.toFixed(0), b.rail.toFixed(0), 'ms', t2.toFixed(0), (t2 - t).toFixed(0));
  } catch (e) { console.log(s.id, s.name, 'ERROR', String(e.stack).slice(0, 300).replace(/\n/g, ' ')); }
}
for (const l of [moves, ms, add]) l.sort((a, b) => a - b); const q = (l) => [0.5, 0.9, 1].map((k) => (l[Math.min(l.length - 1, Math.floor(l.length * k))] || 0).toFixed(1)).join(' / ');
console.log('SUM street rule', JSON.stringify(old), '| arrival', JSON.stringify(now), '| same place', same, 'moved', moves.length, JSON.stringify(hows), '| moved by (median / 90 % / most) m', q(moves), '| a track between', tracks, '| ms', q(ms), 'of it new', q(add));
process.exit(0);
