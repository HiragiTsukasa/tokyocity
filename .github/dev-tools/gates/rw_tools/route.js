// route.js <out> <routes.json> [--mobile] [--q mid] [--plateau 1] [--speed 3] [--only a,b] [--pics 6]
// Walks routes along the map's ways with REAL input events (keyboard, or CDP touch on the virtual stick); the harness only turns the
// camera (= the direction of "forward"), as a player does with the other thumb. Every frame is checked against the DRAWN triangles.
// The clock of the page can run faster (--speed): the frame time handed to the game is multiplied, so 60 fps at speed 3 = steps of 50 ms.
const fs = require('fs'), path = require('path');
const S = '/tmp/claude-0/s/543019230490/scratchpad', { start } = require(S + '/gate/tools/g.js');
const a = process.argv.slice(2), out = a[0], routes = JSON.parse(fs.readFileSync(a[1], 'utf8'));
const opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; }, flag = (k) => a.includes('--' + k);
const mobile = flag('mobile'), SPEED = +opt('speed', 3), PICS = +opt('pics', 5), only = opt('only', '') ? opt('only', '').split(',') : null;
const INIT = `(() => { const raf = window.requestAnimationFrame.bind(window); window.__ts = 1; let v = null, last = null;
  window.requestAnimationFrame = (fn) => raf((t) => { if (last === null) { last = t; v = t; } if (t !== last) { v += (t - last) * window.__ts; last = t; } window.__vt = v; fn(v); }); })();` + fs.readFileSync(S + '/gate/tools/page_helpers.js', 'utf8') + fs.readFileSync(__dirname + '/page.js', 'utf8');
