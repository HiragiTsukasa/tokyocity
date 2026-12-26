// look.js <places.json> <outdir> [names,…] : per station a sheet of pictures: T on the track 90 m before it at the height of a driver, P on a platform (or beside the track) at eye level,
// S from the street beside it at eye level, H from above and beside; or cams: [[x, y above the ground (or 'a'+world height), z, tx, ty, tz], …] of the place itself. ROOT; LITE=1 (default: photos)
const G = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), fs = require('fs'), cp = require('child_process');
const [pf, od, names] = process.argv.slice(2); fs.mkdirSync(od, { recursive: true });
(async () => {
  let P = JSON.parse(fs.readFileSync(pf)); if (names) P = names.split(',').map((n) => P.find((p) => p.name === n || p.id === n) || (console.log('no', n), null)).filter(Boolean);
  P = P.filter((p) => !fs.existsSync(`${od}/${p.name}.jpg`) || process.env.AGAIN);
  if (!P.length) { console.log('todo 0'); return; }
  const H = await G.start({ mobile: false, dpr: 1, viewport: { width: 800, height: 500 } });
  await H.boot(`autostart=1&nosave=1&q=mid&plateau=${process.env.PLATEAU || 1}&lite=${process.env.LITE || 0}&lat=${P[0].lat}&lon=${P[0].lon}`, 400000);
  await H.page.addStyleTag({ content: 'body > *:not(canvas):not(#app):not(#view):not(#game) { } #hud, #place, #topright, #attrib, #btn-run, #btn-board, #station-hint, #toasts, #notices, #loading-pill, #minimap, #stick, .hud { display: none !important }' });
  await H.page.evaluate(() => { const G = window.__tw, c = G.camera, f = G.renderer.render.bind(G.renderer); G.renderer.render = (s, cam) => { const v = window.__V; if (cam === c && v) { if (G.player.model) G.player.model.visible = false; c.position.set(v[0], v[1], v[2]); c.lookAt(v[3], v[4], v[5]); c.updateMatrixWorld(true); } f(s, cam); }; });
  await H.page.evaluate(() => { const c = window.__tw.config; c.q.viewRadius = 260; const q = window.__tw.plateau.q; if (q) { q.radius = 290; q.settleMs = 300; q.concurrency = 6; } });
  for (const p of P) {
    const cams = await H.page.evaluate(async (p) => {
      const G = window.__tw, W = G.world, PL = G.plateau, geo = await window.__gate_geo(), w = p.x !== undefined ? p : geo.lonLatToWorld(p.lon, p.lat), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      window.__V = null; G.paused = true; G.noRender = W.hurry = true; W.buildBudgetMs = 30; G.focus = { x: w.x, z: w.z };
      const t1 = performance.now(); let still = 0, last = '';
      while (performance.now() - t1 < 60000) {
        await sleep(120); let miss = 0; for (let a = -150; a <= 150; a += 30) for (let b = -150; b <= 150; b += 30) if (!W._cellAt(w.x + a, w.z + b)) miss++;
        if (miss) { still = 0; continue; } let pl = 0; for (const t of PL.tiles.values()) if (t.state !== 3 || t.fading) pl++;
        const near = (c) => c.x1 > w.x - 150 && c.x0 < w.x + 150 && c.z1 > w.z - 150 && c.z0 < w.z + 150;
        const busy = pl || !PL.tiles.size && performance.now() - t1 < 4000 || PL._queue.length || PL.status.loading || PL._wallDirty.size || PL._cellDirty.size || [...W.cells.values()].some((c) => near(c) && c.terrainQuality < 3 && performance.now() - t1 < 15000);
        const key = [W.terrainStats.rebuilds, PL.stats.loaded, PL.stats.rebuilt, pl].join('/'); if (!busy && key === last) { if (++still >= 6) break; } else still = 0; last = key;
      }
      const n0 = W.nearestWalkable(w.x, w.z) || w; G.player.teleport(n0.x, n0.z, 0); G.focus = null; G.noRender = W.hurry = false; G.paused = false; await sleep(2500);
      if (p.cams) return p.cams.map((c) => { const g = (x, y, z) => typeof y === 'string' ? +y.slice(1) : W.terrainY(x, z) + y; return [c[0], g(c[0], c[1], c[2]), c[2], c[3], g(c[3], c[4], c[5]), c[5]]; });
      let b = 1e9, R = null;
      for (const c of W.cells.values()) for (const rd of c.roads) { if (rd.tunnel || rd.sub === 'platform' || (rd.cls !== 'rail' && rd.cls !== 'transit')) continue; const q = rd.pts; for (let k = 0; k + 3 < q.length; k += 2) { const ex = q[k + 2] - q[k], ez = q[k + 3] - q[k + 1], l2 = ex * ex + ez * ez || 1, u = Math.max(0, Math.min(1, ((w.x - q[k]) * ex + (w.z - q[k + 1]) * ez) / l2)), x = q[k] + ex * u, z = q[k + 1] + ez * u, d = Math.hypot(x - w.x, z - w.z); if (d < b) { b = d; const l = Math.sqrt(l2); R = { x, z, ux: ex / l, uz: ez / l, y: rd.on && rd.on[k >> 1] ? rd.ey[k >> 1] + (rd.ey[(k >> 1) + 1] - rd.ey[k >> 1]) * u : W.terrainY(x, z), rd }; } } }
      if (!R) return [];
      // along the track: the place 90 m before, on the nearest line there
      const onRail = (x, z) => { let b = 1e9, o = null; for (const c of W.cells.values()) for (const rd of c.roads) { if (rd.tunnel || rd.sub === 'platform' || (rd.cls !== 'rail' && rd.cls !== 'transit')) continue; const q = rd.pts; for (let k = 0; k + 3 < q.length; k += 2) { const ex = q[k + 2] - q[k], ez = q[k + 3] - q[k + 1], l2 = ex * ex + ez * ez || 1, u = Math.max(0, Math.min(1, ((x - q[k]) * ex + (z - q[k + 1]) * ez) / l2)), X = q[k] + ex * u, Z = q[k + 1] + ez * u, d = Math.hypot(X - x, Z - z); if (d < b) { b = d; o = [X, rd.on && rd.on[k >> 1] ? rd.ey[k >> 1] + (rd.ey[(k >> 1) + 1] - rd.ey[k >> 1]) * u : W.terrainY(X, Z), Z]; } } } return o; };
      const out = [], T = onRail(R.x - R.ux * 85, R.z - R.uz * 85), T2 = onRail(R.x - R.ux * 45, R.z - R.uz * 45);
      out.push([T[0], T[1] + 3, T[2], T2[0], T2[1] + 2.4, T2[2]]);
      let hp = null, hd = 60; for (const c of W.cells.values()) for (const h of (c.halls || [])) { const mx = (h.ax + h.bx) / 2, mz = (h.az + h.bz) / 2, d = Math.hypot(mx - w.x, mz - w.z); if (d < hd) { hd = d; hp = h; } }
      if (hp) { const l = Math.hypot(hp.bx - hp.ax, hp.bz - hp.az) || 1, dx = (hp.bx - hp.ax) / l, dz = (hp.bz - hp.az) / l, y = (hp.ya + hp.yb) / 2 + hp.H + 1.6, e = hp.hw * 0.3, X = (hp.ax + hp.bx) / 2 + dz * e, Z = (hp.az + hp.bz) / 2 - dx * e; window.__HP = [X - dx * 12, y, Z - dz * 12, X + dx * 25 - dz * e, y - 0.3, Z + dz * 25 + dx * e]; } else window.__HP = null;
      const HP = window.__HP || (p.hp || null);
      const M = onRail(R.x - R.ux * 25, R.z - R.uz * 25), N = onRail(R.x + R.ux * 20, R.z + R.uz * 20); out.push(HP || [M[0], M[1] + 2.8, M[2], N[0], N[1] + 2.4, N[2]]);
      // the street: the nearest street point 25 to 60 m beside the track that sees it best
      let best = null, bs = -1; for (const c of W.cells.values()) for (const rd of c.roads) { if (rd.tunnel || rd.cls === 'rail' || rd.cls === 'transit' || rd.cls === 'motorway' || rd.on) continue; const q = rd.pts; for (let k = 0; k + 1 < q.length; k += 2) { const dx = q[k] - R.x, dz = q[k + 1] - R.z, al = dx * R.ux + dz * R.uz, si = Math.abs(dx * R.uz - dz * R.ux); if (si < 14 || si > 70 || Math.abs(al) > 70) continue; let free = 0; const l = Math.hypot(dx, dz); for (let s = 2; s < l - 8; s += 2) { if (W.isBlocked(q[k] - dx / l * s, q[k + 1] - dz / l * s, 0.3)) break; free = s; } const sc = free - Math.abs(si - 35) * 0.3; if (sc > bs) { bs = sc; best = [q[k], q[k + 1]]; } } }
      if (best) out.push([best[0], W.terrainY(best[0], best[1]) + 1.7, best[1], R.x, Math.max(R.y + 2, W.terrainY(R.x, R.z) + 4), R.z]);
      const sg = best && (best[0] - R.x) * -R.uz + (best[1] - R.z) * R.ux < 0 ? -1 : 1; out.push([R.x - R.uz * 55 * sg - R.ux * 45, Math.max(R.y, W.terrainY(R.x, R.z)) + 32, R.z + R.ux * 55 * sg - R.uz * 45, R.x, R.y + 1, R.z]);
      return out;
    }, p);
    const fs2 = [];
    for (let k = 0; k < cams.length; k++) { await H.page.evaluate((v) => { window.__V = v; }, cams[k]); await H.page.waitForTimeout(900); const f = `${od}/_${p.name}_${k}.png`; await H.page.screenshot({ path: f, timeout: 120000 }); fs2.push(f); }
    cp.spawnSync('python3', ['-I', '-c', `import sys
from PIL import Image
F=sys.argv[2:];n=len(F);I=[Image.open(f).convert('RGB') for f in F];w,h=I[0].size;c=2 if n>1 else 1;o=Image.new('RGB',(w*c,h*((n+c-1)//c)))
for k,i in enumerate(I):o.paste(i,((k%c)*w,(k//c)*h))
o.save(sys.argv[1],quality=82)`, `${od}/${p.name}.jpg`, ...fs2]); fs2.forEach((f) => fs.unlinkSync(f));
    console.log(p.name, cams.length, 'errors', H.errs().length);
  }
  await H.close(); process.exit(0);
})().catch((e) => { console.log('FATAL', e.stack.slice(0, 800)); process.exit(1); });
