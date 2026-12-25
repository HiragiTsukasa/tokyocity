// The reviewer's failing ram (tb/tools/t_slope.js, #9 from downhill) in Node with the real player, many times with small differences:
// ROOT=… node wedge.mjs place sx,sz,cx,cz [runs]      runs at the building's middle (cx, cz) for 4.8 s, then holds left and right as he does
import { bench, triIndex, ROOT } from './pbench.mjs';
import { PL } from './places.mjs';
const { Player } = await import(ROOT + '/js/player.js?' + (globalThis.VQ || 'v=4'));
const at = PL[process.argv[2]] || process.argv[2].split(":").map(Number), B = await bench({ lat: at[0], lon: at[1], R: 300 }), W = B.W, idx = triIndex(B.pl, B.X, B.Z, 290), N = +(process.argv[4] || 200);
const inp = { enabled: true, move: { x: 0, y: 1 }, run: true }, cam = { yaw: 0, snap() {}, update() {} }, G = Object.assign({}, B.G, { world: W, input: inp, followCam: cam, scene: { add() {} }, paused: false, plateau: B.pl });
const P = new Player(G); let seed = 5; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
for (const sp of process.argv[3].split(';')) { const [sx, sz, cx, cz] = sp.split(',').map(Number); let bad = 0, far = 0; const where = {};
  for (let k = 0; k < N; k++) { const x = sx + (k ? (rnd() - 0.5) * 0.6 : 0), z = sz + (k ? (rnd() - 0.5) * 0.6 : 0), yaw = Math.atan2(cx - x, -(cz - z)) + (k ? (rnd() - 0.5) * 0.2 : 0), dt = [0.05, 1 / 30, 1 / 60, 0.04][k % 4]; cam.yaw = yaw; P.teleport(x, z, yaw, W.terrainY(x, z)); let hit = null; const T = [];
    for (let t = 0; t < 7 && !hit; t += dt) { inp.move = { x: t > 4.8 && t < 5.5 ? -0.7 : t > 5.5 && t < 6.2 ? 0.7 : 0, y: 1 }; inp.run = t < 6.2; const x0 = P.pos.x, z0 = P.pos.z, y0 = P.terrainY; P.update(dt); T.push([P.pos.x, P.pos.z]); if (Math.hypot(P.pos.x - x0, P.pos.z - z0) < 1e-5) continue; for (const h of [0.5, 1.1, 1.6]) { const q = idx.hits([x0, y0 + h, z0], [P.pos.x, P.terrainY + h, P.pos.z]); if (q) { hit = q; break; } } }
    far += Math.hypot(P.pos.x - x, P.pos.z - z); if (hit) { bad++; const s = hit.at[0].toFixed(0) + ',' + hit.at[2].toFixed(0) + ' dt ' + dt.toFixed(3); where[s] = (where[s] || 0) + 1; } }
  console.log(`start ${sp}: runs ${N}, through a drawn wall ${bad}, mean distance ${(far / N).toFixed(1)} m`, Object.entries(where).sort((a, b) => b[1] - a[1]).slice(0, 6).map((e) => e.join(' × ')).join(' | ')); }
process.exit(0);
