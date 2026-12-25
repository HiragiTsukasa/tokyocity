// Controls: keyboard + mouse (desktop) and CDP touch (iPhone emulation): stick, camera drag, pinch, run toggle.
// usage: node t_ctl.js desktop|mobile [query]
const fs = require('fs'), path = require('path');
const { start, checker, GATE } = require('./g.js');
const mode = process.argv[2] || 'desktop', mobile = mode === 'mobile';
const query = process.argv[3] || 'autostart=1&nosave=1&q=mid&plateau=0';
(async () => {
  const VIEW = process.env.VIEW ? process.env.VIEW.split('x').map(Number) : null;
  const H = await start({ mobile, viewport: VIEW ? { width: VIEW[0], height: VIEW[1] } : undefined });
  const C = checker('controls-' + mode);
  const pg = H.page;
  const S = () => pg.evaluate(() => { const G = window.__tw, p = G.player.pos, f = G.followCam; return { x: p.x, z: p.z, t: performance.now() / 1000, yaw: f.yaw, pitch: f.pitch, dist: f.dist, run: !!G.input.run, runToggle: !!G.input.runToggle, speed: G.player.speed, paused: G.paused, open: G.ui._open, heading: G.player.heading, blocked: G.world.isBlocked(p.x, p.z, 0.2) }; });
  // free room ahead of the player in direction yaw (m, up to 60)
  const room = (yaw) => pg.evaluate((yaw) => { const G = window.__tw, p = G.player.pos, w = G.world; const dx = Math.sin(yaw), dz = -Math.cos(yaw); let d = 0; for (; d < 60; d += 0.5) if (w.isBlocked(p.x + dx * d, p.z + dz * d, 0.45)) break; return d; }, yaw);
  // turn the camera to the direction with the most room and return that yaw
  const faceOpen = async () => { const y = await pg.evaluate(() => { const G = window.__tw, p = G.player.pos, w = G.world; let best = 0, bd = -1; for (let k = 0; k < 32; k++) { const yaw = k * Math.PI / 16, dx = Math.sin(yaw), dz = -Math.cos(yaw); let d = 0; for (; d < 80; d += 0.5) if (w.isBlocked(p.x + dx * d, p.z + dz * d, 0.6)) break; if (d > bd) { bd = d; best = yaw; } } const f = G.followCam; f.yaw = best > Math.PI ? best - 2 * Math.PI : best; f.snap(); return { yaw: f.yaw, room: bd }; }); await pg.waitForTimeout(300); return y; };
  // measured speed while input is held: positions sampled in the page on every animation frame
  const sample = (ms) => pg.evaluate((ms) => new Promise((res) => { const G = window.__tw, a = []; const t0 = performance.now(); const f = () => { const t = performance.now(); a.push([t, G.player.pos.x, G.player.pos.z, G.player.speed]); if (t - t0 < ms) requestAnimationFrame(f); else { let d = 0; for (let i = 1; i < a.length; i++) d += Math.hypot(a[i][1] - a[i - 1][1], a[i][2] - a[i - 1][2]); const dt = (a[a.length - 1][0] - a[0][0]) / 1000; let slow = 0, cap = 0; for (let i = 1; i < a.length; i++) { const e = a[i][0] - a[i - 1][0]; if (e > 250) slow++; cap += Math.min(e, 250) / 1000; } res({ d, dt, v: d / dt, vc: d / cap, frames: a.length, fps: a.length / dt, slow, net: Math.hypot(a[a.length - 1][1] - a[0][1], a[a.length - 1][2] - a[0][2]), dx: a[a.length - 1][1] - a[0][1], dz: a[a.length - 1][2] - a[0][2], vEnd: a[a.length - 1][3] }); } }; requestAnimationFrame(f); }), ms);
  try {
    await H.boot(query);
    await H.settle(60000, 3);
    const s0 = await S();
    C.ok(!s0.paused && !s0.blocked, 'booted, not paused, standing on free ground', { x: +s0.x.toFixed(1), z: +s0.z.toFixed(1) });
    const vw = pg.viewportSize();
    if (!mobile) {
      await pg.mouse.move(vw.width / 2, vw.height / 2 + 40);
      // ---- W: walk
      let f = await faceOpen();
      C.note('open direction', f);
      await pg.keyboard.down('KeyW'); await pg.waitForTimeout(900);
      let m = await sample(4000);
      await pg.keyboard.up('KeyW');
      C.ok(Math.abs(m.vc - 1.4) < 0.1, 'W walks at 1.4 m/s by the game clock (frames longer than 250 ms count as 250 ms)', { vClock: +m.vc.toFixed(3), vWall: +m.v.toFixed(3), fps: +m.fps.toFixed(1), slowFrames: m.slow, frames: m.frames });
      if (m.slow === 0) C.ok(Math.abs(m.v - 1.4) < 0.1, 'W walks at 1.4 m/s by the wall clock (no frame over 250 ms)', +m.v.toFixed(3));
      const fwd = { x: Math.sin(f.yaw), z: -Math.cos(f.yaw) };
      C.ok((m.dx * fwd.x + m.dz * fwd.z) / m.net > 0.97, 'W moves along the camera direction', +((m.dx * fwd.x + m.dz * fwd.z) / m.net).toFixed(3));
      await pg.waitForTimeout(600);
      // ---- Shift+W: run
      await pg.keyboard.down('ShiftLeft'); await pg.keyboard.down('KeyW'); await pg.waitForTimeout(1500);
      m = await sample(4000);
      const sr = await S();
      await pg.keyboard.up('KeyW'); await pg.keyboard.up('ShiftLeft');
      C.ok(Math.abs(m.vc - 4.2) < 0.25, 'Shift+W runs at 4.2 m/s by the game clock', { vClock: +m.vc.toFixed(3), vWall: +m.v.toFixed(3), fps: +m.fps.toFixed(1), slowFrames: m.slow });
      if (m.slow === 0) C.ok(Math.abs(m.v - 4.2) < 0.25, 'Shift+W runs at 4.2 m/s by the wall clock', +m.v.toFixed(3));
      C.ok(sr.run === true, 'input.run is true while Shift is held');
      await pg.waitForTimeout(700);
      const st = await S();
      C.ok(st.speed < 0.05, 'stops after the keys are released', +st.speed.toFixed(3));
      // ---- S / A / D and arrows: direction relative to the camera
      for (const [key, ex, ez, label] of [['KeyS', -fwd.x, -fwd.z, 'S backwards'], ['KeyA', fwd.z, -fwd.x, 'A to the left'], ['KeyD', -fwd.z, fwd.x, 'D to the right'], ['ArrowUp', fwd.x, fwd.z, 'ArrowUp forwards'], ['ArrowLeft', fwd.z, -fwd.x, 'ArrowLeft to the left']]) {
        await pg.evaluate((y) => { const fc = window.__tw.followCam; fc.yaw = y; }, f.yaw);
        await pg.keyboard.down(key); await pg.waitForTimeout(500);
        m = await sample(2600);
        await pg.keyboard.up(key); await pg.waitForTimeout(500);
        const dot = (m.dx * ex + m.dz * ez) / (m.net || 1);
        C.ok(m.net > 1 && dot > 0.9, key + ': ' + label, { moved: +m.net.toFixed(2), dot: +dot.toFixed(3) });
      }
      // ---- mouse drag: camera
      let a = await S();
      { const mx = vw.width / 2, my = vw.height / 2; await pg.mouse.move(mx, my); await pg.mouse.down(); await pg.mouse.move(mx + 100, my, { steps: 10 }); await pg.mouse.move(mx + 100, my + 60, { steps: 6 }); await pg.mouse.up(); }
      await pg.waitForTimeout(400);
      let b = await S();
      const wrap = (x) => { x = (x + Math.PI) % (2 * Math.PI); if (x < 0) x += 2 * Math.PI; return x - Math.PI; };
      C.ok(Math.abs(wrap(b.yaw - a.yaw) - 100 * 0.0052) < 0.03, 'mouse drag 100 px right turns the camera 0.52 rad', +wrap(b.yaw - a.yaw).toFixed(3));
      C.ok(Math.abs((b.pitch - a.pitch) - 60 * 0.0052) < 0.03, 'mouse drag 60 px down tilts the camera 0.31 rad', +(b.pitch - a.pitch).toFixed(3));
      // ---- wheel: zoom
      a = await S();
      await pg.mouse.wheel(0, 300); await pg.waitForTimeout(400);
      b = await S();
      C.ok(b.dist > a.dist * 1.2, 'wheel down zooms out', [+a.dist.toFixed(2), +b.dist.toFixed(2)]);
      for (let i = 0; i < 6; i++) { await pg.mouse.wheel(0, -300); await pg.waitForTimeout(120); }
      await pg.waitForTimeout(300);
      const c2 = await S();
      C.ok(Math.abs(c2.dist - 2.4) < 0.01, 'wheel up zooms in to the 2.4 m limit', +c2.dist.toFixed(2));
      for (let i = 0; i < 3; i++) { await pg.mouse.wheel(0, 300); await pg.waitForTimeout(120); }
      // ---- keys M / Esc / E
      await pg.keyboard.press('KeyM'); await pg.waitForTimeout(300);
      let o = await S(); C.ok(o.open === 'menu' && o.paused, 'M opens the menu and pauses');
      await pg.keyboard.down('KeyW'); await pg.waitForTimeout(600); const mm = await sample(600); await pg.keyboard.up('KeyW');
      C.ok(mm.net < 0.01, 'no movement while the menu is open', +mm.net.toFixed(3));
      await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);
      o = await S(); C.ok(o.open === null && !o.paused, 'Esc closes the menu');
      await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);
      o = await S(); C.ok(o.open === 'menu', 'Esc opens the menu');
      await pg.keyboard.press('KeyM'); await pg.waitForTimeout(300);
      o = await S(); C.ok(o.open === null && !o.paused, 'M closes the menu');
      const near = await pg.evaluate(() => { const u = window.__tw.ui; return u.nearStation ? u.nearStation.name : null; });
      if (near) { await pg.keyboard.press('KeyE'); await pg.waitForTimeout(300); o = await S(); C.ok(o.open === 'train', 'E opens boarding near ' + near); await pg.keyboard.press('Escape'); await pg.waitForTimeout(300); }
      else C.note('no station in reach for the E key here');
      await H.shot(path.join(GATE, 'shots', 'ctl_desktop.png'));
    } else {
      const W = vw.width, Ht = vw.height;
      C.note('viewport', vw);
      let f = await faceOpen();
      C.note('open direction', f);
      // ---- stick: gentle push = walk
      const sx = Math.round(W * 0.24), sy = Math.round(Ht * 0.72);
      await H.touch('touchStart', [[sx, sy, 1]]);
      for (let i = 1; i <= 8; i++) { await H.touch('touchMove', [[sx, sy - i * 5, 1]]); await pg.waitForTimeout(20); }      // 40 px of 56
      await pg.waitForTimeout(900);
      let m = await sample(3500);
      const sv = await pg.evaluate(() => { const i = window.__tw.input; return { mag: i._stickMag, y: i._stickY, ring: document.querySelector('.tw-stick').className }; });
      C.ok(Math.abs(m.vc - 1.35) < 0.15, 'stick pushed 40 px walks (≈1.35 m/s by the game clock)', { vClock: +m.vc.toFixed(3), vWall: +m.v.toFixed(3), stick: sv, fps: +m.fps.toFixed(1), slowFrames: m.slow });
      const fwd = { x: Math.sin(f.yaw), z: -Math.cos(f.yaw) };
      C.ok((m.dx * fwd.x + m.dz * fwd.z) / m.net > 0.97, 'stick up moves along the camera direction');
      // ---- stick: full push = run
      for (let i = 1; i <= 6; i++) { await H.touch('touchMove', [[sx, sy - 40 - i * 6, 1]]); await pg.waitForTimeout(20); }     // 76 px: past the rim
      await pg.waitForTimeout(1500);
      m = await sample(3000);
      const sr = await pg.evaluate(() => ({ run: window.__tw.input.run, ring: document.querySelector('.tw-stick').className }));
      C.ok(Math.abs(m.vc - 4.2) < 0.3 && sr.run, 'stick pushed to the rim runs (4.2 m/s by the game clock)', { vClock: +m.vc.toFixed(3), vWall: +m.v.toFixed(3), ring: sr.ring, fps: +m.fps.toFixed(1), slowFrames: m.slow });
      // ---- camera drag with a second finger while walking
      let a = await S();
      const cx = Math.round(W * 0.75), cy = Math.round(Ht * 0.45);
      await H.touch('touchStart', [[sx, sy - 76, 1], [cx, cy, 2]]);
      for (let i = 1; i <= 10; i++) { await H.touch('touchMove', [[sx, sy - 76, 1], [cx - i * 8, cy, 2]]); await pg.waitForTimeout(16); }
      await H.touch('touchEnd', [[cx - 80, cy, 2]]);      // (CDP: the points listed with touchEnd are the ones lifted)
      await pg.waitForTimeout(300);
      let b = await S();
      const wrap = (x) => { x = (x + Math.PI) % (2 * Math.PI); if (x < 0) x += 2 * Math.PI; return x - Math.PI; };
      C.ok(Math.abs(wrap(b.yaw - a.yaw) + 80 * 0.0052) < 0.06, 'second finger dragging 80 px left turns the camera −0.42 rad while the stick is held', +wrap(b.yaw - a.yaw).toFixed(3));
      const mid = await sample(500);
      C.ok(mid.vc > 3.5, 'still running after the camera finger lifted', +mid.vc.toFixed(2));
      await H.touch('touchEnd', []);
      await pg.waitForTimeout(800);
      const st = await S();
      C.ok(st.speed < 0.05, 'stops when the stick is released', +st.speed.toFixed(3));
      // ---- camera drag alone (pitch)
      a = await S();
      await H.drag(cx, cy, cx, cy + 50, 8, 16);
      await pg.waitForTimeout(300);
      b = await S();
      C.ok(Math.abs((b.pitch - a.pitch) - 50 * 0.0052) < 0.04, 'right-half drag 50 px down tilts the camera', +(b.pitch - a.pitch).toFixed(3));
      // ---- pinch on the right half: camera distance
      a = await S();
      await H.pinch(cx - 10, cy, 60, 160, 10, 16);       // fingers apart = zoom in
      await pg.waitForTimeout(400);
      b = await S();
      C.ok(b.dist < a.dist * 0.85, 'pinch out (fingers apart) brings the camera closer', [+a.dist.toFixed(2), +b.dist.toFixed(2)]);
      await H.pinch(cx - 10, cy, 170, 50, 10, 16);
      await pg.waitForTimeout(400);
      const c2 = await S();
      C.ok(c2.dist > b.dist * 1.15, 'pinch in moves the camera away', [+b.dist.toFixed(2), +c2.dist.toFixed(2)]);
      C.ok(Math.abs(wrap(c2.yaw - b.yaw)) < 0.05, 'pinching does not turn the camera', +wrap(c2.yaw - b.yaw).toFixed(3));
      // ---- run toggle button
      await H.tapEl('#btn-run'); await pg.waitForTimeout(250);
      let r = await pg.evaluate(() => ({ t: window.__tw.input.runToggle, aria: document.getElementById('btn-run').getAttribute('aria-pressed') }));
      C.ok(r.t === true && r.aria === 'true', '「走る」 tap switches running on', r);
      f = await faceOpen();
      await H.touch('touchStart', [[sx, sy, 1]]);
      for (let i = 1; i <= 6; i++) { await H.touch('touchMove', [[sx, sy - i * 5, 1]]); await pg.waitForTimeout(20); }      // 30 px only
      await pg.waitForTimeout(1500);
      m = await sample(2500);
      C.ok(Math.abs(m.vc - 4.2) < 0.3, 'with 「走る」 on a gentle push runs', { vClock: +m.vc.toFixed(3), vWall: +m.v.toFixed(3) });
      // second finger taps the run button while the stick is held: toggles off
      const rb = await pg.locator('#btn-run').boundingBox();
      await H.touch('touchStart', [[sx, sy - 30, 1], [rb.x + rb.width / 2, rb.y + rb.height / 2, 2]]);
      await pg.waitForTimeout(60);
      await H.touch('touchEnd', [[rb.x + rb.width / 2, rb.y + rb.height / 2, 2]]);
      await pg.waitForTimeout(1200);
      r = await pg.evaluate(() => ({ t: window.__tw.input.runToggle, aria: document.getElementById('btn-run').getAttribute('aria-pressed') }));
      m = await sample(2000);
      C.ok(r.t === false && r.aria === 'false' && m.vc < 1.6 && m.vc > 0.8, 'second finger on 「走る」 while walking switches running off (walking on at ≈1.07 m/s)', { r, vClock: +m.vc.toFixed(2) });
      await H.touch('touchEnd', []);
      await pg.waitForTimeout(500);
      // ---- minimap tap: enlarge, 全体地図 button shown; tap outside: shrink
      await H.tapEl('#minimap-wrap'); await pg.waitForTimeout(500);
      let mmb = await pg.evaluate(() => ({ big: window.__tw.ui.minimap.big, full: getComputedStyle(document.getElementById('minimap-full')).display }));
      C.ok(mmb.big && mmb.full !== 'none', 'minimap tap enlarges it and shows 「全体地図」', mmb);
      await H.shot(path.join(GATE, 'shots', 'ctl_mobile_minimap.png'));
      await H.tap(Math.round(W * 0.2), Math.round(Ht * 0.9)); await pg.waitForTimeout(400);
      mmb = await pg.evaluate(() => ({ big: window.__tw.ui.minimap.big }));
      C.ok(!mmb.big, 'tap outside the enlarged minimap shrinks it');
      const s9 = await S();
      C.ok(!s9.blocked && !s9.paused, 'player still on free ground, game running');
      await H.shot(path.join(GATE, 'shots', 'ctl_mobile.png'));
    }
  } catch (e) { C.ok(false, 'exception: ' + e.message.slice(0, 300)); try { await H.shot(path.join(GATE, 'shots', 'ctl_' + mode + '_FATAL.png')); } catch (e2) { /* */ } }
  C.ok(H.log.errors.length === 0, 'no console / page errors', H.log.errors.slice(0, 5));
  C.ok(H.log.warns.length === 0, 'no console warnings', H.log.warns.slice(0, 5));
  const r = C.done();
  fs.writeFileSync(path.join(GATE, 'out', 'ctl_' + mode + '.json'), JSON.stringify(r, null, 1));
  await H.close();
  process.exit(r.fail ? 1 : 0);
})();
