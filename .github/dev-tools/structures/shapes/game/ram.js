// node ram.js <name> <lat> <lon> [count] : runs with the real keyboard into columns, walls and abutments around a place (cell.columns),
// from the side that is free, and looks after every frame: never inside a box (deeper than 5 cm), and free to walk back afterwards.
// A box that nobody on the ground reaches (its top below the feet, its foot in the water, no free start) is counted as skipped.
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), fs = require('fs');
const [name, lat, lon, COUNT = 10] = process.argv.slice(2);
(async () => {
  const H = await G.start({ viewport: { width: 640, height: 360 } }), pg = H.page, out = { name, tried: 0, ok: 0, inside: 0, stuck: 0, through: 0, skipped: 0, list: [] };
  try {
    await H.boot(`autostart=1&nosave=1&q=low&lat=${lat}&lon=${lon}`, 400000); await pg.waitForTimeout(process.env.LM ? 9000 : 2000); await H.settle(200000, 4);
    const T = await pg.evaluate(([COUNT, LM]) => {
      const G = window.__tw, w = G.world, p = G.player.pos, C = [], R = 0.35, out = [];
      let lmN = 0; for (const c of w.cells.values()) for (const k of c.columns) { if (k.lm) lmN++; if (LM && !k.lm) continue; const d = Math.hypot(k.x - p.x, k.z - p.z); if (d < 300) C.push([d, k]); }
      C.sort((a, b) => a[0] - b[0]);
      const step = Math.max(1, Math.floor(C.length / (COUNT * 3)));
      for (let i = 0; i < C.length && out.length < COUNT; i += step) {
        const k = C[i][1];
        for (const [du, dv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const e = (du ? k.a : k.w) + 3.2, dx = (du * k.ux + dv * k.uz), dz = (du * k.uz - dv * k.ux), sx = k.x + dx * e, sz = k.z + dz * e;
          const y = w.groundY(sx, sz);
          if (!(k.y1 > y + 0.5)) continue;                                   // (its top is below the feet there)
          if (k.y0 !== undefined && k.y0 > y + 1.9) continue;
          const c = w.collide(sx, sz, R, y), cp = w._columnPush(sx, sz, R, y, true), wet = w._wetAt ? w._wetAt(sx, sz) : false;
          if (wet || cp || Math.hypot(c.x - sx, c.z - sz) > 0.02 || (G.plateau && G.plateau.solidAt && G.plateau.solidAt(sx, sz))) continue;
          // a free run towards the box?
          let free = true; for (let s = 0.3; s < 2.4 && free; s += 0.3) { const x = sx - dx * s, z = sz - dz * s, q = w.collide(x, z, R, y); if (Math.hypot(q.x - x, q.z - z) > 0.02 || (w._fencePush && w._fencePush(x, z, R, y))) free = false; }
          if (!free) continue;
          out.push({ x: k.x, z: k.z, ux: k.ux, uz: k.uz, a: k.a, w: k.w, y1: k.y1, sx, sz, hdg: Math.atan2(-dx, dz), lm: k.lm || 0 }); break;
        }
      }
      return { n: C.length, out, lmN, lmShown: G.structures ? G.structures.stats.loaded : -1 };
    }, [+COUNT, !!process.env.LM]);
    out.columns = T.n; out.lmBoxes = T.lmN; out.lmLoaded = T.lmShown; out.skipped = Math.max(0, +COUNT - T.out.length);
    if (process.env.BREAK) { out.broken = true; await pg.evaluate(() => { for (const c of window.__tw.world.cells.values()) c.columns.length = 0; }); }      // (known answer: without the boxes everybody must be found inside)
    for (const t of T.out) {
      await pg.evaluate((t) => { const G = window.__tw; G.player.teleport(t.sx, t.sz, t.hdg); G.followCam.yaw = t.hdg; G.followCam.snap && G.followCam.snap(); window.__ram = { t, min: 1e9, n: 0 };
        if (!window.__ramHook) { window.__ramHook = true; const tick = () => { const r = window.__ram, p = G.player.pos; if (r) { const dx = p.x - r.t.x, dz = p.z - r.t.z, u = dx * r.t.ux + dz * r.t.uz, v = dx * r.t.uz - dz * r.t.ux, eu = Math.abs(u) - r.t.a, ev = Math.abs(v) - r.t.w, d = eu > 0 && ev > 0 ? Math.hypot(eu, ev) : Math.max(eu, ev); if (d < r.min) r.min = d; r.n++; r.last = [p.x, p.z]; } requestAnimationFrame(tick); }; requestAnimationFrame(tick); } }, t);
      await pg.waitForTimeout(250);
      // heading of the game: which key walks towards the box? try the forward key and look where he went
      await pg.keyboard.down('KeyW'); await pg.waitForTimeout(2600);
      await pg.keyboard.down('KeyA'); await pg.waitForTimeout(500); await pg.keyboard.up('KeyA'); await pg.keyboard.down('KeyD'); await pg.waitForTimeout(500); await pg.keyboard.up('KeyD');
      await pg.keyboard.up('KeyW'); await pg.waitForTimeout(200);
      const a = await pg.evaluate(() => { const r = window.__ram; return { min: r.min, n: r.n, last: r.last }; });
      await pg.keyboard.down('KeyS'); await pg.waitForTimeout(1300); await pg.keyboard.up('KeyS'); await pg.waitForTimeout(150);
      const b = await pg.evaluate(() => { const r = window.__ram, p = window.__tw.player.pos; window.__ram = null; return [p.x, p.z]; });
      const moved = Math.hypot(a.last[0] - t.sx, a.last[1] - t.sz), back = Math.hypot(b[0] - a.last[0], b[1] - a.last[1]), far = Math.hypot(a.last[0] - t.x, a.last[1] - t.z);
      out.tried++;
      const rec = { at: [+t.x.toFixed(1), +t.z.toFixed(1)], min: +a.min.toFixed(3), moved: +moved.toFixed(2), back: +back.toFixed(2), lm: t.lm };
      // he could not step back: is he held, or does only something stand behind him? Eight headings from where he is: free when one of them takes him 1.2 m away
      let way = -1, freeD = 0;
      if (!(a.min < 0.35 - 0.06) && back < 0.4) {
        for (let k = 0; k < 8 && way < 0; k++) {
          await pg.evaluate(([x, z, h]) => { const G = window.__tw; G.player.teleport(x, z, h); G.followCam.yaw = h; G.followCam.snap && G.followCam.snap(); }, [b[0], b[1], k * Math.PI / 4]);
          await pg.waitForTimeout(150); await pg.keyboard.down('KeyW'); await pg.waitForTimeout(1300); await pg.keyboard.up('KeyW'); await pg.waitForTimeout(120);
          const q = await pg.evaluate(() => { const p = window.__tw.player.pos; return [p.x, p.z]; }), d = Math.hypot(q[0] - b[0], q[1] - b[1]);
          if (d > freeD) freeD = d; if (d >= 1.2) way = k;
        }
        rec.end = [+b[0].toFixed(1), +b[1].toFixed(1)]; rec.way = way; rec.free = +freeD.toFixed(2);
      }
      if (a.min < 0.35 - 0.06) { out.inside++; rec.bad = 'inside'; } else if (back < 0.4 && way < 0) { out.stuck++; rec.bad = 'stuck'; } else if (moved < 0.5) { rec.bad = 'did not walk'; out.skipped++; out.tried--; } else out.ok++;
      out.list.push(rec);
    }
    out.errors = H.errs().length;
  } catch (e) { out.failed = String(e.stack || e).slice(0, 300); }
  fs.appendFileSync('/tmp/claude-0/s/543019230490/scratchpad/ss/out/ram.ndjson', JSON.stringify(out) + '\n'); console.log(JSON.stringify(out));
  await H.close(); process.exit(0);
})();
