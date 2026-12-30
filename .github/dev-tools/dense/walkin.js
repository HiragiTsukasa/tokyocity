// Can one walk into the shops of the dressed buildings (?dense=1), and only through their doors? One line per room, then the pictures.
//   node walkin.js <checkout> <unit,unit|all> <low|mid|high> [lite] [pics=<dir>] [tests=walk,random,front,camera,look,rebuild] [name=value of shot.js …]
// The clock is driven by hand: chance is seeded, two runs give the same. A room is described in js/denseplan.js; where one may stand is asked of js/denseroom.js,
// and checked here once more with the numbers of the room itself.
//   walk     through every door, straight and 30 degrees to either side, walking and running, 5 m in or as deep as it goes, and out again
//   random   400 directions of 1.5 s: never through a wall, never in furniture, always a way on
//   front    16 places along each front, straight at it: in only where the door is
//   camera   200 places, 8 directions: the lens in the room, in a door, or free outside
//   look     the compare button while he stands in it;   rebuild: his tile is taken away and comes back
const S = require('./shot.js'), fs = require('fs'), path = require('path');

const page = {
  setup() {
    const G = window.__tw, D = G.dense, P = G.player, C = G.followCam, W = G.world, T = window.__wk = {};
    let seed = 7; T.rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    const inp = { enabled: true, move: { x: 0, y: 1 }, run: false, consumeLook: () => ({ dx: 0, dy: 0 }), consumeZoom: () => 0, update() {} };
    T.own = (f) => { const was = G.input, halt = G.paused; G.input = inp; G.paused = false; try { return f(); } finally { G.input = was; G.paused = halt; } };
    // one frame of the clock: he goes in direction a (compass), the camera behind him
    T.step = (a, run, dt = 1 / 30) => { inp.move = a === null ? { x: 0, y: 0 } : { x: 0, y: 1 }; inp.run = !!run; if (a !== null) C.yaw = a; P.update(dt); D.update(dt); C.update(dt); };
    T.E = (id) => D.rooms && D.rooms.list.find((E) => E.id === id);
    T.world = (E, d, n, s) => ({ x: E.ax + d.x + d.nx * n - d.nz * s, z: E.az + d.z + d.nz * n + d.nx * s });
    T.to = (x, z) => Math.atan2(x - P.pos.x, -(z - P.pos.z));
    T.n = (E, d) => (P.pos.x - E.ax - d.x) * d.nx + (P.pos.z - E.az - d.z) * d.nz;
    T.s = (E, d) => (P.pos.x - E.ax - d.x) * -d.nz + (P.pos.z - E.az - d.z) * d.nx;
    // the polygon, by its own numbers: < 0 outside
    T.within = (E, x, z) => { const p = E.R.poly, n = p.length / 2; let m = Infinity, a = 0; for (let i = 0; i < n; i++) { const j = (i + 1) % n; a += p[i * 2] * p[j * 2 + 1] - p[j * 2] * p[i * 2 + 1]; } for (let i = 0; i < n; i++) { const j = (i + 1) % n, ex = p[j * 2] - p[i * 2], ez = p[j * 2 + 1] - p[i * 2 + 1]; m = Math.min(m, Math.sign(a) * (ex * (z - E.az - p[i * 2 + 1]) - ez * (x - E.ax - p[i * 2])) / Math.hypot(ex, ez)); } return m; };
    // in a piece of furniture? (depth, for somebody of radius r)
    T.solid = (E, x, z, r) => { const L = E.R.solids; let m = 0; for (let o = 0; o < L.length; o += 8) { const dx = x - E.ax - L[o], dz = z - E.az - L[o + 1], a = Math.abs(dx * L[o + 2] + dz * L[o + 3]) - L[o + 4], b = Math.abs(-dx * L[o + 3] + dz * L[o + 2]) - L[o + 5], d = Math.hypot(Math.max(a, 0), Math.max(b, 0)); m = Math.max(m, r - (d || Math.max(a, b))); } return m; };
    T.open = (E) => { const d = E.doors[0], p = T.world(E, d, 4, 0); P.teleport(p.x, p.z, Math.atan2(-d.nx, d.nz), W.terrainY(p.x, p.z)); D.rooms.near = 0; for (let i = 0; i < 3; i++) D.update(1 / 30); return E.open; };
    T.put = (E, x, z, h) => { P.teleport(x, z, h, E.seat + E.R.v); D.update(1 / 30); };
    // what may never be, looked at after every step
    T.watch = (E, B) => {
      const p = P.pos, d = E.doors.find((d) => Math.abs(T.s(E, d)) <= d.w / 2 + 1e-6 && T.n(E, d) >= -d.thick - 0.1 && T.n(E, d) < 1e-9), inn = T.within(E, p.x, p.z) >= 0;
      if (inn || d) {
        const f = D.rooms.floor(p.x, p.z, P.terrainY), e = P.groundY - f; B.inside++;
        if (!(Math.abs(e) <= 0.03)) { B.height++; B.worst = Math.max(B.worst || 0, Math.abs(e)); if (!B.at) B.at = [p.x - E.ax, p.z - E.az, e]; }
        if (P.groundY < f - 0.03) B.under++;
        if (T.within(E, p.x, p.z) >= 0.36 && T.solid(E, p.x, p.z, 0.34) > 0.01) B.solid++;
        if (inn && !d && T.within(E, p.x, p.z) < 0.3 && !E.doors.some((d) => Math.abs(T.s(E, d)) <= d.w / 2 - 0.3)) B.wall++;
      } else if (Math.abs(P.groundY - W.floorY(p.x, p.z, P.terrainY) - W.kerbAt(p.x, p.z, P.terrainY)) > 0.03) B.street++;
      if (B.last !== undefined && Math.abs(P.groundY - B.last) > B.jump) B.jump = Math.abs(P.groundY - B.last);
      B.last = P.groundY;
    };
    T.lens = (E, B) => {
      const c = G.camera.position, m = T.within(E, c.x, c.z), door = E.doors.some((d) => { const x = c.x - E.ax - d.x, z = c.z - E.az - d.z, n = x * d.nx + z * d.nz, s = Math.abs(x * -d.nz + z * d.nx); return n < 1 && n > -1 && s < d.w / 2 - 0.05; });
      B.cam++;
      if (m >= 0.15) { if (c.y > E.seat + E.R.v + E.R.h - 0.05) B.ceiling++; if (c.y < D.rooms.floor(c.x, c.z, P.terrainY) + 0.1) B.low++; if (T.solid(E, c.x, c.z, 0.02) > 0) { const L = E.R.solids; for (let o = 0; o < L.length; o += 8) { const dx = c.x - E.ax - L[o], dz = c.z - E.az - L[o + 1]; if (Math.abs(dx * L[o + 2] + dz * L[o + 3]) < L[o + 4] && Math.abs(-dx * L[o + 3] + dz * L[o + 2]) < L[o + 5] && E.seat + L[o + 6] > c.y) { B.inThing++; break; } } } }
      else if (door) B.inDoor++;
      else if (W.isBlocked(c.x, c.z, 0.05, false, P.terrainY)) B.behind++;
      else { B.outside++; const L = B.far || (B.far = []); if (L.length < 12 && !(B.outside % 23)) L.push([P.pos.x - E.ax, P.pos.z - E.az, c.x - E.ax, c.z - E.az].map((v) => +v.toFixed(1)).join(' ')); }
    };
    T.bag = () => ({ inside: 0, height: 0, under: 0, solid: 0, wall: 0, street: 0, jump: 0, cam: 0, ceiling: 0, low: 0, inThing: 0, inDoor: 0, behind: 0, outside: 0 });
  },
  walk(id) {
    const T = window.__wk, G = window.__tw, P = G.player, D = G.dense, W = G.world;
    return T.own(() => {
      const E = T.E(id); if (!E) return 'no room'; if (!T.open(E)) return 'shut: ' + E.shut;
      const out = { ways: 0, inn: 0, back: 0, deep: [], fail: [], cut: 0, camStep: 0, ms: 0 }, B = T.bag();
      E.doors.forEach((d, q) => { for (const run of [false, true]) for (const a of [0, 30, -30]) {
        const h = Math.tan(a * Math.PI / 180), s0 = Math.max(-1, Math.min(1, 4 * h / 2.3)) * 2.3, p = T.world(E, d, 4, s0), from = T.world(E, d, 0, 0);
        P.teleport(p.x, p.z, T.to(from.x, from.z), W.terrainY(p.x, p.z)); for (let i = 0; i < 3; i++) T.step(null); B.last = undefined;
        out.ways++;
        const name = q + (run ? 'r' : 'w') + a; let least = 9, last = null, k = 0; const trail = [];
        const go = (x, z, till, most) => { for (k = 0; k < most; k++) { const t0 = performance.now(); T.step(T.to(x, z), run); out.ms = Math.max(out.ms, performance.now() - t0); T.watch(E, B); const c = P.pos, w = T.within(E, c.x, c.z) >= 0; if (!trail.length || Math.hypot(c.x - trail[trail.length - 1][0], c.z - trail[trail.length - 1][1]) > 0.25) trail.push([c.x, c.z]); if (w) { T.lens(E, B); if (last && Math.abs(G.followCam.yaw - last[3]) < 0.02) out.camStep = Math.max(out.camStep, Math.abs(Math.hypot(G.camera.position.x - c.x, G.camera.position.z - c.z) - last[2])); last = [c.x, c.z, Math.hypot(G.camera.position.x - c.x, G.camera.position.z - c.z), G.followCam.yaw]; } const n = T.n(E, d); least = Math.min(least, n); if (till(n)) return true; } return false; };
        // to the door, in at the same slant, then straight on
        const slant = T.world(E, d, -1, a ? -Math.sign(a) * Math.min(d.w / 2 - 0.45, 0.6) : 0), deepest = T.world(E, d, -6, 0);
        go(from.x, from.z, (n) => n < 0.35, 240); go(slant.x, slant.z, (n) => n < -0.9, 200); go(deepest.x, deepest.z, (n) => n < -5, 200);
        out.deep.push(+(-least).toFixed(1));
        if (least > -1) { out.fail.push(name + ' in: ' + least.toFixed(2)); continue; }
        out.inn++;
        const inner = T.world(E, d, -0.8, 0), way = trail.slice().reverse(); for (const [x, z] of way) if ((x - E.ax - d.x) * d.nx + (z - E.az - d.z) * d.nz < -0.9) go(x, z, () => Math.hypot(P.pos.x - x, P.pos.z - z) < 0.15, 30);      // (back as he came)
        const o = T.world(E, d, 4, a / 30 * 1.5);
        go(inner.x, inner.z, (n) => n > -1.1 && Math.abs(T.s(E, d)) < 0.3, 400); const ok = go(o.x, o.z, (n) => n > 2.5, 300);
        if (ok) out.back++; else out.fail.push(name + ' out: ' + T.n(E, d).toFixed(2) + '/' + T.s(E, d).toFixed(2));
      } });
      delete B.last; out.deep = [Math.min(...out.deep), Math.max(...out.deep)];
      for (const k in B) if (typeof B[k] === 'number') B[k] = +B[k].toFixed(3); for (const k of ['camStep', 'ms']) out[k] = +out[k].toFixed(2);
      return { ...out, B };
    });
  },
  random(id, N) {
    const T = window.__wk, G = window.__tw, P = G.player;
    return T.own(() => {
      const E = T.E(id); if (!T.open(E)) return 'shut'; const B = T.bag(), o = { n: 0, out: 0, through: 0, stuck: 0, still: 0 };
      const home = () => { for (let i = 0; i < 4000; i++) { const b = E.box, x = E.ax + b[0] + T.rnd() * (b[2] - b[0]), z = E.az + b[1] + T.rnd() * (b[3] - b[1]); if (T.within(E, x, z) > 0.4 && T.solid(E, x, z, 0.4) <= 0) return [x, z]; } return null; };
      const h = home(); if (!h) return 'no free place'; T.put(E, h[0], h[1], 0);
      for (let i = 0; i < N; i++) {
        const a = T.rnd() * 6.2832, x0 = P.pos.x, z0 = P.pos.z, run = T.rnd() < 0.3; o.n++; B.last = undefined;
        let gone = false, door = false;
        for (let k = 0; k < 45; k++) {
          T.step(a, run); T.watch(E, B); T.lens(E, B);
          const p = P.pos, at = E.doors.some((d) => Math.abs(T.s(E, d)) < d.w / 2 && T.n(E, d) > -d.thick - 0.1 && T.n(E, d) < 1.2), was = door; door = at;
          if (T.within(E, p.x, p.z) < 0 && !at) { if (was) o.out++; else o.through++; gone = true; }
          else if (T.within(E, p.x, p.z) < 0 && E.doors.some((d) => T.n(E, d) > 0.6 && Math.abs(T.s(E, d)) < d.w / 2)) { o.out++; gone = true; }
          if (gone) break;
        }
        if (gone) { const q = home(); T.put(E, q[0], q[1], 0); continue; }
        if (Math.hypot(P.pos.x - x0, P.pos.z - z0) < 0.05) { o.still++; let free = 0; for (let q = 0; q < 16; q++) { const u = Math.sin(q * Math.PI / 8) * 0.1, v = Math.cos(q * Math.PI / 8) * 0.1, r = P._hop(P.pos.x, P.pos.z, u, v, P.terrainY); if (r && Math.hypot(r.x - P.pos.x, r.z - P.pos.z) > 0.05) free++; } if (!free) o.stuck++; }
      }
      delete B.last; for (const k in B) if (typeof B[k] === 'number') B[k] = +B[k].toFixed(3); return { ...o, B };
    });
  },
  front(id) {
    const T = window.__wk, G = window.__tw, P = G.player, W = G.world;
    return T.own(() => {
      const E = T.E(id); if (!T.open(E)) return 'shut'; const o = { n: 0, inn: 0, through: [] };
      // the front lines: the face of every door, from its left to its right end inside the room's own box
      const seen = [];
      for (const d of E.doors) { if (seen.some((q) => q.nx * d.nx + q.nz * d.nz > 0.99 && Math.abs((d.x - q.x) * q.nx + (d.z - q.z) * q.nz) < 0.1)) continue; seen.push(d);
        const p = E.R.poly; let a = Infinity, b = -Infinity; for (let i = 0; i < p.length; i += 2) if (Math.abs((p[i] - d.x) * d.nx + (p[i + 1] - d.z) * d.nz) < 1.2) { const s = (p[i] - d.x) * -d.nz + (p[i + 1] - d.z) * d.nx; a = Math.min(a, s); b = Math.max(b, s); }
        if (!(b > a)) continue;
        for (let i = 0; i < 16; i++) { const s = a + (b - a) * (i + 0.5) / 16, q = T.world(E, d, 1.4, s), c = W.collide(q.x, q.z, 0.35, W.terrainY(q.x, q.z)); if (Math.hypot(c.x - q.x, c.z - q.z) > 0.05) continue; P.teleport(q.x, q.z, 0, W.terrainY(q.x, q.z)); o.n++;
          const e = Math.atan2(-d.nx, d.nz); let inn = false, bad = false; for (let k = 0; k < 60; k++) { T.step(e, false); const n = T.n(E, d); if (n < 0.02 && !inn) { inn = true; bad = !E.doors.some((q) => Math.abs(T.s(E, q)) <= q.w / 2 - 0.25 && T.n(E, q) > -1.5); } }
          if (inn) o.inn++; if (bad) o.through.push(+s.toFixed(2)); } }
      return o;
    });
  },
  camera(id, N) {
    const T = window.__wk, G = window.__tw, P = G.player, C = G.followCam;
    return T.own(() => {
      const E = T.E(id); if (!T.open(E)) return 'shut'; const B = T.bag(); let sum = 0, first = 0;
      for (let i = 0, k = 0; i < 9000 && k < N; i++) { const b = E.box, x = E.ax + b[0] + T.rnd() * (b[2] - b[0]), z = E.az + b[1] + T.rnd() * (b[3] - b[1]); if (T.within(E, x, z) < 0.36 || T.solid(E, x, z, 0.36) > 0) continue; k++;
        P.teleport(x, z, 0, E.seat + E.R.v); G.dense.update(1 / 30); for (let a = 0; a < 8; a++) { C.yaw = a * Math.PI / 4 + 0.1; C.pitch = [0.2, 0.2, 0.6, -0.3][a & 3]; C.snap(); T.lens(E, B); const c = G.camera.position, l = Math.hypot(c.x - x, c.z - z); sum += l; if (l < 0.75) first++; } C.pitch = 0.2; }
      return { mean: +(sum / B.cam).toFixed(2), first, B };
    });
  },
  look(id) {
    const T = window.__wk, G = window.__tw, P = G.player, D = G.dense, W = G.world, E = T.E(id); if (!T.open(E)) return 'shut';
    let x = 0, z = 0; for (let i = 0; i < 9000; i++) { const b = E.box; x = E.ax + b[0] + T.rnd() * (b[2] - b[0]); z = E.az + b[1] + T.rnd() * (b[3] - b[1]); if (T.within(E, x, z) > 0.4 && T.solid(E, x, z, 0.4) <= 0) break; }
    T.put(E, x, z, 0); const was = !!D.rooms.at, o = { was };
    D.show(false); o.at = [Math.min(...E.doors.map((d) => Math.hypot(P.pos.x - E.ax - d.x, P.pos.z - E.az - d.z))).toFixed(2)].map(Number)[0]; o.free = !W.isBlocked(P.pos.x, P.pos.z, 0.34, false, P.terrainY); o.height = +(P.groundY - W.groundY(P.pos.x, P.pos.z, P.terrainY)).toFixed(3); o.drawn = D.rooms.walls.mesh.visible && D.holder.visible; o.bits = [...D.live].map((t) => t.dress.body.material.userData.open.value);
    // solid now: straight at the door
    const d = E.doors[0], p = T.world(E, d, 1.4, 0); T.own(() => { P.teleport(p.x, p.z, 0, W.terrainY(p.x, p.z)); for (let k = 0; k < 60; k++) T.step(Math.atan2(-d.nx, d.nz)); }); o.solid = +T.n(E, d).toFixed(2);
    D.show(true); D.update(0.3); o.back = E.open; T.own(() => { P.teleport(p.x, p.z, 0, W.terrainY(p.x, p.z)); for (let k = 0; k < 60; k++) T.step(Math.atan2(-d.nx, d.nz)); }); o.again = +T.n(E, d).toFixed(2);
    return o;
  },
  // his tile once more, as when better ground or another quality comes: does he stay in his room?
  async rebuild(id) {
    const T = window.__wk, G = window.__tw, P = G.player, D = G.dense; let E = T.E(id); if (!T.open(E)) return 'shut';
    const d = E.doors[0], t = E.t, L = G.plateau, a = T.world(E, d, -1, 0); T.put(E, a.x, a.z, 0); const x = P.pos.x, z = P.pos.z, o = { at: D.rooms.at === E };
    L._post(t, t.leaf, t.leaf.bud);
    for (let i = 0; i < 300 && T.E(id) === E; i++) await new Promise((r) => setTimeout(r, 100));
    await new Promise((r) => setTimeout(r, 300));
    const F = T.E(id); o.fresh = !!F && F !== E; o.open = !!(F && F.open); o.moved = +Math.hypot(P.pos.x - x, P.pos.z - z).toFixed(2); o.still = !!(F && D.rooms.at === F); o.cells = [...G.world.cells.values()].length;
    // and gone for good: in front of the door
    if (F && F.open) { D.rooms.cleared(F.t); D.update(1 / 30); o.gone = +T.n(F, F.doors[0]).toFixed(2); o.free = !G.world.isBlocked(P.pos.x, P.pos.z, 0.34, false, P.terrainY); D.rooms.placed(F.t, F.D); D.update(0.3); }
    return o;
  },
  view(id, v) {
    const T = window.__wk, G = window.__tw, D = G.dense, P = G.player, c = G.camera, E = T.E(id), d = E.doors[v[5] || 0]; if (!T.open(E)) return '';
    const back = (() => { let n = -0.5; while (n > -16) { const p = T.world(E, d, n - 0.2, 0); if (T.within(E, p.x, p.z) < 0.4) break; n -= 0.2; } return n; })();
    const n = v[1] === 'back' ? back : v[1], h = v[2] === 'in' ? Math.atan2(-d.nx, d.nz) : Math.atan2(d.nx, -d.nz), side = n < -0.5 ? [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.6, -1.6, 2, -2].find((s) => { const q = T.world(E, d, n, s); return T.within(E, q.x, q.z) > 0.4 && T.solid(E, q.x, q.z, 0.4) <= 0; }) || 0 : v[3], p = T.world(E, d, n, side), y = n > 0 ? G.world.terrainY(p.x, p.z) : D.rooms.floor(p.x, p.z, E.seat + E.R.v);
    if (v[4] === 'play') { T.own(() => { P.teleport(p.x, p.z, h, n > 0 ? y : E.seat + E.R.v); C2(); }); function C2() { for (let i = 0; i < 40; i++) T.step(null); G.followCam.yaw = h; G.followCam.snap(); T.step(null); } }
    else { T.own(() => { P.teleport(p.x, p.z, h, y); for (let i = 0; i < 40; i++) T.step(null); }); c.position.set(p.x, y + 1.6, p.z); c.rotation.order = 'YXZ'; c.rotation.set(v[6] || 0, -h, 0); c.near = 0.1; c.updateProjectionMatrix(); }
    c.updateMatrixWorld();
    const U = [G.traffic && G.traffic.group, ...(v[4] === 'play' ? [] : [P.object3D])].filter((m) => m && m.visible); U.forEach((m) => { m.visible = false; }); P.setOpacity && v[4] === 'play' && P.setOpacity(1);
    window.__noDraw = false; G.renderer.render(G.scene, c); const u = G.renderer.domElement.toDataURL('image/jpeg', 0.88); U.forEach((m) => { m.visible = true; }); return u;
  },
};
const VIEWS = [['street', 5, 'in', 0.6, 'eye'], ['door', 0.1, 'in', 0, 'eye'], ['inside', -1.6, 'in', 0, 'eye'], ['out', 'back', 'out', 0, 'eye'], ['play_street', 2.5, 'in', 0, 'play'], ['play_door', 0, 'in', 0, 'play'], ['play_in', -3.5, 'in', 0, 'play'], ['play_out', -3, 'out', 0, 'play']];
module.exports = { page, VIEWS };

