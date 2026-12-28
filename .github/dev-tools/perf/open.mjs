// Is a place that was open a moment ago seen to be shut in once walls stand round it? (js/player.js _pennedSteps remembers open places for a second)
//   ROOT=<checkout> node open.mjs      (no browser)
import { V } from './ver.mjs';
const H = await import('../structures/levels/game/h.mjs'), R = process.env.ROOT;
const { World } = await import(R + '/js/world.js?v=' + V(R)), { Player } = await import(R + '/js/player.js?v=' + V(R));
const { cells, w } = await H.place('tokyo', 300), W = new World({ config: { q: { viewRadius: 280 } }, terrain: { heightAt: () => 0 } }, {});
for (const c of cells) { W.cells.set(c.key, c); W._rev++; W._nDecks += c.decks.length; }
const P = Object.create(Player.prototype); P.G = { world: W }; P.radius = 0.32; P._worldReady = () => true;
let n = 0, wrong = 0, open = 0;
for (let i = 0; i < 400 && n < 12; i++) {
  const a = i * 2.4, r = 10 + i * 0.5, x = w.x + Math.sin(a) * r, z = w.z + Math.cos(a) * r, y = W.floorY(x, z);
  if (W.isBlocked(x, z, 0.5) || P._penned(x, z, y)) continue;
  n++;
  // a yard of 3 x 3 m
  const s = 1.5, c = [[-s, -s], [s, -s], [s, s], [-s, s]], sg = new Float32Array(16); for (let k = 0; k < 4; k++) sg.set([...c[k], ...c[(k + 1) % 4]], k * 4);
  const b = [x - s, z - s, x + s, z + s];
  W.setWalls('yard', { x0: b[0], z0: b[1], x1: b[2], z1: b[3], ox: x, oz: z, items: new Float64Array([...b, 0, 4]), segs: sg });
  if (!P._penned(x, z, y)) wrong++;
  W.setWalls('yard', null);
  if (P._penned(x, z, y)) open++;
}
console.log(R, n, 'open places, then a yard round them: still called open at', wrong, '; and shut after it has gone at', open); process.exit(wrong || open || !n ? 1 : 0);