const HOOK = () => {
  const G = window.__tw, R = G.renderer, W = G.world, P = G.player, C = G.followCam, rw = window.__rw;
  const real = R.render.bind(R); window.__live = false; window.__frames = 0;
  R.render = (s, c) => { if (window.__live) real(s, c); else { s.updateMatrixWorld(); c.updateMatrixWorld(); } window.__frames++; if (window.__onFrame) window.__onFrame(); };
  const upd = G.input.update.bind(G.input); G.input.update = (dt) => { upd(dt); if (window.__steer) window.__steer(dt); };
  rw.begin = (pts, o) => {
    // offset polyline: side c = centre line, l / r = on the pavement (or 0.8 m inside the edge) of the street
    const Q = []; const n = pts.length;
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[Math.min(n - 1, i + 1)], b = pts[Math.max(0, i - 1)]; let dx = q.x - b.x, dz = q.z - b.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const r = p.r || {}, street = r.cls !== 'path' && r.cls !== 'service'; let off = 0;
      if (o.side !== 'c' && street) off = r.sidewalk > 0 ? r.width / 2 + r.sidewalk * 0.5 : Math.max(0, r.width / 2 - 0.8);
      if (o.side === 'l') off = -off;
      Q.push([p.x - dz * off, p.z + dx * off, r.name || r.cls || '', !!r.bridge]);
    }
    const cum = [0]; for (let i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1]));
    const at = (s) => { let i = 0; while (i < n - 2 && cum[i + 1] < s) i++; const l = cum[i + 1] - cum[i] || 1, t = Math.max(0, Math.min(1, (s - cum[i]) / l)); return [Q[i][0] + (Q[i + 1][0] - Q[i][0]) * t, Q[i][1] + (Q[i + 1][1] - Q[i][1]) * t, i]; };
    const st = window.__st = { Q, cum, len: cum[n - 1], s: 0, rec: [], ev: [], done: false, skip: 0, t: 0, side: 0, sideT: 0, look: o.look || 4, hardAt: null, fr: 0, last: null, jam: null, wallLast: null, pitch: o.pitch, dist: o.dist, checks: { surf: 0, cam: 0, los: 0, wall: 0 } };
    const p0 = at(0), p1 = at(3); P.teleport(p0[0], p0[1], Math.atan2(p1[0] - p0[0], -(p1[1] - p0[1])));
    if (o.pitch !== undefined) C.pitch = o.pitch; if (o.dist) C.dist = o.dist; C.snap();
    const ev = (k, d, keep = 60) => { if (st.ev.filter((e) => e.k === k).length < keep) st.ev.push(Object.assign({ k, t: +st.t.toFixed(2), s: +st.s.toFixed(1), x: +P.pos.x.toFixed(2), z: +P.pos.z.toFixed(2), y: +P.groundY.toFixed(2), yaw: +C.yaw.toFixed(3), pitch: +C.pitch.toFixed(2), dist: +C.dist.toFixed(1), way: (Q[at(st.s)[2]] || [])[2] }, d)); };
    st.evt = ev;
    window.__steer = (dt) => {
      if (st.done) return;
      const x = P.pos.x, z = P.pos.z;
      // progress: the nearest place of the line from here to 9 m on
      let bs = st.s, bd = Infinity; for (let s = st.s; s <= Math.min(st.len, st.s + 9); s += 0.25) { const q = at(s), d = Math.hypot(q[0] - x, q[1] - z); if (d < bd - 1e-6) { bd = d; bs = s; } }
      if (bd < 6) st.s = Math.max(st.s, bs);
      if (st.len - st.s < 1.5) { st.done = true; return; }
      let q = at(Math.min(st.len, st.s + st.look)); let hx = q[0] - x, hz = q[1] - z; const hl = Math.hypot(hx, hz) || 1;
      if (st.sideT > 0) { st.sideT -= dt; const k = st.side; const ax = hx, az = hz; hx = ax - az * k; hz = az + ax * k; }
      const want = Math.atan2(hx, -hz); let d = want - C.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); const lim = 4 * dt; C.yaw = Math.atan2(Math.sin(C.yaw + Math.max(-lim, Math.min(lim, d))), Math.cos(C.yaw + Math.max(-lim, Math.min(lim, d))));
      C._idle = 0;
      if (o.wobble) { C.pitch = 0.25 + 0.55 * Math.sin(st.t * 0.5); C.dist = 5.4 + 3.5 * Math.sin(st.t * 0.23); }
    };
    window.__onFrame = () => {
      if (st.done) return;
      const x = P.pos.x, z = P.pos.z, y = P.groundY, cam = G.camera.position, dt = Math.min(0.25, Math.max(0, (window.__vt - (st.vt || window.__vt)) / 1000)); st.vt = window.__vt; st.t += dt; st.fr++;
      const L = st.last, mv = L ? Math.hypot(x - L.x, z - L.z) : 0;
      st.rec.push([+st.t.toFixed(3), x, z, y, P.terrainY, cam.x, cam.y, cam.z, C.yaw, C._cur, P.speed, G.ui.holding ? 1 : 0, dt, C._lift || 0]);
      if (L) {
        const dy = P.terrainY - L.ty; if (Math.abs(dy) > 0.3 && Math.abs(dy) > mv * 1.1) ev('jump', { dy: +dy.toFixed(2), mv: +mv.toFixed(2) });
        if (mv > 4.3 * dt * 1.5 + 0.45) ev('leap', { mv: +mv.toFixed(2), dt: +dt.toFixed(3) });
      }
      st.last = { x, z, y, ty: P.terrainY };
      // ---- stuck?
      if (!st.jam || G.ui.holding || Math.hypot(x - st.jam.x, z - st.jam.z) > 0.6) st.jam = { x, z, t: st.t, n: st.jam && Math.hypot(x - st.jam.x, z - st.jam.z) <= 1.5 ? st.jam.n : 0 };
      else if (st.t - st.jam.t > 1.6) {
        const j = st.jam; j.n++; if (j.n === 1) ev('stuck', { ty: +P.terrainY.toFixed(2) });
        if (j.n <= 6) { st.side = (j.n & 1 ? 1 : -1) * (0.9 + 0.5 * Math.floor(j.n / 2)); st.sideT = 1.2 + 0.4 * j.n; j.t = st.t; }
        else { ev('hard', { ty: +P.terrainY.toFixed(2) }); const q = at(Math.min(st.len, st.s + 7)), q2 = at(Math.min(st.len, st.s + 9)); st.skip++; st.s = Math.min(st.len, st.s + 7); P.teleport(q[0], q[1], Math.atan2(q2[0] - q[0], -(q2[1] - q[1])), W.terrainY(q[0], q[1])); st.jam = null; st.last = null; st.wallLast = null; if (st.skip > 12) { st.done = true; } }
      }
      // ---- feet against what is drawn
      if (st.fr % 2 === 0) {
        st.checks.surf++;
        const d = rw.top(x, z, y - 3, y + 0.6), g = d === d ? y - d : 9; st.off = Math.abs(g) > 0.07 ? (st.off || 0) + 2 * dt : 0;
        if (g === 9) ev('nofloor', {}); else if (Math.abs(g) > 0.25) ev('off', { gap: +g.toFixed(2) }); else if (st.off > 0.5) { ev('off', { gap: +g.toFixed(2) }); st.off = 0; }
        const B = rw.layers(x, z, y + 0.35, y + 1.65); if (B.length) ev('body', { at: +(B[0].y - y).toFixed(2), of: B[0].name, up: B[0].up });
        if (W._wetAt(x, z) && !(W._nDecks && W._decksAt(x, z, y, 0).top > y - 0.7)) ev('water', {});
      }
      // ---- walls crossed since the last look
      if (st.fr % 5 === 0) {
        if (st.wallLast && mv < 1.5) { st.checks.wall++; const q = st.wallLast, dd = Math.hypot(x - q[0], z - q[2]); if (dd > 0.05 && dd < 3) for (const h of [0.6, 1.2]) { const w = rw.seg([q[0], q[1] + h, q[2]], [x, y + h, z], { names: ['elevated', 'buildings', 'plateau'] }); if (w) { ev('wall', { h, hit: w.name, at: [w.x, w.y, w.z] }); break; } } }
        st.wallLast = [x, y, z];
      }
      // ---- the camera
      if (st.fr % 3 === 0) {
        st.checks.cam++;
        const up = rw.layers(cam.x, cam.z, cam.y - 0.05, cam.y + 80), low = up[up.length - 1];
        if (low && low.up > 0) ev('camlow', { c: [+cam.x.toFixed(2), +cam.y.toFixed(2), +cam.z.toFixed(2)], under: low.name, by: +(low.y - cam.y).toFixed(2) });
        const wl = rw.layers(cam.x, cam.z, cam.y - 0.1, cam.y + 40, ['water']); if (wl.length && W._wetAt(cam.x, cam.z)) ev('camwet', { c: [+cam.x.toFixed(2), +cam.y.toFixed(2), +cam.z.toFixed(2)], by: +(wl[0].y - cam.y).toFixed(2) });
      }
      if (st.fr % 9 === 0) {
        st.checks.los++;
        if (C._cur > 1.3) { const c = [cam.x, cam.y, cam.z], h1 = rw.seg(c, [x, y + 1.55, z], { back: 0.25 }), h2 = h1 && rw.seg(c, [x, y + 0.9, z], { back: 0.25 }); if (h1 && h2) { st.hid = (st.hid || 0) + 1; if (st.hid >= 1) ev('hidden', { c: c.map((v) => +v.toFixed(2)), by: h1.name, d: +h1.d.toFixed(2), L: +h1.L.toFixed(2), at: [h1.x, h1.y, h1.z] }); } else st.hid = 0; }
      }
    };
  };
  rw.end = () => { window.__steer = null; window.__onFrame = null; };
  rw.sum = () => {
    const st = window.__st, r = st.rec, m = r.length; let dist = 0, up = 0, dn = 0, hold = 0, jy = 0, jyAt = null, cj = 0, cjAt = null, cjI = 0, short = 0, still = 0; const cy = [];
    for (let i = 1; i < m; i++) { const A = r[i - 1], B0 = r[i], d = Math.hypot(B0[1] - A[1], B0[2] - A[2]); if (d < 3) dist += d; const dy = B0[4] - A[4]; if (dy > 0) up += dy; else dn -= dy; if (B0[11]) hold += B0[12]; if (B0[9] < 1.3) short += B0[12]; if (B0[10] < 0.2 && !B0[11]) still += B0[12];
      if (i > 1) { const Z = r[i - 2], k = B0[6] - 2 * A[6] + Z[6]; if (Math.abs(k) > cj) { cj = Math.abs(k); cjI = i; cjAt = [+B0[1].toFixed(1), +B0[2].toFixed(1), +B0[0].toFixed(1)]; } } }
    // trembling of the camera: how often its vertical movement turns round within half a second by more than 2 cm
    let turns = 0; for (let i = 2; i < m; i++) { const p = r[i - 1][6] - r[i - 2][6], q = r[i][6] - r[i - 1][6]; if (p * q < 0 && Math.abs(p) > 0.02 && Math.abs(q) > 0.02) turns++; }
    // trembling sideways of the player: direction of the step turning by more than 60 degrees in consecutive frames
    let shake = 0; const shakes = []; for (let i = 2; i < m; i++) { const ax = r[i - 1][1] - r[i - 2][1], az = r[i - 1][2] - r[i - 2][2], bx = r[i][1] - r[i - 1][1], bz = r[i][2] - r[i - 1][2], la = Math.hypot(ax, az), lb = Math.hypot(bx, bz); if (la > 0.03 && lb > 0.03 && (ax * bx + az * bz) / la / lb < 0.5) { shake++; if (shakes.length < 200) shakes.push([+r[i][1].toFixed(1), +r[i][2].toFixed(1)]); } }
    const by = {}; for (const e of st.ev) by[e.k] = (by[e.k] || 0) + 1;
    const T = m ? r[m - 1][0] : 0;
    return { len: +st.len.toFixed(0), walked: +dist.toFixed(0), secs: +T.toFixed(0), frames: m, dt: m ? +(T / m).toFixed(3) : 0, v: +(dist / Math.max(0.1, T)).toFixed(2), up: +up.toFixed(1), down: +dn.toFixed(1), y: m ? [+r[0][3].toFixed(1), +r[m - 1][3].toFixed(1)] : null, holding: +hold.toFixed(1), boomShort: +short.toFixed(1), still: +still.toFixed(1), camTurns: turns, camJerk: +cj.toFixed(2), camJerkAt: cjAt, camSeq: cj > 0.4 ? r.slice(Math.max(0, cjI - 4), cjI + 5).map((q) => [q[0], +q[3].toFixed(2), +q[6].toFixed(2), +q[9].toFixed(2), +q[13].toFixed(2), +q[10].toFixed(1)].join(' ')) : 0, shake, shakes: shakes.slice(0, 6), checks: st.checks, reached: +(st.s / st.len).toFixed(2), skip: st.skip, ev: by };
  };
};
(async () => {
  const H = await start({ mobile, dpr: 1, viewport: mobile ? undefined : { width: 860, height: 520 }, init: INIT }), all = [];
  const pg = H.page;
  try {
    const list = routes.filter((r) => !only || only.includes(r.name)); const f0 = list[0].from;
    await H.boot(`autostart=1&nosave=1&q=${opt('q', 'mid')}&plateau=${opt('plateau', '1')}&lite=${opt('lite', '1')}&lat=${f0[0]}&lon=${f0[1]}`, 300000);
    await pg.evaluate(HOOK);
    for (const r of list) {
      const T0 = Date.now(); const legs = [r.from, ...(r.via || []), r.to]; let legNo = 0;
      for (let k = 0; k + 1 < legs.length; k++) {
        const A = legs[k], Bp = legs[k + 1], name = r.name + (legs.length > 2 ? '-' + (++legNo) : '');
        await pg.evaluate(async (A) => { window.__live = false; const G = window.__tw, geo = await import('./js/geo.js?' + (globalThis.VQ || 'v=4')), p = geo.lonLatToWorld(A[1], A[0]); const d = Math.hypot(p.x - G.player.pos.x, p.z - G.player.pos.z); if (d > 60) await G.ui.travelToPoint({ x: p.x, z: p.z }); }, A);
        const settled = await H.settle(120000, 3); const fc = await pg.evaluate(() => window.__rw.fenceCross()); for (const e of fc) console.log('     FENCE ACROSS', JSON.stringify(e)); const lt = await pg.evaluate(() => window.__rw.lowTracks()); for (const e of lt.filter((e) => e.cls !== 'path' && e.cls !== 'service')) console.log('     LOW TRACK', JSON.stringify(e)); all.push({ fences: fc, low: lt, at: A });
        const plan = await pg.evaluate(async ([A, Bp, o]) => { const G = window.__tw, geo = await import('./js/geo.js?' + (globalThis.VQ || 'v=4')), f = geo.lonLatToWorld(A[1], A[0]), t = geo.lonLatToWorld(Bp[1], Bp[0]); const q = window.__rw.route(f, t, o); if (!q || q.miss) return { miss: true, q }; window.__plan = q.pts; const nm = []; for (const p of q.pts) { const s = (p.r && (p.r.name || p.r.cls)) + (p.r && p.r.bridge ? '(橋)' : ''); if (nm[nm.length - 1] !== s) nm.push(s); } return { len: Math.round(q.len), n: q.pts.length, ways: nm.slice(0, 16) }; }, [A, Bp, { noPath: r.noPath, pathCost: r.pathCost, only: r.classes }]);
        if (plan.miss) { console.log(name, 'NO ROUTE', JSON.stringify(plan)); continue; }
        await pg.evaluate(([o, sp]) => { window.__live = false; window.__ts = sp; window.__rw.begin(window.__plan, o); }, [{ side: r.side || 'c', look: r.look, pitch: r.pitch, dist: r.dist, wobble: r.wobble }, SPEED]);
        const vp = pg.viewportSize(); let touching = false;
        const press = async () => { if (mobile) { const x0 = Math.round(vp.width * 0.24), y0 = Math.round(vp.height * 0.8); await H.touch('touchStart', [[x0, y0]]); for (let i = 1; i <= 5; i++) await H.touch('touchMove', [[x0, y0 - i * (r.walk ? 8 : 13)]]); touching = true; } else { if (!r.walk) await pg.keyboard.down('ShiftLeft'); await pg.keyboard.down('KeyW'); } };
        const release = async () => { if (mobile) { if (touching) await H.touch('touchEnd', []); touching = false; } else { await pg.keyboard.up('KeyW'); await pg.keyboard.up('ShiftLeft'); } };
        await press();
        const lim = Date.now() + (r.max || 240) * 1000; let done = false;
        while (Date.now() < lim) { await pg.waitForTimeout(500); done = await pg.evaluate(() => window.__st.done); if (done) break; }
        await release();
        const s = await pg.evaluate(() => { window.__rw.end(); window.__ts = 1; return { sum: window.__rw.sum(), ev: window.__st.ev, Q: window.__st.Q.length }; });
        console.log(name, JSON.stringify(plan)); console.log(name, done ? 'DONE' : 'TIMEOUT', 'settled', settled, 'wall', Math.round((Date.now() - T0) / 1000) + 's', JSON.stringify(s.sum));
        for (const e of s.ev.filter((e, i) => s.ev.slice(0, i).filter((q) => q.k === e.k).length < 9)) console.log('    ', JSON.stringify(e));
        all.push({ name, plan, settled, done, sum: s.sum, ev: s.ev, A, B: Bp });
        // pictures: the first event of each kind and place, then regular views along the way
        const shots = []; const seen = [];
        for (const e of s.ev) { if (!['stuck', 'hard', 'off', 'body', 'water', 'wall', 'camlow', 'camwet', 'hidden', 'jump', 'nofloor', 'leap'].includes(e.k)) continue; if (seen.some((q) => q.k === e.k && Math.hypot(q.x - e.x, q.z - e.z) < 12)) continue; seen.push(e); if (shots.length < PICS) shots.push(e); }
        const nReg = +(r.views || opt('views', 3));
        const reg = await pg.evaluate((n) => { const r = window.__st.rec, o = []; for (let i = 1; i <= n; i++) { const q = r[Math.floor(r.length * i / (n + 1))]; if (q) o.push({ k: 'view' + i, x: q[1], z: q[2], y: q[3], yaw: q[8] }); } return o; }, nReg);
        let i = 0;
        for (const e of [...shots, ...reg]) {
          const f = `${S}/rw/shots/${out}_${name}_${i++}_${e.k}.png`;
          await pg.evaluate((e) => { window.__live = true; const G = window.__tw; G.player.teleport(e.x, e.z, e.yaw, e.y); if (e.pitch !== undefined) { G.followCam.pitch = e.pitch; G.followCam.dist = e.dist; } else { G.followCam.pitch = 0.2; G.followCam.dist = 5.4; } G.followCam.yaw = e.yaw; G.followCam.snap(); window.__frames = 0; }, e);
          for (let w = 0; w < 40; w++) { await pg.waitForTimeout(150); if ((await pg.evaluate(() => window.__frames)) >= 3) break; }
          await H.shot(f); console.log('     pic', e.k, f);
        }
        await pg.evaluate(() => { window.__live = false; });
      }
    }
  } catch (e) { console.log('EXC', e.stack ? e.stack.slice(0, 600) : e); }
  console.log(out, 'errors', H.errs().length, H.errs().slice(0, 4).join(' | '), 'warns', H.log.warns.length);
  fs.writeFileSync(`${S}/rw/out/route_${out}.json`, JSON.stringify(all));
  await H.close(); process.exit(0);
})();
