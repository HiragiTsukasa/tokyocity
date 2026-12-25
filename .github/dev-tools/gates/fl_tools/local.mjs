// The real Player walks at random around one place. usage: node local.mjs lat,lon,radius,walkers,secs [seed]   → jumps, falls, water, traps with the steps before
import { rig, tileOf } from './nodeworld.mjs';
const R = await rig(), [lat, lon, rad, NW, SECS] = process.argv[2].split(',').map(Number); let r0 = +(process.argv[3] || 5) * 7919; const rnd = () => (r0 = r0 * 48271 % 2147483647) / 2147483647;
const { tx, ty, cx, cy } = tileOf(lat, lon), { W, G } = await R.build(tx, ty, { cells: (a, b) => Math.abs(a - cx) <= 1 && Math.abs(b - cy) <= 1 }), c0 = R.geo.lonLatToWorld(lon, lat);
const inp = { enabled: true, move: { x: 0, y: 1 }, run: true }, cam = { yaw: 0, snap() {}, update() {} }, P = new R.Player(Object.assign({}, G, { world: W, input: inp, followCam: cam, scene: { add() {} }, paused: false, config: { WALK: 1.4, RUN: 4.2, q: G.config.q } }));
const dt = 1 / 30, cnt = {}; let shown = 0, steps = 0;
for (let k = 0, tries = 0; k < NW && tries < NW * 30; tries++) {
  const a = rnd() * 6.283, q = Math.sqrt(rnd()) * rad, x = c0.x + Math.cos(a) * q, z = c0.z + Math.sin(a) * q; if (!W.isReadyAt(x, z) || W.isBlocked(x, z, 0.35, true)) continue; k++;
  P.teleport(x, z, rnd() * 6.283); let hold = 0, push = 6; const H = []; inp.run = rnd() < 0.7;
  for (let s = 0; s < SECS * 30; s++) {
    if (hold-- <= 0) { cam.yaw = rnd() * 6.283; hold = 30 + rnd() * 150; push = rnd() < 0.3 ? 40 : 6; }
    const x0 = P.pos.x, z0 = P.pos.z, y0 = P.terrainY; P.update(dt); steps++; const x1 = P.pos.x, z1 = P.pos.z, y1 = P.terrainY, d = Math.hypot(x1 - x0, z1 - z0); H.push([+x0.toFixed(2), +z0.toFixed(2), +y0.toFixed(2)]); if (H.length > 8) H.shift();
    const ev = d > 0.35 ? 'jump' : y0 - y1 > 0.72 ? 'fall' : y1 - y0 > 0.66 ? 'climb' : W.isWater(x1, z1) ? 'water' : null;
    if (ev) { cnt[ev] = (cnt[ev] || 0) + 1; if (shown++ < 12) { const l0 = R.geo.worldToLonLat(x0, z0), D = W._decksAt(x0, z0, y0, 0); console.log(ev, 'walker', k, 't', (s * dt).toFixed(1), 'from', x0.toFixed(2), z0.toFixed(2), y0.toFixed(2), l0.lat.toFixed(5) + ',' + l0.lon.toFixed(5), 'to', x1.toFixed(2), z1.toFixed(2), y1.toFixed(2), 'd', d.toFixed(2), 'wet', W._wetAt(x0, z0), 'deck', D.top.toFixed(2), 'astray', W.isAstray(x0, z0, y0), 'blocked', W.isBlocked(x0, z0, 0.3, true, y0), 'before', JSON.stringify(H.slice(-5))); } if (ev === 'water') break; }
    if (P.speed < 0.15 && --push < 0) { cam.yaw += (rnd() < 0.5 ? 1 : -1) * (0.5 + rnd() * 2); push = rnd() < 0.3 ? 40 : 6; hold = 30 + rnd() * 120; }
    if (P.speed >= 0.15) push = Math.max(push, 6);
  }
}
console.log('steps', steps, JSON.stringify(cnt));
