// Collision: run into buildings with the real keyboard. Checked after every simulation slice of the player:
//  - never inside the footprint polygon of a generated building that is shown
//  - never through a rendered wall (rays along the path walked against the building meshes on screen)
//  - how deep the player gets into the ground raster of a real model (the raster is as coarse as 0.6–1.2 m)
// usage: node t_col.js <name> "<query>" [count]
const fs = require('fs'), path = require('path');
const { start, checker, GATE } = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
const name = process.argv[2] || 'col', query = process.argv[3] || 'autostart=1&nosave=1&q=low', COUNT = +(process.argv[4] || 10);
(async () => {
  const H = await start({ viewport: { width: 640, height: 360 }, init: fs.readFileSync('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/page_helpers.js', 'utf8') });
  const C = checker('collision-' + name);
  const pg = H.page;
  try {
    await H.boot(query);
    const settled = await H.settle(240000, 5);
    C.note('settled after s', settled);
    const st = await H.stat();
    C.note('place', { ward: st.ward, town: st.town, cells: st.cells, bld: st.bld, hidden: st.hid, pl: st.pl && { on: st.pl.on, shown: st.pl.shown, tex: st.pl.nTex, shape: st.pl.nShape } });
    // ---- pick targets: buildings near the player, generated ones and ones replaced by real models, with a free start point
    const targets = await pg.evaluate((COUNT) => {
      const G = window.__tw, w = G.world, p = G.player.pos, pl = G.plateau, out = [], seenKey = new Set();
      const cand = [];
      for (const c of w.cells.values()) for (const b of c.buildings) {
        if (b.minH >= 2.4 || b.area < 30) continue;
        const d = Math.hypot(b.cx - p.x, b.cz - p.z);
        if (d > 190) continue;
        cand.push({ b, d, real: !!b.pass });
      }
      cand.sort((a, b) => a.d - b.d);
      const pick = (real, want) => {
        let n = 0;
        for (const c of cand) {
          if (n >= want) break;
          if (c.real !== real || (!real && c.b.hidden)) continue;
          const b = c.b, key = Math.round(b.cx) + ',' + Math.round(b.cz);
          if (seenKey.has(key)) continue;
          const ax = b.cx, az = b.cz;
          const solidHere = (x, z) => (real ? pl.footAt(x, z) && !pl.openAt(x, z) && window.__gate.depthReal(x, z) >= 1.5 : window.__gate.inGen(x, z) > 0.3);
          if (!solidHere(ax, az)) continue;
          // start: free ground outside, with a straight free run of 6 m towards the aim
          let s = null;
          for (let k = 0; k < 16 && !s; k++) {
            const a = k * Math.PI / 8 + (n % 3) * 0.13, ux = Math.cos(a), uz = Math.sin(a);
            let t = 1; for (; t < b.rad + 16; t += 0.5) if (!w.isBlocked(ax + ux * t, az + uz * t, 0.5, true)) break;
            if (t >= b.rad + 16) continue;
            const edge = t;
            let ok = true;
            for (let e = edge; e <= edge + 6 && ok; e += 0.5) ok = !w.isBlocked(ax + ux * e, az + uz * e, 0.5, true) && !!w.cellAt(ax + ux * e, az + uz * e);
            if (!ok) continue;
            s = { x: ax + ux * (edge + 6), z: az + uz * (edge + 6), edge };
          }
          if (!s) continue;
          seenKey.add(key); n++;
          out.push({ real, ax, az, sx: s.x, sz: s.z, run: s.edge + 6, h: +b.h.toFixed(1), area: Math.round(b.area), d: Math.round(c.d) });
        }
        return n;
      };
      const nr = pick(true, Math.ceil(COUNT / 2));
      pick(false, COUNT - nr);
      if (out.length < COUNT) pick(true, COUNT);
      return out.slice(0, COUNT);
    }, COUNT);
    C.ok(targets.length >= Math.min(COUNT, 6), 'found buildings to run into', { n: targets.length, real: targets.filter((t) => t.real).length, generated: targets.filter((t) => !t.real).length });
    await pg.evaluate(() => {
      const G = window.__tw, g = window.__gate;
      g.rec = { on: false, n: 0, maxGen: 0, maxReal: 0, bad: [], minAim: Infinity, aim: null, path: [] };
      // checked after every simulation slice of the player (the game moves the player in slices of at most 0.1 s)
      const pl = G.player, orig = pl.update.bind(pl);
      pl.update = (dt) => {
        orig(dt);
        const r = g.rec;
        if (!r.on) return;
        const p = pl.pos, a = g.inGen(p.x, p.z), b = g.depthReal(p.x, p.z);
        r.n++;
        r.path.push([p.x, p.z]);
        if (a > r.maxGen) r.maxGen = a;
        if (b > r.maxReal) r.maxReal = b;
        if (a > 0.05 && r.bad.length < 5) r.bad.push([+p.x.toFixed(2), +p.z.toFixed(2), +a.toFixed(2), b]);
        if (r.aim) { const d = Math.hypot(p.x - r.aim[0], p.z - r.aim[1]); if (d < r.minAim) r.minAim = d; }
      };
      // rendered walls crossed by the path (front faces of the real models and of the generated buildings on screen)
      g.walls = async (pathPts, step) => {
        const THREE = await import('./lib/three.module.min.js');
        const rc = new THREE.Raycaster(), objs = [];
        const grp = G.scene.getObjectByName('plateau'); if (grp) objs.push(grp);
        G.scene.traverse((o) => { if (o.isMesh && o.name === 'buildings') objs.push(o); });
        const y0 = pl.object3D ? pl.object3D.position.y : 0, out = [];
        const cast = (a, b) => {
          const dx = b[0] - a[0], dz = b[1] - a[1], len = Math.hypot(dx, dz);
          if (len < 0.02) return null;
          let best = null;
          for (const h of [0.5, 1.1, 1.6]) {
            rc.set(new THREE.Vector3(a[0], y0 + h, a[1]), new THREE.Vector3(dx / len, 0, dz / len)); rc.near = 0; rc.far = len;
            const hits = rc.intersectObjects(objs, true);
            if (hits.length && (!best || hits[0].distance < best.d)) best = { at: [+hits[0].point.x.toFixed(2), +hits[0].point.z.toFixed(2)], h, d: +hits[0].distance.toFixed(2), obj: hits[0].object.name || 'real model' };
          }
          return best;
        };
        for (let i = 0; i + 1 < pathPts.length; i += step) { const hit = cast(pathPts[i], pathPts[Math.min(pathPts.length - 1, i + step)]); if (hit) out.push(hit); }
        return { crossings: out, cast: (a, b) => cast(a, b) };
      };
    });
    await pg.mouse.move(320, 250);
    let worstGen = 0, worstReal = 0, i = 0, crossed = 0;
    for (const t of targets) {
      i++;
      const hdg = Math.atan2(t.ax - t.sx, -(t.az - t.sz));
      await pg.evaluate(([t, hdg]) => { const G = window.__tw, g = window.__gate; G.player.teleport(t.sx, t.sz, hdg); G.followCam.yaw = hdg; G.followCam.snap(); Object.assign(g.rec, { on: false, n: 0, maxGen: 0, maxReal: 0, bad: [], minAim: Infinity, aim: [t.ax, t.az], path: [[t.sx, t.sz]] }); }, [t, hdg]);
      await pg.waitForTimeout(350);
      const ready = await pg.evaluate(() => { const G = window.__tw, p = G.player.pos; return G.world.isReadyAt(p.x, p.z); });
      await pg.evaluate(() => { window.__gate.rec.on = true; });
      const runMs = Math.min(9000, Math.round((t.run + 5) / 4.2 * 1000) + 1800);
      // straight in, running; then lean left and right along the wall; then walk in
      await pg.keyboard.down('ShiftLeft'); await pg.keyboard.down('KeyW');
      await pg.waitForTimeout(runMs);
      const stop1 = await pg.evaluate(() => { const p = window.__tw.player.pos; return [p.x, p.z, window.__gate.rec.path.length]; });
      await pg.keyboard.down('KeyA'); await pg.waitForTimeout(900); await pg.keyboard.up('KeyA');
      await pg.keyboard.down('KeyD'); await pg.waitForTimeout(900); await pg.keyboard.up('KeyD');
      await pg.keyboard.up('ShiftLeft'); await pg.waitForTimeout(700);
      await pg.keyboard.up('KeyW');
      await pg.waitForTimeout(250);
      const r = await pg.evaluate(async ([t, stop1]) => {
        const G = window.__tw, g = window.__gate, r = g.rec; r.on = false; const p = G.player.pos;
        const W = await g.walls(r.path, 2), W1 = await g.walls(r.path, 1); let lost = 0; for (let q = 0; q + 1 < r.path.length; q++) lost = Math.max(lost, Math.hypot(r.path[q+1][0]-r.path[q][0], r.path[q+1][1]-r.path[q][1]));
        // the rendered wall straight ahead of the start, and how far the player got on the straight run
        const wall = W.cast([t.sx, t.sz], [t.ax, t.az]);
        // (the player slides along a wall that is met at an angle: only the part of the run along the line counts)
        const L = Math.hypot(t.ax - t.sx, t.az - t.sz), ran = ((stop1[0] - t.sx) * (t.ax - t.sx) + (stop1[1] - t.sz) * (t.az - t.sz)) / L, side = Math.abs((stop1[0] - t.sx) * (t.az - t.sz) - (stop1[1] - t.sz) * (t.ax - t.sx)) / L;
        const cam = G.camera.position;
        return { slices: r.n, maxGen: +r.maxGen.toFixed(2), maxReal: r.maxReal, bad: r.bad, minAim: +r.minAim.toFixed(1), crossings: W.crossings.slice(0, 4), nCross: W.crossings.length, one: W1.crossings.length, hop: +lost.toFixed(2), wallAt: wall ? wall.d : null, ran: +ran.toFixed(2), side: +side.toFixed(2),
          camIn: g.inGen(cam.x, cam.z) > 0.4, camBoom: +G.followCam._cur.toFixed(2), solidNow: !!(G.plateau && G.plateau.solidAt(p.x, p.z)) };
      }, [t, stop1]);
      const startAim = Math.hypot(t.sx - t.ax, t.sz - t.az);
      const reached = r.minAim < startAim - 3.5;      // it did get to the building
      worstGen = Math.max(worstGen, r.maxGen); worstReal = Math.max(worstReal, r.maxReal); crossed += r.nCross;
      const gap = r.wallAt != null ? +(r.wallAt - r.ran).toFixed(2) : null;      // room left between the player's centre and the rendered wall ahead
      C.ok(ready && reached && r.maxGen <= 0.05 && r.nCross === 0 && !r.solidNow && !r.camIn,
        `#${i} ${t.real ? 'real model' : 'generated'} h=${t.h} m area=${t.area} m²: ran ${r.ran} m, stopped ${gap != null ? gap + ' m before the rendered wall' : '(no wall on the straight line at body height)'}; never inside, no wall crossed`,
        { slices: r.slices, slidSideways: r.side, insideGeneratedFootprint: r.maxGen, depthInRealRaster: r.maxReal, wallsCrossed: r.nCross, sliceBySlice: r.one, longestSlice: r.hop, crossings: r.nCross ? r.crossings : undefined, cameraInside: r.camIn, camBoom: r.camBoom, bad: r.bad.length ? r.bad : undefined, ready });
      if (gap != null && r.side < 0.6 && (gap < 0.2 || gap > 2.5)) C.note(`#${i} distance between the stop and the rendered wall is unusual`, { gap, wallAt: r.wallAt, ran: r.ran });
    }
    C.note('deepest position inside a generated footprint (m)', worstGen);
    C.note('deepest position inside the ground raster of a real model (m; the raster cell is 0.6 m or more)', worstReal);
    C.note('rendered walls crossed in total', crossed);
    await H.shot(path.join(GATE, 'shots', 'col_' + name + '.png'));
  } catch (e) { C.ok(false, 'exception: ' + e.message.slice(0, 300)); }
  C.ok(H.log.errors.length === 0, 'no console / page errors', H.log.errors.slice(0, 5));
  const r = C.done();
  fs.writeFileSync(path.join(GATE, 'out', 'col_' + name + '.json'), JSON.stringify(r, null, 1));
  await H.close();
  process.exit(r.fail ? 1 : 0);
})();
