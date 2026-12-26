// node ramwall.js <name> <lat> <lon> [count] : runs with the real keyboard into the fronts that close the room under a viaduct (the
// lines of cell.barriers with the mark `bay`: 1 the blind front of a brick arch, 2 the wall or fence of a bay under a rigid frame), from
// a side with a free run, and looks after every frame: never through the line, and free to walk back afterwards.
// BREAK=1: the known answer (the lines are taken away: everybody must be found behind the line).
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), fs = require('fs');
const [name, lat, lon, COUNT = 10] = process.argv.slice(2);
(async () => {
  const H = await G.start({ viewport: { width: 640, height: 360 } }), pg = H.page, out = { name, tried: 0, ok: 0, through: 0, stuck: 0, skipped: 0, list: [] };
  try {
    await H.boot(`autostart=1&nosave=1&q=low&lat=${lat}&lon=${lon}`, 400000); await pg.waitForTimeout(2000); await H.settle(200000, 4);
    const T = await pg.evaluate(([COUNT]) => {
      const G = window.__tw, w = G.world, P = G.player.pos, B = [], R = 0.35, out = [];
      for (const c of w.cells.values()) for (const f of c.barriers || []) if (f.bay) { const p = f.pts; for (let k = 0; k + 3 < p.length; k += 2) { const ax = p[k], az = p[k + 1], bx = p[k + 2], bz = p[k + 3], l = Math.hypot(bx - ax, bz - az); if (l < 2.4) continue; const d = Math.hypot((ax + bx) / 2 - P.x, (az + bz) / 2 - P.z); if (d < 330) B.push([d, { ax, az, bx, bz, l, bay: f.bay }]); } }
      B.sort((a, b) => a[0] - b[0]);
      const step = Math.max(1, Math.floor(B.length / (COUNT * 4)));
      for (let i = 0; i < B.length && out.length < COUNT; i += step) {
        const k = B[i][1], ex = (k.bx - k.ax) / k.l, ez = (k.bz - k.az) / k.l, mx = (k.ax + k.bx) / 2, mz = (k.az + k.bz) / 2;
        for (const s of [1, -1]) {
          const nx = ez * s, nz = -ex * s, sx = mx + nx * 3.2, sz = mz + nz * 3.2, y = w.groundY(sx, sz);
          const c = w.collide(sx, sz, R, y), wet = w._wetAt ? w._wetAt(sx, sz) : false;
          if (wet || (w._inShut && w._inShut(sx, sz)) || Math.hypot(c.x - sx, c.z - sz) > 0.02 || (w._fencePush && w._fencePush(sx, sz, R, y)) || (w._columnPush && w._columnPush(sx, sz, R, y, true)) || (G.plateau && G.plateau.solidAt && G.plateau.solidAt(sx, sz))) continue;
          let free = true; for (let t = 0.3; t < 2.3 && free; t += 0.3) { const x = sx - nx * t, z = sz - nz * t, q = w.collide(x, z, R, y); if (Math.hypot(q.x - x, q.z - z) > 0.02 || (w._fencePush && w._fencePush(x, z, R, y))) free = false; }
          if (!free) continue;
          out.push({ mx, mz, nx, nz, ex, ez, l: k.l, bay: k.bay, sx, sz, hdg: Math.atan2(-nx, nz) }); break;
        }
      }
      return { n: B.length, out };
    }, [+COUNT]);
    out.lines = T.n; out.skipped = Math.max(0, +COUNT - T.out.length);
    if (process.env.BREAK) { out.broken = true; await pg.evaluate(() => { for (const c of window.__tw.world.cells.values()) { const fb = c._fbb; (c.barriers || []).forEach((f, i) => { if (f.bay && fb) { fb[i * 4] = fb[i * 4 + 1] = 1e9; fb[i * 4 + 2] = fb[i * 4 + 3] = -1e9; } }); } }); }
    for (const t of T.out) {
      await pg.evaluate((t) => { const G = window.__tw; G.player.teleport(t.sx, t.sz, t.hdg); G.followCam.yaw = t.hdg; G.followCam.snap && G.followCam.snap(); window.__ram = { t, min: 1e9, n: 0, last: [t.sx, t.sz] };
        if (!window.__ramHook) { window.__ramHook = true; const tick = () => { const r = window.__ram, p = G.player.pos; if (r) { const dx = p.x - r.t.mx, dz = p.z - r.t.mz, sd = dx * r.t.nx + dz * r.t.nz, u = Math.abs(dx * r.t.ex + dz * r.t.ez); if (u < r.t.l / 2 + 0.3 && sd < r.min) r.min = sd; r.n++; r.last = [p.x, p.z]; } requestAnimationFrame(tick); }; requestAnimationFrame(tick); } }, t);
      await pg.waitForTimeout(250);
      await pg.keyboard.down('KeyW'); await pg.waitForTimeout(2600);
      await pg.keyboard.down('KeyA'); await pg.waitForTimeout(500); await pg.keyboard.up('KeyA'); await pg.keyboard.down('KeyD'); await pg.waitForTimeout(500); await pg.keyboard.up('KeyD');
      await pg.keyboard.up('KeyW'); await pg.waitForTimeout(200);
      const a = await pg.evaluate(() => { const r = window.__ram; return { min: r.min, n: r.n, last: r.last }; });
      await pg.keyboard.down('KeyS'); await pg.waitForTimeout(1300); await pg.keyboard.up('KeyS'); await pg.waitForTimeout(150);
      const b = await pg.evaluate(() => { const p = window.__tw.player.pos; window.__ram = null; return [p.x, p.z]; });
      const moved = Math.hypot(a.last[0] - t.sx, a.last[1] - t.sz), back = Math.hypot(b[0] - a.last[0], b[1] - a.last[1]);
      out.tried++;
      const rec = { at: [+t.mx.toFixed(1), +t.mz.toFixed(1)], bay: t.bay, min: +a.min.toFixed(3), moved: +moved.toFixed(2), back: +back.toFixed(2) };
      if (a.min < 0.2) { out.through++; rec.bad = 'through'; } else if (back < 0.4) { out.stuck++; rec.bad = 'stuck'; } else if (moved < 0.5) { rec.bad = 'did not walk'; out.skipped++; out.tried--; } else out.ok++;
      out.list.push(rec);
    }
    if (process.env.INSIDE) {                               // who stands inside a closed room must be free to leave it, and it must count as blocked for the start and the camera
      const I = await pg.evaluate((N) => {
        const G = window.__tw, w = G.world, P = G.player.pos, S = [];
        for (const c of w.cells.values()) for (const f of c.barriers || []) if (f.shut && !S.some((s) => s.shut === f.shut)) { const r = f.shut, n = r.length >> 1; let x = 0, z = 0; for (let i = 0; i < n; i++) { x += r[i * 2] / n; z += r[i * 2 + 1] / n; } const p = f.pts, mx = (p[0] + p[2]) / 2, mz = (p[1] + p[3]) / 2; S.push({ shut: f.shut, x, z, mx, mz, bay: f.bay, d: Math.hypot(x - P.x, z - P.z) }); }
        S.sort((a, b) => a.d - b.d);
        return S.slice(0, N).map((s) => ({ x: s.x, z: s.z, mx: s.mx, mz: s.mz, bay: s.bay, blocked: w.isBlocked(s.x, s.z, 0.35, false, w.groundY(s.x, s.z)), blocked0: w.isBlocked(s.x, s.z, 0.35) }));
      }, +process.env.INSIDE);
      out.inside = { tried: 0, left: 0, kept: 0, blocked: I.filter((s) => s.blocked && s.blocked0).length, of: I.length, list: [] };
      for (const t of I) {
        const l = Math.hypot(t.mx - t.x, t.mz - t.z) || 1, H0 = Math.atan2((t.mx - t.x) / l, -(t.mz - t.z) / l), rec = { at: [+t.x.toFixed(1), +t.z.toFixed(1)], bay: t.bay, tries: 0, left: false };
        for (const dh of [0, Math.PI, Math.PI / 2, -Math.PI / 2, Math.PI / 4, -Math.PI / 4, Math.PI * 0.75, -Math.PI * 0.75]) {
          await pg.evaluate(([t, h]) => { const G = window.__tw; G.player.teleport(t.x, t.z, h); G.followCam.yaw = h; G.followCam.snap && G.followCam.snap(); }, [t, H0 + dh]);
          await pg.waitForTimeout(200);
          await pg.keyboard.down('KeyW'); await pg.waitForTimeout(Math.min(9000, 2500 + l / 1.4 * 1000)); await pg.keyboard.up('KeyW'); await pg.waitForTimeout(200);
          const a = await pg.evaluate(() => { const G = window.__tw, p = G.player.pos; return { p: [p.x, p.z], in: G.world._inShut(p.x, p.z) }; });
          rec.tries++;
          if (!a.in) {                                       // out: and walking back he is stopped
            await pg.keyboard.down('KeyS'); await pg.waitForTimeout(2500); await pg.keyboard.up('KeyS'); await pg.waitForTimeout(150);
            const b = await pg.evaluate(() => { const G = window.__tw, p = G.player.pos; return { p: [p.x, p.z], in: G.world._inShut(p.x, p.z) }; });
            rec.left = true; rec.kept = !b.in; rec.dist = +Math.hypot(a.p[0] - t.x, a.p[1] - t.z).toFixed(1); break;
          }
        }
        out.inside.tried++; if (rec.left) out.inside.left++; if (rec.kept) out.inside.kept++;
        out.inside.list.push(rec);
      }
    }
    out.errors = H.errs().length;
  } catch (e) { out.failed = String(e.stack || e).slice(0, 300); }
  fs.appendFileSync('/tmp/claude-0/s/543019230490/scratchpad/ss/out2/ramwall.ndjson', JSON.stringify(out) + '\n'); console.log(JSON.stringify(out));
  await H.close(); process.exit(0);
})();
