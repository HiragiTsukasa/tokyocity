// xview.js <tag> <x,z[,name[,dist[,height]]]> … [--root DIR] [--plateau 0|1] [--one]: pictures of a crossing from the way below the track, from both sides (eye 1.7 m above the way)
const S = '/tmp/claude-0/s/543019230490/scratchpad', { start } = require(S + '/gate/tools/g.js');
const a = process.argv.slice(2), opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
const pts = a.slice(1).filter((s) => /^-?[\d.]+,-?[\d.]+/.test(s)).map((s) => { const q = s.split(','); return { x: +q[0], z: +q[1], n: q[2] || Math.round(q[0]) + '_' + Math.round(q[1]), d: +(q[3] || 24), h: +(q[4] || 1.7) }; });
(async () => {
  const tag = a[0], H = await start({ root: opt('root', S + '/wt/fix-tracks'), viewport: { width: +opt('w', 760), height: +opt('h', 440) } }); let bad = 0, last = null;
  try {
    for (const v of pts) {
      if (!last || Math.hypot(last.x - v.x, last.z - v.z) > 90) {
        await H.boot(`autostart=1&nosave=1&q=mid&plateau=${opt('plateau', '1')}&lite=1&lat=${35.6812 - v.z / 110953.1}&lon=${139.7671 + v.x / 90525.2}`, 300000);
        await H.page.evaluate(() => { const R = window.__tw.renderer, r0 = R.render.bind(R); window.__noR = true; R.render = (s, c) => { if (window.__noR) { s.updateMatrixWorld(); c.updateMatrixWorld(); } else { r0(s, c); window.__frames = (window.__frames || 0) + 1; } }; const u = document.getElementById('ui') || document.querySelector('.ui'); if (u) u.style.display = 'none'; });
        const st = await H.settle(150000, 3); if (st === null) console.log(v.n, 'not settled'); await H.page.evaluate(() => { window.__noR = false; }); await H.page.waitForTimeout(500); last = v;
      }
      for (const side of a.includes('--one') ? [1] : [1, -1]) {
        const r = await H.page.evaluate(({ v, side }) => {
          const G = window.__tw, W = G.world; let b = null;
          for (const c of W.cells.values()) for (const r of c.roads) { if (r.tunnel || r.elev || r.cls === 'rail' || r.cls === 'transit' || r.sub === 'platform') continue; const p = r.pts; for (let i = 0; i + 3 < p.length; i += 2) { const ex = p[i + 2] - p[i], ez = p[i + 3] - p[i + 1], l2 = ex * ex + ez * ez || 1; let t = ((v.x - p[i]) * ex + (v.z - p[i + 1]) * ez) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t; const d = Math.hypot(p[i] + ex * t - v.x, p[i + 1] + ez * t - v.z); if (!b || d < b.d - 0.01) b = { d, tx: ex / Math.sqrt(l2), tz: ez / Math.sqrt(l2), cls: r.cls, name: r.name }; } }
          const ex = v.x - b.tx * v.d * side, ez = v.z - b.tz * v.d * side, ey = W.terrainY(ex, ez) + v.h, ty = W.terrainY(v.x, v.z) + 2.6; window.__frames = 0;
          G.player.teleport(v.x - b.tx * (v.d - 7) * side + b.tz * 1.6, v.z - b.tz * (v.d - 7) * side - b.tx * 1.6, 0);
          G.followCam.update = () => { G.camera.position.set(ex, ey, ez); G.camera.up.set(0, 1, 0); G.camera.lookAt(v.x, ty, v.z); }; return [b.cls, b.name, +ex.toFixed(1), +ey.toFixed(1), +ez.toFixed(1), 'track', +W.tracks.at(v.x, v.z, 6).toFixed(2), 'street', +W.terrainY(v.x, v.z).toFixed(2)];
        }, { v, side });
        for (let w = 0; w < 100; w++) { await H.page.waitForTimeout(120); if ((await H.page.evaluate(() => window.__frames)) >= 4) break; }
        await H.shot(S + '/fxt/shots/x_' + v.n + (side > 0 ? 'a' : 'b') + '_' + tag + '.png'); console.log(v.n, side, JSON.stringify(r));
      }
    }
  } catch (e) { console.log('EXC', e.stack ? e.stack.slice(0, 900) : e); bad = 1; }
  console.log('errors', H.errs().length, H.errs().slice(0, 4).join(' | ')); await H.close(); process.exit(bad || (H.errs().length ? 1 : 0));
})();
