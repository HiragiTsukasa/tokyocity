// machine sweep: node sweep.js <points.json> <out.ndjson> [minutes] [from] [to]   (ROOT = checkout under test). Starts again where it stopped.
const G = require(process.env.G_JS || '/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js'), fs = require('fs'), path = require('path');
const [pf, of, mins, from, to] = process.argv.slice(2), T0 = Date.now(), END = T0 + (+(mins || 4)) * 60000;
(async () => {
  const pts = JSON.parse(fs.readFileSync(pf)).slice(+(from || 0), to ? +to : undefined), done = new Set(fs.existsSync(of) ? fs.readFileSync(of, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l).place) : []);
  const todo = pts.filter((p) => !done.has(p.id)); console.log('todo', todo.length); if (!todo.length) return;
  const H = await G.start({ mobile: true, dpr: 1, viewport: { width: 390, height: 664 } });
  const src = fs.readFileSync(path.join(__dirname, 'measure.js'), 'utf8');
  const p0 = todo[0];
  await H.boot(`autostart=1&nosave=1&lat=${p0.lat}&lon=${p0.lon}`, 240000);
  await H.page.evaluate(src); await H.page.evaluate(fs.readFileSync(path.join(__dirname, 'ride.js'), 'utf8'));
  await H.page.evaluate(() => { const G = window.__tw, c = G.config; c.q.viewRadius = 180; if (G.plateau.q) { G.plateau.q.radius = 225; G.plateau.q.settleMs = 300; G.plateau.q.concurrency = 6; G.plateau.q.photoRadius = 0; G.plateau.q.maxSharp = 0; } if (!window.__full) G.renderer.render = () => {}; G.sky && (G.sky.update = () => {}); });
  let first = true, n = 0;
  for (const p of todo) {
    if (Date.now() > END) break;
    const t0 = Date.now(); let r;
    try {
      r = await H.page.evaluate(async (p) => {
        const G = window.__tw, W = G.world, PL = G.plateau, geo = await window.__gate_geo(), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), w = geo.lonLatToWorld(p.lon, p.lat), t0 = performance.now();
        const st = p.kind === 'st' ? G.rail.byId(p.id) : null;
        // straight to the place as a trip behind the dark screen does it (js/ui.js travel), without fades: the game keeps its own loop
        G.paused = true; G.noRender = W.hurry = true; W.buildBudgetMs = 30; G.focus = { x: w.x, z: w.z }; const ok = true, t1 = t0;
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
        const nw = W.nearestWalkable(w.x, w.z) || w; G.player.teleport(nw.x, nw.z, 0); G.camera.position.set(nw.x, W.floorY(nw.x, nw.z) + 2, nw.z); G.camera.updateMatrixWorld(true);
        for (const c of W.cells.values()) if (c.x1 > w.x - 170 && c.x0 < w.x + 170 && c.z1 > w.z - 170 && c.z0 < w.z + 170 && (c.plateauRev | 0) !== (c._propRev | 0)) { c._propRev = c.plateauRev | 0; G.props.regenerate(c); }
        if (st) { try { G.props.ensureStationSign(st); } catch (e) { /* no sign */ } }
        if (G.props.work) while (G.props._job || G.props.queue.length) { if (!G.props._job) G.props._start(G.props.queue.pop()); G.props._step(Infinity); }   // (since the cell worker the props of an arrival are placed in steps)
        G.props.standing(w.x, w.z, 215); G.props._seatSome(Infinity);
        const t2 = performance.now(), P = G.player.pos;
        const o = await window.__measure({ id: p.id, x: w.x, z: w.z, R: 150 });
        try { o.ride = window.__ride(w.x, w.z, 150); } catch (e) { o.ride = { err: String(e.stack).slice(0, 300) }; }
        o.t = [Math.round(t1 - t0), Math.round(t2 - t1), Math.round(performance.now() - t2)]; o.full = full; o.tm = window.__tm; o.ok = ok; o.pl = [PL._shown.length, PL.enabled, PL.stats.failed]; o.player = [Math.round(P.x), Math.round(P.z)]; o.heap = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : 0;
        return o;
      }, p);
      Object.assign(r, { name: p.name, lat: p.lat, lon: p.lon, kind: p.kind });
    } catch (e) { console.log(p.id, 'ERROR', e.message.slice(0, 300)); if (/closed|crash/i.test(e.message)) break; fs.appendFileSync(of + '.err', p.id + ' ' + e.message.slice(0, 200) + '\n'); continue; }
    fs.appendFileSync(of, JSON.stringify(r) + '\n'); n++;
    if (process.env.V) console.log(p.name, 'wall', ((Date.now() - t0) / 1000).toFixed(1), 's t', r.t.join('/'), 'full', r.full, 'ms', r.ms.join('/'), JSON.stringify(r.n), 'heap', r.heap, 'nobody', r.plates.filter((q) => !q.own && !q.oth).length, 'fl', r.nFloating, 'sunk', r.nSunk, 'block', r.nBlock, 'holes', r.holes.m2, 'gap', r.gap.m2, 'steps', r.steps.n, 'props', JSON.stringify(Object.fromEntries(Object.entries(r.props).map(([k, v]) => [k, v.n]))), 'tr', JSON.stringify(Object.fromEntries(Object.entries(r.traffic).map(([k, v]) => [k, v.n || v]))));
  }
  console.log('did', n, 'in', ((Date.now() - T0) / 1000).toFixed(0), 's, errors', H.log.errors.length, H.log.errors.slice(0, 3).join(' | ').slice(0, 400), 'net', JSON.stringify(H.netMB().totalWireMB), H.net.miss);
  await H.close(); process.exit(0);
})().catch((e) => { console.log('FATAL', e.message.slice(0, 600)); process.exit(1); });
