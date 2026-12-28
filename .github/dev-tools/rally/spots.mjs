// On what does somebody stand who arrives at a station? (no browser; map data and heights out of the local caches; without the real building models)
//   ROOT=<checkout whose rule is asked> [SAY=1] [WALK=1] node spots.mjs [station id …] > a.txt      (none: all stations of data/rail.json; PART=0/2: every second one)
// A line: id, name, kind of ground, metres from the station's point, metres from the middle of the nearest carriageway less its half width (below 0: on it), kerb, x, z, time of the search.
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
  return { kind, car, kerb };
}
const n = {}, dist = [], ms = []; let far = 0;
for (const s of st) {
  try {
    const { cells, w } = await H.place(s.lat + ',' + s.lon, 300);
    if (H.cache.size > 60) H.cache.clear();
    const G = { config: { q: { viewRadius: 280 } }, terrain: { heightAt: () => 0 } }, W = new World(G, {}); G.world = W;
    for (const c of cells) { W.cells.set(c.key, c); W._nDecks += c.decks.length; W._rev++; }
    W.isReadyAt = (x, z) => !!W.cellAt(x, z);
    const pl = Object.create(Player.prototype); pl.G = G; pl.radius = 0.35; pl.pos = { x: w.x, z: w.z }; G.player = pl;
    const ui = Object.create(UI.prototype); ui.G = G;
    const f = () => step.run(ui._stationSteps ? ui._stationSteps(w.x, w.z, 1e9) : ui._streetSpotSteps(w.x, w.z, null, 1e9));
    let t = performance.now(); let p = f(); t = performance.now() - t; ms.push(t);
    if (!p) { p = W.nearestWalkable(w.x, w.z); if (p) far++; }
    if (!p) { console.log(s.id, s.name, 'NOTHING'); n.NOTHING = (n.NOTHING || 0) + 1; continue; }
    const j = judge(W, p.x, p.z), d = Math.hypot(p.x - w.x, p.z - w.z); n[j.kind] = (n[j.kind] || 0) + 1; dist.push(d);
    console.log(s.id, s.name, j.kind, d.toFixed(0), j.car.toFixed(1), j.kerb.toFixed(2), p.x.toFixed(1), p.z.toFixed(1), t.toFixed(1), p.kind === undefined ? 'old' : 'k' + p.kind);
  } catch (e) { console.log(s.id, s.name, 'ERROR', String(e.stack).slice(0, 300).replace(/\n/g, ' ')); }
}
dist.sort((a, b) => a - b); ms.sort((a, b) => a - b); const q = (l, k) => (l[Math.min(l.length - 1, Math.floor(l.length * k))] || 0).toFixed(1);
console.log('SUM', JSON.stringify(n), 'distance median', q(dist, 0.5), '90 %', q(dist, 0.9), 'most', q(dist, 1), '| ms median', q(ms, 0.5), '90 %', q(ms, 0.9), 'most', q(ms, 1), '| by nearestWalkable', far);
process.exit(0);
