// What the player sees: puts him on pavements / paths near a place and photographs the ordinary third-person view.
// usage: node asplayer.js <place> <out name> --want up,down,bridge,shore,path,across [--q high] [--plateau 0|1] [--mobile] [--r 240] [--n 1]
const { args, boot } = require('./lib.js'); const fs = require('fs'), { execFileSync } = require('child_process');
const o = args(process.argv), DIR = '/tmp/claude-0/s/543019230490/scratchpad/td/shots/', name = o.pos[0], out = o.pos[1];
(async () => {
  const H = await boot(name, o), files = [];
  try {
    await H.page.evaluate(async () => { const P = window.__tw.props; while (P.queue.length || P._job) await new Promise((r) => setTimeout(r, 200)); window.__used = []; window.__dist = 0; window.__home = { x: window.__tw.player.pos.x, z: window.__tw.player.pos.z }; });
    await H.page.evaluate((d) => { window.__dist = d; }, +o.opt('dist', 0));
    for (const want of o.opt('want', 'up,down').split(',')) {
      const v = await H.page.evaluate(([want, R]) => {
        const G = window.__tw, W = G.world, T = G.traffic, H0 = window.__home; let best = null;
        for (const s of T.segs.ped) {
          const pave = s.sidewalk > 0, path = s.cls === 'path'; if (want === 'path' ? !path : want === 'street' || want === 'rbridge' ? path : !pave && want !== 'shore') continue;
          for (let q = 6; q < s.len - 6; q += 5) {
            const i = T._pieceAt(s, q), t = q - s.cum[i], cx = s.px[i] + s.dx[i] * t, cz = s.pz[i] + s.dz[i] * t; if (Math.abs(cx - H0.x) > R || Math.abs(cz - H0.z) > R) continue;
            const off = pave ? s.width / 2 + s.sidewalk * 0.5 : path ? 0 : s.width / 2 - 0.7, x = cx + s.dz[i] * off, z = cz - s.dx[i] * off, deck = s.on && s.on[i], y0 = deck ? T._deck(s, i, q) + 0.3 : W.terrainY(x, z) + 0.3;
            if (W.isBlocked(x, z, 0.5, true, y0)) continue;
            const L = 18, hx = s.dx[i], hz = s.dz[i], ya = W.floorY(x + hx * L, z + hz * L, y0 + 2), yb = W.floorY(x - hx * L, z - hz * L, y0 + 2), sl = (ya - yb) / (2 * L);
            if (window.__used.some((u) => Math.hypot(u[0] - x, u[1] - z) < 25)) continue;
            // room behind the player for the camera, and a street in front of him
            const dir = want === 'down' ? (sl > 0 ? -1 : 1) : want === 'up' || want === 'path' || want === 'street' ? (sl > 0 ? 1 : -1) : 1; let room = 0; for (let k = 1; k <= 5; k++) if (!W.isBlocked(x - hx * dir * k, z - hz * dir * k, 0.3, false, y0)) room++;
            if (room < 5) continue;
            let sc = -1;
            if (want === 'up' || want === 'down' || want === 'path' || want === 'street') sc = deck ? -1 : Math.min(Math.abs(sl), 0.2);
            else if (want === 'bridge' || want === 'rbridge') sc = deck ? 1 - Math.abs(t - s.len / 2) / 1000 + (W._wetAt(x, z) ? 1 : 0) : -1;
            else if (want === 'shore') { const d = W.shoreDist(x, z, 14); sc = deck || d === Infinity ? -1 : 1 / (1 + Math.abs(d - 5)); }
            else sc = 0.1;
            sc *= 1 - Math.hypot(x - H0.x, z - H0.z) / R / 3;
            if (sc > 0 && (!best || sc > best.sc)) best = { sc, x, z, y0, h: Math.atan2(hx * dir, -hz * dir), sl, nm: s.cls + ' ' + (s.road.name || ''), deck: !!deck };
          }
        }
        if (!best) return null; window.__used.push([best.x, best.z]);
        if (want === 'shore') { const S = W._shoreNear(best.x, best.z, 14); best.h = Math.atan2(-S.nx, S.nz) + 0.6; }
        G.player.teleport(best.x, best.z, best.h, best.y0); G.followCam.yaw = best.h; if (window.__dist) G.followCam.dist = window.__dist; G.followCam.snap(); G.traffic.reset(); return best;
      }, [want, +o.opt('r', 240)]);
      if (!v) { console.log(name, want, 'nothing found'); continue; }
      await H.page.waitForTimeout(3500); await H.page.evaluate(async () => { const P = window.__tw.props; let n = 0; while ((P.queue.length || P._job) && n++ < 100) await new Promise((r) => setTimeout(r, 100)); });
      const e = await H.page.evaluate(() => { const G = window.__tw, W = G.world, p = G.player.pos, y = G.player.groundY, g = W.groundY(p.x, p.z, y + 0.2), d = window.__surf.at(p.x, p.z, y - 1, y + 0.5); return { y: +y.toFixed(2), foot: +(y - g).toFixed(3), drawn: +(y - d).toFixed(3) }; });
      const f = DIR + `tmp_${out}_${files.length}.png`; await H.shot(f); files.push(f);
      console.log(name, want, `(${v.x.toFixed(0)}, ${v.z.toFixed(0)}) ${v.nm}${v.deck ? ' on a bridge' : ''} slope ${(v.sl * 100).toFixed(1)} %`, JSON.stringify(e));
    }
    execFileSync('python3', [__dirname + '/sheet.py', DIR + out + '.jpg', o.opt('cols', '2'), o.opt('w', '900'), ...files]);
    for (const f of files) fs.unlinkSync(f);
    console.log(DIR + out + '.jpg', 'errors', H.errs().length, H.errs().slice(0, 2).join(' | '));
  } catch (e) { console.log('FAILED', e.stack); }
  await H.close();
})();
