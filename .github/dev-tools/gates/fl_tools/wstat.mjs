// who calls waterAt, with which radius and what it costs. usage: node wstat.mjs name
import { rig, tileOf } from './nodeworld.mjs';
const R = await rig(), { K, KEYM, World, M, tw } = R, PL = { tokyo: [35.681236, 139.767125], shibuya: [35.6580, 139.7016], shinagawa: [35.6285, 139.7387], ochanomizu: [35.6995, 139.7650], okutama: [35.8092, 139.0962], ichigaya: [35.6920, 139.7365] };
const { makeTerrain, load } = await import('./rig/tnode.mjs');
const renderer = { capabilities: { isWebGL2: true, getMaxAnisotropy: () => 4, maxTextureSize: 4096 }, getContext: () => ({ getContextAttributes: () => ({ antialias: true }) }), initTexture() {}, extensions: { has: () => true, get: () => null } };
for (const nm of process.argv.slice(2)) {
  const p = PL[nm] || nm.split(',').map(Number), w = R.geo.lonLatToWorld(p[1], p[0]), t0 = tileOf(p[0], p[1]), rad = 428, T = new Map();
  const terrain = await makeTerrain(), G = { terrain, config: { q: { viewRadius: 380 }, quality: 'mid', WALK: 1.4, RUN: 4.2 }, renderer, scene: { add() {} } }, W = new World(G); G.world = W; M.initMeshers(renderer);
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = t0.tx + dx, y = t0.ty + dy; let d = null; try { d = tw.tile(x, y); } catch (e) { /* */ } W._tiles.set(x * KEYM + y, { key: x * KEYM + y, tx: x, ty: y, state: d ? 'ready' : 'failed', data: d, used: 0 }); }
  await load(terrain, w.x - rad - 700, w.z - rad - 700, w.x + rad + 700, w.z + rad + 700);
  const f = terrain.waterAt.bind(terrain), seen = new Map(); let same = 0;
  terrain.waterAt = (x, z, o = {}) => { const s = performance.now(), r = f(x, z, o), e = performance.now() - s; const st = new Error().stack.split('\n').slice(2, 8).map((l) => (l.match(/at (?:\w+\.)?(\w+)/) || [])[1]).filter((n) => n && n !== '_read').slice(0, 3).join('<'); const k = 'R' + Math.round(o.radius) + ' ' + r.method + ' ' + st; const v = T.get(k) || [0, 0]; v[0]++; v[1] += e; T.set(k, v); const q = x.toFixed(2) + ',' + z.toFixed(2) + ',' + o.radius; if (seen.has(q)) same++; seen.set(q, 1); return r; };
  const g0 = { ...W._cellCoord(w.x - rad, w.z - rad) }, g1 = { ...W._cellCoord(w.x + rad, w.z + rad) }, list = [];
  for (let gy = g0.gy; gy <= g1.gy; gy++) for (let gx = g0.gx; gx <= g1.gx; gx++) { const r = W._cellRect(gx, gy), d = Math.hypot(Math.max(r.x0 - w.x, 0, w.x - r.x1), Math.max(r.z0 - w.z, 0, w.z - r.z1)); if (d <= rad) list.push([d, gx, gy]); }
  list.sort((a, b) => a[0] - b[0]);
  for (const [, gx, gy] of list) { const tile = W._tiles.get(Math.floor(gx / K) * KEYM + Math.floor(gy / K)); if (!tile || tile.state !== 'ready') continue; const cell = W._makeCell(tile, gx, gy), g = W._buildGen(cell, tile); let r; do r = g.next(); while (!r.done); W._buildCollision(cell); W.cells.set(cell.key, cell); W._nDecks += cell.decks.length; }
  console.log(nm, 'calls', [...T.values()].reduce((a, v) => a + v[0], 0), 'ms', Math.round([...T.values()].reduce((a, v) => a + v[1], 0)), 'asked twice', same);
  for (const [k, v] of [...T].sort((a, b) => b[1][1] - a[1][1]).slice(0, 16)) console.log('  ', String(v[0]).padStart(5), v[1].toFixed(0).padStart(6) + ' ms', k);
}
process.exit(0);
