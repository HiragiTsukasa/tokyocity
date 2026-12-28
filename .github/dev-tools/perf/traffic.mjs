// What the cars and walkers of a frame cost, without a browser: node traffic.mjs <checkout> <place> [seconds] (chance is seeded, the clock driven by hand)
//   → ms per frame, and a sum of all places they were at (two versions that do the same have the same sum)
const [root, place = 'tokyo', secs = '60'] = process.argv.slice(2);
const H = await import('/home/user/tokyocity/.github/dev-tools/structures/levels/game/h.mjs'), { World } = await import(root + '/js/world.js?v=8'), { Traffic } = await import(root + '/js/traffic.js?v=8'), { CONFIG } = await import(root + '/js/config.js?v=8');
const { cells, w } = await H.place(place, 330), q = { viewRadius: 380, fogNear: 225, fogFar: 425, cars: 18, peds: 22 };
let s = 11; Math.random = () => (s = s * 16807 % 2147483647) / 2147483647;
const M = new Float64Array(16); M[0] = M[5] = M[10] = M[15] = 1; M[12] = w.x; M[13] = 3; M[14] = w.z;
const P = new Float64Array(16); P[0] = 2.4; P[5] = 1.4;
const G = { config: Object.assign({}, CONFIG, { q }), time: 0, scene: { add() {}, fog: { near: 225, far: 425 } }, player: { pos: { x: w.x, z: w.z }, groundY: 0 }, camera: { updateMatrixWorld() {}, matrixWorld: { elements: M }, projectionMatrix: { elements: P }, position: { x: w.x, y: 3, z: w.z } }, terrain: { heightAt: () => 0 } };
const W = G.world = new World(G, {}); for (const c of cells) { W.cells.set(c.key, c); W._nDecks += c.decks.length; if (W._rev !== undefined) W._rev++; }
W.isReadyAt = () => true; W._px = w.x; W._pz = w.z; W._hasPos = true;
const T = new Traffic(G); T.init(); T.applyQuality(); T.reset();
let sum = 0, on = 0; const n = +secs * 30, lap = [];
for (let i = 0; i < n; i++) { G.time += 1 / 30; const a = performance.now(); T.update(1 / 30); lap.push(performance.now() - a); if (i % 30 === 0) for (const c of [...T.cars, ...T.peds]) if (c.seg) { sum += c.x + c.z; on++; } }
const tail = lap.slice(n >> 1).sort((a, b) => a - b); console.log(root.split('/').pop(), place, 'mean of the second half', (tail.reduce((a, b) => a + b, 0) / tail.length).toFixed(4), 'median', tail[tail.length >> 1].toFixed(4), 'ms | present', (on / (n / 30)).toFixed(1), 'sum', Math.round(sum));
process.exit(0);
