// Do cars, walkers, the camera and the player still keep out of walls and columns, and does one still get over stairs and footbridges?
//   node behave.js <root dir under perfab> <place> <low|mid>      → one JSON line; compare two checkouts (chance is seeded, the clock is driven by hand)
const PA = process.env.PERFAB || '/tmp/claude-0/s/543019230490/scratchpad/perfab/', T = PA + 'tools/', fs = require('fs'), { startNet } = require(T + 'net.js'), { STAT } = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), { chromium, devices } = require('playwright'), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PL = { tokyo: [35.6812, 139.7671], shibuya: [35.6590, 139.7016], shinjuku: [35.6905, 139.6985], akihabara: [35.6984, 139.7731], setagaya: [35.6460, 139.6530], okutama: [35.8090, 139.0960] };
(async () => {
  const [root, place, q] = process.argv.slice(2), L = PL[place], N = await startNet({ root: PA + root, kbps: 200000, rtt: 1 }), br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-proxy-server', '--ignore-certificate-errors-spki-list=' + fs.readFileSync(T + 'spki.txt', 'utf8').trim()] });
  const ctx = await br.newContext({ ...devices['iPhone 13'], deviceScaleFactor: 1 }), pg = await ctx.newPage(), errs = []; await ctx.addInitScript({ path: T + 'init.js' });
  pg.on('pageerror', (e) => errs.push(e.message)); pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 200)); });
  await pg.goto(N.base + `?autostart=1&nosave=1&q=${q}&lat=${L[0]}&lon=${L[1]}`);
  let last = '', since = Date.now(); const t0 = Date.now();
  while (Date.now() - t0 < 140000) { await sleep(500); const s = await pg.evaluate(STAT).catch(() => null); if (!s) continue; const key = [s.cells, s.loading, s.pl && [s.pl.loaded, s.pl.rebuilt, s.pl.tris]].join('|'); if (key !== last || s.loading || !s.cells) { last = key; since = Date.now(); } else if (Date.now() - since > 15000) break; }
  const out = await pg.evaluate(() => {
    const G = window.__tw, W = G.world, T = G.traffic, C = G.followCam, P = G.player, o = {}; let s = 11; const chance = Math.random, rnd = () => (s = s * 16807 % 2147483647) / 2147483647; Math.random = rnd;
    const X = P.pos.x, Z = P.pos.z, up = T.update.bind(T);
    // six times a minute and a half of traffic, from empty streets
    const cars = { seen: 0, inColumn: 0, onBarrier: 0, moved: 0, each: [] }, peds = { seen: 0, inColumn: 0, onBarrier: 0, inHouse: 0 };
    for (let turn = 0; turn < 6; turn++) { s = 11 + turn * 1000; let v = 0, k = 0;
    for (const c of T.cars) T._off(c); for (const p of T.peds) p.st = 0; T._tick = T._time = 0; T._burst = true; G.time = 0; up(1 / 30); T._burst = false;
    for (let i = 0; i < 2700; i++) { G.time += 1 / 30; up(1 / 30); if (i % 10 || i < 300) continue;
      for (const c of T.cars) { if (!c.seg || !(c.scale > 0.9)) continue; cars.seen++; cars.moved += c.v; v += c.v; k++; let col = 0, bar = 0; for (let a = -0.4; a < 0.5; a += 0.2) { const x = c.x + c.hx * c.len * a, z = c.z + c.hz * c.len * a; if (W._columnPush(x, z, c.hw * 0.9, c.y, true)) col = 1; if (W._fencePush(x, z, c.hw * 0.9, c.y)) bar = 1; } cars.inColumn += col; cars.onBarrier += bar; }
      for (const p of T.peds) { if (!p.seg || !(p.scale > 0.9)) continue; peds.seen++; if (W._columnPush(p.x, p.z, 0.2, p.fy, true)) peds.inColumn++; if (W._fencePush(p.x, p.z, 0.2, p.fy)) peds.onBarrier++; if (W.isBlocked(p.x, p.z, 0.05, false, p.fy)) peds.inHouse++; } }
    cars.each.push(Math.round(v / Math.max(1, k) * 100) / 100); }
    cars.moved = Math.round(cars.moved / Math.max(1, cars.seen) * 100) / 100; o.cars = cars; o.peds = peds;
    // the camera behind somebody at 3000 places
    s = 99; const cam = { n: 0, inHouse: 0, inWall: 0, inColumn: 0, belowGround: 0, sum: 0 }, was = [P.pos.x, P.pos.z, P.groundY];
    for (let i = 0; i < 3000; i++) { const x = X + (rnd() - 0.5) * 300, z = Z + (rnd() - 0.5) * 300, h = rnd() < 0.4 ? undefined : W.terrainY(x, z), y = W.floorY(x, z, h), yaw = rnd() * 6.28; if (!(y === y) || W.barred(x, z, 0.35, y, true)) continue;
      P.pos.x = x; P.pos.z = z; P.groundY = y; C.yaw = yaw; C.snap(); const c = G.camera.position; cam.n++; cam.sum += Math.hypot(c.x - x, c.z - z);
      if (W.isBlocked(c.x, c.z, 0.05, false, y)) cam.inHouse++; if (W.wallAt(c.x, c.z, 0.05, c.y)) cam.inWall++; if (W._columnPush(c.x, c.z, 0.05, y, true)) cam.inColumn++; if (W.terrainY(c.x, c.z) > c.y && !(W.floorY(c.x, c.z, y) < c.y)) cam.belowGround++; }
    cam.sum = Math.round(cam.sum * 100) / 100; o.cam = cam;
    // over every stair and every raised footway, both ways, with the real step of the player
    const ways = { n: 0, there: 0, stuck: 0, sum: 0 };
    for (const c of W.cells.values()) for (const d of c.decks) { if (!d.pts || !d.ey || d.rail || d.motor || !(d.stair || d.path) || Math.abs(d.x0 - X) > 250 || Math.abs(d.z0 - Z) > 250) continue;
      for (let turn = 0; turn < 2; turn++) { const n = d.pts.length / 2, at = (k) => (turn ? n - 1 - k : k); let x = d.pts[at(0) * 2], z = d.pts[at(0) * 2 + 1], y = d.ey[at(0)], ok = true; ways.n++;
        for (let k = 1; k < n && ok; k++) { const tx = d.pts[at(k) * 2], tz = d.pts[at(k) * 2 + 1]; let g = 0; while (Math.hypot(tx - x, tz - z) > 0.4) { const l = Math.hypot(tx - x, tz - z), r = W.collide(x + (tx - x) / l * 0.2, z + (tz - z) / l * 0.2, 0.35, y); const m = Math.hypot(r.x - x, r.z - z); x = r.x; z = r.z; y = W.floorY(x, z, y); if (m < 0.02 ? ++g > 5 : ++g > l * 40 + 200) { ok = false; break; } } }
        if (ok) ways.there++; else ways.stuck++; ways.sum += x + z + y; } }
    ways.sum = Math.round(ways.sum); o.ways = ways; Math.random = chance; P.pos.x = was[0]; P.pos.z = was[1]; P.groundY = was[2]; C.snap();
    return o;
  });
  console.log(root, place, q, 'errors', errs.length, errs.slice(0, 2).join(' | '), JSON.stringify(out)); await br.close(); N.close(); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
