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
  await H.page.evaluate(src);
  await H.page.evaluate(() => { const G = window.__tw, c = G.config; c.q.viewRadius = 180; if (G.plateau.q) { G.plateau.q.radius = 225; G.plateau.q.settleMs = 300; } if (!window.__full) G.renderer.render = () => {}; G.sky && (G.sky.update = () => {}); });
  let first = true, n = 0;
  for (const p of todo) {
    if (Date.now() > END) break;
    const t0 = Date.now(); let r;
    try {
      r = await H.page.evaluate(async (p) => {
        const G = window.__tw, W = G.world, PL = G.plateau, geo = await window.__gate_geo(), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), w = geo.lonLatToWorld(p.lon, p.lat), t0 = performance.now();
        const st = p.kind === 'st' ? G.rail.byId(p.id) : null;
        const ok = await Promise.race([st ? G.ui.travelToStation(st) : G.ui.travelToPoint({ x: w.x, z: w.z }), sleep(60000).then(() => 'timeout')]);
        const t1 = performance.now(); let still = 0, last = '', full = false;
        while (performance.now() - t1 < 45000) {
          await sleep(200);
          let miss = 0; for (let a = -150; a <= 150; a += 30) for (let b = -150; b <= 150; b += 30) if (!W._cellAt(w.x + a, w.z + b)) miss++;
          let pl = 0; for (const t of PL.tiles.values()) if (t.state !== 3 || t.fading) pl++;
          const busy = miss || W.status.loading || W._builder || G.props.queue.length || G.props._job || G.props._seats.length || (PL._queue && PL._queue.length) || PL.status.loading || (PL._wallDirty && PL._wallDirty.size) || [...W.cells.values()].some((c) => c.terrainQuality < 3 && c.x1 > w.x - 150 && c.x0 < w.x + 150 && c.z1 > w.z - 150 && c.z0 < w.z + 150 && performance.now() - t1 < 12000);
          const key = [W.cells.size, W.terrainStats.rebuilds, PL.stats.loaded, PL.stats.rebuilt, pl].join('/');
          if (!busy && key === last) { if (++still >= 5) { full = true; break; } } else still = 0; last = key;
        }
        const t2 = performance.now(), P = G.player.pos;
        const o = await window.__measure({ id: p.id, x: w.x, z: w.z, R: 150 });
        o.t = [Math.round(t1 - t0), Math.round(t2 - t1), Math.round(performance.now() - t2)]; o.full = full; o.ok = ok; o.pl = [PL._shown.length, PL.enabled, PL.stats.failed]; o.player = [Math.round(P.x), Math.round(P.z)]; o.heap = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : 0;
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
