// The real player (js/player.js) runs into the walls of the real buildings from outside, in Node: does he ever pass a drawn wall?
//   ROOT=<checkout> node ram.mjs place[,place] [rams per place] [--slope]     --slope: only buildings whose ground rises ≥ 0.8 m along the outline
import { bench, triIndex, ROOT } from './pbench.mjs';
import { PL } from './places.mjs';
const N = +(process.argv[3] || 1500), slope = process.argv.includes('--slope'), spot = (process.argv.find((a) => a.startsWith('--at=')) || '').slice(5).split(',').map(Number), { Player } = await import(ROOT + '/js/player.js?' + (globalThis.VQ || 'v=4'));
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
for (const name of process.argv[2].split(',')) {
  const at = PL[name] || name.split(':').map(Number), B = await bench({ lat: at[0], lon: at[1], R: 300 }), W = B.W, RAD = 260, idx = triIndex(B.pl, B.X, B.Z, RAD + 20);
  const inp = { enabled: true, move: { x: 0, y: 1 }, run: true }, cam = { yaw: 0, snap() {}, update() {} }, G = Object.assign({}, B.G, { world: W, input: inp, followCam: cam, scene: { add() {} }, paused: false, plateau: B.pl });
  const P = new Player(G), L = [];
  for (const w of W._walls.values()) { const it = w.items, S = w.segs; for (let i = 0; i < it.length; i += 6) { let lo = 1e9, hi = -1e9; const own = []; for (let k = it[i + 4] * 4, e = k + it[i + 5] * 4; k < e; k += 4) { const ax = S[k] + w.ox, az = S[k + 1] + w.oz, bx = S[k + 2] + w.ox, bz = S[k + 3] + w.oz; if (Math.hypot(ax - B.X, az - B.Z) > RAD) continue; const g = W.terrainY(ax, az); lo = Math.min(lo, g); hi = Math.max(hi, g); if (Math.hypot(bx - ax, bz - az) > 0.8 && !(spot.length === 3 && Math.hypot((ax + bx) / 2 - spot[0], (az + bz) / 2 - spot[1]) > spot[2])) own.push([ax, az, bx, bz]); } if (!slope || hi - lo >= 0.8) L.push(...own); } }
  let rams = 0, tried = 0, crossed = 0, rescue = 0, inside = 0; const ev = [];
  while (rams < N && tried++ < N * 12 && L.length) {
    const [ax, az, bx, bz] = L[Math.floor(rnd() * L.length)], l = Math.hypot(bx - ax, bz - az), nx = (bz - az) / l, nz = (ax - bx) / l, u = rnd() < 0.5 ? (rnd() < 0.5 ? 0.3 / l : 1 - 0.3 / l) : rnd(), d = 1.5 + rnd() * 3, turn = (rnd() - 0.5) * 2.4;
    const tx = ax + (bx - ax) * u, tz = az + (bz - az) * u, c = Math.cos(turn), s = Math.sin(turn), dx = -(nx * c - nz * s), dz = -(nx * s + nz * c), x = tx - dx * d, z = tz - dz * d;
    if (!W.isReadyAt(x, z)) continue; const g = W.terrainY(x, z); if (W.isBlocked(x, z, 0.35, true, g) || idx.hits([x, g + 1, z], [tx - dx * 0.6, g + 1, tz - dz * 0.6])) continue;
    rams++; P.teleport(x, z, Math.atan2(dx, -dz), g); cam.yaw = Math.atan2(dx, -dz); P._vx = dx * 4.2; P._vz = dz * 4.2; const dt = 1 / 60; let done = false;
    for (let k = 0; k < 150 && !done; k++) {
      const x0 = P.pos.x, z0 = P.pos.z, y0 = P.terrainY; P.update(dt); const x1 = P.pos.x, z1 = P.pos.z, y1 = P.terrainY, m = Math.hypot(x1 - x0, z1 - z0);
      if (m > 0.4) { rescue++; break; } if (m < 1e-5) continue;
      for (const h of [0.5, 1.2]) { const q = idx.hits([x0, y0 + h, z0], [x1, y1 + h, z1]); if (q) { crossed++; ev.push([+x1.toFixed(2), +z1.toFixed(2), 'h ' + h, 'feet ' + y1.toFixed(2), 'tile ' + (q.tile && q.tile.key) + '#' + q.bld, 'start ' + x.toFixed(2) + ',' + z.toFixed(2) + ' yaw ' + cam.yaw.toFixed(3), 'line ' + [ax, az, bx, bz].map((v) => v.toFixed(1)).join(',')]); done = true; break; } }
    }
    if (B.pl.solidAt(P.pos.x, P.pos.z)) inside++;
  }
  console.log(`${name}: wall lines ${L.length}, rams ${rams}, crossed a drawn wall ${crossed}, ended inside a model ${inside}, self-rescue ${rescue}`); for (const e of ev.slice(0, 25)) console.log('   ', e.join(' | '));
}
process.exit(0);