if (require.main === module) (async () => {
  const [root, which, q, ...rest] = process.argv.slice(2);
  if (!q) { console.error(fs.readFileSync(__filename, 'utf8').split('\n').filter((l) => l.startsWith('//')).join('\n')); process.exit(2); }
  const o = Object.fromEntries(rest.map((a) => (a.includes('=') ? [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)] : [a, '1']))), H = await S.open(root, { ...o, q }), pg = H.pg, tests = (o.tests === undefined ? 'walk,random,front,camera,look' : o.tests).split(',').filter(Boolean);
  console.log('settled', await H.settle(110000, 5000), H.time());
  await pg.evaluate(`(${page.setup.toString().replace(/^setup/, 'function setup')})()`);
  const call = (f, ...a) => pg.evaluate(`(${page[f].toString().replace(/^(async )?/, '$1function ')})(${a.map((x) => JSON.stringify(x)).join(',')})`);
  await H.frames(20);
  const all = await pg.evaluate(() => { const R = window.__tw.dense.rooms; return R ? R.list.map((E) => [E.id, E.shut]) : []; }), ids = which === 'all' ? all.map((e) => e[0]) : which.split(',');
  console.log('rooms', JSON.stringify(all));
  await pg.evaluate(() => { window.__noDraw = true; const G = window.__tw; G.paused = true; });      // (nothing moves by itself between the tests)
  // (the rooms of a building that has just been placed again are copied in over the next frames and open then: the test waits, and says for what)
  const ready = async (id) => { let first = null; for (let i = 0; i < 60; i++) { const r = await pg.evaluate((id) => { const T = window.__wk, E = T.E(id); if (!E) return 'no room'; if (T.open(E)) return ''; return JSON.stringify({ fading: !!E.t.fading, slot: !!E.slot, ground: !!E.ground, shut: E.shut }); }, id); if (!r) { if (first) console.log(id, 'opened after', i * 100, 'ms:', first); return; } first = first || r; await new Promise((q) => setTimeout(q, 100)); } console.log(id, 'NOT OPEN:', first); };
  for (const id of ids) await ready(id); for (const id of ids) for (const t of tests) { await ready(id); if (H.time() > 215) { console.log('no time left for', id, t); continue; } if (t === 'rebuild') await pg.evaluate(() => { window.__tw.paused = true; }); try { const r = await call(t, id, t === 'random' ? +(o.n || 400) : 200); console.log(id, t, JSON.stringify(r)); } catch (e) { console.log(id, t, 'FAILED', e.message.slice(0, 600)); } }
  if (o.pics) { fs.mkdirSync(o.pics, { recursive: true }); for (const id of ids) for (const v of VIEWS) { if (o.views && !o.views.split(',').includes(v[0])) continue; if (H.time() > 222) { console.log('no time left for the picture', id, v[0]); continue; } await ready(id); const u = await call('view', id, v).catch((e) => { console.log('no picture', id, v[0], e.message.slice(0, 120)); return ''; }); if (u) fs.writeFileSync(path.join(o.pics, id + '_' + v[0] + '.jpg'), Buffer.from(u.split(',')[1], 'base64')); } }
  console.log(JSON.stringify(await pg.evaluate(() => { const R = window.__tw.dense.rooms; return R && R.stats; })), JSON.stringify(await H.info()));
  if (o.do) await require(path.resolve(o.do))(H, call);
  console.log('errors', H.errs.length, H.errs.slice(0, 4), H.logs.slice(0, 8), H.time());
  await H.end();
})().catch((e) => { console.error(e); process.exit(1); });
