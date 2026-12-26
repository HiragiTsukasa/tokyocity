// A walk under the roofs in the real game:  ROOT=<checkout> node walk.js <lat> <lon> <name> [roofs] [desktop]
// Boots the game at the place and, for the roofs with the most posts there (roofs: how many, 2 by default):
//  under   the player is put beside the first post of the longest row and runs along the row, 1 m beside it, to past
//          its last post (30 m at most), with the keys of the game. Right is: he arrives (within 2.5 m of the aim), and
//          was under the roof on the way.
//  post    the player is put 3 m before a post of that row and runs straight at it. Right is: he never comes nearer to its
//          axis than his own radius allows (he is stopped or slides past it), i.e. he does not walk through it.
// Needs the gate's harness (g.js) and its cached answers. One JSON line per roof, then one line { name, errors, … }.
const { start } = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
const [lat, lon, name = 'place', count = '2', dev = 'mobile'] = process.argv.slice(2);
const Q = `autostart=1&nosave=1&q=mid&plateau=1&lite=1&lat=${lat}&lon=${lon}`;
(async () => {
  const H = await start({ mobile: dev !== 'desktop' }), pg = H.page;
  try {
    await H.boot(Q, 400000);
    await H.settle(240000, 6);
    // the rows of posts of the place
    const rows = await pg.evaluate((count) => {
      const G = window.__tw, pl = G.plateau, W = G.world, out = [];
      for (const t of pl._shown) if (t.cut) for (const [i, C] of t.cut) {
        const R = C.roof; if (!R || R.posts.length < 4) continue;
        const P = []; for (let k = 0; k < R.posts.length; k += 2) P.push([R.posts[k] + t.ox, R.posts[k + 1] + t.oz]);
        // the longest row: posts in line along (ux, uz), within 0.6 m of the line through one of them
        let best = null;
        for (const a of P) {
          const row = P.filter((p) => Math.abs((p[0] - a[0]) * -R.uz + (p[1] - a[1]) * R.ux) < 0.6).map((p) => [(p[0] - a[0]) * R.ux + (p[1] - a[1]) * R.uz, p]).sort((x, y) => x[0] - y[0]);
          // (no gap of more than 25 m in it, 30 m long at most)
          let run = [row[0]]; const runs = [run];
          for (let k = 1; k < row.length; k++) { if (row[k][0] - row[k - 1][0] > 25 || row[k][0] - run[0][0] > 30) runs.push(run = []); run.push(row[k]); }
          for (const r of runs) if (r.length >= 2 && (!best || r.length > best.length)) best = r;
        }
        if (!best) continue;
        const p0 = best[0][1], p1 = best[best.length - 1][1];
        for (const side of [1, -1]) {
          const nx = -R.uz * side, nz = R.ux * side, s = [p0[0] - R.ux * 1.5 + nx, p0[1] - R.uz * 1.5 + nz], e = [p1[0] + R.ux * 1.5 + nx, p1[1] + R.uz * 1.5 + nz];
          // (the way must be free in the game's own terms before the walk: a row along a wall is walked on its open side)
          let free = !W.isBlocked(s[0], s[1], 0.35) && !W.isBlocked(e[0], e[1], 0.35);
          const L = Math.hypot(e[0] - s[0], e[1] - s[1]);
          for (let d = 0; free && d <= L; d += 0.5) if (W.isBlocked(s[0] + (e[0] - s[0]) * d / L, s[1] + (e[1] - s[1]) * d / L, 0.3)) free = false;
          if (!free || !W.isReadyAt(s[0], s[1])) continue;
          out.push({ model: t.key + '#' + i, cv: t.cv[i], mode: R.mode, posts: P.length, row: best.length, s, e, L: +L.toFixed(1), post: best[best.length > 2 ? 1 : 0][1], u: [R.ux, R.uz] });
          break;
        }
      }
      out.sort((a, b) => b.row - a.row);
      const pick = [], modes = new Set();   // (one of every kind first)
      for (const r of out) if (!modes.has(r.mode)) { modes.add(r.mode); pick.push(r); }
      for (const r of out) if (!pick.includes(r)) pick.push(r);
      return pick.slice(0, count);
    }, +count);
    await pg.mouse.move(320, 250);
    const go = async (sx, sz, ax, az, ms, run) => {
      const hdg = Math.atan2(ax - sx, -(az - sz));
      await pg.evaluate(([x, z, h]) => { const G = window.__tw; G.player.teleport(x, z, h); G.followCam.yaw = h; G.followCam.snap(); window.__path = []; window.__rec = setInterval(() => { const p = G.player.pos; window.__path.push([p.x, p.z, G.plateau.heightAt(p.x, p.z) >= 0 ? 1 : 0]); }, 50); }, [sx, sz, hdg]);
      await pg.waitForTimeout(400);
      if (run) await pg.keyboard.down('ShiftLeft');
      await pg.keyboard.down('KeyW');
      // (until he is there, or has not moved for 2.5 s, or ms have passed: a loaded machine walks slowly)
      for (let t0 = Date.now(), last = [sx, sz], still = 0; Date.now() - t0 < ms;) {
        await pg.waitForTimeout(250);
        const p = await pg.evaluate(() => { const q = window.__tw.player.pos; return [q.x, q.z]; });
        if (Math.hypot(p[0] - ax, p[1] - az) < 1.2) break;
        if (Math.hypot(p[0] - last[0], p[1] - last[1]) < 0.05) { if (++still >= 10) break; } else still = 0;
        last = p;
      }
      await pg.keyboard.up('KeyW');
      if (run) await pg.keyboard.up('ShiftLeft');
      await pg.waitForTimeout(250);
      return pg.evaluate(() => { clearInterval(window.__rec); return window.__path; });
    };
    for (const r of rows) {
      const path = await go(r.s[0], r.s[1], r.e[0], r.e[1], 90000, true), end = path[path.length - 1];
      const left = Math.hypot(end[0] - r.e[0], end[1] - r.e[1]), under = path.filter((p) => p[2]).length / path.length;
      // straight at a post, walking, from 3 m before it
      const [px, pz] = r.post, path2 = await go(px - r.u[0] * 3, pz - r.u[1] * 3, px + r.u[0] * 3, pz + r.u[1] * 3, 30000, false);   // (aimed 3 m behind it: he has to be stopped by the post, or go round it)
      let near = Infinity; for (const p of path2) near = Math.min(near, Math.hypot(p[0] - px, p[1] - pz));
      const e2 = path2[path2.length - 1], along = (e2[0] - px) * r.u[0] + (e2[1] - pz) * r.u[1];
      console.log(JSON.stringify({ name, model: r.model, cv: r.cv, mode: r.mode, posts: r.posts, row: r.row, walk: r.L, left: +left.toFixed(1), under: +under.toFixed(2), arrived: left < 2.5, postNear: +near.toFixed(2), postAlong: +along.toFixed(1), stopped: near >= 0.3 }));
    }
    const st = await H.stat();
    console.log(JSON.stringify({ name, dev, roofs: rows.length, errors: H.log.errors.length, warns: H.log.warns.length, failed: H.log.failed.length, firstError: H.log.errors[0] || null, calls: st && st.calls, tris: st && st.tris }));
  } catch (e) { console.log(JSON.stringify({ name, fatal: String(e && e.stack || e).slice(0, 400) })); }
  await H.close();
  process.exit(0);
})();
