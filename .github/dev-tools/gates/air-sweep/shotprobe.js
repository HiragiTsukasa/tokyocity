// pictures: node shot.js targets.json outdir [minutes]    targets: [{ name, lat, lon (where to travel) or x, z, aim: [x, z, height above ground], d: distance wished, up: eye height }]
const G = require(process.env.G_JS || '/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), fs = require('fs'), path = require('path');
const [tf, out, mins] = process.argv.slice(2), END = Date.now() + (+(mins || 4)) * 60000; fs.mkdirSync(out, { recursive: true });
(async () => {
  const T = JSON.parse(fs.readFileSync(tf)).filter((t) => !fs.existsSync(`${out}/${t.name}.png`)); if (!T.length) return console.log('all done');
  const H = await G.start({ mobile: true, dpr: 1, viewport: { width: 640, height: 480 } }), src = fs.readFileSync(path.join(__dirname, 'measure.js'), 'utf8');
  const geo = await import(G.ROOT + '/js/geo.js'), w0 = geo.worldToLonLat(T[0].aim[0], T[0].aim[1]);
  await H.boot(`autostart=1&nosave=1&lat=${w0.lat}&lon=${w0.lon}`, 240000); await H.page.evaluate(src);
  await H.page.addStyleTag({ content: '#hud, #place, #topright, #attrib, #btn-run, #btn-board, #station-hint, #toasts, #notices, #loading-pill, #minimap, #stick { display: none !important }' });
  await H.page.evaluate(() => { const G = window.__tw; G.config.q.viewRadius = 185; G.plateau.q.radius = 260; G.plateau.q.settleMs = 300; G.plateau.q.concurrency = 6; window.__R = window.__tw.renderer.render.bind(window.__tw.renderer); window.__fcu = window.__tw.followCam.update.bind(window.__tw.followCam); });
  for (const t of T) {
    if (Date.now() > END) { console.log('stopped'); break; }
    const r = await H.page.evaluate(async (t) => {
      const G = window.__tw, W = G.world, PL = G.plateau, sleep = (ms) => new Promise((r) => setTimeout(r, ms)), [ax, az, ah] = t.aim;
      G.renderer.render = () => {}; G.followCam.update = window.__fcu;
      const w = { x: ax, z: az };
        G.paused = true; G.noRender = W.hurry = true; W.buildBudgetMs = 30; G.focus = { x: w.x, z: w.z }; const t1 = performance.now();
        const key0 = (l) => +l.split('/')[0]; let still = 0, last = '', full = false; window.__tm = {};
        while (performance.now() - t1 < 60000) {
          await sleep(120);
          let miss = 0; for (let a = -150; a <= 150; a += 30) for (let b = -150; b <= 150; b += 30) if (!W._cellAt(w.x + a, w.z + b)) miss++;
          if (miss) { still = 0; window.__tm = { miss: Math.round(performance.now() - t1), load: W.status.loading }; continue; }
          let pl = 0; for (const t of PL.tiles.values()) if (t.state !== 3 || t.fading) pl++;
          const nearC = (c) => c.x1 > w.x - 150 && c.x0 < w.x + 150 && c.z1 > w.z - 150 && c.z0 < w.z + 150;
          const busy = pl || !PL.tiles.size && performance.now() - t1 < 4000 || W._builder && still < 0 || PL._queue && PL._queue.length || PL.status.loading || PL._wallDirty.size || PL._cellDirty.size || [...W.cells.values()].some((c) => nearC(c) && c.terrainQuality < 3 && performance.now() - t1 < 15000);
          const TM = window.__tm || (window.__tm = {}), nn = (k) => { TM[k] = Math.round(performance.now() - t1); }; if (pl) nn('pl'); if (PL._queue.length) nn('q'); if (PL.status.loading) nn('st'); if (PL._wallDirty.size) nn('wd'); if (PL._cellDirty.size) nn('cd'); if ([...W.cells.values()].some((c) => nearC(c) && c.terrainQuality < 3)) nn('tq'); if (key0(last) !== W.terrainStats.rebuilds) nn('rb');
          const key = [W.terrainStats.rebuilds, PL.stats.loaded, PL.stats.rebuilt, pl, W._redo ? W._redo.size : +(W._state.busy || W._state.seen !== W._asked || W._inbox.length > 0)].join('/');
          if (!busy && (W._redo || key.endsWith('/0')) && key === last) { if (++still >= 6) { full = true; break; } } else still = 0; last = key;
        }
        G.player.teleport(ax, az, 0);
        for (const c of W.cells.values()) if (c.x1 > w.x - 170 && c.x0 < w.x + 170 && c.z1 > w.z - 170 && c.z0 < w.z + 170 && (c.plateauRev | 0) !== (c._propRev | 0)) { c._propRev = c.plateauRev | 0; G.props.regenerate(c); }
        G.props.standing(w.x, w.z, 215); G.props._seatSome(Infinity); G.noRender = false; G.focus = null; G.config.q.shadow = true;
      const res = await window.__measure({ id: t.name, x: ax, z: az, R: 90 }), L = window.__last, N = L.N;
      const ay = W.terrainY(ax, az) + ah, up = t.up || 1.7;
      const clear = (x, y, z) => { const d = Math.hypot(x - ax, z - az), n = Math.ceil(d); let hit = 0; for (let k = 0; k < n * 0.93; k++) { const f = k / n, px = x + (ax - x) * f, pz = z + (az - z) * f, py = y + (ay - y) * f, c = Math.floor(px - L.X0), r = Math.floor(pz - L.Z0); if (c < 0 || r < 0 || c >= N || r >= N) return 0; if (W.terrainY(px, pz) > py) return 0; for (let i = L.hV[r * N + c]; i >= 0; i = L.V.next[i]) if (L.V.a[i] < py && L.V.b[i] > py) { const k = L.O[L.V.obj[i]].k; if (k === 'gen' || k === 'real' || k === 'skirt') return 0; } } return 1; };
      let best = null;
      const want = t.d || 18;
      let aim2 = null;
      if (t.way) {      // the place where a track (or street) goes into the model: from the way, looking along it
        const hit = (x, y, z) => { const e = L.inside(x, y + 1.2, z); return e && (t.way.low ? !e.in && e.h + 1.2 < 4 : e.in) ? 1 : 0; };
        for (const s of L.segs) { if (s.path || s.rail !== t.way.rail) continue; const n = Math.ceil(s.l / 1.5), ux = (s.bx - s.ax) / s.l, uz = (s.bz - s.az) / s.l; let was = -1;
          for (let k = 0; k <= n; k++) { const f = k / n, x = s.ax + (s.bx - s.ax) * f, z = s.az + (s.bz - s.az) * f, y = s.y0 === s.y0 ? s.y0 + (s.y1 - s.y0) * f : s.rd.bridge ? W._decksAt(x, z, undefined, 0, true).top : W.terrainY(x, z), h = hit(x, y, z);
            if (was >= 0 && h !== was) { const d = h ? -1 : 1, D = t.d || 25, cx = x + ux * d * D, cz = z + uz * d * D; const e = L.inside(cx, y + 2.6, cz); const sc = Math.hypot(x - ax, z - az) + (e && e.in ? 200 : e ? 20 : 0) + (clear2(cx, y + 2.8, cz, x + ux * d * 2, y + 2.5, z + uz * d * 2) ? 0 : 60); if (!aim2 || sc < aim2.s) aim2 = { s: sc, x, y: y + 2.5, z, cx, cz, cy: y + 2.8 }; } was = h; } } }
      function clear2(x, y, z, ax, ay, az) { const d = Math.hypot(x - ax, z - az), n = Math.ceil(d); for (let k = 0; k < n; k++) { const f = k / n, px = x + (ax - x) * f, pz = z + (az - z) * f, py = y + (ay - y) * f, c = Math.floor(px - L.X0), r = Math.floor(pz - L.Z0); if (c < 0 || r < 0 || c >= N || r >= N) return 0; for (let i = L.hV[r * N + c]; i >= 0; i = L.V.next[i]) if (L.V.a[i] < py && L.V.b[i] > py && L.O[L.V.obj[i]].k !== 'elevated') return 0; } return 1; }
      if (aim2) best = { x: aim2.cx, z: aim2.cz, s: 0 }; else if (t.cam) best = { x: t.cam[0], z: t.cam[1], s: 0 };
      else for (let a = 0; a < 24; a++) for (const m of [1, 0.75, 1.35, 0.55, 1.8, 2.4]) { const d = Math.min(80, want * m), th = a / 24 * 6.2832, x = ax + Math.sin(th) * d, z = az + Math.cos(th) * d; if (W.isBlocked(x, z, 0.8, true)) continue; const g = W.floorY(x, z); const e = L.inside(x, g + 1.5, z); if (e && e.in) continue; if (!clear(x, g + up, z)) continue; const s = Math.abs(Math.log(m)) + (e ? 0.5 : 0) + Math.abs(g - W.terrainY(ax, az)) * 0.03; if (!best || s < best.s) best = { x, z, s }; }
      if (!best) best = { x: ax + want, z: az + want, s: 99, high: 1 };
      const g = W.floorY(best.x, best.z);
      G.player.teleport(best.x, best.z, 0); if (G.player.model) G.player.model.visible = false; G.player.object3D.visible = false;
      G.followCam.update = () => {}; G.camera.position.set(best.x, aim2 ? aim2.cy : g + (best.high ? 25 : up), best.z); G.camera.up.set(0, 1, 0); if (t.fov) { G.camera.fov = t.fov; } if (aim2) G.camera.lookAt(aim2.x, aim2.y, aim2.z); else G.camera.lookAt(ax, ay, az); G.camera.updateProjectionMatrix(); G.camera.updateMatrixWorld(true);
      G.renderer.render = window.__R; return { inside: (() => { const e = L.inside(best.x, (aim2 ? aim2.cy : g + up), best.z); return e ? { in: e.in, h: e.h, o: e.o && (e.o.id || e.o.k), k: Object.keys(e) } : null; })(), blocked: W.isBlocked(best.x, best.z, 0.4, true), solid: String(PL.solidAt(best.x, best.z)).slice(0, 60), foot: JSON.stringify(PL.footAt(best.x, best.z), (k, v) => (k === "" || typeof v !== "object" ? v : undefined)), cam: [Math.round(best.x * 10) / 10, Math.round(best.z * 10) / 10, best.high || 0], ll: 0 };
    }, t).catch((e) => ({ err: e.message.slice(0, 200) }));
    await H.page.waitForTimeout(500); await H.page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); await H.shot(`${out}/${t.name}.png`); await H.page.evaluate(() => { window.__tw.renderer.render = () => {}; }); console.log(t.name, JSON.stringify(r));
  }
  console.log('errors', H.log.errors.length, H.log.errors.slice(0, 2)); await H.close(); process.exit(0);
})().catch((e) => { console.log('FATAL', e.message.slice(0, 500)); process.exit(1); });
