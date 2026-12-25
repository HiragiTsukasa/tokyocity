// Collision on slopes: run into real buildings that stand on sloping ground, from the uphill side and from the
// downhill side, with the real keyboard. Checked after every simulation slice of the player:
//  - never through a rendered wall (rays along the path walked, at body heights above the player's own feet)
//  - never well inside the footprint of the model
//  - never stopped by something that is not drawn: the stop must be right in front of a rendered wall
// usage: node t_slope.js <name> <place|lat,lon> [count] [--q mid] [--minrise 1.0]
const fs = require('fs'), path = require('path');
const { start, checker, GATE } = require('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/g.js');
const P = require('/tmp/claude-0/s/543019230490/scratchpad/tg/tools/places.js');
const a = process.argv.slice(2), name = a[0], place = a[1], COUNT = +(a[2] && !a[2].startsWith('--') ? a[2] : 10);
const opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
(async () => {
  const [lat, lon] = P[place] || place.split(',').map(Number);
  const H = await start({ viewport: { width: 640, height: 360 }, init: fs.readFileSync('/tmp/claude-0/s/543019230490/scratchpad/gate/tools/page_helpers.js', 'utf8') });
  const C = checker('slope-collision-' + name);
  const pg = H.page;
  try {
    await H.boot(`autostart=1&nosave=1&q=${opt('q', 'mid')}&lat=${lat}&lon=${lon}&lite=0`);
    const settled = await H.settle(240000, 5);
    C.note('settled after s', settled);
    const targets = await pg.evaluate(([COUNT, MINRISE, FREE, RAD]) => {
      const G = window.__tw, w = G.world, p = G.player.pos, pl = G.plateau, cand = [];
      for (const t of pl._shown) {
        const B = t.bld, nb = B.length / 12;
        for (let i = 0; i < nb; i++) {
          const o = i * 12, cnt = B[o + 9];
          if (!cnt || B[o + 4] < 4 || (t.cv && t.cv[i] >= 2)) continue;
          const cx = B[o + 5], cz = B[o + 6], d = Math.hypot(cx - p.x, cz - p.z);
          if (d > RAD) continue;
          const wd = B[o + 2] - B[o], dp = B[o + 3] - B[o + 1];
          if (wd * dp < 60 || wd * dp > 4000) continue;
          let lo = Infinity, hi = -Infinity;
          for (let k = B[o + 8]; k < B[o + 8] + cnt; k++) { if (t.runLo[k] < lo) lo = t.runLo[k]; if (t.runHi[k] > hi) hi = t.runHi[k]; }
          if (!(hi - lo >= MINRISE)) continue;
          // uphill direction: gradient of the ground over the box
          const r = Math.max(wd, dp) / 2 + 3, gx = w.terrainY(cx + r, cz) - w.terrainY(cx - r, cz), gz = w.terrainY(cx, cz + r) - w.terrainY(cx, cz - r), gl = Math.hypot(gx, gz);
          if (gl < 0.4) continue;
          cand.push({ t, i, cx, cz, d, ux: gx / gl, uz: gz / gl, rise: hi - lo, rad: Math.hypot(wd, dp) / 2, top: B[o + 4], seat: t.seat[i], lo, hi, how: t.how[i] });
        }
      }
      cand.sort((a, b) => a.d - b.d);
      const out = [];
      const solid = (x, z) => pl.footAt(x, z) && !pl.openAt(x, z);
      const approach = (c, sx, sz) => {   // a start point on the side (sx, sz) of the centre with a free run of 6 m to the wall, or null
        for (const turn of [0, 0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.3, -1.3]) {
          const ca = Math.cos(turn), sa = Math.sin(turn), ux = sx * ca - sz * sa, uz = sx * sa + sz * ca;
          if (!solid(c.cx, c.cz)) return null;
          let e = 0.5; for (; e < c.rad + 12; e += 0.25) if (!w.isBlocked(c.cx + ux * e, c.cz + uz * e, 0.5, true)) break;
          if (e >= c.rad + 12) continue;
          let ok = true;
          for (let q = e; q <= e + FREE && ok; q += 0.5) ok = !w.isBlocked(c.cx + ux * q, c.cz + uz * q, 0.5, true) && !!w.cellAt(c.cx + ux * q, c.cz + uz * q);
          if (!ok) continue;
          // (the wall hit must belong to this model: just inside the edge its footprint)
          if (!solid(c.cx + ux * (e - 1.2), c.cz + uz * (e - 1.2))) continue;
          const gs = w.terrainY(c.cx + ux * (e + FREE), c.cz + uz * (e + FREE)), gw = w.terrainY(c.cx + ux * e, c.cz + uz * e);
          return { sx: c.cx + ux * (e + FREE), sz: c.cz + uz * (e + FREE), edge: e, turn, gs, gw, free: FREE };
        }
        return null;
      };
      for (const c of cand) {
        if (out.length >= COUNT) break;
        if (out.some((q) => Math.hypot(q.cx - c.cx, q.cz - c.cz) < 12)) continue;
        const up = approach(c, c.ux, c.uz), dn = approach(c, -c.ux, -c.uz);
        if (!up || !dn) continue;
        if (!(up.gs > dn.gs + 0.5)) continue;   // the two sides really differ in height
        out.push({ cx: c.cx, cz: c.cz, rise: +c.rise.toFixed(2), top: +c.top.toFixed(1), seat: +c.seat.toFixed(2), lo: +c.lo.toFixed(2), hi: +c.hi.toFixed(2), how: c.how, up, dn });
      }
      return { out, cand: cand.length };
    }, [COUNT, +opt('minrise', 1.0), +opt('free', 6), +opt('r', 200)]);
    fs.writeFileSync('/tmp/claude-0/s/543019230490/scratchpad/tb/out/slope_targets_' + name + '.json', JSON.stringify({ lat, lon, q: opt('q', 'mid'), targets: targets.out }));
    C.ok(targets.out.length >= Math.min(COUNT, +opt('min', 5)), 'found real buildings on slopes with a free run on both sides', { n: targets.out.length, candidates: targets.cand });
    await pg.evaluate(() => {
      const G = window.__tw, g = window.__gate;
      g.rec = { on: false, n: 0, maxReal: 0, path: [], aim: null, minAim: Infinity };
      const pl = G.player, orig = pl.update.bind(pl);
      pl.update = (dt) => {
        orig(dt);
        const r = g.rec;
        if (!r.on) return;
        const p = pl.pos, b = g.depthReal(p.x, p.z), y = pl.object3D ? pl.object3D.position.y : G.world.groundY(p.x, p.z);
        r.n++; r.path.push([p.x, y, p.z]);
        if (b > r.maxReal) r.maxReal = b;
        if (r.aim) { const d = Math.hypot(p.x - r.aim[0], p.z - r.aim[1]); if (d < r.minAim) r.minAim = d; }
      };
      g.walls = async (pathPts, step) => {
        const THREE = await import('./lib/three.module.min.js');
        const rc = new THREE.Raycaster(), objs = [];
        const grp = G.scene.getObjectByName('plateau'); if (grp) objs.push(grp);
        G.scene.traverse((o) => { if (o.isMesh && o.name === 'buildings') objs.push(o); });
        const cast = (a, b) => {   // a, b: [x, y (feet), z]
          const dx = b[0] - a[0], dz = b[2] - a[2], len = Math.hypot(dx, dz);
          if (len < 0.02) return null;
          let best = null;
          for (const h of [0.5, 1.1, 1.6]) {
            rc.set(new THREE.Vector3(a[0], a[1] + h, a[2]), new THREE.Vector3(dx / len, 0, dz / len)); rc.near = 0; rc.far = len;
            const hits = rc.intersectObjects(objs, true);
            if (hits.length && (!best || hits[0].distance < best.d)) {
              best = { at: [+hits[0].point.x.toFixed(2), +hits[0].point.z.toFixed(2)], h, d: +hits[0].distance.toFixed(2), y: +hits[0].point.y.toFixed(2) };
              // what was hit: a real model (tile, building, its height, kind, how deep its floor lies), a foundation wall, or a generated building
              const o = hits[0].object, f = hits[0].face;
              for (const t of G.plateau._shown) { const k = t.meshes.indexOf(o); if (k < 0) continue; const b = f ? t.bids[k][f.a] : -1; best.what = b === 65535 ? 'foundation wall' : 'real model'; if (b >= 0 && b < 65535) { best.top = +t.bld[b * 12 + 4].toFixed(1); best.cv = t.cv ? t.cv[b] : -1; best.dip = +(t.dip ? t.dip[b] : 0).toFixed(2); best.seat = +t.seat[b].toFixed(2); best.lines = t.bld[b * 12 + 9]; } }
              if (!best.what) best.what = o.name || 'other';
            }
          }
          return best;
        };
        const out = [];
        for (let i = 0; i + 1 < pathPts.length; i += step) { const hit = cast(pathPts[i], pathPts[Math.min(pathPts.length - 1, i + step)]); if (hit) out.push(hit); }
        return { crossings: out, cast };
      };
    });
    await pg.mouse.move(320, 250);
    let i = 0, worst = 0, slid = 0, counted = 0;
    for (const t of targets.out) {
      i++;
      for (const side of ['up', 'dn']) {
        const s = t[side], hdg = Math.atan2(t.cx - s.sx, -(t.cz - s.sz));
        await pg.evaluate(([t, s, hdg]) => { const G = window.__tw, g = window.__gate; G.player.teleport(s.sx, s.sz, hdg); G.followCam.yaw = hdg; G.followCam.snap(); Object.assign(g.rec, { on: false, n: 0, maxReal: 0, path: [], aim: [t.cx, t.cz], minAim: Infinity }); }, [t, s, hdg]);
        await pg.waitForTimeout(350);
        await pg.evaluate(() => { window.__gate.rec.on = true; });
        const runMs = Math.min(9000, Math.round((s.edge + 11) / 4.2 * 1000) + 1500);
        await pg.keyboard.down('ShiftLeft'); await pg.keyboard.down('KeyW');
        await pg.waitForTimeout(runMs);
        const stop1 = await pg.evaluate(() => { const G = window.__tw, p = G.player.pos; return [p.x, G.player.object3D ? G.player.object3D.position.y : G.world.groundY(p.x, p.z), p.z]; });
        await pg.keyboard.down('KeyA'); await pg.waitForTimeout(700); await pg.keyboard.up('KeyA');
        await pg.keyboard.down('KeyD'); await pg.waitForTimeout(700); await pg.keyboard.up('KeyD');
        await pg.keyboard.up('ShiftLeft'); await pg.waitForTimeout(400);
        await pg.keyboard.up('KeyW');
        await pg.waitForTimeout(250);
        const r = await pg.evaluate(async ([t, s, stop1]) => {
          const G = window.__tw, g = window.__gate, r = g.rec; r.on = false; const p = G.player.pos, w = G.world;
          const W = await g.walls(r.path, 2);
          // the rendered wall ahead of where the straight run ended (towards the middle of the building, at the feet's height there)
          // (a fan of rays around the direction to the middle: a wall met at an angle is nearer than it is straight ahead)
          const L = Math.hypot(t.cx - stop1[0], t.cz - stop1[2]), fx = (t.cx - stop1[0]) / L, fz = (t.cz - stop1[2]) / L;
          let ahead = null;
          for (let k = -5; k <= 5; k++) { const an = k * 0.2618, ca = Math.cos(an), sa = Math.sin(an), dx = fx * ca - fz * sa, dz = fx * sa + fz * ca, hit = W.cast(stop1, [stop1[0] + dx * 4, stop1[1], stop1[2] + dz * 4]); if (hit && (!ahead || hit.d < ahead.d)) ahead = hit; }
          const run = Math.hypot(stop1[0] - s.sx, stop1[2] - s.sz);
          return { slices: r.n, maxReal: r.maxReal, nCross: W.crossings.length, crossings: W.crossings.slice(0, 3), wallAhead: ahead ? ahead.d : null, wallH: ahead ? ahead.h : null, run: +run.toFixed(2),
            feet: +stop1[1].toFixed(2), ground: +w.groundY(stop1[0], stop1[2]).toFixed(2), base: +(G.plateau.baseAt(t.cx, t.cz)).toFixed(2), solidNow: !!G.plateau.solidAt(p.x, p.z), minAim: +r.minAim.toFixed(1) };
        }, [t, s, stop1]);
        const clean = r.nCross === 0 && !r.solidNow && r.maxReal <= 0.75;
        // met the wall at an angle, slid along it and ran on past the corner: nothing to say about where it was stopped
        const past = clean && r.run > s.free + 4 && (r.wallAhead == null || r.wallAhead > 1.3);
        if (past) { slid++; C.note(`#${i} ${side} slid along the wall and past the corner (ran ${r.run} m, walls crossed 0): not counted`, { turn: s.turn }); continue; }
        const ok = clean && r.run >= s.free - 1.5 && r.wallAhead != null && r.wallAhead <= 1.3;
        worst = Math.max(worst, r.maxReal); counted++;
        C.ok(ok, `#${i} ${side === 'up' ? 'from uphill ' : 'from downhill'} (ground at start ${s.gs.toFixed(2)}, at the wall ${s.gw.toFixed(2)}, floor ${r.base}; rise along the outline ${t.rise} m, model ${t.top} m): ran ${r.run} m, stopped ${r.wallAhead != null ? r.wallAhead + ' m before the rendered wall' : 'with NO rendered wall within 6 m ahead'}; walls crossed ${r.nCross}, deepest in footprint raster ${r.maxReal}`,
          { lonlat: null, feet: r.feet, ground: r.ground, turn: s.turn, slices: r.slices, crossings: r.nCross ? r.crossings : undefined, solidNow: r.solidNow });
      }
    }
    C.note('deepest position inside the ground raster of a real model (m; raster cell 0.6 m or more)', worst);
    C.note('rammings counted / slid past', [counted, slid]);
    await H.shot('/tmp/claude-0/s/543019230490/scratchpad/tb/shots/slope_' + name + '.png');
  } catch (e) { C.ok(false, 'exception: ' + e.message.slice(0, 300)); }
  C.ok(H.log.errors.length === 0, 'no console / page errors', H.log.errors.slice(0, 5));
  const r = C.done();
  await H.close();
  process.exit(r.fail ? 1 : 0);
})();
