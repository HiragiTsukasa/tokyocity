// the follow camera without a browser: ROOT=<checkout> node cam.mjs place,place [--dump]
//  A  back to a wall of ground (as rw/tools/s_scan.js part A): lift, boom, height over the eyes; cap violations; camera under the ground / above a bridge
//  B  walks (straight, turning at blocks) with the view turning: largest jump of the camera per frame relative to the player, camera below the ground, inside walls
import { bench, ROOT } from './pbench.mjs';
import { PL } from './places.mjs';
const { FollowCamera } = await import(ROOT + '/js/camera.js?' + (globalThis.VQ || 'v=4'));
const dump = process.argv.includes('--dump');
for (const name of (process.argv[2] || 'miyashita').split(',')) {
  const [lat, lon] = PL[name], B = await bench({ lat, lon }), { G, W, X, Z, THREE } = B, R = 260;
  const cam = new THREE.PerspectiveCamera(56, 1.6, 0.1, 3000), P = { pos: { x: X, z: Z }, groundY: 0, heading: 0, speed: 0, setOpacity() {} };
  const H = { world: W, camera: cam, player: P, input: null }, C = new FollowCamera(H);
  const place = (x, z, a, pitch) => { P.pos.x = x; P.pos.z = z; P.groundY = W.floorY ? W.floorY(x, z, W.terrainY(x, z) + 0.5) : W.terrainY(x, z); P.heading = a; C.yaw = a; C.pitch = pitch === undefined ? 0.2 : pitch; C.dist = 5.4; C.snap(); };
  const under = (c) => { const g = W.floorY(c.x, c.z, c.y); return g - c.y; };   // > 0: the camera is under the ground or a deck it stands on
  const roofed = (c) => { const r = W.roofY(P.pos.x, P.pos.z, P.groundY); return r < Infinity && c.y > r ? c.y - r : 0; };
  const cand = [];
  for (let x = X - R; x <= X + R; x += 1.5) for (let z = Z - R; z <= Z + R; z += 1.5) {
    if (!W.cellAt(x, z)) continue; const y = W.terrainY(x, z); if (y !== y) continue;
    for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, bx = -Math.sin(a), bz = Math.cos(a), q = W.terrainY(x + bx * 0.9, z + bz * 0.9); if (q - y > 1.8 && W.terrainY(x + bx * 0.45, z + bz * 0.45) - y < 0.9) { cand.push([x, z, a, q - y]); break; } } }
  let tested = 0, bad = 0, worst = 0, capped = 0, below = 0, inRoof = 0, fp = 0; const ups = [], L = [], st = Math.max(1, Math.floor(cand.length / 600));
  for (let i = 0; i < cand.length; i += st) { const [x, z, a, h] = cand[i]; if (W.isBlocked(x, z, 0.35, true, W.terrainY(x, z))) continue;
    place(x, z, a); for (let q = 0; q < 6; q++) C.update(1 / 30); tested++;
    const c = cam.position, up = c.y - (P.groundY + 1.55), d = C._cur; ups.push(up); if (C._lift > 1.5) bad++; if (C._lift > 2.25) capped++; if (up > worst) worst = up; if (under(c) > 0) below++; if (roofed(c)) inRoof++; if (d < 0.75) fp++;
    if (up > 1.2) L.push([x.toFixed(1), z.toFixed(1), a.toFixed(2), 'wall', h.toFixed(1), 'lift', C._lift.toFixed(2), 'boom', d.toFixed(2), 'up', up.toFixed(2)]); }
  ups.sort((a, b) => a - b);
  // walks
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  let frames = 0, big = 0, maxJump = 0, wUnder = 0, wRoof = 0, wWall = 0, shortB = 0, sumB = 0; const J = [];
  for (let k = 0; k < 60; k++) { let x, z, tries = 0; do { x = X + (rnd() - 0.5) * 2 * R; z = Z + (rnd() - 0.5) * 2 * R; } while ((W.isBlocked(x, z, 0.4, true, W.terrainY(x, z)) || !W.cellAt(x, z)) && ++tries < 200);
    let a = rnd() * 6.28; place(x, z, a, 0.1 + rnd() * 0.3); let last = null, turn = (rnd() - 0.5) * 0.6;
    for (let f = 0; f < 240; f++) { const dt = 1 / 30, nx = P.pos.x + Math.sin(a) * 3.2 * dt, nz = P.pos.z - Math.cos(a) * 3.2 * dt, y1 = W.floorY(nx, nz, P.groundY + 0.5);
      if (W.isBlocked(nx, nz, 0.35, true, P.groundY) || !(Math.abs(y1 - P.groundY) < 0.6) || !W.cellAt(nx, nz)) a += 1.9; else { P.pos.x = nx; P.pos.z = nz; P.groundY = y1; }
      a += turn * dt; P.heading = a; let dy = a - C.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); C.yaw += dy * 0.12; C.update(dt); frames++;
      const c = cam.position; if (!(c.y === c.y)) { console.log('NaN', name, P.pos.x, P.pos.z); process.exit(1); }
      const v = c.y - P.groundY; if (last) { const j = Math.abs(v - last.v); if (j > 0.6) { big++; J.push([j.toFixed(2), P.pos.x.toFixed(1), P.pos.z.toFixed(1), C.yaw.toFixed(2), 'boom', last.b.toFixed(2), C._cur.toFixed(2), 'lift', C._lift.toFixed(2)]); } if (j > maxJump) maxJump = j; } last = { v, b: C._cur };
      if (under(c) > 0) { wUnder++; if (wUnder % 12 === 1) console.log('   under', under(c).toFixed(2), 'cam', c.x.toFixed(1), c.y.toFixed(2), c.z.toFixed(1), 'player', P.pos.x.toFixed(1), P.groundY.toFixed(2), P.pos.z.toFixed(1), 'terrain at cam', W.terrainY(c.x, c.z).toFixed(2), 'floor from player', W.floorY(c.x, c.z, P.groundY + 0.6).toFixed(2), 'roof', W.roofY(c.x, c.z, P.groundY + 0.6).toFixed(2), 'lift', C._lift.toFixed(2), 'boom', C._cur.toFixed(2)); } if (roofed(c)) { wRoof++; if (wRoof % 25 === 1) console.log('   roofed', roofed(c).toFixed(2), 'cam', c.x.toFixed(1), c.y.toFixed(2), c.z.toFixed(1), 'player', P.pos.x.toFixed(1), P.groundY.toFixed(2), P.pos.z.toFixed(1), 'roof at cam', W.roofY(c.x, c.z, P.groundY + 0.6).toFixed(2), 'lift', C._lift.toFixed(2)); } if (W.isBlocked(c.x, c.z, 0.05, false, P.groundY)) wWall++; if (C._cur < 0.75) shortB++; sumB += C._cur; } }
  console.log(JSON.stringify({ place: name, backToWall: cand.length, tested, badLift: bad, overCap: capped, upMedian: +(ups[ups.length >> 1] || 0).toFixed(2), upMax: +worst.toFixed(2), under: below, aboveBridge: inRoof, firstPerson: fp, walk: { frames, jumps: big, maxJump: +maxJump.toFixed(2), under: wUnder, aboveBridge: wRoof, inWall: wWall, short: shortB, boom: +(sumB / frames).toFixed(2) } }));
  if (dump) { for (const l of L.sort((p, q) => q[8] - p[8]).slice(0, 8)) console.log('   ', l.join(' ')); for (const j of J.sort((p, q) => q[0] - p[0]).slice(0, 8)) console.log('    jump', j.join(' ')); }
}
process.exit(0);
