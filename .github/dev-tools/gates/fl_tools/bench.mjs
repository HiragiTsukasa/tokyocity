// CPU time of building the cells around a place, and a checksum of what they hold. usage: node [--cpu-prof …] bench.mjs lat,lon|name … (env ROOT, R=radius 428, REP=repeats)
import { rig, tileOf } from './nodeworld.mjs';
import { createHash } from 'crypto';
const R = await rig(), { K, KEYM, World, M, tw } = R, PL = { tokyo: [35.681236, 139.767125], shibuya: [35.6580, 139.7016], shinjuku: [35.6896, 139.7006], ueno: [35.7138, 139.7773], ochanomizu: [35.6995, 139.7650], okutama: [35.8092, 139.0962], ichigaya: [35.6920, 139.7365] };
const { makeTerrain, load } = await import('./rig/tnode.mjs');
const cpu = () => { const u = process.cpuUsage(); return (u.user + u.system) / 1000; };
const renderer = { capabilities: { isWebGL2: true, getMaxAnisotropy: () => 4, maxTextureSize: 4096 }, getContext: () => ({ getContextAttributes: () => ({ antialias: true }) }), initTexture() {}, extensions: { has: () => true, get: () => null } };
const REP = +(process.env.REP || 1), rad = +(process.env.R || 428);
for (const nm of process.argv.slice(2)) {
  const p = PL[nm] || nm.split(',').map(Number), w = R.geo.lonLatToWorld(p[1], p[0]), t0 = tileOf(p[0], p[1]);
  const T = []; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const x = t0.tx + dx, y = t0.ty + dy; let d = null; try { d = tw.tile(x, y); } catch (e) { /* not cached */ } T.push([x, y, d]); }
  for (let rep = 0; rep < REP; rep++) {
    const terrain = await makeTerrain(), G = { terrain, config: { q: { viewRadius: 380 }, quality: 'mid', WALK: 1.4, RUN: 4.2 }, renderer, scene: { add() {} } }, W = new World(G); G.world = W; M.initMeshers(renderer);
    for (const [x, y, d] of T) W._tiles.set(x * KEYM + y, { key: x * KEYM + y, tx: x, ty: y, state: d ? 'ready' : 'failed', data: d, used: 0 });
    await load(terrain, w.x - rad - 700, w.z - rad - 700, w.x + rad + 700, w.z + rad + 700);
    const list = [], g0 = { ...W._cellCoord(w.x - rad, w.z - rad) }, g1 = { ...W._cellCoord(w.x + rad, w.z + rad) };
    for (let gy = g0.gy; gy <= g1.gy; gy++) for (let gx = g0.gx; gx <= g1.gx; gx++) { const r = W._cellRect(gx, gy), dx = Math.max(r.x0 - w.x, 0, w.x - r.x1), dz = Math.max(r.z0 - w.z, 0, w.z - r.z1), d = Math.hypot(dx, dz); if (d <= rad) list.push([d, gx, gy]); }
    list.sort((a, b) => a[0] - b[0]);
    const h = createHash('md5'), each = [], phase = {}, put = (a) => { if (a && a.length !== undefined) h.update(Buffer.from(Float64Array.from(a, (v) => Number.isFinite(v) ? Math.round(v * 1e5) / 1e5 : -999).buffer)); };
    const wrap = (n) => { const f = W[n].bind(W); W[n] = function* (...a) { const g = f(...a); for (;;) { const c0 = cpu(), r = g.next(); phase[n] = (phase[n] || 0) + cpu() - c0; if (r.done) return r.value; yield r.value; } }; };
    if (process.env.PH) for (const n of ['_heights', '_surface', '_openWater', '_decks', '_tracks']) wrap(n);
    const c0 = cpu();
    for (const [d, gx, gy] of list) {
      const tile = W._tiles.get(Math.floor(gx / K) * KEYM + Math.floor(gy / K)); if (!tile || tile.state !== 'ready') continue;
      const c1 = cpu(), cell = W._makeCell(tile, gx, gy), g = W._buildGen(cell, tile); let r; do r = g.next(); while (!r.done);
      W._buildCollision(cell); W.cells.set(cell.key, cell); W._nDecks += cell.decks.length; each.push(Math.round(cpu() - c1));
      cell._h = cell;
    }
    const total = cpu() - c0;
    if (process.env.HASH !== '0') for (const c of W.cells.values()) {
      for (let j = 0; j <= 24; j++) { const v = []; for (let i = 0; i <= 24; i++) v.push(c.lat.heightAt(c.x0 + (c.x1 - c.x0) * i / 24, c.z0 + (c.z1 - c.z0) * j / 24)); put(v); }
      for (const s of c.shores) { put(s.p); put(s.lv); } for (const q of c.decks) { put(q.pts || q.ring); put(q.ey || [q.y]); } if (c.beds) for (const q of c.beds.quads) put(q.p); for (const q of c.roads) if (q.track) put(q.track.y);
      c.group.traverse && c.group.traverse((o) => { if (o.geometry && o.geometry.attributes && o.geometry.attributes.position) put(o.geometry.attributes.position.array); });
    }
    console.log(nm, 'cells', W.cells.size, 'cpu ms', Math.round(total), 'per cell', Math.round(total / W.cells.size), 'each', each.join(' '), process.env.PH ? JSON.stringify(Object.fromEntries(Object.entries(phase).map(([k, v]) => [k, Math.round(v)]))) : '', 'hash', h.digest('hex').slice(0, 12), JSON.stringify(Object.fromEntries(Object.entries(W.hydro.stats).map(([k, v]) => [k, Math.round(v)]))));
  }
}
process.exit(0);
