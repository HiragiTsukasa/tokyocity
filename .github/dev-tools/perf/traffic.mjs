// What the cars and walkers of a frame cost, without a browser: node traffic.mjs <checkout> <place> [seconds] (chance is seeded, the clock driven by hand)
// PIERS=1: signals (20 s green, 20 s red by turns), and every 4 s a pier of a landmark bridge comes where a car waits (js/structures.js _collide) and goes again 9 s later (_drop)
//   → ms per frame, and a sum of all places they were at (two versions that do the same have the same sum); exact: the same with offsets, heights and tilt, no rounding
import { V } from './ver.mjs';
const [root, place = 'tokyo', secs = '60'] = process.argv.slice(2);
const H = await import('../structures/levels/game/h.mjs'), { World } = await import(root + '/js/world.js?v=' + V(root)), { Traffic } = await import(root + '/js/traffic.js?v=' + V(root)), { CONFIG } = await import(root + '/js/config.js?v=' + V(root));
const { cells, w } = await H.place(place, 330), q = { viewRadius: 380, fogNear: 225, fogFar: 425, cars: 18, peds: 22 };
let s = 11; Math.random = () => (s = s * 16807 % 2147483647) / 2147483647;
const M = new Float64Array(16); M[0] = M[5] = M[10] = M[15] = 1; M[12] = w.x; M[13] = 3; M[14] = w.z;
const P = new Float64Array(16); P[0] = 2.4; P[5] = 1.4;
const G = { config: Object.assign({}, CONFIG, { q }), time: 0, scene: { add() {}, fog: { near: 225, far: 425 } }, player: { pos: { x: w.x, z: w.z }, groundY: 0 }, camera: { updateMatrixWorld() {}, matrixWorld: { elements: M }, projectionMatrix: { elements: P }, position: { x: w.x, y: 3, z: w.z } }, terrain: { heightAt: () => 0 } };
const W = G.world = new World(G, {}); for (const c of cells) { W.cells.set(c.key, c); W._nDecks += c.decks.length; if (W._rev !== undefined) W._rev++; }
const PIERS = !!process.env.PIERS, { Structures } = PIERS ? await import(root + '/js/structures.js?v=' + V(root)) : {}, up = []; let came = 0, waits = 0;
if (PIERS) G.props = { isRed: (x, z, hx, hz) => (Math.floor(G.time / 20) + (Math.abs(hx) > Math.abs(hz) ? 1 : 0)) % 2 === 0 };
W.isReadyAt = () => true; W._px = w.x; W._pz = w.z; W._hasPos = true;
const T = new Traffic(G); T.init(); T.applyQuality(); T.reset();
let sum = 0, on = 0, exact = 0; const n = +secs * 30, lap = [];
for (let i = 0; i < n; i++) { G.time += 1 / 30; 
  if (PIERS && i % 120 === 60) for (const c of T.cars) if (c.seg && c.v === 0 && c.scale === 1 && up.length < 6) {
    const e = { boxes: [{ x: c.x + c.hx * (came % 3) + c.hz * 0.4, z: c.z + c.hz * (came % 3) - c.hx * 0.4, ux: 1, uz: 0, a: 0.6, w: 0.6, y1: c.y + 5, y0: c.y - 1, lm: 1 }], end: i + 270 }, S = { G, _wayThrough: () => false }; for (const k of W.cells.values()) Structures.prototype._collide.call(S, k, e.boxes); up.push(e); came++; break; }
  if (PIERS) for (let k = up.length - 1; k >= 0; k--) if (i >= up[k].end) Structures.prototype._drop.call({ G, items: new Map() }, '', up.splice(k, 1)[0]);
  if (PIERS) for (const c of T.cars) if (c.seg && c.v === 0) waits++;
  const a = performance.now(); T.update(1 / 30); lap.push(performance.now() - a); for (const c of T.cars) if (c.seg) exact += c.x + c.z * 1.7 + c.off * 3 + c.shy * 5 + c.v * 7; for (const p of T.peds) if (p.seg) exact += p.x + p.z * 1.7; if (i % 30 === 0) for (const c of [...T.cars, ...T.peds]) if (c.seg) { sum += c.x + c.z; on++; } }
const tail = lap.slice(n >> 1).sort((a, b) => a - b); console.log(root.split('/').pop(), place, 'mean of the second half', (tail.reduce((a, b) => a + b, 0) / tail.length).toFixed(4), 'median', tail[tail.length >> 1].toFixed(4), 'ms | present', (on / (n / 30)).toFixed(1), 'sum', Math.round(sum), 'exact', exact, PIERS ? 'piers ' + came + ' waiting ' + waits : '');
process.exit(0);
